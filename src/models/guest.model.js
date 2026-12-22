import crypto from 'crypto';
import { supabase, supabaseAuth } from '../config/supabase.js';
import { sendEmail } from '../services/email.service.js';
import { getUserProfile } from './user.model.js';

const OTP_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const GUEST_TOKEN_TTL_SECONDS = 24 * 60 * 60; // 24 hours

// In-memory fallback store used if `guest_verifications` migration hasn't been executed in Supabase yet.
const inMemoryChallenges = new Map();

const getSigningSecret = () => {
    const raw = process.env.GUEST_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'kusala-guest-dev-secret';
    return crypto.createHash('sha256').update(`guest-token:${raw}`).digest();
};

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));

const buildDefaultReferralCode = (userId) =>
    String(userId || '').replace(/-/g, '').slice(0, 8).toUpperCase();

const isMissingRelationOrColumnError = (err) => {
    const msg = String(err?.message || '').toLowerCase();
    return ['PGRST205', 'PGRST204', '42P01', '42703'].includes(err?.code) ||
        msg.includes('could not find') ||
        msg.includes('does not exist');
};

/**
 * Paginated lookup in auth.users by email (never invalidates any magiclink/recovery tokens).
 */
export const findAuthUserByEmail = async (email) => {
    const target = normalizeEmail(email);
    if (!target) return null;

    let page = 1;
    const perPage = 1000;
    while (page <= 20) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        const users = data?.users || [];
        const match = users.find((u) => normalizeEmail(u.email) === target);
        if (match) return match;
        if (users.length < perPage) break;
        page += 1;
    }
    return null;
};

/**
 * Resolves an existing user (guest or registered) or provisions a passwordless
 * guest identity (`app_metadata.is_guest = true`) so bookings always satisfy the
 * `bookings.client_id -> auth.users(id)` foreign key without forcing registration.
 */
export const resolveOrCreateGuestUser = async ({ email, name = '', phone = '' }) => {
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
        throw Object.assign(new Error('Please enter a valid email address.'), { statusCode: 400 });
    }

    const existing = await findAuthUserByEmail(normalizedEmail);
    if (existing) {
        // Ensure profiles & user_roles exist even for legacy/OTP users
        await ensureGuestProfileAndRole(existing.id, name, phone, existing.app_metadata?.is_guest === true);
        return {
            userId: existing.id,
            email: normalizedEmail,
            isGuestAccount: existing.app_metadata?.is_guest === true,
            isExistingRegistered: existing.app_metadata?.is_guest !== true,
        };
    }

    const displayName = String(name || '').trim() || normalizedEmail.split('@')[0] || 'Guest';
    const randomPassword = `${crypto.randomBytes(24).toString('hex')}!A1`;

    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: normalizedEmail,
        password: randomPassword,
        email_confirm: false,
        app_metadata: { is_guest: true },
        user_metadata: { full_name: displayName, is_guest: true },
    });

    if (createErr) {
        // Race condition safety: if created concurrently, look it up again
        if (/already|registered|exists/i.test(createErr.message || '')) {
            const retryExisting = await findAuthUserByEmail(normalizedEmail);
            if (retryExisting) {
                await ensureGuestProfileAndRole(retryExisting.id, name, phone, retryExisting.app_metadata?.is_guest === true);
                return {
                    userId: retryExisting.id,
                    email: normalizedEmail,
                    isGuestAccount: retryExisting.app_metadata?.is_guest === true,
                    isExistingRegistered: retryExisting.app_metadata?.is_guest !== true,
                };
            }
        }
        throw createErr;
    }

    const userId = created.user.id;
    await ensureGuestProfileAndRole(userId, displayName, phone, true);

    return {
        userId,
        email: normalizedEmail,
        isGuestAccount: true,
        isExistingRegistered: false,
    };
};

const ensureGuestProfileAndRole = async (userId, name = '', phone = '', isGuest = true) => {
    const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id, full_name, phone, referral_code')
        .eq('id', userId)
        .maybeSingle();

    if (!existingProfile) {
        await supabase
            .from('profiles')
            .upsert(
                [{
                    id: userId,
                    full_name: String(name || '').trim() || null,
                    phone: String(phone || '').trim() || null,
                    credit_inr: 0,
                    referral_code: buildDefaultReferralCode(userId),
                }],
                { onConflict: 'id' }
            );
    } else if (isGuest) {
        const patch = {};
        if (!existingProfile.full_name && String(name || '').trim()) {
            patch.full_name = String(name).trim();
        }
        if (!existingProfile.phone && String(phone || '').trim()) {
            patch.phone = String(phone).trim();
        }
        if (!existingProfile.referral_code) {
            patch.referral_code = buildDefaultReferralCode(userId);
        }
        if (Object.keys(patch).length > 0) {
            await supabase.from('profiles').update(patch).eq('id', userId);
        }
    }

    const { data: existingRole } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();

    if (!existingRole) {
        await supabase.from('user_roles').insert([{ user_id: userId, role: 'client' }]);
    }
};

/**
 * Signed stateless Guest Access Token (HMAC-SHA256) scoped to guest booking access.
 */
export const signGuestSessionToken = ({ email, userId }) => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const nowSec = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(
        JSON.stringify({
            type: 'guest',
            email: normalizeEmail(email),
            userId: userId || null,
            iat: nowSec,
            exp: nowSec + GUEST_TOKEN_TTL_SECONDS,
        })
    ).toString('base64url');
    const sig = crypto
        .createHmac('sha256', getSigningSecret())
        .update(`${header}.${payload}`)
        .digest('base64url');
    return `${header}.${payload}.${sig}`;
};

export const verifyGuestSessionToken = (token) => {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [header, payload, sig] = parts;
    const expectedSig = crypto
        .createHmac('sha256', getSigningSecret())
        .update(`${header}.${payload}`)
        .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }

    try {
        const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (decoded?.type !== 'guest' || !decoded?.email) return null;
        if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
        return decoded;
    } catch {
        return null;
    }
};

/**
 * Fetches all bookings associated with an email (via client_id, guest_email, or orders.customer_email).
 */
export const findBookingsForEmail = async (email, knownUserId = null) => {
    const normalizedEmail = normalizeEmail(email);
    let userId = knownUserId;
    if (!userId) {
        const authUser = await findAuthUserByEmail(normalizedEmail);
        userId = authUser?.id || null;
    }

    const bookingMap = new Map();

    // 1. Bookings linked by client_id
    if (userId) {
        const { data: byClient, error } = await supabase
            .from('bookings')
            .select('*')
            .eq('client_id', userId)
            .order('scheduled_at', { ascending: false });
        if (!error && byClient) {
            byClient.forEach((b) => bookingMap.set(b.id, b));
        }
    }

    // 2. Bookings linked by guest_email column (if migration has been applied)
    try {
        const { data: byGuestEmail, error } = await supabase
            .from('bookings')
            .select('*')
            .ilike('guest_email', normalizedEmail)
            .order('scheduled_at', { ascending: false });
        if (!error && byGuestEmail) {
            byGuestEmail.forEach((b) => bookingMap.set(b.id, b));
        }
    } catch (_) {
        // Column may not exist yet if SQL migration hasn't run
    }

    // 3. Fallback: Bookings referenced by paid orders for customer_email
    const { data: paidOrders } = await supabase
        .from('orders')
        .select('booking_id')
        .ilike('customer_email', normalizedEmail)
        .eq('status', 'paid')
        .not('booking_id', 'is', null);

    const missingBookingIds = (paidOrders || [])
        .map((o) => o.booking_id)
        .filter((id) => id && !bookingMap.has(id));

    if (missingBookingIds.length > 0) {
        const { data: byOrderIds } = await supabase
            .from('bookings')
            .select('*')
            .in('id', missingBookingIds);
        (byOrderIds || []).forEach((b) => bookingMap.set(b.id, b));
    }

    const bookings = Array.from(bookingMap.values()).sort(
        (a, b) => new Date(b.scheduled_at || b.created_at).getTime() - new Date(a.scheduled_at || a.created_at).getTime()
    );

    // Enrich confirmed/completed bookings with practitioner WhatsApp numbers (matching getUserAppointments)
    const slugsAllowed = [
        ...new Set(
            bookings
                .filter((b) => ['confirmed', 'completed'].includes(b.status) && b.practitioner_slug)
                .map((b) => b.practitioner_slug)
        ),
    ];

    if (slugsAllowed.length > 0) {
        const { data: practitioners } = await supabase
            .from('practitioners')
            .select('slug, whatsapp_number')
            .in('slug', slugsAllowed);

        const whatsappBySlug = Object.fromEntries(
            (practitioners || []).map((p) => [p.slug, p.whatsapp_number])
        );

        bookings.forEach((b) => {
            if (['confirmed', 'completed'].includes(b.status) && b.practitioner_slug) {
                b.practitioner_whatsapp_number = whatsappBySlug[b.practitioner_slug] || null;
            }
        });
    }

    return { bookings, userId };
};

const saveChallengeRecord = async ({ email, purpose, otpHash, tokenHash, expiresAt }) => {
    const key = `${email}:${purpose}`;
    inMemoryChallenges.set(key, {
        email,
        purpose,
        otp_hash: otpHash,
        token_hash: tokenHash,
        expires_at: expiresAt,
        used_at: null,
        created_at: new Date().toISOString(),
    });

    try {
        const { error } = await supabase.from('guest_verifications').insert([{
            email,
            purpose,
            otp_hash: otpHash,
            token_hash: tokenHash,
            expires_at: expiresAt,
        }]);
        if (error && !isMissingRelationOrColumnError(error)) {
            console.warn('[GUEST] Could not persist verification challenge in DB:', error.message);
        }
    } catch (err) {
        if (!isMissingRelationOrColumnError(err)) {
            console.warn('[GUEST] DB verification insert fallback:', err.message);
        }
    }
};

const checkRecentChallengeCooldown = async (email, purpose) => {
    const key = `${email}:${purpose}`;
    const mem = inMemoryChallenges.get(key);
    if (mem && !mem.used_at) {
        const elapsed = Date.now() - new Date(mem.created_at).getTime();
        if (elapsed < RESEND_COOLDOWN_MS) {
            return Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        }
    }

    try {
        const { data, error } = await supabase
            .from('guest_verifications')
            .select('created_at, used_at')
            .ilike('email', email)
            .eq('purpose', purpose)
            .is('used_at', null)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (!error && data?.created_at) {
            const elapsed = Date.now() - new Date(data.created_at).getTime();
            if (elapsed < RESEND_COOLDOWN_MS) {
                return Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
            }
        }
    } catch (_) {
        // Fallback already checked in memory
    }
    return 0;
};

/**
 * Generates and emails a 6-digit OTP (+ magic link for guest_login) to verify email ownership.
 */
export const issueGuestVerification = async ({ email, purpose = 'guest_login', siteUrl }) => {
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
        throw Object.assign(new Error('Please enter a valid email address.'), { statusCode: 400 });
    }

    if (purpose === 'guest_login') {
        const { bookings } = await findBookingsForEmail(normalizedEmail);
        if (!bookings || bookings.length === 0) {
            throw Object.assign(
                new Error('No bookings found for this email address. Please check the email you used during checkout.'),
                { statusCode: 404 }
            );
        }
    }

    const waitSeconds = await checkRecentChallengeCooldown(normalizedEmail, purpose);
    if (waitSeconds > 0) {
        throw Object.assign(
            new Error(`Please wait ${waitSeconds} seconds before requesting another verification code.`),
            { statusCode: 429, retryAfterSeconds: waitSeconds }
        );
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const rawToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

    await saveChallengeRecord({
        email: normalizedEmail,
        purpose,
        otpHash: sha256(otp),
        tokenHash: sha256(rawToken),
        expiresAt,
    });

    const baseSiteUrl = (siteUrl || process.env.FRONTEND_URL || process.env.SITE_URL || 'https://www.kusala.in').replace(/\/$/, '');
    const magicLinkUrl = `${baseSiteUrl}/guest-login?email=${encodeURIComponent(normalizedEmail)}&token=${encodeURIComponent(rawToken)}`;

    if (purpose === 'guest_signup') {
        await sendEmail({
            to: normalizedEmail,
            subject: 'Verify your email to link your Kuśala guest bookings',
            html: `
              <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:32px;border-radius:16px;border:1px solid #e5e7eb;">
                <h1 style="font-size:22px;color:#1a5c38;margin-bottom:6px;">Complete Your Kuśala Account</h1>
                <p style="color:#555;margin-top:0;">Enter the 6-digit verification code below to confirm your email and link your previous guest bookings to your new account.</p>
                <div style="margin:24px 0;padding:20px;border-radius:14px;background:#f4f7f5;text-align:center;border:1px solid #dbe7df;">
                  <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#666;margin-bottom:6px;">Verification Code</div>
                  <div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#1a5c38;">${otp}</div>
                </div>
                <p style="font-size:12px;color:#888;">This code expires in 15 minutes. If you didn't request this, you can safely ignore this email.</p>
              </div>
            `,
        });
    } else {
        await sendEmail({
            to: normalizedEmail,
            subject: 'Your Kuśala Guest Access Code & Link',
            html: `
              <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:32px;border-radius:16px;border:1px solid #e5e7eb;">
                <h1 style="font-size:22px;color:#1a5c38;margin-bottom:6px;">View Your Kuśala Bookings</h1>
                <p style="color:#555;margin-top:0;">Use the 6-digit code below or click the button to securely view your booked sessions — no password required.</p>
                <div style="margin:24px 0;padding:20px;border-radius:14px;background:#f4f7f5;text-align:center;border:1px solid #dbe7df;">
                  <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#666;margin-bottom:6px;">Guest Verification Code</div>
                  <div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#1a5c38;">${otp}</div>
                </div>
                <div style="text-align:center;margin:24px 0;">
                  <a href="${magicLinkUrl}" style="display:inline-block;background:#1a5c38;color:#fff;padding:13px 28px;border-radius:9999px;font-weight:600;font-size:14px;text-decoration:none;">View My Bookings</a>
                </div>
                <p style="font-size:12px;color:#888;">This code and link expire in 15 minutes. If you didn't request this, you can safely ignore this email.</p>
              </div>
            `,
        });
    }

    return { email: normalizedEmail, expiresInSeconds: Math.floor(OTP_TTL_MS / 1000) };
};

/**
 * Verifies an OTP or magic link token for a given email & purpose and marks it used.
 */
export const verifyGuestChallenge = async ({ email, otp, token, purpose = 'guest_login' }) => {
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
        throw Object.assign(new Error('Valid email is required.'), { statusCode: 400 });
    }
    if (!otp && !token) {
        throw Object.assign(new Error('Verification code or link token is required.'), { statusCode: 400 });
    }

    const candidateOtpHash = otp ? sha256(String(otp).trim()) : null;
    const candidateTokenHash = token ? sha256(String(token).trim()) : null;
    const nowIso = new Date().toISOString();

    let matchedInDb = false;

    try {
        const { data: rows, error } = await supabase
            .from('guest_verifications')
            .select('*')
            .ilike('email', normalizedEmail)
            .eq('purpose', purpose)
            .is('used_at', null)
            .gt('expires_at', nowIso)
            .order('created_at', { ascending: false })
            .limit(5);

        if (!error && Array.isArray(rows) && rows.length > 0) {
            const match = rows.find(
                (r) =>
                    (candidateOtpHash && r.otp_hash === candidateOtpHash) ||
                    (candidateTokenHash && r.token_hash === candidateTokenHash)
            );
            if (match) {
                await supabase
                    .from('guest_verifications')
                    .update({ used_at: nowIso })
                    .eq('id', match.id);
                matchedInDb = true;
            }
        }
    } catch (_) {
        // Fall through to in-memory check
    }

    if (!matchedInDb) {
        const key = `${normalizedEmail}:${purpose}`;
        const mem = inMemoryChallenges.get(key);
        const validMem =
            mem &&
            !mem.used_at &&
            new Date(mem.expires_at).getTime() > Date.now() &&
            ((candidateOtpHash && mem.otp_hash === candidateOtpHash) ||
                (candidateTokenHash && mem.token_hash === candidateTokenHash));

        if (!validMem) {
            throw Object.assign(
                new Error('Invalid or expired verification code/link. Please request a new one.'),
                { statusCode: 401 }
            );
        }
        mem.used_at = nowIso;
    }

    const authUser = await findAuthUserByEmail(normalizedEmail);
    return { verified: true, email: normalizedEmail, userId: authUser?.id || null };
};

/**
 * Converts a guest `auth.users` account (`app_metadata.is_guest = true`) into a
 * permanent password-authenticated account, linking all guest bookings & orders.
 */
export const convertGuestToRegisteredUser = async ({ userId, email, password, name, phone }) => {
    const normalizedEmail = normalizeEmail(email);
    const trimmedName = String(name || '').trim();
    const trimmedPhone = String(phone || '').trim();

    if (!password || String(password).length < 6) {
        throw Object.assign(new Error('Password must be at least 6 characters.'), { statusCode: 400 });
    }

    const targetUser = userId ? (await supabase.auth.admin.getUserById(userId)).data?.user : await findAuthUserByEmail(normalizedEmail);
    if (!targetUser) {
        throw Object.assign(new Error('Guest account not found.'), { statusCode: 404 });
    }
    if (targetUser.app_metadata?.is_guest !== true) {
        throw Object.assign(new Error('A user with this email address already exists.'), { statusCode: 409 });
    }

    const { error: updateAuthErr } = await supabase.auth.admin.updateUserById(targetUser.id, {
        password,
        email_confirm: true,
        app_metadata: { ...(targetUser.app_metadata || {}), is_guest: false },
        user_metadata: {
            ...(targetUser.user_metadata || {}),
            full_name: trimmedName || targetUser.user_metadata?.full_name || '',
            is_guest: false,
        },
    });
    if (updateAuthErr) throw updateAuthErr;

    // Update profile with registration name & phone
    const profilePatch = {
        updated_at: new Date().toISOString(),
    };
    if (trimmedName) profilePatch.full_name = trimmedName;
    if (trimmedPhone) profilePatch.phone = trimmedPhone;

    await supabase
        .from('profiles')
        .upsert(
            [{
                id: targetUser.id,
                credit_inr: 0,
                referral_code: buildDefaultReferralCode(targetUser.id),
                ...profilePatch,
            }],
            { onConflict: 'id' }
        );

    const { data: roleRow } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUser.id)
        .maybeSingle();
    if (!roleRow) {
        await supabase.from('user_roles').insert([{ user_id: targetUser.id, role: 'client' }]);
    }

    // Link any bookings that have guest_email matching (and backfill client_name if blank)
    try {
        const { data: guestBookings } = await supabase
            .from('bookings')
            .select('id, client_id, client_name')
            .ilike('guest_email', normalizedEmail);

        if (guestBookings && guestBookings.length > 0) {
            for (const b of guestBookings) {
                const bookingPatch = { is_guest: false };
                if (b.client_id !== targetUser.id) bookingPatch.client_id = targetUser.id;
                if (trimmedName && (!b.client_name || b.client_name === 'Guest')) {
                    bookingPatch.client_name = trimmedName;
                }
                await supabase.from('bookings').update(bookingPatch).eq('id', b.id);
            }
        }
    } catch (_) {
        // Safe if guest_email column hasn't been added via SQL migration yet
    }

    // Also link client_name on bookings owned by this user if they were recorded as 'Guest'
    if (trimmedName) {
        try {
            await supabase
                .from('bookings')
                .update({ client_name: trimmedName })
                .eq('client_id', targetUser.id)
                .in('client_name', ['Guest', '']);
        } catch (_) {}
    }

    // Also link any guest event bookings matching this email to targetUser.id
    try {
        const { data: guestEvents } = await supabase
            .from('event_bookings')
            .select('id, user_id, customer_name')
            .ilike('customer_email', normalizedEmail);

        if (guestEvents && guestEvents.length > 0) {
            for (const eb of guestEvents) {
                const eventPatch = {};
                if (eb.user_id !== targetUser.id) eventPatch.user_id = targetUser.id;
                if (trimmedName && (!eb.customer_name || eb.customer_name === 'Guest')) {
                    eventPatch.customer_name = trimmedName;
                }
                if (Object.keys(eventPatch).length > 0) {
                    await supabase.from('event_bookings').update(eventPatch).eq('id', eb.id);
                }
            }
        }
    } catch (_) {
        // Safe if event_bookings table isn't created yet
    }

    // Sign the newly converted user in so the frontend receives a real session immediately
    const { data: loginData, error: loginErr } = await supabaseAuth.auth.signInWithPassword({
        email: normalizedEmail,
        password,
    });
    if (loginErr) throw loginErr;

    const userProfile = await getUserProfile(targetUser.id);

    return {
        message: 'Account created and previous guest bookings linked!',
        user: { ...loginData.user, profile: userProfile },
        session: loginData.session,
    };
};

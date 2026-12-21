import { supabase } from '../config/supabase.js';

const buildDefaultReferralCode = (userId) =>
    String(userId || '').replace(/-/g, '').slice(0, 8).toUpperCase();

/**
 * Create a user profile and assign their role on registration
 */
export const createUserProfile = async (userId, name, email, incomingRole) => {
    let dbRole = 'client';
    if (incomingRole === 'Practitioner') dbRole = 'practitioner';
    else if (incomingRole === 'Admin') dbRole = 'admin';

    const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .upsert([{
            id: userId,
            full_name: name,
            credit_inr: 0,
            referral_code: buildDefaultReferralCode(userId),
        }])
        .select();

    if (profileError) {
        console.error("profile upsert error:", profileError);
        throw profileError;
    }

    // Instead of upsert (which needs a unique constraint on user_id),
    // we explicitly check and update or insert.
    let roleData, roleError;
    const { data: existingRole } = await supabase
        .from('user_roles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

    if (existingRole) {
        const res = await supabase
            .from('user_roles')
            .update({ role: dbRole })
            .eq('user_id', userId)
            .select();
        roleData = res.data;
        roleError = res.error;
    } else {
        const res = await supabase
            .from('user_roles')
            .insert([{ user_id: userId, role: dbRole }])
            .select();
        roleData = res.data;
        roleError = res.error;
    }

    if (roleError) console.warn('Could not insert/update user_role:', roleError.message);

    return { ...profileData[0], role: roleData?.[0]?.role };
};

/**
 * Get a user's profile + role by their auth user ID.
 * Auto-creates a missing profile/role row if the auth user was created outside
 * normal signup (e.g., OTP or manual auth entry) so subsequent profile updates work.
 */
export const getUserProfile = async (userId) => {
    let { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

    if (error) throw error;

    if (!profile) {
        const { data: created, error: createErr } = await supabase
            .from('profiles')
            .upsert(
                [{
                    id: userId,
                    credit_inr: 0,
                    referral_code: buildDefaultReferralCode(userId),
                }],
                { onConflict: 'id' }
            )
            .select()
            .maybeSingle();

        if (!createErr && created) {
            profile = created;
        } else if (createErr) {
            console.warn('Could not auto-create missing profile row:', createErr.message);
        }
    }

    let { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();

    if (!roleData) {
        const { data: insertedRole } = await supabase
            .from('user_roles')
            .insert([{ user_id: userId, role: 'client' }])
            .select('role')
            .maybeSingle();
        if (insertedRole) roleData = insertedRole;
    }

    // Referral count for the "Friends joined" stat. Read with the service-role
    // client (here) rather than the frontend querying `referrals` directly —
    // that table's RLS checks `auth.uid()`, which is never set for the
    // frontend's Supabase client since this app's own login flow never
    // establishes a Supabase session on it, so a direct client-side query
    // always silently returns zero rows regardless of real data.
    const { count: referralCount } = await supabase
        .from('referrals')
        .select('*', { count: 'exact', head: true })
        .eq('referrer_id', userId);

    return { ...(profile || {}), role: roleData?.role || 'client', referral_count: referralCount || 0 };
};

/**
 * Update a user's profile fields
 * Only fields present in the 'profiles' table are allowed.
 */
export const updateUserProfile = async (userId, fields) => {
    const allowedFields = ['full_name', 'phone'];
    const sanitized = {};

    for (const key of allowedFields) {
        if (fields[key] !== undefined) {
            sanitized[key] = typeof fields[key] === 'string' ? fields[key].trim() : fields[key];
        }
    }

    // 'referred_by' is stored as a UUID, but users pass the short referral_code string.
    // We need to look up the referrer's actual UUID from their referral_code first.
    if (fields.referred_by !== undefined) {
        const { data: referrer, error: referrerError } = await supabase
            .from('profiles')
            .select('id')
            .eq('referral_code', fields.referred_by.trim().toUpperCase())
            .single();

        if (referrerError || !referrer) {
            const err = new Error('Invalid referral code. No user found with that code.');
            err.statusCode = 400;
            throw err;
        }

        // Prevent self-referral
        if (referrer.id === userId) {
            const err = new Error('You cannot refer yourself.');
            err.statusCode = 400;
            throw err;
        }

        sanitized.referred_by = referrer.id;
    }

    const { data: existingProfile, error: lookupError } = await supabase
        .from('profiles')
        .select('id, referral_code')
        .eq('id', userId)
        .maybeSingle();

    if (lookupError) throw lookupError;

    let updatedRow;
    if (!existingProfile) {
        const { data, error } = await supabase
            .from('profiles')
            .upsert(
                [{
                    id: userId,
                    ...sanitized,
                    credit_inr: 0,
                    referral_code: buildDefaultReferralCode(userId),
                }],
                { onConflict: 'id' }
            )
            .select()
            .single();

        if (error) throw error;
        updatedRow = data;
    } else {
        const updatePayload = {
            ...sanitized,
            updated_at: new Date().toISOString(),
        };
        if (!existingProfile.referral_code) {
            updatePayload.referral_code = buildDefaultReferralCode(userId);
        }

        const { data, error } = await supabase
            .from('profiles')
            .update(updatePayload)
            .eq('id', userId)
            .select()
            .single();

        if (error) throw error;
        updatedRow = data;
    }

    const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();

    return { ...updatedRow, role: roleData?.role || 'client' };
};

/**
 * Link a practitioner slug to a user account (Admin only)
 */
export const linkPractitionerSlug = async (userId, slug) => {
    const { data, error } = await supabase
        .from('profiles')
        .update({ practitioner_slug: slug, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select()
        .maybeSingle();

    if (error) throw error;
    if (!data) {
        const notFoundError = new Error('User profile not found. Make sure you passed a valid User Account ID!');
        notFoundError.statusCode = 404;
        throw notFoundError;
    }
    return data;
};

/**
 * Delete a user's own account (customer only)
 * Manually removes dependent rows first to avoid FK constraint errors,
 * then deletes the auth user via the admin API.
 */
export const deleteUserAccount = async (userId) => {
    // 1. Delete the user's bookings (as client)
    const { error: bookingsError } = await supabase
        .from('bookings')
        .delete()
        .eq('client_id', userId);
    if (bookingsError) throw bookingsError;

    // 2. Delete the user's role row
    const { error: roleError } = await supabase
        .from('user_roles')
        .delete()
        .eq('user_id', userId);
    if (roleError) throw roleError;

    // 3. Delete the profile row
    const { error: profileError } = await supabase
        .from('profiles')
        .delete()
        .eq('id', userId);
    if (profileError) throw profileError;

    // 4. Delete the auth user
    const { error: authError } = await supabase.auth.admin.deleteUser(userId);
    if (authError) throw authError;
};

/**
 * Get appointments for a specific user (client_id)
 */
export const getUserAppointments = async (userId, filters = {}) => {
    const page = Math.max(1, parseInt(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(filters.limit) || 10));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
        .from('bookings')
        .select('*', { count: 'exact' })
        .eq('client_id', userId)
        .order('scheduled_at', { ascending: false });

    if (filters.status) {
        query = query.eq('status', filters.status);
    }

    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) throw error;

    // The practitioner's WhatsApp number is only shared with a client once
    // they have at least one confirmed (or completed) booking with them —
    // it's not part of the public practitioner listing, so it has to be
    // fetched and attached here rather than coming from the bookings table.
    const slugsAllowed = [...new Set(
        data.filter((b) => ['confirmed', 'completed'].includes(b.status) && b.practitioner_slug)
            .map((b) => b.practitioner_slug)
    )];

    if (slugsAllowed.length > 0) {
        const { data: practitioners } = await supabase
            .from('practitioners')
            .select('slug, whatsapp_number')
            .in('slug', slugsAllowed);

        const whatsappBySlug = Object.fromEntries(
            (practitioners || []).map((p) => [p.slug, p.whatsapp_number])
        );

        data.forEach((b) => {
            if (['confirmed', 'completed'].includes(b.status) && b.practitioner_slug) {
                b.practitioner_whatsapp_number = whatsappBySlug[b.practitioner_slug] || null;
            }
        });
    }

    // Attach order breakdown details (non-refundable booking fee / tax) when available
    const orderIds = [...new Set(data.map((b) => b.razorpay_order_id).filter(Boolean))];
    if (orderIds.length > 0) {
        const { data: ordersData } = await supabase
            .from('orders')
            .select('razorpay_order_id, details')
            .in('razorpay_order_id', orderIds);

        const orderDetailsByOrderId = Object.fromEntries(
            (ordersData || []).map((o) => [o.razorpay_order_id, o.details || {}])
        );

        data.forEach((b) => {
            const details = orderDetailsByOrderId[b.razorpay_order_id];
            if (details) {
                b.booking_fee_inr = Number(details.booking_fee_inr ?? 0);
                b.tax_inr = Number(details.tax_inr ?? 0);
            }
        });
    }

    return { data, pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
};

import {
    issueGuestVerification,
    verifyGuestChallenge,
    signGuestSessionToken,
    findBookingsForEmail,
    findAuthUserByEmail,
    convertGuestToRegisteredUser,
    normalizeEmail,
} from '../models/guest.model.js';
import { getEventBookings } from '../models/event.model.js';

const resolveSiteUrl = (req) => {
    try {
        if (req.headers.origin) return req.headers.origin;
        if (req.headers.referer) return new URL(req.headers.referer).origin;
    } catch (_) {}
    return process.env.FRONTEND_URL || process.env.SITE_URL || 'https://www.kusala.in';
};

/**
 * POST /api/auth/guest/send-code
 * Sends a 6-digit verification code and magic link to the guest's email address.
 */
export const sendGuestCode = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ error: 'Email address is required.' });

        const result = await issueGuestVerification({
            email,
            purpose: 'guest_login',
            siteUrl: resolveSiteUrl(req),
        });

        res.status(200).json({
            message: 'Verification code sent to your email.',
            email: result.email,
            expiresInSeconds: result.expiresInSeconds,
        });
    } catch (err) {
        console.error('sendGuestCode error:', err);
        res.status(err.statusCode || 500).json({
            error: err.message || 'Failed to send verification code.',
            ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
        });
    }
};

/**
 * POST /api/auth/guest/verify
 * Verifies either the 6-digit OTP or one-time magic link token and returns a scoped Guest Session Token.
 */
export const verifyGuestAccess = async (req, res) => {
    try {
        const { email, otp, token } = req.body;
        const verified = await verifyGuestChallenge({
            email,
            otp,
            token,
            purpose: 'guest_login',
        });

        const guestToken = signGuestSessionToken({
            email: verified.email,
            userId: verified.userId,
        });

        const { bookings } = await findBookingsForEmail(verified.email, verified.userId);
        let confirmedEventCount = 0;
        try {
            const evtBookings = await getEventBookings({ userId: verified.userId, email: verified.email });
            confirmedEventCount = (evtBookings || []).filter(
                (b) => b.booking_status === 'CONFIRMED' || b.payment_status === 'SUCCESS'
            ).length;
        } catch (_) {}
        const authUser = await findAuthUserByEmail(verified.email);

        res.status(200).json({
            message: 'Email verified successfully.',
            guestToken,
            email: verified.email,
            isGuestAccount: authUser ? authUser.app_metadata?.is_guest === true : true,
            bookingsCount: bookings.length + confirmedEventCount,
        });
    } catch (err) {
        console.error('verifyGuestAccess error:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Failed to verify guest access.' });
    }
};

/**
 * POST /api/auth/guest/complete-signup
 * Verifies the 6-digit signup confirmation code sent to a guest's email and converts
 * their guest account into a permanent registered account while preserving all bookings.
 */
export const completeGuestSignup = async (req, res) => {
    try {
        const { email, otp, password, name, phone } = req.body;
        if (!email || !otp || !password) {
            return res.status(400).json({ error: 'Email, verification code, and password are required.' });
        }

        const verified = await verifyGuestChallenge({
            email,
            otp,
            purpose: 'guest_signup',
        });

        const result = await convertGuestToRegisteredUser({
            userId: verified.userId,
            email: verified.email,
            password,
            name,
            phone,
        });

        res.status(200).json(result);
    } catch (err) {
        console.error('completeGuestSignup error:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Failed to complete registration.' });
    }
};

/**
 * GET /api/guest/bookings
 * Returns all bookings belonging to the verified guest email (protected by requireGuestAuth).
 */
export const getGuestBookings = async (req, res) => {
    try {
        const email = normalizeEmail(req.guest?.email);
        const { bookings, userId } = await findBookingsForEmail(email, req.guest?.userId);
        let eventBookings = [];
        try {
            const rawEvents = await getEventBookings({ userId, email });
            eventBookings = (rawEvents || []).filter(
                (b) => b.booking_status === 'CONFIRMED' || b.payment_status === 'SUCCESS'
            );
        } catch (evtErr) {
            console.warn('getGuestBookings event fetch fallback:', evtErr.message);
        }
        const authUser = await findAuthUserByEmail(email);

        res.status(200).json({
            email,
            isGuestAccount: authUser ? authUser.app_metadata?.is_guest === true : true,
            bookings,
            eventBookings,
        });
    } catch (err) {
        console.error('getGuestBookings error:', err);
        res.status(500).json({ error: 'Failed to load guest bookings.' });
    }
};

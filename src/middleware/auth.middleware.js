import { supabase, supabaseAuth } from '../config/supabase.js';
import { verifyGuestSessionToken } from '../models/guest.model.js';

/**
 * requireAuth - verifies the Bearer JWT token
 * Attaches req.user for downstream use
 */
export const requireAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
        }

        const token = authHeader.split(' ')[1];
        const { data: { user }, error } = await supabaseAuth.auth.getUser(token);

        if (error || !user) {
            return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
        }

        // Fetch and attach role to the request user object
        const { data: roleData } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id)
            .single();

        // Check profile status
        const { data: profileData } = await supabase
            .from('profiles')
            .select('status')
            .eq('id', user.id)
            .maybeSingle();

        if (profileData?.status === 'inactive') {
            return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
        }

        req.user = { ...user, role: roleData?.role };
        next();
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error in auth middleware' });
    }
};

/**
 * requireRole - checks if the authenticated user has one of the allowed roles
 * Must be used AFTER requireAuth middleware
 * @param {...string} roles - allowed roles e.g. requireRole('admin', 'practitioner')
 */
export const requireRole = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                error: `Forbidden: requires one of [${roles.join(', ')}] role`
            });
        }
        next();
    };
};

/**
 * optionalAuth - extracts user if valid Bearer token provided, but doesn't block guests
 */
export const optionalAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next();
        }

        const token = authHeader.split(' ')[1];
        const { data: { user }, error } = await supabaseAuth.auth.getUser(token);
        if (!error && user) {
            const { data: roleData } = await supabase
                .from('user_roles')
                .select('role')
                .eq('user_id', user.id)
                .single();

            const { data: profileData } = await supabase
                .from('profiles')
                .select('full_name, phone')
                .eq('id', user.id)
                .maybeSingle();

            req.user = {
                ...user,
                role: roleData?.role,
                full_name: profileData?.full_name,
                phone: profileData?.phone,
            };
        }
    } catch {
        // Continue gracefully
    }
    next();
};

/**
 * requireGuestAuth - verifies a signed Guest Session Token (`Authorization: Guest <token>` or `X-Guest-Token`)
 */
export const requireGuestAuth = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || '';
        const headerToken = req.headers['x-guest-token'];
        let token = null;

        if (authHeader.startsWith('Guest ')) {
            token = authHeader.slice(6).trim();
        } else if (typeof headerToken === 'string' && headerToken.trim()) {
            token = headerToken.trim();
        }

        if (!token) {
            return res.status(401).json({ error: 'Guest verification required. Please verify your email.' });
        }

        const decoded = verifyGuestSessionToken(token);
        if (!decoded) {
            return res.status(401).json({ error: 'Your guest session has expired. Please verify your email again.' });
        }

        req.guest = {
            email: decoded.email,
            userId: decoded.userId || null,
        };
        next();
    } catch (error) {
        res.status(401).json({ error: 'Invalid guest session.' });
    }
};

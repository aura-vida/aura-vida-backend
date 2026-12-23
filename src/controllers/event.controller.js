import {
    listEvents,
    getEventById,
    createEventRecord,
    updateEventRecord,
    deleteEventRecord,
    createEventBookingOrder,
    verifyEventPaymentAndConfirm,
    getEventBookings,
    getEventBookingById,
    hasUserBookedEvent,
} from '../models/event.model.js';
import { resolveOrCreateGuestUser } from '../models/guest.model.js';

/**
 * GET /events or /api/events
 * List all active events from the database with pricing breakdown
 */
export const getEventsList = async (req, res) => {
    try {
        const events = await listEvents();
        res.status(200).json({ events });
    } catch (err) {
        console.error('getEventsList error:', err);
        res.status(500).json({ error: 'Failed to retrieve events' });
    }
};

/**
 * GET /events/admin/all or /api/events/admin/all
 * Admin: list all events (including inactive) from the database
 */
export const getAdminEventsList = async (req, res) => {
    try {
        const events = await listEvents({ includeInactive: true });
        res.status(200).json({ events });
    } catch (err) {
        console.error('getAdminEventsList error:', err);
        res.status(500).json({ error: 'Failed to retrieve events' });
    }
};

/**
 * GET /events/:id or /api/events/:id
 * Get single event details with pricing breakdown
 */
export const getEventDetail = async (req, res) => {
    try {
        const { id } = req.params;
        const includeInactive = req.user?.role === 'admin';
        const event = await getEventById(id, { includeInactive });
        if (!event) {
            return res.status(404).json({ error: `Event '${id}' not found` });
        }
        res.status(200).json({ event });
    } catch (err) {
        console.error('getEventDetail error:', err);
        res.status(500).json({ error: 'Failed to retrieve event details' });
    }
};

/**
 * POST /events or /api/events
 * Admin: create a new event in the database
 */
export const createEvent = async (req, res) => {
    try {
        const event = await createEventRecord(req.body);
        res.status(201).json({ event });
    } catch (err) {
        console.error('createEvent error:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Failed to create event' });
    }
};

/**
 * PATCH /events/:id or /api/events/:id
 * Admin: update an existing event in the database
 */
export const updateEvent = async (req, res) => {
    try {
        const event = await updateEventRecord(req.params.id, req.body);
        res.status(200).json({ event });
    } catch (err) {
        console.error('updateEvent error:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update event' });
    }
};

/**
 * DELETE /events/:id or /api/events/:id
 * Admin: delete (or soft-deactivate with ?soft=true) an event
 */
export const deleteEvent = async (req, res) => {
    try {
        const soft = req.query.soft === 'true';
        const result = await deleteEventRecord(req.params.id, { soft });
        res.status(200).json(result);
    } catch (err) {
        console.error('deleteEvent error:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Failed to delete event' });
    }
};

/**
 * POST /events/bookings/create-order or /api/events/bookings/create-order
 * Create Razorpay order for an event booking (Authenticated users or Guests with email)
 */
export const createOrder = async (req, res) => {
    try {
        const { eventId, customerName, customerEmail, customerPhone, ticketQuantity, dietaryRequirements, sessionSlot } = req.body;

        if (!eventId) {
            return res.status(400).json({ error: 'eventId is required' });
        }

        // Validate ticket quantity (must be positive integer between 1 and 20)
        const parsedQuantity = parseInt(ticketQuantity, 10) || 1;
        if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1 || parsedQuantity > 20) {
            return res.status(400).json({ error: 'ticketQuantity must be an integer between 1 and 20.' });
        }

        const isGuest = !req.user;
        let userId;
        let email;
        let name;
        let phone;

        if (req.user) {
            email = customerEmail || req.user.email;
            if (!email) {
                return res.status(400).json({
                    error: 'customerEmail is required to book an event.',
                });
            }
            userId = req.user.id;
            name = customerName || req.user.name || req.user.full_name || 'Member';
            phone = customerPhone || req.user.phone || '';
        } else {
            const resolved = await resolveOrCreateGuestUser({
                email: customerEmail,
                name: customerName,
                phone: customerPhone,
            });
            userId = resolved.userId;
            email = resolved.email;
            name = String(customerName || '').trim() || email.split('@')[0] || 'Guest';
            phone = String(customerPhone || '').trim();
        }

        const result = await createEventBookingOrder({
            eventId,
            customerName: name,
            customerEmail: email,
            customerPhone: phone,
            ticketQuantity: parsedQuantity,
            dietaryRequirements: typeof dietaryRequirements === 'string' ? dietaryRequirements.trim() : '',
            sessionSlot: typeof sessionSlot === 'string' ? sessionSlot.trim() : '',
            isGuest,
            userId,
        });

        res.status(200).json(result);
    } catch (err) {
        console.error('createEventOrder error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({ error: err.message || 'Failed to create event booking order' });
    }
};

/**
 * GET /events/bookings/status/:eventId or /api/events/bookings/status/:eventId
 * Check if the authenticated user has already booked a specific event
 */
export const getBookingStatus = async (req, res) => {
    try {
        const { eventId } = req.params;
        const userId = req.user?.id || null;
        const email = req.user?.email || null;

        if (!userId && !email) {
            return res.status(401).json({ error: 'Authentication required to check booking status' });
        }

        const status = await hasUserBookedEvent({ eventId, userId, email });
        res.status(200).json(status);
    } catch (err) {
        console.error('getBookingStatus error:', err);
        res.status(500).json({ error: 'Failed to check booking status' });
    }
};

/**
 * POST /events/bookings/verify-payment or /api/events/bookings/verify-payment
 * Verify Razorpay payment signature and confirm booking
 */
export const verifyPayment = async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({
                error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
            });
        }

        const userId = req.user?.id || null;

        const result = await verifyEventPaymentAndConfirm({
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            userId,
        });

        res.status(200).json(result);
    } catch (err) {
        console.error('verifyEventPayment error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({ error: err.message || 'Payment verification failed' });
    }
};

/**
 * GET /events/bookings or /api/events/bookings
 * Get bookings for the authenticated user, or all if admin
 */
export const listBookings = async (req, res) => {
    try {
        const isAdmin = req.user?.role === 'admin';
        const userId = req.user?.id || null;
        const email = req.user?.email || null;

        if (!userId && !email && !isAdmin) {
            return res.status(401).json({ error: 'Authentication required to view booking history' });
        }

        const bookings = await getEventBookings({ userId, email, isAdmin });
        res.status(200).json({ bookings });
    } catch (err) {
        console.error('listEventBookings error:', err);
        res.status(500).json({ error: 'Failed to retrieve event bookings' });
    }
};

/**
 * GET /events/bookings/:id or /api/events/bookings/:id
 * Get single booking by ID
 */
export const getBooking = async (req, res) => {
    try {
        const { id } = req.params;
        const booking = await getEventBookingById(id);

        if (!booking) {
            return res.status(404).json({ error: 'Event booking not found' });
        }

        // Check ownership if user is logged in and not admin
        if (req.user && req.user.role !== 'admin') {
            const isOwner = booking.user_id === req.user.id || booking.customer_email === req.user.email;
            if (!isOwner) {
                return res.status(403).json({ error: 'Forbidden' });
            }
        }

        res.status(200).json({ booking });
    } catch (err) {
        console.error('getBooking error:', err);
        res.status(500).json({ error: 'Failed to retrieve event booking' });
    }
};


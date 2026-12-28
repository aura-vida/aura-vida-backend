import express from 'express';
import {
    getEventsList,
    getAdminEventsList,
    getEventDetail,
    createEvent,
    updateEvent,
    deleteEvent,
    createOrder,
    verifyPayment,
    listBookings,
    getBooking,
    getBookingStatus,
} from '../controllers/event.controller.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.middleware.js';

const router = express.Router();

// ── Event Information & Catalog (Database-driven) ────────────
router.get('/', getEventsList);
router.get('/admin/all', requireAuth, requireRole('admin'), getAdminEventsList);
router.post('/', requireAuth, requireRole('admin'), createEvent);

// ── Event Booking & Razorpay Flow ────────────────────────────
// Note: Specific routes are defined before `/:id` to prevent route collision
router.post('/bookings/create-order', optionalAuth, createOrder);
router.post('/bookings/verify-payment', optionalAuth, verifyPayment);
router.get('/bookings/status/:eventId', requireAuth, getBookingStatus);
router.get('/bookings', requireAuth, listBookings);
router.get('/bookings/:id', optionalAuth, getBooking);

// ── Specific Event Details & Admin Mutations ─────────────────
router.get('/:id', optionalAuth, getEventDetail);
router.patch('/:id', requireAuth, requireRole('admin'), updateEvent);
router.delete('/:id', requireAuth, requireRole('admin'), deleteEvent);

export default router;


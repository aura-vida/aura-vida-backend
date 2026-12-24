import express from 'express';
import {
    sendGuestCode,
    verifyGuestAccess,
    completeGuestSignup,
    getGuestBookings,
    submitGuestReview,
} from '../controllers/guest.controller.js';
import { requireGuestAuth } from '../middleware/auth.middleware.js';

const router = express.Router();

router.post('/auth/guest/send-code', sendGuestCode);
router.post('/auth/guest/verify', verifyGuestAccess);
router.post('/auth/guest/complete-signup', completeGuestSignup);
router.get('/guest/bookings', requireGuestAuth, getGuestBookings);
router.post('/guest/reviews', requireGuestAuth, submitGuestReview);

export default router;

import express from 'express';
import * as contactController from '../controllers/contact.controller.js';
import { optionalAuth } from '../middleware/auth.middleware.js';

const router = express.Router();

/**
 * @swagger
 * /api/contact:
 *   post:
 *     summary: Submit a contact enquiry or support query (CONTACT)
 *     tags: [Contact]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, message]
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               category:
 *                 type: string
 *               subject:
 *                 type: string
 *               message:
 *                 type: string
 *               type:
 *                 type: string
 *                 description: Optional enquiry type (e.g. query, waitlist)
 *     responses:
 *       201:
 *         description: Enquiry submitted and emailed successfully
 */
router.post('/', optionalAuth, contactController.submitEnquiry);

export default router;


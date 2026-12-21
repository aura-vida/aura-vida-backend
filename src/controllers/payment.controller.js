import {
    createRazorpayOrder,
    verifyPaymentSignature,
    markOrderPaidAndConfirmBooking,
    verifyWebhookSignature,
    createRefund,
    reconcilePayments,
} from '../models/payment.model.js';
import { supabase } from '../config/supabase.js';
import { getPractitionerBySlug } from '../models/practitioner.model.js';
import { getServiceById } from '../models/service.model.js';
import { istToUtcIso } from '../utils/timezone.js';
import { resolveCoupon } from '../models/coupon.model.js';
import { resolveOrCreateGuestUser } from '../models/guest.model.js';

// Configurable GST/tax toggle. Temporarily set to false to disable GST/tax platform-wide.
// To re-enable in the future, set ENABLE_GST = true or set ENABLE_GST=true in environment variables.
export const ENABLE_GST = process.env.ENABLE_GST === 'true'; // defaults to false (disabled)
export const ORIGINAL_SESSION_TAX_RATE = 0.05;
export const SESSION_TAX_RATE = ENABLE_GST ? ORIGINAL_SESSION_TAX_RATE : 0;
export const BOOKING_FEE_INR = 99;

// ─── Helper: fetch profile full_name for client_name denorm ──────────────────
const getProfileName = async (userId) => {
    const { data } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', userId)
        .single();
    return data?.full_name || null;
};

// ─── PAY-001: Create Razorpay Order ──────────────────────────────────────────
// No booking is created here. The booking is only persisted once payment is
// verified (see markOrderPaidAndConfirmBooking) so that abandoned/failed
// checkouts never leave a registered appointment behind.
export const createOrder = async (req, res) => {
    try {
        const {
            service_id, practitioner_slug, date, time,
            mode = 'offline', pin, meeting_location,
            group_size = 1, attendees = [], coupon_code,
            space_id, duration_hours = 1,
            guest_email, guest_name, guest_phone,
        } = req.body;

        if (!service_id || !practitioner_slug || !date || !time) {
            return res.status(400).json({ error: 'service_id, practitioner_slug, date, and time are required.' });
        }

        const isGuestCheckout = !req.user;
        let effectiveUserId;
        let effectiveEmail;

        if (req.user) {
            if (req.user.role !== 'client') {
                return res.status(403).json({ error: 'Forbidden: requires [client] role' });
            }
            effectiveUserId = req.user.id;
            effectiveEmail = (req.user.email || '').trim().toLowerCase();
        } else {
            const resolved = await resolveOrCreateGuestUser({
                email: guest_email,
                name: guest_name,
                phone: guest_phone,
            });
            effectiveUserId = resolved.userId;
            effectiveEmail = resolved.email;
        }

        // `date`/`time` are always IST wall-clock (this platform is India-only) —
        // convert to the correct UTC instant rather than treating them as UTC.
        const scheduled_at = istToUtcIso(date, time);

        // 1. Fetch denormalized fields the eventual booking row requires
        const [practitioner, service, profileName] = await Promise.all([
            getPractitionerBySlug(practitioner_slug),
            getServiceById(service_id),
            getProfileName(effectiveUserId),
        ]);
        const clientName = profileName || (guest_name ? String(guest_name).trim() : null) || effectiveEmail.split('@')[0] || 'Guest';

        // 2. Compute amount based on selected mode (studio, online, centre, host) and group size.
        const size = Math.max(1, group_size || 1);
        const normalizedMode = (mode || '').toLowerCase();
        let privatePrice = 0;
        let groupPricePerPerson = 0;

        if (normalizedMode === 'studio') {
            privatePrice = Number(practitioner.price_studio_private) || 0;
            groupPricePerPerson = Number(practitioner.price_studio_group) || 0;
        } else if (normalizedMode === 'online') {
            privatePrice = Number(practitioner.price_online_private) || 0;
            groupPricePerPerson = Number(practitioner.price_online_group) || 0;
        } else if (normalizedMode === 'centre') {
            privatePrice = Number(practitioner.price_centre_private) || 0;
            groupPricePerPerson = Number(practitioner.price_centre_group) || 0;
        } else if (normalizedMode === 'host') {
            privatePrice = Number(practitioner.price_host_private) || 0;
            groupPricePerPerson = Number(practitioner.price_host_group) || 0;
        }

        let originalSubtotalInr = 0;
        if (size > 1 && groupPricePerPerson > 0) {
            originalSubtotalInr = groupPricePerPerson * size;
        } else if (size === 1 && privatePrice > 0) {
            originalSubtotalInr = privatePrice;
        } else if (size > 1 && privatePrice > 0) {
            originalSubtotalInr = privatePrice + Math.round(privatePrice * 0.6) * (size - 1);
        } else {
            const fallbackInr = practitioner.price_inr || 0;
            originalSubtotalInr = fallbackInr + Math.round(fallbackInr * 0.6) * Math.max(0, size - 1);
        }

        // Admin-managed coupon (see coupon.model.js) — eligibility rules
        // (first-booking-only, minimum booking amount) re-validated here
        // regardless of any earlier /api/coupons/validate preview call,
        // since that endpoint is never trusted as the source of truth.
        let couponCode = null;
        let discountPercent = 0;
        if (coupon_code) {
            const coupon = await resolveCoupon(coupon_code, effectiveUserId, originalSubtotalInr);
            couponCode = coupon.code;
            discountPercent = Number(coupon.discount_percent);
        }
        const discountInr = Math.round(originalSubtotalInr * discountPercent / 100);
        const subtotalInr = originalSubtotalInr - discountInr; // post-coupon, pre-tax

        // ─── 2b. Compute partner space fee if booking at partner centre ──────
        let spaceSubtotalInr = 0;
        let spaceGstInr = 0;
        let spacePricingSnapshot = null;

        if (normalizedMode === 'centre') {
            let spaceData = null;
            if (space_id) {
                const { data } = await supabase
                    .from('partner_spaces')
                    .select('*')
                    .eq('id', space_id)
                    .maybeSingle();
                spaceData = data;
            }
            if (!spaceData && meeting_location?.address) {
                const { data } = await supabase
                    .from('partner_spaces')
                    .select('*')
                    .ilike('space_name', `%${meeting_location.address}%`)
                    .maybeSingle();
                spaceData = data;
            }

            const spaceName = spaceData?.space_name || meeting_location?.address || '';
            const spaceType = spaceData?.space_type || '';
            const combined = `${spaceType} ${spaceName}`.toLowerCase();

            let spaceCategory = null;
            if (combined.includes('hour')) spaceCategory = 'hour_space';
            else if (combined.includes('eclipse')) spaceCategory = 'eclipse';
            else if (combined.includes('bohemiso')) spaceCategory = 'bohemiso';

            const hours = Math.max(1, Math.round(Number(duration_hours) || 1));
            const count = Math.max(1, Math.round(Number(group_size) || 1));

            let hourlyRate = 0;
            if (spaceCategory === 'hour_space') {
                const [y, m, d] = (date || '').split('-').map(Number);
                const dateObj = new Date(y, m - 1, d);
                const isSunday = dateObj.getDay() === 0;
                if (isSunday) {
                    hourlyRate = count <= 2 ? 1100 : count <= 4 ? 1485 : 1650;
                } else {
                    hourlyRate = count <= 2 ? 825 : count <= 4 ? 1100 : 1485;
                }
            } else if (spaceCategory === 'eclipse') {
                hourlyRate = count <= 5 ? 1500 : 3000;
            } else if (spaceCategory === 'bohemiso') {
                hourlyRate = 1500;
            }

            if (hourlyRate > 0) {
                spaceSubtotalInr = hourlyRate * hours;
                spaceGstInr = ENABLE_GST ? Math.round(spaceSubtotalInr * 0.18) : 0;
                spacePricingSnapshot = {
                    space_id: spaceData?.id || space_id || null,
                    space_name: spaceName || 'Partner Space',
                    space_type: spaceCategory,
                    hourly_rate: hourlyRate,
                    duration_hours: hours,
                    space_subtotal_inr: spaceSubtotalInr,
                    space_gst_inr: spaceGstInr,
                    total_space_cost_inr: spaceSubtotalInr + spaceGstInr,
                };
            }
        }

        // Flat tax on the (post-coupon) session subtotal + flat non-refundable booking fee
        // once per booking (never discounted by percentage coupons).
        const taxInr = ENABLE_GST ? Math.round(subtotalInr * SESSION_TAX_RATE) : 0;
        const bookingFeeInr = BOOKING_FEE_INR;
        const totalInr = subtotalInr + taxInr + spaceSubtotalInr + spaceGstInr + bookingFeeInr;
        const amountPaise = Math.round(totalInr * 100);

        // 3. Fetch referral credit for authenticated customer (never for unauthenticated guest checkouts)
        let profile = null;
        if (!isGuestCheckout) {
            const { data: profileData } = await supabase
                .from('profiles')
                .select('full_name, credit_inr')
                .eq('id', effectiveUserId)
                .maybeSingle();
            profile = profileData;
        }

        const referralCredit = Number(profile?.credit_inr ?? 0);

        // 4. Create the Razorpay order, stashing the full booking payload on
        // the `orders` row so it can be materialized into `bookings` on
        // successful payment verification — never before.
        const result = await createRazorpayOrder({
            amountPaise,
            subtotalInr,
            taxInr,
            originalSubtotalInr,
            spaceSubtotalInr,
            spaceGstInr,
            bookingFeeInr,
            couponCode,
            discountPercent,
            discountInr,
            serviceId: service_id,
            serviceName: service.name || 'Kusala Session',
            groupSize: size,
            customer: {
                name: profile?.full_name || clientName || '',
                email: effectiveEmail || '',
                phone: (isGuestCheckout ? String(guest_phone || '').trim() : req.user?.phone || '') || '',
                userId: effectiveUserId,
                isGuest: isGuestCheckout,
            },
            referralCredit,
            bookingPayload: {
                client_id: effectiveUserId,
                client_name: clientName,
                practitioner_slug,
                practitioner_name: practitioner.name,
                item_id: service_id,
                amount: amountPaise,
                currency: 'INR',
                mode,
                scheduled_at,
                group_size: size,
                attendees: attendees || [],
                meeting_location: meeting_location || null,
                pin: pin || null,
                space_pricing_snapshot: spacePricingSnapshot || null,
                guest_email: isGuestCheckout ? effectiveEmail : null,
                is_guest: isGuestCheckout,
            },
        });

        res.status(201).json({
            orderId: result.orderId,
            amount: result.amount,
            currency: result.currency,
            keyId: result.keyId,
            itemName: result.itemName,
            groupSize: result.groupSize,
            creditAppliedInr: result.creditAppliedInr,
            originalSubtotalInr,
            subtotalInr,
            taxInr,
            taxRate: SESSION_TAX_RATE,
            spaceSubtotalInr,
            spaceGstInr,
            bookingFeeInr,
            totalInr,
            couponCode,
            discountPercent,
            discountInr,
        });
    } catch (err) {
        console.error('createOrder error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({ error: err.message || 'Failed to create payment order' });
    }
};

// ─── PAY-002: Verify Payment (called by frontend after Razorpay modal closes) ─
export const verifyPayment = async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({ error: 'razorpay_order_id, razorpay_payment_id and razorpay_signature are all required.' });
        }

        const valid = verifyPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);

        if (!valid) {
            return res.status(400).json({ error: 'Payment signature verification failed. Payment may be fraudulent.' });
        }

        const { alreadyProcessed } = await markOrderPaidAndConfirmBooking(razorpay_order_id, razorpay_payment_id);

        res.status(200).json({
            verified: true,
            alreadyProcessed,
            message: alreadyProcessed ? 'Payment was already recorded.' : 'Payment verified. Booking confirmed!',
        });
    } catch (err) {
        console.error('verifyPayment error:', err);
        res.status(500).json({ error: err.message || 'Failed to verify payment' });
    }
};

// ─── PAY-003: Razorpay Webhook (background fallback) ─────────────────────────
// Razorpay calls this automatically when a payment completes/fails.
// Acts as a safety net if the customer closes the browser before frontend verify runs.
export const handleWebhook = async (req, res) => {
    try {
        console.log('🔔 [WEBHOOK] Received event from Razorpay...');
        // req.rawBody is set by express.raw() middleware on this route
        const rawBody = req.rawBody;
        const receivedSig = req.headers['x-razorpay-signature'];

        if (!verifyWebhookSignature(rawBody, receivedSig)) {
            console.error('❌ [WEBHOOK] Invalid signature match!');
            return res.status(400).json({ error: 'Invalid webhook signature.' });
        }

        const event = req.body;
        const eventType = event?.event;

        console.log(`✅ [WEBHOOK] Valid signature. Event Type: ${eventType}`);

        if (eventType === 'payment.captured') {
            console.log('✅ [WEBHOOK] Found payment.captured event. Attempting database update...');
            const payment = event.payload?.payment?.entity;
            if (payment?.order_id && payment?.id) {
                await markOrderPaidAndConfirmBooking(payment.order_id, payment.id);
                console.log(`✅ [WEBHOOK] Successfully recorded payment for order ${payment.order_id}!`);
            } else {
                console.log('⚠️ [WEBHOOK] Missing order_id or payment_id in the payload entity.');
            }
        }

        // Always respond 200 quickly to Razorpay to avoid retries
        res.status(200).json({ received: true });
    } catch (err) {
        console.error('handleWebhook error:', err);
        // Still respond 200 to avoid Razorpay sending the webhook again unnecessarily
        res.status(200).json({ received: true });
    }
};

// ─── PAY-004: Refund Payment ─────────────────────────────────────────────────
export const refundPayment = async (req, res) => {
    try {
        const { booking_id, reason } = req.body;
        if (!booking_id) return res.status(400).json({ error: 'booking_id is required.' });

        const refund = await createRefund(booking_id, reason || 'requested_by_customer');

        res.status(200).json({
            message: 'Refund initiated successfully.',
            refund_id: refund.id,
            amount_refunded_inr: refund.amount / 100,
            non_refundable_tax_inr: refund.non_refundable_tax_inr,
            status: refund.status,
        });
    } catch (err) {
        console.error('refundPayment error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({ error: err.message || 'Failed to initiate refund' });
    }
};

// ─── PAY-005: Reconcile local orders against Razorpay's own payment records ──
// Admin-triggered audit: pulls Razorpay's actual captured payments for a date
// range and cross-checks them against our `orders` table — the source the
// admin dashboard's revenue figures are read from. Self-heals any payment
// Razorpay captured but that never got marked paid locally (both the client
// verify call and the webhook failing is rare, but this is the safety net
// for it), and flags anything it can't safely auto-fix for manual review.
export const reconcilePaymentsHandler = async (req, res) => {
    try {
        const { from, to } = req.query;

        // Default to the last 48 hours if no range is given.
        const toUnix = to ? Math.floor(new Date(to).getTime() / 1000) : Math.floor(Date.now() / 1000);
        const fromUnix = from
            ? Math.floor(new Date(from).getTime() / 1000)
            : toUnix - 48 * 60 * 60;

        if (Number.isNaN(fromUnix) || Number.isNaN(toUnix)) {
            return res.status(400).json({ error: 'from/to must be valid dates.' });
        }

        const results = await reconcilePayments({ fromUnix, toUnix });
        res.status(200).json({
            message: 'Reconciliation complete.',
            range: { from: new Date(fromUnix * 1000).toISOString(), to: new Date(toUnix * 1000).toISOString() },
            ...results,
        });
    } catch (err) {
        console.error('reconcilePaymentsHandler error:', err);
        const status = err.statusCode || 500;
        res.status(status).json({ error: err.message || 'Failed to reconcile payments' });
    }
};

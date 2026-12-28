import crypto from 'crypto';
import { supabase } from '../config/supabase.js';
import { sendEmail } from '../services/email.service.js';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

// Configurable GST percentage (temporarily disabled platform-wide)
// To re-enable in the future, set ENABLE_GST = true or set ENABLE_GST=true in environment variables.
export const ENABLE_GST = process.env.ENABLE_GST === 'true'; // defaults to false (disabled)
export const ORIGINAL_EVENT_GST_PERCENTAGE = process.env.EVENT_GST_PERCENTAGE
    ? Number(process.env.EVENT_GST_PERCENTAGE)
    : 5;
export const EVENT_GST_PERCENTAGE = ENABLE_GST ? ORIGINAL_EVENT_GST_PERCENTAGE : 0;
export const BOOKING_FEE_INR = 99;

// ─── Initial Seed Catalog (used ONLY if public.events migration hasn't run yet) ──
const LEGACY_SEED_EVENTS = {
    'the-gut-feeling': {
        id: 'the-gut-feeling',
        title: 'The Gut Feeling',
        subtitle: 'A curated gut wellness workshop with Johann Arora and Janvi Chitalia',
        badge: 'Curated Gut Wellness Workshop',
        guide: {
            name: 'Johann Arora & Janvi Chitalia',
            craft: 'Craniosacral & Yoga Therapy · Integrative Gut Microbiome Nutrition',
            photo: '/images/events/johann-arora.jpg',
        },
        guides: [
            {
                name: 'Johann Arora',
                craft: 'Craniosacral Therapist & Celebrity Yoga Therapist',
                photo: '/images/events/johann-arora.jpg',
            },
            {
                name: 'Janvi Chitalia',
                craft: 'Integrative Gut Microbiome Coach & Functional Medicine Nutritionist',
                photo: '/images/events/janvi-chitalia.png',
            },
        ],
        description: `Ever noticed that stress shows up in your stomach first? Your gut and your nervous system are in constant conversation, and when one is unsettled, the other feels it. Learning to listen to both can change how you eat, breathe and feel.\n\nJoin Johann Arora, a craniosacral therapist and celebrity yoga therapist, and Janvi Chitalia, an integrative gut microbiome coach and functional medicine nutritionist, for a slow, hands-on morning exploring gut health through the body and the plate. You'll leave with simple practices to calm your system and a clearer, kinder way of eating for your gut. Then we'll sit down together for a Sattvic lunch.`,
        schedule: {
            date: 'Sunday, 17th January 2027',
            isoDate: '2027-01-17',
            time: '11:00 AM – 12:30 PM, followed by a Sattvic lunch',
            duration: '90 minutes + Sattvic lunch',
            venue: 'Aum Wellness, Worli, Mumbai',
            status: 'Limited Seats Available',
        },
        pricing: {
            basePriceInr: 2500,
            currency: 'INR',
        },
        expectSections: [
            {
                title: 'With Johann: the body',
                items: [
                    "How the gut and brain are connected, including the vagus nerve, the gut's own nervous system and the stress response",
                    'A gentle contraction and softening practice to release held tension',
                    'Diaphragm awareness, and how the way we breathe connects to the emotions we hold',
                    'Somatic pendulation, a simple way to work with discomfort without forcing it',
                    'A rest and digest meditation to close',
                ],
            },
            {
                title: 'With Janvi: the plate',
                items: [
                    'Your gut microbiome, simply explained',
                    'Everyday foods that feed and calm your gut',
                    'How what you eat shapes sleep, mood and stress',
                    'Building a better relationship with food, without rigid diet plans',
                    'Habits that last, and how to handle lapses',
                ],
            },
            {
                title: 'Followed by',
                items: [
                    'A Sattvic lunch: light, seasonal and gut-friendly',
                ],
            },
        ],
        whatToExpect: [
            "How the gut and brain are connected, including the vagus nerve, the gut's own nervous system and the stress response",
            'A gentle contraction and softening practice to release held tension',
            'Diaphragm awareness, and how the way we breathe connects to the emotions we hold',
            'Somatic pendulation, a simple way to work with discomfort without forcing it',
            'A rest and digest meditation to close',
            'Your gut microbiome, simply explained',
            'Everyday foods that feed and calm your gut',
            'How what you eat shapes sleep, mood and stress',
            'Building a better relationship with food, without rigid diet plans',
            'Habits that last, and how to handle lapses',
            'A Sattvic lunch: light, seasonal and gut-friendly',
        ],
        goodToKnow: [
            'No prior experience needed.',
            'Wear comfortable clothing; you may be lying down or sitting on a mat.',
            'Please let us know about any dietary requirements when you book.',
        ],
        image: '/images/events/johann-arora.jpg',
    },
    'read-the-cards-trust-yourself': {
        id: 'read-the-cards-trust-yourself',
        title: 'Read the Cards. Trust Yourself.',
        subtitle: 'A live tarot taster with Vandana Melwani',
        badge: '60-Minute Live Tarot Taster',
        guide: {
            name: 'Vandana Melwani',
            craft: 'Tarot Reader on Kuśala',
            slug: 'vandana-melwani',
            photo: '/images/events/vandana-melwani.jpg',
        },
        description: `Tarot isn't about predicting the future. It's a way to pause, reflect and hear what you already know. With the right guidance, anyone can learn to read the cards.\n\nJoin Vandana Melwani, a tarot reader on Kuśala, for a live 60-minute taster session. You'll experience how she teaches before committing to a full course, and leave with a feel for how the cards can become a tool for clarity and self-reflection.`,
        schedule: {
            date: 'Wednesday, 27th January 2027',
            isoDate: '2027-01-27',
            time: '7:00 PM – 8:00 PM',
            duration: '60 minutes',
            venue: 'Online',
            status: 'Limited Seats Available',
        },
        pricing: {
            basePriceInr: 499,
            currency: 'INR',
        },
        expectSections: [
            {
                title: 'During the live session',
                items: [
                    'A short introduction to tarot and how a reading works',
                    'A first look at the Major Arcana, the cards at the heart of the deck',
                    'A live demonstration of a simple 3-card spread',
                    'Time for your questions',
                    "An overview of the full learning path, so you can decide if it's right for you",
                ],
            },
            {
                title: 'The full path (optional, after the taster)',
                items: [
                    'Month 1: Major Arcana & 3-card spreads, a standalone 4-week module, ₹2,499',
                    'Months 2–4: optional, ₹2,499 per month',
                    'Full 4-month track: ₹8,999',
                ],
            },
        ],
        whatToExpect: [
            'A short introduction to tarot and how a reading works',
            'A first look at the Major Arcana, the cards at the heart of the deck',
            'A live demonstration of a simple 3-card spread',
            'Time for your questions',
            "An overview of the full learning path, so you can decide if it's right for you",
        ],
        goodToKnow: [
            'No prior experience needed.',
            'Joining link shared after booking.',
        ],
        image: '/images/events/vandana-melwani.jpg',
        video: '/videos/events/tarot-taster-vandana-web.mp4',
    },
    'the-art-of-unwinding': {
        id: 'the-art-of-unwinding',
        title: 'The Art of Unwinding',
        subtitle: 'The Human Reset and Resonance Experience by Kuśala, with Dr Drashti Shah and Sonique Soul',
        badge: '2-Hour Reset & Sound Bath',
        guide: {
            name: 'Dr Drashti Shah & Sonique Soul',
            craft: 'Fascia Health & Physiotherapy · Sound Healing Resonance',
            photo: '/images/events/dr-drashti-shah.jpg',
        },
        guides: [
            {
                name: 'Dr Drashti Shah',
                craft: 'Fascia Health Specialist & Physiotherapist',
                photo: '/images/events/dr-drashti-shah.jpg',
            },
            {
                name: 'Sonique Soul',
                craft: 'Sound Healers & Gong Resonance Collective',
                photo: '/images/events/sonique-soul.jpg',
            },
        ],
        description: `Hours at a desk, long commutes, carrying stress in your shoulders and hips: our bodies hold on to more than we realise. Much of that tension settles deep in the pelvis and the fascia around it, quietly shaping how we stand, sit, breathe and feel.\n\nJoin Dr Drashti Shah, a fascia health specialist and physiotherapist, and the sound healers of Sonique Soul for a two-hour reset that works on two levels. First, you'll release physical tension through guided pelvic tilt work. Then you'll let your nervous system settle with a deep sound bath. You'll leave with a few simple movements to keep using at home, and the feeling of having finally switched off.`,
        schedule: {
            date: 'Saturday, 30th January 2027',
            isoDate: '2027-01-30',
            time: '11:00 AM – 1:00 PM',
            duration: '2 hours',
            venue: 'The Quorum, Lower Parel, Mumbai',
            status: 'Limited Seats Available',
        },
        pricing: {
            basePriceInr: 2500,
            currency: 'INR',
        },
        expectSections: [
            {
                title: 'With Dr Drashti: the body',
                items: [
                    'Why tension collects in the pelvis, hips and lower back, and how fascia plays a part',
                    'Guided pelvic tilt work to gently realign and release',
                    'Simple posture and movement cues you can use every day',
                    'Time for your questions',
                ],
            },
            {
                title: 'With Sonique Soul: the resonance',
                items: [
                    'A deep sound bath with gongs and other healing instruments',
                    'Guided rest to let the body absorb the work and the mind quieten',
                ],
            },
        ],
        whatToExpect: [
            'Why tension collects in the pelvis, hips and lower back, and how fascia plays a part',
            'Guided pelvic tilt work to gently realign and release',
            'Simple posture and movement cues you can use every day',
            'Time for your questions',
            'A deep sound bath with gongs and other healing instruments',
            'Guided rest to let the body absorb the work and the mind quieten',
        ],
        goodToKnow: [
            'No prior experience needed.',
            'Wear comfortable clothing you can move and lie down in.',
            'Mats provided.',
        ],
        image: '/images/events/dr-drashti-shah.jpg',
    },
    'breathe-release-return': {
        id: 'breathe-release-return',
        title: 'Breathe. Release. Return.',
        subtitle: 'A guided breathwork workshop with Neelam Chheda',
        badge: '2-Hour Breathwork Workshop',
        guide: {
            name: 'Neelam Chheda',
            craft: 'Breathwork & Elemental Healing',
            slug: 'neelam-chheda',
            photo: '/images/journal/neelam-chheda.jpg',
        },
        description: `Most of us carry more than we realise: tension in the body, a mind that won’t settle, emotions we never found time to feel. Breathwork gives your body a safe, simple way to let go.\n\nJoin Neelam Chheda, a breathwork guide who works with all five elements, for a 2-hour workshop. You’ll learn the technique, then be guided through a deep breathwork journey. You’ll leave feeling lighter, calmer and more connected to yourself.`,
        schedule: {
            date: 'Sunday, 6 December 2026',
            isoDate: '2026-12-06',
            time: '11:00 AM – 1:00 PM',
            duration: '2 hours',
            venue: 'Eclipse Wellbeing – Yoga Studio, Santacruz (West), Mumbai',
            status: 'The event is now over.',
        },
        pricing: {
            basePriceInr: 2500,
            currency: 'INR',
        },
        whatToExpect: [
            'A short introduction to breathwork and what may come up, such as tingling, emotion, laughter or stillness.',
            'A step-by-step demonstration of the technique.',
            'A guided breathwork journey with music.',
            'Deep relaxation to bring you back gently.',
            'A short sharing circle.',
            'Two simple practices to take home: The 40 CCB breath (1 minute a round), and a daily solar plexus balance exercise (1 to 2 minutes).',
        ],
        goodToKnow: [
            'No prior experience needed.',
            'Wear comfortable clothes and bring a water bottle.',
            'Eye covers are provided.',
            'Not suitable for people who are pregnant or have epilepsy, heart conditions or recent surgery.',
            'Please message us before booking if you\'re unsure about suitability.',
        ],
        image: '/images/journal/neelam-chheda.jpg',
    },
};

/**
 * Dynamically calculates the pricing breakdown for an event based on its base price
 * and the configured GST rate.
 */
export const calculateEventPrice = (basePriceInr, gstPercent = EVENT_GST_PERCENTAGE, quantity = 1) => {
    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    const unitPrice = Number(basePriceInr);
    const base = unitPrice * qty;
    const bookingFeeInr = BOOKING_FEE_INR;
    const gstRate = ENABLE_GST ? Number(gstPercent) : 0;
    const gstAmount = ENABLE_GST ? Math.round((base * gstRate) / 100) : 0;
    const totalAmount = base + gstAmount + bookingFeeInr;
    const amountPaise = totalAmount * 100;

    return {
        unitPrice,
        ticketQuantity: qty,
        baseAmount: base,
        bookingFeeInr,
        gstPercentage: gstRate,
        gstAmount,
        totalAmount,
        amountPaise,
        currency: 'INR',
    };
};

/**
 * Detects missing-table errors so the app gracefully falls back to the initial
 * seed data only while a fresh database has not yet run `create_events_table.sql`.
 */
const isMissingEventsTableError = (err) => {
    const msg = String(err?.message || '').toLowerCase();
    return ['PGRST205', '42P01'].includes(err?.code) ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist');
};

const generateEventSlug = (title) =>
    String(title || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

const buildScheduleFromRow = (row) => {
    if (!row) return null;
    const sessionOptions = Array.isArray(row.session_options) && row.session_options.length > 0
        ? row.session_options
        : undefined;
    return {
        date: row.schedule_date || '',
        isoDate: row.iso_date ? String(row.iso_date).slice(0, 10) : '',
        time: row.schedule_time || '',
        ...(sessionOptions ? { sessionOptions } : {}),
        duration: row.duration || '',
        venue: row.venue || '',
        status: row.status_label || 'Limited Seats Available',
    };
};

const mapDbRowToEvent = (row) => {
    if (!row) return null;
    const basePriceInr = Number(row.base_price_inr ?? row.pricing?.basePriceInr ?? 0);
    const currency = row.currency || row.pricing?.currency || 'INR';
    const sessionOptions = Array.isArray(row.session_options) && row.session_options.length > 0
        ? row.session_options
        : (Array.isArray(row.schedule?.sessionOptions) && row.schedule.sessionOptions.length > 0
            ? row.schedule.sessionOptions
            : undefined);

    const expectSections = Array.isArray(row.expect_sections) && row.expect_sections.length > 0
        ? row.expect_sections
        : (Array.isArray(row.expectSections) && row.expectSections.length > 0 ? row.expectSections : undefined);

    const guides = Array.isArray(row.guides) && row.guides.length > 0 ? row.guides : undefined;

    return {
        id: row.id,
        title: row.title,
        subtitle: row.subtitle || '',
        ...(row.badge ? { badge: row.badge } : {}),
        guide: row.guide || {},
        ...(guides ? { guides } : {}),
        description: row.description || '',
        schedule: {
            date: row.schedule_date ?? row.schedule?.date ?? '',
            isoDate: row.iso_date ? String(row.iso_date).slice(0, 10) : (row.schedule?.isoDate ?? ''),
            time: row.schedule_time ?? row.schedule?.time ?? '',
            ...(sessionOptions ? { sessionOptions } : {}),
            duration: row.duration ?? row.schedule?.duration ?? '',
            venue: row.venue ?? row.schedule?.venue ?? '',
            status: row.status_label ?? row.schedule?.status ?? 'Limited Seats Available',
        },
        pricing: {
            basePriceInr,
            currency,
        },
        ...(expectSections ? { expectSections } : {}),
        whatToExpect: Array.isArray(row.what_to_expect)
            ? row.what_to_expect
            : (Array.isArray(row.whatToExpect) ? row.whatToExpect : []),
        goodToKnow: Array.isArray(row.good_to_know)
            ? row.good_to_know
            : (Array.isArray(row.goodToKnow) ? row.goodToKnow : []),
        image: row.image || '',
        ...(row.video ? { video: row.video } : {}),
        sortOrder: Number(row.sort_order ?? 0),
        isActive: row.is_active !== false,
        pricingBreakdown: calculateEventPrice(basePriceInr, EVENT_GST_PERCENTAGE),
    };
};

const mapPayloadToDbRow = (payload = {}, { isCreate = false } = {}) => {
    const row = {};
    if (isCreate) {
        const slug = String(payload.id || payload.slug || generateEventSlug(payload.title || '')).trim();
        if (!slug) {
            throw Object.assign(new Error('id or title is required to generate an event slug.'), { statusCode: 400 });
        }
        row.id = slug;
    }

    if (payload.title !== undefined) row.title = String(payload.title).trim();
    if (payload.subtitle !== undefined) row.subtitle = String(payload.subtitle ?? '').trim();
    if (payload.badge !== undefined) row.badge = payload.badge ? String(payload.badge).trim() : null;
    if (payload.description !== undefined) row.description = String(payload.description ?? '');
    if (payload.guide !== undefined) row.guide = payload.guide || {};
    if (payload.guides !== undefined) row.guides = Array.isArray(payload.guides) ? payload.guides : [];

    const sched = payload.schedule || {};
    if (payload.schedule_date !== undefined || sched.date !== undefined) {
        row.schedule_date = String(payload.schedule_date ?? sched.date ?? '').trim();
    }
    if (payload.iso_date !== undefined || sched.isoDate !== undefined) {
        const iso = String(payload.iso_date ?? sched.isoDate ?? '').trim();
        row.iso_date = iso || null;
    }
    if (payload.schedule_time !== undefined || sched.time !== undefined) {
        row.schedule_time = String(payload.schedule_time ?? sched.time ?? '').trim();
    }
    if (payload.session_options !== undefined || sched.sessionOptions !== undefined) {
        const opts = payload.session_options ?? sched.sessionOptions;
        row.session_options = Array.isArray(opts) ? opts : [];
    }
    if (payload.duration !== undefined || sched.duration !== undefined) {
        row.duration = String(payload.duration ?? sched.duration ?? '').trim();
    }
    if (payload.venue !== undefined || sched.venue !== undefined) {
        row.venue = String(payload.venue ?? sched.venue ?? '').trim();
    }
    if (payload.status_label !== undefined || sched.status !== undefined) {
        row.status_label = String(payload.status_label ?? sched.status ?? 'Limited Seats Available').trim();
    }

    const pricing = payload.pricing || {};
    if (payload.base_price_inr !== undefined || pricing.basePriceInr !== undefined) {
        const price = Number(payload.base_price_inr ?? pricing.basePriceInr);
        if (Number.isNaN(price) || price < 0) {
            throw Object.assign(new Error('basePriceInr must be a non-negative number.'), { statusCode: 400 });
        }
        row.base_price_inr = price;
    }
    if (payload.currency !== undefined || pricing.currency !== undefined) {
        row.currency = String(payload.currency ?? pricing.currency ?? 'INR').trim().toUpperCase();
    }

    if (payload.expect_sections !== undefined || payload.expectSections !== undefined) {
        const sections = payload.expect_sections ?? payload.expectSections;
        row.expect_sections = Array.isArray(sections) ? sections : [];
    }
    if (payload.what_to_expect !== undefined || payload.whatToExpect !== undefined) {
        const items = payload.what_to_expect ?? payload.whatToExpect;
        row.what_to_expect = Array.isArray(items) ? items : [];
    }
    if (payload.good_to_know !== undefined || payload.goodToKnow !== undefined) {
        const items = payload.good_to_know ?? payload.goodToKnow;
        row.good_to_know = Array.isArray(items) ? items : [];
    }

    if (payload.image !== undefined) row.image = String(payload.image ?? '').trim();
    if (payload.video !== undefined) row.video = payload.video ? String(payload.video).trim() : null;
    if (payload.sort_order !== undefined || payload.sortOrder !== undefined) {
        row.sort_order = Number(payload.sort_order ?? payload.sortOrder ?? 0) || 0;
    }
    if (payload.is_active !== undefined || payload.isActive !== undefined) {
        row.is_active = Boolean(payload.is_active ?? payload.isActive);
    }

    return row;
};

/**
 * Lists events from the database (`public.events`), ordered cleanly.
 * Falls back to LEGACY_SEED_EVENTS only if the events table migration hasn't been applied yet.
 */
export const listEvents = async ({ includeInactive = false } = {}) => {
    try {
        let query = supabase
            .from('events')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('iso_date', { ascending: true })
            .order('created_at', { ascending: false });

        if (!includeInactive) {
            query = query.eq('is_active', true);
        }

        const { data, error } = await query;
        if (error) throw error;
        return (data || []).map(mapDbRowToEvent);
    } catch (err) {
        if (!isMissingEventsTableError(err)) throw err;
        console.warn('[EVENT MODEL] public.events table not found; serving legacy seed fallback:', err.message);
        return Object.values(LEGACY_SEED_EVENTS).map(mapDbRowToEvent);
    }
};

/**
 * Fetches a single event by ID from the database (`public.events`).
 */
export const getEventById = async (eventId, { includeInactive = false } = {}) => {
    if (!eventId) return null;
    try {
        let query = supabase
            .from('events')
            .select('*')
            .eq('id', eventId);

        if (!includeInactive) {
            query = query.eq('is_active', true);
        }

        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        return data ? mapDbRowToEvent(data) : null;
    } catch (err) {
        if (!isMissingEventsTableError(err)) throw err;
        console.warn('[EVENT MODEL] public.events table not found; checking legacy seed fallback:', err.message);
        const seed = LEGACY_SEED_EVENTS[eventId];
        return seed ? mapDbRowToEvent(seed) : null;
    }
};

/**
 * Admin: creates a new event in `public.events`.
 */
export const createEventRecord = async (payload) => {
    if (!payload?.title || !String(payload.title).trim()) {
        throw Object.assign(new Error('Event title is required.'), { statusCode: 400 });
    }
    const row = mapPayloadToDbRow(payload, { isCreate: true });
    const { data, error } = await supabase
        .from('events')
        .insert([row])
        .select()
        .single();
    if (error) {
        if (error.code === '23505') {
            throw Object.assign(new Error(`An event with ID '${row.id}' already exists.`), { statusCode: 409 });
        }
        throw error;
    }
    return mapDbRowToEvent(data);
};

/**
 * Admin: updates an existing event in `public.events`.
 */
export const updateEventRecord = async (eventId, payload) => {
    const patch = mapPayloadToDbRow(payload, { isCreate: false });
    if (Object.keys(patch).length === 0) {
        throw Object.assign(new Error('No valid event fields provided for update.'), { statusCode: 400 });
    }
    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('events')
        .update(patch)
        .eq('id', eventId)
        .select()
        .maybeSingle();
    if (error) throw error;
    if (!data) {
        throw Object.assign(new Error(`Event '${eventId}' not found.`), { statusCode: 404 });
    }
    return mapDbRowToEvent(data);
};

/**
 * Admin: deletes (or soft-deactivates) an event in `public.events`.
 */
export const deleteEventRecord = async (eventId, { soft = false } = {}) => {
    if (soft) {
        return updateEventRecord(eventId, { is_active: false });
    }
    const { data, error } = await supabase
        .from('events')
        .delete()
        .eq('id', eventId)
        .select()
        .maybeSingle();
    if (error) throw error;
    if (!data) {
        throw Object.assign(new Error(`Event '${eventId}' not found.`), { statusCode: 404 });
    }
    return { deleted: true, id: eventId };
};

const attachSchedulesToBookings = async (bookings) => {
    if (!Array.isArray(bookings) || bookings.length === 0) return bookings;
    const eventIds = [...new Set(bookings.map((b) => b.event_id).filter(Boolean))];
    if (eventIds.length === 0) return bookings;

    const scheduleById = new Map();
    try {
        const { data, error } = await supabase
            .from('events')
            .select('id, schedule_date, iso_date, schedule_time, session_options, duration, venue, status_label')
            .in('id', eventIds);
        if (error) throw error;
        (data || []).forEach((row) => {
            scheduleById.set(row.id, buildScheduleFromRow(row));
        });
    } catch (err) {
        if (isMissingEventsTableError(err)) {
            eventIds.forEach((id) => {
                if (LEGACY_SEED_EVENTS[id]?.schedule) {
                    scheduleById.set(id, LEGACY_SEED_EVENTS[id].schedule);
                }
            });
        }
    }

    return bookings.map((b) => {
        const sched = scheduleById.get(b.event_id);
        return sched ? { ...b, event_schedule: sched } : b;
    });
};

// ─── Helper: Razorpay REST Call ──────────────────────────────────────────────
const razorpayRequest = async (path, method = 'POST', body = null) => {
    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
        throw Object.assign(new Error('Razorpay credentials are not configured in environment.'), { statusCode: 503 });
    }
    const auth = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
        method,
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
        throw Object.assign(new Error(data?.error?.description || 'Razorpay API error'), { statusCode: 502 });
    }
    return data;
};

/**
 * Checks if a user already has a CONFIRMED booking for a specific event.
 * Matches by userId or customerEmail.
 */
export const hasUserBookedEvent = async ({ eventId, userId = null, email = null }) => {
    if (!eventId || (!userId && !email)) {
        return { isBooked: false, totalTickets: 0, booking: null, bookings: [] };
    }

    const normalizedEmail = email ? email.trim().toLowerCase() : null;

    try {
        let query = supabase
            .from('event_bookings')
            .select('*')
            .eq('event_id', eventId)
            .eq('booking_status', 'CONFIRMED');

        if (userId && normalizedEmail) {
            query = query.or(`user_id.eq.${userId},customer_email.eq.${normalizedEmail}`);
        } else if (userId) {
            query = query.eq('user_id', userId);
        } else if (normalizedEmail) {
            query = query.eq('customer_email', normalizedEmail);
        }

        const { data, error } = await query;
        if (error) throw error;
        if (data && data.length > 0) {
            const totalTickets = data.reduce((acc, b) => acc + (Number(b.ticket_quantity) || 1), 0);
            return { isBooked: true, totalTickets, booking: data[0], bookings: data };
        }
    } catch (err) {
        console.warn('[EVENT MODEL] Error in hasUserBookedEvent event_bookings check, trying fallback:', err.message);
    }

    // Fallback check against orders table
    try {
        let query = supabase
            .from('orders')
            .select('*')
            .eq('item_id', eventId)
            .eq('status', 'paid');

        if (normalizedEmail) {
            query = query.eq('customer_email', normalizedEmail);
        }

        const { data, error } = await query;
        if (!error && data && data.length > 0) {
            const mapped = data.map((d) => ({
                id: d.id,
                event_id: d.item_id,
                event_name: d.item_name,
                user_id: d.details?.user_id || userId,
                customer_name: d.customer_name,
                customer_email: d.customer_email,
                customer_phone: d.customer_phone,
                ticket_quantity: Number(d.details?.ticket_quantity) || 1,
                ticket_price: Number(d.details?.ticket_price) || Math.round((d.details?.base_amount || 2500) / (d.details?.ticket_quantity || 1)),
                base_amount: Number(d.details?.base_amount) || 2500,
                gst_percentage: Number(d.details?.gst_percentage) || 5,
                gst_amount: Number(d.details?.gst_amount) || 125,
                total_amount: Number(d.details?.total_amount) || 2625,
                currency: d.currency || 'INR',
                razorpay_order_id: d.razorpay_order_id,
                razorpay_payment_id: d.razorpay_payment_id,
                payment_status: 'SUCCESS',
                booking_status: 'CONFIRMED',
                created_at: d.created_at,
                updated_at: d.updated_at || d.created_at,
            }));
            const totalTickets = mapped.reduce((acc, b) => acc + (b.ticket_quantity || 1), 0);
            return { isBooked: true, totalTickets, booking: mapped[0], bookings: mapped };
        }
    } catch (err) {
        console.warn('[EVENT MODEL] Error in fallback orders check:', err.message);
    }

    return { isBooked: false, totalTickets: 0, booking: null, bookings: [] };
};

/**
 * Creates a Razorpay order for an event booking, persists initial booking as PENDING.
 * Supports multiple tickets per order.
 */
export const createEventBookingOrder = async ({
    eventId,
    customerName = '',
    customerEmail,
    customerPhone = '',
    ticketQuantity = 1,
    dietaryRequirements = '',
    sessionSlot = '',
    isGuest = false,
    userId = null,
}) => {
    const event = await getEventById(eventId);
    if (!event) {
        throw Object.assign(new Error(`Event '${eventId}' not found.`), { statusCode: 404 });
    }

    if (event.schedule?.isoDate) {
        const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        if (todayIst > event.schedule.isoDate) {
            throw Object.assign(new Error('The event is now over.'), { statusCode: 400 });
        }
    }

    const normalizedEmail = String(customerEmail || '').trim().toLowerCase();
    if (!normalizedEmail) {
        throw Object.assign(new Error('customerEmail is required.'), { statusCode: 400 });
    }
    const cleanName = String(customerName || '').trim() || normalizedEmail.split('@')[0] || 'Guest';
    const cleanPhone = String(customerPhone || '').trim();

    const qty = Math.max(1, parseInt(ticketQuantity, 10) || 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
        throw Object.assign(new Error('ticketQuantity must be an integer between 1 and 20.'), { statusCode: 400 });
    }

    const pricing = calculateEventPrice(event.pricing.basePriceInr, EVENT_GST_PERCENTAGE, qty);

    const cleanedDietary = typeof dietaryRequirements === 'string' ? dietaryRequirements.trim() : '';
    const allowedSessions = Array.isArray(event.schedule?.sessionOptions) ? event.schedule.sessionOptions : [];
    let cleanedSessionSlot = typeof sessionSlot === 'string' ? sessionSlot.trim() : '';
    if (allowedSessions.length > 0 && !allowedSessions.includes(cleanedSessionSlot)) {
        cleanedSessionSlot = allowedSessions[0];
    }

    // Create order with Razorpay
    const receipt = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const razorpayOrder = await razorpayRequest('/orders', 'POST', {
        amount: pricing.amountPaise,
        currency: 'INR',
        receipt,
        notes: {
            event_id: event.id,
            event_name: event.title,
            customer_name: cleanName,
            customer_email: normalizedEmail,
            customer_phone: cleanPhone,
            is_guest: isGuest ? 'true' : 'false',
            ticket_quantity: String(pricing.ticketQuantity),
            ticket_price: String(pricing.unitPrice),
            base_amount: String(pricing.baseAmount),
            booking_fee_inr: String(pricing.bookingFeeInr),
            gst_amount: String(pricing.gstAmount),
            total_amount: String(pricing.totalAmount),
            ...(cleanedSessionSlot ? { session_slot: cleanedSessionSlot } : {}),
            ...(cleanedDietary ? { dietary_requirements: cleanedDietary.slice(0, 250) } : {}),
        },
    });

    const bookingRow = {
        event_id: event.id,
        event_name: event.title,
        user_id: userId,
        customer_name: cleanName,
        customer_email: normalizedEmail,
        customer_phone: cleanPhone,
        ticket_quantity: pricing.ticketQuantity,
        ticket_price: pricing.unitPrice,
        base_amount: pricing.baseAmount,
        gst_percentage: pricing.gstPercentage,
        gst_amount: pricing.gstAmount,
        total_amount: pricing.totalAmount,
        currency: 'INR',
        razorpay_order_id: razorpayOrder.id,
        payment_status: 'PENDING',
        booking_status: 'PENDING',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };

    let savedBooking = null;

    try {
        // Primary persistence: event_bookings table
        const { data, error } = await supabase
            .from('event_bookings')
            .insert([bookingRow])
            .select()
            .single();

        if (error) throw error;
        savedBooking = data;
    } catch (dbErr) {
        console.warn('[EVENT MODEL] Could not insert into event_bookings, falling back to orders table:', dbErr.message);

        // Fallback persistence to existing orders table if migration not yet applied in Supabase
        await supabase
            .from('orders')
            .insert([{
                razorpay_order_id: razorpayOrder.id,
                amount: pricing.amountPaise,
                currency: 'INR',
                item_id: event.id,
                item_name: event.title,
                item_type: 'event',
                customer_name: cleanName,
                customer_email: normalizedEmail,
                customer_phone: cleanPhone,
                details: {
                    user_id: userId,
                    is_guest: Boolean(isGuest),
                    ticket_quantity: pricing.ticketQuantity,
                    ticket_price: pricing.unitPrice,
                    base_amount: pricing.baseAmount,
                    booking_fee_inr: pricing.bookingFeeInr,
                    gst_percentage: pricing.gstPercentage,
                    gst_amount: pricing.gstAmount,
                    total_amount: pricing.totalAmount,
                    event_id: event.id,
                    event_name: event.title,
                    ...(cleanedSessionSlot ? { session_slot: cleanedSessionSlot } : {}),
                    ...(cleanedDietary ? { dietary_requirements: cleanedDietary } : {}),
                },
                status: 'created',
            }])
            .then();

        savedBooking = { id: razorpayOrder.id, booking_fee_inr: pricing.bookingFeeInr, ...bookingRow };
    }

    if (savedBooking && savedBooking.booking_fee_inr === undefined) {
        savedBooking.booking_fee_inr = pricing.bookingFeeInr;
    }

    return {
        orderId: razorpayOrder.id,
        amount: pricing.amountPaise,
        currency: 'INR',
        keyId: RAZORPAY_KEY_ID,
        pricing,
        event: {
            id: event.id,
            title: event.title,
            subtitle: event.subtitle,
            schedule: event.schedule,
        },
        booking: savedBooking,
    };
};

/**
 * Verifies Razorpay payment signature and marks the event booking CONFIRMED.
 */
export const verifyEventPaymentAndConfirm = async ({ razorpay_order_id, razorpay_payment_id, razorpay_signature, userId = null }) => {
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        throw Object.assign(new Error('razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.'), { statusCode: 400 });
    }

    // 1. Verify HMAC signature
    if (!RAZORPAY_KEY_SECRET) {
        throw Object.assign(new Error('Razorpay secret not configured.'), { statusCode: 503 });
    }

    const expected = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

    if (expected !== razorpay_signature) {
        throw Object.assign(new Error('Invalid payment signature.'), { statusCode: 400 });
    }

    const now = new Date().toISOString();

    // 2. Fetch and update in event_bookings
    let booking = null;

    try {
        const { data: existing, error: fetchErr } = await supabase
            .from('event_bookings')
            .select('*')
            .eq('razorpay_order_id', razorpay_order_id)
            .maybeSingle();

        if (existing) {
            // Guard: Idempotency
            if (existing.booking_status === 'CONFIRMED') {
                return { alreadyConfirmed: true, booking: existing };
            }

            const updateFields = {
                razorpay_payment_id,
                payment_status: 'SUCCESS',
                booking_status: 'CONFIRMED',
                updated_at: now,
            };
            if (!existing.user_id && userId) {
                updateFields.user_id = userId;
            }

            const { data: updated, error: updateErr } = await supabase
                .from('event_bookings')
                .update(updateFields)
                .eq('razorpay_order_id', razorpay_order_id)
                .select()
                .single();

            if (!updateErr && updated) {
                booking = updated;
            }
        }
    } catch (e) {
        console.warn('[EVENT MODEL] event_bookings update failed, checking orders table fallback:', e.message);
    }

    // Also update orders table if present
    await supabase
        .from('orders')
        .update({
            razorpay_payment_id,
            status: 'paid',
            paid_at: now,
        })
        .eq('razorpay_order_id', razorpay_order_id)
        .then();

    if (!booking) {
        // Reconstruct from orders table or static event if event_bookings table wasn't available
        const { data: ord } = await supabase
            .from('orders')
            .select('*')
            .eq('razorpay_order_id', razorpay_order_id)
            .maybeSingle();

        const evt = await getEventById(ord?.item_id, { includeInactive: true });
        const qty = Number(ord?.details?.ticket_quantity) || 1;
        const unitPrice = Number(ord?.details?.ticket_price) || Math.round((Number(ord?.details?.base_amount) || evt?.pricing?.basePriceInr || 0) / qty);
        booking = {
            id: ord?.id || razorpay_order_id,
            event_id: ord?.item_id || evt?.id || '',
            event_name: ord?.item_name || evt?.title || 'Kuśala Workshop',
            user_id: ord?.details?.user_id || userId || null,
            customer_name: ord?.customer_name || 'Guest',
            customer_email: ord?.customer_email || '',
            customer_phone: ord?.customer_phone || '',
            ticket_quantity: qty,
            ticket_price: unitPrice,
            base_amount: Number(ord?.details?.base_amount) || (unitPrice * qty),
            booking_fee_inr: ord?.details?.booking_fee_inr !== undefined
                ? Number(ord.details.booking_fee_inr)
                : Math.max(0, Number(ord?.details?.total_amount || 0) - (Number(ord?.details?.base_amount) || (unitPrice * qty)) - Number(ord?.details?.gst_amount || 0)),
            gst_percentage: Number(ord?.details?.gst_percentage) || 5,
            gst_amount: Number(ord?.details?.gst_amount) || 0,
            total_amount: Number(ord?.details?.total_amount) || (unitPrice * qty),
            currency: 'INR',
            razorpay_order_id,
            razorpay_payment_id,
            payment_status: 'SUCCESS',
            booking_status: 'CONFIRMED',
            created_at: ord?.created_at || now,
            updated_at: now,
        };
    } else {
        booking.ticket_quantity = Number(booking.ticket_quantity) || 1;
        booking.ticket_price = Number(booking.ticket_price) || Math.round(Number(booking.base_amount) / booking.ticket_quantity);
        if (booking.booking_fee_inr === undefined) {
            booking.booking_fee_inr = Math.max(
                0,
                Number(booking.total_amount) - Number(booking.base_amount) - Number(booking.gst_amount || 0)
            );
        }
    }

    const evtCheck = await getEventById(booking?.event_id, { includeInactive: true });
    // Fetch session_slot & is_guest from orders fallback or Razorpay order notes when applicable
    let sessionSlot = null;
    let isGuestBooking = false;
    try {
        const { data: ordMeta } = await supabase
            .from('orders')
            .select('details')
            .eq('razorpay_order_id', razorpay_order_id)
            .maybeSingle();
        sessionSlot = ordMeta?.details?.session_slot || null;
        isGuestBooking = Boolean(ordMeta?.details?.is_guest);
        if (!sessionSlot && evtCheck?.schedule?.sessionOptions?.length) {
            const rzpOrder = await razorpayRequest(`/orders/${razorpay_order_id}`, 'GET');
            sessionSlot = rzpOrder?.notes?.session_slot || null;
            if (rzpOrder?.notes?.is_guest === 'true') isGuestBooking = true;
        }
        if (sessionSlot && booking) booking.session_slot = sessionSlot;
    } catch (_) {
        // non-blocking
    }

    // 3. Send email confirmation to customer
    try {
        const evt = evtCheck || await getEventById(booking.event_id, { includeInactive: true });
        const ticketQty = Number(booking.ticket_quantity) || 1;
        const ticketUnit = Number(booking.ticket_price) || Math.round(Number(booking.base_amount) / ticketQty);
        const bookingFeeInr = Number(booking.booking_fee_inr ?? 0);
        const goodToKnowItems = Array.isArray(evt?.goodToKnow) && evt.goodToKnow.length > 0
            ? evt.goodToKnow
            : ['Wear comfortable clothing.', 'Please arrive 10–15 minutes early to settle in.'];
        const timeDisplay = sessionSlot || evt?.schedule?.time || '';
        const dateDisplay = evt?.schedule?.date || '';
        const durationDisplay = evt?.schedule?.duration ? ` (${evt.schedule.duration})` : '';
        const venueDisplay = evt?.schedule?.venue || '';
        const guideDisplay = evt?.guide?.name
            ? `${evt.guide.name}${evt.guide.craft ? ` (${evt.guide.craft})` : ''}`
            : 'Kuśala Guide';
        const frontendBase = (process.env.FRONTEND_URL || process.env.SITE_URL || 'https://www.kusala.in').replace(/\/+$/, '');
        const guestLoginUrl = `${frontendBase}/guest-login?email=${encodeURIComponent(booking.customer_email)}`;
        const guestSection = isGuestBooking
            ? `<div style="margin-top: 20px; padding: 16px; border-radius: 14px; background-color: #f0fdfa; border: 1px solid #ccfbf1; text-align: center;">
                   <p style="margin: 0 0 12px 0; font-size: 13px; color: #334155;">Booked as a guest? Access your workshop ticket without a password using Guest Login, or create a permanent account anytime with this email.</p>
                   <a href="${guestLoginUrl}" style="display: inline-block; background: #ffffff; color: #0f766e; border: 1px solid #0f766e; padding: 10px 20px; border-radius: 9999px; font-weight: 600; font-size: 13px; text-decoration: none;">View Booking via Guest Login</a>
               </div>`
            : '';

        await sendEmail({
            to: booking.customer_email,
            subject: `[Kusala] Workshop Booking Confirmed – ${booking.event_name}`,
            html: `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 20px; color: #1e293b; background-color: #f8fafc;">
                    <div style="text-align: center; margin-bottom: 24px;">
                        <h1 style="color: #0f172a; margin: 0; font-size: 26px; font-weight: 600;">Kuśala</h1>
                        <p style="color: #0d9488; font-size: 13px; font-weight: 500; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 4px;">Workshop Ticket Confirmed</p>
                    </div>

                    <div style="background-color: #ffffff; padding: 28px; border-radius: 20px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                        <h2 style="font-size: 20px; color: #0f172a; margin-top: 0; font-weight: 600;">Dear ${booking.customer_name},</h2>
                        <p style="font-size: 15px; line-height: 1.6; color: #334155;">
                            Your place is confirmed for <strong>${booking.event_name}</strong>. We look forward to welcoming you to this curated wellness experience.
                        </p>

                        <div style="background-color: #f0fdfa; border: 1px solid #ccfbf1; border-radius: 14px; padding: 18px; margin: 20px 0;">
                            <h3 style="margin: 0 0 10px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #0f766e;">Event Details</h3>
                            <p style="margin: 4px 0; font-size: 14px; color: #134e4a;"><strong>Event:</strong> ${booking.event_name}</p>
                            ${dateDisplay ? `<p style="margin: 4px 0; font-size: 14px; color: #134e4a;"><strong>Date:</strong> ${dateDisplay}</p>` : ''}
                            ${timeDisplay ? `<p style="margin: 4px 0; font-size: 14px; color: #134e4a;"><strong>Time:</strong> ${timeDisplay}${durationDisplay}</p>` : ''}
                            ${venueDisplay ? `<p style="margin: 4px 0; font-size: 14px; color: #134e4a;"><strong>Venue / Location:</strong> ${venueDisplay}</p>` : ''}
                            <p style="margin: 4px 0; font-size: 14px; color: #134e4a;"><strong>Guide:</strong> ${guideDisplay}</p>
                        </div>

                        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin: 20px 0;">
                            <h3 style="margin: 0 0 10px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #475569;">Booking & Payment Summary</h3>
                            <table style="width: 100%; font-size: 14px; color: #334155;">
                                <tr>
                                    <td style="padding: 4px 0;">Booking Status</td>
                                    <td style="padding: 4px 0; text-align: right; color: #15803d; font-weight: 600;">Confirmed</td>
                                </tr>
                                <tr>
                                    <td style="padding: 4px 0;">Price per Ticket</td>
                                    <td style="padding: 4px 0; text-align: right;">₹${ticketUnit.toLocaleString('en-IN')}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 4px 0;">Number of Tickets</td>
                                    <td style="padding: 4px 0; text-align: right; font-weight: 600; color: #0f172a;">${ticketQty} Ticket${ticketQty > 1 ? 's' : ''}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 4px 0;">Subtotal</td>
                                    <td style="padding: 4px 0; text-align: right;">₹${Number(booking.base_amount).toLocaleString('en-IN')}</td>
                                </tr>
                                ${bookingFeeInr > 0 ? `<tr>
                                    <td style="padding: 4px 0;">Booking Fee (Non-refundable)</td>
                                    <td style="padding: 4px 0; text-align: right;">₹${bookingFeeInr.toLocaleString('en-IN')}</td>
                                </tr>` : ''}
                                ${Number(booking.gst_amount) > 0 ? `<tr>
                                    <td style="padding: 4px 0;">GST (${booking.gst_percentage}%)</td>
                                    <td style="padding: 4px 0; text-align: right;">₹${Number(booking.gst_amount).toLocaleString('en-IN')}</td>
                                </tr>` : ''}
                                <tr style="border-top: 1px solid #cbd5e1; font-weight: 600; color: #0f172a;">
                                    <td style="padding: 8px 0; font-size: 15px;">Total Amount Paid</td>
                                    <td style="padding: 8px 0; text-align: right; color: #0d9488; font-size: 16px;">₹${Number(booking.total_amount).toLocaleString('en-IN')}</td>
                                </tr>
                            </table>
                            <div style="font-size: 11px; color: #64748b; margin-top: 12px; border-top: 1px solid #e2e8f0; padding-top: 8px;">
                                <p style="margin: 2px 0;">Booking / Order ID: <code style="font-family: monospace;">${booking.razorpay_order_id || booking.id}</code></p>
                                <p style="margin: 2px 0;">Payment ID: <code style="font-family: monospace;">${razorpay_payment_id}</code></p>
                            </div>
                        </div>

                        <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #64748b; line-height: 1.5;">
                            <p style="margin: 0 0 6px 0;"><strong>Things to remember:</strong></p>
                            <ul style="margin: 0; padding-left: 20px;">
                                ${goodToKnowItems.map((item) => `<li>${item}</li>`).join('')}
                            </ul>
                        </div>
                        ${guestSection}
                    </div>

                    <div style="text-align: center; margin-top: 24px; font-size: 12px; color: #94a3b8;">
                        <p style="margin: 0;">Kuśala · Holistic Wellness & Healing Sanctuary</p>
                    </div>
                </div>
            `,
        });
    } catch (mailErr) {
        console.error('[EVENT MODEL] Failed to send event confirmation email:', mailErr.message);
    }

    return { success: true, booking };
};

/**
 * Returns all event bookings for a specific user (by userId or email) or all bookings for admin.
 */
export const getEventBookings = async ({ userId = null, email = null, isAdmin = false }) => {
    try {
        let query = supabase
            .from('event_bookings')
            .select('*')
            .order('created_at', { ascending: false });

        if (!isAdmin) {
            if (userId && email) {
                query = query.or(`user_id.eq.${userId},customer_email.eq.${email.trim().toLowerCase()}`);
            } else if (userId) {
                query = query.eq('user_id', userId);
            } else if (email) {
                query = query.eq('customer_email', email.trim().toLowerCase());
            } else {
                return [];
            }
        }

        const { data, error } = await query;
        if (error) throw error;
        if (data && data.length > 0) {
            const mapped = data.map((b) => {
                const qty = Number(b.ticket_quantity) || 1;
                const unitPrice = Number(b.ticket_price) || Math.round(Number(b.base_amount) / qty);
                const bookingFeeInr = Math.max(0, Number(b.total_amount) - Number(b.base_amount) - Number(b.gst_amount || 0));
                return {
                    ...b,
                    ticket_quantity: qty,
                    ticket_price: unitPrice,
                    booking_fee_inr: bookingFeeInr,
                };
            });
            return attachSchedulesToBookings(mapped);
        }
        return [];
    } catch (err) {
        console.warn('[EVENT MODEL] Error fetching from event_bookings, falling back to orders:', err.message);

        // Fallback to orders table
        let query = supabase
            .from('orders')
            .select('*')
            .eq('item_type', 'event')
            .order('created_at', { ascending: false });

        const { data } = await query;
        const normEmail = email ? email.trim().toLowerCase() : null;
        const filtered = (data || []).filter((o) => {
            if (isAdmin) return true;
            if (normEmail && o.customer_email?.toLowerCase() === normEmail) return true;
            if (userId && o.details?.user_id === userId) return true;
            return false;
        });

        const mapped = filtered.map((o) => {
            const qty = Number(o.details?.ticket_quantity) || 1;
            const unitPrice = Number(o.details?.ticket_price) || Math.round((Number(o.details?.base_amount) || 2500) / qty);
            return {
                id: o.id,
                event_id: o.item_id,
                event_name: o.item_name,
                user_id: o.details?.user_id || null,
                customer_name: o.customer_name,
                customer_email: o.customer_email,
                customer_phone: o.customer_phone,
                ticket_quantity: qty,
                ticket_price: unitPrice,
                base_amount: Number(o.details?.base_amount) || (unitPrice * qty),
                booking_fee_inr: o.details?.booking_fee_inr !== undefined
                    ? Number(o.details.booking_fee_inr)
                    : Math.max(0, Number(o.details?.total_amount || 0) - (Number(o.details?.base_amount) || (unitPrice * qty)) - Number(o.details?.gst_amount || 0)),
                gst_percentage: Number(o.details?.gst_percentage) || 5,
                gst_amount: Number(o.details?.gst_amount) || 0,
                total_amount: Number(o.details?.total_amount) || (unitPrice * qty),
                session_slot: o.details?.session_slot || undefined,
                currency: o.currency || 'INR',
                razorpay_order_id: o.razorpay_order_id,
                razorpay_payment_id: o.razorpay_payment_id,
                payment_status: o.status === 'paid' ? 'SUCCESS' : 'PENDING',
                booking_status: o.status === 'paid' ? 'CONFIRMED' : 'PENDING',
                created_at: o.created_at,
                updated_at: o.updated_at || o.created_at,
            };
        });
        return attachSchedulesToBookings(mapped);
    }
};

/**
 * Returns a single event booking by ID or razorpay_order_id.
 */
export const getEventBookingById = async (id) => {
    try {
        const { data, error } = await supabase
            .from('event_bookings')
            .select('*')
            .or(`id.eq.${id},razorpay_order_id.eq.${id}`)
            .maybeSingle();

        if (error) throw error;
        if (data) {
            const qty = Number(data.ticket_quantity) || 1;
            const unitPrice = Number(data.ticket_price) || Math.round(Number(data.base_amount) / qty);
            const [enriched] = await attachSchedulesToBookings([{
                ...data,
                ticket_quantity: qty,
                ticket_price: unitPrice,
                booking_fee_inr: Math.max(0, Number(data.total_amount) - Number(data.base_amount) - Number(data.gst_amount || 0)),
            }]);
            return enriched;
        }
    } catch (err) {
        console.warn('[EVENT MODEL] getEventBookingById fallback to orders:', err.message);
    }

    const { data: ord } = await supabase
        .from('orders')
        .select('*')
        .or(`id.eq.${id},razorpay_order_id.eq.${id}`)
        .maybeSingle();

    if (!ord) return null;

    const qty = Number(ord.details?.ticket_quantity) || 1;
    const unitPrice = Number(ord.details?.ticket_price) || Math.round((Number(ord.details?.base_amount) || 2500) / qty);

    const [enriched] = await attachSchedulesToBookings([{
        id: ord.id,
        event_id: ord.item_id,
        event_name: ord.item_name,
        user_id: ord.details?.user_id || null,
        customer_name: ord.customer_name,
        customer_email: ord.customer_email,
        customer_phone: ord.customer_phone,
        ticket_quantity: qty,
        ticket_price: unitPrice,
        base_amount: Number(ord.details?.base_amount) || (unitPrice * qty),
        booking_fee_inr: ord.details?.booking_fee_inr !== undefined
            ? Number(ord.details.booking_fee_inr)
            : Math.max(0, Number(ord.details?.total_amount || 0) - (Number(ord.details?.base_amount) || (unitPrice * qty)) - Number(ord.details?.gst_amount || 0)),
        gst_percentage: Number(ord.details?.gst_percentage) || 5,
        gst_amount: Number(ord.details?.gst_amount) || 0,
        total_amount: Number(ord.details?.total_amount) || (unitPrice * qty),
        session_slot: ord.details?.session_slot || undefined,
        currency: ord.currency || 'INR',
        razorpay_order_id: ord.razorpay_order_id,
        razorpay_payment_id: ord.razorpay_payment_id,
        payment_status: ord.status === 'paid' ? 'SUCCESS' : 'PENDING',
        booking_status: ord.status === 'paid' ? 'CONFIRMED' : 'PENDING',
        created_at: ord.created_at,
        updated_at: ord.updated_at || ord.created_at,
    }]);
    return enriched;
};


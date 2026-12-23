-- Run this in Supabase Dashboard → SQL Editor → New Query
-- Migrates static/hardcoded Kuśala events into a dynamic database table.

CREATE TABLE IF NOT EXISTS public.events (
    id                  text PRIMARY KEY,
    title               text NOT NULL,
    subtitle            text NOT NULL DEFAULT '',
    badge               text,
    description         text NOT NULL DEFAULT '',
    guide               jsonb NOT NULL DEFAULT '{}'::jsonb,
    guides              jsonb NOT NULL DEFAULT '[]'::jsonb,
    schedule_date       text NOT NULL DEFAULT '',
    iso_date            date,
    schedule_time       text NOT NULL DEFAULT '',
    session_options     jsonb NOT NULL DEFAULT '[]'::jsonb,
    duration            text NOT NULL DEFAULT '',
    venue               text NOT NULL DEFAULT '',
    status_label        text NOT NULL DEFAULT 'Limited Seats Available',
    base_price_inr      numeric(10, 2) NOT NULL DEFAULT 0,
    currency            text NOT NULL DEFAULT 'INR',
    expect_sections     jsonb NOT NULL DEFAULT '[]'::jsonb,
    what_to_expect      jsonb NOT NULL DEFAULT '[]'::jsonb,
    good_to_know        jsonb NOT NULL DEFAULT '[]'::jsonb,
    image               text NOT NULL DEFAULT '',
    video               text,
    sort_order          integer NOT NULL DEFAULT 0,
    is_active           boolean NOT NULL DEFAULT true,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_active_sort ON public.events (is_active, sort_order, iso_date);
CREATE INDEX IF NOT EXISTS idx_events_iso_date ON public.events (iso_date);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active events" ON public.events;
CREATE POLICY "Public can view active events"
ON public.events FOR SELECT TO anon, authenticated
USING (is_active = true);

DROP POLICY IF EXISTS "Admins have full access to events" ON public.events;
CREATE POLICY "Admins have full access to events"
ON public.events FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

GRANT SELECT ON public.events TO anon, authenticated;
GRANT ALL ON public.events TO service_role;

-- Seed all 4 previously hardcoded events into public.events
INSERT INTO public.events (
    id,
    title,
    subtitle,
    badge,
    description,
    guide,
    guides,
    schedule_date,
    iso_date,
    schedule_time,
    session_options,
    duration,
    venue,
    status_label,
    base_price_inr,
    currency,
    expect_sections,
    what_to_expect,
    good_to_know,
    image,
    video,
    sort_order,
    is_active
)
VALUES
(
    'the-gut-feeling',
    'The Gut Feeling',
    'A curated gut wellness workshop with Johann Arora and Janvi Chitalia',
    'Curated Gut Wellness Workshop',
    E'Ever noticed that stress shows up in your stomach first? Your gut and your nervous system are in constant conversation, and when one is unsettled, the other feels it. Learning to listen to both can change how you eat, breathe and feel.\n\nJoin Johann Arora, a craniosacral therapist and celebrity yoga therapist, and Janvi Chitalia, an integrative gut microbiome coach and functional medicine nutritionist, for a slow, hands-on morning exploring gut health through the body and the plate. You''ll leave with simple practices to calm your system and a clearer, kinder way of eating for your gut. Then we''ll sit down together for a Sattvic lunch.',
    '{"name":"Johann Arora & Janvi Chitalia","craft":"Craniosacral & Yoga Therapy · Integrative Gut Microbiome Nutrition","photo":"/images/events/johann-arora.jpg"}'::jsonb,
    '[{"name":"Johann Arora","craft":"Craniosacral Therapist & Celebrity Yoga Therapist","photo":"/images/events/johann-arora.jpg"},{"name":"Janvi Chitalia","craft":"Integrative Gut Microbiome Coach & Functional Medicine Nutritionist","photo":"/images/events/janvi-chitalia.png"}]'::jsonb,
    'Sunday, 17th January 2027',
    '2027-01-17',
    '11:00 AM – 12:30 PM, followed by a Sattvic lunch',
    '[]'::jsonb,
    '90 minutes + Sattvic lunch',
    'Aum Wellness, Worli, Mumbai',
    'Limited Seats Available',
    2500,
    'INR',
    '[{"title":"With Johann: the body","items":["How the gut and brain are connected, including the vagus nerve, the gut''s own nervous system and the stress response","A gentle contraction and softening practice to release held tension","Diaphragm awareness, and how the way we breathe connects to the emotions we hold","Somatic pendulation, a simple way to work with discomfort without forcing it","A rest and digest meditation to close"]},{"title":"With Janvi: the plate","items":["Your gut microbiome, simply explained","Everyday foods that feed and calm your gut","How what you eat shapes sleep, mood and stress","Building a better relationship with food, without rigid diet plans","Habits that last, and how to handle lapses"]},{"title":"Followed by","items":["A Sattvic lunch: light, seasonal and gut-friendly"]}]'::jsonb,
    '["How the gut and brain are connected, including the vagus nerve, the gut''s own nervous system and the stress response","A gentle contraction and softening practice to release held tension","Diaphragm awareness, and how the way we breathe connects to the emotions we hold","Somatic pendulation, a simple way to work with discomfort without forcing it","A rest and digest meditation to close","Your gut microbiome, simply explained","Everyday foods that feed and calm your gut","How what you eat shapes sleep, mood and stress","Building a better relationship with food, without rigid diet plans","Habits that last, and how to handle lapses","A Sattvic lunch: light, seasonal and gut-friendly"]'::jsonb,
    '["No prior experience needed.","Wear comfortable clothing; you may be lying down or sitting on a mat.","Please let us know about any dietary requirements when you book."]'::jsonb,
    '/images/events/johann-arora.jpg',
    NULL,
    1,
    true
),
(
    'read-the-cards-trust-yourself',
    'Read the Cards. Trust Yourself.',
    'A live tarot taster with Vandana Melwani',
    '60-Minute Live Tarot Taster',
    E'Tarot isn''t about predicting the future. It''s a way to pause, reflect and hear what you already know. With the right guidance, anyone can learn to read the cards.\n\nJoin Vandana Melwani, a tarot reader on Kuśala, for a live 60-minute taster session. You''ll experience how she teaches before committing to a full course, and leave with a feel for how the cards can become a tool for clarity and self-reflection.',
    '{"name":"Vandana Melwani","craft":"Tarot Reader on Kuśala","slug":"vandana-melwani","photo":"/images/events/vandana-melwani.jpg"}'::jsonb,
    '[]'::jsonb,
    'Wednesday, 27th January 2027',
    '2027-01-27',
    '7:00 PM – 8:00 PM',
    '[]'::jsonb,
    '60 minutes',
    'Online',
    'Limited Seats Available',
    499,
    'INR',
    '[{"title":"During the live session","items":["A short introduction to tarot and how a reading works","A first look at the Major Arcana, the cards at the heart of the deck","A live demonstration of a simple 3-card spread","Time for your questions","An overview of the full learning path, so you can decide if it''s right for you"]},{"title":"The full path (optional, after the taster)","items":["Month 1: Major Arcana & 3-card spreads, a standalone 4-week module, ₹2,499","Months 2–4: optional, ₹2,499 per month","Full 4-month track: ₹8,999"]}]'::jsonb,
    '["A short introduction to tarot and how a reading works","A first look at the Major Arcana, the cards at the heart of the deck","A live demonstration of a simple 3-card spread","Time for your questions","An overview of the full learning path, so you can decide if it''s right for you"]'::jsonb,
    '["No prior experience needed.","Joining link shared after booking."]'::jsonb,
    '/images/events/vandana-melwani.jpg',
    '/videos/events/tarot-taster-vandana-web.mp4',
    2,
    true
),
(
    'the-art-of-unwinding',
    'The Art of Unwinding',
    'The Human Reset and Resonance Experience by Kuśala, with Dr Drashti Shah and Sonique Soul',
    '2-Hour Reset & Sound Bath',
    E'Hours at a desk, long commutes, carrying stress in your shoulders and hips: our bodies hold on to more than we realise. Much of that tension settles deep in the pelvis and the fascia around it, quietly shaping how we stand, sit, breathe and feel.\n\nJoin Dr Drashti Shah, a fascia health specialist and physiotherapist, and the sound healers of Sonique Soul for a two-hour reset that works on two levels. First, you''ll release physical tension through guided pelvic tilt work. Then you''ll let your nervous system settle with a deep sound bath. You''ll leave with a few simple movements to keep using at home, and the feeling of having finally switched off.',
    '{"name":"Dr Drashti Shah & Sonique Soul","craft":"Fascia Health & Physiotherapy · Sound Healing Resonance","photo":"/images/events/dr-drashti-shah.jpg"}'::jsonb,
    '[{"name":"Dr Drashti Shah","craft":"Fascia Health Specialist & Physiotherapist","photo":"/images/events/dr-drashti-shah.jpg"},{"name":"Sonique Soul","craft":"Sound Healers & Gong Resonance Collective","photo":"/images/events/sonique-soul.jpg"}]'::jsonb,
    'Saturday, 30th January 2027',
    '2027-01-30',
    '11:00 AM – 1:00 PM',
    '[]'::jsonb,
    '2 hours',
    'The Quorum, Lower Parel, Mumbai',
    'Limited Seats Available',
    2500,
    'INR',
    '[{"title":"With Dr Drashti: the body","items":["Why tension collects in the pelvis, hips and lower back, and how fascia plays a part","Guided pelvic tilt work to gently realign and release","Simple posture and movement cues you can use every day","Time for your questions"]},{"title":"With Sonique Soul: the resonance","items":["A deep sound bath with gongs and other healing instruments","Guided rest to let the body absorb the work and the mind quieten"]}]'::jsonb,
    '["Why tension collects in the pelvis, hips and lower back, and how fascia plays a part","Guided pelvic tilt work to gently realign and release","Simple posture and movement cues you can use every day","Time for your questions","A deep sound bath with gongs and other healing instruments","Guided rest to let the body absorb the work and the mind quieten"]'::jsonb,
    '["No prior experience needed.","Wear comfortable clothing you can move and lie down in.","Mats provided."]'::jsonb,
    '/images/events/dr-drashti-shah.jpg',
    NULL,
    3,
    true
),
(
    'breathe-release-return',
    'Breathe. Release. Return.',
    'A guided breathwork workshop with Neelam Chheda',
    '2-Hour Breathwork Workshop',
    E'Most of us carry more than we realise: tension in the body, a mind that won’t settle, emotions we never found time to feel. Breathwork gives your body a safe, simple way to let go.\n\nJoin Neelam Chheda, a breathwork guide who works with all five elements, for a 2-hour workshop. You’ll learn the technique, then be guided through a deep breathwork journey. You’ll leave feeling lighter, calmer and more connected to yourself.',
    '{"name":"Neelam Chheda","craft":"Breathwork & Elemental Healing","slug":"neelam-chheda","photo":"/images/journal/neelam-chheda.jpg"}'::jsonb,
    '[]'::jsonb,
    'Sunday, 6 December 2026',
    '2026-12-06',
    '11:00 AM – 1:00 PM',
    '[]'::jsonb,
    '2 hours',
    'Eclipse Wellbeing – Yoga Studio, Santacruz (West), Mumbai',
    'The event is now over.',
    2500,
    'INR',
    '[]'::jsonb,
    '["A short introduction to breathwork and what may come up, such as tingling, emotion, laughter or stillness.","A step-by-step demonstration of the technique.","A guided breathwork journey with music.","Deep relaxation to bring you back gently.","A short sharing circle.","Two simple practices to take home: The 40 CCB breath (1 minute a round), and a daily solar plexus balance exercise (1 to 2 minutes)."]'::jsonb,
    '["No prior experience needed.","Wear comfortable clothes and bring a water bottle.","Eye covers are provided.","Not suitable for people who are pregnant or have epilepsy, heart conditions or recent surgery.","Please message us before booking if you''re unsure about suitability."]'::jsonb,
    '/images/journal/neelam-chheda.jpg',
    NULL,
    4,
    true
)
ON CONFLICT (id) DO NOTHING;

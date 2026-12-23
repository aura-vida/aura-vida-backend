-- Seed Journal Article: Sonam Chopra — Doing everything "right" and still feeling stuck?
-- Inserts into public.blogs linked to Sonam Chopra's profile when available.

DO $$
DECLARE
    sonam_author_id uuid;
BEGIN
    SELECT id INTO sonam_author_id
    FROM public.profiles
    WHERE practitioner_slug = 'sonam-chopra-1792144106297'
       OR lower(full_name) = 'sonam chopra'
    LIMIT 1;

    IF sonam_author_id IS NULL THEN
        SELECT id INTO sonam_author_id FROM public.profiles LIMIT 1;
    END IF;

    INSERT INTO public.blogs (
        author_id,
        title,
        slug,
        category,
        excerpt,
        content,
        tags,
        featured_image,
        status,
        created_at,
        updated_at
    )
    VALUES (
        sonam_author_id,
        'Doing everything “right” and still feeling stuck?',
        'sonam-chopra-thetahealing-feeling-stuck',
        'In conversation',
        'Most of us live by a version of “right” we never chose. Sonam Chopra on healing at the roots.',
        $sonam$Sonam Chopra is an Emotional Wellness Coach and ThetaHealing® practitioner on Kuśala. We asked her why so many of us feel stuck when life looks fine on paper, what ThetaHealing actually is, and what we can do on the harder days.

## Have you ever felt like you’re doing everything “right” and still feel stuck, unclear or low on energy? What’s really going on for most people when they feel that way?
Most of us live by a version of “right” that we never chose. We picked it up growing up: “You should be successful by 30.” “Marriage means compromise.” “You’re the man of the house now.” “Don’t cry like a girl.” They sound like small, harmless lines. But we hear them again and again until they sink into the subconscious, and slowly they start running our lives without our noticing.

Feeling stuck, foggy or drained is usually a sign that you’re out of alignment with who you really are. You’re performing for social norms and other people’s expectations instead of living from your own truth. So the question is simple: your life may look good, but does it feel good? Is it truly yours, or are you living it for everyone else?

## In simple words, what is ThetaHealing, and how does it work alongside coaching? What can someone expect from a first session?
ThetaHealing is a deep meditative technique. It helps you reach your subconscious, where old memories, beliefs and emotional baggage live, and release what you’ve been carrying for years.

Consciously, you may know exactly what you want to change. But if part of you is still holding a childhood belief like “I’m not good enough,” that belief will keep pulling you back into the same loops: in relationships, in your career, with money, with habits you thought you’d outgrown. Coaching gives you conscious direction. ThetaHealing works on the roots underneath.

In a first session, we start by bringing your subconscious blocks into awareness, and then we begin to release them. Most people leave feeling lighter, as if they’ve put down a weight they didn’t know they were holding on to.

> “Coaching gives you conscious direction. ThetaHealing works on the roots underneath.” — Sonam Chopra

## You talk about shifting limiting patterns. What does that look like in everyday life, and how can someone start noticing their own?
Imagine a plant. You give it water, sunlight and every nutrient it needs. From the outside it should be blooming, but it starts to wilt. Why? Because the problem is in the roots. Until you heal the roots, nothing you do on the surface will make it bloom.

We’re just like that plant. Limiting patterns sit at the root: the way we react to conflict, the way we doubt ourselves, the way we keep choosing what hurts us. When we release them, we stop reacting to life on autopilot and start responding from a calmer, clearer place. And we thrive.

A simple way to start noticing your own patterns is to question your why. Why do you want that Master’s degree? Is it so your parents will finally value and accept you? Or because learning genuinely lights up your soul?

## Can you share one simple tool anyone can try at home in 5 to 10 minutes on an anxious or unclear day?
My go-to tool is simple: find joy in the smallest moments and practise gratitude. Having at least one thing to look forward to every day is the cheat code for gratitude. On an anxious or unclear day, here’s how it can work:

1. **Pause.** Ask yourself: what is one small thing that brings me joy? It doesn’t have to be big. It could be your morning cup of coffee, a good book, a hug from your partner, a walk in nature or watching the sunset.
2. **Give it 5 to 10 minutes.** Make a cup of coffee and actually sit with it, step outside for a short walk, or watch the sky change. Be fully present while you do it.
3. **Feel grateful for it.** Notice how your body feels and quietly say thank you for that moment.
4. **Make it a ritual.** Do more of what lights your soul up, and build it into your day so you always have something to look forward to.

For me, it’s watching sunsets, dancing or getting in a workout. I feel more balanced almost immediately.

## What’s one thing you wish more people understood about emotional wellness, in life and at work?
Emotional wellness doesn’t mean being happy all the time. It means being able to understand and move through the full range of your emotions. It means recovering from hard moments, responding instead of reacting, and making room for joy and fulfilment.

We all carry emotional weight: past experiences, fears, expectations and beliefs that quietly shape how we think, feel and live. My work is to help people put that weight down. Whether someone is going through a difficult relationship, struggling with low self-worth, stress or overthinking, or simply feeling stuck, I guide them to break old patterns and build a new way of seeing themselves. When an old situation comes up, they meet it differently, with more awareness, confidence and freedom.

I’ll be honest: it’s not easy. Becoming your authentic self means getting uncomfortable. You have to face your own demons and meet who you truly are: your fears, resentments, grudges. But once you’ve done the work, something magical happens. Life starts to feel easier and more joyful. You stop fighting and begin to surrender, to flow with the universe, and life feels like a dance.$sonam$,
        ARRAY['ThetaHealing', 'Emotional wellness', 'Limiting beliefs', 'Gratitude'],
        '/images/journal/sonam-chopra.jpg',
        'published',
        '2026-12-23T11:00:00+05:30'::timestamptz,
        now()
    )
    ON CONFLICT (slug) DO UPDATE SET
        author_id = COALESCE(EXCLUDED.author_id, public.blogs.author_id),
        title = EXCLUDED.title,
        category = EXCLUDED.category,
        excerpt = EXCLUDED.excerpt,
        content = EXCLUDED.content,
        tags = EXCLUDED.tags,
        featured_image = EXCLUDED.featured_image,
        status = EXCLUDED.status,
        updated_at = now();
END $$;

-- Server-scheduled Web Push for Pomodoro, including iOS Home Screen web apps.
-- No user content is stored. Device ownership is represented by a random client token hash.
BEGIN;

-- Extensions are present on hosted Supabase. Skip them on the plain PostgreSQL
-- CI image, where the database objects below can still be tested independently.
DO $extensions$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
       AND pg_catalog.to_regnamespace('cron') IS NULL THEN
        EXECUTE 'CREATE EXTENSION pg_cron WITH SCHEMA pg_catalog';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net')
       AND pg_catalog.to_regnamespace('net') IS NULL THEN
        EXECUTE 'CREATE EXTENSION pg_net';
    END IF;
END;
$extensions$;

CREATE TABLE IF NOT EXISTS public.hayyiz_push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_hash TEXT NOT NULL UNIQUE
        CHECK (device_hash ~ '^[0-9a-f]{64}$'),
    subscription JSONB NOT NULL
        CHECK (jsonb_typeof(subscription) = 'object'),
    endpoint_host TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_test_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hayyiz_push_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id UUID NOT NULL
        REFERENCES public.hayyiz_push_subscriptions(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL
        CHECK (length(session_id) BETWEEN 6 AND 120),
    mode TEXT NOT NULL CHECK (mode IN ('focus', 'break')),
    scheduled_at TIMESTAMPTZ NOT NULL,
    payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'sending', 'sent', 'cancelled', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claimed_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (subscription_id, session_id, mode)
);

CREATE INDEX IF NOT EXISTS hayyiz_push_jobs_due_idx
    ON public.hayyiz_push_jobs (scheduled_at, status)
    WHERE status IN ('pending', 'sending');

ALTER TABLE public.hayyiz_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hayyiz_push_jobs ENABLE ROW LEVEL SECURITY;

-- Push endpoints and browser encryption keys are private device credentials.
-- Only the server-side Edge Function's service_role may read or change them.
REVOKE ALL PRIVILEGES ON TABLE public.hayyiz_push_subscriptions
    FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.hayyiz_push_jobs
    FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hayyiz_push_subscriptions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hayyiz_push_jobs TO service_role;

-- These RPCs are intentionally service_role-only. Vault values never leave the
-- server except for the VAPID public key returned by the Edge Function.
CREATE OR REPLACE FUNCTION public.hayyiz_read_web_push_config()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_config JSONB;
BEGIN
    IF pg_catalog.to_regnamespace('vault') IS NULL THEN
        RETURN '{}'::JSONB;
    END IF;

    EXECUTE $query$
        SELECT pg_catalog.jsonb_object_agg(name, decrypted_secret)
        FROM vault.decrypted_secrets
        WHERE name IN (
            'hayyiz_web_push_vapid_public',
            'hayyiz_web_push_vapid_private',
            'hayyiz_web_push_vapid_subject',
            'hayyiz_web_push_dispatch_token'
        )
    $query$ INTO v_config;

    RETURN COALESCE(v_config, '{}'::JSONB);
END;
$function$;

CREATE OR REPLACE FUNCTION public.hayyiz_store_web_push_config(
    p_vapid_public TEXT,
    p_vapid_private TEXT,
    p_vapid_subject TEXT,
    p_dispatch_token TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_count INTEGER;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Unauthorized.' USING ERRCODE = '42501';
    END IF;
    IF p_vapid_public IS NULL OR p_vapid_private IS NULL
       OR p_vapid_subject IS NULL OR p_dispatch_token IS NULL THEN
        RAISE EXCEPTION 'Invalid push configuration.' USING ERRCODE = '22023';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('hayyiz-web-push-config', 0)
    );

    EXECUTE $query$
        SELECT count(*)::integer
        FROM vault.decrypted_secrets
        WHERE name IN (
            'hayyiz_web_push_vapid_public',
            'hayyiz_web_push_vapid_private',
            'hayyiz_web_push_vapid_subject',
            'hayyiz_web_push_dispatch_token'
        )
    $query$ INTO v_count;

    IF v_count = 4 THEN
        RETURN;
    ELSIF v_count <> 0 THEN
        RAISE EXCEPTION 'Push configuration is incomplete; refusing to replace partial secrets.';
    END IF;

    EXECUTE 'SELECT vault.create_secret($1, $2, $3)'
        USING p_vapid_public, 'hayyiz_web_push_vapid_public', 'Hayyiz Web Push VAPID public key';
    EXECUTE 'SELECT vault.create_secret($1, $2, $3)'
        USING p_vapid_private, 'hayyiz_web_push_vapid_private', 'Hayyiz Web Push VAPID private key';
    EXECUTE 'SELECT vault.create_secret($1, $2, $3)'
        USING p_vapid_subject, 'hayyiz_web_push_vapid_subject', 'Hayyiz Web Push VAPID subject';
    EXECUTE 'SELECT vault.create_secret($1, $2, $3)'
        USING p_dispatch_token, 'hayyiz_web_push_dispatch_token', 'Internal Hayyiz Web Push dispatcher token';
END;
$function$;

CREATE OR REPLACE FUNCTION public.hayyiz_schedule_web_push_job(
    p_device_hash TEXT,
    p_session_id TEXT,
    p_mode TEXT,
    p_scheduled_at TIMESTAMPTZ,
    p_payload JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_subscription_id UUID;
    v_job_id UUID;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Unauthorized.' USING ERRCODE = '42501';
    END IF;
    IF p_mode NOT IN ('focus', 'break')
       OR p_session_id IS NULL OR length(p_session_id) NOT BETWEEN 6 AND 120
       OR p_scheduled_at IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
        RAISE EXCEPTION 'Invalid scheduled push job.' USING ERRCODE = '22023';
    END IF;

    SELECT id INTO v_subscription_id
    FROM public.hayyiz_push_subscriptions
    WHERE device_hash = p_device_hash
      AND enabled = TRUE;

    IF v_subscription_id IS NULL THEN
        RAISE EXCEPTION 'No active push subscription for this device.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('hayyiz-push-device:' || v_subscription_id::TEXT, 0)
    );

    UPDATE public.hayyiz_push_jobs
    SET status = 'cancelled'
    WHERE subscription_id = v_subscription_id
      AND status IN ('pending', 'sending');

    INSERT INTO public.hayyiz_push_jobs (
        subscription_id, session_id, mode, scheduled_at, payload, status,
        attempts, claimed_at, sent_at, last_error
    )
    VALUES (
        v_subscription_id, p_session_id, p_mode, p_scheduled_at, p_payload, 'pending',
        0, NULL, NULL, NULL
    )
    ON CONFLICT (subscription_id, session_id, mode)
    DO UPDATE SET
        scheduled_at = EXCLUDED.scheduled_at,
        payload = EXCLUDED.payload,
        status = 'pending',
        attempts = 0,
        claimed_at = NULL,
        sent_at = NULL,
        last_error = NULL
    RETURNING id INTO v_job_id;

    RETURN v_job_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.hayyiz_cancel_web_push_jobs(
    p_device_hash TEXT,
    p_session_id TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_subscription_id UUID;
    v_count INTEGER;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Unauthorized.' USING ERRCODE = '42501';
    END IF;

    SELECT id INTO v_subscription_id
    FROM public.hayyiz_push_subscriptions
    WHERE device_hash = p_device_hash;

    IF v_subscription_id IS NULL THEN
        RETURN 0;
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('hayyiz-push-device:' || v_subscription_id::TEXT, 0)
    );

    UPDATE public.hayyiz_push_jobs
    SET status = 'cancelled'
    WHERE subscription_id = v_subscription_id
      AND status IN ('pending', 'sending')
      AND (p_session_id IS NULL OR session_id = p_session_id);

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.hayyiz_claim_due_web_push_jobs(p_limit INTEGER DEFAULT 50)
RETURNS SETOF public.hayyiz_push_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Unauthorized.' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH due_jobs AS (
        SELECT id
        FROM public.hayyiz_push_jobs
        WHERE (status = 'pending' AND scheduled_at <= pg_catalog.clock_timestamp())
           OR (status = 'sending' AND claimed_at < pg_catalog.clock_timestamp() - INTERVAL '2 minutes')
        ORDER BY scheduled_at
        LIMIT pg_catalog.greatest(1, pg_catalog.least(COALESCE(p_limit, 50), 100))
        FOR UPDATE SKIP LOCKED
    )
    UPDATE public.hayyiz_push_jobs AS jobs
    SET status = 'sending',
        claimed_at = pg_catalog.clock_timestamp(),
        attempts = jobs.attempts + 1
    FROM due_jobs
    WHERE jobs.id = due_jobs.id
    RETURNING jobs.*;
END;
$function$;

REVOKE ALL ON FUNCTION public.hayyiz_read_web_push_config()
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hayyiz_store_web_push_config(TEXT, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hayyiz_schedule_web_push_job(TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hayyiz_cancel_web_push_jobs(TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hayyiz_claim_due_web_push_jobs(INTEGER)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.hayyiz_read_web_push_config()
    TO service_role;
GRANT EXECUTE ON FUNCTION public.hayyiz_store_web_push_config(TEXT, TEXT, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.hayyiz_schedule_web_push_job(TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.hayyiz_cancel_web_push_jobs(TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.hayyiz_claim_due_web_push_jobs(INTEGER)
    TO service_role;

-- Supabase Cron polls at 15-second intervals. Empty queues do not invoke the
-- Edge Function; Vault keeps the dispatch token out of this migration file.
DO $cron$
BEGIN
    IF pg_catalog.to_regnamespace('cron') IS NOT NULL
       AND pg_catalog.to_regnamespace('net') IS NOT NULL
       AND pg_catalog.to_regnamespace('vault') IS NOT NULL THEN
        EXECUTE $schedule$
            SELECT cron.schedule(
                'hayyiz-web-push-dispatch',
                '15 seconds',
                $job$
                    SELECT net.http_post(
                        url := 'https://dzfdbjnqtgltuguqqdkz.supabase.co/functions/v1/hayyiz-web-push',
                        headers := pg_catalog.jsonb_build_object(
                            'Content-Type', 'application/json',
                            'x-hayyiz-dispatch-token',
                            (
                                SELECT decrypted_secret
                                FROM vault.decrypted_secrets
                                WHERE name = 'hayyiz_web_push_dispatch_token'
                            )
                        ),
                        body := '{"action":"dispatch"}'::jsonb,
                        timeout_milliseconds := 10000
                    )
                    WHERE EXISTS (
                        SELECT 1
                        FROM public.hayyiz_push_jobs
                        WHERE (
                            status = 'pending'
                            OR (status = 'sending' AND claimed_at < now() - INTERVAL '2 minutes')
                        )
                        AND scheduled_at <= now()
                    )
                    AND EXISTS (
                        SELECT 1 FROM vault.decrypted_secrets
                        WHERE name = 'hayyiz_web_push_dispatch_token'
                    );
                $job$
            )
        $schedule$;
    END IF;
END;
$cron$;

COMMIT;

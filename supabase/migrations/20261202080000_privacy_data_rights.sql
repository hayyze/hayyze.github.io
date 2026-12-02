-- Privacy and deletion controls: minimize retained deleted content and link push subscriptions to accounts.
BEGIN;

CREATE SCHEMA IF NOT EXISTS private;

-- Account-bound push subscriptions are removed automatically when the account is deleted.
ALTER TABLE public.hayyiz_push_subscriptions
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS hayyiz_push_subscriptions_user_id_idx
    ON public.hayyiz_push_subscriptions(user_id)
    WHERE user_id IS NOT NULL;

-- pg_cron runs as postgres. Allow only trusted direct database maintenance sessions
-- to bypass request-level sync limits; ordinary browser callers remain authenticated.
CREATE OR REPLACE FUNCTION private.enforce_sync_item_write_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $BODY$
DECLARE
    v_user_id UUID := auth.uid();
    v_role TEXT := auth.role();
    v_trusted_maintenance BOOLEAN :=
        auth.role() IS NULL AND session_user IN ('postgres', 'supabase_admin');
BEGIN
    IF v_user_id IS NULL THEN
        IF v_role IS DISTINCT FROM 'service_role' AND NOT v_trusted_maintenance THEN
            RAISE EXCEPTION 'Unauthorized: Authentication required.' USING ERRCODE = '42501';
        END IF;
    ELSIF NEW.user_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'Unauthorized: sync item must belong to the authenticated user.' USING ERRCODE = '42501';
    END IF;

    IF NEW.tool IS NULL OR length(NEW.tool) < 1 OR length(NEW.tool) > 64
       OR NEW.tool !~ '^[a-z0-9][a-z0-9_-]*$' THEN
        RAISE EXCEPTION 'Invalid sync tool identifier.' USING ERRCODE = '22023';
    END IF;
    IF NEW.item_id IS NULL OR length(NEW.item_id) < 1 OR length(NEW.item_id) > 200
       OR NEW.item_id ~ '[[:cntrl:]]' THEN
        RAISE EXCEPTION 'Invalid sync item identifier.' USING ERRCODE = '22023';
    END IF;
    IF NEW.data IS NULL OR octet_length(NEW.data::text) > 262144 THEN
        RAISE EXCEPTION 'Sync item payload exceeds the 256 KiB limit.' USING ERRCODE = '22023';
    END IF;

    IF v_role IS DISTINCT FROM 'service_role' AND NOT v_trusted_maintenance THEN
        IF NOT private.consume_rpc_rate_limit('sync_item_write')
           OR NOT private.consume_rpc_rate_limit('sync_item_daily') THEN
            RAISE EXCEPTION 'Sync write rate limit exceeded. Retry later.'
                USING ERRCODE = 'PGRST',
                      DETAIL = '{"status":429,"status_text":"Too Many Requests"}',
                      HINT = 'HTTP 429 Too Many Requests';
        END IF;
    END IF;
    RETURN NEW;
END;
$BODY$;

-- After 30 days, remove the original deleted-item payload but keep a minimal tombstone.
-- The marker prevents an old offline device from restoring deleted content after reconnecting.
CREATE OR REPLACE FUNCTION private.purge_old_sync_tombstone_payloads()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $PURGE$
DECLARE
    v_purged INTEGER := 0;
BEGIN
    UPDATE public.sync_items
       SET data = pg_catalog.jsonb_build_object('id', item_id)
     WHERE deleted_at IS NOT NULL
       AND deleted_at < pg_catalog.now() - INTERVAL '30 days'
       AND data IS DISTINCT FROM pg_catalog.jsonb_build_object('id', item_id);
    GET DIAGNOSTICS v_purged = ROW_COUNT;
    RETURN v_purged;
END;
$PURGE$;

REVOKE ALL ON FUNCTION private.purge_old_sync_tombstone_payloads() FROM PUBLIC, anon, authenticated;

-- Replace any previous schedule by name so the cleanup is idempotent.
DO $SCHEDULE$
DECLARE
    v_job RECORD;
BEGIN
    IF pg_catalog.to_regnamespace('cron') IS NOT NULL THEN
        FOR v_job IN SELECT jobid FROM cron.job WHERE jobname = 'hayyiz-sync-tombstone-payload-purge'
        LOOP
            PERFORM cron.unschedule(v_job.jobid);
        END LOOP;
        PERFORM cron.schedule(
            'hayyiz-sync-tombstone-payload-purge',
            '20 * * * *',
            'SELECT private.purge_old_sync_tombstone_payloads();'
        );
    END IF;
END;
$SCHEDULE$;


-- Account-deletion helper for operational user data not protected by auth.users foreign keys.
-- It is executable only by service_role and receives an id derived from a verified auth token.
CREATE OR REPLACE FUNCTION public.cleanup_deleted_user_operational_data(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $CLEANUP$
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'A user id is required.' USING ERRCODE = '22004';
    END IF;
    DELETE FROM private.ai_request_events WHERE user_id = p_user_id;
    DELETE FROM private.rate_limits WHERE key LIKE 'rpc:%:' || p_user_id::TEXT;
END;
$CLEANUP$;

REVOKE ALL ON FUNCTION public.cleanup_deleted_user_operational_data(UUID)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_deleted_user_operational_data(UUID) TO service_role;
COMMIT;
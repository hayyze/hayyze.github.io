-- Privacy and deletion controls: minimize retained deleted content and link push subscriptions to accounts.
BEGIN;

CREATE SCHEMA IF NOT EXISTS private;

-- Account-bound push subscriptions are removed automatically when the account is deleted.
ALTER TABLE public.hayyiz_push_subscriptions
    ADD COLUMN IF NOT EXISTS user_id UUID
        REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS hayyiz_push_subscriptions_user_id_idx
    ON public.hayyiz_push_subscriptions(user_id)
    WHERE user_id IS NOT NULL;

-- A deleted item's full payload is retained only for the 30-day sync-reconciliation
-- window. Keep a minimal tombstone (account/tool/item identifiers and timestamps)
-- after that window so a long-offline device cannot immediately resurrect stale data.
CREATE OR REPLACE FUNCTION private.purge_old_sync_tombstone_payloads()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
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
$function$;

REVOKE ALL ON FUNCTION private.purge_old_sync_tombstone_payloads()
    FROM PUBLIC, anon, authenticated;

-- Daily cleanup. It removes the original task/note/etc. content from expired
-- tombstones; account deletion removes the remaining markers through the FK cascade.
DO $cron$
DECLARE
    v_job RECORD;
BEGIN
    IF pg_catalog.to_regnamespace('cron') IS NOT NULL THEN
        FOR v_job IN
            SELECT jobid FROM cron.job
             WHERE jobname = 'hayyiz-sync-tombstone-payload-purge'
        LOOP
            PERFORM cron.unschedule(v_job.jobid);
        END LOOP;

        PERFORM cron.schedule(
            'hayyiz-sync-tombstone-payload-purge',
            '20 3 * * *',
            'SELECT private.purge_old_sync_tombstone_payloads();'
        );
    END IF;
END;
$cron$;

COMMIT;

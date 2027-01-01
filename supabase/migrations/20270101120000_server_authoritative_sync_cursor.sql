-- Use a database-owned timestamp for incremental sync cursors.
-- Keep updated_at as the client version timestamp used by conflict resolution.
BEGIN;

ALTER TABLE public.sync_items
    ADD COLUMN IF NOT EXISTS server_updated_at TIMESTAMPTZ;

UPDATE public.sync_items
SET server_updated_at = updated_at
WHERE server_updated_at IS NULL;

ALTER TABLE public.sync_items
    ALTER COLUMN server_updated_at SET DEFAULT clock_timestamp(),
    ALTER COLUMN server_updated_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sync_items_user_tool_server_updated
    ON public.sync_items (user_id, tool, server_updated_at, item_id);

CREATE OR REPLACE FUNCTION private.set_sync_item_server_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    NEW.server_updated_at := clock_timestamp();
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.set_sync_item_server_timestamp()
    FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_set_sync_item_server_timestamp ON public.sync_items;
CREATE TRIGGER a_set_sync_item_server_timestamp
BEFORE INSERT OR UPDATE ON public.sync_items
FOR EACH ROW
EXECUTE FUNCTION private.set_sync_item_server_timestamp();

CREATE OR REPLACE FUNCTION public.get_sync_server_time()
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Authentication required.'
            USING ERRCODE = '42501';
    END IF;
    RETURN statement_timestamp();
END;
$function$;

REVOKE ALL ON FUNCTION public.get_sync_server_time()
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_sync_server_time()
    TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;

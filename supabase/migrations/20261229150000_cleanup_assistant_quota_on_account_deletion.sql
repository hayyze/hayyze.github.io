-- Remove all account-scoped quota keys when an account is permanently deleted.
-- Keep the private AI request ledger represented in the repository schema.
-- It is internal-only and is not exposed to anon/authenticated API roles.
CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE IF NOT EXISTS private.ai_request_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id UUID NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.ai_request_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE private.ai_request_events FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS ai_request_events_user_time_idx
    ON private.ai_request_events (user_id, requested_at DESC);

-- The previous cleanup covered RPC counters but omitted assistant quota keys.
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

    -- sync_items has no auth.users foreign key in the deployed schema.
    -- Delete the account's cloud-synced student data explicitly before Auth deletion.
    DELETE FROM public.sync_items
    WHERE user_id = p_user_id;

    DELETE FROM private.ai_request_events
    WHERE user_id = p_user_id;

    DELETE FROM private.rate_limits
    WHERE key IN (
        'assistant:user:' || p_user_id::TEXT,
        'assistant:user-day:' || p_user_id::TEXT
    )
    OR key LIKE 'rpc:%:' || p_user_id::TEXT;
END;
$CLEANUP$;

REVOKE ALL ON FUNCTION public.cleanup_deleted_user_operational_data(UUID)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_deleted_user_operational_data(UUID)
    TO service_role;

COMMENT ON FUNCTION public.cleanup_deleted_user_operational_data(UUID) IS
    'Deletes account-scoped AI request events and RPC/assistant quota counters after permanent account deletion. Service-role only.';

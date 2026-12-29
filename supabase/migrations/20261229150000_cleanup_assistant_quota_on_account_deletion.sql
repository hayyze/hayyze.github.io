-- Remove all account-scoped quota keys when an account is permanently deleted.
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

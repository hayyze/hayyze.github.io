-- Remove all account-scoped quota keys when an account is permanently deleted.
-- Keep the private AI request ledger represented in the repository schema.
-- It is internal-only and is not exposed to anon/authenticated API roles.
-- Keep cloud-synced student data tied to the Auth account. The production
-- database already has this CASCADE constraint; this makes clean installations
-- and environments created from the repository schema behave the same way.
DO $SYNC_FK$
DECLARE
    v_user_attnum SMALLINT;
    v_auth_id_attnum SMALLINT;
BEGIN
    SELECT attnum INTO v_user_attnum
    FROM pg_attribute
    WHERE attrelid = 'public.sync_items'::regclass AND attname = 'user_id' AND NOT attisdropped;

    SELECT attnum INTO v_auth_id_attnum
    FROM pg_attribute
    WHERE attrelid = 'auth.users'::regclass AND attname = 'id' AND NOT attisdropped;

    IF v_user_attnum IS NULL OR v_auth_id_attnum IS NULL THEN
        RAISE EXCEPTION 'Cannot verify sync_items account ownership constraint.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.sync_items'::regclass
          AND contype = 'f'
          AND conkey = ARRAY[v_user_attnum]::SMALLINT[]
          AND confrelid = 'auth.users'::regclass
          AND confkey = ARRAY[v_auth_id_attnum]::SMALLINT[]
          AND confdeltype = 'c'
    ) THEN
        NULL; -- Already correct (including the current production schema).
    ELSE
        IF EXISTS (
            SELECT 1 FROM public.sync_items s
            WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = s.user_id)
        ) THEN
            RAISE EXCEPTION 'Orphaned sync_items rows exist; inspect them before adding the Auth foreign key.';
        END IF;

        IF EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.sync_items'::regclass
              AND contype = 'f'
              AND conkey = ARRAY[v_user_attnum]::SMALLINT[]
        ) THEN
            RAISE EXCEPTION 'An incompatible user_id foreign key already exists on sync_items.';
        END IF;

        ALTER TABLE public.sync_items
            ADD CONSTRAINT sync_items_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
END;
$SYNC_FK$;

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

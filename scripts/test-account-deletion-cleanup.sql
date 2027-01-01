-- Verify account deletion removes every account-scoped operational quota key.
-- Synthetic records are inserted and removed in a rollback-only transaction.
DO $$
BEGIN
    IF to_regclass('private.ai_request_events') IS NULL
       OR to_regclass('private.rate_limits') IS NULL THEN
        RAISE EXCEPTION 'Operational cleanup tables are missing';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('private.ai_request_events')) THEN
        RAISE EXCEPTION 'The private AI request ledger must have RLS enabled';
    END IF;
    IF has_table_privilege('anon', 'private.ai_request_events', 'SELECT')
       OR has_table_privilege('authenticated', 'private.ai_request_events', 'SELECT')
       OR has_table_privilege('anon', 'private.ai_request_events', 'INSERT')
       OR has_table_privilege('authenticated', 'private.ai_request_events', 'INSERT') THEN
        RAISE EXCEPTION 'Browser roles must not access the private AI request ledger directly';
    END IF;
    IF NOT has_function_privilege(
        'service_role', 'public.cleanup_deleted_user_operational_data(uuid)', 'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'Only the trusted service role should invoke account cleanup';
    END IF;
    IF has_function_privilege(
        'anon', 'public.cleanup_deleted_user_operational_data(uuid)', 'EXECUTE'
    ) OR has_function_privilege(
        'authenticated', 'public.cleanup_deleted_user_operational_data(uuid)', 'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'Browser roles must not invoke account operational cleanup';
    END IF;
END;
$$;

BEGIN;
SELECT set_config('hayyiz_test.cleanup_user', gen_random_uuid()::text, true);
SELECT set_config('hayyiz_test.other_user', gen_random_uuid()::text, true);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
    (
        current_setting('hayyiz_test.cleanup_user')::uuid,
        'authenticated',
        'authenticated',
        'cleanup-' || current_setting('hayyiz_test.cleanup_user') || '@example.invalid',
        '{"hayyiz_age_confirmed_18":"true","hayyiz_terms_version":"2026-12-03","hayyiz_privacy_notice_version":"2026-12-27"}'::jsonb
    ),
    (
        current_setting('hayyiz_test.other_user')::uuid,
        'authenticated',
        'authenticated',
        'other-' || current_setting('hayyiz_test.other_user') || '@example.invalid',
        '{"hayyiz_age_confirmed_18":"true","hayyiz_terms_version":"2026-12-03","hayyiz_privacy_notice_version":"2026-12-27"}'::jsonb
    );

INSERT INTO private.ai_request_events (user_id)
VALUES
    (current_setting('hayyiz_test.cleanup_user')::uuid),
    (current_setting('hayyiz_test.other_user')::uuid);

INSERT INTO private.rate_limits (key, attempts, window_start, expires_at)
VALUES
    ('assistant:user:' || current_setting('hayyiz_test.cleanup_user'), 1, now(), now() + interval '1 day'),
    ('assistant:user-day:' || current_setting('hayyiz_test.cleanup_user'), 1, now(), now() + interval '1 day'),
    ('rpc:sync_item_write:' || current_setting('hayyiz_test.cleanup_user'), 1, now(), now() + interval '1 day'),
    ('assistant:global:cleanup-test', 1, now(), now() + interval '1 day'),
    ('assistant:user:' || current_setting('hayyiz_test.other_user'), 1, now(), now() + interval '1 day');

SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;

INSERT INTO public.sync_items (user_id, tool, item_id, data)
VALUES
    (current_setting('hayyiz_test.cleanup_user')::uuid, 'notes', 'cleanup-target', '{"id":"cleanup-target"}'::jsonb),
    (current_setting('hayyiz_test.other_user')::uuid, 'notes', 'cleanup-other', '{"id":"cleanup-other"}'::jsonb);

SELECT public.cleanup_deleted_user_operational_data(current_setting('hayyiz_test.cleanup_user')::uuid);
RESET ROLE;

DO $$
DECLARE
    v_user_id UUID := current_setting('hayyiz_test.cleanup_user')::uuid;
    v_other_id UUID := current_setting('hayyiz_test.other_user')::uuid;
BEGIN
    IF EXISTS (SELECT 1 FROM private.ai_request_events WHERE user_id = v_user_id) THEN
        RAISE EXCEPTION 'Deleted-account AI request events were retained';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.sync_items'::regclass
          AND contype = 'f'
          AND conkey = ARRAY[(
              SELECT attnum FROM pg_attribute
              WHERE attrelid = 'public.sync_items'::regclass AND attname = 'user_id'
          )]::SMALLINT[]
          AND confrelid = 'auth.users'::regclass
          AND confkey = ARRAY[(
              SELECT attnum FROM pg_attribute
              WHERE attrelid = 'auth.users'::regclass AND attname = 'id'
          )]::SMALLINT[]
          AND confdeltype = 'c'
    ) THEN
        RAISE EXCEPTION 'sync_items must cascade when an Auth user is deleted';
    END IF;

    -- Simulate the successful Auth deletion. The database FK must remove only
    -- this account's sync rows, atomically with the parent-row deletion.
    DELETE FROM auth.users WHERE id = v_user_id;

    IF EXISTS (SELECT 1 FROM public.sync_items WHERE user_id = v_user_id) THEN
        RAISE EXCEPTION 'Auth deletion retained the deleted account''s synchronized student data';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.sync_items WHERE user_id = v_other_id AND item_id = 'cleanup-other') THEN
        RAISE EXCEPTION 'Auth deletion removed another account''s synchronized data';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM private.ai_request_events WHERE user_id = v_other_id) THEN
        RAISE EXCEPTION 'Cleanup removed another account''s AI request events';
    END IF;
    IF EXISTS (
        SELECT 1 FROM private.rate_limits
        WHERE key IN (
            'assistant:user:' || v_user_id::text,
            'assistant:user-day:' || v_user_id::text,
            'rpc:sync_item_write:' || v_user_id::text
        )
    ) THEN
        RAISE EXCEPTION 'Deleted-account quota or RPC rate-limit keys were retained';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM private.rate_limits WHERE key = 'assistant:global:cleanup-test')
       OR NOT EXISTS (
           SELECT 1 FROM private.rate_limits
           WHERE key = 'assistant:user:' || v_other_id::text
       ) THEN
        RAISE EXCEPTION 'Cleanup removed global or unrelated account rate-limit keys';
    END IF;
END;
$$;
ROLLBACK;

SELECT 'Account operational cleanup migration checks passed.' AS result;

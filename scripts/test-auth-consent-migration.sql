DO $$
DECLARE
    v_restricted_count INTEGER;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = 'hayyiz_auth_consents'
          AND c.relrowsecurity
    ) THEN
        RAISE EXCEPTION 'Google auth consent table must have RLS enabled';
    END IF;

    IF NOT has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'SELECT') THEN
        RAISE EXCEPTION 'Authenticated users need read access to their own consent records';
    END IF;

    IF has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'INSERT')
       OR has_column_privilege('authenticated', 'public.hayyiz_auth_consents', 'accepted_at', 'INSERT')
       OR has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'UPDATE')
       OR has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'DELETE') THEN
        RAISE EXCEPTION 'Consent evidence must only be writable by the trusted RPC/trigger';
    END IF;

    IF NOT has_function_privilege('authenticated', 'public.record_hayyiz_auth_consent(boolean,text,text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'Authenticated users must be able to submit their self-declaration through the RPC';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'on_auth_user_created_capture_hayyiz_consent'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'Email sign-up must capture the existing declaration at Auth user creation';
    END IF;

    IF (
        SELECT count(*) FROM pg_trigger
        WHERE tgname = 'require_account_legal_consent'
          AND NOT tgisinternal
    ) < 7 THEN
        RAISE EXCEPTION 'Account data write triggers must enforce consent, including workspace and sync data';
    END IF;

    SELECT count(*) INTO v_restricted_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND policyname = 'Require account legal consent'
      AND permissive = 'RESTRICTIVE'
      AND roles @> ARRAY['authenticated']::name[];

    IF v_restricted_count < 8 THEN
        RAISE EXCEPTION 'Account data tables must require a consent record; found % restrictive policies', v_restricted_count;
    END IF;
END;
$$;

-- The account-consent migration is applied before this script. Verify that
-- an authenticated account with no declaration cannot call the SECURITY DEFINER
-- workspace RPC. Keep the fixture isolated and roll it back.
BEGIN;
SELECT set_config('hayyiz_test.unconsented', gen_random_uuid()::text, true);
INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data)
VALUES (
    current_setting('hayyiz_test.unconsented')::uuid,
    'authenticated',
    'authenticated',
    current_setting('hayyiz_test.unconsented') || '@example.invalid',
    now(),
    jsonb_build_object('display_name', 'Unconsented consent-migration test')
);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', current_setting('hayyiz_test.unconsented'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object(
    'sub', current_setting('hayyiz_test.unconsented'),
    'role', 'authenticated'
)::text, true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
DO $$
BEGIN
    BEGIN
        PERFORM public.create_workspace('unconsented workspace must fail', NULL);
        RAISE EXCEPTION 'account without an age/policy declaration created a workspace';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END;
$$;
RESET ROLE;
ROLLBACK;

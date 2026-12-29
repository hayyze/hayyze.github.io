-- Exercise the PR's AI quota-consent migration against real PostgreSQL roles.
-- All users and quota counters are synthetic and rolled back.
DO $$
BEGIN
    IF NOT has_function_privilege('authenticated', 'public.consume_ai_quota()', 'EXECUTE') THEN
        RAISE EXCEPTION 'Authenticated users must be able to call the AI quota RPC';
    END IF;
    IF has_function_privilege('anon', 'public.consume_ai_quota()', 'EXECUTE') THEN
        RAISE EXCEPTION 'Anonymous users must not be able to call the AI quota RPC';
    END IF;
END;
$$;

BEGIN;
SELECT set_config('hayyiz_test.quota_unconsented', gen_random_uuid()::text, true);
SELECT set_config('hayyiz_test.quota_outdated', gen_random_uuid()::text, true);
SELECT set_config('hayyiz_test.quota_consented', gen_random_uuid()::text, true);

INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data)
VALUES
(
    current_setting('hayyiz_test.quota_unconsented')::uuid,
    'authenticated', 'authenticated',
    current_setting('hayyiz_test.quota_unconsented') || '@example.invalid',
    now(), jsonb_build_object('display_name', 'Unconsented AI quota test')
),
(
    current_setting('hayyiz_test.quota_outdated')::uuid,
    'authenticated', 'authenticated',
    current_setting('hayyiz_test.quota_outdated') || '@example.invalid',
    now(), jsonb_build_object(
        'hayyiz_age_confirmed_18', true,
        'hayyiz_terms_version', '2026-12-03',
        'hayyiz_privacy_notice_version', '2026-12-03'
    )
),
(
    current_setting('hayyiz_test.quota_consented')::uuid,
    'authenticated', 'authenticated',
    current_setting('hayyiz_test.quota_consented') || '@example.invalid',
    now(), jsonb_build_object(
        'hayyiz_age_confirmed_18', true,
        'hayyiz_terms_version', '2026-12-03',
        'hayyiz_privacy_notice_version', '2026-12-27'
    )
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', current_setting('hayyiz_test.quota_unconsented'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object(
    'sub', current_setting('hayyiz_test.quota_unconsented'),
    'role', 'authenticated'
)::text, true);
DO $$
BEGIN
    BEGIN
        PERFORM public.consume_ai_quota();
        RAISE EXCEPTION 'An account without legal consent consumed AI quota';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END;
$$;

SELECT set_config('request.jwt.claim.sub', current_setting('hayyiz_test.quota_outdated'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object(
    'sub', current_setting('hayyiz_test.quota_outdated'),
    'role', 'authenticated'
)::text, true);
DO $$
BEGIN
    BEGIN
        PERFORM public.consume_ai_quota();
        RAISE EXCEPTION 'An account with an outdated privacy notice consumed AI quota';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END;
$$;

SELECT set_config('request.jwt.claim.sub', current_setting('hayyiz_test.quota_consented'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object(
    'sub', current_setting('hayyiz_test.quota_consented'),
    'role', 'authenticated'
)::text, true);
DO $$
BEGIN
    IF public.consume_ai_quota() IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'A consented account could not consume its first AI quota unit';
    END IF;
END;
$$;
RESET ROLE;
ROLLBACK;

SELECT 'AI quota consent migration checks passed.' AS result;

-- Minimal, server-timestamped evidence of account age and policy consent.
-- Google OAuth users complete the consent screen before OAuth; legacy email users
-- are backfilled from the age declaration captured in Auth metadata.

CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS public.hayyiz_auth_consents (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    age_confirmed_18 BOOLEAN NOT NULL CHECK (age_confirmed_18 IS TRUE),
    terms_version TEXT NOT NULL CHECK (char_length(terms_version) BETWEEN 1 AND 32),
    privacy_notice_version TEXT NOT NULL CHECK (char_length(privacy_notice_version) BETWEEN 1 AND 32),
    auth_method TEXT NOT NULL CHECK (auth_method IN ('google', 'email_password')),
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp(),
    PRIMARY KEY (user_id, terms_version, privacy_notice_version)
);

ALTER TABLE public.hayyiz_auth_consents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.hayyiz_auth_consents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hayyiz_auth_consents TO authenticated;

DROP POLICY IF EXISTS "Users can read own auth consent records" ON public.hayyiz_auth_consents;
CREATE POLICY "Users can read own auth consent records"
ON public.hayyiz_auth_consents FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

-- Clients cannot choose the provider label or write the timestamp directly.
-- The RPC derives both the user id and auth method from the verified Supabase JWT.
CREATE OR REPLACE FUNCTION public.record_hayyiz_auth_consent(
    p_age_confirmed_18 BOOLEAN,
    p_terms_version TEXT,
    p_privacy_notice_version TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id UUID := auth.uid();
    v_app_metadata JSONB := COALESCE((SELECT auth.jwt()) -> 'app_metadata', '{}'::jsonb);
    v_auth_method TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    IF p_age_confirmed_18 IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'The age declaration is required' USING ERRCODE = '22023';
    END IF;

    IF p_terms_version IS DISTINCT FROM '2026-12-03'
       OR p_privacy_notice_version IS DISTINCT FROM '2026-12-27' THEN
        RAISE EXCEPTION 'Unsupported legal document version' USING ERRCODE = '22023';
    END IF;

    IF v_app_metadata ->> 'provider' = 'google' THEN
        v_auth_method := 'google';
    ELSIF v_app_metadata ->> 'provider' = 'email' THEN
        v_auth_method := 'email_password';
    ELSE
        RAISE EXCEPTION 'Unsupported authentication provider' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.hayyiz_auth_consents (
        user_id, age_confirmed_18, terms_version, privacy_notice_version, auth_method
    ) VALUES (
        v_user_id, TRUE, p_terms_version, p_privacy_notice_version, v_auth_method
    )
    ON CONFLICT (user_id, terms_version, privacy_notice_version) DO NOTHING;

    RETURN TRUE;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_hayyiz_auth_consent(BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_hayyiz_auth_consent(BOOLEAN, TEXT, TEXT) TO authenticated;

-- Capture the existing email-registration declaration at account creation.
CREATE OR REPLACE FUNCTION private.capture_hayyiz_signup_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_terms_version TEXT := NEW.raw_user_meta_data ->> 'hayyiz_terms_version';
    v_privacy_version TEXT := NEW.raw_user_meta_data ->> 'hayyiz_privacy_notice_version';
BEGIN
    IF NEW.raw_user_meta_data ->> 'hayyiz_age_confirmed_18' = 'true' THEN
        IF v_terms_version IS NULL OR v_terms_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
            v_terms_version := '2026-12-03';
        END IF;
        IF v_privacy_version IS NULL OR v_privacy_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
            v_privacy_version := '2026-12-03';
        END IF;

        INSERT INTO public.hayyiz_auth_consents (
            user_id, age_confirmed_18, terms_version, privacy_notice_version, auth_method
        ) VALUES (
            NEW.id, TRUE, v_terms_version, v_privacy_version, 'email_password'
        )
        ON CONFLICT (user_id, terms_version, privacy_notice_version) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.capture_hayyiz_signup_consent() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS on_auth_user_created_capture_hayyiz_consent ON auth.users;
CREATE TRIGGER on_auth_user_created_capture_hayyiz_consent
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.capture_hayyiz_signup_consent();

-- Preserve declarations from existing email accounts; account creation time is
-- the closest server-held timestamp for the original declaration.
INSERT INTO public.hayyiz_auth_consents (
    user_id, age_confirmed_18, terms_version, privacy_notice_version, auth_method, accepted_at
)
SELECT
    u.id,
    TRUE,
    CASE
        WHEN u.raw_user_meta_data ->> 'hayyiz_terms_version' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
            THEN u.raw_user_meta_data ->> 'hayyiz_terms_version'
        ELSE '2026-12-03'
    END,
    CASE
        WHEN u.raw_user_meta_data ->> 'hayyiz_privacy_notice_version' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
            THEN u.raw_user_meta_data ->> 'hayyiz_privacy_notice_version'
        ELSE '2026-12-03'
    END,
    'email_password',
    u.created_at
FROM auth.users u
WHERE u.raw_user_meta_data ->> 'hayyiz_age_confirmed_18' = 'true'
ON CONFLICT (user_id, terms_version, privacy_notice_version) DO NOTHING;

-- Add a restrictive gate without replacing the existing per-user/workspace policies.
-- It applies only to authenticated users; anonymous local/guest use is unchanged.
DO $function$
DECLARE
    v_table TEXT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY[
        'profiles',
        'sync_items',
        'workspaces',
        'workspace_members',
        'tasks',
        'task_members',
        'task_progress',
        'focus_sessions',
        'hayyiz_push_subscriptions'
    ] LOOP
        IF to_regclass('public.' || v_table) IS NOT NULL THEN
            EXECUTE format(
                'DROP POLICY IF EXISTS %I ON public.%I',
                'Require account legal consent',
                v_table
            );
            EXECUTE format(
                $policy$CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
                 USING (EXISTS (
                     SELECT 1 FROM public.hayyiz_auth_consents c
                     WHERE c.user_id = (SELECT auth.uid())
                       AND c.age_confirmed_18 IS TRUE
                       AND c.terms_version = '2026-12-03'
                       AND c.privacy_notice_version = '2026-12-27'
                 ))
                 WITH CHECK (EXISTS (
                     SELECT 1 FROM public.hayyiz_auth_consents c
                     WHERE c.user_id = (SELECT auth.uid())
                       AND c.age_confirmed_18 IS TRUE
                       AND c.terms_version = '2026-12-03'
                       AND c.privacy_notice_version = '2026-12-27'
                 ))$policy$,
                'Require account legal consent',
                v_table
            );
        END IF;
    END LOOP;
END;
$function$;

-- Trigger-level checks also cover SECURITY DEFINER workspace RPCs, which otherwise
-- bypass ordinary RLS policies. Service-role maintenance remains able to delete accounts.
CREATE OR REPLACE FUNCTION private.enforce_hayyiz_account_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id UUID := auth.uid();
BEGIN
    IF v_user_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.hayyiz_auth_consents c WHERE c.user_id = v_user_id
          AND c.age_confirmed_18 IS TRUE
          AND c.terms_version = '2026-12-03'
          AND c.privacy_notice_version = '2026-12-27'
    ) THEN
        RAISE EXCEPTION 'Account age and policy consent is required.'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.enforce_hayyiz_account_consent() FROM PUBLIC, anon, authenticated;

DO $function$
DECLARE
    v_table TEXT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY[
        'sync_items',
        'workspaces',
        'workspace_members',
        'tasks',
        'task_members',
        'task_progress',
        'focus_sessions'
    ] LOOP
        IF to_regclass('public.' || v_table) IS NOT NULL THEN
            EXECUTE format(
                'DROP TRIGGER IF EXISTS %I ON public.%I',
                'require_account_legal_consent',
                v_table
            );
            EXECUTE format(
                'CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I
                 FOR EACH ROW EXECUTE FUNCTION private.enforce_hayyiz_account_consent()',
                'require_account_legal_consent',
                v_table
            );
        END IF;
    END LOOP;
END;
$function$;

-- This SECURITY DEFINER read RPC does not pass through table RLS, so add the
-- same consent condition directly to its result set.
CREATE OR REPLACE FUNCTION public.get_my_workspace_invitations()
RETURNS TABLE (
    invitation_id UUID,
    workspace_id UUID,
    workspace_name TEXT,
    workspace_description TEXT,
    inviter_name TEXT,
    created_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT
        wi.id,
        wi.workspace_id,
        w.name,
        w.description,
        COALESCE(p.display_name, 'عضو'),
        wi.created_at,
        wi.expires_at
    FROM private.workspace_invitations wi
    JOIN public.workspaces w ON w.id = wi.workspace_id
    LEFT JOIN public.profiles p ON p.id = wi.invited_by
    WHERE wi.invited_user_id = (SELECT auth.uid())
      AND wi.expires_at > statement_timestamp()
      AND EXISTS (
          SELECT 1 FROM public.hayyiz_auth_consents c
          WHERE c.user_id = (SELECT auth.uid())
                       AND c.age_confirmed_18 IS TRUE
                       AND c.terms_version = '2026-12-03'
                       AND c.privacy_notice_version = '2026-12-27'
      )
    ORDER BY wi.created_at DESC
    LIMIT 50;
$function$;

COMMENT ON TABLE public.hayyiz_auth_consents IS
    'Minimal legal-consent evidence: account id, age declaration, policy versions, auth method, and server timestamp.';
COMMENT ON COLUMN public.hayyiz_auth_consents.accepted_at IS
    'Server-generated timestamp; authenticated clients cannot insert, update, or delete consent evidence.';

-- Explicitly gate this SECURITY DEFINER entry point before creating a workspace.
-- Keep this check here in addition to the row trigger so the RPC cannot bypass
-- the account-consent requirement if trigger execution context changes.
CREATE OR REPLACE FUNCTION public.create_workspace(
    p_name TEXT,
    p_description TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_creator_id UUID := auth.uid();
    v_clean_name TEXT := trim(p_name);
    v_workspace RECORD;
BEGIN
    IF v_creator_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Authentication required.' USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.hayyiz_auth_consents c
        WHERE c.user_id = v_creator_id
          AND c.age_confirmed_18 IS TRUE
          AND c.terms_version = '2026-12-03'
          AND c.privacy_notice_version = '2026-12-27'
    ) THEN
        RAISE EXCEPTION 'Account age and policy consent is required.'
            USING ERRCODE = '42501';
    END IF;

    IF v_clean_name IS NULL OR v_clean_name = '' THEN
        RAISE EXCEPTION 'Invalid argument: Workspace name is required.' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_clean_name) > 80 OR COALESCE(char_length(p_description), 0) > 500 THEN
        RAISE EXCEPTION 'Workspace name or description exceeds the allowed length.' USING ERRCODE = '22023';
    END IF;
    IF NOT private.consume_rpc_rate_limit('workspace_create') THEN
        RAISE EXCEPTION 'Rate limit exceeded. Please retry later.'
            USING ERRCODE = 'PGRST',
                  DETAIL = '{"status": 429, "status_text": "Too Many Requests"}',
                  HINT = 'HTTP 429 Too Many Requests';
    END IF;

    INSERT INTO public.workspaces (
        name,
        description,
        created_by
    )
    VALUES (
        v_clean_name,
        p_description,
        v_creator_id
    )
    RETURNING * INTO v_workspace;

    RETURN jsonb_build_object(
        'success', true,
        'workspace', row_to_json(v_workspace)
    );
END;
$function$;

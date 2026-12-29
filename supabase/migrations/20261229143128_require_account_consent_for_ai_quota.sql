-- Match the account-consent predicate enforced by public.create_workspace().
-- Forward-only migration; no production database is changed by this pull request.
CREATE OR REPLACE FUNCTION public.consume_ai_quota()
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
    v_user_id UUID := auth.uid();
    v_global_key TEXT := 'assistant:global:' || to_char(now() at time zone 'UTC', 'YYYYMMDD');
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Authentication required.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.hayyiz_auth_consents c
        WHERE c.user_id = v_user_id
          AND c.age_confirmed_18 IS TRUE
          AND c.terms_version = '2026-12-03'
          AND c.privacy_notice_version = '2026-12-27'
    ) THEN
        RAISE EXCEPTION 'Account age and policy consent is required.' USING ERRCODE = '42501';
    END IF;
    IF NOT private.check_rate_limit('assistant:user:' || v_user_id::text, 8, 600) THEN RETURN FALSE; END IF;
    IF NOT private.check_rate_limit('assistant:user-day:' || v_user_id::text, 15, 86400) THEN RETURN FALSE; END IF;
    IF NOT private.check_rate_limit(v_global_key, 100, 86400) THEN RETURN FALSE; END IF;
    RETURN TRUE;
END;
$function$;
REVOKE ALL ON FUNCTION public.consume_ai_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota() TO authenticated;

DO $$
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

    IF NOT has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'SELECT')
       OR NOT has_column_privilege('authenticated', 'public.hayyiz_auth_consents', 'user_id', 'INSERT') THEN
        RAISE EXCEPTION 'Authenticated users need own-row read and insert privileges';
    END IF;

    IF has_column_privilege('authenticated', 'public.hayyiz_auth_consents', 'accepted_at', 'INSERT')
       OR has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'UPDATE')
       OR has_table_privilege('authenticated', 'public.hayyiz_auth_consents', 'DELETE') THEN
        RAISE EXCEPTION 'Consent timestamp and evidence must not be client-editable';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'hayyiz_auth_consents'
          AND policyname = 'Users can insert own Google auth consent'
          AND with_check ILIKE '%auth.uid%'
          AND with_check ILIKE '%auth.jwt%'
    ) THEN
        RAISE EXCEPTION 'Google consent insert policy must bind user id and Google provider claims';
    END IF;
END;
$$;

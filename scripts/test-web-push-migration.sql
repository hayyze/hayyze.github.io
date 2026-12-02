DO $$
DECLARE
    table_name TEXT;
    function_signature TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'public.hayyiz_push_subscriptions',
        'public.hayyiz_push_jobs'
    ] LOOP
        IF to_regclass(table_name) IS NULL THEN
            RAISE EXCEPTION 'Missing Web Push table: %', table_name;
        END IF;
        IF NOT (
            SELECT relrowsecurity
            FROM pg_class
            WHERE oid = to_regclass(table_name)
        ) THEN
            RAISE EXCEPTION 'RLS is disabled on %', table_name;
        END IF;
        IF has_table_privilege('anon', table_name, 'SELECT')
           OR has_table_privilege('authenticated', table_name, 'SELECT') THEN
            RAISE EXCEPTION 'Browser roles can read private Web Push data in %', table_name;
        END IF;
        IF NOT has_table_privilege('service_role', table_name, 'SELECT')
           OR NOT has_table_privilege('service_role', table_name, 'INSERT')
           OR NOT has_table_privilege('service_role', table_name, 'UPDATE')
           OR NOT has_table_privilege('service_role', table_name, 'DELETE') THEN
            RAISE EXCEPTION 'Service role lacks Web Push access to %', table_name;
        END IF;
    END LOOP;

    FOREACH function_signature IN ARRAY ARRAY[
        'public.hayyiz_read_web_push_config()',
        'public.hayyiz_store_web_push_config(text,text,text,text)',
        'public.hayyiz_schedule_web_push_job(text,text,text,timestamp with time zone,jsonb)',
        'public.hayyiz_cancel_web_push_jobs(text,text)',
        'public.hayyiz_claim_due_web_push_jobs(integer)'
    ] LOOP
        IF to_regprocedure(function_signature) IS NULL THEN
            RAISE EXCEPTION 'Missing Web Push function: %', function_signature;
        END IF;
        IF has_function_privilege('anon', function_signature, 'EXECUTE')
           OR has_function_privilege('authenticated', function_signature, 'EXECUTE') THEN
            RAISE EXCEPTION 'Browser role can execute privileged Web Push function: %', function_signature;
        END IF;
        IF NOT has_function_privilege('service_role', function_signature, 'EXECUTE') THEN
            RAISE EXCEPTION 'Service role cannot execute Web Push function: %', function_signature;
        END IF;
    END LOOP;

    IF to_regnamespace('cron') IS NOT NULL
       AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        IF NOT EXISTS (
            SELECT 1 FROM cron.job
            WHERE jobname = 'hayyiz-web-push-dispatch'
              AND schedule = '15 seconds'
              AND active = TRUE
        ) THEN
            RAISE EXCEPTION 'The Web Push dispatcher Cron job is missing or inactive.';
        END IF;
    END IF;
END;
$$;

SELECT 'Web Push migration security checks passed.' AS result;

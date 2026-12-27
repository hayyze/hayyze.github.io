create or replace function public.consume_ai_quota()
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_user_id uuid := auth.uid();
    v_global_key text := 'assistant:global:' || to_char(now() at time zone 'UTC', 'YYYYMMDD');
begin
    if v_user_id is null then
        raise exception 'Unauthorized: Authentication required.' using errcode = '42501';
    end if;
    if not private.check_rate_limit('assistant:user:' || v_user_id::text, 8, 600) then
        return false;
    end if;
    -- Per-account daily cap, checked before the shared allowance.
    if not private.check_rate_limit('assistant:user-day:' || v_user_id::text, 15, 86400) then
        return false;
    end if;
    if not private.check_rate_limit(v_global_key, 100, 86400) then
        return false;
    end if;
    return true;
end;
$function$;

-- Members join only through the invitation RPC or workspace creation (both SECURITY DEFINER).
drop policy if exists "Owners can add members" on public.workspace_members;

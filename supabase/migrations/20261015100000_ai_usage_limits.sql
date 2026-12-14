create table if not exists public.kaiwriter_ai_usage (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null default current_date, requests integer not null default 0,
 primary key(user_id,day)
);
alter table public.kaiwriter_ai_usage enable row level security;
create or replace function public.kaiwriter_consume_ai_quota(p_user_id uuid,p_user_limit integer,p_global_limit integer)
returns boolean language plpgsql security invoker set search_path=public as $$
declare used integer; total integer;
begin
 -- Global lock ensures the daily cap cannot be bypassed by parallel accounts.
 perform pg_advisory_xact_lock(7241061501);
 select coalesce(sum(requests),0) into total from public.kaiwriter_ai_usage where day=current_date;
 select requests into used from public.kaiwriter_ai_usage where user_id=p_user_id and day=current_date;
 if total>=p_global_limit or coalesce(used,0)>=p_user_limit then return false; end if;
 insert into public.kaiwriter_ai_usage(user_id,day,requests) values(p_user_id,current_date,1)
 on conflict(user_id,day) do update set requests=kaiwriter_ai_usage.requests+1;
 return true;
end $$;
revoke all on function public.kaiwriter_consume_ai_quota(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.kaiwriter_consume_ai_quota(uuid,integer,integer) to service_role;

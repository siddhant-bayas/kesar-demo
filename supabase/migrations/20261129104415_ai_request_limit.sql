create table kesar_private.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  hour_start timestamptz not null,
  requests integer not null default 0,
  primary key (user_id, hour_start)
);
create function public.kesar_ai_quota() returns boolean
language plpgsql security definer set search_path='' as $$
declare total integer;
begin
  if auth.uid() is null or not public.kesar_is_adult() then return false; end if;
  insert into kesar_private.ai_usage(user_id,hour_start,requests)
  values(auth.uid(),date_trunc('hour',now()),1)
  on conflict(user_id,hour_start) do update
  set requests = kesar_private.ai_usage.requests + 1
  where kesar_private.ai_usage.requests < 30
  returning requests into total;
  return total is not null;
end $$;
revoke all on function public.kesar_ai_quota() from public,anon;
grant execute on function public.kesar_ai_quota() to authenticated;

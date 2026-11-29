create table public.kesar_event_reflections (
  event_id text not null,
  member uuid not null default auth.uid(),
  pace smallint not null check (pace between 1 and 3),
  inclusion smallint not null check (inclusion between 1 and 3),
  primary key (event_id, member),
  foreign key (event_id, member) references public.kesar_attendees(event_id,user_id) on delete cascade
);
alter table public.kesar_event_reflections enable row level security;
revoke all on public.kesar_event_reflections from public, anon, authenticated;
grant select on public.kesar_event_reflections to authenticated;
grant insert(event_id,member,pace,inclusion), update(pace,inclusion) on public.kesar_event_reflections to authenticated;

create function public.kesar_reflection_open(e text) returns boolean
language sql stable security invoker set search_path='' as $$
  select (select public.kesar_is_adult()) and public.kesar_checked_in(e) and exists (
    select 1 from public.kesar_events where id=e and host_id is distinct from (select auth.uid())
      and (host_id is null or starts_at<=now()) and starts_at+interval '1 day'>now()
  )
$$;
revoke all on function public.kesar_reflection_open(text) from public,anon;
grant execute on function public.kesar_reflection_open(text) to authenticated;
create policy "Read your own reflection" on public.kesar_event_reflections for select to authenticated
  using(member=(select auth.uid()) and (select public.kesar_is_adult()));
create policy "Send feedback after checking in" on public.kesar_event_reflections for insert to authenticated
  with check(member=(select auth.uid()) and public.kesar_reflection_open(event_id));
create policy "Revise feedback before the recap" on public.kesar_event_reflections for update to authenticated
  using(member=(select auth.uid()) and public.kesar_reflection_open(event_id))
  with check(member=(select auth.uid()) and public.kesar_reflection_open(event_id));

-- Only this host-scoped aggregate can cross the individual feedback read policy.
create function kesar_private.host_recap(e text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare starts timestamptz;
begin
  if auth.uid() is null or not public.kesar_is_adult() then raise exception 'Host access required'; end if;
  select starts_at into starts from public.kesar_events where id=e and host_id=auth.uid();
  if not found then raise exception 'Host access required'; end if;
  if now() < starts + interval '1 day' then return jsonb_build_object('state','collecting'); end if;
  return (select case when count(*)<3 then jsonb_build_object('state','private')
    else jsonb_build_object('state','ready',
      'pace',case when avg(pace)<1.66 then 'slower' when avg(pace)>2.34 then 'faster' else 'balanced' end,
      'inclusion',case when avg(inclusion)>=2.5 then 'included' else 'mixed' end) end
    from public.kesar_event_reflections where event_id=e);
end $$;
revoke all on function kesar_private.host_recap(text) from public,anon;
grant execute on function kesar_private.host_recap(text) to authenticated;
create function public.kesar_host_recap(e text) returns jsonb
language sql stable security invoker set search_path='' as $$ select kesar_private.host_recap(e) $$;
revoke all on function public.kesar_host_recap(text) from public,anon;
grant execute on function public.kesar_host_recap(text) to authenticated;

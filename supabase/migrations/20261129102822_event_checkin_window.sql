-- Keep the attendee and host actions within the same window as the event pass.
create or replace function public.kesar_open_checkin(e text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.kesar_events set checkin_open = true
  where id = e and host_id = (select auth.uid()) and (select public.kesar_is_adult())
    and now() >= starts_at - interval '2 hours'
    and now() < starts_at + interval '24 hours';
  if not found then raise exception 'Host check-in is available from two hours before the event until 24 hours after its start.'; end if;
end $$;

create or replace function public.kesar_checkin(e text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.kesar_attendees a set checked_in = true
  where a.event_id = e and a.user_id = (select auth.uid()) and (select public.kesar_is_adult())
    and exists (
      select 1 from public.kesar_events v where v.id = e and v.checkin_open
        and (v.host_id is null or now() >= v.starts_at - interval '2 hours')
        and now() < v.starts_at + interval '24 hours'
    );
  if not found then raise exception 'Check-in is closed or this account has no reservation.'; end if;
end $$;

revoke all on function public.kesar_open_checkin(text), public.kesar_checkin(text) from public, anon;
grant execute on function public.kesar_open_checkin(text), public.kesar_checkin(text) to authenticated;

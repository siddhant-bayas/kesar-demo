create table public.kesar_blocks (
  blocker uuid references auth.users on delete cascade default auth.uid(),
  blocked uuid references auth.users on delete cascade,
  primary key (blocker,blocked),
  check(blocker<>blocked)
);
alter table public.kesar_blocks enable row level security;
create policy "Manage own blocks" on public.kesar_blocks for all to authenticated
  using(blocker=auth.uid()) with check(blocker=auth.uid());
grant select,insert,delete on public.kesar_blocks to authenticated;

create or replace function public.kesar_connected(e text, peer uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select not exists(select 1 from public.kesar_blocks where
    (blocker,blocked) in ((auth.uid(),peer),(peer,auth.uid()))) and exists(
    select 1 from public.kesar_invites a join public.kesar_invites b on
    (a.event_id,a.sender,a.recipient,a.kind)=(b.event_id,b.recipient,b.sender,b.kind)
    where a.event_id=e and a.sender=auth.uid() and a.recipient=peer)
$$;
create or replace function public.kesar_connection_options(e text) returns table(peer uuid,kind text)
language sql stable security definer set search_path='' as $$
  select other.user_id,t.kind from public.kesar_attendees me
  join public.kesar_attendees other on other.event_id=me.event_id and other.user_id<>me.user_id
  cross join (values ('friends'),('dating')) t(kind)
  where me.event_id=e and me.user_id=auth.uid() and me.checked_in and other.checked_in
    and me.intent in ('both',t.kind) and other.intent in ('both',t.kind)
    and not exists(select 1 from public.kesar_blocks where
      (blocker,blocked) in ((me.user_id,other.user_id),(other.user_id,me.user_id)))
$$;
create function public.kesar_inbox() returns table(event_id text, title text, peer uuid, display_name text)
language sql stable security definer set search_path='' as $$
  select e.id as event_id,e.title,null::uuid as peer,null::text as display_name
    from public.kesar_events e join public.kesar_attendees a on a.event_id=e.id
    where a.user_id=auth.uid()
  union
  select e.id,e.title,b.user_id,b.name
    from public.kesar_invites i
    join public.kesar_events e on e.id=i.event_id
    join public.kesar_attendees b on (b.event_id,b.user_id)=(i.event_id,i.recipient)
    where i.sender=auth.uid() and public.kesar_connected(i.event_id,i.recipient)
  order by title, display_name nulls first
  limit 120
$$;
revoke all on function public.kesar_inbox() from public;
grant execute on function public.kesar_inbox() to authenticated;

create function public.kesar_block_peer(e text, peer uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.kesar_connected(e,peer) then raise exception 'Conversation unavailable'; end if;
  insert into public.kesar_blocks(blocker,blocked) values(auth.uid(),peer) on conflict do nothing;
end $$;
revoke all on function public.kesar_block_peer(text,uuid) from public;
grant execute on function public.kesar_block_peer(text,uuid) to authenticated;

create table public.kesar_people (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (length(btrim(display_name)) between 2 and 60),
  city text not null default 'Pune' check(length(btrim(city)) between 2 and 50),
  bio text not null default '' check(length(bio)<=280),
  prompt text not null default 'A plan I would say yes to' check(length(prompt)<=70),
  answer text not null default '' check(length(answer)<=280),
  pace text not null check(pace in ('quiet','balanced','social')),
  intent text not null check(intent in ('friends','dating','both','activity')),
  interests text[] not null check(cardinality(interests) between 1 and 8 and interests <@ array['creative','outdoors','quiet','music','food','fitness','games','learning']),
  discoverable boolean not null default false
);
alter table public.kesar_people enable row level security;
create function public.kesar_can_see_person(peer uuid) returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and not exists (
    select 1 from public.kesar_blocks where (blocker,blocked) in ((auth.uid(),peer),(peer,auth.uid()))
  )
$$;
revoke all on function public.kesar_can_see_person(uuid) from public;
grant execute on function public.kesar_can_see_person(uuid) to authenticated;
create policy "Discover people who opt in" on public.kesar_people for select to authenticated
  using(user_id=auth.uid() or (discoverable and public.kesar_can_see_person(user_id)));
create policy "Create own profile" on public.kesar_people for insert to authenticated with check(user_id=auth.uid());
create policy "Edit own profile" on public.kesar_people for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update on public.kesar_people to authenticated;
create index kesar_people_interests on public.kesar_people using gin(interests);
create index kesar_people_discovery on public.kesar_people(username) where discoverable;

create table public.kesar_event_saves (
  user_id uuid references auth.users on delete cascade default auth.uid(),
  event_id text references public.kesar_events on delete cascade,
  primary key(user_id,event_id)
);
alter table public.kesar_event_saves enable row level security;
create policy "Own saved events" on public.kesar_event_saves to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,delete on public.kesar_event_saves to authenticated;

create table public.kesar_people_likes (
  sender uuid references public.kesar_people(user_id) on delete cascade default auth.uid(),
  recipient uuid references public.kesar_people(user_id) on delete cascade,
  note text not null default '' check(length(note)<=300),
  primary key(sender,recipient), check(sender<>recipient)
);
alter table public.kesar_people_likes enable row level security;
create policy "People can read likes addressed to them" on public.kesar_people_likes for select to authenticated
  using((sender=auth.uid() and public.kesar_can_see_person(recipient)) or (recipient=auth.uid() and public.kesar_can_see_person(sender)));
create policy "People send likes from own discoverable profile" on public.kesar_people_likes for insert to authenticated
  with check(sender=auth.uid() and public.kesar_can_see_person(recipient)
    and exists(select 1 from public.kesar_people where user_id=sender and discoverable)
    and exists(select 1 from public.kesar_people where user_id=recipient and discoverable));
create policy "People can withdraw their likes" on public.kesar_people_likes for delete to authenticated using(sender=auth.uid());
grant select,insert,delete on public.kesar_people_likes to authenticated;

create function public.kesar_people_matched(peer uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.kesar_can_see_person(peer) and exists(select 1 from public.kesar_people_likes where sender=auth.uid() and recipient=peer)
  and exists(select 1 from public.kesar_people_likes where sender=peer and recipient=auth.uid())
$$;
revoke all on function public.kesar_people_matched(uuid) from public;
grant execute on function public.kesar_people_matched(uuid) to authenticated;
create table public.kesar_people_messages (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.kesar_people(user_id) on delete cascade default auth.uid(),
  recipient uuid not null references public.kesar_people(user_id) on delete cascade,
  body text not null check(length(btrim(body)) between 1 and 600),
  sent_at timestamptz not null default now(),
  check(sender<>recipient)
);
alter table public.kesar_people_messages enable row level security;
create policy "Mutual People matches read messages" on public.kesar_people_messages for select to authenticated
  using((sender=auth.uid() and public.kesar_people_matched(recipient)) or (recipient=auth.uid() and public.kesar_people_matched(sender)));
create policy "Mutual People matches can message" on public.kesar_people_messages for insert to authenticated
  with check(sender=auth.uid() and public.kesar_people_matched(recipient));
grant select,insert on public.kesar_people_messages to authenticated;
create index kesar_people_message_thread on public.kesar_people_messages(sender,recipient,sent_at desc);

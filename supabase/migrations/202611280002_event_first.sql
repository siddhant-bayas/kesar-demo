create table public.kesar_events (
  id text primary key, title text not null, topic text not null, venue text not null,
  description text not null, access_notes text not null, starts_at timestamptz not null,
  cover integer not null check (cover between 0 and 3), capacity integer not null,
  price integer not null default 0, checkin_open boolean not null default false
);
create table public.kesar_attendees (
  event_id text references public.kesar_events on delete cascade,
  user_id uuid references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  intent text not null check (intent in ('friends','dating','both','activity')),
  checked_in boolean not null default false, primary key (event_id,user_id)
);
create table public.kesar_invites (
  event_id text not null, sender uuid not null, recipient uuid not null,
  kind text not null check (kind in ('friends','dating')),
  primary key(event_id,sender,recipient,kind), check(sender <> recipient),
  foreign key(event_id,sender) references public.kesar_attendees on delete cascade,
  foreign key(event_id,recipient) references public.kesar_attendees on delete cascade
);
create table public.kesar_messages (
  id uuid primary key default gen_random_uuid(), event_id text not null, sender uuid not null,
  recipient uuid, body text not null check (char_length(btrim(body)) between 1 and 600),
  sent_at timestamptz not null default now(),
  foreign key(event_id,sender) references public.kesar_attendees on delete cascade,
  foreign key(event_id,recipient) references public.kesar_attendees on delete cascade
);
alter table public.kesar_events enable row level security;
alter table public.kesar_attendees enable row level security;
alter table public.kesar_invites enable row level security;
alter table public.kesar_messages enable row level security;
create function public.kesar_joined(e text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.kesar_attendees where event_id=e and user_id=auth.uid())
$$;
create function public.kesar_connected(e text, peer uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.kesar_invites a join public.kesar_invites b on
    (a.event_id,a.sender,a.recipient,a.kind)=(b.event_id,b.recipient,b.sender,b.kind)
    where a.event_id=e and a.sender=auth.uid() and a.recipient=peer)
$$;
create policy "Read catalog" on public.kesar_events for select to anon, authenticated using (true);
create policy "See attendees of joined events" on public.kesar_attendees for select to authenticated using(public.kesar_joined(event_id));
create policy "Read own signals" on public.kesar_invites for select to authenticated using(sender=auth.uid());
create policy "Read group and own private messages" on public.kesar_messages for select to authenticated using(
  case when recipient is null then public.kesar_joined(event_id)
  when sender=auth.uid() then public.kesar_connected(event_id,recipient)
  when recipient=auth.uid() then public.kesar_connected(event_id,sender)
  else false end
);
create policy "Send to groups and mutual connections" on public.kesar_messages for insert to authenticated with check(
  sender=auth.uid() and (case when recipient is null then public.kesar_joined(event_id) else public.kesar_connected(event_id,recipient) end)
);
create function public.kesar_reserve(e text, display_name text, connection_intent text)
returns void language plpgsql security definer set search_path='' as $$
declare seats integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select capacity into seats from public.kesar_events where id=e for update;
  if seats is null then raise exception 'Event unavailable'; end if;
  if not exists(select 1 from public.kesar_attendees where event_id=e and user_id=auth.uid()) and
    (select count(*) from public.kesar_attendees where event_id=e)>=seats then raise exception 'This event is full'; end if;
  insert into public.kesar_attendees values(e,auth.uid(),btrim(display_name),connection_intent,false)
    on conflict(event_id,user_id) do update set name=excluded.name, intent=excluded.intent
    where not kesar_attendees.checked_in;
end $$;
create function public.kesar_checkin(e text) returns void language plpgsql security definer set search_path='' as $$
begin
  update public.kesar_attendees set checked_in=true where event_id=e and user_id=auth.uid()
    and exists(select 1 from public.kesar_events where id=e and checkin_open);
  if not found then raise exception 'Check-in is not open for this reservation'; end if;
end $$;
create function public.kesar_signal(e text, peer uuid, connection_kind text) returns void language plpgsql security definer set search_path='' as $$
begin
  if peer=auth.uid() or connection_kind not in ('friends','dating') or
    2 <> (select count(*) from public.kesar_attendees where event_id=e and user_id in (auth.uid(),peer)
      and checked_in and intent in ('both',connection_kind)) then raise exception 'This connection option is unavailable'; end if;
  insert into public.kesar_invites values(e,auth.uid(),peer,connection_kind) on conflict do nothing;
end $$;
revoke all on function public.kesar_joined(text), public.kesar_connected(text,uuid),
  public.kesar_reserve(text,text,text), public.kesar_checkin(text), public.kesar_signal(text,uuid,text) from public;
grant execute on function public.kesar_joined(text), public.kesar_connected(text,uuid),
  public.kesar_reserve(text,text,text), public.kesar_checkin(text), public.kesar_signal(text,uuid,text) to authenticated;
grant select on public.kesar_events to anon, authenticated;
grant select on public.kesar_attendees,public.kesar_invites,public.kesar_messages to authenticated;
grant insert on public.kesar_messages to authenticated;
insert into public.kesar_events values
 ('clay','Clay & conversations','creative','Kala Studio · Koregaon Park','Make a small clay bowl with a host and a table of new people. All materials are included and beginners are welcome.','Seated activity. Ask the demo host about step-free access.',now()+interval '1 day',0,8,0,true),
 ('sketch','The slow sketch walk','outdoors','Aga Khan Palace gardens','Bring a pencil or borrow one. We’ll stop to sketch, compare notes and get a little fresh air.','Outdoor walk with optional seated sketching.',now()+interval '2 days',1,8,0,true),
 ('coffee','Coffee & paperbacks','quiet','Brew House · Viman Nagar','Bring a book you loved and trade a recommendation over coffee. Order at the counter if you like.','Small group and low background noise.',now()+interval '3 days',2,8,0,true),
 ('vinyl','Side B listening club','music','Camp Record Room','Bring one song with a story behind it. Everyone gets a turn at the record player.','Seated listening session with adjustable volume.',now()+interval '4 days',3,8,0,true);

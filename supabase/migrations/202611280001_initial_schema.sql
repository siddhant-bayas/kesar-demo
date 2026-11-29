-- Kesar core schema. Sensitive matching signals are separated from public-facing profiles.
create extension if not exists pgcrypto;

create type public.relationship_intent as enum ('long_term', 'short_term', 'open_to_exploring', 'friendship_first');
create type public.pod_status as enum ('forming', 'confirmed', 'completed', 'cancelled');
create type public.event_status as enum ('draft', 'published', 'live', 'completed', 'cancelled');
create type public.rsvp_status as enum ('invited', 'confirmed', 'declined', 'checked_in', 'no_show');
create type public.safety_status as enum ('open', 'reviewing', 'resolved');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  pronouns text,
  city text,
  avatar_path text,
  is_host boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.onboarding_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  birth_date date,
  relationship_intent public.relationship_intent,
  orientation text[] not null default '{}', social_battery smallint check (social_battery between 1 and 5),
  humor_energy text[] not null default '{}', values text[] not null default '{}', lifestyle text[] not null default '{}',
  boundaries text[] not null default '{}', accessibility_needs text[] not null default '{}', dealbreakers text[] not null default '{}',
  profile_summary text, onboarding_complete boolean not null default false, updated_at timestamptz not null default now()
);
create table public.pods (
  id uuid primary key default gen_random_uuid(), title text not null, rationale text not null,
  status public.pod_status not null default 'forming', intent public.relationship_intent, city text,
  min_members smallint not null default 4 check(min_members between 4 and 8), max_members smallint not null default 6 check(max_members between 4 and 8),
  created_at timestamptz not null default now()
);
create table public.pod_members (
  pod_id uuid not null references public.pods(id) on delete cascade, profile_id uuid not null references public.profiles(id) on delete cascade,
  rationale text, joined_at timestamptz not null default now(), primary key (pod_id, profile_id)
);
create table public.events (
  id uuid primary key default gen_random_uuid(), pod_id uuid references public.pods(id) on delete set null,
  host_id uuid not null references public.profiles(id), title text not null, description text, venue_name text, venue_address text,
  starts_at timestamptz not null, ends_at timestamptz not null, price_cents integer not null default 0,
  status public.event_status not null default 'draft', accessibility_notes text, created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table public.event_attendance (
  event_id uuid not null references public.events(id) on delete cascade, profile_id uuid not null references public.profiles(id) on delete cascade,
  status public.rsvp_status not null default 'invited', checked_in_at timestamptz, created_at timestamptz not null default now(), primary key(event_id, profile_id)
);
create table public.group_messages (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade, body text not null check(char_length(body) between 1 and 800),
  created_at timestamptz not null default now()
);
create table public.vibe_check_responses (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade, comfort smallint not null check(comfort between 1 and 5),
  energy smallint not null check(energy between 1 and 5), included smallint not null check(included between 1 and 5),
  created_at timestamptz not null default now(), unique(event_id, profile_id)
);
create table public.safety_reports (
  id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id) on delete set null,
  reporter_id uuid not null references public.profiles(id) on delete cascade, request_host_checkin boolean not null default false,
  request_safety_contact boolean not null default false, details text, status public.safety_status not null default 'open', created_at timestamptz not null default now()
);
create table public.post_event_pulses (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade, felt_safe smallint check(felt_safe between 1 and 5),
  felt_included smallint check(felt_included between 1 and 5), attraction_notes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(), unique(event_id, profile_id)
);
create table public.mutual_interest (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade,
  from_profile_id uuid not null references public.profiles(id) on delete cascade, to_profile_id uuid not null references public.profiles(id) on delete cascade,
  would_see_again boolean not null, contact_opt_in boolean not null default false, created_at timestamptz not null default now(),
  unique(event_id, from_profile_id, to_profile_id), check(from_profile_id <> to_profile_id)
);
create table public.second_date_confirmations (
  id uuid primary key default gen_random_uuid(), mutual_interest_id uuid not null references public.mutual_interest(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade, happened boolean, created_at timestamptz not null default now(), unique(mutual_interest_id, profile_id)
);
create table public.user_blocks (blocker_id uuid not null references public.profiles(id) on delete cascade, blocked_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key(blocker_id, blocked_id), check(blocker_id <> blocked_id));
create table public.billing_records (id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.profiles(id) on delete cascade, kind text not null, amount_cents integer not null, currency text not null default 'INR', provider_reference text, created_at timestamptz not null default now());

create or replace function public.is_event_member(target_event uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.event_attendance where event_id = target_event and profile_id = auth.uid()) $$;
create or replace function public.is_event_host(target_event uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.events where id = target_event and host_id = auth.uid()) $$;
create or replace function public.is_pod_member(target_pod uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.pod_members where pod_id = target_pod and profile_id = auth.uid()) $$;

alter table public.profiles enable row level security; alter table public.onboarding_profiles enable row level security; alter table public.pods enable row level security; alter table public.pod_members enable row level security; alter table public.events enable row level security; alter table public.event_attendance enable row level security; alter table public.group_messages enable row level security; alter table public.vibe_check_responses enable row level security; alter table public.safety_reports enable row level security; alter table public.post_event_pulses enable row level security; alter table public.mutual_interest enable row level security; alter table public.second_date_confirmations enable row level security; alter table public.user_blocks enable row level security; alter table public.billing_records enable row level security;

create policy "profiles visible to self or event peers" on public.profiles for select using (id = auth.uid() or exists(select 1 from public.event_attendance mine join public.event_attendance peer on mine.event_id=peer.event_id where mine.profile_id=auth.uid() and peer.profile_id=profiles.id));
create policy "users maintain own profile" on public.profiles for all using(id=auth.uid()) with check(id=auth.uid());
create policy "private onboarding is owner only" on public.onboarding_profiles for all using(profile_id=auth.uid()) with check(profile_id=auth.uid());
create policy "members read own pods" on public.pods for select using(public.is_pod_member(id));
create policy "members read peer memberships" on public.pod_members for select using(public.is_pod_member(pod_id));
create policy "attendees and host read events" on public.events for select using(public.is_event_member(id) or public.is_event_host(id));
create policy "host maintains events" on public.events for all using(host_id=auth.uid()) with check(host_id=auth.uid());
create policy "attendees read attendance" on public.event_attendance for select using(public.is_event_member(event_id) or public.is_event_host(event_id));
create policy "users update their own rsvp" on public.event_attendance for update using(profile_id=auth.uid()) with check(profile_id=auth.uid());
create policy "event members read messages" on public.group_messages for select using(public.is_event_member(event_id));
create policy "event members send messages" on public.group_messages for insert with check(sender_id=auth.uid() and public.is_event_member(event_id));
create policy "users own vibe check" on public.vibe_check_responses for all using(profile_id=auth.uid()) with check(profile_id=auth.uid() and public.is_event_member(event_id));
create policy "reporter owns safety report" on public.safety_reports for all using(reporter_id=auth.uid()) with check(reporter_id=auth.uid());
create policy "users own event pulse" on public.post_event_pulses for all using(profile_id=auth.uid()) with check(profile_id=auth.uid() and public.is_event_member(event_id));
create policy "users own interest signals" on public.mutual_interest for all using(from_profile_id=auth.uid()) with check(from_profile_id=auth.uid() and public.is_event_member(event_id));
create policy "users own confirmations" on public.second_date_confirmations for all using(profile_id=auth.uid()) with check(profile_id=auth.uid());
create policy "users manage blocks" on public.user_blocks for all using(blocker_id=auth.uid()) with check(blocker_id=auth.uid());
create policy "users read billing" on public.billing_records for select using(profile_id=auth.uid());

-- Hosts receive coarse anonymized signals only after the 3-response threshold; raw rows remain private.
create or replace function public.host_vibe_summary(target_event uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare response_count integer; avg_comfort numeric; avg_energy numeric; avg_included numeric;
begin
 if not public.is_event_host(target_event) then raise exception 'not event host'; end if;
 select count(*), avg(comfort), avg(energy), avg(included) into response_count,avg_comfort,avg_energy,avg_included from public.vibe_check_responses where event_id=target_event;
 if response_count < 3 then return jsonb_build_object('ready',false,'message','Waiting for at least 3 anonymous responses'); end if;
 return jsonb_build_object('ready',true,'comfort',case when avg_comfort>=4 then 'mostly comfortable' when avg_comfort>=3 then 'mixed comfort' else 'comfort needs attention' end,'energy',case when avg_energy>=4 then 'high energy' when avg_energy>=3 then 'steady energy' else 'energy dipping' end,'inclusion',case when avg_included>=4 then 'mostly included' else 'make more room' end);
end $$;
revoke all on function public.host_vibe_summary(uuid) from public; grant execute on function public.host_vibe_summary(uuid) to authenticated;

create index pod_members_profile_idx on public.pod_members(profile_id); create index event_attendance_profile_idx on public.event_attendance(profile_id); create index messages_event_created_idx on public.group_messages(event_id,created_at); create index vibe_event_idx on public.vibe_check_responses(event_id);

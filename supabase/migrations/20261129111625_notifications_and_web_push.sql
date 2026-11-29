create extension if not exists pg_net with schema extensions;

create table public.kesar_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null,
  kind text not null check (kind in ('people_message','event_message')),
  title text not null,
  route text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(recipient,source_id,kind)
);
create index kesar_notifications_inbox on public.kesar_notifications(recipient,created_at desc);
alter table public.kesar_notifications enable row level security;
revoke all on public.kesar_notifications from public,anon,authenticated;
grant select,delete on public.kesar_notifications to authenticated;
grant update(read_at) on public.kesar_notifications to authenticated;
create policy "Members read their notifications" on public.kesar_notifications for select to authenticated
  using(recipient=(select auth.uid()) and (select public.kesar_is_adult()));
create policy "Members mark their notifications" on public.kesar_notifications for update to authenticated
  using(recipient=(select auth.uid()) and (select public.kesar_is_adult()))
  with check(recipient=(select auth.uid()) and (select public.kesar_is_adult()));
create policy "Members remove their notifications" on public.kesar_notifications for delete to authenticated
  using(recipient=(select auth.uid()) and (select public.kesar_is_adult()));

create table public.kesar_web_push (
  endpoint text primary key check (length(endpoint) between 16 and 2048),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null check(length(p256dh) between 20 and 200),
  auth_key text not null check(length(auth_key) between 10 and 200),
  created_at timestamptz not null default now()
);
alter table public.kesar_web_push enable row level security;
revoke all on public.kesar_web_push from public,anon,authenticated;
grant select,insert,delete on public.kesar_web_push to authenticated;
create policy "Members manage their own push subscriptions" on public.kesar_web_push for all to authenticated
  using(user_id=(select auth.uid()) and (select public.kesar_is_adult()))
  with check(user_id=(select auth.uid()) and (select public.kesar_is_adult()));

create function kesar_private.notify_people_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare sender_name text; sender_username text;
begin
  select display_name,username into sender_name,sender_username from public.kesar_people where user_id=new.sender;
  insert into public.kesar_notifications(recipient,source_id,kind,title,route)
  values(new.recipient,new.id,'people_message',coalesce(sender_name,'Someone') || ' sent you a message',
    'people/' || sender_username || '/chat') on conflict do nothing;
  return new;
end $$;
create trigger notify_people_message after insert on public.kesar_people_messages
for each row execute function kesar_private.notify_people_message();

create function kesar_private.notify_event_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare event_title text;
begin
  select title into event_title from public.kesar_events where id=new.event_id;
  insert into public.kesar_notifications(recipient,source_id,kind,title,route)
  select a.user_id,new.id,'event_message','New message in ' || event_title,
    'events/' || new.event_id || '/chat' || case when new.recipient is null then '' else '/' || new.sender::text end
  from public.kesar_attendees a
  where a.event_id=new.event_id and a.user_id<>new.sender
    and (new.recipient is null or a.user_id=new.recipient)
  on conflict do nothing;
  return new;
end $$;
create trigger notify_event_message after insert on public.kesar_messages
for each row execute function kesar_private.notify_event_message();

create function public.kesar_push_configuration() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(name,decrypted_secret) from vault.decrypted_secrets
  where name in ('kesar_push_public','kesar_push_private','kesar_push_dispatch')
$$;
revoke all on function public.kesar_push_configuration() from public,anon,authenticated;
grant execute on function public.kesar_push_configuration() to service_role;

create function kesar_private.dispatch_notification() returns trigger
language plpgsql security definer set search_path='' as $$
declare target text; secret text;
begin
  select decrypted_secret into target from vault.decrypted_secrets where name='kesar_push_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name='kesar_push_dispatch';
  if target is not null and secret is not null then
    perform net.http_post(url:=target,headers:=jsonb_build_object('Content-Type','application/json','x-kesar-dispatch',secret),
      body:=jsonb_build_object('id',new.id));
  end if;
  return new;
exception when others then
  return new;
end $$;
create trigger dispatch_notification after insert on public.kesar_notifications
for each row execute function kesar_private.dispatch_notification();

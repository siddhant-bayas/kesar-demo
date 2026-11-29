-- Event invitations are suggestions, not reservations. Eligibility is checked again at send time.
create function public.kesar_invitable(peer uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select peer <> (select auth.uid()) and (select public.kesar_is_adult())
 and public.kesar_can_see_person(peer) and
 (public.kesar_people_matched(peer) or exists(select 1 from public.kesar_attendees where user_id=peer));
$$;
revoke all on function public.kesar_invitable(uuid) from public,anon;
grant execute on function public.kesar_invitable(uuid) to authenticated;

create table public.kesar_event_invitations (
 id uuid primary key default gen_random_uuid(),
 event_id text not null references public.kesar_events(id) on delete cascade,
 sender uuid not null default auth.uid() references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','declined')),
 created_at timestamptz not null default now(),
 unique(event_id,sender,recipient),check(sender<>recipient)
);
create index kesar_event_invitations_recipient on public.kesar_event_invitations(recipient,created_at desc);
alter table public.kesar_event_invitations enable row level security;
revoke all on public.kesar_event_invitations from public,anon,authenticated;
grant select on public.kesar_event_invitations to authenticated;
grant insert(event_id,recipient) on public.kesar_event_invitations to authenticated;
grant update(status) on public.kesar_event_invitations to authenticated;
create policy "Participants read invitations" on public.kesar_event_invitations for select to authenticated
 using((sender=(select auth.uid()) or recipient=(select auth.uid())) and (select public.kesar_is_adult())
 and public.kesar_can_see_person(case when sender=(select auth.uid()) then recipient else sender end));
create policy "Invite eligible connections" on public.kesar_event_invitations for insert to authenticated
 with check(sender=(select auth.uid()) and status='pending' and public.kesar_invitable(recipient)
 and exists(select 1 from public.kesar_events where id=event_id and starts_at>now())
 and not exists(select 1 from public.kesar_attendees where event_id=kesar_event_invitations.event_id and user_id=recipient));
create policy "Recipients decline invitations" on public.kesar_event_invitations for update to authenticated
 using(recipient=(select auth.uid()) and (select public.kesar_is_adult()))
 with check(recipient=(select auth.uid()) and status='declined' and (select public.kesar_is_adult()));

create function public.kesar_prepare_invitations(event_key text,usernames text[] default '{}',group_event_key text default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; event_name text;
begin
 if not public.kesar_is_adult() then raise exception 'Adult access required'; end if;
 if cardinality(usernames)>50 then raise exception 'Use at most 50 usernames'; end if;
 select title into event_name from public.kesar_events where id=event_key and starts_at>now();
 if event_name is null then raise exception 'Choose an upcoming event'; end if;
 if group_event_key is not null and not public.kesar_joined(group_event_key) then raise exception 'Join the source group first'; end if;
 with candidates as (
 select p.user_id,p.display_name as name from public.kesar_people p where p.username=any(usernames)
 union
 select a.user_id,a.name from public.kesar_attendees a where a.event_id=group_event_key
 ), eligible as (
 select distinct on(c.user_id) c.user_id,c.name from candidates c
 where public.kesar_invitable(c.user_id)
 and not exists(select 1 from public.kesar_attendees a where a.event_id=event_key and a.user_id=c.user_id)
 and not exists(select 1 from public.kesar_event_invitations i where i.event_id=event_key and i.sender=(select auth.uid()) and i.recipient=c.user_id)
 order by c.user_id,c.name limit 50
 ) select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',name)),'[]') into result from eligible;
 return jsonb_build_object('eventId',event_key,'eventTitle',event_name,'recipients',result,'usernames',usernames,'groupEventId',group_event_key);
end $$;
revoke all on function public.kesar_prepare_invitations(text,text[],text) from public,anon;
grant execute on function public.kesar_prepare_invitations(text,text[],text) to authenticated;

alter table public.kesar_ai_replies add column invitation jsonb;
alter table public.kesar_notifications drop constraint kesar_notifications_kind_check;
alter table public.kesar_notifications add constraint kesar_notifications_kind_check check(kind in ('people_message','event_message','event_invitation'));
create function kesar_private.notify_event_invitation() returns trigger
language plpgsql security definer set search_path='' as $$
declare event_name text;
begin
 select title into event_name from public.kesar_events where id=new.event_id;
 insert into public.kesar_notifications(recipient,source_id,kind,title,route)
 values(new.recipient,new.id,'event_invitation','Invitation: '||event_name,'invitations') on conflict do nothing;
 return new;
end $$;
create trigger notify_event_invitation after insert on public.kesar_event_invitations
 for each row execute function kesar_private.notify_event_invitation();

-- Index the actual access paths, including membership lookups used by RLS.
create index if not exists kesar_attendees_member_event on public.kesar_attendees(user_id,event_id);
create index if not exists kesar_messages_thread_recent on public.kesar_messages(event_id,recipient,sent_at desc,id desc);
create index if not exists kesar_messages_sender on public.kesar_messages(sender);
create index if not exists kesar_messages_recipient on public.kesar_messages(recipient) where recipient is not null;
create index if not exists kesar_people_likes_incoming on public.kesar_people_likes(recipient,sender);
create index if not exists kesar_people_thread_cursor on public.kesar_people_messages(sender,recipient,sent_at desc,id desc);
create index if not exists kesar_notifications_unread_route on public.kesar_notifications(recipient,route) where read_at is null;
create index if not exists kesar_event_invitations_sender on public.kesar_event_invitations(sender);

create function public.kesar_conversations(page_size integer default 30,before_at timestamptz default null,before_key text default '',query_text text default '',category text default 'all')
returns table(thread_key text,kind text,title text,subtitle text,route text,avatar_path text,cover integer,poster_path text,preview text,activity_at timestamptz,is_mine boolean,unread boolean)
language sql stable security invoker set search_path='' as $$
 with me as(select auth.uid() as id where public.kesar_is_adult()), candidates as (
 select 'event/'||e.id as key,'events'::text as kind,e.title,'Group chat'::text as subtitle,'events/'||e.id||'/chat' as route,null::text as avatar,e.cover,e.poster_path,e.id as event_id,null::uuid as peer
 from me join public.kesar_attendees a on a.user_id=me.id join public.kesar_events e on e.id=a.event_id
 union
 select 'event/'||e.id||'/'||b.user_id,'events',e.title,b.name,'events/'||e.id||'/chat/'||b.user_id,null,e.cover,e.poster_path,e.id,b.user_id
 from me join public.kesar_invites i on i.sender=me.id join public.kesar_events e on e.id=i.event_id
 join public.kesar_attendees b on b.event_id=i.event_id and b.user_id=i.recipient where public.kesar_connected(i.event_id,i.recipient) and public.kesar_can_see_person(i.recipient)
 union
 select 'people/'||p.user_id,'people',p.display_name,'@'||p.username,'people/'||p.username||'/chat',p.avatar_path,null,null,null,p.user_id
 from me join public.kesar_people_likes l on l.sender=me.id join public.kesar_people p on p.user_id=l.recipient where public.kesar_people_matched(p.user_id)
 ), filtered as (
 select c.* from candidates c where (category in ('all','unread') or c.kind=category)
 and (query_text='' or strpos(lower(c.title||' '||c.subtitle),lower(left(trim(query_text),80)))>0)
 ), threads as (
 select c.*,coalesce(last_message.body,case when last_message.attachment_name is not null then 'Photo or attachment' else 'Start a conversation' end) as preview,
 coalesce(last_message.sent_at,'2000-01-01T00:00:00Z'::timestamptz) as activity_at,coalesce(last_message.sender=(select id from me),false) as is_mine,
 exists(select 1 from public.kesar_notifications n where n.recipient=(select id from me) and n.route=c.route and n.read_at is null) as unread
 from filtered c left join lateral (
 (select m.body,m.attachment_name,m.sent_at,m.sender,m.id from public.kesar_messages m
 where c.kind='events' and m.event_id=c.event_id and (case when c.peer is null then m.recipient is null else (m.sender=(select id from me) and m.recipient=c.peer) or (m.sender=c.peer and m.recipient=(select id from me)) end)
 order by m.sent_at desc,m.id desc limit 1)
 union all
 (select m.body,m.attachment_name,m.sent_at,m.sender,m.id from public.kesar_people_messages m
 where c.kind='people' and ((m.sender=(select id from me) and m.recipient=c.peer) or (m.sender=c.peer and m.recipient=(select id from me)))
 order by m.sent_at desc,m.id desc limit 1)
 ) last_message on true
 )
 select t.key,t.kind,t.title,t.subtitle,t.route,t.avatar,t.cover,t.poster_path,left(t.preview,140),t.activity_at,t.is_mine,t.unread
 from threads t where (category<>'unread' or t.unread) and (before_at is null or (t.activity_at,t.key)<(before_at,before_key))
 order by t.activity_at desc,t.key desc limit greatest(1,least(coalesce(page_size,30),51));
$$;
revoke all on function public.kesar_conversations(integer,timestamptz,text,text,text) from public,anon;
grant execute on function public.kesar_conversations(integer,timestamptz,text,text,text) to authenticated;

-- A small private invalidation per recipient, not a Postgres Changes subscription
-- that rechecks every subscriber for every message in the entire table.
create policy "Members receive only their own live signals" on realtime.messages
 for select to authenticated using((select realtime.topic())='member:'||(select auth.uid())::text and extension='broadcast');
create function kesar_private.broadcast_notification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send(jsonb_build_object('kind',new.kind,'route',new.route),'invalidate','member:'||new.recipient::text,true);
 return new;
exception when others then return new;
end $$;
create trigger broadcast_notification after insert on public.kesar_notifications
 for each row execute function kesar_private.broadcast_notification();

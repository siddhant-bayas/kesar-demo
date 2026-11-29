alter table public.kesar_events
  add column kind text not null default 'social' check (kind in ('social','campus','study')),
  add column latitude double precision,
  add column longitude double precision,
  add constraint kesar_event_coordinates check (
    (latitude is null and longitude is null) or
    (latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180)
  );

create or replace function public.kesar_search(term text, category text default null)
returns setof public.kesar_events language sql stable set search_path='' as $$
  select e.* from public.kesar_events e
  where e.starts_at >= now() and (category is null or e.topic=category)
    and (coalesce(btrim(term),'')='' or e.search_doc @@ websearch_to_tsquery('simple',term)
         or strpos(lower(e.title || ' ' || e.venue),lower(btrim(term)))>0)
  order by ts_rank(e.search_doc,websearch_to_tsquery('simple',coalesce(term,''))) desc,e.starts_at
  limit 80
$$;

create function public.kesar_publish_event(title text, topic text, venue text, description text,
  access_notes text, starts_at timestamptz, cover integer, capacity integer, price integer, upi_id text,
  event_kind text, lat double precision, lng double precision) returns text
language plpgsql security definer set search_path='' as $$
declare event_key text;
begin
  if event_kind = 'study' and price <> 0 then raise exception 'Study groups are free to join'; end if;
  event_key := public.kesar_create_event(title,topic,venue,description,access_notes,starts_at,cover,capacity,price,upi_id);
  update public.kesar_events set kind=event_kind,latitude=lat,longitude=lng where id=event_key and host_id=auth.uid();
  return event_key;
end $$;
revoke all on function public.kesar_publish_event(text,text,text,text,text,timestamptz,integer,integer,integer,text,text,double precision,double precision) from public;
grant execute on function public.kesar_publish_event(text,text,text,text,text,timestamptz,integer,integer,integer,text,text,double precision,double precision) to authenticated;

update public.kesar_events e set latitude=p.lat,longitude=p.lng
from (values ('clay',18.5365,73.8958),('sketch',18.5521,73.9025),('coffee',18.5678,73.9143),('vinyl',18.5128,73.8793)) p(id,lat,lng)
where e.id=p.id and e.host_id is null;

insert into public.kesar_events
  (id,title,topic,venue,description,access_notes,starts_at,cover,capacity,checkin_open,kind,latitude,longitude)
values
  ('campus-sketch','Campus sketch & chai','creative','SPPU main gate · Ganeshkhind','A sample campus meetup for sketching and meeting other students. Bring a pencil or use shared materials.','Meet at the main gate. Bring water and check campus entry requirements.',now()+interval '2 days',1,12,true,'campus',18.5534,73.8246),
  ('campus-projects','Build something together','creative','COEP main gate · Shivajinagar','A sample campus project meetup for swapping ideas and finding collaborators. All disciplines welcome.','Meet outside the main gate. Check campus entry requirements.',now()+interval '3 days',0,12,true,'campus',18.5297,73.8561),
  ('study-dsa','DSA study table','quiet','Aundh · near Parihar Chowk','A sample study group for data structures and interview practice. Bring one problem to work through together.','Seated session. Confirm the venue with the organizer before travelling.',now()+interval '1 day',2,8,true,'study',18.5590,73.8103),
  ('study-focus','Quiet study sprint','quiet','Deccan Gymkhana · Pune','A sample study group for exam prep and accountability. Study in two quiet blocks with a short break.','Low-noise session. Bring your own study material.',now()+interval '4 days',2,8,true,'study',18.5166,73.8447)
on conflict (id) do nothing;

alter table public.kesar_people add column age smallint check(age between 18 and 120);
create index kesar_people_discoverable_age on public.kesar_people(age) where discoverable;
create policy "Delete own People profile" on public.kesar_people for delete to authenticated using (user_id=(select auth.uid()));
grant delete on public.kesar_people to authenticated;
drop policy "Discover people who opt in" on public.kesar_people;
create policy "Discover opted-in profiles or existing matches" on public.kesar_people for select to authenticated using (
  user_id=(select auth.uid()) or (discoverable and public.kesar_can_see_person(user_id)) or public.kesar_people_matched(user_id)
);

alter table public.kesar_people_messages drop constraint kesar_people_messages_body_check;
alter table public.kesar_people_messages alter column body drop not null;
alter table public.kesar_people_messages add column attachment_path text unique, add column attachment_name text;
alter table public.kesar_people_messages add constraint kesar_people_message_content check (
  (body is not null or attachment_path is not null)
  and (body is null or length(btrim(body)) between 1 and 600)
  and ((attachment_path is null and attachment_name is null) or
    (attachment_path is not null and attachment_name is not null and length(attachment_name) between 1 and 120
      and split_part(attachment_path,'/',1)=sender::text and split_part(attachment_path,'/',2)=recipient::text
      and attachment_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp|pdf)$'))
);
create index kesar_people_messages_recipient on public.kesar_people_messages(recipient,sender,sent_at desc);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('people-files','people-files',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy "Matched senders upload attachments" on storage.objects for insert to authenticated with check (
  bucket_id='people-files' and split_part(name,'/',1)=(select auth.uid())::text
  and case when name ~ '^[a-f0-9-]{36}/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[a-f0-9-]{36}\.(jpg|png|webp|pdf)$'
    then public.kesar_people_matched(split_part(name,'/',2)::uuid) else false end
);
create policy "Participants read People attachments" on storage.objects for select to authenticated using (
  bucket_id='people-files' and (split_part(name,'/',1)=(select auth.uid())::text or
    exists(select 1 from public.kesar_people_messages m where m.attachment_path=name))
);
create policy "Senders clean up People attachments" on storage.objects for delete to authenticated using (
  bucket_id='people-files' and split_part(name,'/',1)=(select auth.uid())::text
);

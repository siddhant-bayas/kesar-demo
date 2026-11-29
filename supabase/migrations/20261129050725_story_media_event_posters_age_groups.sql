create table public.kesar_age_access (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  age_at_entry smallint not null check(age_at_entry between 13 and 120),
  birth_date date
);
insert into public.kesar_age_access(user_id,age_at_entry)
select user_id,coalesce(age,18) from public.kesar_people;
alter table public.kesar_age_access enable row level security;
revoke all on public.kesar_age_access from public,anon,authenticated;
grant select on public.kesar_age_access to authenticated;
grant insert(age_at_entry,birth_date) on public.kesar_age_access to authenticated;
create policy "Read own age access" on public.kesar_age_access for select to authenticated using(user_id=(select auth.uid()));
create policy "Set own age access once" on public.kesar_age_access for insert to authenticated with check(user_id=(select auth.uid())
  and birth_date is not null and age_at_entry=extract(year from age(current_date,birth_date)));
create function public.kesar_is_adult() returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.kesar_age_access where user_id=(select auth.uid()) and coalesce(extract(year from age(current_date,birth_date)),age_at_entry) >= 18)
$$;
revoke all on function public.kesar_is_adult() from public,anon;
grant execute on function public.kesar_is_adult() to authenticated;

alter table public.kesar_events
  add column teen_sample boolean not null default false,
  add column poster_path text unique,
  add constraint kesar_event_poster_owner check (poster_path is null or
    (host_id is not null and split_part(poster_path,'/',1)=host_id::text
     and poster_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'));
create policy "Signed-in youth see curated sample listings" on public.kesar_events as restrictive for select to authenticated
  using(teen_sample or (select public.kesar_is_adult()));

do $$
declare item text;
begin
  foreach item in array array['kesar_people','kesar_people_likes','kesar_people_messages',
    'kesar_attendees','kesar_invites','kesar_messages','kesar_gallery','kesar_payment_refs',
    'kesar_event_saves','kesar_blocks','kesar_feed_posts','kesar_feed_likes','kesar_feed_replies','kesar_member_stories',
    'profiles','onboarding_profiles','pods','pod_members','events','event_attendance','group_messages',
    'vibe_check_responses','safety_reports','post_event_pulses','mutual_interest','second_date_confirmations','user_blocks','billing_records']
  loop
    if to_regclass(format('public.%I',item)) is not null then
    execute format('create policy "Adult member access" on public.%I as restrictive for all to authenticated using ((select public.kesar_is_adult())) with check ((select public.kesar_is_adult()))',item);
    end if;
  end loop;
end $$;

create function kesar_private.require_adult_write() returns trigger language plpgsql set search_path='' as $$
begin
  if (select auth.uid()) is not null and not public.kesar_is_adult() then
    raise exception 'This action requires adult access' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function kesar_private.require_adult_write() from public,anon,authenticated;
create trigger event_adult_write before insert or update on public.kesar_events
  for each row execute function kesar_private.require_adult_write();
create trigger attendance_adult_write before insert or update on public.kesar_attendees
  for each row execute function kesar_private.require_adult_write();
create trigger invite_adult_write before insert or update on public.kesar_invites
  for each row execute function kesar_private.require_adult_write();
create trigger payment_adult_write before insert or update on public.kesar_payment_refs
  for each row execute function kesar_private.require_adult_write();
create trigger block_adult_write before insert or update on public.kesar_blocks
  for each row execute function kesar_private.require_adult_write();

create function public.kesar_publish_with_poster(title text, topic text, venue text, description text,
  access_notes text, starts_at timestamptz, cover integer, capacity integer, price integer, upi_id text,
  event_kind text, lat double precision, lng double precision, poster text) returns text
language plpgsql security definer set search_path='' as $$
declare event_key text;
begin
  if not public.kesar_is_adult() then raise exception 'This action requires adult access' using errcode='42501'; end if;
  event_key := public.kesar_publish_event(title,topic,venue,description,access_notes,starts_at,cover,capacity,price,upi_id,event_kind,lat,lng);
  if poster is not null then
    if not exists(select 1 from storage.objects where bucket_id='event-posters' and name=poster and owner_id=(select auth.uid())::text)
      then raise exception 'Poster upload could not be found'; end if;
    update public.kesar_events set poster_path=poster where id=event_key and host_id=(select auth.uid());
  end if;
  return event_key;
end $$;
revoke all on function public.kesar_publish_with_poster(text,text,text,text,text,timestamptz,integer,integer,integer,text,text,double precision,double precision,text) from public,anon;
grant execute on function public.kesar_publish_with_poster(text,text,text,text,text,timestamptz,integer,integer,integer,text,text,double precision,double precision,text) to authenticated;

alter table public.kesar_member_stories drop constraint kesar_member_stories_body_check,
  add column photo_path text unique,
  add constraint kesar_story_content check (
    (char_length(btrim(body)) between 1 and 220 or (btrim(body)='' and photo_path is not null))
    and (photo_path is null or (split_part(photo_path,'/',1)=author::text
    and photo_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'))
  );
grant insert(photo_path) on public.kesar_member_stories to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('story-photos','story-photos',false,10485760,array['image/jpeg','image/png','image/webp']),
       ('event-posters','event-posters',false,10485760,array['image/jpeg','image/png','image/webp']);
create policy "Members upload their own story photos or event posters" on storage.objects for insert to authenticated with check (
  bucket_id in ('story-photos','event-posters') and (storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
);
create policy "Read visible story photos or event posters" on storage.objects for select to authenticated using (
  (bucket_id='story-photos' and ((storage.foldername(name))[1]=(select auth.uid())::text
    or exists(select 1 from public.kesar_member_stories s where s.photo_path=name)))
  or (bucket_id='event-posters' and ((storage.foldername(name))[1]=(select auth.uid())::text
    or exists(select 1 from public.kesar_events e where e.poster_path=name)))
);
create policy "Owners remove their story photos and unused event posters" on storage.objects for delete to authenticated using (
  (storage.foldername(name))[1]=(select auth.uid())::text and
  (bucket_id='story-photos' or (bucket_id='event-posters' and not exists(select 1 from public.kesar_events e where e.poster_path=name)))
);
create policy "Private media is adult-only" on storage.objects as restrictive for all to authenticated
  using(bucket_id not in ('feed-photos','story-photos','event-posters','people-files','people-photos','event-files','event-gallery') or (select public.kesar_is_adult()))
  with check(bucket_id not in ('feed-photos','story-photos','event-posters','people-files','people-photos','event-files','event-gallery') or (select public.kesar_is_adult()));

update public.kesar_events set teen_sample=true where id in ('study-dsa','study-focus','campus-sketch') and host_id is null;
insert into public.kesar_events(id,title,topic,venue,description,access_notes,starts_at,cover,capacity,kind,teen_sample,latitude,longitude)
values
 ('sample-zine','Make a mini zine','creative','Deccan Gymkhana · Pune','Sample activity. Fold a sheet of paper into a tiny magazine and trade prompts.','Bring paper and pens. Seating is available.',now()+interval '3 days',0,12,'campus',true,18.5166,73.8447),
 ('sample-science','Science study sprint','quiet','Aundh · Pune','Sample study activity. Bring one concept you want to explain and one you want help with.','A seated, low-noise activity.',now()+interval '5 days',2,10,'study',true,18.5590,73.8103),
 ('sample-nature','Sketch the neighbourhood','outdoors','Koregaon Park · Pune','Sample outdoor activity. Try three quick drawing prompts at your own pace.','Outdoor paths with optional seated drawing.',now()+interval '6 days',1,12,'campus',true,18.5365,73.8958),
 ('sample-liner','Trade a favourite track','music','Camp · Pune','Sample listening session. Pick a song and talk about the story behind it.','A seated activity with adjustable music volume.',now()+interval '7 days',3,12,'social',false,18.5128,73.8793)
on conflict(id) do nothing;

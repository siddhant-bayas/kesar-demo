alter table public.kesar_events add column host_id uuid references auth.users(id),
  add column upi_id text,
  add column search_doc tsvector generated always as (
    setweight(to_tsvector('simple',title),'A') ||
    setweight(to_tsvector('simple',venue || ' ' || topic),'B') ||
    setweight(to_tsvector('simple',description || ' ' || access_notes),'C')
  ) stored;
create index kesar_event_search_idx on public.kesar_events using gin(search_doc);
create function public.kesar_search(term text, category text default null) returns setof public.kesar_events
language sql stable set search_path = '' as $$
  select e.* from public.kesar_events e
  where (category is null or e.topic=category)
    and (coalesce(btrim(term),'')='' or e.search_doc @@ websearch_to_tsquery('simple',term)
         or strpos(lower(e.title || ' ' || e.venue),lower(btrim(term)))>0)
  order by ts_rank(e.search_doc,websearch_to_tsquery('simple',coalesce(term,''))) desc,e.starts_at
  limit 80
$$;
grant execute on function public.kesar_search(text,text) to anon, authenticated;
create function public.kesar_is_host(e text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.kesar_events where id=e and host_id=auth.uid())
$$;
create function public.kesar_create_event(title text, topic text, venue text, description text, access_notes text,
  starts_at timestamptz, cover integer, capacity integer, price integer, upi_id text) returns text
language plpgsql security definer set search_path='' as $$
declare event_key text := gen_random_uuid()::text;
begin
  if auth.uid() is null then raise exception 'Sign in to publish'; end if;
  if char_length(btrim(title)) not between 3 and 80 or char_length(btrim(venue)) not between 3 and 100
    or char_length(btrim(description)) not between 10 and 1200 or char_length(access_notes)>350
    or starts_at <= now() or capacity not between 2 and 60 or price not between 0 and 50000
    or topic not in ('creative','outdoors','quiet','music')
    or (price>0 and coalesce(upi_id,'') !~ '^[A-Za-z0-9._-]{2,80}@[A-Za-z0-9.-]{2,30}$')
    then raise exception 'Check the event details and payment address'; end if;
  insert into public.kesar_events(id,title,topic,venue,description,access_notes,starts_at,cover,capacity,price,host_id,upi_id)
  values(event_key,btrim(title),topic,btrim(venue),btrim(description),btrim(access_notes),starts_at,cover,capacity,price,auth.uid(),case when price>0 then lower(upi_id) end);
  insert into public.kesar_attendees(event_id,user_id,name,intent,checked_in)
  values(event_key,auth.uid(),'Host','activity',true);
  return event_key;
end $$;
create function public.kesar_open_checkin(e text) returns void language plpgsql security definer set search_path='' as $$
begin
  update public.kesar_events set checkin_open=true where id=e and host_id=auth.uid() and starts_at<=now()+interval '2 hours';
  if not found then raise exception 'Hosts can open check-in up to two hours before start'; end if;
end $$;

create table public.kesar_payment_refs (
  event_id text not null references public.kesar_events on delete cascade,
  payer uuid not null references auth.users on delete cascade,
  utr text not null check (utr ~ '^[0-9]{12}$'),
  name text not null check (char_length(name) between 2 and 40),
  intent text not null check (intent in ('friends','dating','both','activity')),
  state text not null default 'pending' check(state in ('pending','confirmed','rejected')),
  created_at timestamptz not null default now(),
  primary key(event_id,payer)
);
create unique index kesar_used_upi_reference on public.kesar_payment_refs(utr) where state='confirmed';
alter table public.kesar_payment_refs enable row level security;
create policy "Payer or host views payment" on public.kesar_payment_refs for select to authenticated
using (payer=auth.uid() or public.kesar_is_host(event_id));
grant select on public.kesar_payment_refs to authenticated;
create function public.kesar_submit_payment(e text, reference text, display_name text, connection_intent text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.kesar_events where id=e and price>0 and starts_at>now())
    then raise exception 'Paid event unavailable'; end if;
  insert into public.kesar_payment_refs(event_id,payer,utr,name,intent)
  values(e,auth.uid(),reference,btrim(display_name),connection_intent)
  on conflict(event_id,payer) do update set utr=excluded.utr,name=excluded.name,intent=excluded.intent,state='pending'
  where kesar_payment_refs.state='rejected';
  if not found then raise exception 'A payment has already been submitted'; end if;
end $$;
create or replace function public.kesar_reserve(e text, display_name text, connection_intent text)
returns void language plpgsql security definer set search_path='' as $$
declare seats integer; cost integer; starts timestamptz;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select capacity,price,starts_at into seats,cost,starts from public.kesar_events where id=e for update;
  if seats is null or starts<=now() then raise exception 'Reservations are closed'; end if;
  if cost>0 then raise exception 'Use UPI checkout for this event'; end if;
  if not exists(select 1 from public.kesar_attendees where event_id=e and user_id=auth.uid()) and
    (select count(*) from public.kesar_attendees where event_id=e)>=seats then raise exception 'This event is full'; end if;
  insert into public.kesar_attendees values(e,auth.uid(),btrim(display_name),connection_intent,false)
    on conflict(event_id,user_id) do update set name=excluded.name,intent=excluded.intent where not kesar_attendees.checked_in;
end $$;
create function public.kesar_review_payment(e text, member uuid, accepted boolean) returns void
language plpgsql security definer set search_path='' as $$
declare seats integer; payment public.kesar_payment_refs;
begin
  select capacity into seats from public.kesar_events where id=e and host_id=auth.uid() for update;
  if seats is null then raise exception 'Only the host can review this reference'; end if;
  select * into payment from public.kesar_payment_refs where event_id=e and payer=member and state='pending' for update;
  if not found then raise exception 'This reference has already been reviewed'; end if;
  if accepted then
    if (select count(*) from public.kesar_attendees where event_id=e)>=seats then raise exception 'Event full. Arrange a refund with the payer.'; end if;
    insert into public.kesar_attendees values(e,member,payment.name,payment.intent,false);
  end if;
  update public.kesar_payment_refs set state=case when accepted then 'confirmed' else 'rejected' end where event_id=e and payer=member;
end $$;
revoke all on function public.kesar_is_host(text), public.kesar_create_event(text,text,text,text,text,timestamptz,integer,integer,integer,text),
  public.kesar_open_checkin(text),public.kesar_submit_payment(text,text,text,text),public.kesar_review_payment(text,uuid,boolean) from public;
grant execute on function public.kesar_is_host(text), public.kesar_create_event(text,text,text,text,text,timestamptz,integer,integer,integer,text),
  public.kesar_open_checkin(text),public.kesar_submit_payment(text,text,text,text),public.kesar_review_payment(text,uuid,boolean) to authenticated;

alter table public.kesar_messages alter column body drop not null,
  add column attachment_path text unique,
  add column attachment_name text,
  add constraint kesar_message_has_content check (
    (body is not null or attachment_path is not null) and
    (attachment_path is null or (split_part(attachment_path,'/',1)=event_id and
    split_part(attachment_path,'/',2)=sender::text and char_length(attachment_name) between 1 and 120)));
create table public.kesar_gallery (
  id uuid primary key default gen_random_uuid(),
  event_id text not null,
  uploader uuid not null,
  object_path text unique not null,
  caption text not null default '' check(char_length(caption)<=300),
  created_at timestamptz default now(),
  foreign key (event_id,uploader) references public.kesar_attendees on delete cascade,
  check(split_part(object_path,'/',1)=event_id and split_part(object_path,'/',2)=uploader::text)
);
create function public.kesar_checked_in(e text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.kesar_attendees where event_id=e and user_id=auth.uid() and checked_in)
$$;
revoke all on function public.kesar_checked_in(text) from public;
grant execute on function public.kesar_checked_in(text) to authenticated;
alter table public.kesar_gallery enable row level security;
create policy "Checked-in attendees see gallery" on public.kesar_gallery for select to authenticated using(public.kesar_checked_in(event_id));
create policy "Checked-in attendees share photos" on public.kesar_gallery for insert to authenticated with check(uploader=auth.uid() and public.kesar_checked_in(event_id));
create policy "Photo owner removes metadata" on public.kesar_gallery for delete to authenticated using(uploader=auth.uid());
grant select,insert,delete on public.kesar_gallery to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('event-gallery','event-gallery',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('event-files','event-files',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy "Upload event media" on storage.objects for insert to authenticated with check(
  (storage.foldername(name))[2]=auth.uid()::text and
  ((bucket_id='event-gallery' and public.kesar_checked_in((storage.foldername(name))[1]))
   or (bucket_id='event-files' and public.kesar_joined((storage.foldername(name))[1]))));
create policy "Read shared event photos" on storage.objects for select to authenticated using(
  bucket_id='event-gallery' and exists(select 1 from public.kesar_gallery g where g.object_path=name));
create policy "Read attachments through message permissions" on storage.objects for select to authenticated using(
  bucket_id='event-files' and exists(select 1 from public.kesar_messages m where m.attachment_path=name));
create policy "Uploader removes event objects" on storage.objects for delete to authenticated using(
  bucket_id in ('event-gallery','event-files') and (storage.foldername(name))[2]=auth.uid()::text);

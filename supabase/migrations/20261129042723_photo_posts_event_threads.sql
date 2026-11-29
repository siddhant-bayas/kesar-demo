alter table public.kesar_feed_posts
  drop constraint kesar_feed_posts_body_check,
  add column photo_path text unique,
  add column photo_alt text not null default '',
  add constraint kesar_feed_post_content check (
    (char_length(btrim(body)) between 1 and 600 or (btrim(body) = '' and photo_path is not null))
    and ((photo_path is null and photo_alt = '') or (photo_path is not null
      and split_part(photo_path,'/',1)=author::text
      and photo_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
      and char_length(photo_alt)<=160))
  );
grant insert (photo_path, photo_alt) on public.kesar_feed_posts to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('feed-photos','feed-photos',false,10485760,array['image/jpeg','image/png','image/webp']);
create policy "Members upload their own post photos" on storage.objects for insert to authenticated with check (
  bucket_id='feed-photos' and (storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
);
create policy "Post readers see its photo" on storage.objects for select to authenticated using (
  bucket_id='feed-photos' and ((storage.foldername(name))[1]=(select auth.uid())::text
    or exists(select 1 from public.kesar_feed_posts p where p.photo_path=name))
);
create policy "Members remove their own post photos" on storage.objects for delete to authenticated using (
  bucket_id='feed-photos' and (storage.foldername(name))[1]=(select auth.uid())::text
);

alter table public.kesar_feed_replies
  add column parent_id uuid,
  add constraint kesar_feed_reply_same_post_unique unique(post_id,id),
  add constraint kesar_feed_reply_not_self check (parent_id <> id),
  add constraint kesar_feed_reply_parent foreign key(post_id,parent_id)
    references public.kesar_feed_replies(post_id,id) on delete set null (parent_id);
create index kesar_feed_replies_parent on public.kesar_feed_replies(post_id,parent_id) where parent_id is not null;
grant insert (parent_id) on public.kesar_feed_replies to authenticated;
drop policy "Members reply to visible posts as themselves" on public.kesar_feed_replies;
create policy "Members reply to visible posts as themselves" on public.kesar_feed_replies for insert to authenticated with check (
  author=(select auth.uid())
  and exists(select 1 from public.kesar_feed_posts p where p.id=post_id)
  and (parent_id is null or exists(select 1 from public.kesar_feed_replies parent where parent.id=parent_id))
);

create function public.kesar_event_top_threads(event_key text, max_rows int default 16)
returns table (id uuid) language sql stable set search_path='' as $$
  select p.id from public.kesar_feed_posts p
  left join public.kesar_feed_likes l on l.post_id=p.id
  where p.event_id=event_key
  group by p.id
  order by count(l.post_id) desc, p.created_at desc, p.id desc
  limit least(greatest(max_rows,1),100)
$$;
revoke all on function public.kesar_event_top_threads(text,int) from public,anon;
grant execute on function public.kesar_event_top_threads(text,int) to authenticated;

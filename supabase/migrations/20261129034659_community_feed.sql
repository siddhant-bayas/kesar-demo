create table public.kesar_feed_posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.kesar_people(user_id) on delete cascade,
  event_id text references public.kesar_events(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 600),
  created_at timestamptz not null default now()
);
create table public.kesar_feed_likes (
  post_id uuid not null references public.kesar_feed_posts(id) on delete cascade,
  member_id uuid not null default auth.uid() references public.kesar_people(user_id) on delete cascade,
  primary key (post_id, member_id)
);
create table public.kesar_feed_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.kesar_feed_posts(id) on delete cascade,
  author uuid not null default auth.uid() references public.kesar_people(user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 400),
  created_at timestamptz not null default now()
);
create index kesar_feed_recent on public.kesar_feed_posts(created_at desc, id desc);
create index kesar_feed_posts_author on public.kesar_feed_posts(author);
create index kesar_feed_posts_event on public.kesar_feed_posts(event_id) where event_id is not null;
create index kesar_feed_likes_member on public.kesar_feed_likes(member_id);
create index kesar_feed_thread on public.kesar_feed_replies(post_id, created_at, id);
create index kesar_feed_replies_author on public.kesar_feed_replies(author);

alter table public.kesar_feed_posts enable row level security;
alter table public.kesar_feed_likes enable row level security;
alter table public.kesar_feed_replies enable row level security;
grant select, delete on public.kesar_feed_posts, public.kesar_feed_likes, public.kesar_feed_replies to authenticated;
grant insert (body, event_id) on public.kesar_feed_posts to authenticated;
grant insert (post_id) on public.kesar_feed_likes to authenticated;
grant insert (post_id, body) on public.kesar_feed_replies to authenticated;

create policy "Members read community posts" on public.kesar_feed_posts for select to authenticated
  using (public.kesar_can_see_person(author));
create policy "Members publish their own posts" on public.kesar_feed_posts for insert to authenticated
  with check (author = (select auth.uid()));
create policy "Members remove their own posts" on public.kesar_feed_posts for delete to authenticated
  using (author = (select auth.uid()));

create policy "Members read likes on visible posts" on public.kesar_feed_likes for select to authenticated
  using (public.kesar_can_see_person(member_id) and exists (select 1 from public.kesar_feed_posts p where p.id=post_id));
create policy "Members like visible posts as themselves" on public.kesar_feed_likes for insert to authenticated
  with check (member_id = (select auth.uid()) and exists (select 1 from public.kesar_feed_posts p where p.id=post_id));
create policy "Members remove their own likes" on public.kesar_feed_likes for delete to authenticated
  using (member_id = (select auth.uid()));

create policy "Members read replies on visible posts" on public.kesar_feed_replies for select to authenticated
  using (public.kesar_can_see_person(author) and exists (select 1 from public.kesar_feed_posts p where p.id=post_id));
create policy "Members reply to visible posts as themselves" on public.kesar_feed_replies for insert to authenticated
  with check (author = (select auth.uid()) and exists (select 1 from public.kesar_feed_posts p where p.id=post_id));
create policy "Members remove their own replies" on public.kesar_feed_replies for delete to authenticated
  using (author = (select auth.uid()));

create table public.kesar_member_stories (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.kesar_people(user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 220),
  theme text not null default 'saffron' check (theme in ('saffron','berry','cream')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index kesar_member_stories_author_recent on public.kesar_member_stories(author, created_at desc, id desc);
create index kesar_member_stories_expiry on public.kesar_member_stories(expires_at);
alter table public.kesar_member_stories enable row level security;

revoke all on public.kesar_member_stories from public, anon, authenticated;
grant select, delete on public.kesar_member_stories to authenticated;
grant insert(body, theme) on public.kesar_member_stories to authenticated;
create policy "Visible member stories expire after 24 hours" on public.kesar_member_stories for select to authenticated
  using (expires_at > now() and exists (select 1 from public.kesar_people p where p.user_id = author));
create policy "Members publish their own stories" on public.kesar_member_stories for insert to authenticated
  with check (author = (select auth.uid()));
create policy "Members remove their own stories" on public.kesar_member_stories for delete to authenticated
  using (author = (select auth.uid()));

create table public.kesar_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check(kind in ('event','person','post')),
  target text not null check(length(target) between 1 and 100),
  reason text not null check(reason in ('harassment','hate','sexual','scam','unsafe','impersonation','spam','other')),
  details text not null default '' check(length(details)<=1000),
  status text not null default 'submitted' check(status in ('submitted','reviewed','resolved')),
  created_at timestamptz not null default now(),
  unique(reporter,kind,target,reason)
);
alter table public.kesar_reports enable row level security;
revoke all on public.kesar_reports from public,anon,authenticated;
grant select on public.kesar_reports to authenticated;
grant insert(kind,target,reason,details) on public.kesar_reports to authenticated;
create policy "Read your reports" on public.kesar_reports for select to authenticated
using(reporter=(select auth.uid()) and (select public.kesar_is_adult()));
create policy "Report visible content" on public.kesar_reports for insert to authenticated
with check(reporter=(select auth.uid()) and (select public.kesar_is_adult()) and status='submitted' and (
  (kind='event' and exists(select 1 from public.kesar_events where id=target))
  or (kind='person' and target<>(select auth.uid())::text and (
    exists(select 1 from public.kesar_people where user_id::text=target)
    or exists(select 1 from public.kesar_attendees where user_id::text=target)
  ))
  or (kind='post' and exists(select 1 from public.kesar_feed_posts where id::text=target))
));
create index kesar_reports_reporter on public.kesar_reports(reporter,created_at desc);

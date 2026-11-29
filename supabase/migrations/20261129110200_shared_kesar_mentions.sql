create table public.kesar_ai_replies (
  id uuid primary key default gen_random_uuid(),
  people_message_id uuid unique references public.kesar_people_messages(id) on delete cascade,
  event_message_id uuid unique references public.kesar_messages(id) on delete cascade,
  feed_reply_id uuid unique references public.kesar_feed_replies(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2400),
  created_at timestamptz not null default now(),
  check (num_nonnulls(people_message_id,event_message_id,feed_reply_id) = 1)
);
alter table public.kesar_ai_replies enable row level security;
revoke all on public.kesar_ai_replies from public, anon, authenticated;
grant select on public.kesar_ai_replies to authenticated;
create policy "Read answers where the mention is visible" on public.kesar_ai_replies
for select to authenticated using (
  (select public.kesar_is_adult()) and (
    exists(select 1 from public.kesar_people_messages m where m.id=people_message_id)
    or exists(select 1 from public.kesar_messages m where m.id=event_message_id)
    or exists(select 1 from public.kesar_feed_replies r where r.id=feed_reply_id)
  )
);

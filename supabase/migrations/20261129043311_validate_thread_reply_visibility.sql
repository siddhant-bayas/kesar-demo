create schema if not exists kesar_private;
grant usage on schema kesar_private to authenticated;
create function kesar_private.feed_parent_visible(candidate_id uuid, target_post uuid)
returns boolean
language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.kesar_feed_replies r
    join public.kesar_feed_posts p on p.id=r.post_id
    where r.id=candidate_id and r.post_id=target_post
      and public.kesar_can_see_person(r.author)
      and public.kesar_can_see_person(p.author)
  )
$$;
revoke all on function kesar_private.feed_parent_visible(uuid,uuid) from public,anon;
grant execute on function kesar_private.feed_parent_visible(uuid,uuid) to authenticated;

drop policy "Members reply to visible posts as themselves" on public.kesar_feed_replies;
create policy "Members reply to visible posts as themselves" on public.kesar_feed_replies for insert to authenticated with check (
  author=(select auth.uid())
  and exists(select 1 from public.kesar_feed_posts p where p.id=post_id)
  and (parent_id is null or kesar_private.feed_parent_visible(parent_id,post_id))
);

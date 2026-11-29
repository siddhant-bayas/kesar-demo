revoke all on public.kesar_feed_posts, public.kesar_feed_likes, public.kesar_feed_replies from public, anon, authenticated;
grant select, delete on public.kesar_feed_posts, public.kesar_feed_likes, public.kesar_feed_replies to authenticated;
grant insert (body, event_id) on public.kesar_feed_posts to authenticated;
grant insert (post_id) on public.kesar_feed_likes to authenticated;
grant insert (post_id, body) on public.kesar_feed_replies to authenticated;

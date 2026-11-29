revoke select on public.kesar_attendees from authenticated, anon;
grant select(event_id,user_id,name,checked_in) on public.kesar_attendees to authenticated;

create function public.kesar_connection_options(e text) returns table(peer uuid,kind text)
language sql stable security definer set search_path='' as $$
  select other.user_id,t.kind from public.kesar_attendees me
  join public.kesar_attendees other on other.event_id=me.event_id and other.user_id<>me.user_id
  cross join (values ('friends'),('dating')) t(kind)
  where me.event_id=e and me.user_id=auth.uid() and me.checked_in and other.checked_in
    and me.intent in ('both',t.kind) and other.intent in ('both',t.kind)
$$;
revoke all on function public.kesar_connection_options(text) from public;
grant execute on function public.kesar_connection_options(text) to authenticated;

create policy "Uploader can reconcile private files" on storage.objects for select to authenticated using(
  bucket_id in ('event-gallery','event-files') and (storage.foldername(name))[2]=auth.uid()::text
);

alter table public.kesar_messages add constraint kesar_attachment_label_required
  check(attachment_path is null or attachment_name is not null);

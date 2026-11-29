-- Concurrent startup, resume and settings requests must be idempotent.
-- Only refresh key material: ownership and the endpoint remain immutable.
grant update(p256dh,auth_key) on public.kesar_web_push to authenticated;
create function public.kesar_register_push(expected_user uuid,endpoint_key text,public_key text,auth_secret text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if (select auth.uid()) is distinct from expected_user or not public.kesar_is_adult() then
  raise exception 'Sign in to the same adult account to enable notifications' using errcode='42501';
 end if;
 insert into public.kesar_web_push(endpoint,p256dh,auth_key)
 values(endpoint_key,public_key,auth_secret)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key
 where kesar_web_push.user_id=(select auth.uid());
 if not found then
  raise exception 'This notification subscription is unavailable for this account' using errcode='42501';
 end if;
end $$;
revoke all on function public.kesar_register_push(uuid,text,text,text) from public,anon;
grant execute on function public.kesar_register_push(uuid,text,text,text) to authenticated;

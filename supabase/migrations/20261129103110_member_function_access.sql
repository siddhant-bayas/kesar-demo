-- These legacy membership operations already have explicit authenticated grants.
revoke execute on function
  public.kesar_block_peer(text,uuid),
  public.kesar_can_see_person(uuid),
  public.kesar_checked_in(text),
  public.kesar_connected(text,uuid),
  public.kesar_connection_options(text),
  public.kesar_create_event(text,text,text,text,text,timestamptz,integer,integer,integer,text),
  public.kesar_inbox(),
  public.kesar_is_host(text),
  public.kesar_joined(text),
  public.kesar_people_matched(uuid),
  public.kesar_publish_event(text,text,text,text,text,timestamptz,integer,integer,integer,text,text,double precision,double precision),
  public.kesar_reserve(text,text,text),
  public.kesar_review_payment(text,uuid,boolean),
  public.kesar_signal(text,uuid,text),
  public.kesar_submit_payment(text,text,text,text)
from public, anon;

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";
import { timingSafeEqual } from "node:crypto";

Deno.serve(async request => {
  if (request.method !== "POST") return new Response("Method not allowed", {status:405});
  let input: {topic?:string; secret?:string; since?:string};
  try { input=await request.json(); } catch { return new Response("Bad request",{status:400}); }
  if (!/^kesar-[A-Za-z0-9_-]{43}$/.test(input.topic ?? "") || !/^[A-Za-z0-9_-]{43}$/.test(input.secret ?? ""))
    return new Response("Unauthorized",{status:401});
  const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  const {data:device,error} = await client.from("kesar_web_push").select("user_id,auth_key,p256dh")
    .eq("endpoint","kesar-native://" + input.topic).maybeSingle();
  const actual = new TextEncoder().encode(device?.auth_key ?? "");
  const supplied = new TextEncoder().encode(input.secret!);
  if(error || !device || device.p256dh !== "kesar-integrated-native-v1-key" || actual.length !== supplied.length || !timingSafeEqual(actual,supplied))
    return new Response("Unauthorized",{status:401});
  const start = Date.parse(input.since ?? "");
  if (!Number.isFinite(start)) return new Response("Invalid cursor",{status:400});
  const cursor = Math.max(Date.now()-7*86400000, Math.min(start, Date.now()));

  const {data:items,error:queryError}=await client.from("kesar_notifications").select("id,title,route,created_at")
    .eq("recipient",device.user_id).is("read_at",null).gte("created_at",new Date(cursor).toISOString())
    .order("created_at",{ascending:true}).order("id",{ascending:true}).limit(100);
  if(queryError) return new Response("Unavailable",{status:503});
  return Response.json({items:items ?? []},{headers:{"Cache-Control":"no-store"}});
});

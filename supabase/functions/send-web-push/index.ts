import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";
import webpush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";

Deno.serve(async request => {
  if (request.method !== "POST") return new Response("Method not allowed", {status:405});
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {auth:{persistSession:false}});
  const {data:config,error} = await client.rpc("kesar_push_configuration");
  const secret = request.headers.get("x-kesar-dispatch") ?? "";
  if (error || !config?.kesar_push_dispatch || secret.length !== config.kesar_push_dispatch.length ||
      !timingSafeEqual(new TextEncoder().encode(secret), new TextEncoder().encode(config.kesar_push_dispatch)))
    return new Response("Unauthorized", {status:401});
  let body: {id?:string};
  try { body = await request.json(); } catch { return new Response("Bad request", {status:400}); }
  if (!/^[0-9a-f-]{36}$/i.test(body.id ?? "")) return new Response("Bad request", {status:400});
  const {data: notification} = await client.from("kesar_notifications").select("id,recipient,title,route").eq("id",body.id).maybeSingle();
  if (!notification) return new Response("Not found", {status:404});
  const {data: devices} = await client.from("kesar_web_push").select("endpoint,p256dh,auth_key").eq("user_id",notification.recipient).limit(20);
  webpush.setVapidDetails("https://siddhant-bayas.github.io/kesar-events-demo/",config.kesar_push_public,config.kesar_push_private);
  await Promise.all((devices ?? []).map(async device => {
    try {
      const endpoint = new URL(device.endpoint);
      if (endpoint.protocol !== "https:" || !["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com","notify.windows.com","ntfy.sh"].some(domain => endpoint.hostname === domain || endpoint.hostname.endsWith("." + domain))) return;
      if (device.p256dh === "kesar-integrated-native-v1-key") return;
      await webpush.sendNotification({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth_key}},
        JSON.stringify({title:"Kesar",body:notification.title,route:notification.route}), {TTL:3600,headers:endpoint.hostname === "ntfy.sh" ? {"X-UnifiedPush":"1","X-Firebase":"no"} : {}});
    } catch (e) {
      const status = (e as {statusCode?:number}).statusCode;
      console.error("Push delivery failed", status ?? "network error");
      if (status === 404 || status === 410) await client.from("kesar_web_push").delete().eq("endpoint",device.endpoint);
    }
  }));
  return Response.json({ok:true});
});

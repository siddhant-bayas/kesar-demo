import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: cors });
  if (request.method !== "POST")
    return reply({ error: "Method not allowed" }, 405);
  const authorization = request.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return reply({ error: "Sign in to ask Kesar" }, 401);
  let input: { type?: string; id?: string };
  try {
    input = await request.json();
  } catch {
    return reply({ error: "Invalid request" }, 400);
  }
  if (
    !["people", "event", "comment"].includes(input.type ?? "") ||
    !/^[0-9a-f-]{36}$/i.test(input.id ?? "")
  )
    return reply({ error: "Invalid mention" }, 400);
  const type = input.type as "people" | "event" | "comment";
  const source =
    type === "people"
      ? "kesar_people_messages"
      : type === "event"
        ? "kesar_messages"
        : "kesar_feed_replies";
  const field =
    type === "people"
      ? "people_message_id"
      : type === "event"
        ? "event_message_id"
        : "feed_reply_id";
  const select =
    type === "people"
      ? "id,sender,body"
      : type === "event"
        ? "id,sender,body,event_id,recipient"
        : "id,author,body,post_id";
  const { data, error } = await client
    .from(source)
    .select(select)
    .eq("id", input.id)
    .maybeSingle();
  const message = data as unknown as {
    sender?: string;
    author?: string;
    body: string;
    event_id?: string;
    post_id?: string;
    recipient?: string | null;
  } | null;
  if (
    error ||
    !message ||
    (message.sender ?? message.author) !== user.id ||
    !/@kesar\b/i.test(message.body ?? "")
  )
    return reply({ error: "Mention unavailable" }, 403);
  const { data: prior } = await client
    .from("kesar_ai_replies")
    .select("body")
    .eq(field, input.id)
    .maybeSingle();
  if (prior) return reply({ ok: true });
  let eventId = message.event_id;
  let postText = "";
  if (message.post_id) {
    const { data: post } = await client
      .from("kesar_feed_posts")
      .select("event_id,body")
      .eq("id", message.post_id)
      .maybeSingle();
    eventId = post?.event_id ?? undefined;
    postText = post?.body ?? "";
  }
  const question = message.body.replace(/@kesar\b/gi, "").trim();
  const { data: answer, error: aiError } = await client.functions.invoke(
    "ask-kesar",
    {
      body: {
        messages: [
          {
            role: "user",
            content: [
              postText ? "Post: " + postText.slice(0, 300) : "",
              "Question: " + (question || "Suggest an event we might enjoy."),
            ]
              .filter(Boolean)
              .join("\n")
              .slice(0, 600),
          },
        ],
        contextId: eventId,
        contextGroupId:
          type === "event" && message.recipient === null ? eventId : undefined,
        shared: true,
      },
    },
  );
  if (aiError || typeof answer?.text !== "string")
    return reply({ error: "Kesar could not respond. Try again." }, 503);
  const details = Array.isArray(answer.picks)
    ? answer.picks
        .slice(0, 3)
        .map((p: { title?: string; reason?: string }) =>
          p.title ? "• " + p.title + (p.reason ? " — " + p.reason : "") : "",
        )
        .filter(Boolean)
        .join("\n")
    : "";
  const text = [answer.text, details]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 2400);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { error: saveError } = await admin
    .from("kesar_ai_replies")
    .insert({
      [field]: input.id,
      body: text,
      invitation: answer.invitation ?? null,
    });
  if (saveError && saveError.code !== "23505")
    return reply({ error: "Could not save Kesar’s answer" }, 503);
  return reply({ ok: true });
});

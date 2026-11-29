const fs = require("fs"),
  assert = require("assert/strict");
const { createClient } = require("@supabase/supabase-js");
const env = fs.readFileSync(
    require("path").join(__dirname, "../.env.local"),
    "utf8",
  ),
  url = env.match(/^VITE_SUPABASE_URL=(.+)$/m)[1].trim(),
  key = env.match(/^VITE_SUPABASE_ANON_KEY=(.+)$/m)[1].trim();
const raw = fs.readFileSync(
    require("path").join(__dirname, "../judging-accounts.local"),
    "utf8",
  ),
  emails = [...raw.matchAll(/^Email:\s*(.+)$/gm)].map((m) => m[1].trim()),
  pw = [...raw.matchAll(/^Password:\s*(.+)$/gm)].map((m) => m[1].trim());
function joined(c, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Join timed out")), 12000);
    c.subscribe((status, error) => {
      if (status === "CHANNEL_ERROR") console.error(name, error?.message);
      if (status === "SUBSCRIBED") {
        clearTimeout(timer);
        resolve();
      }
      if (status === "CHANNEL_ERROR") {
        clearTimeout(timer);
        reject(Error(name + " denied"));
      }
    });
  });
}
(async () => {
  const cs = [0, 1].map(() =>
    createClient(url, key, { auth: { persistSession: false } }),
  );
  const ids = [];
  try {
    for (let i = 0; i < 2; i++) {
      const r = await cs[i].auth.signInWithPassword({
        email: emails[i],
        password: pw[i],
      });
      assert(!r.error);
      ids.push(r.data.user.id);
      await cs[i].realtime.setAuth(r.data.session.access_token);
    }
    const page = await cs[0].rpc("kesar_conversations", { page_size: 2 });
    assert(!page.error, page.error?.message);
    assert.equal(page.data.length, 2);
    const last = page.data.at(-1),
      next = await cs[0].rpc("kesar_conversations", {
        page_size: 2,
        before_at: last.activity_at,
        before_key: last.thread_key,
      });
    assert(!next.error);
    assert(
      next.data.every(
        (n) => !page.data.some((p) => p.thread_key === n.thread_key),
      ),
    );
    const people = await cs[0].rpc("kesar_conversations", {
      category: "people",
    });
    assert(!people.error);
    assert(people.data.every((p) => p.kind === "people"));
    assert(people.data.length > 0);
    const anonymous = createClient(url, key, {
      auth: { persistSession: false },
    });
    assert((await anonymous.rpc("kesar_conversations")).error);
    const receiver = cs[1].channel("member:" + ids[1], {
      config: { private: true },
    });
    let delivered;
    const arrived = new Promise((resolve) => (delivered = resolve));
    receiver.on("broadcast", { event: "invalidate" }, (d) =>
      delivered(d.payload),
    );
    await joined(receiver, "receiver");
    const forbidden = cs[0].channel("member:" + ids[1], {
      config: { private: true },
    });
    let denied = false;
    try {
      await joined(forbidden, "foreign member topic");
    } catch {
      denied = true;
    }
    assert(denied, "Foreign topic must be denied");
    await cs[0].removeChannel(forbidden);
    const body = "Scale QA " + Date.now();
    const sent = await cs[0]
      .from("kesar_people_messages")
      .insert({ recipient: ids[1], body })
      .select("id")
      .single();
    assert(!sent.error, sent.error?.message);
    fs.writeFileSync(
      "/tmp/kesar-scale-fixture.json",
      JSON.stringify({ id: sent.data.id, ids }),
    );
    const event = await Promise.race([
      arrived,
      new Promise((_, reject) =>
        setTimeout(() => reject(Error("No live signal")), 12000),
      ),
    ]);
    assert.equal(event.kind, "people_message");
    const inbox = await cs[1].rpc("kesar_conversations", {
      category: "people",
    });
    assert(!inbox.error);
    const row = inbox.data.find((r) => r.preview === body);
    assert(row?.unread);
    console.log(
      "Verified cursor pagination, People filtering, anonymous denial, foreign channel denial, private live delivery and unread message preview.",
    );
  } finally {
    for (const c of cs) await c.removeAllChannels();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

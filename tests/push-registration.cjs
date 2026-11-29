const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const root = path.join(__dirname, ".."),
  env = fs.readFileSync(path.join(root, ".env.local"), "utf8"),
  raw = fs.readFileSync(path.join(root, "judging-accounts.local"), "utf8");
const url = env.match(/^VITE_SUPABASE_URL=(.+)$/m)[1].trim(),
  key = env.match(/^VITE_SUPABASE_ANON_KEY=(.+)$/m)[1].trim(),
  emails = [...raw.matchAll(/^Email:\s*(.+)$/gm)].map((m) => m[1].trim()),
  passwords = [...raw.matchAll(/^Password:\s*(.+)$/gm)].map((m) => m[1].trim());
(async () => {
  const clients = [0, 1].map(() =>
      createClient(url, key, { auth: { persistSession: false } }),
    ),
    users = [];
  const endpoint =
    "kesar-native://kesar-" +
    require("node:crypto").randomBytes(32).toString("base64url");
  try {
    for (let i = 0; i < 2; i++) {
      const { data, error } = await clients[i].auth.signInWithPassword({
        email: emails[i],
        password: passwords[i],
      });
      assert(!error, error?.message);
      users.push(data.user.id);
    }
    const register = (
      client,
      user,
      pub = "regression-public-key-1234567890",
      secret = "regression-auth-secret-1234567890",
    ) =>
      client.rpc("kesar_register_push", {
        expected_user: user,
        endpoint_key: endpoint,
        public_key: pub,
        auth_secret: secret,
      });
    const simultaneous = await Promise.all(
      Array.from({ length: 8 }, () => register(clients[0], users[0])),
    );
    for (const result of simultaneous)
      assert(!result.error, result.error?.message);
    let own = await clients[0]
      .from("kesar_web_push")
      .select("endpoint,user_id,p256dh,auth_key")
      .eq("endpoint", endpoint);
    assert(!own.error);
    assert.equal(own.data.length, 1);
    assert.equal(own.data[0].user_id, users[0]);
    const refreshed = await register(
      clients[0],
      users[0],
      "updated-public-key-1234567890",
      "updated-auth-secret-1234567890",
    );
    assert(!refreshed.error, refreshed.error?.message);
    own = await clients[0]
      .from("kesar_web_push")
      .select("p256dh,auth_key")
      .eq("endpoint", endpoint)
      .single();
    assert.equal(own.data.p256dh, "updated-public-key-1234567890");
    assert.equal(own.data.auth_key, "updated-auth-secret-1234567890");
    const attacker = await register(clients[1], users[1]);
    assert(attacker.error);
    assert.equal(attacker.error.code, "42501");
    const other = await clients[1]
      .from("kesar_web_push")
      .select("endpoint")
      .eq("endpoint", endpoint);
    assert.equal(other.data.length, 0);
    const stale = await register(clients[0], users[1]);
    assert.equal(stale.error?.code, "42501");
    const ownership = await clients[0]
      .from("kesar_web_push")
      .update({ user_id: users[1] })
      .eq("endpoint", endpoint);
    assert.equal(ownership.error?.code, "42501");
    const anonymous = createClient(url, key, {
      auth: { persistSession: false },
    });
    assert((await register(anonymous, users[0])).error);
    console.log(
      "Verified eight concurrent registrations produce one row, keys refresh, foreign-account registration/read and ownership changes are denied, stale account and anonymous registration are rejected.",
    );
  } finally {
    if (users[0]) {
      const { error } = await clients[0]
        .from("kesar_web_push")
        .delete()
        .eq("endpoint", endpoint)
        .eq("user_id", users[0]);
      if (error) {
        console.error("Could not clean the regression subscription.");
        process.exitCode = 1;
      }
    }
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

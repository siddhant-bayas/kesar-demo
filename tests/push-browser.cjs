const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright"),
  fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict");
const raw = fs.readFileSync(
    path.join(__dirname, "../judging-accounts.local"),
    "utf8",
  ),
  email = [...raw.matchAll(/^Email:\s*(.+)$/gm)][0][1].trim(),
  password = [...raw.matchAll(/^Password:\s*(.+)$/gm)][0][1].trim();
(async () => {
  const b = await chromium.launch();
  let page;
  try {
    page = await b.newPage();
    await page.addInitScript(() => {
      let subscribed = true;
      const sub = {
        endpoint: "https://push-qa.invalid/" + crypto.randomUUID(),
        toJSON() {
          return {
            keys: {
              p256dh: "browser-regression-public-key-1234567890",
              auth: "browser-regression-auth-key-1234567890",
            },
          };
        },
        async unsubscribe() {
          subscribed = false;
          return true;
        },
      };
      window.pushFixture = sub.endpoint;
      Object.defineProperty(navigator.serviceWorker, "getRegistration", {
        value: async () => ({
          pushManager: {
            getSubscription: async () => (subscribed ? sub : null),
            subscribe: async () => {
              subscribed = true;
              return sub;
            },
          },
        }),
      });
      Object.defineProperty(Notification, "requestPermission", {
        value: async () => "granted",
      });
    });
    await page.goto(
      (process.env.KESAR_TEST_URL || "http://127.0.0.1:4181/") +
        "#notifications",
    );
    await page.getByRole("button", { name: "Continue with email" }).click();
    await page.getByLabel(/^email/i).fill(email);
    await page.getByLabel(/^password/i).fill(password);
    await page
      .getByRole("button", { name: /^sign in$/i })
      .last()
      .click();
    await page.getByRole("button", { name: "Turn on", exact: true }).click();
    await page.getByRole("button", { name: "Turn off", exact: true }).waitFor();
    const registered = await page.evaluate(async () => {
      const { supabase: c } = await import("/src/lib/supabase.ts");
      const { data, error } = await c
        .from("kesar_web_push")
        .select("endpoint")
        .eq("endpoint", window.pushFixture);
      if (error) throw error;
      return data.length;
    });
    assert.equal(registered, 1);
    await page.getByRole("button", { name: "Turn off", exact: true }).click();
    await page.getByRole("button", { name: "Turn on", exact: true }).waitFor();
    await page.getByRole("button", { name: "Turn on", exact: true }).click();
    await page.getByRole("button", { name: "Turn off", exact: true }).waitFor();
    assert.equal(await page.getByRole("alert").count(), 0);
    console.log(
      "Verified retained browser subscription without a DB row is repaired, and repeated off/on registration succeeds.",
    );
  } finally {
    if (page)
      await page
        .evaluate(async () => {
          const { supabase: c } = await import("/src/lib/supabase.ts");
          await c
            .from("kesar_web_push")
            .delete()
            .eq("endpoint", window.pushFixture);
        })
        .catch(() => {});
    await b.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

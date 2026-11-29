const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright"),
  fs = require("fs"),
  assert = require("assert/strict");
const raw = fs.readFileSync(
    require("path").join(__dirname, "../judging-accounts.local"),
    "utf8",
  ),
  email = [...raw.matchAll(/^Email:\s*(.+)$/gm)][0][1].trim(),
  pw = [...raw.matchAll(/^Password:\s*(.+)$/gm)][0][1].trim();
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 939, height: 909 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      (process.env.KESAR_TEST_URL || "http://127.0.0.1:4181/") + "#inbox",
    );
    await p.getByRole("button", { name: "Continue with email" }).click();
    await p.getByLabel(/^email/i).fill(email);
    await p.getByLabel(/^password/i).fill(pw);
    await p
      .getByRole("button", { name: /^sign in$/i })
      .last()
      .click();
    await p.getByRole("heading", { name: "Messages", exact: true }).waitFor();
    await p.locator(".dm-thread").first().waitFor();
    assert.equal(
      await p.getByRole("heading", { name: "Event conversations" }).count(),
      0,
    );
    assert.equal(await p.locator(".stream>.back-link").count(), 0);
    await p.screenshot({ path: "/tmp/kesar-inbox-939.png", fullPage: true });
    await p.getByRole("button", { name: "People", exact: true }).last().click();
    await p.waitForTimeout(600);
    assert(await p.locator(".dm-thread-avatar.people").count());
    await p
      .getByRole("textbox", { name: "Search conversations" })
      .fill("no_matching_conversation_qa");
    await p.getByRole("heading", { name: "No conversations found" }).waitFor();
    await p.getByRole("textbox", { name: "Search conversations" }).fill("");
    await p.getByRole("button", { name: "All", exact: true }).click();
    await p.locator(".dm-thread").first().waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({ path: "/tmp/kesar-inbox-mobile.png", fullPage: true });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.goto(
      (process.env.KESAR_TEST_URL || "http://127.0.0.1:4181/") + "#history",
    );
    await p.getByRole("heading", { name: "My events", exact: true }).waitFor();
    assert.equal(
      await p
        .getByRole("button", { name: "View calendar", exact: true })
        .count(),
      0,
    );
    await p.goto(
      (process.env.KESAR_TEST_URL || "http://127.0.0.1:4181/") + "#events",
    );
    await p.locator(".event-filter-panel summary").waitFor();
    assert.equal(await p.locator(".event-filter-panel summary svg").count(), 2);
    assert.equal(
      await p
        .locator(".event-filter-panel summary")
        .evaluate((e) => getComputedStyle(e).listStyleType),
      "none",
    );
    let downloads = 0;
    p.on("request", (r) => {
      if (
        r.method() === "GET" &&
        r.url().includes("/storage/v1/object/sign/people-photos/") &&
        r.url().includes("cache-qa-")
      )
        downloads++;
    });
    const path = await p.evaluate(async () => {
      const { supabase: c } = await import("/src/lib/supabase.ts");
      const {
        data: { session },
      } = await c.auth.getSession();
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      canvas.getContext("2d").fillRect(0, 0, 64, 64);
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      const path =
        session.user.id + "/cache-qa-" + crypto.randomUUID() + ".png";
      const { error } = await c.storage
        .from("people-photos")
        .upload(path, blob, { contentType: "image/png" });
      if (error) throw error;
      const cache = await import("/src/lib/image-cache.ts");
      await cache.clearImageCache();
      const [a, b] = await Promise.all([
        cache.privateImage("people-photos", path),
        cache.privateImage("people-photos", path),
      ]);
      if (a.size !== b.size || !a.size) throw Error("Invalid cache result");
      return path;
    });
    assert.equal(downloads, 1);
    fs.writeFileSync("/tmp/kesar-cache-path", path);
    await p.reload();
    await p.getByRole("heading", { name: "Find your next plan" }).waitFor();
    await p.evaluate(async (path) => {
      const cache = await import("/src/lib/image-cache.ts");
      const blob = await cache.privateImage("people-photos", path);
      if (!blob.size) throw Error("Missing persisted image");
    }, path);
    assert.equal(
      downloads,
      1,
      "Cached bytes must survive reload without another download",
    );
    const bounded = await p.evaluate(async (path) => {
      const {
        data: { session },
      } = await (
        await import("/src/lib/supabase.ts")
      ).supabase.auth.getSession();
      const cache = await import("/src/lib/image-cache.ts");
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("kesar-images-v1", 1);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction("images", "readwrite"),
          s = tx.objectStore("images"),
          now = Date.now(),
          big = new Blob([new Uint8Array(8 * 1024 * 1024)], {
            type: "image/png",
          });
        for (let i = 0; i < 9; i++)
          s.put({
            key: "large-" + i,
            owner: session.user.id,
            blob: big,
            at: now,
            used: now - 1000 - i,
          });
        for (let i = 0; i < 170; i++)
          s.put({
            key: "small-" + i,
            owner: session.user.id,
            blob: new Blob(["x"], { type: "image/png" }),
            at: now,
            used: now - 2000 - i,
          });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      await cache.privateImage("people-photos", path);
      const size = await cache.imageCacheUsage();
      const d = await new Promise((resolve) => {
        const r = indexedDB.open("kesar-images-v1", 1);
        r.onsuccess = () => resolve(r.result);
      });
      const count = await new Promise((resolve) => {
        const r = d.transaction("images").objectStore("images").count();
        r.onsuccess = () => resolve(r.result);
      });
      d.close();
      return { size, count };
    }, path);
    assert(bounded.size <= 64 * 1024 * 1024);
    assert(bounded.count <= 160);
    const denied = await p.evaluate(async (path) => {
      const { supabase: c } = await import("/src/lib/supabase.ts");
      await c.storage.from("people-photos").remove([path]);
      const cache = await import("/src/lib/image-cache.ts");
      const realNow = Date.now;
      Date.now = () => realNow() + 61000;
      try {
        await cache.privateImage("people-photos", path);
        return false;
      } catch {
        return true;
      } finally {
        Date.now = realNow;
      }
    }, path);
    assert(
      denied,
      "Revoked storage must not be served from cache after lease expires",
    );
    await p.evaluate(async () => {
      const c = (await import("/src/lib/supabase.ts")).supabase;
      await c.auth.signOut({ scope: "local" });
      await new Promise((r) => setTimeout(r, 400));
      const cache = await import("/src/lib/image-cache.ts");
      if ((await cache.imageCacheUsage()) !== 0)
        throw Error("Signout did not purge images");
    });
    assert.deepEqual(errors, []);
    console.log(
      "Verified DM layouts, search/filters, redundant-button removal, SVG filter controls, deduplicated persistent image cache, 64 MB/160-item eviction, access revalidation and sign-out purge.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

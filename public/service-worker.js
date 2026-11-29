const cacheName = "kesar-shell-v2";
async function storeShell(request, response) {
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
  const keys = await cache.keys();
  const overflow = keys.length - 100;
  if (overflow > 0)
    await Promise.all(
      keys
        .filter((key) => new URL(key.url).pathname !== base.pathname)
        .slice(0, overflow)
        .map((key) => cache.delete(key)),
    );
}
const base = new URL("./", self.location.href);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll([base.pathname, base.pathname + "icons/kesar-192.png"]),
      ),
  );
  self.skipWaiting();
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("kesar-shell-") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !url.pathname.startsWith(base.pathname)
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok)
            event.waitUntil(storeShell(base.pathname, response.clone()));
          return response;
        })
        .catch(() => caches.match(base.pathname)),
    );
    return;
  }
  if (/\.(js|css|webp|png|svg|woff2)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok)
              event.waitUntil(storeShell(request, response.clone()));
            return response;
          }),
      ),
    );
  }
});
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    return;
  }
  const route =
    typeof payload.route === "string" &&
    /^[a-z]+(?:\/[a-z0-9_-]+){0,4}$/.test(payload.route)
      ? payload.route
      : "inbox";
  event.waitUntil(
    self.registration.showNotification("Kesar", {
      body:
        typeof payload.body === "string"
          ? payload.body.slice(0, 160)
          : "You have a new message.",
      icon: base.pathname + "icons/kesar-192.png",
      badge: base.pathname + "icons/kesar-192.png",
      data: { route },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = new URL(
    base.pathname + "#" + (event.notification.data?.route || "inbox"),
    base.origin,
  ).href;
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windows) => {
        const existing = windows.find((window) =>
          window.url.startsWith(base.href),
        );
        if (existing) {
          await existing.navigate(destination);
          return existing.focus();
        }
        return clients.openWindow(destination);
      }),
  );
});

const name = "todayhealth-ai-__VERSION__",
  urls = __LIST__.map((f) => new URL(f, self.registration.scope).href);
// WebKit can evict cached responses on a cross-site navigation while retaining
// the registration. Restore only assets from the immutable build manifest.
let restoring;
function restore() {
  if (!restoring)
    restoring = (async () => {
      const c = await caches.open(name);
      const have = new Set((await c.keys()).map((r) => r.url));
      const missing = urls.filter((url) => !have.has(url));
      for (let round = 0; round < 3 && missing.length; round++) {
        try {
          await c.addAll(missing);
          return;
        } catch (e) {
          if (round === 2) throw e;
          await new Promise((resolve) =>
            setTimeout(resolve, 500 * (round + 1)),
          );
        }
      }
    })().finally(() => {
      restoring = null;
    });
  return restoring;
}
self.oninstall = (e) => e.waitUntil(restore().then(() => self.skipWaiting()));
self.onmessage = (e) => {
  if (e.data === "restore-static") e.waitUntil(restore().catch(() => {}));
};
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("todayhealth-ai-") && k !== name)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
self.onfetch = (e) => {
  const r = e.request;
  if (r.method !== "GET" || r.headers.has("Authorization")) return;
  const target =
    r.mode === "navigate" && r.url.split(/[?#]/)[0] === self.registration.scope
      ? self.registration.scope + "index.html"
      : r.url;
  if (!urls.includes(target)) return;
  e.respondWith(
    caches
      .open(name)
      .then((c) => c.match(target))
      .then(async (hit) => {
        if (!hit) {
          const response = await fetch(target, {
            credentials: "omit",
            cache: "no-store",
          });
          if (
            response.ok &&
            new URL(response.url).origin === self.location.origin
          ) {
            try {
              await (await caches.open(name)).put(target, response.clone());
            } catch {}
          }
          hit = response;
        }
        // Static hosts may canonicalize *.html. Navigations cannot replay redirects.
        if (hit?.redirected && r.mode === "navigate") {
          const h = new Headers(hit.headers);
          h.delete("content-encoding");
          h.delete("content-length");
          return new Response(hit.body, { headers: h, status: hit.status });
        }
        return hit;
      }),
  );
};

const name = "todayhealth-ai-__VERSION__",
  urls = __LIST__.map((f) => new URL(f, self.registration.scope).href);
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) => c.addAll(urls))
      .then(() => self.skipWaiting()),
  );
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
  if (urls.includes(target))
    e.respondWith(
      caches
        .open(name)
        .then((c) => c.match(target))
        .then((hit) => {
          // Static hosts may canonicalize *.html. Navigations cannot replay redirects.
          if (hit?.redirected && r.mode === "navigate") {
            const h = new Headers(hit.headers);
            h.delete("content-encoding");
            h.delete("content-length");
            return new Response(hit.body, { headers: h, status: hit.status });
          }
          return hit || fetch(r);
        }),
    );
};

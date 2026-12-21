// Service worker for the marathon plan.
// Network first with a 4-second limit: a device that is online gets the newest plan and refreshes its saved copy.
// The saved copy is what opens the plan with no connection, on a connection too slow to answer in time,
// or when the server answers with an error.
//
// Bump CACHE on every deploy that changes index.html or any file listed below. A new name makes installed
// copies fetch everything again and drop the old cache.
const CACHE = "bq-plan-2026-12-21-2";
const CORE = ["./", "index.html", "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];
const EXTRA = ["archive/tri-plan-v1/", "archive/tri-plan-v1/index.html"];   // the archived plan, so it opens offline too
const NETWORK_WAIT_MS = 4000;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE.map(u => new Request(u, { cache: "reload" })));
    await Promise.allSettled(EXTRA.map(u => cache.add(new Request(u, { cache: "reload" }))));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const url = new URL(request.url);
  if (request.mode !== "navigate") return undefined;
  if (!url.pathname.endsWith("/")) {                       // a folder typed without its slash
    const folder = await cache.match(url.origin + url.pathname + "/");
    if (folder) return folder;
  }
  if (!url.pathname.includes("/archive/")) return cache.match("index.html");
  return undefined;
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  // Pages are revalidated with the server every time, so a deploy shows up at once.
  // Redirects stay manual for pages, so the browser follows them itself (a followed redirect cannot be handed back for a page load).
  const network = (request.mode === "navigate" ? fetch(request.url, { cache: "no-cache", redirect: "manual" }) : fetch(request))
    .then(async response => {
      if (response && response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    });
  event.waitUntil(network.catch(() => {}));         // the fresh copy is still saved after a saved one has been shown
  event.respondWith((async () => {
    const timer = new Promise(resolve => setTimeout(() => resolve("slow"), NETWORK_WAIT_MS));
    try {
      const first = await Promise.race([network, timer]);
      if (first === "slow") {
        const saved = await fromCache(request);     // slow connection: show the saved copy, keep updating behind it
        return saved || await network;
      }
      if (first.status === 404 || first.status >= 500) {      // the server is down or the file has gone: the saved copy still opens
        const saved = await fromCache(request);
        if (saved) return saved;
      }
      return first;
    } catch (err) {
      const saved = await fromCache(request);       // offline
      if (saved) return saved;
      throw err;
    }
  })());
});

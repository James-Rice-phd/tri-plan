// Service worker for the marathon plan.
// Network first: a device that is online always gets the newest plan and refreshes its saved copy.
// The saved copy is what opens the plan with no connection.
//
// Bump CACHE on every deploy that changes index.html or any file listed below. A new name makes installed
// copies fetch everything again and drop the old cache.
const CACHE = "bq-plan-2026-12-21-1";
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
  if (request.mode === "navigate" && !url.pathname.includes("/archive/")) return cache.match("index.html");
  return undefined;
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    // Pages are revalidated with the server every time, so a deploy shows up at once.
    const network = fetch(request.mode === "navigate" ? new Request(request.url, { cache: "no-cache" }) : request)
      .then(async response => {
        if (response && response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      });
    const timer = new Promise(resolve => setTimeout(() => resolve("slow"), NETWORK_WAIT_MS));
    try {
      const first = await Promise.race([network, timer]);
      if (first !== "slow") return first;
      const saved = await fromCache(request);       // slow connection: show the saved copy, keep updating behind it
      if (saved) { network.catch(() => {}); return saved; }
      return await network;
    } catch (err) {
      const saved = await fromCache(request);       // offline
      if (saved) return saved;
      throw err;
    }
  })());
});

/* Permite abrir PicoRadar sin cobertura. La web se pide siempre a la red primero; la copia solo se usa si falla o tarda. */
const CACHE = "picoradar-v2";
const BASE = ["./", "index.html", "css/app.css", "manifest.webmanifest", "datos/countries-110m.json", "datos/orbitas.csv", "datos/satnogs.json", "img/dia.jpg", "img/noche.jpg", "img/icono.svg",
  ...["app", "util", "estado", "catalogo", "orbita", "datos", "mapa", "cielo", "seguimiento", "globos", "vendor/libs"].map(n => `js/${n}.js`),
  ...["chakra-petch-latin-600", "chakra-petch-latin-700", "ibm-plex-sans-latin-400", "ibm-plex-sans-latin-600", "ibm-plex-mono-latin-400", "ibm-plex-mono-latin-600"].map(n => `fonts/${n}-normal.woff2`)];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("picoradar-") && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const fijo = /(\.(jpg|woff2)|countries-\d+m\.json)$/.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(CACHE), copia = await c.match(e.request, { ignoreSearch: true });
    if (fijo && copia) return copia;
    const red = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!copia) return red;
    return Promise.race([red.catch(() => copia), new Promise(ok => setTimeout(() => ok(copia), 4000))]);
  })());
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window" }).then(l => l[0] ? l[0].focus() : self.clients.openWindow("./"))); });

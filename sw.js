// Red primero (siempre la versión nueva); caché si no hay señal en el súper.
const CACHE = 'super-ahorro';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Con mala señal en el súper: si la red tarda más de 3 s, usa lo guardado.
  // Lo propio se revalida siempre: sin esto el navegador mezcla archivos nuevos y viejos tras una actualización.
  const propio = new URL(e.request.url).origin === location.origin;
  const red = (propio ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  });
  const lento = new Promise((_, no) => setTimeout(no, 3000));
  e.respondWith(Promise.race([red, lento])
    .catch(() => caches.match(e.request).then(c => c || red)));
});

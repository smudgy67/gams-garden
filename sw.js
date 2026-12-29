/* gam's garden: unpacks the locked files on this phone as they're needed, and keeps them for next time */
const BASE = new URL('./', self.registration.scope).pathname, APP = BASE + 'app/';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const idbGet = k => new Promise(ok => {
  const r = indexedDB.open('gg-lock', 1); r.onupgradeneeded = () => r.result.createObjectStore('k');
  r.onerror = () => ok(null); r.onsuccess = () => { try { const q = r.result.transaction('k').objectStore('k').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch (e) { ok(null); } };
});
const back = req => req.mode === 'navigate' ? Response.redirect(BASE, 302) : new Response('', { status: 404 });
async function serve(req, u) {
  let p = u.pathname; if (p.endsWith('/')) p += 'index.html';
  const hit = await caches.match(u.origin + p, { ignoreSearch: true }); if (hit) return hit;
  const [key, list] = await Promise.all([idbGet('key'), idbGet('list')]); if (!key || !list) return back(req);
  const rel = decodeURIComponent(p.slice(APP.length)), f = list.f.find(x => x.p === rel); if (!f) return back(req);
  try {
    const r = await fetch(BASE + 'files/' + f.n + '.bin?v=' + list.v); if (!r.ok) return back(req);
    const bin = new Uint8Array(await r.arrayBuffer());
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bin.subarray(0, 12) }, key, bin.subarray(12));
    const res = new Response(plain, { headers: { 'Content-Type': f.t } }), keep = res.clone();
    caches.open('gg-' + list.v).then(c => c.put(u.origin + p, keep)).catch(() => {});
    return res;
  } catch (e) { return req.mode === 'navigate' ? Response.redirect(BASE, 302) : new Response('', { status: 503 }); }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(APP) || e.request.method !== 'GET') return;
  e.respondWith(serve(e.request, u));
});

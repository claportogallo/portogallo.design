// Decifra al volo i file protetti del progetto (salvati in c/ come <nome>.enc, AES-256-GCM).
// La chiave si ricava da nome utente e password nella pagina e resta solo su questo dispositivo.
const SCOPE = new URL('./', self.location).pathname;
const PROTECTED = /\.(json|bin|jpe?g|png|webp|pdf)$/i;
const TYPES = { json: 'application/json', bin: 'application/octet-stream', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };
let keyP = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'key-changed') keyP = null; });

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('barroccino-3d', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function readRaw() {
  const db = await idb();
  return new Promise((res, rej) => {
    const q = db.transaction('k').objectStore('k').get('key');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
function getKey() {
  if (!keyP) keyP = readRaw().then(raw => raw ? crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']) : null);
  return keyP.then(k => { if (!k) keyP = null; return k; });
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(SCOPE) || !PROTECTED.test(u.pathname)) return;
  e.respondWith(serve(u));
});

// I file grandi sono divisi in parti: <nome>.enc.0, <nome>.enc.1, ...
async function load(path) {
  const r = await fetch(path);
  if (r.ok) return r.arrayBuffer();
  const parts = [];
  for (let i = 0; ; i++) {
    const p = await fetch(path + '.' + i);
    if (!p.ok) break;
    parts.push(new Uint8Array(await p.arrayBuffer()));
  }
  if (!parts.length) return null;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}

async function serve(u) {
  const key = await getKey();
  if (!key) return new Response('Accesso richiesto', { status: 401 });
  const buf = await load(SCOPE + 'c/' + u.pathname.slice(SCOPE.length) + '.enc');
  if (!buf) return new Response('Non trovato', { status: 404 });
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12) }, key, new Uint8Array(buf, 12));
  } catch (err) {
    keyP = null;
    return new Response('Accesso negato', { status: 403 });
  }
  const ext = u.pathname.split('.').pop().toLowerCase();
  return new Response(plain, { headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'private, no-store' } });
}

// Guarda o app pra abrir sem internet. Rede primeiro, cópia se falhar.
// Mude o número de C a cada publicação: é isso que faz os celulares trocarem de versão.
const C = 'pesca-v6', ARQ = ['./', 'index.html', 'style.css', 'calc.js', 'app.js', 'manifest.webmanifest', 'icone-192.png', 'fundo.jpg', 'fundo-largo.jpg'];
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(ARQ.map(a => new Request(a, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

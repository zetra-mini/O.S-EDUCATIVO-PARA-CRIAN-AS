/* Service Worker dedicado do PWA Universal Nobi Pais (iOS 16.4+ Safari, Android Chrome e Desktop) */
const PAIS_CACHE = 'jarvis-pais-pwa-v6.22.5';
const PAIS_ASSETS = [
  '/pais',
  '/pais/manifest.json',
  '/static/i18n/lumi_idioma.js',
  '/static/js/jarvis_aes256_gcm.js',
  '/static/mobile/cor_do_sistema.js',
  '/static/mobile/efeitos.js',
  '/static/mobile/jogos_dados.js',
  '/static/mobile/kid_temas.css',
  '/static/mobile/painel_app.css',
  '/static/mobile/painel_app.js',
  '/static/mobile/painel_secoes.js',
  '/static/mobile/permissoes_chamada.js',
  '/static/mobile/voz_comandos.js',
  '/static/icons/pais-icon-180.png',
  '/static/icons/pais-icon-192.png',
  '/static/icons/pais-icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAIS_CACHE)
      .then((cache) => cache.addAll(PAIS_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('jarvis-pais-pwa-') && k !== PAIS_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // APIs e eventos sempre vao direto para a rede (dados em tempo real)
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/pais' || url.pathname === '/admin') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(PAIS_CACHE).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((c) => c || caches.match('/pais')))
    );
    return;
  }
  // O guardado só vale com o mesmo "?v="; sem rede, serve o que houver do mesmo arquivo.
  if (PAIS_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const rede = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(PAIS_CACHE).then((cache) => cache.put(req, clone));
            }
            return res;
          })
          .catch(() => cached || caches.match(req, { ignoreSearch: true }));
        return cached || rede;
      })
    );
  }
});

// Clique em notificacao nativa (iOS 16.4+ PWA, Android e Desktop) abre direto a aba correta
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const tab = data.aba_destino || 'status';
  const targetUrl = '/pais#tab=' + encodeURIComponent(tab);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if (client.url && (client.url.includes('/pais') || client.url.includes('/admin'))) {
          try { client.postMessage({ type: 'OPEN_TAB', tab }); } catch (e) {}
          if ('focus' in client) return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});

// Service Worker Oficial do Nobi Kids OS - Suporte 100% Offline e PWA
const CACHE_NAME = 'jarvis-kids-os-v6.22.2';
const ASSETS_TO_CACHE = [
  '/',
  '/pais',
  '/manifest.json',
  '/static/icons/icon-192.png',
  '/static/icons/icon-512.png',
  '/static/css/mobile_kids_4anos.css',
  '/static/mobile/kid_app_shell.css',
  '/static/mobile/kid_app_shell.js',
  '/static/mobile/efeitos.js',
  '/static/mobile/kid_games.css',
  '/static/mobile/kid_temas.css',
  '/static/mobile/cor_do_sistema.js',
  '/static/mobile/kid_games.js',
  '/static/mobile/kid_ilustracoes.js',
  '/static/mobile/kid_jogos_classicos.js',
  '/static/mobile/kid_games_mais.css',
  '/static/mobile/kid_games_mais.js',
  '/static/mobile/kid_brincar.js',
  '/static/mobile/kid_jogos_logica.js',
  '/static/mobile/dinos_dados.js',
  '/static/mobile/jogos_dados.js',
  '/static/mobile/voz_comandos.js',
  '/static/mobile/boas_vindas.js',
  '/static/mobile/boas_vindas.css',
  '/static/mobile/continhas.js',
  '/static/mobile/continhas.css',
  '/static/mobile/leitor_dedos.js',
  '/static/mobile/camadas.css',
  '/static/i18n/lumi_idioma.js',
  '/static/i18n/en.json',
  '/static/i18n/es.json',
  '/static/mobile/flex_gap_polyfill.js',
  '/static/mobile/hud_principal.js',
  '/static/mobile/hud_telas_grandes.js',
  '/static/mobile/hud_jogos_arcade.js',
  '/static/mobile/hud_voz_bateria.js',
  '/static/mobile/painel_app.css',
  '/static/mobile/painel_app.js',
  '/static/mobile/painel_secoes.js',
  '/static/mobile/permissoes_chamada.js',
  '/static/mobile/kid_familia.css',
  '/static/mobile/kid_familia.js',
  '/static/mobile/kid_xadrez.css',
  '/static/mobile/kid_xadrez.js',
  '/static/mobile/kid_jogos_base.js',
  '/static/mobile/kid_jogos_pequenos.js',
  '/static/mobile/kid_motores.js',
  '/static/mobile/kid_jogos_numeros.js',
  '/static/mobile/kid_jogos_palavras.js',
  '/static/mobile/kid_jogos_espaco.js',
  '/static/mobile/kid_jogos_mundo.js',
  '/static/mobile/kid_jogos_tabuleiro.js',
  '/static/mobile/kid_jogos_maiores.js',
  '/static/mobile/kid_idade.css',
  '/static/mobile/kid_apps.css',
  '/static/mobile/kid_apps.js',
  '/static/mobile/quartos/tema_quarto_castelo.svg',
  '/static/mobile/quartos/tema_quarto_corrida.svg',
  '/static/mobile/quartos/tema_quarto_dino.svg',
  '/static/mobile/quartos/tema_quarto_espacial.svg',
  '/static/ui/star_coin.svg',
  '/static/js/android_bridge_fallback.js',
  '/static/js/game_router_ribs.js',
  '/static/js/mobile_canvas_adapter.js',
  '/static/libs/animate.min.css',
  '/static/libs/canvas-confetti.min.js',
  '/static/libs/sweetalert2.all.min.js',
  '/static/libs/sortable.min.js',
  '/static/vendor/mediapipe/camera_utils.js',
  '/static/vendor/mediapipe/hands.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // 1. Rotas de API dinamicas: sem rede devolve erro real (nunca resposta falsa)
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => Response.error())
    );
    return;
  }

  // 2. Paginas HTML (/, /pais, /admin, /engenharia): Network-First com fallback em Cache
  // Garante que atualizacoes do sistema aparecam na primeira abertura sem exigir F5 duplo
  const isHtmlNav =
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/pais' ||
    url.pathname === '/admin' ||
    url.pathname === '/engenharia';

  if (isHtmlNav) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  // 3. Assets estaticos (/static/, WASM, icones, libs): Cache-First + atualizacao em background
  // O guardado só vale com o mesmo "?v=": versão nova busca na rede já na primeira abertura.
  // Sem rede, serve o que houver do mesmo arquivo, seja qual for o número.
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse || caches.match(event.request, { ignoreSearch: true }));

      return cachedResponse || fetchPromise;
    })
  );
});

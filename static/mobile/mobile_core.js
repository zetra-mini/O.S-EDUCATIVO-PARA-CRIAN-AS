/* ============================================================================
   JARVIS KIDS OS — MOBILE CORE (ROTEADOR RIBs + HELPERS TÁTEIS)
   ============================================================================ */

(function (global) {
  'use strict';

  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});
  let activeScreen = null;
  let rootEl = null;

  function vibrate(ms) {
    try {
      if (global.AndroidOS && typeof global.AndroidOS.vibrar === 'function') {
        global.AndroidOS.vibrar(ms || 25);
      }
    } catch (_) {}
  }

  function speak(text) {
    try {
      if (global.AndroidOS && typeof global.AndroidOS.falar === 'function') {
        global.AndroidOS.falar(String(text || ''));
      }
    } catch (_) {}
  }

  function toast(msg) {
    let el = document.getElementById('jk-mobile-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'jk-mobile-toast';
      el.className = 'jk-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function apiGet(url, fallback) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch (_) {}
    return fallback;
  }

  async function apiPost(url, body, fallback) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      if (r.ok) return await r.json();
    } catch (_) {}
    return fallback || { ok: false };
  }

  function renderSubScreen(container, opts) {
    const title = esc(opts.title || 'Jarvis');
    const badge = opts.badge ? `<span class="jk-pill jk-pill-sun">${esc(opts.badge)}</span>` : '<span></span>';
    container.innerHTML = `
      <div class="jk-shell">
        <header class="jk-topbar">
          <button type="button" id="jk-sub-back" class="jk-back-btn" aria-label="Voltar">⬅️ Voltar</button>
          <h1 class="jk-sub-title">${title}</h1>
          ${badge}
        </header>
        <main class="jk-sub-main" id="jk-sub-body">
          ${opts.bodyHtml || ''}
        </main>
      </div>
    `;
    const backBtn = container.querySelector('#jk-sub-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        vibrate(25);
        if (typeof opts.onBack === 'function') opts.onBack();
        else navigate(opts.backTo || 'home');
      });
    }
    return container.querySelector('#jk-sub-body');
  }

  function setRoot(el) {
    rootEl = el;
  }

  function navigate(screenId, params) {
    if (!rootEl) rootEl = document.getElementById('jk-mobile-root');
    if (!rootEl) return;
    if (activeScreen && typeof activeScreen.unmount === 'function') {
      try { activeScreen.unmount(); } catch (_) {}
    }
    const target = Screens[screenId] || Screens.home;
    activeScreen = target;
    if (target && typeof target.mount === 'function') {
      target.mount(rootEl, {
        params: params || {},
        navigate,
        onOpenParents: () => navigate('trava_parental'),
        onOpenMissions: () => navigate('rotinas'),
        onOpenNotes: () => navigate('recados'),
        onOpenGames: () => navigate('jogos'),
        onOpenVoice: () => navigate('falar'),
        onOpenStore: () => navigate('loja'),
      });
    }
  }

  global.JarvisMobileCore = {
    vibrate,
    speak,
    toast,
    esc,
    apiGet,
    apiPost,
    renderSubScreen,
    setRoot,
    navigate,
  };
})(window);

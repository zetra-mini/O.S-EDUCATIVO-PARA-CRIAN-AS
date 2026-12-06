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

  function robotSvg(opts) {
    const o = opts || {};
    const size = Number(o.size) || 170;
    const eyeColor = o.listening ? '#10B981' : (o.speaking ? '#FACC15' : '#00F0FF');
    return `
      <svg class="jk-mascot-svg" style="width:${size}px; height:${size}px;" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="jkBodyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#DCE8F8"/>
          </linearGradient>
        </defs>
        <line x1="110" y1="22" x2="110" y2="44" stroke="#0057B9" stroke-width="6" stroke-linecap="round"/>
        <circle cx="110" cy="18" r="10" fill="${eyeColor}" stroke="#0057B9" stroke-width="3"/>
        <rect x="34" y="72" width="16" height="44" rx="8" fill="#1D6FE0"/>
        <rect x="170" y="72" width="16" height="44" rx="8" fill="#1D6FE0"/>
        <rect x="46" y="44" width="128" height="94" rx="36" fill="url(#jkBodyGrad)" stroke="#0057B9" stroke-width="5"/>
        <rect x="60" y="60" width="100" height="62" rx="22" fill="#0A1628"/>
        <circle cx="88" cy="87" r="11" fill="${eyeColor}"/>
        <circle cx="84" cy="83" r="3.5" fill="#FFFFFF"/>
        <circle cx="132" cy="87" r="11" fill="${eyeColor}"/>
        <circle cx="128" cy="83" r="3.5" fill="#FFFFFF"/>
        <path d="M92 104 Q110 116 128 104" fill="none" stroke="${eyeColor}" stroke-width="5" stroke-linecap="round"/>
        <rect x="64" y="142" width="92" height="58" rx="26" fill="url(#jkBodyGrad)" stroke="#0057B9" stroke-width="5"/>
        <circle cx="110" cy="171" r="16" fill="#0A1628" stroke="#FEA619" stroke-width="4"/>
        <polygon points="110,161 119,177 101,177" fill="${eyeColor}"/>
        <rect x="36" y="150" width="18" height="36" rx="9" fill="#FFFFFF" stroke="#0057B9" stroke-width="4"/>
        <rect x="166" y="150" width="18" height="36" rx="9" fill="#FFFFFF" stroke="#0057B9" stroke-width="4"/>
      </svg>
    `;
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
    robotSvg,
  };
})(window);

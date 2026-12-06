/* ============================================================================
   ROTEADOR ISOLADO MOBILE (MobileRouter)
   Garante cleanup() da tela anterior, parada de Audio e zero vazamento no #stage
   ============================================================================ */

(function (global) {
  'use strict';

  const registry = {};
  let currentCleanup = null;
  let currentScreen = 'home';
  const activeAudios = new Set();
  const activeTimers = new Set();

  function trackAudio(audio) {
    if (!audio) return audio;
    activeAudios.add(audio);
    audio.addEventListener('ended', () => activeAudios.delete(audio), { once: true });
    return audio;
  }

  function stopAllAudio() {
    activeAudios.forEach((a) => {
      try {
        a.pause();
        a.currentTime = 0;
      } catch (_) {}
    });
    activeAudios.clear();
    try {
      if (global.AndroidOS && typeof global.AndroidOS.pararFala === 'function') {
        global.AndroidOS.pararFala();
      }
    } catch (_) {}
  }

  function setTimer(fn, ms) {
    const id = setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, ms);
    activeTimers.add(id);
    return id;
  }

  function clearAllTimers() {
    activeTimers.forEach((id) => clearTimeout(id));
    activeTimers.clear();
  }

  function speak(text) {
    try {
      if (global.AndroidOS && typeof global.AndroidOS.falar === 'function') {
        global.AndroidOS.falar(String(text || ''));
      }
    } catch (_) {}
  }

  function vibrate(ms) {
    try {
      if (global.AndroidOS && typeof global.AndroidOS.vibrar === 'function') {
        global.AndroidOS.vibrar(ms || 25);
      }
    } catch (_) {}
  }

  function robotSvg(size, listening) {
    const s = Number(size) || 150;
    const eye = listening ? '#10B981' : '#00F0FF';
    return `
      <svg width="${s}" height="${s}" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <line x1="110" y1="22" x2="110" y2="44" stroke="#0057B9" stroke-width="6" stroke-linecap="round"/>
        <circle cx="110" cy="18" r="10" fill="${eye}" stroke="#0057B9" stroke-width="3"/>
        <rect x="34" y="72" width="16" height="44" rx="8" fill="#1D6FE0"/>
        <rect x="170" y="72" width="16" height="44" rx="8" fill="#1D6FE0"/>
        <rect x="46" y="44" width="128" height="94" rx="36" fill="#FFFFFF" stroke="#0057B9" stroke-width="5"/>
        <rect x="60" y="60" width="100" height="62" rx="22" fill="#0A1628"/>
        <circle cx="88" cy="87" r="11" fill="${eye}"/>
        <circle cx="84" cy="83" r="3.5" fill="#FFFFFF"/>
        <circle cx="132" cy="87" r="11" fill="${eye}"/>
        <circle cx="128" cy="83" r="3.5" fill="#FFFFFF"/>
        <path d="M92 104 Q110 116 128 104" fill="none" stroke="${eye}" stroke-width="5" stroke-linecap="round"/>
        <rect x="64" y="142" width="92" height="58" rx="26" fill="#FFFFFF" stroke="#0057B9" stroke-width="5"/>
        <circle cx="110" cy="171" r="16" fill="#0A1628" stroke="#FEA619" stroke-width="4"/>
        <polygon points="110,161 119,177 101,177" fill="${eye}"/>
        <rect x="36" y="150" width="18" height="36" rx="9" fill="#FFFFFF" stroke="#0057B9" stroke-width="4"/>
        <rect x="166" y="150" width="18" height="36" rx="9" fill="#FFFFFF" stroke="#0057B9" stroke-width="4"/>
      </svg>
    `;
  }

  function register(name, renderFn) {
    registry[name] = renderFn;
  }

  function open(screenName) {
    const stage = document.getElementById('stage');
    const backBtn = document.getElementById('km-btn-back');
    if (!stage) return;

    if (typeof currentCleanup === 'function') {
      try { currentCleanup(); } catch (_) {}
      currentCleanup = null;
    }
    clearAllTimers();
    stopAllAudio();
    stage.innerHTML = '';

    const target = registry[screenName] ? screenName : 'home';
    currentScreen = target;
    if (backBtn) {
      backBtn.classList.toggle('is-hidden', target === 'home');
    }

    const cleanup = registry[target](stage);
    if (typeof cleanup === 'function') {
      currentCleanup = cleanup;
    }
  }

  async function syncCoins() {
    try {
      const r = await fetch('/api/fichas/status');
      if (r.ok) {
        const d = await r.json();
        const el = document.getElementById('km-coins-val');
        if (el && typeof d.saldo === 'number') el.textContent = String(d.saldo);
      }
    } catch (_) {}
  }

  function init() {
    const backBtn = document.getElementById('km-btn-back');
    const voiceBtn = document.getElementById('km-btn-voice');
    const parentsBtn = document.getElementById('km-btn-parents');
    const parentsLbl = document.getElementById('km-parents-lbl');

    if (backBtn) {
      backBtn.addEventListener('click', () => {
        vibrate(25);
        open('home');
      });
    }

    if (voiceBtn) {
      voiceBtn.addEventListener('click', () => {
        vibrate(25);
        open('falar');
      });
    }

    // Acesso aos Pais: segurar 3 segundos
    if (parentsBtn) {
      let holdTimer = null;
      const cancelHold = () => {
        if (holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
        parentsBtn.classList.remove('holding');
        if (parentsLbl) parentsLbl.textContent = 'Pais';
      };
      const startHold = () => {
        cancelHold();
        parentsBtn.classList.add('holding');
        if (parentsLbl) parentsLbl.textContent = '3s...';
        holdTimer = setTimeout(() => {
          vibrate(45);
          global.location.href = '/pais';
        }, 3000);
      };
      parentsBtn.addEventListener('pointerdown', startHold);
      parentsBtn.addEventListener('pointerup', cancelHold);
      parentsBtn.addEventListener('pointerleave', cancelHold);
      parentsBtn.addEventListener('pointercancel', cancelHold);
    }

    syncCoins();
    open('home');
  }

  global.MobileRouter = {
    register,
    open,
    init,
    trackAudio,
    stopAllAudio,
    setTimer,
    speak,
    vibrate,
    robotSvg,
    get current() { return currentScreen; },
  };
})(window);

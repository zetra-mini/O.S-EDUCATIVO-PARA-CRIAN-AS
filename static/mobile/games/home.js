/* ============================================================================
   TELA 01 — SALA DE BRINCAR (JARVIS KIDS OS MOBILE)
   Baseada em _design_referencia/sala_de_brincar_jarvis_kids_os/code.html
   Padrão RIBs (mount / unmount isolados) | 100% offline & determinístico
   ============================================================================ */

(function (global) {
  'use strict';

  const JarvisMobileScreens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  function vibrarLeve(ms) {
    try {
      if (global.AndroidOS && typeof global.AndroidOS.vibrar === 'function') {
        global.AndroidOS.vibrar(ms || 30);
      }
    } catch (_) {}
  }

  function falarCurto(texto) {
    try {
      if (global.AndroidOS && typeof global.AndroidOS.falar === 'function') {
        global.AndroidOS.falar(texto);
      }
    } catch (_) {}
  }

  function svgMascoteJarvis() {
    return `
      <svg class="jk-mascot-svg" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="jkBodyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#DCE8F8"/>
          </linearGradient>
        </defs>
        <!-- Antena -->
        <line x1="110" y1="22" x2="110" y2="44" stroke="#0057B9" stroke-width="6" stroke-linecap="round"/>
        <circle cx="110" cy="18" r="10" fill="#00E5FF" stroke="#0057B9" stroke-width="3"/>
        <!-- Fones laterais -->
        <rect x="34" y="72" width="16" height="44" rx="8" fill="#1D6FE0"/>
        <rect x="170" y="72" width="16" height="44" rx="8" fill="#1D6FE0"/>
        <!-- Cabeça -->
        <rect x="46" y="44" width="128" height="94" rx="36" fill="url(#jkBodyGrad)" stroke="#0057B9" stroke-width="5"/>
        <!-- Visor escuro -->
        <rect x="60" y="60" width="100" height="62" rx="22" fill="#0A1628"/>
        <!-- Olhos -->
        <circle cx="88" cy="87" r="11" fill="#00F0FF"/>
        <circle cx="84" cy="83" r="3.5" fill="#FFFFFF"/>
        <circle cx="132" cy="87" r="11" fill="#00F0FF"/>
        <circle cx="128" cy="83" r="3.5" fill="#FFFFFF"/>
        <!-- Sorriso -->
        <path d="M92 104 Q110 116 128 104" fill="none" stroke="#00F0FF" stroke-width="5" stroke-linecap="round"/>
        <!-- Corpo -->
        <rect x="64" y="142" width="92" height="58" rx="26" fill="url(#jkBodyGrad)" stroke="#0057B9" stroke-width="5"/>
        <!-- Reator Arc -->
        <circle cx="110" cy="171" r="16" fill="#0A1628" stroke="#FEA619" stroke-width="4"/>
        <polygon points="110,161 119,177 101,177" fill="#00F0FF"/>
        <!-- Bracinhos -->
        <rect x="36" y="150" width="18" height="36" rx="9" fill="#FFFFFF" stroke="#0057B9" stroke-width="4"/>
        <rect x="166" y="150" width="18" height="36" rx="9" fill="#FFFFFF" stroke="#0057B9" stroke-width="4"/>
      </svg>
    `;
  }

  JarvisMobileScreens.home = {
    id: 'home',
    _moodTimer: null,

    async mount(container, ctx) {
      const api = ctx || {};
      const state = { coins: 20, temp: '24°', listening: false };

      container.innerHTML = `
        <div class="jk-shell">
          <header class="jk-topbar">
            <div class="jk-topbar-pills">
              <span class="jk-pill jk-pill-sun" role="status" aria-label="Moedas">
                <span aria-hidden="true">⭐</span>
                <span id="jk-coins-val">${state.coins}</span>
              </span>
              <span class="jk-pill jk-pill-sky">
                <span aria-hidden="true">⛅</span>
                <span id="jk-weather-val">${state.temp}</span>
              </span>
              <button type="button" id="jk-btn-missions" class="jk-pill jk-pill-mint">
                <span aria-hidden="true">📋</span>
                <span>Missões</span>
              </button>
            </div>
            <button type="button" id="jk-btn-parents" class="jk-icon-btn" aria-label="Painel dos Pais">⚙️</button>
          </header>

          <main class="jk-main">
            <div class="jk-hero-row">
              <h1 class="jk-brand-title">Jarvis</h1>
              <button type="button" id="jk-btn-note" class="jk-btn-3d jk-btn-berry">
                <span aria-hidden="true">💌</span>
                <span>Recado</span>
              </button>
            </div>

            <section class="jk-stage-wrap" aria-label="Sala do Jarvis">
              <button type="button" id="jk-mascot-btn" class="jk-stage-card">
                <div class="jk-stage-canvas">
                  ${global.JarvisMobileCore && typeof global.JarvisMobileCore.robotSvg === 'function' ? global.JarvisMobileCore.robotSvg({ size: 175 }) : svgMascoteJarvis()}
                </div>
                <div class="jk-stage-mood">
                  <span aria-hidden="true">❤️</span>
                  <span id="jk-mood-label">Carinho</span>
                </div>
              </button>
            </section>

            <nav class="jk-bottom-nav" aria-label="Menu principal">
              <button type="button" id="jk-nav-games" class="jk-btn-3d jk-btn-grape jk-nav-card">
                <span class="jk-nav-icon" aria-hidden="true">🎮</span>
                <span class="jk-nav-label">Jogos</span>
              </button>
              <button type="button" id="jk-nav-voice" class="jk-btn-3d jk-btn-primary jk-nav-card">
                <span id="jk-voice-icon" class="jk-nav-icon" aria-hidden="true">🎤</span>
                <span id="jk-voice-label" class="jk-nav-label">Falar</span>
              </button>
              <button type="button" id="jk-nav-store" class="jk-btn-3d jk-btn-sun jk-nav-card">
                <span class="jk-nav-icon" aria-hidden="true">🏪</span>
                <span class="jk-nav-label">Loja</span>
              </button>
            </nav>
          </main>
        </div>
      `;

      // Carregar dados reais em segundo plano (offline-first)
      try {
        const res = await fetch('/api/state');
        if (res.ok) {
          const data = await res.json();
          const coinsEl = container.querySelector('#jk-coins-val');
          if (coinsEl && data.pote && typeof data.pote.saldo === 'number') {
            coinsEl.textContent = String(data.pote.saldo);
          }
          const weatherEl = container.querySelector('#jk-weather-val');
          if (weatherEl && data.clima && data.clima.temp_c !== undefined) {
            weatherEl.textContent = `${Math.round(data.clima.temp_c)}°`;
          }
        }
        const resMsg = await fetch('/api/mensagens/novas');
        if (resMsg.ok) {
          const msg = await resMsg.json();
          const noteBtn = container.querySelector('#jk-btn-note');
          if (noteBtn) {
            if (msg && msg.id) {
              noteBtn.innerHTML = '<span aria-hidden="true">💌</span><span>Novo Recado!</span>';
            } else {
              noteBtn.style.opacity = '0.82';
            }
          }
        }
      } catch (_) {}

      const mascotBtn = container.querySelector('#jk-mascot-btn');
      const moodLabel = container.querySelector('#jk-mood-label');
      if (mascotBtn && moodLabel) {
        mascotBtn.addEventListener('click', async () => {
          vibrarLeve(35);
          moodLabel.textContent = 'Feliz!';
          falarCurto('Oi campeão! Que bom brincar com você!');
          try {
            await fetch('/api/pet/interagir', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ acao: 'carinho' }),
            });
          } catch (_) {}
          clearTimeout(this._moodTimer);
          this._moodTimer = setTimeout(() => {
            moodLabel.textContent = 'Carinho';
          }, 1400);
        });
      }

      const voiceBtn = container.querySelector('#jk-nav-voice');
      const voiceIcon = container.querySelector('#jk-voice-icon');
      const voiceLabel = container.querySelector('#jk-voice-label');
      if (voiceBtn && voiceIcon && voiceLabel) {
        voiceBtn.addEventListener('click', () => {
          vibrarLeve(30);
          if (typeof api.onOpenVoice === 'function') {
            api.onOpenVoice();
            return;
          }
          state.listening = !state.listening;
          voiceIcon.textContent = state.listening ? '〰️' : '🎤';
          voiceLabel.textContent = state.listening ? 'Ouvindo' : 'Falar';
          voiceBtn.classList.toggle('jk-btn-listening', state.listening);
          voiceBtn.classList.toggle('jk-btn-primary', !state.listening);
          if (state.listening && global.AndroidOS && typeof global.AndroidOS.ouvir === 'function') {
            try { global.AndroidOS.ouvir(); } catch (_) {}
          }
        });
      }

      const mapClick = (sel, cb, fallbackUrl) => {
        const el = container.querySelector(sel);
        if (!el) return;
        el.addEventListener('click', () => {
          vibrarLeve(25);
          if (typeof cb === 'function') cb();
          else if (fallbackUrl) global.location.href = fallbackUrl;
        });
      };

      mapClick('#jk-btn-parents', api.onOpenParents, '/admin');
      mapClick('#jk-btn-missions', api.onOpenMissions, '/?open=missoes');
      mapClick('#jk-btn-note', api.onOpenNotes, '/?open=recados');
      mapClick('#jk-nav-games', api.onOpenGames, '/?open=jogos');
      mapClick('#jk-nav-store', api.onOpenStore, '/?open=loja');
    },

    unmount() {
      clearTimeout(this._moodTimer);
      this._moodTimer = null;
    },
  };
})(window);

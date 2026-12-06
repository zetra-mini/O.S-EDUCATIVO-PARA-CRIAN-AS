/* ============================================================================
   JARVIS KIDS OS — LOTE MUNDO, ROTINA & DESCOBERTAS (12 TELAS MOBILE)
   Público: criança de 4 anos (não leitora) | Alvos >= 72px | 100% offline-first
   Telas: dinossauros, animais, biblioteca, pet, desenhos, rotinas,
          higiene, alimentacao, emocoes, idiomas, recados, engenharia
   ============================================================================ */

(function (global) {
  'use strict';

  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  /* --------------------------------------------------------------------------
     HELPERS COMPARTILHADOS (TIMERS, ÁUDIO WEB AUDIO E ESTILOS AUXILIARES)
     -------------------------------------------------------------------------- */

  function createTimerBag() {
    const timeouts = new Set();
    const intervals = new Set();
    return {
      setTimeout(fn, ms) {
        const id = global.setTimeout(() => {
          timeouts.delete(id);
          fn();
        }, ms);
        timeouts.add(id);
        return id;
      },
      setInterval(fn, ms) {
        const id = global.setInterval(fn, ms);
        intervals.add(id);
        return id;
      },
      clear(id) {
        global.clearTimeout(id);
        global.clearInterval(id);
        timeouts.delete(id);
        intervals.delete(id);
      },
      clearAll() {
        timeouts.forEach((id) => global.clearTimeout(id));
        intervals.forEach((id) => global.clearInterval(id));
        timeouts.clear();
        intervals.clear();
      },
    };
  }

  let sharedAudioCtx = null;
  function getAudioCtx() {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
      return sharedAudioCtx;
    } catch (_) {
      return null;
    }
  }

  function playNotes(notes) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      let t = ctx.currentTime;
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type || 'sine';
        osc.frequency.setValueAtTime(n.freq || 440, t);
        if (n.freqEnd) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, n.freqEnd), t + (n.dur || 0.2));
        }
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(n.vol || 0.16, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + (n.dur || 0.2));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + (n.dur || 0.22));
        t += n.step !== undefined ? n.step : (n.dur || 0.18);
      });
    } catch (_) {}
  }

  function ensureAuxStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('jk-lote-mundo-css')) return;
    const style = document.createElement('style');
    style.id = 'jk-lote-mundo-css';
    style.textContent = `
      .jk-bar-track {
        width: 100%;
        height: 18px;
        background: var(--jk-surface-low);
        border: 2px solid var(--jk-outline-variant);
        border-radius: 9999px;
        overflow: hidden;
      }
      .jk-bar-fill {
        height: 100%;
        border-radius: 9999px;
        transition: width 0.35s ease;
      }
      .jk-dino-stage {
        background: linear-gradient(160deg, #DCFCE7 0%, #E3EEFF 100%);
        border: 3px solid var(--jk-tertiary);
        border-bottom-width: 6px;
        border-radius: var(--jk-radius-xl);
        padding: 18px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        text-align: center;
      }
      .jk-dot-row {
        display: flex;
        justify-content: center;
        gap: 10px;
      }
      .jk-dot {
        width: 14px;
        height: 14px;
        border-radius: 9999px;
        background: var(--jk-outline-variant);
        border: none;
        padding: 0;
        cursor: pointer;
      }
      .jk-dot.active {
        width: 30px;
        background: var(--jk-primary);
      }
      .jk-done-tile {
        background: var(--jk-mint-container) !important;
        border-color: var(--jk-tertiary) !important;
        color: var(--jk-on-mint-container) !important;
      }
      .jk-breath-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 14px;
        gap: 12px;
      }
      .jk-breath-circle {
        width: 120px;
        height: 120px;
        border-radius: 9999px;
        background: radial-gradient(circle, #FFF3D6 0%, #A7F3D0 55%, #34D399 100%);
        border: 4px solid var(--jk-tertiary);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 3rem;
        box-shadow: 0 8px 24px rgba(0, 131, 90, 0.25);
        transition: transform 4s ease-in-out;
      }
      .jk-breath-circle.inhale {
        transform: scale(1.42);
      }
      .jk-breath-circle.exhale {
        transform: scale(0.88);
      }
      .jk-plate-ring {
        width: 196px;
        height: 196px;
        margin: 0 auto;
        border-radius: 9999px;
        background: #FFFFFF;
        border: 10px solid #E3EEFF;
        box-shadow: inset 0 4px 12px rgba(0, 59, 130, 0.12), 0 6px 14px rgba(0, 0, 0, 0.08);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        align-content: center;
        gap: 6px;
        padding: 16px;
      }
      .jk-robot-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
        background: #0A1628;
        padding: 12px;
        border-radius: var(--jk-radius-lg);
        border: 3px solid var(--jk-primary);
      }
      .jk-robot-cell {
        aspect-ratio: 1 / 1;
        border-radius: 14px;
        background: #132542;
        border: 2px solid #1E3A66;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2rem;
        transition: transform 0.2s ease, background 0.2s ease;
      }
      .jk-robot-cell.lit {
        background: #FEA619;
        border-color: #FFF3D6;
        box-shadow: 0 0 16px rgba(254, 166, 25, 0.85);
      }
      .jk-seq-tray {
        min-height: 62px;
        padding: 10px;
        border-radius: var(--jk-radius-md);
        background: var(--jk-surface-low);
        border: 2px dashed var(--jk-outline-variant);
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }
      .jk-seq-chip {
        padding: 6px 12px;
        border-radius: 9999px;
        background: var(--jk-sky-container);
        border: 2px solid var(--jk-primary);
        font-weight: 900;
        font-size: 0.95rem;
      }
      .jk-seq-chip.running {
        background: var(--jk-sun-container);
        border-color: var(--jk-secondary-container);
        transform: scale(1.08);
      }
    `;
    document.head.appendChild(style);
  }

  /* ==========================================================================
     1. DINOSSAUROS (Carrossel com SVG, Rugir e Curiosidade)
     ========================================================================== */
  const DINOSSAUROS = [
    {
      id: 'trex',
      nome: 'T-Rex',
      emoji: '🦖',
      cor: '#10B981',
      acento: '#065F46',
      rugido: 'ROOOAAAR! Eu sou o Tiranossauro Rex!',
      curiosidade: 'O T-Rex tinha dentes enormes do tamanho de bananas e adorava correr bem rápido!',
      svg: `
        <svg viewBox="0 0 180 150" width="150" height="125" aria-hidden="true">
          <ellipse cx="90" cy="136" rx="56" ry="9" fill="rgba(0,0,0,0.08)"/>
          <path d="M34 95 Q16 86 20 105 Q32 115 56 108 Z" fill="#059669"/>
          <ellipse cx="78" cy="92" rx="34" ry="26" fill="#10B981" stroke="#065F46" stroke-width="4"/>
          <rect x="64" y="108" width="14" height="26" rx="7" fill="#059669" stroke="#065F46" stroke-width="3"/>
          <rect x="86" y="108" width="14" height="26" rx="7" fill="#10B981" stroke="#065F46" stroke-width="3"/>
          <path d="M90 66 Q96 34 128 36 Q154 38 154 58 Q154 70 130 70 L114 70 L114 78 Q138 78 144 86 Q120 94 94 84 Z" fill="#10B981" stroke="#065F46" stroke-width="4"/>
          <polygon points="122,70 126,77 130,70" fill="#FFF"/>
          <polygon points="133,70 137,77 141,70" fill="#FFF"/>
          <circle cx="122" cy="50" r="6" fill="#FFF"/>
          <circle cx="124" cy="50" r="3" fill="#111"/>
          <path d="M104 88 L116 94" stroke="#065F46" stroke-width="5" stroke-linecap="round"/>
        </svg>`,
    },
    {
      id: 'triceratops',
      nome: 'Tricerátops',
      emoji: '🦕',
      cor: '#F59E0B',
      acento: '#92400E',
      rugido: 'MUUU-GRRR! Três chifres para proteger os amigos!',
      curiosidade: 'O Tricerátops tinha três chifres brilhantes e um escudo gigante na cabeça, mas só comia plantinhas!',
      svg: `
        <svg viewBox="0 0 180 150" width="150" height="125" aria-hidden="true">
          <ellipse cx="90" cy="136" rx="58" ry="9" fill="rgba(0,0,0,0.08)"/>
          <ellipse cx="74" cy="92" rx="38" ry="26" fill="#F59E0B" stroke="#92400E" stroke-width="4"/>
          <rect x="46" y="108" width="14" height="26" rx="7" fill="#D97706" stroke="#92400E" stroke-width="3"/>
          <rect x="82" y="108" width="14" height="26" rx="7" fill="#F59E0B" stroke="#92400E" stroke-width="3"/>
          <path d="M98 42 Q122 36 126 68 Q126 92 98 92 Z" fill="#FBBF24" stroke="#92400E" stroke-width="4"/>
          <ellipse cx="126" cy="78" rx="24" ry="18" fill="#F59E0B" stroke="#92400E" stroke-width="4"/>
          <polygon points="132,62 158,44 142,68" fill="#FFFBEB" stroke="#92400E" stroke-width="3"/>
          <polygon points="144,72 162,64 148,80" fill="#FFFBEB" stroke="#92400E" stroke-width="3"/>
          <circle cx="124" cy="72" r="5" fill="#FFF"/>
          <circle cx="126" cy="72" r="2.5" fill="#111"/>
        </svg>`,
    },
    {
      id: 'braquiossauro',
      nome: 'Braquiossauro',
      emoji: '🦒',
      cor: '#3B82F6',
      acento: '#1E3A8A',
      rugido: 'HUUUMMM! Alcanço as folhas lá no alto da árvore!',
      curiosidade: 'O Braquiossauro tinha um pescoço bem comprido, igual ao de uma girafa gigante, para comer folhas no topo das árvores!',
      svg: `
        <svg viewBox="0 0 180 150" width="150" height="125" aria-hidden="true">
          <ellipse cx="88" cy="138" rx="56" ry="8" fill="rgba(0,0,0,0.08)"/>
          <path d="M24 104 Q14 96 28 112 L52 110 Z" fill="#2563EB"/>
          <ellipse cx="74" cy="100" rx="34" ry="22" fill="#60A5FA" stroke="#1E3A8A" stroke-width="4"/>
          <rect x="52" y="114" width="13" height="22" rx="6" fill="#3B82F6" stroke="#1E3A8A" stroke-width="3"/>
          <rect x="84" y="114" width="13" height="22" rx="6" fill="#60A5FA" stroke="#1E3A8A" stroke-width="3"/>
          <path d="M94 94 Q108 56 116 28 Q128 20 144 26 Q148 38 134 42 Q122 68 112 102 Z" fill="#60A5FA" stroke="#1E3A8A" stroke-width="4"/>
          <circle cx="132" cy="30" r="4.5" fill="#FFF"/>
          <circle cx="133" cy="30" r="2.2" fill="#111"/>
        </svg>`,
    },
    {
      id: 'estegossauro',
      nome: 'Estegossauro',
      emoji: '🐊',
      cor: '#8B5CF6',
      acento: '#4C1D95',
      rugido: 'TUMP-GRRR! Olha minhas placas nas costas!',
      curiosidade: 'O Estegossauro tinha placas bonitas nas costas que ajudavam a esquentar ou refrescar o corpinho dele no sol!',
      svg: `
        <svg viewBox="0 0 180 150" width="150" height="125" aria-hidden="true">
          <ellipse cx="90" cy="136" rx="58" ry="8" fill="rgba(0,0,0,0.08)"/>
          <polygon points="56,64 68,40 80,62" fill="#F472B6" stroke="#4C1D95" stroke-width="3"/>
          <polygon points="78,60 92,34 104,60" fill="#FB923C" stroke="#4C1D95" stroke-width="3"/>
          <polygon points="100,64 114,42 124,68" fill="#F472B6" stroke="#4C1D95" stroke-width="3"/>
          <ellipse cx="88" cy="92" rx="40" ry="25" fill="#A78BFA" stroke="#4C1D95" stroke-width="4"/>
          <ellipse cx="134" cy="94" rx="18" ry="13" fill="#A78BFA" stroke="#4C1D95" stroke-width="4"/>
          <circle cx="138" cy="91" r="4" fill="#FFF"/>
          <circle cx="139" cy="91" r="2" fill="#111"/>
          <rect x="62" y="110" width="13" height="24" rx="6" fill="#8B5CF6" stroke="#4C1D95" stroke-width="3"/>
          <rect x="98" y="110" width="13" height="24" rx="6" fill="#A78BFA" stroke="#4C1D95" stroke-width="3"/>
        </svg>`,
    },
    {
      id: 'pterodactilo',
      nome: 'Pterodáctilo',
      emoji: '🦅',
      cor: '#EC4899',
      acento: '#831843',
      rugido: 'SKRIII! Estou voando bem alto nas nuvens!',
      curiosidade: 'O Pterodáctilo abria suas asas gigantes para planar pelos céus como uma pipa colorida!',
      svg: `
        <svg viewBox="0 0 180 150" width="150" height="125" aria-hidden="true">
          <path d="M18 66 Q58 28 90 70 Q122 28 162 66 Q126 88 90 88 Q54 88 18 66 Z" fill="#F472B6" stroke="#831843" stroke-width="4"/>
          <ellipse cx="90" cy="84" rx="18" ry="24" fill="#EC4899" stroke="#831843" stroke-width="4"/>
          <polygon points="90,54 114,40 100,64" fill="#FBCFE8" stroke="#831843" stroke-width="3"/>
          <polygon points="88,68 126,76 88,82" fill="#FBBF24" stroke="#831843" stroke-width="3"/>
          <circle cx="94" cy="66" r="4.5" fill="#FFF"/>
          <circle cx="95" cy="66" r="2.2" fill="#111"/>
        </svg>`,
    },
    {
      id: 'anquilossauro',
      nome: 'Anquilossauro',
      emoji: '🛡️',
      cor: '#14B8A6',
      acento: '#115E59',
      rugido: 'BUM-BUM! Minha cauda é um martelo gigante!',
      curiosidade: 'O Anquilossauro tinha uma armadura bem dura nas costas e um martelo na ponta da cauda para se proteger!',
      svg: '',
    },
    {
      id: 'carnotauro',
      nome: 'Carnotauro',
      emoji: '🦖',
      cor: '#EF4444',
      acento: '#991B1B',
      rugido: 'ROAAAR! Eu corro muito rápido!',
      curiosidade: 'O Carnotauro tinha dois chifrinhos em cima dos olhos e era um dos dinossauros mais velozes!',
      svg: '',
    },
    {
      id: 'espinossauro',
      nome: 'Espinossauro',
      emoji: '🐊',
      cor: '#0EA5E9',
      acento: '#075985',
      rugido: 'SPLASH-GRRR! Adoro nadar e pescar peixes!',
      curiosidade: 'O Espinossauro tinha uma vela enorme nas costas e adorava nadar nos rios para pegar peixinhos!',
      svg: '',
    },
  ];

  Screens.dinossauros = {
    id: 'dinossauros',
    _timers: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let idx = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Dinossauros',
        badge: '🦖 1/5',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-dino-card" class="jk-dino-stage"></div>
          <div id="jk-dino-dots" class="jk-dot-row"></div>
          <div class="jk-grid-2">
            <button type="button" id="jk-dino-prev" class="jk-btn-3d jk-btn-sun">⬅️ Anterior</button>
            <button type="button" id="jk-dino-next" class="jk-btn-3d jk-btn-sun">Próximo ➡️</button>
          </div>
          <div class="jk-grid-2">
            <button type="button" id="jk-dino-roar" class="jk-btn-3d jk-btn-berry">🦖 Rugir!</button>
            <button type="button" id="jk-dino-talk" class="jk-btn-3d jk-btn-primary">🔊 Falar</button>
          </div>
        `,
      });

      const cardEl = body.querySelector('#jk-dino-card');
      const dotsEl = body.querySelector('#jk-dino-dots');
      const badgeEl = container.querySelector('.jk-topbar .jk-pill-sun');

      const render = () => {
        const d = DINOSSAUROS[idx];
        const imgMap = {
          trex: '/static/images/dinossauros/trex.webp',
          triceratops: '/static/images/dinossauros/triceratops.webp',
          braquiossauro: '/static/images/dinossauros/apatosaurus.webp',
          estegossauro: '/static/images/dinossauros/stegosaurus.webp',
          pterodactilo: '/static/images/dinossauros/pteranodon.webp',
          anquilossauro: '/static/images/dinossauros/ankylosaurus.webp',
          carnotauro: '/static/images/dinossauros/carnotaurus.webp',
          espinossauro: '/static/images/dinossauros/spinosaurus.webp',
        };
        const imgSrc = imgMap[d.id] || '';
        if (badgeEl) badgeEl.textContent = `${d.emoji} ${idx + 1}/${DINOSSAUROS.length}`;
        cardEl.innerHTML = `
          <div style="width:150px; height:130px; display:flex; align-items:center; justify-content:center;">
            ${imgSrc ? `<img src="${imgSrc}" alt="${Core.esc(d.nome)}" style="max-width:140px; max-height:125px; object-fit:contain; border-radius:16px;" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" /><div style="display:none;">${d.svg}</div>` : `<div>${d.svg}</div>`}
          </div>
          <div style="font-size:1.7rem; font-weight:900; color:${d.acento};">${Core.esc(d.nome)}</div>
          <div style="font-size:1rem; font-weight:700; color:var(--jk-on-surface); line-height:1.35;">${Core.esc(d.curiosidade)}</div>
        `;
        dotsEl.innerHTML = DINOSSAUROS.map((_, i) => `
          <button type="button" class="jk-dot ${i === idx ? 'active' : ''}" data-dot="${i}" aria-label="Dinossauro ${i + 1}"></button>
        `).join('');
      };

      const roar = () => {
        const d = DINOSSAUROS[idx];
        Core.vibrate(45);
        playNotes([
          { freq: 140, freqEnd: 75, dur: 0.35, type: 'sawtooth', vol: 0.18 },
          { freq: 110, freqEnd: 55, dur: 0.35, type: 'sawtooth', vol: 0.14 },
        ]);
        Core.speak(d.rugido);
        Core.toast(`${d.emoji} ${d.rugido}`);
      };

      const speakCuriosity = () => {
        const d = DINOSSAUROS[idx];
        Core.vibrate(25);
        Core.speak(`${d.nome}! ${d.curiosidade}`);
      };

      body.querySelector('#jk-dino-prev').addEventListener('click', () => {
        Core.vibrate(20);
        idx = (idx - 1 + DINOSSAUROS.length) % DINOSSAUROS.length;
        render();
        Core.speak(DINOSSAUROS[idx].nome);
      });
      body.querySelector('#jk-dino-next').addEventListener('click', () => {
        Core.vibrate(20);
        idx = (idx + 1) % DINOSSAUROS.length;
        render();
        Core.speak(DINOSSAUROS[idx].nome);
      });
      body.querySelector('#jk-dino-roar').addEventListener('click', roar);
      body.querySelector('#jk-dino-talk').addEventListener('click', speakCuriosity);
      cardEl.addEventListener('click', roar);
      dotsEl.addEventListener('click', (ev) => {
        const dot = ev.target.closest('[data-dot]');
        if (!dot) return;
        Core.vibrate(20);
        idx = Number(dot.getAttribute('data-dot')) || 0;
        render();
      });

      render();
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     2. ANIMAIS (18 sons reais em /static/sounds/animais/*.mp3 + Modo Adivinhar)
     ========================================================================== */
  const ANIMAIS = [
    { id: 'leao', nome: 'Leão', emoji: '🦁', som: 'Roooaaar!', curiosidade: 'O leão é o rei da selva e tem uma juba bem fofinha!', audio: '/static/sounds/animais/leao.mp3', notes: [{ freq: 160, freqEnd: 80, dur: 0.38, type: 'sawtooth' }] },
    { id: 'cachorro', nome: 'Cachorro', emoji: '🐶', som: 'Au au au!', curiosidade: 'O cachorro balança o rabinho quando fica feliz em ver você!', audio: '/static/sounds/animais/cachorro.mp3', notes: [{ freq: 340, freqEnd: 240, dur: 0.12, type: 'triangle', step: 0.16 }, { freq: 380, freqEnd: 260, dur: 0.14, type: 'triangle' }] },
    { id: 'gato', nome: 'Gato', emoji: '🐱', som: 'Miaaau!', curiosidade: 'O gatinho ronrona baixinho quando ganha carinho!', audio: '/static/sounds/animais/gato.mp3', notes: [{ freq: 520, freqEnd: 740, dur: 0.22, type: 'sine', step: 0.22 }, { freq: 740, freqEnd: 460, dur: 0.25, type: 'sine' }] },
    { id: 'vaca', nome: 'Vaca', emoji: '🐮', som: 'Muuuu!', curiosidade: 'A vaca adora pastar na fazenda e nos dá leite gostoso!', audio: '/static/sounds/animais/vaca.mp3', notes: [{ freq: 150, freqEnd: 130, dur: 0.48, type: 'sawtooth', vol: 0.12 }] },
    { id: 'elefante', nome: 'Elefante', emoji: '🐘', som: 'Pruuu!', curiosidade: 'O elefante usa a tromba como chuveiro para tomar banho!', audio: '/static/sounds/animais/elefante.mp3', notes: [{ freq: 290, freqEnd: 560, dur: 0.3, type: 'sawtooth', step: 0.28 }, { freq: 520, freqEnd: 240, dur: 0.28, type: 'sawtooth' }] },
    { id: 'mico', nome: 'Mico', emoji: '🐵', som: 'U-u-á-á!', curiosidade: 'O macaquinho adora pular nos galhos e comer banana docinha!', audio: '/static/sounds/animais/mico.mp3', notes: [{ freq: 480, dur: 0.1, step: 0.12 }, { freq: 620, dur: 0.1, step: 0.12 }, { freq: 760, dur: 0.14 }] },
    { id: 'pato', nome: 'Pato', emoji: '🦆', som: 'Quá quá!', curiosidade: 'O patinho nada feliz na lagoa com seus pés de nadadeira!', audio: '/static/sounds/animais/pato.mp3', notes: [{ freq: 390, freqEnd: 310, dur: 0.12, type: 'square', vol: 0.1, step: 0.15 }, { freq: 390, freqEnd: 310, dur: 0.12, type: 'square', vol: 0.1 }] },
    { id: 'sapo', nome: 'Sapo', emoji: '🐸', som: 'Croac croac!', curiosidade: 'O sapo dá pulos gigantes até a folha da lagoa!', audio: '/static/sounds/animais/sapo.mp3', notes: [{ freq: 210, freqEnd: 320, dur: 0.14, type: 'triangle', step: 0.18 }, { freq: 210, freqEnd: 350, dur: 0.14, type: 'triangle' }] },
    { id: 'cavalo', nome: 'Cavalo', emoji: '🐴', som: 'Iiirrr!', curiosidade: 'O cavalo galopa bem rápido pelo campo verde!', audio: '/static/sounds/animais/cavalo.mp3', notes: [{ freq: 420, freqEnd: 620, dur: 0.2, type: 'triangle' }] },
    { id: 'coruja', nome: 'Coruja', emoji: '🦉', som: 'Pruu pruu!', curiosidade: 'A coruja enxerga muito bem à noite com seus olhos redondos!', audio: '/static/sounds/animais/coruja.mp3', notes: [{ freq: 320, dur: 0.18, step: 0.22 }, { freq: 260, dur: 0.25 }] },
    { id: 'arara', nome: 'Arara', emoji: '🦜', som: 'Ará ará!', curiosidade: 'A arara tem penas coloridas e voa pelas florestas do Brasil!', audio: '/static/sounds/animais/arara.mp3', notes: [{ freq: 680, freqEnd: 520, dur: 0.18 }] },
    { id: 'baleia', nome: 'Baleia', emoji: '🐋', som: 'Uuuoooh!', curiosidade: 'A baleia canta debaixo do mar e solta água lá em cima!', audio: '/static/sounds/animais/baleia.mp3', notes: [{ freq: 140, freqEnd: 190, dur: 0.45 }] },
    { id: 'golfinho', nome: 'Golfinho', emoji: '🐬', som: 'Cri-cri!', curiosidade: 'O golfinho adora dar saltos alegres nas ondas do oceano!', audio: '/static/sounds/animais/golfinho.mp3', notes: [{ freq: 720, freqEnd: 920, dur: 0.16 }] },
    { id: 'jacare', nome: 'Jacaré', emoji: '🐊', som: 'Chomp!', curiosidade: 'O jacaré descansa na beira do rio tomando sol!', audio: '/static/sounds/animais/jacare.mp3', notes: [{ freq: 120, freqEnd: 80, dur: 0.25 }] },
    { id: 'onca', nome: 'Onça', emoji: '🐆', som: 'Grrrr!', curiosidade: 'A onça pintada tem manchinhas lindas e corre pela mata!', audio: '/static/sounds/animais/onca.mp3', notes: [{ freq: 180, freqEnd: 95, dur: 0.3 }] },
    { id: 'passaro', nome: 'Passarinho', emoji: '🐦', som: 'Piu piu!', curiosidade: 'O passarinho canta alegre todas as manhãs na janela!', audio: '/static/sounds/animais/passaro.mp3', notes: [{ freq: 880, dur: 0.1, step: 0.14 }, { freq: 980, dur: 0.12 }] },
    { id: 'pinguim', nome: 'Pinguim', emoji: '🐧', som: 'Quack-quack!', curiosidade: 'O pinguim escorrega de barriga no gelo e nada super rápido!', audio: '/static/sounds/animais/pinguim.mp3', notes: [{ freq: 380, dur: 0.15 }] },
    { id: 'urso', nome: 'Urso', emoji: '🐻', som: 'Grrr-hm!', curiosidade: 'O urso é grandão, fofinho e adora comer mel docinho!', audio: '/static/sounds/animais/urso.mp3', notes: [{ freq: 130, freqEnd: 90, dur: 0.35 }] },
  ];

  Screens.animais = {
    id: 'animais',
    _timers: null,
    _audioEl: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let modo = 'explorar';
      let quizAlvo = ANIMAIS[0];
      let quizPontos = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Animais',
        badge: '🐾 18 Sons',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-tabs">
            <button type="button" id="jk-ani-tab-exp" class="jk-tab-btn active">🔊 Explorar</button>
            <button type="button" id="jk-ani-tab-quiz" class="jk-tab-btn">🎯 Adivinhar</button>
          </div>
          <div id="jk-animal-banner" class="jk-card" style="background:var(--jk-sun-container); border-color:var(--jk-secondary-container);">
            <div style="font-size:1.2rem; font-weight:900;">Toque em um bichinho para ouvir! 🔊</div>
          </div>
          <div id="jk-animais-grid" class="jk-grid-2"></div>
        `,
      });

      const banner = body.querySelector('#jk-animal-banner');
      const grid = body.querySelector('#jk-animais-grid');
      const tabExp = body.querySelector('#jk-ani-tab-exp');
      const tabQuiz = body.querySelector('#jk-ani-tab-quiz');

      const playTagIfAvailable = (url, fallbackNotes) => {
        try {
          if (typeof global.Audio === 'function' && url) {
            if (this._audioEl) {
              this._audioEl.pause();
            }
            const audio = new global.Audio(url);
            audio.volume = 0.75;
            this._audioEl = audio;
            const p = audio.play();
            if (p && typeof p.catch === 'function') {
              p.catch(() => playNotes(fallbackNotes));
            }
            return;
          }
        } catch (_) {}
        playNotes(fallbackNotes);
      };

      const sortearQuiz = () => {
        quizAlvo = ANIMAIS[Math.floor(Math.random() * ANIMAIS.length)];
        const opcoes = [quizAlvo];
        while (opcoes.length < 4) {
          const cand = ANIMAIS[Math.floor(Math.random() * ANIMAIS.length)];
          if (!opcoes.some((o) => o.id === cand.id)) opcoes.push(cand);
        }
        opcoes.sort(() => Math.random() - 0.5);
        banner.innerHTML = `
          <div style="font-size:1.2rem; font-weight:900;">🎯 Qual animal faz esse som? (⭐ ${quizPontos})</div>
          <button type="button" id="jk-ani-replay" class="jk-btn-3d jk-btn-primary" style="min-height:56px; margin-top:6px;">🔊 Ouvir Som de Novo</button>
        `;
        body.querySelector('#jk-ani-replay').addEventListener('click', () => {
          playTagIfAvailable(quizAlvo.audio, quizAlvo.notes);
        });
        grid.innerHTML = opcoes.map((a) => `
          <button type="button" class="jk-tile-btn" data-quiz="${a.id}">
            <span class="jk-tile-icon">${a.emoji}</span>
            <span>${Core.esc(a.nome)}</span>
          </button>
        `).join('');
        playTagIfAvailable(quizAlvo.audio, quizAlvo.notes);
      };

      const renderExplorar = () => {
        banner.innerHTML = '<div style="font-size:1.2rem; font-weight:900;">Toque em um bichinho para ouvir! 🔊</div>';
        grid.innerHTML = ANIMAIS.map((a) => `
          <button type="button" class="jk-tile-btn" data-animal="${a.id}">
            <span class="jk-tile-icon">${a.emoji}</span>
            <span>${Core.esc(a.nome)}</span>
          </button>
        `).join('');
      };

      tabExp.addEventListener('click', () => {
        Core.vibrate(20);
        modo = 'explorar';
        tabExp.classList.add('active');
        tabQuiz.classList.remove('active');
        renderExplorar();
      });

      tabQuiz.addEventListener('click', () => {
        Core.vibrate(20);
        modo = 'quiz';
        tabQuiz.classList.add('active');
        tabExp.classList.remove('active');
        sortearQuiz();
      });

      grid.addEventListener('click', (ev) => {
        const btn = ev.target.closest('button');
        if (!btn) return;
        if (modo === 'quiz' && btn.dataset.quiz) {
          Core.vibrate(30);
          if (btn.dataset.quiz === quizAlvo.id) {
            quizPontos += 1;
            Core.toast(`🎉 Isso mesmo! É o ${quizAlvo.nome}!`);
            Core.speak(`Parabéns! É o ${quizAlvo.nome}!`);
            Core.apiPost('/api/fichas/ganhar', { quantidade: 1, motivo: 'quiz_animais' });
            this._timers.setTimeout(() => sortearQuiz(), 1100);
          } else {
            Core.toast('Ops! Ouça o som e tente outra vez!');
            playTagIfAvailable(quizAlvo.audio, quizAlvo.notes);
          }
          return;
        }
        const id = btn.getAttribute('data-animal');
        const animal = ANIMAIS.find((a) => a.id === id);
        if (!animal) return;

        Core.vibrate(30);
        grid.querySelectorAll('.jk-tile-btn').forEach((b) => b.classList.remove('jk-done-tile'));
        btn.classList.add('jk-done-tile');

        banner.innerHTML = `
          <div style="font-size:1.4rem; font-weight:900;">${animal.emoji} ${Core.esc(animal.nome)}: "${Core.esc(animal.som)}"</div>
          <div style="font-size:0.95rem; font-weight:700;">${Core.esc(animal.curiosidade)}</div>
        `;

        playTagIfAvailable(animal.audio, animal.notes);
        Core.speak(`${animal.som} ${animal.nome}! ${animal.curiosidade}`);
      });

      renderExplorar();
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
      if (this._audioEl) {
        try { this._audioEl.pause(); } catch (_) {}
        this._audioEl = null;
      }
    },
  };

  /* ==========================================================================
     3. BIBLIOTECA (GET /api/livros + fallback 3 histórias + leitor página a página)
     ========================================================================== */
  const FALLBACK_LIVROS = [
    {
      id: 'estrelinha_offline',
      title: 'A Estrelinha Corajosa',
      cover_emoji: '⭐',
      pages: [
        { text: 'Era uma vez uma estrelinha chamada Tetê que morava lá no alto do céu azul.' },
        { text: 'Quando chegava a noite, ela respirava fundo para acender sua luz dourada.' },
        { text: 'Mesmo quando uma nuvem passava, Tetê tentava de novo e brilhava como uma campeã!' },
      ],
    },
    {
      id: 'leaozinho_offline',
      title: 'O Leãozinho Amigo',
      cover_emoji: '🦁',
      pages: [
        { text: 'O leãozinho Leo queria atravessar a pontezinha colorida do parque.' },
        { text: 'Um passarinho cantor pousou perto dele e disse: um passinho de cada vez!' },
        { text: 'Leo deu um passo, depois outro, e chegou do outro lado cheio de alegria!' },
      ],
    },
    {
      id: 'tartaruga_offline',
      title: 'A Tartaruga da Calma',
      cover_emoji: '🐢',
      pages: [
        { text: 'A tartaruga Lila gostava de caminhar devagar para observar todas as flores.' },
        { text: 'Quando ficava agitada, ela cheirava uma flor imaginária e soprava uma velinha.' },
        { text: 'Assim seu coração ficava quentinho, tranquilo e pronto para brincar!' },
      ],
    },
  ];

  Screens.biblioteca = {
    id: 'biblioteca',
    _timers: null,
    async mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let books = FALLBACK_LIVROS;
      let activeBook = null;
      let pageIndex = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Histórias',
        badge: '📚 Ler',
        backTo: 'jogos',
        bodyHtml: `<div id="jk-biblio-root" style="display:flex; flex-direction:column; gap:14px;">Carregando histórias...</div>`,
      });

      const root = body.querySelector('#jk-biblio-root');

      const renderList = () => {
        activeBook = null;
        root.innerHTML = `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <div style="font-size:1.15rem; font-weight:900;">Escolha um livro para o Jarvis ler! 📖</div>
          </div>
          <div class="jk-grid-2">
            ${books.map((bk, i) => `
              <button type="button" class="jk-tile-btn" data-book-idx="${i}">
                <span class="jk-tile-icon">${Core.esc(bk.cover_emoji || bk.capa || '📘')}</span>
                <span>${Core.esc(bk.title || bk.titulo || 'História')}</span>
              </button>
            `).join('')}
          </div>
        `;
      };

      const renderReader = (autoSpeak) => {
        if (!activeBook) return;
        const pages = activeBook.pages || activeBook.paginas || [];
        const total = Math.max(1, pages.length);
        const page = pages[pageIndex] || { text: 'Fim da história!' };
        const text = typeof page === 'string' ? page : (page.text || page.texto || '');
        const isLast = pageIndex >= total - 1;

        root.innerHTML = `
          <div class="jk-card" style="background:var(--jk-sun-container); border-color:var(--jk-secondary-container); min-height:220px; justify-content:space-between;">
            <div style="display:flex; width:100%; justify-content:space-between; align-items:center;">
              <span class="jk-pill jk-pill-sky">${Core.esc(activeBook.cover_emoji || '📖')} ${Core.esc(activeBook.title || activeBook.titulo || '')}</span>
              <span class="jk-pill jk-pill-mint">${pageIndex + 1}/${total}</span>
            </div>
            <div style="font-size:1.25rem; font-weight:800; line-height:1.45; padding:10px 4px;">
              ${Core.esc(text)}
            </div>
            <button type="button" id="jk-book-speak" class="jk-btn-3d jk-btn-primary" style="width:100%;">
              🔊 Ouvir Página
            </button>
          </div>
          <div class="jk-grid-2">
            <button type="button" id="jk-book-prev" class="jk-btn-3d jk-btn-sun" ${pageIndex === 0 ? 'disabled style="opacity:0.5;"' : ''}>
              ⬅️ Anterior
            </button>
            <button type="button" id="jk-book-next" class="jk-btn-3d ${isLast ? 'jk-btn-listening' : 'jk-btn-grape'}">
              ${isLast ? '🎉 Terminar!' : 'Próxima ➡️'}
            </button>
          </div>
          <button type="button" id="jk-book-list" class="jk-btn-3d jk-btn-berry" style="min-height:56px; font-size:1rem;">
            📚 Trocar de Livro
          </button>
        `;

        if (autoSpeak && text) {
          Core.speak(text);
        }

        root.querySelector('#jk-book-speak').addEventListener('click', () => {
          Core.vibrate(25);
          Core.speak(text);
        });
        root.querySelector('#jk-book-prev').addEventListener('click', () => {
          if (pageIndex <= 0) return;
          Core.vibrate(20);
          pageIndex -= 1;
          renderReader(true);
        });
        root.querySelector('#jk-book-next').addEventListener('click', async () => {
          Core.vibrate(30);
          if (!isLast) {
            pageIndex += 1;
            renderReader(true);
          } else {
            Core.speak('Parabéns campeão! Você terminou a história!');
            Core.toast('🎉 História concluída! +1 estrela!');
            playNotes([{ freq: 523, dur: 0.12, step: 0.12 }, { freq: 659, dur: 0.12, step: 0.12 }, { freq: 784, dur: 0.25 }]);
            await Core.apiPost('/api/book-finished', { book_id: activeBook.id });
            renderList();
          }
        });
        root.querySelector('#jk-book-list').addEventListener('click', () => {
          Core.vibrate(20);
          renderList();
        });
      };

      root.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-book-idx]');
        if (!btn) return;
        const i = Number(btn.getAttribute('data-book-idx'));
        if (!books[i]) return;
        Core.vibrate(30);
        activeBook = books[i];
        pageIndex = 0;
        renderReader(true);
      });

      const data = await Core.apiGet('/api/livros', { livros: FALLBACK_LIVROS });
      const fetched = Array.isArray(data) ? data : (data.livros || data.books || []);
      if (fetched.length > 0) books = fetched;
      renderList();
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     4. PET (Centro do Poupy/Jarvis: Comer, Banho, Carinho + Barras de Estado)
     ========================================================================== */
  Screens.pet = {
    id: 'pet',
    _timers: null,
    async mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();

      const petState = {
        alimentacao: 75,
        higiene: 80,
        diversao: 85,
        energia: 90,
        moodEmoji: '🤖',
        moodText: 'Pronto para brincar!',
      };

      const body = Core.renderSubScreen(container, {
        title: 'Meu Pet Jarvis',
        badge: '🤖 Poupy',
        backTo: 'home',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary); padding:16px;">
            <div id="jk-pet-avatar" style="font-size:4.4rem; line-height:1; transition:transform 0.25s;">🤖</div>
            <div id="jk-pet-mood" style="font-size:1.25rem; font-weight:900; color:var(--jk-on-sky-container);">Pronto para brincar!</div>
          </div>

          <div class="jk-card" style="align-items:stretch; gap:10px;">
            <div>
              <div style="display:flex; justify-content:space-between; font-weight:900; margin-bottom:4px;">
                <span>🍎 Fome / Comida</span><span id="jk-pet-val-food">75%</span>
              </div>
              <div class="jk-bar-track"><div id="jk-pet-bar-food" class="jk-bar-fill" style="width:75%; background:#F59E0B;"></div></div>
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; font-weight:900; margin-bottom:4px;">
                <span>🧼 Limpeza / Banho</span><span id="jk-pet-val-hyg">80%</span>
              </div>
              <div class="jk-bar-track"><div id="jk-pet-bar-hyg" class="jk-bar-fill" style="width:80%; background:#0EA5E9;"></div></div>
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; font-weight:900; margin-bottom:4px;">
                <span>❤️ Carinho / Alegria</span><span id="jk-pet-val-joy">85%</span>
              </div>
              <div class="jk-bar-track"><div id="jk-pet-bar-joy" class="jk-bar-fill" style="width:85%; background:#EC4899;"></div></div>
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; font-weight:900; margin-bottom:4px;">
                <span>⚡ Energia</span><span id="jk-pet-val-ene">90%</span>
              </div>
              <div class="jk-bar-track"><div id="jk-pet-bar-ene" class="jk-bar-fill" style="width:90%; background:#10B981;"></div></div>
            </div>
          </div>

          <div class="jk-grid-3">
            <button type="button" class="jk-btn-3d jk-btn-sun" data-pet-act="comer" style="flex-direction:column; padding:10px 6px;">
              <span style="font-size:1.8rem;">🍎</span>
              <span style="font-size:0.95rem;">Comer</span>
            </button>
            <button type="button" class="jk-btn-3d jk-btn-primary" data-pet-act="banho" style="flex-direction:column; padding:10px 6px;">
              <span style="font-size:1.8rem;">🧼</span>
              <span style="font-size:0.95rem;">Banho</span>
            </button>
            <button type="button" class="jk-btn-3d jk-btn-berry" data-pet-act="carinho" style="flex-direction:column; padding:10px 6px;">
              <span style="font-size:1.8rem;">❤️</span>
              <span style="font-size:0.95rem;">Carinho</span>
            </button>
          </div>
        `,
      });

      const clamp = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

      const applyStatus = (src) => {
        if (!src || typeof src !== 'object') return;
        const s = src.pet || src;
        if (s.alimentacao !== undefined) petState.alimentacao = clamp(s.alimentacao);
        if (s.higiene !== undefined) petState.higiene = clamp(s.higiene);
        if (s.diversao !== undefined) petState.diversao = clamp(s.diversao);
        if (s.energia !== undefined) petState.energia = clamp(s.energia);
      };

      const renderBars = () => {
        const avatar = body.querySelector('#jk-pet-avatar');
        const mood = body.querySelector('#jk-pet-mood');
        if (avatar) avatar.textContent = petState.moodEmoji;
        if (mood) mood.textContent = petState.moodText;

        const map = [
          ['food', petState.alimentacao],
          ['hyg', petState.higiene],
          ['joy', petState.diversao],
          ['ene', petState.energia],
        ];
        map.forEach(([k, val]) => {
          const valEl = body.querySelector(`#jk-pet-val-${k}`);
          const barEl = body.querySelector(`#jk-pet-bar-${k}`);
          if (valEl) valEl.textContent = `${val}%`;
          if (barEl) barEl.style.width = `${val}%`;
        });
      };

      const initial = await Core.apiGet('/api/pet/status', null);
      applyStatus(initial);
      renderBars();

      const ACTIONS = {
        comer: {
          emoji: '😋',
          msg: 'Nham nham! Maçã gostosa!',
          legacyUrl: '/api/pet/alimentar',
          applyFallback() {
            petState.alimentacao = clamp(petState.alimentacao + 20);
            petState.energia = clamp(petState.energia + 5);
          },
        },
        banho: {
          emoji: '🫧',
          msg: 'Espuma cheirosa! Estou limpinho!',
          legacyUrl: '/api/pet/banho',
          applyFallback() {
            petState.higiene = clamp(petState.higiene + 25);
          },
        },
        carinho: {
          emoji: '🥰',
          msg: 'Que abraço gostoso, campeão!',
          legacyUrl: '/api/pet/carinho',
          applyFallback() {
            petState.diversao = clamp(petState.diversao + 20);
          },
        },
      };

      body.querySelectorAll('[data-pet-act]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const acao = btn.getAttribute('data-pet-act');
          const cfg = ACTIONS[acao];
          if (!cfg) return;

          Core.vibrate(35);
          playNotes([{ freq: 520, dur: 0.1, step: 0.1 }, { freq: 680, dur: 0.16 }]);
          petState.moodEmoji = cfg.emoji;
          petState.moodText = cfg.msg;

          const avatar = body.querySelector('#jk-pet-avatar');
          if (avatar) {
            avatar.style.transform = 'scale(1.18)';
            this._timers.setTimeout(() => {
              if (avatar) avatar.style.transform = 'scale(1)';
            }, 280);
          }

          Core.speak(cfg.msg);
          let res = await Core.apiPost('/api/pet/interagir', { acao }, { ok: false });
          if (!res || res.ok === false) {
            const leg = await Core.apiPost(cfg.legacyUrl, {}, { ok: false });
            if (leg && (leg.higiene !== undefined || leg.alimentacao !== undefined || leg.pet)) {
              res = leg;
            }
          }
          if (res && (res.higiene !== undefined || res.alimentacao !== undefined || res.pet)) {
            applyStatus(res);
          } else {
            cfg.applyFallback();
          }
          renderBars();
        });
      });
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     5. DESENHOS (Tempo restante via GET /api/state + YouTube Kids & Netflix)
     ========================================================================== */
  Screens.desenhos = {
    id: 'desenhos',
    _timers: null,
    async mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let remainingMin = 25;
      let allowed = true;
      let blockMsg = '';

      const body = Core.renderSubScreen(container, {
        title: 'Desenhos',
        badge: '🎬 Cinema',
        backTo: 'home',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sun-container); border-color:var(--jk-secondary-container);">
            <div style="font-size:3rem; line-height:1;">🍿</div>
            <div id="jk-desenhos-tempo" style="font-size:1.4rem; font-weight:900;">Tempo restante: ...</div>
            <div id="jk-desenhos-status" style="font-size:0.98rem; font-weight:700;">Verificando sessão de cinema</div>
          </div>

          <button type="button" id="jk-app-yt" class="jk-btn-3d jk-btn-berry" style="min-height:96px; font-size:1.35rem;">
            <span style="font-size:2.2rem;">📺</span>
            <span>YouTube Kids</span>
          </button>

          <button type="button" id="jk-app-nf" class="jk-btn-3d jk-btn-primary" style="min-height:96px; font-size:1.35rem;">
            <span style="font-size:2.2rem;">🎬</span>
            <span>Netflix</span>
          </button>

          <button type="button" id="jk-desenhos-ler" class="jk-btn-3d jk-btn-sun" style="display:none; min-height:76px; font-size:1.15rem;">
            <span>📚 Ler 1 Livro para Liberar!</span>
          </button>

          <button type="button" id="jk-desenhos-testar" class="jk-btn-3d jk-btn-grape" style="display:none; min-height:64px; font-size:1rem;">
            <span>🔓 Liberar Teste Agora (Pais)</span>
          </button>
        `,
      });

      const tempoEl = body.querySelector('#jk-desenhos-tempo');
      const statusEl = body.querySelector('#jk-desenhos-status');
      const lerBtn = body.querySelector('#jk-desenhos-ler');
      const testarBtn = body.querySelector('#jk-desenhos-testar');

      const state = await Core.apiGet('/api/state', null);
      let ytUrl = 'https://www.youtubekids.com';
      let nfUrl = 'https://www.netflix.com/Kids';
      let remSecs = 25 * 60;
      if (state) {
        const perm = state.media_permission || {};
        const secs = perm.remaining_seconds ?? perm.remaining_sec;
        if (typeof secs === 'number') {
          remSecs = Math.max(0, secs);
          remainingMin = Math.max(0, Math.ceil(secs / 60));
        } else if (state.config && typeof state.config.media_daily_minutes === 'number') {
          remainingMin = state.config.media_daily_minutes;
          remSecs = remainingMin * 60;
        }
        if (state.config && state.config.youtube_url) ytUrl = state.config.youtube_url;
        if (state.config && state.config.netflix_url) nfUrl = state.config.netflix_url;
        if (perm.allowed === false) {
          allowed = false;
          blockMsg = perm.message || 'Leia 1 livro hoje ou peça aos pais para liberar!';
        }
      }

      tempoEl.textContent = `Tempo restante: ${remainingMin} min`;
      statusEl.textContent = allowed
        ? 'Tudo pronto! Escolha onde assistir:'
        : blockMsg;
      if (!allowed && lerBtn) {
        lerBtn.style.display = 'inline-flex';
        lerBtn.addEventListener('click', () => {
          Core.vibrate(25);
          Core.navigate('biblioteca');
        });
        if (testarBtn) {
          testarBtn.style.display = 'inline-flex';
          testarBtn.addEventListener('click', () => {
            Core.vibrate(25);
            allowed = true;
            lerBtn.style.display = 'none';
            testarBtn.style.display = 'none';
            statusEl.textContent = 'Modo teste liberado! Toque em YouTube Kids ou Netflix:';
            Core.toast('Cinema liberado para teste!');
          });
        }
      }

      const iniciarTickCinema = () => {
        this._timers.clearAll();
        this._timers.setInterval(async () => {
          remSecs = Math.max(0, remSecs - 5);
          tempoEl.textContent = `⏱ Assistindo: ${Math.floor(remSecs / 60)}m ${String(remSecs % 60).padStart(2, '0')}s`;
          await Core.apiPost('/api/media/tick', { elapsed_sec: 5 });
        }, 5000);
      };

      const abrirApp = async (appId, label) => {
        Core.vibrate(35);
        if (!allowed) {
          Core.speak(blockMsg);
          Core.toast(blockMsg);
          return;
        }
        const destinoUrl = appId === 'netflix' ? nfUrl : ytUrl;
        let abriu = false;
        if (global.AndroidOS && typeof global.AndroidOS.abrirApp === 'function') {
          try {
            abriu = !!global.AndroidOS.abrirApp(appId);
          } catch (_) {}
        }
        if (!abriu) {
          try {
            const win = global.open(destinoUrl, '_blank');
            abriu = !!win;
          } catch (_) {}
        }
        Core.speak(`Abrindo ${label}! Bom desenho!`);
        Core.toast(abriu ? `Abrindo ${label}...` : `Toque aqui se o navegador bloqueou pop-up: ${destinoUrl}`);
        if (!abriu) {
          global.location.href = destinoUrl;
        } else {
          iniciarTickCinema();
        }
      };

      body.querySelector('#jk-app-yt').addEventListener('click', () => abrirApp('youtube_kids', 'YouTube Kids'));
      body.querySelector('#jk-app-nf').addEventListener('click', () => abrirApp('netflix', 'Netflix'));
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     6. ROTINAS (GET /api/missoes + checklist 2 colunas + POST /api/missoes/concluir)
     ========================================================================== */
  const FALLBACK_MISSOES = [
    { id: 1, titulo: 'Guardar Brinquedos', icone: '🧸', recompensa_moedas: 3, cumprida: 0 },
    { id: 2, titulo: 'Escovar os Dentes', icone: '🪥', recompensa_moedas: 2, cumprida: 0 },
    { id: 3, titulo: 'Arrumar a Cama', icone: '🛏️', recompensa_moedas: 3, cumprida: 0 },
    { id: 4, titulo: 'Beber Água', icone: '💧', recompensa_moedas: 2, cumprida: 0 },
    { id: 5, titulo: 'Comer Frutinha', icone: '🍎', recompensa_moedas: 2, cumprida: 0 },
    { id: 6, titulo: 'Ler uma História', icone: '📚', recompensa_moedas: 4, cumprida: 0 },
  ];

  Screens.rotinas = {
    id: 'rotinas',
    _timers: null,
    async mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let stars = 0;
      let missoes = FALLBACK_MISSOES.map((m) => Object.assign({}, m));

      const body = Core.renderSubScreen(container, {
        title: 'Missões',
        badge: '⭐ 0',
        backTo: 'home',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-mint-container); border-color:var(--jk-tertiary);">
            <div style="font-size:1.15rem; font-weight:900; color:var(--jk-on-mint-container);">
              Toque na missão quando terminar para ganhar estrelas! ⭐
            </div>
          </div>
          <div id="jk-rotinas-grid" class="jk-grid-2"></div>
        `,
      });

      const grid = body.querySelector('#jk-rotinas-grid');
      const badge = container.querySelector('.jk-topbar .jk-pill-sun');

      const render = () => {
        stars = missoes.reduce((acc, m) => acc + (m.cumprida ? Number(m.recompensa_moedas || 1) : 0), 0);
        if (badge) badge.textContent = `⭐ ${stars}`;
        grid.innerHTML = missoes.map((m) => {
          const done = Boolean(m.cumprida);
          return `
            <button type="button" class="jk-tile-btn ${done ? 'jk-done-tile' : ''}" data-missao="${Core.esc(m.id)}">
              <span class="jk-tile-icon">${done ? '✅' : Core.esc(m.icone || '⭐')}</span>
              <span>${Core.esc(m.titulo || m.nome || 'Missão')}</span>
              <span class="jk-pill jk-pill-sun" style="min-height:30px; font-size:0.85rem;">
                ${done ? 'Concluída!' : `⭐ +${m.recompensa_moedas || 1}`}
              </span>
            </button>
          `;
        }).join('');
      };

      const data = await Core.apiGet('/api/missoes', null);
      if (data && Array.isArray(data.missoes) && data.missoes.length > 0) {
        missoes = data.missoes.map((m) => Object.assign({}, m));
      } else if (Array.isArray(data) && data.length > 0) {
        missoes = data.map((m) => Object.assign({}, m));
      }
      render();

      grid.addEventListener('click', async (ev) => {
        const btn = ev.target.closest('[data-missao]');
        if (!btn) return;
        const id = btn.getAttribute('data-missao');
        const m = missoes.find((item) => String(item.id) === String(id));
        if (!m || m.cumprida) {
          if (m && m.cumprida) Core.toast('Essa missão já ganhou estrelinha hoje! ⭐');
          return;
        }

        Core.vibrate(40);
        m.cumprida = 1;
        render();
        playNotes([{ freq: 523, dur: 0.1, step: 0.1 }, { freq: 659, dur: 0.1, step: 0.1 }, { freq: 784, dur: 0.2 }]);
        Core.speak(`Parabéns! Você completou ${m.titulo} e ganhou estrelas!`);
        Core.toast(`⭐ +${m.recompensa_moedas || 1} estrelas!`);

        const res = await Core.apiPost('/api/missoes/concluir', { missao_id: m.id, id: m.id }, { ok: false });
        if (!res || res.ok === false) {
          await Core.apiPost('/api/missoes/cumprir', { missao_id: m.id, id: m.id }, { ok: false });
        }
      });
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     7. HIGIENE (4 passos gigantes ilustrados + incentivo Core.speak + checkmark)
     ========================================================================== */
  const PASSOS_HIGIENE = [
    { id: 'escovar_dentes', nome: 'Escovar Dentes', emoji: '🪥', fala: 'Escovando os dentinhos pra cima e pra baixo! Que sorriso brilhante!' },
    { id: 'lavar_maos', nome: 'Lavar Mãos', emoji: '🧼', fala: 'Lavar as mãozinhas com bastante sabão deixa os bichinhos longe!' },
    { id: 'banho', nome: 'Banho', emoji: '🚿', fala: 'Hora do banho gostoso! Água quentinha e muita espuma!' },
    { id: 'pentear_cabelo', nome: 'Pentear Cabelo', emoji: '🪮', fala: 'Cabelo penteado e cheiroso! Você ficou lindo, campeão!' },
  ];

  Screens.higiene = {
    id: 'higiene',
    _timers: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      const done = new Set();

      const body = Core.renderSubScreen(container, {
        title: 'Higiene',
        badge: '🧼 0/4',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <div id="jk-hig-msg" style="font-size:1.15rem; font-weight:900;">Toque em cada cuidado depois de fazer! ✨</div>
          </div>
          <div id="jk-hig-grid" class="jk-grid-2"></div>
        `,
      });

      const grid = body.querySelector('#jk-hig-grid');
      const msg = body.querySelector('#jk-hig-msg');
      const badge = container.querySelector('.jk-topbar .jk-pill-sun');

      const render = () => {
        if (badge) badge.textContent = `🧼 ${done.size}/${PASSOS_HIGIENE.length}`;
        grid.innerHTML = PASSOS_HIGIENE.map((p) => {
          const isDone = done.has(p.id);
          return `
            <button type="button" class="jk-tile-btn ${isDone ? 'jk-done-tile' : ''}" data-hig="${p.id}" style="min-height:142px;">
              <span class="jk-tile-icon">${p.emoji}</span>
              <span style="font-size:1.1rem;">${Core.esc(p.nome)}</span>
              <span class="jk-pill ${isDone ? 'jk-pill-mint' : 'jk-pill-sky'}" style="min-height:32px; font-size:0.9rem;">
                ${isDone ? '✅ Feito!' : 'Fazer agora'}
              </span>
            </button>
          `;
        }).join('');
      };

      grid.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-hig]');
        if (!btn) return;
        const id = btn.getAttribute('data-hig');
        const passo = PASSOS_HIGIENE.find((p) => p.id === id);
        if (!passo) return;

        Core.vibrate(35);
        done.add(id);
        render();
        msg.textContent = `${passo.emoji} ${passo.fala}`;
        Core.speak(passo.fala);
        playNotes([{ freq: 523, dur: 0.1, step: 0.1 }, { freq: 659, dur: 0.16 }]);
        Core.apiPost('/api/higiene/concluir', { missao_id: id }, { ok: false });

        if (done.size === PASSOS_HIGIENE.length) {
          this._timers.setTimeout(() => {
            Core.toast('🎉 Super limpinho! Todos os passos concluídos!');
            Core.speak('Incrível! Você completou todos os cuidados de higiene!');
          }, 900);
        }
      });

      render();
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     8. ALIMENTAÇÃO (Construtor de prato saudável + avaliação com Core.speak)
     ========================================================================== */
  const ALIMENTOS = [
    { id: 'maca', nome: 'Maçã', emoji: '🍎', tipo: 'fruta' },
    { id: 'banana', nome: 'Banana', emoji: '🍌', tipo: 'fruta' },
    { id: 'cenoura', nome: 'Cenoura', emoji: '🥕', tipo: 'legume' },
    { id: 'brocolis', nome: 'Brócolis', emoji: '🥦', tipo: 'verdura' },
    { id: 'agua', nome: 'Água', emoji: '💧', tipo: 'hidratacao' },
    { id: 'morango', nome: 'Morango', emoji: '🍓', tipo: 'fruta' },
  ];

  Screens.alimentacao = {
    id: 'alimentacao',
    _timers: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      const prato = [];

      const body = Core.renderSubScreen(container, {
        title: 'Comida Saudável',
        badge: '🍽️ 0/6',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-mint-container); border-color:var(--jk-tertiary);">
            <div id="jk-plate-ring" class="jk-plate-ring">
              <span style="color:#64748B; font-weight:800;">Toque nos alimentos abaixo!</span>
            </div>
            <div id="jk-plate-feedback" style="font-size:1.05rem; font-weight:800; color:var(--jk-on-mint-container);">
              Monte um prato colorido! 🌈
            </div>
          </div>

          <div id="jk-food-grid" class="jk-grid-2">
            ${ALIMENTOS.map((a) => `
              <button type="button" class="jk-tile-btn" data-food="${a.id}">
                <span class="jk-tile-icon">${a.emoji}</span>
                <span>${Core.esc(a.nome)}</span>
              </button>
            `).join('')}
          </div>

          <div class="jk-grid-2">
            <button type="button" id="jk-plate-clear" class="jk-btn-3d jk-btn-sun">🔄 Limpar</button>
            <button type="button" id="jk-plate-eval" class="jk-btn-3d jk-btn-primary">🍽️ Avaliar</button>
          </div>
        `,
      });

      const plateRing = body.querySelector('#jk-plate-ring');
      const feedback = body.querySelector('#jk-plate-feedback');
      const badge = container.querySelector('.jk-topbar .jk-pill-sun');
      const grid = body.querySelector('#jk-food-grid');

      const renderPlate = () => {
        if (badge) badge.textContent = `🍽️ ${prato.length}/6`;
        if (prato.length === 0) {
          plateRing.innerHTML = '<span style="color:#64748B; font-weight:800;">Toque nos alimentos abaixo!</span>';
        } else {
          plateRing.innerHTML = prato.map((a) => `<span style="font-size:2.4rem; line-height:1;">${a.emoji}</span>`).join('');
        }
        grid.querySelectorAll('[data-food]').forEach((b) => {
          const id = b.getAttribute('data-food');
          b.classList.toggle('jk-done-tile', prato.some((x) => x.id === id));
        });
      };

      grid.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-food]');
        if (!btn) return;
        const id = btn.getAttribute('data-food');
        const item = ALIMENTOS.find((a) => a.id === id);
        if (!item) return;

        Core.vibrate(25);
        const existingIdx = prato.findIndex((x) => x.id === id);
        if (existingIdx >= 0) {
          prato.splice(existingIdx, 1);
        } else {
          prato.push(item);
          Core.speak(`${item.nome}! Muito saudável!`);
        }
        renderPlate();
      });

      body.querySelector('#jk-plate-clear').addEventListener('click', () => {
        Core.vibrate(20);
        prato.length = 0;
        feedback.textContent = 'Prato limpinho! Escolha novos alimentos!';
        renderPlate();
      });

      body.querySelector('#jk-plate-eval').addEventListener('click', async () => {
        Core.vibrate(35);
        if (prato.length === 0) {
          const msg = 'Coloque algumas frutas ou verduras no prato primeiro!';
          feedback.textContent = msg;
          Core.speak(msg);
          return;
        }
        const hasVeggie = prato.some((x) => x.tipo === 'legume' || x.tipo === 'verdura');
        const hasWater = prato.some((x) => x.id === 'agua');
        let msg = '';
        if (prato.length >= 4 && hasVeggie && hasWater) {
          msg = 'Prato nota dez! Cheio de frutas, verdura e água para crescer super forte!';
        } else if (hasVeggie || hasWater) {
          msg = 'Que prato gostoso e colorido! Que tal experimentar mais uma frutinha também?';
        } else {
          msg = 'Frutinhas deliciosas! Tente colocar brócolis, cenoura ou água para ficar completo!';
        }

        const res = await Core.apiPost('/api/alimentos/avaliar_prato', { alimentos: prato.map((x) => x.id) }, null);
        if (res && (res.mensagem || res.feedback)) {
          msg = res.mensagem || res.feedback;
        }
        feedback.textContent = msg;
        Core.speak(msg);
        Core.toast('🍽️ Prato avaliado!');
        playNotes([{ freq: 523, dur: 0.1, step: 0.1 }, { freq: 659, dur: 0.1, step: 0.1 }, { freq: 784, dur: 0.2 }]);
      });
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     9. EMOÇÕES (4 carinhas gigantes + Flor da Calma com ciclo de 4 segundos)
     ========================================================================== */
  const EMOCOES = [
    { id: 'feliz', nome: 'Feliz', emoji: '😊', fala: 'Que alegria! Quando ficamos felizes, nosso coração sorri!' },
    { id: 'triste', nome: 'Triste', emoji: '😢', fala: 'Tudo bem ficar triste às vezes. Um abraço quentinho ajuda muito!' },
    { id: 'bravo', nome: 'Bravo', emoji: '😠', fala: 'Quando ficar bravo, vamos respirar bem fundo na Flor da Calma!' },
    { id: 'calmo', nome: 'Calmo', emoji: '😌', fala: 'Que paz gostosa! Seu coração está calminho como um lago!' },
  ];

  Screens.emocoes = {
    id: 'emocoes',
    _timers: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let breathing = false;
      let phase = 'inhale';

      const body = Core.renderSubScreen(container, {
        title: 'Emoções',
        badge: '💚 Sentir',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-emo-grid" class="jk-grid-2">
            ${EMOCOES.map((e) => `
              <button type="button" class="jk-tile-btn" data-emo="${e.id}" style="min-height:110px;">
                <span class="jk-tile-icon">${e.emoji}</span>
                <span>${Core.esc(e.nome)}</span>
              </button>
            `).join('')}
          </div>

          <div class="jk-card" style="background:var(--jk-mint-container); border-color:var(--jk-tertiary);">
            <div style="font-size:1.25rem; font-weight:900; color:var(--jk-on-mint-container);">🌸 Flor da Calma</div>
            <div class="jk-breath-wrap">
              <div id="jk-breath-circle" class="jk-breath-circle">🌸</div>
              <div id="jk-breath-label" style="font-size:1.15rem; font-weight:900; color:var(--jk-on-mint-container);">
                Toque abaixo para respirar por 4 segundos!
              </div>
            </div>
            <button type="button" id="jk-breath-btn" class="jk-btn-3d jk-btn-listening" style="width:100%;">
              🌬️ Começar Flor da Calma
            </button>
          </div>
        `,
      });

      const grid = body.querySelector('#jk-emo-grid');
      const circle = body.querySelector('#jk-breath-circle');
      const label = body.querySelector('#jk-breath-label');
      const btn = body.querySelector('#jk-breath-btn');
      let intervalId = null;

      grid.addEventListener('click', (ev) => {
        const tile = ev.target.closest('[data-emo]');
        if (!tile) return;
        const id = tile.getAttribute('data-emo');
        const emo = EMOCOES.find((e) => e.id === id);
        if (!emo) return;
        Core.vibrate(30);
        grid.querySelectorAll('.jk-tile-btn').forEach((b) => b.classList.remove('jk-done-tile'));
        tile.classList.add('jk-done-tile');
        Core.speak(emo.fala);
        Core.toast(`${emo.emoji} ${emo.nome}`);
      });

      const stepBreath = () => {
        if (!breathing) return;
        if (phase === 'inhale') {
          circle.classList.remove('exhale');
          circle.classList.add('inhale');
          label.textContent = 'Inspira bem fundo... (4s) 🌸';
          Core.speak('Puxe o ar bem devagar pelo nariz...');
          phase = 'exhale';
        } else {
          circle.classList.remove('inhale');
          circle.classList.add('exhale');
          label.textContent = 'Solta o ar devagar... (4s) 🍃';
          Core.speak('Agora sopre a velinha bem devagar...');
          phase = 'inhale';
        }
      };

      btn.addEventListener('click', () => {
        Core.vibrate(30);
        breathing = !breathing;
        if (intervalId) {
          this._timers.clear(intervalId);
          intervalId = null;
        }
        if (breathing) {
          phase = 'inhale';
          btn.textContent = '⏹️ Parar Respiração';
          btn.classList.remove('jk-btn-listening');
          btn.classList.add('jk-btn-berry');
          stepBreath();
          intervalId = this._timers.setInterval(stepBreath, 4000);
        } else {
          circle.classList.remove('inhale', 'exhale');
          label.textContent = 'Toque abaixo para respirar por 4 segundos!';
          btn.textContent = '🌬️ Começar Flor da Calma';
          btn.classList.add('jk-btn-listening');
          btn.classList.remove('jk-btn-berry');
        }
      });
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     10. IDIOMAS (English & Español: Dog/Perro, Cat/Gato, Sun/Sol, Water/Agua, Apple/Manzana, Star/Estrella)
     ========================================================================== */
  const PALAVRAS_IDIOMAS = [
    { id: 'dog', emoji: '🐶', pt: 'Cachorro', en: 'Dog', es: 'Perro' },
    { id: 'cat', emoji: '🐱', pt: 'Gato', en: 'Cat', es: 'Gato' },
    { id: 'sun', emoji: '☀️', pt: 'Sol', en: 'Sun', es: 'Sol' },
    { id: 'water', emoji: '💧', pt: 'Água', en: 'Water', es: 'Agua' },
    { id: 'apple', emoji: '🍎', pt: 'Maçã', en: 'Apple', es: 'Manzana' },
    { id: 'star', emoji: '⭐', pt: 'Estrela', en: 'Star', es: 'Estrella' },
  ];

  Screens.idiomas = {
    id: 'idiomas',
    _timers: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let lang = 'en';

      const body = Core.renderSubScreen(container, {
        title: 'Idiomas',
        badge: '🌍 EN/ES',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-tabs">
            <button type="button" id="jk-lang-en" class="jk-tab-btn active">🇺🇸 English</button>
            <button type="button" id="jk-lang-es" class="jk-tab-btn">🇪🇸 Español</button>
          </div>
          <div id="jk-idiomas-grid" class="jk-grid-2"></div>
        `,
      });

      const grid = body.querySelector('#jk-idiomas-grid');
      const btnEn = body.querySelector('#jk-lang-en');
      const btnEs = body.querySelector('#jk-lang-es');

      const render = () => {
        grid.innerHTML = PALAVRAS_IDIOMAS.map((w) => {
          const word = lang === 'en' ? w.en : w.es;
          return `
            <button type="button" class="jk-tile-btn" data-word="${w.id}">
              <span class="jk-tile-icon">${w.emoji}</span>
              <span style="font-size:1.3rem; color:var(--jk-primary);">${Core.esc(word)}</span>
              <span style="font-size:0.9rem; opacity:0.8;">${Core.esc(w.pt)} • ${Core.esc(w.en)} / ${Core.esc(w.es)}</span>
            </button>
          `;
        }).join('');
      };

      const speakWord = (w) => {
        const word = lang === 'en' ? w.en : w.es;
        const langLabel = lang === 'en' ? 'Em inglês' : 'Em espanhol';
        Core.speak(`${w.pt}: ${langLabel} é ${word}!`);
        Core.toast(`${w.emoji} ${word}`);
      };

      btnEn.addEventListener('click', () => {
        Core.vibrate(20);
        lang = 'en';
        btnEn.classList.add('active');
        btnEs.classList.remove('active');
        render();
      });

      btnEs.addEventListener('click', () => {
        Core.vibrate(20);
        lang = 'es';
        btnEs.classList.add('active');
        btnEn.classList.remove('active');
        render();
      });

      grid.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-word]');
        if (!btn) return;
        const id = btn.getAttribute('data-word');
        const w = PALAVRAS_IDIOMAS.find((x) => x.id === id);
        if (!w) return;
        Core.vibrate(30);
        grid.querySelectorAll('.jk-tile-btn').forEach((b) => b.classList.remove('jk-done-tile'));
        btn.classList.add('jk-done-tile');
        speakWord(w);
      });

      render();
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     11. RECADOS (GET /api/mensagens + fallback + cartão grande + botão Ouvir 🔊)
     ========================================================================== */
  const FALLBACK_RECADO = {
    id: 0,
    remetente: 'Papai e Mamãe',
    texto: 'Oi campeão! Lembre-se que nós te amamos muito! Divirta-se brincando e aprendendo com o Jarvis!',
  };

  Screens.recados = {
    id: 'recados',
    _timers: null,
    async mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      let nota = Object.assign({}, FALLBACK_RECADO);

      const body = Core.renderSubScreen(container, {
        title: 'Recado dos Pais',
        badge: '💌 Amor',
        backTo: 'home',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-berry-container); border-color:var(--jk-berry); min-height:240px; justify-content:space-between; padding:22px;">
            <div style="font-size:3.5rem; line-height:1;">💌</div>
            <div id="jk-recado-autor" style="font-size:1.15rem; font-weight:900; color:var(--jk-on-berry-container);">Carregando recado...</div>
            <div id="jk-recado-texto" style="font-size:1.3rem; font-weight:800; line-height:1.45; color:var(--jk-on-surface);"></div>
          </div>

          <button type="button" id="jk-recado-ouvir" class="jk-btn-3d jk-btn-primary" style="min-height:80px; font-size:1.3rem;">
            Ouvir 🔊
          </button>
          <button type="button" id="jk-recado-lido" class="jk-btn-3d jk-btn-listening" style="min-height:72px; font-size:1.2rem;">
            ✅ Já li! Voltar
          </button>
        `,
      });

      const autorEl = body.querySelector('#jk-recado-autor');
      const textoEl = body.querySelector('#jk-recado-texto');
      let temNovo = false;

      const novas = await Core.apiGet('/api/mensagens/novas', null);
      if (novas && (novas.id || novas.texto || novas.conteudo_texto)) {
        temNovo = true;
        nota = {
          id: novas.id || 0,
          remetente: novas.remetente || novas.autor || 'Papai e Mamãe',
          texto: novas.texto || novas.conteudo_texto || FALLBACK_RECADO.texto,
        };
      } else {
        nota = {
          id: 0,
          remetente: 'Papai e Mamãe',
          texto: 'Nenhum recado novo agora! Você já viu todos com carinho.',
        };
      }

      autorEl.textContent = temNovo ? `De: ${nota.remetente}` : 'Tudo em dia!';
      textoEl.textContent = nota.texto;

      const marcarComoLido = async () => {
        if (nota.id) {
          await Core.apiPost('/api/mensagens/marcar_aberta', { id: nota.id }, { ok: false });
          nota.id = 0;
        }
      };

      body.querySelector('#jk-recado-ouvir').addEventListener('click', () => {
        Core.vibrate(35);
        playNotes([{ freq: 587, dur: 0.12, step: 0.12 }, { freq: 784, dur: 0.2 }]);
        Core.speak(`Recado de ${nota.remetente}: ${nota.texto}`);
        marcarComoLido();
      });

      body.querySelector('#jk-recado-lido').addEventListener('click', async () => {
        Core.vibrate(25);
        await marcarComoLido();
        Core.navigate('home');
      });
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };

  /* ==========================================================================
     12. ENGENHARIA (Construtor visual de sequência de 4 blocos + Robô animado)
     ========================================================================== */
  const BLOCOS_ENG = [
    { id: 'avancar', nome: 'Avançar', icone: '➡️' },
    { id: 'virar', nome: 'Virar', icone: '🔄' },
    { id: 'pular', nome: 'Pular', icone: '⬆️' },
    { id: 'luz', nome: 'Luz', icone: '💡' },
  ];

  Screens.engenharia = {
    id: 'engenharia',
    _timers: null,
    mount(container) {
      ensureAuxStyles();
      this._timers = createTimerBag();
      const seq = [];
      let running = false;
      let pos = 0;
      let dir = 1; // 1 = direita, -1 = esquerda
      let lit = false;
      let jumping = false;

      const body = Core.renderSubScreen(container, {
        title: 'Engenharia Robô',
        badge: '⚙️ Robô',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-eng-grid" class="jk-robot-grid"></div>

          <div class="jk-card" style="align-items:stretch; padding:12px;">
            <div style="font-size:0.95rem; font-weight:900; text-align:left;">Sequência do Robô (até 8 blocos):</div>
            <div id="jk-eng-tray" class="jk-seq-tray">
              <span style="color:#64748B; font-weight:700;">Toque nos blocos abaixo para montar!</span>
            </div>
          </div>

          <div class="jk-grid-2">
            ${BLOCOS_ENG.map((b) => `
              <button type="button" class="jk-btn-3d jk-btn-sun" data-blk="${b.id}">
                <span>${b.icone}</span>
                <span>${Core.esc(b.nome)}</span>
              </button>
            `).join('')}
          </div>

          <div class="jk-grid-2">
            <button type="button" id="jk-eng-clear" class="jk-btn-3d jk-btn-berry">🗑️ Limpar</button>
            <button type="button" id="jk-eng-run" class="jk-btn-3d jk-btn-listening">▶️ Executar</button>
          </div>
        `,
      });

      const gridEl = body.querySelector('#jk-eng-grid');
      const trayEl = body.querySelector('#jk-eng-tray');

      const renderStage = () => {
        const cells = [];
        for (let i = 0; i < 4; i += 1) {
          const isHere = i === pos;
          const robotIcon = isHere
            ? `<span style="display:inline-block; transform:${jumping ? 'translateY(-10px) scale(1.18)' : `scaleX(${dir})`}; transition:transform 0.2s;">🤖</span>`
            : (i === 3 ? '🏁' : '·');
          cells.push(`<div class="jk-robot-cell ${isHere && lit ? 'lit' : ''}">${robotIcon}</div>`);
        }
        gridEl.innerHTML = cells.join('');
      };

      const renderTray = (activeIdx) => {
        if (seq.length === 0) {
          trayEl.innerHTML = '<span style="color:#64748B; font-weight:700;">Toque nos blocos abaixo para montar!</span>';
          return;
        }
        trayEl.innerHTML = seq.map((b, i) => `
          <span class="jk-seq-chip ${i === activeIdx ? 'running' : ''}">${b.icone} ${Core.esc(b.nome)}</span>
        `).join('');
      };

      body.querySelectorAll('[data-blk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (running) return;
          if (seq.length >= 8) {
            Core.toast('Sequência cheia! Toque em Executar! ▶️');
            return;
          }
          const id = btn.getAttribute('data-blk');
          const blk = BLOCOS_ENG.find((b) => b.id === id);
          if (!blk) return;
          Core.vibrate(25);
          seq.push(blk);
          playNotes([{ freq: 440 + seq.length * 40, dur: 0.08 }]);
          renderTray(-1);
        });
      });

      body.querySelector('#jk-eng-clear').addEventListener('click', () => {
        Core.vibrate(20);
        this._timers.clearAll();
        running = false;
        seq.length = 0;
        pos = 0;
        dir = 1;
        lit = false;
        jumping = false;
        renderStage();
        renderTray(-1);
      });

      body.querySelector('#jk-eng-run').addEventListener('click', () => {
        if (running) return;
        if (seq.length === 0) {
          Core.speak('Coloque alguns blocos primeiro!');
          Core.toast('Adicione blocos na sequência! ⚙️');
          return;
        }

        Core.vibrate(35);
        running = true;
        pos = 0;
        dir = 1;
        lit = false;
        jumping = false;
        renderStage();
        Core.speak('Ligando o robô! Lá vai ele!');

        seq.forEach((blk, stepIdx) => {
          this._timers.setTimeout(() => {
            if (!running) return;
            jumping = false;
            lit = false;

            if (blk.id === 'avancar') {
              pos = Math.max(0, Math.min(3, pos + dir));
              playNotes([{ freq: 360, dur: 0.1 }]);
            } else if (blk.id === 'virar') {
              dir = dir * -1;
              playNotes([{ freq: 480, dur: 0.1 }]);
            } else if (blk.id === 'pular') {
              jumping = true;
              playNotes([{ freq: 520, freqEnd: 780, dur: 0.18 }]);
            } else if (blk.id === 'luz') {
              lit = true;
              playNotes([{ freq: 880, dur: 0.22 }]);
            }

            renderStage();
            renderTray(stepIdx);

            if (stepIdx === seq.length - 1) {
              this._timers.setTimeout(() => {
                running = false;
                jumping = false;
                renderStage();
                renderTray(-1);
                Core.speak('Missão de engenharia concluída!');
                Core.toast('🤖 Robô executou tudo!');
              }, 550);
            }
          }, (stepIdx + 1) * 650);
        });
      });

      renderStage();
      renderTray(-1);
    },
    unmount() {
      if (this._timers) this._timers.clearAll();
      this._timers = null;
    },
  };
})(window);

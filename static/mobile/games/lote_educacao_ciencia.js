/* ============================================================================
   LOTE EDUCAÇÃO & CIÊNCIA — 18 TELAS TÁTEIS (100% OFFLINE / >= 72px)
   Público: criança de 4 anos | Padrão RIBs (mount / unmount isolados)
   ============================================================================ */
(function (global) {
  'use strict';

  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  function ensureStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('jk-lote-edu-styles')) return;
    const style = document.createElement('style');
    style.id = 'jk-lote-edu-styles';
    style.textContent = `
      .jk-edu-btn {
        min-height: 72px;
        min-width: 72px;
      }
      .jk-edu-big-emoji {
        font-size: 4rem;
        line-height: 1.05;
      }
      .jk-edu-speech {
        font-size: 1.1rem;
        font-weight: 900;
        color: var(--jk-on-sky-container);
        background: var(--jk-sky-container);
        border: 2px solid var(--jk-primary);
        border-radius: var(--jk-radius-lg);
        padding: 12px 14px;
        text-align: center;
      }
      .jk-color-dot {
        width: 72px;
        height: 72px;
        border-radius: 9999px;
        border: 4px solid var(--jk-outline-variant);
        box-shadow: 0 3px 8px rgba(0, 0, 0, 0.14);
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.1s ease-out;
      }
      .jk-color-dot.active {
        border-color: #0A1628;
        transform: scale(1.08);
        box-shadow: 0 0 0 4px #FEA619;
      }
      .jk-piano-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .jk-piano-key {
        min-height: 72px;
        width: 100%;
        border-radius: var(--jk-radius-lg);
        border: 2px solid rgba(0, 0, 0, 0.2);
        border-bottom-width: 6px;
        font-size: 1.35rem;
        font-weight: 900;
        color: #FFFFFF;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 22px;
        cursor: pointer;
        transition: transform 0.08s ease-out, border-bottom-width 0.08s ease-out;
      }
      .jk-piano-key:active, .jk-piano-key.pressed {
        transform: translateY(3px);
        border-bottom-width: 2px;
      }
      .jk-radar-box {
        position: relative;
        background: #0A1628;
        color: #00F0FF;
        border: 3px solid #0057B9;
        border-radius: var(--jk-radius-lg);
        padding: 14px 16px;
        display: flex;
        align-items: center;
        gap: 14px;
        overflow: hidden;
      }
      .jk-radar-ring {
        width: 58px;
        height: 58px;
        border-radius: 9999px;
        border: 2px solid rgba(0, 240, 255, 0.55);
        position: relative;
        flex-shrink: 0;
        background: radial-gradient(circle, rgba(0, 240, 255, 0.18) 0%, transparent 70%);
      }
      .jk-radar-sweep {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        left: 0;
        border-radius: 9999px;
        background: conic-gradient(from 0deg, rgba(0, 240, 255, 0.65) 0deg, transparent 70deg);
        animation: jk-radar-spin 2.4s linear infinite;
      }
      @keyframes jk-radar-spin {
        to { transform: rotate(360deg); }
      }
      .jk-touch-arena {
        position: relative;
        width: 100%;
        height: 360px;
        border-radius: var(--jk-radius-xl);
        background: linear-gradient(180deg, #E3EEFF 0%, #F9F9FF 100%);
        border: 3px solid var(--jk-primary);
        overflow: hidden;
        touch-action: manipulation;
      }
      .jk-bubble-target {
        position: absolute;
        width: 78px;
        height: 78px;
        border-radius: 9999px;
        border: 3px solid rgba(255, 255, 255, 0.9);
        border-bottom-width: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2.1rem;
        font-weight: 900;
        box-shadow: 0 6px 14px rgba(0, 0, 0, 0.16);
        cursor: pointer;
        animation: jk-pop-in 0.2s ease-out;
      }
      @keyframes jk-pop-in {
        from { transform: scale(0.4); opacity: 0.3; }
        to { transform: scale(1); opacity: 1; }
      }
      .jk-chess-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 4px;
        width: 100%;
        max-width: 340px;
        margin: 0 auto;
        background: #0A1628;
        padding: 6px;
        border-radius: var(--jk-radius-md);
      }
      .jk-chess-cell {
        min-height: 74px;
        border: none;
        border-radius: 12px;
        font-size: 2rem;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        position: relative;
      }
      .jk-chess-cell.light { background: #F9F9FF; }
      .jk-chess-cell.dark { background: #C2D7F5; }
      .jk-chess-cell.valid {
        box-shadow: inset 0 0 0 4px #00835A;
        background: #DCFCE7;
      }
      .jk-chess-cell.selected {
        box-shadow: inset 0 0 0 4px #FEA619;
        background: #FFF3D6;
      }
    `;
    document.head.appendChild(style);
  }

  function updateTopBadge(container, text) {
    const b = container.querySelector('.jk-topbar .jk-pill-sun');
    if (b) b.textContent = text;
  }

  function bindCanvasDraw(canvas, getBrush, onDrawEnd) {
    const ctx2d = canvas.getContext('2d');
    let drawing = false;
    let lastPt = null;

    const getPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const src = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
      return {
        x: ((src.clientX - rect.left) / rect.width) * canvas.width,
        y: ((src.clientY - rect.top) / rect.height) * canvas.height,
      };
    };

    const start = (ev) => {
      ev.preventDefault();
      drawing = true;
      lastPt = getPos(ev);
      const b = getBrush();
      ctx2d.fillStyle = b.color;
      ctx2d.beginPath();
      ctx2d.arc(lastPt.x, lastPt.y, b.size / 2, 0, Math.PI * 2);
      ctx2d.fill();
    };

    const move = (ev) => {
      if (!drawing) return;
      ev.preventDefault();
      const pt = getPos(ev);
      const b = getBrush();
      ctx2d.strokeStyle = b.color;
      ctx2d.lineWidth = b.size;
      ctx2d.lineCap = 'round';
      ctx2d.lineJoin = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(lastPt.x, lastPt.y);
      ctx2d.lineTo(pt.x, pt.y);
      ctx2d.stroke();
      lastPt = pt;
    };

    const end = () => {
      if (!drawing) return;
      drawing = false;
      lastPt = null;
      if (typeof onDrawEnd === 'function') onDrawEnd();
    };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    global.addEventListener('pointerup', end);
    global.addEventListener('pointercancel', end);

    return () => {
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointermove', move);
      global.removeEventListener('pointerup', end);
      global.removeEventListener('pointercancel', end);
    };
  }

  /* ==========================================================================
     1. TREINO DA FALA
     ========================================================================== */
  Screens.treino_fala = {
    id: 'treino_fala',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const grupos = [
        { id: 'ba', label: 'BA-BE-BI', silabas: ['BA', 'BE', 'BI'], icone: '⚽', palavra: 'Bola' },
        { id: 'ma', label: 'MA-ME-MI', silabas: ['MA', 'ME', 'MI'], icone: '🐒', palavra: 'Macaco' },
        { id: 'pa', label: 'PA-PE-PI', silabas: ['PA', 'PE', 'PI'], icone: '🦆', palavra: 'Pato' },
        { id: 'la', label: 'LA-LE-LI', silabas: ['LA', 'LE', 'LI'], icone: '✏️', palavra: 'Lápis' },
      ];
      let idx = 0;
      let estrelas = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Treino da Fala',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <div id="jk-fala-ico" class="jk-edu-big-emoji">⚽</div>
            <div id="jk-fala-titulo" style="font-size:2rem; font-weight:900; color:var(--jk-on-sky-container);">BA - BE - BI</div>
            <div id="jk-fala-silabas" class="jk-grid-3" style="width:100%; margin-top:6px;"></div>
            <div id="jk-fala-stars" style="font-size:1.15rem; font-weight:900; color:var(--jk-on-sun-container);">Estrelas: ⭐ 0</div>
          </div>
          <div class="jk-grid-2">
            <button type="button" id="jk-fala-ouvir" class="jk-btn-3d jk-btn-primary jk-edu-btn">Ouvir 🔊</button>
            <button type="button" id="jk-fala-repetir" class="jk-btn-3d jk-btn-listening jk-edu-btn">Repetir 🎤</button>
          </div>
          <div id="jk-fala-grupos" class="jk-grid-2"></div>
        `,
      });

      const icoEl = body.querySelector('#jk-fala-ico');
      const tituloEl = body.querySelector('#jk-fala-titulo');
      const silabasEl = body.querySelector('#jk-fala-silabas');
      const starsEl = body.querySelector('#jk-fala-stars');
      const gruposEl = body.querySelector('#jk-fala-grupos');

      const render = () => {
        const g = grupos[idx];
        icoEl.textContent = g.icone;
        tituloEl.textContent = g.silabas.join(' - ');
        silabasEl.innerHTML = g.silabas.map((s) => `
          <button type="button" class="jk-btn-3d jk-btn-sun jk-edu-btn" data-sil="${Core.esc(s)}" style="font-size:1.45rem;">
            ${Core.esc(s)}
          </button>
        `).join('');
        gruposEl.innerHTML = grupos.map((item, i) => `
          <button type="button" class="jk-tile-btn ${i === idx ? 'jk-btn-sun' : ''}" data-grp="${i}" style="min-height:84px;">
            <span style="font-size:2rem;">${item.icone}</span>
            <span>${item.label}</span>
          </button>
        `).join('');
      };

      const addStar = () => {
        estrelas += 1;
        starsEl.textContent = `Estrelas: ⭐ ${estrelas}`;
        updateTopBadge(container, `⭐ ${estrelas}`);
      };

      silabasEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-sil]');
        if (!b) return;
        Core.vibrate(25);
        Core.speak(b.getAttribute('data-sil'));
      });

      gruposEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-grp]');
        if (!b) return;
        Core.vibrate(25);
        idx = Number(b.getAttribute('data-grp')) || 0;
        render();
        const g = grupos[idx];
        Core.speak(`${g.silabas.join(', ')}. ${g.palavra}!`);
      });

      body.querySelector('#jk-fala-ouvir').addEventListener('click', () => {
        Core.vibrate(30);
        const g = grupos[idx];
        Core.speak(`Repita comigo: ${g.silabas.join('... ')}! ${g.palavra}!`);
      });

      body.querySelector('#jk-fala-repetir').addEventListener('click', () => {
        Core.vibrate(35);
        const g = grupos[idx];
        if (global.AndroidOS && typeof global.AndroidOS.ouvir === 'function') {
          try { global.AndroidOS.ouvir(); } catch (_) {}
        }
        Core.toast(`Ouvindo: ${g.label}... 🎤`);
        clearTimeout(this._timer);
        this._timer = setTimeout(() => {
          addStar();
          Core.toast('Muito bem! +1 estrela ⭐');
          Core.speak(`Parabéns! Você falou ${g.silabas.join(' ')} direitinho!`);
        }, 900);
      });

      render();
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     2. LETRAS (VOGAIS + TRAÇADO NO CANVAS)
     ========================================================================== */
  Screens.letras = {
    id: 'letras',
    _cleanupDraw: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const vogais = [
        { letra: 'A', cor: '#0057B9', dica: 'A de Abelha! 🐝' },
        { letra: 'E', cor: '#00835A', dica: 'E de Elefante! 🐘' },
        { letra: 'I', cor: '#C2185B', dica: 'I de Índio! 🪶' },
        { letra: 'O', cor: '#855300', dica: 'O de Ovo! 🥚' },
        { letra: 'U', cor: '#6D28D9', dica: 'U de Uva! 🍇' },
      ];
      let atual = vogais[0];

      const body = Core.renderSubScreen(container, {
        title: 'Letras',
        badge: '🔤 A-U',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-letras-dica" class="jk-edu-speech">A de Abelha! 🐝</div>
          <div id="jk-letras-row" style="display:grid; grid-template-columns:repeat(5,1fr); gap:8px;">
            ${vogais.map((v, i) => `
              <button type="button" class="jk-btn-3d ${i === 0 ? 'jk-btn-primary' : 'jk-btn-sun'}" data-v="${i}" style="min-height:74px; padding:6px; font-size:1.85rem;">
                ${v.letra}
              </button>
            `).join('')}
          </div>
          <div class="jk-canvas-box" style="background:#FFFFFF; border-color:var(--jk-primary);">
            <canvas id="jk-letras-canvas" width="360" height="280"></canvas>
          </div>
          <button type="button" id="jk-letras-limpar" class="jk-btn-3d jk-btn-berry jk-edu-btn" style="width:100%;">
            🧹 Limpar Traço
          </button>
        `,
      });

      const canvas = body.querySelector('#jk-letras-canvas');
      const ctx2d = canvas.getContext('2d');
      const dicaEl = body.querySelector('#jk-letras-dica');

      const drawGuide = () => {
        ctx2d.fillStyle = '#FFFFFF';
        ctx2d.fillRect(0, 0, canvas.width, canvas.height);
        ctx2d.save();
        ctx2d.fillStyle = '#DCE8F8';
        ctx2d.font = '900 200px Nunito, Segoe UI, sans-serif';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(atual.letra, canvas.width / 2, canvas.height / 2 + 10);
        ctx2d.strokeStyle = '#9BB8E8';
        ctx2d.lineWidth = 3;
        ctx2d.setLineDash([8, 8]);
        ctx2d.strokeText(atual.letra, canvas.width / 2, canvas.height / 2 + 10);
        ctx2d.restore();
      };

      this._cleanupDraw = bindCanvasDraw(canvas, () => ({ color: atual.cor, size: 16 }));

      body.querySelector('#jk-letras-row').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-v]');
        if (!b) return;
        Core.vibrate(25);
        const i = Number(b.getAttribute('data-v')) || 0;
        atual = vogais[i];
        body.querySelectorAll('[data-v]').forEach((btn, idxBtn) => {
          btn.classList.toggle('jk-btn-primary', idxBtn === i);
          btn.classList.toggle('jk-btn-sun', idxBtn !== i);
        });
        dicaEl.textContent = atual.dica;
        drawGuide();
        Core.speak(atual.dica);
      });

      body.querySelector('#jk-letras-limpar').addEventListener('click', () => {
        Core.vibrate(25);
        drawGuide();
        Core.toast('Quadro limpo!');
      });

      drawGuide();
    },
    unmount() {
      if (this._cleanupDraw) this._cleanupDraw();
      this._cleanupDraw = null;
    },
  };

  /* ==========================================================================
     3. CONTAR DEDINHOS (1 A 10 + CÂMERA OPCIONAL)
     ========================================================================== */
  Screens.contar_dedos = {
    id: 'contar_dedos',
    _stream: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const nomes = ['', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez'];
      let num = 1;

      const body = Core.renderSubScreen(container, {
        title: 'Contar Dedinhos',
        badge: '🖐️ 1-10',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sun-container); border-color:var(--jk-secondary-container);">
            <div id="jk-dedos-num" style="font-size:4.5rem; font-weight:900; line-height:1; color:var(--jk-on-sun-container);">1</div>
            <div id="jk-dedos-nome" style="font-size:1.5rem; font-weight:900;">Um</div>
            <div id="jk-dedos-stars" style="font-size:2rem; line-height:1.3; min-height:68px;">⭐</div>
          </div>
          <div class="jk-grid-2">
            <button type="button" id="jk-dedos-menos" class="jk-btn-3d jk-btn-berry jk-edu-btn" style="font-size:1.8rem;">-1</button>
            <button type="button" id="jk-dedos-mais" class="jk-btn-3d jk-btn-listening jk-edu-btn" style="font-size:1.8rem;">+1</button>
          </div>
          <div class="jk-grid-2">
            <button type="button" id="jk-dedos-ouvir" class="jk-btn-3d jk-btn-primary jk-edu-btn">Ouvir 🔊</button>
            <button type="button" id="jk-dedos-cam" class="jk-btn-3d jk-btn-grape jk-edu-btn">Câmera 📷</button>
          </div>
          <div id="jk-dedos-cam-box" class="jk-card" style="display:none; padding:8px;">
            <video id="jk-dedos-video" autoplay playsinline muted style="width:100%; border-radius:16px; max-height:200px; object-fit:cover;"></video>
          </div>
        `,
      });

      const numEl = body.querySelector('#jk-dedos-num');
      const nomeEl = body.querySelector('#jk-dedos-nome');
      const starsEl = body.querySelector('#jk-dedos-stars');
      const camBox = body.querySelector('#jk-dedos-cam-box');
      const videoEl = body.querySelector('#jk-dedos-video');

      const render = (falar) => {
        numEl.textContent = String(num);
        nomeEl.textContent = nomes[num];
        starsEl.textContent = '⭐'.repeat(num);
        if (falar) Core.speak(`Número ${nomes[num]}! ${num} estrelinhas!`);
      };

      body.querySelector('#jk-dedos-menos').addEventListener('click', () => {
        Core.vibrate(25);
        num = num > 1 ? num - 1 : 10;
        render(true);
      });

      body.querySelector('#jk-dedos-mais').addEventListener('click', () => {
        Core.vibrate(25);
        num = num < 10 ? num + 1 : 1;
        render(true);
      });

      body.querySelector('#jk-dedos-ouvir').addEventListener('click', () => {
        Core.vibrate(25);
        render(true);
      });

      body.querySelector('#jk-dedos-cam').addEventListener('click', async () => {
        Core.vibrate(30);
        if (this._stream) {
          this.unmount();
          camBox.style.display = 'none';
          Core.toast('Câmera fechada');
          return;
        }
        if (global.AndroidOS && typeof global.AndroidOS.abrirCamera === 'function') {
          try {
            global.AndroidOS.abrirCamera();
            return;
          } catch (_) {}
        }
        try {
          if (global.navigator && global.navigator.mediaDevices && global.navigator.mediaDevices.getUserMedia) {
            this._stream = await global.navigator.mediaDevices.getUserMedia({ video: true });
            videoEl.srcObject = this._stream;
            camBox.style.display = 'flex';
            Core.speak('Mostre seus dedinhos na câmera!');
          } else {
            Core.toast('Câmera offline indisponível neste aparelho');
          }
        } catch (_) {
          Core.toast('Mostre os dedinhos aqui na frente! 🖐️');
          Core.speak('Mostre seus dedinhos com as mãos!');
        }
      });
    },
    unmount() {
      if (this._stream) {
        try {
          this._stream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        this._stream = null;
      }
    },
  };

  /* ==========================================================================
     4. PINTURA LIVRE
     ========================================================================== */
  Screens.pintura = {
    id: 'pintura',
    _cleanupDraw: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const cores = [
        { nome: 'Vermelho', hex: '#E53935' },
        { nome: 'Azul', hex: '#1E88E5' },
        { nome: 'Amarelo', hex: '#FDD835' },
        { nome: 'Verde', hex: '#43A047' },
        { nome: 'Roxo', hex: '#8E24AA' },
        { nome: 'Laranja', hex: '#FB8C00' },
      ];
      let corAtual = cores[0].hex;
      let borracha = false;

      const body = Core.renderSubScreen(container, {
        title: 'Pintura Mágica',
        badge: '🖌️ Arte',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-canvas-box" style="background:#FFFFFF;">
            <canvas id="jk-pintura-canvas" width="380" height="300"></canvas>
          </div>
          <div id="jk-pintura-cores" style="display:grid; grid-template-columns:repeat(3,1fr); justify-items:center; gap:10px;">
            ${cores.map((c, i) => `
              <button type="button" class="jk-color-dot ${i === 0 ? 'active' : ''}" data-c="${c.hex}" aria-label="${c.nome}" style="background:${c.hex};"></button>
            `).join('')}
          </div>
          <div class="jk-grid-3">
            <button type="button" id="jk-pintura-modo" class="jk-btn-3d jk-btn-primary jk-edu-btn" style="font-size:1rem;">🖌️ Pincel</button>
            <button type="button" id="jk-pintura-limpar" class="jk-btn-3d jk-btn-berry jk-edu-btn" style="font-size:1rem;">🧹 Limpar</button>
            <button type="button" id="jk-pintura-salvar" class="jk-btn-3d jk-btn-listening jk-edu-btn" style="font-size:1rem;">💾 Salvar</button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-pintura-canvas');
      const ctx2d = canvas.getContext('2d');
      const limparTela = () => {
        ctx2d.fillStyle = '#FFFFFF';
        ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      };
      limparTela();

      this._cleanupDraw = bindCanvasDraw(canvas, () => ({
        color: borracha ? '#FFFFFF' : corAtual,
        size: borracha ? 26 : 12,
      }));

      const modoBtn = body.querySelector('#jk-pintura-modo');
      body.querySelector('#jk-pintura-cores').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-c]');
        if (!b) return;
        Core.vibrate(20);
        corAtual = b.getAttribute('data-c');
        borracha = false;
        modoBtn.textContent = '🖌️ Pincel';
        body.querySelectorAll('.jk-color-dot').forEach((d) => d.classList.remove('active'));
        b.classList.add('active');
      });

      modoBtn.addEventListener('click', () => {
        Core.vibrate(20);
        borracha = !borracha;
        modoBtn.textContent = borracha ? '🧼 Borracha' : '🖌️ Pincel';
      });

      body.querySelector('#jk-pintura-limpar').addEventListener('click', () => {
        Core.vibrate(25);
        limparTela();
        Core.toast('Folha novinha! 📄');
      });

      body.querySelector('#jk-pintura-salvar').addEventListener('click', async () => {
        Core.vibrate(35);
        let dataUrl = '';
        try { dataUrl = canvas.toDataURL('image/png'); } catch (_) {}
        await Core.apiPost('/api/arte/salvar', { imagem: dataUrl, titulo: 'Arte Kids' }, { ok: true, local: true });
        Core.toast('Obra de arte salva! 🎨✨');
        Core.speak('Que desenho lindo! Salvei a sua pintura!');
      });
    },
    unmount() {
      if (this._cleanupDraw) this._cleanupDraw();
      this._cleanupDraw = null;
    },
  };

  /* ==========================================================================
     5. TECLADO MUSICAL (WEB AUDIO API)
     ========================================================================== */
  Screens.teclado_musical = {
    id: 'teclado_musical',
    _audioCtx: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const notas = [
        { nome: 'Dó', freq: 261.63, cor: '#E53935', ico: '🎵' },
        { nome: 'Ré', freq: 293.66, cor: '#FB8C00', ico: '🎶' },
        { nome: 'Mi', freq: 329.63, cor: '#FBC02D', ico: '✨' },
        { nome: 'Fá', freq: 349.23, cor: '#43A047', ico: '🌈' },
        { nome: 'Sol', freq: 392.00, cor: '#1E88E5', ico: '☀️' },
        { nome: 'Lá', freq: 440.00, cor: '#5E35B1', ico: '⭐' },
        { nome: 'Si', freq: 493.88, cor: '#D81B60', ico: '🦋' },
      ];

      const body = Core.renderSubScreen(container, {
        title: 'Piano Arco-Íris',
        badge: '🎹 Som',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-piano-nota" class="jk-edu-speech">Toque nas teclas coloridas! 🎹</div>
          <div id="jk-piano-keys" class="jk-piano-list">
            ${notas.map((n, i) => `
              <button type="button" class="jk-piano-key" data-k="${i}" style="background:${n.cor};">
                <span>${n.ico} ${n.nome}</span>
                <span>🔊</span>
              </button>
            `).join('')}
          </div>
        `,
      });

      const statusEl = body.querySelector('#jk-piano-nota');

      const playTone = (freq) => {
        try {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (!AudioCtx) return;
          if (!this._audioCtx) this._audioCtx = new AudioCtx();
          if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
          const now = this._audioCtx.currentTime;
          const osc = this._audioCtx.createOscillator();
          const gain = this._audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.32, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          osc.connect(gain);
          gain.connect(this._audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.48);
        } catch (_) {}
      };

      const keysBox = body.querySelector('#jk-piano-keys');
      keysBox.addEventListener('pointerdown', (ev) => {
        const b = ev.target.closest('[data-k]');
        if (!b) return;
        Core.vibrate(15);
        const n = notas[Number(b.getAttribute('data-k'))];
        if (!n) return;
        statusEl.textContent = `${n.ico} Nota ${n.nome}!`;
        playTone(n.freq);
      });
    },
    unmount() {
      if (this._audioCtx) {
        try { this._audioCtx.close(); } catch (_) {}
        this._audioCtx = null;
      }
    },
  };

  /* ==========================================================================
     6. SEMÁFORO DO TRÂNSITO
     ========================================================================== */
  Screens.semaforo = {
    id: 'semaforo',
    _interval: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const cores = ['vermelho', 'verde', 'amarelo'];
      let idx = 0;
      let auto = true;
      let estrelas = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Semáforo',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:#191B22; border-color:#444;">
            <div style="display:flex; flex-direction:column; gap:14px; align-items:center; padding:6px;">
              <button type="button" id="jk-sem-red" aria-label="Luz Vermelha" style="width:76px; height:76px; border-radius:9999px; border:4px solid #333; cursor:pointer;"></button>
              <button type="button" id="jk-sem-yel" aria-label="Luz Amarela" style="width:76px; height:76px; border-radius:9999px; border:4px solid #333; cursor:pointer;"></button>
              <button type="button" id="jk-sem-grn" aria-label="Luz Verde" style="width:76px; height:76px; border-radius:9999px; border:4px solid #333; cursor:pointer;"></button>
            </div>
          </div>
          <div id="jk-sem-msg" class="jk-edu-speech">Olhe a cor e escolha!</div>
          <div class="jk-grid-2">
            <button type="button" id="jk-sem-andar" class="jk-btn-3d jk-btn-listening jk-edu-btn">ANDAR 🟢</button>
            <button type="button" id="jk-sem-parar" class="jk-btn-3d jk-btn-berry jk-edu-btn">PARAR 🔴</button>
          </div>
          <button type="button" id="jk-sem-modo" class="jk-btn-3d jk-btn-sun jk-edu-btn" style="width:100%;">
            🔄 Modo Automático: Ligado
          </button>
        `,
      });

      const redEl = body.querySelector('#jk-sem-red');
      const yelEl = body.querySelector('#jk-sem-yel');
      const grnEl = body.querySelector('#jk-sem-grn');
      const msgEl = body.querySelector('#jk-sem-msg');
      const modoBtn = body.querySelector('#jk-sem-modo');

      const paint = () => {
        const c = cores[idx];
        redEl.style.background = c === 'vermelho' ? '#FF2A2A' : '#4A1818';
        redEl.style.boxShadow = c === 'vermelho' ? '0 0 24px #FF2A2A' : 'none';
        yelEl.style.background = c === 'amarelo' ? '#FFD600' : '#4A3F10';
        yelEl.style.boxShadow = c === 'amarelo' ? '0 0 24px #FFD600' : 'none';
        grnEl.style.background = c === 'verde' ? '#00E676' : '#103E26';
        grnEl.style.boxShadow = c === 'verde' ? '0 0 24px #00E676' : 'none';
      };

      const startCycle = () => {
        clearInterval(this._interval);
        if (!auto) return;
        this._interval = setInterval(() => {
          idx = (idx + 1) % cores.length;
          paint();
        }, 3200);
      };

      const responder = (acao) => {
        Core.vibrate(30);
        const c = cores[idx];
        const acertou = (c === 'verde' && acao === 'andar') || ((c === 'vermelho' || c === 'amarelo') && acao === 'parar');
        if (acertou) {
          estrelas += 1;
          updateTopBadge(container, `⭐ ${estrelas}`);
          const texto = c === 'verde' ? 'Muito bem! Sinal verde, pode andar!' : 'Isso! Sinal fechado, tem que parar!';
          msgEl.textContent = `🎉 ${texto}`;
          Core.speak(texto);
          Core.toast('+1 estrela! ⭐');
          idx = (idx + 1) % cores.length;
          paint();
        } else {
          const dica = c === 'verde' ? 'No verde a gente pode andar!' : 'No vermelho ou amarelo devemos parar!';
          msgEl.textContent = `👀 ${dica}`;
          Core.speak(dica);
        }
      };

      redEl.addEventListener('click', () => { idx = 0; paint(); Core.vibrate(20); });
      grnEl.addEventListener('click', () => { idx = 1; paint(); Core.vibrate(20); });
      yelEl.addEventListener('click', () => { idx = 2; paint(); Core.vibrate(20); });

      body.querySelector('#jk-sem-andar').addEventListener('click', () => responder('andar'));
      body.querySelector('#jk-sem-parar').addEventListener('click', () => responder('parar'));

      modoBtn.addEventListener('click', () => {
        Core.vibrate(20);
        auto = !auto;
        modoBtn.textContent = `🔄 Modo Automático: ${auto ? 'Ligado' : 'Manual'}`;
        if (auto) startCycle();
        else clearInterval(this._interval);
      });

      paint();
      startCycle();
    },
    unmount() {
      clearInterval(this._interval);
      this._interval = null;
    },
  };

  /* ==========================================================================
     7. CLIMA & ESTAÇÕES DO ANO
     ========================================================================== */
  Screens.clima_mundo = {
    id: 'clima_mundo',
    mount(container) {
      ensureStyles();
      const estacoes = [
        { nome: 'Verão', ico: '☀️', cor: 'var(--jk-sun-container)', dica: 'No verão faz calor! Vamos beber água e passar protetor solar!' },
        { nome: 'Outono', ico: '🍂', cor: 'var(--jk-berry-container)', dica: 'No outono as folhinhas caem das árvores e bate um ventinho!' },
        { nome: 'Inverno', ico: '❄️', cor: 'var(--jk-sky-container)', dica: 'No inverno faz friozinho! Hora de colocar casaco e meias quentinhas!' },
        { nome: 'Primavera', ico: '🌸', cor: 'var(--jk-mint-container)', dica: 'Na primavera nascem muitas flores coloridas e borboletas!' },
      ];

      const body = Core.renderSubScreen(container, {
        title: 'Clima e Mundo',
        badge: '🌤️ Hoje',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <div style="font-size:3.6rem; line-height:1;">⛅</div>
            <div id="jk-clima-hoje" style="font-size:1.5rem; font-weight:900; color:var(--jk-on-sky-container);">Hoje: 24° Agradável</div>
            <div id="jk-clima-dica" style="font-size:1.05rem; font-weight:800;">Toque em uma estação do ano!</div>
          </div>
          <div id="jk-clima-grid" class="jk-grid-2">
            ${estacoes.map((e, i) => `
              <button type="button" class="jk-tile-btn" data-est="${i}" style="background:${e.cor};">
                <span class="jk-tile-icon">${e.ico}</span>
                <span>${e.nome}</span>
              </button>
            `).join('')}
          </div>
        `,
      });

      const hojeEl = body.querySelector('#jk-clima-hoje');
      const dicaEl = body.querySelector('#jk-clima-dica');

      Core.apiGet('/api/state', null).then((data) => {
        if (data && data.clima && data.clima.temp_c !== undefined) {
          const cond = data.clima.condicao || 'Dia Lindo';
          hojeEl.textContent = `Hoje: ${Math.round(data.clima.temp_c)}° ${cond}`;
        }
      });

      body.querySelector('#jk-clima-grid').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-est]');
        if (!b) return;
        Core.vibrate(25);
        const est = estacoes[Number(b.getAttribute('data-est'))];
        if (!est) return;
        dicaEl.textContent = `${est.ico} ${est.dica}`;
        Core.speak(est.dica);
      });
    },
    unmount() {},
  };

  /* ==========================================================================
     8. MATEMÁTICA VISUAL (FRUTINHAS)
     ========================================================================== */
  Screens.matematica = {
    id: 'matematica',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const frutas = ['🍎', '🍌', '🍓', '🍊', '🍇'];
      let estrelas = 0;
      let respCerta = 3;

      const body = Core.renderSubScreen(container, {
        title: 'Contar Frutas',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-mint-container); border-color:var(--jk-tertiary); min-height:190px;">
            <div id="jk-mat-eq" style="font-size:2.3rem; font-weight:900; line-height:1.35;">🍎🍎 + 🍎 = ?</div>
            <div id="jk-mat-msg" style="font-size:1.1rem; font-weight:800; color:var(--jk-on-mint-container);">Quantas frutinhas temos ao todo?</div>
          </div>
          <div id="jk-mat-opcoes" class="jk-grid-3"></div>
          <button type="button" id="jk-mat-ouvir" class="jk-btn-3d jk-btn-primary jk-edu-btn" style="width:100%;">
            Ouvir Pergunta 🔊
          </button>
        `,
      });

      const eqEl = body.querySelector('#jk-mat-eq');
      const msgEl = body.querySelector('#jk-mat-msg');
      const opEl = body.querySelector('#jk-mat-opcoes');
      let a = 2;
      let b = 1;

      const novoDesafio = () => {
        const f = frutas[Math.floor(Math.random() * frutas.length)];
        a = 1 + Math.floor(Math.random() * 4);
        b = 1 + Math.floor(Math.random() * 4);
        respCerta = a + b;
        eqEl.textContent = `${f.repeat(a)} + ${f.repeat(b)} = ?`;
        msgEl.textContent = 'Toque no número certo!';

        const set = new Set([respCerta]);
        while (set.size < 3) {
          const cand = Math.max(1, respCerta + (Math.floor(Math.random() * 5) - 2));
          set.add(cand);
        }
        const lista = Array.from(set).sort((x, y) => x - y);
        opEl.innerHTML = lista.map((n) => `
          <button type="button" class="jk-btn-3d jk-btn-sun jk-edu-btn" data-ans="${n}" style="font-size:2.2rem;">
            ${n}
          </button>
        `).join('');
      };

      opEl.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-ans]');
        if (!btn) return;
        Core.vibrate(25);
        const val = Number(btn.getAttribute('data-ans'));
        if (val === respCerta) {
          estrelas += 1;
          updateTopBadge(container, `⭐ ${estrelas}`);
          msgEl.textContent = `🎉 Isso mesmo! ${a} + ${b} = ${respCerta}!`;
          Core.speak(`Parabéns! ${a} mais ${b} é igual a ${respCerta}!`);
          Core.toast('+1 estrela! ⭐');
          clearTimeout(this._timer);
          this._timer = setTimeout(novoDesafio, 1400);
        } else {
          msgEl.textContent = 'Quase! Conte as frutinhas com calma 😊';
          Core.speak('Vamos contar juntos mais uma vez!');
        }
      });

      body.querySelector('#jk-mat-ouvir').addEventListener('click', () => {
        Core.vibrate(25);
        Core.speak(`Quanto é ${a} mais ${b}?`);
      });

      novoDesafio();
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     9. CORES VIBRANTES
     ========================================================================== */
  Screens.cores = {
    id: 'cores',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const palette = [
        { nome: 'Vermelho', hex: '#E53935' },
        { nome: 'Azul', hex: '#1E88E5' },
        { nome: 'Amarelo', hex: '#FDD835' },
        { nome: 'Verde', hex: '#43A047' },
        { nome: 'Roxo', hex: '#8E24AA' },
        { nome: 'Laranja', hex: '#FB8C00' },
      ];
      let alvo = palette[0];
      let estrelas = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Cores',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-cores-prompt" class="jk-edu-speech" style="font-size:1.35rem;">Toque na cor Vermelho!</div>
          <div id="jk-cores-grid" class="jk-grid-2">
            ${palette.map((c, i) => `
              <button type="button" class="jk-tile-btn" data-cor="${i}" aria-label="${c.nome}" style="background:${c.hex}; border-color:rgba(0,0,0,0.2); min-height:96px;">
                <span style="background:rgba(255,255,255,0.9); padding:4px 12px; border-radius:9999px; font-size:1rem;">${c.nome}</span>
              </button>
            `).join('')}
          </div>
          <button type="button" id="jk-cores-ouvir" class="jk-btn-3d jk-btn-primary jk-edu-btn" style="width:100%;">
            Ouvir Cor 🔊
          </button>
        `,
      });

      const promptEl = body.querySelector('#jk-cores-prompt');

      const sortear = (falar) => {
        alvo = palette[Math.floor(Math.random() * palette.length)];
        promptEl.textContent = `Toque na cor ${alvo.nome}!`;
        if (falar) Core.speak(`Toque na cor ${alvo.nome}!`);
      };

      body.querySelector('#jk-cores-grid').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-cor]');
        if (!b) return;
        Core.vibrate(25);
        const c = palette[Number(b.getAttribute('data-cor'))];
        if (!c) return;
        if (c.nome === alvo.nome) {
          estrelas += 1;
          updateTopBadge(container, `⭐ ${estrelas}`);
          Core.toast(`Acertou! ${c.nome} ⭐`);
          Core.speak(`Muito bem! Essa é a cor ${c.nome}!`);
          clearTimeout(this._timer);
          this._timer = setTimeout(() => sortear(true), 1200);
        } else {
          Core.speak(`Essa é ${c.nome}. Procure a cor ${alvo.nome}!`);
        }
      });

      body.querySelector('#jk-cores-ouvir').addEventListener('click', () => {
        Core.vibrate(25);
        Core.speak(`Toque na cor ${alvo.nome}!`);
      });

      sortear(false);
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     10. RELÓGIO & ROTINAS
     ========================================================================== */
  Screens.relogio = {
    id: 'relogio',
    mount(container) {
      ensureStyles();
      const rotinas = [
        { nome: 'Acordar', ico: '☀️', hora: 7, min: 0, texto: 'Sete horas! Bom dia! Hora de acordar e escovar os dentes!' },
        { nome: 'Almoçar', ico: '🍽️', hora: 12, min: 0, texto: 'Meio-dia! Hora gostosa de almoçar comidas saudáveis!' },
        { nome: 'Brincar', ico: '🧸', hora: 16, min: 0, texto: 'Quatro horas da tarde! Hora de brincar e aprender!' },
        { nome: 'Dormir', ico: '🌙', hora: 20, min: 0, texto: 'Oito horas da noite! Boa noite, hora de descansar!' },
      ];

      const body = Core.renderSubScreen(container, {
        title: 'Relógio Amigo',
        badge: '⏰ 07:00',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <svg viewBox="0 0 200 200" style="width:170px; height:170px;" aria-hidden="true">
              <circle cx="100" cy="100" r="88" fill="#FFFFFF" stroke="#0057B9" stroke-width="8"/>
              <circle cx="100" cy="24" r="5" fill="#0057B9"/>
              <circle cx="176" cy="100" r="5" fill="#0057B9"/>
              <circle cx="100" cy="176" r="5" fill="#0057B9"/>
              <circle cx="24" cy="100" r="5" fill="#0057B9"/>
              <line id="jk-clk-hour" x1="100" y1="100" x2="100" y2="52" stroke="#0057B9" stroke-width="9" stroke-linecap="round" style="transition:transform 0.45s ease-out; transform-origin:100px 100px;"/>
              <line id="jk-clk-min" x1="100" y1="100" x2="100" y2="34" stroke="#FEA619" stroke-width="6" stroke-linecap="round" style="transition:transform 0.45s ease-out; transform-origin:100px 100px;"/>
              <circle cx="100" cy="100" r="8" fill="#C2185B"/>
            </svg>
            <div id="jk-clk-msg" style="font-size:1.15rem; font-weight:900; color:var(--jk-on-sky-container);">
              Toque em uma rotina abaixo!
            </div>
          </div>
          <div id="jk-clk-btns" class="jk-grid-2">
            ${rotinas.map((r, i) => `
              <button type="button" class="jk-tile-btn" data-rot="${i}">
                <span class="jk-tile-icon">${r.ico}</span>
                <span>${r.nome}</span>
              </button>
            `).join('')}
          </div>
        `,
      });

      const hourHand = body.querySelector('#jk-clk-hour');
      const minHand = body.querySelector('#jk-clk-min');
      const msgEl = body.querySelector('#jk-clk-msg');

      const setClock = (r, falar) => {
        const hDeg = ((r.hora % 12) * 30) + (r.min * 0.5);
        const mDeg = r.min * 6;
        hourHand.style.transform = `rotate(${hDeg}deg)`;
        minHand.style.transform = `rotate(${mDeg}deg)`;
        const hh = String(r.hora).padStart(2, '0');
        const mm = String(r.min).padStart(2, '0');
        updateTopBadge(container, `⏰ ${hh}:${mm}`);
        msgEl.textContent = `${r.ico} ${r.nome} (${hh}:${mm})`;
        if (falar) Core.speak(r.texto);
      };

      body.querySelector('#jk-clk-btns').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-rot]');
        if (!b) return;
        Core.vibrate(25);
        const r = rotinas[Number(b.getAttribute('data-rot'))];
        if (r) setClock(r, true);
      });

      setClock(rotinas[0], false);
    },
    unmount() {},
  };

  /* ==========================================================================
     11. ESPAÇO & PLANETAS
     ========================================================================== */
  Screens.espaco = {
    id: 'espaco',
    mount(container) {
      ensureStyles();
      const astros = [
        { nome: 'Sol', ico: '☀️', fato: 'O Sol é uma estrela gigante e quentinha que ilumina o nosso dia!' },
        { nome: 'Terra', ico: '🌍', fato: 'A Terra é o nosso planeta azul cheio de oceanos, florestas e bichinhos!' },
        { nome: 'Lua', ico: '🌙', fato: 'A Lua brilha no céu à noite e gira bem pertinho da Terra!' },
        { nome: 'Marte', ico: '🔴', fato: 'Marte é conhecido como o planeta vermelho por causa da sua poeira!' },
        { nome: 'Saturno', ico: '🪐', fato: 'Saturno tem anéis lindos feitos de gelo e poeira espacial!' },
        { nome: 'Júpiter', ico: '🟠', fato: 'Júpiter é o maior planeta de todo o Sistema Solar!' },
      ];

      const body = Core.renderSubScreen(container, {
        title: 'Espaço Sideral',
        badge: '🚀 Radar',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-radar-box">
            <div class="jk-radar-ring"><div class="jk-radar-sweep"></div></div>
            <div id="jk-esp-info" style="font-size:1.05rem; font-weight:800; line-height:1.3;">
              Radar Espacial Ativo! Toque em um astro para explorar!
            </div>
          </div>
          <div id="jk-esp-grid" class="jk-grid-2">
            ${astros.map((a, i) => `
              <button type="button" class="jk-tile-btn" data-ast="${i}" style="background:#0A1628; color:#FFFFFF; border-color:#1D6FE0;">
                <span class="jk-tile-icon">${a.ico}</span>
                <span>${a.nome}</span>
              </button>
            `).join('')}
          </div>
        `,
      });

      const infoEl = body.querySelector('#jk-esp-info');
      body.querySelector('#jk-esp-grid').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-ast]');
        if (!b) return;
        Core.vibrate(25);
        const a = astros[Number(b.getAttribute('data-ast'))];
        if (!a) return;
        infoEl.textContent = `${a.ico} ${a.nome}: ${a.fato}`;
        Core.speak(a.fato);
      });
    },
    unmount() {},
  };

  /* ==========================================================================
     12. LABORATÓRIO MALUCO
     ========================================================================== */
  Screens.laboratorio = {
    id: 'laboratorio',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const reacoes = [
        { nome: 'Arco-Íris', ico: '🌈', corA: '#FF4081', corB: '#00E5FF', msg: 'Uau! Misturamos as poções e nasceu um arco-íris brilhante!' },
        { nome: 'Bolhas Mágicas', ico: '🫧', corA: '#7C4DFF', corB: '#69F0AE', msg: 'Plop, plop! Muitas bolhas coloridas estão flutuando!' },
        { nome: 'Espuma Maluca', ico: '🧼', corA: '#FFD740', corB: '#FF6E40', msg: 'Fizzz! Virou uma espuma gigante super divertida!' },
      ];
      let idx = -1;

      const body = Core.renderSubScreen(container, {
        title: 'Laboratório',
        badge: '🔬 Química',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-grape-container); border-color:var(--jk-grape);">
            <div style="display:flex; align-items:center; justify-content:center; gap:24px; width:100%;">
              <svg viewBox="0 0 100 120" style="width:96px; height:114px;" aria-hidden="true">
                <path d="M38 12 H62 V40 L84 96 A12 12 0 0 1 73 112 H27 A12 12 0 0 1 16 96 L38 40 Z" fill="#FFFFFF" stroke="#4C1D95" stroke-width="5"/>
                <path id="jk-lab-liq1" d="M23 76 H77 L82 96 A10 10 0 0 1 73 108 H27 A10 10 0 0 1 18 96 Z" fill="#00E5FF"/>
              </svg>
              <div id="jk-lab-fx" style="font-size:3.2rem; line-height:1;">⚗️</div>
              <svg viewBox="0 0 100 120" style="width:96px; height:114px;" aria-hidden="true">
                <path d="M38 12 H62 V40 L84 96 A12 12 0 0 1 73 112 H27 A12 12 0 0 1 16 96 L38 40 Z" fill="#FFFFFF" stroke="#4C1D95" stroke-width="5"/>
                <path id="jk-lab-liq2" d="M23 76 H77 L82 96 A10 10 0 0 1 73 108 H27 A10 10 0 0 1 18 96 Z" fill="#FEA619"/>
              </svg>
            </div>
            <div id="jk-lab-msg" style="font-size:1.15rem; font-weight:900; color:var(--jk-on-grape-container);">
              Toque no botão para misturar as poções!
            </div>
          </div>
          <button type="button" id="jk-lab-mix" class="jk-btn-3d jk-btn-grape jk-edu-btn" style="width:100%; min-height:84px; font-size:1.5rem;">
            Misturar! 🧪
          </button>
        `,
      });

      const liq1 = body.querySelector('#jk-lab-liq1');
      const liq2 = body.querySelector('#jk-lab-liq2');
      const fxEl = body.querySelector('#jk-lab-fx');
      const msgEl = body.querySelector('#jk-lab-msg');

      body.querySelector('#jk-lab-mix').addEventListener('click', () => {
        Core.vibrate(35);
        idx = (idx + 1) % reacoes.length;
        const r = reacoes[idx];
        liq1.setAttribute('fill', r.corA);
        liq2.setAttribute('fill', r.corB);
        fxEl.textContent = r.ico;
        msgEl.textContent = `${r.nome}: ${r.msg}`;
        Core.toast(`Reação ${r.nome}! ${r.ico}`);
        Core.speak(r.msg);
      });
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     13. RECICLAGEM DIVERTIDA
     ========================================================================== */
  Screens.reciclagem = {
    id: 'reciclagem',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const itens = [
        { ico: '🍾', nome: 'Garrafa de Vidro', bin: 'vidro' },
        { ico: '📦', nome: 'Caixa de Papelão', bin: 'papel' },
        { ico: '🍌', nome: 'Casca de Banana', bin: 'organico' },
        { ico: '🥤', nome: 'Garrafa Plástica', bin: 'plastico' },
        { ico: '🥫', nome: 'Embalagem Plástica', bin: 'plastico' },
        { ico: '📰', nome: 'Jornal Velho', bin: 'papel' },
        { ico: '🫙', nome: 'Pote de Vidro', bin: 'vidro' },
        { ico: '🍎', nome: 'Resto de Maçã', bin: 'organico' },
      ];
      const lixeiras = [
        { id: 'papel', nome: 'Papel Azul', ico: '📘', bg: '#E3EEFF', bd: '#0057B9', fg: '#003B82' },
        { id: 'plastico', nome: 'Plástico Vermelho', ico: '📕', bg: '#FCE4EC', bd: '#C2185B', fg: '#880E4F' },
        { id: 'vidro', nome: 'Vidro Verde', ico: '📗', bg: '#DCFCE7', bd: '#006746', fg: '#005236' },
        { id: 'organico', nome: 'Orgânico Marrom', ico: '📙', bg: '#FFF3D6', bd: '#855300', fg: '#684000' },
      ];
      let idx = 0;
      let estrelas = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Reciclagem',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-mint-container); border-color:var(--jk-tertiary);">
            <div id="jk-rec-ico" class="jk-edu-big-emoji">🍾</div>
            <div id="jk-rec-nome" style="font-size:1.35rem; font-weight:900; color:var(--jk-on-mint-container);">Garrafa de Vidro</div>
            <div id="jk-rec-msg" style="font-size:1rem; font-weight:800;">Qual lixeira devemos usar?</div>
          </div>
          <div id="jk-rec-bins" class="jk-grid-2">
            ${lixeiras.map((l) => `
              <button type="button" class="jk-tile-btn" data-bin="${l.id}" style="background:${l.bg}; border-color:${l.bd}; color:${l.fg};">
                <span class="jk-tile-icon">${l.ico}</span>
                <span>${l.nome}</span>
              </button>
            `).join('')}
          </div>
        `,
      });

      const icoEl = body.querySelector('#jk-rec-ico');
      const nomeEl = body.querySelector('#jk-rec-nome');
      const msgEl = body.querySelector('#jk-rec-msg');

      const render = () => {
        const it = itens[idx];
        icoEl.textContent = it.ico;
        nomeEl.textContent = it.nome;
        msgEl.textContent = 'Toque na lixeira certa!';
      };

      body.querySelector('#jk-rec-bins').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-bin]');
        if (!b) return;
        Core.vibrate(25);
        const escolha = b.getAttribute('data-bin');
        const atual = itens[idx];
        if (escolha === atual.bin) {
          estrelas += 1;
          updateTopBadge(container, `⭐ ${estrelas}`);
          msgEl.textContent = '🎉 Muito bem! Natureza feliz!';
          Core.toast('Reciclou certinho! ♻️⭐');
          Core.speak(`Parabéns! ${atual.nome} vai para essa lixeira!`);
          clearTimeout(this._timer);
          this._timer = setTimeout(() => {
            idx = (idx + 1) % itens.length;
            render();
          }, 1200);
        } else {
          msgEl.textContent = 'Ops! Tente outra cor de lixeira 😊';
          Core.speak('Vamos tentar outra lixeira para ajudar o planeta!');
        }
      });

      render();
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     14. DETETIVE (2 CENAS EMPILHADAS TOP/BOTTOM COM 3 DIFERENÇAS)
     ========================================================================== */
  Screens.detetive = {
    id: 'detetive',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      let nivel = 0;
      let achados = new Set();

      const niveis = [
        {
          titulo: 'Cena 1: Jardim Secreto',
          diffs: [
            { id: 'd1', x: 18, y: 24, ico: '⭐', nome: 'Estrelinha no céu' },
            { id: 'd2', x: 52, y: 66, ico: '🐞', nome: 'Joaninha na grama' },
            { id: 'd3', x: 82, y: 34, ico: '🦋', nome: 'Borboleta azul' },
          ],
          bg: 'linear-gradient(180deg, #87CEFA 0%, #87CEFA 55%, #66BB6A 55%, #43A047 100%)',
          fixos: [
            { x: 16, y: 22, ico: '☀️' },
            { x: 48, y: 40, ico: '🌳' },
            { x: 78, y: 66, ico: '🏠' },
          ],
        },
        {
          titulo: 'Cena 2: Fundo do Mar',
          diffs: [
            { id: 'd1', x: 20, y: 30, ico: '🦀', nome: 'Caranguejo' },
            { id: 'd2', x: 54, y: 25, ico: '🌟', nome: 'Estrela do mar' },
            { id: 'd3', x: 80, y: 68, ico: '🐚', nome: 'Concha mágica' },
          ],
          bg: 'linear-gradient(180deg, #29B6F6 0%, #0277BD 75%, #FFE082 75%, #FFD54F 100%)',
          fixos: [
            { x: 35, y: 50, ico: '🐠' },
            { x: 70, y: 35, ico: '🐙' },
            { x: 18, y: 70, ico: '🪸' },
          ],
        },
      ];

      const body = Core.renderSubScreen(container, {
        title: 'Detetive Visual',
        badge: '🔍 0/3',
        backTo: 'jogos',
        bodyHtml: `
          <div id="jk-det-info" class="jk-edu-speech">Encontre 3 segredos na cena de baixo!</div>
          <div style="display:flex; flex-direction:column; gap:12px;">
            <div class="jk-card" style="padding:8px; gap:4px;">
              <div style="font-size:0.9rem; font-weight:900;">Cena Original (Cima)</div>
              <div id="jk-det-top" style="position:relative; width:100%; height:170px; border-radius:16px; overflow:hidden; border:2px solid var(--jk-primary);"></div>
            </div>
            <div class="jk-card" style="padding:8px; gap:4px;">
              <div style="font-size:0.9rem; font-weight:900;">Toque nas 3 diferenças (Baixo)</div>
              <div id="jk-det-bot" style="position:relative; width:100%; height:170px; border-radius:16px; overflow:hidden; border:2px solid var(--jk-berry);"></div>
            </div>
          </div>
        `,
      });

      const topEl = body.querySelector('#jk-det-top');
      const botEl = body.querySelector('#jk-det-bot');
      const infoEl = body.querySelector('#jk-det-info');

      const render = () => {
        const nv = niveis[nivel];
        achados = new Set();
        updateTopBadge(container, '🔍 0/3');
        infoEl.textContent = `${nv.titulo}: ache 3 diferenças embaixo!`;
        topEl.style.background = nv.bg;
        botEl.style.background = nv.bg;

        const fixoHtml = nv.fixos.map((f) => `
          <span style="position:absolute; left:${f.x}%; top:${f.y}%; transform:translate(-50%,-50%); font-size:2.4rem; pointer-events:none;">${f.ico}</span>
        `).join('');

        topEl.innerHTML = fixoHtml;
        botEl.innerHTML = fixoHtml + nv.diffs.map((d) => `
          <button type="button" data-diff="${d.id}" aria-label="${d.nome}" style="position:absolute; left:${d.x}%; top:${d.y}%; transform:translate(-50%,-50%); width:72px; height:72px; border-radius:9999px; border:3px dashed transparent; background:transparent; font-size:2.3rem; cursor:pointer; display:flex; align-items:center; justify-content:center;">
            ${d.ico}
          </button>
        `).join('');
      };

      botEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-diff]');
        if (!b) return;
        const id = b.getAttribute('data-diff');
        if (achados.has(id)) return;
        Core.vibrate(30);
        achados.add(id);
        b.style.borderColor = '#00E676';
        b.style.background = 'rgba(255,255,255,0.45)';
        updateTopBadge(container, `🔍 ${achados.size}/3`);
        const nv = niveis[nivel];
        const found = nv.diffs.find((x) => x.id === id);
        if (found) Core.speak(`Achou! ${found.nome}!`);
        if (achados.size === 3) {
          infoEl.textContent = '🎉 Detetive estrela! Achou tudo!';
          Core.toast('3 de 3! Próxima cena! 🕵️⭐');
          clearTimeout(this._timer);
          this._timer = setTimeout(() => {
            nivel = (nivel + 1) % niveis.length;
            render();
          }, 1500);
        }
      });

      render();
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     15. FORMAS & XADREZ SIMPLIFICADO (4x4)
     ========================================================================== */
  Screens.formas_xadrez = {
    id: 'formas_xadrez',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      let aba = 'formas';
      let estrelas = 0;

      const formas = [
        { id: 'circulo', nome: 'Círculo', svg: '<circle cx="50" cy="50" r="36" fill="#1E88E5"/>' },
        { id: 'quadrado', nome: 'Quadrado', svg: '<rect x="16" y="16" width="68" height="68" rx="8" fill="#43A047"/>' },
        { id: 'triangulo', nome: 'Triângulo', svg: '<polygon points="50,12 88,84 12,84" fill="#FB8C00"/>' },
        { id: 'estrela', nome: 'Estrela', svg: '<polygon points="50,10 61,38 92,38 67,56 76,86 50,68 24,86 33,56 8,38 39,38" fill="#FDD835" stroke="#855300" stroke-width="3"/>' },
      ];
      let alvoForma = formas[0];

      const pecas = [
        { id: 'rei', nome: 'Rei', ico: '👑', pos: { r: 2, c: 1 }, dica: 'O Rei anda um passinho para qualquer lado!' },
        { id: 'cavalo', nome: 'Cavalo', ico: '🐴', pos: { r: 3, c: 1 }, dica: 'O Cavalo pula em formato de L, igual um saltinho!' },
        { id: 'torre', nome: 'Torre', ico: '🏰', pos: { r: 3, c: 0 }, dica: 'A Torre anda reto para frente, para trás e para os lados!' },
      ];
      let pecaAtual = pecas[0];
      let pecaPos = { ...pecaAtual.pos };

      const body = Core.renderSubScreen(container, {
        title: 'Formas & Xadrez',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-tabs">
            <button type="button" id="jk-fx-tab-f" class="jk-tab-btn active" style="min-height:72px;">🔷 Formas</button>
            <button type="button" id="jk-fx-tab-x" class="jk-tab-btn" style="min-height:72px;">♟️ Xadrez</button>
          </div>
          <div id="jk-fx-content"></div>
        `,
      });

      const contentEl = body.querySelector('#jk-fx-content');
      const tabF = body.querySelector('#jk-fx-tab-f');
      const tabX = body.querySelector('#jk-fx-tab-x');

      const isValidMove = (r, c) => {
        const dr = Math.abs(r - pecaPos.r);
        const dc = Math.abs(c - pecaPos.c);
        if (dr === 0 && dc === 0) return false;
        if (pecaAtual.id === 'rei') return dr <= 1 && dc <= 1;
        if (pecaAtual.id === 'torre') return dr === 0 || dc === 0;
        if (pecaAtual.id === 'cavalo') return (dr === 2 && dc === 1) || (dr === 1 && dc === 2);
        return false;
      };

      const renderFormas = () => {
        contentEl.innerHTML = `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <svg viewBox="0 0 100 100" style="width:110px; height:110px;" aria-hidden="true">${alvoForma.svg}</svg>
            <div id="jk-fx-fmsg" style="font-size:1.2rem; font-weight:900;">Qual forma combina com ${alvoForma.nome}?</div>
          </div>
          <div id="jk-fx-fgrid" class="jk-grid-2" style="margin-top:14px;">
            ${formas.map((f, i) => `
              <button type="button" class="jk-tile-btn" data-f="${i}">
                <svg viewBox="0 0 100 100" style="width:56px; height:56px;" aria-hidden="true">${f.svg}</svg>
                <span>${f.nome}</span>
              </button>
            `).join('')}
          </div>
        `;
        contentEl.querySelector('#jk-fx-fgrid').addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-f]');
          if (!b) return;
          Core.vibrate(25);
          const f = formas[Number(b.getAttribute('data-f'))];
          if (!f) return;
          if (f.id === alvoForma.id) {
            estrelas += 1;
            updateTopBadge(container, `⭐ ${estrelas}`);
            Core.toast(`Acertou! ${f.nome} ⭐`);
            Core.speak(`Muito bem! Você encontrou o ${f.nome}!`);
            clearTimeout(this._timer);
            this._timer = setTimeout(() => {
              alvoForma = formas[Math.floor(Math.random() * formas.length)];
              renderFormas();
            }, 900);
          } else {
            Core.speak(`Esse é o ${f.nome}. Procure o ${alvoForma.nome}!`);
          }
        });
      };

      const renderXadrez = () => {
        let cellsHtml = '';
        for (let r = 0; r < 4; r += 1) {
          for (let c = 0; c < 4; c += 1) {
            const isLight = (r + c) % 2 === 0;
            const isSel = pecaPos.r === r && pecaPos.c === c;
            const valid = isValidMove(r, c);
            const cls = `jk-chess-cell ${isLight ? 'light' : 'dark'} ${isSel ? 'selected' : ''} ${valid ? 'valid' : ''}`;
            cellsHtml += `<button type="button" class="${cls}" data-r="${r}" data-c="${c}">${isSel ? pecaAtual.ico : (valid ? '🟢' : '')}</button>`;
          }
        }
        contentEl.innerHTML = `
          <div class="jk-edu-speech" style="margin-bottom:12px;">${pecaAtual.ico} ${pecaAtual.nome}: ${pecaAtual.dica}</div>
          <div id="jk-chess-board" class="jk-chess-grid">${cellsHtml}</div>
          <div id="jk-chess-pecas" class="jk-grid-3" style="margin-top:12px;">
            ${pecas.map((p, i) => `
              <button type="button" class="jk-btn-3d ${p.id === pecaAtual.id ? 'jk-btn-primary' : 'jk-btn-sun'} jk-edu-btn" data-p="${i}" style="font-size:1rem;">
                ${p.ico} ${p.nome}
              </button>
            `).join('')}
          </div>
        `;
        contentEl.querySelector('#jk-chess-board').addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-r]');
          if (!b) return;
          const r = Number(b.getAttribute('data-r'));
          const c = Number(b.getAttribute('data-c'));
          if (isValidMove(r, c)) {
            Core.vibrate(25);
            pecaPos = { r, c };
            estrelas += 1;
            updateTopBadge(container, `⭐ ${estrelas}`);
            Core.speak(`${pecaAtual.nome} pulou certinho!`);
            renderXadrez();
          }
        });
        contentEl.querySelector('#jk-chess-pecas').addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-p]');
          if (!b) return;
          Core.vibrate(25);
          pecaAtual = pecas[Number(b.getAttribute('data-p'))];
          pecaPos = { ...pecaAtual.pos };
          Core.speak(pecaAtual.dica);
          renderXadrez();
        });
      };

      tabF.addEventListener('click', () => {
        Core.vibrate(20);
        aba = 'formas';
        tabF.classList.add('active');
        tabX.classList.remove('active');
        renderFormas();
      });

      tabX.addEventListener('click', () => {
        Core.vibrate(20);
        aba = 'xadrez';
        tabX.classList.add('active');
        tabF.classList.remove('active');
        Core.speak(pecaAtual.dica);
        renderXadrez();
      });

      renderFormas();
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };

  /* ==========================================================================
     16. DATAS ESPECIAIS
     ========================================================================== */
  Screens.datas = {
    id: 'datas',
    mount(container) {
      ensureStyles();
      const festas = [
        { nome: 'Natal', ico: '🎄', historia: 'No Natal celebramos o amor, a família reunida e luzes brilhantes na árvore!' },
        { nome: 'Páscoa', ico: '🐰', historia: 'Na Páscoa comemoramos a alegria, a amizade e procuramos ovinhos escondidos!' },
        { nome: 'Dia das Crianças', ico: '🧸', historia: 'Dia das Crianças é dia de brincar muito, sorrir e imaginar aventuras incríveis!' },
        { nome: 'Aniversário', ico: '🎂', historia: 'No aniversário cantamos parabéns e agradecemos por mais um ano de vida!' },
        { nome: 'Meio Ambiente', ico: '🌱', historia: 'No Dia do Meio Ambiente cuidamos das árvores, dos rios e de todos os bichinhos!' },
        { nome: 'Brasil', ico: '🇧🇷', historia: 'O Brasil é o nosso país cheio de florestas, praias lindas, música e alegria!' },
      ];

      const body = Core.renderSubScreen(container, {
        title: 'Datas Especiais',
        badge: '🎉 Festas',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sun-container); border-color:var(--jk-secondary-container);">
            <div id="jk-dat-ico" class="jk-edu-big-emoji">🇧🇷</div>
            <div id="jk-dat-msg" style="font-size:1.1rem; font-weight:800; color:var(--jk-on-sun-container);">
              Toque em uma data para ouvir a história!
            </div>
          </div>
          <div id="jk-dat-grid" class="jk-grid-2">
            ${festas.map((f, i) => `
              <button type="button" class="jk-tile-btn" data-festa="${i}">
                <span class="jk-tile-icon">${f.ico}</span>
                <span>${f.nome}</span>
              </button>
            `).join('')}
          </div>
        `,
      });

      const icoEl = body.querySelector('#jk-dat-ico');
      const msgEl = body.querySelector('#jk-dat-msg');

      body.querySelector('#jk-dat-grid').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-festa]');
        if (!b) return;
        Core.vibrate(25);
        const f = festas[Number(b.getAttribute('data-festa'))];
        if (!f) return;
        icoEl.textContent = f.ico;
        msgEl.textContent = `${f.nome}: ${f.historia}`;
        Core.speak(f.historia);
      });
    },
    unmount() {},
  };

  /* ==========================================================================
     17. TREINO DE TOQUE (ARENA DE BOLHAS & ESTRELAS)
     ========================================================================== */
  Screens.treino_toque = {
    id: 'treino_toque',
    _interval: null,
    _audioCtx: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const cores = ['#FF4081', '#00B0FF', '#00E676', '#FFD600', '#7C4DFF', '#FF6D00'];
      const icons = ['⭐', '🫧', '🌟', '🎈'];
      let pontos = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Toque Mágico',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-edu-speech">Estoure as bolhas e estrelas com o dedo! 🎯</div>
          <div id="jk-toque-arena" class="jk-touch-arena"></div>
        `,
      });

      const arena = body.querySelector('#jk-toque-arena');

      const playPop = () => {
        try {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (!AudioCtx) return;
          if (!this._audioCtx) this._audioCtx = new AudioCtx();
          if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
          const now = this._audioCtx.currentTime;
          const osc = this._audioCtx.createOscillator();
          const gain = this._audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(920, now + 0.08);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          osc.connect(gain);
          gain.connect(this._audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.13);
        } catch (_) {}
      };

      const spawn = () => {
        if (!arena || arena.children.length >= 6) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'jk-bubble-target';
        const cor = cores[Math.floor(Math.random() * cores.length)];
        const ico = icons[Math.floor(Math.random() * icons.length)];
        const maxX = Math.max(20, (arena.clientWidth || 300) - 88);
        const maxY = Math.max(20, (arena.clientHeight || 340) - 88);
        btn.style.background = cor;
        btn.style.left = `${8 + Math.floor(Math.random() * maxX)}px`;
        btn.style.top = `${8 + Math.floor(Math.random() * maxY)}px`;
        btn.textContent = ico;
        btn.setAttribute('aria-label', 'Estourar bolha');
        arena.appendChild(btn);
      };

      arena.addEventListener('pointerdown', (ev) => {
        const b = ev.target.closest('.jk-bubble-target');
        if (!b) return;
        Core.vibrate(20);
        playPop();
        b.remove();
        pontos += 1;
        updateTopBadge(container, `⭐ ${pontos}`);
        if (pontos % 5 === 0) Core.speak(`Uau! ${pontos} pontos!`);
        spawn();
      });

      spawn();
      spawn();
      spawn();
      this._interval = setInterval(spawn, 1100);
    },
    unmount() {
      clearInterval(this._interval);
      this._interval = null;
      if (this._audioCtx) {
        try { this._audioCtx.close(); } catch (_) {}
        this._audioCtx = null;
      }
    },
  };

  /* ==========================================================================
     18. CARTÕES MÁGICOS (LEITNER VISUAL)
     ========================================================================== */
  Screens.cartoes_magicos = {
    id: 'cartoes_magicos',
    _timer: null,
    mount(container) {
      this.unmount();
      ensureStyles();
      const deck = [
        { ico: '🦁', nome: 'Leão', box: 1 },
        { ico: '🚗', nome: 'Carro', box: 1 },
        { ico: '🌳', nome: 'Árvore', box: 1 },
        { ico: '🦋', nome: 'Borboleta', box: 1 },
        { ico: '🚂', nome: 'Trem', box: 1 },
        { ico: '🌻', nome: 'Girassol', box: 1 },
      ];
      let idx = 0;
      let estrelas = 0;

      const body = Core.renderSubScreen(container, {
        title: 'Cartões Mágicos',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-grape-container); border-color:var(--jk-grape);">
            <div id="jk-cm-box" class="jk-pill jk-pill-sky" style="min-height:36px;">Caixa Leitner 1</div>
            <div id="jk-cm-ico" class="jk-edu-big-emoji">🦁</div>
            <div id="jk-cm-prompt" style="font-size:1.2rem; font-weight:900; color:var(--jk-on-grape-container);">
              Toque em Ouvir e ache a figura igual!
            </div>
          </div>
          <button type="button" id="jk-cm-ouvir" class="jk-btn-3d jk-btn-primary jk-edu-btn" style="width:100%;">
            Ouvir Cartão 🔊
          </button>
          <div id="jk-cm-opcoes" class="jk-grid-2"></div>
        `,
      });

      const boxEl = body.querySelector('#jk-cm-box');
      const icoEl = body.querySelector('#jk-cm-ico');
      const promptEl = body.querySelector('#jk-cm-prompt');
      const opEl = body.querySelector('#jk-cm-opcoes');

      const render = () => {
        const atual = deck[idx];
        let outroIdx = Math.floor(Math.random() * deck.length);
        if (outroIdx === idx) outroIdx = (idx + 1) % deck.length;
        const outro = deck[outroIdx];
        const par = Math.random() > 0.5 ? [atual, outro] : [outro, atual];

        boxEl.textContent = `Caixa Leitner ${atual.box}`;
        icoEl.textContent = atual.ico;
        promptEl.textContent = `Onde está: ${atual.nome}?`;

        opEl.innerHTML = par.map((c) => `
          <button type="button" class="jk-tile-btn" data-cm="${Core.esc(c.nome)}" style="min-height:124px;">
            <span style="font-size:3.6rem; line-height:1;">${c.ico}</span>
            <span>${Core.esc(c.nome)}</span>
          </button>
        `).join('');
      };

      opEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-cm]');
        if (!b) return;
        Core.vibrate(25);
        const atual = deck[idx];
        const escNome = b.getAttribute('data-cm');
        if (escNome === atual.nome) {
          atual.box = Math.min(3, atual.box + 1);
          estrelas += 1;
          updateTopBadge(container, `⭐ ${estrelas}`);
          Core.toast(`Acertou! Subiu para Caixa ${atual.box} ⭐`);
          Core.speak(`Muito bem! Esse é o ${atual.nome}!`);
          clearTimeout(this._timer);
          this._timer = setTimeout(() => {
            idx = (idx + 1) % deck.length;
            render();
          }, 1000);
        } else {
          atual.box = 1;
          boxEl.textContent = 'Caixa Leitner 1';
          Core.speak(`Vamos tentar de novo! Procure o ${atual.nome}!`);
        }
      });

      body.querySelector('#jk-cm-ouvir').addEventListener('click', () => {
        Core.vibrate(25);
        const atual = deck[idx];
        Core.speak(`Este cartão é ${atual.nome}! Onde está ${atual.nome}?`);
      });

      render();
    },
    unmount() {
      clearTimeout(this._timer);
      this._timer = null;
    },
  };
})(window);

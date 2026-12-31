/*
 * Nobi Kids — Jogos Arcade em Canvas (extraído de hud_principal.js)
 * Corrida Turbo, Defensor Galáctico, Reator Arkanoid, Jetpack Repulsor e Circuito Neon.
 */
// =========================================================================
// NOVO JOGO 3: CORRIDA TURBO STARK 
// =========================================================================
let turboRacingState = {
  active: false,
  carLane: 1, // 0: esquerda, 1: centro, 2: direita
  carX: 190,
  carY: 240,
  carColor: '#ef4444',
  carModelName: 'Vermelho',
  speed: 6,
  distance: 1000,
  coins: 0,
  score: 0,
  nitro: 80,
  isNitro: false,
  roadOffset: 0,
  items: [],
  particles: [],
  finished: false,
  wobble: 0
};
let turboAnimId = null;
let turboKeyHandler = null;

function openTurboRacingGame() {
  pushModalScreen('🏎️ CORRIDA TURBO STARK', (body) => {
    playTone(523, 100);
    setTimeout(() => playTone(659, 100), 100);
    setTimeout(() => playTone(784, 150), 200);
    const crianca = nomeDaCrianca();
    speak(`Motores roncando, ${crianca}! Use as setas ou toque na pista para desviar dos cones, pegar moedas e acelerar com o Nitro Turbo!`);
    renderTurboRacingBody(body);
  }, true, () => encerrarCorridaTurbo());
}

function encerrarCorridaTurbo() {
  if (turboAnimId) {
    cancelAnimationFrame(turboAnimId);
    turboAnimId = null;
  }
  if (turboKeyHandler) {
    window.removeEventListener('keydown', turboKeyHandler);
    turboKeyHandler = null;
  }
  if (turboRacingState) {
    turboRacingState.active = false;
    turboRacingState.items = [];
    turboRacingState.particles = [];
  }
}

function renderTurboRacingBody(body) {
  encerrarCorridaTurbo();

  turboRacingState = {
    active: true,
    paused: false,
    carLane: 1,
    carX: 190,
    carY: 236,
    carColor: '#ef4444',
    carModelName: 'Vermelho',
    speedLevel: 'facil',
    speed: 5.0,
    baseSpeed: 5.0,
    distanceTraveled: 0,
    nextMilestone: 500,
    coins: 0,
    score: 0,
    nitro: 85,
    isNitro: false,
    roadOffset: 0,
    items: [],
    particles: [],
    finished: false,
    wobble: 0
  };

  body.innerHTML = `
    <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">

      <!-- COLUNA ESQUERDA: PISTA DE CORRIDA CANVAS 2D -->
      <div style="background:var(--t-breu, #020914); border:2.5px solid var(--t-neon, #00f0ff); border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(var(--t-neon-rgb, 0,240,255),0.25); position:relative;">

        <canvas id="turbo-track-canvas" width="370" height="280" style="background:var(--t-noite, #0a0f1d); border-radius:10px; border:2px solid var(--t-linha, #1e3a5f); cursor:pointer; width:100%; max-width:370px;"></canvas>

        <!-- CONTROLES TÁTEIS RÁPIDOS INFERIORES -->
        <div style="display:flex; width:100%; gap:8px; margin-top:6px;">
          <button type="button" class="big-btn" style="flex:1; background:var(--t-cor, #0284c7); padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverCarroTurbo(-1)">
            ◀ ESQUERDA
          </button>
          <button type="button" class="big-btn" id="btn-turbo-nitro" style="flex:1.2; background:linear-gradient(135deg, #f97316 0%, #ef4444 100%); padding:8px 0; font-size:1.05rem; font-weight:900; box-shadow:0 0 12px rgba(249,115,22,0.5);" onclick="ativarNitroTurbo()">
            🔥 NITRO TURBO!
          </button>
          <button type="button" class="big-btn" style="flex:1; background:var(--t-cor, #0284c7); padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverCarroTurbo(1)">
            DIREITA ▶
          </button>
        </div>
      </div>

      <!-- COLUNA DIREITA: PAINEL DE INSTRUMENTOS STARK -->
      <div style="display:flex; flex-direction:column; justify-content:space-between; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">

        <!-- HEADER DO PAINEL -->
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:1.05rem; font-weight:900; color:var(--t-neon, #00f0ff);">
            🏎️ Corrida
          </div>
          <span id="turbo-hud-speed" style="background:#065f46; color:#a7f3d0; border:1.5px solid #059669; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
            80 km/h
          </span>
        </div>

        <!-- SELETOR DE NÍVEL DE VELOCIDADE (SEMPRE INICIA NO MODO FÁCIL) -->
        <div>
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">⚡ Nível de Velocidade do Motor:</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn" id="btn-speed-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid var(--t-neon, #00f0ff); padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6);" onclick="setTurboSpeedLevel('facil')">
              🟢 Fácil (80 km/h)
            </button>
            <button type="button" class="btn" id="btn-speed-medio" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setTurboSpeedLevel('medio')">
              🟡 Veloz (140 km/h)
            </button>
            <button type="button" class="btn" id="btn-speed-turbo" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setTurboSpeedLevel('turbo')">
              🔴 Insano (220 km/h)
            </button>
          </div>
        </div>

        <!-- PLACAR: PISTA INFINITA (METROS PERCORRIDOS) E MOEDAS -->
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--t-noite, #031326); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px; text-align:center;">
            <div style="font-size:0.72rem; color:var(--t-apoio, #94a3b8); font-weight:800; text-transform:uppercase;">♾️ Pista Infinita:</div>
            <div id="turbo-hud-distance" style="font-size:1.25rem; font-weight:900; color:#facc15;">0m</div>
          </div>
          <div style="background:var(--t-noite, #031326); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px; text-align:center;">
            <div style="font-size:0.72rem; color:var(--t-apoio, #94a3b8); font-weight:800; text-transform:uppercase;">🪙 Moedas Coletadas:</div>
            <div id="turbo-hud-coins" style="font-size:1.25rem; font-weight:900; color:#4ade80;">0</div>
          </div>
        </div>

        <!-- BARRA DE ENERGIA DO NITRO -->
        <div>
          <div style="display:flex; justify-content:space-between; font-size:0.78rem; font-weight:800; color:#cbd5e1; margin-bottom:2px;">
            <span>⚡ Tanque de Nitro Arc:</span>
            <span id="turbo-hud-nitro-val">85%</span>
          </div>
          <div style="width:100%; height:12px; background:var(--t-noite, #041426); border-radius:8px; border:1px solid var(--t-linha, #1e3a63); overflow:hidden;">
            <div id="turbo-hud-nitro-bar" style="width:85%; height:100%; background:linear-gradient(90deg, var(--t-destaque, #38bdf8), #f59e0b, #ef4444); border-radius:8px; transition:width 0.2s;"></div>
          </div>
        </div>

        <!-- SELETOR DE CORES DO SUPER CARRO -->
        <div>
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:3px;">🎨 Cor da Máquina:</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn" style="flex:1; background:#ef4444; color:#fff; padding:5px 0; font-size:0.8rem; font-weight:900; border:2px solid #fff;" onclick="trocarCorCarroTurbo('#ef4444', 'Vermelho', this)">🔴</button>
            <button type="button" class="btn" style="flex:1; background:#0284c7; color:#fff; padding:5px 0; font-size:0.8rem; font-weight:900;" onclick="trocarCorCarroTurbo('#00f0ff', 'Azul Neon', this)">🔵</button>
            <button type="button" class="btn" style="flex:1; background:#eab308; color:#000; padding:5px 0; font-size:0.8rem; font-weight:900;" onclick="trocarCorCarroTurbo('#facc15', 'Relâmpago Ouro', this)">🟡</button>
            <button type="button" class="btn" style="flex:1; background:#10b981; color:#fff; padding:5px 0; font-size:0.8rem; font-weight:900;" onclick="trocarCorCarroTurbo('#10b981', 'Fênix Esmeralda', this)">🟢</button>
          </div>
        </div>

        <!-- AÇÕES RÁPIDAS: BUZINA & FINALIZAR COM TROFÉU -->
        <div style="display:flex; gap:6px;">
          <button type="button" class="big-btn" style="flex:1; background:var(--t-toque, #334155); font-size:0.82rem; font-weight:900; padding:7px 0;" onclick="tocarBuzinaTurbo()">
            📢 Buzinar!
          </button>
          <button type="button" class="big-btn" id="btn-turbo-pause" style="flex:1; background:#0f766e; font-size:0.82rem; font-weight:900; padding:7px 0;" onclick="togglePausarTurbo()">
            ⏸️ Pausar
          </button>
          <button type="button" class="big-btn" style="flex:1.2; background:linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color:#000; font-size:0.82rem; font-weight:900; padding:7px 0;" onclick="concluirCorridaTurbo()">
            🏆 Finalizar Recorde
          </button>
        </div>

      </div>

    </div>
  `;

  // Inicia motor gráfico Canvas
  iniciarLoopCanvasTurbo();
}

function setTurboSpeedLevel(level) {
  if (!turboRacingState) return;
  turboRacingState.speedLevel = level;
  const speeds = { facil: 5.0, medio: 7.8, turbo: 11.5 };
  turboRacingState.baseSpeed = speeds[level] || 5.0;
  turboRacingState.speed = turboRacingState.baseSpeed;
  playTone(587, 80);

  const labels = { facil: '80 km/h (Passeio Fácil)', medio: '140 km/h (Veloz)', turbo: '220 km/h (Super Turbo!)' };
  showToast(`🏎️ Velocidade: ${labels[level]}!`);
  const spdEl = document.getElementById('turbo-hud-speed');
  if (spdEl) {
    spdEl.textContent = `${Math.round(turboRacingState.speed * 16)} km/h`;
    if (level === 'facil') {
      spdEl.style.background = '#065f46';
      spdEl.style.color = '#a7f3d0';
      spdEl.style.borderColor = '#059669';
    } else if (level === 'medio') {
      spdEl.style.background = '#075985';
      spdEl.style.color = '#bae6fd';
      spdEl.style.borderColor = '#0284c7';
    } else {
      spdEl.style.background = '#7c2d12';
      spdEl.style.color = '#fed7aa';
      spdEl.style.borderColor = '#ea580c';
    }
  }

  ['facil', 'medio', 'turbo'].forEach(lvl => {
    const b = document.getElementById(`btn-speed-${lvl}`);
    if (b) {
      if (lvl === level) {
        b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
        b.style.color = '#fff';
        b.style.borderColor = 'var(--t-neon, #00f0ff)';
        b.style.boxShadow = '0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6)';
        b.style.fontWeight = '900';
      } else {
        b.style.background = 'var(--t-cartao2, #1e293b)';
        b.style.color = 'var(--t-apoio, #94a3b8)';
        b.style.borderColor = 'var(--t-linha, #334155)';
        b.style.boxShadow = 'none';
        b.style.fontWeight = '700';
      }
    }
  });
}

function togglePausarTurbo() {
  if (!turboRacingState || turboRacingState.finished) return;
  turboRacingState.paused = !turboRacingState.paused;
  playTone(440, 80);
  const b = document.getElementById('btn-turbo-pause');
  if (b) b.textContent = turboRacingState.paused ? '▶️ Continuar' : '⏸️ Pausar';
  showToast(turboRacingState.paused ? '⏸️ Jogo Pausado!' : '▶️ Corrida Retomada!');
}

function trocarCorCarroTurbo(cor, nome, btn) {
  if (!turboRacingState) return;
  turboRacingState.carColor = cor;
  turboRacingState.carModelName = nome;
  playTone(587, 80);
  showToast(`🏎️ Carro: ${nome}!`);
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('button').forEach(b => b.style.border = 'none');
    btn.style.border = '2px solid #fff';
  }
}

function moverCarroTurbo(delta) {
  if (!turboRacingState || turboRacingState.finished) return;
  playTone(440, 60, 'square');
  turboRacingState.carLane = Math.max(0, Math.min(2, turboRacingState.carLane + delta));
}

function ativarNitroTurbo() {
  if (!turboRacingState || turboRacingState.finished) return;
  if (turboRacingState.nitro < 10) {
    playTone(200, 150);
    showToast('⚡ Nitro vazio! Pegue as baterias na pista!');
    return;
  }
  turboRacingState.isNitro = true;
  playTone(350, 100);
  setTimeout(() => playTone(700, 200), 100);
  showToast('🚀 SUPER NITRO ATIVADO! VRUUUUM!');

  setTimeout(() => {
    if (turboRacingState) turboRacingState.isNitro = false;
  }, 3500);
}

function tocarBuzinaTurbo() {
  playTone(740, 100, 'square');
  setTimeout(() => playTone(880, 150, 'square'), 110);
  showToast('📢 Bi-bi! Sai da frente que a criança vem aí!');
}

function iniciarLoopCanvasTurbo() {
  const canvas = document.getElementById('turbo-track-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const laneX = [65, 185, 305];
  let spawnCounter = 0;

  // Eventos de Toque e Clique no Canvas para mudar de faixa instantaneamente
  canvas.onpointerdown = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const clickX = (ev.clientX - rect.left) * (canvas.width / rect.width);
    if (clickX < 125) turboRacingState.carLane = 0;
    else if (clickX < 245) turboRacingState.carLane = 1;
    else turboRacingState.carLane = 2;
    playTone(480, 50);
  };

  // Teclado Setas ← e → e Barra de Espaço
  turboKeyHandler = (e) => {
    if (!turboRacingState || !turboRacingState.active) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moverCarroTurbo(-1);
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moverCarroTurbo(1);
    else if (e.key === ' ' || e.key === 'ArrowUp') ativarNitroTurbo();
    else if (e.key === 'b' || e.key === 'h') tocarBuzinaTurbo();
  };
  window.addEventListener('keydown', turboKeyHandler);

  function loop() {
    if (!turboRacingState || !turboRacingState.active) return;

    const s = turboRacingState;
    const currentSpeed = s.isNitro ? 13 : s.speed;
    s.roadOffset = (s.roadOffset + currentSpeed) % 40;

    // Atualiza Nitro
    if (s.isNitro) {
      s.nitro = Math.max(0, s.nitro - 0.45);
      if (s.nitro <= 0) s.isNitro = false;
    }

    // Atualiza Distância Percorrida (Pista Infinita Contínua)
    if (!s.finished && !s.paused) {
      s.distanceTraveled += currentSpeed * 0.35;
      const distEl = document.getElementById('turbo-hud-distance');
      if (distEl) distEl.textContent = `${Math.round(s.distanceTraveled)}m`;

      const spdEl = document.getElementById('turbo-hud-speed');
      if (spdEl) spdEl.textContent = `${Math.round(currentSpeed * 18)} km/h`;

      const nValEl = document.getElementById('turbo-hud-nitro-val');
      const nBarEl = document.getElementById('turbo-hud-nitro-bar');
      if (nValEl) nValEl.textContent = `${Math.round(s.nitro)}%`;
      if (nBarEl) nBarEl.style.width = `${Math.round(s.nitro)}%`;

      // Marco alcançado a cada 500 metros
      if (s.distanceTraveled >= s.nextMilestone) {
        const marco = s.nextMilestone;
        s.nextMilestone += 500;
        playCelebrationFanfare();
        dispararChuvaCoracoes(25);
        showToast(`🏁 MARCO DE ${marco}m ALCANÇADO! +1 MOEDA! 🪙`);
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 1, motivo: 'marco_corrida_turbo' })
        }).catch(() => null);
        speak(`Sensacional! Você atingiu a incrível marca de ${marco} metros na pista infinita! Mais uma moeda no seu cofrinho!`);
      }
    }

    // Suaviza movimento lateral do carro
    const targetX = laneX[s.carLane];
    s.carX += (targetX - s.carX) * 0.22;

    // Gera novos itens na pista
    spawnCounter++;
    if (spawnCounter > (s.isNitro ? 22 : 38) && !s.finished) {
      spawnCounter = 0;
      const sortLane = Math.floor(Math.random() * 3);
      const r = Math.random();
      let tipo = 'coin';
      if (r < 0.58) tipo = 'coin';
      else if (r < 0.76) tipo = 'star';
      else if (r < 0.88) tipo = 'battery';
      else tipo = 'cone';
      s.items.push({ x: laneX[sortLane], y: -30, tipo: tipo, lane: sortLane });
    }

    // LIMPA TELA
    ctx.fillStyle = '#060d1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // DESENHA PISTA ASFALTO
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(15, 0, 340, canvas.height);

    // BORDAS NEON DA PISTA
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(15, -2, 340, canvas.height + 4);

    // FAIXAS DA PISTA
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 20]);
    ctx.lineDashOffset = -s.roadOffset;

    ctx.beginPath();
    ctx.moveTo(125, 0); ctx.lineTo(125, canvas.height);
    ctx.moveTo(245, 0); ctx.lineTo(245, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]); // Restaura traço contínuo

    // LINHA DE CHEGADA QUADRICULADA (quando faltam menos de 60m)
    if (s.distance < 60) {
      const finishY = 240 - (s.distance * 4);
      if (finishY >= 0 && finishY <= canvas.height) {
        for (let c = 0; c < 17; c++) {
          ctx.fillStyle = (c % 2 === 0) ? '#ffffff' : '#000000';
          ctx.fillRect(15 + (c * 20), finishY, 20, 14);
        }
      }
    }

    // DESENHA E ATUALIZA ITENS COLECIONÁVEIS
    for (let i = s.items.length - 1; i >= 0; i--) {
      const it = s.items[i];
      it.y += currentSpeed;

      // Se estiver no Nitro, atrai itens magneticamente
      if (s.isNitro && Math.hypot(it.x - s.carX, it.y - s.carY) < 130) {
        it.x += (s.carX - it.x) * 0.18;
      }

      // Renderiza o item
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (it.tipo === 'coin') {
        ctx.fillText('🪙', it.x, it.y);
      } else if (it.tipo === 'star') {
        ctx.fillText('⭐', it.x, it.y);
      } else if (it.tipo === 'battery') {
        ctx.fillText('🔋', it.x, it.y);
      } else if (it.tipo === 'cone') {
        ctx.fillText('⚠️', it.x, it.y);
      }

      // Colisão com o Carro
      if (Math.hypot(it.x - s.carX, it.y - s.carY) < 36 && !s.finished) {
        if (it.tipo === 'coin') {
          playTone(880, 70);
          s.coins++;
          s.score += 10;
          const cEl = document.getElementById('turbo-hud-coins');
          if (cEl) cEl.textContent = s.coins;
        } else if (it.tipo === 'star') {
          playTone(1046, 120);
          s.score += 50;
          showToast('⭐ Estrela! +50 Pts!');
        } else if (it.tipo === 'battery') {
          playTone(659, 100);
          s.nitro = Math.min(100, s.nitro + 35);
          showToast('🔋 Bateria Arc Recarregada!');
        } else if (it.tipo === 'cone') {
          if (s.isNitro) {
            playTone(400, 80);
            s.score += 20;
          } else {
            playTone(220, 120);
            s.wobble = 14;
            s.speed = 3;
            setTimeout(() => { if (s) s.speed = 6.5; }, 1000);
          }
        }
        s.items.splice(i, 1);
        continue;
      }

      // Remove itens que saíram da tela
      if (it.y > canvas.height + 40) {
        s.items.splice(i, 1);
      }
    }

    // DESENHA RASTRO DE FOGO NO NITRO (Otimizado Intel Atom: arco duplo sem Gaussian Blur)
    if (s.isNitro) {
      ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
      ctx.beginPath();
      ctx.arc(s.carX - 10, s.carY + 36, 9 + Math.random() * 4, 0, Math.PI * 2);
      ctx.arc(s.carX + 10, s.carY + 36, 9 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.carX - 10, s.carY + 32, 4, 0, Math.PI * 2);
      ctx.arc(s.carX + 10, s.carY + 32, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // DESENHA O SUPER CARRO STARK
    ctx.save();
    ctx.translate(s.carX + (s.wobble ? (Math.random() * 4 - 2) : 0), s.carY);
    if (s.wobble > 0) s.wobble--;

    // Faróis Dianteiros projetando luz amarela
    const gradLuz = ctx.createLinearGradient(0, -25, 0, -90);
    gradLuz.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
    gradLuz.addColorStop(1, 'rgba(254, 240, 138, 0.0)');
    ctx.fillStyle = gradLuz;
    ctx.beginPath();
    ctx.moveTo(-16, -24); ctx.lineTo(-32, -90); ctx.lineTo(32, -90); ctx.lineTo(16, -24);
    ctx.fill();

    // Chassi do Carro Esportivo
    ctx.fillStyle = s.carColor;
    ctx.beginPath();
    ctx.roundRect(-18, -26, 36, 52, [10, 10, 6, 6]);
    ctx.fill();
    ctx.strokeStyle = s.isNitro ? '#00f0ff' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = s.isNitro ? 2.5 : 1.5;
    ctx.stroke();

    // Para-brisa / Cockpit
    ctx.fillStyle = '#0b1329';
    ctx.beginPath();
    ctx.roundRect(-12, -14, 24, 20, 4);
    ctx.fill();

    // Reflexo de vidro no para-brisa
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-10, -12, 20, 16);

    // Aerofólio Traseiro
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-20, 22, 40, 5);

    // Rodas
    ctx.fillStyle = '#000000';
    ctx.fillRect(-22, -20, 5, 12);
    ctx.fillRect(17, -20, 5, 12);
    ctx.fillRect(-22, 10, 5, 12);
    ctx.fillRect(17, 10, 5, 12);

    ctx.restore();

    turboAnimId = requestAnimationFrame(loop);
  }

  turboAnimId = requestAnimationFrame(loop);
}

async function concluirCorridaTurbo() {
  if (!turboRacingState || turboRacingState.finished) return;
  turboRacingState.finished = true;

  playCelebrationFanfare();
  dispararChuvaCoracoes(60);

  const crianca = nomeDaCrianca();
  speak(`Sensacional, super ${crianca}! Você cruzou a linha de chegada em primeiro lugar e conquistou o Grande Troféu! Ganhou 3 moedas de ouro!`);
  showToast('🏆 GRANDE PRÊMIO CONQUISTADO! +3 MOEDAS!');

  // Bonificação real
  await fetch('/api/fichas/bonificar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quantidade: 3, motivo: 'corrida_turbo_stark' })
  }).catch(() => null);

  const pEl = document.getElementById('pote-fichas-val');
  if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 3;

  // Exibe Troféu na tela do canvas
  const canvas = document.getElementById('turbo-track-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = '64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏆', canvas.width / 2, 100);

    ctx.font = '900 20px sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText('GRANDE PRÊMIO STARK!', canvas.width / 2, 150);

    ctx.font = '800 15px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`Estrela da pista: ${crianca}`, canvas.width / 2, 180);
    ctx.fillText(`Distância Recorde: ${Math.round(turboRacingState.distanceTraveled)}m 🏁`, canvas.width / 2, 205);
    ctx.fillText(`Moedas Coletadas: ${turboRacingState.coins} 🪙`, canvas.width / 2, 230);

    ctx.fillStyle = '#00f0ff';
    ctx.fillText('+3 Moedas Extras no Pote!', canvas.width / 2, 255);
  }
}

// =========================================================================
// PÁGINA 8 - JOGO 1: DEFENSOR GALÁCTICO STARK (SHOOT 'EM UP ARCADE)
// =========================================================================
let galacticDefenderState = {
  active: false, paused: false, difficulty: 'facil',
  playerX: 185, playerY: 242, playerW: 38, playerH: 26, playerVx: 0,
  lives: 3, score: 0, coins: 0, wave: 1,
  turboCharge: 85, isTurbo: false,
  lasers: [], enemies: [], particles: [], drops: [], stars: [],
  lastFireTime: 0, autoFireTimer: 0
};
let galacticAnimId = null;
let galacticKeyHandler = null;

function openGalacticDefenderGame() {
  pushModalScreen('🚀 DEFENSOR GALÁCTICO STARK (TIRO ESPACIAL)', (body) => {
    playTone(523, 100);
    setTimeout(() => playTone(659, 100), 100);
    setTimeout(() => playTone(784, 150), 200);
    const crianca = nomeDaCrianca();
    speak(`Sistemas de tiro armados, ${crianca}! Mova a nave com as setas ou deslize na tela, destrua os drones alienígenas e dispare o Turbo Laser!`);
    renderGalacticDefenderBody(body);
  }, true, () => encerrarDefensorGalactico());
}

function encerrarDefensorGalactico() {
  if (galacticAnimId) { cancelAnimationFrame(galacticAnimId); galacticAnimId = null; }
  if (galacticKeyHandler) { window.removeEventListener('keydown', galacticKeyHandler); galacticKeyHandler = null; }
  if (galacticDefenderState) {
    galacticDefenderState.active = false;
    galacticDefenderState.enemies = [];
    galacticDefenderState.lasers = [];
    galacticDefenderState.drops = [];
    galacticDefenderState.particles = [];
  }
}

function setGalacticDifficulty(diff) {
  if (!galacticDefenderState) return;
  galacticDefenderState.difficulty = diff;
  playTone(587, 80);
  const labels = { facil: '🟢 Fácil (Drones Calmos)', medio: '🟡 Médio (Equilibrado)', dificil: '🔴 Difícil (Super Invasão!)' };
  showToast(`🚀 Dificuldade: ${labels[diff] || diff}!`);

  const vyFactors = { facil: 0.10, medio: 0.18, dificil: 0.28 };
  const baseVy = vyFactors[diff] || 0.10;
  if (galacticDefenderState.enemies) {
    galacticDefenderState.enemies.forEach(e => {
      e.vy = baseVy + (galacticDefenderState.wave * 0.03);
    });
  }

  ['facil', 'medio', 'dificil'].forEach(lvl => {
    const b = document.getElementById(`btn-galactic-diff-${lvl}`);
    if (b) {
      if (lvl === diff) {
        b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
        b.style.color = '#fff';
        b.style.borderColor = 'var(--t-neon, #00f0ff)';
        b.style.boxShadow = '0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6)';
        b.style.fontWeight = '900';
      } else {
        b.style.background = 'var(--t-cartao2, #1e293b)';
        b.style.color = 'var(--t-apoio, #94a3b8)';
        b.style.borderColor = 'var(--t-linha, #334155)';
        b.style.boxShadow = 'none';
        b.style.fontWeight = '700';
      }
    }
  });
}

function renderGalacticDefenderBody(body) {
  encerrarDefensorGalactico();

  galacticDefenderState = {
    active: true, paused: false, difficulty: 'facil',
    playerX: 185, playerY: 242, playerW: 38, playerH: 26, playerVx: 0,
    lives: 3, score: 0, coins: 0, wave: 1,
    turboCharge: 85, isTurbo: false,
    lasers: [], enemies: [], particles: [], drops: [], stars: [],
    lastFireTime: 0, autoFireTimer: 0
  };

  // Fundo estelar dinâmico
  for (let i = 0; i < 45; i++) {
    galacticDefenderState.stars.push({
      x: Math.random() * 370,
      y: Math.random() * 280,
      size: Math.random() * 2 + 1,
      speed: Math.random() * 3 + 1
    });
  }

  body.innerHTML = `
    <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">

      <!-- COLUNA ESQUERDA: CANVAS DE COMBATE ESPACIAL -->
      <div style="background:var(--t-breu, #020914); border:2.5px solid #ef4444; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(239,68,68,0.25); position:relative;">

        <canvas id="galactic-canvas" width="370" height="280" style="background:var(--t-breu, #050b18); border-radius:10px; border:2px solid var(--t-linha, #334155); cursor:crosshair; width:100%; max-width:370px;"></canvas>

        <!-- CONTROLES TÁTEIS RÁPIDOS INFERIORES -->
        <div style="display:flex; width:100%; gap:8px; margin-top:6px;">
          <button type="button" class="big-btn" style="flex:1; background:var(--t-cor, #0284c7); padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverNaveGalactica(-1)">
            ◀ ESQ
          </button>
          <button type="button" class="big-btn" id="btn-galactic-turbo" style="flex:1.4; background:linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding:8px 0; font-size:1.02rem; font-weight:900; box-shadow:0 0 12px rgba(239,68,68,0.5);" onclick="dispararLaserGalactico(true)">
            🔥 TURBO LASER!
          </button>
          <button type="button" class="big-btn" style="flex:1; background:var(--t-cor, #0284c7); padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverNaveGalactica(1)">
            DIR ▶
          </button>
        </div>
      </div>

      <!-- COLUNA DIREITA: PAINEL DE COMANDO TÁTICO STARK -->
      <div style="display:flex; flex-direction:column; justify-content:space-between; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:1.05rem; font-weight:900; color:#f87171;">
            🚀 Defensor Galáctico
          </div>
          <span id="galactic-hud-wave" style="background:#7f1d1d; color:#fecaca; border:1.5px solid #ef4444; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
            ONDA 1
          </span>
        </div>

        <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
        <div>
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">🎯 Nível de Dificuldade da Frota:</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn" id="btn-galactic-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid var(--t-neon, #00f0ff); padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6);" onclick="setGalacticDifficulty('facil')">
              🟢 Fácil
            </button>
            <button type="button" class="btn" id="btn-galactic-diff-medio" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setGalacticDifficulty('medio')">
              🟡 Médio
            </button>
            <button type="button" class="btn" id="btn-galactic-diff-dificil" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setGalacticDifficulty('dificil')">
              🔴 Difícil
            </button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">VIDAS STARK:</div>
            <div id="galactic-hud-lives" style="font-size:1.15rem; font-weight:900; color:#ef4444;">❤️❤️❤️</div>
          </div>
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">MOEDAS COLETADAS:</div>
            <div id="galactic-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
          </div>
        </div>

        <!-- BARRA DE RECARGA DO TURBO LASER -->
        <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:8px 10px;">
          <div style="display:flex; justify-content:space-between; font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">
            <span>⚡ Carga dos Canhões de Plasma:</span>
            <span id="galactic-turbo-pct" style="color:#ef4444; font-weight:900;">100%</span>
          </div>
          <div style="height:10px; background:var(--t-poco, #0f172a); border-radius:6px; overflow:hidden; border:1px solid var(--t-linha, #334155);">
            <div id="galactic-turbo-bar" style="width:100%; height:100%; background:linear-gradient(90deg, #f97316, #ef4444); border-radius:6px; transition:width 0.15s ease;"></div>
          </div>
        </div>

        <!-- PONTUAÇÃO & RECORDES -->
        <div style="background:var(--t-noite, #040f20); border:1.5px solid var(--t-linha, #334155); border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span style="font-size:0.78rem; color:var(--t-apoio, #94a3b8); font-weight:800;">PONTOS DE BATALHA:</span>
            <div id="galactic-hud-score" style="font-size:1.35rem; font-weight:900; color:var(--t-destaque, #38bdf8);">0 pts</div>
          </div>
          <button type="button" class="btn" style="background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); font-size:0.8rem; font-weight:800; border:1px solid var(--t-borda, #475569);" onclick="renderGalacticDefenderBody(document.getElementById('modal-body'))">
            🔄 Reiniciar Batalha
          </button>
        </div>

        <!-- INSTRUÇÕES RÁPIDAS -->
        <div style="background:var(--t-breu, #030c1b); border:1px dashed var(--t-linha, #334155); border-radius:10px; padding:6px 10px; font-size:0.76rem; color:var(--t-apoio, #94a3b8); line-height:1.3;">
          💡 <strong>Como Jogar:</strong> Use as setas ⬅️ ➡️ ou deslize o dedo na tela para mover a nave. Pressione <strong>ESPAÇO</strong> ou o botão vermelho para disparar o <strong>Turbo Laser</strong>! Elimine todos os drones para passar de onda e faturar moedas!
        </div>
      </div>
    </div>
  `;

  setupGalacticWave(1);

  // Suporte a mouse e toque direto no canvas
  const cvs = document.getElementById('galactic-canvas');
  if (cvs) {
    const updatePos = (clientX) => {
      const rect = cvs.getBoundingClientRect();
      const scale = cvs.width / rect.width;
      const x = (clientX - rect.left) * scale;
      galacticDefenderState.playerX = Math.max(20, Math.min(350, x));
    };
    cvs.addEventListener('mousemove', (e) => { if (galacticDefenderState.active) updatePos(e.clientX); });
    cvs.addEventListener('touchmove', (e) => {
      if (galacticDefenderState.active && e.touches.length > 0) {
        updatePos(e.touches[0].clientX);
        e.preventDefault();
      }
    }, { passive: false });
    cvs.addEventListener('click', () => dispararLaserGalactico(false));
  }

  // Teclado
  galacticKeyHandler = (e) => {
    if (!galacticDefenderState.active) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moverNaveGalactica(-1);
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moverNaveGalactica(1);
    else if (e.key === ' ' || e.key === 'Enter') { dispararLaserGalactico(true); e.preventDefault(); }
  };
  window.addEventListener('keydown', galacticKeyHandler);

  iniciarLoopGalactico();
}

function setupGalacticWave(w) {
  if (!galacticDefenderState || !galacticDefenderState.active) return;
  galacticDefenderState.wave = w;
  galacticDefenderState.enemies = [];
  const diff = galacticDefenderState.difficulty || 'facil';
  const baseVy = diff === 'facil' ? (0.10 + w * 0.03) : (diff === 'medio' ? (0.18 + w * 0.05) : (0.28 + w * 0.08));
  const cols = 6;
  const rows = diff === 'facil' ? Math.min(2, 1 + Math.floor(w / 3)) : Math.min(3, 1 + Math.floor(w / 2));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isBoss = (r === 0 && (c === 2 || c === 3));
      galacticDefenderState.enemies.push({
        x: 45 + c * 52,
        y: 35 + r * 38,
        baseX: 45 + c * 52,
        w: isBoss ? 38 : 30,
        h: isBoss ? 26 : 22,
        hp: isBoss ? (diff === 'facil' ? 2 : (2 + Math.floor(w / 2))) : 1,
        maxHp: isBoss ? (diff === 'facil' ? 2 : (2 + Math.floor(w / 2))) : 1,
        type: isBoss ? 'boss' : 'drone',
        color: isBoss ? '#ef4444' : (r % 2 === 0 ? '#38bdf8' : '#a855f7'),
        emoji: isBoss ? '👾' : '🛸',
        vy: baseVy
      });
    }
  }
  const wEl = document.getElementById('galactic-hud-wave');
  if (wEl) wEl.textContent = `ONDA ${w}`;
  playTone(587, 80);
}

function moverNaveGalactica(dir) {
  if (!galacticDefenderState.active) return;
  galacticDefenderState.playerX = Math.max(22, Math.min(348, galacticDefenderState.playerX + dir * 26));
  playTone(330, 25);
}

function dispararLaserGalactico(isTurbo = false) {
  if (!galacticDefenderState.active) return;
  const agora = Date.now();
  if (agora - galacticDefenderState.lastFireTime < 140) return;
  galacticDefenderState.lastFireTime = agora;

  const px = galacticDefenderState.playerX;
  const py = galacticDefenderState.playerY;

  if (isTurbo && galacticDefenderState.turboCharge >= 20) {
    galacticDefenderState.turboCharge = Math.max(0, galacticDefenderState.turboCharge - 25);
    // Rajada Tripla Turbo
    galacticDefenderState.lasers.push({ x: px, y: py - 12, vx: 0, vy: -10, isTurbo: true });
    galacticDefenderState.lasers.push({ x: px - 12, y: py - 8, vx: -2.2, vy: -9.5, isTurbo: true });
    galacticDefenderState.lasers.push({ x: px + 12, y: py - 8, vx: 2.2, vy: -9.5, isTurbo: true });
    playTone(988, 70);
  } else {
    // Tiro Duplo Normal
    galacticDefenderState.lasers.push({ x: px - 9, y: py - 10, vx: 0, vy: -9, isTurbo: false });
    galacticDefenderState.lasers.push({ x: px + 9, y: py - 10, vx: 0, vy: -9, isTurbo: false });
    playTone(740, 35);
  }
}

function iniciarLoopGalactico() {
  const canvas = document.getElementById('galactic-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let tick = 0;

  function loop() {
    if (!galacticDefenderState || !galacticDefenderState.active) return;
    tick++;

    // Auto-recarga de turbo
    if (tick % 6 === 0 && galacticDefenderState.turboCharge < 100) {
      galacticDefenderState.turboCharge = Math.min(100, galacticDefenderState.turboCharge + 1.2);
      const tBar = document.getElementById('galactic-turbo-bar');
      const tPct = document.getElementById('galactic-turbo-pct');
      if (tBar) tBar.style.width = `${Math.round(galacticDefenderState.turboCharge)}%`;
      if (tPct) tPct.textContent = `${Math.round(galacticDefenderState.turboCharge)}%`;
    }

    // Auto-disparo suave para crianças
    if (tick % 24 === 0) {
      dispararLaserGalactico(false);
    }

    // Atualiza estrelas
    galacticDefenderState.stars.forEach(s => {
      s.y += s.speed;
      if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
    });

    // Atualiza lasers
    for (let i = galacticDefenderState.lasers.length - 1; i >= 0; i--) {
      const l = galacticDefenderState.lasers[i];
      l.x += l.vx;
      l.y += l.vy;
      if (l.y < -10 || l.x < 0 || l.x > canvas.width) {
        galacticDefenderState.lasers.splice(i, 1);
      }
    }

    // Atualiza inimigos
    const osc = Math.sin(tick * 0.05) * 22;
    let todosMortos = true;
    for (let i = galacticDefenderState.enemies.length - 1; i >= 0; i--) {
      const e = galacticDefenderState.enemies[i];
      if (e.hp > 0) {
        todosMortos = false;
        e.x = e.baseX + osc;
        e.y += e.vy;

        // Colisão Inimigo vs Nave
        const distNave = Math.hypot(e.x - galacticDefenderState.playerX, e.y - galacticDefenderState.playerY);
        if (distNave < 26 || e.y > canvas.height - 15) {
          e.hp = 0;
          galacticDefenderState.lives--;
          playTone(180, 150);
          const lEl = document.getElementById('galactic-hud-lives');
          if (lEl) lEl.textContent = '❤️'.repeat(Math.max(0, galacticDefenderState.lives)) || '💀';
          if (galacticDefenderState.lives <= 0) {
            galacticDefenderState.lives = 3;
            showToast('🛡️ Escudo Reativado!');
            if (lEl) lEl.textContent = '❤️❤️❤️';
          }
        }

        // Colisão Laser vs Inimigo
        for (let j = galacticDefenderState.lasers.length - 1; j >= 0; j--) {
          const l = galacticDefenderState.lasers[j];
          if (Math.abs(l.x - e.x) < e.w / 2 && Math.abs(l.y - e.y) < e.h / 2) {
            galacticDefenderState.lasers.splice(j, 1);
            e.hp--;
            playTone(e.hp <= 0 ? 300 : 850, 40);

            // Partículas
            for (let p = 0; p < (e.hp <= 0 ? 10 : 4); p++) {
              galacticDefenderState.particles.push({
                x: e.x, y: e.y,
                vx: (Math.random() - 0.5) * 5,
                vy: (Math.random() - 0.5) * 5,
                color: e.color, life: 18
              });
            }

            if (e.hp <= 0) {
              galacticDefenderState.score += (e.type === 'boss' ? 80 : 30);
              const sEl = document.getElementById('galactic-hud-score');
              if (sEl) sEl.textContent = `${galacticDefenderState.score} pts`;

              // Drop de moeda (45% de chance)
              if (Math.random() < 0.45) {
                galacticDefenderState.drops.push({
                  x: e.x, y: e.y, vy: 1.8, type: 'coin'
                });
              }
            }
            break;
          }
        }
      }
    }

    // Atualiza drops de moedas
    for (let i = galacticDefenderState.drops.length - 1; i >= 0; i--) {
      const d = galacticDefenderState.drops[i];
      d.y += d.vy;
      // Coletou com a nave
      if (Math.hypot(d.x - galacticDefenderState.playerX, d.y - galacticDefenderState.playerY) < 26) {
        galacticDefenderState.coins++;
        galacticDefenderState.score += 50;
        playTone(880, 80);
        const cEl = document.getElementById('galactic-hud-coins');
        if (cEl) cEl.textContent = `🪙 ${galacticDefenderState.coins}`;
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 1, motivo: 'defensor_galactico_moeda' })
        }).catch(() => null);
        galacticDefenderState.drops.splice(i, 1);
      } else if (d.y > canvas.height) {
        galacticDefenderState.drops.splice(i, 1);
      }
    }

    // Próxima onda (Apenas se o jogo estiver ativo e tiver inimigos carregados)
    if (galacticDefenderState.active && galacticDefenderState.enemies && galacticDefenderState.enemies.length > 0 && todosMortos) {
      playCelebrationFanfare();
      showToast(`🌟 ONDA ${galacticDefenderState.wave} VENCIDA! +2 Moedas!`);
      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
      fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 2, motivo: 'defensor_galactico_onda' })
      }).catch(() => null);
      setupGalacticWave(galacticDefenderState.wave + 1);
    }

    renderGalacticCanvas(ctx, canvas);
    if (galacticDefenderState && galacticDefenderState.active) {
      galacticAnimId = requestAnimationFrame(loop);
    }
  }

  galacticAnimId = requestAnimationFrame(loop);
}

function renderGalacticCanvas(ctx, canvas) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Estrelas
  ctx.fillStyle = '#ffffff';
  galacticDefenderState.stars.forEach(s => {
    ctx.fillRect(s.x, s.y, s.size, s.size);
  });

  // Partículas
  for (let i = galacticDefenderState.particles.length - 1; i >= 0; i--) {
    const p = galacticDefenderState.particles[i];
    p.x += p.vx; p.y += p.vy; p.life--;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
    if (p.life <= 0) galacticDefenderState.particles.splice(i, 1);
  }

  // Drops de Moeda
  galacticDefenderState.drops.forEach(d => {
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🪙', d.x, d.y);
  });

  // Inimigos
  galacticDefenderState.enemies.forEach(e => {
    if (e.hp > 0) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.font = `${e.w}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.emoji, 0, 0);

      // Barra de HP para chefes
      if (e.type === 'boss' && e.maxHp > 1) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-16, -18, 32, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-16, -18, (e.hp / e.maxHp) * 32, 4);
      }
      ctx.restore();
    }
  });

  // Lasers
  galacticDefenderState.lasers.forEach(l => {
    ctx.fillStyle = l.isTurbo ? '#ef4444' : '#00f0ff';
    ctx.fillRect(l.x - (l.isTurbo ? 2.5 : 1.5), l.y - 10, l.isTurbo ? 5 : 3, 14);
  });

  // Nave do Jogador (Interceptor)
  const px = galacticDefenderState.playerX;
  const py = galacticDefenderState.playerY;

  ctx.save();
  ctx.translate(px, py);

  // Chamas dos propulsores traseiros
  ctx.fillStyle = Math.random() < 0.5 ? '#f97316' : '#eab308';
  ctx.beginPath();
  ctx.moveTo(-10, 12);
  ctx.lineTo(-6, 22 + Math.random() * 6);
  ctx.lineTo(-2, 12);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(2, 12);
  ctx.lineTo(6, 22 + Math.random() * 6);
  ctx.lineTo(10, 12);
  ctx.fill();

  // Corpo da nave
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(19, 12);
  ctx.lineTo(9, 8);
  ctx.lineTo(0, 12);
  ctx.lineTo(-9, 8);
  ctx.lineTo(-19, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit de vidro
  ctx.fillStyle = '#00f0ff';
  ctx.beginPath();
  ctx.ellipse(0, -2, 5, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Canhões de asa
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-16, -2, 3, 10);
  ctx.fillRect(13, -2, 3, 10);

  ctx.restore();
}

// =========================================================================
// PÁGINA 8 - JOGO 2: REATOR ARKANOID STARK (QUEBRA-BLOCOS ARCADE)
// =========================================================================
let arkanoidState = {
  active: false, paused: false, difficulty: 'facil',
  paddleX: 140, paddleY: 256, paddleW: 105, paddleH: 12,
  balls: [{ x: 185, y: 245, vx: 2.8, vy: -3.4, r: 6, isFire: false }],
  ballLaunched: false,
  bricks: [], powerups: [], particles: [],
  score: 0, coins: 0, lives: 3, level: 1,
  expandTimer: 0, fireTimer: 0
};
let arkanoidAnimId = null;
let arkanoidKeyHandler = null;

function openArkanoidStarkGame() {
  pushModalScreen('⚡ REATOR ARKANOID STARK (QUEBRA-BLOCOS)', (body) => {
    playTone(523, 100);
    setTimeout(() => playTone(659, 100), 100);
    setTimeout(() => playTone(784, 150), 200);
    const crianca = nomeDaCrianca();
    speak(`Reator quântico energizado, ${crianca}! Rebata a esfera na base magnética, destrua os blocos de vibranium e colete power-ups turbo!`);
    renderArkanoidBody(body);
  }, true, () => encerrarReatorArkanoid());
}

function encerrarReatorArkanoid() {
  if (arkanoidAnimId) { cancelAnimationFrame(arkanoidAnimId); arkanoidAnimId = null; }
  if (arkanoidKeyHandler) { window.removeEventListener('keydown', arkanoidKeyHandler); arkanoidKeyHandler = null; }
  if (arkanoidState) {
    arkanoidState.active = false;
    arkanoidState.bricks = [];
    arkanoidState.balls = [];
    arkanoidState.powerups = [];
    arkanoidState.particles = [];
  }
}

function setArkanoidDifficulty(diff) {
  if (!arkanoidState) return;
  arkanoidState.difficulty = diff;
  playTone(587, 80);
  const labels = { facil: '🟢 Fácil (Base Ampla 105px)', medio: '🟡 Médio (Base Padrão 80px)', dificil: '🔴 Difícil (Base Ágil 65px)' };
  showToast(`⚡ Matriz: ${labels[diff] || diff}!`);

  const paddleWidths = { facil: 105, medio: 80, dificil: 65 };
  arkanoidState.paddleW = paddleWidths[diff] || 105;

  if (!arkanoidState.ballLaunched && arkanoidState.balls.length > 0) {
    arkanoidState.balls[0].x = arkanoidState.paddleX + arkanoidState.paddleW / 2;
  }

  ['facil', 'medio', 'dificil'].forEach(lvl => {
    const b = document.getElementById(`btn-arkanoid-diff-${lvl}`);
    if (b) {
      if (lvl === diff) {
        b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
        b.style.color = '#fff';
        b.style.borderColor = 'var(--t-neon, #00f0ff)';
        b.style.boxShadow = '0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6)';
        b.style.fontWeight = '900';
      } else {
        b.style.background = 'var(--t-cartao2, #1e293b)';
        b.style.color = 'var(--t-apoio, #94a3b8)';
        b.style.borderColor = 'var(--t-linha, #334155)';
        b.style.boxShadow = 'none';
        b.style.fontWeight = '700';
      }
    }
  });
}

function renderArkanoidBody(body) {
  encerrarReatorArkanoid();

  arkanoidState = {
    active: true, paused: false, difficulty: 'facil',
    paddleX: 140, paddleY: 256, paddleW: 105, paddleH: 12,
    balls: [{ x: 185, y: 245, vx: 2.8, vy: -3.4, r: 6, isFire: false }],
    ballLaunched: false,
    bricks: [], powerups: [], particles: [],
    score: 0, coins: 0, lives: 3, level: 1,
    expandTimer: 0, fireTimer: 0
  };

  body.innerHTML = `
    <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">

      <!-- COLUNA ESQUERDA: CANVAS QUEBRA-BLOCOS -->
      <div style="background:var(--t-breu, #020914); border:2.5px solid var(--t-destaque, #06b6d4); border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(var(--t-brilho, 6,182,212),0.25); position:relative;">

        <canvas id="arkanoid-canvas" width="370" height="280" style="background:var(--t-breu, #060d1e); border-radius:10px; border:2px solid var(--t-linha, #1e3a5f); cursor:pointer; width:100%; max-width:370px;"></canvas>

        <!-- CONTROLES TÁTEIS RÁPIDOS INFERIORES -->
        <div style="display:flex; width:100%; gap:8px; margin-top:6px;">
          <button type="button" class="big-btn" style="flex:1; background:var(--t-cor, #0284c7); padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverRaqueteArkanoid(-1)">
            ◀ ESQ
          </button>
          <button type="button" class="big-btn" id="btn-arkanoid-launch" style="flex:1.4; background:linear-gradient(135deg, var(--t-destaque, #06b6d4) 0%, var(--t-cor, #0284c7) 100%); padding:8px 0; font-size:1.02rem; font-weight:900; box-shadow:0 0 12px rgba(var(--t-brilho, 6,182,212),0.5);" onclick="lancarEsferaArkanoid()">
            ⚡ LANÇAR / TURBO!
          </button>
          <button type="button" class="big-btn" style="flex:1; background:var(--t-cor, #0284c7); padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverRaqueteArkanoid(1)">
            DIR ▶
          </button>
        </div>
      </div>

      <!-- COLUNA DIREITA: PAINEL DO REATOR QUÂNTICO -->
      <div style="display:flex; flex-direction:column; justify-content:space-between; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:1.05rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
            ⚡ Reator Arkanoid
          </div>
          <span id="arkanoid-hud-level" style="background:var(--t-cartao2, #083344); color:var(--t-clarinho, #a5f3fc); border:1.5px solid var(--t-destaque, #06b6d4); padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
            MATRIZ 1
          </span>
        </div>

        <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
        <div>
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">⚡ Nível de Dificuldade da Matriz:</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn" id="btn-arkanoid-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid var(--t-neon, #00f0ff); padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6);" onclick="setArkanoidDifficulty('facil')">
              🟢 Fácil
            </button>
            <button type="button" class="btn" id="btn-arkanoid-diff-medio" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setArkanoidDifficulty('medio')">
              🟡 Médio
            </button>
            <button type="button" class="btn" id="btn-arkanoid-diff-dificil" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setArkanoidDifficulty('dificil')">
              🔴 Difícil
            </button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">ESFERAS / VIDAS:</div>
            <div id="arkanoid-hud-lives" style="font-size:1.15rem; font-weight:900; color:var(--t-destaque, #06b6d4);">🔵🔵🔵</div>
          </div>
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">MOEDAS COLETADAS:</div>
            <div id="arkanoid-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
          </div>
        </div>

        <!-- STATUS DE POWER-UPS ATIVOS -->
        <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:8px 10px;">
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">Cápsulas Coletadas:</div>
          <div id="arkanoid-powerup-status" style="font-size:0.85rem; font-weight:800; color:var(--t-destaque, #38bdf8);">
            ✨ Base Magnética Pronta
          </div>
        </div>

        <div style="background:var(--t-noite, #040f20); border:1.5px solid var(--t-linha, #334155); border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span style="font-size:0.78rem; color:var(--t-apoio, #94a3b8); font-weight:800;">ENERGIA LIBERADA:</span>
            <div id="arkanoid-hud-score" style="font-size:1.35rem; font-weight:900; color:#facc15;">0 pts</div>
          </div>
          <button type="button" class="btn" style="background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); font-size:0.8rem; font-weight:800; border:1px solid var(--t-borda, #475569);" onclick="renderArkanoidBody(document.getElementById('modal-body'))">
            🔄 Recarregar Matriz
          </button>
        </div>

        <div style="background:var(--t-breu, #030c1b); border:1px dashed var(--t-linha, #334155); border-radius:10px; padding:6px 10px; font-size:0.76rem; color:var(--t-apoio, #94a3b8); line-height:1.3;">
          💡 <strong>Como Jogar:</strong> Arraste o dedo ou use as setas ⬅️ ➡️ para mover a base. Aperte <strong>LANÇAR</strong> para soltar a esfera quântica. Destrua os blocos, pegue as cápsulas flutuantes e vença a matriz!
        </div>
      </div>
    </div>
  `;

  initArkanoidBricks(1);

  const cvs = document.getElementById('arkanoid-canvas');
  if (cvs) {
    const updatePaddle = (clientX) => {
      const rect = cvs.getBoundingClientRect();
      const scale = cvs.width / rect.width;
      const x = (clientX - rect.left) * scale;
      arkanoidState.paddleX = Math.max(0, Math.min(cvs.width - arkanoidState.paddleW, x - arkanoidState.paddleW / 2));
      if (!arkanoidState.ballLaunched && arkanoidState.balls.length > 0) {
        arkanoidState.balls[0].x = arkanoidState.paddleX + arkanoidState.paddleW / 2;
      }
    };
    cvs.addEventListener('mousemove', (e) => { if (arkanoidState.active) updatePaddle(e.clientX); });
    cvs.addEventListener('touchmove', (e) => {
      if (arkanoidState.active && e.touches.length > 0) {
        updatePaddle(e.touches[0].clientX);
        e.preventDefault();
      }
    }, { passive: false });
    cvs.addEventListener('click', () => lancarEsferaArkanoid());
  }

  arkanoidKeyHandler = (e) => {
    if (!arkanoidState.active) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moverRaqueteArkanoid(-1);
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moverRaqueteArkanoid(1);
    else if (e.key === ' ' || e.key === 'Enter') { lancarEsferaArkanoid(); e.preventDefault(); }
  };
  window.addEventListener('keydown', arkanoidKeyHandler);

  iniciarLoopArkanoid();
}

function initArkanoidBricks(lvl) {
  if (!arkanoidState || !arkanoidState.active) return;
  arkanoidState.level = lvl;
  arkanoidState.bricks = [];
  const cols = 7;
  const rows = Math.min(5, 2 + Math.floor(lvl / 2));
  const bW = 46;
  const bH = 15;
  const colors = ['#ef4444', '#f97316', '#facc15', '#10b981', '#06b6d4', '#8b5cf6'];
  const pts = [50, 40, 30, 20, 15, 10];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hasPower = Math.random() < 0.22;
      const pType = ['fire', 'expand', 'coin', 'multi'][Math.floor(Math.random() * 4)];
      arkanoidState.bricks.push({
        x: 10 + c * (bW + 4),
        y: 35 + r * (bH + 6),
        w: bW, h: bH,
        color: colors[r % colors.length],
        points: pts[r % pts.length],
        hp: (r === 0 && lvl > 1) ? 2 : 1,
        powerup: hasPower ? pType : null,
        alive: true
      });
    }
  }
  const lEl = document.getElementById('arkanoid-hud-level');
  if (lEl) lEl.textContent = `MATRIZ ${lvl}`;
}

function moverRaqueteArkanoid(dir) {
  if (!arkanoidState.active) return;
  const cvs = document.getElementById('arkanoid-canvas');
  const maxW = cvs ? cvs.width : 370;
  arkanoidState.paddleX = Math.max(0, Math.min(maxW - arkanoidState.paddleW, arkanoidState.paddleX + dir * 28));
  if (!arkanoidState.ballLaunched && arkanoidState.balls.length > 0) {
    arkanoidState.balls[0].x = arkanoidState.paddleX + arkanoidState.paddleW / 2;
  }
  playTone(380, 25);
}

function lancarEsferaArkanoid() {
  if (!arkanoidState.active) return;
  if (!arkanoidState.ballLaunched) {
    arkanoidState.ballLaunched = true;
    if (arkanoidState.balls.length > 0) {
      const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : (arkanoidState.difficulty === 'medio' ? -4.2 : -5.2);
      arkanoidState.balls[0].vy = vyInit;
      arkanoidState.balls[0].vx = (Math.random() - 0.5) * 3.2;
    }
    playTone(659, 80);
  } else {
    // Boost na velocidade atual se já estiver rolando
    playTone(880, 50);
  }
}

function iniciarLoopArkanoid() {
  const canvas = document.getElementById('arkanoid-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let tick = 0;

  function loop() {
    if (!arkanoidState || !arkanoidState.active) return;
    tick++;

    // Timers de powerup
    if (arkanoidState.expandTimer > 0) {
      arkanoidState.expandTimer--;
      if (arkanoidState.expandTimer <= 0) {
        const defaultW = arkanoidState.difficulty === 'facil' ? 105 : (arkanoidState.difficulty === 'medio' ? 80 : 65);
        arkanoidState.paddleW = defaultW;
      }
    }
    if (arkanoidState.fireTimer > 0) {
      arkanoidState.fireTimer--;
      if (arkanoidState.fireTimer <= 0) {
        arkanoidState.balls.forEach(b => b.isFire = false);
        const pEl = document.getElementById('arkanoid-powerup-status');
        if (pEl) pEl.textContent = '✨ Base Magnética Pronta';
      }
    }

    // Atualiza bolas
    if (arkanoidState.ballLaunched) {
      for (let i = arkanoidState.balls.length - 1; i >= 0; i--) {
        const b = arkanoidState.balls[i];
        b.x += b.vx;
        b.y += b.vy;

        // Paredes laterais
        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); playTone(440, 25); }
        if (b.x + b.r > canvas.width) { b.x = canvas.width - b.r; b.vx = -Math.abs(b.vx); playTone(440, 25); }
        // Teto
        if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); playTone(440, 25); }

        // Base Magnética (Paddle)
        const px = arkanoidState.paddleX;
        const py = arkanoidState.paddleY;
        const pw = arkanoidState.paddleW;
        const ph = arkanoidState.paddleH;

        if (b.y + b.r >= py && b.y - b.r <= py + ph && b.x >= px && b.x <= px + pw && b.vy > 0) {
          const hit = (b.x - (px + pw / 2)) / (pw / 2);
          b.vx = hit * 4.6;
          b.vy = -Math.abs(b.vy);
          playTone(550, 40);
        }

        // Colisão com Blocos
        let acertouBloco = false;
        for (let k = 0; k < arkanoidState.bricks.length; k++) {
          const br = arkanoidState.bricks[k];
          if (br.alive) {
            if (b.x + b.r >= br.x && b.x - b.r <= br.x + br.w &&
                b.y + b.r >= br.y && b.y - b.r <= br.y + br.h) {
              br.hp--;
              acertouBloco = true;
              playTone(600 + br.points * 6, 35);

              // Partículas
              for (let p = 0; p < 6; p++) {
                arkanoidState.particles.push({
                  x: br.x + br.w / 2, y: br.y + br.h / 2,
                  vx: (Math.random() - 0.5) * 4,
                  vy: (Math.random() - 0.5) * 4,
                  color: br.color, life: 16
                });
              }

              if (br.hp <= 0) {
                br.alive = false;
                arkanoidState.score += br.points;
                const sEl = document.getElementById('arkanoid-hud-score');
                if (sEl) sEl.textContent = `${arkanoidState.score} pts`;

                // Dropa powerup
                if (br.powerup) {
                  arkanoidState.powerups.push({
                    x: br.x + br.w / 2, y: br.y + br.h / 2,
                    vy: 2.2, type: br.powerup
                  });
                }
              }

              if (!b.isFire) {
                b.vy = -b.vy;
                break;
              }
            }
          }
        }

        // Caiu no chão
        if (b.y - b.r > canvas.height) {
          arkanoidState.balls.splice(i, 1);
        }
      }

      // Se perdeu todas as esferas
      if (arkanoidState.balls.length === 0) {
        arkanoidState.lives--;
        playTone(180, 150);
        const lEl = document.getElementById('arkanoid-hud-lives');
        if (lEl) lEl.textContent = '🔵'.repeat(Math.max(0, arkanoidState.lives)) || '💀';

        if (arkanoidState.lives <= 0) {
          arkanoidState.lives = 3;
          showToast('🛡️ Reator Quântico Recarregado!');
          if (lEl) lEl.textContent = '🔵🔵🔵';
        }
        arkanoidState.ballLaunched = false;
        const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : (arkanoidState.difficulty === 'medio' ? -4.2 : -5.2);
        arkanoidState.balls.push({
          x: arkanoidState.paddleX + arkanoidState.paddleW / 2,
          y: arkanoidState.paddleY - 10,
          vx: 2.8, vy: vyInit, r: 6, isFire: false
        });
      }
    }

    // Atualiza powerups
    for (let i = arkanoidState.powerups.length - 1; i >= 0; i--) {
      const pu = arkanoidState.powerups[i];
      pu.y += pu.vy;

      // Coleta com o paddle
      if (pu.y >= arkanoidState.paddleY && pu.y <= arkanoidState.paddleY + arkanoidState.paddleH &&
          pu.x >= arkanoidState.paddleX && pu.x <= arkanoidState.paddleX + arkanoidState.paddleW) {
        playTone(988, 100);
        const statusEl = document.getElementById('arkanoid-powerup-status');

        if (pu.type === 'expand') {
          arkanoidState.paddleW = 125;
          arkanoidState.expandTimer = 480;
          if (statusEl) statusEl.textContent = '🛡️ Super Base (Ampliada!)';
        } else if (pu.type === 'fire') {
          arkanoidState.fireTimer = 360;
          arkanoidState.balls.forEach(b => b.isFire = true);
          if (statusEl) statusEl.textContent = '🔥 Esfera Turbo Perfurante!';
        } else if (pu.type === 'multi') {
          const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : -4.2;
          arkanoidState.balls.push({
            x: arkanoidState.paddleX + arkanoidState.paddleW / 2,
            y: arkanoidState.paddleY - 10,
            vx: -3.2, vy: vyInit, r: 6, isFire: arkanoidState.fireTimer > 0
          });
          if (statusEl) statusEl.textContent = '⚡ Multi-Esferas Ativadas!';
        } else if (pu.type === 'coin') {
          arkanoidState.coins++;
          const cEl = document.getElementById('arkanoid-hud-coins');
          if (cEl) cEl.textContent = `🪙 ${arkanoidState.coins}`;
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 1, motivo: 'arkanoid_moeda' })
          }).catch(() => null);
        }
        arkanoidState.powerups.splice(i, 1);
      } else if (pu.y > canvas.height) {
        arkanoidState.powerups.splice(i, 1);
      }
    }

    // Verifica vitória de matriz (Apenas se o jogo estiver ativo e houver blocos)
    if (arkanoidState.active && arkanoidState.bricks && arkanoidState.bricks.length > 0) {
      const restamBlocos = arkanoidState.bricks.some(b => b.alive);
      if (!restamBlocos) {
        playCelebrationFanfare();
        showToast(`🌟 MATRIZ ${arkanoidState.level} CONCLUÍDA! +2 Moedas!`);
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'arkanoid_matriz' })
        }).catch(() => null);

        arkanoidState.ballLaunched = false;
        initArkanoidBricks(arkanoidState.level + 1);
        const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : (arkanoidState.difficulty === 'medio' ? -4.2 : -5.2);
        arkanoidState.balls = [{
          x: arkanoidState.paddleX + arkanoidState.paddleW / 2,
          y: arkanoidState.paddleY - 10,
          vx: 2.8, vy: vyInit, r: 6, isFire: false
        }];
      }
    }

    renderArkanoidCanvas(ctx, canvas);
    if (arkanoidState && arkanoidState.active) {
      arkanoidAnimId = requestAnimationFrame(loop);
    }
  }

  arkanoidAnimId = requestAnimationFrame(loop);
}

function renderArkanoidCanvas(ctx, canvas) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Partículas
  for (let i = arkanoidState.particles.length - 1; i >= 0; i--) {
    const p = arkanoidState.particles[i];
    p.x += p.vx; p.y += p.vy; p.life--;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
    if (p.life <= 0) arkanoidState.particles.splice(i, 1);
  }

  // Blocos de Vibranium
  arkanoidState.bricks.forEach(b => {
    if (b.alive) {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      if (b.powerup) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✨', b.x + b.w / 2, b.y + b.h - 3);
      }
    }
  });

  // Cápsulas Power-up caindo
  arkanoidState.powerups.forEach(pu => {
    ctx.save();
    ctx.translate(pu.x, pu.y);
    ctx.fillStyle = pu.type === 'fire' ? '#ef4444' : (pu.type === 'expand' ? '#00f0ff' : (pu.type === 'multi' ? '#a855f7' : '#facc15'));
    ctx.beginPath();
    ctx.roundRect(-10, -6, 20, 12, 6);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  });

  // Base Magnética (Paddle)
  const px = arkanoidState.paddleX;
  const py = arkanoidState.paddleY;
  const pw = arkanoidState.paddleW;
  const ph = arkanoidState.paddleH;

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 6);
  ctx.fill();
  ctx.stroke();

  // Linha de energia central da base
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(px + 4, py + ph / 2 - 1.5, pw - 8, 3);
  ctx.restore();

  // Esferas Quânticas
  arkanoidState.balls.forEach(b => {
    ctx.save();
    ctx.fillStyle = b.isFire ? '#ef4444' : '#00f0ff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  });
}

// =========================================================================
// PÁGINA 8 - JOGO 3: JETPACK REPULSOR STARK (VOO GRAVITACIONAL ARCADE)
// =========================================================================
let jetpackState = {
  active: false, paused: false, difficulty: 'facil',
  playerX: 65, playerY: 130, playerVy: 0,
  gravity: 0.20, thrust: -4.5, baseSpeed: 2.8, gateGap: 115,
  distance: 0, coins: 0, score: 0, shields: 3,
  turboTimer: 0, gates: [], particles: [], stars: [],
  nextMilestone: 200
};
let jetpackAnimId = null;
let jetpackKeyHandler = null;

function openJetpackStarkGame() {
  pushModalScreen('🦸‍♂️ JETPACK REPULSOR STARK (VOO GRAVITACIONAL)', (body) => {
    playTone(523, 100);
    setTimeout(() => playTone(659, 100), 100);
    setTimeout(() => playTone(784, 150), 200);
    const crianca = nomeDaCrianca();
    speak(`Propulsores ativados, ${crianca}! Toque na tela para voar contra a gravidade, passe pelos portais e pegue os anéis turbo!`);
    renderJetpackBody(body);
  }, true, () => encerrarJetpackStark());
}

function encerrarJetpackStark() {
  if (jetpackAnimId) { cancelAnimationFrame(jetpackAnimId); jetpackAnimId = null; }
  if (jetpackKeyHandler) { window.removeEventListener('keydown', jetpackKeyHandler); jetpackKeyHandler = null; }
  if (jetpackState) {
    jetpackState.active = false;
    jetpackState.gates = [];
    jetpackState.particles = [];
  }
}

function setJetpackDifficulty(diff) {
  if (!jetpackState) return;
  jetpackState.difficulty = diff;
  playTone(587, 80);
  const labels = { facil: '🟢 Fácil (Gravidade Suave)', medio: '🟡 Médio (Equilibrado)', dificil: '🔴 Difícil (Super Desafio!)' };
  showToast(`🦸‍♂️ Voo: ${labels[diff] || diff}!`);

  if (diff === 'facil') {
    jetpackState.gravity = 0.20;
    jetpackState.thrust = -4.5;
    jetpackState.baseSpeed = 2.8;
    jetpackState.gateGap = 115;
  } else if (diff === 'medio') {
    jetpackState.gravity = 0.30;
    jetpackState.thrust = -5.2;
    jetpackState.baseSpeed = 3.8;
    jetpackState.gateGap = 92;
  } else {
    jetpackState.gravity = 0.40;
    jetpackState.thrust = -6.0;
    jetpackState.baseSpeed = 4.8;
    jetpackState.gateGap = 78;
  }

  ['facil', 'medio', 'dificil'].forEach(lvl => {
    const b = document.getElementById(`btn-jetpack-diff-${lvl}`);
    if (b) {
      if (lvl === diff) {
        b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
        b.style.color = '#fff';
        b.style.borderColor = 'var(--t-neon, #00f0ff)';
        b.style.boxShadow = '0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6)';
        b.style.fontWeight = '900';
      } else {
        b.style.background = 'var(--t-cartao2, #1e293b)';
        b.style.color = 'var(--t-apoio, #94a3b8)';
        b.style.borderColor = 'var(--t-linha, #334155)';
        b.style.boxShadow = 'none';
        b.style.fontWeight = '700';
      }
    }
  });
}

function renderJetpackBody(body) {
  encerrarJetpackStark();

  jetpackState = {
    active: true, paused: false, difficulty: 'facil',
    playerX: 65, playerY: 130, playerVy: 0,
    gravity: 0.20, thrust: -4.5, baseSpeed: 2.8, gateGap: 115,
    distance: 0, coins: 0, score: 0, shields: 3,
    turboTimer: 0, gates: [], particles: [], stars: [],
    nextMilestone: 200
  };

  for (let i = 0; i < 40; i++) {
    jetpackState.stars.push({
      x: Math.random() * 370,
      y: Math.random() * 280,
      speed: Math.random() * 2.5 + 1,
      size: Math.random() * 2 + 1
    });
  }

  body.innerHTML = `
    <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">

      <!-- COLUNA ESQUERDA: CANVAS DE VOO -->
      <div style="background:var(--t-breu, #020914); border:2.5px solid #8b5cf6; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(139,92,246,0.25); position:relative;">

        <canvas id="jetpack-canvas" width="370" height="280" style="background:var(--t-breu, #080718); border-radius:10px; border:2px solid #2e1065; cursor:pointer; width:100%; max-width:370px;"></canvas>

        <!-- BOTÃO TÁTIL GIGANTE DE PROPULSÃO -->
        <div style="display:flex; width:100%; margin-top:6px;">
          <button type="button" class="big-btn" id="btn-jetpack-thrust" style="flex:1; background:linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%); padding:12px 0; font-size:1.15rem; font-weight:900; box-shadow:0 0 16px rgba(139,92,246,0.5);" onclick="acionarPropulsorJetpack()">
            🔥 ACIONAR PROPULSOR A JATO!
          </button>
        </div>
      </div>

      <!-- COLUNA DIREITA: PAINEL DE ALTITUDE E TURBO -->
      <div style="display:flex; flex-direction:column; justify-content:space-between; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:1.05rem; font-weight:900; color:#c084fc;">
            🦸‍♂️ Jetpack Repulsor
          </div>
          <span id="jetpack-hud-dist" style="background:#3b0764; color:#f3e8ff; border:1.5px solid #8b5cf6; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
            0 m
          </span>
        </div>

        <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
        <div>
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">🚀 Nível de Dificuldade de Voo:</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn" id="btn-jetpack-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid var(--t-neon, #00f0ff); padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6);" onclick="setJetpackDifficulty('facil')">
              🟢 Fácil
            </button>
            <button type="button" class="btn" id="btn-jetpack-diff-medio" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setJetpackDifficulty('medio')">
              🟡 Médio
            </button>
            <button type="button" class="btn" id="btn-jetpack-diff-dificil" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setJetpackDifficulty('dificil')">
              🔴 Difícil
            </button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">ESCUDOS DE FORÇA:</div>
            <div id="jetpack-hud-shields" style="font-size:1.15rem; font-weight:900; color:#8b5cf6;">🛡️🛡️🛡️</div>
          </div>
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">MOEDAS COLETADAS:</div>
            <div id="jetpack-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
          </div>
        </div>

        <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:8px 10px;">
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">Status dos Repulsores:</div>
          <div id="jetpack-hud-mode" style="font-size:0.88rem; font-weight:900; color:#a855f7;">
            🚀 Voo Estável Ativado
          </div>
        </div>

        <div style="background:var(--t-noite, #040f20); border:1.5px solid var(--t-linha, #334155); border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span style="font-size:0.78rem; color:var(--t-apoio, #94a3b8); font-weight:800;">PONTOS DE VOO:</span>
            <div id="jetpack-hud-score" style="font-size:1.35rem; font-weight:900; color:var(--t-destaque, #38bdf8);">0 pts</div>
          </div>
          <button type="button" class="btn" style="background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); font-size:0.8rem; font-weight:800; border:1px solid var(--t-borda, #475569);" onclick="renderJetpackBody(document.getElementById('modal-body'))">
            🔄 Reiniciar Voo
          </button>
        </div>

        <div style="background:var(--t-breu, #030c1b); border:1px dashed var(--t-linha, #334155); border-radius:10px; padding:6px 10px; font-size:0.76rem; color:var(--t-apoio, #94a3b8); line-height:1.3;">
          💡 <strong>Como Jogar:</strong> Toque no botão roxo grande ou aperte <strong>ESPAÇO</strong> para dar impulsos com o jetpack. Desvie dos portais de laser, pegue os anéis turbo para atravessar barreiras e colete moedas!
        </div>
      </div>
    </div>
  `;

  const cvs = document.getElementById('jetpack-canvas');
  if (cvs) {
    cvs.addEventListener('mousedown', () => acionarPropulsorJetpack());
    cvs.addEventListener('touchstart', (e) => {
      acionarPropulsorJetpack();
      e.preventDefault();
    }, { passive: false });
  }

  jetpackKeyHandler = (e) => {
    if (!jetpackState.active) return;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      acionarPropulsorJetpack();
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', jetpackKeyHandler);

  iniciarLoopJetpack();
}

function acionarPropulsorJetpack() {
  if (!jetpackState.active) return;
  jetpackState.playerVy = jetpackState.thrust;
  playTone(587, 50);

  // Partículas de labareda do jato
  for (let p = 0; p < 5; p++) {
    jetpackState.particles.push({
      x: jetpackState.playerX - 6,
      y: jetpackState.playerY + 14,
      vx: -3 - Math.random() * 3,
      vy: (Math.random() - 0.5) * 3,
      color: Math.random() < 0.5 ? '#f97316' : '#00f0ff',
      life: 14
    });
  }
}

function iniciarLoopJetpack() {
  const canvas = document.getElementById('jetpack-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let tick = 0;

  function loop() {
    if (!jetpackState || !jetpackState.active) return;
    tick++;

    // Turbo Timer
    if (jetpackState.turboTimer > 0) {
      jetpackState.turboTimer--;
      if (jetpackState.turboTimer <= 0) {
        const mEl = document.getElementById('jetpack-hud-mode');
        if (mEl) mEl.textContent = '🚀 Voo Estável Ativado';
      }
    }

    const isBoost = jetpackState.turboTimer > 0;
    const baseSpeed = jetpackState.baseSpeed || 2.8;
    const currentSpeed = isBoost ? (baseSpeed + 3.2) : baseSpeed;

    // Distância
    jetpackState.distance += currentSpeed * 0.12;
    jetpackState.score += Math.round(currentSpeed);
    const dEl = document.getElementById('jetpack-hud-dist');
    const sEl = document.getElementById('jetpack-hud-score');
    if (dEl) dEl.textContent = `${Math.round(jetpackState.distance)} m`;
    if (sEl) sEl.textContent = `${jetpackState.score} pts`;

    // Bonificação a cada 200m
    if (jetpackState.active && jetpackState.distance >= jetpackState.nextMilestone) {
      jetpackState.nextMilestone += 200;
      jetpackState.coins++;
      playTone(880, 100);
      showToast(`🚩 ${Math.round(jetpackState.distance)}m Percorridos! +1 Moeda!`);
      const cEl = document.getElementById('jetpack-hud-coins');
      if (cEl) cEl.textContent = `🪙 ${jetpackState.coins}`;
      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
      fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 1, motivo: 'jetpack_distancia' })
      }).catch(() => null);
    }

    // Física da gravidade
    jetpackState.playerVy += jetpackState.gravity;
    jetpackState.playerY += jetpackState.playerVy;

    // Limites de teto e chão
    if (jetpackState.playerY < 18) {
      jetpackState.playerY = 18;
      jetpackState.playerVy = 0;
    }
    if (jetpackState.playerY > canvas.height - 22) {
      jetpackState.playerY = canvas.height - 22;
      jetpackState.playerVy = -2;
    }

    // Estrelas de fundo
    jetpackState.stars.forEach(s => {
      s.x -= s.speed * (isBoost ? 2 : 1);
      if (s.x < 0) { s.x = canvas.width; s.y = Math.random() * canvas.height; }
    });

    // Spawna novos portais
    const spawnFreq = jetpackState.difficulty === 'facil' ? 105 : (jetpackState.difficulty === 'medio' ? 90 : 75);
    if (tick % spawnFreq === 0) {
      const gapH = jetpackState.gateGap || 115;
      const gapY = 45 + Math.random() * (canvas.height - gapH - 50);
      jetpackState.gates.push({
        x: canvas.width + 10,
        w: 26,
        topH: gapY,
        bottomY: gapY + gapH,
        bottomH: canvas.height - (gapY + gapH),
        passed: false,
        hasCoin: Math.random() < 0.6,
        hasTurboRing: Math.random() < 0.28,
        itemY: gapY + gapH / 2
      });
    }

    // Atualiza portais
    for (let i = jetpackState.gates.length - 1; i >= 0; i--) {
      const g = jetpackState.gates[i];
      g.x -= currentSpeed;

      // Colisão com Moeda / Anel Turbo
      if (Math.abs(g.x - jetpackState.playerX) < 22 && Math.abs(g.itemY - jetpackState.playerY) < 30) {
        if (g.hasCoin) {
          g.hasCoin = false;
          jetpackState.coins++;
          playTone(880, 70);
          const cEl = document.getElementById('jetpack-hud-coins');
          if (cEl) cEl.textContent = `🪙 ${jetpackState.coins}`;
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 1, motivo: 'jetpack_moeda' })
          }).catch(() => null);
        }
        if (g.hasTurboRing) {
          g.hasTurboRing = false;
          jetpackState.turboTimer = 220;
          playTone(1050, 150);
          const mEl = document.getElementById('jetpack-hud-mode');
          if (mEl) mEl.textContent = '⚡ SUPER VOO TURBO! (Invencível)';
        }
      }

      // Colisão com os pilares
      const colidiuPilar = (jetpackState.playerX + 14 >= g.x && jetpackState.playerX - 14 <= g.x + g.w) &&
                           (jetpackState.playerY - 14 <= g.topH || jetpackState.playerY + 14 >= g.bottomY);

      if (colidiuPilar) {
        if (isBoost) {
          // No modo turbo quebra o portal com explosão
          for (let p = 0; p < 8; p++) {
            jetpackState.particles.push({
              x: g.x, y: jetpackState.playerY,
              vx: (Math.random() - 0.5) * 6,
              vy: (Math.random() - 0.5) * 6,
              color: '#8b5cf6', life: 16
            });
          }
          playTone(280, 80);
          jetpackState.gates.splice(i, 1);
          continue;
        } else if (!g.passed) {
          g.passed = true;
          jetpackState.shields--;
          playTone(180, 150);
          const shEl = document.getElementById('jetpack-hud-shields');
          if (shEl) shEl.textContent = '🛡️'.repeat(Math.max(0, jetpackState.shields)) || '💥';
          if (jetpackState.shields <= 0) {
            jetpackState.shields = 3;
            showToast('🛡️ Escudo do Jetpack Recarregado!');
            if (shEl) shEl.textContent = '🛡️🛡️🛡️';
          }
        }
      }

      if (g.x < -35) {
        jetpackState.gates.splice(i, 1);
      }
    }

    renderJetpackCanvas(ctx, canvas);
    if (jetpackState && jetpackState.active) {
      jetpackAnimId = requestAnimationFrame(loop);
    }
  }

  jetpackAnimId = requestAnimationFrame(loop);
}

function renderJetpackCanvas(ctx, canvas) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Estrelas
  ctx.fillStyle = '#ffffff';
  jetpackState.stars.forEach(s => {
    ctx.fillRect(s.x, s.y, s.size, s.size);
  });

  // Partículas
  for (let i = jetpackState.particles.length - 1; i >= 0; i--) {
    const p = jetpackState.particles[i];
    p.x += p.vx; p.y += p.vy; p.life--;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
    if (p.life <= 0) jetpackState.particles.splice(i, 1);
  }

  // Portais de Laser
  jetpackState.gates.forEach(g => {
    // Pilar superior
    ctx.fillStyle = '#2e1065';
    ctx.fillRect(g.x, 0, g.w, g.topH);
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(g.x, 0, g.w, g.topH);

    // Pilar inferior
    ctx.fillStyle = '#2e1065';
    ctx.fillRect(g.x, g.bottomY, g.w, g.bottomH);
    ctx.strokeRect(g.x, g.bottomY, g.w, g.bottomH);

    // Ponta neon dos pilares
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(g.x - 2, g.topH - 5, g.w + 4, 5);
    ctx.fillRect(g.x - 2, g.bottomY, g.w + 4, 5);

    // Item no centro do portal (Moeda ou Anel Turbo)
    if (g.hasCoin) {
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🪙', g.x + g.w / 2, g.itemY + 6);
    } else if (g.hasTurboRing) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡', g.x + g.w / 2, g.itemY + 6);
    }
  });

  // Jogador com Jetpack
  const px = jetpackState.playerX;
  const py = jetpackState.playerY;
  const isBoost = jetpackState.turboTimer > 0;

  ctx.save();
  ctx.translate(px, py);

  // Efeito de escudo de força turbo se boost ativo
  if (isBoost) {
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Labareda dos propulsores
  ctx.fillStyle = isBoost ? '#00f0ff' : '#f97316';
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(-20 - Math.random() * 8, 8 + Math.random() * 4);
  ctx.lineTo(-10, 12);
  ctx.fill();

  // Mochila Jetpack metálica
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#8b5cf6';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-12, -8, 8, 18);
  ctx.strokeRect(-12, -8, 8, 18);

  // superestrela (Emoji herói)
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🦸‍♂️', 2, 0);

  ctx.restore();
}

// =========================================================================
// PÁGINA 8 - JOGO 4: CIRCUITO NEON STARK (COBRINHA TURBO ARCADE)
// =========================================================================
let neonSnakeState = {
  active: false, paused: false, difficulty: 'facil',
  cols: 20, rows: 14, cellSize: 18,
  snake: [{x: 10, y: 7}, {x: 9, y: 7}, {x: 8, y: 7}],
  dir: {x: 1, y: 0}, nextDir: {x: 1, y: 0},
  core: {x: 15, y: 7}, bonusCoin: null,
  score: 0, coins: 0, coresEaten: 0,
  isTurbo: false, tickSpeed: 160,
  particles: [], tickCounter: 0
};
let neonSnakeAnimId = null;
let neonSnakeKeyHandler = null;

function openNeonSnakeStarkGame() {
  pushModalScreen('💠 CIRCUITO NEON STARK (COBRINHA TURBO)', (body) => {
    playTone(523, 100);
    setTimeout(() => playTone(659, 100), 100);
    setTimeout(() => playTone(784, 150), 200);
    const crianca = nomeDaCrianca();
    speak(`Circuito quântico conectado, ${crianca}! Use as setas para guiar a corrente de luz, absorva os núcleos e ative o Turbo Sprint!`);
    renderNeonSnakeBody(body);
  }, true, () => encerrarCircuitoNeon());
}

function encerrarCircuitoNeon() {
  if (neonSnakeAnimId) { cancelAnimationFrame(neonSnakeAnimId); neonSnakeAnimId = null; }
  if (neonSnakeKeyHandler) { window.removeEventListener('keydown', neonSnakeKeyHandler); neonSnakeKeyHandler = null; }
  if (neonSnakeState) {
    neonSnakeState.active = false;
    neonSnakeState.snake = [];
    neonSnakeState.particles = [];
  }
}

function setSnakeDifficulty(diff) {
  if (!neonSnakeState) return;
  neonSnakeState.difficulty = diff;
  playTone(587, 80);
  const labels = { facil: '🟢 Fácil (Ritmo Calmo 160ms)', medio: '🟡 Médio (Dinâmico 110ms)', dificil: '🔴 Difícil (Frenético 70ms)' };
  showToast(`💠 Circuito: ${labels[diff] || diff}!`);

  const speeds = { facil: 160, medio: 110, dificil: 70 };
  neonSnakeState.tickSpeed = speeds[diff] || 160;

  ['facil', 'medio', 'dificil'].forEach(lvl => {
    const b = document.getElementById(`btn-snake-diff-${lvl}`);
    if (b) {
      if (lvl === diff) {
        b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
        b.style.color = '#fff';
        b.style.borderColor = 'var(--t-neon, #00f0ff)';
        b.style.boxShadow = '0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6)';
        b.style.fontWeight = '900';
      } else {
        b.style.background = 'var(--t-cartao2, #1e293b)';
        b.style.color = 'var(--t-apoio, #94a3b8)';
        b.style.borderColor = 'var(--t-linha, #334155)';
        b.style.boxShadow = 'none';
        b.style.fontWeight = '700';
      }
    }
  });
}

function renderNeonSnakeBody(body) {
  encerrarCircuitoNeon();

  neonSnakeState = {
    active: true, paused: false, difficulty: 'facil',
    cols: 20, rows: 14, cellSize: 18,
    snake: [{x: 10, y: 7}, {x: 9, y: 7}, {x: 8, y: 7}],
    dir: {x: 1, y: 0}, nextDir: {x: 1, y: 0},
    core: {x: 15, y: 7}, bonusCoin: null,
    score: 0, coins: 0, coresEaten: 0,
    isTurbo: false, tickSpeed: 160,
    particles: [], tickCounter: 0
  };

  body.innerHTML = `
    <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">

      <!-- COLUNA ESQUERDA: CANVAS CIRCUITO E D-PAD -->
      <div style="background:var(--t-breu, #020914); border:2.5px solid #10b981; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(16,185,129,0.25); position:relative;">

        <canvas id="neon-snake-canvas" width="370" height="280" style="background:var(--t-breu, #040e1b); border-radius:10px; border:2px solid #064e3b; width:100%; max-width:370px;"></canvas>

        <!-- D-PAD TÁTIL ERGONÔMICO PARA TELAS TOUCH E NETBOOK -->
        <div style="display:flex; width:100%; gap:6px; margin-top:6px; justify-content:center; align-items:center;">
          <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(0, -1)">
            ⬆️
          </button>
          <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(-1, 0)">
            ⬅️
          </button>
          <button type="button" class="btn" id="btn-snake-turbo" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); color:#fff; font-size:0.92rem; font-weight:900; padding:8px 12px; border-radius:8px; box-shadow:0 0 10px rgba(16,185,129,0.5);" onclick="toggleTurboSnake()">
            ⚡ TURBO!
          </button>
          <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(1, 0)">
            ➡️
          </button>
          <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(0, 1)">
            ⬇️
          </button>
        </div>
      </div>

      <!-- COLUNA DIREITA: PAINEL DO CIRCUITO NEON -->
      <div style="display:flex; flex-direction:column; justify-content:space-between; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:1.05rem; font-weight:900; color:#34d399;">
            💠 Circuito Neon
          </div>
          <span id="snake-hud-length" style="background:#064e3b; color:#a7f3d0; border:1.5px solid #10b981; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
            3 ELOS
          </span>
        </div>

        <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
        <div>
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">⏱️ Nível de Dificuldade do Pulso:</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn" id="btn-snake-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid var(--t-neon, #00f0ff); padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(var(--t-neon-rgb, 0,240,255),0.6);" onclick="setSnakeDifficulty('facil')">
              🟢 Fácil
            </button>
            <button type="button" class="btn" id="btn-snake-diff-medio" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setSnakeDifficulty('medio')">
              🟡 Médio
            </button>
            <button type="button" class="btn" id="btn-snake-diff-dificil" style="flex:1; background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); border:1.5px solid var(--t-linha, #334155); padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setSnakeDifficulty('dificil')">
              🔴 Difícil
            </button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">NÚCLEOS COLETADOS:</div>
            <div id="snake-hud-cores" style="font-size:1.15rem; font-weight:900; color:#10b981;">💎 0</div>
          </div>
          <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px;">
            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">MOEDAS COLETADAS:</div>
            <div id="snake-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
          </div>
        </div>

        <div style="background:var(--t-noite, #040f20); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:8px 10px;">
          <div style="font-size:0.78rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:4px;">Velocidade de Processamento:</div>
          <div id="snake-hud-speed" style="font-size:0.88rem; font-weight:900; color:#10b981;">
            🟢 Normal (1x Pontos)
          </div>
        </div>

        <div style="background:var(--t-noite, #040f20); border:1.5px solid var(--t-linha, #334155); border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span style="font-size:0.78rem; color:var(--t-apoio, #94a3b8); font-weight:800;">ENERGIA TOTAL:</span>
            <div id="snake-hud-score" style="font-size:1.35rem; font-weight:900; color:#facc15;">0 pts</div>
          </div>
          <button type="button" class="btn" style="background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); font-size:0.8rem; font-weight:800; border:1px solid var(--t-borda, #475569);" onclick="renderNeonSnakeBody(document.getElementById('modal-body'))">
            🔄 Reiniciar Circuito
          </button>
        </div>

        <div style="background:var(--t-breu, #030c1b); border:1px dashed var(--t-linha, #334155); border-radius:10px; padding:6px 10px; font-size:0.76rem; color:var(--t-apoio, #94a3b8); line-height:1.3;">
          💡 <strong>Como Jogar:</strong> Use os botões direcionais ou as setas do teclado (⬅️ ⬆️ ⬇️ ➡️) para guiar o pulso. Passe pelas bordas sem medo! Aperte <strong>TURBO</strong> para dobrar a velocidade e os pontos!
        </div>
      </div>
    </div>
  `;

  neonSnakeKeyHandler = (e) => {
    if (!neonSnakeState.active) return;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { mudarDirecaoSnake(0, -1); e.preventDefault(); }
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { mudarDirecaoSnake(0, 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { mudarDirecaoSnake(-1, 0); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { mudarDirecaoSnake(1, 0); e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Shift') { toggleTurboSnake(); e.preventDefault(); }
  };
  window.addEventListener('keydown', neonSnakeKeyHandler);

  const snakeCanvas = document.getElementById('neon-snake-canvas');
  if (snakeCanvas) {
    let sx = null, sy = null;
    snakeCanvas.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
    }, { passive: true });
    snakeCanvas.addEventListener('touchend', (e) => {
      if (sx === null || sy === null || !e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      sx = null; sy = null;
      if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
      if (Math.abs(dx) >= Math.abs(dy)) mudarDirecaoSnake(dx > 0 ? 1 : -1, 0);
      else mudarDirecaoSnake(0, dy > 0 ? 1 : -1);
    }, { passive: true });
  }

  iniciarLoopSnake();
}

function mudarDirecaoSnake(dx, dy) {
  if (!neonSnakeState.active) return;
  if (dx !== 0 && neonSnakeState.dir.x === -dx) return;
  if (dy !== 0 && neonSnakeState.dir.y === -dy) return;
  neonSnakeState.nextDir = { x: dx, y: dy };
  playTone(400, 25);
}

function toggleTurboSnake() {
  if (!neonSnakeState.active) return;
  neonSnakeState.isTurbo = !neonSnakeState.isTurbo;
  const spEl = document.getElementById('snake-hud-speed');
  const btn = document.getElementById('btn-snake-turbo');
  if (neonSnakeState.isTurbo) {
    if (spEl) spEl.textContent = '⚡ TURBO SPRINT! (2x Pontos)';
    if (btn) btn.style.background = 'linear-gradient(135deg, #facc15 0%, #f59e0b 100%)';
    playTone(784, 80);
  } else {
    if (spEl) spEl.textContent = '🟢 Normal (1x Pontos)';
    if (btn) btn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
    playTone(523, 60);
  }
}

function iniciarLoopSnake() {
  const canvas = document.getElementById('neon-snake-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let lastTickTime = 0;

  function spawnCore() {
    const x = Math.floor(Math.random() * neonSnakeState.cols);
    const y = Math.floor(Math.random() * neonSnakeState.rows);
    neonSnakeState.core = { x, y };
  }

  function loop(now) {
    if (!neonSnakeState || !neonSnakeState.active) return;

    const baseInterval = neonSnakeState.tickSpeed || 160;
    const interval = neonSnakeState.isTurbo ? Math.round(baseInterval * 0.5) : baseInterval;
    if (now - lastTickTime >= interval) {
      lastTickTime = now;
      neonSnakeState.dir = neonSnakeState.nextDir;

      // Nova posição da cabeça
      const head = {
        x: (neonSnakeState.snake[0].x + neonSnakeState.dir.x + neonSnakeState.cols) % neonSnakeState.cols,
        y: (neonSnakeState.snake[0].y + neonSnakeState.dir.y + neonSnakeState.rows) % neonSnakeState.rows
      };

      // Colisão com o próprio corpo (Kids friendly: encurta sem fim brusco)
      const bateuNoCorpo = neonSnakeState.snake.some(seg => seg.x === head.x && seg.y === head.y);
      if (bateuNoCorpo && neonSnakeState.snake.length > 4) {
        neonSnakeState.snake = neonSnakeState.snake.slice(0, 3);
        playTone(220, 100);
        showToast('⚡ Circuito Descarregado! Reduzindo cauda!');
      }

      neonSnakeState.snake.unshift(head);

      // Comeu o Núcleo Arc
      if (head.x === neonSnakeState.core.x && head.y === neonSnakeState.core.y) {
        neonSnakeState.coresEaten++;
        neonSnakeState.score += (neonSnakeState.isTurbo ? 40 : 20);
        playTone(659, 60);

        // Partículas
        for (let p = 0; p < 8; p++) {
          neonSnakeState.particles.push({
            x: head.x * neonSnakeState.cellSize + 15,
            y: head.y * neonSnakeState.cellSize + 15,
            vx: (Math.random() - 0.5) * 4,
            vy: (Math.random() - 0.5) * 4,
            color: '#10b981', life: 14
          });
        }

        const cEl = document.getElementById('snake-hud-cores');
        const sEl = document.getElementById('snake-hud-score');
        const lEl = document.getElementById('snake-hud-length');
        if (cEl) cEl.textContent = `💎 ${neonSnakeState.coresEaten}`;
        if (sEl) sEl.textContent = `${neonSnakeState.score} pts`;
        if (lEl) lEl.textContent = `${neonSnakeState.snake.length} ELOS`;

        // Bonificação a cada 10 núcleos (+2 moedas)
        if (neonSnakeState.active && neonSnakeState.coresEaten > 0 && neonSnakeState.coresEaten % 10 === 0) {
          playCelebrationFanfare();
          showToast(`🌟 ${neonSnakeState.coresEaten} NÚCLEOS COLETADOS! +2 Moedas!`);
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 2, motivo: 'circuito_neon_fase' })
          }).catch(() => null);
        }

        // 35% de chance de spawnar moeda bônus
        if (Math.random() < 0.35 && !neonSnakeState.bonusCoin) {
          neonSnakeState.bonusCoin = {
            x: Math.floor(Math.random() * neonSnakeState.cols),
            y: Math.floor(Math.random() * neonSnakeState.rows),
            timer: 160
          };
        }

        spawnCore();
      } else {
        neonSnakeState.snake.pop();
      }

      // Moeda Bônus
      if (neonSnakeState.bonusCoin) {
        neonSnakeState.bonusCoin.timer--;
        if (head.x === neonSnakeState.bonusCoin.x && head.y === neonSnakeState.bonusCoin.y) {
          neonSnakeState.coins++;
          neonSnakeState.score += 80;
          playTone(880, 80);
          const cEl = document.getElementById('snake-hud-coins');
          if (cEl) cEl.textContent = `🪙 ${neonSnakeState.coins}`;
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 1, motivo: 'circuito_neon_moeda' })
          }).catch(() => null);
          neonSnakeState.bonusCoin = null;
        } else if (neonSnakeState.bonusCoin.timer <= 0) {
          neonSnakeState.bonusCoin = null;
        }
      }
    }

    renderNeonSnakeCanvas(ctx, canvas);
    if (neonSnakeState && neonSnakeState.active) {
      neonSnakeAnimId = requestAnimationFrame(loop);
    }
  }

  neonSnakeAnimId = requestAnimationFrame(loop);
}

function renderNeonSnakeCanvas(ctx, canvas) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Grade sutil do circuito (estilo Tron)
  ctx.strokeStyle = 'rgba(6, 78, 59, 0.28)';
  ctx.lineWidth = 1;
  const cs = neonSnakeState.cellSize;
  for (let x = 0; x < canvas.width; x += cs) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += cs) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  // Partículas
  for (let i = neonSnakeState.particles.length - 1; i >= 0; i--) {
    const p = neonSnakeState.particles[i];
    p.x += p.vx; p.y += p.vy; p.life--;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
    if (p.life <= 0) neonSnakeState.particles.splice(i, 1);
  }

  // Núcleo Arc (Alvo)
  const cx = neonSnakeState.core.x * cs;
  const cy = neonSnakeState.core.y * cs;
  ctx.save();
  ctx.fillStyle = '#10b981';
  ctx.fillRect(cx + 2, cy + 2, cs - 4, cs - 4);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx + 2, cy + 2, cs - 4, cs - 4);
  ctx.restore();

  // Moeda Bônus
  if (neonSnakeState.bonusCoin) {
    const bx = neonSnakeState.bonusCoin.x * cs;
    const by = neonSnakeState.bonusCoin.y * cs;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🪙', bx + cs / 2, by + cs - 3);
  }

  // Corpo da Cobrinha
  neonSnakeState.snake.forEach((seg, idx) => {
    const sx = seg.x * cs;
    const sy = seg.y * cs;

    ctx.save();
    if (idx === 0) {
      // Cabeça
      ctx.fillStyle = neonSnakeState.isTurbo ? '#facc15' : '#34d399';
      ctx.fillRect(sx, sy, cs, cs);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, sy, cs, cs);

      // Olhos neon
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx + 3, sy + 3, 3, 3);
      ctx.fillRect(sx + cs - 8, sy + 3, 3, 3);
    } else {
      // Corpo
      const pct = idx / neonSnakeState.snake.length;
      ctx.fillStyle = neonSnakeState.isTurbo ? '#facc15' : `rgba(16, 185, 129, ${1 - pct * 0.6})`;
      ctx.fillRect(sx, sy, cs - 2, cs - 2);
    }
    ctx.restore();
  });
}

// =========================================================================
// ALIASES DE COMPATIBILIDADE REVERSA COM JOGOS ANTERIORES
// =========================================================================
function openSpaceFlightGame() { openGalacticDefenderGame(); }
function openSubmarineGame() { openArkanoidStarkGame(); }
function openHoverboardGame() { openJetpackStarkGame(); }
function openCopterRescueGame() { openNeonSnakeStarkGame(); }
function encerrarVooEspacial() { encerrarDefensorGalactico(); }
function encerrarSubmarino() { encerrarReatorArkanoid(); }
function encerrarHoverboard() { encerrarJetpackStark(); }
function encerrarHelicoptero() { encerrarCircuitoNeon(); }
function encerrarHelicopteroResgate() { encerrarCircuitoNeon(); }


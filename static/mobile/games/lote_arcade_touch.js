/* ============================================================================
   LOTE ARCADE TOUCH — 6 JOGOS ARCADE EM CANVAS PARA TOQUE (>= 72px)
   Jogos: corrida_turbo, nave_espacial, quebra_blocos, voo_jetpack,
          aventura_resgate, cobrinha
   ============================================================================ */
(function (global) {
  'use strict';

  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  function createSession() {
    const cleanups = [];
    let rafId = null;
    let alive = true;

    return {
      isAlive() {
        return alive;
      },
      on(el, evt, fn, opts) {
        if (!el || !el.addEventListener) return;
        el.addEventListener(evt, fn, opts);
        cleanups.push(() => {
          try { el.removeEventListener(evt, fn, opts); } catch (_) {}
        });
      },
      loop(tickFn) {
        let lastTs = 0;
        const frame = (ts) => {
          if (!alive) return;
          const dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
          lastTs = ts;
          tickFn(dt, ts);
          if (alive) {
            rafId = global.requestAnimationFrame(frame);
          }
        };
        rafId = global.requestAnimationFrame(frame);
      },
      stop() {
        alive = false;
        if (rafId !== null) {
          global.cancelAnimationFrame(rafId);
          rafId = null;
        }
        while (cleanups.length) {
          const fn = cleanups.pop();
          try { fn(); } catch (_) {}
        }
      },
    };
  }

  function bindHoldButton(session, btn, onChange) {
    if (!btn) return;
    let held = false;
    const setHeld = (val, ev) => {
      if (ev && ev.cancelable) ev.preventDefault();
      if (held === val) return;
      held = val;
      if (val) Core.vibrate(15);
      onChange(val);
    };
    session.on(btn, 'pointerdown', (ev) => setHeld(true, ev));
    session.on(btn, 'pointerup', (ev) => setHeld(false, ev));
    session.on(btn, 'pointercancel', (ev) => setHeld(false, ev));
    session.on(btn, 'pointerleave', () => {
      if (held) {
        held = false;
        onChange(false);
      }
    });
    session.on(btn, 'contextmenu', (ev) => ev.preventDefault());
  }

  function bindTapButton(session, btn, onTap) {
    if (!btn) return;
    let lastDown = 0;
    session.on(btn, 'pointerdown', (ev) => {
      if (ev.cancelable) ev.preventDefault();
      const now = Date.now();
      if (now - lastDown < 60) return;
      lastDown = now;
      Core.vibrate(18);
      onTap();
    });
    session.on(btn, 'contextmenu', (ev) => ev.preventDefault());
  }

  function updateTopBadge(container, text) {
    const badge = container.querySelector('.jk-topbar .jk-pill-sun');
    if (badge) badge.textContent = text;
  }

  function spawnBurst(particles, x, y, colors, count) {
    const total = count || 10;
    for (let i = 0; i < total; i += 1) {
      const ang = (Math.PI * 2 * i) / total + Math.random() * 0.4;
      const spd = 45 + Math.random() * 95;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        r: 3 + Math.random() * 4,
        color: colors[i % colors.length],
      });
    }
  }

  function updateAndDrawParticles(ctx, particles, dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawHearts(ctx, lives, maxLives, x, y) {
    ctx.save();
    ctx.font = 'bold 20px sans-serif';
    ctx.textBaseline = 'top';
    let out = '';
    for (let i = 0; i < maxLives; i += 1) {
      out += i < lives ? '❤️' : '🤍';
    }
    ctx.fillText(out, x, y);
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r || 0, w / 2, h / 2);
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rad);
      return;
    }
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawGameOverOverlay(ctx, w, h, title, subtitle) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 22, 40, 0.78)';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FEA619';
    ctx.lineWidth = 4;
    const bw = w - 48;
    const bh = 136;
    const bx = 24;
    const by = (h - bh) / 2;
    ctx.beginPath();
    roundRectPath(ctx, bx, by, bw, bh, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#191B22';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px Nunito, sans-serif';
    ctx.fillText(title, w / 2, by + 46);

    ctx.fillStyle = '#0057B9';
    ctx.font = '800 16px Nunito, sans-serif';
    ctx.fillText(subtitle, w / 2, by + 88);
    ctx.restore();
  }

  function drawStarShape(ctx, cx, cy, outerR, innerR, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /* ==========================================================================
     1. CORRIDA TURBO — Pista vertical de 3 faixas + 2 botoes gigantes (⬅️ / ➡️)
     ========================================================================== */
  Screens.corrida_turbo = {
    id: 'corrida_turbo',
    _session: null,

    mount(container) {
      this.unmount();
      const session = createSession();
      this._session = session;

      const body = Core.renderSubScreen(container, {
        title: 'Corrida Turbo',
        badge: '🪙 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-canvas-box" style="max-width:380px; margin:0 auto;">
            <canvas id="jk-corrida-cv" width="340" height="340"></canvas>
          </div>
          <div class="jk-grid-2" style="margin-top:auto;">
            <button type="button" id="jk-car-left" class="jk-btn-3d jk-btn-primary" style="min-height:80px; font-size:2rem;" aria-label="Mover para esquerda">⬅️</button>
            <button type="button" id="jk-car-right" class="jk-btn-3d jk-btn-primary" style="min-height:80px; font-size:2rem;" aria-label="Mover para direita">➡️</button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-corrida-cv');
      const ctx = canvas.getContext('2d');
      const W = 340;
      const H = 340;
      const LANES = [80, 170, 260];

      const state = {
        lane: 1,
        carX: LANES[1],
        carY: 274,
        coins: 0,
        lives: 3,
        invuln: 0,
        roadOffset: 0,
        spawnTimer: 0.7,
        speed: 175,
        items: [],
        particles: [],
        gameOver: false,
        overAt: 0,
      };

      const resetGame = () => {
        state.lane = 1;
        state.carX = LANES[1];
        state.coins = 0;
        state.lives = 3;
        state.invuln = 0;
        state.spawnTimer = 0.6;
        state.speed = 175;
        state.items = [];
        state.particles = [];
        state.gameOver = false;
        updateTopBadge(container, '🪙 0');
      };

      const moveLane = (delta) => {
        if (state.gameOver) {
          if (Date.now() - state.overAt > 450) resetGame();
          return;
        }
        state.lane = Math.max(0, Math.min(2, state.lane + delta));
      };

      bindTapButton(session, body.querySelector('#jk-car-left'), () => moveLane(-1));
      bindTapButton(session, body.querySelector('#jk-car-right'), () => moveLane(1));
      session.on(canvas, 'pointerdown', () => {
        if (state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      session.on(global, 'keydown', (ev) => {
        if (ev.key === 'ArrowLeft') moveLane(-1);
        else if (ev.key === 'ArrowRight') moveLane(1);
      });

      const drawCar = (x, y) => {
        ctx.save();
        if (state.invuln > 0 && Math.floor(state.invuln * 12) % 2 === 0) {
          ctx.globalAlpha = 0.45;
        }
        // Sombra
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        roundRectPath(ctx, x - 21, y - 30, 46, 68, 12);
        ctx.fill();

        // Rodas
        ctx.fillStyle = '#111827';
        ctx.fillRect(x - 25, y - 22, 8, 16);
        ctx.fillRect(x + 17, y - 22, 8, 16);
        ctx.fillRect(x - 25, y + 10, 8, 16);
        ctx.fillRect(x + 17, y + 10, 8, 16);

        // Carroceria
        ctx.fillStyle = '#EF4444';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        roundRectPath(ctx, x - 20, y - 32, 40, 64, 12);
        ctx.fill();
        ctx.stroke();

        // Faixa turbo
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(x - 4, y - 30, 8, 60);

        // Para-brisa
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        roundRectPath(ctx, x - 14, y - 16, 28, 18, 6);
        ctx.fill();

        // Farois
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(x - 12, y - 29, 4, 0, Math.PI * 2);
        ctx.arc(x + 12, y - 29, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      session.loop((dt) => {
        if (!state.gameOver) {
          state.roadOffset = (state.roadOffset + state.speed * dt) % 48;
          state.carX += (LANES[state.lane] - state.carX) * Math.min(1, dt * 14);
          if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

          state.spawnTimer -= dt;
          if (state.spawnTimer <= 0) {
            state.spawnTimer = Math.max(0.55, 0.95 - state.coins * 0.01);
            const lane = Math.floor(Math.random() * 3);
            const isCoin = Math.random() < 0.52;
            state.items.push({
              type: isCoin ? 'coin' : 'cone',
              lane,
              x: LANES[lane],
              y: -28,
              spin: 0,
            });
          }

          for (let i = state.items.length - 1; i >= 0; i -= 1) {
            const it = state.items[i];
            it.y += state.speed * dt;
            it.spin += dt * 5;
            if (it.y > H + 40) {
              state.items.splice(i, 1);
              continue;
            }
            const dx = Math.abs(it.x - state.carX);
            const dy = Math.abs(it.y - state.carY);
            if (dx < 26 && dy < 36) {
              state.items.splice(i, 1);
              if (it.type === 'coin') {
                state.coins += 1;
                state.speed = Math.min(285, 175 + state.coins * 3);
                updateTopBadge(container, `🪙 ${state.coins}`);
                Core.vibrate(20);
                spawnBurst(state.particles, it.x, it.y, ['#FACC15', '#FEF08A', '#38BDF8'], 10);
              } else if (state.invuln <= 0) {
                state.lives -= 1;
                state.invuln = 1.2;
                Core.vibrate(65);
                spawnBurst(state.particles, it.x, it.y, ['#FB923C', '#FFFFFF', '#EF4444'], 12);
                if (state.lives <= 0) {
                  state.gameOver = true;
                  state.overAt = Date.now();
                  Core.toast(`Corrida concluída! 🪙 ${state.coins}`);
                }
              }
            }
          }
        }

        // Desenhar grama e pista
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(0, 0, W, H);

        // Pista asfalto
        ctx.fillStyle = '#334155';
        ctx.fillRect(32, 0, W - 64, H);

        // Meio-fio animado
        for (let y = -48 + state.roadOffset; y < H + 48; y += 48) {
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(26, y, 8, 24);
          ctx.fillRect(W - 34, y, 8, 24);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(26, y + 24, 8, 24);
          ctx.fillRect(W - 34, y + 24, 8, 24);

          // Divisores de faixa
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillRect(123, y + 6, 5, 24);
          ctx.fillRect(213, y + 6, 5, 24);
        }

        // Itens
        state.items.forEach((it) => {
          if (it.type === 'coin') {
            ctx.save();
            const scaleX = 0.65 + 0.35 * Math.abs(Math.cos(it.spin));
            ctx.translate(it.x, it.y);
            ctx.scale(scaleX, 1);
            ctx.fillStyle = '#FACC15';
            ctx.strokeStyle = '#CA8A04';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 15, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(-3, -3, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.save();
            ctx.fillStyle = '#EA580C';
            ctx.beginPath();
            ctx.moveTo(it.x, it.y - 16);
            ctx.lineTo(it.x + 15, it.y + 14);
            ctx.lineTo(it.x - 15, it.y + 14);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(it.x - 9, it.y - 2, 18, 6);
            ctx.fillStyle = '#C2410C';
            ctx.fillRect(it.x - 18, it.y + 12, 36, 6);
            ctx.restore();
          }
        });

        drawCar(state.carX, state.carY);
        updateAndDrawParticles(ctx, state.particles, dt);
        drawHearts(ctx, state.lives, 3, 10, 10);

        if (state.gameOver) {
          drawGameOverOverlay(ctx, W, H, `Fim da Corrida! 🪙 ${state.coins}`, 'Toque para correr de novo');
        }
      });
    },

    unmount() {
      if (this._session) {
        this._session.stop();
        this._session = null;
      }
    },
  };

  /* ==========================================================================
     2. NAVE ESPACIAL — Shooter espacial + botoes (⬅️, ⚡ Atirar, ➡️)
     ========================================================================== */
  Screens.nave_espacial = {
    id: 'nave_espacial',
    _session: null,

    mount(container) {
      this.unmount();
      const session = createSession();
      this._session = session;

      const body = Core.renderSubScreen(container, {
        title: 'Nave Espacial',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-canvas-box" style="max-width:380px; margin:0 auto;">
            <canvas id="jk-nave-cv" width="340" height="340"></canvas>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1.25fr 1fr; gap:10px; margin-top:auto;">
            <button type="button" id="jk-ship-left" class="jk-btn-3d jk-btn-primary" style="min-height:80px; font-size:1.8rem;" aria-label="Esquerda">⬅️</button>
            <button type="button" id="jk-ship-fire" class="jk-btn-3d jk-btn-sun" style="min-height:80px; font-size:1.15rem;">⚡ Atirar</button>
            <button type="button" id="jk-ship-right" class="jk-btn-3d jk-btn-primary" style="min-height:80px; font-size:1.8rem;" aria-label="Direita">➡️</button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-nave-cv');
      const ctx = canvas.getContext('2d');
      const W = 340;
      const H = 340;

      const stars = Array.from({ length: 32 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        s: 1 + Math.random() * 2,
        v: 20 + Math.random() * 40,
      }));

      const state = {
        x: W / 2,
        y: 294,
        left: false,
        right: false,
        firing: false,
        cooldown: 0,
        score: 0,
        lives: 3,
        bullets: [],
        drones: [],
        particles: [],
        spawnTimer: 0.6,
        gameOver: false,
        overAt: 0,
      };

      const resetGame = () => {
        state.x = W / 2;
        state.cooldown = 0;
        state.score = 0;
        state.lives = 3;
        state.bullets = [];
        state.drones = [];
        state.particles = [];
        state.spawnTimer = 0.5;
        state.gameOver = false;
        updateTopBadge(container, '⭐ 0');
      };

      const fireLaser = () => {
        if (state.gameOver) {
          if (Date.now() - state.overAt > 450) resetGame();
          return;
        }
        if (state.cooldown > 0) return;
        state.bullets.push({ x: state.x, y: state.y - 24 });
        state.cooldown = 0.22;
      };

      bindHoldButton(session, body.querySelector('#jk-ship-left'), (v) => {
        state.left = v;
        if (v && state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      bindHoldButton(session, body.querySelector('#jk-ship-right'), (v) => {
        state.right = v;
        if (v && state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      bindHoldButton(session, body.querySelector('#jk-ship-fire'), (v) => {
        state.firing = v;
        if (v) fireLaser();
      });
      session.on(canvas, 'pointerdown', () => {
        if (state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      session.on(global, 'keydown', (ev) => {
        if (ev.key === 'ArrowLeft') state.left = true;
        else if (ev.key === 'ArrowRight') state.right = true;
        else if (ev.key === ' ' || ev.key === 'ArrowUp') {
          state.firing = true;
          fireLaser();
        }
      });
      session.on(global, 'keyup', (ev) => {
        if (ev.key === 'ArrowLeft') state.left = false;
        else if (ev.key === 'ArrowRight') state.right = false;
        else if (ev.key === ' ' || ev.key === 'ArrowUp') state.firing = false;
      });

      const DRONE_COLORS = ['#22C55E', '#A855F7', '#EC4899', '#F59E0B'];

      session.loop((dt) => {
        stars.forEach((st) => {
          st.y += st.v * dt;
          if (st.y > H) {
            st.y = -2;
            st.x = Math.random() * W;
          }
        });

        if (!state.gameOver) {
          if (state.left) state.x -= 210 * dt;
          if (state.right) state.x += 210 * dt;
          state.x = Math.max(28, Math.min(W - 28, state.x));

          if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - dt);
          if (state.firing && state.cooldown <= 0) fireLaser();

          state.spawnTimer -= dt;
          if (state.spawnTimer <= 0) {
            state.spawnTimer = Math.max(0.65, 1.2 - state.score * 0.01);
            state.drones.push({
              x: 34 + Math.random() * (W - 68),
              y: -24,
              vy: 48 + Math.min(55, state.score * 1.4),
              phase: Math.random() * Math.PI * 2,
              color: DRONE_COLORS[Math.floor(Math.random() * DRONE_COLORS.length)],
            });
          }

          for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
            const b = state.bullets[i];
            b.y -= 360 * dt;
            if (b.y < -15) state.bullets.splice(i, 1);
          }

          for (let i = state.drones.length - 1; i >= 0; i -= 1) {
            const d = state.drones[i];
            d.y += d.vy * dt;
            d.phase += dt * 3;
            const dxDraw = d.x + Math.sin(d.phase) * 14;

            let destroyed = false;
            for (let j = state.bullets.length - 1; j >= 0; j -= 1) {
              const b = state.bullets[j];
              if (Math.hypot(b.x - dxDraw, b.y - d.y) < 24) {
                state.bullets.splice(j, 1);
                state.drones.splice(i, 1);
                state.score += 1;
                updateTopBadge(container, `⭐ ${state.score}`);
                Core.vibrate(15);
                spawnBurst(state.particles, dxDraw, d.y, [d.color, '#00F0FF', '#FACC15'], 10);
                destroyed = true;
                break;
              }
            }
            if (destroyed) continue;

            if (d.y > H - 28 || Math.hypot(dxDraw - state.x, d.y - state.y) < 28) {
              state.drones.splice(i, 1);
              state.lives -= 1;
              Core.vibrate(55);
              spawnBurst(state.particles, dxDraw, d.y, ['#EF4444', '#FEA619'], 12);
              if (state.lives <= 0) {
                state.gameOver = true;
                state.overAt = Date.now();
                Core.toast(`Missão espacial: ⭐ ${state.score}`);
              }
            }
          }
        }

        // Fundo espacial
        ctx.fillStyle = '#071124';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#E0F2FE';
        stars.forEach((st) => {
          ctx.fillRect(st.x, st.y, st.s, st.s);
        });

        // Lasers
        state.bullets.forEach((b) => {
          ctx.fillStyle = '#00F0FF';
          ctx.beginPath();
          roundRectPath(ctx, b.x - 3, b.y - 10, 6, 18, 3);
          ctx.fill();
        });

        // Drones alienigenas amigaveis
        state.drones.forEach((d) => {
          const dx = d.x + Math.sin(d.phase) * 14;
          ctx.save();
          // Antena
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(dx, d.y - 16);
          ctx.lineTo(dx, d.y - 23);
          ctx.stroke();
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(dx, d.y - 24, 3.5, 0, Math.PI * 2);
          ctx.fill();
          // Corpo fofo
          ctx.fillStyle = d.color;
          ctx.beginPath();
          roundRectPath(ctx, dx - 18, d.y - 15, 36, 26, 12);
          ctx.fill();
          // Olhinhos
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(dx - 6, d.y - 3, 5, 0, Math.PI * 2);
          ctx.arc(dx + 6, d.y - 3, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(dx - 5, d.y - 3, 2.3, 0, Math.PI * 2);
          ctx.arc(dx + 7, d.y - 3, 2.3, 0, Math.PI * 2);
          ctx.fill();
          // Sorriso
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(dx, d.y + 3, 5, 0.1 * Math.PI, 0.9 * Math.PI);
          ctx.stroke();
          ctx.restore();
        });

        // Nave do jogador
        ctx.save();
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(state.x - 7, state.y + 16);
        ctx.lineTo(state.x + 7, state.y + 16);
        ctx.lineTo(state.x, state.y + 28 + Math.random() * 5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(state.x, state.y - 24);
        ctx.lineTo(state.x + 22, state.y + 16);
        ctx.lineTo(state.x - 22, state.y + 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0A1628';
        ctx.beginPath();
        ctx.arc(state.x, state.y - 2, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        updateAndDrawParticles(ctx, state.particles, dt);
        drawHearts(ctx, state.lives, 3, 10, 10);

        if (state.gameOver) {
          drawGameOverOverlay(ctx, W, H, `Fim da Missão! ⭐ ${state.score}`, 'Toque para jogar de novo');
        }
      });
    },

    unmount() {
      if (this._session) {
        this._session.stop();
        this._session = null;
      }
    },
  };

  /* ==========================================================================
     3. QUEBRA BLOCOS — Breakout/Arkanoid + botoes gigantes (⬅️ / ➡️)
     ========================================================================== */
  Screens.quebra_blocos = {
    id: 'quebra_blocos',
    _session: null,

    mount(container) {
      this.unmount();
      const session = createSession();
      this._session = session;

      const body = Core.renderSubScreen(container, {
        title: 'Quebra Blocos',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-canvas-box" style="max-width:380px; margin:0 auto;">
            <canvas id="jk-blocos-cv" width="340" height="340"></canvas>
          </div>
          <div class="jk-grid-2" style="margin-top:auto;">
            <button type="button" id="jk-pad-left" class="jk-btn-3d jk-btn-grape" style="min-height:80px; font-size:2rem;" aria-label="Mover raquete para esquerda">⬅️</button>
            <button type="button" id="jk-pad-right" class="jk-btn-3d jk-btn-grape" style="min-height:80px; font-size:2rem;" aria-label="Mover raquete para direita">➡️</button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-blocos-cv');
      const ctx = canvas.getContext('2d');
      const W = 340;
      const H = 340;
      const ROW_COLORS = ['#EF4444', '#F59E0B', '#22C55E', '#38BDF8'];

      const makeBricks = () => {
        const list = [];
        const cols = 6;
        const rows = 4;
        const bw = 46;
        const bh = 20;
        const gap = 6;
        const startX = (W - (cols * bw + (cols - 1) * gap)) / 2;
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            list.push({
              x: startX + c * (bw + gap),
              y: 44 + r * (bh + gap),
              w: bw,
              h: bh,
              color: ROW_COLORS[r % ROW_COLORS.length],
              alive: true,
            });
          }
        }
        return list;
      };

      const state = {
        paddleX: W / 2,
        paddleW: 96,
        paddleY: 312,
        left: false,
        right: false,
        ballX: W / 2,
        ballY: 270,
        vx: 135,
        vy: -165,
        score: 0,
        lives: 3,
        bricks: makeBricks(),
        particles: [],
        gameOver: false,
        overAt: 0,
      };

      const resetBall = () => {
        state.ballX = state.paddleX;
        state.ballY = state.paddleY - 14;
        state.vx = (Math.random() < 0.5 ? -1 : 1) * 130;
        state.vy = -170;
      };

      const resetGame = () => {
        state.paddleX = W / 2;
        state.score = 0;
        state.lives = 3;
        state.bricks = makeBricks();
        state.particles = [];
        state.gameOver = false;
        resetBall();
        updateTopBadge(container, '⭐ 0');
      };

      bindHoldButton(session, body.querySelector('#jk-pad-left'), (v) => {
        state.left = v;
        if (v && state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      bindHoldButton(session, body.querySelector('#jk-pad-right'), (v) => {
        state.right = v;
        if (v && state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      session.on(canvas, 'pointerdown', (ev) => {
        if (state.gameOver && Date.now() - state.overAt > 450) {
          resetGame();
          return;
        }
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0) {
          const cx = ((ev.clientX - rect.left) / rect.width) * W;
          state.paddleX = Math.max(state.paddleW / 2 + 6, Math.min(W - state.paddleW / 2 - 6, cx));
        }
      });
      session.on(canvas, 'pointermove', (ev) => {
        if (ev.buttons === 0 && ev.pointerType === 'mouse') return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0) {
          const cx = ((ev.clientX - rect.left) / rect.width) * W;
          state.paddleX = Math.max(state.paddleW / 2 + 6, Math.min(W - state.paddleW / 2 - 6, cx));
        }
      });
      session.on(global, 'keydown', (ev) => {
        if (ev.key === 'ArrowLeft') state.left = true;
        else if (ev.key === 'ArrowRight') state.right = true;
      });
      session.on(global, 'keyup', (ev) => {
        if (ev.key === 'ArrowLeft') state.left = false;
        else if (ev.key === 'ArrowRight') state.right = false;
      });

      session.loop((dt) => {
        if (!state.gameOver) {
          if (state.left) state.paddleX -= 270 * dt;
          if (state.right) state.paddleX += 270 * dt;
          state.paddleX = Math.max(state.paddleW / 2 + 6, Math.min(W - state.paddleW / 2 - 6, state.paddleX));

          state.ballX += state.vx * dt;
          state.ballY += state.vy * dt;

          if (state.ballX <= 9) {
            state.ballX = 9;
            state.vx = Math.abs(state.vx);
          } else if (state.ballX >= W - 9) {
            state.ballX = W - 9;
            state.vx = -Math.abs(state.vx);
          }
          if (state.ballY <= 9) {
            state.ballY = 9;
            state.vy = Math.abs(state.vy);
          }

          // Colisao com raquete
          const pLeft = state.paddleX - state.paddleW / 2;
          const pRight = state.paddleX + state.paddleW / 2;
          if (
            state.vy > 0 &&
            state.ballY + 8 >= state.paddleY &&
            state.ballY - 8 <= state.paddleY + 14 &&
            state.ballX >= pLeft - 6 &&
            state.ballX <= pRight + 6
          ) {
            const offset = (state.ballX - state.paddleX) / (state.paddleW / 2);
            state.vx = offset * 190;
            state.vy = -Math.max(155, Math.abs(state.vy));
            state.ballY = state.paddleY - 9;
            Core.vibrate(12);
          }

          // Colisao com blocos
          let remaining = 0;
          for (let i = 0; i < state.bricks.length; i += 1) {
            const br = state.bricks[i];
            if (!br.alive) continue;
            remaining += 1;
            if (
              state.ballX + 8 >= br.x &&
              state.ballX - 8 <= br.x + br.w &&
              state.ballY + 8 >= br.y &&
              state.ballY - 8 <= br.y + br.h
            ) {
              br.alive = false;
              remaining -= 1;
              state.vy = -state.vy;
              state.score += 1;
              updateTopBadge(container, `⭐ ${state.score}`);
              Core.vibrate(18);
              spawnBurst(state.particles, br.x + br.w / 2, br.y + br.h / 2, [br.color, '#FFFFFF'], 9);
              break;
            }
          }

          if (remaining === 0) {
            Core.toast('Fase completa! 🎉');
            state.bricks = makeBricks();
            resetBall();
          }

          if (state.ballY > H + 14) {
            state.lives -= 1;
            Core.vibrate(55);
            if (state.lives <= 0) {
              state.gameOver = true;
              state.overAt = Date.now();
              Core.toast(`Fim de jogo! ⭐ ${state.score}`);
            } else {
              resetBall();
            }
          }
        }

        // Fundo
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, 0, W, H);

        // Blocos
        state.bricks.forEach((br) => {
          if (!br.alive) return;
          ctx.fillStyle = br.color;
          ctx.beginPath();
          roundRectPath(ctx, br.x, br.y, br.w, br.h, 6);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(br.x + 4, br.y + 3, br.w - 8, 4);
        });

        // Raquete
        ctx.fillStyle = '#00F0FF';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        roundRectPath(ctx, state.paddleX - state.paddleW / 2, state.paddleY, state.paddleW, 14, 7);
        ctx.fill();
        ctx.stroke();

        // Bola
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(state.ballX, state.ballY, 8, 0, Math.PI * 2);
        ctx.fill();

        updateAndDrawParticles(ctx, state.particles, dt);
        drawHearts(ctx, state.lives, 3, 10, 10);

        if (state.gameOver) {
          drawGameOverOverlay(ctx, W, H, `Muito bem! ⭐ ${state.score}`, 'Toque para jogar de novo');
        }
      });
    },

    unmount() {
      if (this._session) {
        this._session.stop();
        this._session = null;
      }
    },
  };

  /* ==========================================================================
     4. VOO JETPACK — Side-scrolling 340x320 + 1 botao gigante ("VOAR 🚀")
     ========================================================================== */
  Screens.voo_jetpack = {
    id: 'voo_jetpack',
    _session: null,

    mount(container) {
      this.unmount();
      const session = createSession();
      this._session = session;

      const body = Core.renderSubScreen(container, {
        title: 'Voo Jetpack',
        badge: '⭐ 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-canvas-box" style="max-width:380px; margin:0 auto;">
            <canvas id="jk-jet-cv" width="340" height="320"></canvas>
          </div>
          <div style="margin-top:auto;">
            <button type="button" id="jk-jet-fly" class="jk-btn-3d jk-btn-sun" style="width:100%; min-height:84px; font-size:1.5rem;">
              VOAR 🚀
            </button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-jet-cv');
      const ctx = canvas.getContext('2d');
      const W = 340;
      const H = 320;

      const state = {
        y: 150,
        vy: 0,
        flying: false,
        score: 0,
        lives: 3,
        invuln: 0,
        scroll: 0,
        spawnStar: 0.5,
        spawnHazard: 1.5,
        stars: [],
        hazards: [],
        particles: [],
        gameOver: false,
        overAt: 0,
      };

      const resetGame = () => {
        state.y = 150;
        state.vy = 0;
        state.score = 0;
        state.lives = 3;
        state.invuln = 0;
        state.stars = [];
        state.hazards = [];
        state.particles = [];
        state.gameOver = false;
        updateTopBadge(container, '⭐ 0');
      };

      bindHoldButton(session, body.querySelector('#jk-jet-fly'), (v) => {
        state.flying = v;
        if (v && state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      session.on(canvas, 'pointerdown', () => {
        if (state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      session.on(global, 'keydown', (ev) => {
        if (ev.key === ' ' || ev.key === 'ArrowUp') state.flying = true;
      });
      session.on(global, 'keyup', (ev) => {
        if (ev.key === ' ' || ev.key === 'ArrowUp') state.flying = false;
      });

      session.loop((dt) => {
        if (!state.gameOver) {
          state.scroll = (state.scroll + 90 * dt) % 180;
          if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

          const accel = state.flying ? -540 : 410;
          state.vy = Math.max(-230, Math.min(240, state.vy + accel * dt));
          state.y += state.vy * dt;
          if (state.y < 28) {
            state.y = 28;
            state.vy = 0;
          } else if (state.y > H - 46) {
            state.y = H - 46;
            state.vy = 0;
          }

          if (state.flying && Math.random() < 0.75) {
            state.particles.push({
              x: 56,
              y: state.y + 12,
              vx: -90 - Math.random() * 40,
              vy: 30 + Math.random() * 40,
              life: 0.3,
              maxLife: 0.3,
              r: 4 + Math.random() * 3,
              color: Math.random() < 0.5 ? '#F97316' : '#FACC15',
            });
          }

          state.spawnStar -= dt;
          if (state.spawnStar <= 0) {
            state.spawnStar = 0.9;
            state.stars.push({ x: W + 20, y: 42 + Math.random() * (H - 105), spin: 0 });
          }

          state.spawnHazard -= dt;
          if (state.spawnHazard <= 0) {
            state.spawnHazard = Math.max(1.3, 2.2 - state.score * 0.02);
            state.hazards.push({ x: W + 30, y: 50 + Math.random() * (H - 115) });
          }

          for (let i = state.stars.length - 1; i >= 0; i -= 1) {
            const st = state.stars[i];
            st.x -= 135 * dt;
            st.spin += dt * 3;
            if (st.x < -25) {
              state.stars.splice(i, 1);
              continue;
            }
            if (Math.hypot(st.x - 74, st.y - state.y) < 30) {
              state.stars.splice(i, 1);
              state.score += 1;
              updateTopBadge(container, `⭐ ${state.score}`);
              Core.vibrate(18);
              spawnBurst(state.particles, 74, state.y, ['#FACC15', '#38BDF8', '#FFFFFF'], 10);
            }
          }

          for (let i = state.hazards.length - 1; i >= 0; i -= 1) {
            const hz = state.hazards[i];
            hz.x -= 150 * dt;
            if (hz.x < -36) {
              state.hazards.splice(i, 1);
              continue;
            }
            if (state.invuln <= 0 && Math.hypot(hz.x - 74, hz.y - state.y) < 28) {
              state.hazards.splice(i, 1);
              state.lives -= 1;
              state.invuln = 1.2;
              Core.vibrate(55);
              spawnBurst(state.particles, 74, state.y, ['#94A3B8', '#EF4444'], 10);
              if (state.lives <= 0) {
                state.gameOver = true;
                state.overAt = Date.now();
                Core.toast(`Super voo! ⭐ ${state.score}`);
              }
            }
          }
        }

        // Ceu gradiente
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#0EA5E9');
        grad.addColorStop(1, '#BAE6FD');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Nuvens decorativas
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        for (let i = 0; i < 3; i += 1) {
          const cx = ((i * 140 - state.scroll + 360) % 420) - 40;
          const cy = 54 + (i % 2) * 46;
          ctx.beginPath();
          ctx.arc(cx, cy, 18, 0, Math.PI * 2);
          ctx.arc(cx + 16, cy - 6, 20, 0, Math.PI * 2);
          ctx.arc(cx + 34, cy, 16, 0, Math.PI * 2);
          ctx.fill();
        }

        // Chao verde
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(0, H - 24, W, 24);

        // Estrelas
        state.stars.forEach((st) => {
          drawStarShape(ctx, st.x, st.y, 14, 6, '#FACC15');
        });

        // Nuvens de tempestade (obstaculos)
        state.hazards.forEach((hz) => {
          ctx.save();
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.arc(hz.x - 10, hz.y, 14, 0, Math.PI * 2);
          ctx.arc(hz.x + 8, hz.y - 4, 16, 0, Math.PI * 2);
          ctx.arc(hz.x + 18, hz.y + 2, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(hz.x + 2, hz.y + 6);
          ctx.lineTo(hz.x - 4, hz.y + 16);
          ctx.lineTo(hz.x + 2, hz.y + 16);
          ctx.lineTo(hz.x - 2, hz.y + 25);
          ctx.lineTo(hz.x + 8, hz.y + 13);
          ctx.lineTo(hz.x + 2, hz.y + 13);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });

        // Heroi Jarvis com jetpack
        ctx.save();
        if (state.invuln > 0 && Math.floor(state.invuln * 12) % 2 === 0) {
          ctx.globalAlpha = 0.45;
        }
        // Mochila jetpack
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        roundRectPath(ctx, 52, state.y - 10, 14, 24, 5);
        ctx.fill();
        // Cabeca / capacete Jarvis
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#0057B9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        roundRectPath(ctx, 62, state.y - 18, 28, 28, 10);
        ctx.fill();
        ctx.stroke();
        // Visor
        ctx.fillStyle = '#0A1628';
        ctx.beginPath();
        roundRectPath(ctx, 69, state.y - 12, 18, 14, 5);
        ctx.fill();
        ctx.fillStyle = '#00F0FF';
        ctx.beginPath();
        ctx.arc(75, state.y - 5, 2.5, 0, Math.PI * 2);
        ctx.arc(82, state.y - 5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        updateAndDrawParticles(ctx, state.particles, dt);
        drawHearts(ctx, state.lives, 3, 10, 10);

        if (state.gameOver) {
          drawGameOverOverlay(ctx, W, H, `Fim do Voo! ⭐ ${state.score}`, 'Toque para voar de novo');
        }
      });
    },

    unmount() {
      if (this._session) {
        this._session.stop();
        this._session = null;
      }
    },
  };

  /* ==========================================================================
     5. AVENTURA RESGATE — Canvas reutilizavel (340x320) + 3 veiculos + 2 botoes
     ========================================================================== */
  Screens.aventura_resgate = {
    id: 'aventura_resgate',
    _session: null,

    mount(container) {
      this.unmount();
      const session = createSession();
      this._session = session;

      const VEHICLES = {
        heli: { icon: '🚁', label: 'Céu', skyTop: '#2563EB', skyBot: '#93C5FD', floor: '#22C55E', target: '🐤' },
        sub: { icon: '🌊', label: 'Mar', skyTop: '#0369A1', skyBot: '#0E7490', floor: '#EAB308', target: '🐠' },
        skate: { icon: '🛹', label: 'Parque', skyTop: '#38BDF8', skyBot: '#DCFCE7', floor: '#475569', target: '🐶' },
      };

      const body = Core.renderSubScreen(container, {
        title: 'Aventura Resgate',
        badge: '🆘 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-grid-3" id="jk-resgate-pills">
            <button type="button" class="jk-btn-3d jk-btn-primary" data-veh="heli" style="min-height:72px; font-size:2rem;" aria-label="Helicóptero">🚁</button>
            <button type="button" class="jk-btn-3d jk-btn-sun" data-veh="sub" style="min-height:72px; font-size:2rem; opacity:0.78;" aria-label="Submarino">🌊</button>
            <button type="button" class="jk-btn-3d jk-btn-sun" data-veh="skate" style="min-height:72px; font-size:2rem; opacity:0.78;" aria-label="Skate">🛹</button>
          </div>
          <div class="jk-canvas-box" style="max-width:380px; margin:0 auto;">
            <canvas id="jk-resgate-cv" width="340" height="320"></canvas>
          </div>
          <div class="jk-grid-2" style="margin-top:auto;">
            <button type="button" id="jk-res-up" class="jk-btn-3d jk-btn-primary" style="min-height:78px; font-size:1.2rem;">SUBIR ⬆️</button>
            <button type="button" id="jk-res-turbo" class="jk-btn-3d jk-btn-sun" style="min-height:78px; font-size:1.2rem;">TURBO ⚡</button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-resgate-cv');
      const ctx = canvas.getContext('2d');
      const W = 340;
      const H = 320;

      const state = {
        vehicle: 'heli',
        y: 160,
        vy: 0,
        upHeld: false,
        turboTimer: 0,
        score: 0,
        lives: 3,
        invuln: 0,
        scroll: 0,
        rescues: [],
        obstacles: [],
        particles: [],
        spawnRescue: 0.6,
        spawnObs: 1.5,
        gameOver: false,
        overAt: 0,
      };

      const resetGame = () => {
        state.y = 160;
        state.vy = 0;
        state.turboTimer = 0;
        state.score = 0;
        state.lives = 3;
        state.invuln = 0;
        state.rescues = [];
        state.obstacles = [];
        state.particles = [];
        state.gameOver = false;
        updateTopBadge(container, '🆘 0');
      };

      const pills = body.querySelectorAll('[data-veh]');
      pills.forEach((btn) => {
        bindTapButton(session, btn, () => {
          const next = btn.getAttribute('data-veh');
          if (!VEHICLES[next]) return;
          state.vehicle = next;
          pills.forEach((p) => {
            const active = p === btn;
            p.classList.toggle('jk-btn-primary', active);
            p.classList.toggle('jk-btn-sun', !active);
            p.style.opacity = active ? '1' : '0.78';
          });
          spawnBurst(state.particles, 76, state.y, ['#00F0FF', '#FACC15', '#FFFFFF'], 12);
        });
      });

      bindHoldButton(session, body.querySelector('#jk-res-up'), (v) => {
        state.upHeld = v;
        if (v && state.gameOver && Date.now() - state.overAt > 450) resetGame();
        if (v && state.vehicle === 'skate') {
          state.vy = -255;
        }
      });

      bindTapButton(session, body.querySelector('#jk-res-turbo'), () => {
        if (state.gameOver) {
          if (Date.now() - state.overAt > 450) resetGame();
          return;
        }
        state.turboTimer = 1.6;
        spawnBurst(state.particles, 72, state.y, ['#FACC15', '#00F0FF', '#F97316'], 14);
      });

      session.on(canvas, 'pointerdown', () => {
        if (state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });

      session.loop((dt) => {
        const theme = VEHICLES[state.vehicle];
        const worldSpeed = state.turboTimer > 0 ? 250 : 135;

        if (!state.gameOver) {
          state.scroll = (state.scroll + worldSpeed * dt) % 120;
          if (state.turboTimer > 0) state.turboTimer = Math.max(0, state.turboTimer - dt);
          if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

          const accel = state.upHeld ? -520 : 390;
          state.vy = Math.max(-240, Math.min(240, state.vy + accel * dt));
          state.y += state.vy * dt;
          if (state.y < 34) {
            state.y = 34;
            state.vy = 0;
          } else if (state.y > H - 46) {
            state.y = H - 46;
            state.vy = 0;
          }

          if (state.turboTimer > 0 && Math.random() < 0.7) {
            state.particles.push({
              x: 52,
              y: state.y,
              vx: -140,
              vy: (Math.random() - 0.5) * 40,
              life: 0.28,
              maxLife: 0.28,
              r: 4,
              color: '#00F0FF',
            });
          }

          state.spawnRescue -= dt;
          if (state.spawnRescue <= 0) {
            state.spawnRescue = 0.95;
            state.rescues.push({ x: W + 24, y: 48 + Math.random() * (H - 110) });
          }

          state.spawnObs -= dt;
          if (state.spawnObs <= 0) {
            state.spawnObs = 1.65;
            state.obstacles.push({ x: W + 28, y: 52 + Math.random() * (H - 110) });
          }

          for (let i = state.rescues.length - 1; i >= 0; i -= 1) {
            const r = state.rescues[i];
            r.x -= worldSpeed * dt;
            if (r.x < -30) {
              state.rescues.splice(i, 1);
              continue;
            }
            if (Math.hypot(r.x - 76, r.y - state.y) < 32) {
              state.rescues.splice(i, 1);
              state.score += 1;
              updateTopBadge(container, `🆘 ${state.score}`);
              Core.vibrate(20);
              spawnBurst(state.particles, 76, state.y, ['#FACC15', '#22C55E', '#FFFFFF'], 10);
            }
          }

          for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
            const ob = state.obstacles[i];
            ob.x -= (worldSpeed + 20) * dt;
            if (ob.x < -32) {
              state.obstacles.splice(i, 1);
              continue;
            }
            if (Math.hypot(ob.x - 76, ob.y - state.y) < 28) {
              if (state.turboTimer > 0) {
                state.obstacles.splice(i, 1);
                spawnBurst(state.particles, ob.x, ob.y, ['#00F0FF', '#FACC15'], 12);
              } else if (state.invuln <= 0) {
                state.obstacles.splice(i, 1);
                state.lives -= 1;
                state.invuln = 1.2;
                Core.vibrate(55);
                if (state.lives <= 0) {
                  state.gameOver = true;
                  state.overAt = Date.now();
                  Core.toast(`Resgates feitos: 🆘 ${state.score}`);
                }
              }
            }
          }
        }

        // Fundo tematico
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, theme.skyTop);
        grad.addColorStop(1, theme.skyBot);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Chão
        ctx.fillStyle = theme.floor;
        ctx.fillRect(0, H - 26, W, 26);

        // Amigos para resgatar
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '26px sans-serif';
        state.rescues.forEach((r) => {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath();
          ctx.arc(r.x, r.y, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillText(theme.target, r.x, r.y + 1);
        });

        // Obstaculos
        state.obstacles.forEach((ob) => {
          ctx.fillStyle = '#EF4444';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ob.x, ob.y, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText('✖', ob.x, ob.y + 1);
        });

        // Veiculo do jogador
        if (state.invuln > 0 && Math.floor(state.invuln * 12) % 2 === 0) {
          ctx.globalAlpha = 0.45;
        }
        if (state.turboTimer > 0) {
          ctx.strokeStyle = '#00F0FF';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(76, state.y, 26, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = '34px sans-serif';
        ctx.fillText(theme.icon, 76, state.y + 2);
        ctx.restore();

        updateAndDrawParticles(ctx, state.particles, dt);
        drawHearts(ctx, state.lives, 3, 10, 10);

        if (state.gameOver) {
          drawGameOverOverlay(ctx, W, H, `Resgates: 🆘 ${state.score}`, 'Toque para resgatar de novo');
        }
      });
    },

    unmount() {
      if (this._session) {
        this._session.stop();
        this._session = null;
      }
    },
  };

  /* ==========================================================================
     6. COBRINHA — Grade colorida (340x320) + D-pad gigante em cruz
     ========================================================================== */
  Screens.cobrinha = {
    id: 'cobrinha',
    _session: null,

    mount(container) {
      this.unmount();
      const session = createSession();
      this._session = session;

      const body = Core.renderSubScreen(container, {
        title: 'Cobrinha',
        badge: '🍎 0',
        backTo: 'jogos',
        bodyHtml: `
          <div class="jk-canvas-box" style="max-width:360px; margin:0 auto;">
            <canvas id="jk-snake-cv" width="340" height="320"></canvas>
          </div>
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; max-width:340px; width:100%; margin:auto auto 0;">
            <div></div>
            <button type="button" id="jk-sn-up" class="jk-btn-3d jk-btn-primary" style="min-height:72px; font-size:1.75rem;" aria-label="Cima">⬆️</button>
            <div></div>
            <button type="button" id="jk-sn-left" class="jk-btn-3d jk-btn-primary" style="min-height:72px; font-size:1.75rem;" aria-label="Esquerda">⬅️</button>
            <button type="button" id="jk-sn-down" class="jk-btn-3d jk-btn-primary" style="min-height:72px; font-size:1.75rem;" aria-label="Baixo">⬇️</button>
            <button type="button" id="jk-sn-right" class="jk-btn-3d jk-btn-primary" style="min-height:72px; font-size:1.75rem;" aria-label="Direita">➡️</button>
          </div>
        `,
      });

      const canvas = body.querySelector('#jk-snake-cv');
      const ctx = canvas.getContext('2d');
      const W = 340;
      const H = 320;
      const CELL = 20;
      const COLS = W / CELL; // 17
      const ROWS = H / CELL; // 16
      const SNAKE_COLORS = ['#22C55E', '#10B981', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B'];

      const state = {
        body: [
          { x: 8, y: 8 },
          { x: 7, y: 8 },
          { x: 6, y: 8 },
        ],
        dir: { x: 1, y: 0 },
        nextDir: { x: 1, y: 0 },
        food: { x: 12, y: 8 },
        score: 0,
        stepAcc: 0,
        particles: [],
        gameOver: false,
        overAt: 0,
      };

      const spawnFood = () => {
        for (let tries = 0; tries < 80; tries += 1) {
          const fx = Math.floor(Math.random() * COLS);
          const fy = Math.floor(Math.random() * ROWS);
          if (!state.body.some((s) => s.x === fx && s.y === fy)) {
            state.food = { x: fx, y: fy };
            return;
          }
        }
      };

      const resetGame = () => {
        state.body = [
          { x: 8, y: 8 },
          { x: 7, y: 8 },
          { x: 6, y: 8 },
        ];
        state.dir = { x: 1, y: 0 };
        state.nextDir = { x: 1, y: 0 };
        state.score = 0;
        state.stepAcc = 0;
        state.particles = [];
        state.gameOver = false;
        spawnFood();
        updateTopBadge(container, '🍎 0');
      };

      const setDir = (dx, dy) => {
        if (state.gameOver) {
          if (Date.now() - state.overAt > 450) resetGame();
          return;
        }
        if (state.dir.x + dx === 0 && state.dir.y + dy === 0) return;
        state.nextDir = { x: dx, y: dy };
      };

      bindTapButton(session, body.querySelector('#jk-sn-up'), () => setDir(0, -1));
      bindTapButton(session, body.querySelector('#jk-sn-down'), () => setDir(0, 1));
      bindTapButton(session, body.querySelector('#jk-sn-left'), () => setDir(-1, 0));
      bindTapButton(session, body.querySelector('#jk-sn-right'), () => setDir(1, 0));
      session.on(canvas, 'pointerdown', () => {
        if (state.gameOver && Date.now() - state.overAt > 450) resetGame();
      });
      session.on(global, 'keydown', (ev) => {
        if (ev.key === 'ArrowUp') setDir(0, -1);
        else if (ev.key === 'ArrowDown') setDir(0, 1);
        else if (ev.key === 'ArrowLeft') setDir(-1, 0);
        else if (ev.key === 'ArrowRight') setDir(1, 0);
      });

      session.loop((dt) => {
        if (!state.gameOver) {
          const stepInterval = Math.max(0.145, 0.23 - state.score * 0.004);
          state.stepAcc += dt;
          if (state.stepAcc >= stepInterval) {
            state.stepAcc -= stepInterval;
            state.dir = state.nextDir;
            const head = state.body[0];
            const nx = (head.x + state.dir.x + COLS) % COLS;
            const ny = (head.y + state.dir.y + ROWS) % ROWS;
            const eating = nx === state.food.x && ny === state.food.y;
            const checkLen = eating ? state.body.length : state.body.length - 1;
            const hitSelf = state.body.slice(0, checkLen).some((s) => s.x === nx && s.y === ny);

            if (hitSelf) {
              state.gameOver = true;
              state.overAt = Date.now();
              Core.vibrate(65);
              Core.toast(`Cobrinha cresceu! 🍎 ${state.score}`);
            } else {
              state.body.unshift({ x: nx, y: ny });
              if (eating) {
                state.score += 1;
                updateTopBadge(container, `🍎 ${state.score}`);
                Core.vibrate(20);
                spawnBurst(
                  state.particles,
                  nx * CELL + CELL / 2,
                  ny * CELL + CELL / 2,
                  ['#EF4444', '#FACC15', '#22C55E'],
                  10
                );
                spawnFood();
              } else {
                state.body.pop();
              }
            }
          }
        }

        // Gramado em xadrez suave
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#ECFDF5' : '#D1FAE5';
            ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
          }
        }

        // Fruta
        const fx = state.food.x * CELL + CELL / 2;
        const fy = state.food.y * CELL + CELL / 2;
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(fx, fy + 1, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.ellipse(fx + 3, fy - 7, 4, 2.5, -0.5, 0, Math.PI * 2);
        ctx.fill();

        // Cobrinha colorida
        for (let i = state.body.length - 1; i >= 0; i -= 1) {
          const seg = state.body[i];
          const sx = seg.x * CELL;
          const sy = seg.y * CELL;
          ctx.fillStyle = SNAKE_COLORS[i % SNAKE_COLORS.length];
          ctx.beginPath();
          roundRectPath(ctx, sx + 1, sy + 1, CELL - 2, CELL - 2, i === 0 ? 8 : 6);
          ctx.fill();

          if (i === 0) {
            ctx.fillStyle = '#FFFFFF';
            const ex1 = sx + CELL / 2 + (state.dir.x * 3 || -4);
            const ey1 = sy + CELL / 2 + (state.dir.y * 3 || -4);
            const ex2 = sx + CELL / 2 + (state.dir.x * 3 || 4);
            const ey2 = sy + CELL / 2 + (state.dir.y * 3 || 4);
            ctx.beginPath();
            ctx.arc(ex1, ey1, 3, 0, Math.PI * 2);
            ctx.arc(ex2, ey2, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.arc(ex1, ey1, 1.5, 0, Math.PI * 2);
            ctx.arc(ex2, ey2, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        updateAndDrawParticles(ctx, state.particles, dt);

        if (state.gameOver) {
          drawGameOverOverlay(ctx, W, H, `Cobrinha: 🍎 ${state.score}`, 'Toque para brincar de novo');
        }
      });
    },

    unmount() {
      if (this._session) {
        this._session.stop();
        this._session = null;
      }
    },
  };
})(window);

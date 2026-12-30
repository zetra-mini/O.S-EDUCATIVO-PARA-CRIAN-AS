/*
 * Nobi Kids — 10 jogos novos para 4 anos
 * ----------------------------------------------------
 * Brincar:  🐹 Toupeira, 🎣 Pescaria, 🥚 Ovo Surpresa, 🧽 Lava-Jato, 🎶 Orquestra
 * Números:  🐸 Trilha do Sapo, 🍪 Lanche dos Bichos, 🚂 Trenzinho, ⭐ Liga-Pontos, 🃏 Memória dos Números
 *
 * Mesmas regras dos outros jogos: nada para ler, figuras grandes, Nobi fala,
 * errar não tira nada e tudo termina com comemoração. Só emojis até a versão 11
 * (aparecem em Android antigo).
 */
(function () {
  'use strict';
  if (!window.KidGames || !window.KidGames.motor) return;
  const K = window.KidGames;
  const { abrirTela, falar, tom, embaralhar, escolher, confete } = K.motor;

  const EXTENSO = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];
  const ext = n => EXTENSO[n] || String(n);
  const sorteio = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const barra = icone => `<div class="kg-progress"><span class="kg-progress-fill"></span><span class="kg-progress-coin">${icone}</span></div>`;
  const avancar = (root, feitos, meta) => {
    const f = root.querySelector('.kg-progress-fill');
    if (f) f.style.width = Math.min(100, (feitos / meta) * 100) + '%';
  };

  // ======================================================================
  // 🎮 BRINCAR
  // ======================================================================

  // 🐹 Toupeira: bichinhos aparecem nos buracos; toque neles antes que se escondam
  K.registrar('toupeira', () => abrirTela('🐹 Toupeira', (root, ctx) => {
    const META = 10, BICHOS = ['🐹', '🐰', '🐭', '🐸', '🐻', '🐷'];
    function iniciar() {
      root.className = 'kg-root kb-toupeira';
      root.innerHTML = barra('🐹') + `<div class="kg-arena kb-gramado"><div class="kb-buracos">${
        Array.from({ length: 6 }, (_, i) => `<div class="kb-buraco"><button type="button" class="kb-bicho" data-i="${i}" aria-label="Bichinho"></button></div>`).join('')
      }</div></div>`;
      const botoes = Array.from(root.querySelectorAll('.kb-bicho'));
      let pegos = 0, fim = false, ultimo = -1;
      botoes.forEach(b => b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!b.classList.contains('sobe') || b.classList.contains('pego')) return;
        b.classList.add('pego'); pegos++; avancar(root, pegos, META);
        tom(880, 70); ctx.depois(80, () => tom(1175, 90));
        ctx.depois(350, () => b.classList.remove('sobe', 'pego'));
        if (pegos >= META && !fim) {
          fim = true; confete();
          ctx.depois(700, () => ctx.fim(root, { nomeJogo: 'Toupeira', fala: 'Você pegou todos os bichinhos! Que mãozinha rápida!', deNovo: iniciar }));
        } else if (pegos % 3 === 0) falar(escolher(['Peguei!', 'Boa!', 'Muito rápido!']));
      }));
      function aparecer() {
        if (!ctx.vivo() || fim) return;
        let i = sorteio(0, 5);
        if (i === ultimo) i = (i + 1) % 6;
        ultimo = i;
        const b = botoes[i];
        b.textContent = escolher(BICHOS);
        b.classList.add('sobe');
        const fica = Math.max(1100, 1900 - pegos * 70); // fica um pouco mais rápido a cada um
        ctx.depois(fica, () => { if (!b.classList.contains('pego')) b.classList.remove('sobe'); });
        ctx.depois(fica * 0.75, aparecer);
      }
      falar('Os bichinhos vão aparecer nos buracos. Toque neles bem rápido!');
      ctx.depois(1200, aparecer);
    }
    iniciar();
  }));

  // 🎣 Pescaria: peixes nadam de um lado para o outro; toque para pescar
  K.registrar('pescaria', () => abrirTela('🎣 Pescaria', (root, ctx) => {
    const META = 8, PEIXES = ['🐟', '🐠', '🐡', '🦀', '🐙'];
    let raf = 0;
    ctx.aoFechar(() => cancelAnimationFrame(raf));
    function iniciar() {
      cancelAnimationFrame(raf);
      root.className = 'kg-root kb-pescaria';
      root.innerHTML = barra('🧺') + '<div class="kg-arena kb-agua"><span class="kb-cesto">🧺<b>0</b></span></div>';
      const agua = root.querySelector('.kb-agua'), cont = root.querySelector('.kb-cesto b');
      let pescados = 0, fim = false, gerar = 0.2, t0 = performance.now();
      const nadando = [];
      function novo() {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'kb-peixe' + (dir < 0 ? ' kb-esq' : ''); b.setAttribute('aria-label', 'Peixe');
        b.textContent = escolher(PEIXES);
        const o = { el: b, x: dir > 0 ? -18 : 108, y: 22 + Math.random() * 60, v: (11 + Math.random() * 8) * dir, fase: Math.random() * 6 };
        b.style.top = o.y + '%';
        b.addEventListener('pointerdown', e => {
          e.preventDefault();
          if (b.classList.contains('pescado')) return;
          b.classList.add('pescado'); pescados++; cont.textContent = pescados; avancar(root, pescados, META);
          tom(660, 60); ctx.depois(70, () => tom(990, 110));
          ctx.depois(500, () => b.remove());
          if (pescados >= META && !fim) {
            fim = true; cancelAnimationFrame(raf); confete();
            ctx.depois(800, () => ctx.fim(root, { nomeJogo: 'Pescaria', fala: `Você pescou ${ext(META)} peixinhos! Que pescaria!`, deNovo: iniciar }));
          } else falar(ext(pescados) + '!');
        });
        agua.appendChild(b); nadando.push(o);
      }
      function passo(t) {
        if (!ctx.vivo() || fim) return;
        const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
        gerar -= dt;
        if (gerar <= 0 && nadando.length < 5) { gerar = 1.1 + Math.random() * 0.8; novo(); }
        for (let k = nadando.length - 1; k >= 0; k--) {
          const o = nadando[k];
          o.x += o.v * dt; o.fase += dt * 3;
          o.el.style.left = o.x + '%';
          o.el.style.marginTop = (Math.sin(o.fase) * 6) + 'px';
          if (o.x < -25 || o.x > 115 || !o.el.isConnected) { o.el.remove(); nadando.splice(k, 1); }
        }
        raf = requestAnimationFrame(passo);
      }
      falar('Toque nos peixinhos para pescar!');
      raf = requestAnimationFrame(passo);
    }
    iniciar();
  }));

  // 🥚 Ovo Surpresa: toques chocam o ovo e nasce um bichinho diferente
  const FILHOTES = [
    { e: '🐥', n: 'um pintinho' }, { e: '🐢', n: 'uma tartaruguinha' }, { e: '🦖', n: 'um dinossauro' },
    { e: '🐊', n: 'um jacarezinho' }, { e: '🐍', n: 'uma cobrinha' }, { e: '🐧', n: 'um pinguim' },
    { e: '🦕', n: 'um dinossauro pescoçudo' }, { e: '🐉', n: 'um dragãozinho' }, { e: '🦜', n: 'um papagaio' },
    { e: '🦆', n: 'um patinho' }
  ];
  K.registrar('ovo_surpresa', () => abrirTela('🥚 Ovo Surpresa', (root, ctx) => {
    const OVOS = 5;
    function iniciar() {
      root.className = 'kg-root kb-ovos';
      const fila = embaralhar(FILHOTES).slice(0, OVOS);
      let n = 0;
      root.innerHTML = barra('🥚') + `<div class="kg-arena kb-ninho">
          <button type="button" class="kb-ovo" aria-label="Ovo"><span class="kb-ovo-e">🥚</span><span class="kb-rachado"></span></button>
          <div class="kb-colecao" aria-label="Bichinhos que nasceram"></div>
        </div>`;
      const ovo = root.querySelector('.kb-ovo'), col = root.querySelector('.kb-colecao');
      let toques = 0, precisa = sorteio(5, 8), chocando = true;
      ovo.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!chocando) return;
        toques++;
        ovo.classList.remove('kb-treme'); void ovo.offsetWidth; ovo.classList.add('kb-treme');
        ovo.dataset.rachado = String(Math.min(3, Math.floor((toques / precisa) * 4)));
        tom(400 + toques * 60, 60);
        if (toques >= precisa) {
          chocando = false;
          const f = fila[n];
          ovo.querySelector('.kb-ovo-e').textContent = f.e;
          ovo.classList.add('kb-nasceu'); ovo.dataset.rachado = '0';
          tom(784, 100); ctx.depois(120, () => tom(1047, 160)); confete();
          falar(`Nasceu ${f.n}!`);
          n++; avancar(root, n, OVOS);
          ctx.depois(1600, () => {
            const s = document.createElement('span'); s.textContent = f.e; col.appendChild(s);
            if (n >= OVOS) {
              ctx.fim(root, { nomeJogo: 'Ovo Surpresa', fala: 'Nasceram cinco filhotes! Que família grande!', deNovo: iniciar });
              return;
            }
            ovo.classList.remove('kb-nasceu');
            ovo.querySelector('.kb-ovo-e').textContent = '🥚';
            toques = 0; precisa = sorteio(5, 8); chocando = true;
            falar('Outro ovo! Toque para chocar!');
          });
        }
      });
      falar('Toque no ovo várias vezes para ele chocar. Que bichinho será?');
    }
    iniciar();
  }));

  // 🧽 Lava-Jato: esfregue com o dedo até tirar toda a lama do carro
  K.registrar('lava_jato', () => abrirTela('🧽 Lava-Jato', (root, ctx) => {
    const VEICULOS = embaralhar(['🚗', '🚌', '🚒', '🚜', '🚓', '🚕']).slice(0, 3);
    const NOMES = { '🚗': 'o carro todo sujo', '🚌': 'o ônibus todo sujo', '🚒': 'o caminhão de bombeiro todo sujo',
      '🚜': 'o trator todo sujo', '🚓': 'a viatura toda suja', '🚕': 'o táxi todo sujo' };
    function iniciar() {
      root.className = 'kg-root kb-lavajato';
      let idx = 0;
      root.innerHTML = barra('🧽') + '<div class="kg-arena kb-garagem"><span class="kb-veiculo"></span><div class="kb-sujeira"></div></div>';
      const arena = root.querySelector('.kb-garagem'), sujeira = root.querySelector('.kb-sujeira'), veic = root.querySelector('.kb-veiculo');
      let restantes = 0, esfregando = false, ultimoSom = 0;
      function sujar() {
        veic.textContent = VEICULOS[idx];
        veic.classList.remove('kb-brilha');
        sujeira.innerHTML = '';
        restantes = 9;
        for (let k = 0; k < restantes; k++) {
          const m = document.createElement('span');
          m.className = 'kb-lama';
          m.dataset.vida = '4';
          m.style.left = (22 + (k % 3) * 22 + Math.random() * 8) + '%';
          m.style.top = (28 + Math.floor(k / 3) * 17 + Math.random() * 6) + '%';
          m.style.setProperty('--t', (44 + Math.random() * 22) + 'px');
          sujeira.appendChild(m);
        }
        falar(`Olha ${NOMES[VEICULOS[idx]] || 'o carro todo sujo'}! Esfregue com o dedo para limpar!`);
      }
      function esfregar(x, y) {
        const alvo = document.elementFromPoint(x, y);
        if (!alvo || !alvo.classList || !alvo.classList.contains('kb-lama')) return;
        const vida = Number(alvo.dataset.vida) - 1;
        alvo.dataset.vida = String(vida);
        alvo.style.opacity = String(Math.max(0, vida / 4));
        const agora = performance.now();
        if (agora - ultimoSom > 120) { ultimoSom = agora; tom(1200 + Math.random() * 400, 30); }
        if (vida <= 0) {
          alvo.remove(); restantes--;
          const b = document.createElement('span'); b.className = 'kb-bolha'; b.style.left = alvo.style.left; b.style.top = alvo.style.top;
          sujeira.appendChild(b); ctx.depois(700, () => b.remove());
          if (restantes <= 0) limpo();
        }
      }
      function limpo() {
        veic.classList.add('kb-brilha'); confete();
        tom(784, 100); ctx.depois(130, () => tom(988, 100)); ctx.depois(260, () => tom(1319, 200));
        idx++; avancar(root, idx, VEICULOS.length);
        if (idx >= VEICULOS.length) {
          ctx.depois(1300, () => ctx.fim(root, { nomeJogo: 'Lava-Jato', fala: 'Tudo limpinho e brilhando! Você é demais no lava-jato!', deNovo: iniciar }));
        } else {
          falar('Brilhando! Agora o próximo!');
          ctx.depois(1700, sujar);
        }
      }
      arena.addEventListener('pointerdown', e => { esfregando = true; esfregar(e.clientX, e.clientY); });
      arena.addEventListener('pointermove', e => { if (esfregando || e.pointerType === 'mouse') esfregar(e.clientX, e.clientY); });
      const parar = () => { esfregando = false; };
      arena.addEventListener('pointerup', parar);
      arena.addEventListener('pointercancel', parar);
      arena.addEventListener('pointerleave', parar);
      sujar();
    }
    iniciar();
  }));

  // 🎶 Orquestra: Nobi toca os bichinhos numa ordem; a criança repete
  K.registrar('orquestra', () => abrirTela('🎶 Orquestra', (root, ctx) => {
    const BANDA = [
      { e: '🐶', f: 392, n: 'cachorro' }, { e: '🐱', f: 523, n: 'gato' },
      { e: '🐮', f: 330, n: 'vaca' }, { e: '🐸', f: 659, n: 'sapo' }
    ];
    const TAMANHOS = [2, 3, 4];
    function iniciar() {
      root.className = 'kg-root kb-orquestra';
      root.innerHTML = barra('🎶') + `<div class="kb-palco">${
        BANDA.map((b, i) => `<button type="button" class="kb-musico" data-i="${i}" aria-label="${b.n}"><span>${b.e}</span></button>`).join('')
      }</div>`;
      const botoes = Array.from(root.querySelectorAll('.kb-musico'));
      let rodada = 0, seq = [], pos = 0, ouvindo = false;
      function acender(i, ms) {
        const b = botoes[i];
        b.classList.add('toca'); tom(BANDA[i].f, Math.min(ms, 380));
        ctx.depois(ms, () => b.classList.remove('toca'));
      }
      function tocarSequencia() {
        ouvindo = false; pos = 0;
        root.classList.add('kb-lumi-toca');
        seq.forEach((i, k) => ctx.depois(900 + k * 750, () => acender(i, 520)));
        ctx.depois(900 + seq.length * 750 + 150, () => {
          root.classList.remove('kb-lumi-toca');
          ouvindo = true;
          falar('Agora você!');
        });
      }
      function novaRodada() {
        seq = Array.from({ length: TAMANHOS[rodada] }, () => sorteio(0, BANDA.length - 1));
        for (let k = 1; k < seq.length; k++) if (seq[k] === seq[k - 1]) seq[k] = (seq[k] + 1) % BANDA.length;
        falar(rodada === 0 ? 'Escute a música e depois toque igual!' : 'Escute de novo, agora é maior!');
        tocarSequencia();
      }
      botoes.forEach(b => b.addEventListener('pointerdown', e => {
        e.preventDefault();
        const i = Number(b.dataset.i);
        acender(i, 300);
        if (!ouvindo) return;
        if (i !== seq[pos]) {
          ouvindo = false;
          falar('Quase! Vamos ouvir de novo.');
          ctx.depois(600, tocarSequencia);
          return;
        }
        pos++;
        if (pos >= seq.length) {
          ouvindo = false; rodada++; avancar(root, rodada, TAMANHOS.length);
          confete();
          if (rodada >= TAMANHOS.length) {
            ctx.depois(900, () => ctx.fim(root, { nomeJogo: 'Orquestra', fala: 'Que música linda! Você tem ouvido de maestro!', deNovo: iniciar }));
          } else {
            falar(escolher(['Isso! Igualzinho!', 'Que lindo! Acertou!', 'Bravo! Muito bem!']));
            ctx.depois(1500, novaRodada);
          }
        }
      }));
      novaRodada();
    }
    iniciar();
  }));

  // ======================================================================
  // 🔢 NÚMEROS
  // ======================================================================

  // 🐸 Trilha do Sapo: role o dado e toque no sapo para ele pular essa quantidade
  const DADO = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  K.registrar('trilha_sapo', () => abrirTela('🐸 Trilha do Sapo', (root, ctx) => {
    const CASAS = 10;
    function iniciar() {
      root.className = 'kg-root kb-trilha';
      root.innerHTML = barra('🐸') + `<div class="kg-arena kb-lagoa">
          <div class="kb-pedras">${Array.from({ length: CASAS + 1 }, (_, i) =>
            `<span class="kb-pedra${i === CASAS ? ' kb-chegada' : ''}" data-i="${i}">${i === CASAS ? '🌸' : ''}</span>`).join('')}</div>
          <button type="button" class="kb-sapo" aria-label="Sapo">🐸</button>
        </div>
        <div class="kb-dado-area">
          <button type="button" class="kg-big kb-dado-btn"><span class="kb-dado">🎲</span><span>Jogar o dado</span></button>
          <div class="kb-pulos" aria-live="polite"></div>
        </div>`;
      const pedras = Array.from(root.querySelectorAll('.kb-pedra')), sapo = root.querySelector('.kb-sapo');
      const btn = root.querySelector('.kb-dado-btn'), dadoEl = root.querySelector('.kb-dado'), pulosEl = root.querySelector('.kb-pulos');
      let casa = 0, faltam = 0, dado = 0;
      function posicionar() {
        const p = pedras[casa], a = root.querySelector('.kb-lagoa');
        const rp = p.getBoundingClientRect(), ra = a.getBoundingClientRect();
        sapo.style.left = (rp.left - ra.left + rp.width / 2) + 'px';
        sapo.style.top = (rp.top - ra.top + rp.height / 2) + 'px';
        avancar(root, casa, CASAS);
      }
      btn.addEventListener('click', () => {
        if (faltam > 0) { falar(`Toque no sapo ${ext(faltam)} ${faltam === 1 ? 'vez' : 'vezes'}!`); return; }
        dado = Math.min(sorteio(1, 3), CASAS - casa);
        dadoEl.textContent = DADO[dado]; dadoEl.classList.remove('kb-gira'); void dadoEl.offsetWidth; dadoEl.classList.add('kb-gira');
        faltam = dado;
        pulosEl.textContent = '👆'.repeat(faltam);
        btn.disabled = true;
        tom(500, 60); ctx.depois(90, () => tom(700, 60));
        falar(`${ext(dado).charAt(0).toUpperCase() + ext(dado).slice(1)}! Toque no sapo ${ext(dado)} ${dado === 1 ? 'vez' : 'vezes'}!`);
      });
      sapo.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (faltam <= 0) { falar('Primeiro jogue o dado!'); return; }
        faltam--; casa++;
        const contado = dado - faltam;
        sapo.classList.remove('kb-pula'); void sapo.offsetWidth; sapo.classList.add('kb-pula');
        posicionar();
        tom(440 + contado * 110, 90);
        falar(ext(contado));
        pulosEl.textContent = '✅'.repeat(contado) + '👆'.repeat(faltam);
        if (casa >= CASAS) {
          confete();
          ctx.depois(900, () => ctx.fim(root, { nomeJogo: 'Trilha do Sapo', fala: 'O sapinho chegou na flor! Você contou tudinho!', deNovo: iniciar }));
          return;
        }
        if (faltam === 0) { btn.disabled = false; ctx.depois(700, () => falar('Jogue o dado de novo!')); }
      });
      window.requestAnimationFrame(posicionar);
      const reposicionar = () => { if (ctx.vivo()) posicionar(); };
      window.addEventListener('resize', reposicionar);
      ctx.aoFechar(() => window.removeEventListener('resize', reposicionar));
      falar('Jogue o dado e faça o sapinho pular até a flor!');
    }
    iniciar();
  }));

  // 🍪 Lanche dos Bichos: um biscoito para cada bichinho (um para um)
  K.registrar('lanche_bichos', () => abrirTela('🍪 Lanche dos Bichos', (root, ctx) => {
    const RODADAS = [3, 4, 5], BICHOS = ['🐶', '🐱', '🐰', '🐻', '🐼', '🐨', '🐯', '🐷'];
    function iniciar() {
      root.className = 'kg-root kb-lanche';
      let r = 0;
      function rodada() {
        const n = RODADAS[r];
        const bichos = embaralhar(BICHOS).slice(0, n);
        root.innerHTML = barra('🍪') + `<div class="kg-arena kb-mesa">
            <div class="kb-convidados">${bichos.map((b, i) => `<div class="kb-convidado" data-i="${i}"><span class="kb-cara">${b}</span><span class="kb-prato"></span></div>`).join('')}</div>
            <div class="kb-pote">${Array.from({ length: n }, () => '<button type="button" class="kb-biscoito" aria-label="Biscoito">🍪</button>').join('')}</div>
          </div>`;
        avancar(root, r, RODADAS.length);
        const convidados = Array.from(root.querySelectorAll('.kb-convidado'));
        let dados = 0;
        root.querySelectorAll('.kb-biscoito').forEach(bisc => bisc.addEventListener('click', () => {
          if (bisc.disabled) return;
          bisc.disabled = true; bisc.classList.add('kb-foi');
          const c = convidados[dados];
          c.querySelector('.kb-prato').textContent = '🍪';
          c.classList.add('kb-comeu');
          dados++;
          tom(520 + dados * 90, 90);
          falar(ext(dados) + '!');
          if (dados >= n) {
            confete();
            ctx.depois(900, () => falar(`${ext(n).charAt(0).toUpperCase() + ext(n).slice(1)} bichinhos e ${ext(n)} biscoitos! Um para cada um!`));
            r++;
            if (r >= RODADAS.length) {
              ctx.depois(3400, () => ctx.fim(root, { nomeJogo: 'Lanche dos Bichos', fala: 'Todo mundo lanchou! Você dividiu direitinho!', deNovo: iniciar }));
            } else {
              ctx.depois(3400, rodada);
            }
          }
        }));
        falar(`Os bichinhos estão com fome! Toque nos biscoitos e dê um para cada um.`);
      }
      rodada();
    }
    iniciar();
  }));

  // 🚂 Trenzinho: descubra o número do vagão que está faltando
  K.registrar('trenzinho', () => abrirTela('🚂 Trenzinho', (root, ctx) => {
    const RODADAS = 5;
    function iniciar() {
      root.className = 'kg-root kb-trem';
      let r = 0;
      function rodada() {
        const inicio = r < 2 ? 1 : sorteio(1, 5);
        const nums = [inicio, inicio + 1, inicio + 2, inicio + 3];
        const falta = r < 2 ? sorteio(1, 3) : sorteio(0, 3);
        const certo = nums[falta];
        let opcoes = embaralhar([certo, ...embaralhar([certo - 1, certo + 1, certo + 2, certo - 2].filter(x => x >= 1 && x <= 10 && x !== certo)).slice(0, 2)]);
        root.innerHTML = barra('🚂') + `<div class="kg-arena kb-trilhos">
            <div class="kb-composicao">
              <span class="kb-locomotiva">🚂</span>
              ${nums.map((x, i) => `<span class="kb-vagao${i === falta ? ' kb-falta' : ''}"><b>${i === falta ? '?' : x}</b></span>`).join('')}
            </div>
          </div>
          <div class="kg-options kb-opcoes" style="--cols:${opcoes.length}">${opcoes.map(x => `<button type="button" class="kg-opt kb-num" data-n="${x}">${x}</button>`).join('')}</div>`;
        avancar(root, r, RODADAS);
        root.querySelectorAll('.kb-num').forEach(b => b.addEventListener('click', () => {
          const n = Number(b.dataset.n);
          if (n !== certo) {
            b.classList.add('kg-shake'); tom(220, 120);
            ctx.depois(400, () => b.classList.remove('kg-shake'));
            falar(`Vamos contar: ${nums.map((x, i) => (i === falta ? 'qual?' : ext(x))).join(', ')}`);
            return;
          }
          const vag = root.querySelector('.kb-falta');
          vag.classList.remove('kb-falta'); vag.querySelector('b').textContent = String(certo);
          root.querySelectorAll('.kb-num').forEach(x => { x.disabled = true; });
          tom(784, 90); ctx.depois(120, () => tom(1047, 140));
          falar(`Isso! ${nums.map(ext).join(', ')}! Piuí!`);
          root.querySelector('.kb-composicao').classList.add('kb-parte');
          r++;
          if (r >= RODADAS) ctx.depois(2600, () => ctx.fim(root, { nomeJogo: 'Trenzinho', fala: 'Todos os vagões no lugar! O trem partiu!', deNovo: iniciar }));
          else ctx.depois(2600, rodada);
        }));
        falar('Qual número está faltando no vagão?');
      }
      rodada();
    }
    iniciar();
  }));

  // ⭐ Liga-Pontos: toque nos números em ordem para desenhar a figura
  function pontosEstrela() {
    const ang = [-90, 54, 198, 342, 126]; // pula uma ponta: desenha a estrela de cinco pontas
    return ang.map(a => [50 + 38 * Math.cos(a * Math.PI / 180), 52 + 38 * Math.sin(a * Math.PI / 180)]);
  }
  const FIGURAS = [
    { nome: 'um triângulo', emoji: '🔺', cor: '#f97316', pts: [[50, 14], [86, 82], [14, 82]] },
    { nome: 'uma casinha', emoji: '🏠', cor: '#22c55e', pts: [[22, 86], [22, 46], [50, 16], [78, 46], [78, 86]] },
    { nome: 'uma estrela', emoji: '⭐', cor: '#facc15', pts: pontosEstrela() }
  ];
  K.registrar('liga_pontos', () => abrirTela('⭐ Liga-Pontos', (root, ctx) => {
    function iniciar() {
      root.className = 'kg-root kb-ligapontos';
      let f = 0;
      function figura() {
        const fig = FIGURAS[f];
        root.innerHTML = barra('⭐') + `<div class="kg-arena kb-papel">
            <svg viewBox="0 0 100 100" class="kb-svg" aria-hidden="true">
              <polygon class="kb-forma" points="${fig.pts.map(p => p.join(',')).join(' ')}" fill="${fig.cor}" />
              <polyline class="kb-linha" points="" />
            </svg>
            ${fig.pts.map((p, i) => `<button type="button" class="kb-ponto" data-i="${i}" style="left:${p[0]}%; top:${p[1]}%;" aria-label="Ponto ${i + 1}">${i + 1}</button>`).join('')}
          </div>`;
        avancar(root, f, FIGURAS.length);
        const linha = root.querySelector('.kb-linha');
        const feitos = [];
        let prox = 0, erros = 0;
        root.querySelectorAll('.kb-ponto').forEach(b => b.addEventListener('click', () => {
          const i = Number(b.dataset.i);
          if (i < prox) return;
          if (i !== prox) {
            erros++; tom(220, 100);
            b.classList.add('kg-shake'); ctx.depois(400, () => b.classList.remove('kg-shake'));
            falar(`Procure o número ${ext(prox + 1)}.`);
            if (erros >= 2) root.querySelector(`.kb-ponto[data-i="${prox}"]`).classList.add('kb-dica');
            return;
          }
          erros = 0;
          root.querySelectorAll('.kb-dica').forEach(x => x.classList.remove('kb-dica'));
          b.classList.add('kb-ok');
          feitos.push(fig.pts[i].join(','));
          if (prox === fig.pts.length - 1) feitos.push(fig.pts[0].join(',')); // fecha a figura
          linha.setAttribute('points', feitos.join(' '));
          tom(523 + prox * 80, 90);
          falar(ext(prox + 1));
          prox++;
          if (prox >= fig.pts.length) {
            root.querySelector('.kb-papel').classList.add('kb-pronta');
            confete();
            ctx.depois(700, () => falar(`Você desenhou ${fig.nome}! ${fig.emoji}`));
            f++;
            if (f >= FIGURAS.length) ctx.depois(2600, () => ctx.fim(root, { nomeJogo: 'Liga-Pontos', fala: 'Que artista! Você desenhou tudo contando os números!', deNovo: iniciar }));
            else ctx.depois(2600, figura);
          }
        }));
        falar(f === 0 ? 'Toque nos números em ordem: um, dois, três... e veja o desenho aparecer!' : 'Mais um desenho! Comece pelo número um.');
      }
      figura();
    }
    iniciar();
  }));

  // 🃏 Memória dos Números: ache o par entre bolinhas e o número
  K.registrar('memoria_numeros', () => abrirTela('🃏 Memória dos Números', (root, ctx) => {
    const NIVEIS = [[1, 2, 3], null]; // o segundo tabuleiro sorteia 4 números de 1 a 5
    function iniciar() {
      root.className = 'kg-root kb-memnum';
      let nivel = 0;
      function tabuleiro() {
        const valores = NIVEIS[nivel] || embaralhar([1, 2, 3, 4, 5]).slice(0, 4).sort((a, b) => a - b);
        const cartas = embaralhar(valores.flatMap(v => [{ v, tipo: 'pontos' }, { v, tipo: 'numero' }]));
        root.innerHTML = barra('🃏') + `<div class="kb-cartas kb-c${cartas.length}">${cartas.map((c, i) =>
          `<button type="button" class="kb-carta" data-i="${i}" aria-label="Carta"><span class="kb-verso">❓</span><span class="kb-frente">${
            c.tipo === 'numero' ? `<b>${c.v}</b>` : `<i>${'⭐'.repeat(c.v)}</i>`}</span></button>`).join('')}</div>`;
        avancar(root, nivel, NIVEIS.length);
        let abertas = [], pares = 0, travado = false;
        root.querySelectorAll('.kb-carta').forEach(b => b.addEventListener('click', () => {
          if (travado || b.classList.contains('virada')) return;
          const c = cartas[Number(b.dataset.i)];
          b.classList.add('virada'); tom(600, 60);
          falar(c.tipo === 'numero' ? `Número ${ext(c.v)}` : `${ext(c.v)} ${c.v === 1 ? 'estrela' : 'estrelas'}`);
          abertas.push({ b, c });
          if (abertas.length < 2) return;
          const [a, d] = abertas; abertas = [];
          if (a.c.v === d.c.v && a.c.tipo !== d.c.tipo) {
            a.b.classList.add('par'); d.b.classList.add('par');
            pares++; tom(784, 90); ctx.depois(110, () => tom(1047, 130));
            ctx.depois(700, () => falar(escolher(['Achou o par!', 'Isso! Combinou!', 'Muito bem!'])));
            if (pares >= valores.length) {
              confete(); nivel++;
              if (nivel >= NIVEIS.length) ctx.depois(1800, () => ctx.fim(root, { nomeJogo: 'Memória dos Números', fala: 'Você achou todos os pares! Que memória boa!', deNovo: iniciar }));
              else ctx.depois(1800, () => { falar('Agora com mais cartas!'); tabuleiro(); });
            }
          } else {
            travado = true;
            ctx.depois(1100, () => { a.b.classList.remove('virada'); d.b.classList.remove('virada'); travado = false; });
          }
        }));
        if (nivel === 0) falar('Ache os pares: as estrelinhas com o número igual!');
      }
      tabuleiro();
    }
    iniciar();
  }));
})();

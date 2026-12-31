/*
 * Jogos de espaço, memória e programação por idade (docs/JOGOS_POR_IDADE.md). 6 a 8 anos: Tangram, Gira e
 * Encaixa, Espelho e Repita a Sequência. 9 a 12: Vistas 3D, Blocos de Programar e Mapa do Tesouro.
 */
(function () {
  'use strict';
  const Id = window.KidIdade;
  const Motor = window.KidMotores;
  if (!Id || !Motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, embaralhar, sortear, escolher, tom } = M;
  const entre = Id.entre;

  // ======================================================================
  // 🔺 TANGRAM: toque na peça e depois no lugar dela
  // Fase 1: contornos à mostra; fase 2: só a sombra; fase 3: as peças chegam viradas
  // ======================================================================
  const CORES_PECA = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#ec4899', '#f97316'];
  const FIGURAS_POR_FASE = [['casa', 'barco', 'arvore', 'peixe'], ['casa', 'barco', 'arvore', 'peixe', 'foguete'], ['barco', 'foguete', 'casa', 'quadrado']];
  const FALA_FIGURA = { casa: 'Monte a casa!', barco: 'Monte o barco!', arvore: 'Monte a árvore!', peixe: 'Monte o peixe!', foguete: 'Monte o foguete!', quadrado: 'Monte o quadrado!' };
  const emPontos = pts => pts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
  function pecaSvg(pts, cor) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return `<svg viewBox="${cx - 4.3} ${cy - 4.3} 8.6 8.6" aria-hidden="true"><polygon points="${emPontos(pts)}" fill="${cor}" stroke="#fff" stroke-width="0.18"/></svg>`;
  }
  let figurasUsadas = [];
  K.registrar('tangram', Id.rodadas({
    titulo: '🔺 Tangram', nomeJogo: 'Tangram', rodadas: 3, fases: 3,
    montar(j) {
      if (!j.rodada) figurasUsadas = [];
      const nomes = FIGURAS_POR_FASE[j.nivel];
      const id = sortear(nomes, 1, figurasUsadas)[0] || escolher(nomes);
      figurasUsadas.push(id);
      const pecas = Motor.FIGURAS_TANGRAM[id].pecas.map(([tipo, pts], k) => ({ tipo, pts, k, cor: CORES_PECA[k % CORES_PECA.length], giro: j.nivel === 2 ? entre(1, 7) : 0 }));
      const todos = [].concat(...pecas.map(p => p.pts));
      const x0 = Math.min(...todos.map(p => p[0])), y0 = Math.min(...todos.map(p => p[1]));
      const w = Math.max(...todos.map(p => p[0])) - x0, h = Math.max(...todos.map(p => p[1])) - y0;
      const sombra = j.nivel === 1;
      const atual = p => Motor.girarPontos(p.pts, p.giro);
      let escolhida = null, faltam = pecas.length, erros = 0;
      j.palco.innerHTML = `
        <svg class="kj-tangram" viewBox="${x0 - 0.4} ${y0 - 0.4} ${w + 0.8} ${h + 0.8}">
          ${pecas.map(p => `<polygon class="kj-vao${sombra ? ' sombra' : ''}" data-k="${p.k}" points="${emPontos(p.pts)}"/>`).join('')}
        </svg>
        <div class="kj-linha kj-pecas">
          ${embaralhar(pecas).map(p => `<button type="button" class="kj-btn kj-peca" data-k="${p.k}" data-giro="${p.giro}" aria-label="Peça">${pecaSvg(atual(p), p.cor)}</button>`).join('')}
          ${j.nivel === 2 ? '<button type="button" class="kj-btn kj-virar" aria-label="Virar a peça">🔄</button>' : ''}
        </div>`;
      const botoes = j.palco.querySelectorAll('.kj-peca');
      botoes.forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        botoes.forEach(o => o.classList.toggle('sel', o === b));
        escolhida = b; tom(600, 50);
      }));
      const virar = j.palco.querySelector('.kj-virar');
      if (virar) virar.addEventListener('click', () => {
        if (j.travado()) return;
        if (!escolhida) { j.dizer('Primeiro toque numa peça!'); return; }
        const p = pecas[+escolhida.dataset.k];
        p.giro = (p.giro + 1) % 8;
        escolhida.dataset.giro = p.giro;
        escolhida.innerHTML = pecaSvg(atual(p), p.cor);
        tom(700, 40);
      });
      j.palco.querySelectorAll('.kj-vao').forEach(v => v.addEventListener('click', () => {
        if (j.travado() || v.classList.contains('cheio')) return;
        if (!escolhida) { j.dizer('Primeiro toque numa peça!'); return; }
        const p = pecas[+escolhida.dataset.k], alvo = pecas[+v.dataset.k];
        if (p.tipo !== alvo.tipo || !Motor.mesmaPosicao(atual(p), alvo.pts)) {
          erros++;
          j.errou(escolhida, j.nivel === 2 ? 'Vire a peça até ficar igual ao lugar!' : 'Aí não encaixa. Tente outro lugar!');
          if (erros >= 2) {
            const certo = pecas.find(q => q.tipo === p.tipo && Motor.mesmaPosicao(atual(p), q.pts) && !j.palco.querySelector(`.kj-vao[data-k="${q.k}"]`).classList.contains('cheio'));
            if (certo) j.palco.querySelector(`.kj-vao[data-k="${certo.k}"]`).classList.add('dica');
          }
          return;
        }
        erros = 0;
        v.classList.add('cheio'); v.classList.remove('dica');
        v.setAttribute('fill', p.cor); v.style.fill = p.cor;
        escolhida.remove(); escolhida = null;
        tom(784, 90); faltam--;
        if (!faltam) j.acertou('Que figura bonita! Você montou!', { espera: 2400 });
      }));
      j.dizer(FALA_FIGURA[id]);
    }
  }));

  // ======================================================================
  // 🔄 GIRA E ENCAIXA: qual é a mesma figura, só virada?
  // ======================================================================
  const figuraSvg = (casas, cor) => {
    const l = Math.max(...casas.map(c => c[0])) + 1, c = Math.max(...casas.map(x => x[1])) + 1;
    const lado = Math.max(l, c, 3);
    return `<svg class="kj-forma" viewBox="${(c - lado) / 2} ${(l - lado) / 2} ${lado} ${lado}" aria-hidden="true">
      ${casas.map(([y, x]) => `<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" rx="0.14" fill="${cor}"/>`).join('')}</svg>`;
  };
  const GIRA_FORMAS = [['L4', 'T4', 'S4'], ['L4', 'S4', 'F5', 'L5'], ['F5', 'N5', 'P5', 'Y5', 'L5']];
  K.registrar('gira', () => {
    let ultima = '';
    abrirQuiz({
      titulo: '🔄 Gira e Encaixa', nomeJogo: 'Gira e Encaixa', fases: 3,
      rodada: (i, nivel) => {
        const nome = escolher(GIRA_FORMAS[nivel].filter(n => n !== ultima));
        ultima = nome;
        const base = Motor.FORMAS[nome];
        const giradas = Motor.rotacoes(base).filter(r => Motor.chaveForma(r) !== Motor.chaveForma(base));
        const certa = escolher(giradas);
        const usadas = new Set([...Motor.rotacoes(base).map(Motor.chaveForma)]);
        const erradas = [];
        // nas fases 2 e 3, a armadilha é a figura no espelho
        if (nivel > 0) sortear(Motor.rotacoes(Motor.espelhar(base)), 4).forEach(r => {
          if (erradas.length < nivel && !usadas.has(Motor.chaveForma(r))) { usadas.add(Motor.chaveForma(r)); erradas.push(r); }
        });
        const iguais = Object.keys(Motor.FORMAS).filter(n => Motor.FORMAS[n].length === base.length);
        sortear(iguais, iguais.length).forEach(n => {
          const r = escolher(Motor.rotacoes(Motor.FORMAS[n]));
          if (erradas.length < 2 && n !== nome && !usadas.has(Motor.chaveForma(r))) { usadas.add(Motor.chaveForma(r)); erradas.push(r); }
        });
        const cor = escolher(['#38bdf8', '#f97316', '#22c55e', '#a855f7']);
        const ops = embaralhar([{ casas: certa, id: 'sim' }, ...erradas.map((casas, k) => ({ casas, id: 'nao' + k }))]);
        return {
          fala: 'Qual é a mesma figura, só virada?', elogio: 'Isso! É a mesma, só girou!',
          prompt: figuraSvg(base, cor),
          certa: 'sim', cols: 3,
          opcoes: ops.map((o, k) => ({ id: o.id, nome: 'Figura ' + (k + 1), html: figuraSvg(o.casas, cor) }))
        };
      }
    });
  });

  // ======================================================================
  // 🦋 ESPELHO: completar o desenho do outro lado da linha
  // ======================================================================
  const ESPELHOS = [{ l: 4, c: 3, n: 3, deitado: false }, { l: 5, c: 4, n: 6, deitado: false }, { l: 3, c: 6, n: 7, deitado: true }];
  K.registrar('espelho', Id.rodadas({
    titulo: '🦋 Espelho', nomeJogo: 'Espelho', rodadas: 4, fases: 3,
    montar(j) {
      const E = ESPELHOS[j.nivel];
      // metade desenhada e metade em branco; no modo deitado o espelho é a linha do meio
      const linhas = E.deitado ? E.l * 2 : E.l, colunas = E.deitado ? E.c : E.c * 2;
      const desenhadas = sortear(Array.from({ length: E.l * E.c }, (_, k) => [Math.floor(k / E.c), k % E.c]), E.n);
      const espelho = ([r, c]) => (E.deitado ? [linhas - 1 - r, c] : [r, colunas - 1 - c]);
      const chave = ([r, c]) => r + ':' + c;
      const dado = new Set(desenhadas.map(chave));
      const faltam = new Set(desenhadas.map(x => chave(espelho(x))));
      const aPreencher = (r, c) => (E.deitado ? r >= E.l : c >= E.c);
      j.palco.innerHTML = `
        <div class="kj-espelho${E.deitado ? ' deitado' : ''}" style="--c:${colunas}; --l:${linhas}" data-alvo="${[...faltam].join(',')}">
          ${Array.from({ length: linhas * colunas }, (_, k) => {
            const r = Math.floor(k / colunas), c = k % colunas;
            if (!aPreencher(r, c)) return `<span class="kj-azulejo${dado.has(r + ':' + c) ? ' pintado' : ''}"></span>`;
            return `<button type="button" class="kj-azulejo livre" data-r="${r}" data-c="${c}" aria-label="Casa"></button>`;
          }).join('')}
        </div>`;
      j.palco.querySelectorAll('.kj-azulejo.livre').forEach(b => b.addEventListener('click', () => {
        if (j.travado() || b.classList.contains('pintado')) return;
        const k = b.dataset.r + ':' + b.dataset.c;
        if (!faltam.has(k)) { j.errou(b, 'Olhe no espelho: a mesma distância da linha!'); return; }
        faltam.delete(k);
        b.classList.add('pintado');
        tom(600 + (E.n - faltam.size) * 40, 70);
        if (!faltam.size) j.acertou('Ficou igualzinho no espelho!');
      }));
      j.dizer('Complete o desenho do outro lado do espelho!');
    }
  }));

  // ======================================================================
  // 🧠 REPITA A SEQUÊNCIA: quadrados que acendem; na fase 3, de trás para a frente
  // ======================================================================
  K.registrar('sequencia', Id.rodadas({
    titulo: '🧠 Sequência', nomeJogo: 'Sequência', fases: 3,
    montar(j) {
      const contrario = j.nivel === 2;
      const tamanho = [3, 4, 3][j.nivel] + (j.rodada >= 3 ? 1 : 0);
      const seq = sortear([0, 1, 2, 3, 4, 5, 6, 7, 8], tamanho);
      const esperado = contrario ? seq.slice().reverse() : seq;
      let pos = 0, mostrando = true;
      j.palco.innerHTML = `
        <div class="kj-ritmo-pontos">${seq.map(() => '<i></i>').join('')}</div>
        <div class="kj-blocos" data-seq="${esperado.join(',')}">${Array.from({ length: 9 }, (_, k) => `<button type="button" class="kj-quad" data-k="${k}" aria-label="Quadrado ${k + 1}"></button>`).join('')}</div>`;
      const quads = j.palco.querySelectorAll('.kj-quad');
      const pontos = j.palco.querySelectorAll('.kj-ritmo-pontos i');
      function acender(k) {
        quads[k].classList.add('aceso');
        tom(300 + k * 60, 180);
        j.ctx.depois(450, () => quads[k].classList.remove('aceso'));
      }
      function mostrar() {
        mostrando = true; pos = 0;
        pontos.forEach(p => p.classList.remove('on'));
        seq.forEach((k, i) => j.ctx.depois(800 + i * 700, () => acender(k)));
        j.ctx.depois(800 + seq.length * 700, () => { mostrando = false; });
      }
      quads.forEach(q => q.addEventListener('click', () => {
        if (mostrando || j.travado()) return;
        const k = +q.dataset.k;
        acender(k);
        if (k !== esperado[pos]) { mostrando = true; j.errou(q, 'Quase! Olhe de novo.'); j.ctx.depois(1800, mostrar); return; }
        pontos[pos].classList.add('on');
        pos++;
        if (pos === esperado.length) j.acertou('Que memória boa!');
      }));
      const fala = contrario ? 'Agora ao contrário: comece pelo último!' : 'Olhe e toque na mesma ordem!';
      j.guardarFala(mostrar);
      Id.falar(fala);
      j.ctx.depois(contrario ? 2600 : 1200, mostrar);
    }
  }));

  // ======================================================================
  // 🏗️ VISTAS 3D: pilhas de cubos vistas de canto
  // Fase 1: contar os cubos; fase 2: a vista de frente; fase 3: a vista de cima
  // ======================================================================
  const TW = 44, TH = 22, CH = 24, LADO = 3; // topo do cubo (losango), altura do cubo e lado da base
  const centroTopo = (l, c, h) => [(c - l) * TW / 2, (c + l) * TH / 2 - h * CH]; // l: do fundo para a frente
  const silhueta = (l, c, h) => {
    const [x, y] = centroTopo(l, c, h), baixo = h * CH;
    return [[x, y - TH / 2], [x + TW / 2, y], [x + TW / 2, y + baixo], [x, y + TH / 2 + baixo], [x - TW / 2, y + baixo], [x - TW / 2, y]];
  };
  // o topo de toda pilha (ou o chão vazio) aparece: nada fica escondido atrás de outra pilha
  const tudoAVista = g => g.every((linha, l) => linha.every((h, c) => {
    const [x, y] = centroTopo(l, c, h);
    return [-6, 6].some(d => !g.some((ln, l2) => ln.some((h2, c2) => h2 > 0 && l2 + c2 > l + c && Motor.dentro([x + d, y], silhueta(l2, c2, h2)))));
  }));
  const cubos = g => g.reduce((t, l) => t + l.reduce((a, b) => a + b, 0), 0);
  // para contar: as pilhas descem para a frente, então todo topo aparece e os de baixo estão só "segurando"
  function pilhaDeContar() {
    for (;;) {
      const g = [];
      for (let l = 0; l < LADO; l++) {
        g.push([]);
        for (let c = 0; c < LADO; c++) {
          const teto = Math.min(l ? g[l - 1][c] : 3, c ? g[l][c - 1] : 3);
          g[l].push(l || c ? entre(0, teto) : entre(2, 3));
        }
      }
      if (cubos(g) >= 4 && cubos(g) <= 10) return g;
    }
  }
  function pilhaDeVistas() {
    for (let t = 0; t < 400; t++) {
      const g = Array.from({ length: LADO }, () => Array.from({ length: LADO }, () => escolher([0, 0, 1, 1, 2, 3])));
      if (cubos(g) >= 4 && cubos(g) <= 11 && tudoAVista(g)) return g;
    }
    return [[2, 1, 0], [1, 0, 0], [0, 0, 0]];
  }
  const vistaDeFrente = g => [0, 1, 2].map(c => Math.max(...g.map(l => l[c])));
  const vistaDeCima = g => g.map(l => l.map(h => (h ? 1 : 0)));
  const LADOS_CUBO = { topo: '#fde047', esquerda: '#f59e0b', direita: '#d97706' };
  function desenharPilha(g, rotuloFrente) {
    const pol = (pts, cor, traco) => `<polygon points="${emPontos(pts)}" fill="${cor}" stroke="${traco || '#7c2d12'}" stroke-width="1.2" stroke-linejoin="round"/>`;
    const losango = (x, y) => [[x, y - TH / 2], [x + TW / 2, y], [x, y + TH / 2], [x - TW / 2, y]];
    const casas = [];
    for (let l = 0; l < LADO; l++) for (let c = 0; c < LADO; c++) casas.push([l, c]);
    casas.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1])); // de trás para a frente
    let s = casas.map(([l, c]) => pol(losango(...centroTopo(l, c, 0)), 'none', '#94a3b8')).join('');
    casas.forEach(([l, c]) => {
      for (let z = 0; z < g[l][c]; z++) {
        const [x, y] = centroTopo(l, c, z + 1);
        s += pol([[x - TW / 2, y], [x, y + TH / 2], [x, y + TH / 2 + CH], [x - TW / 2, y + CH]], LADOS_CUBO.esquerda)
          + pol([[x + TW / 2, y], [x, y + TH / 2], [x, y + TH / 2 + CH], [x + TW / 2, y + CH]], LADOS_CUBO.direita)
          + pol(losango(x, y), LADOS_CUBO.topo);
      }
    });
    if (rotuloFrente) s += `<path d="M -66 68 L -46 57 M -56 56 L -45 57 L -51 66" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="-68" y="82" fill="#fff" font-size="13" font-weight="800" font-family="system-ui, sans-serif">${rotuloFrente}</text>`;
    return `<svg class="kj-pilha" viewBox="-70 -86 140 ${rotuloFrente ? 172 : 144}" data-no-i18n aria-hidden="true">${s}</svg>`;
  }
  const miniGrade = marcada => `<svg class="kj-mini" viewBox="-2 -2 52 52" aria-hidden="true">${[0, 1, 2].map(l => [0, 1, 2].map(c =>
    `<rect x="${c * 16}" y="${l * 16}" width="16" height="16" fill="${marcada(l, c) ? '#f59e0b' : '#e2e8f0'}" stroke="#7c2d12"/>`).join('')).join('')}</svg>`;
  function opcoesDeFrente(g) {
    const certa = vistaDeFrente(g).join('');
    const ideias = [certa.split('').reverse().join(''), g.map(l => Math.max(...l)).join('')];
    for (let k = 0; k < 12; k++) {
      const v = certa.split('').map(Number), i = entre(0, 2);
      v[i] = Math.max(0, Math.min(3, v[i] + escolher([-1, 1])));
      ideias.push(v.join(''));
    }
    return embaralhar([certa, ...sortear([...new Set(ideias)].filter(x => x !== certa && x !== '000'), 2)]);
  }
  const chaveGrade = m => m.map(l => l.join('')).join('|');
  function opcoesDeCima(g) {
    const m = vistaDeCima(g), certa = chaveGrade(m);
    const ideias = [m.map(l => l.slice().reverse()), m.slice().reverse(), m[0].map((_, c) => m.map(l => l[c]))];
    for (let k = 0; k < 8; k++) {
      const n = m.map(l => l.slice()), l = entre(0, 2), c = entre(0, 2);
      n[l][c] = n[l][c] ? 0 : 1;
      ideias.push(n);
    }
    return embaralhar([certa, ...sortear([...new Set(ideias.map(chaveGrade))].filter(x => x !== certa && x.includes('1')), 2)]);
  }
  const TX_VISTAS = {
    pt: { contar: 'Quantos cubos há nesta pilha?', frente: 'Olhando de FRENTE, como fica?', cima: 'Olhando de CIMA, como fica?', quantos: n => `Isso! São ${n} cubos!`, certo: 'Isso! É essa a vista!', dicaContar: 'Conte também os que estão escondidos embaixo.', dica: 'Imagine que você está olhando desse lado.', seta: 'frente' },
    en: { contar: 'How many cubes are in this pile?', frente: 'From the FRONT, what does it look like?', cima: 'From the TOP, what does it look like?', quantos: n => `Yes! There are ${n} cubes!`, certo: "Yes! That's the view!", dicaContar: 'Count the hidden ones underneath too.', dica: 'Imagine looking from that side.', seta: 'front' },
    es: { contar: '¿Cuántos cubos hay en esta pila?', frente: 'Mirando de FRENTE, ¿cómo se ve?', cima: 'Mirando desde ARRIBA, ¿cómo se ve?', quantos: n => `¡Sí! ¡Son ${n} cubos!`, certo: '¡Sí! ¡Esa es la vista!', dicaContar: 'Cuenta también los escondidos debajo.', dica: 'Imagina que miras desde ese lado.', seta: 'frente' }
  };
  K.registrar('vistas_3d', Id.rodadas({
    titulo: '🏗️ Vistas 3D', nomeJogo: 'Vistas 3D', fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_VISTAS);
      if (j.nivel === 0) {
        const g = pilhaDeContar(), n = cubos(g);
        j.palco.innerHTML = Id.enunciado(t.contar, desenharPilha(g));
        Id.respostas(j, embaralhar([n, ...sortear([n - 2, n - 1, n + 1, n + 2], 2)]), n, t.quantos(n), t.dicaContar);
        j.dizer(t.contar, true);
        return;
      }
      const g = pilhaDeVistas(), deFrente = j.nivel === 1;
      const pergunta = deFrente ? t.frente : t.cima;
      j.palco.innerHTML = Id.enunciado(pergunta, desenharPilha(g, deFrente ? t.seta : ''));
      const certa = deFrente ? vistaDeFrente(g).join('') : chaveGrade(vistaDeCima(g));
      const desenho = v => (deFrente ? miniGrade((l, c) => 3 - l <= Number(v[c])) : miniGrade((l, c) => v.split('|')[l][c] === '1'));
      Id.respostas(j, (deFrente ? opcoesDeFrente(g) : opcoesDeCima(g)).map((v, i) => ({ v, html: desenho(v), rotulo: `${i + 1}`, classe: 'kj-vista' })),
        certa, t.certo, t.dica).classList.add('kj-grade3');
      j.dizer(pergunta, true);
    }
  }));

  // ======================================================================
  // 🤖 PROGRAMAR: blocos que levam o robô até a estrela
  // Fase 1: andar e virar; fase 2: repetir; fase 3: "se tiver parede, vira" (mapas em kid_motores.js)
  // ======================================================================
  const ROBO_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1 L29 11 H11 Z" fill="#22c55e"/><rect x="7" y="12" width="26" height="24" rx="8" fill="#e2e8f0" stroke="#27272a" stroke-width="2"/><circle cx="15" cy="22" r="3.4" fill="#27272a"/><circle cx="25" cy="22" r="3.4" fill="#27272a"/><rect x="14" y="29" width="12" height="3" rx="1.5" fill="#27272a"/></svg>';
  // setas desenhadas: "andar" empurra para a frente; "virar" só gira o robô
  const seta = desenho => `<svg viewBox="0 0 24 24" aria-hidden="true">${desenho}</svg>`;
  const TRACO = 'fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"';
  const BLOCOS = {
    A: seta(`<path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" ${TRACO}/>`),
    E: seta(`<path d="M17 20v-6a5 5 0 0 0-5-5H6M10 4.5 5.5 9l4.500 4.5" ${TRACO}/>`),
    D: seta(`<path d="M7 20v-6a5 5 0 0 1 5-5h6M14 4.5 18.500 9 14 13.5" ${TRACO}/>`),
    S: seta(`<path d="M3 4h18v7H3zM9 4v3.500M15 7.500V11M3 7.500h18" fill="none" stroke="#fff" stroke-width="2"/><path d="M7 22v-3a3 3 0 0 1 3-3h7M14 13l3.500 3-3.500 3" ${TRACO}/>`)
  };
  const MAXIMO_BLOCOS = 10;
  const TX_ROBO = {
    pt: { missao: 'Leve o robô até a estrela!', A: 'Andar', E: 'Virar<br>esquerda', D: 'Virar<br>direita', S: 'Se tiver<br>parede', sLongo: 'Se tiver parede, vira à direita; senão, anda', repetir: 'Repetir', rodar: 'Rodar', apagar: 'Apagar tudo', vazio: 'Toque nas setas para montar o caminho', tirar: 'Toque num bloco para tirar', bateu: 'Ops, bateu na parede! Arrume o programa.', parou: 'O robô parou antes da estrela. Arrume o programa.', certo: 'Isso! O robô chegou na estrela!' },
    en: { missao: 'Take the robot to the star!', A: 'Forward', E: 'Turn<br>left', D: 'Turn<br>right', S: 'If there<br>is a wall', sLongo: 'If there is a wall, turn right; else move forward', repetir: 'Repeat', rodar: 'Run', apagar: 'Erase all', vazio: 'Tap the arrows to build the path', tirar: 'Tap a block to remove it', bateu: 'Oops, it hit the wall! Fix your program.', parou: 'The robot stopped before the star. Fix your program.', certo: 'Yes! The robot reached the star!' },
    es: { missao: '¡Lleva el robot hasta la estrella!', A: 'Avanzar', E: 'Girar<br>izquierda', D: 'Girar<br>derecha', S: 'Si hay<br>pared', sLongo: 'Si hay pared, gira a la derecha; si no, avanza', repetir: 'Repetir', rodar: 'Probar', apagar: 'Borrar todo', vazio: 'Toca las flechas para armar el camino', tirar: 'Toca un bloque para quitarlo', bateu: '¡Uy, chocó con la pared! Arregla tu programa.', parou: 'El robot se detuvo antes de la estrella. Arregla tu programa.', certo: '¡Sí! ¡El robot llegó a la estrella!' }
  };
  let mapasDaVez = [];
  K.registrar('programar', Id.rodadas({
    titulo: '🤖 Programar', nomeJogo: 'Programar', rodadas: 3, fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_ROBO);
      if (!j.rodada) mapasDaVez = embaralhar(Motor.MAPAS_ROBO[j.nivel]);
      const desafio = mapasDaVez[j.rodada % mapasDaVez.length];
      const mapa = Motor.lerMapa(desafio.mapa);
      const comandos = j.nivel === 2 ? ['A', 'E', 'D', 'S'] : ['A', 'E', 'D'];
      let programa = [], repetir = j.nivel === 2;
      j.palco.dataset.alvo = desafio.sol;
      j.palco.dataset.repetir = j.nivel > 0 ? '1' : '';
      j.palco.innerHTML = `<div class="kj-prog" data-no-i18n>
        <p class="kj-prog-missao">${t.missao}</p>
        <div class="kj-prog-mapa" style="--n:${mapa.largura}">${desafio.mapa.map((linha, r) => [...linha].map((ch, c) =>
          `<span class="kj-prog-casa${ch === '#' ? ' parede' : ''}" data-casa="${r},${c}">${ch === '*' ? '⭐' : ''}</span>`).join('')).join('')}</div>
        <div class="kj-prog-controles">
        <div class="kj-prog-programa" aria-live="polite"></div>
        <div class="kj-prog-blocos">${comandos.map(c => `<button type="button" class="kj-btn kj-prog-bloco kj-cor-${c}" data-c="${c}" aria-label="${c === 'S' ? t.sLongo : t[c].replace('<br>', ' ')}">${BLOCOS[c]}<span>${t[c]}</span></button>`).join('')}</div>
        <div class="kj-prog-acoes">
          <button type="button" class="kj-btn kj-prog-apagar" aria-label="${t.apagar}">🗑️</button>
          <button type="button" class="kj-btn kj-prog-rodar">▶ ${t.rodar}</button>
          ${j.nivel ? `<button type="button" class="kj-btn kj-prog-repetir" aria-pressed="${repetir}"><span>🔁</span>${t.repetir}</button>` : ''}
        </div></div></div>`;
      j.palco.classList.add('kj-palco-prog');
      const $ = sel => j.palco.querySelector(sel);
      const robo = document.createElement('span');
      robo.className = 'kj-prog-robo';
      robo.innerHTML = ROBO_SVG;
      const posicionar = p => {
        $(`[data-casa="${p.r},${p.c}"]`).appendChild(robo);
        robo.style.transform = `rotate(${p.d * 90}deg)`;
      };
      posicionar(mapa.robo);
      // o programa montado: um toque num bloco tira (ou diminui a contagem)
      const desenharPrograma = ativo => {
        const caixa = $('.kj-prog-programa');
        caixa.innerHTML = programa.length
          ? programa.map((b, i) => `<button type="button" class="kj-prog-chip kj-cor-${b.c}${i === ativo ? ' ativo' : ''}" data-i="${i}" aria-label="${t.tirar}">${BLOCOS[b.c]}${b.n > 1 ? `<b>×${b.n}</b>` : ''}</button>`).join('')
            + `<small>${t.tirar}</small>`
          : `<em>${t.vazio}</em>`;
        caixa.querySelectorAll('.kj-prog-chip').forEach(chip => chip.addEventListener('click', () => {
          if (j.travado()) return;
          const i = Number(chip.dataset.i);
          if (programa[i].n > 1) programa[i].n--; else programa.splice(i, 1);
          tom(360, 60);
          desenharPrograma();
        }));
      };
      desenharPrograma();
      j.palco.querySelectorAll('.kj-prog-bloco').forEach(botao => botao.addEventListener('click', () => {
        if (j.travado()) return;
        const c = botao.dataset.c, ultimo = programa[programa.length - 1];
        if (ultimo && ultimo.c === c && ultimo.n < 6) ultimo.n++; // tocar de novo no mesmo bloco soma
        else if (programa.length < MAXIMO_BLOCOS) programa.push({ c, n: 1 });
        else return;
        tom(520 + programa.length * 30, 60);
        desenharPrograma();
      }));
      $('.kj-prog-apagar').addEventListener('click', () => {
        if (j.travado() || !programa.length) return;
        programa = [];
        tom(300, 90);
        desenharPrograma();
      });
      const chave = $('.kj-prog-repetir');
      if (chave) chave.addEventListener('click', () => {
        if (j.travado()) return;
        repetir = !repetir;
        chave.setAttribute('aria-pressed', repetir);
        tom(repetir ? 700 : 400, 60);
      });
      $('.kj-prog-rodar').addEventListener('click', () => {
        if (j.travado() || !programa.length) return;
        j.travar(true);
        const { passos, fim } = Motor.rodarRobo(mapa, programa, repetir);
        const passo = k => {
          posicionar(passos[k]);
          desenharPrograma(passos[k].bloco);
          if (k + 1 < passos.length) { tom(440 + (k % 6) * 40, 40); j.ctx.depois(260, () => passo(k + 1)); return; }
          if (fim === 'chegou') { j.acertou(t.certo, { pronto: true, forcar: true }); return; }
          j.errou($('.kj-prog-mapa'), fim === 'bateu' ? t.bateu : t.parou, true);
          j.ctx.depois(1300, () => { posicionar(mapa.robo); desenharPrograma(); j.travar(false); });
        };
        passo(0);
      });
      j.dizer(t.missao, true);
    }
  }));
})();

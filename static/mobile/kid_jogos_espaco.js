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
})();

/*
 * Jogos de tabuleiro por idade (docs/JOGOS_POR_IDADE.md): Velha, Quatro em Linha e Damas (contra o Nobi ou com a
 * família no mesmo aparelho), Sudoku e Figura Escondida (9 a 12). As regras ficam em kid_motores.js.
 */
(function () {
  'use strict';
  const Id = window.KidIdade;
  const Motor = window.KidMotores;
  if (!Id || !Motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { tom, falar } = M;

  // ======================================================================
  // ♟️ TABULEIROS: Velha, Quatro em Linha e Damas
  // ======================================================================
  const JOGOS_TAB = {
    velha: { nome: 'Jogo da Velha', icone: '❌⭕', regra: 'Faça três em linha!' },
    quatro: { nome: 'Quatro em Linha', icone: '🔴🔵', regra: 'Faça quatro em linha! Toque numa coluna.' },
    damas: { nome: 'Damas', icone: '⚫⚪', regra: 'Ande na diagonal e coma as peças do outro!' }
  };
  const MARCA = { X: '❌', O: '⭕' };
  K.registrar('tabuleiros', () => M.abrirTela('♟️ Tabuleiros', (root, ctx) => {
    const forte = Id.faixa('6-8') === '9-12';
    let contraNobi = true, partida = 0;

    function escolherJogo() {
      partida++;
      root.className = 'kg-root kj-root';
      root.innerHTML = `
        <div class="kj-palco">
          <div class="kj-linha">
            <button type="button" class="kj-btn kj-modo" data-m="nobi">🤖 <span>Contra o Nobi</span></button>
            <button type="button" class="kj-btn kj-modo" data-m="familia">👨‍👩‍👧 <span>Com a família</span></button>
          </div>
          ${Object.entries(JOGOS_TAB).map(([id, j]) => `<button type="button" class="kj-btn kj-jogo" data-j="${id}"><span data-no-i18n>${j.icone}</span> <span>${j.nome}</span></button>`).join('')}
        </div>`;
      const marcar = () => root.querySelectorAll('.kj-modo').forEach(b => b.classList.toggle('sel', (b.dataset.m === 'nobi') === contraNobi));
      root.querySelectorAll('.kj-modo').forEach(b => b.addEventListener('click', () => { contraNobi = b.dataset.m === 'nobi'; tom(600, 60); marcar(); }));
      root.querySelectorAll('.kj-jogo').forEach(b => b.addEventListener('click', () => abrir(b.dataset.j)));
      marcar();
      falar('Escolha um jogo de tabuleiro!');
    }

    // tela comum: voltar à escolha, de quem é a vez, ouvir a regra
    function abrir(id) {
      const minha = ++partida;
      const viva = () => minha === partida;
      root.className = 'kg-root kj-root';
      root.innerHTML = `
        <div class="kg-top">
          <button type="button" class="kj-btn kj-outro" aria-label="Escolher outro jogo">⬅️</button>
          <span class="kj-vez" aria-live="polite"></span>
          <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
        </div>
        <div class="kj-palco"></div>`;
      root.querySelector('.kj-outro').addEventListener('click', () => { tom(523, 70); escolherJogo(); });
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); falar(JOGOS_TAB[id].regra); });
      const palco = root.querySelector('.kj-palco'), vez = root.querySelector('.kj-vez');
      const nobi = fn => ctx.depois(750, () => { if (viva()) fn(); });
      // resultado: 'eu' | 'nobi' | 'empate' | nome de quem venceu (com a família)
      function acabar(resultado, quem) {
        partida++;
        ctx.depois(1400, () => {
          root.className = 'kg-root';
          const venceuNobi = resultado === 'nobi', empate = resultado === 'empate';
          K.u.mostrarFim(root, {
            jogo: 'Tabuleiros', estrelas: venceuNobi ? 2 : empate ? 3 : 5,
            trofeu: venceuNobi || empate ? '🤝' : '🏆',
            titulo: venceuNobi || empate ? 'Boa partida!' : undefined,
            fala: venceuNobi ? 'Dessa vez o Nobi venceu. Vamos de novo?' : empate ? 'Deu empate! Boa partida!' : quem || 'Você venceu! Que jogada!',
            aoRepetir: () => abrir(id)
          });
        });
      }
      falar(JOGOS_TAB[id].regra);
      ({ velha, quatro, damas })[id](palco, vez, nobi, acabar);
    }

    function velha(palco, vez, nobi, acabar) {
      const b = Array(9).fill('');
      let atual = 'X', parado = false;
      palco.innerHTML = `<div class="kj-velha">${b.map((_, i) => `<button type="button" data-i="${i}" aria-label="Casa ${i + 1}"></button>`).join('')}</div>`;
      const casas = palco.querySelectorAll('.kj-velha button');
      const mostraVez = () => { vez.textContent = contraNobi ? (atual === 'X' ? 'Sua vez!' : 'Vez do Nobi') : 'Vez do ' + MARCA[atual]; };
      function marcar(i) {
        b[i] = atual; casas[i].textContent = MARCA[atual]; tom(atual === 'X' ? 660 : 440, 80);
        const v = Motor.venceuVelha(b);
        if (v) {
          parado = true;
          const linha = Motor.LINHAS_VELHA.find(l => l.every(k => b[k] === v));
          if (linha) linha.forEach(k => casas[k].classList.add('venceu'));
          if (v === 'empate') acabar('empate');
          else if (contraNobi) acabar(v === 'X' ? 'eu' : 'nobi');
          else acabar(v, v === 'X' ? 'O xis venceu!' : 'A bolinha venceu!');
          return;
        }
        atual = atual === 'X' ? 'O' : 'X';
        mostraVez();
        if (contraNobi && atual === 'O') { parado = true; nobi(() => { parado = false; marcar(Motor.jogadaVelha(b, 'O', 'X', forte ? 1 : 0.45)); }); }
      }
      casas.forEach((c, i) => c.addEventListener('click', () => { if (!parado && !b[i]) marcar(i); }));
      mostraVez();
    }

    function quatro(palco, vez, nobi, acabar) {
      let g = Motor.tabuleiro4(), atual = 'v', parado = false;
      palco.innerHTML = `<div class="kj-quatro">${g.map((l, r) => l.map((_, c) => `<button type="button" data-r="${r}" data-c="${c}" aria-label="Coluna ${c + 1}"></button>`).join('')).join('')}</div>`;
      const casa = (r, c) => palco.querySelector(`[data-r="${r}"][data-c="${c}"]`);
      const mostraVez = () => { vez.textContent = contraNobi ? (atual === 'v' ? 'Sua vez! 🔴' : 'Vez do Nobi 🔵') : atual === 'v' ? 'Vez do 🔴' : 'Vez do 🔵'; };
      function soltar(c) {
        const s = Motor.soltar4(g, c, atual);
        if (!s) return;
        g = s.g;
        casa(s.r, c).classList.add(atual, 'caiu');
        tom(330 + (6 - s.r) * 50, 90);
        const linha = Motor.linhaDe4(g, atual);
        if (linha || Motor.cheio4(g)) {
          parado = true;
          if (linha) linha.forEach(([r, k]) => casa(r, k).classList.add('venceu'));
          if (!linha) acabar('empate');
          else if (contraNobi) acabar(atual === 'v' ? 'eu' : 'nobi');
          else acabar(atual, atual === 'v' ? 'O vermelho venceu!' : 'O azul venceu!');
          return;
        }
        atual = atual === 'v' ? 'a' : 'v';
        mostraVez();
        if (contraNobi && atual === 'a') { parado = true; nobi(() => { parado = false; soltar(Motor.jogada4(g, 'a', 'v', forte ? 5 : 2)); }); }
      }
      palco.querySelectorAll('.kj-quatro button').forEach(b => b.addEventListener('click', () => { if (!parado && !g[0][+b.dataset.c]) soltar(+b.dataset.c); }));
      mostraVez();
    }

    function damas(palco, vez, nobi, acabar) {
      let b = Motor.damasInicial(), atual = 'v', sel = null, parado = false, semNovidade = 0;
      palco.innerHTML = `<div class="kj-damas">${b.map((l, r) => l.map((_, c) => `<button type="button" data-r="${r}" data-c="${c}" class="${(r + c) % 2 ? 'escura' : 'clara'}" aria-label="Casa"></button>`).join('')).join('')}</div>`;
      const casa = (r, c) => palco.querySelector(`[data-r="${r}"][data-c="${c}"]`);
      let legais = Motor.jogadasDamas(b, atual);
      const mostraVez = () => {
        const comer = legais.length && legais[0].comidas.length;
        vez.textContent = contraNobi ? (atual === 'v' ? (comer ? 'Tem que comer!' : 'Sua vez! 🔴') : 'Vez do Nobi 🔵') : atual === 'v' ? 'Vez do 🔴' : 'Vez do 🔵';
      };
      function desenhar() {
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          const x = casa(r, c), p = b[r][c];
          x.innerHTML = p ? `<span class="kj-pedra ${p.toLowerCase()}">${p === p.toUpperCase() ? '♛' : ''}</span>` : '';
          x.classList.toggle('sel', !!sel && sel[0] === r && sel[1] === c);
          x.classList.toggle('pode', !!sel && legais.some(m => m.de[0] === sel[0] && m.de[1] === sel[1] && m.para[0] === r && m.para[1] === c));
          x.classList.toggle('mexe', !sel && !parado && legais.some(m => m.de[0] === r && m.de[1] === c));
        }
      }
      function jogar(m) {
        const peca = b[m.de[0]][m.de[1]];
        b = Motor.moverDamas(b, m);
        semNovidade = m.comidas.length || peca === peca.toLowerCase() ? 0 : semNovidade + 1;
        sel = null;
        tom(m.comidas.length ? 880 : 520, 90);
        atual = atual === 'v' ? 'a' : 'v';
        legais = Motor.jogadasDamas(b, atual);
        if (!legais.length || semNovidade >= 30) {
          parado = true; desenhar();
          const venceu = atual === 'v' ? 'a' : 'v';
          if (legais.length) acabar('empate');
          else if (contraNobi) acabar(venceu === 'v' ? 'eu' : 'nobi');
          else acabar(venceu, venceu === 'v' ? 'O vermelho venceu!' : 'O azul venceu!');
          return;
        }
        mostraVez();
        if (contraNobi && atual === 'a') { parado = true; desenhar(); nobi(() => { parado = false; jogar(Motor.jogadaDamas(b, 'a', forte ? 4 : 1)); }); return; }
        desenhar();
      }
      palco.querySelectorAll('.kj-damas button').forEach(x => x.addEventListener('click', () => {
        if (parado) return;
        const r = +x.dataset.r, c = +x.dataset.c;
        const lance = sel && legais.find(m => m.de[0] === sel[0] && m.de[1] === sel[1] && m.para[0] === r && m.para[1] === c);
        if (lance) { jogar(lance); return; }
        if (legais.some(m => m.de[0] === r && m.de[1] === c)) { sel = [r, c]; tom(600, 50); }
        else if (b[r][c] && b[r][c].toLowerCase() === atual) falar(legais[0].comidas.length ? 'Tem que comer! Escolha a peça que pode comer.' : 'Essa peça não pode andar agora.');
        desenhar();
      }));
      mostraVez();
      desenhar();
    }

    escolherJogo();
  }));

  // ======================================================================
  // 9 A 12: os controles ficam embaixo, onde o polegar alcança (palco .kj-polegar + bloco .kj-embaixo)
  // ======================================================================
  const coluna = () => ({ en: 1, es: 2 }[Id.idioma()] || 0);

  // 🔢 SUDOKU: 4x4, depois 6x6 com cada vez menos números
  const NIVEIS_SUDOKU = [{ n: 4, vazios: 8 }, { n: 6, vazios: 16 }, { n: 6, vazios: 22 }];
  const TX_SUDOKU = {
    pt: { regra: 'Cada número aparece uma vez em cada linha, coluna e quadro.', casa: 'Casa', nao: 'Esse não vai aí. Olhe a linha, a coluna e o quadro.', certo: 'Isso! Sudoku completo!' },
    en: { regra: 'Each number appears once in every row, column and box.', casa: 'Square', nao: "That one doesn't go there. Check the row, the column and the box.", certo: 'Yes! Sudoku complete!' },
    es: { regra: 'Cada número aparece una vez en cada fila, columna y cuadro.', casa: 'Casilla', nao: 'Ese no va ahí. Mira la fila, la columna y el cuadro.', certo: '¡Sí! ¡Sudoku completo!' }
  };
  K.registrar('sudoku', Id.rodadas({
    titulo: '🔢 Sudoku', nomeJogo: 'Sudoku', rodadas: 2, fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_SUDOKU), { n, vazios } = NIVEIS_SUDOKU[j.nivel];
      const { grade, resposta } = Motor.sudoku(n, vazios);
      const [alto, largo] = Motor.BLOCOS_SUDOKU[n];
      j.palco.classList.add('kj-polegar');
      j.palco.dataset.alvo = resposta.flat().join('');
      j.palco.innerHTML = `${Id.enunciado(t.regra)}
        <div class="kj-su" style="--n:${n}" data-no-i18n>${grade.flat().map((v, i) => {
          const r = Math.floor(i / n), c = i % n;
          const borda = `${c % largo === 0 && c ? ' esq' : ''}${r % alto === 0 && r ? ' cima' : ''}`;
          return `<button type="button" class="kj-su-casa${v ? ' dada' : ''}${borda}" data-i="${i}" aria-label="${t.casa} ${i + 1}">${v || ''}</button>`;
        }).join('')}</div>
        <div class="kj-embaixo kj-su-numeros" style="--n:${n === 4 ? 4 : 3}" data-no-i18n>${Array.from({ length: n }, (_, k) =>
          `<button type="button" class="kj-btn kj-su-num" data-v="${k + 1}">${k + 1}</button>`).join('')}</div>`;
      const casas = [...j.palco.querySelectorAll('.kj-su-casa')];
      let escolhida = null;
      const escolherCasa = casa => {
        escolhida = casa;
        const i = casa ? Number(casa.dataset.i) : -1, r = Math.floor(i / n), c = i % n;
        casas.forEach((b, k) => {
          b.classList.toggle('sel', b === casa);
          b.classList.toggle('linha', !!casa && b !== casa && (Math.floor(k / n) === r || k % n === c));
        });
      };
      casas.forEach(b => b.addEventListener('click', () => {
        if (j.travado() || b.classList.contains('dada') || b.textContent) return;
        tom(600, 50);
        escolherCasa(b);
      }));
      escolherCasa(casas.find(b => !b.textContent) || null);
      j.palco.querySelectorAll('.kj-su-num').forEach(botao => botao.addEventListener('click', () => {
        if (j.travado() || !escolhida) return;
        const i = Number(escolhida.dataset.i);
        if (resposta[Math.floor(i / n)][i % n] !== Number(botao.dataset.v)) { j.errou(botao, t.nao, true); return; }
        escolhida.textContent = botao.dataset.v;
        escolhida.classList.add('posta');
        tom(660 + Number(botao.dataset.v) * 40, 80);
        escolherCasa(null);
        if (casas.every(b => b.textContent)) j.acertou(t.certo, { pronto: true });
      }));
      j.dizer(t.regra, true);
    }
  }));

  // 🖼️ FIGURA ESCONDIDA: os números de cada linha e coluna dizem quantos quadrados pintar
  const TX_NONO = {
    pt: { regra: 'Pinte os quadrados. Os números dizem quantos ficam juntos.', pintar: 'Pintar', vazio: 'Vazio', dica: 'Dica', casa: 'Quadrado', certo: nome => `Isso! É ${nome}!` },
    en: { regra: 'Paint the squares. The numbers tell how many go together.', pintar: 'Paint', vazio: 'Empty', dica: 'Hint', casa: 'Square', certo: nome => `Yes! It's ${nome}!` },
    es: { regra: 'Pinta los cuadros. Los números dicen cuántos van juntos.', pintar: 'Pintar', vazio: 'Vacío', dica: 'Pista', casa: 'Cuadro', certo: nome => `¡Sí! ¡Es ${nome}!` }
  };
  const numeros = p => p.map(x => `<b>${x}</b>`).join(''); // separados: "1 1" não vira "11"
  let figurasFeitas = [];
  K.registrar('figura_escondida', Id.rodadas({
    titulo: '🖼️ Figura Escondida', nomeJogo: 'Figura Escondida', rodadas: 3, fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_NONO);
      if (!j.rodada) figurasFeitas = M.embaralhar(Motor.FIGURAS_NONO[j.nivel]);
      const figura = figurasFeitas[j.rodada % figurasFeitas.length];
      const g = figura.g.map(l => [...l].map(ch => (ch === '#' ? 1 : 0))), n = g.length;
      const linhas = g.map(Motor.pistas), colunas = g.map((_, c) => Motor.pistas(Motor.coluna(g, c)));
      let modo = 'pintar';
      j.palco.classList.add('kj-polegar');
      j.palco.dataset.alvo = figura.g.join('');
      j.palco.innerHTML = `${Id.enunciado(t.regra)}
        <div class="kj-nono" style="--n:${n}" data-no-i18n><span></span>${colunas.map((p, c) => `<span class="kj-nono-pista col" data-c="${c}">${numeros(p)}</span>`).join('')}
          ${linhas.map((p, r) => `<span class="kj-nono-pista lin" data-r="${r}">${numeros(p)}</span>${g[r].map((_, c) =>
            `<button type="button" class="kj-nono-casa" data-i="${r * n + c}" aria-label="${t.casa} ${r * n + c + 1}" aria-pressed="false"></button>`).join('')}`).join('')}</div>
        <div class="kj-embaixo kj-nono-botoes" data-no-i18n>
          <button type="button" class="kj-btn kj-nono-modo" data-m="pintar" aria-pressed="true"><span>⬛</span>${t.pintar}</button>
          <button type="button" class="kj-btn kj-nono-modo" data-m="vazio" aria-pressed="false"><span>✖️</span>${t.vazio}</button>
          <button type="button" class="kj-btn kj-nono-dica"><span>💡</span>${t.dica}</button>
        </div>`;
      const casas = [...j.palco.querySelectorAll('.kj-nono-casa')];
      const pintadas = () => g.map((l, r) => l.map((_, c) => (casas[r * n + c].classList.contains('pintada') ? 1 : 0)));
      const conferir = () => {
        const feito = pintadas();
        let tudo = true;
        const marcar = (sel, ok) => { j.palco.querySelector(sel).classList.toggle('ok', ok); tudo = tudo && ok; };
        linhas.forEach((p, r) => marcar(`.kj-nono-pista[data-r="${r}"]`, Motor.pistas(feito[r]).join() === p.join()));
        colunas.forEach((p, c) => marcar(`.kj-nono-pista[data-c="${c}"]`, Motor.pistas(Motor.coluna(feito, c)).join() === p.join()));
        if (tudo) j.acertou(t.certo(figura.nome[coluna()]), { pronto: true, espera: 2600 });
      };
      const marcarCasa = (casa, qual) => {
        casa.classList.toggle('pintada', qual === 'pintada');
        casa.classList.toggle('vazia', qual === 'vazia');
        casa.textContent = qual === 'vazia' ? '✖️' : '';
        casa.setAttribute('aria-pressed', qual === 'pintada');
      };
      casas.forEach(casa => casa.addEventListener('click', () => {
        if (j.travado()) return;
        const quer = modo === 'pintar' ? 'pintada' : 'vazia';
        marcarCasa(casa, casa.classList.contains(quer) ? '' : quer);
        tom(modo === 'pintar' ? 620 : 380, 50);
        conferir();
      }));
      j.palco.querySelectorAll('.kj-nono-modo').forEach(b => b.addEventListener('click', () => {
        modo = b.dataset.m;
        tom(520, 50);
        j.palco.querySelectorAll('.kj-nono-modo').forEach(x => x.setAttribute('aria-pressed', x === b));
      }));
      // a dica pinta (ou marca) um quadrado que ainda está errado
      j.palco.querySelector('.kj-nono-dica').addEventListener('click', () => {
        if (j.travado()) return;
        const erradas = casas.filter((casa, i) => casa.classList.contains('pintada') !== !!g[Math.floor(i / n)][i % n]);
        if (!erradas.length) return;
        const casa = M.escolher(erradas), i = Number(casa.dataset.i);
        marcarCasa(casa, g[Math.floor(i / n)][i % n] ? 'pintada' : 'vazia');
        tom(880, 120);
        conferir();
      });
      conferir(); // linhas sem nada para pintar já começam certas
      j.dizer(t.regra, true);
    }
  }));

  // 🗺️ MAPA DO TESOURO: letra e número; depois (x, y); depois com números negativos
  const TX_TESOURO = {
    pt: { letra: c => `O tesouro está em ${c}. Cave lá!`, ponto: p => `O tesouro está no ponto ${p}. Primeiro o de lado, depois o de cima!`, menos: 'menos', aqui: c => `Aí é ${c}.`, casa: 'Cavar em', certo: 'Isso! Você achou o tesouro!' },
    en: { letra: c => `The treasure is at ${c}. Dig there!`, ponto: p => `The treasure is at point ${p}. Across first, then up!`, menos: 'negative', aqui: c => `That's ${c}.`, casa: 'Dig at', certo: 'Yes! You found the treasure!' },
    es: { letra: c => `El tesoro está en ${c}. ¡Cava ahí!`, ponto: p => `El tesoro está en el punto ${p}. ¡Primero al lado, después arriba!`, menos: 'menos', aqui: c => `Ahí es ${c}.`, casa: 'Cavar en', certo: '¡Sí! ¡Encontraste el tesoro!' }
  };
  const LADO_MAPA = 5;
  let cavados = [];
  K.registrar('mapa_tesouro', Id.rodadas({
    titulo: '🗺️ Mapa do Tesouro', nomeJogo: 'Mapa do Tesouro', fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_TESOURO);
      if (!j.rodada) cavados = [];
      const eixoX = c => (j.nivel === 0 ? 'ABCDE'[c] : String(j.nivel === 2 ? c - 2 : c));
      const eixoY = r => String(j.nivel === 0 ? r + 1 : j.nivel === 2 ? r - 2 : r); // r = 0 é a linha de baixo
      let c, r;
      do { c = Id.entre(0, LADO_MAPA - 1); r = Id.entre(0, LADO_MAPA - 1); }
      while (cavados.includes(`${c},${r}`) || (j.nivel === 2 && c === 2 && r === 2)); // o (0, 0) já está à vista
      cavados.push(`${c},${r}`);
      const escrito = (x, y) => (j.nivel === 0 ? eixoX(x) + eixoY(y) : `(${eixoX(x).replace('-', '−')}, ${eixoY(y).replace('-', '−')})`);
      const falado = (x, y) => `${eixoX(x)}, ${eixoY(y)}`.replace(/-/g, `${t.menos} `);
      const pergunta = v => (j.nivel === 0 ? t.letra(v) : t.ponto(v));
      j.palco.classList.add('kj-polegar');
      j.palco.dataset.alvo = `${c},${r}`;
      let grade = '';
      for (let y = LADO_MAPA - 1; y >= 0; y--) {
        grade += `<span class="kj-tes-eixo">${eixoY(y).replace('-', '−')}</span>`;
        for (let x = 0; x < LADO_MAPA; x++) {
          const meio = j.nivel === 2 && (x === 2 || y === 2) ? ' meio' : '';
          grade += `<button type="button" class="kj-tes-casa${meio}" data-p="${x},${y}" aria-label="${t.casa} ${falado(x, y)}"></button>`;
        }
      }
      grade += `<span></span>${Array.from({ length: LADO_MAPA }, (_, x) => `<span class="kj-tes-eixo">${eixoX(x).replace('-', '−')}</span>`).join('')}`;
      j.palco.innerHTML = `${Id.enunciado(pergunta(escrito(c, r)), '<div class="kj-figura">🏝️</div>')}
        <div class="kj-embaixo kj-tesouro" data-no-i18n>${grade}</div>`;
      let erros = 0;
      j.palco.querySelectorAll('.kj-tes-casa').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        const [x, y] = b.dataset.p.split(',').map(Number);
        if (x === c && y === r) {
          b.textContent = '💎';
          b.classList.add('achado');
          j.acertou(t.certo, { pronto: true });
          return;
        }
        erros++;
        b.textContent = escrito(x, y).replace(/[()]/g, '');
        j.errou(b, `${t.aqui(falado(x, y))} ${pergunta(falado(c, r))}`, true);
        if (erros >= 2) j.palco.querySelector(`.kj-tes-casa[data-p="${c},${r}"]`).classList.add('dica');
      }));
      j.dizer(pergunta(falado(c, r)), true);
    }
  }));
})();

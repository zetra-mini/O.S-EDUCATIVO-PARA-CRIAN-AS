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
})();

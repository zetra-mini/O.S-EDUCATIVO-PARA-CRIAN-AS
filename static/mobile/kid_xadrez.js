/*
 * JARVIS Kids OS — Xadrez para 4 anos (celular)
 * ---------------------------------------------
 * Primeiro contato com o xadrez, sem regras difíceis:
 *   👑 Peças      — toca na peça e vê para onde ela anda (o Jarvis explica)
 *   🔍 Qual é?    — "Toque no cavalo!"
 *   ⭐ Andar      — leva a peça até as estrelas (um nível para cada peça)
 *   🍎 Pegar      — pega os peões pretos (captura)
 * Tabuleiro pequeno (5 x 5), casas grandes, bolinhas verdes mostram onde a
 * peça pode ir e errar nunca tira nada. Usa o motor de kid_games.js.
 */
(function () {
  'use strict';
  const K = window.KidGames;
  if (!K || !K.motor) return;
  const { abrirQuiz, abrirTela, falar, tom, embaralhar, sortear, escolher, confete, chamar } = K.motor;

  // ︎ pede o desenho de texto (sem virar emoji colorido no Android)
  const PECAS = {
    rei:    { nome: 'Rei',    art: 'o', g: '♚', fala: 'O rei é o mais importante! Ele anda só um passinho, para qualquer lado.' },
    rainha: { nome: 'Rainha', art: 'a', g: '♛', fala: 'A rainha é a mais forte! Ela anda reto e na diagonal, bem longe.' },
    torre:  { nome: 'Torre',  art: 'a', g: '♜', fala: 'A torre anda reto: para frente, para trás e para os lados, bem longe!' },
    bispo:  { nome: 'Bispo',  art: 'o', g: '♝', fala: 'O bispo anda na diagonal, de cantinho, bem longe!' },
    cavalo: { nome: 'Cavalo', art: 'o', g: '♞', fala: 'O cavalo pula em L: dois passos e um para o lado. Ele pula por cima das outras peças!' },
    peao:   { nome: 'Peão',   art: 'o', g: '♟', fala: 'O peão anda um passinho para frente. Para pegar, ele vai na diagonal. Se chegar no fim, vira rainha!' }
  };
  const ORDEM = ['rei', 'rainha', 'torre', 'bispo', 'cavalo', 'peao'];
  const glifo = (tipo, cor) => `<span class="kx-peca kx-${cor || 'branca'}">${PECAS[tipo].g}︎</span>`;
  const N = 5;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const dentro = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

  // Casas para onde a peça pode ir. "pecas" = { 'r,c': 'inimiga' } (só param o caminho)
  function movimentos(tipo, r, c, pecas) {
    const res = [];
    const ocupada = (rr, cc) => pecas && pecas[`${rr},${cc}`];
    const deslizar = dirs => dirs.forEach(([dr, dc]) => {
      let rr = r + dr, cc = c + dc;
      while (dentro(rr, cc)) { res.push([rr, cc]); if (ocupada(rr, cc)) break; rr += dr; cc += dc; }
    });
    const RETO = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    if (tipo === 'torre') deslizar(RETO);
    else if (tipo === 'bispo') deslizar(DIAG);
    else if (tipo === 'rainha') deslizar(RETO.concat(DIAG));
    else if (tipo === 'rei') RETO.concat(DIAG).forEach(([dr, dc]) => dentro(r + dr, c + dc) && res.push([r + dr, c + dc]));
    else if (tipo === 'cavalo') [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]]
      .forEach(([dr, dc]) => dentro(r + dr, c + dc) && res.push([r + dr, c + dc]));
    else if (tipo === 'peao') {
      if (dentro(r - 1, c) && !ocupada(r - 1, c)) res.push([r - 1, c]);
      [[-1, -1], [-1, 1]].forEach(([dr, dc]) => { if (ocupada(r + dr, c + dc)) res.push([r + dr, c + dc]); });
    }
    return res;
  }

  function tabuleiroHtml() {
    let h = '<div class="kx-tab" role="grid">';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
      h += `<button type="button" class="kx-casa ${(r + c) % 2 ? 'escura' : 'clara'}" data-r="${r}" data-c="${c}" aria-label="Casa"></button>`;
    return h + '</div>';
  }
  const casa = (root, r, c) => root.querySelector(`.kx-casa[data-r="${r}"][data-c="${c}"]`);

  // ======================================================================
  // 👑 Peças: conhecer cada peça e movimentá-la livremente no tabuleiro
  // ======================================================================
  K.registrar('xadrez_pecas', () => abrirTela('👑 Peças', (root, ctx) => {
    root.classList.add('kx-root', 'kx-com-escolha');
    root.innerHTML = `
      <div class="kx-area">${tabuleiroHtml()}</div>
      <div class="kx-escolha">${ORDEM.map(t => `<button type="button" class="kx-btn-peca" data-t="${t}" aria-label="${PECAS[t].nome}">${glifo(t)}<span class="kg-label">${PECAS[t].nome}</span></button>`).join('')}</div>`;

    let tipoAtual = null;
    let pecaNoTabuleiro = null; // pode virar 'rainha' quando o peão chega no topo
    let pos = [2, 2];
    let inimigos = [];
    let passoAnim = 0;

    function mapaInimigos() {
      return inimigos.length ? Object.fromEntries(inimigos.map(([r, c]) => [`${r},${c}`, 1])) : null;
    }

    function desenhar(animarBolinhas) {
      const meuPasso = ++passoAnim;
      root.querySelectorAll('.kx-casa').forEach(x => {
        x.innerHTML = '';
        x.classList.remove('pode', 'alvo', 'eu', 'kx-coroa');
      });
      if (!pecaNoTabuleiro) return;
      inimigos.forEach(([r, c]) => {
        const x = casa(root, r, c);
        if (x) { x.innerHTML = glifo('peao', 'preta'); x.classList.add('alvo'); }
      });
      const eu = casa(root, pos[0], pos[1]);
      if (eu) { eu.innerHTML = glifo(pecaNoTabuleiro); eu.classList.add('eu'); }
      const mv = movimentos(pecaNoTabuleiro, pos[0], pos[1], mapaInimigos());
      if (animarBolinhas) {
        // as bolinhas acendem uma a uma, para a criança acompanhar o caminho
        mv.forEach(([r, c], k) => ctx.depois(90 * k, () => {
          if (meuPasso !== passoAnim) return;
          const x = casa(root, r, c);
          if (x) { x.classList.add('pode'); tom(500 + k * 25, 35); }
        }));
      } else {
        mv.forEach(([r, c]) => {
          const x = casa(root, r, c);
          if (x) x.classList.add('pode');
        });
      }
    }

    function mostrar(tipo) {
      tipoAtual = tipo;
      pecaNoTabuleiro = tipo;
      pos = [tipo === 'peao' ? 3 : 2, 2];
      inimigos = tipo === 'peao' ? [[2, 1], [2, 3]] : [];
      root.querySelectorAll('.kx-btn-peca').forEach(b => b.classList.toggle('sel', b.dataset.t === tipo));
      desenhar(true);
      falar(`${PECAS[tipo].fala} Toque nas bolinhas verdes para andar!`);
    }

    root.querySelector('.kx-tab').addEventListener('click', ev => {
      const x = ev.target.closest('.kx-casa');
      if (!x || !pecaNoTabuleiro) return;
      const r = +x.dataset.r, c = +x.dataset.c;
      if (r === pos[0] && c === pos[1]) {
        tom(600, 50);
        falar(PECAS[pecaNoTabuleiro].fala);
        return;
      }
      const permitidas = movimentos(pecaNoTabuleiro, pos[0], pos[1], mapaInimigos());
      const valida = permitidas.some(([mr, mc]) => mr === r && mc === c);
      if (!valida) {
        tom(220, 110);
        x.classList.remove('kx-nao'); void x.offsetWidth; x.classList.add('kx-nao');
        falar(`${cap(PECAS[pecaNoTabuleiro].art)} ${PECAS[pecaNoTabuleiro].nome.toLowerCase()} não anda aí! Toque numa bolinha verde!`);
        return;
      }

      pos = [r, c];
      const idxAlvo = inimigos.findIndex(([ar, ac]) => ar === r && ac === c);
      if (idxAlvo >= 0) {
        inimigos.splice(idxAlvo, 1);
        tom(784, 90); ctx.depois(90, () => tom(1047, 120));
        if (pecaNoTabuleiro === 'peao' && r !== 0) falar('Oba! O peão pegou na diagonal!');
      } else {
        tom(560, 60);
      }

      if (pecaNoTabuleiro === 'peao' && r === 0) {
        pecaNoTabuleiro = 'rainha';
        desenhar(false);
        const eu = casa(root, r, c);
        if (eu) eu.classList.add('kx-coroa');
        confete();
        falar('O peão chegou no fim e virou rainha! Agora pode andar bem longe!');
      } else {
        desenhar(false);
      }

      const el = casa(root, r, c).querySelector('.kx-peca');
      if (el) el.classList.add('kx-pula');
    });

    root.querySelectorAll('.kx-btn-peca').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.t)));
    falar('Toque numa peça e depois nas bolinhas verdes para andar com ela!');
    ctx.depois(2600, () => { if (!tipoAtual) mostrar('torre'); });
  }));

  // ======================================================================
  // 🔍 Qual é a peça?
  // ======================================================================
  K.registrar('xadrez_quiz', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🔍 Qual é?', nomeJogo: 'Xadrez Qual é',
      rodada: (i) => {
        if (i === 0) usadas = [];
        const t = sortear(ORDEM, 1, usadas)[0]; usadas.push(t);
        const p = PECAS[t];
        return {
          fala: `Toque n${p.art} ${p.nome.toLowerCase()}!`,
          elogio: `Isso! ${p.art === 'a' ? 'Essa é a' : 'Esse é o'} ${p.nome.toLowerCase()}!`,
          prompt: '<div class="kg-big-emoji">♟️</div>',
          certa: t, cols: 3,
          opcoes: embaralhar([t, ...sortear(ORDEM, 2, [t])]).map(x => ({ id: x, nome: PECAS[x].nome, html: `${glifo(x)}<span class="kg-label">${PECAS[x].nome}</span>` }))
        };
      }
    });
  });

  // ======================================================================
  // Motor dos níveis no tabuleiro (Andar e Pegar)
  // ======================================================================
  function jogoTabuleiro(titulo, nomeJogo, niveis, introFala) {
    return () => abrirTela(titulo, (root, ctx) => {
      root.classList.add('kx-root');
      let nivel = 0;
      function montar() {
        const L = niveis[nivel];
        let tipo = L.peca, pos = L.inicio.slice(), alvos = L.alvos.map(a => a.slice()), errosSeguidos = 0, travado = false;
        root.innerHTML = `
          <div class="kg-top">
            <div class="kg-stars">${niveis.map((_, k) => `<span class="kg-star${k < nivel ? ' on' : ''}">★</span>`).join('')}</div>
            <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
          </div>
          <div class="kx-area">${tabuleiroHtml()}</div>`;
        const inimigos = () => (L.captura ? Object.fromEntries(alvos.map(([r, c]) => [`${r},${c}`, 1])) : null);
        function desenhar() {
          root.querySelectorAll('.kx-casa').forEach(x => { x.innerHTML = ''; x.classList.remove('pode', 'eu', 'alvo'); });
          alvos.forEach(([r, c]) => { const x = casa(root, r, c); x.innerHTML = L.captura ? glifo('peao', 'preta') : '<span class="kx-estrela">⭐</span>'; x.classList.add('alvo'); });
          const eu = casa(root, pos[0], pos[1]); eu.innerHTML = glifo(tipo); eu.classList.add('eu');
          movimentos(tipo, pos[0], pos[1], inimigos()).forEach(([r, c]) => casa(root, r, c).classList.add('pode'));
        }
        const fala = () => falar(L.fala || (L.captura ? `Pegue os peões pretos com ${PECAS[tipo].art} ${PECAS[tipo].nome.toLowerCase()}!` : `Leve ${PECAS[tipo].art} ${PECAS[tipo].nome.toLowerCase()} até as estrelas! ${PECAS[tipo].fala}`));
        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); fala(); });
        root.querySelector('.kx-tab').addEventListener('click', ev => {
          const x = ev.target.closest('.kx-casa');
          if (!x || travado) return;
          const r = +x.dataset.r, c = +x.dataset.c;
          if (r === pos[0] && c === pos[1]) { tom(600, 50); falar(PECAS[tipo].fala); return; }
          if (!x.classList.contains('pode')) {
            errosSeguidos++; tom(220, 120);
            x.classList.remove('kx-nao'); void x.offsetWidth; x.classList.add('kx-nao');
            falar(errosSeguidos >= 2 ? `Toque numa bolinha verde! ${PECAS[tipo].fala}` : `${cap(PECAS[tipo].art)} ${PECAS[tipo].nome.toLowerCase()} não anda assim. Tente uma bolinha verde!`);
            return;
          }
          errosSeguidos = 0;
          pos = [r, c];
          const k = alvos.findIndex(([ar, ac]) => ar === r && ac === c);
          if (k >= 0) {
            alvos.splice(k, 1);
            tom(784, 90); ctx.depois(90, () => tom(1047, 120));
            if (!alvos.length) falar(escolher(['Muito bem!', 'Isso aí!', 'Você conseguiu!']));
            else falar(L.captura ? 'Pegou! Agora o outro!' : escolher(['Uma estrela!', 'Pegou!', 'Mais uma!']));
          } else tom(520, 60);
          // peão que chega no fim vira rainha
          if (tipo === 'peao' && r === 0) {
            tipo = 'rainha'; desenhar();
            const eu = casa(root, r, c); eu.classList.add('kx-coroa');
            confete(); falar('O peão chegou no fim e virou rainha!');
          } else desenhar();
          const el = casa(root, r, c).querySelector('.kx-peca'); if (el) el.classList.add('kx-pula');
          if (!alvos.length) {
            travado = true; confete(); nivel++;
            root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < nivel));
            ctx.depois(tipo === 'rainha' && L.peca === 'peao' ? 2600 : 1800, () => (nivel >= niveis.length
              ? ctx.fim(root, { nomeJogo, estrelas: niveis.length, fala: L.captura ? 'Você pegou todas as peças! Que campeão de xadrez!' : 'Você sabe como as peças andam! Que campeão de xadrez!', deNovo: () => { nivel = 0; root.classList.add('kx-root'); montar(); } })
              : montar()));
          }
        });
        desenhar();
        if (nivel === 0 && introFala) { falar(introFala); ctx.depois(3500, fala); } else fala();
      }
      montar();
    });
  }
  // ⭐ Andar: uma peça por nível, estrelas em casas que ela alcança
  K.registrar('xadrez_andar', jogoTabuleiro('⭐ Andar', 'Xadrez Andar', [
    { peca: 'torre',  inicio: [4, 0], alvos: [[0, 0], [0, 4], [4, 4]] },
    { peca: 'bispo',  inicio: [4, 0], alvos: [[2, 2], [0, 4], [3, 1]] },
    { peca: 'rei',    inicio: [2, 2], alvos: [[1, 1], [1, 3], [3, 2]] },
    { peca: 'cavalo', inicio: [4, 0], alvos: [[2, 1], [0, 2], [1, 4]] },
    { peca: 'rainha', inicio: [4, 2], alvos: [[0, 2], [2, 4], [2, 0]] },
    { peca: 'peao',   inicio: [4, 2], alvos: [[2, 2], [0, 2]], fala: 'Leve o peão até o fim do tabuleiro! Ele anda um passinho para frente.' }
  ], 'Vamos aprender como as peças andam! Toque nas bolinhas verdes.'));

  // 🍎 Pegar: capturar os peões pretos
  K.registrar('xadrez_pegar', jogoTabuleiro('🍎 Pegar', 'Xadrez Pegar', [
    { peca: 'torre',  inicio: [4, 4], alvos: [[4, 0], [0, 4]], captura: true },
    { peca: 'bispo',  inicio: [4, 1], alvos: [[2, 3], [0, 1]], captura: true },
    { peca: 'cavalo', inicio: [4, 4], alvos: [[2, 3], [0, 4]], captura: true },
    { peca: 'rainha', inicio: [2, 2], alvos: [[0, 0], [0, 4], [4, 2]], captura: true },
    { peca: 'peao',   inicio: [4, 1], alvos: [[3, 2], [2, 1]], captura: true, fala: 'O peão pega na diagonal! Pegue os peões pretos!' }
  ], 'No xadrez, a gente pega as peças do amigo pulando em cima delas!'));

  // ======================================================================
  // ♟️ Cantinho do Xadrez: escolhe um dos 4 jogos
  // ======================================================================
  const JOGOS_X = [
    { id: 'xadrez_pecas', nome: 'Peças', e: '👑', cor: '#f59e0b', fala: 'Conhecer as peças' },
    { id: 'xadrez_quiz',  nome: 'Qual é?', e: '🔍', cor: '#3b82f6', fala: 'Qual é a peça' },
    { id: 'xadrez_andar', nome: 'Andar', e: '⭐', cor: '#22c55e', fala: 'Andar até as estrelas' },
    { id: 'xadrez_pegar', nome: 'Pegar', e: '🍎', cor: '#ef4444', fala: 'Pegar as peças' }
  ];
  K.registrar('xadrez', () => {
    // Tela simples, sem timers: ao voltar de um jogo ela é desenhada de novo
    chamar('pushModalScreen', '♞ Xadrez', (body) => {
      body.innerHTML = '';
      const root = document.createElement('div');
      root.className = 'kg-root kx-root';
      root.innerHTML = `<div class="kx-hub">${JOGOS_X.map(j => `
        <button type="button" class="kx-hub-btn" data-id="${j.id}" style="--c:${j.cor}" aria-label="${j.nome}">
          <span class="kx-hub-e">${j.e}</span><span class="kx-hub-n">${j.nome}</span>
        </button>`).join('')}</div>`;
      body.appendChild(root);
      root.querySelectorAll('.kx-hub-btn').forEach(b => b.addEventListener('click', () => {
        const j = JOGOS_X.find(x => x.id === b.dataset.id);
        tom(760, 60); K.abrir(j.id);
      }));
      falar('Vamos brincar de xadrez! Escolha uma brincadeira!');
    }, true);
  });
})();

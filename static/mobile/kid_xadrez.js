/*
 * Nobi Kids — Xadrez para 4 anos (celular)
 * ---------------------------------------------
 * Primeiro contato com o xadrez, sem regras difíceis:
 *   👑 Peças      — toca na peça e vê para onde ela anda (Nobi explica)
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
  const { abrirQuiz, abrirTela, falar, tom, embaralhar, sortear, escolher, confete, chamar, faseDe, salvarFase } = K.motor;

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
              ? ctx.fim(root, { nomeJogo, estrelas: niveis.length, fala: L.captura ? 'Você pegou todas as peças! Que estrela de xadrez!' : 'Você sabe como as peças andam! Que estrela de xadrez!', deNovo: () => { nivel = 0; root.classList.add('kx-root'); montar(); } })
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
  // 9 A 12: partida inteira e xeque-mate em 1 (as regras ficam em kid_motores.js)
  // ======================================================================
  const Id = window.KidIdade, Motor = window.KidMotores;
  const TIPO8 = { k: 'rei', q: 'rainha', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peao' };
  const peca8 = p => glifo(TIPO8[p.toLowerCase()], p === p.toUpperCase() ? 'branca' : 'preta');

  // desenha o tabuleiro 8 x 8 e devolve a função que o atualiza
  function tabuleiro8(caixa, aoTocar) {
    caixa.innerHTML = `<div class="kx-tab8" role="grid">${Array.from({ length: 64 }, (_, i) =>
      `<button type="button" class="kx-casa ${(Math.floor(i / 8) + i) % 2 ? 'escura' : 'clara'}" data-i="${i}" aria-label="${Motor.nomeCasa(i)}"></button>`).join('')}</div>`;
    const casas = [...caixa.querySelectorAll('.kx-casa')];
    casas.forEach((b, i) => b.addEventListener('click', () => aoTocar(i, b)));
    return (est, { sel = -1, lances = [], marca = [] } = {}) => casas.forEach((b, i) => {
      const pode = sel >= 0 && lances.some(m => m.de === sel && m.para === i);
      b.innerHTML = est.b[i] ? peca8(est.b[i]) : '';
      b.classList.toggle('eu', i === sel);
      b.classList.toggle('pode', pode);
      b.classList.toggle('alvo', pode && !!est.b[i]);
      b.classList.toggle('kx-marca', marca.includes(i));
    });
  }
  // toque numa casa: o lance pedido (lista, por causa da promoção) ou a peça escolhida
  function tocar8(sel, i, lances) {
    const pedido = sel >= 0 ? lances.filter(m => m.de === sel && m.para === i) : [];
    return pedido.length ? { pedido } : { sel: lances.some(m => m.de === i) ? i : -1 };
  }

  const TX_PARTIDA = {
    pt: { comecar: 'Você joga com as brancas. Dê xeque-mate no rei!', familia: 'Jogo para dois. As brancas começam!', sua: 'Sua vez!', pensa: 'Nobi está pensando...', brancas: 'Vez das brancas', pretas: 'Vez das pretas', xeque: 'Xeque! Proteja o rei!', parada: 'Essa peça não pode andar agora.', dica: 'Dica', voltar: 'Voltar', nova: 'Nova', nobi: 'Com Nobi', dois: 'Em família', venceu: 'Xeque-mate! Você venceu!', perdeu: 'Xeque-mate. O Nobi venceu. Vamos de novo?', ganhouB: 'Xeque-mate! As brancas venceram!', ganhouP: 'Xeque-mate! As pretas venceram!', empate: 'Deu empate! Boa partida!', boa: 'Boa partida!' },
    en: { comecar: 'You play white. Checkmate the king!', familia: 'A game for two. White starts!', sua: 'Your turn!', pensa: 'Nobi is thinking...', brancas: "White's turn", pretas: "Black's turn", xeque: 'Check! Protect your king!', parada: "That piece can't move now.", dica: 'Hint', voltar: 'Undo', nova: 'New', nobi: 'With Nobi', dois: 'Family', venceu: 'Checkmate! You won!', perdeu: 'Checkmate. Nobi won. Play again?', ganhouB: 'Checkmate! White won!', ganhouP: 'Checkmate! Black won!', empate: "It's a draw! Good game!", boa: 'Good game!' },
    es: { comecar: 'Juegas con las blancas. ¡Da jaque mate al rey!', familia: 'Juego para dos. ¡Empiezan las blancas!', sua: '¡Tu turno!', pensa: 'Nobi está pensando...', brancas: 'Turno de las blancas', pretas: 'Turno de las negras', xeque: '¡Jaque! ¡Protege al rey!', parada: 'Esa pieza no puede moverse ahora.', dica: 'Pista', voltar: 'Volver', nova: 'Nueva', nobi: 'Con Nobi', dois: 'En familia', venceu: '¡Jaque mate! ¡Ganaste!', perdeu: 'Jaque mate. Ganó Nobi. ¿Otra vez?', ganhouB: '¡Jaque mate! ¡Ganaron las blancas!', ganhouP: '¡Jaque mate! ¡Ganaron las negras!', empate: '¡Empate! ¡Buena partida!', boa: '¡Buena partida!' }
  };
  let contraNobi = true;
  // nos primeiros níveis o Nobi se distrai às vezes: dá para ganhar
  function lanceDoNobi(est, nivel) {
    if (Math.random() < [0.45, 0.15, 0][nivel]) return escolher(Motor.jogadasXadrez(est));
    return Motor.jogadaXadrez(est, nivel === 2 ? 2 : 1);
  }

  if (Id && Motor) K.registrar('xadrez_partida', () => abrirTela('♟️ Partida', (root, ctx) => {
    let partida = 0;
    function montar() {
      const minha = ++partida, t = Id.noIdioma(TX_PARTIDA);
      const nivel = Math.max(0, Math.min(2, faseDe('Xadrez Partida', 0)));
      let est = Motor.deFen(Motor.FEN_INICIAL), sel = -1, ultimo = [], parado = false, semNovidade = 0;
      const historia = [];
      root.className = 'kg-root kx-root kj-root';
      root.innerHTML = `
        <div class="kg-top">
          ${contraNobi ? `<div class="kg-fase" aria-label="Fase ${nivel + 1}"><span>🏅</span><b>${nivel + 1}</b></div>` : ''}
          <span class="kj-vez" aria-live="polite" data-no-i18n></span>
          <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
        </div>
        <div class="kx-area"></div>
        <div class="kx-partida-botoes" data-no-i18n>
          <button type="button" class="kj-btn kx-dica"><span>💡</span>${t.dica}</button>
          <button type="button" class="kj-btn kx-voltar"><span>↩️</span>${t.voltar}</button>
          <button type="button" class="kj-btn kx-nova"><span>🔄</span>${t.nova}</button>
          <button type="button" class="kj-btn kx-modo8"><span>${contraNobi ? '🤖' : '👨‍👩‍👧'}</span>${contraNobi ? t.nobi : t.dois}</button>
        </div>`;
      const vez = root.querySelector('.kj-vez');
      const regra = contraNobi ? t.comecar : t.familia;
      const legais = () => Motor.jogadasXadrez(est);
      const desenhar8 = tabuleiro8(root.querySelector('.kx-area'), i => {
        if (parado) return;
        const r = tocar8(sel, i, legais());
        if (r.pedido) {
          historia.push({ est, ultimo, semNovidade });
          aplicar(r.pedido.find(m => m.promo === 'q') || r.pedido[0]);
          return;
        }
        sel = r.sel;
        if (sel >= 0) tom(600, 50);
        else if (est.b[i] && Motor.corDe(est.b[i]) === est.vez) Id.falarPronto(t.parada);
        desenhar();
      });
      const desenhar = (marca = ultimo) => desenhar8(est, { sel, lances: sel >= 0 ? legais() : [], marca });
      const mostraVez = () => {
        vez.textContent = contraNobi ? (est.vez === 'w' ? t.sua : t.pensa) : est.vez === 'w' ? t.brancas : t.pretas;
      };
      function aplicar(m) {
        const comeu = !!est.b[m.para] || !!m.passante;
        semNovidade = comeu || est.b[m.de].toLowerCase() === 'p' ? 0 : semNovidade + 1;
        est = Motor.mover(est, m);
        ultimo = [m.de, m.para];
        sel = -1;
        tom(comeu ? 880 : 520, 90);
        const lances = legais();
        const fim = semNovidade >= 100 ? 'empate' : Motor.fimXadrez(est, lances);
        mostraVez();
        desenhar();
        if (fim) { acabar(fim); return; }
        if (contraNobi && est.vez === 'b') {
          parado = true;
          ctx.depois(600, () => { if (minha === partida) { parado = false; aplicar(lanceDoNobi(est, nivel)); } });
        } else if (Motor.emXeque(est)) Id.falarPronto(t.xeque);
      }
      function acabar(fim) {
        parado = true;
        const venceu = fim === 'mate' ? (est.vez === 'w' ? 'b' : 'w') : '';
        const ganhou = contraNobi && venceu === 'w';
        if (ganhou) { confete(); salvarFase('Xadrez Partida', Math.min(2, nivel + 1)); }
        ctx.depois(1800, () => {
          if (minha !== partida) return;
          root.className = 'kg-root';
          K.u.mostrarFim(root, {
            jogo: 'Xadrez', estrelas: ganhou || (!contraNobi && venceu) ? 5 : venceu ? 2 : 3,
            trofeu: ganhou || (!contraNobi && venceu) ? '🏆' : '🤝',
            titulo: ganhou || (!contraNobi && venceu) ? undefined : t.boa,
            fala: !venceu ? t.empate : !contraNobi ? (venceu === 'w' ? t.ganhouB : t.ganhouP) : ganhou ? t.venceu : t.perdeu,
            jaTraduzido: true,
            aoRepetir: () => montar()
          });
        });
      }
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); Id.falarPronto(regra); });
      root.querySelector('.kx-dica').addEventListener('click', () => {
        if (parado) return;
        const m = Motor.jogadaXadrez(est, 2);
        tom(880, 90);
        sel = -1;
        desenhar([m.de, m.para]);
      });
      root.querySelector('.kx-voltar').addEventListener('click', () => {
        if (parado || !historia.length) return;
        ({ est, ultimo, semNovidade } = historia.pop());
        sel = -1;
        tom(440, 90);
        mostraVez();
        desenhar();
      });
      root.querySelector('.kx-nova').addEventListener('click', () => { tom(523, 70); montar(); });
      root.querySelector('.kx-modo8').addEventListener('click', () => { contraNobi = !contraNobi; tom(600, 70); montar(); });
      mostraVez();
      desenhar();
      Id.falarPronto(regra);
    }
    montar();
  }));

  const TX_MATE = {
    pt: { regra: 'Xeque-mate em um lance! Você joga com as brancas.', certo: 'Xeque-mate! Muito bem!', quase: 'Ainda não é mate. Pense: o que o rei preto pode fazer?', xeque: 'É xeque, mas as pretas ainda escapam.' },
    en: { regra: 'Checkmate in one move! You play white.', certo: 'Checkmate! Well done!', quase: 'Not mate yet. Think: what can the black king do?', xeque: "That's check, but black can still escape." },
    es: { regra: '¡Jaque mate en una jugada! Juegas con las blancas.', certo: '¡Jaque mate! ¡Muy bien!', quase: 'Todavía no es mate. Piensa: ¿qué puede hacer el rey negro?', xeque: 'Es jaque, pero las negras todavía escapan.' }
  };
  let filaMates = [];
  if (Id && Motor) K.registrar('xadrez_mate', Id.rodadas({
    titulo: '🎯 Xeque-mate', nomeJogo: 'Xeque-mate', fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_MATE);
      if (!j.rodada) filaMates = embaralhar(Motor.MATES_EM_1[j.nivel]);
      let fen = filaMates[j.rodada % filaMates.length];
      if (Math.random() < 0.5) fen = Motor.espelharFEN(fen);
      let est = Motor.deFen(fen), sel = -1, erros = 0;
      const mates = Motor.matesEm1(est), lances = Motor.jogadasXadrez(est);
      const igual = (a, b) => a.de === b.de && a.para === b.para && a.promo === b.promo;
      const ajuda = () => (erros >= 2 ? [mates[0].de] : []); // depois de dois erros, mostra a peça
      j.palco.classList.add('kj-polegar');
      j.palco.dataset.alvo = `${mates[0].de}-${mates[0].para}`;
      j.palco.innerHTML = `${Id.enunciado(t.regra)}<div class="kx-area"></div>`;
      const desenhar = tabuleiro8(j.palco.querySelector('.kx-area'), (i, botao) => {
        if (j.travado()) return;
        const r = tocar8(sel, i, lances);
        if (r.pedido) {
          const mate = r.pedido.find(m => mates.some(x => igual(x, m)));
          sel = -1;
          if (mate) {
            est = Motor.mover(est, mate);
            desenhar(est, { marca: [mate.de, mate.para] });
            j.acertou(t.certo, { pronto: true, espera: 2400 });
            return;
          }
          erros++;
          desenhar(est, { marca: ajuda() });
          j.errou(botao, Motor.emXeque(Motor.mover(est, r.pedido[0])) ? t.xeque : t.quase, true);
          return;
        }
        sel = r.sel;
        if (sel >= 0) tom(600, 50);
        desenhar(est, { sel, lances, marca: ajuda() });
      });
      desenhar(est);
      j.dizer(t.regra, true);
    }
  }));

  // ======================================================================
  // ♟️ Cantinho do Xadrez: escolhe um dos 4 jogos
  // ======================================================================
  const JOGOS_X = [
    { id: 'xadrez_pecas', nome: 'Peças', e: '👑', cor: '#f59e0b', fala: 'Conhecer as peças' },
    { id: 'xadrez_quiz',  nome: 'Qual é?', e: '🔍', cor: '#3b82f6', fala: 'Qual é a peça' },
    { id: 'xadrez_andar', nome: 'Andar', e: '⭐', cor: '#22c55e', fala: 'Andar até as estrelas' },
    { id: 'xadrez_pegar', nome: 'Pegar', e: '🍎', cor: '#ef4444', fala: 'Pegar as peças' }
  ];
  const JOGOS_X9 = [ // 9 anos ou mais: aparecem primeiro
    { id: 'xadrez_partida', nome: 'Partida', e: '♟️', cor: '#7c3aed' },
    { id: 'xadrez_mate', nome: 'Xeque-mate', e: '🎯', cor: '#0ea5e9' }
  ];
  K.registrar('xadrez', () => {
    const maior = !!Id && Id.faixa() === '9-12' && K.existe('xadrez_mate');
    const lista = maior ? JOGOS_X9.concat(JOGOS_X) : JOGOS_X;
    // Tela simples, sem timers: ao voltar de um jogo ela é desenhada de novo
    chamar('pushModalScreen', '♞ Xadrez', (body) => {
      body.innerHTML = '';
      const root = document.createElement('div');
      root.className = 'kg-root kx-root';
      root.innerHTML = `<div class="kx-hub${maior ? ' kx-hub6' : ''}">${lista.map(j => `
        <button type="button" class="kx-hub-btn" data-id="${j.id}" style="--c:${j.cor}" aria-label="${j.nome}">
          <span class="kx-hub-e">${j.e}</span><span class="kx-hub-n">${j.nome}</span>
        </button>`).join('')}</div>`;
      body.appendChild(root);
      root.querySelectorAll('.kx-hub-btn').forEach(b => b.addEventListener('click', () => {
        const j = lista.find(x => x.id === b.dataset.id);
        tom(760, 60); K.abrir(j.id);
      }));
      falar('Vamos brincar de xadrez! Escolha uma brincadeira!');
    }, true);
  });
})();

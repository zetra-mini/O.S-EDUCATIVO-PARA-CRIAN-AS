/*
 * Regras puras dos jogos por idade: sem tela, sem voz. Ficam à parte para poderem ser testadas sozinhas
 * (tests/test_motores_jogos.py roda este arquivo no Node).
 */
(function (global) {
  'use strict';

  const inteiro = (n, rng) => Math.floor((rng || Math.random)() * n);
  const mistura = (lista, rng) => {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = inteiro(i + 1, rng); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };

  // ======================================================================
  // Caça-palavras: direcoes [[dr, dc]]; devolve { grade, posicoes: [{palavra, r0, c0, r1, c1}] }
  // ======================================================================
  function caca(palavras, tam, direcoes, rng) {
    const ordem = palavras.slice().sort((a, b) => b.length - a.length);
    for (let tentativa = 0; tentativa < 200; tentativa++) {
      const g = Array.from({ length: tam }, () => Array(tam).fill(''));
      const posicoes = [];
      const coube = ordem.every(p => {
        const opcoes = [];
        direcoes.forEach(([dr, dc]) => {
          for (let r = 0; r < tam; r++) for (let c = 0; c < tam; c++) {
            const r1 = r + dr * (p.length - 1), c1 = c + dc * (p.length - 1);
            if (r1 < 0 || r1 >= tam || c1 < 0 || c1 >= tam) continue;
            let bate = true;
            for (let k = 0; k < p.length; k++) { const x = g[r + dr * k][c + dc * k]; if (x && x !== p[k]) { bate = false; break; } }
            if (bate) opcoes.push([r, c, dr, dc]);
          }
        });
        if (!opcoes.length) return false;
        const [r, c, dr, dc] = opcoes[inteiro(opcoes.length, rng)];
        for (let k = 0; k < p.length; k++) g[r + dr * k][c + dc * k] = p[k];
        posicoes.push({ palavra: p, r0: r, c0: c, r1: r + dr * (p.length - 1), c1: c + dc * (p.length - 1) });
        return true;
      });
      if (!coube) continue;
      const SOBRA = 'ABCDEFGHILMNOPRSTUV';
      for (let r = 0; r < tam; r++) for (let c = 0; c < tam; c++) if (!g[r][c]) g[r][c] = SOBRA[inteiro(SOBRA.length, rng)];
      return { grade: g, posicoes };
    }
    return null;
  }

  // A palavra lida de uma casa até outra (em linha reta); '' se não for reta
  function lerReta(grade, r0, c0, r1, c1) {
    const dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0);
    const n = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
    if ((r1 - r0 && c1 - c0) && Math.abs(r1 - r0) !== Math.abs(c1 - c0)) return '';
    let s = '';
    for (let k = 0; k <= n; k++) s += grade[r0 + dr * k][c0 + dc * k];
    return s;
  }

  // ======================================================================
  // Figuras de quadradinhos (Gira e Encaixa)
  // ======================================================================
  const normalForma = casas => {
    const mr = Math.min(...casas.map(c => c[0])), mc = Math.min(...casas.map(c => c[1]));
    return casas.map(([r, c]) => [r - mr, c - mc]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };
  const girar = casas => normalForma(casas.map(([r, c]) => [c, -r]));
  const espelhar = casas => normalForma(casas.map(([r, c]) => [r, -c]));
  const chaveForma = casas => normalForma(casas).join(';');
  const rotacoes = casas => { let x = normalForma(casas); return [0, 1, 2, 3].map(() => { const r = x; x = girar(x); return r; }); };
  // "tem lado": virada no espelho não é a mesma figura girada
  const quiral = casas => !rotacoes(casas).some(r => chaveForma(r) === chaveForma(espelhar(casas)));
  const FORMAS = {
    L4: [[0, 0], [1, 0], [2, 0], [2, 1]], S4: [[0, 1], [0, 2], [1, 0], [1, 1]], L3: [[0, 0], [1, 0], [1, 1]],
    T4: [[0, 0], [0, 1], [0, 2], [1, 1]], I3: [[0, 0], [1, 0], [2, 0]], Q4: [[0, 0], [0, 1], [1, 0], [1, 1]], I4: [[0, 0], [1, 0], [2, 0], [3, 0]],
    F5: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]], L5: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]],
    N5: [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]], P5: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
    Y5: [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]]
  };

  // ======================================================================
  // Tangram: peças do quadrado 8 x 8 e figuras montadas com elas
  // ======================================================================
  const R2 = Math.SQRT2;
  const PECAS_TANGRAM = {
    G: [[0, 0], [8, 0], [4, 4]], M: [[4, 4], [4, 0], [0, 4]], P: [[4, 0], [4, 4], [2, 2]],
    Q: [[0, 2], [2, 0], [4, 2], [2, 4]], L: [[0, 2], [4, 2], [6, 0], [2, 0]]
  };
  const FIGURAS_TANGRAM = {
    casa: { nome: 'casa', pecas: [['G', [[0, 4], [8, 4], [4, 0]]], ['M', [[2, 4], [6, 4], [2, 8]]], ['P', [[6, 4], [6, 8], [4, 6]]], ['P', [[4, 6], [6, 8], [2, 8]]]] },
    barco: { nome: 'barco', pecas: [['G', [[4, 0], [4, 8], [0, 4]]], ['G', [[0, 8], [8, 8], [4, 12]]], ['P', [[4, 0], [6, 2], [4, 4]]]] },
    arvore: { nome: 'árvore', pecas: [['P', [[4, 0], [2, 2], [6, 2]]], ['G', [[4, 2], [0, 6], [8, 6]]], ['Q', [[4 - R2, 6], [4 + R2, 6], [4 + R2, 6 + 2 * R2], [4 - R2, 6 + 2 * R2]]]] },
    peixe: { nome: 'peixe', pecas: [['G', [[0, 4], [4, 0], [4, 8]]], ['G', [[4, 0], [8, 4], [4, 8]]], ['P', [[8, 4], [10, 2], [10, 6]]]] },
    foguete: { nome: 'foguete', pecas: [
      ['M', [[2 * R2, 0], [0, 2 * R2], [4 * R2, 2 * R2]]],
      ['G', [[0, 2 * R2], [0, 6 * R2], [4 * R2, 6 * R2]]], ['G', [[0, 2 * R2], [4 * R2, 2 * R2], [4 * R2, 6 * R2]]],
      ['P', [[0, 4 * R2], [0, 6 * R2], [-2 * R2, 6 * R2]]], ['P', [[4 * R2, 4 * R2], [4 * R2, 6 * R2], [6 * R2, 6 * R2]]]] },
    quadrado: { nome: 'quadrado', pecas: [['G', [[0, 0], [8, 0], [4, 4]]], ['G', [[0, 0], [4, 4], [0, 8]]], ['M', [[8, 8], [8, 4], [4, 8]]],
      ['Q', [[4, 4], [6, 2], [8, 4], [6, 6]]], ['P', [[8, 0], [8, 4], [6, 2]]], ['P', [[4, 4], [6, 6], [2, 6]]], ['L', [[0, 8], [4, 8], [6, 6], [2, 6]]]] }
  };
  // gira em passos de 45 graus
  const girarPontos = (pts, passos) => {
    const a = (passos % 8) * Math.PI / 4, co = Math.cos(a), se = Math.sin(a);
    return pts.map(([x, y]) => [x * co - y * se, x * se + y * co]);
  };
  const encostar = pts => {
    const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1]));
    return pts.map(([x, y]) => [x - mx, y - my]);
  };
  // mesma peça no mesmo jeito (só o lugar pode mudar)
  function mesmaPosicao(a, b) {
    if (a.length !== b.length) return false;
    const A = encostar(a), B = encostar(b);
    return A.every(p => B.some(q => Math.abs(p[0] - q[0]) < 0.05 && Math.abs(p[1] - q[1]) < 0.05));
  }
  const areaPoligono = pts => Math.abs(pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0)) / 2;
  function dentro([px, py], pts) {
    let d = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) d = !d;
    }
    return d;
  }

  // ======================================================================
  // Jogo da velha
  // ======================================================================
  const LINHAS_VELHA = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function venceuVelha(b) {
    for (const [a, c, d] of LINHAS_VELHA) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
    return b.every(Boolean) ? 'empate' : '';
  }
  function notaVelha(b, vez, eu, outro, prof) {
    const v = venceuVelha(b);
    if (v) return v === eu ? 10 - prof : v === outro ? prof - 10 : 0;
    const notas = b.map((x, i) => {
      if (x) return null;
      const n = b.slice(); n[i] = vez;
      return notaVelha(n, vez === eu ? outro : eu, eu, outro, prof + 1);
    }).filter(n => n !== null);
    return vez === eu ? Math.max(...notas) : Math.min(...notas);
  }
  // forca: 0..1, chance de pensar direito; ganhar ou não deixar perder ele sempre vê
  function jogadaVelha(b, eu, outro, forca, rng) {
    const livres = b.map((x, i) => (x ? -1 : i)).filter(i => i >= 0);
    const fecha = quem => livres.find(i => { const n = b.slice(); n[i] = quem; return venceuVelha(n) === quem; });
    const ganha = fecha(eu);
    if (ganha !== undefined) return ganha;
    const tapa = fecha(outro);
    if (tapa !== undefined && (rng || Math.random)() < Math.max(forca, 0.6)) return tapa;
    if ((rng || Math.random)() > forca) return livres[inteiro(livres.length, rng)];
    let melhor = -Infinity, escolhas = [];
    livres.forEach(i => {
      const n = b.slice(); n[i] = eu;
      const nota = notaVelha(n, outro, eu, outro, 1);
      if (nota > melhor) { melhor = nota; escolhas = [i]; } else if (nota === melhor) escolhas.push(i);
    });
    return escolhas[inteiro(escolhas.length, rng)];
  }

  // ======================================================================
  // Quatro em linha (6 linhas x 7 colunas; linha 0 é a de cima)
  // ======================================================================
  const L4 = 6, C4 = 7;
  const tabuleiro4 = () => Array.from({ length: L4 }, () => Array(C4).fill(''));
  function soltar4(g, c, quem) {
    for (let r = L4 - 1; r >= 0; r--) if (!g[r][c]) { const n = g.map(l => l.slice()); n[r][c] = quem; return { g: n, r }; }
    return null;
  }
  const JANELAS4 = (() => {
    const out = [];
    for (let r = 0; r < L4; r++) for (let c = 0; c < C4; c++)
      [[0, 1], [1, 0], [1, 1], [1, -1]].forEach(([dr, dc]) => {
        const casas = [0, 1, 2, 3].map(k => [r + dr * k, c + dc * k]);
        if (casas.every(([y, x]) => y >= 0 && y < L4 && x >= 0 && x < C4)) out.push(casas);
      });
    return out;
  })();
  const linhaDe4 = (g, quem) => JANELAS4.find(j => j.every(([r, c]) => g[r][c] === quem)) || null;
  const cheio4 = g => g[0].every(Boolean);
  function nota4(g, eu, outro) {
    let s = 0;
    for (const j of JANELAS4) {
      let m = 0, o = 0;
      j.forEach(([r, c]) => { if (g[r][c] === eu) m++; else if (g[r][c] === outro) o++; });
      if (!o) s += m === 3 ? 6 : m === 2 ? 2 : 0;
      if (!m) s -= o === 3 ? 7 : o === 2 ? 2 : 0;
    }
    for (let r = 0; r < L4; r++) if (g[r][3] === eu) s += 3;
    return s;
  }
  const ORDEM4 = [3, 2, 4, 1, 5, 0, 6];
  function negamax4(g, eu, outro, prof, alfa, beta) {
    if (linhaDe4(g, outro)) return -1000 - prof;
    if (!prof || cheio4(g)) return nota4(g, eu, outro);
    let melhor = -Infinity;
    for (const c of ORDEM4) {
      const s = soltar4(g, c, eu);
      if (!s) continue;
      const n = -negamax4(s.g, outro, eu, prof - 1, -beta, -alfa);
      if (n > melhor) melhor = n;
      if (n > alfa) alfa = n;
      if (alfa >= beta) break;
    }
    return melhor;
  }
  function jogada4(g, eu, outro, prof, rng) {
    const livres = ORDEM4.filter(c => !g[0][c]);
    const fecha = quem => livres.find(c => linhaDe4(soltar4(g, c, quem).g, quem));
    const ganha = fecha(eu);
    if (ganha !== undefined) return ganha;
    const tapa = fecha(outro);
    if (tapa !== undefined) return tapa;
    let melhor = -Infinity, escolhas = [];
    livres.forEach(c => {
      const n = -negamax4(soltar4(g, c, eu).g, outro, eu, prof - 1, -Infinity, Infinity);
      if (n > melhor) { melhor = n; escolhas = [c]; } else if (n === melhor) escolhas.push(c);
    });
    return escolhas[inteiro(escolhas.length, rng)];
  }

  // ======================================================================
  // Damas (regras brasileiras): 'v' sobe, 'a' desce; maiúscula é dama
  // ======================================================================
  function damasInicial() {
    const b = Array.from({ length: 8 }, () => Array(8).fill(''));
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) b[r][c] = r < 3 ? 'a' : r > 4 ? 'v' : '';
    return b;
  }
  const lado = p => (p ? p.toLowerCase() : '');
  const noTab = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  // todas as sequências de captura da peça em (r, c); as capturadas só saem no fim do lance
  function capturas(b, r, c) {
    const peca = b[r][c], meu = lado(peca), dama = peca === peca.toUpperCase();
    const out = [];
    (function andar(y, x, caminho, comidas) {
      let achou = false;
      const livre = (i, j) => noTab(i, j) && (!b[i][j] || (i === r && j === c));
      const comida = (i, j) => comidas.some(([a, d]) => a === i && d === j);
      DIAG.forEach(([dr, dc]) => {
        let i = y + dr, j = x + dc;
        if (dama) while (livre(i, j)) { i += dr; j += dc; }
        if (!noTab(i, j) || !b[i][j] || lado(b[i][j]) === meu || comida(i, j) || (i === r && j === c)) return;
        let a = i + dr, d = j + dc;
        while (livre(a, d)) {
          achou = true;
          andar(a, d, caminho.concat([[a, d]]), comidas.concat([[i, j]]));
          if (!dama) break;
          a += dr; d += dc;
        }
      });
      if (!achou && comidas.length) out.push({ de: [r, c], para: [y, x], caminho, comidas });
    })(r, c, [], []);
    return out;
  }
  function andadas(b, r, c) {
    const peca = b[r][c], dama = peca === peca.toUpperCase(), sobe = lado(peca) === 'v' ? -1 : 1;
    const out = [];
    DIAG.forEach(([dr, dc]) => {
      if (!dama && dr !== sobe) return;
      let i = r + dr, j = c + dc;
      while (noTab(i, j) && !b[i][j]) {
        out.push({ de: [r, c], para: [i, j], caminho: [[i, j]], comidas: [] });
        if (!dama) break;
        i += dr; j += dc;
      }
    });
    return out;
  }
  function jogadasDamas(b, quem) {
    let com = [], sem = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (lado(b[r][c]) !== quem) continue;
      com = com.concat(capturas(b, r, c));
      if (!com.length) sem = sem.concat(andadas(b, r, c));
    }
    if (!com.length) return sem;
    const mais = Math.max(...com.map(m => m.comidas.length)); // lei da maioria
    return com.filter(m => m.comidas.length === mais);
  }
  function moverDamas(b, m) {
    const n = b.map(l => l.slice());
    let p = n[m.de[0]][m.de[1]];
    n[m.de[0]][m.de[1]] = '';
    m.comidas.forEach(([r, c]) => { n[r][c] = ''; });
    const [r, c] = m.para;
    if ((p === 'v' && r === 0) || (p === 'a' && r === 7)) p = p.toUpperCase();
    n[r][c] = p;
    return n;
  }
  function notaDamas(b, quem) {
    let s = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      const v = p === p.toUpperCase() ? 3.2 : 1 + (lado(p) === 'v' ? 7 - r : r) * 0.05;
      s += lado(p) === quem ? v : -v;
    }
    return s;
  }
  function negamaxDamas(b, quem, prof, alfa, beta) {
    const jog = jogadasDamas(b, quem);
    if (!jog.length) return -100 - prof;
    if (prof <= 0 && !jog[0].comidas.length) return notaDamas(b, quem); // não para no meio de uma troca
    const outro = quem === 'v' ? 'a' : 'v';
    let melhor = -Infinity;
    for (const m of jog) {
      const n = -negamaxDamas(moverDamas(b, m), outro, prof - 1, -beta, -alfa);
      if (n > melhor) melhor = n;
      if (n > alfa) alfa = n;
      if (alfa >= beta) break;
    }
    return melhor;
  }
  function jogadaDamas(b, quem, prof, rng) {
    const jog = jogadasDamas(b, quem);
    const outro = quem === 'v' ? 'a' : 'v';
    let melhor = -Infinity, escolhas = [];
    jog.forEach(m => {
      const n = -negamaxDamas(moverDamas(b, m), outro, prof - 1, -Infinity, Infinity);
      if (n > melhor + 0.01) { melhor = n; escolhas = [m]; } else if (n > melhor - 0.01) escolhas.push(m);
    });
    return escolhas[inteiro(escolhas.length, rng)] || null;
  }

  // ======================================================================
  // Sudoku 4x4 (blocos 2x2), 6x6 (2x3) e 9x9 (3x3), sempre com uma resposta só
  // ======================================================================
  const BLOCOS_SUDOKU = { 4: [2, 2], 6: [2, 3], 9: [3, 3] };
  function candidatos(g, n, r, c) {
    const [bh, bw] = BLOCOS_SUDOKU[n], usado = new Set();
    for (let k = 0; k < n; k++) { usado.add(g[r][k]); usado.add(g[k][c]); }
    const r0 = r - (r % bh), c0 = c - (c % bw);
    for (let i = r0; i < r0 + bh; i++) for (let j = c0; j < c0 + bw; j++) usado.add(g[i][j]);
    return Array.from({ length: n }, (_, k) => k + 1).filter(v => !usado.has(v));
  }
  // conta as respostas até "limite" (preenchendo a casa com menos opções primeiro)
  function contarSudoku(g, n, limite, rng) {
    let alvo = null, menor = null;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (g[r][c]) continue;
      const op = candidatos(g, n, r, c);
      if (!menor || op.length < menor.length) { menor = op; alvo = [r, c]; }
    }
    if (!alvo) return 1;
    let total = 0;
    for (const v of (rng ? mistura(menor, rng) : menor)) {
      g[alvo[0]][alvo[1]] = v;
      total += contarSudoku(g, n, limite - total, rng);
      if (total >= limite) { if (!rng) g[alvo[0]][alvo[1]] = 0; return total; }
      g[alvo[0]][alvo[1]] = 0;
    }
    return total;
  }
  function sudoku(n, vazios, rng) {
    const sorteio = rng || Math.random;
    const cheia = Array.from({ length: n }, () => Array(n).fill(0));
    contarSudoku(cheia, n, 1, sorteio); // com sorteio, a primeira resposta fica preenchida
    const grade = cheia.map(l => l.slice());
    let tirados = 0;
    for (const k of mistura(Array.from({ length: n * n }, (_, i) => i), sorteio)) {
      if (tirados >= vazios) break;
      const r = Math.floor(k / n), c = k % n, v = grade[r][c];
      grade[r][c] = 0;
      if (contarSudoku(grade.map(l => l.slice()), n, 2) === 1) tirados++;
      else grade[r][c] = v;
    }
    return { grade, resposta: cheia };
  }

  // ======================================================================
  // Figura escondida (nonograma): os números de cada linha e coluna
  // ======================================================================
  function pistas(linha) {
    const out = [];
    let n = 0;
    linha.forEach(v => { if (v) n++; else if (n) { out.push(n); n = 0; } });
    if (n) out.push(n);
    return out.length ? out : [0];
  }
  const coluna = (g, c) => g.map(l => l[c]);

  // ======================================================================
  // Cruzadinha: encaixa as palavras cruzando letras iguais
  // ======================================================================
  function cruzadinha(itens, maximo, rng) {
    let melhor = null;
    for (let tentativa = 0; tentativa < 40; tentativa++) {
      const fila = mistura(itens, rng);
      const casas = new Map(); // 'r,c' -> { letra, h, v }
      const postas = [];
      const chave = (r, c) => r + ',' + c;
      const letra = (r, c) => { const x = casas.get(chave(r, c)); return x ? x.letra : ''; };
      const cabe = (w, r, c, h) => {
        const dr = h ? 0 : 1, dc = h ? 1 : 0;
        if (letra(r - dr, c - dc) || letra(r + dr * w.length, c + dc * w.length)) return 0;
        let cruzes = 0;
        for (let k = 0; k < w.length; k++) {
          const y = r + dr * k, x = c + dc * k, atual = casas.get(chave(y, x));
          if (atual) {
            if (atual.letra !== w[k] || (h ? atual.h : atual.v)) return 0;
            cruzes++;
          } else if (letra(y - dc, x - dr) || letra(y + dc, x + dr)) return 0;
        }
        return cruzes;
      };
      const por = (item, r, c, h) => {
        for (let k = 0; k < item.palavra.length; k++) {
          const id = chave(r + (h ? 0 : k), c + (h ? k : 0));
          const x = casas.get(id) || { letra: item.palavra[k], h: false, v: false };
          if (h) x.h = true; else x.v = true;
          casas.set(id, x);
        }
        postas.push({ palavra: item.palavra, dica: item.dica, r, c, h });
      };
      por(fila[0], 0, 0, true);
      for (const item of fila.slice(1)) {
        if (postas.length >= maximo) break;
        const opcoes = [];
        casas.forEach((x, id) => {
          const [y, z] = id.split(',').map(Number);
          [...item.palavra].forEach((l, k) => {
            if (l !== x.letra) return;
            const h = !x.h;
            const r = h ? y : y - k, c = h ? z - k : z;
            const n = cabe(item.palavra, r, c, h);
            if (n) opcoes.push({ r, c, h });
          });
        });
        if (opcoes.length) { const o = opcoes[inteiro(opcoes.length, rng)]; por(item, o.r, o.c, o.h); }
      }
      const r0 = Math.min(...postas.map(p => p.r)), c0 = Math.min(...postas.map(p => p.c));
      const palavras = postas.map(p => Object.assign({}, p, { r: p.r - r0, c: p.c - c0 }));
      const linhas = Math.max(...palavras.map(p => p.r + (p.h ? 1 : p.palavra.length)));
      const colunas = Math.max(...palavras.map(p => p.c + (p.h ? p.palavra.length : 1)));
      const nota = palavras.length * 100 - linhas - colunas - Math.max(0, colunas - 9) * 50;
      if (!melhor || nota > melhor.nota) melhor = { nota, palavras, linhas, colunas };
      if (palavras.length >= maximo && colunas <= 9) break;
    }
    return melhor;
  }

  // ======================================================================
  // Xadrez: tabuleiro de 64 casas (0 = a8). Maiúsculas são as brancas.
  // ======================================================================
  const FEN_INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
  function deFen(fen) {
    const [linhas, vez, roque, ep] = fen.split(' ');
    const b = [];
    linhas.split('/').forEach(l => [...l].forEach(ch => { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(''); else b.push(ch); }));
    return { b, vez: vez || 'w', roque: roque && roque !== '-' ? roque : '', ep: ep && ep !== '-' ? casaDe(ep) : -1 };
  }
  const casaDe = s => (8 - +s[1]) * 8 + 'abcdefgh'.indexOf(s[0]);
  const nomeCasa = i => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
  const corDe = p => (p ? (p === p.toUpperCase() ? 'w' : 'b') : '');
  const CAVALO = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const RETAS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const VIZINHAS = DIAG.concat(RETAS);
  // a casa i é atacada pela cor "por"?
  function atacada(b, i, por) {
    const r = Math.floor(i / 8), c = i % 8;
    const eh = (y, x, tipos) => noTab(y, x) && b[y * 8 + x] && corDe(b[y * 8 + x]) === por && tipos.includes(b[y * 8 + x].toLowerCase());
    const peao = por === 'w' ? 1 : -1;
    if (eh(r + peao, c - 1, 'p') || eh(r + peao, c + 1, 'p')) return true;
    if (CAVALO.some(([dr, dc]) => eh(r + dr, c + dc, 'n'))) return true;
    if (VIZINHAS.some(([dr, dc]) => eh(r + dr, c + dc, 'k'))) return true;
    const desliza = (dirs, tipos) => dirs.some(([dr, dc]) => {
      let y = r + dr, x = c + dc;
      while (noTab(y, x) && !b[y * 8 + x]) { y += dr; x += dc; }
      return eh(y, x, tipos);
    });
    return desliza(DIAG, 'bq') || desliza(RETAS, 'rq');
  }
  const rei = (b, cor) => b.indexOf(cor === 'w' ? 'K' : 'k');
  const emXeque = (est, cor) => atacada(est.b, rei(est.b, cor || est.vez), (cor || est.vez) === 'w' ? 'b' : 'w');
  function pseudo(est) {
    const { b, vez } = est, out = [];
    const add = (de, para, extra) => out.push(Object.assign({ de, para }, extra));
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (corDe(p) !== vez) continue;
      const r = Math.floor(i / 8), c = i % 8, t = p.toLowerCase();
      if (t === 'p') {
        const d = vez === 'w' ? -1 : 1, inicio = vez === 'w' ? 6 : 1, fim = vez === 'w' ? 0 : 7;
        const peao = (para, extra) => {
          if (Math.floor(para / 8) === fim) ['q', 'r', 'b', 'n'].forEach(x => add(i, para, Object.assign({ promo: x }, extra)));
          else add(i, para, extra);
        };
        if (noTab(r + d, c) && !b[(r + d) * 8 + c]) {
          peao((r + d) * 8 + c);
          if (r === inicio && !b[(r + 2 * d) * 8 + c]) add(i, (r + 2 * d) * 8 + c, { duplo: true });
        }
        [-1, 1].forEach(dc => {
          if (!noTab(r + d, c + dc)) return;
          const j = (r + d) * 8 + c + dc;
          if (b[j] && corDe(b[j]) !== vez) peao(j);
          else if (j === est.ep) add(i, j, { passante: true });
        });
      } else if (t === 'n' || t === 'k') {
        (t === 'n' ? CAVALO : VIZINHAS).forEach(([dr, dc]) => {
          if (noTab(r + dr, c + dc) && corDe(b[(r + dr) * 8 + c + dc]) !== vez) add(i, (r + dr) * 8 + c + dc);
        });
        if (t === 'k') {
          const base = vez === 'w' ? 56 : 0, outro = vez === 'w' ? 'b' : 'w';
          const [curto, longo] = vez === 'w' ? ['K', 'Q'] : ['k', 'q'];
          if (i === base + 4 && !atacada(b, i, outro)) {
            if (est.roque.includes(curto) && !b[base + 5] && !b[base + 6] && b[base + 7].toLowerCase() === 'r'
              && !atacada(b, base + 5, outro)) add(i, base + 6, { roque: 'curto' });
            if (est.roque.includes(longo) && !b[base + 3] && !b[base + 2] && !b[base + 1] && b[base].toLowerCase() === 'r'
              && !atacada(b, base + 3, outro)) add(i, base + 2, { roque: 'longo' });
          }
        }
      } else {
        (t === 'b' ? DIAG : t === 'r' ? RETAS : VIZINHAS).forEach(([dr, dc]) => {
          let y = r + dr, x = c + dc;
          while (noTab(y, x)) {
            const j = y * 8 + x;
            if (corDe(b[j]) === vez) break;
            add(i, j);
            if (b[j]) break;
            y += dr; x += dc;
          }
        });
      }
    }
    return out;
  }
  function mover(est, m) {
    const b = est.b.slice(), p = b[m.de];
    b[m.para] = m.promo ? (est.vez === 'w' ? m.promo.toUpperCase() : m.promo) : p;
    b[m.de] = '';
    if (m.passante) b[m.para + (est.vez === 'w' ? 8 : -8)] = '';
    if (m.roque) {
      const base = est.vez === 'w' ? 56 : 0;
      const [de, para] = m.roque === 'curto' ? [base + 7, base + 5] : [base, base + 3];
      b[para] = b[de]; b[de] = '';
    }
    let roque = est.roque;
    const tira = s => { roque = roque.split('').filter(x => !s.includes(x)).join(''); };
    if (p === 'K') tira('KQ'); if (p === 'k') tira('kq');
    [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']].forEach(([casa, lado2]) => { if (m.de === casa || m.para === casa) tira(lado2); });
    return { b, vez: est.vez === 'w' ? 'b' : 'w', roque, ep: m.duplo ? (m.de + m.para) / 2 : -1 };
  }
  // só valem os lances que não deixam o próprio rei atacado
  const jogadasXadrez = est => pseudo(est).filter(m => { const n = mover(est, m); return !atacada(n.b, rei(n.b, est.vez), n.vez); });
  function perft(est, prof) {
    if (!prof) return 1;
    const j = jogadasXadrez(est);
    if (prof === 1) return j.length;
    return j.reduce((s, m) => s + perft(mover(est, m), prof - 1), 0);
  }
  // '' segue, 'mate' (quem joga perdeu) ou 'empate'
  function fimXadrez(est, jogadas) {
    const j = jogadas || jogadasXadrez(est);
    if (!j.length) return emXeque(est) ? 'mate' : 'empate';
    const resto = est.b.filter(p => p && p.toLowerCase() !== 'k');
    if (!resto.length || (resto.length === 1 && 'bn'.includes(resto[0].toLowerCase()))) return 'empate';
    return '';
  }
  const VALOR = { p: 100, n: 310, b: 320, r: 500, q: 900, k: 0 };
  function notaXadrez(est) {
    let s = 0;
    est.b.forEach((p, i) => {
      if (!p) return;
      const t = p.toLowerCase(), r = Math.floor(i / 8), c = i % 8;
      const centro = (3.5 - Math.abs(3.5 - r)) + (3.5 - Math.abs(3.5 - c));
      let v = VALOR[t] + (t === 'n' || t === 'b' ? centro * 6 : t === 'p' ? (corDe(p) === 'w' ? 6 - r : r - 1) * 6 + (c > 1 && c < 6 ? centro * 3 : 0) : 0);
      if (t === 'k') v = (corDe(p) === 'w' ? r : 7 - r) * 4; // rei protegido atrás
      s += corDe(p) === est.vez ? v : -v;
    });
    return s;
  }
  const peso = p => VALOR[(p || '').toLowerCase()] || 0;
  const ordenar = (est, jog) => jog.sort((a, b) => peso(est.b[b.para]) - peso(est.b[a.para])); // capturas primeiro
  // no fim do galho, segue só as capturas (não para no meio de uma troca)
  function quieto(est, alfa, beta, prof) {
    const parado = notaXadrez(est);
    if (parado >= beta) return parado;
    if (parado > alfa) alfa = parado;
    if (!prof) return alfa;
    for (const m of ordenar(est, jogadasXadrez(est).filter(x => est.b[x.para] || x.passante))) {
      const n = -quieto(mover(est, m), -beta, -alfa, prof - 1);
      if (n >= beta) return n;
      if (n > alfa) alfa = n;
    }
    return alfa;
  }
  function negamaxXadrez(est, prof, alfa, beta) {
    const jog = jogadasXadrez(est);
    if (!jog.length) return emXeque(est) ? -100000 - prof : 0;
    if (prof <= 0) return quieto(est, alfa, beta, 2);
    let melhor = -Infinity;
    for (const m of ordenar(est, jog)) {
      const n = -negamaxXadrez(mover(est, m), prof - 1, -beta, -alfa);
      if (n > melhor) melhor = n;
      if (n > alfa) alfa = n;
      if (alfa >= beta) break;
    }
    return melhor;
  }
  function jogadaXadrez(est, prof, rng) {
    let melhor = -Infinity, escolhas = [];
    jogadasXadrez(est).forEach(m => {
      const n = -negamaxXadrez(mover(est, m), prof - 1, -Infinity, Infinity);
      if (n > melhor + 5) { melhor = n; escolhas = [m]; } else if (n >= melhor - 5) { escolhas.push(m); if (n > melhor) melhor = n; }
    });
    return escolhas[inteiro(escolhas.length, rng)] || null;
  }
  const matesEm1 = est => jogadasXadrez(est).filter(m => { const n = mover(est, m); return emXeque(n) && !jogadasXadrez(n).length; });

  // ======================================================================
  // Robô programável: mapa de texto ('#' parede, '>' '<' '^' 'v' o robô, '*' a estrela)
  // Blocos: { c: 'A' anda, 'E' vira à esquerda, 'D' vira à direita, 'S' se tem parede vira à direita senão anda, n }
  // ======================================================================
  const RUMOS = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // cima, direita, baixo, esquerda
  function lerMapa(linhas) {
    let robo = null, estrela = null;
    linhas.forEach((l, r) => [...l].forEach((ch, c) => {
      if ('^>v<'.includes(ch)) robo = { r, c, d: '^>v<'.indexOf(ch) };
      if (ch === '*') estrela = { r, c };
    }));
    return { linhas, robo, estrela, altura: linhas.length, largura: linhas[0].length };
  }
  // devolve os passos (para animar) e o que aconteceu: 'chegou', 'bateu' ou 'parou'
  function rodarRobo(mapa, blocos, repetir) {
    let { r, c, d } = mapa.robo;
    const passos = [{ r, c, d, bloco: -1 }];
    const livre = (y, x) => y >= 0 && y < mapa.altura && x >= 0 && x < mapa.largura && mapa.linhas[y][x] !== '#';
    const voltas = repetir ? 30 : 1;
    for (let v = 0; v < voltas; v++) {
      for (let i = 0; i < blocos.length; i++) {
        for (let k = 0; k < (blocos[i].n || 1); k++) {
          let cmd = blocos[i].c;
          const frente = () => [r + RUMOS[d][0], c + RUMOS[d][1]];
          if (cmd === 'S') cmd = livre(...frente()) ? 'A' : 'D';
          if (cmd === 'E') d = (d + 3) % 4;
          else if (cmd === 'D') d = (d + 1) % 4;
          else {
            const [y, x] = frente();
            if (!livre(y, x)) return { passos, fim: 'bateu' };
            r = y; c = x;
          }
          passos.push({ r, c, d, bloco: i });
          if (mapa.estrela && r === mapa.estrela.r && c === mapa.estrela.c) return { passos, fim: 'chegou' };
        }
      }
    }
    return { passos, fim: 'parou' };
  }

  // Mapas do jogo Programar, por fase, cada um com uma solução (o teste confere que ela chega na estrela)
  const MAPAS_ROBO = [
    [ // fase 1: os blocos em ordem, uma vez só
      { mapa: ['....*', '.....', '.....', '.....', '>....'], sol: 'A4 E A4' },
      { mapa: ['>....', '###..', '.....', '.....', '...*.'], sol: 'A3 D A4' },
      { mapa: ['..*..', '.###.', '.....', '.....', '..^..'], sol: 'A2 E A2 D A2 D A2' },
      { mapa: ['*....', '####.', '.....', '.####', '....<'], sol: 'A4 D A2 D A4 E A2 E A4' }
    ],
    [ // fase 2: repetir
      { mapa: ['###.*', '##..#', '#..##', '..###', '^####'], sol: 'A D A E' },
      { mapa: ['>.####', '#..###', '##..##', '###..#', '####..', '#####*'], sol: 'A D A E' },
      { mapa: ['>....', '####.', '.....', '.####', '....*'], sol: 'A4 D A2 D A4 E A2 E' }
    ],
    [ // fase 3: "se tiver parede, vira"
      { mapa: ['>....', '####.', '..*#.', '.###.', '.....'], sol: 'S' },
      { mapa: ['.....', '.###.', '.###.', '.###.', '^#*..'], sol: 'S' },
      { mapa: ['>.....', '#####.', '....#.', '..*.#.', '.####.', '......'], sol: 'S' }
    ]
  ];
  // 'A4 D' -> [{ c: 'A', n: 4 }, { c: 'D', n: 1 }]
  const lerPrograma = texto => texto.split(' ').filter(Boolean).map(b => ({ c: b[0], n: Number(b.slice(1)) || 1 }));

  // Figura Escondida: por fase (4x4, 5x5 e 5x5 mais difíceis). nome em [pt, en, es]; "g" com '#' pintado
  const FIGURAS_NONO = [
    [
      { nome: ['uma moldura', 'a frame', 'un marco'], g: ['####', '#..#', '#..#', '####'] },
      { nome: ['uma escada', 'stairs', 'una escalera'], g: ['#...', '##..', '###.', '####'] },
      { nome: ['um coração', 'a heart', 'un corazón'], g: ['#..#', '####', '####', '.##.'] },
      { nome: ['a letra T', 'the letter T', 'la letra T'], g: ['####', '.##.', '.##.', '.##.'] }
    ],
    [
      { nome: ['um coração', 'a heart', 'un corazón'], g: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
      { nome: ['um sinal de mais', 'a plus sign', 'un signo más'], g: ['..#..', '..#..', '#####', '..#..', '..#..'] },
      { nome: ['uma árvore', 'a tree', 'un árbol'], g: ['..#..', '.###.', '#####', '..#..', '..#..'] },
      { nome: ['uma casa', 'a house', 'una casa'], g: ['..#..', '.###.', '#####', '##.##', '##.##'] }
    ],
    [
      { nome: ['um barco', 'a boat', 'un barco'], g: ['..#..', '..#..', '..##.', '#####', '.###.'] },
      { nome: ['um cogumelo', 'a mushroom', 'un hongo'], g: ['.###.', '#####', '#####', '..#..', '.###.'] },
      { nome: ['um peixe', 'a fish', 'un pez'], g: ['..##.', '#.###', '#####', '#.###', '..##.'] },
      { nome: ['uma carinha feliz', 'a happy face', 'una carita feliz'], g: ['.#.#.', '.#.#.', '.....', '#...#', '.###.'] }
    ]
  ];

  // ======================================================================
  // Quadrado mágico 3x3: linhas, colunas e diagonais com a mesma soma. Cada espaço vazio sai de uma linha que já
  // tem os outros dois, então há uma resposta só e dá para achar sem chutar.
  // ======================================================================
  const LINHAS_MAGICAS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function completaPorLinhas(grade, soma) {
    const g = grade.slice();
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const l of LINHAS_MAGICAS) {
        const vazias = l.filter(i => !g[i]);
        if (vazias.length === 1) { g[vazias[0]] = soma - l.reduce((s, i) => s + g[i], 0); mudou = true; }
      }
    }
    return g;
  }
  // nivel 0: números de 1 a 9; 1: números maiores; 2: sem dizer a soma
  function quadradoMagico(nivel, rng) {
    const niv = Math.max(0, Math.min(2, Number(nivel) || 0));
    let q = [2, 7, 6, 9, 5, 1, 4, 3, 8];
    for (let k = inteiro(4, rng); k > 0; k--) q = [q[6], q[3], q[0], q[7], q[4], q[1], q[8], q[5], q[2]]; // gira
    if (inteiro(2, rng)) q = [q[2], q[1], q[0], q[5], q[4], q[3], q[8], q[7], q[6]]; // espelha
    const vezes = niv ? 1 + inteiro(niv + 1, rng) : 1, mais = niv ? 1 + inteiro(5 * niv, rng) : 0;
    const resposta = q.map(v => v * vezes + mais);
    const soma = resposta[0] + resposta[1] + resposta[2], mostraSoma = niv < 2;
    let grade = null;
    for (let tent = 0; tent < 400; tent++) {
      const vazias = mistura([0, 1, 2, 3, 4, 5, 6, 7, 8], rng).slice(0, 3 + niv);
      const cand = resposta.map((v, i) => (vazias.includes(i) ? 0 : v));
      // sem a soma, precisa de uma linha inteira para descobrir
      if (!mostraSoma && !LINHAS_MAGICAS.some(l => l.every(i => cand[i]))) continue;
      if (completaPorLinhas(cand, soma).every(Boolean)) { grade = cand; break; }
    }
    if (!grade) grade = resposta.map((v, i) => ([3, 5, 7].includes(i) ? 0 : v));
    const faltam = resposta.filter((v, i) => !grade[i]);
    const outros = [];
    for (let v = Math.max(1, Math.min(...resposta) - 2); v <= Math.max(...resposta) + 2; v++) if (!resposta.includes(v)) outros.push(v);
    return { grade, resposta, soma, mostraSoma, fichas: mistura(faltam.concat(mistura(outros, rng).slice(0, 2)), rng) };
  }

  // ======================================================================
  // Enigma de lógica: cada pessoa tem uma coisa diferente de cada tipo. solucao[tipo][pessoa] = coisa.
  // Pistas: 'tem' / 'nao' (a pessoa p e a coisa i do tipo c); 'junto' / 'longe' (quem tem i1 tem, ou não, i2).
  // Só sai enigma com uma resposta e sem pista sobrando.
  // ======================================================================
  const permutacoes = n => (n === 1 ? [[0]] : permutacoes(n - 1).reduce((todas, p) => {
    for (let i = 0; i <= p.length; i++) todas.push(p.slice(0, i).concat(n - 1, p.slice(i)));
    return todas;
  }, []));
  function valePista(x, sol) {
    if (x.t === 'tem') return sol[x.c][x.p] === x.i;
    if (x.t === 'nao') return sol[x.c][x.p] !== x.i;
    const tem = sol[x.c2][sol[x.c1].indexOf(x.i1)] === x.i2;
    return x.t === 'junto' ? tem : !tem;
  }
  function respostasDoEnigma(pistasDadas, n, tipos) {
    let todas = [[]];
    const P = permutacoes(n);
    for (let c = 0; c < tipos; c++) todas = todas.reduce((novas, s) => novas.concat(P.map(p => s.concat([p]))), []);
    return todas.filter(s => pistasDadas.every(x => valePista(x, s)));
  }
  function enigma(n, tipos, rng) {
    const indices = Array.from({ length: n }, (_, i) => i);
    const solucao = Array.from({ length: tipos }, () => mistura(indices, rng));
    const candidatas = [];
    for (let c = 0; c < tipos; c++) indices.forEach(p => indices.forEach(i => candidatas.push({ t: solucao[c][p] === i ? 'tem' : 'nao', p, c, i })));
    for (let c1 = 0; c1 < tipos; c1++) for (let c2 = 0; c2 < tipos; c2++) if (c1 !== c2) {
      indices.forEach(i1 => indices.forEach(i2 => candidatas.push({ t: solucao[c2][solucao[c1].indexOf(i1)] === i2 ? 'junto' : 'longe', c1, i1, c2, i2 })));
    }
    // no máximo uma pista que já entrega a resposta
    const diretas = mistura(candidatas.filter(x => x.t === 'tem'), rng).slice(0, 1);
    const pool = candidatas.filter(x => x.t !== 'tem').concat(diretas);
    let pistasFinais = [], restam = respostasDoEnigma([], n, tipos).length;
    while (restam > 1) {
      // entre algumas pistas sorteadas fica a que mais elimina: menos coisa para ler
      let melhor = null, menos = restam, vistas = 0;
      for (const x of mistura(pool, rng)) {
        const q = respostasDoEnigma(pistasFinais.concat(x), n, tipos).length;
        if (q < menos) { melhor = x; menos = q; }
        if (q < restam && ++vistas === 16) break;
      }
      if (!melhor) break;
      pistasFinais.push(melhor);
      restam = menos;
    }
    for (let k = pistasFinais.length - 1; k >= 0; k--) {
      const sem = pistasFinais.slice(0, k).concat(pistasFinais.slice(k + 1));
      if (respostasDoEnigma(sem, n, tipos).length === 1) pistasFinais = sem;
    }
    return { solucao, pistas: pistasFinais };
  }

  // ======================================================================
  // Xeque-mate em 1 (brancas jogam), do mais simples ao mais cheio de peças
  // ======================================================================
  const MATES_EM_1 = [
    ['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -', '7k/8/5K2/8/8/8/8/6Q1 w - -', '6k1/R7/1R6/8/8/8/8/6K1 w - -',
      '7k/8/6K1/8/8/8/8/5R2 w - -', '3k4/8/3K4/8/8/8/8/7R w - -', 'k7/8/1K6/8/8/8/8/2Q5 w - -'],
    ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq -', '6rk/6pp/7N/8/8/8/8/6K1 w - -',
      '7k/R7/5N2/8/8/8/8/6K1 w - -', '5rk1/5ppp/8/8/8/3B3Q/8/6K1 w - -', '2kr4/3p4/8/8/5B2/8/8/4KB2 w - -',
      '7k/5P2/6K1/8/8/8/8/8 w - -'],
    ['1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k -', 'r2q1bnr/ppp1kB1p/2np2p1/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ -',
      'rnbqkbnr/ppppp2p/5p2/6p1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq -', '8/4Nppk/8/4R3/8/8/8/6K1 w - -',
      'r4rk1/ppp2ppp/8/8/8/6Q1/PB3PPP/6K1 w - -', '2r3k1/5ppp/8/8/8/8/2Q2PPP/2R3K1 w - -']
  ];
  // o mesmo problema visto no espelho (sem roque, que não tem espelho)
  function espelharFEN(fen) {
    const [linhas, vez] = fen.split(' ');
    return `${linhas.split('/').map(l => [...l].reverse().join('')).join('/')} ${vez} - -`;
  }

  const KidMotores = {
    MAPAS_ROBO, lerPrograma, FIGURAS_NONO,
    inteiro, mistura, caca, lerReta,
    FORMAS, normalForma, girar, espelhar, chaveForma, rotacoes, quiral,
    PECAS_TANGRAM, FIGURAS_TANGRAM, girarPontos, encostar, mesmaPosicao, areaPoligono, dentro,
    LINHAS_VELHA, venceuVelha, jogadaVelha,
    tabuleiro4, soltar4, linhaDe4, cheio4, jogada4,
    damasInicial, jogadasDamas, moverDamas, jogadaDamas,
    sudoku, contarSudoku, candidatos, BLOCOS_SUDOKU,
    pistas, coluna, cruzadinha,
    FEN_INICIAL, deFen, casaDe, nomeCasa, corDe, jogadasXadrez, mover, perft, emXeque, fimXadrez, jogadaXadrez, matesEm1,
    lerMapa, rodarRobo,
    quadradoMagico, completaPorLinhas, enigma, respostasDoEnigma, valePista, MATES_EM_1, espelharFEN
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = KidMotores;
  else global.KidMotores = KidMotores;
})(typeof window !== 'undefined' ? window : this);

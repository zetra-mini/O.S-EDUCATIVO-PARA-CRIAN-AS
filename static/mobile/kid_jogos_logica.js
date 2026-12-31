/**
 * JOGOS DE LÓGICA E LINGUAGEM (originais do Nobi)
 * Raciocínio: Quadrado Mágico, Balança, Siga as Setas, Qual Não É da Turma?
 * Linguagem:  Detetive (pistas), Palavras em Inglês (corpo, roupas, brinquedos, família, ações, natureza)
 * Todos usam o motor de quiz do kid_games.js (fases, estrelas, voz e moedas).
 */
(function () {
  'use strict';
  if (!window.KidGames || !window.KidGames.motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, embaralhar, sortear, escolher, chamar } = M;
  const cel = (conteudo, extra) => `<span class="klg-cel${extra ? ' ' + extra : ''}">${conteudo}</span>`;
  const emo = e => `<span class="kg-emoji">${e}</span>`;

  // ======================================================================
  // 🔳 QUADRADO MÁGICO: 3x3 com uma peça faltando (descobrir a regra)
  // ======================================================================
  const CONJUNTOS = [
    ['🔴', '🟡', '🔵'], ['🟥', '🟨', '🟦'], ['❤️', '💛', '💙'],
    ['🍎', '🍌', '🍇'], ['🐶', '🐱', '🐰'], ['🌞', '🌙', '⭐']
  ];
  function montarMatriz(nivel) {
    const [a, b, c] = sortear(CONJUNTOS, 3);
    const linhas = [a, b, c];
    const grade = [];
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        let item;
        if (nivel === 0) item = linhas[r][0];                         // cada linha igual
        else if (nivel === 1) item = linhas[r][col];                   // a linha segue a mesma ordem
        else item = linhas[r][(col + r) % 3];                          // a ordem anda uma casa por linha
        grade.push(item);
      }
    }
    return grade;
  }
  const matrizFiguras = () => abrirQuiz({
    titulo: '🔳 Quadrado Mágico', nomeJogo: 'Quadrado Mágico', fases: 3,
    rodada: (i, nivel) => {
      const g = montarMatriz(nivel);
      const certa = g[8];
      const todos = Array.from(new Set(g));
      const ops = embaralhar([certa, ...sortear(todos.filter(x => x !== certa), nivel === 0 ? 2 : 3)]);
      return {
        fala: i === 0 ? 'Olhe as linhas! Qual figura falta no cantinho?' : 'Qual figura falta?',
        elogio: escolher(['Isso! Você descobriu o segredo!', 'Muito bem, detetive das figuras!', 'Acertou!']),
        prompt: `<div class="klg-grade">${g.map((x, k) => k === 8 ? cel('❓', 'klg-falta') : cel(x)).join('')}</div>`,
        certa, cols: ops.length === 4 ? 4 : 3,
        opcoes: ops.map(x => ({ id: x, nome: 'Figura', html: emo(x) }))
      };
    }
  });
  K.registrar('matriz', () => { if (!(window.KidIdade && window.KidIdade.maior('quadrado_magico'))) matrizFiguras(); });

  // ======================================================================
  // ⚖️ BALANÇA: mais pesado, para que lado desce, quantos equilibram
  // ======================================================================
  const PESOS = [
    ['🐘', 'elefante', 9], ['🐭', 'ratinho', 1], ['🚗', 'carro', 8], ['🍃', 'folha', 0], ['🐄', 'vaca', 7],
    ['🍎', 'maçã', 2], ['🏠', 'casa', 10], ['🎈', 'balão', 0], ['🐱', 'gatinho', 3], ['🛵', 'motinho', 5]
  ];
  const balanca = (esq, dir, lado) => `
    <div class="klg-balanca klg-desce-${lado || 'meio'}">
      <div class="klg-prato">${esq}</div><div class="klg-base">⚖️</div><div class="klg-prato">${dir}</div>
    </div>`;
  K.registrar('balanca', () => abrirQuiz({
    titulo: '⚖️ Balança', nomeJogo: 'Balança', fases: 3,
    rodada: (i, nivel) => {
      if (nivel === 0) {
        let [x, y] = sortear(PESOS, 2);
        while (x[2] === y[2]) [x, y] = sortear(PESOS, 2);
        const pesado = x[2] > y[2] ? x : y;
        return {
          fala: `Quem é mais pesado: ${x[1]} ou ${y[1]}?`, elogio: `Isso! ${pesado[1]} é mais pesado!`,
          prompt: balanca(emo(x[0]), emo(y[0])), certa: pesado[0], cols: 2,
          opcoes: [x, y].map(o => ({ id: o[0], nome: o[1], html: emo(o[0]) }))
        };
      }
      if (nivel === 1) {
        const a = 1 + Math.floor(Math.random() * 4);
        let b = 1 + Math.floor(Math.random() * 4);
        while (b === a) b = 1 + Math.floor(Math.random() * 4);
        const lado = a > b ? 'esq' : 'dir';
        return {
          fala: 'Todas as maçãs pesam igual. Para que lado a balança vai descer?',
          elogio: 'Isso! Desce do lado que tem mais!',
          prompt: balanca(emo('🍎'.repeat(a)), emo('🍎'.repeat(b))), certa: lado, cols: 2,
          opcoes: [{ id: 'esq', nome: 'Esquerda', html: emo('⬅️') }, { id: 'dir', nome: 'Direita', html: emo('➡️') }]
        };
      }
      const n = 2 + Math.floor(Math.random() * 4);
      const ops = embaralhar([n, ...sortear([1, 2, 3, 4, 5, 6].filter(v => v !== n), 2)]);
      return {
        fala: `Quantas maçãs eu coloco do outro lado para a balança ficar retinha?`,
        elogio: `Isso! ${n} e ${n}: ficou igualzinho!`,
        prompt: balanca(emo('🍎'.repeat(n)), emo('❓')), certa: String(n), cols: 3,
        opcoes: ops.map(v => ({ id: String(v), nome: String(v), classe: 'kg-num', html: `<span class="kg-digit">${v}</span>` }))
      };
    }
  }));

  // ======================================================================
  // 🧭 SIGA AS SETAS: o robô anda pelas setas. Onde ele chega?
  // ======================================================================
  const COISAS_GRADE = ['🍎', '⭐', '🎈', '🍪', '🧸', '🌸', '⚽', '🍌', '🐟'];
  const SETAS = { d: ['➡️', 0, 1], e: ['⬅️', 0, -1], b: ['⬇️', 1, 0], c: ['⬆️', -1, 0] };
  function caminho(passos) {
    for (let tent = 0; tent < 200; tent++) {
      let r = Math.floor(Math.random() * 3), c = Math.floor(Math.random() * 3);
      const ini = [r, c], seq = [];
      let ok = true;
      for (let k = 0; k < passos; k++) {
        const opc = Object.keys(SETAS).filter(s => {
          const [, dr, dc] = SETAS[s];
          return r + dr >= 0 && r + dr < 3 && c + dc >= 0 && c + dc < 3;
        });
        if (!opc.length) { ok = false; break; }
        const s = escolher(opc);
        seq.push(s); r += SETAS[s][1]; c += SETAS[s][2];
      }
      if (ok && (r !== ini[0] || c !== ini[1])) return { ini, fim: [r, c], seq };
    }
    return { ini: [0, 0], fim: [0, 1], seq: ['d'] };
  }
  K.registrar('setas', () => abrirQuiz({
    titulo: '🧭 Siga as Setas', nomeJogo: 'Siga as Setas', fases: 3,
    rodada: (i, nivel) => {
      const { ini, fim, seq } = caminho(nivel + 1 + (i % 2));
      const coisas = embaralhar(COISAS_GRADE.slice());
      const grade = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        grade.push(r === ini[0] && c === ini[1] ? cel('🤖', 'klg-robo') : cel(coisas[r * 3 + c]));
      }
      const certa = coisas[fim[0] * 3 + fim[1]];
      const outras = coisas.filter((x, k) => x !== certa && k !== ini[0] * 3 + ini[1]);
      const ops = embaralhar([certa, ...sortear(outras, 2)]);
      return {
        fala: i === 0 ? 'O robô anda seguindo as setas. Onde ele vai chegar?' : 'Siga as setas! Onde o robô chega?',
        elogio: escolher(['Isso! Você programou o caminho!', 'Muito bem! O robô chegou!', 'Acertou o caminho!']),
        prompt: `<div class="klg-col"><div class="klg-setas">${seq.map(s => SETAS[s][0]).join(' ')}</div><div class="klg-grade klg-grade-p">${grade.join('')}</div></div>`,
        certa, cols: 3,
        opcoes: ops.map(x => ({ id: x, nome: 'Figura', html: emo(x) }))
      };
    }
  }));

  // ======================================================================
  // 🗂️ QUAL NÃO É DA TURMA? (classificar por categoria)
  // ======================================================================
  const TURMAS = {
    frutas: ['🍎', '🍌', '🍇', '🍓', '🍐', '🍊'], veiculos: ['🚗', '🚌', '🚲', '✈️', '🚂', '🚁'],
    bichos: ['🐶', '🐱', '🐰', '🐻', '🐯', '🐮'], roupas: ['👕', '👖', '🧦', '👗', '🧢', '👟'],
    voam: ['🐦', '🦋', '🐝', '🦅', '🦉', '🐞'], nadam: ['🐟', '🐬', '🐙', '🦈', '🐳', '🦀'],
    doces: ['🍰', '🍪', '🍫', '🍭', '🍩', '🧁'], legumes: ['🥕', '🥦', '🌽', '🥒', '🍅', '🥔']
  };
  const FACEIS = [['frutas', 'veiculos'], ['bichos', 'roupas'], ['doces', 'veiculos'], ['frutas', 'roupas']];
  const DIFICEIS = [['voam', 'nadam'], ['frutas', 'legumes'], ['doces', 'frutas'], ['bichos', 'nadam']];
  K.registrar('turma', () => abrirQuiz({
    titulo: '🗂️ Qual Não É da Turma?', nomeJogo: 'Qual Não É da Turma', fases: 2,
    rodada: (i, nivel) => {
      const [t1, t2] = escolher(nivel === 0 ? FACEIS : DIFICEIS);
      const [turma, intruso] = Math.random() < 0.5 ? [t1, t2] : [t2, t1];
      const iguais = sortear(TURMAS[turma], 3);
      const fora = escolher(TURMAS[intruso]);
      const ops = embaralhar([...iguais, fora]);
      return {
        fala: i === 0 ? 'Três são da mesma turma. Qual não é da turma?' : 'Qual não é da turma?',
        elogio: escolher(['Isso! Esse é de outra turma!', 'Muito bem! Você separou certinho!', 'Acertou!']),
        prompt: '<div class="kg-big-emoji">🗂️</div>', certa: fora, cols: 2,
        opcoes: ops.map(x => ({ id: x, nome: 'Figura', html: emo(x) }))
      };
    }
  }));

  // ======================================================================
  // 🕵️ DETETIVE: escute as pistas e descubra
  // ======================================================================
  const COISAS = [
    { e: '🐤', n: 'pintinho', t: ['bicho', 'amarelo', 'voa', 'pequeno'] },
    { e: '🐝', n: 'abelha', t: ['bicho', 'amarelo', 'voa', 'pequeno'] },
    { e: '🍌', n: 'banana', t: ['comida', 'amarelo', 'fruta'] },
    { e: '🌞', n: 'sol', t: ['céu', 'amarelo', 'quente'] },
    { e: '🐟', n: 'peixe', t: ['bicho', 'nada', 'pequeno'] },
    { e: '🐳', n: 'baleia', t: ['bicho', 'nada', 'grande', 'azul'] },
    { e: '🐘', n: 'elefante', t: ['bicho', 'grande', 'cinza'] },
    { e: '🐭', n: 'ratinho', t: ['bicho', 'pequeno', 'cinza'] },
    { e: '🍎', n: 'maçã', t: ['comida', 'vermelho', 'fruta'] },
    { e: '🍓', n: 'morango', t: ['comida', 'vermelho', 'fruta', 'pequeno'] },
    { e: '🚒', n: 'caminhão de bombeiro', t: ['veículo', 'vermelho', 'grande'] },
    { e: '✈️', n: 'avião', t: ['veículo', 'voa', 'grande'] },
    { e: '🚲', n: 'bicicleta', t: ['veículo', 'pequeno'] },
    { e: '🦋', n: 'borboleta', t: ['bicho', 'voa', 'pequeno', 'colorido'] },
    { e: '🐸', n: 'sapo', t: ['bicho', 'verde', 'pula', 'nada'] },
    { e: '🥦', n: 'brócolis', t: ['comida', 'verde'] },
    { e: '🌙', n: 'lua', t: ['céu', 'noite'] },
    { e: '⛄', n: 'boneco de neve', t: ['frio', 'branco'] },
    { e: '🐰', n: 'coelho', t: ['bicho', 'pula', 'branco', 'pequeno'] },
    { e: '🐦', n: 'passarinho', t: ['bicho', 'voa', 'pequeno', 'azul'] }
  ];
  const PISTA = {
    bicho: 'É um bicho', comida: 'É de comer', veículo: 'É um veículo', céu: 'Fica no céu', amarelo: 'é amarelo',
    vermelho: 'é vermelho', verde: 'é verde', azul: 'é azul', cinza: 'é cinza', branco: 'é branco', colorido: 'é colorido',
    voa: 'voa', nada: 'nada na água', pula: 'pula', pequeno: 'é pequeno', grande: 'é grande', fruta: 'é uma fruta',
    quente: 'é bem quente', noite: 'aparece de noite', frio: 'é geladinho'
  };
  function pistasPara(alvo, n) {
    // escolhe pistas até que só o alvo combine com todas (ou acabem as pistas)
    const tags = embaralhar(alvo.t.slice());
    const escolhidas = [];
    for (const t of tags) {
      escolhidas.push(t);
      const combinam = COISAS.filter(c => escolhidas.every(x => c.t.includes(x)));
      if (escolhidas.length >= n && combinam.length === 1) break;
      if (escolhidas.length >= n + 1) break;
    }
    return escolhidas;
  }
  const detetiveFiguras = () => abrirQuiz({
    titulo: '🕵️ Detetive', nomeJogo: 'Detetive', fases: 3,
    rodada: (i, nivel) => {
      let alvo, pistas, combinam;
      for (let k = 0; k < 40; k++) {
        alvo = escolher(COISAS);
        pistas = pistasPara(alvo, nivel + 1);
        combinam = COISAS.filter(c => pistas.every(x => c.t.includes(x)));
        if (combinam.length === 1) break;
      }
      const errados = COISAS.filter(c => c !== alvo && !pistas.every(x => c.t.includes(x)));
      // nas fases mais altas as opções erradas combinam com parte das pistas (fica mais difícil)
      const parecidos = errados.filter(c => pistas.some(x => c.t.includes(x)));
      const banco = nivel >= 1 && parecidos.length >= 3 ? parecidos : errados;
      const ops = embaralhar([alvo, ...sortear(banco, nivel === 0 ? 2 : 3)]);
      const frase = pistas.map((t, k) => (k === 0 ? PISTA[t].charAt(0).toUpperCase() + PISTA[t].slice(1) : PISTA[t])).join(', ');
      return {
        fala: `Detetive! ${frase}. O que é?`,
        elogio: `Isso! Você descobriu: ${alvo.n}!`,
        prompt: `<div class="klg-pistas">🕵️ ${pistas.map(t => `<span>${PISTA[t]}</span>`).join('')}</div>`,
        certa: alvo.e, cols: ops.length === 4 ? 2 : 3,
        opcoes: ops.map(c => ({ id: c.e, nome: c.n, html: emo(c.e) }))
      };
    }
  });
  K.registrar('detetive', () => { if (!(window.KidIdade && window.KidIdade.maior('enigma'))) detetiveFiguras(); });

  // ======================================================================
  // 🏡 ONDE MORA? Cada bicho com a sua casa
  // ======================================================================
  const CASAS = {
    mar: ['🌊', 'no mar'], arvore: ['🌳', 'na árvore'], fazenda: ['🏡', 'na fazenda'],
    gelo: ['❄️', 'no gelo'], deserto: ['🏜️', 'no deserto'], floresta: ['🌲', 'na floresta']
  };
  const MORADORES = [
    ['🐟', 'O peixe', 'mar'], ['🐙', 'O polvo', 'mar'], ['🐬', 'O golfinho', 'mar'], ['🦀', 'O caranguejo', 'mar'],
    ['🐒', 'O macaco', 'arvore'], ['🦉', 'A coruja', 'arvore'], ['🐿️', 'O esquilo', 'arvore'],
    ['🐄', 'A vaca', 'fazenda'], ['🐔', 'A galinha', 'fazenda'], ['🐷', 'O porquinho', 'fazenda'], ['🐴', 'O cavalo', 'fazenda'],
    ['🐧', 'O pinguim', 'gelo'], ['🐻‍❄️', 'O urso polar', 'gelo'],
    ['🐪', 'O camelo', 'deserto'], ['🦂', 'O escorpião', 'deserto'],
    ['🐻', 'O urso', 'floresta'], ['🦊', 'A raposa', 'floresta'], ['🦌', 'O veado', 'floresta']
  ].filter(m => !m[0].includes('\u200d')); // sem emoji composto (Android antigo)
  K.registrar('onde_mora', () => abrirQuiz({
    titulo: '🏡 Onde Mora?', nomeJogo: 'Onde Mora', fases: 2,
    rodada: (i, nivel) => {
      const [e, nome, casa] = escolher(MORADORES);
      const outras = sortear(Object.keys(CASAS).filter(c => c !== casa), nivel === 0 ? 1 : 2);
      const ops = embaralhar([casa, ...outras]);
      return {
        fala: `Onde mora ${nome.toLowerCase()}?`,
        elogio: `Isso! ${nome} mora ${CASAS[casa][1]}!`,
        prompt: `<div class="kg-big-emoji">${e}</div>`, certa: casa, cols: ops.length,
        opcoes: ops.map(c => ({ id: c, nome: CASAS[c][1], html: emo(CASAS[c][0]) }))
      };
    }
  }));
})();

/*
 * Nobi Kids — Mais jogos de 4 anos para o celular
 * ----------------------------------------------------
 * Versões simples dos jogos do HUD que eram carregados demais para o celular.
 * Mesmas regras de kid_games.js: nada para ler, uma tarefa por tela, figuras
 * grandes, Nobi fala, errar não tira nada e tudo termina com comemoração.
 * A versão completa de cada jogo continua no netbook (HUD de mesa).
 */
(function () {
  'use strict';
  if (!window.KidGames || !window.KidGames.motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, abrirTela, falar, tom, embaralhar, sortear, escolher, confete, chamar, paginar } = M;

  const opt = (id, nome, emoji, extra) => ({ id, nome, html: `<span class="kg-emoji">${emoji}</span><span class="kg-label">${nome}</span>`, ...(extra || {}) });
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const moedas = n => `${n} ${Number(n) === 1 ? 'moeda' : 'moedas'}`;
  // Quiz de 3 figuras a partir de um banco de perguntas, sem repetir na mesma partida
  function quizBanco(def) {
    let fila = [];
    abrirQuiz({
      titulo: def.titulo,
      nomeJogo: def.nomeJogo,
      rodadas: def.rodadas,
      fases: def.fases,
      rodada: (i, nivel) => {
        if (i === 0) {
          const banco = typeof def.banco === 'function' ? def.banco(nivel || 0) : def.banco;
          fila = def.emOrdem ? banco.slice() : embaralhar(banco);
        }
        return def.montar(fila[i % fila.length], i, nivel || 0);
      }
    });
  }

  // ======================================================================
  // 📚 LER
  // ======================================================================

  // 🌎 Inglês: ouve a palavra em inglês e toca na figura
  const INGLES = [
    { en: 'Dog', pt: 'cachorro', e: '🐶' }, { en: 'Cat', pt: 'gato', e: '🐱' },
    { en: 'Cow', pt: 'vaca', e: '🐮' }, { en: 'Duck', pt: 'pato', e: '🦆' },
    { en: 'Fish', pt: 'peixe', e: '🐟' }, { en: 'Bird', pt: 'passarinho', e: '🐦' },
    { en: 'Apple', pt: 'maçã', e: '🍎' }, { en: 'Banana', pt: 'banana', e: '🍌' },
    { en: 'Car', pt: 'carro', e: '🚗' }, { en: 'Ball', pt: 'bola', e: '⚽' },
    { en: 'Sun', pt: 'sol', e: '☀️' }, { en: 'Moon', pt: 'lua', e: '🌙' },
    { en: 'House', pt: 'casa', e: '🏠' }, { en: 'Book', pt: 'livro', e: '📖' }
  ];
  function falarIngles(palavra) {
    try {
      if ('speechSynthesis' in window && window.SpeechSynthesisUtterance && typeof window.speechSynthesis.getVoices === 'function') {
        const vozes = window.speechSynthesis.getVoices() || [];
        const temEn = vozes.some(v => /^en/i.test(v.lang || ''));
        if (temEn) {
          const u = new SpeechSynthesisUtterance(palavra);
          u.lang = 'en-US'; u.rate = 0.8;
          window.speechSynthesis.speak(u);
          return;
        }
      }
    } catch (e) {}
    falar(palavra);
  }
  K.falarIngles = falarIngles; // usado também por kid_jogos_logica.js (Palavras em Inglês)
  // Fases do inglês: bichos → comidas → cores → números → tudo (4 opções)
  const INGLES_FASES = [
    INGLES.filter(w => ['Dog', 'Cat', 'Cow', 'Duck', 'Fish', 'Bird'].includes(w.en)),
    [{ en: 'Apple', pt: 'maçã', e: '🍎' }, { en: 'Banana', pt: 'banana', e: '🍌' }, { en: 'Milk', pt: 'leite', e: '🥛' },
     { en: 'Bread', pt: 'pão', e: '🍞' }, { en: 'Egg', pt: 'ovo', e: '🥚' }, { en: 'Cake', pt: 'bolo', e: '🍰' }, { en: 'Water', pt: 'água', e: '💧' }],
    [{ en: 'Red', pt: 'vermelho', cor: '#ef4444' }, { en: 'Blue', pt: 'azul', cor: '#2563eb' }, { en: 'Green', pt: 'verde', cor: '#22c55e' },
     { en: 'Yellow', pt: 'amarelo', cor: '#facc15' }, { en: 'Pink', pt: 'rosa', cor: '#f472b6' }, { en: 'Black', pt: 'preto', cor: '#111827' }],
    [{ en: 'One', pt: 'um', n: 1 }, { en: 'Two', pt: 'dois', n: 2 }, { en: 'Three', pt: 'três', n: 3 }, { en: 'Four', pt: 'quatro', n: 4 }, { en: 'Five', pt: 'cinco', n: 5 }],
    INGLES.concat([{ en: 'Milk', pt: 'leite', e: '🥛' }, { en: 'Bread', pt: 'pão', e: '🍞' }, { en: 'Egg', pt: 'ovo', e: '🥚' }]),
    // fases novas: o corpo, as roupas, os brinquedos, a família, as ações e a natureza
    [{ en: 'Head', pt: 'cabeça', e: '🙆' }, { en: 'Hand', pt: 'mão', e: '✋' }, { en: 'Foot', pt: 'pé', e: '🦶' }, { en: 'Eye', pt: 'olho', e: '👁️' }, { en: 'Nose', pt: 'nariz', e: '👃' }, { en: 'Mouth', pt: 'boca', e: '👄' }, { en: 'Ear', pt: 'orelha', e: '👂' }],
    [{ en: 'Shirt', pt: 'camiseta', e: '👕' }, { en: 'Shoes', pt: 'sapatos', e: '👟' }, { en: 'Hat', pt: 'chapéu', e: '🎩' }, { en: 'Socks', pt: 'meias', e: '🧦' }, { en: 'Dress', pt: 'vestido', e: '👗' }, { en: 'Pants', pt: 'calça', e: '👖' }],
    [{ en: 'Ball', pt: 'bola', e: '⚽' }, { en: 'Teddy bear', pt: 'ursinho', e: '🧸' }, { en: 'Robot', pt: 'robô', e: '🤖' }, { en: 'Blocks', pt: 'blocos', e: '🧱' }, { en: 'Car', pt: 'carrinho', e: '🚗' }, { en: 'Train', pt: 'trem', e: '🚂' }],
    [{ en: 'Mom', pt: 'mamãe', e: '👩' }, { en: 'Dad', pt: 'papai', e: '👨' }, { en: 'Baby', pt: 'bebê', e: '👶' }, { en: 'Grandma', pt: 'vovó', e: '👵' }, { en: 'Grandpa', pt: 'vovô', e: '👴' }],
    [{ en: 'Run', pt: 'correr', e: '🏃' }, { en: 'Sleep', pt: 'dormir', e: '😴' }, { en: 'Eat', pt: 'comer', e: '🍽️' }, { en: 'Swim', pt: 'nadar', e: '🏊' }, { en: 'Dance', pt: 'dançar', e: '💃' }, { en: 'Read', pt: 'ler', e: '📖' }],
    [{ en: 'Tree', pt: 'árvore', e: '🌳' }, { en: 'Flower', pt: 'flor', e: '🌸' }, { en: 'Rain', pt: 'chuva', e: '🌧️' }, { en: 'Star', pt: 'estrela', e: '⭐' }, { en: 'Snow', pt: 'neve', e: '❄️' }, { en: 'Sea', pt: 'mar', e: '🌊' }]
  ];
  const figuraIngles = w => w.cor ? `<span class="kg-color" style="--c:${w.cor}"></span>`
    : w.n ? `<span class="kg-digit">${w.n}</span>` : `<span class="kg-emoji">${w.e}</span>`;
  K.registrar('ingles', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🌎 Inglês',
      nomeJogo: 'Inglês',
      fases: INGLES_FASES.length,
      rodada: (i, nivel) => {
        if (i === 0) usadas = [];
        const banco = INGLES_FASES[nivel] || INGLES;
        const certa = sortear(banco, 1, usadas)[0] || escolher(banco);
        usadas.push(certa);
        const ops = embaralhar([certa, ...sortear(banco, nivel === 4 ? 3 : 2, [certa])]);
        const intro = i === 0 ? ['Bichos em inglês!', 'Comidas em inglês!', 'Cores em inglês!', 'Números em inglês!', 'Tudo em inglês!',
          'O corpo em inglês!', 'As roupas em inglês!', 'Os brinquedos em inglês!', 'A família em inglês!', 'As ações em inglês!', 'A natureza em inglês!'][nivel] + ' Escute e toque na figura!' : 'Toque no';
        return {
          perguntar: () => chamar('speak', intro, { onEnd: () => falarIngles(certa.en) }),
          elogio: `Isso! ${certa.en} é ${certa.pt}!`,
          prompt: `<div class="kg-word"><span class="kg-speaker">🔊</span><span class="kg-word-text">${certa.en}</span></div>`,
          certa: certa.en,
          cols: ops.length === 4 ? 2 : 3,
          opcoes: ops.map(w => ({ id: w.en, nome: w.en, classe: w.n ? 'kg-num' : '', html: figuraIngles(w) })),
          aoAcertar: (root, dizer, agendar) => { falarIngles(certa.en); agendar(900, () => dizer(`Isso! ${certa.en} é ${certa.pt}!`)); return 2800; }
        };
      }
    });
  });

  // 🗣️ Falar Bem: Nobi fala separando as sílabas e a criança repete.
  // Fases: 2 sílabas → 3 sílabas → 4 sílabas → frases curtas → trava-línguas
  const FALA_FASES = [
    [{ p: 'Bola', s: ['bo', 'la'], e: '⚽' }, { p: 'Pato', s: ['pa', 'to'], e: '🦆' }, { p: 'Casa', s: ['ca', 'sa'], e: '🏠' },
     { p: 'Gato', s: ['ga', 'to'], e: '🐱' }, { p: 'Rato', s: ['ra', 'to'], e: '🐭' }, { p: 'Lua', s: ['lu', 'a'], e: '🌙' },
     { p: 'Sapo', s: ['sa', 'po'], e: '🐸' }, { p: 'Uva', s: ['u', 'va'], e: '🍇' }],
    [{ p: 'Cavalo', s: ['ca', 'va', 'lo'], e: '🐴' }, { p: 'Sapato', s: ['sa', 'pa', 'to'], e: '👟' },
     { p: 'Banana', s: ['ba', 'na', 'na'], e: '🍌' }, { p: 'Tomate', s: ['to', 'ma', 'te'], e: '🍅' },
     { p: 'Pipoca', s: ['pi', 'po', 'ca'], e: '🍿' }, { p: 'Macaco', s: ['ma', 'ca', 'co'], e: '🐒' },
     { p: 'Girafa', s: ['gi', 'ra', 'fa'], e: '🦒' }, { p: 'Foguete', s: ['fo', 'gue', 'te'], e: '🚀' }, { p: 'Cachorro', s: ['ca', 'chor', 'ro'], e: '🐶' }],
    [{ p: 'Pirulito', s: ['pi', 'ru', 'li', 'to'], e: '🍭' }, { p: 'Tartaruga', s: ['tar', 'ta', 'ru', 'ga'], e: '🐢' },
     { p: 'Borboleta', s: ['bor', 'bo', 'le', 'ta'], e: '🦋' }, { p: 'Abacaxi', s: ['a', 'ba', 'ca', 'xi'], e: '🍍' },
     { p: 'Dinossauro', s: ['di', 'nos', 'sau', 'ro'], e: '🦕' }, { p: 'Bicicleta', s: ['bi', 'ci', 'cle', 'ta'], e: '🚲' },
     { p: 'Elefante', s: ['e', 'le', 'fan', 'te'], e: '🐘' }, { p: 'Helicóptero', s: ['he', 'li', 'cóp', 'te', 'ro'], e: '🚁' }],
    [{ p: 'O gato pulou', s: ['O ga', 'to', 'pu', 'lou'], e: '🐱', frase: true }, { p: 'Eu gosto de banana', s: ['Eu gos', 'to de', 'ba', 'na', 'na'], e: '🍌', frase: true },
     { p: 'A lua brilha', s: ['A lu', 'a', 'bri', 'lha'], e: '🌙', frase: true }, { p: 'O sapo pula', s: ['O sa', 'po', 'pu', 'la'], e: '🐸', frase: true },
     { p: 'Eu amo a mamãe', s: ['Eu a', 'mo a', 'ma', 'mãe'], e: '❤️', frase: true }, { p: 'O carro é rápido', s: ['O car', 'ro é', 'rá', 'pi', 'do'], e: '🏎️', frase: true }],
    [{ p: 'O rato roeu a roupa do rei', s: ['O ra', 'to ro', 'eu a', 'rou', 'pa do', 'rei'], e: '🐭', frase: true },
     { p: 'Três pratos de trigo', s: ['Três', 'pra', 'tos de', 'tri', 'go'], e: '🍽️', frase: true },
     { p: 'O sapo não lava o pé', s: ['O sa', 'po não', 'la', 'va o', 'pé'], e: '🐸', frase: true },
     { p: 'A aranha arranha a rã', s: ['A a', 'ra', 'nha ar', 'ra', 'nha a', 'rã'], e: '🕷️', frase: true },
     { p: 'Bote a bota no bote', s: ['Bo', 'te a', 'bo', 'ta no', 'bo', 'te'], e: '👢', frase: true }]
  ];
  const PALAVRAS_FALA = FALA_FASES[1];
  K.registrar('falar_bem', () => quizBanco({
    titulo: '🗣️ Falar Bem',
    nomeJogo: 'Falar Bem',
    fases: FALA_FASES.length,
    banco: nivel => FALA_FASES[nivel] || PALAVRAS_FALA,
    montar: (w, i, nivel) => ({
      fala: (i === 0 && nivel > 0 ? ['', 'Agora palavras maiores! ', 'Agora palavras bem compridas! ', 'Agora frases inteiras! ', 'Agora trava-línguas! Devagarinho! '][nivel] : '')
        + (w.frase ? `Vamos falar juntos, bem devagar: ${w.p.split(' ').join('... ')}. Agora tudo junto: ${w.p}! Sua vez!` : `Vamos falar juntos: ${w.s.join('... ')}. ${w.p}! Agora é a sua vez!`),
      // nas frases e trava-línguas os pedaços são as palavras (sílabas soltas ficavam estranhas)
      prompt: `<div class="kg-word"><span class="kg-big-emoji">${w.e}</span><span class="kg-sylls${w.frase ? ' kg-sylls-frase' : ''}">${(w.frase ? w.p.split(' ') : w.s).map(x => `<b>${x.toUpperCase()}</b>`).join('')}</span></div>`,
      certa: 'falei',
      cols: 1,
      opcoes: [{ id: 'falei', nome: 'Eu falei!', classe: 'kg-said', html: '<span class="kg-emoji">🗣️</span><span class="kg-label">Eu falei!</span>' }],
      elogio: escolher([`Muito bem! Você falou ${w.p}!`, `Que voz bonita! ${w.p}!`, `Isso aí! ${w.p}!`])
    })
  }));

  // 🎁 Baú Mágico: jogo da memória com baús que abrem
  const FIGURAS_MEMORIA = ['🐶', '🐱', '🦁', '🐸', '🍎', '🍌', '🚗', '⭐', '🌈', '🐢', '🦋', '🍓'];
  K.registrar('memoria', () => abrirTela('🎁 Memória', (root, ctx) => {
    // Cada fase do jogo tem 3 tabuleiros; a fase salva aumenta o número de pares
    const FASES_MEM = [[3, 3, 4], [4, 4, 6], [6, 6, 8]];
    let faseMem = Math.min(FASES_MEM.length - 1, M.lerFase('Memória'));
    let FASES = FASES_MEM[faseMem]; // pares por tabuleiro
    let fase = 0;
    function montarFase() {
      const pares = FASES[fase];
      const figs = sortear(FIGURAS_MEMORIA, pares);
      const cartas = embaralhar([...figs, ...figs]);
      const cols = pares <= 3 ? 3 : pares === 4 ? 4 : 4;
      let abertas = [], achados = 0, travado = false;
      root.innerHTML = `
        <div class="kg-top">
          <div class="kg-fase" aria-label="Fase ${faseMem + 1}"><span>🏅</span><b>${faseMem + 1}</b></div>
          <div class="kg-stars">${FASES.map((_, i) => `<span class="kg-star${i < fase ? ' on' : ''}">★</span>`).join('')}</div>
          <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
        </div>
        <div class="kg-mem" style="--cols:${cols}">
          ${cartas.map((f, k) => `<button type="button" class="kg-mem-card" data-f="${f}" data-k="${k}" aria-label="Baú"><span class="kg-mem-back">🎁</span><span class="kg-mem-front">${f}</span></button>`).join('')}
        </div>`;
      const instr = 'Abra dois baús e ache as figuras iguais!';
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); falar(instr); });
      falar(fase === 0 ? instr : 'Agora com mais baús!');
      root.querySelectorAll('.kg-mem-card').forEach(c => c.addEventListener('click', () => {
        if (travado || c.classList.contains('open')) return;
        c.classList.add('open'); tom(600 + abertas.length * 120, 80);
        abertas.push(c);
        if (abertas.length < 2) return;
        travado = true;
        const [a, b] = abertas;
        if (a.dataset.f === b.dataset.f) {
          achados++;
          ctx.depois(350, () => {
            a.classList.add('found'); b.classList.add('found');
            tom(784, 120); falar(escolher(['Achou!', 'Iguais!', 'Muito bem!']));
            abertas = []; travado = false;
            if (achados === pares) {
              fase++; confete();
              ctx.depois(1500, () => (fase >= FASES.length ? terminar() : montarFase()));
            }
          });
        } else {
          ctx.depois(1000, () => { a.classList.remove('open'); b.classList.remove('open'); abertas = []; travado = false; });
        }
      }));
    }
    function terminar() {
      const subiu = faseMem < FASES_MEM.length - 1;
      if (subiu) M.salvarFase('Memória', faseMem + 1);
      ctx.fim(root, {
        nomeJogo: 'Memória', estrelas: FASES.length,
        fala: subiu ? `Muito bem! Você passou para a fase ${faseMem + 2}! Agora com mais figuras!` : 'Você terminou todas as fases da memória! Que cabeça boa!',
        deNovo: () => { faseMem = Math.min(FASES_MEM.length - 1, M.lerFase('Memória')); FASES = FASES_MEM[faseMem]; fase = 0; root.className = 'kg-root'; montarFase(); }
      });
    }
    montarFase();
  }));

  // ======================================================================
  // 🔢 NÚMEROS
  // ======================================================================

  // ======================================================================
  // 🌍 DESCOBRIR
  // ======================================================================

  // 🪐 Planetas: toque no astro que Nobi pedir
  const ASTROS = [
    { id: 'sol', nome: 'Sol', e: '☀️', art: 'no', fato: 'O Sol é uma estrela bem quentinha!' },
    { id: 'lua', nome: 'Lua', e: '🌙', art: 'na', fato: 'A Lua aparece de noite no céu!' },
    { id: 'terra', nome: 'Terra', e: '🌍', art: 'na', fato: 'A Terra é a nossa casa!' },
    { id: 'saturno', nome: 'Saturno', e: '🪐', art: 'em', fato: 'Saturno tem um anel bem bonito!' },
    { id: 'marte', nome: 'Marte', e: '🔴', art: 'em', fato: 'Marte é o planeta vermelho!' },
    { id: 'estrela', nome: 'Estrela', e: '⭐', art: 'na', fato: 'As estrelas brilham no céu de noite!' },
    { id: 'foguete', nome: 'Foguete', e: '🚀', art: 'no', fato: 'O foguete leva os astronautas para o espaço!' }
  ];
  K.registrar('planetas', () => {
    let usados = [];
    abrirQuiz({
      titulo: '🪐 Planetas', nomeJogo: 'Planetas',
      fases: 2,
      rodada: (i, nivel) => {
        if (i === 0) usados = [];
        const c = sortear(ASTROS, 1, usados)[0]; usados.push(c);
        const ops = embaralhar([c, ...sortear(ASTROS, nivel ? 3 : 2, [c])]);
        return {
          fala: `Toque ${c.art} ${c.nome}!`, elogio: c.fato,
          prompt: '<div class="kg-big-emoji kg-space">🔭</div>',
          certa: c.id, cols: ops.length === 4 ? 2 : 3,
          opcoes: ops.map(a => opt(a.id, a.nome, a.e))
        };
      }
    });
  });

  // 🧪 Misturas: duas cores juntas viram qual?
  const C = { azul: '#2563eb', amarelo: '#facc15', vermelho: '#ef4444', verde: '#22c55e', laranja: '#f97316', roxo: '#9333ea', branco: '#ffffff', rosa: '#f9a8d4', preto: '#1f2937', cinza: '#9ca3af' };
  const MISTURAS = [
    ['azul', 'amarelo', 'verde'], ['vermelho', 'amarelo', 'laranja'], ['vermelho', 'azul', 'roxo'],
    ['branco', 'vermelho', 'rosa'], ['preto', 'branco', 'cinza']
  ];
  const corHtml = (n, cls) => `<span class="kg-color ${cls || ''}" style="--c:${C[n]}"></span>`;
  K.registrar('misturas', () => quizBanco({
    titulo: '🧪 Misturas', nomeJogo: 'Misturas', banco: MISTURAS,
    montar: ([a, b, r]) => {
      const erradas = sortear(['verde', 'laranja', 'roxo', 'rosa', 'cinza'].filter(x => x !== r), 2);
      return {
        fala: `${cap(a)} mais ${b}. Que cor fica?`,
        prompt: `<div class="kg-mix">${corHtml(a, 'kg-blob')}<b>+</b>${corHtml(b, 'kg-blob')}<b>=</b><span class="kg-mix-res">?</span></div>`,
        certa: r, cols: 3,
        opcoes: embaralhar([r, ...erradas]).map(n => ({ id: n, nome: n, html: `${corHtml(n)}<span class="kg-label">${cap(n)}</span>` })),
        aoAcertar: (root, dizer) => {
          const res = root.querySelector('.kg-mix-res');
          if (res) { res.textContent = ''; res.style.background = C[r]; res.classList.add('cheia'); }
          dizer(`Isso! ${cap(a)} com ${b} fica ${r}!`);
          return 2300;
        }
      };
    }
  }));

  // ♻️ Reciclar: primeiro Nobi apresenta as lixeiras (quem é quem), depois a criança separa o lixo
  const LIXEIRAS = {
    papel: { nome: 'Azul', cor: '#2563eb', o: 'papel', t: 'Papel', ic: '📰', ex: 'jornal, caderno velho e caixa de papelão', exc: '📰 📦' },
    plastico: { nome: 'Vermelha', cor: '#dc2626', o: 'plástico', t: 'Plástico', ic: '🧴', ex: 'garrafinha, copinho e potinho de plástico', exc: '🧴 🥤' },
    metal: { nome: 'Amarela', cor: '#eab308', o: 'metal', t: 'Metal', ic: '🥫', ex: 'latinha de suco e lata de comida', exc: '🥫' },
    vidro: { nome: 'Verde', cor: '#16a34a', o: 'vidro', t: 'Vidro', ic: '🍾', ex: 'garrafa e pote de vidro', exc: '🍾 🥛' },
    organico: { nome: 'Marrom', cor: '#92400e', o: 'orgânico', t: 'Orgânico', ic: '🍌', ex: 'casca de fruta e resto de comida, que viram adubo para as plantas', exc: '🍌 🍎' }
  };
  const ORDEM_LIXEIRAS = ['papel', 'plastico', 'metal', 'vidro', 'organico'];
  const falaLixeira = k => { const l = LIXEIRAS[k]; return `A lixeira ${l.nome.toLowerCase()} é do ${l.o}: ${l.ex}.`; };
  const binHtml = (k, grande) => `<span class="kg-bin${grande ? ' kg-bin-g' : ''}" style="--c:${LIXEIRAS[k].cor}">🗑️<i>${LIXEIRAS[k].ic}</i></span><span class="kg-label">${LIXEIRAS[k].t}</span>`;
  const LIXOS = [
    { e: '📰', n: 'o jornal', l: 'papel' }, { e: '📦', n: 'a caixa de papelão', l: 'papel' },
    { e: '🧴', n: 'a garrafa de plástico', l: 'plastico' }, { e: '🥤', n: 'o copo de plástico', l: 'plastico' },
    { e: '🥫', n: 'a latinha', l: 'metal' }, { e: '🍾', n: 'a garrafa de vidro', l: 'vidro' },
    { e: '🥛', n: 'o copo de vidro', l: 'vidro' }, { e: '🍌', n: 'a casca de banana', l: 'organico' },
    { e: '🍎', n: 'o resto da maçã', l: 'organico' }
  ];
  function jogarReciclar() {
    quizBanco({
      titulo: '♻️ Reciclar', nomeJogo: 'Reciclar', banco: LIXOS,
      montar: (x) => {
        const outras = sortear(Object.keys(LIXEIRAS).filter(k => k !== x.l), 2);
        const lx = LIXEIRAS[x.l];
        return {
          fala: `Em qual lixeira vai ${x.n}?`,
          elogio: `Isso! ${cap(x.n.replace(/^(o|a) /, ''))} é ${lx.o}, vai na lixeira ${lx.nome.toLowerCase()}! O planeta agradece!`,
          dicaErro: id => {
            const l = LIXEIRAS[id];
            return l ? `Essa é a lixeira ${l.nome.toLowerCase()}, do ${l.o}. ${cap(x.n)} é ${lx.o}! Procure a lixeira do ${lx.o}.` : '';
          },
          prompt: `<div class="kg-big-emoji">${x.e}</div>`,
          certa: x.l, cols: 3,
          opcoes: embaralhar([x.l, ...outras]).map(k => ({ id: k, nome: `Lixeira ${LIXEIRAS[k].nome} de ${LIXEIRAS[k].o}`, html: binHtml(k) }))
        };
      }
    });
  }
  K.registrar('reciclar', () => abrirTela('♻️ Reciclar', (root, ctx) => {
    root.classList.add('kg-lixeiras-intro');
    root.innerHTML = `
      <div class="kg-lix-grade">${ORDEM_LIXEIRAS.map(k => `<button type="button" class="kg-lix" data-k="${k}" aria-label="Lixeira ${LIXEIRAS[k].nome} de ${LIXEIRAS[k].o}">${binHtml(k, true)}<span class="kg-lix-ex">${LIXEIRAS[k].exc}</span></button>`).join('')}</div>
      <button type="button" class="kg-big kg-again kg-lix-jogar"><span>▶️</span><span>Jogar</span></button>`;
    const botoes = Array.from(root.querySelectorAll('.kg-lix'));
    const acender = k => {
      botoes.forEach(b => b.classList.toggle('kg-lix-on', b.dataset.k === k));
    };
    // Nobi apresenta cada lixeira, uma de cada vez
    let atrasado = 1400;
    falar('Vamos conhecer as lixeiras! Cada cor guarda um tipo de lixo.');
    ORDEM_LIXEIRAS.forEach(k => {
      const ms = atrasado;
      ctx.depois(ms, () => { acender(k); falar(falaLixeira(k)); tom(523, 60); });
      atrasado += 4300;
    });
    ctx.depois(atrasado, () => { acender(''); falar('Toque numa lixeira para ouvir de novo, ou em Jogar!'); });
    botoes.forEach(b => b.addEventListener('click', () => { acender(b.dataset.k); tom(660, 70); falar(falaLixeira(b.dataset.k)); }));
    root.querySelector('.kg-lix-jogar').addEventListener('click', () => { tom(784, 90); jogarReciclar(); });
  }));

  // 🎉 Festas: o que tem em cada festa
  const FESTAS = [
    { f: 'Natal', fala: 'No Natal tem árvore enfeitada! Toque na árvore!', c: opt('natal', 'Árvore', '🎄') },
    { f: 'Páscoa', fala: 'Na Páscoa tem coelhinho! Toque no coelho!', c: opt('pascoa', 'Coelho', '🐰') },
    { f: 'Festa Junina', fala: 'Na Festa Junina tem milho e fogueira! Toque no milho!', c: opt('junina', 'Milho', '🌽') },
    { f: 'Aniversário', fala: 'No aniversário tem bolo com velinha! Toque no bolo!', c: opt('aniver', 'Bolo', '🎂') },
    { f: 'Carnaval', fala: 'No Carnaval a gente usa máscara e dança! Toque na máscara!', c: opt('carnaval', 'Máscara', '🎭') },
    { f: 'Dia das Crianças', fala: 'No Dia das Crianças tem brinquedo! Toque no ursinho!', c: opt('criancas', 'Ursinho', '🧸') }
  ];
  K.registrar('festas', () => quizBanco({
    titulo: '🎉 Festas', nomeJogo: 'Festas', banco: FESTAS,
    montar: (q) => ({
      fala: q.fala, elogio: `Isso! ${q.c.nome}! Que festa boa!`,
      prompt: '<div class="kg-big-emoji">🎉</div>', certa: q.c.id, cols: 3,
      opcoes: embaralhar([q.c, ...sortear(FESTAS.filter(x => x !== q), 2).map(x => x.c)])
    })
  }));

  // ======================================================================
  // 🌈 MEU DIA
  // ======================================================================

  // 🍎 Comer Bem: toque na comida que deixa forte
  const SAUDAVEIS = [['maçã', '🍎'], ['banana', '🍌'], ['cenoura', '🥕'], ['brócolis', '🥦'], ['uva', '🍇'], ['morango', '🍓'], ['ovo', '🥚'], ['peixe', '🐟'], ['melancia', '🍉'], ['milho', '🌽']];
  const DOCES = [['pirulito', '🍭'], ['batata frita', '🍟'], ['rosquinha', '🍩'], ['bala', '🍬'], ['refrigerante', '🥤'], ['chocolate', '🍫'], ['bolo', '🍰']];
  K.registrar('comer_bem', () => {
    let usados = [];
    abrirQuiz({
      titulo: '🍎 Comer Bem', nomeJogo: 'Comer Bem',
      rodada: (i) => {
        if (i === 0) usados = [];
        const s = sortear(SAUDAVEIS, 1, usados)[0]; usados.push(s);
        return {
          fala: 'Toque na comida que deixa você forte e saudável!',
          elogio: `Isso! ${cap(s[0])} deixa você forte! Doce é só de vez em quando.`,
          prompt: '<div class="kg-big-emoji">💪</div>', certa: s[0], cols: 3,
          opcoes: embaralhar([s, ...sortear(DOCES, 2)]).map(([n, e]) => opt(n, cap(n), e))
        };
      }
    });
  });

  // 😊 Emoções: como o amigo está se sentindo
  const ROSTOS = { feliz: ['Feliz', '😊'], triste: ['Triste', '😢'], bravo: ['Bravo', '😠'], medo: ['Medo', '😨'] };
  const CENAS = [
    { cena: '🎁', fala: 'O Tito ganhou um presente! Como ele está?', s: 'feliz', ajuda: 'Isso! Ele está feliz!' },
    { cena: '🍦', fala: 'O sorvete do Tito caiu no chão. Como ele está?', s: 'triste', ajuda: 'Isso, ele está triste. Um abraço ajuda!' },
    { cena: '🧱', fala: 'Derrubaram a torre que o Tito montou. Como ele está?', s: 'bravo', ajuda: 'Isso, ele está bravo. Respirar fundo ajuda a acalmar!' },
    { cena: '⛈️', fala: 'Fez um trovão bem alto! Como o Tito está?', s: 'medo', ajuda: 'Isso, ele está com medo. Pedir colo ajuda!' },
    { cena: '🐶', fala: 'O Tito ganhou um cachorrinho! Como ele está?', s: 'feliz', ajuda: 'Isso! Ele está muito feliz!' },
    { cena: '👋', fala: 'O amigo do Tito foi embora. Como ele está?', s: 'triste', ajuda: 'Isso, ele está triste. Amanhã eles brincam de novo!' }
  ];
  K.registrar('emocoes', () => quizBanco({
    titulo: '😊 Emoções', nomeJogo: 'Emoções', banco: CENAS,
    montar: (q) => ({
      fala: q.fala, elogio: q.ajuda,
      prompt: `<div class="kg-scene"><span>🦖</span><span>${q.cena}</span></div>`,
      certa: q.s, cols: 3,
      opcoes: embaralhar([q.s, ...sortear(Object.keys(ROSTOS).filter(k => k !== q.s), 2)]).map(k => opt(k, ROSTOS[k][0], ROSTOS[k][1]))
    })
  }));

  // 🚦 Esperar: só toca quando a luz ficar verde
  K.registrar('esperar', () => abrirTela('🚦 Esperar', (root, ctx) => {
    const TOTAL = 5;
    let acertos = 0, verde = false, timer = null;
    const instr = 'Espere a luz ficar verde. Quando ficar verde, toque!';
    ctx.aoFechar(() => clearTimeout(timer));
    function iniciar() {
      clearTimeout(timer);
      acertos = 0; verde = false;
      root.className = 'kg-root';
      root.innerHTML = `
        <div class="kg-top">
          <div class="kg-stars">${'<span class="kg-star">★</span>'.repeat(TOTAL)}</div>
          <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
        </div>
        <div class="kg-light-wrap"><button type="button" class="kg-light red" aria-label="Luz"></button></div>`;
      const luz = root.querySelector('.kg-light');
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); falar(instr); });
      function vermelho() {
        verde = false; luz.className = 'kg-light red';
        clearTimeout(timer);
        timer = ctx.depois(1800 + Math.random() * 2200, () => { verde = true; luz.className = 'kg-light green'; tom(880, 120); });
      }
      luz.addEventListener('click', () => {
        if (verde) {
          acertos++; verde = false; luz.className = 'kg-light ok';
          root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < acertos));
          tom(523, 90); ctx.depois(100, () => tom(784, 140)); confete();
          falar(escolher(['Isso! Você esperou!', 'Muito bem!', 'Boa espera!']));
          ctx.depois(1500, () => (acertos >= TOTAL ? ctx.fim(root, { nomeJogo: 'Esperar', deNovo: iniciar }) : vermelho()));
        } else if (luz.classList.contains('red')) {
          tom(220, 140); luz.classList.add('kg-shake');
          ctx.depois(450, () => luz.classList.remove('kg-shake'));
          falar('Ainda não! Espere o verde.');
          vermelho();
        }
      });
      falar(instr);
      timer = ctx.depois(1500, vermelho);
    }
    iniciar();
  }));

  // ======================================================================
  // 🎨 CRIAR
  // ======================================================================

  // 🖌️ Pintar: tela inteira para desenhar, 6 cores grandes, borracha e limpar
  K.registrar('pintar', () => abrirTela('🖌️ Pintar', (root, ctx) => {
    root.classList.add('kg-pintar');
    const CORES_P = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#111827'];
    root.innerHTML = `
      <div class="kg-paint"><canvas class="kg-canvas"></canvas></div>
      <div class="kg-palette">
        ${CORES_P.map((c, k) => `<button type="button" class="kg-swatch${k === 4 ? ' sel' : ''}" data-c="${c}" style="--c:${c}" aria-label="Cor"></button>`).join('')}
        <button type="button" class="kg-tool" data-c="eraser" aria-label="Borracha">🧽</button>
        <button type="button" class="kg-tool kg-clear" aria-label="Limpar">🗑️</button>
      </div>`;
    const cv = root.querySelector('.kg-canvas');
    const g = cv.getContext('2d');
    let cor = CORES_P[4], borracha = false, ultimo = null;
    function ajustar() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const copia = document.createElement('canvas'); copia.width = cv.width; copia.height = cv.height;
      if (cv.width) copia.getContext('2d').drawImage(cv, 0, 0);
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
      if (copia.width) g.drawImage(copia, 0, 0);
      g.lineCap = 'round'; g.lineJoin = 'round';
    }
    const ro = new ResizeObserver(ajustar); ro.observe(cv); ctx.aoFechar(() => ro.disconnect());
    const ponto = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / (r.width || 1), y: (e.clientY - r.top) * cv.height / (r.height || 1) }; };
    cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (err) {} ultimo = ponto(e); desenhar(e); });
    cv.addEventListener('pointermove', e => { if (ultimo) desenhar(e); });
    const parar = () => { ultimo = null; };
    cv.addEventListener('pointerup', parar); cv.addEventListener('pointercancel', parar);
    function desenhar(e) {
      const p = ponto(e), rw = cv.getBoundingClientRect().width || 1;
      g.strokeStyle = borracha ? '#ffffff' : cor;
      g.lineWidth = (borracha ? 40 : 16) * cv.width / rw;
      g.beginPath(); g.moveTo(ultimo.x, ultimo.y); g.lineTo(p.x + 0.01, p.y); g.stroke();
      ultimo = p;
    }
    root.querySelectorAll('.kg-swatch, .kg-tool[data-c]').forEach(b => b.addEventListener('click', () => {
      root.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
      borracha = b.dataset.c === 'eraser'; if (!borracha) cor = b.dataset.c; tom(borracha ? 330 : 700, 60);
    }));
    root.querySelector('.kg-clear').addEventListener('click', () => { tom(440, 90); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); falar('Folha nova!'); });
    falar('Pinte com o dedinho! Escolha uma cor embaixo.');
  }));

  // 🎹 Música: 8 teclas grandes coloridas e uma música para seguir
  const NOTAS = [
    { n: 'Dó', f: 523, c: '#ef4444' }, { n: 'Ré', f: 587, c: '#f97316' }, { n: 'Mi', f: 659, c: '#facc15' }, { n: 'Fá', f: 698, c: '#22c55e' },
    { n: 'Sol', f: 784, c: '#06b6d4' }, { n: 'Lá', f: 880, c: '#3b82f6' }, { n: 'Si', f: 988, c: '#8b5cf6' }, { n: 'Dó', f: 1047, c: '#ec4899' }
  ];
  // Músicas (melodias tradicionais de domínio público), nas 8 teclas: 0=Dó 1=Ré 2=Mi 3=Fá 4=Sol 5=Lá 6=Si 7=Dó agudo.
  // Cada "-" no fim da nota dura um tempo a mais.
  const MUSICAS = [
    { id: 'escadinha', e: '🎼', n: 'Escadinha', m: '0 1 2 3 4 5 6 7- 7 6 5 4 3 2 1 0-' },
    { id: 'paozinho', e: '🥖', n: 'Pãozinho Quente', m: '2 1 0- 2 1 0- 0 0 0 0 1 1 1 1 2 1 0-' },
    { id: 'estrelinha', e: '⭐', n: 'Brilha Brilha Estrelinha', m: '0 0 4 4 5 5 4- 3 3 2 2 1 1 0- 4 4 3 3 2 2 1- 4 4 3 3 2 2 1- 0 0 4 4 5 5 4- 3 3 2 2 1 1 0-' },
    { id: 'carneirinho', e: '🐑', n: 'O Carneirinho', m: '2 1 0 1 2 2 2- 1 1 1- 2 4 4- 2 1 0 1 2 2 2 2 1 1 2 1 0--' },
    { id: 'barquinho', e: '⛵', n: 'Barquinho', m: '4 2 2- 3 1 1- 0 1 2 3 4 4 4- 4 2 2 2 3 1 1 1 0 2 4 4 0--' },
    { id: 'luar', e: '🌙', n: 'Ao Luar', m: '0 0 0 1 2- 1- 0 2 1 1 0-- 0 0 0 1 2- 1- 0 2 1 1 0--' },
    { id: 'rema', e: '🚣', n: 'Rema Rema', m: '0- 0- 0 1 2- 2 1 2 3 4-- 7 7 7 4 4 4 2 2 2 0 0 0 4 3 2 1 0--' },
    { id: 'frei', e: '🔔', n: 'Frei Martinho', m: '0 1 2 0 0 1 2 0 2 3 4- 2 3 4- 4 5 4 3 2 0 4 5 4 3 2 0' },
    { id: 'ponte', e: '🌉', n: 'Ponte de Londres', m: '4 5 4 3 2 3 4- 1 2 3- 2 3 4- 4 5 4 3 2 3 4- 1- 4- 2 0-' },
    { id: 'fazendeiro', e: '🐮', n: 'O Fazendeiro', m: '3 3 3 0 1 1 0- 5 5 4 4 3-- 0 3 3 3 0 1 1 0- 5 5 4 4 3--' },
    { id: 'alegria', e: '😊', n: 'Ode à Alegria', m: '2 2 3 4 4 3 2 1 0 0 1 2 2- 1 1- 2 2 3 4 4 3 2 1 0 0 1 2 1- 0 0-' },
    { id: 'sino', e: '🎄', n: 'Bate o Sino', m: '2 2 2- 2 2 2- 2 4 0 1 2--- 3 3 3 3 3 2 2 2 2 1 1 2 1- 4-' },
    { id: 'ninar', e: '😴', n: 'Canção de Ninar', m: '2 2 4- 2 2 4- 2 4 7 6- 5 5 4- 1 2 3 1 1 2 3- 1 3 6 5 4 6 7--' },
    { id: 'velhinho', e: '👴', n: 'Esse Velhinho', m: '4 2 4- 4 2 4- 5 4 3 2 1 2 3- 2 3 4 0 0 0 0 0 1 2 3 4- 4 1 1 3 2 1 0--' }
  ];
  const lerMelodia = txt => txt.trim().split(/\s+/).map(t => ({ k: parseInt(t, 10), tempos: 1 + (t.match(/-/g) || []).length }));
  const TEMPO_MS = 380;

  K.registrar('musica', () => abrirTela('🎹 Música', (root, ctx) => {
    root.classList.add('kg-musica');
    let musica = null, notas = [], passo = 0, modo = 'livre', sessao = 0;

    function telaLista() {
      sessao++; modo = 'livre'; musica = null;
      root.innerHTML = '<div class="kg-mus-lista kg-pagina"></div><div class="kg-pager"></div>';
      const livre = { id: 'livre', e: '🎹', n: 'Tocar livre' };
      paginar(root.querySelector('.kg-mus-lista'), root.querySelector('.kg-pager'), [livre].concat(MUSICAS), 6,
        m => `<button type="button" class="kg-mus-card${m.id === 'livre' ? ' kg-mus-livre' : ''}" data-id="${m.id}" aria-label="${m.n}"><span class="kg-emoji">${m.e}</span><span class="kg-label">${m.n}</span></button>`,
        m => { tom(784, 60); telaPiano(m.id === 'livre' ? null : m); });
      falar('Escolha uma música para aprender a tocar!');
    }

    function telaPiano(m) {
      sessao++;
      musica = m; notas = m ? lerMelodia(m.m) : []; passo = 0; modo = m ? 'aprender' : 'livre';
      root.innerHTML = `
        <div class="kg-mus-topo">
          <button type="button" class="kg-mus-btn kg-mus-voltar" aria-label="Músicas">⬅ 🎵</button>
          ${m ? `<div class="kg-mus-nome"><span>${m.e}</span> ${m.n}</div>
          <button type="button" class="kg-mus-btn kg-mus-ouvir">👂 Ouvir</button>
          <button type="button" class="kg-mus-btn kg-mus-aprender">🎯 Aprender</button>` : '<div class="kg-mus-nome">🎹 Tocar livre</div>'}
        </div>
        ${m ? '<div class="kg-mus-barra"><i></i></div>' : ''}
        <div class="kg-piano">${NOTAS.map((x, k) => `<button type="button" class="kg-key" data-k="${k}" style="--c:${x.c}" aria-label="${x.n}"><b class="kg-dedo">👆</b><span>${x.n}</span></button>`).join('')}</div>`;
      const teclas = root.querySelectorAll('.kg-key');
      const barra = root.querySelector('.kg-mus-barra i');

      function acender(k, ms) {
        const b = teclas[k]; if (!b) return;
        b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
        ctx.depois(ms || 260, () => b.classList.remove('on'));
      }
      function tocarTecla(k, ms) { tom(NOTAS[k].f, ms || 260); acender(k, ms); }
      function guia() {
        teclas.forEach(t => t.classList.remove('guia', 'erro'));
        if (modo !== 'aprender' || !notas.length) return;
        if (barra) barra.style.width = Math.round((passo / notas.length) * 100) + '%';
        if (passo >= notas.length) return;
        teclas[notas[passo].k].classList.add('guia');
      }
      function terminou() {
        modo = 'fim';
        teclas.forEach(t => t.classList.remove('guia'));
        if (barra) barra.style.width = '100%';
        confete();
        try { M.recompensar && M.recompensar('musica_' + musica.id); } catch (e) {}
        falar(escolher(['Uau! Você tocou a música todinha!', 'Parabéns! Você é um músico!', 'Que lindo! Você aprendeu a música!']));
        const s = sessao;
        ctx.depois(3200, () => { if (s === sessao) { passo = 0; modo = 'aprender'; guia(); } });
      }
      function ouvir(depois) {
        const s = ++sessao;
        modo = 'ouvindo'; guia();
        let t = 0;
        notas.forEach(nt => {
          const ini = t;
          ctx.depois(ini, () => { if (s === sessao) tocarTecla(nt.k, nt.tempos * TEMPO_MS - 60); });
          t += nt.tempos * TEMPO_MS;
        });
        ctx.depois(t + 250, () => { if (s === sessao && depois) depois(); });
      }
      function aprender() {
        sessao++; passo = 0; modo = 'aprender'; guia();
        falar('Toque na tecla que está brilhando!');
      }

      teclas.forEach(b => b.addEventListener('pointerdown', e => {
        e.preventDefault();
        const k = +b.dataset.k;
        if (modo === 'ouvindo') return;
        if (modo !== 'aprender') { tocarTecla(k); return; }
        const certa = notas[passo].k;
        if (k === certa) {
          tocarTecla(k, Math.min(600, notas[passo].tempos * TEMPO_MS));
          passo++;
          if (passo >= notas.length) terminou(); else guia();
        } else {
          tom(NOTAS[k].f, 120);
          teclas[certa].classList.remove('erro'); void teclas[certa].offsetWidth; teclas[certa].classList.add('erro');
        }
      }));
      root.querySelector('.kg-mus-voltar').addEventListener('click', () => { tom(523, 60); telaLista(); });
      if (m) {
        root.querySelector('.kg-mus-ouvir').addEventListener('click', () => { chamar('pararTodosAudiosESpeech'); ouvir(aprender); });
        root.querySelector('.kg-mus-aprender').addEventListener('click', aprender);
        // Primeiro Nobi toca a música inteira (as teclas acendem), depois a criança toca seguindo o brilho
        falar(`${m.n}! Escute primeiro.`);
        const s0 = sessao; // se a criança já tocou em Aprender/Ouvir, não começa de novo
        ctx.depois(1800, () => { if (s0 === sessao) ouvir(aprender); });
      } else {
        falar('Toque nas teclas coloridas para fazer música!');
      }
    }

    telaLista();
  }));

  // 🤖 Robô: escolha 3 comandos e aperte o play para o robô fazer
  const COMANDOS = [
    { id: 'danca', e: '💃', n: 'Dançar', anim: 'kg-r-danca', som: [523, 659, 784] },
    { id: 'pula', e: '⬆️', n: 'Pular', anim: 'kg-r-pula', som: [440, 880] },
    { id: 'gira', e: '🔄', n: 'Girar', anim: 'kg-r-gira', som: [600, 700, 800, 900] },
    { id: 'luz', e: '💡', n: 'Acender', anim: 'kg-r-luz', som: [1047] },
    { id: 'fala', e: '👋', n: 'Dar oi', anim: 'kg-r-oi', fala: 'Oi! Bip bip!' },
    { id: 'ruge', e: '🦖', n: 'Rugir', anim: 'kg-r-pula', rugido: true }
  ];
  K.registrar('robo', () => abrirTela('🤖 Robô', (root, ctx) => {
    root.classList.add('kg-robo');
    let fila = [], rodando = false;
    root.innerHTML = `
      <div class="kg-robot-stage"><span class="kg-robot">🤖</span></div>
      <div class="kg-slots">${[0, 1, 2].map(i => `<span class="kg-slot" data-i="${i}"></span>`).join('')}
        <button type="button" class="kg-play" aria-label="Fazer" disabled>▶️</button></div>
      <div class="kg-cmds">${COMANDOS.map(c => `<button type="button" class="kg-cmd" data-id="${c.id}" aria-label="${c.n}"><span class="kg-emoji">${c.e}</span></button>`).join('')}</div>`;
    const robo = root.querySelector('.kg-robot'), play = root.querySelector('.kg-play');
    function desenharFila() {
      root.querySelectorAll('.kg-slot').forEach((s, i) => { s.textContent = fila[i] ? fila[i].e : ''; s.classList.toggle('cheio', !!fila[i]); });
      play.disabled = fila.length === 0 || rodando;
      play.classList.toggle('pronto', fila.length === 3 && !rodando);
    }
    root.querySelectorAll('.kg-cmd').forEach(b => b.addEventListener('click', () => {
      if (rodando) return;
      if (fila.length >= 3) { falar('Agora aperte o play!'); play.classList.add('kg-hint'); return; }
      const c = COMANDOS.find(x => x.id === b.dataset.id); if (!c) return;
      fila.push(c); tom(600 + fila.length * 100, 70);
      desenharFila();
      falar(fila.length === 3 ? `${c.n}! Agora aperte o play verde!` : c.n);
    }));
    root.querySelectorAll('.kg-slot').forEach(s => s.addEventListener('click', () => { if (rodando) return; fila.splice(+s.dataset.i, 1); tom(330, 60); desenharFila(); }));
    play.addEventListener('click', () => {
      if (!fila.length || rodando) return;
      rodando = true; play.classList.remove('kg-hint'); desenharFila();
      fila.forEach((c, i) => ctx.depois(i * 1500, () => {
        root.querySelectorAll('.kg-slot').forEach((s, j) => s.classList.toggle('agora', j === i));
        robo.className = 'kg-robot ' + c.anim;
        if (c.som) c.som.forEach((f, j) => ctx.depois(j * 120, () => tom(f, 110)));
        if (c.fala) falar(c.fala);
        if (c.rugido) chamar('tocarRugidoDinoStark', 'trex');
      }));
      ctx.depois(fila.length * 1500 + 200, () => {
        robo.className = 'kg-robot'; rodando = false; fila = [];
        root.querySelectorAll('.kg-slot').forEach(s => s.classList.remove('agora'));
        confete(); falar('O robô fez tudo! Você programou o robô!'); desenharFila();
      });
    });
    falar('Escolha três coisas para o robô fazer e aperte o play!');
    desenharFila();
  }));

  // ======================================================================
  // 🎮 BRINCAR
  // ======================================================================

  // 🔍 Diferente: três iguais e um diferente (no lugar dos 7 Erros)
  const PARES_DIF = [['🐶', '🐱'], ['🍎', '🍌'], ['🚗', '✈️'], ['⭐', '🌙'], ['🐸', '🐢'], ['🐻', '🐼'], ['😀', '😢'], ['🍎', '🍏'], ['🌞', '🌝'], ['🐟', '🐠']];
  K.registrar('diferente', () => {
    let pares = [];
    abrirQuiz({
      titulo: '🔍 Diferente', nomeJogo: 'Diferente',
      fases: 3,
      rodada: (i, nivel) => {
        const SUTIS = PARES_DIF.slice(6).concat([['🐶', '🐕'], ['🙂', '🙃'], ['🌕', '🌖'], ['🟥', '🟧'], ['🐢', '🐊']]);
        if (i === 0) pares = nivel === 0 ? embaralhar(PARES_DIF.slice(0, 6)).slice(0, 5) : embaralhar(SUTIS).slice(0, 5);
        const [igual, dif] = pares[i % pares.length];
        const qtd = nivel >= 2 ? 6 : 4;
        const pos = Math.floor(Math.random() * qtd);
        return {
          fala: 'Qual é diferente? Toque nele!', elogio: escolher(['Isso! Esse é diferente!', 'Olho de águia!', 'Achou!']),
          prompt: '<div class="kg-big-emoji">🔍</div>', certa: 'd', cols: qtd === 6 ? 3 : 2,
          opcoes: [...Array(qtd).keys()].map(k => ({ id: k === pos ? 'd' : 'i' + k, nome: 'Figura', html: `<span class="kg-emoji">${k === pos ? dif : igual}</span>` }))
        };
      }
    });
  });

  // Base para os jogos de canvas (corrida e cobrinha): canvas que ocupa o espaço livre
  function montarCanvas(root, ctx, aoRedimensionar) {
    const cv = root.querySelector('canvas');
    const g = cv.getContext('2d');
    const ajustar = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      if (aoRedimensionar) aoRedimensionar(cv.width, cv.height);
    };
    const ro = new ResizeObserver(ajustar); ro.observe(cv); ctx.aoFechar(() => ro.disconnect());
    ajustar();
    let raf = 0, vivo = true;
    ctx.aoFechar(() => { vivo = false; cancelAnimationFrame(raf); });
    return {
      cv, g,
      loop(fn) { let t0 = performance.now(); const passo = t => { if (!vivo || !ctx.vivo()) return; fn(Math.min(0.05, (t - t0) / 1000)); t0 = t; raf = requestAnimationFrame(passo); }; raf = requestAnimationFrame(passo); },
      parar() { vivo = false; cancelAnimationFrame(raf); }
    };
  }
  const emojiEm = (g, e, x, y, tam) => { g.font = `${tam}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, x, y); };

  // 🐍 Cobrinha: controlada TOCANDO no campo (sem setas). Atravessa as bordas e nunca perde.
  //   1) toque onde quer ir (ex.: na fruta) e ela anda até lá sozinha, 3 frutas
  //   2) anda sozinha bem devagar e vira para o lado do dedo, 4 frutas · 3) mais rápida, 5 frutas
  const FASES_COBRA = [
    { passo: true, cols: 5, lins: 6, meta: 3 },
    { passo: false, vel: 0.95, cols: 6, lins: 7, meta: 4 },
    { passo: false, vel: 0.6, cols: 7, lins: 9, meta: 5 }
  ];
  K.registrar('cobrinha', () => abrirTela('🐍 Cobrinha', (root, ctx) => {
    const FRUTAS = ['🍎', '🍓', '🍌', '🍇', '🍉'];
    let canvasAtual = null;
    function iniciar() {
      if (canvasAtual) { canvasAtual.parar(); canvasAtual = null; }
      const faseC = Math.min(FASES_COBRA.length - 1, M.lerFase('Cobrinha'));
      const CONF = FASES_COBRA[faseC], META = CONF.meta, COLS = CONF.cols, LINS = CONF.lins;
      root.className = 'kg-root kg-arcade kg-cobra-toque';
      root.innerHTML = `
        <div class="kg-progress"><span class="kg-progress-fill"></span><span class="kg-progress-coin">🏅${faseC + 1} 🍎</span></div>
        <div class="kg-arena"><canvas class="kg-game-canvas"></canvas></div>`;
      let destino = null, tempoPasso = 0, geo = { cel: 1, ox: 0, oy: 0 }, dedoNoCampo = false, t = 0;
      let W = 1, H = 1, cobra = [{ x: Math.floor(COLS / 2), y: Math.floor(LINS / 2) }], dir = { x: 1, y: 0 }, prox = dir, fruta = null, comidas = 0, acc = 0, fim = false;
      const c = montarCanvas(root, ctx, (w, h) => { W = w; H = h; });
      canvasAtual = c;
      const fill = root.querySelector('.kg-progress-fill');
      function novaFruta() {
        // na fase 1 a fruta aparece pertinho (até 3 passos)
        let p, tent = 0;
        do {
          p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * LINS) }; tent++;
        } while ((cobra.some(s => s.x === p.x && s.y === p.y) || (CONF.passo && tent < 60 && Math.abs(p.x - cobra[0].x) + Math.abs(p.y - cobra[0].y) > 3)));
        fruta = Object.assign(p, { e: FRUTAS[comidas % FRUTAS.length] });
      }
      function andar() {
        dir = prox;
        const cab = { x: (cobra[0].x + dir.x + COLS) % COLS, y: (cobra[0].y + dir.y + LINS) % LINS };
        cobra.unshift(cab);
        if (cab.x === fruta.x && cab.y === fruta.y) {
          comidas++; tom(784, 80); ctx.depois(80, () => tom(1047, 120)); fill.style.width = (comidas / META * 100) + '%';
          falar(escolher(['Nham!', 'Gostoso!', 'Delícia!']));
          if (comidas >= META) {
            fim = true; confete();
            const subiu = faseC < FASES_COBRA.length - 1;
            if (subiu) M.salvarFase('Cobrinha', faseC + 1);
            ctx.depois(900, () => { c.parar(); ctx.fim(root, { nomeJogo: 'Cobrinha', fala: subiu ? `A cobrinha comeu todas as frutas! Você passou para a fase ${faseC + 2}!` : 'A cobrinha comeu todas as frutas! Você é estrela da cobrinha!', deNovo: iniciar }); });
          } else novaFruta();
        } else cobra.pop();
      }
      novaFruta();
      // Toque → casa do campo
      function casaDoToque(e) {
        const r = c.cv.getBoundingClientRect();
        const px = (e.clientX - r.left) * (c.cv.width / r.width), py = (e.clientY - r.top) * (c.cv.height / r.height);
        return { x: Math.max(0, Math.min(COLS - 1, Math.floor((px - geo.ox) / geo.cel))), y: Math.max(0, Math.min(LINS - 1, Math.floor((py - geo.oy) / geo.cel))) };
      }
      // Fases 2 e 3: vira para o lado do dedo (o lado mais longe da cabeça)
      function virarPara(casa) {
        const h = cobra[0], dx = casa.x - h.x, dy = casa.y - h.y;
        if (!dx && !dy) return;
        const nd = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
        if (nd.x === -dir.x && nd.y === -dir.y && cobra.length > 1) return; // não dá meia-volta em cima do corpo
        if (nd.x !== prox.x || nd.y !== prox.y) { prox = nd; tom(620, 40); }
      }
      c.cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (fim) return;
        try { c.cv.setPointerCapture(e.pointerId); } catch (er) {}
        const casa = casaDoToque(e);
        if (CONF.passo) { destino = casa; tom(660, 50); } // fase 1: ela anda até onde tocou
        else { dedoNoCampo = true; virarPara(casa); }
      });
      c.cv.addEventListener('pointermove', e => { if (dedoNoCampo && !CONF.passo && !fim) virarPara(casaDoToque(e)); });
      const soltar = () => { dedoNoCampo = false; };
      c.cv.addEventListener('pointerup', soltar); c.cv.addEventListener('pointercancel', soltar);
      falar(CONF.passo ? 'Toque na fruta e a cobrinha vai até ela!' : 'Toque no campo para onde a cobrinha deve ir!');
      c.loop(dt => {
        acc += dt; t += dt;
        if (!CONF.passo && acc >= CONF.vel && !fim) { acc = 0; andar(); }
        // fase 1: anda um passinho de cada vez até o lugar tocado
        if (CONF.passo && destino && !fim) {
          tempoPasso += dt;
          if (tempoPasso >= 0.26) {
            tempoPasso = 0;
            const h = cobra[0], dx = destino.x - h.x, dy = destino.y - h.y;
            if (!dx && !dy) destino = null;
            else { prox = dx ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }; tom(560, 30); andar(); }
          }
        }
        const g = c.g, cel = Math.min(W / COLS, H / LINS), ox = (W - cel * COLS) / 2, oy = (H - cel * LINS) / 2;
        geo = { cel, ox, oy };
        root.dataset.cabeca = cobra[0].x + ',' + cobra[0].y; // para testes automáticos
        if (fruta) root.dataset.fruta = fruta.x + ',' + fruta.y;
        g.fillStyle = '#14532d'; g.fillRect(0, 0, W, H);
        for (let y = 0; y < LINS; y++) for (let x = 0; x < COLS; x++) { g.fillStyle = (x + y) % 2 ? '#166534' : '#15803d'; g.fillRect(ox + x * cel, oy + y * cel, cel, cel); }
        if (fruta) {
          // a fruta pulsa para chamar o dedo (na fase 1 com um anel em volta)
          const pulso = 1 + Math.sin(t * 5) * 0.08;
          if (CONF.passo) { g.strokeStyle = 'rgba(250, 204, 21, 0.85)'; g.lineWidth = cel * 0.08; g.beginPath(); g.arc(ox + (fruta.x + 0.5) * cel, oy + (fruta.y + 0.5) * cel, cel * 0.48 * pulso, 0, 7); g.stroke(); }
          emojiEm(g, fruta.e, ox + (fruta.x + 0.5) * cel, oy + (fruta.y + 0.5) * cel, cel * 0.78 * pulso);
        }
        if (destino && CONF.passo) { g.fillStyle = 'rgba(255, 255, 255, 0.25)'; g.fillRect(ox + destino.x * cel + 3, oy + destino.y * cel + 3, cel - 6, cel - 6); }
        cobra.forEach((s, i) => {
          g.fillStyle = i === 0 ? '#facc15' : '#a3e635';
          g.beginPath(); g.arc(ox + (s.x + 0.5) * cel, oy + (s.y + 0.5) * cel, cel * (i === 0 ? 0.45 : 0.38), 0, Math.PI * 2); g.fill();
          if (i === 0) { g.fillStyle = '#111827'; g.beginPath(); g.arc(ox + (s.x + 0.5 + dir.x * 0.15 - dir.y * 0.18) * cel, oy + (s.y + 0.5 + dir.y * 0.15 - dir.x * 0.18) * cel, cel * 0.07, 0, 7); g.arc(ox + (s.x + 0.5 + dir.x * 0.15 + dir.y * 0.18) * cel, oy + (s.y + 0.5 + dir.y * 0.15 + dir.x * 0.18) * cel, cel * 0.07, 0, 7); g.fill(); }
        });
      });
    }
    iniciar();
  }));
  // ======================================================================
  // Jogos extras para fechar 6 blocos em cada sessão
  // ======================================================================

  // 🅱️ Começa com: qual figura começa com a letra
  const INICIAIS = {
    A: [['abelha', '🐝'], ['avião', '✈️'], ['abacaxi', '🍍']], B: [['bola', '⚽'], ['banana', '🍌'], ['boné', '🧢']],
    C: [['casa', '🏠'], ['cachorro', '🐶'], ['carro', '🚗']], D: [['dado', '🎲'], ['dente', '🦷']],
    F: [['foguete', '🚀'], ['flor', '🌸'], ['fogo', '🔥']], G: [['gato', '🐱'], ['girafa', '🦒']],
    L: [['leão', '🦁'], ['lua', '🌙'], ['livro', '📖']], M: [['maçã', '🍎'], ['macaco', '🐒'], ['mão', '✋']],
    P: [['pato', '🦆'], ['peixe', '🐟'], ['pipoca', '🍿']], S: [['sol', '☀️'], ['sapo', '🐸'], ['sorvete', '🍦']],
    U: [['uva', '🍇'], ['urso', '🐻']], V: [['vaca', '🐮'], ['violão', '🎸']]
  };
  // Fases: vogais → consoantes → todas → todas com 4 opções
  const INICIAIS_VOGAIS = {
    A: [['abelha', '🐝'], ['avião', '✈️'], ['abacaxi', '🍍']], E: [['estrela', '⭐'], ['elefante', '🐘'], ['esquilo', '🐿️']],
    I: [['igreja', '⛪'], ['ilha', '🏝️'], ['iogurte', '🥛']], O: [['ovo', '🥚'], ['olho', '👁️'], ['onda', '🌊']], U: [['uva', '🍇'], ['urso', '🐻']]
  };
  const INICIAIS_FASES = [
    INICIAIS_VOGAIS,
    Object.fromEntries(Object.entries(INICIAIS).filter(([l]) => !'AEIOU'.includes(l))),
    Object.assign({}, INICIAIS, INICIAIS_VOGAIS),
    Object.assign({}, INICIAIS, INICIAIS_VOGAIS)
  ];
  K.registrar('inicial', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🅱️ Começa com', nomeJogo: 'Começa com',
      fases: INICIAIS_FASES.length,
      rodada: (i, nivel) => {
        if (i === 0) usadas = [];
        const tabela = INICIAIS_FASES[nivel] || INICIAIS;
        const letra = sortear(Object.keys(tabela), 1, usadas)[0] || escolher(Object.keys(tabela)); usadas.push(letra);
        const certa = escolher(tabela[letra]);
        const outras = sortear(Object.keys(tabela).filter(l => l !== letra), nivel >= 3 ? 3 : 2).map(l => escolher(tabela[l]));
        return {
          fala: `Qual começa com a letra ${letra}?`, elogio: `Isso! ${cap(certa[0])} começa com ${letra}!`,
          prompt: `<div class="kg-big-letter">${letra}</div>`, certa: certa[0], cols: outras.length === 3 ? 2 : 3,
          opcoes: embaralhar([certa, ...outras]).map(([n, e]) => opt(n, cap(n), e))
        };
      }
    });
  });

  // 🔢 Números: toque no número que Nobi falar.
  // Fases: 1 a 5 → 1 a 9 → 1 a 10 com 4 opções → 10 a 20
  const NOME_NUM = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez',
    'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'];
  const FAIXA_NUM = [[1, 5, 2], [1, 9, 2], [1, 10, 3], [10, 20, 3]];
  K.registrar('numeros', () => {
    let usados = [];
    abrirQuiz({
      titulo: '🔢 Números', nomeJogo: 'Números',
      fases: FAIXA_NUM.length,
      rodada: (i, nivel) => {
        if (i === 0) usados = [];
        const [de, ate, nOutros] = FAIXA_NUM[nivel];
        const faixa = [...Array(ate - de + 1)].map((_, k) => de + k);
        const n = sortear(faixa, 1, usados)[0] || escolher(faixa); usados.push(n);
        const outros = sortear(faixa.filter(x => x !== n), nOutros);
        const dica = n <= 10
          ? `<div class="kg-count" style="--cc:${Math.min(n, n > 6 ? 4 : 3)}; --cr:${Math.ceil(n / (n > 6 ? 4 : 3))}">${'<span class="kg-count-item">⭐</span>'.repeat(n)}</div>`
          : '<div class="kg-big-emoji">🔢</div>';
        return {
          fala: `Toque no número ${NOME_NUM[n]}!`, elogio: `Isso! Esse é o ${NOME_NUM[n]}!`,
          prompt: dica, certa: n, cols: outros.length === 3 ? 2 : 3,
          opcoes: embaralhar([n, ...outros]).map(x => ({ id: x, nome: String(x), classe: 'kg-num', html: `<span class="kg-digit">${x}</span>` }))
        };
      }
    });
  });

  // ⚖️ Mais ou Menos: onde tem mais (ou menos) coisas
  const COISAS_MM = [['maçãs', '🍎'], ['estrelas', '⭐'], ['peixinhos', '🐟'], ['bolas', '⚽'], ['flores', '🌸'], ['carrinhos', '🚗']];
  K.registrar('mais_menos', () => abrirQuiz({
    titulo: '⚖️ Mais ou Menos', nomeJogo: 'Mais ou Menos',
    fases: 3,
    rodada: (i, nivel) => {
      const [nome, e] = escolher(COISAS_MM);
      const mais = i % 2 === 0 || i === 4;
      // fase 1: diferença grande (3+) · fase 2: diferença 2 · fase 3: diferença 1 e até 9
      const teto = nivel >= 2 ? 9 : 6, dif = [3, 2, 1][nivel];
      let a = 1 + Math.floor(Math.random() * (teto - 1)), b, tentativas = 0;
      do { b = 1 + Math.floor(Math.random() * teto); tentativas++; } while ((Math.abs(a - b) < dif || (nivel < 2 && Math.abs(a - b) > dif + 2) || a === b) && tentativas < 50);
      if (a === b) b = a + dif;
      const certa = mais ? (a > b ? 'a' : 'b') : (a < b ? 'a' : 'b');
      // mesmo tamanho de figura nos dois lados (senão a figura sozinha parece "maior")
      const mx = Math.max(a, b);
      const grupo = n => `<span class="kg-group" style="--cc:${Math.min(mx, 3)}; --cr:${Math.ceil(mx / 3)}">${`<span>${e}</span>`.repeat(n)}</span>`;
      return {
        fala: mais ? `Onde tem mais ${nome}?` : `Onde tem menos ${nome}?`,
        elogio: mais ? 'Isso! Aqui tem mais!' : 'Isso! Aqui tem menos!',
        prompt: `<div class="kg-big-emoji">${mais ? '➕' : '➖'}</div>`, certa, cols: 2,
        opcoes: [{ id: 'a', nome: String(a), html: grupo(a) }, { id: 'b', nome: String(b), html: grupo(b) }]
      };
    }
  }));

  // 🐘 Grande e Pequeno: toque no maior ou no menor
  const FIG_TAM = ['🐘', '🐻', '🍎', '⭐', '🚗', '🌳', '🐱', '🏠'];
  K.registrar('tamanhos', () => abrirQuiz({
    titulo: '🐘 Grande e Pequeno', nomeJogo: 'Grande e Pequeno',
    fases: 3,
    rodada: (i, nivel) => {
      const e = escolher(FIG_TAM), maior = i % 2 === 0;
      // fase 1: 3 tamanhos bem diferentes · fase 2: 4 tamanhos · fase 3: tamanhos parecidos
      const tam = embaralhar([[0.35, 0.65, 1], [0.35, 0.55, 0.75, 1], [0.6, 0.73, 0.86, 1]][nivel]);
      const certa = String(maior ? tam.indexOf(Math.max(...tam)) : tam.indexOf(Math.min(...tam)));
      return {
        fala: maior ? 'Toque no maior!' : 'Toque no menor!', elogio: maior ? 'Isso! Esse é o maior!' : 'Isso! Esse é o menor!',
        prompt: `<div class="kg-big-emoji">${maior ? '🐘' : '🐭'}</div>`, certa, cols: tam.length === 4 ? 2 : 3,
        opcoes: tam.map((t, k) => ({ id: String(k), nome: 'Figura', html: `<span class="kg-emoji" style="transform:scale(${t})">${e}</span>` }))
      };
    }
  }));

  // 🔴 O que vem depois: completar a sequência
  const PADROES = [['🔴', '🔵'], ['🐶', '🐱'], ['⭐', '🌙'], ['🍎', '🍌'], ['🟡', '🟢']];
  // Fases: AB → AAB → ABC → AABB
  const MOLDES = [[[0, 1, 0, 1, 0], 1], [[0, 0, 1, 0, 0], 1], [[0, 1, 2, 0, 1], 2], [[0, 0, 1, 1, 0], 0]];
  K.registrar('padroes', () => abrirQuiz({
    titulo: '🔴 O que vem?', nomeJogo: 'O que vem',
    fases: MOLDES.length,
    rodada: (i, nivel) => {
      const [x, y] = escolher(PADROES);
      const z = escolher(['🟣', '🐸', '🚗', '🌸'].filter(q => q !== x && q !== y));
      const pecas = [x, y, z];
      const [molde, proxIdx] = MOLDES[nivel];
      const seq = molde.map(k => pecas[k]);
      const prox = pecas[proxIdx];
      const outro = escolher(['🟠', '🐝', '⚽', '🍓'].filter(q => !pecas.includes(q)));
      const ops = nivel >= 2 ? [x, y, z, outro] : [x, y, z];
      return {
        fala: 'O que vem depois? Toque na figura certa!', elogio: 'Isso! Você completou a fila!',
        prompt: `<div class="kg-seq">${seq.map(q => `<span>${q}</span>`).join('')}<span class="kg-seq-q">?</span></div>`,
        certa: prox, cols: ops.length === 4 ? 2 : 3,
        opcoes: embaralhar(ops).map(q => ({ id: q, nome: 'Figura', html: `<span class="kg-emoji">${q}</span>` })),
        aoAcertar: (root, dizer) => { const q = root.querySelector('.kg-seq-q'); if (q) { q.textContent = prox; q.classList.add('cheia'); } dizer('Isso! Você completou a fila!'); return 2000; }
      };
    }
  }));

  // ⛅ Clima: o que usar em cada tempo
  const TEMPOS = [
    { cena: '🌧️', fala: 'Está chovendo! O que a gente leva?', c: opt('guarda', 'Guarda-chuva', '☂️'), e: [opt('oculos', 'Óculos', '🕶️'), opt('bola', 'Bola', '⚽')], elogio: 'Isso! Guarda-chuva para não molhar!' },
    { cena: '🥶', fala: 'Está muito frio! O que a gente veste?', c: opt('casaco', 'Casaco', '🧥'), e: [opt('bermuda', 'Bermuda', '🩳'), opt('sandalia', 'Sandália', '👡')], elogio: 'Isso! Casaco bem quentinho!' },
    { cena: '☀️', fala: 'Está um sol bem forte! O que a gente usa?', c: opt('bone', 'Boné', '🧢'), e: [opt('cachecol', 'Cachecol', '🧣'), opt('luva', 'Luva', '🧤')], elogio: 'Isso! Boné para proteger do sol!' },
    { cena: '🌬️', fala: 'Está ventando muito! O que voa no vento?', c: opt('pipa', 'Pipa', '🪁'), e: [opt('pedra', 'Pedra', '⛰️'), opt('casa', 'Casa', '🏠')], elogio: 'Isso! A pipa voa no vento!' },
    { cena: '🌦️', fala: 'Choveu e o sol apareceu. O que surge no céu?', c: opt('arco', 'Arco-íris', '🌈'), e: [opt('lua', 'Lua', '🌙'), opt('foguete', 'Foguete', '🚀')], elogio: 'Isso! Um arco-íris colorido!' },
    { cena: '❄️', fala: 'Caiu neve! O que a gente pode fazer?', c: opt('boneco', 'Boneco de neve', '⛄'), e: [opt('sorvete', 'Praia', '🏖️'), opt('piscina', 'Piscina', '🏊')], elogio: 'Isso! Um boneco de neve!' }
  ];
  K.registrar('tempo', () => quizBanco({
    titulo: '⛅ Clima', nomeJogo: 'Clima', banco: TEMPOS,
    montar: (q) => ({ fala: q.fala, elogio: q.elogio, prompt: `<div class="kg-big-emoji">${q.cena}</div>`, certa: q.c.id, cols: 3, opcoes: embaralhar([q.c, ...q.e]) })
  }));

  // 👤 Sombras: de quem é essa sombra?
  const SOMBRAS = ['🐘', '🦒', '🐢', '🐇', '🦀', '🐙', '🦋', '🐌', '🚲', '✈️', '🎸', '⚓', '🦕', '🐓'];
  K.registrar('sombras', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '👤 Sombras', nomeJogo: 'Sombras',
      fases: 3,
      rodada: (i, nivel) => {
        if (i === 0) usadas = [];
        // fase 3: bichos parecidos entre si
        const banco = nivel >= 2 ? ['🐶', '🐱', '🐺', '🦊', '🐻', '🐼', '🐰', '🐭', '🦁', '🐯'] : SOMBRAS;
        const c = sortear(banco, 1, usadas)[0] || escolher(banco); usadas.push(c);
        const nOutros = nivel >= 1 ? 3 : 2;
        return {
          fala: 'De quem é essa sombra?', elogio: escolher(['Isso! Achou a sombra!', 'Muito bem, detetive!']),
          prompt: `<div class="kg-holofote"><div class="kg-big-emoji kg-sombra">${c}</div></div>`, certa: c, cols: nOutros === 3 ? 2 : 3,
          opcoes: embaralhar([c, ...sortear(banco, nOutros, [c])]).map(z => ({ id: z, nome: 'Figura', html: `<span class="kg-emoji">${z}</span>` })),
          aoAcertar: (root, dizer) => { const s = root.querySelector('.kg-sombra'); if (s) s.classList.add('revelada'); dizer('Isso! Achou a sombra!'); return 2000; }
        };
      }
    });
  });

  // 🌳 Carimbos: escolhe uma figura e carimba no cenário
  const CARIMBOS = ['🌳', '🏠', '🐶', '🌸', '☀️', '🚗', '🐦', '⭐'];
  K.registrar('carimbos', () => abrirTela('🌳 Carimbos', (root, ctx) => {
    let atual = CARIMBOS[0];
    root.innerHTML = `
      <div class="kg-cena" aria-label="Cenário"></div>
      <div class="kg-palette kg-stamps">
        ${CARIMBOS.map((c, k) => `<button type="button" class="kg-tool kg-stamp${k === 0 ? ' sel' : ''}" data-c="${c}" aria-label="Carimbo">${c}</button>`).join('')}
        <button type="button" class="kg-tool kg-clear" aria-label="Limpar">🗑️</button>
      </div>`;
    const cena = root.querySelector('.kg-cena');
    cena.addEventListener('pointerdown', e => {
      const r = cena.getBoundingClientRect();
      if (cena.children.length > 60) cena.firstChild.remove();
      const s = document.createElement('span');
      s.className = 'kg-carimbo'; s.textContent = atual;
      s.style.left = ((e.clientX - r.left) / r.width * 100) + '%';
      s.style.top = ((e.clientY - r.top) / r.height * 100) + '%';
      cena.appendChild(s); tom(500 + Math.random() * 500, 70);
    });
    root.querySelectorAll('.kg-stamp').forEach(b => b.addEventListener('click', () => {
      root.querySelectorAll('.kg-stamp.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); atual = b.dataset.c; tom(700, 50);
    }));
    root.querySelector('.kg-clear').addEventListener('click', () => { cena.innerHTML = ''; tom(440, 90); falar('Cenário novo!'); });
    falar('Escolha uma figura embaixo e toque na paisagem para carimbar!');
  }));

  // 🎈 Balões: estoure 10 balões que sobem
  K.registrar('baloes', () => abrirTela('🎈 Balões', (root, ctx) => {
    const META = 10, CORES_B = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316', '#ec4899'];
    let raf = 0;
    ctx.aoFechar(() => cancelAnimationFrame(raf));
    function iniciar() {
      cancelAnimationFrame(raf);
      root.className = 'kg-root';
      root.innerHTML = `
        <div class="kg-progress"><span class="kg-progress-fill"></span><span class="kg-progress-coin">🎈</span></div>
        <div class="kg-arena kg-ceu"></div>`;
      const ceu = root.querySelector('.kg-ceu'), fill = root.querySelector('.kg-progress-fill');
      let estouros = 0, fim = false, gerar = 0, t0 = performance.now();
      const baloes = [];
      function novo() {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'kg-balao'; b.setAttribute('aria-label', 'Balão');
        b.style.setProperty('--c', escolher(CORES_B));
        const obj = { el: b, x: 6 + Math.random() * 64, y: 105, v: 9 + Math.random() * 6 };
        b.style.left = obj.x + '%';
        b.addEventListener('pointerdown', e => {
          e.preventDefault();
          if (b.classList.contains('pop')) return;
          b.classList.add('pop'); estouros++; tom(900, 60); ctx.depois(65, () => tom(300, 90));
          fill.style.width = Math.min(100, estouros / META * 100) + '%';
          ctx.depois(300, () => b.remove());
          if (estouros >= META && !fim) { fim = true; cancelAnimationFrame(raf); confete(); ctx.depois(800, () => ctx.fim(root, { nomeJogo: 'Balões', fala: 'Você estourou todos os balões!', deNovo: iniciar })); }
          else if (estouros % 3 === 0) falar(escolher(['Pou!', 'Boa!', 'Mais um!']));
        });
        ceu.appendChild(b); baloes.push(obj);
      }
      function passo(t) {
        if (!ctx.vivo() || fim) return;
        const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
        gerar -= dt;
        if (gerar <= 0) { gerar = 0.9 + Math.random() * 0.6; novo(); }
        for (let k = baloes.length - 1; k >= 0; k--) {
          const o = baloes[k]; o.y -= o.v * dt;
          o.el.style.top = o.y + '%';
          if (o.y < -25 || !o.el.isConnected) { o.el.remove(); baloes.splice(k, 1); }
        }
        raf = requestAnimationFrame(passo);
      }
      falar('Estoure os balões! Toque neles!');
      raf = requestAnimationFrame(passo);
    }
    iniciar();
  }));
  // ======================================================================
  // 🎁 LOJA (4 anos): prêmios cadastrados pelos pais + coisas para Nobi
  // ======================================================================
  const escHtml = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fotoSegura = u => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) ? u : '');
  // Três palavras, sem parar no meio: "Quarto Castelo dos Cavaleiros" vira "Quarto Castelo", e não "Quarto Castelo dos"
  const nomeCurto = n => String(n || '').replace(/^[^\p{L}]+/u, '').split(/\s+/).slice(0, 3).join(' ')
    .replace(/(\s+(de|do|da|dos|das|e|com|para|em|no|na|a|o|&))+$/i, '');
  // 🪙 não existe nos Android antigos (aparece um quadradinho com x): usa a moeda desenhada do topo
  const MOEDA = '<img class="kg-coin" src="/static/ui/star_coin.svg" alt="moedas" draggable="false" />';
  const getJson = url => fetch(url, { cache: 'no-store' }).then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
  const postJson = (url, corpo) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then(r => r.json());
  let _lojaSaldoUltimo = null;
  let _lojaPremiosUltimos = [];
  let _lojaJarvisUltimos = [];
  let _lojaPedidosUltimos = [];
  let _missoesUltimas = null;

  K.registrar('loja', () => abrirTela('🎁 Loja', (root, ctx) => {
    root.classList.add('kg-loja');
    const noTopo = parseInt((document.getElementById('pote-fichas-val') || {}).textContent, 10); // o número que a criança acabou de ver
    let aba = 'premios', pagina = 0, saldo = Number.isFinite(noTopo) ? noTopo : (_lojaSaldoUltimo || 0);
    let premios = _lojaPremiosUltimos.slice(), jarvis = _lojaJarvisUltimos.slice(), pedidos = _lojaPedidosUltimos.slice();
    let paginas = 1, saldoVisto = _lojaSaldoUltimo, erroRede = false;
    const FX = window.NobiEfeitos || null;
    const temPagina = lado => pagina + lado >= 0 && pagina + lado < paginas;
    function virar(lado) {
      tom(lado > 0 ? 784 : 523, 60);
      pagina += lado;
      lista();
      if (FX) FX.entrar(root.querySelector('.kg-vitrine'), lado);
    }
    if (FX) FX.virarComDedo(root, { alvo: () => root.querySelector('.kg-vitrine'), tem: temPagina, ir: virar });
    const quantoFalta = n => (n === 1 ? 'Falta só uma moeda!' : `Faltam ${n}!`);

    // Três abas: prêmios dos pais, coisas de vestir (e lanches) e os quartos, que aparecem com a foto de verdade
    const ehQuarto = it => it.categoria === 'tema';
    const caraDeNobi = () => ({ gato: '🐱', dino: '🦖', unicornio: '🦄' })[document.documentElement.getAttribute('data-mascote')] || '🤖';
    const porPagina = () => (aba === 'quartos' ? 4 : 6); // o quarto é uma foto grande
    const itensDaAba = () => (aba === 'premios' ? premios : jarvis.filter(x => ehQuarto(x) === (aba === 'quartos')));
    function figura(item, classe) {
      if (ehQuarto(item)) return `<img class="${classe} kg-foto kg-quarto" src="/static/mobile/quartos/${encodeURIComponent(item.id)}.svg" alt="" draggable="false" />`;
      if (item.surpresa && !item.revelado) return `<span class="${classe} kg-surpresa">🎁</span>`;
      const foto = fotoSegura(item.imagem);
      return foto ? `<img class="${classe} kg-foto" src="${foto}" alt="" draggable="false" />` : `<span class="${classe}">${escHtml(item.icone || '🎁')}</span>`;
    }
    const nomeFalado = it => (it.surpresa && !it.revelado) ? 'uma surpresa' : nomeCurto(aba === 'premios' ? it.titulo : it.nome);

    async function carregar() {
      const [st, p, j, r] = await Promise.allSettled([
        getJson('/api/fichas/status'),
        getJson('/api/fichas/loja'),
        getJson('/api/pet/acessorios'),
        getJson('/api/familia/resgates')
      ]);
      if (st.status === 'fulfilled' && st.value && st.value.saldo !== undefined) {
        saldo = Number(st.value.saldo || 0);
        _lojaSaldoUltimo = saldo;
      }
      if (p.status === 'fulfilled' && Array.isArray(p.value)) {
        premios = p.value.filter(x => (x.tipo || 'REAL') === 'REAL');
        _lojaPremiosUltimos = premios.slice();
      }
      if (j.status === 'fulfilled' && j.value && Array.isArray(j.value.acessorios)) {
        const ordem = { comida: 0 };
        jarvis = j.value.acessorios.slice().sort((a, b) => (ordem[a.categoria] ?? 1) - (ordem[b.categoria] ?? 1) || a.custo_fichas - b.custo_fichas);
        _lojaJarvisUltimos = jarvis.slice();
      }
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        pedidos = r.value.slice();
        _lojaPedidosUltimos = pedidos.slice();
      }
      erroRede = [st, p, j].some(res => res.status !== 'fulfilled');
      if (!erroRede) chamar('atualizarPoteVisual');
    }

    function topo() {
      const pend = pedidos.filter(x => x.status === 'PENDENTE').length;
      return `
        <div class="kg-loja-top">
          <div class="kg-moedas" aria-label="Minhas moedas">${MOEDA} <b>${saldo}</b></div>
          <button type="button" class="kg-pedidos-btn" aria-label="Meus pedidos">📦${pend ? `<i>${pend}</i>` : ''}</button>
        </div>
        <div class="kg-abas">
          <button type="button" class="kg-aba${aba === 'premios' ? ' on' : ''}" data-aba="premios">🎁 <span>Prêmios</span></button>
          <button type="button" class="kg-aba${aba === 'jarvis' ? ' on' : ''}" data-aba="jarvis">${caraDeNobi()} <span>Nobi</span></button>
          <button type="button" class="kg-aba${aba === 'quartos' ? ' on' : ''}" data-aba="quartos">🏠 <span>Quartos</span></button>
        </div>`;
    }
    function ligarTopo() {
      root.querySelectorAll('.kg-aba').forEach(b => b.addEventListener('click', () => {
        if (aba === b.dataset.aba) return;
        aba = b.dataset.aba; pagina = 0; tom(700, 60);
        falar(aba === 'premios' ? 'Prêmios! Coisas de verdade para você!' : aba === 'quartos' ? 'Quartos novos para Nobi!' : 'Coisas para Nobi!');
        lista();
        carregar().then(() => { if (ctx.vivo()) lista(); }); // dados frescos (roupa vestida, saldo)
      }));
      root.querySelector('.kg-pedidos-btn').addEventListener('click', () => { tom(660, 60); verPedidos(); });
      if (FX && saldoVisto !== null && saldoVisto !== saldo) FX.pulsar(root.querySelector('.kg-moedas'));
      saldoVisto = saldo;
    }

    function lista() {
      const itens = itensDaAba();
      const cabem = porPagina();
      const total = Math.max(1, Math.ceil(itens.length / cabem));
      paginas = total;
      pagina = Math.max(0, Math.min(total - 1, pagina));
      const pag = itens.slice(pagina * cabem, (pagina + 1) * cabem);
      const usando = aba === 'premios' ? [] : itens.filter(x => x.equipado);
      const rotuloTirar = aba === 'quartos' ? 'Tirar o quarto de Nobi' : (usando.length > 1 ? 'Tirar tudo de Nobi' : 'Tirar a roupa de Nobi');
      const avisoAcordando = erroRede ? `
        <div class="kg-vazio kg-acordando">
          <span>⏳</span>
          <b>Espera um pouquinho, estou acordando!</b>
          <button type="button" class="kg-big kg-tentar-novo"><span>🔄</span><span>Tentar de novo</span></button>
        </div>` : '';
      root.innerHTML = topo() + avisoAcordando + (usando.length ? `
        <button type="button" class="kg-tirar-tudo"><span>${aba === 'quartos' ? '🏠' : '👕'}</span><span>${rotuloTirar}</span></button>` : '') + (itens.length ? `
        <div class="kg-vitrine${aba === 'quartos' ? ' kg-so-quartos' : ''}">
          ${pag.map((it, k) => {
            const pode = saldo >= it.custo_fichas;
            const vestido = aba !== 'premios' && it.equipado;
            const quase = !pode && saldo >= it.custo_fichas * 0.75; // falta pouco: a barra chama para juntar o resto
            return `<button type="button" class="kg-produto${pode ? ' pode' : ''}${quase ? ' quase' : ''}${vestido ? ' vestido' : ''}" data-k="${k}" aria-label="${escHtml(it.titulo || it.nome)}">
              ${figura(it, 'kg-produto-fig')}
              <span class="kg-preco">${MOEDA} ${it.custo_fichas}</span>
              ${vestido ? '<span class="kg-selo">✓</span>' : ''}
              ${it.tempo_minutos ? `<span class="kg-selo-tempo">⏱️ ${it.tempo_minutos}</span>` : ''}
              <span class="kg-barra"><span style="width:${Math.min(100, Math.round(saldo / it.custo_fichas * 100))}%"></span></span>
            </button>`;
          }).join('')}
          ${'<span class="kg-produto-vazio"></span>'.repeat(cabem - pag.length)}
        </div>
        ${total > 1 ? `<div class="kg-pager">
          <button type="button" class="kg-pager-btn" data-d="-1" aria-label="Voltar" ${pagina === 0 ? 'disabled' : ''}>⬅️</button>
          <div class="kg-pager-dots">${Array.from({ length: total }, (_, k) => `<span class="${k === pagina ? 'on' : ''}"></span>`).join('')}</div>
          <button type="button" class="kg-pager-btn" data-d="1" aria-label="Mais" ${pagina === total - 1 ? 'disabled' : ''}>➡️</button>
        </div>` : ''}` : (erroRede ? '' : `
        <div class="kg-vazio"><span>🎁</span><b>${aba === 'premios' ? 'Peça para o papai ou a mamãe colocar prêmios na loja!' : 'Nada aqui ainda.'}</b></div>`));
      ligarTopo();
      const btnTentar = root.querySelector('.kg-tentar-novo');
      if (btnTentar) btnTentar.addEventListener('click', () => {
        btnTentar.disabled = true;
        tom(660, 60);
        carregar().then(() => {
          if (!ctx.vivo()) return;
          lista();
          if (erroRede) falar('Espera um pouquinho, estou acordando!');
          else falar(`Você tem ${moedas(saldo)}. Toque num prêmio!`);
        });
      });
      root.querySelectorAll('.kg-produto').forEach(b => b.addEventListener('click', () => {
        tom(760, 60);
        const deOnde = b.querySelector('.kg-produto-fig').getBoundingClientRect();
        detalhe(pag[+b.dataset.k]);
        if (FX) FX.crescerDe(root.querySelector('.kg-detalhe-fig'), deOnde); // é o mesmo prêmio, só que maior
      }));
      root.querySelectorAll('.kg-pager-btn').forEach(b => b.addEventListener('click', () => virar(+b.dataset.d)));
      const tt = root.querySelector('.kg-tirar-tudo');
      if (tt) tt.addEventListener('click', () => tirarRoupa(aba === 'quartos' ? usando[0] : null, tt));
    }

    // 👕 Tirar uma peça, o quarto ou toda a roupa (o quarto fica): volta para o armário, pode usar de novo depois
    async function tirarRoupa(it, botao) {
      if (botao) botao.disabled = true;
      try { await postJson('/api/pet/acessorio/desequipar', it ? { item_id: it.id } : { so_roupa: true }); } catch (e) {}
      if (!ctx.vivo()) return;
      await carregar();
      if (!ctx.vivo()) return;
      getJson('/api/pet/status').then(d => chamar('atualizarStatusPou', d && (d.status || d))).catch(() => {});
      tom(660, 80); ctx.depois(90, () => tom(523, 120));
      falar(it ? `Pronto! Tirei ${nomeCurto(it.nome)}. Fica guardado no armário!` : 'Pronto! Tirei tudo de Nobi. Fica guardado no armário!');
      lista();
    }

    function detalhe(it) {
      const pode = saldo >= it.custo_fichas;
      const falta = it.custo_fichas - saldo;
      const ehJarvis = aba !== 'premios';
      const ehComida = ehJarvis && it.categoria === 'comida';
      const jaTem = ehJarvis && !ehComida && it.comprado;
      root.innerHTML = topo() + `
        <div class="kg-detalhe">
          <div class="kg-detalhe-fig">${figura(it, 'kg-detalhe-img')}</div>
          <div class="kg-detalhe-preco">${MOEDA} ${it.custo_fichas}</div>
          ${pode || jaTem ? '' : `<div class="kg-falta">${'<span class="kg-falta-moeda"></span>'.repeat(Math.min(10, falta))}${falta > 10 ? '<b>…</b>' : ''}</div>`}
        </div>
        <div class="kg-detalhe-acoes">
          <button type="button" class="kg-big kg-voltar"><span>⬅️</span><span>Voltar</span></button>
          ${jaTem
            ? (it.equipado
              ? `<button type="button" class="kg-big kg-tirar"><span>👋</span><span>Tirar</span></button>`
              : `<button type="button" class="kg-big kg-comprar"><span>${ehQuarto(it) ? '🏠' : '👕'}</span><span>${ehQuarto(it) ? 'Usar' : 'Vestir'}</span></button>`)
            : pode
              ? `<button type="button" class="kg-big kg-comprar"><span>${ehComida ? '🍽️' : '🛒'}</span><span>${ehComida ? 'Dar' : 'Comprar'}</span></button>`
              : `<button type="button" class="kg-big kg-ganhar"><span>🎮</span><span>Ganhar</span></button>`}
        </div>`;
      ligarTopo();
      const nome = nomeFalado(it);
      const tempoTxt = it.tempo_minutos ? `${it.tempo_minutos} minutos a mais de ${it.tempo_alvo === 'desenhos' ? 'desenho' : 'tela'}` : '';
      if (jaTem) falar(it.equipado ? `Nobi está usando ${nome}. Quer tirar?` : (ehQuarto(it) ? `Você já tem o ${nome}. Quer usar?` : `Você já tem ${nome}. Quer vestir em Nobi?`));
      else if (tempoTxt && pode) falar(`${cap(tempoTxt)} custa ${moedas(it.custo_fichas)}. Você tem ${saldo}. Quer comprar?`);
      else if (tempoTxt) falar(`${cap(tempoTxt)} custa ${moedas(it.custo_fichas)}. ${quantoFalta(falta)} Vamos jogar para ganhar mais moedas!`);
      else if (pode) falar(`${cap(nome)} custa ${moedas(it.custo_fichas)}. Você tem ${saldo}. Quer comprar?`);
      else falar(`${cap(nome)} custa ${moedas(it.custo_fichas)}. ${quantoFalta(falta)} Vamos jogar para ganhar mais moedas!`);
      root.querySelector('.kg-voltar').addEventListener('click', () => { tom(523, 60); lista(); });
      const g = root.querySelector('.kg-ganhar');
      if (g) g.addEventListener('click', () => { tom(700, 60); chamar('voltarTelaModal'); setTimeout(() => window.KidAppShell && window.KidAppShell.abrirJogos(), 350); });
      const c = root.querySelector('.kg-comprar');
      if (c) c.addEventListener('click', () => comprar(it, c));
      const t = root.querySelector('.kg-tirar');
      if (t) t.addEventListener('click', () => tirarRoupa(it, t));
    }

    async function comprar(it, botao) {
      if (botao.disabled) return;
      botao.disabled = true;
      const ehJarvis = aba !== 'premios';
      let r;
      try {
        r = ehJarvis ? await postJson('/api/pet/acessorio/comprar', { item_id: it.id })
                     : await postJson('/api/fichas/resgatar', { item_id: it.id });
      } catch (e) { r = { sucesso: false }; }
      if (!ctx.vivo()) return;
      if (!r || !r.sucesso) {
        botao.disabled = false; tom(220, 160);
        falar((r && r.motivo === 'tempo_limite' && r.mensagem) || 'Ops! Não deu certo agora. Tente de novo.');
        return;
      }
      await carregar();
      if (!ctx.vivo()) return;
      getJson('/api/pet/status').then(d => chamar('atualizarStatusPou', d && (d.status || d))).catch(() => {});
      comemorar(it, ehJarvis);
    }

    function comemorar(it, ehJarvis) {
      const revelado = Object.assign({}, it, { revelado: true });
      const ehComida = ehJarvis && it.categoria === 'comida';
      const daParaVer = ehJarvis && !ehComida; // roupa e quarto aparecem no Início: um toque leva até lá
      root.innerHTML = `
        <div class="kg-comprou">
          <div class="kg-comprou-fig${it.surpresa ? ' abrindo' : ''}">${figura(it.surpresa ? it : revelado, 'kg-detalhe-img')}</div>
          <div class="kg-end-actions">
            ${daParaVer ? `<button type="button" class="kg-big kg-ver-nobi"><span>${caraDeNobi()}</span><span>Ver Nobi</span></button>` : ''}
            ${ehJarvis || it.tempo_minutos ? '' : '<button type="button" class="kg-big kg-ver-pedidos"><span>📦</span><span>Pedidos</span></button>'}
            <button type="button" class="kg-big kg-again"><span>🛍️</span><span>Loja</span></button>
          </div>
        </div>`;
      tom(523, 120); ctx.depois(140, () => tom(659, 120)); ctx.depois(280, () => tom(784, 120)); ctx.depois(420, () => tom(1047, 260));
      confete(); ctx.depois(500, confete);
      if (it.surpresa) {
        falar('Uma surpresa! Vamos abrir!');
        ctx.depois(1600, () => {
          const f = root.querySelector('.kg-comprou-fig');
          if (f) { f.classList.remove('abrindo'); f.innerHTML = figura(revelado, 'kg-detalhe-img'); if (FX) FX.revelar(f); }
          confete();
          falar(`É ${nomeCurto(it.titulo)}! Peça para o papai ou a mamãe te entregar!`);
        });
      } else if (it.tempo_minutos) falar(`Oba! Você ganhou ${it.tempo_minutos} minutos a mais de ${it.tempo_alvo === 'desenhos' ? 'desenho' : 'tela'}! Já está liberado!`);
      else if (ehComida) falar('Nham nham! Nobi adorou o lanchinho!');
      else if (ehJarvis && ehQuarto(it)) falar('Que lindo! O quarto de Nobi mudou! Vamos ver?');
      else if (ehJarvis) falar('Que lindo! Nobi ficou cheio de estilo! Vamos ver?');
      else falar(`Você comprou ${nomeCurto(it.titulo)}! Agora peça para o papai ou a mamãe te entregar!`);
      const vp = root.querySelector('.kg-ver-pedidos');
      if (vp) vp.addEventListener('click', () => { tom(660, 60); verPedidos(); });
      const vn = root.querySelector('.kg-ver-nobi');
      if (vn) vn.addEventListener('click', () => { tom(784, 80); chamar('voltarTelaModal'); });
      root.querySelector('.kg-again').addEventListener('click', () => { tom(660, 60); lista(); });
    }

    function verPedidos() {
      const lst = pedidos.slice(0, 6);
      root.innerHTML = topo() + (lst.length ? `
        <div class="kg-pedidos">${lst.map(x => `
          <div class="kg-pedido ${x.status === 'PENDENTE' ? 'espera' : 'ok'}">
            ${fotoSegura(x.imagem) ? `<img class="kg-pedido-fig kg-foto" src="${x.imagem}" alt="" draggable="false" />` : `<span class="kg-pedido-fig">${escHtml(x.icone || '🎁')}</span>`}
            <span class="kg-pedido-status">${x.status === 'PENDENTE' ? '⏳' : '✅'}</span>
          </div>`).join('')}</div>` : `<div class="kg-vazio"><span>📦</span><b>Você ainda não comprou nada.</b></div>`) + `
        <div class="kg-detalhe-acoes"><button type="button" class="kg-big kg-voltar"><span>⬅️</span><span>Loja</span></button></div>`;
      ligarTopo();
      const pend = pedidos.filter(x => x.status === 'PENDENTE').length;
      falar(pend ? `Você tem ${pend === 1 ? 'um presente esperando' : pend + ' presentes esperando'} o papai ou a mamãe entregar. O relógio mostra o que está esperando, e o certinho é o que já chegou!` : 'Aqui aparecem as coisas que você comprou!');
      root.querySelector('.kg-voltar').addEventListener('click', () => { tom(523, 60); lista(); });
    }

    root.innerHTML = '<div class="kg-vazio"><span>🛍️</span></div>';
    carregar().then(() => {
      if (!ctx.vivo()) return;
      lista();
      falar(erroRede ? 'Espera um pouquinho, estou acordando!' : `Boas-vindas à loja! Você tem ${moedas(saldo)}. Toque num prêmio!`);
    });
  }));
  // ======================================================================
  // 🔢 JOGOS DE NÚMEROS COM JEITOS DIFERENTES DE BRINCAR
  // ======================================================================
  const POR_EXTENSO = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez',
    'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'];
  const topoFase = (fase, total, feitos) => `
    <div class="kg-top">
      <div class="kg-fase" aria-label="Fase ${fase + 1}"><span>🏅</span><b>${fase + 1}</b></div>
      <div class="kg-stars">${Array.from({ length: total }, (_, k) => `<span class="kg-star${k < feitos ? ' on' : ''}">★</span>`).join('')}</div>
      <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
    </div>`;
  function fimComFase(ctx, root, nomeJogo, fase, totalFases, reiniciar) {
    const subiu = fase < totalFases - 1;
    if (subiu) M.salvarFase(nomeJogo, fase + 1);
    ctx.fim(root, {
      nomeJogo, estrelas: 5,
      fala: subiu ? `Muito bem! Você passou para a fase ${fase + 2}! Vai ficar um pouquinho mais difícil!` : 'Você terminou todas as fases! Que estrela dos números!',
      deNovo: reiniciar
    });
  }

  // 🎈 Balões de números: estoure o balão com o número que Nobi pedir
  // Fases: 1–5 · 1–9 · 1–10 (mais rápido) · 10–20
  const FASES_BALNUM = [[1, 5, 9], [1, 9, 10], [1, 10, 13], [10, 20, 11]];
  K.registrar('balao_num', () => abrirTela('🎈 Balões de Números', (root, ctx) => {
    const CORES_B = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316', '#ec4899'];
    let raf = 0;
    ctx.aoFechar(() => cancelAnimationFrame(raf));
    function iniciar() {
      cancelAnimationFrame(raf);
      const fase = Math.min(FASES_BALNUM.length - 1, M.lerFase('Balões de Números'));
      const [de, ate, vel] = FASES_BALNUM[fase];
      const faixa = Array.from({ length: ate - de + 1 }, (_, k) => de + k);
      let acertos = 0, alvo = 0, fim = false, gerar = 0, desdeAlvo = 0, t0 = performance.now();
      const baloes = [];
      root.className = 'kg-root kg-balnum';
      root.innerHTML = topoFase(fase, 5, 0) + `
        <div class="kg-balnum-alvo"><span>Estoure o</span><b class="kg-digit"></b></div>
        <div class="kg-arena kg-ceu"></div>`;
      const ceu = root.querySelector('.kg-ceu'), alvoEl = root.querySelector('.kg-balnum-alvo b');
      const pedir = () => falar(`Estoure o balão ${POR_EXTENSO[alvo]}!`);
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); pedir(); });
      function novoAlvo() { alvo = escolher(faixa.filter(x => x !== alvo)); alvoEl.textContent = alvo; desdeAlvo = 0; pedir(); }
      function novoBalao() {
        // o número pedido aparece a cada 2 ou 3 balões, para nunca demorar
        desdeAlvo++;
        const n = (desdeAlvo >= 2 && Math.random() < 0.6) || desdeAlvo >= 3 ? alvo : escolher(faixa.filter(x => x !== alvo));
        if (n === alvo) desdeAlvo = 0;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'kg-balao kg-balao-num'; b.setAttribute('aria-label', 'Balão ' + n);
        b.style.setProperty('--c', escolher(CORES_B));
        b.innerHTML = `<b>${n}</b>`;
        const o = { el: b, n, x: 6 + Math.random() * 70, y: 105, v: vel + Math.random() * 4 };
        b.style.left = o.x + '%';
        b.addEventListener('pointerdown', e => {
          e.preventDefault();
          if (fim || b.classList.contains('pop')) return;
          if (o.n === alvo) {
            b.classList.add('pop'); acertos++; tom(900, 60); ctx.depois(70, () => tom(1200, 90));
            setTimeout(() => b.remove(), 300);
            root.querySelectorAll('.kg-star').forEach((st, i) => st.classList.toggle('on', i < acertos));
            if (acertos >= 5) { fim = true; confete(); ctx.depois(900, () => fimComFase(ctx, root, 'Balões de Números', fase, FASES_BALNUM.length, iniciar)); }
            else { falar(escolher(['Isso!', 'Pou! Acertou!', 'Muito bem!'])); ctx.depois(900, novoAlvo); }
          } else {
            tom(220, 120); b.classList.remove('kg-shake'); void b.offsetWidth; b.classList.add('kg-shake');
            falar(`Esse é o ${POR_EXTENSO[o.n]}. Procure o ${POR_EXTENSO[alvo]}!`);
          }
        });
        ceu.appendChild(b); baloes.push(o);
      }
      function passo(t) {
        if (!ctx.vivo() || fim) return;
        const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
        gerar -= dt;
        if (gerar <= 0) { gerar = 1.1 + Math.random() * 0.5; novoBalao(); }
        for (let k = baloes.length - 1; k >= 0; k--) {
          const o = baloes[k]; o.y -= o.v * dt; o.el.style.top = o.y + '%';
          if (o.y < -25 || !o.el.isConnected) { o.el.remove(); baloes.splice(k, 1); }
        }
        raf = requestAnimationFrame(passo);
      }
      novoAlvo();
      raf = requestAnimationFrame(passo);
    }
    iniciar();
  }));

  // 🧺 Cesta: coloque a quantidade certa de frutas na cesta e aperte Pronto
  // Fases: até 3 · até 5 · até 8 · até 10
  const TETO_CESTA = [3, 5, 8, 10];
  const FRUTAS_CESTA = [['maçãs', '🍎', 1], ['bananas', '🍌', 1], ['morangos', '🍓', 0], ['laranjas', '🍊', 1], ['uvas', '🍇', 1], ['peras', '🍐', 1]];
  K.registrar('cesta', () => abrirTela('🧺 Cesta', (root, ctx) => {
    function iniciar() {
      const fase = Math.min(TETO_CESTA.length - 1, M.lerFase('Cesta'));
      let rodada = 0;
      root.className = 'kg-root kg-cesta-root';
      function montar() {
        const [nome, e, fem] = escolher(FRUTAS_CESTA);
        const alvo = 1 + Math.floor(Math.random() * TETO_CESTA[fase]);
        const noPe = Math.min(12, Math.max(alvo + 2, TETO_CESTA[fase] + 1));
        let naCesta = 0, travado = false;
        const ext = n => (fem && n === 1 ? 'uma' : fem && n === 2 ? 'duas' : POR_EXTENSO[n]);
        root.innerHTML = topoFase(fase, 5, rodada) + `
          <div class="kg-cesta-pedido"><span>Coloque</span><b class="kg-digit">${alvo}</b><span class="kg-cesta-fruta">${e}</span></div>
          <div class="kg-cesta-arvore">${Array.from({ length: noPe }, () => `<button type="button" class="kg-fruta" aria-label="Fruta">${e}</button>`).join('')}</div>
          <div class="kg-cesta"><div class="kg-cesta-dentro"></div><span class="kg-cesta-n">0</span></div>
          <button type="button" class="kg-big kg-cesta-pronto"><span>✓</span><span>Pronto</span></button>`;
        const dentro = root.querySelector('.kg-cesta-dentro'), contador = root.querySelector('.kg-cesta-n');
        const pedir = () => falar(`Coloque ${ext(alvo)} ${alvo === 1 ? nome.replace(/s$/, '') : nome} na cesta! Toque nas frutas.`);
        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); pedir(); });
        const atualizar = () => { contador.textContent = naCesta; };
        root.querySelectorAll('.kg-fruta').forEach(f => f.addEventListener('click', () => {
          if (travado || f.classList.contains('usada')) return;
          f.classList.add('usada'); naCesta++; atualizar();
          const na = document.createElement('button'); na.type = 'button'; na.className = 'kg-fruta-cesta'; na.textContent = e; na.setAttribute('aria-label', 'Tirar fruta');
          na.addEventListener('click', () => { if (travado) return; na.remove(); f.classList.remove('usada'); naCesta--; atualizar(); tom(330, 60); falar(ext(naCesta) || 'zero'); });
          dentro.appendChild(na);
          tom(440 + naCesta * 50, 80); falar(ext(naCesta));
        }));
        root.querySelector('.kg-cesta-pronto').addEventListener('click', () => {
          if (travado) return;
          if (naCesta === alvo) {
            travado = true; rodada++;
            root.querySelectorAll('.kg-star').forEach((st, i) => st.classList.toggle('on', i < rodada));
            root.querySelector('.kg-cesta').classList.add('kg-pop-miss');
            tom(523, 90); ctx.depois(110, () => tom(784, 110)); ctx.depois(230, () => tom(1047, 160)); confete();
            falar(`Isso! ${cap(ext(alvo))} ${alvo === 1 ? nome.replace(/s$/, '') : nome}! Muito bem!`);
            ctx.depois(2300, () => (rodada >= 5 ? fimComFase(ctx, root, 'Cesta', fase, TETO_CESTA.length, iniciar) : montar()));
          } else {
            tom(220, 140);
            const cesta = root.querySelector('.kg-cesta'); cesta.classList.remove('kg-shake'); void cesta.offsetWidth; cesta.classList.add('kg-shake');
            falar(naCesta > alvo ? `Tem ${ext(naCesta)}. Precisa de ${ext(alvo)}. Tire ${naCesta - alvo === 1 ? 'uma' : ext(naCesta - alvo)} da cesta!`
              : `Tem ${ext(naCesta) || 'zero'}. Precisa de ${ext(alvo)}. Coloque mais ${alvo - naCesta === 1 ? 'uma' : ext(alvo - naCesta)}!`);
          }
        });
        pedir();
      }
      montar();
    }
    iniciar();
  }));

  // 📏 Em ordem: toque do menor para o maior
  // Fases: 3 tamanhos · 4 tamanhos · números 1–5 · números até 10 (5 cartões)
  const FIG_ORDEM = ['🐘', '🐻', '🍎', '⭐', '🚗', '🌳', '🐱', '🏠', '🐢'];
  K.registrar('ordem', () => abrirTela('📏 Em ordem', (root, ctx) => {
    function iniciar() {
      const fase = Math.min(3, M.lerFase('Em ordem'));
      let rodada = 0;
      root.className = 'kg-root';
      function montar() {
        const numeros = fase >= 2;
        const qtd = [3, 4, 4, 5][fase];
        let valores;
        if (numeros) {
          const teto = fase === 2 ? 5 : 10;
          valores = sortear(Array.from({ length: teto }, (_, k) => k + 1), qtd).sort((a, b) => a - b);
        } else valores = [0.4, 0.6, 0.8, 1].slice(4 - qtd);
        const e = escolher(FIG_ORDEM);
        const cartas = embaralhar(valores.map((v, ordem) => ({ v, ordem })));
        let prox = 0, travado = false;
        root.innerHTML = topoFase(fase, 5, rodada) + `
          <div class="kg-ordem-fila">${valores.map((_, k) => `<span class="kg-ordem-vaga" data-k="${k}"></span>`).join('')}</div>
          <div class="kg-ordem" style="--n:${qtd}">${cartas.map((c, k) => `
            <button type="button" class="kg-ordem-carta" data-o="${c.ordem}" aria-label="Figura">
              ${numeros ? `<span class="kg-digit">${c.v}</span>` : `<span class="kg-emoji" style="transform:scale(${c.v})">${e}</span>`}
            </button>`).join('')}</div>`;
        const pedir = () => falar(numeros ? 'Toque nos números do menor para o maior!' : 'Toque do menor para o maior!');
        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); pedir(); });
        root.querySelectorAll('.kg-ordem-carta').forEach(b => b.addEventListener('click', () => {
          if (travado || b.classList.contains('feita')) return;
          if (+b.dataset.o === prox) {
            b.classList.add('feita');
            const vaga = root.querySelector(`.kg-ordem-vaga[data-k="${prox}"]`);
            vaga.innerHTML = b.innerHTML; vaga.classList.add('cheia');
            tom(440 + prox * 110, 100);
            if (numeros) falar(POR_EXTENSO[valores[prox]]);
            prox++;
            if (prox === qtd) {
              travado = true; rodada++;
              root.querySelectorAll('.kg-star').forEach((st, i) => st.classList.toggle('on', i < rodada));
              confete(); falar(escolher(['Isso! Tudo em ordem!', 'Muito bem! Do menor para o maior!']));
              ctx.depois(2000, () => (rodada >= 5 ? fimComFase(ctx, root, 'Em ordem', fase, 4, iniciar) : montar()));
            }
          } else {
            tom(220, 120); b.classList.remove('kg-shake'); void b.offsetWidth; b.classList.add('kg-shake');
            falar(numeros ? 'Ainda não! Procure o menor número.' : 'Ainda não! Procure o menor.');
          }
        }));
        pedir();
      }
      montar();
    }
    iniciar();
  }));

  // ======================================================================
  // 📋 MISSÕES (4 anos): cartões grandes, Nobi lê, "✓ Fiz!" ganha moedas
  // ======================================================================
  // Missões que têm uma brincadeira ligada (ex.: escovar → jogo do Limpinho)
  const LIGACOES_MISSAO = [[/dente|escov/i, 'higiene'], [/fruta|salada|comer|prato/i, 'comer_bem'], [/livro|ler\b|leitura/i, 'historias']];
  K.registrar('missoes', () => abrirTela('📋 Missões', (root, ctx) => {
    root.classList.add('kg-missoes');
    let missoes = Array.isArray(_missoesUltimas) ? _missoesUltimas.slice() : [];
    let erroRede = false;
    function progresso() {
      const feitas = missoes.filter(m => m.cumprida).length;
      const abertas = missoes.filter(m => !m.cumprida && !m.aguardando_aprovacao).length;
      return `<div class="kg-miss-prog" aria-label="${feitas} de ${missoes.length} missões">
        ${missoes.map(m => `<span class="${m.cumprida ? 'on' : (m.aguardando_aprovacao ? 'esp' : (abertas === 1 ? 'ultima' : ''))}">${m.cumprida ? '★' : (m.aguardando_aprovacao ? '⏳' : '☆')}</span>`).join('')}
      </div>`;
    }
    function atualizarSeloTopo() {
      if (erroRede && !Array.isArray(_missoesUltimas)) return;
      const faltamAcao = missoes.filter(x => !x.cumprida && !x.aguardando_aprovacao).length;
      chamar('atualizarBadgeMissoesTop', faltamAcao, missoes.length);
      if (faltamAcao === 0) {
        const av = document.getElementById('kid-aviso-missao');
        if (av) av.remove();
      }
    }
    function desenhar() {
      const todas = missoes.length && missoes.every(m => m.cumprida);
      atualizarSeloTopo();
      const avisoAcordando = erroRede ? `
        <div class="kg-vazio kg-acordando">
          <span>⏳</span>
          <b>Espera um pouquinho, estou acordando!</b>
          <button type="button" class="kg-big kg-tentar-novo"><span>🔄</span><span>Tentar de novo</span></button>
        </div>` : '';
      root.innerHTML = (erroRede && !missoes.length ? '' : progresso()) + avisoAcordando + (missoes.length ? `
        ${todas ? '<div class="kg-miss-todas">🏆 <b>Todas feitas! Você é demais!</b></div>' : ''}
        <div class="kg-miss-lista">${missoes.map((m, k) => {
          const jogo = (LIGACOES_MISSAO.find(([re]) => re.test(m.titulo || '')) || [])[1];
          const esperando = !m.cumprida && !!m.aguardando_aprovacao;
          const travaTag = m.trava_tela && !m.cumprida ? ' <span class="kg-miss-trava-tag">🔒</span>' : '';
          const figura = escHtml(m.icone || '⭐');
          const brinca = jogo && !m.cumprida && K.existe(jogo);
          return `<div class="kg-miss${m.cumprida ? ' feita' : (esperando ? ' esperando' : '')}" data-k="${k}">
            ${brinca ? `<button type="button" class="kg-miss-ic kg-miss-jogo" data-jogo="${jogo}" aria-label="Brincar">${figura}<i aria-hidden="true">▶️</i></button>` : ''}
            <button type="button" class="kg-miss-info" aria-label="${escHtml(m.titulo)}">
              ${brinca ? '' : `<span class="kg-miss-ic">${figura}</span>`}
              <span class="kg-miss-txt"><b>${escHtml(m.titulo)}${travaTag}</b><span class="kg-miss-premio">${esperando ? '⏳ Esperando papai/mamãe' : `+${Number(m.recompensa_moedas || 0)} ${MOEDA}`}</span></span>
            </button>
            <span class="kg-miss-acoes">${m.cumprida ? '<span class="kg-miss-ok">✅</span>' : (esperando ? '<span class="kg-miss-espera">⏳</span>' : '<button type="button" class="kg-miss-fiz" aria-label="Fiz!">✓ <span>Fiz!</span></button>')}</span>
          </div>`;
        }).join('')}</div>` : (erroRede ? '' : '<div class="kg-vazio"><span>📋</span><b>Nenhuma missão hoje. Peça uma para o papai ou a mamãe!</b></div>'));
      const btnTentar = root.querySelector('.kg-tentar-novo');
      if (btnTentar) btnTentar.addEventListener('click', () => {
        btnTentar.disabled = true;
        tom(660, 60);
        carregarMissoes().then(() => {
          if (!ctx.vivo()) return;
          desenhar();
          if (erroRede) falar('Espera um pouquinho, estou acordando!');
        });
      });
      root.querySelectorAll('.kg-miss').forEach(card => {
        const m = missoes[+card.dataset.k];
        card.querySelector('.kg-miss-info').addEventListener('click', () => {
          tom(700, 60);
          if (m.cumprida) falar(`${m.titulo}. Essa os pais já aprovaram! Muito bem!`);
          else if (m.aguardando_aprovacao) falar(`${m.titulo}. Já avisei o papai e a mamãe! Espere eles confirmarem.`);
          else falar(`${m.titulo}. ${m.descricao || ''} Quando terminar, toque em Fiz!`);
        });
        const j = card.querySelector('.kg-miss-jogo');
        if (j) j.addEventListener('click', () => { tom(760, 60); K.abrir(j.dataset.jogo); });
        const f = card.querySelector('.kg-miss-fiz');
        if (f) f.addEventListener('click', () => cumprir(m, f, card));
      });
    }
    async function cumprir(m, botao, card) {
      if (botao.disabled) return;
      botao.disabled = true;
      let r;
      try { r = await postJson('/api/missoes/cumprir', { missao_id: m.id }); } catch (e) { r = null; }
      if (!ctx.vivo()) return;
      if (!r || !(r.ok || r.sucesso || r.ja_cumprida)) { botao.disabled = false; tom(220, 140); falar('Ops! Não deu certo agora. Tente de novo.'); return; }
      if (r.aguardando_aprovacao) {
        m.aguardando_aprovacao = 1;
        card.classList.add('esperando', 'kg-pop-miss');
        tom(587, 90); ctx.depois(120, () => tom(784, 140));
        atualizarSeloTopo();
        falar(`Legal! Avisei o papai e a mamãe que você terminou ${m.titulo}! Assim que eles confirmarem, você ganha ${moedas(m.recompensa_moedas)}!`);
        ctx.depois(650, desenhar);
        return;
      }
      m.cumprida = 1;
      m.aguardando_aprovacao = 0;
      card.classList.add('feita', 'kg-pop-miss');
      tom(523, 90); ctx.depois(110, () => tom(784, 110)); ctx.depois(230, () => tom(1047, 180));
      confete();
      chamar('atualizarPoteVisual');
      atualizarSeloTopo();
      const faltam = missoes.filter(x => !x.cumprida && !x.aguardando_aprovacao).length;
      falar(faltam ? `Muito bem! Você ganhou ${moedas(m.recompensa_moedas)}! ${faltam === 1 ? 'Falta só uma!' : `Faltam ${faltam}.`}` : `Uau! Você fez todas as missões de hoje! Você é uma estrela!`);
      ctx.depois(900, () => {
        desenhar();
        const estrela = root.querySelectorAll('.kg-miss-prog span')[missoes.indexOf(m)];
        if (window.NobiEfeitos) window.NobiEfeitos.pulsar(estrela);
        if (!faltam) { confete(); ctx.depois(400, confete); }
      });
    }
    function carregarMissoes() {
      return getJson('/api/missoes')
        .then(d => { erroRede = false; missoes = (d && d.missoes) || []; _missoesUltimas = missoes.slice(); })
        .catch(() => { erroRede = true; if (Array.isArray(_missoesUltimas)) missoes = _missoesUltimas.slice(); });
    }
    root.innerHTML = '<div class="kg-vazio"><span>📋</span></div>';
    carregarMissoes().then(() => {
      if (!ctx.vivo()) return;
      desenhar();
      if (erroRede) { falar('Espera um pouquinho, estou acordando!'); return; }
      const faltam = missoes.filter(m => !m.cumprida && !m.aguardando_aprovacao).length;
      falar(!missoes.length ? 'Ainda não tem missão hoje!' : faltam ? `Você tem ${faltam === 1 ? 'uma missão' : faltam + ' missões'} para fazer! Toque numa para ouvir.` : 'Você já mandou todas as missões de hoje para os pais!');
    });
  }));
})();

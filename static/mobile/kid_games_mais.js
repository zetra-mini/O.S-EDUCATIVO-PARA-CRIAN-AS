/*
 * JARVIS Kids OS — Mais jogos de 4 anos para o celular
 * ----------------------------------------------------
 * Versões simples dos jogos do HUD que eram carregados demais para o celular.
 * Mesmas regras de kid_games.js: nada para ler, uma tarefa por tela, figuras
 * grandes, o Jarvis fala, errar não tira nada e tudo termina com comemoração.
 * A versão completa de cada jogo continua no netbook (HUD de mesa).
 */
(function () {
  'use strict';
  if (!window.KidGames || !window.KidGames.motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, abrirTela, falar, tom, embaralhar, sortear, escolher, confete, chamar } = M;

  const opt = (id, nome, emoji, extra) => ({ id, nome, html: `<span class="kg-emoji">${emoji}</span><span class="kg-label">${nome}</span>`, ...(extra || {}) });
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  // Quiz de 3 figuras a partir de um banco de perguntas, sem repetir na mesma partida
  function quizBanco(def) {
    let fila = [];
    abrirQuiz({
      titulo: def.titulo,
      nomeJogo: def.nomeJogo,
      rodadas: def.rodadas,
      rodada: (i) => {
        if (i === 0) fila = def.emOrdem ? def.banco.slice() : embaralhar(def.banco);
        return def.montar(fila[i % fila.length], i);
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
      if ('speechSynthesis' in window && window.SpeechSynthesisUtterance) {
        const u = new SpeechSynthesisUtterance(palavra);
        u.lang = 'en-US'; u.rate = 0.8;
        window.speechSynthesis.speak(u);
        return;
      }
    } catch (e) {}
    falar(palavra);
  }
  K.registrar('ingles', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🌎 Inglês',
      nomeJogo: 'Inglês',
      rodada: (i) => {
        if (i === 0) usadas = [];
        const certa = sortear(INGLES, 1, usadas)[0];
        usadas.push(certa);
        const ops = embaralhar([certa, ...sortear(INGLES, 2, [certa])]);
        return {
          perguntar: () => chamar('speak', i === 0 ? 'Escute a palavra em inglês e toque na figura!' : 'Toque no', { onEnd: () => falarIngles(certa.en) }),
          elogio: `Isso! ${certa.en} é ${certa.pt}!`,
          prompt: `<div class="kg-word"><span class="kg-speaker">🔊</span><span class="kg-word-text">${certa.en}</span></div>`,
          certa: certa.en,
          cols: 3,
          opcoes: ops.map(w => ({ id: w.en, nome: w.en, html: `<span class="kg-emoji">${w.e}</span>` })),
          aoAcertar: (root, dizer) => { falarIngles(certa.en); setTimeout(() => dizer(`Isso! ${certa.en} é ${certa.pt}!`), 900); return 2800; }
        };
      }
    });
  });

  // 🗣️ Falar Bem: o Jarvis fala separando as sílabas e a criança repete
  const PALAVRAS_FALA = [
    { p: 'Cavalo', s: ['ca', 'va', 'lo'], e: '🐴' }, { p: 'Sapato', s: ['sa', 'pa', 'to'], e: '👟' },
    { p: 'Banana', s: ['ba', 'na', 'na'], e: '🍌' }, { p: 'Tomate', s: ['to', 'ma', 'te'], e: '🍅' },
    { p: 'Pipoca', s: ['pi', 'po', 'ca'], e: '🍿' }, { p: 'Macaco', s: ['ma', 'ca', 'co'], e: '🐒' },
    { p: 'Rato', s: ['ra', 'to'], e: '🐭' }, { p: 'Girafa', s: ['gi', 'ra', 'fa'], e: '🦒' },
    { p: 'Foguete', s: ['fo', 'gue', 'te'], e: '🚀' }, { p: 'Cachorro', s: ['ca', 'chor', 'ro'], e: '🐶' },
    { p: 'Pirulito', s: ['pi', 'ru', 'li', 'to'], e: '🍭' }, { p: 'Tartaruga', s: ['tar', 'ta', 'ru', 'ga'], e: '🐢' }
  ];
  K.registrar('falar_bem', () => quizBanco({
    titulo: '🗣️ Falar Bem',
    nomeJogo: 'Falar Bem',
    banco: PALAVRAS_FALA,
    montar: (w) => ({
      fala: `Vamos falar juntos: ${w.s.join('... ')}. ${w.p}! Agora é a sua vez!`,
      prompt: `<div class="kg-word"><span class="kg-big-emoji">${w.e}</span><span class="kg-sylls">${w.s.map(x => `<b>${x.toUpperCase()}</b>`).join('')}</span></div>`,
      certa: 'falei',
      cols: 1,
      opcoes: [{ id: 'falei', nome: 'Eu falei!', classe: 'kg-said', html: '<span class="kg-emoji">🗣️</span><span class="kg-label">Eu falei!</span>' }],
      elogio: escolher([`Muito bem! Você falou ${w.p}!`, `Que voz bonita! ${w.p}!`, `Isso aí! ${w.p}!`])
    })
  }));

  // 🎁 Baú Mágico: jogo da memória com baús que abrem
  const FIGURAS_MEMORIA = ['🐶', '🐱', '🦁', '🐸', '🍎', '🍌', '🚗', '⭐', '🌈', '🐢', '🦋', '🍓'];
  K.registrar('memoria', () => abrirTela('🎁 Baú Mágico', (root, ctx) => {
    const FASES = [3, 4, 6]; // pares por fase
    let fase = 0;
    function montarFase() {
      const pares = FASES[fase];
      const figs = sortear(FIGURAS_MEMORIA, pares);
      const cartas = embaralhar([...figs, ...figs]);
      const cols = pares <= 3 ? 3 : pares === 4 ? 4 : 4;
      let abertas = [], achados = 0, travado = false;
      root.innerHTML = `
        <div class="kg-top">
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
              ctx.depois(1500, () => (fase >= FASES.length ? ctx.fim(root, { nomeJogo: 'Baú Mágico', estrelas: FASES.length, deNovo: () => { fase = 0; montarFase(); } }) : montarFase()));
            }
          });
        } else {
          ctx.depois(1000, () => { a.classList.remove('open'); b.classList.remove('open'); abertas = []; travado = false; });
        }
      }));
    }
    montarFase();
  }));

  // 📖 Histórias: uma página por tela, o Jarvis lê e a criança passa a página
  const ICONES_TEXTO = [
    [/estrel/i, '⭐'], [/\blua\b/i, '🌙'], [/\bsol\b/i, '☀️'], [/nuvem/i, '☁️'], [/le[aã]o|leãozinho/i, '🦁'],
    [/tartaruga/i, '🐢'], [/cora[cç][aã]o/i, '❤️'], [/[áa]rvore|floresta/i, '🌳'], [/ponte/i, '🌉'], [/ba[uú]/i, '🎁'],
    [/rio|[áa]gua/i, '💧'], [/flor/i, '🌸'], [/presente/i, '🎁'], [/amig/i, '🤝'], [/abra[cç]/i, '🤗'],
    [/coelh/i, '🐰'], [/passarinh|p[áa]ssaro/i, '🐦'], [/castor/i, '🦫'], [/formig/i, '🐜'], [/chuva/i, '🌧️'],
    [/vento/i, '🌬️'], [/fam[íi]lia|mam[ãa]e|papai/i, '👨‍👩‍👧'], [/foguete|espa[cç]o/i, '🚀'], [/luz|brilh/i, '✨']
  ];
  const HISTORIA_RESERVA = {
    id: 'reserva', title: 'O Jarvis e a Estrelinha', cover_emoji: '⭐', theme_color: '#f59e0b',
    moral: 'Tentar de novo faz a gente brilhar!',
    pages: [
      { word: 'CÉU', text: 'No céu escuro, uma estrelinha queria brilhar.' },
      { word: 'TENTAR', text: 'Ela tentou uma vez, duas vezes, e não desistiu.' },
      { word: 'BRILHAR', text: 'Na terceira vez, ela brilhou bem forte! Que linda!' }
    ]
  };
  function iconesDaPagina(livro, pag) {
    const achados = [];
    for (const [re, e] of ICONES_TEXTO) if (re.test(pag.text || '') && !achados.includes(e)) achados.push(e);
    return (achados.length ? achados.slice(0, 3) : [livro.cover_emoji || '📖']);
  }
  K.registrar('historias', () => abrirTela('📖 Histórias', (root, ctx) => {
    let livros = [];
    function estante() {
      root.classList.remove('kg-leitor');
      root.innerHTML = `<div class="kg-shelf">${livros.slice(0, 6).map((l, k) => `
        <button type="button" class="kg-book" data-k="${k}" style="--c:${l.theme_color || '#3b82f6'}" aria-label="${(l.title || '').replace(/"/g, '')}">
          <span class="kg-emoji">${l.cover_emoji || '📖'}</span>
        </button>`).join('')}</div>`;
      falar('Escolha uma história!');
      root.querySelectorAll('.kg-book').forEach(b => b.addEventListener('click', () => { tom(700, 70); ler(livros[+b.dataset.k], 0); }));
    }
    function ler(livro, i) {
      const pags = livro.pages || [];
      if (i >= pags.length) {
        return ctx.fim(root, { nomeJogo: 'Histórias', estrelas: 3, fala: `Fim! ${livro.moral || ''} Parabéns por ouvir a história!`, deNovo: estante });
      }
      const pag = pags[i];
      root.classList.add('kg-leitor');
      root.innerHTML = `
        <div class="kg-top">
          <div class="kg-dots">${pags.map((_, k) => `<span class="kg-dot${k <= i ? ' on' : ''}"></span>`).join('')}</div>
          <button type="button" class="kg-repeat" aria-label="Ler de novo">🔊</button>
        </div>
        <div class="kg-page" style="--c:${livro.theme_color || '#3b82f6'}">
          <div class="kg-page-art">${iconesDaPagina(livro, pag).map(e => `<span>${e}</span>`).join('')}</div>
          ${pag.word ? `<div class="kg-page-word">${pag.word}</div>` : ''}
        </div>
        <div class="kg-nav">
          <button type="button" class="kg-nav-btn kg-prev" aria-label="Voltar página" ${i === 0 ? 'disabled' : ''}>⬅️</button>
          <button type="button" class="kg-nav-btn kg-next" aria-label="Próxima página">➡️</button>
        </div>`;
      const lerTexto = () => falar(i === 0 ? `${livro.title}. ${pag.text}` : pag.text);
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); lerTexto(); });
      root.querySelector('.kg-page-art').addEventListener('click', e => { const s = e.target.closest('span'); if (s) { s.classList.remove('kg-pop'); void s.offsetWidth; s.classList.add('kg-pop'); tom(880, 80); } });
      root.querySelector('.kg-prev').addEventListener('click', () => { tom(523, 60); ler(livro, i - 1); });
      root.querySelector('.kg-next').addEventListener('click', () => { tom(784, 60); ler(livro, i + 1); });
      lerTexto();
    }
    root.innerHTML = '<div class="kg-loading">📚</div>';
    fetch('/api/livros').then(r => r.json()).then(d => {
      livros = (d && d.livros && d.livros.length) ? d.livros.filter(l => l.pages && l.pages.length) : [HISTORIA_RESERVA];
    }).catch(() => { livros = [HISTORIA_RESERVA]; }).then(() => { if (ctx.vivo()) estante(); });
  }));

  // ======================================================================
  // 🔢 NÚMEROS
  // ======================================================================

  // ⏰ Rotina: o que a gente faz em cada hora do dia (em ordem, de manhã até a noite)
  const ROTINA = [
    { cena: '🌅', fala: 'De manhã o sol nasce. É hora de quê?', certa: opt('acordar', 'Acordar', '⏰'), erradas: [opt('dormir', 'Dormir', '😴'), opt('lua', 'Ver a lua', '🌙')], elogio: 'Isso! De manhã a gente acorda!' },
    { cena: '🍳', fala: 'Acordou com fome! O que a gente faz?', certa: opt('cafe', 'Café da manhã', '🥛'), erradas: [opt('banho', 'Banho', '🛁'), opt('pijama', 'Pijama', '🛌')], elogio: 'Isso! Hora do café da manhã!' },
    { cena: '🕛', fala: 'Meio-dia! A barriga ronca. Hora de quê?', certa: opt('almoco', 'Almoçar', '🍲'), erradas: [opt('dormir', 'Dormir', '😴'), opt('praia', 'Praia', '🏖️')], elogio: 'Isso! Hora do almoço!' },
    { cena: '🌆', fala: 'A tarde acabou. Antes de dormir a gente toma o quê?', certa: opt('banho', 'Banho', '🛁'), erradas: [opt('sorvete', 'Sorvete', '🍦'), opt('bola', 'Bola', '⚽')], elogio: 'Isso! Banho quentinho!' },
    { cena: '🌙', fala: 'Ficou escuro e a lua apareceu. Hora de quê?', certa: opt('dormir', 'Dormir', '😴'), erradas: [opt('correr', 'Correr', '🏃'), opt('escola', 'Escola', '🎒')], elogio: 'Isso! Boa noite, hora de dormir!' }
  ];
  K.registrar('rotina', () => quizBanco({
    titulo: '⏰ Rotina', nomeJogo: 'Rotina', banco: ROTINA, emOrdem: true,
    montar: (q) => ({ fala: q.fala, elogio: q.elogio, prompt: `<div class="kg-big-emoji">${q.cena}</div>`, certa: q.certa.id, cols: 3, opcoes: embaralhar([q.certa, ...q.erradas]) })
  }));

  // ======================================================================
  // 🌍 DESCOBRIR
  // ======================================================================

  // 🦖 Dinos: toca no dinossauro, ele ruge e o Jarvis conta uma coisa curta
  const DINOS = [
    { id: 'trex', nome: 'T-Rex', img: 'trex', fato: 'O T-Rex é o rei dos dinossauros! Ele tinha dentes enormes!' },
    { id: 'triceratops', nome: 'Tricerátops', img: 'triceratops', fato: 'O Tricerátops tinha três chifres na cabeça!' },
    { id: 'stegosaurus', nome: 'Estegossauro', img: 'stegosaurus', fato: 'O Estegossauro tinha placas nas costas e comia plantinhas!' },
    { id: 'pteranodon', nome: 'Pteranodonte', img: 'pteranodon', fato: 'O Pteranodonte voava bem alto no céu!' },
    { id: 'spinosaurus', nome: 'Espinossauro', img: 'spinosaurus', fato: 'O Espinossauro adorava nadar e comer peixe!' },
    { id: 'ankylosaurus', nome: 'Anquilossauro', img: 'ankylosaurus', fato: 'O Anquilossauro tinha um rabo que parecia um martelo!' },
    { id: 'apatosaurus', nome: 'Apatossauro', img: 'apatosaurus', fato: 'O Apatossauro tinha um pescoço bem comprido!' },
    { id: 'carnotaurus', nome: 'Carnotauro', img: 'carnotaurus', fato: 'O Carnotauro tinha dois chifrinhos, igual a um touro!' }
  ];
  K.registrar('dinos', () => abrirTela('🦖 Dinos', (root, ctx) => {
    root.classList.add('kg-explore');
    root.innerHTML = `<div class="kg-explore-grid kg-dino-grid">${DINOS.map(d => `
      <button type="button" class="kg-explore-card" data-id="${d.id}" aria-label="${d.nome}">
        <img class="kg-dino-img" src="/static/images/dinossauros/${d.img}.webp" alt="" loading="lazy" draggable="false" />
        <span class="kg-label">${d.nome}</span>
      </button>`).join('')}</div>`;
    falar('Toque num dinossauro para ouvir o rugido!');
    root.querySelectorAll('.kg-explore-card').forEach(card => card.addEventListener('click', () => {
      const d = DINOS.find(x => x.id === card.dataset.id);
      root.querySelectorAll('.tocando').forEach(c => c.classList.remove('tocando'));
      card.classList.add('tocando');
      chamar('pararTodosAudiosESpeech');
      chamar('tocarRugidoDinoStark', d.id);
      ctx.depois(1600, () => { card.classList.remove('tocando'); falar(d.fato); });
    }));
  }));

  // 🪐 Planetas: toque no astro que o Jarvis pedir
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
      rodada: (i) => {
        if (i === 0) usados = [];
        const c = sortear(ASTROS, 1, usados)[0]; usados.push(c);
        return {
          fala: `Toque ${c.art} ${c.nome}!`, elogio: c.fato,
          prompt: '<div class="kg-big-emoji kg-space">🔭</div>',
          certa: c.id, cols: 3,
          opcoes: embaralhar([c, ...sortear(ASTROS, 2, [c])]).map(a => opt(a.id, a.nome, a.e))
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

  // ♻️ Reciclar: em qual lixeira colorida vai cada coisa
  const LIXEIRAS = {
    papel: { nome: 'Azul', cor: '#2563eb', o: 'papel' }, plastico: { nome: 'Vermelha', cor: '#dc2626', o: 'plástico' },
    metal: { nome: 'Amarela', cor: '#eab308', o: 'metal' }, vidro: { nome: 'Verde', cor: '#16a34a', o: 'vidro' },
    organico: { nome: 'Marrom', cor: '#92400e', o: 'resto de comida' }
  };
  const LIXOS = [
    { e: '📰', n: 'o jornal', l: 'papel' }, { e: '📦', n: 'a caixa de papelão', l: 'papel' },
    { e: '🧴', n: 'a garrafa de plástico', l: 'plastico' }, { e: '🥤', n: 'o copo de plástico', l: 'plastico' },
    { e: '🥫', n: 'a latinha', l: 'metal' }, { e: '🍾', n: 'a garrafa de vidro', l: 'vidro' },
    { e: '🫙', n: 'o pote de vidro', l: 'vidro' }, { e: '🍌', n: 'a casca de banana', l: 'organico' },
    { e: '🍎', n: 'o resto da maçã', l: 'organico' }
  ];
  K.registrar('reciclar', () => quizBanco({
    titulo: '♻️ Reciclar', nomeJogo: 'Reciclar', banco: LIXOS,
    montar: (x) => {
      const outras = sortear(Object.keys(LIXEIRAS).filter(k => k !== x.l), 2);
      const lx = LIXEIRAS[x.l];
      return {
        fala: `Em qual lixeira vai ${x.n}?`,
        elogio: `Isso! ${cap(lx.o)} vai na lixeira ${lx.nome.toLowerCase()}! O planeta agradece!`,
        prompt: `<div class="kg-big-emoji">${x.e}</div>`,
        certa: x.l, cols: 3,
        opcoes: embaralhar([x.l, ...outras]).map(k => ({ id: k, nome: 'Lixeira ' + LIXEIRAS[k].nome, html: `<span class="kg-bin" style="--c:${LIXEIRAS[k].cor}">🗑️</span><span class="kg-label">${LIXEIRAS[k].nome}</span>` }))
      };
    }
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

  // 🧼 Limpinho: o que usamos para cuidar do corpo
  const HIGIENE = [
    { fala: 'O que usamos para escovar os dentes?', c: opt('escova', 'Escova', '🪥'), e: [opt('garfo', 'Garfo', '🍴'), opt('meia', 'Meia', '🧦')], elogio: 'Isso! Escova de dente! Dentinho brilhando!' },
    { fala: 'Para lavar as mãos a gente usa o quê?', c: opt('sabao', 'Sabonete', '🧼'), e: [opt('chocolate', 'Chocolate', '🍫'), opt('giz', 'Giz', '🖍️')], elogio: 'Isso! Sabonete faz espuma e tira a sujeira!' },
    { fala: 'Onde a gente toma banho?', c: opt('chuveiro', 'Chuveiro', '🚿'), e: [opt('tv', 'Televisão', '📺'), opt('carro', 'Carro', '🚗')], elogio: 'Isso! No chuveiro, bem limpinho!' },
    { fala: 'Para limpar o nariz a gente usa o quê?', c: opt('papel', 'Lencinho', '🧻'), e: [opt('pizza', 'Pizza', '🍕'), opt('bola', 'Bola', '⚽')], elogio: 'Isso! Um lencinho para o nariz!' },
    { fala: 'Para lavar o cabelo a gente usa o quê?', c: opt('xampu', 'Xampu', '🧴'), e: [opt('suco', 'Suco', '🧃'), opt('mel', 'Mel', '🍯')], elogio: 'Isso! Xampu deixa o cabelo cheiroso!' }
  ];
  K.registrar('limpinho', () => quizBanco({
    titulo: '🧼 Limpinho', nomeJogo: 'Limpinho', banco: HIGIENE,
    montar: (q) => ({ fala: q.fala, elogio: q.elogio, prompt: '<div class="kg-big-emoji">🧒</div>', certa: q.c.id, cols: 3, opcoes: embaralhar([q.c, ...q.e]) })
  }));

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
    root.innerHTML = `
      <div class="kg-top">
        <div class="kg-stars">${'<span class="kg-star">★</span>'.repeat(TOTAL)}</div>
        <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
      </div>
      <div class="kg-light-wrap"><button type="button" class="kg-light" aria-label="Luz"></button></div>`;
    const luz = root.querySelector('.kg-light');
    const instr = 'Espere a luz ficar verde. Quando ficar verde, toque!';
    root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); falar(instr); });
    ctx.aoFechar(() => clearTimeout(timer));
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
        ctx.depois(1500, () => (acertos >= TOTAL ? ctx.fim(root, { nomeJogo: 'Esperar', deNovo: () => { chamar('voltarTelaModal'); K.abrir('esperar'); } }) : vermelho()));
      } else if (luz.classList.contains('red')) {
        tom(220, 140); luz.classList.add('kg-shake');
        ctx.depois(450, () => luz.classList.remove('kg-shake'));
        falar('Ainda não! Espere o verde.');
        vermelho();
      }
    });
    falar(instr);
    ctx.depois(1500, vermelho);
    luz.className = 'kg-light red';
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
    const ponto = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ultimo = ponto(e); desenhar(e); });
    cv.addEventListener('pointermove', e => { if (ultimo) desenhar(e); });
    const parar = () => { ultimo = null; };
    cv.addEventListener('pointerup', parar); cv.addEventListener('pointercancel', parar);
    function desenhar(e) {
      const p = ponto(e);
      g.strokeStyle = borracha ? '#ffffff' : cor;
      g.lineWidth = (borracha ? 40 : 16) * cv.width / cv.getBoundingClientRect().width;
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
  // Brilha, brilha, estrelinha (índices das teclas)
  const ESTRELINHA = [0, 0, 4, 4, 5, 5, 4, -1, 3, 3, 2, 2, 1, 1, 0];
  K.registrar('musica', () => abrirTela('🎹 Música', (root, ctx) => {
    root.innerHTML = `
      <div class="kg-piano">${NOTAS.map((x, k) => `<button type="button" class="kg-key" data-k="${k}" style="--c:${x.c}" aria-label="${x.n}"><span>${x.n}</span></button>`).join('')}</div>
      <div class="kg-end-actions"><button type="button" class="kg-big kg-song"><span>⭐</span><span>Estrelinha</span></button></div>`;
    const teclas = root.querySelectorAll('.kg-key');
    let tocando = false;
    function tocarTecla(k, ms) {
      const b = teclas[k]; if (!b) return;
      tom(NOTAS[k].f, ms || 260);
      b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
      ctx.depois(ms || 260, () => b.classList.remove('on'));
    }
    teclas.forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); tocarTecla(+b.dataset.k); }));
    root.querySelector('.kg-song').addEventListener('click', () => {
      if (tocando) return; tocando = true;
      chamar('pararTodosAudiosESpeech');
      ESTRELINHA.forEach((k, i) => ctx.depois(i * 420, () => { if (k >= 0) tocarTecla(k, 360); }));
      ctx.depois(ESTRELINHA.length * 420 + 300, () => { tocando = false; falar('Agora toque você! Siga as cores!'); });
    });
    falar('Toque nas teclas coloridas para fazer música!');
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
      const c = COMANDOS.find(x => x.id === b.dataset.id); fila.push(c); tom(600 + fila.length * 100, 70); falar(c.n);
      desenharFila();
      if (fila.length === 3) falar('Agora aperte o play verde!');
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
      rodada: (i) => {
        if (i === 0) pares = embaralhar(PARES_DIF.slice(0, 6)).slice(0, 3).concat(embaralhar(PARES_DIF.slice(6)).slice(0, 2));
        const [igual, dif] = pares[i];
        const pos = Math.floor(Math.random() * 4);
        return {
          fala: 'Qual é diferente? Toque nele!', elogio: escolher(['Isso! Esse é diferente!', 'Olho de águia!', 'Achou!']),
          prompt: '<div class="kg-big-emoji">🔍</div>', certa: 'd', cols: 2,
          opcoes: [0, 1, 2, 3].map(k => ({ id: k === pos ? 'd' : 'i' + k, nome: 'Figura', html: `<span class="kg-emoji">${k === pos ? dif : igual}</span>` }))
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

  // 🏎️ Corrida: 3 faixas, pegue 10 moedas; bater no cone só balança o carro
  K.registrar('corrida', () => abrirTela('🏎️ Corrida', (root, ctx) => {
    root.classList.add('kg-arcade', 'kg-arcade2');
    const META = 10;
    root.innerHTML = `
      <div class="kg-progress"><span class="kg-progress-fill"></span><span class="kg-progress-coin">🪙</span></div>
      <div class="kg-arena"><canvas class="kg-game-canvas"></canvas></div>
      <div class="kg-pad2">
        <button type="button" class="kg-pad-btn" data-d="-1" aria-label="Esquerda">⬅️</button>
        <button type="button" class="kg-pad-btn" data-d="1" aria-label="Direita">➡️</button>
      </div>`;
    let W = 1, H = 1, faixa = 1, xCarro = 1, coisas = [], moedas = 0, gerar = 0, balanco = 0, fim = false, faixaT = 0;
    const c = montarCanvas(root, ctx, (w, h) => { W = w; H = h; });
    const fill = root.querySelector('.kg-progress-fill');
    const mover = d => { if (fim) return; faixa = Math.max(0, Math.min(2, faixa + d)); tom(500 + faixa * 100, 50); };
    root.querySelectorAll('.kg-pad-btn').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); mover(+b.dataset.d); }));
    c.cv.addEventListener('pointerdown', e => { const r = c.cv.getBoundingClientRect(); mover(e.clientX - r.left < r.width / 2 ? -1 : 1); });
    falar('Pegue as moedas! Toque nas setas para mudar de faixa.');
    c.loop(dt => {
      const g = c.g, lw = W / 3, vel = H * 0.32;
      xCarro += (faixa - xCarro) * Math.min(1, dt * 12);
      faixaT = (faixaT + dt * vel) % (H / 5);
      gerar -= dt;
      if (gerar <= 0 && !fim) { gerar = 0.9 + Math.random() * 0.5; coisas.push({ f: Math.floor(Math.random() * 3), y: -H * 0.08, m: Math.random() < 0.7 }); }
      g.fillStyle = '#1e293b'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#f8fafc';
      for (let k = 1; k < 3; k++) for (let y = -H / 5 + faixaT; y < H; y += H / 5) g.fillRect(k * lw - W * 0.008, y, W * 0.016, H / 10);
      const tam = Math.min(lw * 0.62, H * 0.13), yCarro = H * 0.84;
      coisas.forEach(o => { o.y += vel * dt; emojiEm(g, o.m ? '🪙' : '🚧', (o.f + 0.5) * lw, o.y, tam * 0.85); });
      coisas = coisas.filter(o => {
        if (Math.abs(o.y - yCarro) < tam * 0.6 && Math.round(xCarro) === o.f) {
          if (o.m) {
            moedas++; tom(880, 70); tom(1175, 90); fill.style.width = (moedas / META * 100) + '%';
            if (moedas >= META && !fim) { fim = true; confete(); ctx.depois(900, () => { c.parar(); ctx.fim(root, { nomeJogo: 'Corrida', fala: 'Você pegou todas as moedas! Que piloto!', deNovo: () => { chamar('voltarTelaModal'); K.abrir('corrida'); } }); }); }
          } else { balanco = 0.5; tom(200, 120); }
          return false;
        }
        return o.y < H + tam;
      });
      balanco = Math.max(0, balanco - dt);
      g.save(); g.translate((xCarro + 0.5) * lw, yCarro); g.rotate(Math.sin(balanco * 30) * 0.25 * (balanco > 0)); g.rotate(-Math.PI / 2);
      emojiEm(g, '🏎️', 0, 0, tam); g.restore();
    });
  }));

  // 🐍 Cobrinha: anda devagar, atravessa as bordas e nunca perde; coma 5 frutas
  K.registrar('cobrinha', () => abrirTela('🐍 Cobrinha', (root, ctx) => {
    root.classList.add('kg-arcade', 'kg-arcade4');
    const META = 5, COLS = 7, LINS = 9, FRUTAS = ['🍎', '🍓', '🍌', '🍇', '🍉'];
    root.innerHTML = `
      <div class="kg-progress"><span class="kg-progress-fill"></span><span class="kg-progress-coin">🍎</span></div>
      <div class="kg-arena"><canvas class="kg-game-canvas"></canvas></div>
      <div class="kg-pad4">
        <button type="button" class="kg-pad-btn" data-dx="0" data-dy="-1" aria-label="Cima">⬆️</button>
        <button type="button" class="kg-pad-btn" data-dx="-1" data-dy="0" aria-label="Esquerda">⬅️</button>
        <button type="button" class="kg-pad-btn" data-dx="1" data-dy="0" aria-label="Direita">➡️</button>
        <button type="button" class="kg-pad-btn" data-dx="0" data-dy="1" aria-label="Baixo">⬇️</button>
      </div>`;
    let W = 1, H = 1, cobra = [{ x: 3, y: 4 }], dir = { x: 1, y: 0 }, prox = dir, fruta = null, comidas = 0, acc = 0, fim = false;
    const c = montarCanvas(root, ctx, (w, h) => { W = w; H = h; });
    const fill = root.querySelector('.kg-progress-fill');
    function novaFruta() {
      let p; do { p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * LINS) }; } while (cobra.some(s => s.x === p.x && s.y === p.y));
      fruta = Object.assign(p, { e: FRUTAS[comidas % FRUTAS.length] });
    }
    novaFruta();
    const virar = (dx, dy) => { if (dx === -dir.x && dy === -dir.y && cobra.length > 1) return; prox = { x: dx, y: dy }; tom(620, 40); };
    root.querySelectorAll('.kg-pad-btn').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); virar(+b.dataset.dx, +b.dataset.dy); }));
    let ini = null;
    c.cv.addEventListener('pointerdown', e => { ini = { x: e.clientX, y: e.clientY }; });
    c.cv.addEventListener('pointerup', e => {
      if (!ini) return; const dx = e.clientX - ini.x, dy = e.clientY - ini.y; ini = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
      Math.abs(dx) > Math.abs(dy) ? virar(Math.sign(dx), 0) : virar(0, Math.sign(dy));
    });
    falar('Leve a cobrinha até a fruta! Use as setas.');
    c.loop(dt => {
      acc += dt;
      if (acc >= 0.55 && !fim) {
        acc = 0; dir = prox;
        const cab = { x: (cobra[0].x + dir.x + COLS) % COLS, y: (cobra[0].y + dir.y + LINS) % LINS };
        cobra.unshift(cab);
        if (cab.x === fruta.x && cab.y === fruta.y) {
          comidas++; tom(784, 80); tom(1047, 120); fill.style.width = (comidas / META * 100) + '%';
          falar(escolher(['Nham!', 'Gostoso!', 'Delícia!']));
          if (comidas >= META) { fim = true; confete(); ctx.depois(900, () => { c.parar(); ctx.fim(root, { nomeJogo: 'Cobrinha', fala: 'A cobrinha comeu todas as frutas! Muito bem!', deNovo: () => { chamar('voltarTelaModal'); K.abrir('cobrinha'); } }); }); }
          else novaFruta();
        } else cobra.pop();
      }
      const g = c.g, cel = Math.min(W / COLS, H / LINS), ox = (W - cel * COLS) / 2, oy = (H - cel * LINS) / 2;
      g.fillStyle = '#14532d'; g.fillRect(0, 0, W, H);
      for (let y = 0; y < LINS; y++) for (let x = 0; x < COLS; x++) { g.fillStyle = (x + y) % 2 ? '#166534' : '#15803d'; g.fillRect(ox + x * cel, oy + y * cel, cel, cel); }
      if (fruta) emojiEm(g, fruta.e, ox + (fruta.x + 0.5) * cel, oy + (fruta.y + 0.5) * cel, cel * 0.78);
      cobra.forEach((s, i) => {
        g.fillStyle = i === 0 ? '#facc15' : '#a3e635';
        g.beginPath(); g.arc(ox + (s.x + 0.5) * cel, oy + (s.y + 0.5) * cel, cel * (i === 0 ? 0.45 : 0.38), 0, Math.PI * 2); g.fill();
        if (i === 0) { g.fillStyle = '#111827'; g.beginPath(); g.arc(ox + (s.x + 0.5 + dir.x * 0.15 - dir.y * 0.18) * cel, oy + (s.y + 0.5 + dir.y * 0.15 - dir.x * 0.18) * cel, cel * 0.07, 0, 7); g.arc(ox + (s.x + 0.5 + dir.x * 0.15 + dir.y * 0.18) * cel, oy + (s.y + 0.5 + dir.y * 0.15 + dir.x * 0.18) * cel, cel * 0.07, 0, 7); g.fill(); }
      });
    });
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
  K.registrar('inicial', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🅱️ Começa com', nomeJogo: 'Começa com',
      rodada: (i) => {
        if (i === 0) usadas = [];
        const letra = sortear(Object.keys(INICIAIS), 1, usadas)[0]; usadas.push(letra);
        const certa = escolher(INICIAIS[letra]);
        const outras = sortear(Object.keys(INICIAIS).filter(l => l !== letra), 2).map(l => escolher(INICIAIS[l]));
        return {
          fala: `Qual começa com a letra ${letra}?`, elogio: `Isso! ${cap(certa[0])} começa com ${letra}!`,
          prompt: `<div class="kg-big-letter">${letra}</div>`, certa: certa[0], cols: 3,
          opcoes: embaralhar([certa, ...outras]).map(([n, e]) => opt(n, cap(n), e))
        };
      }
    });
  });

  // 🔢 Números: toque no número que o Jarvis falar
  const NOME_NUM = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
  K.registrar('numeros', () => {
    let usados = [];
    abrirQuiz({
      titulo: '🔢 Números', nomeJogo: 'Números',
      rodada: (i) => {
        if (i === 0) usados = [];
        const max = i < 3 ? 5 : 9;
        const n = sortear([...Array(max)].map((_, k) => k + 1), 1, usados)[0]; usados.push(n);
        const outros = sortear([...Array(9)].map((_, k) => k + 1).filter(x => x !== n), 2);
        return {
          fala: `Toque no número ${NOME_NUM[n]}!`, elogio: `Isso! Esse é o ${NOME_NUM[n]}!`,
          prompt: `<div class="kg-count" style="--cc:${Math.min(n, 3)}; --cr:${Math.ceil(n / 3)}">${'<span class="kg-count-item">⭐</span>'.repeat(n)}</div>`,
          certa: n, cols: 3,
          opcoes: embaralhar([n, ...outros]).map(x => ({ id: x, nome: String(x), classe: 'kg-num', html: `<span class="kg-digit">${x}</span>` }))
        };
      }
    });
  });

  // ⚖️ Mais ou Menos: onde tem mais (ou menos) coisas
  const COISAS_MM = [['maçãs', '🍎'], ['estrelas', '⭐'], ['peixinhos', '🐟'], ['bolas', '⚽'], ['flores', '🌸'], ['carrinhos', '🚗']];
  K.registrar('mais_menos', () => abrirQuiz({
    titulo: '⚖️ Mais ou Menos', nomeJogo: 'Mais ou Menos',
    rodada: (i) => {
      const [nome, e] = escolher(COISAS_MM);
      const mais = i % 2 === 0 || i === 4;
      let a = 1 + Math.floor(Math.random() * 5), b;
      do { b = 1 + Math.floor(Math.random() * 6); } while (Math.abs(a - b) < (i < 3 ? 2 : 1));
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
    rodada: (i) => {
      const e = escolher(FIG_TAM), maior = i % 2 === 0;
      const tam = embaralhar([0.35, 0.65, 1]);
      const certa = String(maior ? tam.indexOf(1) : tam.indexOf(0.35));
      return {
        fala: maior ? 'Toque no maior!' : 'Toque no menor!', elogio: maior ? 'Isso! Esse é o maior!' : 'Isso! Esse é o menor!',
        prompt: `<div class="kg-big-emoji">${maior ? '🐘' : '🐭'}</div>`, certa, cols: 3,
        opcoes: tam.map((t, k) => ({ id: String(k), nome: 'Figura', html: `<span class="kg-emoji" style="transform:scale(${t})">${e}</span>` }))
      };
    }
  }));

  // 🔴 O que vem depois: completar a sequência
  const PADROES = [['🔴', '🔵'], ['🐶', '🐱'], ['⭐', '🌙'], ['🍎', '🍌'], ['🟡', '🟢']];
  K.registrar('padroes', () => abrirQuiz({
    titulo: '🔴 O que vem?', nomeJogo: 'O que vem',
    rodada: (i) => {
      const [x, y] = escolher(PADROES);
      const seq = i < 2 ? [x, y, x, y, x] : i < 4 ? [x, x, y, x, x] : [x, y, y, x, y];
      const prox = i < 2 ? y : i < 4 ? y : y;
      const outro = escolher(['🟣', '🐸', '🚗', '🌸'].filter(z => z !== x && z !== y));
      return {
        fala: 'O que vem depois? Toque na figura certa!', elogio: 'Isso! Você completou a fila!',
        prompt: `<div class="kg-seq">${seq.map(z => `<span>${z}</span>`).join('')}<span class="kg-seq-q">?</span></div>`,
        certa: prox, cols: 3,
        opcoes: embaralhar([x, y, outro]).map(z => ({ id: z, nome: 'Figura', html: `<span class="kg-emoji">${z}</span>` })),
        aoAcertar: (root, dizer) => { const q = root.querySelector('.kg-seq-q'); if (q) { q.textContent = prox; q.classList.add('cheia'); } dizer('Isso! Você completou a fila!'); return 2000; }
      };
    }
  }));

  // ⛅ Clima: o que usar em cada tempo
  const TEMPOS = [
    { cena: '🌧️', fala: 'Está chovendo! O que a gente leva?', c: opt('guarda', 'Guarda-chuva', '☂️'), e: [opt('oculos', 'Óculos', '🕶️'), opt('bola', 'Bola', '⚽')], elogio: 'Isso! Guarda-chuva para não molhar!' },
    { cena: '🥶', fala: 'Está muito frio! O que a gente veste?', c: opt('casaco', 'Casaco', '🧥'), e: [opt('bermuda', 'Bermuda', '🩳'), opt('chinelo', 'Chinelo', '🩴')], elogio: 'Isso! Casaco bem quentinho!' },
    { cena: '☀️', fala: 'Está um sol bem forte! O que a gente usa?', c: opt('bone', 'Boné', '🧢'), e: [opt('cachecol', 'Cachecol', '🧣'), opt('luva', 'Luva', '🧤')], elogio: 'Isso! Boné para proteger do sol!' },
    { cena: '🌬️', fala: 'Está ventando muito! O que voa no vento?', c: opt('pipa', 'Pipa', '🪁'), e: [opt('pedra', 'Pedra', '🪨'), opt('casa', 'Casa', '🏠')], elogio: 'Isso! A pipa voa no vento!' },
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
      rodada: (i) => {
        if (i === 0) usadas = [];
        const c = sortear(SOMBRAS, 1, usadas)[0]; usadas.push(c);
        return {
          fala: 'De quem é essa sombra?', elogio: escolher(['Isso! Achou a sombra!', 'Muito bem, detetive!']),
          prompt: `<div class="kg-big-emoji kg-sombra">${c}</div>`, certa: c, cols: 3,
          opcoes: embaralhar([c, ...sortear(SOMBRAS, 2, [c])]).map(z => ({ id: z, nome: 'Figura', html: `<span class="kg-emoji">${z}</span>` })),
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
    root.innerHTML = `
      <div class="kg-progress"><span class="kg-progress-fill"></span><span class="kg-progress-coin">🎈</span></div>
      <div class="kg-arena kg-ceu"></div>`;
    const ceu = root.querySelector('.kg-ceu'), fill = root.querySelector('.kg-progress-fill');
    let estouros = 0, fim = false, gerar = 0, raf = 0, t0 = performance.now();
    const baloes = [];
    ctx.aoFechar(() => cancelAnimationFrame(raf));
    function novo() {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kg-balao'; b.setAttribute('aria-label', 'Balão');
      b.style.setProperty('--c', escolher(CORES_B));
      const obj = { el: b, x: 8 + Math.random() * 72, y: 105, v: 9 + Math.random() * 6 };
      b.style.left = obj.x + '%';
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (b.classList.contains('pop')) return;
        b.classList.add('pop'); estouros++; tom(900, 60); tom(300, 90);
        fill.style.width = Math.min(100, estouros / META * 100) + '%';
        setTimeout(() => b.remove(), 300);
        if (estouros >= META && !fim) { fim = true; confete(); ctx.depois(800, () => ctx.fim(root, { nomeJogo: 'Balões', fala: 'Você estourou todos os balões!', deNovo: () => { chamar('voltarTelaModal'); K.abrir('baloes'); } })); }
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
  }));
})();

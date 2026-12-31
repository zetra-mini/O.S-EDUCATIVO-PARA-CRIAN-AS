/*
 * Nobi Kids — Jogos para crianças de 4 anos (celular)
 * ---------------------------------------------------------
 * Regras de todos os jogos daqui:
 *   • Nada para ler: Nobi fala a pergunta e o botão 🔊 repete.
 *   • Uma tarefa por tela, com 3 ou 4 figuras grandes.
 *   • Errar não tira nada: a figura balança, Nobi incentiva e, depois de
 *     2 erros, a resposta certa pisca para ajudar.
 *   • 5 rodadas curtas e uma comemoração no fim (deixa Nobi mais feliz).
 *
 * Abre dentro da tela de atividade do HUD (pushModalScreen), então o botão
 * voltar, o voltar do Android e o cabeçalho colorido funcionam igual aos outros jogos.
 */
(function () {
  'use strict';

  const RODADAS = 5;
  let sessao = 0;          // invalida timers de um jogo que já foi fechado
  let audioAtual = null;   // som de bicho tocando
  let timerSom = null;     // fallback de timeout do áudio atual

  // ---------- Utilidades ----------
  const chamar = (nome, ...args) => {
    try { if (typeof window[nome] === 'function') return window[nome](...args); }
    catch (e) { console.error('[KidGames]', nome, e); }
  };
  const falar = t => chamar('speak', t);
  const tom = (f, d) => chamar('playTone', f, d || 120);
  const FX = () => window.NobiEfeitos || null; // pulo, máscara e página que acompanha o dedo (efeitos.js)
  const embaralhar = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const sortear = (lista, n, excluir) => embaralhar(lista.filter(x => !excluir || !excluir.includes(x))).slice(0, n);
  const escolher = lista => lista[Math.floor(Math.random() * lista.length)];

  function nomeCrianca() {
    // fonte única: nomeDaCrianca() do HUD
    if (typeof window.nomeDaCrianca === 'function') return window.nomeDaCrianca();
    try {
      // appState é um "let" global do HUD: visível pelo nome, mas não em window
      const st = typeof appState !== 'undefined' ? appState : window.appState;
      const n = (st && st.config && st.config.child_name) || '';
      if (n && !/super her|pequeno inventor|^\s*campe[ãa]o\s*$|^\s*superestrela\s*$/i.test(n)) return n;
    } catch (e) {}
    return 'Estrela';
  }
  function pararSom() {
    if (timerSom) { clearTimeout(timerSom); timerSom = null; }
    if (audioAtual) { try { audioAtual.pause(); audioAtual.src = ''; } catch (e) {} audioAtual = null; }
  }
  function tocarSom(url, aoTerminar) {
    pararSom();
    const a = new Audio(url);
    audioAtual = a;
    let feito = false;
    const fim = () => {
      if (feito) return;
      feito = true;
      if (timerSom) { clearTimeout(timerSom); timerSom = null; }
      if (audioAtual === a) audioAtual = null;
      if (aoTerminar) aoTerminar();
    };
    a.addEventListener('ended', fim);
    a.addEventListener('error', fim);
    timerSom = setTimeout(fim, 4500); // sons longos não travam o jogo
    const p = a.play();
    if (p && p.catch) p.catch(fim);
  }
  function confete() {
    if (typeof window.confetti !== 'function') return;
    try { window.confetti({ particleCount: 70, spread: 75, origin: { y: 0.65 }, disableForReducedMotion: true }); } catch (e) {}
  }
  function recompensar(jogo) {
    fetch('/api/pet/brincar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jogo, pontos: 15 })
    }).then(r => r.json()).then(d => {
      if (d && d.status) chamar('atualizarStatusPou', d.status);
      chamar('atualizarPoteVisual');
    }).catch(() => {});
  }

  // ======================================================================
  // DADOS
  // ======================================================================
  const BICHOS = [
    { id: 'leao', nome: 'Leão', art: 'o', emoji: '🦁' },
    { id: 'gato', nome: 'Gato', art: 'o', emoji: '🐱' },
    { id: 'cachorro', nome: 'Cachorro', art: 'o', emoji: '🐶' },
    { id: 'vaca', nome: 'Vaca', art: 'a', emoji: '🐮' },
    { id: 'cavalo', nome: 'Cavalo', art: 'o', emoji: '🐴' },
    { id: 'pato', nome: 'Pato', art: 'o', emoji: '🦆' },
    { id: 'sapo', nome: 'Sapo', art: 'o', emoji: '🐸' },
    { id: 'elefante', nome: 'Elefante', art: 'o', emoji: '🐘' },
    { id: 'passaro', nome: 'Passarinho', art: 'o', emoji: '🐦' },
    { id: 'coruja', nome: 'Coruja', art: 'a', emoji: '🦉' },
    { id: 'urso', nome: 'Urso', art: 'o', emoji: '🐻' },
    { id: 'mico', nome: 'Macaco', art: 'o', emoji: '🐒' },
    { id: 'arara', nome: 'Arara', art: 'a', emoji: '🦜' },
    { id: 'pinguim', nome: 'Pinguim', art: 'o', emoji: '🐧' },
    { id: 'golfinho', nome: 'Golfinho', art: 'o', emoji: '🐬' },
    { id: 'baleia', nome: 'Baleia', art: 'a', emoji: '🐋' },
    { id: 'jacare', nome: 'Jacaré', art: 'o', emoji: '🐊' },
    { id: 'onca', nome: 'Onça', art: 'a', emoji: '🐆' }
  ];
  const somBicho = id => `/static/sounds/animais/${id}.mp3`;

  const CORES = [
    { id: 'vermelho', nome: 'vermelho', hex: '#ef4444' },
    { id: 'azul', nome: 'azul', hex: '#3b82f6' },
    { id: 'amarelo', nome: 'amarelo', hex: '#facc15' },
    { id: 'verde', nome: 'verde', hex: '#22c55e' },
    { id: 'laranja', nome: 'laranja', hex: '#f97316' },
    { id: 'roxo', nome: 'roxo', hex: '#a855f7' },
    { id: 'rosa', nome: 'rosa', hex: '#ec4899' },
    { id: 'marrom', nome: 'marrom', hex: '#92400e' }
  ];

  const FORMAS = [
    { id: 'circulo', nome: 'círculo', art: 'no', svg: '<circle cx="50" cy="50" r="42"/>' },
    { id: 'quadrado', nome: 'quadrado', art: 'no', svg: '<rect x="10" y="10" width="80" height="80" rx="6"/>' },
    { id: 'triangulo', nome: 'triângulo', art: 'no', svg: '<polygon points="50,8 94,90 6,90"/>' },
    { id: 'estrela', nome: 'estrela', art: 'na', svg: '<polygon points="50,5 61,38 96,38 68,59 78,93 50,72 22,93 32,59 4,38 39,38"/>' },
    { id: 'coracao', nome: 'coração', art: 'no', svg: '<path d="M50 90 C10 62 4 38 18 22 C30 9 46 14 50 28 C54 14 70 9 82 22 C96 38 90 62 50 90Z"/>' },
    { id: 'retangulo', nome: 'retângulo', art: 'no', svg: '<rect x="4" y="26" width="92" height="48" rx="5"/>' }
  ];
  const CORES_FORMAS = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f97316', '#a855f7', '#ec4899'];

  const LETRAS = [
    { l: 'A', p: 'Abelha', e: '🐝' }, { l: 'E', p: 'Estrela', e: '⭐' }, { l: 'I', p: 'Ilha', e: '🏝️' },
    { l: 'O', p: 'Ovo', e: '🥚' }, { l: 'U', p: 'Uva', e: '🍇' },
    { l: 'B', p: 'Bola', e: '⚽' }, { l: 'C', p: 'Casa', e: '🏠' }, { l: 'D', p: 'Dado', e: '🎲' },
    { l: 'F', p: 'Flor', e: '🌸' }, { l: 'G', p: 'Gato', e: '🐱' }, { l: 'J', p: 'Jacaré', e: '🐊' },
    { l: 'L', p: 'Leão', e: '🦁' }, { l: 'M', p: 'Maçã', e: '🍎' }, { l: 'N', p: 'Navio', e: '🚢' },
    { l: 'P', p: 'Pato', e: '🦆' }, { l: 'R', p: 'Rato', e: '🐭' }, { l: 'S', p: 'Sol', e: '☀️' },
    { l: 'T', p: 'Tomate', e: '🍅' }, { l: 'V', p: 'Vaca', e: '🐮' }, { l: 'Z', p: 'Zebra', e: '🦓' }
  ];
  const VOGAIS = LETRAS.slice(0, 5);
  const COR_LETRA = ['#f97316', '#3b82f6', '#22c55e', '#ec4899', '#a855f7', '#eab308'];

  const COISAS_CONTAR = [
    { e: '🍎', plural: 'maçãs', f: true }, { e: '🍌', plural: 'bananas', f: true },
    { e: '⭐', plural: 'estrelas', f: true }, { e: '🐟', plural: 'peixinhos', f: false },
    { e: '🚗', plural: 'carrinhos', f: false }, { e: '🎈', plural: 'balões', f: false },
    { e: '🐥', plural: 'pintinhos', f: false }, { e: '🍓', plural: 'morangos', f: false }
  ];
  const NUM = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];
  const numPorExtenso = (n, fem) => (fem && n === 1) ? 'uma' : (fem && n === 2) ? 'duas' : NUM[n];

  // ======================================================================
  // MOTOR DO QUIZ (perguntar → tocar na figura certa)
  // ======================================================================
  // Fases: cada jogo lembra em que fase a criança está (no próprio aparelho)
  const memoriaFases = {};
  function lerFase(id) {
    try { const v = parseInt(localStorage.getItem('jk_fase_' + id), 10); if (!isNaN(v)) return v; } catch (e) {}
    return memoriaFases[id] || 0;
  }
  function salvarFase(id, n) {
    memoriaFases[id] = n;
    try { localStorage.setItem('jk_fase_' + id, String(n)); } catch (e) {}
  }
  // Fase guardada; sem nenhuma guardada, a que combina com a idade (jogos por idade)
  function faseDe(id, inicial) {
    try { if (localStorage.getItem('jk_fase_' + id) !== null) return lerFase(id); } catch (e) {}
    return id in memoriaFases ? memoriaFases[id] : (inicial || 0);
  }

  function abrirQuiz(def) {
    const minhaSessao = ++sessao;
    pararSom();
    const vivo = () => minhaSessao === sessao && document.querySelector(`.kg-root[data-s="${minhaSessao}"]`);
    const depois = (ms, fn) => setTimeout(() => { if (vivo()) fn(); }, ms);

    const limpar = () => { if (minhaSessao === sessao) { sessao++; pararSom(); } };

    chamar('pushModalScreen', def.titulo, (body) => {
      body.innerHTML = '';
      const root = document.createElement('div');
      root.className = 'kg-root';
      root.dataset.s = String(minhaSessao);
      body.appendChild(root);

      const TOTAL = def.rodadas || RODADAS;
      const FASES = def.fases || 1;
      const chaveFase = def.idFase || def.nomeJogo;
      let nivel = Math.max(0, Math.min(FASES - 1, faseDe(chaveFase, def.faseInicial)));
      let rodada = 0;
      let atual = null;
      let erros = 0;
      let travado = false;

      function estrelasHtml() {
        let h = '';
        for (let i = 0; i < TOTAL; i++) h += `<span class="kg-star${i < rodada ? ' on' : ''}">★</span>`;
        return h;
      }

      function montarRodada() {
        erros = 0;
        travado = false;
        atual = def.rodada(rodada, nivel);
        const ops = atual.opcoes;
        const cols = atual.cols || (ops.length === 4 ? 2 : 3);
        root.innerHTML = `
          <div class="kg-top">
            ${FASES > 1 ? `<div class="kg-fase" aria-label="Fase ${nivel + 1}"><span>🏅</span><b>${nivel + 1}</b></div>` : ''}
            <div class="kg-stars" aria-label="Rodada ${rodada + 1} de ${TOTAL}">${estrelasHtml()}</div>
            <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
          </div>
          <div class="kg-main kg-n${ops.length}${atual.lista ? ' kj-lista' : ''}">
            <div class="kg-prompt">${atual.prompt}</div>
            <div class="kg-options" style="--cols:${cols}">
              ${ops.map(o => `<button type="button" class="kg-opt ${o.classe || ''}" data-id="${o.id}" aria-label="${o.nome}">${o.html}</button>`).join('')}
            </div>
          </div>`;
        if (atual.jaTraduzido) root.querySelector('.kg-main').setAttribute('data-no-i18n', ''); // já no idioma
        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); perguntar(); });
        root.querySelectorAll('.kg-opt').forEach(b => b.addEventListener('click', () => tocar(b)));
        if (atual.aoMontar) atual.aoMontar(root);
        perguntar();
      }

      // Conteúdo que já vem no idioma (palavras, rimas) não passa pelo tradutor
      const dizer = t => chamar('speak', t, atual && atual.jaTraduzido ? { jaTraduzido: true } : undefined);

      function perguntar() {
        if (atual.perguntar) return atual.perguntar();
        if (atual.som) tocarSom(atual.som, () => { if (vivo()) dizer(atual.fala); });
        else dizer(atual.fala);
      }

      function tocar(botao) {
        if (travado || botao.classList.contains('kg-dim')) return;
        const id = botao.dataset.id;
        if (id === String(atual.certa)) {
          travado = true;
          pararSom();
          botao.classList.add('kg-ok');
          botao.parentNode.classList.add('kg-foco'); // só a resposta certa fica acesa
          rodada++;
          root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < rodada));
          if (FX()) FX().revelar(root.querySelectorAll('.kg-star')[rodada - 1], 'subir');
          tom(523, 90); depois(90, () => tom(659, 90)); depois(180, () => tom(784, 160));
          confete();
          const espera = atual.aoAcertar ? atual.aoAcertar(root, falar, depois) : (dizer(atual.elogio), 1900);
          depois(espera, () => (rodada >= TOTAL ? fim() : montarRodada()));
        } else {
          erros++;
          tom(220, 160);
          botao.classList.add('kg-no');
          setTimeout(() => { botao.classList.remove('kg-no'); botao.classList.add('kg-dim'); }, 450);
          // o jogo pode explicar o erro (ex.: "Essa é a lixeira do vidro...")
          const dica = typeof atual.dicaErro === 'function' ? atual.dicaErro(botao.dataset.id) : '';
          if (dica) dizer(dica);
          else falar(escolher(['Quase! Tente outra vez!', 'Ops! Tenta de novo!', 'Hmm, não é esse. Tenta outro!']));
          if (erros >= 2) {
            const certo = root.querySelector(`.kg-opt[data-id="${atual.certa}"]`);
            if (certo) { certo.classList.add('kg-hint'); certo.parentNode.classList.add('kg-foco'); }
          }
        }
      }

      function fim() {
        if (FASES < 2) {
          mostrarFim(root, { jogo: def.nomeJogo, estrelas: TOTAL, aoRepetir: () => { rodada = 0; montarRodada(); } });
          return;
        }
        const nome = nomeCrianca();
        const subiu = nivel < FASES - 1;
        const feita = nivel + 1;
        if (subiu) { nivel++; salvarFase(chaveFase, nivel); }
        mostrarFim(root, {
          jogo: def.nomeJogo, estrelas: TOTAL,
          trofeu: subiu ? '🏅' : '🏆',
          titulo: subiu ? `Fase ${feita} completa!` : `Todas as fases, ${nome}!`,
          fala: subiu ? `Parabéns, ${nome}! Você passou para a fase ${numPorExtenso(nivel + 1) || nivel + 1}! Vai ficar um pouquinho mais difícil. Vamos?`
                      : `Uau, ${nome}! Você terminou todas as fases! Você é uma estrela!`,
          iconeRepetir: subiu ? '🚀' : '🔁',
          textoRepetir: subiu ? `Fase ${nivel + 1}` : 'De novo',
          aoRepetir: () => { rodada = 0; montarRodada(); }
        });
      }

      montarRodada();
    }, true, limpar);
  }

  // Comemoração no fim de um jogo: troféu, estrelas, "De novo" e "Sair"
  function mostrarFim(root, o) {
    o = o || {};
    if (o.jogo) recompensar(o.jogo);
    const nome = nomeCrianca();
    const estrelas = o.estrelas == null ? RODADAS : o.estrelas;
    root.innerHTML = `
      <div class="kg-end">
        <div class="kg-trophy"></div>
        <div class="kg-end-title"></div>
        ${estrelas ? `<div class="kg-end-stars">${'<span>★</span>'.repeat(estrelas)}</div>` : ''}
        <div class="kg-end-actions">
          <button type="button" class="kg-big kg-again"><span></span><span></span></button>
          <button type="button" class="kg-big kg-exit"><span></span><span></span></button>
        </div>
      </div>`;
    // Textos entram como texto puro: o nome da criança e os títulos nunca viram HTML
    const texto = (sel, t) => { const el = root.querySelector(sel); if (el) el.textContent = t; };
    texto('.kg-trophy', o.trofeu || '🏆');
    texto('.kg-end-title', o.titulo || `Parabéns, ${nome}!`);
    texto('.kg-again span:first-child', o.iconeRepetir || '🔁');
    texto('.kg-again span:last-child', o.textoRepetir || 'De novo');
    texto('.kg-exit span:first-child', o.iconeSair || '🏠');
    texto('.kg-exit span:last-child', o.textoSair || 'Sair');
    const depois = (ms, fn) => setTimeout(() => { if (root.isConnected && root.querySelector('.kg-end')) fn(); }, ms);
    if (FX()) {
      FX().revelar(root.querySelector('.kg-trophy'));
      root.querySelectorAll('.kg-end-stars span').forEach((s, i) => FX().pulsar(s, 350 + i * 130));
    }
    confete(); depois(500, confete);
    tom(523, 120); depois(140, () => tom(659, 120)); depois(280, () => tom(784, 120)); depois(420, () => tom(1047, 260));
    // jaTraduzido: título e fala que o jogo já escreveu no idioma da criança não passam pelo tradutor
    if (o.jaTraduzido && o.titulo) root.querySelector('.kg-end-title').setAttribute('data-no-i18n', '');
    if (o.jaTraduzido && o.fala) chamar('speak', o.fala, { jaTraduzido: true });
    else falar(o.fala || `Parabéns, ${nome}! Você ganhou ${estrelas === 1 ? 'uma estrela' : (numPorExtenso(estrelas, true) || 'muitas') + ' estrelas'}! Nobi ficou muito feliz!`);
    root.querySelector('.kg-again').addEventListener('click', () => { tom(660, 80); if (o.aoRepetir) o.aoRepetir(); });
    root.querySelector('.kg-exit').addEventListener('click', () => { tom(523, 80); if (o.aoSair) o.aoSair(); else chamar('voltarTelaModal'); });
  }

  // Comemoração usada pelos jogos de kid_games_mais.js (mesma tela de mostrarFim)
  function telaFim(root, o) {
    root.className = 'kg-root'; // tira layouts especiais do jogo (leitor, arcade...)
    mostrarFim(root, { jogo: o.nomeJogo, estrelas: o.estrelas || RODADAS, fala: o.fala, aoRepetir: o.deNovo });
  }

  // Tela livre (para jogos que não são "pergunta → figura"): cuida da sessão,
  // dos timers e da limpeza quando a criança sai (voltar, Android, Início).
  function abrirTela(titulo, montar) {
    const minhaSessao = ++sessao;
    pararSom();
    const limpezas = [];
    const vivo = () => minhaSessao === sessao && !!document.querySelector(`.kg-root[data-s="${minhaSessao}"]`);
    const ctx = {
      vivo,
      depois: (ms, fn) => { const t = setTimeout(() => { if (vivo()) fn(); }, ms); limpezas.push(() => clearTimeout(t)); return t; },
      aoFechar: fn => limpezas.push(fn),
      falar, tom, confete,
      fim: (root, o) => telaFim(root, Object.assign({ depois: ctx.depois }, o))
    };
    chamar('pushModalScreen', titulo, (body) => {
      body.innerHTML = '';
      const root = document.createElement('div');
      root.className = 'kg-root';
      root.dataset.s = String(minhaSessao);
      body.appendChild(root);
      montar(root, ctx);
    }, true, () => {
      if (minhaSessao === sessao) { sessao++; pararSom(); }
      while (limpezas.length) { try { limpezas.pop()(); } catch (e) {} }
    });
  }

  // Páginas com setas grandes, para quem ainda não lê: cartões grandes e nada de rolar a tela
  function paginar(caixa, pager, itens, porPagina, htmlDe, aoTocar) {
    const total = Math.max(1, Math.ceil(itens.length / porPagina));
    let pagina = 0;
    pager.innerHTML = '<button type="button" class="kg-seta" data-d="-1" aria-label="Página anterior">⬅️</button>' +
      '<span class="kg-pontos"></span><button type="button" class="kg-seta" data-d="1" aria-label="Próxima página">➡️</button>';
    const [antes, depois] = pager.querySelectorAll('.kg-seta');
    function mostrar(n) {
      pagina = Math.max(0, Math.min(total - 1, n));
      const daqui = itens.slice(pagina * porPagina, (pagina + 1) * porPagina);
      caixa.innerHTML = daqui.map(htmlDe).join('');
      Array.from(caixa.children).forEach((el, i) => el.addEventListener('click', () => aoTocar(daqui[i], el)));
      pager.querySelector('.kg-pontos').innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i === pagina ? 'on' : ''}"></i>`).join('');
      antes.disabled = pagina === 0;
      depois.disabled = pagina === total - 1;
      pager.hidden = total < 2;
    }
    const tem = lado => pagina + lado >= 0 && pagina + lado < total;
    const ir = lado => {
      tom(lado > 0 ? 784 : 523, 60);
      mostrar(pagina + lado);
      if (FX()) FX().entrar(caixa, lado);
    };
    [antes, depois].forEach(b => b.addEventListener('click', () => ir(Number(b.dataset.d))));
    if (FX()) FX().virarComDedo(caixa, { alvo: () => caixa, tem, ir });
    mostrar(0);
  }

  // ======================================================================
  // OS JOGOS
  // ======================================================================
  const JOGOS = {};

  // 🔊 Adivinhe o bicho pelo som
  JOGOS.bichos_som = () => {
    let usados = [];
    abrirQuiz({
      titulo: '🔊 Que Bicho É?',
      nomeJogo: 'Que bicho é',
      fases: 3,
      rodada: (i, nivel) => {
        if (i === 0) usados = [];
        // fase 1: bichos da fazenda e de casa; fase 2: todos; fase 3: 4 opções
        const banco = nivel === 0 ? BICHOS.slice(0, 8) : BICHOS;
        const certo = sortear(banco, 1, usados)[0];
        usados.push(certo);
        const opcoes = embaralhar([certo, ...sortear(banco, nivel >= 2 ? 3 : 2, [certo])]);
        return {
          som: somBicho(certo.id),
          fala: 'Que bicho faz esse barulho?',
          elogio: `Isso! É ${certo.art} ${certo.nome.toLowerCase()}!`,
          prompt: '<div class="kg-speaker">🔊</div>',
          certa: certo.id,
          cols: opcoes.length === 4 ? 2 : 3,
          opcoes: opcoes.map(b => ({ id: b.id, nome: b.nome, html: `<span class="kg-emoji">${b.emoji}</span><span class="kg-label">${b.nome}</span>` }))
        };
      }
    });
  };

  // 🔢 Contar de 1 a 5 (e um pouco mais no fim)
  JOGOS.contar = () => {
    abrirQuiz({
      titulo: '✋ Contar',
      nomeJogo: 'Contar',
      fases: 4,
      rodada: (i, nivel) => {
        // fase 1: até 3 · fase 2: até 5 · fase 3: até 7 · fase 4: até 10
        const teto = [3, 5, 7, 10][nivel];
        const minimo = nivel >= 2 ? 3 : 1;
        const n = minimo + Math.floor(Math.random() * (teto - minimo + 1));
        const coisa = escolher(COISAS_CONTAR);
        const outros = sortear([...Array(10)].map((_, k) => k + 1).filter(x => x !== n && Math.abs(x - n) <= 3), 2);
        const cols = n <= 3 ? n : n === 4 ? 2 : n <= 9 ? 3 : 4;
        const linhas = Math.ceil(n / cols);
        const itens = Array.from({ length: n }, (_, k) => `<span class="kg-count-item" data-k="${k}">${coisa.e}</span>`).join('');
        return {
          fala: `Quantos ${coisa.plural} tem aqui? Toque em cada um para contar! Depois toque no número!`.replace('Quantos', coisa.f ? 'Quantas' : 'Quantos'),
          // Contar de verdade: cada toque acende o objeto e Nobi fala o número
          aoMontar: (root) => {
            let contados = 0;
            root.querySelectorAll('.kg-count-item').forEach(el => el.addEventListener('click', () => {
              if (el.classList.contains('contado')) return;
              contados++;
              el.classList.add('contado', 'lit');
              el.setAttribute('data-n', String(contados));
              tom(440 + contados * 60, 90);
              falar(numPorExtenso(contados, coisa.f) || String(contados));
            }));
          },
          prompt: `<div class="kg-count" style="--cc:${cols}; --cr:${linhas}">${itens}</div>`,
          certa: n,
          cols: 3,
          opcoes: embaralhar([n, ...outros]).map(x => ({ id: x, nome: String(x), classe: 'kg-num', html: `<span class="kg-digit">${x}</span>` })),
          aoAcertar: (root, dizer, agendar) => {
            // Conta junto com a criança, acendendo cada objeto
            const passos = [];
            for (let k = 1; k <= n; k++) passos.push(numPorExtenso(k, coisa.f));
            dizer(`${passos.join(', ')}! São ${numPorExtenso(n, coisa.f)} ${coisa.plural}! Muito bem!`);
            root.querySelectorAll('.kg-count-item').forEach((el, k) => agendar(450 * k + 200, () => el.classList.add('lit')));
            return 450 * n + 2200;
          }
        };
      }
    });
  };

  // 🎨 Cores
  JOGOS.cores = () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🎨 Cores',
      nomeJogo: 'Cores',
      fases: 3,
      rodada: (i, nivel) => {
        if (i === 0) usadas = [];
        const certa = sortear(CORES, 1, usadas)[0];
        usadas.push(certa);
        // fase 1: 3 cores · fase 2: 4 cores · fase 3: 6 cores
        const ops = embaralhar([certa, ...sortear(CORES, [2, 3, 5][nivel], [certa])]);
        return {
          fala: `Toque na cor ${certa.nome}!`,
          elogio: `Isso! ${certa.nome[0].toUpperCase() + certa.nome.slice(1)}!`,
          prompt: '<div class="kg-big-emoji">🎨</div>',
          certa: certa.id,
          cols: ops.length === 4 ? 2 : 3,
          opcoes: ops.map(c => ({ id: c.id, nome: c.nome, html: `<span class="kg-color" style="--c:${c.hex}"></span>` }))
        };
      }
    });
  };

  // 🔷 Formas
  JOGOS.formas = () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🔷 Formas',
      nomeJogo: 'Formas',
      fases: 3,
      rodada: (i, nivel) => {
        if (i === 0) usadas = [];
        // fase 1: círculo, quadrado, triângulo · depois todas as formas e mais opções
        const banco = nivel === 0 ? FORMAS.slice(0, 3) : FORMAS;
        const certa = sortear(banco, 1, usadas.filter(u => banco.includes(u)).length < banco.length ? usadas : [])[0];
        usadas.push(certa);
        const ops = embaralhar([certa, ...sortear(banco, nivel === 0 ? 2 : nivel === 1 ? 3 : 5, [certa])]);
        const cores = sortear(CORES_FORMAS, 4);
        return {
          fala: `Toque ${certa.art} ${certa.nome}!`,
          elogio: `Muito bem! Esse é ${certa.art === 'na' ? 'a' : 'o'} ${certa.nome}!`,
          prompt: '<div class="kg-big-emoji">🔷</div>',
          certa: certa.id,
          cols: ops.length === 4 ? 2 : 3,
          opcoes: ops.map((f, k) => ({ id: f.id, nome: f.nome, html: `<svg class="kg-shape" viewBox="0 0 100 100" fill="${cores[k]}" aria-hidden="true">${f.svg}</svg>` }))
        };
      }
    });
  };

  // 🔤 Letras: primeiro as vogais, depois outras letras
  JOGOS.letras = () => {
    // 6 anos ou mais: o som das letras, das sílabas e das palavras (kid_jogos_palavras.js)
    if (window.KidSomLetras && window.KidIdade.faixa('3-5') !== '3-5') return window.KidSomLetras();
    let usadas = [];
    abrirQuiz({
      titulo: '🔤 Letras',
      nomeJogo: 'Letras',
      fases: 4,
      rodada: (i, nivel) => {
        if (i === 0) usadas = [];
        // fase 1: vogais · fase 2: consoantes · fase 3: todas · fase 4: todas com 4 opções
        const banco = nivel === 0 ? VOGAIS : nivel === 1 ? LETRAS.slice(5) : LETRAS;
        const certa = sortear(banco, 1, usadas)[0];
        usadas.push(certa);
        const ops = embaralhar([certa, ...sortear(banco, nivel >= 3 ? 3 : 2, [certa])]);
        return {
          fala: `Toque na letra ${certa.l}! ${certa.l} de ${certa.p}!`,
          elogio: `Isso! ${certa.l} de ${certa.p}!`,
          prompt: `<div class="kg-word"><span class="kg-big-emoji">${certa.e}</span><span class="kg-word-text"><b>${certa.p[0]}</b>${certa.p.slice(1)}</span></div>`,
          certa: certa.l,
          cols: ops.length === 4 ? 2 : 3,
          opcoes: ops.map((x, k) => ({ id: x.l, nome: 'Letra ' + x.l, classe: 'kg-letter-opt', html: `<span class="kg-letter" style="color:${COR_LETRA[(LETRAS.indexOf(x) + k) % COR_LETRA.length]}">${x.l}</span>` }))
        };
      }
    });
  };

  // 🦁 Sons dos bichos: brincar livre, toca o som e fala o nome
  JOGOS.bichos_explorar = () => {
    const minhaSessao = ++sessao;
    pararSom();
    chamar('pushModalScreen', '🦁 Sons dos Bichos', (body) => {
      body.innerHTML = `
        <div class="kg-root kg-explore" data-s="${minhaSessao}">
          <div class="kg-explore-grid kg-pagina"></div>
          <div class="kg-pager"></div>
        </div>`;
      falar('Toque num bichinho para ouvir o som dele!');
      paginar(body.querySelector('.kg-explore-grid'), body.querySelector('.kg-pager'), BICHOS, 6,
        b => `<button type="button" class="kg-explore-card" data-id="${b.id}" aria-label="${b.nome}"><span class="kg-emoji">${b.emoji}</span><span class="kg-label">${b.nome}</span></button>`,
        (b, card) => {
          body.querySelectorAll('.kg-explore-card.tocando').forEach(c => c.classList.remove('tocando'));
          card.classList.add('tocando');
          chamar('pararTodosAudiosESpeech');
          tocarSom(somBicho(b.id), () => {
            if (minhaSessao !== sessao) return;
            card.classList.remove('tocando');
            falar(`${b.art === 'a' ? 'A' : 'O'} ${b.nome.toLowerCase()}!`);
          });
        });
    }, true, () => { if (minhaSessao === sessao) { sessao++; pararSom(); } });
  };

  // Marca o corpo da tela quando um jogo daqui está aberto (o CSS tira as margens)
  function observarCorpo() {
    const body = document.getElementById('modal-body');
    if (!body) return;
    const marcar = () => body.classList.toggle('kg-host', !!body.querySelector(':scope > .kg-root'));
    new MutationObserver(marcar).observe(body, { childList: true });
    marcar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observarCorpo);
  else observarCorpo();

  window.KidGames = {
    abrir(id) {
      const f = JOGOS[id];
      if (!f) return false;
      f();
      return true;
    },
    existe: id => !!JOGOS[id],
    lista: () => Object.keys(JOGOS),
    // Outros arquivos de jogos (kid_jogos_classicos.js e kid_games_mais.js) usam o mesmo motor
    registrar(id, fn) { JOGOS[id] = fn; },
    u: {
      chamar, falar, tom, embaralhar, sortear, escolher, nomeCrianca, pararSom, tocarSom,
      confete, recompensar, abrirQuiz, mostrarFim, numPorExtenso,
      novaSessao: () => { pararSom(); return ++sessao; },
      ativa: s => s === sessao,
      encerrar: s => { if (s === sessao) { sessao++; pararSom(); } }
    },
    motor: { lerFase, salvarFase, faseDe, abrirQuiz, abrirTela, telaFim, falar, tom, embaralhar, sortear, escolher, confete,
             recompensar, nomeCrianca, tocarSom, pararSom, chamar, paginar }
  };
})();

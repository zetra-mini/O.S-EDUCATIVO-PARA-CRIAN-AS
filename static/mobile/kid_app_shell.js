/*
 * Nobi Kids — Casca de Aplicativo para Celular (criança de 4 anos)
 * ---------------------------------------------------------------------
 * Ativa apenas em celulares. Reaproveita todos os jogos do HUD (JOGOS_KATALOGO).
 *
 *   Início (estilo bichinho virtual): só Nobi grande, os 4 cuidados no topo
 *   (comer, banho, brincar, dormir) e embaixo: Jogos · FALAR · Loja.
 *   Jogos → 6 categorias → até 7 atividades → jogo em tela cheia.
 *
 * O voltar do Android usa o histórico do navegador (pushState/popstate).
 */
(function () {
  'use strict';

  // ---------- Quando ativar ----------
  function deveAtivar() {
    try {
      const forcar = new URLSearchParams(location.search).get('app');
      if (forcar === '1') { localStorage.setItem('kid_app_mode', '1'); return true; }
      if (forcar === '0') { localStorage.setItem('kid_app_mode', '0'); return false; }
      const salvo = localStorage.getItem('kid_app_mode');
      if (salvo === '1') return true;
      if (salvo === '0') return false;
    } catch (e) {}
    const menorLado = Math.min(window.screen.width || 9999, window.screen.height || 9999);
    const toque = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    return window.matchMedia('(max-width: 820px)').matches || (toque && menorLado <= 820);
  }

  if (!deveAtivar()) return;
  document.documentElement.classList.add('kid-app');

  // ---------- Organização das atividades ----------
  // Lista única em jogos_dados.js (o Painel dos Pais também lê de lá)
  const CATEGORIAS = window.NOBI_CATEGORIAS || [];
  const AVANCADOS = CATEGORIAS.flatMap(c => c.itens.filter(i => i.avancado).map(i => i.id));
  // appState é um "let" global do HUD: não fica em window, mas é visível pelo nome entre scripts
  const estadoHud = () => (typeof appState !== 'undefined' ? appState : window.appState);
  const avancadosLiberados = () => { const st = estadoHud(); return !!(st && st.config && st.config.jogos_avancados); };
  // Jogos que os pais guardaram (Painel > Tempo de tela e apps > Jogos): não aparecem nem abrem por voz
  const estaGuardado = id => { const st = estadoHud(); const v = st && st.config && st.config.jogos_ocultos; return Array.isArray(v) && v.includes(id); };

  const COR_PADRAO = '#0284c7';
  let tituloFixo = null;      // título curto mostrado no cabeçalho do jogo
  const pilha = [];           // páginas abertas por cima do Início: 'jogos' e/ou categoria
  let ignorarProximoPop = false;

  // ---------- Utilidades ----------
  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    });
    if (html != null) e.innerHTML = html;
    return e;
  }
  const chamar = (nome, ...args) => {
    try { if (typeof window[nome] === 'function') return window[nome](...args); }
    catch (e) { console.error('[KidApp]', nome, e); }
  };
  const falar = t => chamar('speak', t);
  const bip = f => chamar('playTone', f || 660, 70);
  function nomeCrianca() {
    // fonte única: nomeDaCrianca() do HUD
    if (typeof window.nomeDaCrianca === 'function') return window.nomeDaCrianca();
    try {
      const st = estadoHud();
      const n = (st && st.config && st.config.child_name) || localStorage.getItem('child_name');
      if (n && !/super her|pequeno inventor|^\s*campe[ãa]o\s*$|^\s*superestrela\s*$/i.test(n)) return n;
    } catch (e) {}
    return 'Estrela';
  }
  function modalAberto() {
    const m = document.getElementById('activity-modal');
    return !!(m && m.classList.contains('open'));
  }
  // Cor da seção (Ler, Números...). Sem seção: vale a cor do tema escolhido pelos pais.
  function definirCor(cor) {
    if (cor && cor !== COR_PADRAO) document.documentElement.style.setProperty('--kid-cor', cor);
    else document.documentElement.style.removeProperty('--kid-cor');
  }

  // ======================================================================
  // INÍCIO — estilo bichinho virtual
  // ======================================================================
  // Cuidados de ROBÔ: carregar a bateria, polir a lataria, brincar e descansar
  // Robô carrega e é polido; gatinho, dino e unicórnio comem e tomam banho (a lógica é a mesma)
  const MASCOTE_EMOJI = { robo: '🤖', gato: '🐱', dino: '🦖', unicornio: '🦄' };
  function mascoteAtual() { return document.documentElement.getAttribute('data-mascote') || 'robo'; }
  function ehRobo() { return mascoteAtual() === 'robo' || !MASCOTE_EMOJI[mascoteAtual()]; }
  const CUIDADO_BICHO = { alimentacao: { emoji: '🍎', nome: 'Comer' }, higiene: { emoji: '🛁', nome: 'Banho' } };
  // 🌙/☀️ O botão diz o que vai acontecer: acordado, "Dormir"; dormindo, "Acordar" (o HUD avisa pelo evento 'nobi:sono')
  const ACORDAR = { emoji: '☀️', nome: 'Acordar' };
  function rotuloCuidado(c) {
    if (c.id === 'energia') return document.documentElement.hasAttribute('data-dormindo') ? ACORDAR : c;
    return (!ehRobo() && CUIDADO_BICHO[c.id]) || c;
  }

  const CUIDADOS = [
    { id: 'alimentacao', emoji: '🔋', nome: 'Carregar', acao: () => carregarRobo() },
    { id: 'higiene', emoji: '🧽', nome: 'Polir', acao: () => polirRobo() },
    { id: 'diversao', emoji: '⚽', nome: 'Brincar', acao: () => chamar('brincarBolaPou') },
    { id: 'energia', emoji: '🌙', nome: 'Dormir', acao: () => chamar('alternarAbajurSonoPou') }
  ];
  const tocar = (f, ms, atraso) => setTimeout(() => chamar('playTone', f, ms), atraso || 0);

  // Partículas sobre Nobi (raios, brilhos, espuma)
  function efeito(simbolos, classe, qtd, duracao) {
    const palco = document.getElementById('pou-room-stage');
    if (!palco) return;
    let fx = document.getElementById('kid-fx');
    if (!fx) { fx = el('div', { id: 'kid-fx', 'aria-hidden': 'true' }); palco.appendChild(fx); }
    for (let i = 0; i < qtd; i++) {
      const p = el('span', { class: 'kid-fx-p ' + classe }, simbolos[i % simbolos.length]);
      p.style.left = (18 + Math.random() * 64) + '%';
      p.style.top = (30 + Math.random() * 45) + '%';
      p.style.animationDelay = (i * (duracao / qtd)) + 'ms';
      fx.appendChild(p);
      setTimeout(() => p.remove(), duracao + 1400);
    }
  }
  function brilharPeito(ms) {
    const m = document.getElementById('pou-mascot');
    if (!m) return;
    m.classList.add('kid-carregando');
    setTimeout(() => m.classList.remove('kid-carregando'), ms);
  }

  // 🔋 Carregar: raios entram no peito de Nobi e a bateria enche
  let ocupado = false;
  function carregarRobo() {
    if (ocupado) return; ocupado = true;
    const robo = ehRobo();
    chamar('mostrarFalaPou', robo ? '⚡ Bzzz... Carregando a bateria!' : '🍎 Nham, nham... que comidinha gostosa!');
    efeito(robo ? ['⚡'] : ['🍎', '🍓', '🥕'], 'kid-fx-raio', 8, 1200);
    brilharPeito(1800);
    [392, 440, 494, 523, 587, 659, 784].forEach((f, i) => tocar(f, 90, i * 180));
    fetch('/api/pet/alimentar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pontos: 25, nome: 'Energia', moedas: 0 }) })
      .then(r => r.json()).then(d => { if (d && d.status) chamar('atualizarStatusPou', d.status); chamar('atualizarPoteVisual'); })
      .catch(() => {});
    setTimeout(() => {
      ocupado = false;
      if (robo) {
        chamar('mostrarFalaPou', '🔋 Bateria cheia! Valeu!');
        chamar('speak', `Bateria cheia! Valeu por me carregar, ${nomeCrianca()}! Bip bip!`);
      } else {
        chamar('mostrarFalaPou', '😋 Barriguinha cheia! Valeu!');
        chamar('speak', `Que delícia! Barriguinha cheia! Valeu pela comidinha, ${nomeCrianca()}!`);
      }
    }, 1700);
  }
  // 🧽 Polir: espuma e brilhos na lataria
  function polirRobo() {
    if (ocupado) return; ocupado = true;
    const robo = ehRobo();
    chamar('mostrarFalaPou', robo ? '🧽 Esfrega, esfrega... polindo a lataria!' : '🛁 Esfrega, esfrega... banho de espuma!');
    efeito(['💦', '✨', '💧'], 'kid-fx-espuma', 9, 1000);
    [660, 620, 700, 640, 720].forEach((f, i) => tocar(f, 70, i * 160));
    setTimeout(() => efeito(['✨', '⭐'], 'kid-fx-brilho', 8, 700), 1100);
    fetch('/api/pet/banho', { method: 'POST' })
      .then(r => r.json()).then(d => { if (d && d.status) chamar('atualizarStatusPou', d.status); }).catch(() => {});
    setTimeout(() => {
      ocupado = false;
      chamar('mostrarFalaPou', robo ? '✨ Brilhando! Que lataria limpinha!' : '✨ Que cheirinho bom de banho!');
      chamar('speak', robo ? 'Uau! Estou brilhando! Lataria limpinha!' : 'Que banho gostoso! Agora estou cheirosinho de flor!');
      tocar(1047, 160); tocar(1319, 200, 150);
    }, 1900);
  }

  // 🔋 Bateria de Nobi (topo) = bateria REAL do celular (lida em hud_voz_bateria.js,
  // fonte única: lerBateriaDoAparelho / evento 'lumi:bateria'). Sem bateria conhecida
  // (ex.: computador na tomada), cai na média dos 4 cuidados, como antes.
  let bateriaAtual = 100;
  let mediaCuidados = null;
  function bateriaDoAparelho() {
    let b = window.lumiBateria;
    if (!b && typeof window.lerBateriaDoAparelho === 'function') {
      try { b = window.lerBateriaDoAparelho(); } catch (e) { b = null; }
    }
    return b && b.presente && typeof b.porcentagem === 'number' ? b : null;
  }
  function desenharBateria() {
    const b = document.getElementById('kid-bateria');
    const fill = document.getElementById('kid-bateria-fill');
    if (!b || !fill) return;
    const aparelho = bateriaDoAparelho();
    let carregando = false;
    if (aparelho) {
      bateriaAtual = Math.max(0, Math.min(100, Math.round(aparelho.porcentagem)));
      carregando = Boolean(aparelho.carregando);
    } else if (mediaCuidados != null) {
      bateriaAtual = mediaCuidados;
    } else {
      return;
    }
    fill.style.width = Math.max(6, bateriaAtual) + '%';
    b.classList.toggle('baixa', bateriaAtual <= 20);
    b.classList.toggle('media', bateriaAtual > 20 && bateriaAtual < 50);
    b.classList.toggle('carregando', carregando);
    b.classList.toggle('do-aparelho', Boolean(aparelho));
    const pct = document.getElementById('kid-bateria-pct');
    if (pct) pct.textContent = aparelho ? bateriaAtual + '%' : '';
    b.setAttribute('aria-label', aparelho
      ? `Bateria do Nobi: ${bateriaAtual}%${carregando ? ', carregando' : ''}. Toque para cuidar de Nobi`
      : 'Cuidar de Nobi');
  }
  function atualizarBateria(pet) {
    const ids = ['alimentacao', 'higiene', 'diversao', 'energia'];
    const vals = ids.map(k => Number(pet[k])).filter(v => !isNaN(v));
    if (vals.length) mediaCuidados = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    desenharBateria();
  }
  window.addEventListener('lumi:bateria', desenharBateria);
  function falarBateria() {
    bip(700);
    const aparelho = bateriaDoAparelho();
    let frase;
    if (aparelho) {
      const n = bateriaAtual;
      frase = aparelho.carregando
        ? `Estou carregando! Minha bateria está em ${n}%. Que delícia de energia!`
        : n >= 50 ? `Minha bateria está em ${n}%! Estou cheio de energia! Vamos brincar?`
        : n > 20 ? `Minha bateria está em ${n}%. Daqui a pouco vou precisar do carregador!`
        : `Minha bateria está fraquinha, só ${n}%! Chame o papai ou a mamãe para me colocar no carregador!`;
    } else {
      frase = bateriaAtual >= 65 ? 'Estou cheio de energia! Vamos brincar?'
        : bateriaAtual >= 35 ? 'Minha bateria está pela metade. Cuida de mim? Escolha o que eu preciso!'
        : 'Minha bateria está fraquinha! Me carrega, me limpa e brinca comigo!';
    }
    chamar('mostrarFalaPou', '🔋 ' + frase);
    chamar('speak', frase);
  }

  function montarInicio() {
    const topo = document.querySelector('.pou-top-bar');
    const palco = document.getElementById('pou-room-stage');
    if (!topo || !palco || document.getElementById('kid-care')) return;

    // Topo: 🪙 moedas (ou 💌 recados no mesmo canto, com a família ligada pelos pais: kid_familia.js) ·
    // 🔋 bateria de Nobi · 📋 missões com selo de quantas faltam.
    topo.classList.add('kid-topo');
    topo.appendChild(el('button', { type: 'button', id: 'kid-bateria', 'aria-label': 'Cuidar de Nobi', onclick: () => abrirCuidar() },
      '<span class="kid-bateria-corpo"><span id="kid-bateria-fill"></span><span id="kid-bateria-pct"></span></span><span class="kid-bateria-ponta"></span><span class="kid-bateria-raio">⚡</span>'));
    desenharBateria();
    topo.appendChild(el('button', { type: 'button', id: 'kid-stars-pill', 'aria-label': 'Missões',
      onclick: () => { bip(659); abrirModalCom('📋 Missões', '#7c3aed', 'abrirModalMissoesHeroi'); } },
      '<span class="kid-missoes-ic">📋</span><span id="kid-stars-val" class="kid-selo">0</span>'));

    // Os 4 cuidados ficam numa segunda tela ("Cuidar de Nobi"): abre tocando na
    // bateria ou arrastando o Início para o lado. O Início fica só com Nobi.
    montarPaginaCuidar();
    let ini = null;
    palco.addEventListener('touchstart', e => { const t = e.touches[0]; ini = { x: t.clientX, y: t.clientY }; }, { passive: true });
    palco.addEventListener('touchend', e => {
      if (!ini) return;
      const t = e.changedTouches[0], dx = t.clientX - ini.x, dy = t.clientY - ini.y; ini = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) abrirCuidar();
    }, { passive: true });

    // Balão de fala de Nobi (o HUD usa estes ids em mostrarFalaPou)
    if (!document.getElementById('pou-floating-bubble')) {
      const balao = el('div', { id: 'pou-floating-bubble', style: 'display:none;' }, '<span id="pou-bubble-text"></span>');
      const mascote = document.getElementById('pou-mascot');
      palco.insertBefore(balao, mascote || null);
    }
  }

  function montarPaginaCuidar() {
    if (document.getElementById('kid-page-cuidar')) return;
    const pagina = el('section', { id: 'kid-page-cuidar', class: 'kid-page', 'aria-hidden': 'true', style: '--cat:#0ea5e9; --cat-dark:#0369a1;' },
      `<header class="kid-page-header">
         <button type="button" class="kid-page-back" aria-label="Voltar">⬅</button>
         <div class="kid-page-title"><span class="kid-cuidar-ic">${MASCOTE_EMOJI[mascoteAtual()] || '🤖'}</span><span>Cuidar de Nobi</span></div>
         <span class="kid-page-spacer"></span>
       </header>
       <div id="kid-care" role="group" aria-label="Cuidar de Nobi"></div>`);
    const grade = pagina.querySelector('#kid-care');
    CUIDADOS.forEach(c => {
      grade.appendChild(el('button', { type: 'button', class: 'kid-care-tile', 'aria-label': rotuloCuidado(c).nome,
        onclick: () => {
          bip(700);
          // volta ao Início para a criança ver Nobi reagir
          history.back();
          setTimeout(() => c.acao(), 380);
        } },
        `<span class="kid-care-btn" data-need="${c.id}" style="--nivel: 100%;"><span class="kid-care-ring"></span><span class="kid-care-emoji">${rotuloCuidado(c).emoji}</span></span>
         <span class="kid-care-nome">${rotuloCuidado(c).nome}</span>`));
    });
    // 👕 Tirar a roupa de Nobi (só aparece quando ele está usando algum acessório)
    const tirar = el('button', { type: 'button', id: 'kid-tirar-roupa', hidden: '', 'aria-label': 'Tirar a roupa de Nobi',
      onclick: () => {
        bip(660);
        // só a roupa: o quarto que a criança comprou continua
        fetch('/api/pet/acessorio/desequipar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"so_roupa":true}' })
          .then(() => fetch('/api/pet/status', { cache: 'no-store' })).then(r => r.json())
          .then(d => chamar('atualizarStatusPou', d && (d.status || d))).catch(() => {});
        history.back();
        setTimeout(() => {
          chamar('mostrarFalaPou', '👕 Ufa! Fiquei sem roupa! Guardei no armário.');
          chamar('speak', 'Pronto! Tirei a roupa. Fica guardada no armário!');
        }, 380);
      } }, '<span>👕</span><span>Tirar a roupa</span>');
    pagina.appendChild(tirar);
    pagina.querySelector('.kid-page-back').addEventListener('click', () => { bip(523); history.back(); });
    document.body.appendChild(pagina);
  }
  function atualizarBotaoRoupa() {
    const b = document.getElementById('kid-tirar-roupa');
    if (!b) return;
    fetch('/api/pet/acessorios', { cache: 'no-store' }).then(r => r.json())
      .then(d => { b.hidden = !((d && d.acessorios) || []).some(a => a.equipado && a.categoria !== 'tema'); })
      .catch(() => { b.hidden = true; });
  }
  // Se os pais trocaram o mascote, ou se ele dormiu ou acordou, os botões de cuidado acompanham
  function rotularCuidados() {
    CUIDADOS.forEach(c => {
      const b = document.querySelector(`.kid-care-btn[data-need="${c.id}"]`);
      if (!b) return;
      const r = rotuloCuidado(c);
      b.querySelector('.kid-care-emoji').textContent = r.emoji;
      const nome = b.parentNode.querySelector('.kid-care-nome');
      if (nome) nome.textContent = r.nome;
      b.parentNode.setAttribute('aria-label', r.nome);
    });
    const ic = document.querySelector('#kid-page-cuidar .kid-cuidar-ic');
    if (ic) ic.textContent = MASCOTE_EMOJI[mascoteAtual()] || '🤖';
  }
  window.addEventListener('nobi:sono', rotularCuidados);
  function abrirCuidar() {
    if (pilha[pilha.length - 1] === 'cuidar') return;
    bip(700);
    carregarCuidados();
    rotularCuidados();
    atualizarBotaoRoupa();
    pilha.push('cuidar');
    mostrarPagina('kid-page-cuidar', true);
    history.pushState({ kidPage: 'cuidar' }, '');
    falarBateria();
  }

  function animarToque(b) {
    b.classList.remove('kid-pop'); void b.offsetWidth; b.classList.add('kid-pop');
  }

  // Níveis de Nobi (0 a 100, 100 = satisfeito)
  function atualizarCuidados(pet) {
    if (!pet) return;
    CUIDADOS.forEach(c => {
      const b = document.querySelector(`.kid-care-btn[data-need="${c.id}"]`);
      if (!b || pet[c.id] == null) return;
      const v = Math.max(0, Math.min(100, Number(pet[c.id]) || 0));
      b.style.setProperty('--nivel', v + '%');
      b.classList.toggle('precisa', v < 35);
      b.classList.toggle('medio', v >= 35 && v < 65);
    });
    atualizarBateria(pet);
  }
  function carregarCuidados() {
    fetch('/api/pet/status', { cache: 'no-store' }).then(r => r.json()).then(p => chamar('atualizarStatusPou', p)).catch(() => {});
  }
  function envolverStatusPou() {
    const original = window.atualizarStatusPou;
    if (typeof original !== 'function' || original.__kid) return;
    const f = function (pet) { const r = original.apply(this, arguments); atualizarCuidados(pet); return r; };
    f.__kid = true;
    window.atualizarStatusPou = f;
  }

  // Missões pendentes (o HUD escreve "Missões (5)" no selo do topo)
  function observarMissoes() {
    const fonte = document.getElementById('top-missions-val');
    const alvo = () => document.getElementById('kid-stars-val');
    const copiar = () => {
      const m = (fonte && fonte.textContent || '').match(/\d+/);
      const n = m ? m[0] : '0';
      if (alvo()) { alvo().textContent = n === '0' ? '✓' : n; alvo().classList.toggle('feito', n === '0'); }
    };
    if (fonte) new MutationObserver(copiar).observe(fonte, { childList: true, characterData: true, subtree: true });
    copiar();
  }

  // Ganhou moeda ou mudou a conta de missões: o selo dá um pulinho, e a criança vê onde mudou sem precisar ler
  const FX = () => window.NobiEfeitos || null;
  function pulsarQuandoMuda(idNumero, idSelo) {
    const n = document.getElementById(idNumero);
    if (!n) return;
    let antes = n.textContent;
    const abriu = Date.now();
    new MutationObserver(() => {
      if (n.textContent === antes) return;
      antes = n.textContent;
      const selo = document.getElementById(idSelo);
      if (FX() && Date.now() - abriu > 4000) FX().pulsar(selo); // ao abrir o app o número só está chegando
    }).observe(n, { childList: true, characterData: true, subtree: true });
  }

  // O que Nobi fala também aparece no balão (criança vê e ouve)
  function envolverFala() {
    const original = window.speak;
    if (typeof original !== 'function' || original.__kid) return;
    const f = function (texto) {
      if (texto && !modalAberto() && !pilha.length) chamar('mostrarFalaPou', String(texto).slice(0, 140));
      return original.apply(this, arguments);
    };
    f.__kid = true;
    window.speak = f;
  }

  // ======================================================================
  // PÁGINAS: Jogos (6 categorias) e Categoria (atividades)
  // ======================================================================
  function montarPaginas() {
    if (document.getElementById('kid-page-jogos')) return;

    const jogos = el('section', { id: 'kid-page-jogos', class: 'kid-page', 'aria-hidden': 'true', style: '--cat:var(--t-cor, #0284c7); --cat-dark:var(--t-sombra, #075985);' },
      `<header class="kid-page-header">
         <button type="button" class="kid-page-back" aria-label="Voltar">⬅</button>
         <div class="kid-page-title"><span>🎮</span><span>Jogos</span></div>
         <button type="button" class="kid-page-ajuda-btn" aria-label="O que posso falar?">❓</button>
       </header>
       <div id="kid-cat-grid"></div>`);
    jogos.querySelector('.kid-page-ajuda-btn').addEventListener('click', () => { bip(659); abrirAjuda(); falar('Toque num desenho para ouvir o que dizer.'); });
    const grade = jogos.querySelector('#kid-cat-grid');
    CATEGORIAS.forEach(cat => {
      grade.appendChild(el('button', { type: 'button', class: 'kid-cat-tile', 'aria-label': cat.nome, 'data-cat': cat.id,
        style: `--tile:${cat.cor}; --tile-dark:${cat.escura};`, onclick: () => abrirCategoria(cat.id) },
        `<span class="kid-cat-emoji">${cat.emoji}</span><span class="kid-cat-name">${cat.nome}</span>`));
    });

    const categoria = el('section', { id: 'kid-cat-screen', class: 'kid-page', 'aria-hidden': 'true' },
      `<header class="kid-page-header">
         <button type="button" class="kid-page-back" aria-label="Voltar">⬅</button>
         <div class="kid-page-title"><span id="kid-cat-title-emoji"></span><span id="kid-cat-title-text"></span></div>
         <span class="kid-page-spacer"></span>
       </header>
       <div id="kid-cat-list"></div>
       <nav id="kid-cat-pager" hidden></nav>`);

    [jogos, categoria].forEach(p => {
      p.querySelector('.kid-page-back').addEventListener('click', () => { bip(523); history.back(); });
      document.body.appendChild(p);
    });
    // Arrastar o dedo também troca de página; na última, a página estica e volta
    if (FX()) FX().virarComDedo(categoria, {
      alvo: () => categoria.querySelector('#kid-cat-list'),
      tem: lado => !!viraCategoria && viraCategoria.tem(lado),
      ir: lado => viraCategoria.ir(lado)
    });
  }

  // ======================================================================
  // "O QUE POSSO FALAR?": os pedidos por voz em blocos grandes (voz_comandos.js).
  // A página fica por baixo da barra: a criança vê o pedido e já toca em Falar.
  // ======================================================================
  function montarPaginaAjuda() {
    let pagina = document.getElementById('kid-page-ajuda');
    if (pagina) return pagina;
    pagina = el('section', { id: 'kid-page-ajuda', class: 'kid-page', 'aria-hidden': 'true', style: '--cat:var(--t-cor, #0284c7); --cat-dark:var(--t-sombra, #075985);' },
      `<header class="kid-page-header">
         <button type="button" class="kid-page-back" aria-label="Voltar">⬅</button>
         <div class="kid-page-title"><span>🎤</span><span>Fale comigo</span></div>
         <span class="kid-page-spacer"></span>
       </header>
       <p class="kid-ajuda-como" data-no-i18n></p>
       <div class="kid-ajuda-grade" data-no-i18n></div>`);
    pagina.querySelector('.kid-page-back').addEventListener('click', () => { bip(523); history.back(); });
    document.body.appendChild(pagina);
    return pagina;
  }

  function pintarAjuda(pagina) {
    const voz = window.NobiVoz;
    pagina.querySelector('.kid-ajuda-como').textContent = voz.frase('Toque em Falar e diga:');
    const grade = pagina.querySelector('.kid-ajuda-grade');
    const st = estadoHud();
    const jogo = voz.jogoDeExemplo(st && st.config && st.config.jogos_ocultos);
    grade.textContent = '';
    voz.doIdioma().filter(c => c.crianca).forEach(c => {
      const dito = voz.frase(c.frase, jogo);
      const b = el('button', { type: 'button', class: 'kid-ajuda-card', 'data-pedido': c.id, onclick: () => {
        bip(784);
        chamar('speak', voz.texto('Toque em Falar e diga: Nobi, {frase}', { frase: dito }), { jaTraduzido: true });
      } }, '<span class="kid-ajuda-emoji"></span><span class="kid-ajuda-frase"></span>');
      b.children[0].textContent = c.emoji;
      b.children[1].textContent = `“${dito}”`;
      grade.appendChild(b);
    });
  }

  function abrirAjuda() {
    if (!window.NobiVoz) return;
    const pagina = montarPaginaAjuda();
    pintarAjuda(pagina);
    if (pilha[pilha.length - 1] === 'ajuda') return;
    pilha.push('ajuda');
    mostrarPagina('kid-page-ajuda', true);
    history.pushState({ kidPage: 'ajuda' }, '');
  }

  // origem: o bloco que a criança tocou. A página cresce dele, e ela entende de onde veio
  function mostrarPagina(id, mostrar, origem) {
    const p = document.getElementById(id);
    if (!p) return;
    p.classList.toggle('open', mostrar);
    p.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
    if (id === 'kid-page-ajuda') document.documentElement.classList.toggle('kid-ajuda-aberta', mostrar);
    if (mostrar && origem && FX()) FX().crescerDe(p, origem);
  }

  function abrirJogos() {
    bip(659);
    if (pilha[pilha.length - 1] === 'jogos') return;
    atualizarCategorias();
    pilha.push('jogos');
    mostrarPagina('kid-page-jogos', true, document.querySelector('#kid-tabbar [data-tab="jogos"]'));
    history.pushState({ kidPage: 'jogos' }, '');
    falar('Do que vamos brincar?');
  }

  // Itens que a criança pode ver nesta categoria (jogos "para maiores" só se os pais liberaram)
  function itensDaCategoria(cat) {
    const existentes = (typeof JOGOS_KATALOGO !== 'undefined') ? JOGOS_KATALOGO : [];
    const liberados = avancadosLiberados();
    return cat.itens
      .filter(it => it.kid ? (window.KidGames && window.KidGames.existe(it.kid)) : existentes.some(j => j.id === it.id))
      .filter(it => !it.avancado || liberados)
      .filter(it => !estaGuardado(it.id));
  }

  function atualizarCategorias() {
    document.querySelectorAll('#kid-cat-grid [data-cat]').forEach(b => {
      const cat = CATEGORIAS.find(c => c.id === b.getAttribute('data-cat'));
      b.hidden = !cat || !itensDaCategoria(cat).length;
    });
  }

  // Os pais mudaram uma configuração (jogos guardados ou para crianças maiores): redesenha o menu aberto
  function atualizarMenus() {
    atualizarCategorias();
    const topo = pilha[pilha.length - 1] || '';
    if (topo.indexOf('cat:') !== 0) return;
    const cat = CATEGORIAS.find(c => c.id === topo.slice(4));
    if (!cat) return;
    const itens = itensDaCategoria(cat);
    if (itens.length) mostrarPaginaCategoria(cat, itens, 0);
    else history.back();
  }

  function abrirCategoria(catId) {
    const cat = CATEGORIAS.find(c => c.id === catId);
    if (!cat) return;
    bip(700);
    const tela = document.getElementById('kid-cat-screen');
    tela.style.setProperty('--cat', cat.cor);
    tela.style.setProperty('--cat-dark', cat.escura);
    document.getElementById('kid-cat-title-emoji').textContent = cat.emoji;
    document.getElementById('kid-cat-title-text').textContent = cat.nome;

    mostrarPaginaCategoria(cat, itensDaCategoria(cat), 0);

    pilha.push('cat:' + cat.id);
    definirCor(cat.cor);
    mostrarPagina('kid-cat-screen', true, document.querySelector(`#kid-cat-grid [data-cat="${cat.id}"]`));
    history.pushState({ kidPage: 'cat', id: cat.id }, '');
    falar(cat.fala);
  }

  // 6 blocos por página (2 x 3); com mais jogos, aparecem as setas ⬅️ ➡️
  const POR_PAGINA = 6;
  let viraCategoria = null; // a página da categoria aberta: { tem(lado), ir(lado) }, para as setas e para o dedo
  function mostrarPaginaCategoria(cat, itens, pagina) {
    const lista = document.getElementById('kid-cat-list');
    const pager = document.getElementById('kid-cat-pager');
    const total = Math.max(1, Math.ceil(itens.length / POR_PAGINA));
    pagina = Math.max(0, Math.min(total - 1, pagina));
    viraCategoria = {
      tem: lado => pagina + lado >= 0 && pagina + lado < total,
      ir: lado => {
        bip(lado > 0 ? 784 : 523);
        mostrarPaginaCategoria(cat, itens, pagina + lado);
        if (FX()) FX().entrar(lista, lado);
      }
    };
    lista.innerHTML = '';
    itens.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).forEach(it => {
      lista.appendChild(el('button', { type: 'button', class: 'kid-act-card', 'aria-label': it.nome,
        onclick: () => abrirItem(cat, it) },
        `<span class="kid-act-emoji">${it.emoji}</span><span class="kid-act-name">${it.nome}</span>`));
    });
    // completa a grade para os blocos manterem o mesmo tamanho
    for (let k = lista.children.length; k < POR_PAGINA; k++) lista.appendChild(el('span', { class: 'kid-act-vazio', 'aria-hidden': 'true' }));
    pager.innerHTML = '';
    pager.hidden = total < 2;
    const telaCat = document.getElementById('kid-cat-screen');
    if (telaCat) telaCat.classList.toggle('com-pager', total >= 2);
    if (total < 2) return;
    pager.appendChild(el('button', { type: 'button', class: 'kid-pager-btn', 'aria-label': 'Jogos anteriores',
      onclick: () => viraCategoria.ir(-1) }, '⬅️'));
    pager.appendChild(el('div', { class: 'kid-pager-dots' }, Array.from({ length: total }, (_, k) => `<span class="${k === pagina ? 'on' : ''}"></span>`).join('')));
    pager.appendChild(el('button', { type: 'button', class: 'kid-pager-btn', 'aria-label': 'Mais jogos',
      onclick: () => viraCategoria.ir(1) }, '➡️'));
    pager.firstChild.disabled = pagina === 0;
    pager.lastChild.disabled = pagina === total - 1;
  }

  function fecharTopo() {
    const topo = pilha.pop();
    if (!topo) return;
    if (topo === 'jogos') mostrarPagina('kid-page-jogos', false);
    else if (topo === 'cuidar') mostrarPagina('kid-page-cuidar', false);
    else if (topo === 'ajuda') mostrarPagina('kid-page-ajuda', false);
    else { mostrarPagina('kid-cat-screen', false); definirCor(COR_PADRAO); }
  }

  // Fecha todas as páginas e volta ao Início (usado pelos botões de baixo)
  function voltarAoInicio() {
    const n = pilha.length + (entradaModal ? 1 : 0);
    if (!n) return;
    entradaModal = false;
    while (pilha.length) fecharTopo();
    ignorarProximoPop = true;
    history.go(-n);
  }

  // Cada jogo/loja aberto ganha uma entrada própria no histórico, para o voltar
  // do celular fechar o jogo em vez de sair do app (inclusive quando aberto do Início).
  let entradaModal = false;   // existe uma entrada {kidPage:'modal'} no topo do histórico
  let empilharModalDepois = false;
  function empilharModal() {
    if (entradaModal) return;
    if (ignorarProximoPop) { empilharModalDepois = true; return; } // espera o history.go() terminar
    entradaModal = true;
    history.pushState({ kidPage: 'modal' }, '');
  }

  window.addEventListener('popstate', () => {
    if (ignorarProximoPop) {
      ignorarProximoPop = false;
      if (empilharModalDepois) { empilharModalDepois = false; if (modalAberto()) empilharModal(); }
      return;
    }
    // Tela "o desenho acabou" aberta: o voltar do Android fecha ela
    if (typeof window.shieldCinemaAberto === 'function' && window.shieldCinemaAberto()) {
      window.fecharShieldCinema();
      return;
    }
    // Com um jogo aberto, o voltar fecha o jogo (ou volta uma tela dentro dele)
    if (modalAberto()) {
      entradaModal = false;
      chamar('voltarTelaModal');
      if (modalAberto()) empilharModal();
      return;
    }
    if (entradaModal) { entradaModal = false; return; }
    fecharTopo();
  });

  // ======================================================================
  // JOGO EM TELA CHEIA: nome curto e cor da categoria
  // ======================================================================
  function abrirItem(cat, it) {
    if (estaGuardado(it.id)) { recusar(FALA_GUARDADO); return; }
    bip(784);
    if (it.kid && window.KidGames) {
      definirCor(cat.cor);
      tituloFixo = `${it.emoji} ${it.nome}`;
      window.KidGames.abrir(it.kid);
      aplicarTituloFixo();
    } else {
      chamar('acionarJogoMenu', it.id);
    }
  }

  function aplicarTituloFixo() {
    const t = document.getElementById('modal-title');
    if (t && tituloFixo && t.textContent !== tituloFixo) t.textContent = tituloFixo;
  }
  function abrirModalCom(titulo, cor, funcao) {
    definirCor(cor);
    tituloFixo = titulo;
    chamar(funcao);
    aplicarTituloFixo();
  }
  function envolverAcionarJogo() {
    const original = window.acionarJogoMenu;
    if (typeof original !== 'function' || original.__kid) return;
    const f = function (id) {
      if (estaGuardado(id)) { recusar(FALA_GUARDADO); return; }
      // Jogos de criança maior ficam bloqueados até os pais liberarem
      if (AVANCADOS.includes(id) && !avancadosLiberados()) {
        recusar(FALA_PARA_MAIORES);
        return;
      }
      for (const cat of CATEGORIAS) {
        const it = cat.itens.find(i => i.id === id);
        if (!it) continue;
        // No celular, a voz e os atalhos também abrem a versão simples de 4 anos
        if (it.kid && window.KidGames && window.KidGames.existe(it.kid)) { abrirItem(cat, it); return; }
        definirCor(cat.cor); tituloFixo = `${it.emoji} ${it.nome}`; break;
      }
      const r = original.apply(this, arguments);
      aplicarTituloFixo();
      return r;
    };
    f.__kid = true;
    window.acionarJogoMenu = f;
  }

  // Os jogos antigos também abrem por voz, pela gaveta e por outros botões
  // (ex.: "Historinha" na Hora do Desenho). No celular, todos vão para a versão nova.
  const SUBSTITUTOS = {
    openBooksLibrary: 'historias',
    openPersonalHygieneGame: 'higiene',
    openMagicClockGame: 'relogio',
    openDinosaurFossilsGame: 'dinos',
    openTurboRacingGame: 'corrida',
    openChessAcademyGame: 'xadrez',
    abrirMeusApps: 'meus_apps',
    abrirLojaTesouro: 'loja',
    abrirModalMissoesHeroi: 'missoes'
  };
  function substituirJogosAntigos() {
    if (!window.KidGames) return;
    Object.keys(SUBSTITUTOS).forEach(fn => {
      const kidId = SUBSTITUTOS[fn];
      if (!window.KidGames.existe(kidId) || typeof window[fn] !== 'function' || window[fn].__kid) return;
      const novo = function () {
        for (const cat of CATEGORIAS) {
          const it = cat.itens.find(i => i.kid === kidId);
          if (it) return abrirItem(cat, it);
        }
        window.KidGames.abrir(kidId);
      };
      novo.__kid = true;
      window[fn] = novo;
    });
    substituirTelasDoPc();
  }

  // A voz, a gaveta e os botões antigos chamam as funções da versão de PC direto.
  // No celular NENHUMA delas pode abrir a tela grande do PC: todas passam pelo menu de 4 anos.
  // valor = id do item no menu (CATEGORIAS); null = não existe no celular (mostra os jogos).
  const TELAS_DO_PC = {
    openGamesMenuModal: null,
    toggleActivityDrawer: null,
    openTechAcademy: null, // treino de mouse e teclado: só faz sentido no computador
    openLiteracyAcademy: 'kid_letras',
    openFingerCounting: 'kid_contar',
    openLanguagesAcademy: 'idiomas',
    openHealthyFoodGame: 'prato',
    openStarkPaint: 'pintura',
    openMusicComposer: 'musica',
    openDatasComemorativasModal: 'datas',
    abrirModalSemaforo: 'semaforo',
    openEmotionsCenter: 'emocoes',
    abrirBauMemoriaModal: 'leitner',
    abrirFormasCoresModal: 'kid_formas',
    openSpeechTrainingGame: 'diccao',
    openSolarSystemGame: 'solar',
    openAnimalSoundsGame: 'kid_bichos',
    openDetectiveErrorsGame: 'detetive',
    openScienceLabGame: 'ciencias',
    abrirQuartoEngenhariaModal: 'engenharia',
    openMathMasterGame: 'matematica',
    openPlanetRecyclingGame: 'reciclagem',
    openGalacticDefenderGame: 'defensor_galactico',
    openArkanoidStarkGame: 'reator_arkanoid',
    openJetpackStarkGame: 'jetpack_repulsor',
    openNeonSnakeStarkGame: 'circuito_neon'
  };
  const FALA_PARA_MAIORES = 'Esse jogo é para crianças maiores. Vamos brincar de outra coisa?';
  const FALA_GUARDADO = 'Esse jogo está guardado agora. Vamos brincar de outro?';
  let ultimaRecusa = null; // a voz pergunta logo depois se o jogo pedido foi recusado
  function recusar(fala) {
    ultimaRecusa = { fala, em: Date.now() };
    falar(fala);
  }
  // Usado pela voz (hud_voz_bateria.js): se o jogo pedido não abriu, Nobi fala o motivo verdadeiro
  function consumirRecusa() {
    const r = ultimaRecusa;
    ultimaRecusa = null;
    return r && Date.now() - r.em < 1500 ? r.fala : '';
  }
  function acharNoMenu(id) {
    for (const cat of CATEGORIAS) {
      const it = cat.itens.find(i => i.id === id);
      if (it) return { cat, it };
    }
    return null;
  }
  function substituirTelasDoPc() {
    Object.keys(TELAS_DO_PC).forEach(fn => {
      const original = window[fn];
      if (typeof original !== 'function' || original.__kid) return;
      const menuId = TELAS_DO_PC[fn];
      const novo = function () {
        const achado = menuId ? acharNoMenu(menuId) : null;
        if (!achado) {
          // Não existe no celular: mostra os jogos de verdade (nunca a tela do PC)
          try { chamar('closeModal', false); } catch (e) {}
          if (pilha[pilha.length - 1] !== 'jogos') abrirJogos();
          if (fn === 'openTechAcademy') recusar('Esse treino não tem aqui. Olha os jogos que eu tenho!');
          return;
        }
        const { cat, it } = achado;
        if (it.avancado && !avancadosLiberados()) { recusar(FALA_PARA_MAIORES); return; }
        if (estaGuardado(it.id)) { recusar(FALA_GUARDADO); return; }
        if (it.kid && window.KidGames && window.KidGames.existe(it.kid)) return abrirItem(cat, it);
        definirCor(cat.cor); tituloFixo = `${it.emoji} ${it.nome}`;
        const r = original.apply(this, arguments);
        aplicarTituloFixo();
        return r;
      };
      novo.__kid = true;
      window[fn] = novo;
    });
  }
  function observarModal() {
    const t = document.getElementById('modal-title');
    const m = document.getElementById('activity-modal');
    if (t) new MutationObserver(aplicarTituloFixo).observe(t, { childList: true, characterData: true, subtree: true });
    if (m) new MutationObserver(() => {
      if (m.classList.contains('open')) { empilharModal(); return; }
      if (!m.classList.contains('open')) {
        empilharModalDepois = false;
        // Fechou pelo botão do jogo (ou pelo voltar nativo do Android): tira a entrada que sobrou
        if (entradaModal) { entradaModal = false; ignorarProximoPop = true; history.back(); }
        tituloFixo = null;
        const topo = pilha[pilha.length - 1];
        const cat = topo && topo.startsWith('cat:') ? CATEGORIAS.find(c => 'cat:' + c.id === topo) : null;
        definirCor(cat ? cat.cor : COR_PADRAO);
        carregarCuidados();
      }
    }).observe(m, { attributes: true, attributeFilter: ['class'] });
  }

  // ======================================================================
  // BARRA DE BAIXO: Jogos · FALAR · Loja
  // ======================================================================
  function montarBarra() {
    if (document.getElementById('kid-tabbar')) return;
    const nav = el('nav', { id: 'kid-tabbar', 'aria-label': 'Menu principal' });

    nav.appendChild(el('button', { type: 'button', class: 'kid-tab', 'data-tab': 'jogos', 'aria-label': 'Jogos', onclick: abrirJogos },
      '<span class="kid-tab-emoji">🎮</span><span class="kid-tab-name">Jogos</span>'));

    // Reaproveita o botão original de falar (mantém o estado "Ouvindo você...")
    const falarBtn = document.getElementById('btn-hero-talk');
    if (falarBtn) {
      falarBtn.classList.add('kid-tab', 'kid-tab-talk');
      falarBtn.addEventListener('click', voltarAoInicio, true);
      nav.appendChild(falarBtn);
      encurtarRotuloFalar(falarBtn);
    }

    nav.appendChild(el('button', { type: 'button', class: 'kid-tab', 'data-tab': 'loja', 'aria-label': 'Loja',
      onclick: () => {
        bip(659); voltarAoInicio();
        // Loja de 4 anos (kid_games_mais.js); se não carregou, usa a loja antiga do HUD
        if (window.KidGames && window.KidGames.existe('loja')) { definirCor('#0d9488'); tituloFixo = '🎁 Loja'; window.KidGames.abrir('loja'); aplicarTituloFixo(); }
        else abrirModalCom('🎁 Loja', '#0d9488', 'abrirLojaTesouro');
      } },
      '<span class="kid-tab-emoji">🎁</span><span class="kid-tab-name">Loja</span>'));

    document.body.appendChild(nav);
  }

  // Rótulo curto (o HUD escreve frases longas como "Ouvindo você... (Toque p/ enviar)")
  function encurtarRotuloFalar(btn) {
    const curto = () => {
      const lbl = btn.querySelector('#hero-talk-label');
      if (!lbl) return;
      const t = lbl.textContent || '';
      let n = 'Falar';
      if (/permita|microfone/i.test(t)) n = 'Microfone…';
      else if (/ouvindo/i.test(t)) n = 'Ouvindo…';
      else if (/pensando/i.test(t)) n = 'Pensando…';
      else if (/falando|^parar$/i.test(t)) n = 'Parar';
      if (t !== n) lbl.textContent = n;
      btn.classList.toggle('kid-talk-ativo', n !== 'Falar');
    };
    new MutationObserver(curto).observe(btn, { childList: true, characterData: true, subtree: true });
    curto();
  }

  // ======================================================================
  // INICIALIZAÇÃO
  // ======================================================================
  // ======================================================================
  // 🪙 em Android antigo: o emoji de moeda (Unicode 13) não existe e vira um
  // quadradinho com x. Se o aparelho não sabe desenhar, troca pela moeda do topo.
  // ======================================================================
  function emojiMoedaFunciona() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const g = c.getContext('2d');
      g.textBaseline = 'top'; g.font = '28px sans-serif'; g.fillText('🪙', 0, 0);
      const d = g.getImageData(0, 0, 32, 32).data;
      // emoji de verdade é colorido; o quadradinho de "não existe" é cinza/preto
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 0 && (Math.abs(d[i] - d[i + 1]) > 30 || Math.abs(d[i + 1] - d[i + 2]) > 30)) return true;
      }
      return false;
    } catch (e) { return true; }
  }
  function trocarMoedas(raiz) {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, null);
    const nos = [];
    while (w.nextNode()) if (w.currentNode.nodeValue.indexOf('🪙') >= 0) nos.push(w.currentNode);
    nos.forEach(n => {
      if (!n.parentNode || n.parentNode.closest('script, style, textarea, input')) return;
      const frag = document.createDocumentFragment();
      n.nodeValue.split('🪙').forEach((parte, i) => {
        if (i) frag.appendChild(el('img', { class: 'kg-coin', src: '/static/ui/star_coin.svg', alt: 'moeda', draggable: 'false' }));
        if (parte) frag.appendChild(document.createTextNode(parte));
      });
      n.parentNode.replaceChild(frag, n);
    });
  }
  function corrigirMoedaSemEmoji() {
    if (emojiMoedaFunciona()) return;
    document.documentElement.classList.add('sem-emoji-moeda');
    trocarMoedas(document.body);
    let agendado = false;
    new MutationObserver(() => {
      if (agendado) return; agendado = true;
      requestAnimationFrame(() => { agendado = false; trocarMoedas(document.body); });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // ======================================================================
  // 📬 Missão nova: quando os pais criam uma missão, aparece um aviso na tela
  // ======================================================================
  const CHAVE_MISSOES = 'jk_missoes_vistas';
  let filaAvisos = [];
  function lerVistas() { try { return JSON.parse(localStorage.getItem(CHAVE_MISSOES)); } catch (e) { return null; } }
  function salvarVistas(ids) { try { localStorage.setItem(CHAVE_MISSOES, JSON.stringify(ids.slice(-200))); } catch (e) {} }
  let missaoTravaAtualId = null;
  function atualizarTravaMissao(bloqueante) {
    const existente = document.getElementById('kid-missao-trava');
    if (!bloqueante || bloqueante.cumprida) {
      if (existente) {
        existente.remove();
        if (missaoTravaAtualId !== null) {
          [523, 659, 784, 1047].forEach((f, i) => tocar(f, 120, i * 110));
          chamar('speak', 'Oba! Papai e mamãe liberaram a tela! Muito bem!');
        }
      }
      missaoTravaAtualId = null;
      return;
    }
    const esperando = !!bloqueante.aguardando_aprovacao;
    const mesmoEstado = existente
      && existente.dataset.id === String(bloqueante.id)
      && existente.dataset.esp === (esperando ? '1' : '0');
    if (mesmoEstado) return;
    if (existente) existente.remove();
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const trava = el('div', { id: 'kid-missao-trava', role: 'dialog', 'aria-modal': 'true', 'data-id': String(bloqueante.id), 'data-esp': esperando ? '1' : '0' },
      `<div class="kid-trava-card">
         <div class="kid-trava-topo">🔒 Missão Obrigatória dos Pais</div>
         <div class="kid-trava-ic">${esc(bloqueante.icone || '⭐')}</div>
         <div class="kid-trava-tit">${esc(bloqueante.titulo)}</div>
         ${bloqueante.descricao ? `<div class="kid-trava-desc">${esc(bloqueante.descricao)}</div>` : ''}
         <div class="kid-trava-desc" style="margin-top:10px; font-weight:800; color:#fde68a;">
           ${esperando ? '⏳ Avisamos o papai e a mamãe! Aguarde eles aprovarem no celular deles.' : 'Cumpra esta missão primeiro para destravar o aparelho!'}
         </div>
         <button type="button" class="kid-trava-btn${esperando ? ' esperando' : ''}">
           ${esperando ? '⏳ Aguardando aprovação dos pais...' : '🙋 Já fiz! Avisar os pais'}
         </button>
       </div>`);
    document.body.appendChild(trava);
    if (missaoTravaAtualId !== bloqueante.id) {
      missaoTravaAtualId = bloqueante.id;
      chamar('speak', `Atenção! Papai e mamãe enviaram uma missão obrigatória: ${bloqueante.titulo}. Quando terminar, toque no botão verde para avisar eles!`);
    }
    const btn = trava.querySelector('.kid-trava-btn');
    if (btn && !esperando) {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = '📨 Avisando os pais...';
        try {
          await fetch('/api/missoes/cumprir', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ missao_id: bloqueante.id })
          });
          bip(784);
          chamar('speak', 'Legal! Avisei o papai e a mamãe! Agora espere eles liberarem no celular deles.');
          atualizarTravaMissao(Object.assign({}, bloqueante, { aguardando_aprovacao: 1 }));
        } catch (e) {
          btn.disabled = false;
          btn.textContent = '🙋 Já fiz! Avisar os pais';
        }
      });
    }
  }

  function conferirMissoesNovas() {
    fetch('/api/missoes', { cache: 'no-store' }).then(r => r.json()).then(d => {
      const lista = ((d && d.missoes) || []).filter(m => m.ativa !== 0);
      atualizarTravaMissao(d && d.missao_bloqueante ? d.missao_bloqueante : null);
      const pendentesAcao = lista.filter(m => !m.cumprida && !m.aguardando_aprovacao);
      chamar('atualizarBadgeMissoesTop', pendentesAcao.length, lista.length);
      if (pendentesAcao.length === 0) {
        const av = document.getElementById('kid-aviso-missao');
        if (av) av.remove();
      }
      const ids = lista.map(m => m.id);
      const vistas = lerVistas();
      if (!vistas) { salvarVistas(ids); return; } // primeira vez: só guarda, sem aviso
      const novas = pendentesAcao.filter(m => !vistas.includes(m.id) && !m.trava_tela);
      if (!novas.length) return;
      salvarVistas(vistas.concat(novas.map(m => m.id)));
      filaAvisos = filaAvisos.concat(novas);
      if (!document.getElementById('kid-aviso-missao')) mostrarAvisoMissao();
    }).catch(() => {});
  }
  function mostrarAvisoMissao() {
    const m = filaAvisos.shift();
    if (!m) return;
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const aviso = el('div', { id: 'kid-aviso-missao', role: 'dialog', 'aria-label': 'Missão nova' },
      `<div class="kid-aviso-card">
         <div class="kid-aviso-topo">📬 Missão nova!</div>
         <div class="kid-aviso-ic">${esc(m.icone || '⭐')}</div>
         <div class="kid-aviso-tit">${esc(m.titulo)}</div>
         <div class="kid-aviso-premio">+${Number(m.recompensa_moedas || 0)} 🪙</div>
         <div class="kid-aviso-acoes">
           <button type="button" class="kid-aviso-depois">Depois</button>
           <button type="button" class="kid-aviso-ver">📋 Ver</button>
         </div>
       </div>`);
    document.body.appendChild(aviso);
    if (document.documentElement.classList.contains('sem-emoji-moeda')) trocarMoedas(aviso);
    [523, 659, 784, 1047].forEach((f, i) => tocar(f, 140, i * 150));
    chamar('speak', `Oba! Chegou uma missão nova: ${m.titulo}! Vale ${m.recompensa_moedas} ${Number(m.recompensa_moedas) === 1 ? 'moeda' : 'moedas'}!`);
    const fechar = () => { aviso.remove(); if (filaAvisos.length) setTimeout(mostrarAvisoMissao, 400); };
    aviso.querySelector('.kid-aviso-depois').addEventListener('click', () => { bip(523); fechar(); });
    aviso.querySelector('.kid-aviso-ver').addEventListener('click', () => {
      bip(700); filaAvisos = []; aviso.remove();
      definirCor('#7c3aed'); tituloFixo = '📋 Missões';
      if (window.KidGames && window.KidGames.existe('missoes')) window.KidGames.abrir('missoes');
      aplicarTituloFixo();
    });
  }
  function vigiarMissoes() {
    conferirMissoesNovas();
    setInterval(() => { if (!document.hidden) conferirMissoesNovas(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirMissoesNovas(); });
  }

  let ultimoToqueVoltarMs = 0;
  function instalarTravaVoltar() {
    document.addEventListener('click', (ev) => {
      const agora = Date.now(), passou = agora - ultimoToqueVoltarMs;
      // O 2º toque cai no que apareceu no lugar da seta (as moedas abrem a Loja; o 💌, os recados): por meio segundo nada responde
      if (passou >= 0 && passou < 500) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        return;
      }
      if (ev.target && ev.target.closest && ev.target.closest('.kid-page-back, #btn-modal-back, .kf-voltar')) ultimoToqueVoltarMs = agora;
    }, true);
  }

  function iniciar() {
    definirCor(COR_PADRAO);
    if (window.CorDoSistema) window.CorDoSistema.pintarBarra();

    instalarTravaVoltar();
    montarInicio();
    montarPaginas();
    montarBarra();
    observarModal();
    observarMissoes();
    pulsarQuandoMuda('pote-fichas-val', 'top-coins-badge');
    pulsarQuandoMuda('kid-stars-val', 'kid-stars-pill');
    if (FX()) FX().trocaSuave(document.getElementById('hero-talk-icon'));
    envolverAcionarJogo();
    substituirJogosAntigos();
    envolverStatusPou();
    envolverFala();
    corrigirMoedaSemEmoji();
    vigiarMissoes();
    carregarCuidados();
    setInterval(() => { if (!document.hidden) carregarCuidados(); }, 60000);
    history.replaceState({ kidHome: true }, '');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  window.KidAppShell = { abrirJogos, abrirCategoria, abrirCuidar, voltarAoInicio, trocarMoedas, atualizarTravaMissao, atualizarMenus, consumirRecusa, abrirAjuda, CATEGORIAS };
})();

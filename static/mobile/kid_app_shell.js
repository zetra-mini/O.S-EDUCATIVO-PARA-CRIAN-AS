/*
 * JARVIS Kids OS — Casca de Aplicativo para Celular (criança de 4 anos)
 * ---------------------------------------------------------------------
 * Ativa apenas em celulares. Reaproveita todos os jogos do HUD (JOGOS_KATALOGO),
 * mas organiza a navegação como um app:
 *   Início (6 categorias grandes) → Categoria (até 7 atividades) → Jogo em tela cheia
 * e uma barra de abas fixa: Início · Falar · Estrelas · Loja.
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
  // id = id do JOGOS_KATALOGO; nome = nome curto que a criança entende.
  const CATEGORIAS = [
    { id: 'ler', nome: 'Ler', emoji: '📚', cor: '#f97316', escura: '#c2410c', fala: 'Vamos ler!',
      itens: [
        { id: 'historias', nome: 'Histórias', emoji: '📖' },
        { id: 'letras', nome: 'Letras', emoji: '🔤' },
        { id: 'idiomas', nome: 'Inglês', emoji: '🌎' },
        { id: 'diccao', nome: 'Falar Bem', emoji: '🗣️' },
        { id: 'leitner', nome: 'Baú Mágico', emoji: '🎁' }
      ] },
    { id: 'numeros', nome: 'Números', emoji: '🔢', cor: '#3b82f6', escura: '#1d4ed8', fala: 'Vamos brincar com os números!',
      itens: [
        { id: 'contar', nome: 'Contar', emoji: '✋' },
        { id: 'matematica', nome: 'Continhas', emoji: '➕' },
        { id: 'formas', nome: 'Formas', emoji: '🔷' },
        { id: 'relogio', nome: 'Relógio', emoji: '⏰' },
        { id: 'xadrez', nome: 'Xadrez', emoji: '♞' }
      ] },
    { id: 'descobrir', nome: 'Descobrir', emoji: '🌍', cor: '#16a34a', escura: '#15803d', fala: 'Vamos descobrir o mundo!',
      itens: [
        { id: 'animais', nome: 'Animais', emoji: '🦁' },
        { id: 'dinossauros', nome: 'Dinos', emoji: '🦖' },
        { id: 'solar', nome: 'Planetas', emoji: '🪐' },
        { id: 'clima', nome: 'Clima', emoji: '⛅' },
        { id: 'ciencias', nome: 'Misturas', emoji: '🧪' },
        { id: 'reciclagem', nome: 'Reciclar', emoji: '♻️' },
        { id: 'datas', nome: 'Festas', emoji: '🎉' }
      ] },
    { id: 'criar', nome: 'Criar', emoji: '🎨', cor: '#db2777', escura: '#be185d', fala: 'Vamos criar!',
      itens: [
        { id: 'pintura', nome: 'Pintar', emoji: '🖌️' },
        { id: 'musica', nome: 'Música', emoji: '🎹' },
        { id: 'engenharia', nome: 'Robô', emoji: '🤖' }
      ] },
    { id: 'meudia', nome: 'Meu Dia', emoji: '🌈', cor: '#9333ea', escura: '#7e22ce', fala: 'Vamos cuidar de você!',
      itens: [
        { id: 'higiene', nome: 'Limpinho', emoji: '🧼' },
        { id: 'prato', nome: 'Comer Bem', emoji: '🍎' },
        { id: 'emocoes', nome: 'Emoções', emoji: '😊' },
        { id: 'semaforo', nome: 'Esperar', emoji: '🚦' }
      ] },
    { id: 'brincar', nome: 'Brincar', emoji: '🎮', cor: '#dc2626', escura: '#b91c1c', fala: 'Hora de brincar!',
      itens: [
        { id: 'cinema', nome: 'Desenhos', emoji: '📺' },
        { id: 'corrida_turbo', nome: 'Corrida', emoji: '🏎️' },
        { id: 'circuito_neon', nome: 'Cobrinha', emoji: '🐍' },
        { id: 'defensor_galactico', nome: 'Naves', emoji: '🚀' },
        { id: 'reator_arkanoid', nome: 'Blocos', emoji: '🧱' },
        { id: 'jetpack_repulsor', nome: 'Voar', emoji: '🧑‍🚀' },
        { id: 'detetive', nome: '7 Erros', emoji: '🔍' }
      ] }
  ];

  const COR_PADRAO = '#0284c7';
  let categoriaAberta = null;
  let tituloFixo = null; // título curto mostrado no cabeçalho do jogo

  // ---------- Utilidades ----------
  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => {
      if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function falar(texto) {
    try { if (typeof window.speak === 'function') window.speak(texto); } catch (e) {}
  }
  function bip(f) {
    try { if (typeof window.playTone === 'function') window.playTone(f || 660, 70); } catch (e) {}
  }
  function nomeCrianca() {
    try {
      const n = (window.appState && window.appState.config && window.appState.config.child_name) || localStorage.getItem('child_name');
      if (n && !/super her|pequeno inventor/i.test(n)) return n;
    } catch (e) {}
    return 'Campeão';
  }
  function modalAberto() {
    const m = document.getElementById('activity-modal');
    return !!(m && m.classList.contains('open'));
  }
  function definirCor(cor) {
    document.documentElement.style.setProperty('--kid-cor', cor || COR_PADRAO);
  }

  // ---------- Início ----------
  function montarInicio() {
    const palco = document.getElementById('pou-room-stage');
    if (!palco || document.getElementById('kid-home')) return;

    const home = el('section', { id: 'kid-home', 'aria-label': 'Início' });
    const saudacao = el('button', { type: 'button', id: 'kid-greeting', onclick: () => falar(`Oi, ${nomeCrianca()}! O que vamos fazer hoje?`) },
      `<span id="kid-greeting-hi">Oi, ${nomeCrianca()}! 👋</span><span id="kid-greeting-sub">O que vamos fazer?</span>`);
    const grade = el('div', { id: 'kid-cat-grid' });

    CATEGORIAS.forEach(cat => {
      const b = el('button', { type: 'button', class: 'kid-cat-tile', 'aria-label': cat.nome,
        style: `--tile:${cat.cor}; --tile-dark:${cat.escura};`, onclick: () => abrirCategoria(cat.id) },
        `<span class="kid-cat-emoji">${cat.emoji}</span><span class="kid-cat-name">${cat.nome}</span>`);
      grade.appendChild(b);
    });

    home.appendChild(saudacao);
    home.appendChild(grade);
    palco.appendChild(home);

    // Atualiza o nome quando o estado do servidor carregar
    setTimeout(() => {
      const hi = document.getElementById('kid-greeting-hi');
      if (hi) hi.textContent = `Oi, ${nomeCrianca()}! 👋`;
    }, 2500);
  }

  // ---------- Tela da categoria ----------
  function montarTelaCategoria() {
    if (document.getElementById('kid-cat-screen')) return;
    const tela = el('section', { id: 'kid-cat-screen', 'aria-hidden': 'true' },
      `<header id="kid-cat-header">
         <button type="button" id="kid-cat-back" aria-label="Voltar">⬅</button>
         <div id="kid-cat-title"><span id="kid-cat-title-emoji"></span><span id="kid-cat-title-text"></span></div>
         <span style="width:52px"></span>
       </header>
       <div id="kid-cat-list"></div>`);
    document.body.appendChild(tela);
    tela.querySelector('#kid-cat-back').addEventListener('click', () => { bip(523); history.back(); });
  }

  function abrirCategoria(catId, semHistorico) {
    const cat = CATEGORIAS.find(c => c.id === catId);
    if (!cat) return;
    bip(659);
    categoriaAberta = cat;
    definirCor(cat.cor);

    const tela = document.getElementById('kid-cat-screen');
    tela.style.setProperty('--cat', cat.cor);
    tela.style.setProperty('--cat-dark', cat.escura);
    document.getElementById('kid-cat-title-emoji').textContent = cat.emoji;
    document.getElementById('kid-cat-title-text').textContent = cat.nome;

    const lista = document.getElementById('kid-cat-list');
    lista.innerHTML = '';
    const existentes = (typeof JOGOS_KATALOGO !== 'undefined') ? JOGOS_KATALOGO : [];
    cat.itens.filter(it => existentes.some(j => j.id === it.id)).forEach(it => {
      lista.appendChild(el('button', { type: 'button', class: 'kid-act-card', 'aria-label': it.nome,
        onclick: () => abrirAtividade(cat, it) },
        `<span class="kid-act-emoji">${it.emoji}</span><span class="kid-act-name">${it.nome}</span>`));
    });

    tela.classList.add('open');
    tela.setAttribute('aria-hidden', 'false');
    lista.scrollTop = 0;
    marcarAba('inicio');
    if (!semHistorico) history.pushState({ kidCat: cat.id }, '');
    falar(cat.fala);
  }

  function fecharCategoria() {
    const tela = document.getElementById('kid-cat-screen');
    if (tela) { tela.classList.remove('open'); tela.setAttribute('aria-hidden', 'true'); }
    categoriaAberta = null;
    definirCor(COR_PADRAO);
  }

  // Sai da categoria sem esperar o evento do histórico (usado pelas abas)
  let ignorarProximoPop = false;
  function sairDaCategoria() {
    if (!categoriaAberta) return;
    fecharCategoria();
    ignorarProximoPop = true;
    history.back();
  }

  window.addEventListener('popstate', () => {
    if (ignorarProximoPop) { ignorarProximoPop = false; return; }
    // Com um jogo aberto, o voltar fecha o jogo e mantém a categoria
    if (modalAberto() && typeof window.voltarTelaModal === 'function') {
      window.voltarTelaModal();
      if (categoriaAberta) history.pushState({ kidCat: categoriaAberta.id }, '');
      return;
    }
    if (categoriaAberta) fecharCategoria();
  });

  // ---------- Abrir atividade ----------
  function abrirAtividade(cat, item) {
    bip(784);
    if (typeof window.acionarJogoMenu === 'function') window.acionarJogoMenu(item.id);
  }

  // Qualquer jogo aberto pelo catálogo (inclusive fora das categorias) ganha nome curto e cor
  function envolverAcionarJogo() {
    const original = window.acionarJogoMenu;
    if (typeof original !== 'function' || original.__kid) return;
    const envolvido = function (id) {
      for (const cat of CATEGORIAS) {
        const it = cat.itens.find(i => i.id === id);
        if (it) { definirCor(cat.cor); tituloFixo = `${it.emoji} ${it.nome}`; break; }
      }
      const r = original.apply(this, arguments);
      aplicarTituloFixo();
      return r;
    };
    envolvido.__kid = true;
    window.acionarJogoMenu = envolvido;
  }

  function abrirAba(id, tituloCurto, cor, fn) {
    sairDaCategoria();
    definirCor(cor);
    tituloFixo = tituloCurto;
    marcarAba(id);
    try { fn(); } catch (e) { console.error(e); }
    aplicarTituloFixo();
  }

  // Mantém o cabeçalho do jogo curto e legível (os títulos originais são longos e em caixa alta)
  function aplicarTituloFixo() {
    const t = document.getElementById('modal-title');
    if (t && tituloFixo && t.textContent !== tituloFixo) t.textContent = tituloFixo;
  }
  function observarModal() {
    const t = document.getElementById('modal-title');
    const m = document.getElementById('activity-modal');
    if (t) new MutationObserver(aplicarTituloFixo).observe(t, { childList: true, characterData: true, subtree: true });
    if (m) new MutationObserver(() => {
      if (!m.classList.contains('open')) {
        tituloFixo = null;
        marcarAba('inicio');
        definirCor(categoriaAberta ? categoriaAberta.cor : COR_PADRAO);
      }
    }).observe(m, { attributes: true, attributeFilter: ['class'] });
  }

  // ---------- Barra de abas ----------
  function montarAbas() {
    if (document.getElementById('kid-tabbar')) return;
    const nav = el('nav', { id: 'kid-tabbar', 'aria-label': 'Menu principal' });

    const aba = (id, emoji, nome, onclick) => el('button', { type: 'button', class: 'kid-tab', 'data-tab': id, onclick },
      `<span class="kid-tab-emoji">${emoji}</span><span class="kid-tab-name">${nome}</span>`);

    nav.appendChild(aba('inicio', '🏠', 'Início', () => {
      bip(587);
      sairDaCategoria();
      marcarAba('inicio');
    }));

    // Reaproveita o botão original de falar (mantém o estado "Ouvindo você...")
    const falarBtn = document.getElementById('btn-hero-talk');
    if (falarBtn) {
      falarBtn.classList.add('kid-tab', 'kid-tab-talk');
      falarBtn.addEventListener('click', sairDaCategoria, true);
      nav.appendChild(falarBtn);
      encurtarRotuloFalar(falarBtn);
    }

    nav.appendChild(aba('estrelas', '⭐', 'Estrelas', () => {
      bip(659);
      abrirAba('estrelas', '⭐ Estrelas', '#ca8a04', () => window.abrirModalMissoesHeroi && window.abrirModalMissoesHeroi());
    }));
    nav.appendChild(aba('loja', '🎁', 'Loja', () => {
      bip(659);
      abrirAba('loja', '🎁 Loja', '#0d9488', () => window.abrirLojaTesouro && window.abrirLojaTesouro());
    }));

    document.body.appendChild(nav);
    marcarAba('inicio');
  }

  // Rótulo curto na aba (o HUD escreve frases longas como "Ouvindo você... (Toque p/ enviar)")
  function encurtarRotuloFalar(btn) {
    if (!btn) return;
    const curto = () => {
      const lbl = btn.querySelector('#hero-talk-label');
      if (!lbl) return;
      const t = lbl.textContent || '';
      let n = 'Falar';
      if (/ouvindo/i.test(t)) n = 'Ouvindo…';
      else if (/pensando/i.test(t)) n = 'Pensando…';
      else if (/falando/i.test(t)) n = 'Parar';
      if (t !== n) lbl.textContent = n;
    };
    // Observa o botão inteiro: o HUD às vezes recria o rótulo
    new MutationObserver(curto).observe(btn, { childList: true, characterData: true, subtree: true });
    curto();
  }

  function marcarAba(id) {
    document.querySelectorAll('#kid-tabbar .kid-tab[data-tab]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tab') === id);
    });
  }

  // ---------- Inicialização ----------
  function iniciar() {
    definirCor(COR_PADRAO);
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = el('meta', { name: 'theme-color' }); document.head.appendChild(meta); }
    meta.setAttribute('content', '#0b1324');

    montarInicio();
    montarTelaCategoria();
    montarAbas();
    observarModal();
    envolverAcionarJogo();
    history.replaceState({ kidHome: true }, '');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  window.KidAppShell = { abrirCategoria, CATEGORIAS };
})();

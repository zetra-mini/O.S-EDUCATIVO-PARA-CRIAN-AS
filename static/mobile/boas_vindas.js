/**
 * TELA DE BOAS-VINDAS (primeiro uso do Lumi Kids)
 * Idioma -> personagem -> cor -> nome -> idade. Salva em /api/boas-vindas (fica no Painel dos Pais).
 * Abre sozinha quando o servidor diz config.boas_vindas_ok === false (hud_principal.js > loadState).
 * Depois de feita, só os pais mudam essas escolhas (Painel > Criança e Lumi).
 */
(function (global) {
  'use strict';

  var IDIOMAS = [
    { c: 'pt', b: '🇧🇷', n: 'Português' },
    { c: 'en', b: '🇺🇸', n: 'English' },
    { c: 'es', b: '🇪🇸', n: 'Español' }
  ];
  var MASCOTES = [
    { c: 'robo', e: '🤖', n: 'Robô' }, { c: 'gato', e: '🐱', n: 'Gato' },
    { c: 'dino', e: '🦖', n: 'Dino' }, { c: 'unicornio', e: '🦄', n: 'Unicórnio' }
  ];
  var CORES = [
    { c: 'azul', cor: '#0284c7', n: 'Azul' }, { c: 'rosa', cor: '#db2777', n: 'Rosa' },
    { c: 'roxo', cor: '#7c3aed', n: 'Roxo' }, { c: 'verde', cor: '#059669', n: 'Verde' }
  ];

  var escolha = { idioma: 'pt', mascote: 'robo', tema_cor: 'azul', nome: '', idade: 0 };
  var raiz = null;
  var aberto = false;

  function T(txt) { return global.LumiIdioma ? global.LumiIdioma.t(txt) : txt; }
  function falar(txt) { try { if (typeof global.speak === 'function') global.speak(txt); } catch (e) {} }
  function bip(f) { try { if (typeof global.playTone === 'function') global.playTone(f || 660, 70); } catch (e) {} }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function previaAparencia() {
    var h = document.documentElement;
    h.setAttribute('data-mascote', escolha.mascote);
    h.setAttribute('data-tema', escolha.tema_cor);
  }

  function tela(passo, titulo, corpo, podeVoltar) {
    raiz.innerHTML =
      '<div class="bv-caixa">' +
        '<div class="bv-topo">' +
          (podeVoltar ? '<button type="button" class="bv-voltar" aria-label="' + esc(T('Voltar')) + '">⬅</button>' : '<span></span>') +
          '<div class="bv-pontos">' + [1, 2, 3, 4, 5].map(function (i) { return '<i class="' + (i <= passo ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
          '<span></span>' +
        '</div>' +
        '<div class="bv-mascote">' + (MASCOTES.filter(function (m) { return m.c === escolha.mascote; })[0] || MASCOTES[0]).e + '</div>' +
        '<h1 class="bv-titulo">' + esc(T(titulo)) + '</h1>' +
        '<div class="bv-corpo">' + corpo + '</div>' +
      '</div>';
    var v = raiz.querySelector('.bv-voltar');
    if (v) v.onclick = function () { bip(523); passos[passo - 2](); };
  }

  function passoIdioma() {
    tela(1, 'Oi! Eu sou o Lumi!', '<div class="bv-sub">🌐</div><div class="bv-grade bv-3">' + IDIOMAS.map(function (i) {
      return '<button type="button" class="bv-op' + (escolha.idioma === i.c ? ' sel' : '') + '" data-v="' + i.c + '" data-no-i18n>' +
        '<span class="bv-emoji">' + i.b + '</span><span>' + i.n + '</span></button>';
    }).join('') + '</div>', false);
    falar('Oi! Eu sou o Lumi! Escolha o idioma.');
    raiz.querySelectorAll('.bv-op').forEach(function (b) {
      b.onclick = function () {
        bip(784);
        escolha.idioma = b.getAttribute('data-v');
        var pronto = global.LumiIdioma ? global.LumiIdioma.definir(escolha.idioma) : Promise.resolve();
        pronto.then(passoMascote);
      };
    });
  }

  function passoMascote() {
    tela(2, 'Escolha seu amigo', '<div class="bv-grade bv-4">' + MASCOTES.map(function (m) {
      return '<button type="button" class="bv-op' + (escolha.mascote === m.c ? ' sel' : '') + '" data-v="' + m.c + '">' +
        '<span class="bv-emoji">' + m.e + '</span><span>' + esc(T(m.n)) + '</span></button>';
    }).join('') + '</div><button type="button" class="bv-seguir">' + esc(T('Continuar')) + ' ➜</button>', true);
    falar('Escolha seu amigo!');
    raiz.querySelectorAll('.bv-op').forEach(function (b) {
      b.onclick = function () { bip(659); escolha.mascote = b.getAttribute('data-v'); previaAparencia(); passoMascote(); };
    });
    raiz.querySelector('.bv-seguir').onclick = function () { bip(784); passoCor(); };
  }

  function passoCor() {
    tela(3, 'Escolha a cor', '<div class="bv-grade bv-4">' + CORES.map(function (c) {
      return '<button type="button" class="bv-op bv-cor' + (escolha.tema_cor === c.c ? ' sel' : '') + '" data-v="' + c.c + '">' +
        '<span class="bv-bolinha" style="background:' + c.cor + '"></span><span>' + esc(T(c.n)) + '</span></button>';
    }).join('') + '</div><button type="button" class="bv-seguir">' + esc(T('Continuar')) + ' ➜</button>', true);
    falar('Escolha a cor!');
    raiz.querySelectorAll('.bv-op').forEach(function (b) {
      b.onclick = function () { bip(659); escolha.tema_cor = b.getAttribute('data-v'); previaAparencia(); passoCor(); };
    });
    raiz.querySelector('.bv-seguir').onclick = function () { bip(784); passoNome(); };
  }

  function passoNome() {
    tela(4, 'Qual é o seu nome?', '<input class="bv-nome" maxlength="30" autocomplete="off" placeholder="' + esc(T('Digite o nome')) + '" value="' + esc(escolha.nome) + '" />' +
      '<div class="bv-dica">' + esc(T('Peça ajuda para o papai ou a mamãe')) + '</div>' +
      '<button type="button" class="bv-seguir">' + esc(T('Continuar')) + ' ➜</button>', true);
    falar('Qual é o seu nome?');
    var inp = raiz.querySelector('.bv-nome');
    var seguir = function () {
      var n = inp.value.replace(/[<>{}\[\]\\"`]/g, '').trim();
      if (!n) { inp.focus(); inp.classList.add('bv-erro'); bip(330); return; }
      escolha.nome = n;
      bip(784);
      passoIdade();
    };
    raiz.querySelector('.bv-seguir').onclick = seguir;
    inp.onkeydown = function (e) { if (e.key === 'Enter') seguir(); };
    setTimeout(function () { try { inp.focus(); } catch (e) {} }, 250);
  }

  function passoIdade() {
    var idades = [2, 3, 4, 5, 6, 7, 8, 9, 10];
    tela(5, 'Quantos anos você tem?', '<div class="bv-grade bv-idades">' + idades.map(function (i) {
      return '<button type="button" class="bv-op bv-idade' + (escolha.idade === i ? ' sel' : '') + '" data-v="' + i + '"><span class="bv-num">' + i + '</span></button>';
    }).join('') + '</div><button type="button" class="bv-seguir bv-fim">' + esc(T('Começar!')) + ' 🚀</button>', true);
    falar('Quantos anos você tem?');
    raiz.querySelectorAll('.bv-op').forEach(function (b) {
      b.onclick = function () { bip(659); escolha.idade = +b.getAttribute('data-v'); passoIdade(); };
    });
    raiz.querySelector('.bv-seguir').onclick = concluir;
  }

  var passos = [passoIdioma, passoMascote, passoCor, passoNome, passoIdade];

  function concluir() {
    var btn = raiz.querySelector('.bv-seguir');
    if (btn) btn.disabled = true;
    fetch('/api/boas-vindas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: escolha.nome, idade: escolha.idade, idioma: escolha.idioma,
        mascote: escolha.mascote, tema_cor: escolha.tema_cor })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) throw new Error((d && d.erro) || 'erro');
      try { localStorage.setItem('child_name', escolha.nome); } catch (e) {}
      if (global.LumiIdioma) global.LumiIdioma.definirNome(escolha.nome);
      fechar();
      try { if (typeof global.loadState === 'function') global.loadState(false); } catch (e) {}
      try { if (global.confetti) global.confetti({ particleCount: 120, spread: 80 }); } catch (e) {}
      falar('Oba, ' + escolha.nome + '! Agora somos amigos! Vamos brincar?');
    }).catch(function () {
      if (btn) btn.disabled = false;
      bip(330);
    });
  }

  function abrir() {
    if (aberto) return;
    aberto = true;
    raiz = document.createElement('div');
    raiz.id = 'lumi-boas-vindas';
    document.body.appendChild(raiz);
    try {
      // appState é um "let" global do HUD: visível pelo nome, mas não em window
      var st = typeof appState !== 'undefined' ? appState : global.appState;
      var cfg = (st && st.config) || {};
      escolha.mascote = cfg.mascote || escolha.mascote;
      escolha.tema_cor = cfg.tema_cor || escolha.tema_cor;
      escolha.idioma = (global.LumiIdioma && global.LumiIdioma.atual()) || 'pt';
    } catch (e) {}
    passoIdioma();
  }

  function fechar() {
    aberto = false;
    if (raiz && raiz.parentNode) raiz.parentNode.removeChild(raiz);
    raiz = null;
  }

  global.LumiBoasVindas = { abrir: abrir, fechar: fechar, aberto: function () { return aberto; } };
})(window);

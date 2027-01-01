/**
 * TELA DE BOAS-VINDAS (primeiro uso do Nobi Kids)
 * Idioma -> personagem -> cor -> nome -> idade -> PIN dos adultos (só no próprio aparelho e enquanto
 * vale o de fábrica). Salva em /api/boas-vindas (fica no Painel dos Pais) e, por último, mostra aos adultos
 * os dois códigos QR para abrir o Painel no celular deles (apps_dos_pais.py).
 * Abre sozinha quando o servidor diz config.boas_vindas_ok === false (hud_principal.js > loadState).
 * Depois de feita, só os pais mudam essas escolhas (Painel > Criança e Nobi).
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

  var CELULARES = [{ c: 'android', n: '🤖 Android' }, { c: 'iphone', n: '🍎 iPhone' }];
  var ENTRAR_PELO_APP = 'No mesmo Wi-Fi, abram o Nobi Pais e toquem em Abrir.';
  var COMO_ABRIR = {
    baixar: ['Apontem a câmera do celular para o código e baixem o Nobi Pais.', 'Abram o arquivo baixado, permitam se o celular perguntar e toquem em Instalar.', ENTRAR_PELO_APP],
    loja: ['Apontem a câmera do celular para o código e instalem o Nobi Pais.', ENTRAR_PELO_APP],
    painel: ['No mesmo Wi-Fi, apontem a câmera do iPhone para o código.', 'No Safari, toquem em Compartilhar ⬆️ e em Adicionar à Tela de Início.']
  };

  var escolha = { idioma: 'pt', mascote: 'robo', tema_cor: 'azul', nome: '', idade: 0, pin: '' };
  var pedirPin = false; // o servidor diz: é o aparelho da criança e o PIN ainda é o de fábrica
  var pin = { primeiro: '', digitado: '', aviso: '' };
  var convite = null; // o que cada código abre (/api/pais/convite)
  var celular = 'android';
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
          '<div class="bv-pontos">' + passos().map(function (_, i) { return '<i class="' + (i < passo ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
          '<span></span>' +
        '</div>' +
        '<div class="bv-mascote">' + (MASCOTES.filter(function (m) { return m.c === escolha.mascote; })[0] || MASCOTES[0]).e + '</div>' +
        '<h1 class="bv-titulo">' + esc(T(titulo)) + '</h1>' +
        '<div class="bv-corpo">' + corpo + '</div>' +
      '</div>';
    var v = raiz.querySelector('.bv-voltar');
    if (v) v.onclick = function () { bip(523); passos()[passo - 2](); };
  }

  function passoIdioma() {
    tela(1, 'Oi! Eu sou o Nobi!', '<div class="bv-sub">🌐</div><div class="bv-grade bv-3">' + IDIOMAS.map(function (i) {
      return '<button type="button" class="bv-op' + (escolha.idioma === i.c ? ' sel' : '') + '" data-v="' + i.c + '" data-no-i18n>' +
        '<span class="bv-emoji">' + i.b + '</span><span>' + i.n + '</span></button>';
    }).join('') + '</div>', false);
    falar('Oi! Eu sou o Nobi! Escolha o idioma.');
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
    var idades = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    tela(5, 'Quantos anos você tem?', '<div class="bv-grade bv-idades">' + idades.map(function (i) {
      return '<button type="button" class="bv-op bv-idade' + (escolha.idade === i ? ' sel' : '') + '" data-v="' + i + '"><span class="bv-num">' + i + '</span></button>';
    }).join('') + '</div><button type="button" class="bv-seguir">' + esc(T('Continuar')) + ' ➜</button>', true);
    raiz.querySelector('.bv-caixa').classList.add('bv-da-idade');
    falar('Quantos anos você tem?');
    raiz.querySelectorAll('.bv-op').forEach(function (b) {
      b.onclick = function () { bip(659); escolha.idade = +b.getAttribute('data-v'); passoIdade(); };
    });
    raiz.querySelector('.bv-seguir').onclick = function () {
      // é a idade que escolhe os jogos que já vêm liberados: sem ela, não segue
      if (!escolha.idade) {
        bip(330);
        falar('Toque na sua idade!');
        if (global.NobiEfeitos) global.NobiEfeitos.pulsar(raiz.querySelector('.bv-idades'));
        return;
      }
      if (!pedirPin) { concluir(); return; }
      bip(784);
      pin = { primeiro: '', digitado: '', aviso: '' };
      falar('Agora é a vez dos adultos!');
      passoPin();
    };
  }

  // Os adultos criam o PIN deles: digitam e repetem. Sem isto valeria o 1234, que todo mundo conhece.
  function passoPin() {
    tela(6, pin.primeiro ? 'Repitam o PIN' : 'Adultos: criem um PIN',
      '<div class="bv-dica">' + esc(T('4 números que a criança não saiba. Anotem: é o que abre o Painel dos Pais.')) + '</div>' +
      '<div class="bv-pin">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < pin.digitado.length ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      '<div class="bv-pin-aviso" role="alert">' + (pin.aviso ? esc(T(pin.aviso)) : '') + '</div>' +
      '<div class="bv-teclas" data-no-i18n>' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(function (t) {
        return t ? '<button type="button" class="bv-tecla" data-t="' + t + '">' + t + '</button>' : '<span></span>';
      }).join('') + '</div>', true);
    raiz.querySelector('.bv-caixa').classList.add('bv-do-pin');
    raiz.querySelectorAll('.bv-tecla').forEach(function (b) {
      b.onclick = function () { bip(587); teclaDoPin(b.getAttribute('data-t')); };
    });
  }

  var _pinTimer = null;
  function teclaDoPin(t) {
    if (t !== '⌫' && pin.digitado.length >= 4) return;
    clearTimeout(_pinTimer);
    pin.aviso = '';
    if (t === '⌫') pin.digitado = pin.digitado.slice(0, -1);
    else pin.digitado += t;
    passoPin();
    if (pin.digitado.length === 4) _pinTimer = setTimeout(conferirPin, 250); // dá tempo de ver a 4ª bolinha
  }

  function conferirPin() {
    if (!raiz || pin.digitado.length !== 4) return;
    var feito = pin.digitado;
    pin.digitado = '';
    if (!pin.primeiro) {
      if (feito === '1234') pin.aviso = '1234 todo mundo conhece. Escolham outro.';
      else pin.primeiro = feito;
      passoPin();
      return;
    }
    if (feito !== pin.primeiro) {
      pin.primeiro = '';
      pin.aviso = 'Os números não foram iguais. Criem de novo.';
      bip(330);
      passoPin();
      return;
    }
    escolha.pin = feito;
    concluir();
  }

  function buscarConvite() {
    return fetch('/api/pais/convite').then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok) convite = d;
    }).catch(function () {});
  }

  // Um código por vez e grande: com os dois na tela, a câmera lê o errado.
  function passoCelularDosPais() {
    var c = (convite && convite[celular]) || {};
    tela(passos().length, 'Adultos: abram o Painel no celular de vocês',
      '<div class="bv-abas" data-no-i18n>' + CELULARES.map(function (a) {
        return '<button type="button" class="bv-aba' + (a.c === celular ? ' on' : '') + '" data-v="' + a.c + '" aria-pressed="' + (a.c === celular) + '">' + a.n + '</button>';
      }).join('') + '</div>' +
      '<div class="bv-codigo"><div class="bv-qr">' + (c.url
        ? '<img src="/api/pais/qrcode.svg?url=' + encodeURIComponent(c.url) + '" alt="' + esc(T('Código QR para o celular dos pais')) + '">'
        : '<p class="bv-dica">' + esc(T(convite ? 'Liguem o Wi-Fi deste aparelho: o código aparece aqui sozinho.' : 'Preparando o código...')) + '</p>') + '</div>' +
      '<div><ol class="bv-como">' + (c.url ? COMO_ABRIR[c.tipo] : []).map(function (t) { return '<li>' + esc(T(t)) + '</li>'; }).join('') + '</ol>' +
      '<button type="button" class="bv-seguir bv-fim">' + esc(T('Começar!')) + ' 🚀</button></div></div>', false);
    raiz.querySelector('.bv-caixa').classList.add('bv-dos-pais');
    raiz.querySelectorAll('.bv-aba').forEach(function (b) {
      b.onclick = function () { bip(659); celular = b.getAttribute('data-v'); passoCelularDosPais(); };
    });
    raiz.querySelector('.bv-seguir').onclick = comecar;
  }

  // O Wi-Fi pode ligar (ou trocar) com esta tela aberta: o código acompanha.
  var _conviteTimer = null;
  function acompanharConvite() {
    _conviteTimer = setInterval(function () {
      var antes = JSON.stringify(convite);
      buscarConvite().then(function () { if (_conviteTimer && JSON.stringify(convite) !== antes) passoCelularDosPais(); });
    }, 5000);
  }

  function passos() {
    var lista = [passoIdioma, passoMascote, passoCor, passoNome, passoIdade];
    if (pedirPin) lista.push(passoPin);
    return lista.concat(passoCelularDosPais);
  }

  function concluir() {
    var btn = raiz.querySelector('.bv-seguir');
    if (btn) btn.disabled = true;
    fetch('/api/boas-vindas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: escolha.nome, idade: escolha.idade, idioma: escolha.idioma,
        mascote: escolha.mascote, tema_cor: escolha.tema_cor, pin: pedirPin ? escolha.pin : undefined })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) throw new Error((d && d.erro) || 'erro');
      try { localStorage.setItem('child_name', escolha.nome); } catch (e) {}
      if (global.LumiIdioma) global.LumiIdioma.definirNome(escolha.nome);
      passoCelularDosPais();
      acompanharConvite();
      var abriuProtecoes = abrirProtecoes();
      if (abriuProtecoes) aguardarVoltaDasProtecoes();
      else falar('Quase lá! Falta só o celular dos adultos.');
    }).catch(function () {
      if (btn) btn.disabled = false;
      bip(330);
      if (pedirPin && raiz) { pin = { primeiro: '', digitado: '', aviso: 'Não deu para salvar. Tentem de novo.' }; passoPin(); }
    });
  }

  var _aoVoltarDasProtecoes = null;
  // No app do celular da criança, as proteções do Android (uma por tela) abrem por cima;
  // ao terminar, os adultos já estão nos códigos QR. No navegador e no iPhone não há o que abrir.
  function abrirProtecoes() {
    try {
      var app = global.AndroidOS;
      if (app && typeof app.primeiroUsoConcluido === 'function') {
        app.primeiroUsoConcluido();
        return true;
      }
    } catch (e) {}
    return false;
  }

  function aguardarVoltaDasProtecoes() {
    if (_aoVoltarDasProtecoes) {
      document.removeEventListener('visibilitychange', _aoVoltarDasProtecoes);
      global.removeEventListener('focus', _aoVoltarDasProtecoes);
    }
    var saiu = false;
    _aoVoltarDasProtecoes = function () {
      if (document.hidden) { saiu = true; return; }
      if (!saiu) return;
      document.removeEventListener('visibilitychange', _aoVoltarDasProtecoes);
      global.removeEventListener('focus', _aoVoltarDasProtecoes);
      _aoVoltarDasProtecoes = null;
      if (aberto) falar('Quase lá! Falta só o celular dos adultos.');
    };
    document.addEventListener('visibilitychange', _aoVoltarDasProtecoes);
    global.addEventListener('focus', _aoVoltarDasProtecoes);
  }

  // Já está tudo salvo: daqui em diante é a tela da criança.
  function comecar() {
    fechar();
    try { if (typeof global.loadState === 'function') global.loadState(false); } catch (e) {}
    try { if (global.confetti) global.confetti({ particleCount: 120, spread: 80 }); } catch (e) {}
    falar('Oba, ' + escolha.nome + '! Agora somos amigos! Vamos brincar?');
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
      pedirPin = !!cfg.pedir_pin;
    } catch (e) {}
    buscarConvite(); // já fica pronto para a última tela
    passoIdioma();
  }

  function fechar() {
    clearTimeout(_pinTimer);
    clearInterval(_conviteTimer);
    _conviteTimer = null;
    if (_aoVoltarDasProtecoes) {
      document.removeEventListener('visibilitychange', _aoVoltarDasProtecoes);
      global.removeEventListener('focus', _aoVoltarDasProtecoes);
      _aoVoltarDasProtecoes = null;
    }
    aberto = false;
    if (raiz && raiz.parentNode) raiz.parentNode.removeChild(raiz);
    raiz = null;
  }

  global.LumiBoasVindas = { abrir: abrir, fechar: fechar, aberto: function () { return aberto; } };
})(window);

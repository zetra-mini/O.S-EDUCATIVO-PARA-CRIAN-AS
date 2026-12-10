/**
 * LUMI IDIOMA — tradução da tela e da voz (Lumi Kids e Painel dos Pais / Lumi Pais).
 *
 * Uso:
 *   LumiIdioma.atual()                 -> 'pt' | 'en' | 'es'
 *   LumiIdioma.t('Texto em português') -> tradução instantânea (dicionário ou memória) ou o próprio texto
 *   await LumiIdioma.traduzirTexto(txt)-> igual, mas pede ao servidor o que ainda não foi traduzido
 *   LumiIdioma.definir('en')           -> troca o idioma e retraduz a tela inteira
 *   <span data-no-i18n>                -> nunca traduzir este pedaço
 *
 * Em português nada roda (custo zero). Nos outros idiomas:
 *   1. static/i18n/<idioma>.json (textos fixos mais usados, sem internet)
 *   2. memória deste aparelho (localStorage)
 *   3. /api/traduzir (servidor: memória permanente + IA configurada no Painel)
 * Números e o nome da criança viram {n0}, {nome}: "Bateria em 18%" e "em 20%" usam a mesma tradução.
 */
(function (global) {
  'use strict';

  var SUPORTADOS = ['pt', 'en', 'es'];
  var FALA = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };
  var LIMITE_MEMORIA = 4000;
  var IGNORAR_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1, SVG: 1, CANVAS: 1, svg: 1 };
  var ATRIBUTOS = ['placeholder', 'title', 'aria-label'];

  var idioma = 'pt';
  var dicionario = {};
  var memoria = {};
  var fila = [];          // [{chave, resolver[]}]
  var esperando = {};     // chave -> [resolver]
  var timerFila = null;
  var observador = null;
  var timerObs = null;
  var pendentesObs = [];
  var nomeCrianca = '';

  function normalizar(v) {
    v = String(v || '').toLowerCase();
    if (v.indexOf('en') === 0) return 'en';
    if (v.indexOf('es') === 0) return 'es';
    return 'pt';
  }

  try { idioma = normalizar(localStorage.getItem('lumi_idioma') || 'pt'); } catch (e) {}

  function chaveMemoria() { return 'lumi_trad_' + idioma; }

  function carregarMemoria() {
    memoria = {};
    if (idioma === 'pt') return;
    try { memoria = JSON.parse(localStorage.getItem(chaveMemoria()) || '{}') || {}; } catch (e) { memoria = {}; }
  }

  var timerSalvar = null;
  function salvarMemoria() {
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(function () {
      try {
        var ks = Object.keys(memoria);
        if (ks.length > LIMITE_MEMORIA) {
          ks.slice(0, ks.length - LIMITE_MEMORIA).forEach(function (k) { delete memoria[k]; });
        }
        localStorage.setItem(chaveMemoria(), JSON.stringify(memoria));
      } catch (e) {}
    }, 800);
  }

  // "Parabéns, Ana! Você tem 18 moedas" -> molde "Parabéns, {nome}! Você tem {n0} moedas" + valores
  function molde(texto) {
    var valores = [];
    var m = String(texto);
    if (nomeCrianca && nomeCrianca.length > 1) {
      m = m.split(nomeCrianca).join('{nome}');
    }
    m = m.replace(/\d+(?:[.,:]\d+)*/g, function (n) { valores.push(n); return '{n' + (valores.length - 1) + '}'; });
    return { chave: m, valores: valores };
  }

  function aplicarMolde(trad, valores) {
    var r = String(trad).replace(/\{n(\d+)\}/g, function (_, i) { return valores[+i] != null ? valores[+i] : ''; });
    return nomeCrianca ? r.split('{nome}').join(nomeCrianca) : r;
  }

  function temLetras(t) { return /[A-Za-zÀ-ÿ]{2,}/.test(t); }

  function procurar(chave) {
    if (Object.prototype.hasOwnProperty.call(dicionario, chave)) return dicionario[chave];
    if (Object.prototype.hasOwnProperty.call(memoria, chave)) return memoria[chave];
    return null;
  }

  /** Tradução instantânea (sem servidor). Devolve o próprio texto se ainda não houver tradução. */
  function t(texto, vars) {
    var s = String(texto == null ? '' : texto);
    var res = s;
    if (idioma !== 'pt' && temLetras(s)) {
      var lim = s.trim();
      var mo = molde(lim);
      var tr = procurar(mo.chave);
      if (tr != null) res = s.replace(lim, aplicarMolde(tr, mo.valores));
    }
    if (vars) Object.keys(vars).forEach(function (k) { res = res.split('{' + k + '}').join(vars[k]); });
    return res;
  }

  function pedirAoServidor() {
    timerFila = null;
    if (!fila.length) return;
    var lote = fila.splice(0, 40);
    var chaves = lote.map(function (x) { return x; });
    fetch('/api/traduzir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idioma: idioma, textos: chaves })
    }).then(function (r) { return r.json(); }).then(function (d) {
      var trs = (d && d.traducoes) || [];
      chaves.forEach(function (k, i) {
        var tr = trs[i];
        if (tr && tr !== k) { memoria[k] = tr; }
        (esperando[k] || []).forEach(function (fn) { fn(tr && tr !== k ? tr : null); });
        delete esperando[k];
      });
      salvarMemoria();
    }).catch(function () {
      chaves.forEach(function (k) { (esperando[k] || []).forEach(function (fn) { fn(null); }); delete esperando[k]; });
    }).then(function () {
      if (fila.length && !timerFila) timerFila = setTimeout(pedirAoServidor, 400);
    });
  }

  function pedirChave(chave) {
    return new Promise(function (resolve) {
      if (esperando[chave]) { esperando[chave].push(resolve); return; }
      esperando[chave] = [resolve];
      fila.push(chave);
      if (!timerFila) timerFila = setTimeout(pedirAoServidor, 250);
    });
  }

  /** Tradução completa: dicionário, memória e, se preciso, o servidor (IA com memória). */
  function traduzirTexto(texto) {
    var s = String(texto == null ? '' : texto);
    if (idioma === 'pt' || !temLetras(s)) return Promise.resolve(s);
    var lim = s.trim();
    if (lim.length > 500) return Promise.resolve(s);
    var mo = molde(lim);
    var tr = procurar(mo.chave);
    if (tr != null) return Promise.resolve(s.replace(lim, aplicarMolde(tr, mo.valores)));
    return pedirChave(mo.chave).then(function (novo) {
      return novo ? s.replace(lim, aplicarMolde(novo, mo.valores)) : s;
    });
  }

  // ---------------------------------------------------------------------------
  // Tela: textos, placeholder, title e aria-label
  // ---------------------------------------------------------------------------
  function ignorar(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (IGNORAR_TAGS[n.tagName]) return true;
      if (n.hasAttribute && (n.hasAttribute('data-no-i18n') || n.isContentEditable)) return true;
    }
    return false;
  }

  function traduzirNoTexto(no) {
    var atual = no.nodeValue;
    if (!atual || !temLetras(atual)) return;
    // Texto mudou desde a última tradução (o código escreveu outro): esse é o novo original
    if (no.__lumiTraducao !== atual) no.__lumiOriginal = atual;
    var original = no.__lumiOriginal;
    if (idioma === 'pt') {
      if (no.__lumiTraducao != null && no.nodeValue !== original) no.nodeValue = original;
      no.__lumiTraducao = null;
      return;
    }
    var rapido = t(original);
    if (rapido !== original) { no.__lumiTraducao = rapido; no.nodeValue = rapido; return; }
    traduzirTexto(original).then(function (tr) {
      if (no.__lumiOriginal === original && tr !== original && idioma !== 'pt') {
        no.__lumiTraducao = tr;
        no.nodeValue = tr;
      }
    });
  }

  function traduzirAtributos(el) {
    ATRIBUTOS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var orig = el['__lumi_' + a];
      var atual = el.getAttribute(a);
      if (orig == null || el['__lumi_tr_' + a] !== atual) { orig = atual; el['__lumi_' + a] = orig; }
      if (idioma === 'pt') { if (atual !== orig) el.setAttribute(a, orig); return; }
      traduzirTexto(orig).then(function (tr) {
        if (tr !== orig) { el['__lumi_tr_' + a] = tr; el.setAttribute(a, tr); }
      });
    });
  }

  var FILTRO = {
    acceptNode: function (n) {
      if (n.nodeType === 1) {
        if (IGNORAR_TAGS[n.tagName] || n.hasAttribute('data-no-i18n') || n.isContentEditable) return 2; // REJECT: pula os filhos
        return 1;
      }
      return 1;
    }
  };

  function traduzirArvore(raiz) {
    if (!raiz) return;
    if (raiz.nodeType === 3) { if (raiz.parentNode && !ignorar(raiz.parentNode)) traduzirNoTexto(raiz); return; }
    if (raiz.nodeType !== 1 || ignorar(raiz)) return;
    traduzirAtributos(raiz);
    var walker = document.createTreeWalker(raiz, 5 /* ELEMENT | TEXT */, FILTRO, false);
    var n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) traduzirNoTexto(n);
      else traduzirAtributos(n);
    }
  }

  function processarPendentes() {
    timerObs = null;
    var lista = pendentesObs;
    pendentesObs = [];
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].isConnected !== false) traduzirArvore(lista[i]);
    }
  }

  function ligarObservador() {
    if (observador || typeof MutationObserver === 'undefined' || !document.body) return;
    observador = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') {
          if (m.target.nodeValue !== m.target.__lumiTraducao) pendentesObs.push(m.target);
        } else if (m.type === 'attributes') {
          pendentesObs.push(m.target);
        } else {
          for (var j = 0; j < m.addedNodes.length; j++) pendentesObs.push(m.addedNodes[j]);
        }
      }
      if (pendentesObs.length > 400) pendentesObs = pendentesObs.slice(-400);
      if (!timerObs) timerObs = setTimeout(processarPendentes, 120);
    });
    observador.observe(document.body, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATRIBUTOS });
  }

  function desligarObservador() {
    if (observador) { observador.disconnect(); observador = null; }
  }

  function carregarDicionario() {
    dicionario = {};
    if (idioma === 'pt') return Promise.resolve();
    return fetch('/static/i18n/' + idioma + '.json', { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { dicionario = (d && d.textos) || {}; })
      .catch(function () { dicionario = {}; });
  }

  var prontoPromise = null;

  /** Troca o idioma da tela (e da voz). salvarNoAparelho=false quando veio do servidor. */
  function definir(novo) {
    novo = normalizar(novo);
    var mudou = novo !== idioma;
    idioma = novo;
    try { localStorage.setItem('lumi_idioma', idioma); } catch (e) {}
    try { document.documentElement.setAttribute('lang', FALA[idioma]); } catch (e) {}
    try {
      // Avisa o lado nativo: Lumi Kids (AndroidOS) e Lumi Pais (JarvisPaisBridge): voz e notificações no idioma
      if (global.AndroidOS && typeof global.AndroidOS.definirIdioma === 'function') global.AndroidOS.definirIdioma(idioma);
      if (global.JarvisPaisBridge && typeof global.JarvisPaisBridge.definirIdioma === 'function') global.JarvisPaisBridge.definirIdioma(idioma);
    } catch (e) {}
    carregarMemoria();
    prontoPromise = carregarDicionario().then(function () {
      if (idioma === 'pt') {
        desligarObservador();
        if (mudou && document.body) traduzirArvore(document.body); // volta os originais
      } else if (document.body) {
        traduzirArvore(document.body);
        ligarObservador();
      }
      try { global.dispatchEvent(new CustomEvent('lumi-idioma', { detail: { idioma: idioma } })); } catch (e) {}
    });
    return prontoPromise;
  }

  function iniciar() {
    if (idioma !== 'pt') definir(idioma);
    else try { document.documentElement.setAttribute('lang', 'pt-BR'); } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  global.LumiIdioma = {
    atual: function () { return idioma; },
    fala: function () { return FALA[idioma]; },
    suportados: SUPORTADOS.slice(),
    t: t,
    traduzirTexto: traduzirTexto,
    traduzirArvore: traduzirArvore,
    definir: definir,
    definirNome: function (n) { nomeCrianca = String(n || '').trim(); },
    pronto: function () { return prontoPromise || Promise.resolve(); },
    // para testes
    _molde: molde
  };
})(window);

/*
 * Lumi — espaçamento `gap` em flexbox para WebViews antigos do Android (Chromium < 84).
 *
 * Esses WebViews leem o `gap` do CSS mas não o aplicam em flexbox: os cartões e botões ficam
 * grudados (foi a causa das missões amontoadas). Aqui, só quando o navegador não aplica o gap,
 * cada contêiner flex com gap recebe margens equivalentes nos filhos. Navegadores novos: nada muda.
 *
 * Para testar num navegador novo: defina window.__LUMI_SIMULAR_SEM_FLEX_GAP = true antes deste script.
 */
(function () {
  'use strict';

  function suportaFlexGap() {
    try {
      var d = document.createElement('div');
      d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
      d.appendChild(document.createElement('div'));
      d.appendChild(document.createElement('div'));
      (document.body || document.documentElement).appendChild(d);
      var ok = d.scrollHeight === 1;
      d.parentNode.removeChild(d);
      return ok;
    } catch (e) {
      return true;
    }
  }

  function px(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }

  var MARCA = 'data-lumi-gap';

  function aplicarEm(el) {
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return; }
    if (!cs || (cs.display !== 'flex' && cs.display !== 'inline-flex')) return;
    var rg, cg;
    var guardado = el.getAttribute('data-lumi-gap-orig');
    if (guardado) {
      var g = guardado.split(',');
      rg = px(g[0]); cg = px(g[1]);
    } else {
      rg = px(cs.rowGap); cg = px(cs.columnGap);
      if (!rg && !cg) return;
      el.setAttribute('data-lumi-gap-orig', rg + ',' + cg);
    }
    var coluna = cs.flexDirection.indexOf('column') === 0;
    var reverso = cs.flexDirection.indexOf('reverse') > 0;
    var quebra = cs.flexWrap !== 'nowrap';
    var filhos = el.children;
    var primeiro = true;
    for (var i = 0; i < filhos.length; i++) {
      var f = filhos[i];
      var fcs = window.getComputedStyle(f);
      if (fcs.display === 'none' || fcs.position === 'absolute' || fcs.position === 'fixed') continue;
      var antigo = f.getAttribute(MARCA);
      if (antigo) {
        // recalcula do zero quando a tela muda
        var p = antigo.split(',');
        if (p[0]) f.style[p[0]] = '';
        if (p[1]) f.style[p[1]] = '';
        f.removeAttribute(MARCA);
        fcs = window.getComputedStyle(f);
      }
      var props = [];
      if (quebra) {
        // linhas que quebram: metade do espaço de cada lado (margens explícitas como "auto" são mantidas)
        if (cg && px(fcs.marginLeft) === 0 && fcs.marginLeft !== 'auto') { f.style.marginLeft = (cg / 2) + 'px'; props.push('marginLeft'); }
        if (rg && px(fcs.marginBottom) === 0) { f.style.marginBottom = rg + 'px'; props.push('marginBottom'); }
      } else if (!primeiro) {
        var lado = coluna ? (reverso ? 'marginBottom' : 'marginTop') : (reverso ? 'marginRight' : 'marginLeft');
        var valor = coluna ? rg : cg;
        var atual = fcs[lado];
        if (valor && atual !== 'auto' && px(atual) === 0) { f.style[lado] = valor + 'px'; props.push(lado); }
      }
      if (props.length) f.setAttribute(MARCA, props.join(','));
      primeiro = false;
    }
    el.style.gap = '0px';
  }

  var pendente = false;
  var raizesPendentes = [];

  function varrer() {
    pendente = false;
    var raizes = raizesPendentes.length ? raizesPendentes : [document.body];
    raizesPendentes = [];
    for (var r = 0; r < raizes.length; r++) {
      var raiz = raizes[r];
      if (!raiz || !raiz.querySelectorAll) continue;
      aplicarEm(raiz);
      var todos = raiz.querySelectorAll('*');
      for (var i = 0; i < todos.length; i++) aplicarEm(todos[i]);
    }
  }

  function agendar(raiz) {
    raizesPendentes.push(raiz || document.body);
    if (pendente) return;
    pendente = true;
    (window.requestAnimationFrame || setTimeout)(varrer, 16);
  }

  function iniciar() {
    if (!window.__LUMI_SIMULAR_SEM_FLEX_GAP && suportaFlexGap()) return;
    document.documentElement.classList.add('sem-flex-gap');
    agendar(document.body);
    if (!window.MutationObserver) return;
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var alvo = muts[i].target;
        agendar(alvo && alvo.nodeType === 1 ? alvo : document.body);
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  window.LumiFlexGap = { suporta: suportaFlexGap, aplicar: function () { agendar(document.body); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

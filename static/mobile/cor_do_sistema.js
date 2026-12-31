/*
 * A cor escolhida pelos pais é UMA SÓ para o sistema inteiro: app da criança, versão de PC,
 * Painel dos Pais e telas nativas do Android. Este arquivo aplica; os valores estão em kid_temas.css.
 *
 *   CorDoSistema.aplicar('rosa')           -> troca a cor (e guarda para a próxima abertura)
 *   CorDoSistema.aplicar('rosa', 'gato')   -> troca a cor e o bichinho
 *   CorDoSistema.atual()                   -> 'azul' | 'rosa' | 'roxo' | 'verde'
 */
(function (global) {
  'use strict';
  var CORES = ['azul', 'rosa', 'roxo', 'verde'];
  var BICHOS = ['robo', 'gato', 'dino', 'unicornio'];
  var GUARDADO = 'jk_aparencia';  // "bicho|cor", o mesmo para a tela da criança e para o Painel
  var raiz = document.documentElement;

  function valido(lista, v) { return lista.indexOf(v) >= 0 ? v : lista[0]; }
  function guardado() {
    try { return (localStorage.getItem(GUARDADO) || '').split('|'); } catch (e) { return []; }
  }
  function atual() { return valido(CORES, raiz.getAttribute('data-tema')); }

  // Bateria, hora e notificações do celular ficam por cima da mesma cor
  function pintarBarra() {
    var meta = document.querySelector('meta[name="theme-color"]');
    var cor = getComputedStyle(raiz).getPropertyValue('--t-fundo').trim();
    if (!cor) return;
    if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'theme-color'); document.head.appendChild(meta); }
    meta.setAttribute('content', cor);
  }

  function aplicar(cor, bicho) {
    cor = valido(CORES, cor);
    bicho = valido(BICHOS, bicho || raiz.getAttribute('data-mascote') || guardado()[0]);
    raiz.setAttribute('data-mascote', bicho);
    raiz.setAttribute('data-tema', cor);
    try { localStorage.setItem(GUARDADO, bicho + '|' + cor); } catch (e) {}
    pintarBarra();
    // Telas nativas: Nobi Kids (abertura, PIN, avisos) e Nobi Pais (barra de cima)
    [global.AndroidOS, global.JarvisPaisBridge].forEach(function (ponte) {
      try { if (ponte && typeof ponte.definirCorDoSistema === 'function') ponte.definirCorDoSistema(cor); } catch (e) {}
    });
    try { global.webkit.messageHandlers.jarvisPais.postMessage({ type: 'cor', cor: cor }); } catch (e) {}  // Nobi Pais no iPhone
    return cor;
  }

  // Antes de desenhar a tela: vale a cor que o servidor já escreveu no <html>. No Painel guardado dentro do APK
  // não há servidor: vale a da última visita (ou a que o app do celular já sabe).
  var antes = guardado();
  if (raiz.getAttribute('data-tema')) antes[1] = raiz.getAttribute('data-tema');
  if (!antes[1]) {
    try { antes[1] = global.AndroidOS && global.AndroidOS.corDoSistema ? String(global.AndroidOS.corDoSistema() || '') : ''; } catch (e) {}
  }
  if (antes[0]) raiz.setAttribute('data-mascote', valido(BICHOS, antes[0]));
  if (antes[1]) raiz.setAttribute('data-tema', valido(CORES, antes[1]));

  global.CorDoSistema = { aplicar: aplicar, atual: atual, pintarBarra: pintarBarra, CORES: CORES };
})(window);

/**
 * CONTINHAS (➕ ➖ ✖️ ➗) — tela nova, organizada para celular (em pé e deitado).
 * Responder: tocando no número OU mostrando os dedinhos para a câmera (leitor_dedos.js).
 * Substitui o antigo openMathMasterGame do hud_principal.js.
 * A idade escolhe o tamanho das contas: até 5 anos (ou não informada), com dedinhos; 6 a 8, até 100;
 * 9 a 12, até 1000 e divisão com resto.
 */
(function (global) {
  'use strict';

  var OPS = [
    { id: 'soma', e: '➕', n: 'Somar', cor: '#16a34a' },
    { id: 'subtracao', e: '➖', n: 'Tirar', cor: '#dc2626' },
    { id: 'multiplicacao', e: '✖️', n: 'Vezes', cor: '#7c3aed' },
    { id: 'divisao', e: '➗', n: 'Repartir', cor: '#d97706' }
  ];
  var FRUTAS = ['🍎', '🍌', '🍓', '🍊', '🍇', '🍐'];

  var st = { op: 'soma', conta: null, acertos: 0, visual: 'maos', camera: false, travado: false, ultimoAvisoErrado: 0 };

  function fala(t) { try { global.speak(t); } catch (e) {} }
  function tom(f, ms) { try { global.playTone(f, ms || 90); } catch (e) {} }
  function nome() { try { return global.nomeDaCrianca(); } catch (e) { return ''; } }
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function el(id) { return document.getElementById(id); }
  function faixaDaIdade() { return global.KidIdade ? global.KidIdade.faixa('3-5') : '3-5'; }

  // ---------------------------------------------------------------------------
  // Desenho da mãozinha (SVG): dedos levantados coloridos e numerados, abaixados cinza
  // ordem de contar: indicador, médio, anelar, mindinho, polegar
  // ---------------------------------------------------------------------------
  var DEDOS = [
    { x: 30, w: 13, h: 46 }, { x: 46, w: 13, h: 52 }, { x: 62, w: 13, h: 48 }, { x: 77, w: 12, h: 38 }
  ];
  function mao(levantados, cor, primeiro, riscados) {
    riscados = riscados || 0;
    var s = '<svg class="ct-mao" viewBox="0 0 110 130" aria-hidden="true">';
    s += '<rect x="24" y="62" width="68" height="60" rx="26" fill="' + cor + '"/>';
    var ordem = [0, 1, 2, 3, 4];
    ordem.forEach(function (k, i) {
      var cima = i < levantados;
      var risc = cima && i >= levantados - riscados;
      var corDedo = cima ? (risc ? '#94a3b8' : cor) : '#475569';
      if (k < 4) {
        var d = DEDOS[k];
        var h = cima ? d.h : 14;
        var y = 70 - h;
        s += '<rect x="' + d.x + '" y="' + y + '" width="' + d.w + '" height="' + (h + 12) + '" rx="6.5" fill="' + corDedo + '"/>';
        if (cima) s += numero(d.x + d.w / 2, y - 2, primeiro + i, risc);
      } else {
        // polegar (de lado)
        if (cima) {
          s += '<rect x="2" y="66" width="34" height="13" rx="6.5" fill="' + corDedo + '" transform="rotate(-35 22 72)"/>';
          s += numero(8, 52, primeiro + i, risc);
        } else {
          s += '<rect x="16" y="78" width="16" height="13" rx="6.5" fill="#475569"/>';
        }
      }
    });
    s += '</svg>';
    return s;
  }
  function numero(cx, cy, n, riscado) {
    return '<circle cx="' + cx + '" cy="' + (cy - 6) + '" r="8.5" fill="' + (riscado ? '#ef4444' : '#fde047') + '" stroke="#0f172a" stroke-width="1.5"/>' +
      '<text x="' + cx + '" y="' + (cy - 2.4) + '" font-size="10.5" font-weight="900" text-anchor="middle" fill="#0f172a">' + (riscado ? '✕' : n) + '</text>';
  }
  function maos(total, cor, primeiro, riscados) {
    // até 5 por mão
    var html = '', resto = total, ini = primeiro, k = 0;
    var rTotal = riscados || 0;
    do {
      var nesta = Math.min(5, resto);
      var riscNesta = Math.max(0, Math.min(nesta, rTotal - Math.max(0, resto - nesta)));
      html += mao(nesta, k % 2 ? '#f97316' : cor, ini, riscNesta);
      resto -= nesta; ini += nesta; k++;
    } while (resto > 0);
    return html;
  }
  function frutas(n, f, riscados) {
    var s = '';
    for (var i = 0; i < n; i++) s += '<span class="ct-fruta' + (i >= n - (riscados || 0) ? ' ct-riscado' : '') + '">' + f + '</span>';
    return '<span class="ct-grupo">' + s + '</span>';
  }

  // ---------------------------------------------------------------------------
  // Contas
  // ---------------------------------------------------------------------------
  var FALADO = { '+': 'mais', '−': 'menos', '×': 'vezes', '÷': 'dividido por' };
  // 5 alternativas perto da certa (inclusive as de dezena, o erro mais comum), sem repetir
  function alternativas(certa, outras) {
    var opts = [certa];
    outras.sort(function () { return Math.random() - 0.5; });
    for (var i = 0; i < outras.length && opts.length < 4; i++) if (opts.indexOf(outras[i]) < 0) opts.push(outras[i]);
    return opts.sort(function () { return Math.random() - 0.5; });
  }
  function armada(a, b, simb) { // a "conta armada" da escola, um número embaixo do outro
    return '<div class="ct-armada"><span>' + a + '</span><span><b>' + simb + '</b>' + b + '</span></div>';
  }
  function grupos(quantos, emCada) {
    var s = '';
    for (var i = 0; i < quantos; i++) {
      var p = '';
      for (var k = 0; k < emCada; k++) p += '<i></i>';
      s += '<span class="ct-monte">' + p + '</span>';
    }
    return '<div class="ct-linha">' + s + '</div>';
  }
  // 6 a 12 anos: números grandes, sem dedinhos
  function contaGrande(faixa) {
    var op = st.op, nove = faixa === '9-12', a, b, ans, simb, fala1, vis, opts;
    if (op === 'soma' || op === 'subtracao') {
      if (op === 'soma') { a = nove ? rnd(100, 890) : rnd(5, 80); b = nove ? rnd(15, 999 - a) : rnd(3, 100 - a); ans = a + b; simb = '+'; }
      else { a = nove ? rnd(120, 999) : rnd(12, 100); b = nove ? rnd(15, a - 1) : rnd(3, a - 1); ans = a - b; simb = '−'; }
      fala1 = a + ' ' + FALADO[simb] + ' ' + b + '. Quanto dá?';
      vis = armada(a, b, simb);
      opts = alternativas(ans, [ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans + 100].filter(function (v) { return v >= 0; }));
    } else if (op === 'multiplicacao') {
      a = nove ? rnd(12, 49) : rnd(2, 5); b = nove ? rnd(3, 9) : rnd(2, 10); ans = a * b; simb = '×';
      fala1 = a + ' vezes ' + b + '. Quanto dá?';
      vis = nove ? armada(a, b, simb) : grupos(a, b);
      opts = alternativas(ans, [ans + a, ans - a, ans + 10, ans - 10, ans + 1, ans + b].filter(function (v) { return v > 0; }));
    } else {
      b = nove ? rnd(3, 9) : rnd(2, 5); var q = nove ? rnd(3, 12) : rnd(2, 10), r = nove ? rnd(1, b - 1) : 0;
      a = b * q + r; simb = '÷';
      if (nove) {
        ans = q + 'r' + r;
        fala1 = a + ' dividido por ' + b + '. Quanto dá, e quanto sobra?';
        vis = '<div class="ct-dica">quantas vezes ' + b + ' cabe em ' + a + '?</div>';
        opts = alternativas(ans, [(q + 1) + 'r' + r, (q - 1) + 'r' + r, q + 'r' + (r % (b - 1) + 1), (q + 1) + 'r' + (r - 1), q + 'r0']);
      } else {
        ans = q;
        fala1 = 'Reparta ' + a + ' em ' + b + ' partes iguais. Quanto fica em cada uma?';
        vis = '<div class="ct-dica">' + a + ' ÷ ' + b + '</div><div class="ct-linha">' + new Array(b + 1).join('<span class="ct-monte ct-vazio">❓</span>') + '</div>';
        opts = alternativas(ans, [q + 1, q - 1, q + 2, q + b].filter(function (v) { return v > 0; }));
      }
    }
    return { a: a, b: b, ans: ans, simb: simb, fala: fala1, visMaos: vis, visFrutas: vis, opts: opts, grande: true };
  }
  function rotulo(v) { // "5r3" é a resposta com resto
    var m = /^(\d+)r(\d+)$/.exec(v);
    return m ? m[1] + ' <small>resto ' + m[2] + '</small>' : v;
  }

  function novaConta() {
    var faixa = faixaDaIdade();
    if (faixa !== '3-5') { st.conta = contaGrande(faixa); st.travado = false; return; }
    var op = st.op, a, b, ans, simb, fala1, visMaos, visFrutas;
    var f = FRUTAS[rnd(0, FRUTAS.length - 1)];
    if (op === 'soma') {
      a = rnd(1, 5); b = rnd(1, Math.min(5, 10 - a)); ans = a + b; simb = '+';
      fala1 = a + ' mais ' + b + '. Junte os dedinhos: quantos dá?';
      visMaos = '<div class="ct-linha">' + mao(a, '#0ea5e9', 1) + '<b class="ct-op">+</b>' + mao(b, '#f97316', a + 1) + '</div>';
      visFrutas = '<div class="ct-linha">' + frutas(a, f) + '<b class="ct-op">+</b>' + frutas(b, f) + '</div>';
    } else if (op === 'subtracao') {
      a = rnd(3, 10); b = rnd(1, a - 1); ans = a - b; simb = '−';
      fala1 = 'Tinha ' + a + ' e tirou ' + b + '. Quantos ficaram?';
      visMaos = '<div class="ct-linha">' + maos(a, '#0ea5e9', 1, b) + '</div>';
      visFrutas = '<div class="ct-linha">' + frutas(a, f, b) + '</div>';
    } else if (op === 'multiplicacao') {
      a = rnd(2, 3); b = rnd(1, a === 3 ? 3 : 4); ans = a * b; simb = '×';
      fala1 = a + ' vezes ' + b + '. São ' + a + ' grupos de ' + b + '. Quantos ao todo?';
      var g1 = [], g2 = [];
      for (var i = 0; i < a; i++) { g1.push(mao(b, i % 2 ? '#f97316' : '#8b5cf6', i * b + 1)); g2.push(frutas(b, f)); }
      visMaos = '<div class="ct-linha">' + g1.join('<b class="ct-op">+</b>') + '</div>';
      visFrutas = '<div class="ct-linha">' + g2.join('<b class="ct-op">+</b>') + '</div>';
    } else {
      b = 2; ans = rnd(1, 5); a = ans * b; simb = '÷';
      fala1 = 'Reparta ' + a + ' entre 2 amigos. Quanto cada um ganha?';
      visMaos = '<div class="ct-linha">' + maos(a, '#d97706', 1) + '</div><div class="ct-linha ct-amigos">🧒 ❓ &nbsp; 👧 ❓</div>';
      visFrutas = '<div class="ct-linha">' + frutas(a, f) + '</div><div class="ct-linha ct-amigos">🧒 ❓ &nbsp; 👧 ❓</div>';
    }
    var opts = [ans];
    while (opts.length < 4) {
      var v = ans + rnd(-3, 3);
      if (v >= (st.op === 'subtracao' ? 0 : 1) && v <= 12 && opts.indexOf(v) < 0) opts.push(v);
    }
    opts.sort(function () { return Math.random() - 0.5; });
    st.conta = { a: a, b: b, ans: ans, simb: simb, fala: fala1, visMaos: visMaos, visFrutas: visFrutas, opts: opts };
    st.travado = false;
  }

  // ---------------------------------------------------------------------------
  // Tela
  // ---------------------------------------------------------------------------
  function montar(body) {
    body.innerHTML =
      '<div class="ct" id="ct-raiz">' +
        '<div class="ct-topo">' +
          '<div class="ct-ops">' + OPS.map(function (o) {
            return '<button type="button" class="ct-opbtn" data-op="' + o.id + '" style="--c:' + o.cor + '"><span>' + o.e + '</span><small>' + o.n + '</small></button>';
          }).join('') + '</div>' +
          '<div class="ct-placar" title="Acertos">⭐ <b id="ct-acertos">0</b></div>' +
        '</div>' +
        '<div class="ct-meio">' +
          '<div class="ct-palco">' +
            '<div class="ct-conta" id="ct-conta"></div>' +
            '<div class="ct-visual" id="ct-visual"></div>' +
            '<div class="ct-modo">' +
              '<button type="button" class="ct-modobtn" data-v="maos">🖐️</button>' +
              '<button type="button" class="ct-modobtn" data-v="frutas">🍎</button>' +
            '</div>' +
          '</div>' +
          '<div class="ct-lado">' +
            '<div class="ct-cam" id="ct-cam" hidden>' +
              '<div class="ct-video"><video id="ct-video" autoplay playsinline muted></video><canvas id="ct-canvas" width="320" height="240"></canvas></div>' +
              '<div class="ct-cam-info"><div class="ct-cam-titulo">Nobi vê</div><div class="ct-cam-num" id="ct-cam-num">?</div>' +
                '<div class="ct-cam-status" id="ct-cam-status">Ligando a câmera...</div></div>' +
            '</div>' +
            '<div class="ct-respostas" id="ct-respostas"></div>' +
            '<div class="ct-acoes">' +
              '<button type="button" class="ct-acao" id="ct-ouvir">🔊 <span>Ouvir</span></button>' +
              '<button type="button" class="ct-acao ct-acao-cam" id="ct-btn-cam">📸 <span>Responder com a mão</span></button>' +
              '<button type="button" class="ct-acao" id="ct-nova">🔄 <span>Outra</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    body.querySelectorAll('.ct-opbtn').forEach(function (b) {
      b.onclick = function () {
        st.op = b.getAttribute('data-op'); tom(600, 70);
        novaConta(); desenharConta(true);
      };
    });
    body.querySelectorAll('.ct-modobtn').forEach(function (b) {
      b.onclick = function () { st.visual = b.getAttribute('data-v'); tom(587, 60); desenharConta(false); };
    });
    el('ct-ouvir').onclick = function () { fala(st.conta.fala); };
    el('ct-nova').onclick = function () { tom(523, 60); novaConta(); desenharConta(true); };
    el('ct-btn-cam').onclick = alternarCamera;
  }

  function desenharConta(falar) {
    var c = st.conta;
    if (!c || !el('ct-raiz')) return;
    el('ct-conta').innerHTML = c.a + ' ' + c.simb + ' ' + c.b + ' = <span class="ct-q" id="ct-q">?</span>';
    el('ct-visual').innerHTML = st.visual === 'maos' ? c.visMaos : c.visFrutas;
    el('ct-raiz').classList.toggle('ct-grande', !!c.grande);
    el('ct-btn-cam').hidden = !!c.grande; // dedinhos só vão até 10
    el('ct-respostas').innerHTML = c.opts.map(function (o) {
      return '<button type="button" class="ct-resp" data-v="' + o + '">' + rotulo(o) + '</button>';
    }).join('');
    el('ct-respostas').querySelectorAll('.ct-resp').forEach(function (b) {
      b.onclick = function () { var v = b.getAttribute('data-v'); responder(isNaN(+v) ? v : +v, b, false); };
    });
    document.querySelectorAll('#ct-raiz .ct-opbtn').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-op') === st.op); });
    document.querySelectorAll('#ct-raiz .ct-modobtn').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === st.visual); });
    el('ct-acertos').textContent = st.acertos;
    if (falar) fala(c.fala + (st.camera ? ' Mostre a resposta com os dedinhos!' : ''));
  }

  function responder(v, btn, pelaCamera) {
    var c = st.conta;
    if (!c || st.travado) return;
    if (!btn) btn = document.querySelector('#ct-respostas .ct-resp[data-v="' + v + '"]');
    if (v === c.ans) {
      st.travado = true;
      st.acertos++;
      if (btn) btn.classList.add('certo');
      var q = el('ct-q'); if (q) { q.innerHTML = rotulo(v); q.classList.add('certo'); }
      el('ct-acertos').textContent = st.acertos;
      try { global.playCelebrationFanfare(); } catch (e) {}
      var resto = /^(\d+)r(\d+)$/.exec(v);
      fala((pelaCamera ? 'Isso! Você mostrou ' + v + ' dedinhos! ' : 'Isso! ') + c.a + ' ' + FALADO[c.simb] + ' ' + c.b + ' é ' + (resto ? resto[1] + ', e sobram ' + resto[2] : v) + '!');
      fetch('/api/fichas/bonificar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 2, motivo: 'matematica_stark' }) }).catch(function () {});
      setTimeout(function () { if (el('ct-raiz')) { novaConta(); desenharConta(true); } }, 2300);
    } else {
      tom(320, 140);
      if (btn) { btn.classList.remove('errado'); void btn.offsetWidth; btn.classList.add('errado'); }
      if (!pelaCamera) fala(c.grande ? 'Quase! Tente outra vez!' : 'Quase! Conte de novo nos dedinhos da tela!');
    }
  }

  // ---------------------------------------------------------------------------
  // Câmera
  // ---------------------------------------------------------------------------
  function alternarCamera() {
    st.camera ? desligarCamera() : ligarCamera();
  }

  function ligarCamera() {
    if (!global.LumiLeitorDedos) return;
    st.camera = true;
    el('ct-cam').hidden = false;
    var b = el('ct-btn-cam');
    b.classList.add('on'); b.querySelector('span').textContent = 'Fechar câmera';
    fala('Mostre a resposta com os dedinhos para a câmera!');
    global.LumiLeitorDedos.iniciar({
      video: el('ct-video'), canvas: el('ct-canvas'),
      aoLer: function (n) {
        var num = el('ct-cam-num');
        if (num) num.textContent = n >= 0 ? n : '?';
      },
      aoConfirmar: function (n) {
        var c = st.conta;
        if (!c || st.travado) return;
        if (n === c.ans) { responder(n, null, true); return; }
        // errado: avisa com calma (no máximo a cada 4 s)
        if (n > 0 && Date.now() - st.ultimoAvisoErrado > 4000) {
          st.ultimoAvisoErrado = Date.now();
          fala('Você mostrou ' + n + '. Conte de novo!');
        }
      },
      aoStatus: function (t, tipo) {
        var s = el('ct-cam-status');
        if (!s) return;
        s.textContent = t;
        s.className = 'ct-cam-status ' + (tipo || '');
        if (tipo === 'erro') {
          setTimeout(function () { if (st.camera && s.className.indexOf('erro') >= 0) desligarCamera(true); }, 6000);
        }
      }
    });
  }

  function desligarCamera(manterAviso) {
    st.camera = false;
    if (global.LumiLeitorDedos) global.LumiLeitorDedos.parar();
    var cam = el('ct-cam'); if (cam && !manterAviso) cam.hidden = true;
    if (cam && manterAviso) setTimeout(function () { if (!st.camera) cam.hidden = true; }, 100);
    var b = el('ct-btn-cam');
    if (b) { b.classList.remove('on'); b.querySelector('span').textContent = 'Responder com a mão'; }
  }

  // ---------------------------------------------------------------------------
  function abrir() {
    global.pushModalScreen('🧮 Continhas', function (body) {
      tom(523, 100);
      st.acertos = 0; st.camera = false;
      montar(body);
      novaConta();
      desenharConta(false);
      fala('Vamos fazer continhas, ' + nome() + '! ' + st.conta.fala);
    }, true, function () { desligarCamera(); });
  }

  global.openMathMasterGame = abrir;
  global.encerrarCameraMatematica = function () { desligarCamera(); };
  global.LumiContinhas = { abrir: abrir, _estado: st, _mao: mao };
})(window);

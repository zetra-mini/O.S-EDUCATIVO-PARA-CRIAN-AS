/**
 * LEITOR DE DEDOS (câmera) — reutilizável por qualquer jogo.
 *
 *   LumiLeitorDedos.iniciar({
 *     video, canvas,                 // <video> e <canvas> por cima dele (o desenho da mão aparece no canvas)
 *     aoLer(n),                      // a cada leitura: n dedos (-1 = nenhuma mão)
 *     aoConfirmar(n),                // quando a mão fica parada mostrando o mesmo número (~0,7 s)
 *     aoStatus(texto, tipo)          // 'carregando' | 'pronto' | 'sem_mao' | 'erro'
 *   })
 *   LumiLeitorDedos.parar()
 *
 * Usa o Google MediaPipe Hands que vem dentro do app (static/vendor/mediapipe). As duas maos contam
 * (até 10 dedos). Conta os dedos com contarDedosRobusto() do HUD (mesma regra do jogo Mãos & Contar).
 * Lê ~9 vezes por segundo (economiza bateria) e para tudo ao sair da tela.
 */
(function (global) {
  'use strict';

  var LOCAIS = {
    'hands.binarypb': 1, 'hand_landmark_lite.tflite': 1, 'hands_solution_packed_assets.data': 1,
    'hands_solution_packed_assets_loader.js': 1, 'hands_solution_simd_wasm_bin.js': 1, 'hands_solution_simd_wasm_bin.wasm': 1
  };
  var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/';
  // Ligações dos pontos da mão (para desenhar o "esqueleto")
  var OSSOS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  var PONTAS = [4, 8, 12, 16, 20];
  var CORES_MAO = ['#38bdf8', '#f97316'];

  var estado = null;
  var hands = null;           // instância única (carregar o modelo é caro: reaproveita)
  var carregandoHands = null;

  function carregarScript(src) {
    return new Promise(function (ok) {
      if (document.querySelector('script[data-src="' + src + '"]')) { ok(true); return; }
      var s = document.createElement('script');
      s.src = src; s.async = true; s.setAttribute('data-src', src);
      s.onload = function () { ok(true); };
      s.onerror = function () { s.remove(); ok(false); };
      document.head.appendChild(s);
    });
  }

  function obterHands() {
    if (hands) return Promise.resolve(hands);
    if (carregandoHands) return carregandoHands;
    carregandoHands = (typeof global.Hands !== 'undefined' ? Promise.resolve(true) : carregarScript('/static/vendor/mediapipe/hands.js'))
      .then(function (ok) { return ok || carregarScript(CDN + 'hands.js'); })
      .then(function (ok) {
        if (!ok || typeof global.Hands === 'undefined') throw new Error('MediaPipe indisponível');
        var h = new global.Hands({
          // Arquivos que vêm no app saem daqui; os que faltam (celular sem SIMD) vêm da internet
          locateFile: function (f) { return LOCAIS[f] ? '/static/vendor/mediapipe/' + f : CDN + f; }
        });
        h.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.6, minTrackingConfidence: 0.5 });
        h.onResults(function (r) { if (estado) aoResultado(r); });
        hands = h;
        return h;
      })
      .catch(function (e) { carregandoHands = null; throw e; });
    return carregandoHands;
  }

  function desenhar(ctx, maos, w, h) {
    ctx.clearRect(0, 0, w, h);
    maos.forEach(function (lm, i) {
      var cor = CORES_MAO[i % 2];
      ctx.lineWidth = Math.max(3, w / 90);
      ctx.strokeStyle = cor;
      ctx.lineCap = 'round';
      OSSOS.forEach(function (o) {
        ctx.beginPath();
        ctx.moveTo(lm[o[0]][0], lm[o[0]][1]);
        ctx.lineTo(lm[o[1]][0], lm[o[1]][1]);
        ctx.stroke();
      });
      lm.forEach(function (p, k) {
        ctx.beginPath();
        ctx.fillStyle = PONTAS.indexOf(k) >= 0 ? '#fde047' : '#ffffff';
        ctx.arc(p[0], p[1], PONTAS.indexOf(k) >= 0 ? Math.max(5, w / 50) : Math.max(3, w / 90), 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function aoResultado(r) {
    var e = estado;
    e.ultimoResultado = Date.now();
    e.leituras = (e.leituras || 0) + 1;
    var canvas = e.canvas;
    var w = canvas ? canvas.width : 320, h = canvas ? canvas.height : 240;
    var maos = (r.multiHandLandmarks || []).map(function (raw) {
      return raw.map(function (p) { return [p.x * w, p.y * h, (p.z || 0) * w]; });
    });
    if (canvas) desenhar(canvas.getContext('2d'), maos, w, h);

    var total = -1;
    if (maos.length && typeof global.contarDedosRobusto === 'function') {
      total = 0;
      maos.forEach(function (lm) { total += global.contarDedosRobusto(lm).total; });
    }
    if (e.aoLer) e.aoLer(total);
    if (total < 0) {
      e.candidato = -1;
      if (e.aoStatus) e.aoStatus('Mostre a mãozinha para a câmera', 'sem_mao');
      return;
    }
    if (e.aoStatus && e.ultimoTipo !== 'pronto') e.aoStatus('Lumi está vendo sua mão!', 'pronto');
    // Confirma quando o mesmo número fica parado ~0,7 s
    var agora = Date.now();
    if (total !== e.candidato) { e.candidato = total; e.desde = agora; return; }
    if (agora - e.desde >= 700 && total !== e.confirmado) {
      e.confirmado = total;
      if (e.aoConfirmar) e.aoConfirmar(total);
    }
  }

  function laço() {
    var e = estado;
    if (!e) return;
    if (document.hidden) {
      parar();
      return;
    }
    var v = e.video;
    var agora = performance.now();
    if (!e.simulando && !e.ocupado && v && v.readyState >= 2 && agora - e.ultimoEnvio >= 110) {
      e.ocupado = true;
      e.ultimoEnvio = agora;
      hands.send({ image: v }).catch(function () {}).then(function () { if (estado === e) e.ocupado = false; });
    }
    // Carregou mas nunca respondeu: avisa (aparelho fraco / modelo não baixou)
    var limiteMs = (navigator.onLine === false) ? 6000 : 15000;
    if (!e.avisouLento && e.ultimoResultado === 0 && Date.now() - e.inicio > limiteMs) {
      e.avisouLento = true;
      if (e.aoStatus) e.aoStatus('Não consegui ler os dedinhos neste aparelho. Toque nos números!', 'erro');
    }
    e.timer = setTimeout(laço, 110);
  }

  function aoMudarVisibilidade() {
    if (document.hidden && estado) parar();
  }

  function iniciar(op) {
    parar();
    var e = estado = {
      video: op.video, canvas: op.canvas, aoLer: op.aoLer, aoConfirmar: op.aoConfirmar, aoStatus: op.aoStatus,
      candidato: -1, confirmado: -1, desde: 0, ocupado: false, ultimoEnvio: 0, ultimoResultado: 0,
      inicio: Date.now(), timer: 0, stream: null, avisouLento: false, ultimoTipo: ''
    };
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    var st = e.aoStatus;
    e.aoStatus = function (t, tipo) { e.ultimoTipo = tipo; if (st) st(t, tipo); };
    e.aoStatus('Ligando a câmera...', 'carregando');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      e.aoStatus('Este aparelho não deixa usar a câmera aqui. Toque nos números!', 'erro');
      return Promise.resolve(false);
    }
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false })
      .then(function (stream) {
        if (estado !== e) { stream.getTracks().forEach(function (t) { t.stop(); }); return false; }
        e.stream = stream;
        e.video.srcObject = stream;
        try { e.video.play(); } catch (x) {}
        e.aoStatus('Preparando os olhos do Lumi...', 'carregando');
        return obterHands().then(function () {
          if (estado !== e) return false;
          e.inicio = Date.now();
          e.timer = setTimeout(laço, 110);
          e.aoStatus('Mostre a mãozinha para a câmera', 'sem_mao');
          return true;
        });
      })
      .catch(function (err) {
        if (estado !== e) return false;
        var semPermissao = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
        e.aoStatus(semPermissao ? 'Sem permissão para a câmera. Peça para o papai ou a mamãe liberar!'
          : 'Não consegui ligar a câmera. Toque nos números!', 'erro');
        return false;
      });
  }

  function parar() {
    var e = estado;
    estado = null;
    document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    if (!e) return;
    if (e.timer) clearTimeout(e.timer);
    if (e.stream) { try { e.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (x) {} }
    try { if (e.video) e.video.srcObject = null; } catch (x) {}
    if (e.canvas) { try { e.canvas.getContext('2d').clearRect(0, 0, e.canvas.width, e.canvas.height); } catch (x) {} }
  }

  global.LumiLeitorDedos = {
    iniciar: iniciar, parar: parar, ativo: function () { return !!estado; },
    // diagnóstico: quantas leituras o motor já devolveu
    _simular: function (r) { if (estado) { estado.simulando = true; aoResultado(r); } }, // testes: resultado falso (pausa a câmera real)
    diagnostico: function () { return estado ? { leituras: estado.leituras || 0, ultimo: estado.ultimoResultado } : null; }
  };
})(window);

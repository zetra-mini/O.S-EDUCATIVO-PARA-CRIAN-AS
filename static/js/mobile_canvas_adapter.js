/**
 * Adaptador Mobile de Canvas, Toque (Feedback Háptico) e Eventos Nativos AndroidOS.
 */
(function (global) {
  'use strict';

  function mapCanvasTouch(canvas, ev) {
    if (!canvas || !ev) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const pt = (ev.touches && ev.touches[0])
      || (ev.changedTouches && ev.changedTouches[0])
      || ev;
    const scaleX = rect.width ? (canvas.width / rect.width) : 1;
    const scaleY = rect.height ? (canvas.height / rect.height) : 1;
    return {
      x: (pt.clientX - rect.left) * scaleX,
      y: (pt.clientY - rect.top) * scaleY
    };
  }

  function ajustarCanvasResponsivo(canvas) {
    if (!canvas) return;
    canvas.style.touchAction = 'none';
    const parent = canvas.parentElement;
    if (!parent) return;
    const availW = Math.max(240, parent.clientWidth - 8);
    if (canvas.dataset.hidpi === 'true') {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const targetW = Math.round(availW * dpr);
      const ratio = canvas.height && canvas.width ? (canvas.height / canvas.width) : 0.75;
      if (Math.abs(canvas.width - targetW) > 4) {
        canvas.width = targetW;
        canvas.height = Math.round(targetW * ratio);
      }
    }
    canvas.style.maxWidth = '100%';
    canvas.style.height = 'auto';
  }

  function iniciarObservadorCanvas() {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        ajustarCanvasResponsivo(entry.target);
      });
    });

    const observarTodos = function () {
      document.querySelectorAll('.modal-body canvas, .game-stage canvas').forEach(function (cv) {
        if (!cv.dataset.mobileObserved) {
          cv.dataset.mobileObserved = '1';
          ajustarCanvasResponsivo(cv);
          ro.observe(cv);
        }
      });
    };

    observarTodos();
    const mo = new MutationObserver(observarTodos);
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  function configurarFeedbackTatil() {
    document.addEventListener('pointerdown', function (ev) {
      const target = ev.target && ev.target.closest
        ? ev.target.closest('button, .big-btn, .game-menu-card, .pou-bottom-btn, .toy-card')
        : null;
      if (target && global.AndroidOS && typeof global.AndroidOS.vibrar === 'function') {
        try {
          global.AndroidOS.vibrar(30);
        } catch (e) {}
      }
    }, { passive: true });
  }

  function configurarShakeLudico() {
    if (typeof global.onAndroidShake !== 'function') {
      global.onAndroidShake = function () {
        if (typeof global.mostrarFalaPou === 'function') {
          global.mostrarFalaPou('🤖 Cócegas! Você chacoalhou o Jarvis!');
        }
        if (typeof global.playTone === 'function') {
          global.playTone(660, 90);
        }
      };
    }
  }

  global.mapCanvasTouch = mapCanvasTouch;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      iniciarObservadorCanvas();
      configurarFeedbackTatil();
      configurarShakeLudico();
    });
  } else {
    iniciarObservadorCanvas();
    configurarFeedbackTatil();
    configurarShakeLudico();
  }
})(window);

/**
 * Roteador Modular de Jogos no padrão uber/RIBs (Router / Interactor / Builder).
 * Garante isolamento completo entre mini-jogos: limpa timers, listeners e áudio ao desmontar.
 */
(function (global) {
  'use strict';

  const registry = new Map();
  let currentId = null;
  let currentInstance = null;
  const trackedTimers = new Set();
  const trackedIntervals = new Set();
  const trackedListeners = [];

  function createScopedContext(gameId) {
    return {
      id: gameId,
      setTimeout: function (fn, ms) {
        const id = global.setTimeout(function () {
          trackedTimers.delete(id);
          fn();
        }, ms);
        trackedTimers.add(id);
        return id;
      },
      setInterval: function (fn, ms) {
        const id = global.setInterval(fn, ms);
        trackedIntervals.add(id);
        return id;
      },
      on: function (el, eventName, handler, options) {
        if (!el || !el.addEventListener) return;
        el.addEventListener(eventName, handler, options);
        trackedListeners.push({ el: el, eventName: eventName, handler: handler, options: options });
      }
    };
  }

  function cleanupTrackedResources() {
    trackedTimers.forEach(function (id) {
      try { global.clearTimeout(id); } catch (e) {}
    });
    trackedTimers.clear();

    trackedIntervals.forEach(function (id) {
      try { global.clearInterval(id); } catch (e) {}
    });
    trackedIntervals.clear();

    while (trackedListeners.length > 0) {
      const item = trackedListeners.pop();
      try {
        item.el.removeEventListener(item.eventName, item.handler, item.options);
      } catch (e) {}
    }

    try {
      if (typeof global.pararTodosAudiosESpeech === 'function') {
        global.pararTodosAudiosESpeech();
      } else if (global.AndroidOS && typeof global.AndroidOS.pararFala === 'function') {
        global.AndroidOS.pararFala();
      }
    } catch (e) {}
  }

  function register(gameId, builderFn) {
    if (!gameId || typeof builderFn !== 'function') return;
    registry.set(gameId, builderFn);
  }

  function unmountCurrent() {
    if (currentInstance && typeof currentInstance.unmount === 'function') {
      try {
        currentInstance.unmount();
      } catch (e) {}
    }
    cleanupTrackedResources();
    currentInstance = null;
    currentId = null;
  }

  function mount(gameId, container, params) {
    unmountCurrent();
    const builder = registry.get(gameId);
    if (!builder) return null;
    const ctx = createScopedContext(gameId);
    currentId = gameId;
    currentInstance = builder(container, ctx, params || {}) || {};
    if (typeof currentInstance.mount === 'function') {
      currentInstance.mount();
    }
    return currentInstance;
  }

  global.GameRouterRIBs = {
    register: register,
    mount: mount,
    unmountCurrent: unmountCurrent,
    getActiveGameId: function () { return currentId; },
    getRegisteredGames: function () { return Array.from(registry.keys()); }
  };
})(window);

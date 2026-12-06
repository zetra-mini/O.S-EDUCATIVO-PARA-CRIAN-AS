/* TELA INICIAL MOBILE — GRID 2x2 GIGANTE */
(function (global) {
  'use strict';
  const R = global.MobileRouter;
  if (!R) return;

  R.register('home', (stage) => {
    stage.innerHTML = `
      <div class="km-home-grid">
        <button type="button" class="km-world-card km-card-sun" data-open="animais">
          <span class="km-world-icon" aria-hidden="true">🦁</span>
          <span class="km-world-label">Animais</span>
        </button>

        <button type="button" class="km-world-card km-card-mint" data-open="dinossauros">
          <span class="km-world-icon" aria-hidden="true">🦖</span>
          <span class="km-world-label">Dinossauros</span>
        </button>

        <button type="button" class="km-world-card km-card-berry" data-open="desenhos">
          <span class="km-world-icon" aria-hidden="true">📺</span>
          <span class="km-world-label">Desenhos</span>
        </button>

        <button type="button" class="km-world-card km-card-sky" data-open="falar">
          <span class="km-world-icon" aria-hidden="true">🎤</span>
          <span class="km-world-label">Falar</span>
        </button>
      </div>
    `;

    stage.querySelectorAll('[data-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        R.vibrate(25);
        R.open(btn.getAttribute('data-open'));
      });
    });

    return () => {};
  });
})(window);

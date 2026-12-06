/* MÓDULO 3 — DESENHOS (YouTube Kids & Netflix via window.AndroidOS) */
(function (global) {
  'use strict';
  const R = global.MobileRouter;
  if (!R) return;

  R.register('desenhos', (stage) => {
    stage.innerHTML = `
      <div style="flex:1; display:flex; flex-direction:column; justify-content:center; gap:16px;">
        <button type="button" id="km-btn-yt" class="km-big-btn km-card-berry" style="min-height:140px; font-size:1.6rem;">
          <span style="font-size:3rem;" aria-hidden="true">📺</span>
          <span>YouTube Kids</span>
        </button>

        <button type="button" id="km-btn-nf" class="km-big-btn km-card-sky" style="min-height:140px; font-size:1.6rem;">
          <span style="font-size:3rem;" aria-hidden="true">🎬</span>
          <span>Netflix</span>
        </button>
      </div>
    `;

    const launch = (appId, label, fallbackUrl) => {
      R.vibrate(35);
      R.speak(`Abrindo ${label}!`);
      if (global.AndroidOS && typeof global.AndroidOS.abrirApp === 'function') {
        try {
          if (global.AndroidOS.abrirApp(appId)) return;
        } catch (_) {}
      }
      try {
        global.open(fallbackUrl, '_blank');
      } catch (_) {
        global.location.href = fallbackUrl;
      }
    };

    stage.querySelector('#km-btn-yt').addEventListener('click', () => {
      launch('youtube_kids', 'YouTube Kids', 'https://www.youtubekids.com');
    });

    stage.querySelector('#km-btn-nf').addEventListener('click', () => {
      launch('netflix', 'Netflix', 'https://www.netflix.com/Kids');
    });

    return () => {};
  });
})(window);

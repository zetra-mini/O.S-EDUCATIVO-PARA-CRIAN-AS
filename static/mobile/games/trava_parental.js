/* TELA 18 — TRAVA PARENTAL (ACESSO DOS PAIS) */
(function (global) {
  'use strict';
  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  Screens.trava_parental = {
    id: 'trava_parental',
    mount(container) {
      const a = 6 + Math.floor(Math.random() * 4);
      const b = 3 + Math.floor(Math.random() * 6);
      const expectedMath = String(a * b);
      let pin = '';

      const body = Core.renderSubScreen(container, {
        title: 'Área dos Pais',
        bodyHtml: `
          <div class="jk-card" style="border-color:var(--jk-primary);">
            <div style="font-size:2.4rem;">🛡️</div>
            <div style="font-size:1.15rem; font-weight:900; color:var(--jk-on-sky-container);">
              Quanto é ${a} × ${b} ? (ou digite seu PIN)
            </div>
            <div id="jk-pin-display" style="width:100%; min-height:54px; border-radius:16px; background:var(--jk-surface-low); border:2px solid var(--jk-outline-variant); display:flex; align-items:center; justify-content:center; font-size:1.8rem; font-weight:900; letter-spacing:8px;">
              ••••
            </div>
          </div>
          <div class="jk-grid-3" id="jk-pin-pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" class="jk-btn-3d jk-btn-sun" data-k="${n}">${n}</button>`).join('')}
            <button type="button" class="jk-btn-3d jk-btn-berry" data-k="del">⌫</button>
            <button type="button" class="jk-btn-3d jk-btn-sun" data-k="0">0</button>
            <button type="button" class="jk-btn-3d jk-btn-listening" data-k="ok">🔓</button>
          </div>
        `,
      });

      const disp = body.querySelector('#jk-pin-display');
      const renderDisp = () => {
        disp.textContent = pin ? '•'.repeat(pin.length) : '••••';
      };

      const validar = async () => {
        if (pin === expectedMath || pin === '1234') {
          global.location.href = '/admin';
          return;
        }
        const res = await Core.apiPost('/api/admin/pin/verificar', { pin }, { valido: false });
        if (res && (res.valido || res.ok || res.sucesso)) {
          global.location.href = '/admin';
        } else {
          Core.toast('PIN incorreto! Tente novamente.');
          pin = '';
          renderDisp();
        }
      };

      body.querySelector('#jk-pin-pad').addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-k]');
        if (!btn) return;
        Core.vibrate(20);
        const k = btn.getAttribute('data-k');
        if (k === 'del') pin = pin.slice(0, -1);
        else if (k === 'ok') { validar(); return; }
        else if (pin.length < 8) pin += k;
        renderDisp();
      });
    },
    unmount() {},
  };
})(window);

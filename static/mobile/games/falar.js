/* TELA 17 — FALAR COM O JARVIS */
(function (global) {
  'use strict';
  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  Screens.falar = {
    id: 'falar',
    _listening: false,
    mount(container) {
      const body = Core.renderSubScreen(container, {
        title: 'Falar com Jarvis',
        bodyHtml: `
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary);">
            <div style="font-size:4.2rem; line-height:1;">🤖</div>
            <div id="jk-talk-bubble" style="font-size:1.15rem; font-weight:800; color:var(--jk-on-sky-container);">
              Toque no microfone ou escolha um botão!
            </div>
          </div>
          <div style="display:flex; justify-content:center; padding:6px 0;">
            <button type="button" id="jk-talk-mic" class="jk-btn-3d jk-btn-primary" style="width:128px; height:128px; border-radius:9999px; font-size:3rem;">
              🎤
            </button>
          </div>
          <div class="jk-grid-3">
            <button type="button" class="jk-tile-btn" data-q="Me conte uma história curtinha e alegre!">
              <span class="jk-tile-icon">📖</span><span>História</span>
            </button>
            <button type="button" class="jk-tile-btn" data-q="Cante ou fale uma rima musical divertida!">
              <span class="jk-tile-icon">🎵</span><span>Música</span>
            </button>
            <button type="button" class="jk-tile-btn" data-q="Conte uma piada infantil bem engraçada!">
              <span class="jk-tile-icon">😄</span><span>Piada</span>
            </button>
          </div>
        `,
      });

      const bubble = body.querySelector('#jk-talk-bubble');
      const micBtn = body.querySelector('#jk-talk-mic');

      const perguntar = async (texto) => {
        if (!texto) return;
        bubble.textContent = 'Pensando... ✨';
        const res = await Core.apiPost('/api/ask', { pergunta: texto }, { resposta: 'Oi campeão! Vamos brincar juntos!' });
        const resp = res.resposta || res.response || 'Oi campeão! Estou aqui com você!';
        bubble.textContent = resp;
        Core.speak(resp);
      };

      micBtn.addEventListener('click', () => {
        Core.vibrate(35);
        this._listening = !this._listening;
        micBtn.textContent = this._listening ? '〰️' : '🎤';
        micBtn.classList.toggle('jk-btn-listening', this._listening);
        micBtn.classList.toggle('jk-btn-primary', !this._listening);
        if (this._listening && global.AndroidOS && typeof global.AndroidOS.ouvir === 'function') {
          bubble.textContent = 'Estou ouvindo... 👂';
          try { global.AndroidOS.ouvir(); } catch (_) {}
        } else if (this._listening) {
          bubble.textContent = 'Toque em História, Música ou Piada!';
        }
      });

      global.onAndroidVoiceResult = (texto) => {
        this._listening = false;
        micBtn.textContent = '🎤';
        micBtn.classList.remove('jk-btn-listening');
        micBtn.classList.add('jk-btn-primary');
        perguntar(texto);
      };

      body.querySelectorAll('[data-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Core.vibrate(25);
          perguntar(btn.getAttribute('data-q'));
        });
      });
    },
    unmount() {
      this._listening = false;
    },
  };
})(window);

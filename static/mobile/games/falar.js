/* TELA 17 — FALAR COM O JARVIS (COM ROBÔ PRESENTE E ANIMADO) */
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
          <div class="jk-card" style="background:var(--jk-sky-container); border-color:var(--jk-primary); gap:12px;">
            <div id="jk-talk-robot-stage" class="jk-stage-canvas" style="min-height:175px;">
              ${Core.robotSvg ? Core.robotSvg({ size: 155 }) : '🤖'}
            </div>
            <div id="jk-talk-bubble" style="font-size:1.12rem; font-weight:800; color:var(--jk-on-sky-container); line-height:1.35;">
              Toque no microfone ou escolha um botão!
            </div>
          </div>
          <div style="display:flex; justify-content:center; padding:4px 0;">
            <button type="button" id="jk-talk-mic" class="jk-btn-3d jk-btn-primary" style="width:116px; height:116px; border-radius:9999px; font-size:2.8rem;">
              🎤
            </button>
          </div>
          <div class="jk-grid-3">
            <button type="button" class="jk-tile-btn" style="min-height:92px;" data-q="Me conte uma história curtinha e alegre!">
              <span class="jk-tile-icon" style="font-size:2rem;">📖</span><span>História</span>
            </button>
            <button type="button" class="jk-tile-btn" style="min-height:92px;" data-q="Cante ou fale uma rima musical divertida!">
              <span class="jk-tile-icon" style="font-size:2rem;">🎵</span><span>Música</span>
            </button>
            <button type="button" class="jk-tile-btn" style="min-height:92px;" data-q="Conte uma piada infantil bem engraçada!">
              <span class="jk-tile-icon" style="font-size:2rem;">😄</span><span>Piada</span>
            </button>
          </div>
        `,
      });

      const stage = body.querySelector('#jk-talk-robot-stage');
      const bubble = body.querySelector('#jk-talk-bubble');
      const micBtn = body.querySelector('#jk-talk-mic');

      const updateRobotState = (opts) => {
        if (stage && Core.robotSvg) {
          stage.innerHTML = Core.robotSvg(Object.assign({ size: 155 }, opts || {}));
        }
      };

      const perguntar = async (texto) => {
        if (!texto) return;
        updateRobotState({ speaking: true });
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
        updateRobotState({ listening: this._listening });
        if (this._listening && global.AndroidOS && typeof global.AndroidOS.ouvir === 'function') {
          bubble.textContent = 'Estou ouvindo... 👂';
          try { global.AndroidOS.ouvir(); } catch (_) {}
        } else if (this._listening) {
          bubble.textContent = 'Toque em História, Música ou Piada!';
        } else {
          bubble.textContent = 'Toque no microfone ou escolha um botão!';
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

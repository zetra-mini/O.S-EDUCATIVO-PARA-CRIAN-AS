/* MÓDULO 4 — FALAR COM JARVIS */
(function (global) {
  'use strict';
  const R = global.MobileRouter;
  if (!R) return;

  R.register('falar', (stage) => {
    let listening = false;

    stage.innerHTML = `
      <div class="km-talk-stage">
        <div class="km-talk-card">
          <div id="km-talk-robot">${R.robotSvg(155, false)}</div>
          <div id="km-talk-msg" style="font-size:1.15rem; font-weight:900; color:#003B82;">
            Toque no microfone!
          </div>
        </div>

        <button type="button" id="km-talk-mic" class="km-mic-btn" aria-label="Microfone">
          🎤
        </button>
      </div>
    `;

    const robotEl = stage.querySelector('#km-talk-robot');
    const msgEl = stage.querySelector('#km-talk-msg');
    const micBtn = stage.querySelector('#km-talk-mic');

    const responder = async (pergunta) => {
      if (!pergunta) return;
      msgEl.textContent = 'Pensando... ✨';
      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pergunta }),
        });
        if (res.ok) {
          const data = await res.json();
          const resp = data.resposta || data.response || 'Oi campeão! Vamos brincar!';
          msgEl.textContent = resp;
          R.speak(resp);
          return;
        }
      } catch (_) {}
      const fallback = 'Oi campeão! Estou aqui para brincar com você!';
      msgEl.textContent = fallback;
      R.speak(fallback);
    };

    micBtn.addEventListener('click', () => {
      R.vibrate(35);
      listening = !listening;
      micBtn.classList.toggle('listening', listening);
      micBtn.textContent = listening ? '〰️' : '🎤';
      robotEl.innerHTML = R.robotSvg(155, listening);

      if (listening) {
        msgEl.textContent = 'Estou ouvindo... 👂';
        if (global.AndroidOS && typeof global.AndroidOS.ouvir === 'function') {
          try { global.AndroidOS.ouvir(); } catch (_) {}
        }
      } else {
        msgEl.textContent = 'Toque no microfone!';
      }
    });

    global.onAndroidVoiceResult = (texto) => {
      listening = false;
      micBtn.classList.remove('listening');
      micBtn.textContent = '🎤';
      robotEl.innerHTML = R.robotSvg(155, false);
      responder(texto);
    };

    return () => {
      listening = false;
      if (global.onAndroidVoiceResult) {
        global.onAndroidVoiceResult = null;
      }
    };
  });
})(window);

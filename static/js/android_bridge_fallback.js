/**
 * Fallback seguro para window.AndroidOS quando o JARVIS Kids OS roda no navegador desktop/PC.
 */
(function (global) {
  'use strict';

  if (global.AndroidOS) {
    return;
  }

  let pcBatteryLevel = 100;
  let pcBatteryCharging = true;

  if (global.navigator && typeof global.navigator.getBattery === 'function') {
    global.navigator.getBattery().then(function (bat) {
      pcBatteryLevel = Math.round((bat.level || 1) * 100);
      pcBatteryCharging = !!bat.charging;
      bat.addEventListener('levelchange', function () {
        pcBatteryLevel = Math.round((bat.level || 1) * 100);
      });
      bat.addEventListener('chargingchange', function () {
        pcBatteryCharging = !!bat.charging;
      });
    }).catch(function () {});
  }

  global.AndroidOS = {
    // Marca: este é o substituto do PC (sem brilho de tela nativo)
    ehNavegadorPc: true,
    falar: function (texto) {
      if (!texto || !('speechSynthesis' in global)) return false;
      try {
        global.speechSynthesis.cancel();
        const u = new global.SpeechSynthesisUtterance(String(texto));
        u.lang = 'pt-BR';
        u.rate = 0.92;
        u.pitch = 1.05;
        global.speechSynthesis.speak(u);
        return true;
      } catch (e) {
        return false;
      }
    },
    pararFala: function () {
      try {
        if ('speechSynthesis' in global) global.speechSynthesis.cancel();
      } catch (e) {}
    },
    ouvir: function () {
      const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!SR) {
        if (typeof global.onAndroidVoiceResult === 'function') {
          global.onAndroidVoiceResult('');
        }
        return;
      }
      try {
        const rec = new SR();
        rec.lang = 'pt-BR';
        rec.interimResults = false;
        rec.onresult = function (ev) {
          const t = (ev.results && ev.results[0] && ev.results[0][0]) ? ev.results[0][0].transcript : '';
          if (typeof global.onAndroidVoiceResult === 'function') global.onAndroidVoiceResult(t);
        };
        rec.onerror = function () {
          if (typeof global.onAndroidVoiceResult === 'function') global.onAndroidVoiceResult('');
        };
        rec.start();
      } catch (e) {
        if (typeof global.onAndroidVoiceResult === 'function') global.onAndroidVoiceResult('');
      }
    },
    pararOuvir: function () {},
    vibrar: function (ms) {
      try {
        if (global.navigator && typeof global.navigator.vibrate === 'function') {
          global.navigator.vibrate(Math.max(10, Math.min(500, Number(ms) || 30)));
        }
      } catch (e) {}
    },
    getNivelBateria: function () {
      return JSON.stringify({ nivel: pcBatteryLevel, carregando: pcBatteryCharging });
    },
    limitarVolumeSeguro: function () {},
    ajustarBrilho: function () {},
    solicitarPermissaoAudio: function () { return true; },
    solicitarPermissaoCamera: function () { return true; },
    abrirApp: function (appOuPacote) {
      const key = String(appOuPacote || '').toLowerCase();
      let url = '';
      if (key.indexOf('youtube') !== -1) url = 'https://www.youtubekids.com';
      else if (key.indexOf('netflix') !== -1) url = 'https://www.netflix.com/Kids';
      if (!url) return false;
      try {
        const win = global.open(url, '_blank', 'noopener');
        return !!win;
      } catch (e) {
        return false;
      }
    }
  };
})(window);

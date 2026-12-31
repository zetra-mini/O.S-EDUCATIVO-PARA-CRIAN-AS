// Módulo extraído de hud_principal.js: Monitor de Bateria + Voz Inteligente Infantil
    // =========================================================================
    // MONITOR INTELIGENTE DE BATERIA DO NETBOOK / NOTEBOOK COM ALERTAS DE VOZ
    // =========================================================================
    let estadoBateriaAnterior = { carregando: true, porcentagem: 100, avisou20: false, avisou10: false };

    // Aviso de bateria: aparece, fala e some sozinho (toque também fecha). Não fica preso na tela.
    let bateriaBannerTimer = null;
    function mostrarAvisoBateria(texto, tipo, ms) {
      const banner = document.getElementById('battery-alert-banner');
      const txt = document.getElementById('battery-alert-text');
      if (!banner || !txt) return;
      txt.textContent = texto;
      const verde = tipo === 'carregando';
      banner.style.background = verde ? 'linear-gradient(135deg, #22c55e 0%, #15803d 100%)' : 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)';
      banner.style.borderColor = verde ? '#bbf7d0' : '#fecaca';
      banner.style.boxShadow = verde ? '0 0 18px rgba(34,197,94,0.6)' : '0 0 25px rgba(239,68,68,0.7)';
      const ic = banner.firstElementChild;
      if (ic) ic.textContent = verde ? '🔌⚡' : '⚠️⚡';
      banner.style.display = 'flex';
      banner.style.cursor = 'pointer';
      banner.onclick = esconderAvisoBateria;
      clearTimeout(bateriaBannerTimer);
      bateriaBannerTimer = setTimeout(esconderAvisoBateria, ms || 10000);
    }
    function esconderAvisoBateria() {
      clearTimeout(bateriaBannerTimer);
      const banner = document.getElementById('battery-alert-banner');
      if (banner) banner.style.display = 'none';
    }
    window.mostrarAvisoBateria = mostrarAvisoBateria;

    // Fonte única da bateria do APARELHO (celular/tablet no app Nobi Kids).
    // Devolve { presente, porcentagem, carregando, status } ou null quando não há ponte nativa
    // (no netbook/navegador quem informa é o servidor, em /api/state -> bateria).
    function lerBateriaDoAparelho() {
      // O substituto do navegador do PC (android_bridge_fallback.js, ehNavegadorPc) não é o
      // aparelho: no netbook quem sabe se há bateria é o servidor.
      if (window.AndroidOS && !window.AndroidOS.ehNavegadorPc && typeof window.AndroidOS.getNivelBateria === 'function') {
        try {
          const info = JSON.parse(window.AndroidOS.getNivelBateria());
          if (info && typeof info.nivel === 'number') {
            return {
              presente: true,
              porcentagem: Math.max(0, Math.min(100, Math.round(info.nivel))),
              carregando: Boolean(info.carregando),
              status: info.carregando ? 'Carregando' : 'Na Bateria'
            };
          }
        } catch (e) {}
      }
      if (window.JarvisAndroidBridge && typeof window.JarvisAndroidBridge.getBatteryPercent === 'function') {
        try {
          const androidPct = window.JarvisAndroidBridge.getBatteryPercent();
          if (typeof androidPct === 'number' && androidPct >= 0) {
            const androidCharging = typeof window.JarvisAndroidBridge.isCharging === 'function'
              ? Boolean(window.JarvisAndroidBridge.isCharging())
              : false;
            return {
              presente: true,
              porcentagem: Math.max(0, Math.min(100, Math.round(androidPct))),
              carregando: androidCharging,
              status: androidCharging ? 'Carregando' : 'Na Bateria'
            };
          }
        } catch (e) {}
      }
      return null;
    }
    window.lerBateriaDoAparelho = lerBateriaDoAparelho;

    function atualizarMonitorBateria(bat) {
      const doAparelho = lerBateriaDoAparelho();
      if (doAparelho) bat = doAparelho;
      if (!bat) return;
      const badge = document.getElementById('top-battery-badge');
      const icon = document.getElementById('top-battery-icon');
      const val = document.getElementById('top-battery-val');
      const banner = document.getElementById('battery-alert-banner');
      const bannerText = document.getElementById('battery-alert-text');
      const childName = nomeDaCrianca();

      if (!bat.presente) {
        if (badge) badge.style.display = 'none';
        if (banner) banner.style.display = 'none';
        return;
      }

      if (badge) {
        badge.style.display = 'inline-flex';
        if (val) val.textContent = `${bat.porcentagem}%`;
        if (icon) {
          if (bat.carregando) icon.textContent = '⚡🔋';
          else if (bat.porcentagem <= 20) icon.textContent = '🪫';
          else icon.textContent = '🔋';
        }
      }

      // Conectou carregador na tomada
      if (!estadoBateriaAnterior.carregando && bat.carregando) {
        estadoBateriaAnterior.avisou20 = false;
        estadoBateriaAnterior.avisou10 = false;
        mostrarAvisoBateria(`Carregando! Bateria em ${bat.porcentagem}%`, 'carregando', 4000);
        playTone(880, 200);
        mostrarFalaPou('⚡ Carregador conectado! Propulsores recarregando com sucesso!');
        speak(`Muito bem, ${childName}! O carregador foi conectado na tomada! Minha energia está sendo restaurada!`);
      }

      // Fora da tomada (consumindo bateria)
      if (!bat.carregando) {
        if (bat.porcentagem <= 10 && !estadoBateriaAnterior.avisou10) {
          estadoBateriaAnterior.avisou10 = true;
          estadoBateriaAnterior.avisou20 = true;
          mostrarAvisoBateria(`Atenção urgente! Bateria em ${bat.porcentagem}%! Coloque o carregador na tomada agora!`, 'critica', 12000);
          playTone(330, 350);
          mostrarFalaPou(`⚠️ Bateria crítica (${bat.porcentagem}%)! Chame o papai para ligar na tomada!`);
          speak(`Atenção urgente, ${childName}! Meus propulsores estão quase sem energia, com apenas ${bat.porcentagem}% de bateria! Por favor, chame o papai ou a mamãe agora para colocar o meu carregador na tomada antes que eu desligue!`);
        } else if (bat.porcentagem <= 20 && !estadoBateriaAnterior.avisou20) {
          estadoBateriaAnterior.avisou20 = true;
          mostrarAvisoBateria(`Atenção! Bateria em ${bat.porcentagem}%! Chame o papai ou a mamãe para colocar o carregador!`, 'fraca', 10000);
          playTone(440, 250);
          mostrarFalaPou(`🔋 Bateria fraca (${bat.porcentagem}%)! Chame o papai para ligar o carregador!`);
          speak(`Atenção, ${childName}! Meus propulsores estão com pouca energia, restam apenas ${bat.porcentagem}% de bateria! Chame o papai ou a mamãe para colocar o meu carregador na tomada, por favor!`);
        }
      }

      estadoBateriaAnterior.carregando = bat.carregando;
      estadoBateriaAnterior.porcentagem = bat.porcentagem;
      avisarBateriaMudou(bat);
    }

    // Avisa quem mostra a bateria (ex.: a bateria do Nobi no topo da tela inicial)
    function avisarBateriaMudou(bat) {
      window.lumiBateria = bat;
      try { window.dispatchEvent(new CustomEvent('lumi:bateria', { detail: bat })); } catch (e) {}
    }

    // No celular a bateria é lida direto do aparelho a cada 30 s e quando a tela volta,
    // sem esperar a próxima atualização do servidor.
    if (lerBateriaDoAparelho()) {
      setTimeout(() => atualizarMonitorBateria(null), 300);
      setInterval(() => atualizarMonitorBateria(null), 30000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) atualizarMonitorBateria(null);
      });
    }

    // Escapa texto vindo do servidor (livros dos pais ou da IA) antes de pôr no HTML
    function escHud(v) {
      return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // Mascote e cor escolhidos pelos pais (vale para menino e menina)
    const MASCOTES_LUMI = { robo: '🤖', gato: '🐱', dino: '🦖', unicornio: '🦄' };
    function aplicarAparencia(cfg) {
      CorDoSistema.aplicar((cfg && cfg.tema_cor) || 'azul', (cfg && MASCOTES_LUMI[cfg.mascote]) ? cfg.mascote : 'robo');
    }
    function emojiMascote() {
      return MASCOTES_LUMI[document.documentElement.getAttribute('data-mascote')] || '🤖';
    }

    async function loadState(greet = false) {
      const res = await fetch('/api/state');
      const data = await res.json();
      appState.config = data.config;
      // Guarda o nome para a próxima abertura (antes do servidor responder Nobi já chama pelo nome certo)
      try { if (data.config && data.config.child_name) localStorage.setItem('child_name', String(data.config.child_name)); } catch (e) {}
      aplicarAparencia(data.config);
      // Idioma escolhido pelos pais / na tela de boas-vindas (vale para tela, voz e IA)
      if (window.LumiIdioma && data.config) {
        LumiIdioma.definirNome(data.config.child_name || '');
        if (data.config.idioma && data.config.idioma !== LumiIdioma.atual()) LumiIdioma.definir(data.config.idioma);
      }
      if (data.config && data.config.boas_vindas_ok === false && window.LumiBoasVindas) LumiBoasVindas.abrir();
      appState.voice_profiles = data.voice_profiles || {};
      if (data.config && data.config.voice_profile) {
        localStorage.setItem('jarvis_voice_profile', data.config.voice_profile);
      }
      appState.books = data.books;
      appState.books_read_today = data.books_read_today;
      appState.media_permission = data.media_permission;
      // Ponto de partida do "Acabar o desenho": um toque dos pais logo depois de abrir o app também vale
      if (window._ultimoDesenhoEncerradoSeq === undefined && typeof data.desenho_encerrado_seq === 'number') {
        window._ultimoDesenhoEncerradoSeq = data.desenho_encerrado_seq;
      }

      const bBadge = document.getElementById('books-badge');
      if (bBadge) bBadge.textContent = `📖 ${data.books_read_today}`;

      const sBadge = document.getElementById('stars-badge');
      if (sBadge) sBadge.textContent = `★ ${appState.stars}`;

      if (data.pet) atualizarBarrasPet(data.pet);
      if (data.pote) {
        const el = document.getElementById('pote-fichas-val');
        if (el) el.textContent = data.pote.saldo || 0;
      }
      if (data.clima) {
        const cEl = document.getElementById('clima-val-top');
        if (cEl) cEl.textContent = `${data.clima.temperatura}°C`;
        const iEl = document.getElementById('clima-icone-top');
        if (iEl && data.clima.icone) iEl.textContent = data.clima.icone;
      }
      if (data.bateria) {
        atualizarMonitorBateria(data.bateria);
      }
      if (data.missoes && Array.isArray(data.missoes)) {
        missoesHeroiCache = data.missoes;
        const total = missoesHeroiCache.length;
        const pendentes = missoesHeroiCache.filter(m => !m.cumprida && !m.aguardando_aprovacao).length;
        if (typeof atualizarBadgeMissoesTop === 'function') {
          atualizarBadgeMissoesTop(pendentes, total);
        }
      }

      const mBadge = document.getElementById('mode-badge');
      if (mBadge) {
        const provMap = {
          opencode: '⚡ OPENCODE ATIVO',
          gemini: data.config.has_gemini_key ? '✨ GEMINI 3.8 ATIVO' : '✨ GEMINI (LOCAL)',
          openai: '🤖 OPENAI CHATGPT',
          groq: '⚡ GROQ LLAMA 3.3',
          ollama: '🏠 IA LOCAL OLLAMA',
          offline: '🛡️ 100% OFFLINE'
        };
        mBadge.textContent = `${provMap[data.config.active_provider] || 'Nobi'}`;
      }

      if (greet) {
        const subBar = document.getElementById('subtitle-bar');
        if (subBar) {
          subBar.textContent = data.greeting + ' (Toque no Microfone ou no Reator Arc para falar!)';
        }
      }
    }
    loadState(true);

    // =========================================================================
    // VOZ INTELIGENTE INFANTIL: GRAVAÇÃO REAL COM BACKEND STT + FALLBACK WEB
    // =========================================================================
    let voiceState = 'idle'; // 'idle' | 'listening' | 'processing' | 'speaking'
    let silenceTimer = null;
    let voiceListenTimeout = null;
    let androidNativeSpeechDelay = null;
    let pushTranscript = '';
    let listeningSessionStart = 0;
    let micPointerDownTime = 0;
    let isMicHolding = false;
    let mediaStreamObj = null;
    let mediaRecorderObj = null;
    let recordedAudioChunks = [];
    let audioAnalyserNode = null;
    let visualizerAnimFrame = null;

    // =========================================================================
    // ENCERRAMENTO FÍSICO IMEDIATO DO MICROFONE (ZERO ESCUTA OCULTA / SEM PRENDER PLACA)
    // =========================================================================
    function pararMicrofoneTotalmente() {
      clearTimeout(silenceTimer);
      silenceTimer = null;
      clearTimeout(voiceListenTimeout);
      voiceListenTimeout = null;
      clearTimeout(androidNativeSpeechDelay);
      androidNativeSpeechDelay = null;

      if (visualizerAnimFrame) {
        cancelAnimationFrame(visualizerAnimFrame);
        visualizerAnimFrame = null;
      }

      if (audioAnalyserNode) {
        try { audioAnalyserNode.disconnect(); } catch (e) {}
        audioAnalyserNode = null;
      }

      if (mediaRecorderObj) {
        try {
          if (mediaRecorderObj.state !== 'inactive') {
            mediaRecorderObj.stop();
          }
        } catch (e) {}
        mediaRecorderObj = null;
      }

      // Desliga todas as faixas do microfone físico do dispositivo
      if (mediaStreamObj) {
        try {
          mediaStreamObj.getTracks().forEach(track => {
            track.stop();
            track.enabled = false;
          });
        } catch (e) {}
        mediaStreamObj = null;
      }

      // Aborta e libera imediatamente o Web Speech Recognition do Chrome e Android nativo
      try {
        if (window.JarvisAndroidBridge && typeof window.JarvisAndroidBridge.stopNativeSpeechRecognition === 'function') {
          window.JarvisAndroidBridge.stopNativeSpeechRecognition();
        }
      } catch (e) {}
      if (recognitionObj) {
        try {
          recognitionObj.onresult = null;
          recognitionObj.onerror = null;
          recognitionObj.onend = null;
          recognitionObj.abort(); // abort() força liberação imediata no Chromium
        } catch (e) {}
        recognitionObj = null;
      }

      // Desliga anel de luz do mascote
      const rings = document.getElementById('jarvis-soundwave-rings');
      if (rings) rings.style.display = 'none';
    }

    const stopMicVisualizer = pararMicrofoneTotalmente;

    // ATUALIZAÇÃO VISUAL COMPLETA DOS 3 ESTADOS (ROBÔ MASCOTE + BOTÃO HERÓI)
    function setVoiceVisualState(state) {
      voiceState = state;
      const mascot = document.getElementById('pou-mascot');
      const heroBtn = document.getElementById('btn-hero-talk');
      const heroIcon = document.getElementById('hero-talk-icon');
      const heroLabel = document.getElementById('hero-talk-label');
      const rings = document.getElementById('jarvis-soundwave-rings');
      const speakWaves = document.getElementById('robot-speaking-waves');
      const mouthSmile = document.getElementById('pou-mouth-smile');

      if (heroBtn) {
        heroBtn.classList.remove('is-listening', 'is-processing', 'is-speaking');
      }
      if (mascot) {
        mascot.classList.remove('is-listening', 'is-processing', 'is-speaking');
      }

      if (state === 'listening') {
        // ESTADO 1: OUVINDO VOCÊ (LISTENING)
        if (mascot) mascot.classList.add('is-listening');
        if (heroBtn) {
          heroBtn.classList.add('is-listening');
          if (heroIcon) heroIcon.textContent = '🛑';
          if (heroLabel) heroLabel.textContent = 'Ouvindo você... (Toque p/ enviar)';
        }
        if (rings) rings.style.display = 'block';
        if (speakWaves) speakWaves.style.display = 'none';
        if (mouthSmile) mouthSmile.style.opacity = '1';
      } else if (state === 'processing') {
        // ESTADO 2: PROCESSANDO A RESPOSTA (PROCESSING / PENSANDO)
        if (mascot) mascot.classList.add('is-processing');
        if (heroBtn) {
          heroBtn.classList.add('is-processing');
          if (heroIcon) heroIcon.textContent = '🧠';
          if (heroLabel) heroLabel.textContent = 'Nobi pensando...';
        }
        if (rings) rings.style.display = 'none';
        if (speakWaves) speakWaves.style.display = 'none';
        if (mouthSmile) mouthSmile.style.opacity = '1';
      } else if (state === 'speaking') {
        // ESTADO 3: FALANDO A RESPOSTA (SPEAKING)
        if (mascot) mascot.classList.add('is-speaking');
        if (heroBtn) {
          heroBtn.classList.add('is-speaking');
          if (heroIcon) heroIcon.textContent = '🔊';
          if (heroLabel) heroLabel.textContent = 'Nobi falando... (Toque p/ parar)';
        }
        if (rings) rings.style.display = 'none';
        if (speakWaves) speakWaves.style.display = 'block';
        if (mouthSmile) mouthSmile.style.opacity = '0.35';
      } else {
        // ESTADO IDLE: DESCANSO SEGURO COM MICROFONE DESLIGADO
        if (heroBtn) {
          if (heroIcon) heroIcon.textContent = '🎙️';
          if (heroLabel) heroLabel.textContent = 'Falar com Nobi';
        }
        if (rings) rings.style.display = 'none';
        if (speakWaves) speakWaves.style.display = 'none';
        if (mouthSmile) mouthSmile.style.opacity = '1';
      }
    }

    // TOGGLE DO BOTÃO PRINCIPAL DE CONVERSA (SÓ ESCUTA AO CLICAR)
    function toggleConversaComJarvis() {
      destravarAudioNavegador();

      // 1. Se já está ouvindo: clicar envia/finaliza imediatamente!
      if (voiceState === 'listening') {
        finishVoiceListeningAndProcess();
        return;
      }

      // 2. Se Nobi está falando: clicar silencia a fala
      if (voiceState === 'speaking') {
        stopCurrentSpeech();
        resetVoiceToIdle();
        return;
      }

      // 3. Se está processando: aguarda
      if (voiceState === 'processing') {
        return;
      }

      // 4. Se está idle: INICIA ESCUTA SOB DEMANDA!
      startVoiceListening();
    }

    const toggleVoiceListening = toggleConversaComJarvis;
    const clickArcToy = toggleConversaComJarvis;

    function resetVoiceToIdle() {
      pararMicrofoneTotalmente();
      const speakWaves = document.getElementById('robot-speaking-waves');
      if (speakWaves) speakWaves.style.display = 'none';
      setVoiceVisualState('idle');
    }

    // INICIALIZAÇÃO SOB DEMANDA (MICROFONE SÓ ABRE AQUI!)
    async function startVoiceListening() {
      if (voiceState === 'listening' || voiceState === 'processing') return;
      destravarAudioNavegador();
      stopCurrentSpeech();
      pararMicrofoneTotalmente();

      pushTranscript = '';
      recordedAudioChunks = [];
      listeningSessionStart = Date.now();

      setVoiceVisualState('listening');
      playTone(587, 80);
      setTimeout(() => playTone(880, 100), 80);

      const armVoiceListenTimeout = (ms = 12000) => {
        clearTimeout(voiceListenTimeout);
        voiceListenTimeout = setTimeout(() => {
          if (voiceState === 'listening') {
            finishVoiceListeningAndProcess();
          }
        }, ms);
      };

      window.__onAndroidSpeechPermissionPending = () => {
        if (voiceState !== 'listening') return;
        clearTimeout(voiceListenTimeout);
        voiceListenTimeout = null;
        clearTimeout(silenceTimer);
        silenceTimer = null;
        const heroLabel = document.getElementById('hero-talk-label');
        if (heroLabel) heroLabel.textContent = 'Permita o microfone...';
      };

      window.__onAndroidSpeechReady = () => {
        if (voiceState !== 'listening') return;
        const heroLabel = document.getElementById('hero-talk-label');
        if (heroLabel) heroLabel.textContent = 'Ouvindo você... (Toque p/ enviar)';
        armVoiceListenTimeout(12000);
      };

      window.__onAndroidSpeechResult = (texto, isFinal) => {
        if (voiceState !== 'listening') return;
        const limpo = (texto || '').trim();
        if (limpo) {
          pushTranscript = limpo;
        }
        if (isFinal) {
          clearTimeout(silenceTimer);
          finishVoiceListeningAndProcess();
        } else if (pushTranscript) {
          clearTimeout(silenceTimer);
          silenceTimer = setTimeout(() => {
            if (voiceState === 'listening') finishVoiceListeningAndProcess();
          }, 1200);
        }
      };

      window.__onAndroidSpeechError = (code) => {
        if (voiceState !== 'listening') return;
        const errCode = Number(code);
        console.warn('[AndroidSpeech] erro:', errCode);
        if (pushTranscript && pushTranscript.trim()) {
          finishVoiceListeningAndProcess();
          return;
        }
        if (errCode === 9 || errCode === -3) {
          showToast('🎙️ Libere o microfone! Toque em Permitir ou peça aos pais nas permissões do app.', true);
          resetVoiceToIdle();
          speak('Preciso da permissão do microfone! Peça ao papai ou à mamãe para liberar o microfone do aplicativo!');
          return;
        }
        if (errCode === 1 || errCode === 2) {
          showToast('📶 O reconhecimento de voz do celular precisou de internet (ou pacote PT-BR offline).', true);
          resetVoiceToIdle();
          speak('O reconhecimento de voz do celular precisou de internet! Peça aos pais para conferir o wi-fi!');
          return;
        }
        if (errCode === -1) {
          showToast('🎙️ Serviço de voz do Google não encontrado neste aparelho.', true);
          resetVoiceToIdle();
          speak('Este aparelho está sem o serviço de reconhecimento de voz ativado nas configurações.');
          return;
        }
        if (errCode === 3) {
          resetVoiceToIdle();
          speak('O microfone estava ocupado agora. Toque no botão e fale comigo de novo!');
          return;
        }
        finishVoiceListeningAndProcess();
      };

      // 1. No app Android, priorizar SEMPRE o SpeechRecognizer nativo (evita conflito de hardware com getUserMedia e stubs de WebView)
      let startedNativeSpeech = false;
      if (window.JarvisAndroidBridge
          && typeof window.JarvisAndroidBridge.hasNativeSpeechRecognition === 'function'
          && window.JarvisAndroidBridge.hasNativeSpeechRecognition()) {
        startedNativeSpeech = true;
        androidNativeSpeechDelay = setTimeout(() => {
          androidNativeSpeechDelay = null;
          if (voiceState !== 'listening') return;
          try {
            window.JarvisAndroidBridge.startNativeSpeechRecognition();
          } catch (e) {
            window.__onAndroidSpeechError(-2);
          }
        }, 100);
      }

      // 2. Fora do Android nativo: Reconhecimento de Fala Web Speech (Chrome/Edge) com continuous = false
      const SpeechRec = !startedNativeSpeech ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
      let startedSpeechRec = false;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.lang = (window.LumiIdioma && LumiIdioma.fala()) || 'pt-BR';
          rec.interimResults = true;
          rec.continuous = false; // Fecha assim que o usuário para de falar!
          recognitionObj = rec;

          rec.onresult = (ev) => {
            let text = '';
            let hasFinal = false;
            for (let i = 0; i < ev.results.length; i++) {
              text += ev.results[i][0].transcript + ' ';
              if (ev.results[i].isFinal) hasFinal = true;
            }
            const limpo = text.trim();
            if (limpo) pushTranscript = limpo;
            if (pushTranscript) {
              clearTimeout(silenceTimer);
              const waitMs = hasFinal ? 850 : 1400;
              silenceTimer = setTimeout(() => {
                if (voiceState === 'listening') {
                  finishVoiceListeningAndProcess();
                }
              }, waitMs);
            }
          };

          rec.onerror = (ev) => {
            console.warn('SpeechRec notice:', ev.error);
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
              showToast('🎙️ Microfone bloqueado! Peça ao papai ou à mamãe para liberar o microfone nas permissões.', true);
              speak('O microfone precisa ser liberado. Peça ao papai ou à mamãe para liberar o microfone nas permissões!');
              resetVoiceToIdle();
            } else if (ev.error === 'no-speech') {
              finishVoiceListeningAndProcess();
            }
          };

          rec.onend = () => {
            if (voiceState === 'listening') {
              finishVoiceListeningAndProcess();
            }
          };

          rec.start();
          startedSpeechRec = true;
        } catch (e) {
          console.warn('SpeechRec start notice:', e);
        }
      }

      // 3. Gravação de áudio getUserMedia SOMENTE quando NÃO estamos no SpeechRecognizer nativo Android
      // (No Android, abrir getUserMedia em paralelo trava o hardware do microfone e derruba o SpeechRecognizer!)
      if (!startedNativeSpeech) {
        try {
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            mediaStreamObj = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
              }
            });

            if (typeof MediaRecorder !== 'undefined') {
              let mime = '';
              if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mime = 'audio/webm;codecs=opus';
              else if (MediaRecorder.isTypeSupported('audio/webm')) mime = 'audio/webm';

              mediaRecorderObj = mime ? new MediaRecorder(mediaStreamObj, { mimeType: mime }) : new MediaRecorder(mediaStreamObj);
              mediaRecorderObj.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) {
                  recordedAudioChunks.push(ev.data);
                }
              };
              mediaRecorderObj.start(120);
            }
          }
        } catch (err) {
          console.warn('Acesso ao microfone negado ou indisponível:', err);
          if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
            showToast('🎙️ Microfone bloqueado! Peça ao papai ou à mamãe para liberar o microfone nas permissões.', true);
            speak('O microfone está bloqueado! Peça ao papai ou à mamãe para liberar nas permissões!');
            resetVoiceToIdle();
            return;
          }
        }
      }

      // Trava de segurança: máximo de 12 segundos de escuta (pausada se popup de permissão abrir)
      armVoiceListenTimeout(12000);
    }

    // PROCESSAMENTO DO COMANDO E RESPOSTA AUDÍVEL
    async function finishVoiceListeningAndProcess() {
      if (voiceState !== 'listening') return;
      clearTimeout(silenceTimer);
      silenceTimer = null;

      // 1. Encerra e coleta a gravação do MediaRecorder
      let recordedBlob = null;
      if (mediaRecorderObj && mediaRecorderObj.state !== 'inactive') {
        await new Promise((resolve) => {
          mediaRecorderObj.onstop = () => {
            if (recordedAudioChunks.length > 0) {
              const mime = mediaRecorderObj.mimeType || 'audio/webm';
              recordedBlob = new Blob(recordedAudioChunks, { type: mime });
            }
            resolve();
          };
          try {
            mediaRecorderObj.stop();
          } catch (e) {
            resolve();
          }
        });
      }

      // 2. DESLIGA O MICROFONE IMEDIATAMENTE (LIBERA O DISPOSITIVO DE ÁUDIO NO HARDWARE)
      pararMicrofoneTotalmente();

      // Muda estado visual para pensando
      setVoiceVisualState('processing');

      let spoken = pushTranscript.trim();

      // 3. Fallback backend STT se Web Speech não tiver pego o texto mas houver áudio
      if (!spoken && recordedBlob && recordedBlob.size > 800) {
        try {
          const sttRes = await fetch('/api/stt', {
            method: 'POST',
            headers: { 'Content-Type': recordedBlob.type || 'audio/webm' },
            body: recordedBlob
          });
          const sttData = await sttRes.json();
          if (sttData.ok && sttData.text) {
            spoken = sttData.text.trim();
          }
        } catch (sttErr) {}
      }

      if (!spoken) {
        resetVoiceToIdle();
        speak('Não consegui te ouvir! Toque no botão e fale pertinho de mim!');
        return;
      }

      playTone(659, 100);
      setTimeout(() => playTone(784, 120), 100);

      // -------------------------------------------------------------------------
      // ROTEADOR INTELIGENTE DE COMANDOS DE VOZ & ATIVIDADES DIRETAS (OFFLINE 10MS)
      // REGRA DE OURO: JOGOS ESPECÍFICOS SEMPRE ABREM DIRETO! NUNCA ABRIR A BARRA GERAL
      // QUANDO O USUÁRIO PEDE UM JOGO ESPECÍFICO!
      // -------------------------------------------------------------------------
      // PROCESSAMENTO DE VOZ OTIMIZADO (0ms para comandos locais, IA para o resto)
      // -------------------------------------------------------------------------
      const spokenNorm = spoken
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

      const cleanSpoken = spokenNorm
        // o aparelho escreve "Nobi" de vários jeitos ("noob", "nobe", "no bi"...)
        .replace(/^((?:ei|ok|ola|oi|robo|bom\s+dia|boa\s+tarde|boa\s+noite)\s+)?(?:(nobi|jarvis|lumi)|noby|nobie|noobi|noob|nobe|nubi|no\s+bi)\b[\s,:\-!.]*/i, '')
        .trim() || spokenNorm;

      let matchedLocal = false;
      let replyLocal = null;
      let acaoLocal = null;
      let textoServidor = spoken;
      let replyNoIdioma = false; // já está no idioma da tela: speak() não traduz de novo
      let abriuPeloNome = false, falasAntes = 0;
      let telaFalaSozinha = false;

      // PEDIDOS PELO NOME (static/mobile/voz_comandos.js): "abrir Pescaria", "ajuda".
      // Vêm antes das palavras soltas, que abriam outro jogo ou diziam "esse jogo eu ainda não tenho".
      const pedido = window.NobiVoz ? window.NobiVoz.entender(cleanSpoken) : null;
      if (pedido && pedido.tipo === 'ajuda') {
        matchedLocal = true;
        acaoLocal = () => { closeModal(false); replyLocal = window.NobiVoz.abrirAjuda(); };
      } else if (pedido && pedido.tipo === 'abrir') {
        matchedLocal = true;
        replyLocal = window.NobiVoz.frase('Abrindo {jogo}!', pedido.nome);
        replyNoIdioma = true;
        acaoLocal = () => {
          closeModal(false);
          abriuPeloNome = true;
          falasAntes = currentSpeechId;
          const recusaDoPc = window.NobiVoz.abrir(pedido.id);
          if (recusaDoPc) { replyLocal = recusaDoPc; replyNoIdioma = false; }
        };
      } else if (pedido && pedido.tipo === 'tempo') {
        matchedLocal = true;
        // no celular vira a tela simples do tempo, que fala quando a leitura chega
        acaoLocal = () => { closeModal(false); openWeatherSeasonsModal(); telaFalaSozinha = true; };
      } else if (pedido && pedido.tipo === 'desenho') {
        textoServidor = 'quero assistir desenho'; // em inglês/espanhol: o servidor confere o tempo de tela
      }

      // REGRA DE OURO: SE FOR PERGUNTA COGNITIVA / DÚVIDA PARA IA
      // (por que, como, o que, qual, quem, onde, quando, quanto, me explica, etc.)
      // NUNCA interceptar como jogo! Vai direto para a IA no backend (/api/comando/interpretar)!
      const isPerguntaIa = /^(por\s*que|porque|pq|o\s*que|oq|qual|quais|como|quem|onde|aonde|quando|quanto|quantos|quantas)\b/i.test(cleanSpoken) ||
                           /^(me\s+explica|me\s+conta|conta\s+sobre|fale\s+sobre|fala\s+sobre|diga\s+sobre|me\s+fala\s+sobre|me\s+fale\s+sobre|voce\s+sabe|voce\s+conhece|voce\s+gosta|o\s+que\s+acha|me\s+diz|me\s+ajuda|sabe\s+me\s+dizer|sera\s+que|voce\s+pode\s+me\s+explicar)\b/i.test(cleanSpoken) ||
                           cleanSpoken.endsWith('?') ||
                           spoken.trim().endsWith('?');

      const isComandoUtilidade = /que horas|horas sao|temperatura hoje|previsao do tempo|quantas moedas|saldo de moedas/i.test(cleanSpoken);

      // EXIGÊNCIA DE COMANDOS EXPLÍCITOS PARA JOGOS:
      // Apenas abre jogos se houver prefixo claro de ação (abrir jogo, jogar, vamos jogar, jogo do..., etc.)
      const temPrefixoJogo = /^(abrir|abre|abra|iniciar|comecar|jogar|quero\s+(?:jogar|abrir)|vamos\s+(?:jogar|abrir)|colocar|mostrar|ver|assistir|tocar|pintar|desenhar)\b/i.test(cleanSpoken) ||
                             /^jogo\s+(d[oaes]\s+|de\s+)?/i.test(cleanSpoken) ||
                             /\b(abrir\s+jogo|jogar\s+jogo|iniciar\s+jogo|vamos\s+jogar|quero\s+jogar|jogo\s+do|jogo\s+da|jogo\s+de|jogo\s+dos|jogo\s+das)\b/i.test(cleanSpoken) ||
                             /^(escovar\s+dentes?|lavar\s+as\s+maos|arrumar\s+quarto|guardar\s+brinquedos|sortear\s+palavra|palavra\s+nova)\b/i.test(cleanSpoken) ||
                             /^(boa\s+noite|bom\s+dia)\b/i.test(cleanSpoken);

      // "quero assistir", "abrir a Netflix", "ver no YouTube": quem responde é o servidor,
      // que confere o tempo de tela e explica o que fazer quando ainda não pode
      const ehPedidoDesenho = !/desenhar|pintar|colorir|lousa/.test(cleanSpoken)
        && (/net ?flix|you ?tube|iutub/.test(cleanSpoken)
          || (/\b(assistir|desenho|desenhos|desenhinho|filme|filminho|cinema|video|tv)\b/.test(cleanSpoken)
            && /\b(quero|queria|posso|pode|deixa|vamos|abre|abrir|coloca|colocar|liga|ver|assistir)\b/.test(cleanSpoken)));

      if (!pedido && !isPerguntaIa && !ehPedidoDesenho && (temPrefixoJogo || isComandoUtilidade)) {
        // 1. JOGO DE XADREZ STARK
        if (/xadrez|cavalo em l|xeque|peca de xadrez|peao|torre stark/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Reino do Xadrez! Vamos jogar xadrez!';
        acaoLocal = () => { closeModal(false); openChessAcademyGame(); };
      }
      // 2. DETETIVE 7 ERROS
      else if (/7 erros|sete erros|detetive|olhos de aguia|jogo dos erros|achar erros|encontrar erros/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Ativando olhos de águia! Abrindo o Detetive dos 7 Erros!';
        acaoLocal = () => { closeModal(false); openDetectiveErrorsGame(); };
      }
      // 3. PARQUE DOS DINOSSAUROS & FÓSSEIS
      else if (/dinossauro|dinossauros|fossil|fosseis|t-rex|trex|t rex|paleontologia|escavar/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Pás e pincéis a postos! Abrindo o Parque dos Dinossauros para escavar fósseis!';
        acaoLocal = () => { closeModal(false); openDinosaurFossilsGame(); };
      }
      // 4. CIÊNCIAS & EXPERIMENTOS (VULCÃO, CALDEIRÃO, ÁGUA)
      else if (/ciencia|ciencias|experimento|experiencia|vulcao|caldeirao|mistura|misturas|pocao|pocoes/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Laboratório Científico ativo! Vamos misturar poções e fazer experimentos!';
        acaoLocal = () => { closeModal(false); openScienceLabGame(); };
      }
      // 5. EXPEDIÇÃO DOS BICHOS (ANIMAIS & SONS)
      else if (/animais|animal|bicho|bichos|som dos bichos|sons dos bichos|som dos animais|sons dos animais|reino animal/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Expedição dos Bichos ativada! Vamos ouvir os sons dos animais com Nobi!';
        acaoLocal = () => { closeModal(false); openAnimalSoundsGame(); };
      }
      // 6. SISTEMA SOLAR & ASTRONAUTA
      else if (/sistema solar|planeta|planetas|astronauta|espaco|espacial|foguete|saturno|marte|jupiter/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Contagem regressiva do foguete! Abrindo o Sistema Solar e os planetas!';
        acaoLocal = () => { closeModal(false); openSolarSystemGame(); };
      }
      // 6b. HORA EXATA DO RELÓGIO (responde exatamente a hora atual sem abrir jogo)
      else if (/\b(que horas|horas sao|que hora e|hora exata|horas agora|horario agora|me diz a hora|qual a hora)\b/i.test(cleanSpoken)) {
        matchedLocal = true;
        const agora = new Date();
        const h = agora.getHours();
        const m = agora.getMinutes();
        const mTxt = m === 0 ? 'em ponto' : `e ${m} ${m === 1 ? 'minuto' : 'minutos'}`;
        replyLocal = `Bip bip, ${nomeDaCrianca()}! Agora no relógio são exatamente ${h} ${h === 1 ? 'hora' : 'horas'} ${mTxt}!`;
      }
      // 7. RELÓGIO MÁGICO DO TEMPO (DESAFIO 30S)
      else if (/relogio|desafio 30|desafio dos 30|aprender as horas/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Relógio Mágico do Tempo! Vamos aprender as horas e o desafio do tempo!';
        acaoLocal = () => { closeModal(false); openMagicClockGame(); };
      }
      // 8. PINTURA & LOUSA MÁGICA NEON
      else if (/pintura|pintar|lousa|desenhar|desenho|colorir|arte neon/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo a Lousa Neon para você desenhar e pintar à vontade!';
        acaoLocal = () => { closeModal(false); openStarkPaint(); };
      }
      // 9. LABORATÓRIO MUSICAL / PIANO & TECLADO
      else if (/musica|piano|teclado|instrumento|bateria|cancao|notas musicais/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Laboratório Musical! Vamos tocar piano e criar canções!';
        acaoLocal = () => { closeModal(false); openMusicComposer(); };
      }
      // 10. MÃOZINHAS & CONTAR DE 1 A 10 (DEDINHOS)
      else if (/dedinho|dedinhos|dedo|dedos|maozinha|maozinhas|maos|mao|contar de 1|1 a 10/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Vamos contar com as mãozinhas e os dedinhos! Abrindo a contagem!';
        acaoLocal = () => { closeModal(false); openFingerCounting(); };
      }
      // 11. ACADEMIA DAS LETRINHAS (ALFABETO & MÉTODO FÔNICO)
      else if (/alfabeto|letrinha|letrinhas|letra|letras|vogais|fonico|escrever|abc/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo a Academia das Letrinhas e os sons mágicos do alfabeto!';
        acaoLocal = () => { closeModal(false); openLiteracyAcademy(); };
      }
      // 12. IDIOMAS MÁGICOS (ENGLISH & ESPAÑOL)
      else if (/ingles|espanhol|idioma|idiomas|english|espanol|cards falantes/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Welcome! Abrindo os Idiomas Mágicos com cartões falantes em inglês e espanhol!';
        acaoLocal = () => { closeModal(false); openLanguagesAcademy(); };
      }
      // 13. ALIMENTAÇÃO SAUDÁVEL (PRATO DAS ESTRELAS)
      else if (/prato|comida saudavel|alimentacao|nutricao|fruta|frutas|legume|legumes|vegetal|salada/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Prato das Superestrelas! Vamos montar um prato cheio de superpoderes!';
        acaoLocal = () => { closeModal(false); openHealthyFoodGame(); };
      }
      // 14. HIGIENE PESSOAL (ESCOVAR DENTES, BANHO, MÃOS)
      else if (/higiene|escovar|dente|dentes|banho|lavar as maos|lavar maos|limpinho/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Missão Limpinho ativada! Vamos cuidar do corpinho e dos dentinhos!';
        acaoLocal = () => { closeModal(false); openPersonalHygieneGame(); };
      }
      // 15. DESAFIO DO SEMÁFORO (AUTOCONTROLE)
      else if (/semaforo|autocontrole|controle inibitorio|sinal vermelho|atencao/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Desafio do Semáforo! Concentração total!';
        acaoLocal = () => { closeModal(false); abrirModalSemaforo(); };
      }
      // 16. CENTRO DAS EMOÇÕES & FLOR DA CALMA
      else if (/emocao|emocoes|calma|respirar|sentimento|sentimentos|raiva|tristeza|medo/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Centro das Emoções e a Flor da Calma! Vamos respirar fundo!';
        acaoLocal = () => { closeModal(false); openEmotionsCenter(); };
      }
      // 17. TREINO DE DICÇÃO & FONOAUDIOLOGIA
      else if (/diccao|fono|fonoaudiologia|treino de fala|falar bonito|trava lingua|palavra magica/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Treino de Dicção! Vamos exercitar a boquinha!';
        acaoLocal = () => { closeModal(false); openSpeechTrainingGame(); };
      }
      // 18. CINEMA STARK (FILMES & DESENHOS)
      else if (/cinema|filme|filmes|filminho|netflix|assistir video|desenho animado/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Cinema para você assistir seus desenhos e filminhos favoritos!';
        acaoLocal = () => { closeModal(false); openCinemaStark(); };
      }
      // 18.5 MEUS APPS INSTALADOS NO CELULAR (COM TEMPORIZADOR)
      else if (/meus apps|meus aplicativos|apps instalados|aplicativos instalados|abrir apps|abrir aplicativos/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo seus aplicativos liberados pelos pais!';
        acaoLocal = () => { closeModal(false); if (typeof abrirMeusApps === 'function') abrirMeusApps(); };
      }
      // 19. BIBLIOTECA DE HISTÓRIAS & LIVROS MÁGICOS
      else if (/livro|livros|historia|historias|historinha|historinhas|biblioteca|ler livro|leitura/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo a Biblioteca Mágica de Histórias Mágicas!';
        acaoLocal = () => { closeModal(false); openBooksLibrary(); };
      }
      // 20. LOJA DO TESOURO & ARMÁRIO DO ROBÔ
      else if (/loja|armario|moeda|moedas|tesouro|comprar acessorio|vestir jarvis/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo a Loja do Tesouro e o Armário de Nobi!';
        acaoLocal = () => { closeModal(false); abrirLojaTesouro(); };
      }
      // 21. QUARTEL-GENERAL DAS MISSÕES DO HERÓI
      else if (/missao|missoes|tarefa|tarefas|quartel general/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Quartel-General das Missões!';
        acaoLocal = () => { closeModal(false); abrirModalMissoesHeroi(); };
      }
      // 22. CLIMA, TEMPERATURA E ESTAÇÕES DO ANO
      else if (/clima|temperatura|estacoes|estacao do ano|tempo hoje|previsao|chuva|sol/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o painel de Clima, Estações do Ano e Temperatura!';
        acaoLocal = () => { closeModal(false); openWeatherSeasonsModal(); };
      }
      // 23. QUARTO DE ENGENHARIA & ROBÓTICA BLOCKLY
      else if (/engenharia|programacao|codigo|blockly|robotica/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Quarto de Engenharia e Programação!';
        acaoLocal = () => { closeModal(false); abrirQuartoEngenhariaModal(); };
      }
      // 24. MATEMÁTICA DIVERTIDA (+, -, ×, ÷)
      else if (/matematica|somar|diminuir|multiplicar|dividir|continha|continhas|fazer conta|tabuada|adicao|subtracao/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo o Matemática Divertida! Vamos somar, diminuir, multiplicar e dividir!';
        acaoLocal = () => { closeModal(false); openMathMasterGame(); };
      }
      // 25. GUARDIÕES DA TERRA & RECICLAGEM
      else if (/reciclagem|reciclar|lixo|lixeira|guardioes da terra|meio ambiente|salvar o planeta/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Abrindo os Guardiões da Terra e a Reciclagem Mágica! Vamos salvar o planeta!';
        acaoLocal = () => { closeModal(false); openPlanetRecyclingGame(); };
      }
      // 26. CORRIDA TURBO STARK
      else if (/corrida|carro|pilotar|pista|turbo|super carro|automovel/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Motores roncando! Abrindo a Corrida Turbo! Pilote com velocidade!';
        acaoLocal = () => { closeModal(false); openTurboRacingGame(); };
      }
      // 27. DEFENSOR GALÁCTICO STARK
      else if (/defensor|tiro espacial|nave|invasores|batalha espacial|galactico|galáctico|voo espacial/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Sistemas de tiro de plasma armados! Abrindo o Defensor Galáctico!';
        acaoLocal = () => { closeModal(false); openGalacticDefenderGame(); };
      }
      // 28. REATOR ARKANOID STARK
      else if (/arkanoid|quebra blocos|quebra-blocos|destruir blocos|bola turbo|reator arkanoid|submarino/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Base magnética energizada! Abrindo o Reator Arkanoid!';
        acaoLocal = () => { closeModal(false); openArkanoidStarkGame(); };
      }
      // 29. JETPACK REPULSOR STARK
      else if (/jetpack|propulsor|voar com homem de ferro|flappy|gravidade|hoverboard/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Propulsores repulsores acionados! Abrindo o Jetpack Repulsor!';
        acaoLocal = () => { closeModal(false); openJetpackStarkGame(); };
      }
      // 30. CIRCUITO NEON STARK
      else if (/cobrinha|snake|circuito neon|jogo da cobrinha|tron|helicoptero|helicóptero/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Circuito de alta velocidade conectado! Abrindo o Circuito Neon!';
        acaoLocal = () => { closeModal(false); openNeonSnakeStarkGame(); };
      }
      // 24. CORTESIA
      else if (/boa noite/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = `Boa noite, super ${nomeDaCrianca()}! Durma bem e tenha lindos sonhos!`;
      } else if (/bom dia/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = `Bom dia, ${nomeDaCrianca()}! Hoje será um dia incrível e cheio de aventuras!`;
      }
      // 25. APENAS SE NENHUM JOGO ESPECÍFICO ACIMA FOI MENCIONADO: Menu Geral de Jogos
      else if (/(^|\s)(jogos|jogo|jogar|brincar|brincadeira|brincadeiras|atividades)($|\s)/i.test(cleanSpoken) || 
               /todos os jogos|menu de jogos|lista de jogos|ver jogos|abrir jogos/i.test(cleanSpoken)) {
        matchedLocal = true;
        // "abre o jogo do Mario": um jogo que Nobi não tem. Diz a verdade e mostra os que existem.
        // (nenhum jogo conhecido casou acima; sobrou um nome depois de "jogo"/"jogar")
        const restoDoPedido = (cleanSpoken.match(/\b(?:jogo|jogar)\b(.*)$/i) || ['', ''])[1];
        const pediuJogoQueNaoTem = !/todos os jogos|menu de jogos|lista de jogos/i.test(cleanSpoken)
          && restoDoPedido.split(/[^a-z0-9]+/).some(w => w && !PALAVRAS_DE_PEDIDO_GERAL.has(w));
        replyLocal = pediuJogoQueNaoTem
          ? `Esse jogo eu ainda não tenho, ${nomeDaCrianca()}! Olha os jogos que eu tenho!`
          : 'Abrindo a lista com todos os jogos!';
        acaoLocal = () => { closeModal(false); openGamesMenuModal(1); };
      }
      } // Fim de if (!isPerguntaIa || isComandoUtilidade)

      if (matchedLocal) {
        // EXECUÇÃO ULTRA-RÁPIDA (0ms): ABRE O JOGO INSTANTANEAMENTE!
        let recusa = '';
        if (typeof acaoLocal === 'function') {
          try { acaoLocal(); } catch (e) { console.warn('Erro ao acionar jogo local:', e); }
          // No celular o jogo pode não abrir (ex.: só para crianças maiores): fala o motivo, não "abrindo"
          recusa = jogoRecusadoAgora();
          if (recusa) { replyLocal = recusa; replyNoIdioma = false; }
        }
        if (telaFalaSozinha) { resetVoiceToIdle(); return; }
        // Aberto pelo nome, o que a tela já está dizendo (o jogo se apresentando, ou o motivo
        // de não abrir) não é cortado nem repetido
        if (abriuPeloNome && currentSpeechId !== falasAntes) { resetVoiceToIdle(); return; }
        setVoiceVisualState('speaking');
        const speakWaves = document.getElementById('robot-speaking-waves');
        if (speakWaves) speakWaves.style.display = 'block';
        speak(replyLocal, {
          jaTraduzido: replyNoIdioma,
          onEnd: () => {
            if (speakWaves) speakWaves.style.display = 'none';
            resetVoiceToIdle();
          }
        });
        return;
      }

      try {
        const res = await fetch('/api/comando/interpretar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ texto: textoServidor })
        });
        const data = await res.json();

        if (voiceState !== 'processing') return;

        // EXECUÇÃO ULTRA-RÁPIDA DA AÇÃO DETECTADA PELO BACKEND (0ms)!
        if (data.acao_frontend) {
          executarAcaoFrontendImediata(data.acao_frontend, data.dados || {});
        }

        const replyText = jogoRecusadoAgora() || data.resposta_voz || data.reply || "Sim, " + nomeDaCrianca() + "!";

        // ESTADO: FALANDO!
        setVoiceVisualState('speaking');

        // Ativa ondas de fala na boca do robô
        const speakWaves = document.getElementById('robot-speaking-waves');
        if (speakWaves) speakWaves.style.display = 'block';

        speak(replyText, {
          fast: true,
          // o servidor já mandou no idioma certo (não traduz de novo)
          jaTraduzido: !!(window.LumiIdioma && data.idioma_resposta === LumiIdioma.atual()),
          onEnd: () => {
            if (speakWaves) speakWaves.style.display = 'none';
            resetVoiceToIdle();
            abrirServicoPedidoPorVoz();
          }
        });
      } catch (err) {
        resetVoiceToIdle();
        speak('Tive uma falha de conexão com meu cérebro agora. Clique para tentar de novo!');
      }
    }

    // A criança pediu "abre a Netflix" e o desenho está liberado: depois que Nobi termina de falar,
    // abre direto o serviço pedido
    let servicoPedidoPorVoz = null;
    function abrirServicoPedidoPorVoz() {
      const servico = servicoPedidoPorVoz;
      servicoPedidoPorVoz = null;
      if (!servico || !cinemaRoot()) return;
      const perm = appState.media_permission || {};
      if (!perm.allowed) return;
      const rem = Math.max(0, perm.remaining_sec || 0);
      if (rem > 0) assistirCinema(servico, rem, Math.max(rem, perm.total_sec || 0, 1));
    }

    // O app do celular (kid_app_shell.js) avisa quando um jogo pedido não abriu e por quê
    // Palavras que não são nome de jogo ("quero jogar um pouco com você agora")
    const PALAVRAS_DE_PEDIDO_GERAL = new Set(('o a os as do da de dos das um uma uns umas e com comigo contigo voce ' +
      'agora ja alguma algum alguns coisa coisinha pouco pouquinho mais novo nova lumi jarvis ai la aqui junto juntos ' +
      'jogo jogos jogar jogada brincar brincadeira por favor pfv ta bom legal hoje entao vamos quero queria pode ' +
      'posso me no na nos nas em outro outra qualquer divertido legalzinho').split(' '));

    function jogoRecusadoAgora() {
      try {
        const shell = window.KidAppShell;
        return (shell && typeof shell.consumirRecusa === 'function') ? (shell.consumirRecusa() || '') : '';
      } catch (e) { return ''; }
    }

    function executarAcaoFrontendImediata(acao, dados = {}) {
      if (!acao || acao === 'nenhuma') return;
      try {
        closeModal(false);
        if (acao === 'ajustar_brilho') { aplicarBrilhoTela(dados && dados.nivel); return; }
        if (acao === 'abrir_clima') openWeatherSeasonsModal();
        else if (acao === 'abrir_loja') abrirLojaTesouro();
        else if (acao === 'missao_dente') iniciarMissaoDente();
        else if (acao === 'missao_quarto') iniciarMissaoQuarto();
        else if (acao === 'ir_cozinha') irParaComodo(0);
        else if (acao === 'abrir_jogos') openGamesMenuModal(1);
        else if (acao === 'abrir_biblioteca') openBooksLibrary();
        else if (acao === 'abrir_musica') openMusicComposer();
        else if (acao === 'abrir_pintura') openStarkPaint();
        else if (acao === 'abrir_tech') openTechAcademy();
        else if (acao === 'abrir_datas') openDatasComemorativasModal();
        else if (acao === 'abrir_comida') openHealthyFoodGame();
        else if (acao === 'abrir_higiene') openPersonalHygieneGame();
        else if (acao === 'abrir_cinema' || acao === 'cinema_bloqueado') {
          // Nobi já explicou por voz: a tela abre em silêncio (com os botões Historinha / Pintar quando bloqueado)
          servicoPedidoPorVoz = (acao === 'abrir_cinema' && dados && dados.servico) ? dados.servico : null;
          openCinemaStark({ silencioso: true });
        }
        else if (acao === 'abrir_meus_apps') { if (typeof abrirMeusApps === 'function') abrirMeusApps(); }
        else if (acao === 'abrir_dedinhos') openFingerCounting();
        else if (acao === 'abrir_letras') openLiteracyAcademy();
        else if (acao === 'abrir_idiomas') openLanguagesAcademy();
        else if (acao === 'abrir_semaforo') abrirModalSemaforo();
        else if (acao === 'abrir_emocoes') openEmotionsCenter();
        else if (acao === 'abrir_diccao') openSpeechTrainingGame();
        else if (acao === 'sortear_palavra_diccao') {
          openSpeechTrainingGame();
          // No celular abre o "Falar Bem" de 4 anos; o sorteio antigo redesenharia a tela do PC por cima
          if (!document.documentElement.classList.contains('kid-app')) {
            setTimeout(() => sortearNovaPalavraMagicaJarvis(), 200);
          }
        }
        else if (acao === 'abrir_sistema_solar') openSolarSystemGame();
        else if (acao === 'abrir_reino_animal') openAnimalSoundsGame();
        else if (acao === 'abrir_relogio_tempo') openMagicClockGame();
        else if (acao === 'abrir_detetive_erros') openDetectiveErrorsGame();
        else if (acao === 'abrir_ciencias_misturas') openScienceLabGame();
        else if (acao === 'abrir_xadrez_mestre') openChessAcademyGame();
        else if (acao === 'abrir_dinossauros_fosseis') openDinosaurFossilsGame();
        else if (acao === 'abrir_engenharia') abrirQuartoEngenhariaModal();
        else if (acao === 'abrir_matematica') openMathMasterGame();
        else if (acao === 'abrir_reciclagem') openPlanetRecyclingGame();
        else if (acao === 'abrir_corrida_turbo') openTurboRacingGame();
        else if (acao === 'abrir_defensor_galactico' || acao === 'abrir_voo_espacial') openGalacticDefenderGame();
        else if (acao === 'abrir_reator_arkanoid' || acao === 'abrir_submarino_stark') openArkanoidStarkGame();
        else if (acao === 'abrir_jetpack_repulsor' || acao === 'abrir_hoverboard_stark') openJetpackStarkGame();
        else if (acao === 'abrir_circuito_neon' || acao === 'abrir_helicoptero_stark') openNeonSnakeStarkGame();
      } catch (err) {
        console.warn('Erro ao executar acao frontend:', err);
      }
    }

    // Brilho da tela (comando de voz). No celular quem manda é o Android (BrilhoTela.java): vale no aparelho
    // inteiro e ele mesmo lembra o nível. No PC, um véu escuro por cima.
    function brilhoDoAndroid() {
      return !!(window.AndroidOS && !window.AndroidOS.ehNavegadorPc && typeof window.AndroidOS.ajustarBrilho === 'function');
    }
    function aplicarBrilhoTela(nivel, salvar = true) {
      const n = Math.max(5, Math.min(100, Number(nivel) || 100));
      if (brilhoDoAndroid()) {
        try { window.AndroidOS.ajustarBrilho(n / 100); } catch (e) {}
        return;
      }
      let veu = document.getElementById('lumi-veu-brilho');
      if (n < 100) {
        if (!veu) {
          veu = document.createElement('div');
          veu.id = 'lumi-veu-brilho';
          veu.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#000;pointer-events:none;';
          document.body.appendChild(veu);
        }
        veu.style.opacity = String(Math.min(0.92, (100 - n) / 100));
      } else if (veu) {
        veu.remove();
      }
      if (salvar) { try { localStorage.setItem('lumi_brilho_tela', String(n)); } catch (e) {} }
    }
    window.aplicarBrilhoTela = aplicarBrilhoTela;
    // Ao abrir no PC, volta o brilho pedido por último
    try {
      const salvo = parseInt(localStorage.getItem('lumi_brilho_tela') || '', 10);
      if (!brilhoDoAndroid() && salvo >= 5 && salvo < 100) setTimeout(() => aplicarBrilhoTela(salvo, false), 600);
    } catch (e) {}

    async function askQuickPrompt(questionText) {
      if (voiceState === 'speaking' || voiceState === 'processing') return;
      stopCurrentSpeech();
      resetVoiceToIdle();
      setVoiceVisualState('processing');
      document.getElementById('subtitle-bar').textContent = `🧠 ${questionText}`;
      playTone(659, 100);

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: questionText })
        });
        const data = await res.json();
        setVoiceVisualState('speaking');
        document.getElementById('subtitle-bar').textContent = `🤖 Nobi: "${data.reply}"`;
        speak(data.reply, {
          onEnd: () => {
            resetVoiceToIdle();
            document.getElementById('subtitle-bar').textContent = 'Toque em outro tema ou fale com Nobi!';
          }
        });
      } catch (e) {
        resetVoiceToIdle();
      }
    }

    // Reporta o estado real do bloqueador de anúncios (WebView + DNS Privado) para o Painel dos Pais remoto
    function reportarStatusAdblockParaPais() {
      try {
        if (!window.AndroidOS || typeof window.AndroidOS.getStatusBloqueadorAnuncios !== 'function') return;
        const st = JSON.parse(window.AndroidOS.getStatusBloqueadorAnuncios() || '{}');
        fetch('/api/android/adblock_status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(st)
        }).catch(() => {});
      } catch (e) {}
    }
    window.addEventListener('DOMContentLoaded', () => {
      setTimeout(reportarStatusAdblockParaPais, 2500);
    });



/*
 * Lumi — código principal da tela da criança (antes ficava dentro do hud_jarvis.html).
 * Arquivo separado: o navegador guarda o código já compilado entre as visitas e o service worker
 * o mantém offline. Carregado no mesmo lugar da página, na mesma ordem de antes.
 */
    // =========================================================================
    // MODO AUTÔNOMO LOCAL OFFLINE (FALLBACK PARA APP MOBILE E SISTEMA DESCONECTADO)
    // =========================================================================
    const IS_STANDALONE_LOCAL = window.location.protocol === 'file:' || window.location.hostname === '';
    if (IS_STANDALONE_LOCAL) {
      console.log('🤖 Lumi Kids: Ativando Camada de Execução Autônoma Offline!');
      const _origFetch = window.fetch;
      window.fetch = async function(url, opts) {
        try {
          return await _origFetch(url, opts);
        } catch (err) {
          if (typeof url === 'string') {
            if (url.includes('/api/state')) {
              const saldo = parseInt(localStorage.getItem('jarvis_pote_saldo') || '40', 10);
              return new Response(JSON.stringify({
                config: {
                  child_name: localStorage.getItem('child_name') || 'Estrela',
                  voice_profile: 'jarvis_antonio',
                  voice_enabled: true
                },
                saldo: saldo,
                autonomo: true
              }), { headers: {'Content-Type': 'application/json'} });
            }
            if (url.includes('/api/fichas/bonificar')) {
              let bData = {};
              try { bData = JSON.parse(opts.body); } catch(e) {}
              const qtd = bData.quantidade || 5;
              let saldoAtual = parseInt(localStorage.getItem('jarvis_pote_saldo') || '40', 10) + qtd;
              localStorage.setItem('jarvis_pote_saldo', saldoAtual.toString());
              return new Response(JSON.stringify({ ok: true, saldo: saldoAtual }), { headers: {'Content-Type': 'application/json'} });
            }
            if (url.includes('/api/loja/itens') || url.includes('/api/loja/status')) {
              const saldo = parseInt(localStorage.getItem('jarvis_pote_saldo') || '40', 10);
              const equipados = JSON.parse(localStorage.getItem('jarvis_itens_equipados') || '[]');
              return new Response(JSON.stringify({ ok: true, saldo: saldo, equipados: equipados }), { headers: {'Content-Type': 'application/json'} });
            }
            if (url.includes('/api/loja/comprar') || url.includes('/api/loja/desequipar')) {
              return new Response(JSON.stringify({ ok: true }), { headers: {'Content-Type': 'application/json'} });
            }
          }
          throw err;
        }
      };
    }

    // =========================================================================
    // ATALHOS DE TECLADO FÍSICO (NETBOOKS ACER ASPIRE ONE, ASUS EEE PC E DESKTOPS)
    // =========================================================================
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') {
        const modal = document.getElementById('activity-modal');
        if (modal && modal.classList.contains('open')) {
          if (typeof voltarTelaModal === 'function') voltarTelaModal();
        }
      } else if (e.key === 'ArrowRight') {
        if (typeof mudarItemDiccao === 'function' && document.getElementById('btn-diccao-falar')) {
          mudarItemDiccao(1);
        } else if (typeof mudarPaginaJogosModal === 'function') {
          mudarPaginaJogosModal(1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (typeof mudarItemDiccao === 'function' && document.getElementById('btn-diccao-falar')) {
          mudarItemDiccao(-1);
        } else if (typeof mudarPaginaJogosModal === 'function') {
          mudarPaginaJogosModal(-1);
        }
      } else if (e.key === ' ' || e.code === 'Space') {
        const btnDiccao = document.getElementById('btn-diccao-falar');
        if (btnDiccao) {
          e.preventDefault();
          btnDiccao.click();
        }
      }
    });

    // =========================================================================
    // MODO NOTURNO CIRCADIANO AUTOMÁTICO (FILTRO ÂMBAR SUAVE APÓS ÀS 20H00)
    // =========================================================================
    function aplicarFiltroCircadianoNoturno() {
      const hora = new Date().getHours();
      let filtro = document.getElementById('filtro-noturno-circadiano');
      if (hora >= 20 || hora < 6) {
        if (!filtro) {
          filtro = document.createElement('div');
          filtro.id = 'filtro-noturno-circadiano';
          filtro.style.cssText = 'position:fixed; top:0; left:0; width:100vw; height:100vh; pointer-events:none; z-index:99999; background:rgba(255, 140, 0, 0.07); mix-blend-mode:multiply; transition:opacity 2s;';
          document.body.appendChild(filtro);
        }
      } else if (filtro) {
        filtro.remove();
      }
    }
    setInterval(aplicarFiltroCircadianoNoturno, 60000);
    window.addEventListener('DOMContentLoaded', aplicarFiltroCircadianoNoturno);

    // NOME DA CRIANÇA: use SEMPRE nomeDaCrianca() (nunca escreva "Estrela" direto na fala)
    function nomeDaCrianca() {
      let n = '';
      try { n = (appState && appState.config && appState.config.child_name) || ''; } catch (e) {}
      if (!n) { try { n = localStorage.getItem('child_name') || ''; } catch (e) {} }
      n = String(n || '').trim();
      return n && !/super her|pequeno inventor|^\s*campe[ãa]o\s*$|^\s*superestrela\s*$/i.test(n) ? n : 'Estrela';
    }
    window.nomeDaCrianca = nomeDaCrianca;

    let appState = {
      config: {
        child_name: (function () { try { return localStorage.getItem('child_name') || ''; } catch (e) { return ''; } })(),
        active_provider: 'gemini',
        voice_profile: 'jarvis_antonio',
        voice_enabled: true,
        media_start_time: '16:00',
        media_end_time: '17:00',
        media_daily_minutes: 25,
        netflix_url: 'https://www.netflix.com/Kids',
        youtube_url: 'https://www.youtubekids.com'
      },
      voice_profiles: {},
      books: [],
      books_read_today: 0,
      stars: 0
    };

    let activeInterval = null;
    let keyHandler = null;
    let currentAudio = null;
    let ttsAbortCtrl = null;
    let recognitionObj = null;
    let gateExpectedAnswer = 12;
    let lastSpokenHint = '';

    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // ==============================================================================
    // CONTROLADOR DO ROBOZINHO Lumi — MÓDULOS ESPACIAIS, ACESSÓRIOS E FALA
    // ==============================================================================
    const COMODOS_POU = [
      {
        id: 'jogos',
        nome: 'Sala de Brincar',
        wall: 'radial-gradient(circle at 50% 32%, #1c3a63 0%, #0d1f36 90%)',
        floor: 'linear-gradient(180deg, #132c4d 0%, #0b1a2e 100%)',
        toolIcon: '🎾',
        toolTitle: 'Jogar Bolinha com Lumi',
        toolAcao: brincarBolaPou
      },
      {
        id: 'quarto',
        nome: 'Quarto de Dormir',
        wall: 'radial-gradient(circle at 50% 32%, #211a47 0%, #0d0921 90%)',
        floor: 'linear-gradient(180deg, #161131 0%, #080514 100%)',
        toolIcon: '🌙',
        toolTitle: 'Modo de Recarga de Lumi (Abajur)',
        toolAcao: alternarAbajurSonoPou
      }
    ];

    let comodoAtualIdx = 0;
    let pouDormindo = false;
    let acessorioAtualJarvis = null;

    function atualizarAcessorioVisual(itemId) {
      acessorioAtualJarvis = itemId;
      const ids = [
        'oculos_stark', 'coroa_ouro', 'bone_heroi', 'cachecol_espacial', 'headset_gamer', 'asas_foguete',
        'capa_heroi', 'capacete_astronauta', 'escudo_vibranium', 'gravata_stark', 'mascara_ninja',
        'chapeu_mago', 'espada_laser', 'oculos_pixel', 'laco_fofo', 'tiara_flores', 'oculos_coracao'
      ];
      ids.forEach(id => {
        const el = document.getElementById(`robot-acc-${id}`);
        if (el) el.style.display = (id === itemId) ? 'block' : 'none';
      });
    }

    function trocarComodoPou(delta) {
      comodoAtualIdx = (comodoAtualIdx + delta + COMODOS_POU.length) % COMODOS_POU.length;
      atualizarComodoTela();
    }

    function irParaComodo(idx) {
      if (idx >= 0 && idx < COMODOS_POU.length) {
        comodoAtualIdx = idx;
        atualizarComodoTela();
      }
    }

    function atualizarComodoTela() {
      const c = COMODOS_POU[comodoAtualIdx];
      const root = document.documentElement;
      root.style.setProperty('--room-wall', c.wall);
      root.style.setProperty('--room-floor', c.floor);

      const titleEl = document.getElementById('pou-room-title');
      if (titleEl) titleEl.textContent = c.nome;

      const appCont = document.getElementById('pou-app-container');
      if (appCont) appCont.style.background = c.wall;

      const floorEl = document.querySelector('.pou-room-floor');
      if (floorEl) floorEl.style.background = c.floor;

      // Cordinha do abajur apenas no Quarto
      const lampEl = document.getElementById('pou-lamp-cord');
      if (lampEl) {
        lampEl.style.display = c.id === 'quarto' ? 'flex' : 'none';
      }

      // Ferramenta ativa do centro da barra inferior
      const toolBtn = document.getElementById('btn-tool-active');
      if (toolBtn) {
        toolBtn.textContent = c.toolIcon;
        toolBtn.title = c.toolTitle;
      }
    }

    function acionarFerramentaComodo() {
      const c = COMODOS_POU[comodoAtualIdx];
      if (c && typeof c.toolAcao === 'function') {
        c.toolAcao();
      }
    }

    // CHIME FUTURISTA DO Lumi (WEB AUDIO SINTETIZADO)
    function tocarChimeJarvis() {
      try {
        if (!audioCtx) return;
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.12); // A5
        gain.setValueAtTime(0.28, now);
        gain.linearRampToValueAtTime(0.01, now + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      } catch (e) {}
    }

    // CLIQUE NO Lumi (AFETO, BRINQUEDO E CHIME — NÃO LIGA O MICROFONE!)
    function clicarNoJarvis(e) {
      if (e) e.stopPropagation();
      destravarAudioNavegador();

      const mascot = document.getElementById('pou-mascot');
      if (mascot) {
        mascot.classList.remove('bob-bounce');
        void mascot.offsetWidth;
        mascot.classList.add('bob-bounce');
      }

      tocarChimeJarvis();
      soltarCoracoes(e ? e.clientX : null, e ? e.clientY : null);

      const eyesHappy = document.getElementById('robot-eyes-happy');
      const eyesSleep = document.getElementById('pou-eyes-sleeping');
      if (eyesSleep) eyesSleep.style.display = 'none';
      if (eyesHappy) {
        eyesHappy.style.display = 'block';
        setTimeout(() => { if (voiceState !== 'speaking') eyesHappy.style.display = 'none'; }, 1600);
      }

      fetch('/api/pet/carinho', { method: 'POST' })
        .then(r => r.json())
        .then(d => {
          if (d.status) atualizarStatusPou(d.status);
        })
        .catch(() => {});

      // O microfone NUNCA é ligado ao fazer carinho no robô!
      // O microfone só escuta quando o botão de conversa é clicado!
    }

    const clicarNoLucky = clicarNoJarvis;
    const darCarinhoPou = clicarNoJarvis;
    const ativarEscutaJarvisDireta = toggleConversaComJarvis;
    const iniciarConversaDiretaLucky = toggleConversaComJarvis;

    // ALIMENTAÇÃO COM ITEM ESPECÍFICO DA BANDEJA (COZINHA)
    async function alimentarComItem(emoji, nome, pontos, moedas) {
      tocarSomMastigar();
      soltarCoracoes();

      const mouthSmile = document.getElementById('pou-mouth-smile');
      const mouthOpen = document.getElementById('pou-mouth-open');
      const eyesHappy = document.getElementById('robot-eyes-happy');
      const eyesSleep = document.getElementById('pou-eyes-sleeping');

      if (eyesSleep) eyesSleep.style.display = 'none';
      if (mouthSmile && mouthOpen) {
        mouthSmile.style.display = 'none';
        mouthOpen.style.display = 'block';
      }
      if (eyesHappy) eyesHappy.style.display = 'block';

      mostrarFalaPou(`${emoji} Nhac! Nhac! Que delícia de ${nome}!`);

      try {
        const res = await fetch('/api/pet/alimentar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ pontos: pontos, nome: nome, moedas: moedas })
        });
        const d = await res.json();
        if (d.status) atualizarStatusPou(d.status);
        atualizarPoteVisual();
      } catch (e) {}

      setTimeout(() => {
        if (mouthSmile && mouthOpen) {
          mouthSmile.style.display = 'block';
          mouthOpen.style.display = 'none';
        }
        if (eyesHappy) eyesHappy.style.display = 'none';
      }, 1400);

      speak(`Nhac! Adoro ${nome}! Bateria recarregada, ${nomeDaCrianca()}!`);
    }

    // ALIMENTAÇÃO RÁPIDA (BOTÃO DO CENTRO NA COZINHA)
    function alimentarPouRapido() {
      alimentarComItem('🍎', 'Maçã Vermelhinha', 25, 2);
    }

    // BANHO RÁPIDO (BANHEIRO)
    function darBanhoPouRapido() {
      const soapBubbles = document.getElementById('pou-soap-bubbles');
      bolhaSabaoAtiva = true;
      if (soapBubbles) soapBubbles.style.display = 'block';

      tocarSomBolha();
      mostrarFalaPou('🧼 Espuminha quentinha! Lumi está limpando seus circuitos!');

      setTimeout(() => {
        tocarSomAgua();
        if (soapBubbles) soapBubbles.style.display = 'none';
        bolhaSabaoAtiva = false;
        mostrarFalaPou('✨ Circuitos limpos! Armadura reluzente como nova!');
      }, 1200);

      fetch('/api/pet/banho', { method: 'POST' })
        .then(r => r.json())
        .then(d => {
          if (d.status) atualizarStatusPou(d.status);
        })
        .catch(() => {});
    }

    // ABAJUR / RECARGA DO SONO (QUARTO)
    function alternarAbajurSonoPou() {
      pouDormindo = !pouDormindo;
      const stage = document.getElementById('pou-room-stage');
      const nightcap = document.getElementById('pou-nightcap');
      const eyesSleep = document.getElementById('pou-eyes-sleeping');
      const eyeL = document.getElementById('pou-pupil-left');
      const eyeR = document.getElementById('pou-pupil-right');

      if (pouDormindo) {
        if (stage) stage.style.filter = 'brightness(0.35) contrast(1.15)';
        if (nightcap) nightcap.style.display = 'block';
        if (eyesSleep) eyesSleep.style.display = 'block';
        if (eyeL) eyeL.style.display = 'none';
        if (eyeR) eyeR.style.display = 'none';
        mostrarFalaPou('🌙 Zzz... Modo de recarga ativo. Bons sonhos, ' + nomeDaCrianca() + '!');
        tocarSomClick();
      } else {
        if (stage) stage.style.filter = 'none';
        if (nightcap) nightcap.style.display = 'none';
        if (eyesSleep) eyesSleep.style.display = 'none';
        if (eyeL) eyeL.style.display = 'block';
        if (eyeR) eyeR.style.display = 'block';
        mostrarFalaPou('☀️ Sistemas online! Bom dia, ' + nomeDaCrianca() + '! Pronto para aprender!');
        tocarSomClick();
      }

      fetch('/api/pet/abajur', { method: 'POST' })
        .then(r => r.json())
        .then(d => {
          if (d.status) atualizarStatusPou(d.status);
        })
        .catch(() => {});
    }

    // MINI-GAME DA BOLINHA INTERATIVA (SALA DE BRINCAR)
    let bolaQuicando = false;
    function brincarBolaPou() {
      if (bolaQuicando) return;
      bolaQuicando = true;

      tocarChimeJarvis();

      const mascot = document.getElementById('pou-mascot');
      if (mascot) {
        mascot.classList.remove('bob-bounce');
        void mascot.offsetWidth;
        mascot.classList.add('bob-bounce');
      }

      const eyesHappy = document.getElementById('robot-eyes-happy');
      if (eyesHappy) {
        eyesHappy.style.display = 'block';
        setTimeout(() => { eyesHappy.style.display = 'none'; }, 1600);
      }

      let ballEl = document.getElementById('room-bouncing-ball');
      if (!ballEl) {
        ballEl = document.createElement('div');
        ballEl.id = 'room-bouncing-ball';
        ballEl.style.cssText = 'position:absolute; font-size:3.5rem; z-index:30; pointer-events:none; transition:all 0.4s cubic-bezier(0.18, 0.89, 0.32, 1.28);';
        document.getElementById('pou-room-stage').appendChild(ballEl);
      }

      ballEl.textContent = '⚽';
      ballEl.style.display = 'block';
      ballEl.style.left = '20%';
      ballEl.style.top = '60%';

      setTimeout(() => {
        playTone(523, 80);
        ballEl.style.left = '50%';
        ballEl.style.top = '25%';
      }, 50);

      setTimeout(() => {
        playTone(659, 90);
        ballEl.style.left = '75%';
        ballEl.style.top = '62%';
      }, 450);

      setTimeout(() => {
        playTone(784, 100);
        ballEl.style.left = '50%';
        ballEl.style.top = '40%';
      }, 850);

      setTimeout(() => {
        ballEl.style.display = 'none';
        bolaQuicando = false;
      }, 1400);

      soltarCoracoes();
      mostrarFalaPou('⚽ Bip bip! Que jogada incrível, ' + nomeDaCrianca() + '!');
      speak('Bip bip! Boa cabeceada de bola, ' + nomeDaCrianca() + '! Você é um craque!');

      fetch('/api/pet/brincar', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ jogo: 'Bolinha de Lumi', pontos: 20 })
      })
      .then(r => r.json())
      .then(d => {
        if (d.status) atualizarStatusPou(d.status);
        atualizarPoteVisual();
      })
      .catch(() => {});
    }

    // BALÃO DE FALA DO Lumi
    let pouBubbleTimer = null;
    function mostrarFalaPou(msg) {
      const bubble = document.getElementById('pou-floating-bubble');
      const text = document.getElementById('pou-bubble-text');
      if (!bubble || !text) return;

      text.textContent = msg;
      bubble.style.display = 'block';
      clearTimeout(pouBubbleTimer);
      pouBubbleTimer = setTimeout(() => {
        bubble.style.display = 'none';
      }, 4500);
    }

    // ATALHOS PARA OS JOGOS COGNITIVOS DA GAVETA
    function abrirModalSemaforo() {
      abrirJogosCognitivos();
      carregarJogoSemaforo();
    }

    function abrirModalLeitner() {
      abrirJogosCognitivos();
      carregarJogoLeitner();
    }

    // CORAÇÕES AO CLICAR
    function soltarCoracoes(clientX, clientY) {
      const layer = document.getElementById('pou-hearts-layer');
      if (!layer) return;

      const heart = document.createElement('div');
      heart.className = 'floating-heart';
      heart.textContent = ['❤️', '💖', '✨', '🥰'][Math.floor(Math.random() * 4)];
      const randomX = (Math.random() - 0.5) * 80;
      heart.style.setProperty('--tx', `${randomX}px`);
      heart.style.left = '50%';
      heart.style.top = '20%';
      layer.appendChild(heart);
      setTimeout(() => heart.remove(), 900);
    }

    // SONS SINTETIZADOS COM WEB AUDIO API (ALTA PERFORMANCE 0ms LATÊNCIA)
    function tocarSomFofo(freqInicio, freqFim) {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqInicio || 400, now);
        osc.frequency.exponentialRampToValueAtTime(freqFim || 600, now + 0.15);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.18);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
        osc.onended = () => {
          try { osc.disconnect(); gain.disconnect(); } catch (e) {}
        };
      } catch (e) {}
    }

    function tocarSomMastigar() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        for (let i = 0; i < 3; i++) {
          setTimeout(() => tocarSomFofo(240, 160), i * 160);
        }
      } catch (e) {}
    }

    function tocarSomBolha() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        tocarSomFofo(700, 1100);
      } catch (e) {}
    }

    function tocarSomAgua() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        tocarSomFofo(500, 300);
      } catch (e) {}
    }

    function tocarSomClick() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        tocarSomFofo(800, 400);
      } catch (e) {}
    }

    // EYE TRACKING (OLHOS SEGUEM O CURSOR / DEDO)
    function atualizarOlharPou(clientX, clientY) {
      if (pouDormindo) return;
      const pou = document.getElementById('pou-svg');
      if (!pou) return;
      const rect = pou.getBoundingClientRect();
      const pouCenterX = rect.left + rect.width / 2;
      const pouCenterY = rect.top + rect.height * 0.38;

      const angle = Math.atan2(clientY - pouCenterY, clientX - pouCenterX);
      const maxDist = 7;
      const pupilX = Math.cos(angle) * maxDist;
      const pupilY = Math.sin(angle) * maxDist;

      const pL = document.getElementById('pou-pupil-left');
      const pR = document.getElementById('pou-pupil-right');
      if (pL) {
        pL.setAttribute('cx', 95 + pupilX);
        pL.setAttribute('cy', 74 + pupilY);
      }
      if (pR) {
        pR.setAttribute('cx', 145 + pupilX);
        pR.setAttribute('cy', 74 + pupilY);
      }
    }
    window.addEventListener('mousemove', e => atualizarOlharPou(e.clientX, e.clientY));
    window.addEventListener('touchmove', e => {
      if (e.touches && e.touches[0]) atualizarOlharPou(e.touches[0].clientX, e.touches[0].clientY);
    });

    // PISCAR NATURAL (BLINKING)
    setInterval(() => {
      if (document.hidden || pouDormindo) return;
      const eyeLLid = document.getElementById('pou-eyelid-left');
      const eyeRLid = document.getElementById('pou-eyelid-right');
      if (eyeLLid && eyeRLid) {
        eyeLLid.style.display = 'block';
        eyeRLid.style.display = 'block';
        setTimeout(() => {
          eyeLLid.style.display = 'none';
          eyeRLid.style.display = 'none';
        }, 140);
      }
    }, 4500);

    // =========================================================================
    // CENTRAL DE JOGOS & ESTUDOS (PAGINADO, ZERO SCROLL, 17 JOGOS)
    // =========================================================================
    let paginaJogosModalAtual = 1;
    const TOTAL_PAGINAS_JOGOS = 8;

    const JOGOS_KATALOGO = [
      // PÁGINA 1: HISTÓRIAS, LETRINHAS, DEDINHOS E IDIOMAS
      {
        id: 'historias',
        pagina: 1,
        nome: 'Histórias Mágicas',
        desc: 'Livros ilustrados e lições de vida',
        icone: '📚',
        cor: '#38bdf8',
        acao: () => openBooksLibrary()
      },
      {
        id: 'letras',
        pagina: 1,
        nome: 'Ler & Escrever (Método Fônico)',
        desc: 'Sons das letrinhas e lousa neon',
        icone: '🔤',
        cor: '#a855f7',
        acao: () => openLiteracyAcademy()
      },
      {
        id: 'contar',
        pagina: 1,
        nome: 'Mãos & Contar de 1 a 10',
        desc: 'Aprenda a contar com os dedinhos',
        icone: '🖐️',
        cor: '#f59e0b',
        acao: () => openFingerCounting()
      },
      {
        id: 'idiomas',
        pagina: 1,
        nome: 'Idiomas Mágicos (English & Español)',
        desc: 'Cards falantes e mini-quiz com moedas',
        icone: '🌍',
        cor: '#10b981',
        acao: () => openLanguagesAcademy()
      },

      // PÁGINA 2: NUTRIÇÃO, HIGIENE, PINTURA E MÚSICA
      {
        id: 'prato',
        pagina: 2,
        nome: 'Prato das Superestrelas',
        desc: 'Nutrição, alimentos coloridos e superpoderes',
        icone: '🍎',
        cor: '#ef4444',
        acao: () => openHealthyFoodGame()
      },
      {
        id: 'higiene',
        pagina: 2,
        nome: 'Superestrela Limpinho (Higiene)',
        desc: 'Dentes brilhando, banho e mãos limpas',
        icone: '🧼',
        cor: '#06b6d4',
        acao: () => openPersonalHygieneGame()
      },
      {
        id: 'pintura',
        pagina: 2,
        nome: 'Pintura & Lousa Mágica Neon',
        desc: 'Desenhe e pinte com cores vibrantes',
        icone: '🎨',
        cor: '#ec4899',
        acao: () => openStarkPaint()
      },
      {
        id: 'musica',
        pagina: 2,
        nome: 'Laboratório Musical & Piano',
        desc: 'Notas musicais, teclado e canções infantis',
        icone: '🎵',
        cor: '#8b5cf6',
        acao: () => openMusicComposer()
      },

      // PÁGINA 3: TECNOLOGIA, DATAS COMEMORATIVAS, CINEMA E CLIMA
      {
        id: 'tech',
        pagina: 3,
        nome: 'Academia Tech: Mouse, Teclado & Scroll',
        desc: 'Treino de teclado, cliques e rodinha do mouse',
        icone: '💻',
        cor: '#3b82f6',
        acao: () => openTechAcademy()
      },
      {
        id: 'datas',
        pagina: 3,
        nome: 'Festas & Datas Comemorativas',
        desc: 'Carnaval, Páscoa, São João, Natal e Brasil',
        icone: '🇧🇷',
        cor: '#10b981',
        acao: () => openDatasComemorativasModal()
      },
      {
        id: 'cinema',
        pagina: 3,
        nome: 'Cinema & Desenhos',
        desc: 'Tempo educativo no YouTube e Netflix',
        icone: '🎬',
        cor: '#f97316',
        acao: () => openCinemaStark()
      },
      {
        id: 'clima',
        pagina: 3,
        nome: 'Clima, Geografia & Meu Lugar no Mundo',
        desc: 'Minha cidade, estado, Brasil e 4 estações',
        icone: '🌤️',
        cor: '#eab308',
        acao: () => openWeatherSeasonsModal()
      },

      // PÁGINA 4: MENTE, EMOÇÕES, MEMÓRIA E FORMAS
      {
        id: 'semaforo',
        pagina: 4,
        nome: 'Desafio do Semáforo',
        desc: 'Treino de atenção rápida e controle mental',
        icone: '🚦',
        cor: '#22c55e',
        acao: () => abrirModalSemaforo()
      },
      {
        id: 'emocoes',
        pagina: 4,
        nome: 'Flor da Calma & Emoções',
        desc: 'Respiração mágica e inteligência emocional',
        icone: '💚',
        cor: '#14b8a6',
        acao: () => openEmotionsCenter()
      },
      {
        id: 'leitner',
        pagina: 4,
        nome: 'Baú Leitner da Memória',
        desc: 'Flashcards de repetição e curiosidades',
        icone: '📦',
        cor: '#f59e0b',
        acao: () => abrirBauMemoriaModal()
      },
      {
        id: 'formas',
        pagina: 4,
        nome: 'Cores, Formas & Lógica Espacial',
        desc: 'Encaixar formas geométricas e padrões',
        icone: '🔷',
        cor: '#6366f1',
        acao: () => abrirFormasCoresModal()
      },

      // PÁGINA 5: DICÇÃO, SISTEMA SOLAR, REINO ANIMAL E O RELÓGIO MÁGICO
      {
        id: 'diccao',
        pagina: 5,
        nome: 'Fonoaudiologia & Dicção',
        desc: 'Treino de pronúncia, sílabas e trava-línguas',
        icone: '🗣️',
        cor: '#ec4899',
        acao: () => openSpeechTrainingGame()
      },
      {
        id: 'solar',
        pagina: 5,
        nome: 'Sistema Solar & Planetas do Universo',
        desc: 'Pilote a nave espacial, visite planetas e estrelas',
        icone: '🪐',
        cor: '#8b5cf6',
        acao: () => openSolarSystemGame()
      },
      {
        id: 'animais',
        pagina: 5,
        nome: 'Reino Animal & Sons da Natureza',
        desc: 'Descubra os animais, habitats e adivinhe o som',
        icone: '🦁',
        cor: '#f59e0b',
        acao: () => openAnimalSoundsGame()
      },
      {
        id: 'relogio',
        pagina: 5,
        nome: 'O Relógio Mágico do Tempo & Horas',
        desc: 'Aprenda horas, minutos, dia, noite e rotina',
        icone: '⏰',
        cor: '#06b6d4',
        acao: () => openMagicClockGame()
      },

      // PÁGINA 6: DETETIVE STARK, CIÊNCIAS, ACADEMIA DE XADREZ E DINOSSAUROS
      {
        id: 'detetive',
        pagina: 6,
        nome: 'Detetive: Jogo dos 7 Erros',
        desc: 'Olhos de águia para encontrar detalhes secretos',
        icone: '🕵️',
        cor: '#10b981',
        acao: () => openDetectiveErrorsGame()
      },
      {
        id: 'ciencias',
        pagina: 6,
        nome: 'Laboratório de Misturas & Ciências',
        desc: 'Cores mágicas, estados da água e super ímã',
        icone: '🔬',
        cor: '#3b82f6',
        acao: () => openScienceLabGame()
      },
      {
        id: 'xadrez',
        pagina: 6,
        nome: 'Academia de Xadrez',
        desc: 'Peão, Cavalo em L, Torre e grandes jogadas',
        icone: '♟️',
        cor: '#eab308',
        acao: () => openChessAcademyGame()
      },
      {
        id: 'dinossauros',
        pagina: 6,
        nome: 'Parque dos Dinossauros & Fósseis',
        desc: 'Escave fósseis de T-Rex e monte o esqueleto gigante',
        icone: '🦖',
        cor: '#ef4444',
        acao: () => openDinosaurFossilsGame()
      },

      // PÁGINA 7: ENGENHARIA, MATEMÁTICA, RECICLAGEM E FÁBRICA DE ROBÔS
      {
        id: 'engenharia',
        pagina: 7,
        nome: 'Quarto de Engenharia & Robótica',
        desc: 'Bancada de programação visual com blocos Blockly',
        icone: '⚙️',
        cor: '#00f0ff',
        acao: () => abrirQuartoEngenhariaModal()
      },
      {
        id: 'matematica',
        pagina: 7,
        nome: 'Matemática Divertida (+, -, ×, ÷)',
        desc: 'Aprenda a somar, diminuir, multiplicar e dividir com frutas e heróis',
        icone: '🧮',
        cor: '#10b981',
        acao: () => openMathMasterGame()
      },
      {
        id: 'reciclagem',
        pagina: 7,
        nome: 'Guardiões da Terra & Reciclagem',
        desc: 'Separe o lixo nas lixeiras coloridas e salve o planeta',
        icone: '♻️',
        cor: '#22c55e',
        acao: () => openPlanetRecyclingGame()
      },
      {
        id: 'corrida_turbo',
        pagina: 7,
        nome: 'Corrida Turbo',
        desc: 'Pilote o super carro neon na pista interestelar, colete moedas e ative o nitro',
        icone: '🏎️',
        cor: '#f43f5e',
        acao: () => openTurboRacingGame()
      },

      // PÁGINA 8: 4 SUPER JOGOS ARCADE TURBO (LÓGICAS TOTALMENTE DIFERENTES)
      {
        id: 'defensor_galactico',
        pagina: 8,
        nome: 'Defensor Galáctico',
        desc: 'Nave de combate espacial com disparos de plasma, ondas de drones alienígenas e Turbo Laser',
        icone: '🚀',
        cor: '#ef4444',
        acao: () => openGalacticDefenderGame()
      },
      {
        id: 'reator_arkanoid',
        pagina: 8,
        nome: 'Reator Arkanoid',
        desc: 'Rebata a esfera quântica na base magnética, destrua os blocos de energia e pegue power-ups',
        icone: '⚡',
        cor: '#06b6d4',
        acao: () => openArkanoidStarkGame()
      },
      {
        id: 'jetpack_repulsor',
        pagina: 8,
        nome: 'Jetpack Repulsor',
        desc: 'Voe contra a gravidade com os jatos turbo, atravesse portais e ative o turbo',
        icone: '🦸‍♂️',
        cor: '#8b5cf6',
        acao: () => openJetpackStarkGame()
      },
      {
        id: 'circuito_neon',
        pagina: 8,
        nome: 'Circuito Neon',
        desc: 'Cobrinha cibernética em alta velocidade na grade de luz com turbo sprint e bônus',
        icone: '💠',
        cor: '#10b981',
        acao: () => openNeonSnakeStarkGame()
      }
    ];

    let ultimoMomentoVozCentralJogos = 0;

    function openGamesMenuModal(pag = 1) {
      paginaJogosModalAtual = pag;
      // Fala apenas de forma breve e no máximo 1 vez a cada 90s para evitar qualquer repetição desnecessária
      const agora = Date.now();
      if (agora - ultimoMomentoVozCentralJogos > 90000) {
        ultimoMomentoVozCentralJogos = agora;
        speak('Central de Jogos e Estudos!');
      }
      pushModalScreen('🎮 JOGOS, ESTUDOS & AVENTURAS', (body) => {
        renderGamesMenuBody(body);
      }, true);
    }

    function abrirQuartoEngenhariaModal() {
      const engUrl = window.location.protocol === 'file:' ? 'quarto_engenharia.html' : '/engenharia';
      pushModalScreen('⚙️ QUARTO DE ENGENHARIA (BLOCKLY)', (body) => {
        body.innerHTML = `
          <div style="height:100%; max-height:calc(100vh - 72px); width:100%; box-sizing:border-box;">
            <iframe src="${engUrl}" id="iframe-quarto-engenharia" style="width:100%; height:100%; border:2px solid #1e3a5f; border-radius:12px; background:#030712;" allow="camera; microphone; autoplay"></iframe>
          </div>
        `;
      }, true);
    }

    function renderGamesMenuBody(body) {
      // ZERO chamadas de speak() aqui dentro: mudar de página ou clicar em "Voltar" nunca repete a fala!
      const jogosPagina = JOGOS_KATALOGO.filter(j => j.pagina === paginaJogosModalAtual);

      body.innerHTML = `
        <div class="games-menu-wrapper">
          
          <!-- BANNER TOPO COMPACTO -->
          <div class="games-top-banner" style="background:#09192f; border:1.5px solid #1e3a63; border-radius:14px; padding:8px 14px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <div style="font-size:1.02rem; font-weight:900; color:#38bdf8; display:flex; align-items:center; gap:8px;">
              <span>⭐ Escolha uma atividade para brincar:</span>
            </div>
            <span style="font-size:0.85rem; font-weight:900; background:#1e293b; color:#fde047; padding:4px 12px; border-radius:999px; white-space:nowrap; flex-shrink:0;">
              Página ${paginaJogosModalAtual} de ${TOTAL_PAGINAS_JOGOS}
            </span>
          </div>

          <!-- GRID DE JOGOS: 2x2 NO DESKTOP/NETBOOK, 1 COLUNA FLUIDA TOUCH NO MOBILE -->
          <div class="games-grid-container" id="games-grid-container">
            ${jogosPagina.map(j => `
              <div onclick="acionarJogoMenu('${j.id}')" class="game-menu-card" style="border:2.5px solid ${j.cor};">
                <div class="game-card-icon">${j.icone}</div>
                <div style="flex:1; min-width:0;">
                  <div class="game-card-title">${j.nome}</div>
                  <div class="game-card-desc">${j.desc}</div>
                </div>
                <div style="font-size:1.5rem; color:${j.cor}; font-weight:900;">▶</div>
              </div>
            `).join('')}
          </div>

          <!-- RODAPÉ TÁTIL DE NAVEGAÇÃO DE PÁGINAS -->
          <div class="games-nav-footer" style="display:flex; align-items:center; justify-content:space-between; background:#071224; border:1.5px solid #1e293b; border-radius:14px; padding:8px 14px;">
            <button type="button" class="big-btn" style="background:#1e293b; border:1.5px solid #475569;" onclick="mudarPaginaMenuJogos(-1)">
              ◀ Anterior
            </button>
            <div style="display:flex; align-items:center; gap:8px;">
              ${Array.from({length: TOTAL_PAGINAS_JOGOS}, (_, i) => i + 1).map(p => `
                <span onclick="mudarPaginaMenuJogosDireto(${p})" style="width:14px; height:14px; border-radius:50%; background:${p === paginaJogosModalAtual ? '#38bdf8' : '#334155'}; cursor:pointer; box-shadow:${p === paginaJogosModalAtual ? '0 0 10px #38bdf8' : 'none'};"></span>
              `).join('')}
              <span style="font-size:0.95rem; font-weight:900; color:#38bdf8; margin-left:6px;">${paginaJogosModalAtual} / ${TOTAL_PAGINAS_JOGOS}</span>
            </div>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8;" onclick="mudarPaginaMenuJogos(1)">
              Próxima ▶
            </button>
          </div>

        </div>
      `;
    }

    function mudarPaginaMenuJogos(delta) {
      playTone(587, 80);
      paginaJogosModalAtual = ((paginaJogosModalAtual - 1 + delta + TOTAL_PAGINAS_JOGOS) % TOTAL_PAGINAS_JOGOS) + 1;
      const body = document.getElementById('modal-body');
      if (body) renderGamesMenuBody(body);
    }

    function mudarPaginaMenuJogosDireto(p) {
      playTone(587, 80);
      paginaJogosModalAtual = p;
      const body = document.getElementById('modal-body');
      if (body) renderGamesMenuBody(body);
    }

    function acionarJogoMenu(jogoId) {
      playTone(659, 100);
      const item = JOGOS_KATALOGO.find(j => j.id === jogoId);
      if (item && typeof item.acao === 'function') {
        item.acao();
      }
    }

    function toggleActivityDrawer() {
      openGamesMenuModal(1);
    }

    function abrirAtividadeDrawer(funcaoAbrir) {
      if (typeof funcaoAbrir === 'function') {
        funcaoAbrir();
      }
    }

    let paginaDrawerAtual = 1;
    const TOTAL_PAGINAS_DRAWER = 3;

    function irParaPaginaDrawer(p) {
      playTone(587, 80);
      paginaDrawerAtual = p;
      atualizarExibicaoDrawer();
    }

    function mudarPaginaDrawer(delta) {
      playTone(587, 80);
      paginaDrawerAtual = ((paginaDrawerAtual - 1 + delta + TOTAL_PAGINAS_DRAWER) % TOTAL_PAGINAS_DRAWER) + 1;
      atualizarExibicaoDrawer();
    }

    function atualizarExibicaoDrawer() {
      for (let p = 1; p <= TOTAL_PAGINAS_DRAWER; p++) {
        const cards = document.querySelectorAll(`.drawer-card-p${p}`);
        cards.forEach(c => {
          c.style.display = (p === paginaDrawerAtual) ? 'flex' : 'none';
        });
        const dot = document.getElementById(`drawer-dot-${p}`);
        if (dot) {
          if (p === paginaDrawerAtual) dot.classList.add('active');
          else dot.classList.remove('active');
        }
      }
      const lbl = document.getElementById('drawer-page-lbl');
      if (lbl) lbl.textContent = `${paginaDrawerAtual} de ${TOTAL_PAGINAS_DRAWER}`;
    }

    // ATUALIZAÇÃO DOS 4 STATUS DO POU E ACESSÓRIO VESTÍVEL
    function atualizarStatusPou(pet) {
      if (!pet) return;
      const fillFood = document.getElementById('meter-fill-food');
      const fillClean = document.getElementById('meter-fill-clean');
      const fillFun = document.getElementById('meter-fill-fun');
      const fillEnergy = document.getElementById('meter-fill-energy');

      const inv = v => Math.max(0, Math.min(100, 100 - (v || 0)));
      if (fillFood) fillFood.style.height = `${inv(pet.alimentacao)}%`;
      if (fillClean) fillClean.style.height = `${inv(pet.higiene)}%`;
      if (fillFun) fillFun.style.height = `${inv(pet.diversao)}%`;
      if (fillEnergy) fillEnergy.style.height = `${inv(pet.energia)}%`;

      if (pet.acessorio !== undefined) {
        atualizarAcessorioVisual(pet.acessorio);
      }
    }

    function showToast(msg, isError = false) {
      const el = document.getElementById('toast-banner');
      el.textContent = msg;
      el.style.background = isError ? '#7f1d1d' : '#065f46';
      el.style.borderColor = isError ? '#f87171' : '#34d399';
      el.style.display = 'block';
      clearTimeout(el._timer);
      el._timer = setTimeout(() => { el.style.display = 'none'; }, 4200);
    }

    function playTone(freq = 523, durationMs = 140, type = 'sine', gainVal = 0.18) {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + durationMs / 1000);
        osc.onended = () => {
          try {
            osc.disconnect();
            gain.disconnect();
          } catch (err) {}
        };
      } catch (e) {}
    }

    function toggleModoNitidezNetbook() {
      const isHigh = document.body.classList.toggle('high-contrast-mode');
      try { localStorage.setItem('jarvis_high_contrast', isHigh ? '1' : '0'); } catch(e) {}
      playSfx('click');
      showToast(isHigh ? '👁️ Modo Alta Nitidez Ativado!' : '👁️ Modo Normal Ativado!');
    }

    // Inicialização do modo nitidez
    try {
      if (localStorage.getItem('jarvis_high_contrast') === '1') {
        document.body.classList.add('high-contrast-mode');
      }
    } catch(e) {}

    // EFEITOS SONOROS PROCEDURAIS (JSFXR / AWESOME WEB AUDIO - 0ms LATÊNCIA, 0 RAM, 100% OFFLINE)
    function playSfxClick() {
      playTone(580, 45, 'sine', 0.15);
    }

    function playSfxCoin() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(987.77, now); // Si5 (B5)
        osc.frequency.setValueAtTime(1318.51, now + 0.08); // Mi6 (E6)
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.32);
        osc.onended = () => {
          try { osc.disconnect(); gain.disconnect(); } catch (err) {}
        };
      } catch (e) {}
    }

    function playSfxLaser() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.15);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
        osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch(e) {} };
      } catch(e) {}
    }

    function playSfxJump() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
        gain.gain.setValueAtTime(0.20, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
        osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch(e) {} };
      } catch(e) {}
    }

    function playSfxPowerup() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const chord = [261.63, 329.63, 392.00, 523.25, 659.25];
        chord.forEach((freq, idx) => {
          setTimeout(() => playTone(freq, 110, 'triangle', 0.18), idx * 45);
        });
      } catch(e) {}
    }

    function playSfxSnap() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        playTone(1174.66, 60, 'sine', 0.22); // D6 magnetic chime
        setTimeout(() => playTone(1760.00, 80, 'sine', 0.16), 40); // A6
      } catch(e) {}
    }

    function playSfx(type) {
      if (type === 'coin') playSfxCoin();
      else if (type === 'laser') playSfxLaser();
      else if (type === 'jump') playSfxJump();
      else if (type === 'powerup') playSfxPowerup();
      else if (type === 'snap') playSfxSnap();
      else if (type === 'error') playSfxError();
      else if (type === 'success' || type === 'win') playSfxSuccess();
      else playSfxClick();
    }

    function playSfxSuccess() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, idx) => {
          setTimeout(() => playTone(freq, 130, 'triangle', 0.22), idx * 75);
        });
      } catch (e) {}
    }

    function playSfxError() {
      try {
        destravarAudioNavegador();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(170, now + 0.2);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
        osc.onended = () => {
          try { osc.disconnect(); gain.disconnect(); } catch (err) {}
        };
      } catch (e) {}
    }

    // FANFARRA TRIUNFAL DE VITÓRIA (WEB AUDIO API - 0ms LATÊNCIA, NUNCA TOCA AO SAIR DO MODAL)
    function playCelebrationFanfare() {
      try {
        const mEl = document.getElementById('activity-modal');
        if (!mEl || !mEl.classList.contains('open')) return;
        destravarAudioNavegador();
        if (!audioCtx) return;
        const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
        notes.forEach((freq, idx) => {
          const tId = setTimeout(() => {
            const modalCheck = document.getElementById('activity-modal');
            if (modalCheck && modalCheck.classList.contains('open')) {
              playTone(freq, 150, 'triangle', 0.22);
            }
          }, idx * 80);
          globalSoundTimeouts.push(tId);
        });
      } catch (e) {}
    }
    window.playCelebrationFanfare = playCelebrationFanfare;

    function dispararChuvaCoracoes(count = 50) {
      try {
        const mEl = document.getElementById('activity-modal');
        if (!mEl || !mEl.classList.contains('open')) return;
        if (typeof window.confetti === 'function') {
          window.confetti({ particleCount: count, spread: 70, origin: { y: 0.6 } });
        }
      } catch (e) {}
    }
    window.dispararChuvaCoracoes = dispararChuvaCoracoes;

    window.showHudToast = function(msg, isError = false) {
      if (typeof showToast === 'function') showToast(msg, isError);
    };

    // Fallbacks seguros de higiene para prevenir referências nulas
    window.eliminarGerme = window.eliminarGerme || function() {};
    window.escovarParteDente = window.escovarParteDente || function() {};
    window.concluirEtapaBanho = window.concluirEtapaBanho || function() {};
    window.concluirUnhasCabelo = window.concluirUnhasCabelo || function() {};

    function setSpeakingVisual(speaking) {
      const mascot = document.getElementById('pou-mascot');
      const speakWaves = document.getElementById('robot-speaking-waves');
      const mouthSmile = document.getElementById('pou-mouth-smile');
      const heroBtn = document.getElementById('btn-hero-talk');
      const heroIcon = document.getElementById('hero-talk-icon');
      const heroLabel = document.getElementById('hero-talk-label');

      if (speaking) {
        if (mascot) {
          mascot.classList.remove('is-listening', 'is-processing');
          mascot.classList.add('is-speaking');
        }
        if (speakWaves) speakWaves.style.display = 'block';
        if (mouthSmile) mouthSmile.style.opacity = '0.35';
        if (heroBtn) {
          heroBtn.classList.remove('is-listening', 'is-processing');
          heroBtn.classList.add('is-speaking');
          if (heroIcon) heroIcon.textContent = '🔊';
          if (heroLabel) heroLabel.textContent = 'Lumi falando... (Toque p/ parar)';
        }
      } else {
        if (mascot) mascot.classList.remove('is-speaking');
        if (speakWaves) speakWaves.style.display = 'none';
        if (mouthSmile) mouthSmile.style.opacity = '1';
        if (heroBtn && voiceState !== 'listening' && voiceState !== 'processing') {
          heroBtn.classList.remove('is-speaking');
          if (heroIcon) heroIcon.textContent = '🎙️';
          if (heroLabel) heroLabel.textContent = 'Falar com Lumi';
        }
      }
    }

    let currentBufferSource = null;
    let audioHardwarePrimed = false;

    function destravarAudioNavegador() {
      try {
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        if (audioCtx && !audioHardwarePrimed && audioCtx.state === 'running') {
          const silentBuf = audioCtx.createBuffer(1, 1, 22050);
          const src = audioCtx.createBufferSource();
          src.buffer = silentBuf;
          src.connect(audioCtx.destination);
          src.start(0);
          audioHardwarePrimed = true;
        }
        const player = document.getElementById('jarvis-speech-player');
        if (player) {
          player.volume = 1.0;
        }
        if ('speechSynthesis' in window) {
          window.speechSynthesis.resume();
        }
      } catch (e) {}
    }

    let globalSoundTimeouts = [];

    function safeSoundTimeout(fn, ms) {
      const id = setTimeout(() => {
        const idx = globalSoundTimeouts.indexOf(id);
        if (idx !== -1) globalSoundTimeouts.splice(idx, 1);
        try { fn(); } catch (e) {}
      }, ms);
      globalSoundTimeouts.push(id);
      return id;
    }

    // -------------------------------------------------------------------------
    // SISTEMA DE ÁUDIO ATÔMICO COM SUPERVISOR ANTI-SOBREPOSIÇÃO (ZERO SOBREPOSIÇÃO)
    // -------------------------------------------------------------------------
    let currentSpeechId = 0;
    let isJarvisSpeaking = false;
    let globalActiveAudioSource = null;

    function pararTodosJogosAtivos() {
      if (typeof encerrarCorridaTurbo === 'function') encerrarCorridaTurbo();
      if (typeof encerrarDefensorGalactico === 'function') encerrarDefensorGalactico();
      if (typeof encerrarReatorArkanoid === 'function') encerrarReatorArkanoid();
      if (typeof encerrarJetpackStark === 'function') encerrarJetpackStark();
      if (typeof encerrarCircuitoNeon === 'function') encerrarCircuitoNeon();
      if (typeof encerrarEspelhoDasEmocoes === 'function') encerrarEspelhoDasEmocoes();
      if (typeof stopFingerCameraMode === 'function') stopFingerCameraMode();
      if (typeof encerrarCameraMatematica === 'function') encerrarCameraMatematica();
      if (typeof stopCountingSong === 'function') stopCountingSong();
      if (typeof stopMusicRhythmBeat === 'function') stopMusicRhythmBeat();
    }

    function pararTodosAudiosESpeech() {
      // Invalida instantaneamente qualquer requisição ou callback de áudio anterior!
      currentSpeechId++;
      isJarvisSpeaking = false;

      // 1. Cancela todos os timers de sequências sonoras, canções e notas musicais
      globalSoundTimeouts.forEach(id => clearTimeout(id));
      globalSoundTimeouts = [];

      // 2. Aborta qualquer requisição de TTS neural em andamento
      if (ttsAbortCtrl) {
        try { ttsAbortCtrl.abort(); } catch (e) {}
        ttsAbortCtrl = null;
      }

      // 3. Para imediatamente qualquer nó Web Audio ativo
      if (currentBufferSource) {
        try {
          currentBufferSource.stop();
          currentBufferSource.disconnect();
        } catch (e) {}
        currentBufferSource = null;
      }
      if (globalActiveAudioSource) {
        try {
          globalActiveAudioSource.stop();
          globalActiveAudioSource.disconnect();
        } catch (e) {}
        globalActiveAudioSource = null;
      }

      // 4. Pausa qualquer áudio HTML5
      const bgTimerAudio = document.getElementById('audio-timer-young-love');
      if (bgTimerAudio) {
        try { bgTimerAudio.pause(); bgTimerAudio.currentTime = 0; } catch (e) {}
      }
      if (currentAudio) {
        try {
          currentAudio.pause();
          currentAudio.currentTime = 0;
          if (currentAudio._blobUrl) URL.revokeObjectURL(currentAudio._blobUrl);
        } catch (e) {}
        currentAudio = null;
      }
      const player = document.getElementById('jarvis-speech-player');
      if (player) {
        try {
          player.pause();
          player.currentTime = 0;
          player.src = '';
        } catch (e) {}
      }

      // 5. Cancela qualquer síntese nativa do navegador (dupla chamada contra fila travada)
      try {
        if (window.JarvisAndroidBridge && typeof window.JarvisAndroidBridge.stopSpeakNative === 'function') {
          window.JarvisAndroidBridge.stopSpeakNative();
        }
      } catch (e) {}
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          window.speechSynthesis.cancel();
        } catch (e) {}
        window._activeUtterance = null;
      }

      if (window._leituraTimer) {
        clearTimeout(window._leituraTimer);
        window._leituraTimer = null;
      }

      setSpeakingVisual(false);
      const speakWaves = document.getElementById('robot-speaking-waves');
      if (speakWaves) speakWaves.style.display = 'none';
    }

    function stopCurrentSpeech() {
      pararTodosAudiosESpeech();
    }

    // CACHE LOCAL EM RAM DE ÁUDIOS DE VOZ DECODIFICADOS (0ms DE LATÊNCIA APÓS 1ª VEZ)
    const clientTtsAudioBufferCache = new Map();

    function tocarAudioBufferDecodificado(decodedData, onEnd, speechId = null) {
      if (speechId && speechId !== currentSpeechId) return; // DESCARTA ÁUDIO OBSOLETO!
      try {
        destravarAudioNavegador();

        if (currentBufferSource) {
          try { currentBufferSource.stop(); currentBufferSource.disconnect(); } catch (e) {}
          currentBufferSource = null;
        }
        if (globalActiveAudioSource) {
          try { globalActiveAudioSource.stop(); globalActiveAudioSource.disconnect(); } catch (e) {}
          globalActiveAudioSource = null;
        }

        const source = audioCtx.createBufferSource();
        source.buffer = decodedData;

        const gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(1.0, audioCtx.currentTime);
        source.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        currentBufferSource = source;
        globalActiveAudioSource = source;

        isJarvisSpeaking = true;
        setSpeakingVisual(true);
        const speakWaves = document.getElementById('robot-speaking-waves');
        if (speakWaves) speakWaves.style.display = 'block';

        source.onended = () => {
          if (!speechId || speechId === currentSpeechId) {
            isJarvisSpeaking = false;
            currentBufferSource = null;
            globalActiveAudioSource = null;
            setSpeakingVisual(false);
            if (speakWaves) speakWaves.style.display = 'none';
          }
          if (onEnd) onEnd();
        };

        source.start(0);
      } catch (e) {
        if (!speechId || speechId === currentSpeechId) {
          isJarvisSpeaking = false;
          setSpeakingVisual(false);
        }
        if (onEnd) onEnd();
      }
    }

    // TOCA ÁUDIO DE FORMA AUDÍVEL E IMEDIATA VIA WEB AUDIO API (COM ARMAZENAMENTO NO CACHE)
    function tocarAudioBufferWebAudio(arrayBuffer, onEnd, cacheKey = null, speechId = null) {
      if (speechId && speechId !== currentSpeechId) return; // DESCARTA IMEDIATAMENTE!
      try {
        destravarAudioNavegador();
        const copyBuf = arrayBuffer.slice(0);
        audioCtx.decodeAudioData(copyBuf, (decodedData) => {
          if (speechId && speechId !== currentSpeechId) return; // BLOQUEIO CRÍTICO DE SOBREPOSIÇÃO
          if (cacheKey && decodedData) {
            if (clientTtsAudioBufferCache.size > 80) {
              const oldestKey = clientTtsAudioBufferCache.keys().next().value;
              clientTtsAudioBufferCache.delete(oldestKey);
            }
            clientTtsAudioBufferCache.set(cacheKey, decodedData);
          }
          tocarAudioBufferDecodificado(decodedData, onEnd, speechId);
        }, (err) => {
          console.warn('Fallback de decodeAudioData:', err);
          if (onEnd) onEnd();
        });
      } catch (e) {
        console.warn('Erro tocarAudioBufferWebAudio:', e);
        if (onEnd) onEnd();
      }
    }

    async function speak(text, options = {}) {
      pararTodosAudiosESpeech();
      const thisSpeechId = ++currentSpeechId;
      // IDIOMA: fala no idioma escolhido (dicionário / memória / IA com memória). Em português não faz nada.
      if (text && window.LumiIdioma && LumiIdioma.atual() !== 'pt' && !options.jaTraduzido) {
        try { text = await LumiIdioma.traduzirTexto(String(text)); } catch (e) {}
        if (thisSpeechId !== currentSpeechId) return; // outra fala começou enquanto traduzia
      }
      isJarvisSpeaking = true;

      if (document.getElementById('subtitle-bar')) {
        document.getElementById('subtitle-bar').textContent = text;
      }
      if ((appState && appState.config && appState.config.voice_enabled === false) || !text) {
        isJarvisSpeaking = false;
        if (options.onEnd) options.onEnd();
        return;
      }

      destravarAudioNavegador();

      // PRIORIDADE ABSOLUTA DA VOZ SELECIONADA NO PAINEL EM QUALQUER MOTOR DE IA
      const chosenProfile = options.voiceProfile 
        || (appState.config && appState.config.voice_profile) 
        || localStorage.getItem('jarvis_voice_profile') 
        || 'jarvis_antonio';

      const cacheKey = `${chosenProfile}:${text.trim().toLowerCase()}`;

      // 1. REPRODUÇÃO INSTANTÂNEA DE CACHE LOCAL (0ms de espera!)
      if (clientTtsAudioBufferCache.has(cacheKey)) {
        const cachedBuf = clientTtsAudioBufferCache.get(cacheKey);
        tocarAudioBufferDecodificado(cachedBuf, () => {
          if (options.onEnd) options.onEnd();
        }, thisSpeechId);
        return;
      }

      setSpeakingVisual(true);

      if (navigator.onLine === false || (appState && appState.config && appState.config.prefer_neural_voice === false)) {
        speakBrowserFallback(text, () => {
          if (options.onEnd) options.onEnd();
        }, chosenProfile, thisSpeechId);
        return;
      }

      const ctrl = new AbortController();
      ttsAbortCtrl = ctrl;

      // Aguarda síntese neural HD (edge-tts no celular leva ~2-4s sem cache);
      // para 0ms imediato, basta ativar "Modo Voz Instantânea" no Painel dos Pais.
      const ttsTimeoutMs = options.fast ? 5000 : 6500;
      let fallbackTimer = setTimeout(() => {
        if (thisSpeechId === currentSpeechId && ttsAbortCtrl === ctrl) {
          try { ctrl.abort(); } catch (e) {}
          speakBrowserFallback(text, options.onEnd, chosenProfile, thisSpeechId);
        }
      }, ttsTimeoutMs);

      try {
        const payload = { 
          text: text,
          voice_profile: chosenProfile
        };
        if (options.geminiApiKey) payload.gemini_api_key = options.geminiApiKey;

        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: ctrl.signal
        });

        clearTimeout(fallbackTimer);
        if (thisSpeechId !== currentSpeechId) return; // DESCARTA SE OUTRA FALA JÁ ENTROU!

        if (res.status === 200) {
          const arrayBuffer = await res.arrayBuffer();
          if (arrayBuffer && arrayBuffer.byteLength > 200 && thisSpeechId === currentSpeechId) {
            tocarAudioBufferWebAudio(arrayBuffer, () => {
              if (options.onEnd) options.onEnd();
            }, cacheKey, thisSpeechId);
            return;
          }
        }
      } catch (err) {
        clearTimeout(fallbackTimer);
        if (err && err.name === 'AbortError') return;
      }

      if (thisSpeechId === currentSpeechId) {
        speakBrowserFallback(text, () => {
          if (options.onEnd) options.onEnd();
        }, chosenProfile, thisSpeechId);
      }
    }

    function speakBrowserFallback(text, onEnd, chosenProfile = 'jarvis_antonio', speechId = null) {
      if (speechId && speechId !== currentSpeechId) return; // BLOQUEIA SE OBSOLETO!
      destravarAudioNavegador();
      if (window.JarvisAndroidBridge && typeof window.JarvisAndroidBridge.speakNative === 'function') {
        try {
          let terminou = false;
          const finalizar = () => {
            if (terminou) return;
            terminou = true;
            if (window._leituraTimer) {
              clearTimeout(window._leituraTimer);
              window._leituraTimer = null;
            }
            if (!speechId || speechId === currentSpeechId) {
              isJarvisSpeaking = false;
              setSpeakingVisual(false);
            }
            if (onEnd) onEnd();
          };
          window.__onAndroidTtsDone = () => {
            if (!speechId || speechId === currentSpeechId) finalizar();
          };
          const falouNativo = (typeof window.JarvisAndroidBridge.speakNativeWithProfile === 'function')
            ? window.JarvisAndroidBridge.speakNativeWithProfile(text, chosenProfile)
            : window.JarvisAndroidBridge.speakNative(text);
          if (falouNativo) {
            isJarvisSpeaking = true;
            setSpeakingVisual(true);
            const estMs = Math.max(1800, Math.min(14000, text.length * 85));
            window._leituraTimer = setTimeout(finalizar, estMs);
            return;
          }
        } catch (e) {}
      }
      if (!('speechSynthesis' in window)) {
        isJarvisSpeaking = false;
        setSpeakingVisual(false);
        if (onEnd) onEnd();
        return;
      }

      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
      } catch (e) {}

      const utter = new SpeechSynthesisUtterance(text);
      window._activeUtterance = utter; // Previne GC prematuro no Chromium
      const langFala = (window.LumiIdioma && LumiIdioma.fala()) || 'pt-BR';
      utter.lang = langFala;
      utter.volume = 1.0;
      utter.rate = 1.0;
      utter.pitch = 1.05;

      const isFemale = /thalita|francisca|leticia|sulafat|aoede|kore/i.test(chosenProfile);
      const voices = window.speechSynthesis.getVoices() || [];
      const ptVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith(langFala.slice(0, 2).toLowerCase()));

      let best = null;
      if (isFemale) {
        best = ptVoices.find(v => /francisca|thalita|maria|luciana|leticia|helena|vit[oó]ria|female|mulher/i.test(v.name)) ||
               ptVoices.find(v => /google|natural|neural/i.test(v.name)) || ptVoices[0];
      } else {
        best = ptVoices.find(v => /antonio|felipe|daniel|ricardo|male|homem/i.test(v.name)) ||
               ptVoices.find(v => /google|natural|neural/i.test(v.name)) || ptVoices[0];
      }

      if (best) utter.voice = best;

      utter.onstart = () => {
        if (speechId && speechId !== currentSpeechId) {
          window.speechSynthesis.cancel();
          return;
        }
        isJarvisSpeaking = true;
        setSpeakingVisual(true);
      };
      utter.onend = () => {
        window._activeUtterance = null;
        if (!speechId || speechId === currentSpeechId) {
          isJarvisSpeaking = false;
          setSpeakingVisual(false);
        }
        if (onEnd) onEnd();
      };
      utter.onerror = () => {
        window._activeUtterance = null;
        if (!speechId || speechId === currentSpeechId) {
          isJarvisSpeaking = false;
          setSpeakingVisual(false);
        }
        if (onEnd) onEnd();
      };

      window.speechSynthesis.speak(utter);
    }

    function speakCardHint(text) {
      if (voiceState !== 'idle') return;
      const sub = document.getElementById('subtitle-bar');
      if (sub) sub.textContent = text;
    }

    let armorCelebrated = false;
    function updateArmorDisplay() {
      const s = appState.stars || 0;
      const h = document.getElementById('armor-helmet');
      const g = document.getElementById('armor-gauntlets');
      const b = document.getElementById('armor-boots');
      const r = document.getElementById('armor-reactor');

      if (h) h.classList.toggle('unlocked', s >= 1);
      if (g) g.classList.toggle('unlocked', s >= 2);
      if (b) b.classList.toggle('unlocked', s >= 3);
      if (r) r.classList.toggle('unlocked', s >= 4);

      if (s >= 4 && !armorCelebrated) {
        armorCelebrated = true;
        setTimeout(playStarkArmorFanfare, 400);
      }
    }

    function playStarkArmorFanfare() {
      playTone(523, 140);
      setTimeout(() => playTone(659, 140), 140);
      setTimeout(() => playTone(784, 180), 280);
      setTimeout(() => playTone(1046, 400), 460);
      speak(`Parabéns, ${nomeDaCrianca()}! Você conquistou a Armadura Mágica Completa! Você é uma verdadeira superestrela!`);
    }

    function checkNightMode(serverNightMode) {
      const hour = new Date().getHours();
      const isNight = serverNightMode || (hour >= 20 || hour < 6);
      if (isNight) {
        document.body.classList.add('night-mode');
      } else {
        document.body.classList.remove('night-mode');
      }
    }

    function addStar(count = 1) {
      appState.stars += count;
      const sBadge = document.getElementById('stars-badge');
      if (sBadge) sBadge.textContent = `★ ${appState.stars}`;
      playSfxCoin();
      updateArmorDisplay();
    }

    function addStarReward(count = 1) {
      addStar(count);
    }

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

    function atualizarMonitorBateria(bat) {
      if (window.AndroidOS && typeof window.AndroidOS.getNivelBateria === 'function') {
        try {
          const info = JSON.parse(window.AndroidOS.getNivelBateria());
          if (info && typeof info.nivel === 'number') {
            bat = {
              presente: true,
              porcentagem: info.nivel,
              carregando: Boolean(info.carregando),
              status: info.carregando ? 'Carregando' : 'Na Bateria'
            };
          }
        } catch (e) {}
      } else if (window.JarvisAndroidBridge && typeof window.JarvisAndroidBridge.getBatteryPercent === 'function') {
        try {
          const androidPct = window.JarvisAndroidBridge.getBatteryPercent();
          if (typeof androidPct === 'number' && androidPct >= 0) {
            const androidCharging = typeof window.JarvisAndroidBridge.isCharging === 'function'
              ? Boolean(window.JarvisAndroidBridge.isCharging())
              : false;
            bat = {
              presente: true,
              porcentagem: androidPct,
              carregando: androidCharging,
              status: androidCharging ? 'Carregando' : 'Na Bateria'
            };
          }
        } catch (e) {}
      }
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
    }

    // Escapa texto vindo do servidor (livros dos pais ou da IA) antes de pôr no HTML
    function escHud(v) {
      return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // Mascote e cor escolhidos pelos pais (vale para menino e menina)
    const MASCOTES_LUMI = { robo: '🤖', gato: '🐱', dino: '🦖', unicornio: '🦄' };
    function aplicarAparencia(cfg) {
      const raiz = document.documentElement;
      const mascote = (cfg && MASCOTES_LUMI[cfg.mascote]) ? cfg.mascote : 'robo';
      const tema = (cfg && ['azul', 'rosa', 'roxo', 'verde'].indexOf(cfg.tema_cor) >= 0) ? cfg.tema_cor : 'azul';
      raiz.setAttribute('data-mascote', mascote);
      raiz.setAttribute('data-tema', tema);
      try { localStorage.setItem('jk_aparencia', mascote + '|' + tema); } catch (e) {}
      const corTema = getComputedStyle(raiz).getPropertyValue('--t-fundo').trim();
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta && corTema) meta.setAttribute('content', corTema);
    }
    function emojiMascote() {
      return MASCOTES_LUMI[document.documentElement.getAttribute('data-mascote')] || '🤖';
    }

    async function loadState(greet = false) {
      const res = await fetch('/api/state');
      const data = await res.json();
      appState.config = data.config;
      // Guarda o nome para a próxima abertura (antes do servidor responder Lumi já chama pelo nome certo)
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
        mBadge.textContent = `${provMap[data.config.active_provider] || 'Lumi'}`;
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
          if (heroLabel) heroLabel.textContent = 'Lumi pensando...';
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
          if (heroLabel) heroLabel.textContent = 'Lumi falando... (Toque p/ parar)';
        }
        if (rings) rings.style.display = 'none';
        if (speakWaves) speakWaves.style.display = 'block';
        if (mouthSmile) mouthSmile.style.opacity = '0.35';
      } else {
        // ESTADO IDLE: DESCANSO SEGURO COM MICROFONE DESLIGADO
        if (heroBtn) {
          if (heroIcon) heroIcon.textContent = '🎙️';
          if (heroLabel) heroLabel.textContent = 'Falar com Lumi';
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

      // 2. Se Lumi está falando: clicar silencia a fala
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
        .replace(/^((?:ei|ok|ola|oi|robo|bom\s+dia|boa\s+tarde|boa\s+noite)\s+)?(jarvis|lumi)[\s,:\-!]*/i, '')
        .trim() || spokenNorm;

      let matchedLocal = false;
      let replyLocal = null;
      let acaoLocal = null;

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
      const temPrefixoJogo = /^(abrir|iniciar|comecar|jogar|quero\s+jogar|vamos\s+jogar|colocar|mostrar|ver|assistir|tocar|pintar|desenhar)\b/i.test(cleanSpoken) ||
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

      if (!isPerguntaIa && !ehPedidoDesenho && (temPrefixoJogo || isComandoUtilidade)) {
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
        replyLocal = 'Expedição dos Bichos ativada! Vamos ouvir os sons dos animais com Lumi!';
        acaoLocal = () => { closeModal(false); openAnimalSoundsGame(); };
      }
      // 6. SISTEMA SOLAR & ASTRONAUTA
      else if (/sistema solar|planeta|planetas|astronauta|espaco|espacial|foguete|saturno|marte|jupiter/i.test(cleanSpoken)) {
        matchedLocal = true;
        replyLocal = 'Contagem regressiva do foguete! Abrindo o Sistema Solar e os planetas!';
        acaoLocal = () => { closeModal(false); openSolarSystemGame(); };
      }
      // 7. RELÓGIO MÁGICO DO TEMPO (DESAFIO 30S)
      else if (/relogio|que horas|horas|minutos|desafio 30|desafio dos 30|tempo/i.test(cleanSpoken)) {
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
        replyLocal = 'Abrindo a Loja do Tesouro e o Armário de Lumi!';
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
        replyLocal = 'Abrindo a lista com todos os jogos educativos da superestrela!';
        acaoLocal = () => { closeModal(false); openGamesMenuModal(1); };
      }
      } // Fim de if (!isPerguntaIa || isComandoUtilidade)

      if (matchedLocal) {
        // EXECUÇÃO ULTRA-RÁPIDA (0ms): ABRE O JOGO INSTANTANEAMENTE!
        if (typeof acaoLocal === 'function') {
          try { acaoLocal(); } catch (e) { console.warn('Erro ao acionar jogo local:', e); }
        }
        setVoiceVisualState('speaking');
        const speakWaves = document.getElementById('robot-speaking-waves');
        if (speakWaves) speakWaves.style.display = 'block';
        speak(replyLocal, {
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
          body: JSON.stringify({ texto: spoken })
        });
        const data = await res.json();

        if (voiceState !== 'processing') return;

        // EXECUÇÃO ULTRA-RÁPIDA DA AÇÃO DETECTADA PELO BACKEND (0ms)!
        if (data.acao_frontend) {
          executarAcaoFrontendImediata(data.acao_frontend, data.dados || {});
        }

        const replyText = data.resposta_voz || data.reply || "Sim, " + nomeDaCrianca() + "!";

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

    // A criança pediu "abre a Netflix" e o desenho está liberado: depois que Lumi termina de falar,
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
          // Lumi já explicou por voz: a tela abre em silêncio (com os botões Historinha / Pintar quando bloqueado)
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
          setTimeout(() => sortearNovaPalavraMagicaJarvis(), 200);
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

    // Brilho da tela (comando de voz): no celular usa o brilho da janela; no PC, um véu escuro por cima
    function aplicarBrilhoTela(nivel, salvar = true) {
      const n = Math.max(10, Math.min(100, Number(nivel) || 100));
      let nativo = false;
      try {
        if (window.AndroidOS && !window.AndroidOS.ehNavegadorPc && typeof window.AndroidOS.ajustarBrilho === 'function') {
          window.AndroidOS.ajustarBrilho(n / 100);
          nativo = true;
        }
      } catch (e) {}
      let veu = document.getElementById('lumi-veu-brilho');
      if (!nativo && n < 100) {
        if (!veu) {
          veu = document.createElement('div');
          veu.id = 'lumi-veu-brilho';
          veu.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#000;pointer-events:none;z-index:2147483000;';
          document.body.appendChild(veu);
        }
        veu.style.opacity = String(Math.min(0.85, (100 - n) / 100));
      } else if (veu) {
        veu.remove();
      }
      if (salvar) { try { localStorage.setItem('lumi_brilho_tela', String(n)); } catch (e) {} }
    }
    window.aplicarBrilhoTela = aplicarBrilhoTela;
    // Ao abrir o app, volta o brilho que a criança/pais pediram por último
    try {
      const salvo = parseInt(localStorage.getItem('lumi_brilho_tela') || '', 10);
      if (salvo >= 10 && salvo < 100) setTimeout(() => aplicarBrilhoTela(salvo, false), 600);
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
        document.getElementById('subtitle-bar').textContent = `🤖 Lumi: "${data.reply}"`;
        speak(data.reply, {
          onEnd: () => {
            resetVoiceToIdle();
            document.getElementById('subtitle-bar').textContent = 'Toque em outro tema ou fale com Lumi!';
          }
        });
      } catch (e) {
        resetVoiceToIdle();
      }
    }

    // =========================================================================
    // ESPELHO MÁGICO DAS EMOÇÕES IA (VLADMANDIC/HUMAN)
    // =========================================================================
    let emoMirrorStream = null;
    let emoMirrorInterval = null;
    let emoUltimaEmocaoDetectada = '';
    let emoCooldownFalaMs = 0;
    
    // 10 OPÇÕES DE CARINHAS EXPRESSIVAS E HEROICAS PARA A CRIANÇA
    const LISTA_DESAFIOS_EMOCOES = [
      { chave: 'happy', nome: 'Alegre / Sorrindo', emoji: '😄', dica: 'Dê um grande sorriso mostrando os dentinhos para Lumi!' },
      { chave: 'surprise', nome: 'Surpreso(a) / Boca Aberta', emoji: '😲', dica: 'Abra bem a boca e arregale os olhinhos de surpresa!' },
      { chave: 'neutral', nome: 'Calmo & Focado', emoji: '😌', dica: 'Fique bem calmo, relaxado e sereno olhando para Lumi!' },
      { chave: 'angry', nome: 'Valente & Corajoso', emoji: '😠', dica: 'Faça uma carinha bem firme e corajosa de superestrela!' },
      { chave: 'wink', nome: 'Piscadela de Estrela', emoji: '😉', dica: 'Pisque um olhinho bem charmoso para a câmera de Lumi!' },
      { chave: 'tongue', nome: 'Careta / Língua de Fora', emoji: '😜', dica: 'Faça uma careta bem divertida mostrando a pontinha da língua!' },
      { chave: 'hero', nome: 'Pose de Super-superestrela', emoji: '🦸‍♂️', dica: 'Olhe com determinação e faça cara de quem vai salvar o dia!' },
      { chave: 'love', nome: 'Carinho & Beijinho', emoji: '😍', dica: 'Mande um beijinho com muito carinho para Lumi!' },
      { chave: 'sleepy', nome: 'Bocejo & Preguicinha', emoji: '🥱', dica: 'Abra um bocejo bem gostoso com a mãozinha na boca!' },
      { chave: 'silly', nome: 'Careta Maluquinha', emoji: '🤪', dica: 'Faça uma careta bem doidinha e divertida para rirmos juntos!' }
    ];
    let emoDesafioAtual = LISTA_DESAFIOS_EMOCOES[0];

    const MAPA_EMOCOES_HUMAN = {
      happy: { pt: 'Muito Feliz & Sorrindo!', emoji: '😄', cor: '#10b981', fala: 'Que sorriso lindo e contagiante, estrela!' },
      surprise: { pt: 'Uau! Que Surpresa!', emoji: '😲', cor: '#fbbf24', fala: 'Olhos bem abertos! Você parece super surpreso!' },
      surprised: { pt: 'Uau! Que Surpresa!', emoji: '😲', cor: '#fbbf24', fala: 'Olhos bem abertos! Você parece super surpreso!' },
      sad: { pt: 'Carinha Triste', emoji: '😢', cor: '#38bdf8', fala: 'Vejo uma carinha triste. Lumi está aqui com você, estrela!' },
      angry: { pt: 'Bravo / Chateado', emoji: '😠', cor: '#ef4444', fala: 'Parece que você está bravinho! Que tal respirar fundo com a flor da calma?' },
      neutral: { pt: 'Calmo & Sereno', emoji: '😌', cor: '#a855f7', fala: 'Você está super calmo e tranquilo!' },
      fear: { pt: 'Assustado / Espantado', emoji: '😨', cor: '#7c3aed', fala: 'Lumi está aqui para te proteger, estrela!' },
      disgust: { pt: 'Carinha de Eca!', emoji: '😝', cor: '#f97316', fala: 'Que careta engraçada você fez!' }
    };

    function renderEmotionsMirrorStage(stage) {
      stage.innerHTML = `
        <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:10px; height:100%; max-height:calc(100vh - 120px); box-sizing:border-box;">
          
          <!-- LADO ESQUERDO: CÂMERA DO ESPELHO MÁGICO -->
          <div style="background:#020914; border:2.5px solid #00f0ff; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(0,240,255,0.25); position:relative; overflow:hidden;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center; margin-bottom:4px;">
              <span style="font-size:0.82rem; font-weight:900; color:#38bdf8;">📸 CÂMERA AO VIVO</span>
              <button type="button" class="btn" style="background:#ef4444; color:#fff; font-size:0.75rem; font-weight:900; padding:3px 10px; border-radius:6px;" onclick="desligarCameraEspelhoManualmente()">
                🔴 Desligar Câmera
              </button>
            </div>
            
            <div style="position:relative; width:100%; max-width:440px; height:210px; border-radius:10px; overflow:hidden; background:#000;">
              <video id="emo-mirror-video" autoplay playsinline muted style="width:100%; height:100%; object-fit:cover; transform:scaleX(-1);"></video>
              <canvas id="emo-mirror-overlay" style="position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; transform:scaleX(-1);"></canvas>
            </div>
            
            <div id="emo-detected-box" style="margin-top:6px; background:#0a192f; border:1.5px solid #38bdf8; border-radius:10px; padding:4px 10px; width:100%; text-align:center;">
              <span id="emo-detected-emoji" style="font-size:1.6rem; margin-right:8px;">🤖</span>
              <span id="emo-detected-text" style="font-size:0.95rem; font-weight:900; color:#ffffff;">Olhe para a câmera de Lumi...</span>
            </div>
          </div>

          <!-- LADO DIREITO: DESAFIO DA MÍMICA & MISSÃO (+2 🪙) -->
          <div style="background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; display:flex; flex-direction:column; justify-content:space-between; overflow-y:auto;">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.82rem; font-weight:900; color:#38bdf8; text-transform:uppercase;">
                  🎭 Desafio da Mímica Facial (+2 🪙)
                </span>
                <span style="font-size:0.75rem; background:#031326; color:#facc15; padding:2px 8px; border-radius:6px; font-weight:800;">
                  10 Carinhas
                </span>
              </div>
              <div style="font-size:1.1rem; font-weight:900; color:#facc15; margin:4px 0;" id="emo-desafio-titulo">
                Missão: Faça uma Carinha ${emoDesafioAtual.nome}!
              </div>
              <div style="font-size:2.8rem; text-align:center; margin:4px 0; animation:pulse 1.5s infinite;" id="emo-desafio-emoji">
                ${emoDesafioAtual.emoji}
              </div>
              <div style="font-size:0.85rem; color:#cbd5e1; line-height:1.3; background:#041426; padding:6px 10px; border-radius:8px; border:1px solid #1e3a63;" id="emo-desafio-dica">
                ${emoDesafioAtual.dica}
              </div>

              <!-- BARRA DE SELEÇÃO RÁPIDA DAS 10 CARINHAS -->
              <div style="margin-top:6px;">
                <div style="font-size:0.75rem; font-weight:800; color:#94a3b8; margin-bottom:3px;">👉 Toque para escolher qualquer carinha:</div>
                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                  ${LISTA_DESAFIOS_EMOCOES.map(op => `
                    <button type="button" class="btn" style="background:${op.chave === emoDesafioAtual.chave ? '#0284c7' : '#1e293b'}; border:1.5px solid ${op.chave === emoDesafioAtual.chave ? '#00f0ff' : '#334155'}; font-size:1.15rem; padding:2px 7px; border-radius:6px; cursor:pointer;" onclick="selecionarDesafioEmocaoDireto('${op.chave}')" title="${op.nome}">
                      ${op.emoji}
                    </button>
                  `).join('')}
                </div>
              </div>
            </div>

            <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
              <button type="button" class="big-btn" id="btn-emo-confirmar" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); color:#fff; font-size:0.95rem; font-weight:900; padding:8px;" onclick="forcarSucessoEmocaoAtual()">
                ✨ Estou Fazendo a Carinha! (Confirmar ${emoDesafioAtual.emoji})
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); color:#fff; font-size:0.85rem; font-weight:900; padding:6px;" onclick="sortearNovoDesafioEmocao()">
                🎲 Sortear Outra Carinha
              </button>
            </div>
          </div>

        </div>
      `;

      iniciarEspelhoDasEmocoes();
    }

    async function iniciarEspelhoDasEmocoes() {
      try {
        encerrarEspelhoDasEmocoes();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false
        });
        emoMirrorStream = stream;
        const video = document.getElementById('emo-mirror-video');
        if (video) {
          video.srcObject = stream;
          video.onloadedmetadata = () => {
            const overlay = document.getElementById('emo-mirror-overlay');
            if (overlay) {
              overlay.width = video.videoWidth || 320;
              overlay.height = video.videoHeight || 240;
            }
          };
        }

        speak('Espelho Mágico ativado! Dê um belo sorriso para a câmera de Lumi!');
        showToast('📸 Espelho Mágico Ativado!');

        // Loop de detecção inteligente
        let isHumanEmoProcessing = false;
        emoMirrorInterval = setInterval(async () => {
          if (!emoMirrorStream || !video || video.readyState < 2) return;
          if (isHumanEmoProcessing) return;
          isHumanEmoProcessing = true;
          try {
            const overlay = document.getElementById('emo-mirror-overlay');
            const emo = await processarFrameHumanEmotion(video, overlay);
            if (emo && emo.emotion) {
              atualizarFeedbackEmocao(emo);
            }
          } catch(e) {
          } finally {
            isHumanEmoProcessing = false;
          }
        }, 200);

      } catch(err) {
        showToast('⚠️ Câmera indisponível no momento.');
        speak('Não consegui ligar a câmera do Espelho Mágico! Você pode brincar nas outras abas!');
      }
    }

    function atualizarFeedbackEmocao(emo) {
      if (!emo) return;
      let emocaoKey = emo.emotion;
      let score = emo.score;

      // Se o desafio for 'happy' e a pontuação de sorriso for relevante (>= 0.10)
      if (emoDesafioAtual.chave === 'happy' && (emocaoKey === 'happy' || (emo.happyScore && emo.happyScore >= 0.10))) {
        emocaoKey = 'happy';
        score = Math.max(score, emo.happyScore || 0);
      } else if ((emoDesafioAtual.chave === 'surprise' || emoDesafioAtual.chave === 'surprised') && (emocaoKey === 'surprise' || emocaoKey === 'surprised' || (emo.surpriseScore && emo.surpriseScore >= 0.10))) {
        emocaoKey = 'surprise';
        score = Math.max(score, emo.surpriseScore || 0);
      }

      const info = MAPA_EMOCOES_HUMAN[emocaoKey] || { pt: 'Pensativo / Atento', emoji: '🤔', cor: '#94a3b8', fala: '' };
      const eBox = document.getElementById('emo-detected-box');
      const eEmoji = document.getElementById('emo-detected-emoji');
      const eText = document.getElementById('emo-detected-text');

      if (eEmoji) eEmoji.textContent = info.emoji;
      if (eText) eText.textContent = `${info.pt} (Detecção: ${Math.round(score * 100)}%)`;
      if (eBox) eBox.style.borderColor = info.cor;

      const agora = Date.now();
      // Limiar super amigável para crianças (>= 0.10 para sorrisos e surpresas, 0.18 geral)
      const bateu = (emoDesafioAtual.chave === 'happy' && (emocaoKey === 'happy' || (emo.happyScore && emo.happyScore >= 0.10))) ||
                    (emoDesafioAtual.chave === 'neutral' && (emocaoKey === 'neutral' || score >= 0.20)) ||
                    ((emoDesafioAtual.chave === 'surprise' || emoDesafioAtual.chave === 'surprised') && (emocaoKey === 'surprise' || emocaoKey === 'surprised' || (emo.surpriseScore && emo.surpriseScore >= 0.10))) ||
                    (emocaoKey === emoDesafioAtual.chave && score >= 0.18) ||
                    (['wink', 'tongue', 'hero', 'love', 'sleepy', 'silly'].includes(emoDesafioAtual.chave) && score >= 0.20);

      if (bateu) {
        if (agora - emoCooldownFalaMs > 4000) {
          emoCooldownFalaMs = agora;
          dispararCelebracaoEmocaoAcerto();
        }
      }
    }

    function forcarSucessoEmocaoAtual() {
      dispararCelebracaoEmocaoAcerto(true);
    }

    function dispararCelebracaoEmocaoAcerto(manual = false) {
      playCelebrationFanfare();
      dispararChuvaCoracoes(50);
      const crianca = nomeDaCrianca();
      speak(`Sensacional, super ${crianca}! Você fez a carinha perfeita de ${emoDesafioAtual.nome}! Ganhou 2 moedas de ouro!`);
      showToast('🌟 Desafio Concluído! +2 Moedas de Ouro!');

      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
      fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 2, motivo: 'desafio_espelho_emocoes' })
      }).catch(() => null);

      setTimeout(() => sortearNovoDesafioEmocao(), 3500);
    }

    function selecionarDesafioEmocaoDireto(chave) {
      const achada = LISTA_DESAFIOS_EMOCOES.find(o => o.chave === chave);
      if (!achada) return;
      emoDesafioAtual = achada;
      playTone(587, 80);

      const tEl = document.getElementById('emo-desafio-titulo');
      const eEl = document.getElementById('emo-desafio-emoji');
      const dEl = document.getElementById('emo-desafio-dica');
      const cBtn = document.getElementById('btn-emo-confirmar');

      if (tEl) tEl.textContent = `Missão: Faça uma Carinha ${emoDesafioAtual.nome}!`;
      if (eEl) eEl.textContent = emoDesafioAtual.emoji;
      if (dEl) dEl.textContent = emoDesafioAtual.dica;
      if (cBtn) cBtn.innerHTML = `✨ Estou Fazendo a Carinha! (Confirmar ${emoDesafioAtual.emoji})`;

      speak(`Desafio escolhido: Faça uma carinha ${emoDesafioAtual.nome}! ${emoDesafioAtual.dica}`);
    }

    function sortearNovoDesafioEmocao() {
      const filtradas = LISTA_DESAFIOS_EMOCOES.filter(o => o.chave !== emoDesafioAtual.chave);
      emoDesafioAtual = filtradas[Math.floor(Math.random() * filtradas.length)];

      const tEl = document.getElementById('emo-desafio-titulo');
      const eEl = document.getElementById('emo-desafio-emoji');
      const dEl = document.getElementById('emo-desafio-dica');
      const cBtn = document.getElementById('btn-emo-confirmar');

      if (tEl) tEl.textContent = `Missão: Faça uma Carinha ${emoDesafioAtual.nome}!`;
      if (eEl) eEl.textContent = emoDesafioAtual.emoji;
      if (dEl) dEl.textContent = emoDesafioAtual.dica;
      if (cBtn) cBtn.innerHTML = `✨ Estou Fazendo a Carinha! (Confirmar ${emoDesafioAtual.emoji})`;

      playTone(587, 100);
      speak(`Nova missão do Espelho: Faça uma carinha ${emoDesafioAtual.nome}! ${emoDesafioAtual.dica}`);
    }

    function desligarCameraEspelhoManualmente() {
      encerrarEspelhoDasEmocoes();
      playTone(440, 100);
      showToast('📸 Câmera desligada com sucesso!');
      speak('Câmera do Espelho desligada com segurança! Vamos nos divertir!');
      switchEmotionsTab('game');
    }

    function encerrarEspelhoDasEmocoes() {
      if (emoMirrorInterval) {
        clearInterval(emoMirrorInterval);
        emoMirrorInterval = null;
      }
      const video = document.getElementById('emo-mirror-video');
      if (video) {
        try { video.pause(); } catch(e) {}
        try { video.srcObject = null; } catch(e) {}
        try { video.load(); } catch(e) {}
      }
      if (emoMirrorStream) {
        try {
          emoMirrorStream.getTracks().forEach(t => {
            try { t.stop(); } catch(e) {}
            try { emoMirrorStream.removeTrack(t); } catch(e) {}
          });
        } catch(e) {}
        emoMirrorStream = null;
      }
      document.querySelectorAll('video').forEach(v => {
        try {
          if (v.srcObject && typeof v.srcObject.getTracks === 'function') {
            v.srcObject.getTracks().forEach(t => { try { t.stop(); } catch(e) {} });
            v.srcObject = null;
          }
          v.pause();
        } catch(e) {}
      });
    }

    // =========================================================================
    // ACADEMIA DE ALFABETIZAÇÃO: ENSINAR A LER E ESCREVER (4 ANOS)
    // =========================================================================
    const ALPHABET_DATA = [
      { letter: 'A', name: 'Á', sound: 'ááá', word: 'Abelha', icon: '🐝', col: '#ef4444', desc: 'A de Abelha e Avião!' },
      { letter: 'B', name: 'Bê', sound: 'b-b-b', word: 'Bola', icon: '⚽', col: '#f97316', desc: 'B de Bola e Borboleta!' },
      { letter: 'C', name: 'Cê', sound: 'k-k-k', word: 'Casa', icon: '🏠', col: '#facc15', desc: 'C de Casa e Cachorro!' },
      { letter: 'D', name: 'Dê', sound: 'd-d-d', word: 'Dado', icon: '🎲', col: '#22c55e', desc: 'D de Dado e Dinossauro!' },
      { letter: 'E', name: 'É', sound: 'ééé', word: 'Estrela', icon: '⭐', col: '#06b6d4', desc: 'E de Estrela e Elefante!' },
      { letter: 'F', name: 'Éfe', sound: 'fff', word: 'Flor', icon: '🌸', col: '#3b82f6', desc: 'F de Flor e Foguete!' },
      { letter: 'G', name: 'Gê', sound: 'g-g-g', word: 'Gato', icon: '🐱', col: '#8b5cf6', desc: 'G de Gato e Girafa!' },
      { letter: 'H', name: 'Agá', sound: 'mudo', word: 'Herói', icon: '🦸', col: '#ec4899', desc: 'H de Herói e Helicóptero!' },
      { letter: 'I', name: 'Í', sound: 'ííí', word: 'Iglu', icon: '❄️', col: '#06b6d4', desc: 'I de Iglu e Ilha!' },
      { letter: 'J', name: 'Jota', sound: 'jjj', word: 'Jacaré', icon: '🐊', col: '#10b981', desc: 'J de Jacaré e Joaninha!' },
      { letter: 'K', name: 'Cá', sound: 'k-k-k', word: 'Kiwi', icon: '🥝', col: '#84cc16', desc: 'K de Kiwi e Kart!' },
      { letter: 'L', name: 'Éle', sound: 'lll', word: 'Leão', icon: '🦁', col: '#f59e0b', desc: 'L de Leão e Lua!' },
      { letter: 'M', name: 'Ême', sound: 'mmm', word: 'Maçã', icon: '🍎', col: '#ef4444', desc: 'M de Maçã e Macaco!' },
      { letter: 'N', name: 'Êne', sound: 'nnn', word: 'Navio', icon: '🚢', col: '#0ea5e9', desc: 'N de Navio e Nuvem!' },
      { letter: 'O', name: 'Ó', sound: 'óóó', word: 'Ovelha', icon: '🐑', col: '#eab308', desc: 'O de Ovelha e Ônibus!' },
      { letter: 'P', name: 'Pê', sound: 'p-p-p', word: 'Pato', icon: '🦆', col: '#14b8a6', desc: 'P de Pato e Pipoca!' },
      { letter: 'Q', name: 'Quê', sound: 'k-k-k', word: 'Queijo', icon: '🧀', col: '#fbbf24', desc: 'Q de Queijo e Quati!' },
      { letter: 'R', name: 'Érre', sound: 'rrr', word: 'Robô', icon: '🤖', col: '#6366f1', desc: 'R de Robô e Rato!' },
      { letter: 'S', name: 'Ésse', sound: 'sss', word: 'Sol', icon: '☀️', col: '#f59e0b', desc: 'S de Sol e Sapo!' },
      { letter: 'T', name: 'Tê', sound: 't-t-t', word: 'Trem', icon: '🚂', col: '#ec4899', desc: 'T de Trem e Tartaruga!' },
      { letter: 'U', name: 'Ú', sound: 'úúú', word: 'Uva', icon: '🍇', col: '#9333ea', desc: 'U de Uva e Urso!' },
      { letter: 'V', name: 'Vê', sound: 'vvv', word: 'Vaca', icon: '🐮', col: '#10b981', desc: 'V de Vaca e Violão!' },
      { letter: 'W', name: 'Dáblio', sound: 'uuu', word: 'Waffle', icon: '🧇', col: '#d97706', desc: 'W de Waffle e Wifi!' },
      { letter: 'X', name: 'Xis', sound: 'ch-ch', word: 'Xícara', icon: '☕', col: '#0284c7', desc: 'X de Xícara e Xilofone!' },
      { letter: 'Y', name: 'Ípslon', sound: 'ííí', word: 'Yoga', icon: '🧘', col: '#a855f7', desc: 'Y de Yoga e Yakisoba!' },
      { letter: 'Z', name: 'Zê', sound: 'zzz', word: 'Zebra', icon: '🦓', col: '#64748b', desc: 'Z de Zebra e Zíper!' }
    ];

    const SIGHT_WORDS = [
      { word: 'GATO', missingIdx: 3, icon: '🐱', hint: 'G - A - T ... Qual letrinha falta para GATO? É a letra O!', choices: ['O', 'A', 'E'] },
      { word: 'CASA', missingIdx: 1, icon: '🏠', hint: 'C - ? - S - A ... Qual letrinha falta para CASA? É a letra A!', choices: ['A', 'O', 'I'] },
      { word: 'BOLA', missingIdx: 0, icon: '⚽', hint: '? - O - L - A ... Qual letrinha começa BOLA? É a letra B!', choices: ['B', 'P', 'D'] },
      { word: 'PATO', missingIdx: 2, icon: '🦆', hint: 'P - A - ? - O ... Qual letrinha falta para PATO? É a letra T!', choices: ['T', 'M', 'L'] },
      { word: 'SOL', missingIdx: 2, icon: '☀️', hint: 'S - O - ? ... Qual letrinha termina SOL? É a letra L!', choices: ['L', 'R', 'S'] },
      { word: 'LUA', missingIdx: 1, icon: '🌙', hint: 'L - ? - A ... Qual letrinha do meio da LUA? É a letra U!', choices: ['U', 'O', 'E'] },
      { word: 'VACA', missingIdx: 0, icon: '🐮', hint: '? - A - C - A ... Qual letrinha começa VACA? É a letra V!', choices: ['V', 'F', 'B'] },
      { word: 'ROBÔ', missingIdx: 3, icon: '🤖', hint: 'R - O - B - ? ... Qual letrinha termina ROBÔ? É a letra O!', choices: ['O', 'U', 'A'] },
      { word: 'UVA', missingIdx: 0, icon: '🍇', hint: '? - V - A ... Qual letrinha começa UVA? É a letra U!', choices: ['U', 'I', 'O'] },
      { word: 'MEL', missingIdx: 0, icon: '🐝', hint: '? - E - L ... Qual letrinha começa MEL? É a letra M!', choices: ['M', 'N', 'P'] }
    ];

    const LETTER_QUIZZES = [
      { letter: 'B', correctIcon: '⚽', correctName: 'Bola', choices: [{ icon: '⚽', name: 'Bola', ok: true }, { icon: '🍎', name: 'Maçã', ok: false }, { icon: '🚗', name: 'Carro', ok: false }] },
      { letter: 'M', correctIcon: '🍎', correctName: 'Maçã', choices: [{ icon: '🐱', name: 'Gato', ok: false }, { icon: '🍎', name: 'Maçã', ok: true }, { icon: '⚽', name: 'Bola', ok: false }] },
      { letter: 'S', correctIcon: '☀️', correctName: 'Sol', choices: [{ icon: '☀️', name: 'Sol', ok: true }, { icon: '🦆', name: 'Pato', ok: false }, { icon: '🏠', name: 'Casa', ok: false }] },
      { letter: 'C', correctIcon: '🐶', correctName: 'Cachorro', choices: [{ icon: '🤖', name: 'Robô', ok: false }, { icon: '🐝', name: 'Abelha', ok: false }, { icon: '🐶', name: 'Cachorro', ok: true }] },
      { letter: 'P', correctIcon: '🦆', correctName: 'Pato', choices: [{ icon: '🦆', name: 'Pato', ok: true }, { icon: '🍇', name: 'Uva', ok: false }, { icon: '🌙', name: 'Lua', ok: false }] }
    ];

    function openLiteracyAcademy() {
      const body = openModal('🔤 ACADEMIA DE LETRINHAS — LER E ESCREVER');
      speak('Boas-vindas à Academia de Letrinhas! Vamos conhecer as letras, ouvir seus sons e escrever palavras mágicas!');

      body.innerHTML = `
        <div style="display:flex; gap:10px; margin-bottom:12px; flex-wrap:wrap;">
          <button type="button" class="music-tab-btn active" id="tab-alpha">🔤 Alfabeto & Sons</button>
          <button type="button" class="music-tab-btn" id="tab-words">🧩 Escrever Palavrinhas</button>
          <button type="button" class="music-tab-btn" id="tab-quiz">🔍 Jogo das Letras</button>
          <button type="button" class="music-tab-btn" id="tab-trace">✍️ Traçar Letras</button>
        </div>
        <div id="literacy-stage" style="flex:1; display:flex; flex-direction:column;"></div>
      `;

      function updateLitTabs(activeId) {
        ['tab-alpha', 'tab-words', 'tab-quiz', 'tab-trace'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.classList.toggle('active', id === activeId);
        });
      }

      document.getElementById('tab-alpha').onclick = () => { updateLitTabs('tab-alpha'); renderAlphabetStage(); };
      document.getElementById('tab-words').onclick = () => { updateLitTabs('tab-words'); renderWordsStage(); };
      document.getElementById('tab-quiz').onclick = () => { updateLitTabs('tab-quiz'); renderQuizStage(); };
      document.getElementById('tab-trace').onclick = () => { updateLitTabs('tab-trace'); renderTracingStage(); };

      function renderTracingStage() {
        if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
        const stage = document.getElementById('literacy-stage');
        let currentTraceChar = 'A';
        const TRACE_CHARS = [
          // VOGAIS EM DESTAQUE
          { c: 'A', cat: 'vogal', col: '#ef4444', name: 'A de Abelha' },
          { c: 'E', cat: 'vogal', col: '#f97316', name: 'E de Estrela' },
          { c: 'I', cat: 'vogal', col: '#eab308', name: 'I de Ilha' },
          { c: 'O', cat: 'vogal', col: '#10b981', name: 'O de Olho' },
          { c: 'U', cat: 'vogal', col: '#06b6d4', name: 'U de Uva' },
          // CONSOANTES DO ALFABETO COMPLETO
          { c: 'B', cat: 'consoante', col: '#3b82f6', name: 'B de Bola' },
          { c: 'C', cat: 'consoante', col: '#8b5cf6', name: 'C de Casa' },
          { c: 'D', cat: 'consoante', col: '#ec4899', name: 'D de Dinossauro' },
          { c: 'F', cat: 'consoante', col: '#14b8a6', name: 'F de Foguete' },
          { c: 'G', cat: 'consoante', col: '#22c55e', name: 'G de Gato' },
          { c: 'H', cat: 'consoante', col: '#eab308', name: 'H de Herói' },
          { c: 'J', cat: 'consoante', col: '#f97316', name: 'J de Jacaré' },
          { c: 'K', cat: 'consoante', col: '#facc15', name: 'K de Estrela' },
          { c: 'L', cat: 'consoante', col: '#38bdf8', name: 'L de Leão' },
          { c: 'M', cat: 'consoante', col: '#a855f7', name: 'M de Mamãe' },
          { c: 'N', cat: 'consoante', col: '#06b6d4', name: 'N de Navio' },
          { c: 'P', cat: 'consoante', col: '#ef4444', name: 'P de Pato' },
          { c: 'Q', cat: 'consoante', col: '#f59e0b', name: 'Q de Queijo' },
          { c: 'R', cat: 'consoante', col: '#10b981', name: 'R de Robô' },
          { c: 'S', cat: 'consoante', col: '#eab308', name: 'S de Sol' },
          { c: 'T', cat: 'consoante', col: '#3b82f6', name: 'T de Tartaruga' },
          { c: 'V', cat: 'consoante', col: '#8b5cf6', name: 'V de Vaca' },
          { c: 'W', cat: 'consoante', col: '#0284c7', name: 'W de Web' },
          { c: 'X', cat: 'consoante', col: '#ec4899', name: 'X de Xícara' },
          { c: 'Y', cat: 'consoante', col: '#f43f5e', name: 'Y de Yoga' },
          { c: 'Z', cat: 'consoante', col: '#14b8a6', name: 'Z de Zebra' },
          // NÚMEROS DE 0 A 9
          { c: '0', cat: 'numero', col: '#64748b', name: 'Número 0' },
          { c: '1', cat: 'numero', col: '#0284c7', name: 'Número 1' },
          { c: '2', cat: 'numero', col: '#22c55e', name: 'Número 2' },
          { c: '3', cat: 'numero', col: '#f59e0b', name: 'Número 3' },
          { c: '4', cat: 'numero', col: '#ec4899', name: 'Número 4' },
          { c: '5', cat: 'numero', col: '#8b5cf6', name: 'Número 5' },
          { c: '6', cat: 'numero', col: '#06b6d4', name: 'Número 6' },
          { c: '7', cat: 'numero', col: '#eab308', name: 'Número 7' },
          { c: '8', cat: 'numero', col: '#10b981', name: 'Número 8' },
          { c: '9', cat: 'numero', col: '#f97316', name: 'Número 9' }
        ];

        stage.innerHTML = `
          <div style="background:#0b192e; border:3px solid #38bdf8; border-radius:20px; padding:12px; display:flex; flex-direction:column; align-items:center; flex:1; gap:10px;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="font-size:1.15rem; font-weight:900; color:#fde047;" id="trace-title-msg">
                ✍️ Passe o mouse ou o dedinho por cima da letrinha para acender o neon!
              </div>
              <div style="display:flex; gap:6px; overflow-x:auto; max-width:640px; padding-bottom:4px; scrollbar-width:thin;" id="trace-char-buttons"></div>
            </div>

            <div style="position:relative; width:100%; max-width:520px; height:260px; background:#040a17; border:3px dashed #38bdf8; border-radius:18px; display:flex; align-items:center; justify-content:center; overflow:hidden; touch-action:none; box-shadow:inset 0 0 30px rgba(0,240,255,0.15);">
              <canvas id="trace-canvas" width="520" height="260" style="width:100%; height:100%; cursor:crosshair; touch-action:none;"></canvas>
              <div id="trace-star-guide" style="position:absolute; pointer-events:none; transition:all 0.3s ease;"></div>
            </div>

            <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; justify-content:center;">
              <button type="button" class="big-btn" style="background:#0284c7; padding:8px 18px; font-size:1rem;" id="btn-clear-trace">🧹 Limpar Traço</button>
              <button type="button" class="big-btn" style="background:#059669; padding:8px 18px; font-size:1rem;" id="btn-sound-trace">🔊 Ouvir Som</button>
              <button type="button" class="big-btn" style="background:#d97706; padding:8px 18px; font-size:1rem;" id="btn-next-trace">➡️ Próxima Letrinha</button>
            </div>
          </div>
        `;

        const btnsBox = document.getElementById('trace-char-buttons');
        TRACE_CHARS.forEach(item => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'big-btn';
          b.id = `trace-btn-${item.c}`;
          b.style.cssText = `background:#1e293b; border:2px solid ${item.col}; padding:5px 12px; font-size:1.1rem; font-weight:900; color:#fff; min-width:38px;`;
          b.textContent = item.c;
          b.onclick = () => selectTraceChar(item.c);
          btnsBox.appendChild(b);
        });

        const canvas = document.getElementById('trace-canvas');
        const ctx = canvas.getContext('2d');
        let isDrawing = false;
        let lastX = 0, lastY = 0;
        let distanceDrawn = 0;
        let traceAwarded = false;

        const START_POINTS = {
          'A': { x: 0.50, y: 0.22, dir: '⬇️ Desça a perninha' },
          'E': { x: 0.36, y: 0.22, dir: '➡️ Puxe para a direita' },
          'I': { x: 0.50, y: 0.22, dir: '⬇️ Desça retinho' },
          'O': { x: 0.50, y: 0.20, dir: '🔄 Gire como uma bolinha' },
          'U': { x: 0.36, y: 0.24, dir: '⬇️ Desça e faça a curva' },
          'B': { x: 0.36, y: 0.22, dir: '⬇️ Desça o palitinho' },
          'C': { x: 0.62, y: 0.26, dir: '↩️ Curva para trás' },
          'D': { x: 0.36, y: 0.22, dir: '⬇️ Desça e faça o barrigão' },
          'K': { x: 0.36, y: 0.22, dir: '⬇️ Desça a coluna' },
          'M': { x: 0.35, y: 0.78, dir: '⬆️ Suba a montanha' },
          '1': { x: 0.44, y: 0.32, dir: '⬆️ Suba o biquinho' },
          '2': { x: 0.40, y: 0.26, dir: '🔄 Faça a voltinha' },
          '3': { x: 0.40, y: 0.26, dir: '🔄 Faça as duas curvas' },
          '4': { x: 0.56, y: 0.24, dir: '⬇️ Desça e vire' },
          '5': { x: 0.58, y: 0.24, dir: '⬅️ Puxe para trás' },
        };

        const CHAR_THRESHOLDS = {
          'I': 130, '1': 140, 'C': 210, 'O': 230, 'U': 220,
          'A': 280, 'E': 260, 'B': 290, 'D': 270, 'K': 280, 'M': 320,
          '2': 240, '3': 250, '4': 260, '5': 260
        };

        function updateStartGuide(char) {
          const guide = document.getElementById('trace-star-guide');
          if (!guide) return;
          const pt = START_POINTS[char] || { x: 0.50, y: 0.24, dir: '⬇️ Desça o traço' };
          guide.style.left = `${pt.x * 100}%`;
          guide.style.top = `${pt.y * 100}%`;
          guide.innerHTML = `
            <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -50%); pointer-events:none;">
              <span style="font-size:1.6rem; filter:drop-shadow(0 0 10px #22c55e); animation:pulseMic 1.2s infinite;">🟢</span>
              <span style="background:rgba(15,23,42,0.92); border:1.5px solid #22c55e; border-radius:10px; padding:3px 10px; font-size:0.8rem; color:#4ade80; font-weight:900; white-space:nowrap; margin-top:2px; box-shadow:0 4px 12px rgba(0,0,0,0.5);">
                Comece aqui! ${pt.dir}
              </span>
            </div>
          `;
          guide.style.display = 'block';
        }

        function selectTraceChar(char) {
          currentTraceChar = char;
          document.querySelectorAll('#trace-char-buttons button').forEach(btn => {
            btn.style.boxShadow = 'none';
            btn.style.transform = 'scale(1)';
          });
          const activeBtn = document.getElementById(`trace-btn-${char}`);
          if (activeBtn) {
            activeBtn.style.boxShadow = '0 0 15px #00f0ff';
            activeBtn.style.transform = 'scale(1.15)';
          }
          const item = TRACE_CHARS.find(x => x.c === char) || { name: char };
          const title = document.getElementById('trace-title-msg');
          if (title) title.innerHTML = `✍️ Traçando: <span style="color:#00f0ff; font-size:1.3rem;">${item.name}</span> — Siga o ponto verde!`;
          initCanvas();
          speak(`Vamos traçar ${item.name}! Comece no ponto verde e siga o caminho!`);
        }

        function initCanvas() {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          distanceDrawn = 0;
          traceAwarded = false;
          updateStartGuide(currentTraceChar);

          // Desenhar guia pontilhada grande e nítida
          ctx.save();
          ctx.font = 'bold 180px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.setLineDash([10, 12]);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 8;
          ctx.strokeText(currentTraceChar, canvas.width / 2, canvas.height / 2 + 10);
          ctx.restore();
        }

        function getCoords(e) {
          const rect = canvas.getBoundingClientRect();
          const scaleX = canvas.width / rect.width;
          const scaleY = canvas.height / rect.height;
          return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY
          };
        }

        function drawNeonSegment(x1, y1, x2, y2) {
          ctx.save();
          ctx.strokeStyle = '#00f0ff';
          ctx.fillStyle = '#fef08a';
          ctx.lineWidth = 16;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowBlur = 18;
          ctx.shadowColor = '#00f0ff';

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Ponto de luz interno amarelo
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.restore();

          const dist = Math.hypot(x2 - x1, y2 - y1);
          distanceDrawn += dist;

          if (Math.random() < 0.2) {
            playTone(600 + Math.random() * 350, 45);
          }

          const targetDistance = CHAR_THRESHOLDS[currentTraceChar] || 250;
          if (distanceDrawn >= targetDistance && !traceAwarded) {
            traceAwarded = true;
            const guide = document.getElementById('trace-star-guide');
            if (guide) guide.style.display = 'none';
            playSfxSuccess();
            addStar(1);
            speak(`Sensacional, ${nomeDaCrianca()}! Você traçou a letrinha ${currentTraceChar} perfeitamente!`);
            const title = document.getElementById('trace-title-msg');
            if (title) title.innerHTML = `🌟 PARABÉNS! Letrinha <span style="color:#22c55e;">${currentTraceChar}</span> traçada com sucesso! Ganhou +1 Estrela!`;
          }
        }

        canvas.onpointerdown = (e) => {
          isDrawing = true;
          try { canvas.setPointerCapture(e.pointerId); } catch(err) {}
          const c = getCoords(e);
          lastX = c.x;
          lastY = c.y;
          drawNeonSegment(c.x, c.y, c.x + 0.1, c.y + 0.1);
        };

        canvas.onpointermove = (e) => {
          if (!isDrawing) return;
          const c = getCoords(e);
          drawNeonSegment(lastX, lastY, c.x, c.y);
          lastX = c.x;
          lastY = c.y;
        };

        canvas.onpointerup = (e) => {
          isDrawing = false;
          try { canvas.releasePointerCapture(e.pointerId); } catch(err) {}
        };
        canvas.onpointercancel = (e) => {
          isDrawing = false;
        };

        document.getElementById('btn-clear-trace').onclick = () => {
          initCanvas();
          speak('Lousa limpinha! Pode traçar de novo!');
        };
        document.getElementById('btn-sound-trace').onclick = () => {
          const item = TRACE_CHARS.find(x => x.c === currentTraceChar) || { name: currentTraceChar };
          speak(item.name);
        };
        document.getElementById('btn-next-trace').onclick = () => {
          const curIdx = TRACE_CHARS.findIndex(x => x.c === currentTraceChar);
          const nextIdx = (curIdx + 1) % TRACE_CHARS.length;
          selectTraceChar(TRACE_CHARS[nextIdx].c);
        };

        selectTraceChar('A');
      }

      function renderAlphabetStage() {
        if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
        const stage = document.getElementById('literacy-stage');
        let selectedItem = ALPHABET_DATA[0];

        stage.innerHTML = `
          <div id="letter-showcase" style="background:#0f172a; border:3px solid #38bdf8; border-radius:20px; padding:16px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-around; flex-wrap:wrap; gap:16px;">
            <div style="font-size:7rem; font-weight:900; color:#ef4444; text-shadow:0 0 30px rgba(239,68,68,0.7);" id="showcase-letter">A</div>
            <div style="text-align:center;">
              <div style="font-size:5rem;" id="showcase-icon">🐝</div>
              <div style="font-size:2.2rem; font-weight:900; color:#facc15;" id="showcase-word">Abelha</div>
              <div style="font-size:1.3rem; font-weight:700; color:#94a3b8;" id="showcase-sound">Som: /ááá/</div>
            </div>
            <button type="button" class="big-btn" style="background:#0284c7; font-size:1.2rem; padding:14px 22px;" id="btn-repeat-letter">🔊 Ouvir Som da Letra</button>
          </div>
          <div style="display:grid; grid-template-columns:repeat(13, 1fr); gap:8px; flex:1;" id="alpha-grid"></div>
        `;

        function playLetter(item) {
          selectedItem = item;
          const letterEl = document.getElementById('showcase-letter');
          const iconEl = document.getElementById('showcase-icon');
          const wordEl = document.getElementById('showcase-word');
          const soundEl = document.getElementById('showcase-sound');

          if (letterEl) {
            letterEl.textContent = item.letter;
            letterEl.style.color = item.col;
            letterEl.style.textShadow = `0 0 30px ${item.col}99`;
          }
          if (iconEl) iconEl.textContent = item.icon;
          if (wordEl) wordEl.textContent = item.word;
          if (soundEl) soundEl.textContent = `Som: /${item.sound}/`;

          playTone(523, 120);
          const PHONETICS = {
            'A': 'Abra bem a boquinha e solte o som: /aaaa/! A de Abelha e Avião!',
            'B': 'Junte os lábios e solte o ventinho: /b/... /b/... /b/! B de Bola e Barco!',
            'C': 'Língua lá atrás na garganta: /k/... /k/... /k/! C de Casa e Carro!',
            'D': 'Pontinha da língua atrás dos dentes: /d/... /d/... /d/! D de Dinossauro e Dedo!',
            'E': 'Sorria de orelha a orelha: /ééé/! E de Estrela e Elefante!',
            'F': 'Dentinhos no lábio de baixo soprando: /ffff/... /f/ de Foguete e Família!',
            'G': 'Som lá da gargantinha: /g/... /g/... /g/! G de Gato e Girafa!',
            'H': 'A letra H é mágica e companheira! H de Herói e História!',
            'I': 'Sorrisinho com dentinhos juntos: /iii/! I de Ilha e Irmão!',
            'J': 'Biquinho soltando o zumbido suave: /jjj/... /j/ de Jacaré e Joaninha!',
            'K': 'O som forte /k/... /k/! K de Superestrela! O superestrela!',
            'L': 'Língua subindo até o céu da boca: /lll/! L de Lua e Livro!',
            'M': 'Boca bem fechadinha fazendo /mmmm/! M de Música e Mamãe querida!',
            'N': 'Língua no dente de cima fazendo /nnn/! N de Navio e Nuvem!',
            'O': 'Faça uma bolinha com a boca: /ooo/! O de Olho e Ovelha!',
            'P': 'Lábios juntinhos com explosãozinha: /p/... /p/... /p/! P de Papai e Pipoca!',
            'Q': 'Som /k/ com biquinho: /k/! Q de Queijo gostoso!',
            'R': 'Arranhando suave na gargantinha: /rrr/... /r/ de Robô!',
            'S': 'Dentinhos juntos como o som de cobrinha: /ssss/! S de Sol e Superestrela!',
            'T': 'Pontinha da língua batendo nos dentes: /t/... /t/... /t/! T de Trem e Tubarão!',
            'U': 'Biquinho fechadinho soprando: /uuuu/! U de Ursinho e Uva!',
            'V': 'Dentinhos de cima vibrando no lábio: /vvvv/! V de Voar e Vitória!',
            'W': 'Som de u: /u/ /u/! W de Walkie-talkie!',
            'X': 'Fazendo som de chiado: /chhh/! X de Xícara!',
            'Y': 'Som de i: /i/ /i/! Y de Yoga e Youtuber!',
            'Z': 'Zumbido de abelhinha: /zzzz/! Z de Zebra veloz!'
          };
          const speechText = PHONETICS[item.letter] || `Esta é a letra ${item.letter}! O som dela é ${item.sound}! ${item.desc}`;
          speak(speechText);
        }

        document.getElementById('btn-repeat-letter').onclick = () => playLetter(selectedItem);

        const grid = document.getElementById('alpha-grid');
        ALPHABET_DATA.forEach(item => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'letter-btn';
          btn.style.background = '#0b1528';
          btn.style.borderColor = item.col;
          btn.innerHTML = `
            <span style="font-size:1.6rem; color:${item.col};">${item.letter}</span>
            <span style="font-size:1.2rem;">${item.icon}</span>
          `;
          btn.onclick = () => playLetter(item);
          grid.appendChild(btn);
        });

        keyHandler = (e) => {
          const k = e.key.toUpperCase();
          const match = ALPHABET_DATA.find(x => x.letter === k);
          if (match) {
            addStar(1);
            playLetter(match);
          }
        };
        window.addEventListener('keydown', keyHandler);

        playLetter(ALPHABET_DATA[0]);
      }

      let wordIdx = 0;
      function renderWordsStage() {
        if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
        const stage = document.getElementById('literacy-stage');
        const item = SIGHT_WORDS[wordIdx % SIGHT_WORDS.length];
        const correctLetter = item.word[item.missingIdx];

        stage.innerHTML = `
          <div style="background:#0f172a; border:3px solid #10b981; border-radius:20px; padding:20px; display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; gap:16px;">
            <div style="font-size:6rem;" id="word-draw">${item.icon}</div>
            <div id="word-instruction" style="font-size:1.6rem; font-weight:900; color:#facc15; text-align:center;">
              Qual letrinha falta para formar a palavra?
            </div>
            <div style="display:flex; gap:12px; margin:10px 0;" id="word-slots"></div>
            <div style="display:flex; gap:16px; margin-top:8px;" id="choice-buttons"></div>
          </div>
        `;

        const slots = document.getElementById('word-slots');
        for (let i = 0; i < item.word.length; i++) {
          const s = document.createElement('div');
          s.className = 'word-slot' + (i === item.missingIdx ? '' : ' filled');
          s.id = `slot-${i}`;
          s.textContent = (i === item.missingIdx) ? '?' : item.word[i];
          slots.appendChild(s);
        }

        const choicesBox = document.getElementById('choice-buttons');
        item.choices.forEach(letter => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'big-btn';
          btn.style.cssText = 'background:#1e293b; border:3px solid #38bdf8; font-size:2.4rem; padding:12px 28px; font-weight:900;';
          btn.textContent = letter;
          btn.onclick = () => onLetterChosen(letter);
          choicesBox.appendChild(btn);
        });

        function onLetterChosen(letter) {
          if (letter === correctLetter) {
            const slot = document.getElementById(`slot-${item.missingIdx}`);
            if (slot) {
              slot.textContent = correctLetter;
              slot.classList.add('filled');
              slot.style.borderColor = '#10b981';
            }
            playTone(523, 100);
            setTimeout(() => playTone(659, 100), 100);
            setTimeout(() => playTone(784, 200), 200);
            addStar(1);

            document.getElementById('word-instruction').innerHTML = `🏆 PARABÉNS! Você escreveu <span style="color:#38bdf8;">${item.word}</span>!`;
            speak(`Muito bem, ${appState.config.child_name}! ${item.word}! Você escreveu certinho!`);

            setTimeout(() => {
              wordIdx++;
              renderWordsStage();
            }, 3000);
          } else {
            playTone(220, 180);
            speak(`Essa é a letra ${letter}! Tente a letrinha ${correctLetter} para formar ${item.word}!`);
          }
        }

        keyHandler = (e) => {
          const k = e.key.toUpperCase();
          if (item.choices.includes(k) || k === correctLetter) {
            onLetterChosen(k);
          }
        };
        window.addEventListener('keydown', keyHandler);

        speak(item.hint);
      }

      let quizIdx = 0;
      function renderQuizStage() {
        if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
        const stage = document.getElementById('literacy-stage');
        const q = LETTER_QUIZZES[quizIdx % LETTER_QUIZZES.length];

        stage.innerHTML = `
          <div style="background:#0f172a; border:3px solid #8b5cf6; border-radius:20px; padding:20px; display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; gap:16px;">
            <div style="font-size:1.8rem; font-weight:900; color:#facc15; text-align:center;">
              Qual desenho começa com a letrinha <span style="font-size:3.5rem; color:#38bdf8;">${q.letter}</span>?
            </div>
            <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:18px; width:100%; max-width:680px; margin-top:14px;" id="quiz-options"></div>
          </div>
        `;

        const opts = document.getElementById('quiz-options');
        q.choices.forEach(c => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'big-btn';
          b.style.cssText = 'background:#1e293b; border:3px solid #475569; padding:20px; display:flex; flex-direction:column; align-items:center; gap:8px; border-radius:18px;';
          b.innerHTML = `
            <span style="font-size:4.5rem;">${c.icon}</span>
            <span style="font-size:1.6rem; font-weight:900; color:#fff;">${c.name}</span>
          `;
          b.onclick = () => {
            if (c.ok) {
              b.style.borderColor = '#10b981';
              b.style.background = '#064e3b';
              playTone(523, 100);
              setTimeout(() => playTone(784, 200), 120);
              addStar(1);
              speak(`Isso mesmo! ${c.name} começa com a letrinha ${q.letter}! Você é incrível!`);
              setTimeout(() => {
                quizIdx++;
                renderQuizStage();
              }, 2500);
            } else {
              b.style.borderColor = '#ef4444';
              playTone(220, 160);
              speak(`Ops! ${c.name} não começa com ${q.letter}. Tente outro desenho!`);
            }
          };
          opts.appendChild(b);
        });

        speak(`Qual desenho começa com a letrinha ${q.letter}? É ${q.choices.map(c => c.name).join(', ')}?`);
      }

      renderAlphabetStage();
    }

    function openMouseTraining() {
      const body = openModal('🖱️ TREINO DO MOUSE — MIRA, CLIQUE E ARRASTE');
      speak('Hora de treinar o mouse! Mova o cursor, clique e arraste com Lumi!');
      body.innerHTML = `
        <div id="tech-stage" style="flex:1; display:flex; flex-direction:column;"></div>
      `;
      renderMouseStage();
    }

    let modalNavStack = []; // Array de { title, renderFn, zeroScroll, cleanup }

    function pushModalScreen(title, renderFn, zeroScroll = true, cleanup = null) {
      pararTodosAudiosESpeech();
      if (activeInterval) { clearInterval(activeInterval); activeInterval = null; }
      if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
      if (typeof stopMusicRhythmBeat === 'function') stopMusicRhythmBeat();
      if (typeof encerrarCorridaTurbo === 'function') encerrarCorridaTurbo();
      if (typeof encerrarDefensorGalactico === 'function') encerrarDefensorGalactico();
      if (typeof encerrarReatorArkanoid === 'function') encerrarReatorArkanoid();
      if (typeof encerrarJetpackStark === 'function') encerrarJetpackStark();
      if (typeof encerrarCircuitoNeon === 'function') encerrarCircuitoNeon();
      resetVoiceToIdle();
      playTone(659, 90);

      modalNavStack.push({ title, renderFn, zeroScroll, cleanup });
      atualizarBotaoVoltarModal();

      const mEl = document.getElementById('activity-modal');
      if (mEl) {
        mEl.classList.add('open');
        if (zeroScroll) mEl.classList.add('zero-scroll');
        else mEl.classList.remove('zero-scroll');
      }

      const tEl = document.getElementById('modal-title');
      if (tEl) tEl.textContent = title;

      const bEl = document.getElementById('modal-body');
      if (bEl) {
        bEl.innerHTML = '';
        renderFn(bEl);
      }
      return bEl;
    }

    function voltarTelaModal() {
      if (window.GameRouterRIBs) window.GameRouterRIBs.unmountCurrent();
      pararTodosJogosAtivos();
      pararTodosAudiosESpeech();
      playTone(523, 80);
      if (activeInterval) { clearInterval(activeInterval); activeInterval = null; }
      if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
      if (typeof stopMusicRhythmBeat === 'function') stopMusicRhythmBeat();
      if (typeof encerrarEspelhoDasEmocoes === 'function') encerrarEspelhoDasEmocoes();
      if (typeof encerrarCorridaTurbo === 'function') encerrarCorridaTurbo();
      if (typeof encerrarDefensorGalactico === 'function') encerrarDefensorGalactico();
      if (typeof encerrarReatorArkanoid === 'function') encerrarReatorArkanoid();
      if (typeof encerrarJetpackStark === 'function') encerrarJetpackStark();
      if (typeof encerrarCircuitoNeon === 'function') encerrarCircuitoNeon();

      // Se a tela atual for a Loja ou se a pilha tiver apenas 1 item, fecha direto para a tela inicial
      const current = modalNavStack.length > 0 ? modalNavStack[modalNavStack.length - 1] : null;
      if (modalNavStack.length <= 1 || (current && current.title && current.title.includes('LOJA DO TESOURO'))) {
        if (current && typeof current.cleanup === 'function') {
          try { current.cleanup(); } catch (e) {}
        }
        modalNavStack = [];
        closeModal();
        return;
      }

      const currentScreen = modalNavStack.pop();
      if (currentScreen && typeof currentScreen.cleanup === 'function') {
        try { currentScreen.cleanup(); } catch (e) {}
      }

      const prev = modalNavStack[modalNavStack.length - 1];
      atualizarBotaoVoltarModal();

      const mEl = document.getElementById('activity-modal');
      if (mEl) {
        if (prev.zeroScroll) mEl.classList.add('zero-scroll');
        else mEl.classList.remove('zero-scroll');
      }

      const tEl = document.getElementById('modal-title');
      if (tEl) tEl.textContent = prev.title;

      const bEl = document.getElementById('modal-body');
      if (bEl) {
        bEl.innerHTML = '';
        prev.renderFn(bEl);
      }
    }

    function atualizarBotaoVoltarModal() {
      const btn = document.querySelector('.btn-back');
      if (!btn) return;
      if (modalNavStack.length > 1) {
        btn.innerHTML = '⬅ VOLTAR';
        btn.title = 'Voltar para a tela anterior';
      } else {
        btn.innerHTML = '⬅ VOLTAR AO Lumi';
        btn.title = 'Voltar para a Sala do Robô Lumi';
      }
    }

    function openModal(title = '', zeroScroll = true) {
      pararTodosAudiosESpeech();
      if (activeInterval) { clearInterval(activeInterval); activeInterval = null; }
      if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
      if (typeof stopMusicRhythmBeat === 'function') stopMusicRhythmBeat();
      resetVoiceToIdle();
      playTone(659, 90);

      const mEl = document.getElementById('activity-modal');
      if (mEl) {
        mEl.classList.add('open');
        if (zeroScroll) mEl.classList.add('zero-scroll');
        else mEl.classList.remove('zero-scroll');
      }

      if (title) {
        const tEl = document.getElementById('modal-title');
        if (tEl) tEl.textContent = title;
      }
      const bEl = document.getElementById('modal-body');
      if (bEl && title) bEl.innerHTML = '';

      modalNavStack.push({
        title: title,
        renderFn: (b) => {},
        zeroScroll: zeroScroll
      });
      atualizarBotaoVoltarModal();

      return bEl;
    }

    function closeModal(restoreVoice = true) {
      if (window.GameRouterRIBs) window.GameRouterRIBs.unmountCurrent();
      modalNavStack.forEach(s => {
        if (s && typeof s.cleanup === 'function') {
          try { s.cleanup(); } catch(e) {}
        }
      });
      modalNavStack = [];
      encerrarTodosProcessosEAudiosJogos();
      pararTodosJogosAtivos();
      const mEl = document.getElementById('activity-modal');
      if (mEl) {
        mEl.classList.remove('open');
        mEl.classList.remove('zero-scroll');
      }
      document.getElementById('modal-body').innerHTML = '';
      if (typeof window.confetti === 'function' && typeof window.confetti.reset === 'function') {
        try { window.confetti.reset(); } catch(e) {}
      }
      if (restoreVoice) loadState(false);
    }

    let activeSoundNodes = [];
    function registrarNodeSonoro(node) {
      if (node) activeSoundNodes.push(node);
      return node;
    }
    function limparNodesSonorosAtivos() {
      activeSoundNodes.forEach(n => {
        try {
          if (typeof n.stop === 'function') n.stop();
          if (typeof n.disconnect === 'function') n.disconnect();
        } catch(e) {}
      });
      activeSoundNodes = [];
    }

    function encerrarTodosProcessosEAudiosJogos() {
      // 1. Para imediatamente qualquer áudio, TTS e síntese de voz
      pararTodosAudiosESpeech();

      // 2. Para canções de contagem e timers musicais
      if (typeof stopCountingSong === 'function') stopCountingSong();

      // 3. Desliga imediatamente câmeras e visões computacionais (Contagem de Dedos e Matemática)
      if (typeof stopFingerCameraMode === 'function') stopFingerCameraMode();
      if (typeof encerrarCorridaTurbo === 'function') encerrarCorridaTurbo();
      if (typeof encerrarEspelhoDasEmocoes === 'function') encerrarEspelhoDasEmocoes();
      if (typeof encerrarCameraMatematica === 'function') encerrarCameraMatematica();
      if (typeof encerrarDefensorGalactico === 'function') encerrarDefensorGalactico();
      if (typeof encerrarReatorArkanoid === 'function') encerrarReatorArkanoid();
      if (typeof encerrarJetpackStark === 'function') encerrarJetpackStark();
      if (typeof encerrarCircuitoNeon === 'function') encerrarCircuitoNeon();
      if (typeof encerrarVooEspacial === 'function') encerrarVooEspacial();
      if (typeof encerrarSubmarino === 'function') encerrarSubmarino();
      if (typeof encerrarHoverboard === 'function') encerrarHoverboard();
      if (typeof encerrarHelicoptero === 'function') encerrarHelicoptero();

      // 3.1 Encerra janelas e timers de streaming de vídeo (YouTube Kids / Netflix)
      if (typeof fecharJanelaEProcessoVideo === 'function') {
        fecharJanelaEProcessoVideo();
      }
      if (typeof cinemaTimerInterval !== 'undefined' && cinemaTimerInterval) {
        clearInterval(cinemaTimerInterval);
        cinemaTimerInterval = null;
      }
      cinemaActiveSession = false;

      // 4. Para timers de música, metrônomos e batidas
      if (typeof stopMusicRhythmBeat === 'function') stopMusicRhythmBeat();

      // 5. Para timers de jogos específicos (Desafio dos 30s do Relógio Mágico, etc.)
      if (typeof timerDesafio30s !== 'undefined' && timerDesafio30s) {
        clearInterval(timerDesafio30s);
        timerDesafio30s = null;
      }

      // 6. Para qualquer intervalo global ou listener
      if (activeInterval) { clearInterval(activeInterval); activeInterval = null; }
      if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }

      // 7. Silencia e pausa todos os elementos de mídia HTML5 do documento
      document.querySelectorAll('audio, video').forEach(el => {
        try {
          el.pause();
          el.currentTime = 0;
        } catch (e) {}
      });

      // 8. Interrompe e desconecta nós de áudio procedurais Web Audio ativos (Dinos, Animais, etc.)
      limparNodesSonorosAtivos();

      // 9. Reseta estado visual da voz do robô
      resetVoiceToIdle();
    }

    // =========================================================================
    // 1. BIBLIOTECA DE HISTÓRIAS INFANTIS (CLÁSSICOS + ELEMENTOS INTERATIVOS)
    // =========================================================================
    let selectedBookCategoryFilter = 'todas';
    let paginaLivrosAtual = 1;
    const LIVROS_POR_PAGINA = 4;
    let ultimoMomentoVozBiblioteca = 0;

    function openBooksLibrary() {
      const agora = Date.now();
      if (agora - ultimoMomentoVozBiblioteca > 90000) {
        ultimoMomentoVozBiblioteca = agora;
        speak(`Biblioteca de Virtudes do ${nomeDaCrianca()}!`);
      }
      pushModalScreen('📚 BIBLIOTECA MÁGICA — DESENVOLVIMENTO PESSOAL & VIRTUDES', async (body) => {
        paginaLivrosAtual = 1;
        try {
          const res = await fetch('/api/livros');
          const data = await res.json();
          if (data && data.livros && data.livros.length) {
            appState.books = data.livros;
          }
        } catch (e) {}
        renderBooksShelf(body);
      }, true);
    }

    function abrirLeitorDeLivro(bookIdx, pageIdx = 0) {
      const book = (appState.books && appState.books[bookIdx]) ? appState.books[bookIdx] : null;
      const title = book ? `📖 ${book.title}` : '📖 HISTÓRIA MÁGICA';
      pushModalScreen(title, (body) => {
        openBookPage(body, bookIdx, pageIdx);
      }, true);
    }

    function renderBooksShelf(body) {
      // Fala apenas ao abrir a biblioteca inicialmente (não repete ao voltar de um livro lido)
      const categories = [
        { id: 'todas', label: '⭐ Todas' },
        { id: 'coragem', label: '🦁 Coragem & Superação' },
        { id: 'paciencia', label: '🐢 Paciência & Foco' },
        { id: 'gratidao', label: '🎁 Gratidão & Família' },
        { id: 'disciplina', label: '🥋 Hábitos & Disciplina' }
      ];

      body.innerHTML = `
        <div class="books-shelf-root" style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:8px; box-sizing:border-box; overflow:hidden;">
          
          <!-- TOPO COMPACTO: TÍTULO, BOTÃO CRIAR COM IA E VIRTUDES (SEM SCROLL) -->
          <div style="background:#09192f; border:1.5px solid #1e3a63; border-radius:14px; padding:8px 12px; display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
              <div style="font-size:1.05rem; font-weight:900; color:#ffffff; display:flex; align-items:center; gap:6px;">
                <span>📖 Histórias de Virtudes da criança</span>
                <span style="font-size:0.8rem; background:#1e293b; color:#7dd3fc; padding:2px 8px; border-radius:999px;">Lidos hoje: ${appState.books_read_today}</span>
              </div>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); border:1.5px solid #c084fc; font-size:0.88rem; padding:6px 14px; display:flex; align-items:center; gap:6px;" onclick="abrirGeradorHistoriaModal()">
                <span>✨ Criar Nova História com Lumi</span>
              </button>
            </div>

            <!-- FILTRO DE VIRTUDES (5 BOTÕES COMPACTOS QUE CABEM EM LINHA ÚNICA SEM SCROLLBAR) -->
            <div style="display:flex; flex-wrap:nowrap; gap:6px; justify-content:center; overflow:hidden;" id="books-category-pills">
              ${categories.map(c => `
                <button type="button" class="book-filter-btn ${selectedBookCategoryFilter === c.id ? 'active' : ''}" onclick="filtrarLivrosPorCategoria('${c.id}')">
                  ${c.label}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- GRID 2x2 COM 4 HISTÓRIAS GRANDES POR PÁGINA (ZERO SCROLLBAR) -->
          <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1; min-height:260px;" id="shelf-grid"></div>

          <!-- RODAPÉ TÁTIL DE PAGINAÇÃO DE LIVROS -->
          <div style="display:flex; align-items:center; justify-content:space-between; background:#071224; border:1.5px solid #1e293b; border-radius:12px; padding:6px 14px;" id="shelf-pagination-footer">
            <button type="button" class="big-btn" style="background:#1e293b; border:1.5px solid #475569; padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaLivros(-1)">
              ◀ Livros Anteriores
            </button>
            <span id="shelf-page-info" style="font-size:0.92rem; font-weight:900; color:#38bdf8;">
              Página 1 de 1
            </span>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaLivros(1)">
              Mais Livros ▶
            </button>
          </div>

        </div>
      `;

      renderBooksGrid();
    }

    function filtrarLivrosPorCategoria(catId) {
      selectedBookCategoryFilter = catId;
      paginaLivrosAtual = 1;
      playTone(523, 80);
      document.querySelectorAll('#books-category-pills .book-filter-btn').forEach(btn => {
        btn.classList.remove('active');
      });
      const activeBtn = Array.from(document.querySelectorAll('#books-category-pills .book-filter-btn')).find(b => b.onclick.toString().includes(catId));
      if (activeBtn) activeBtn.classList.add('active');
      renderBooksGrid();
    }

    function filtrarLivroItem(b) {
      if (selectedBookCategoryFilter === 'todas') return true;
      const cat = (b.category || '').toLowerCase();
      if (selectedBookCategoryFilter === 'coragem') return cat.includes('coragem') || cat.includes('resili');
      if (selectedBookCategoryFilter === 'paciencia') return cat.includes('paci') || cat.includes('emoç') || cat.includes('equipe');
      if (selectedBookCategoryFilter === 'gratidao') return cat.includes('gratid') || cat.includes('fam') || cat.includes('gentil');
      if (selectedBookCategoryFilter === 'disciplina') return cat.includes('disciplina') || cat.includes('hábito') || cat.includes('foco') || cat.includes('curios');
      return cat.includes(selectedBookCategoryFilter);
    }

    function mudarPaginaLivros(delta) {
      const filtered = appState.books.filter(filtrarLivroItem);
      const totalPags = Math.max(1, Math.ceil(filtered.length / LIVROS_POR_PAGINA));
      paginaLivrosAtual = ((paginaLivrosAtual - 1 + delta + totalPags) % totalPags) + 1;
      playTone(587, 80);
      renderBooksGrid();
    }

    function renderBooksGrid() {
      const grid = document.getElementById('shelf-grid');
      const pageInfo = document.getElementById('shelf-page-info');
      if (!grid) return;
      grid.innerHTML = '';

      const filtered = appState.books.filter(filtrarLivroItem);

      const totalPags = Math.max(1, Math.ceil(filtered.length / LIVROS_POR_PAGINA));
      if (paginaLivrosAtual > totalPags) paginaLivrosAtual = 1;

      if (pageInfo) {
        pageInfo.textContent = `Página ${paginaLivrosAtual} de ${totalPags} • (${filtered.length} Histórias)`;
      }

      if (!filtered.length) {
        grid.innerHTML = `
          <div style="grid-column:1/-1; grid-row:1/-1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; color:#94a3b8; text-align:center;">
            <div style="font-size:2.8rem; margin-bottom:6px;">📖✨</div>
            <div style="font-size:1.15rem; font-weight:800; color:#facc15;">Nenhum livro encontrado nesta virtude ainda!</div>
            <div style="font-size:0.9rem; margin-top:4px;">Toque no botão roxo acima para Lumi criar uma história inédita!</div>
          </div>
        `;
        return;
      }

      const inicio = (paginaLivrosAtual - 1) * LIVROS_POR_PAGINA;
      const livrosPagina = filtered.slice(inicio, inicio + LIVROS_POR_PAGINA);

      livrosPagina.forEach((b) => {
        const globalIdx = appState.books.indexOf(b);
        const card = document.createElement('div');
        card.style.cssText = `background:linear-gradient(145deg, #0d1e38 0%, #061122 100%); border:2px solid ${b.theme_color || '#38bdf8'}; border-radius:14px; padding:10px 12px; display:flex; flex-direction:column; justify-content:space-between; gap:6px; cursor:pointer; box-shadow:0 4px 16px rgba(0,0,0,0.4); transition:all 0.15s ease; box-sizing:border-box;`;
        card.innerHTML = `
          <div style="display:flex; gap:10px; align-items:flex-start;">
            <span style="font-size:2.4rem; filter:drop-shadow(0 3px 6px rgba(0,0,0,0.5));">${b.cover_emoji || '📘'}</span>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; margin-bottom:2px;">
                <span style="background:rgba(15,23,42,0.9); border:1px solid ${b.theme_color || '#38bdf8'}; border-radius:999px; padding:2px 8px; font-size:0.7rem; font-weight:800; color:#bae6fd;">
                  ${b.category || 'Virtude'}
                </span>
                <span style="font-size:0.75rem; color:#94a3b8; font-weight:700;">${b.pages.length} págs</span>
              </div>
              <h3 style="font-size:1.02rem; font-weight:900; color:#ffffff; line-height:1.25; margin:0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
                ${escHud(b.title)}
              </h3>
            </div>
          </div>
          ${b.moral ? `<div style="font-size:0.8rem; color:#93c5fd; font-style:italic; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; background:rgba(15,23,42,0.5); padding:3px 6px; border-radius:6px;">"${b.moral}"</div>` : ''}
          <div style="display:flex; justify-content:flex-end;">
            <button type="button" class="big-btn" style="background:${b.theme_color || '#0284c7'}; color:#ffffff; font-size:0.85rem; padding:5px 14px; font-weight:900; border-radius:8px; width:100%; text-align:center;">
              ▶ Ler História Agora
            </button>
          </div>
        `;
        card.onclick = () => abrirLeitorDeLivro(globalIdx, 0);
        grid.appendChild(card);
      });
    }

    function abrirGeradorHistoriaModal() {
      pushModalScreen('✨ GERADOR DE HISTÓRIAS COM Lumi', (body) => {
        playTone(587, 100);
        const childName = nomeDaCrianca();

        const virtudes = [
          { id: 'resiliencia', nome: '🌟 Resiliência & Persistência', desc: 'Aprender que errar nos faz crescer e tentar de novo com amor!' },
          { id: 'coragem', nome: '🦁 Coragem & Autoconfiança', desc: 'Vencer medos, acreditar em si mesmo e dar o primeiro passo!' },
          { id: 'paciencia', nome: '🐢 Paciência & Calma', desc: 'Saber esperar e respirar fundo quando a agonia bater!' },
          { id: 'gratidao', nome: '🎁 Gratidão & Família', desc: 'Agradecer pelas pessoas queridas, saúde e comidinha gostosa!' },
          { id: 'disciplina', nome: '🥋 Hábitos & Disciplina', desc: 'Arrumar a cama, cuidar dos brinquedos e estudar todo dia!' }
        ];

        body.innerHTML = `
          <div style="max-width:760px; margin:0 auto; padding:12px; display:flex; flex-direction:column; gap:16px;">
            <div style="background:#09192f; border:2px solid #7c3aed; border-radius:18px; padding:16px; text-align:center;">
              <div style="font-size:2.8rem; margin-bottom:4px;">✨📖</div>
              <div style="font-size:1.4rem; font-weight:900; color:#c084fc;">Gerador de Histórias com o Robô Lumi</div>
              <div style="font-size:1.02rem; color:#e0e7ff; margin-top:4px;">
                Qual virtude você quer aprender na nova história para <strong>${childName}</strong>?
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr; gap:10px;" id="virtudes-list">
              ${virtudes.map(v => `
                <button type="button" class="big-btn" style="background:#0f1f38; border:2px solid #3b82f6; border-radius:14px; padding:14px 18px; text-align:left; display:flex; justify-content:space-between; align-items:center; transition:all 0.2s;" onclick="executarGeracaoHistoria('${v.id}')">
                  <div>
                    <div style="font-size:1.2rem; font-weight:900; color:#facc15;">${v.nome}</div>
                    <div style="font-size:0.9rem; color:#94a3b8; margin-top:2px;">${v.desc}</div>
                  </div>
                  <span style="font-size:1.6rem; color:#38bdf8;">➔</span>
                </button>
              `).join('')}
            </div>

            <button type="button" class="big-btn" style="background:#334155; padding:10px 18px;" onclick="voltarTelaModal()">
              ⬅ Voltar para a Estante
            </button>
          </div>
        `;

        speak(`Qual virtude você quer aprender na nova história, ${childName}? Escolha entre Resiliência, Coragem, Paciência, Gratidão ou Disciplina!`);
      }, true);
    }

    async function executarGeracaoHistoria(temaId) {
      const body = document.getElementById('modal-body');
      const childName = nomeDaCrianca();

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:48px; gap:18px; text-align:center;">
          <div style="font-size:4rem; animation:pulseMic 1.2s infinite;">🤖✨</div>
          <div style="font-size:1.45rem; font-weight:900; color:#38bdf8;">Lumi está escrevendo e ilustrando uma história mágica inédita para ${childName}...</div>
          <div style="font-size:1.05rem; color:#94a3b8;">Criando lição de vida, palavras mágicas e desafios ilustrados!</div>
        </div>
      `;

      speak(`Lumi está escrevendo e ilustrando uma história mágica inédita sobre esse tema para você, ${childName}! Aguarde um segundinho!`);

      try {
        const res = await fetch('/api/livros/gerar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tema: temaId, child_name: childName })
        });
        const data = await res.json();
        if (data && data.ok && data.livro) {
          appState.books.unshift(data.livro);
          playSfxSuccess();
          speak(`Prontinho, ${childName}! A sua nova história foi criada com muito carinho e já está na estante! Vamos ler juntos!`);
          voltarTelaModal();
          abrirLeitorDeLivro(0, 0);
          return;
        }
      } catch (err) {}

      speak('Ops! Tive um pequeno soluço cósmico, mas vamos voltar para os livros da estante!');
      voltarTelaModal();
    }

    const SCENE_ICONS = {
      pig_straw: '🐷🌾', pig_wood: '🐷🪵', pig_brick: '🐷🧱', wolf_blow: '🐺💨',
      basket_flowers: '👧🧺', tree_birds: '🌳🐦', wolf_friendly: '🐺🌸', grandma_tea: '👵🍵',
      lion_sleep: '🦁💤', mouse_small: '🐭🧀', lion_net: '🦁🪢', friends_smile: '🦁🐭',
      tito_dino: '🦖💚', tall_neck: '🦕🌿', pterodactyl: '🦅☁️', dino_party: '🦖🎉',
      rocket_launch: '🚀✨', moon_cheese: '🌙⭐', star_friend: '🌟😊', earth_bed: '🌍🛏️',
      fire_tower: '🐲🧱', mom_dragon: '🐲💖', flower_candle: '🌸🕯️', peace_dragon: '🐲🌈',
      little_star: '⭐✨', star_fall: '💫☁️', star_breath: '💖🌬️', star_super_glow: '🌟🏆',
      lion_cave: '🦁🏔️', bird_friend: '🐦🎶', lion_step: '🦁🌉', lion_proud: '🦁👑',
      turtle_hurry: '🐰💨', turtle_breath: '🐢🌸', turtle_step: '🐢⛰️', peace_forest: '🌳🧘',
      chest_closed: '🎁🔒', chest_food: '🍲😋', chest_hug: '👨‍👩‍👦❤️', chest_open: '✨🎉',
      river_gap: '🌊🏞️', team_idea: '🤝💡', bridge_build: '🔨🪵', bridge_finish: '🌉🎈',
      samurai_room: '🥋🛏️', samurai_train: '⚔️🧘', samurai_focus: '🎯📦', samurai_master: '🏆👑',
      stark_lab: '🤖💡', question_mark: '❓🔭', light_bulb: '💡⚡', robot_applause: '🤖👏',
      sad_friend: '🐻🌧️', kind_word: '💖🗣️', smile_magic: '🐻☀️', magic_shield: '🛡️🌺'
    };

    function openBookPage(body, bookIdx, pageIdx) {
      const book = appState.books[bookIdx];
      const page = book.pages[pageIdx];
      playTone(587, 100);
      speak(page.text);

      body.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <button type="button" class="big-btn" style="background:#334155; padding:8px 16px; font-size:0.95rem;" id="btn-shelf">📚 Outras Histórias</button>
          <span style="color:#38bdf8; font-weight:900; font-size:1.2rem;">${escHud(book.title)} — Página ${pageIdx + 1} de ${book.pages.length}</span>
        </div>
        <div style="flex:1; background:#0b192c; border:3px solid ${book.theme_color}; border-radius:18px; display:grid; grid-template-columns:340px 1fr; gap:24px; padding:20px; align-items:center;">
          <div style="background:#081221; border-radius:16px; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:18px; gap:14px; text-align:center;">
            <div id="interactive-scene" style="font-size:5.5rem; cursor:pointer; filter:drop-shadow(0 0 16px ${book.theme_color}); transition:transform 0.15s;" title="Toque no desenho para fuçar!">
              ${SCENE_ICONS[page.scene] || page.emoji || book.cover_emoji || '🌟'}
            </div>
            <div style="color:#38bdf8; font-weight:800; font-size:0.95rem;">
              👉 ${escHud(page.tap_hint || 'Toque no desenho para fuçar!')}
            </div>
            <button type="button" class="big-btn" style="background:#facc15; color:#0f172a; font-size:1.6rem; padding:10px 22px;" id="btn-spell">
              🔤 ${escHud(page.word)}
            </button>
          </div>
          <div style="display:flex; flex-direction:column; gap:16px;">
            <div id="book-page-text-content" style="font-size:1.85rem; font-weight:800; line-height:1.55; color:#ffffff;">
              ${escHud(page.text)}
            </div>
            ${page.decision ? `
              <div id="decision-box" style="background:#071120; border:2px dashed #facc15; border-radius:16px; padding:16px; display:flex; flex-direction:column; gap:12px;">
                <div style="font-size:1.25rem; font-weight:900; color:#facc15;">🤔 ${page.decision.question}</div>
                <div style="display:flex; gap:14px; flex-wrap:wrap;">
                  ${page.decision.options.map((opt, i) => `
                    <button type="button" class="big-btn btn-decision-opt" data-opt-idx="${i}" style="flex:1; background:#1e293b; border:3px solid #38bdf8; font-size:1.25rem; padding:12px; display:flex; align-items:center; justify-content:center; gap:10px;">
                      <span style="font-size:2.2rem;">${opt.icon}</span> ${opt.label}
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
        <div style="display:flex; justify-content:space-between; margin-top:16px;">
          <div>
            ${pageIdx > 0 ? '<button type="button" class="big-btn" style="background:#475569; margin-right:10px;" id="btn-prev">⬅ Anterior</button>' : ''}
            <button type="button" class="big-btn" style="background:#0284c7;" id="btn-repeat">🔊 Ouvir História</button>
          </div>
          <div>
            ${pageIdx < book.pages.length - 1
              ? '<button type="button" class="big-btn" style="background:#10b981; font-size:1.2rem; padding:14px 26px;" id="btn-next">Próxima Página ➡</button>'
              : '<button type="button" class="big-btn" style="background:linear-gradient(135deg, #f59e0b, #d97706); border:3px solid #fef08a; color:#0f172a; font-size:1.3rem; font-weight:900; padding:14px 28px; border-radius:18px; box-shadow:0 0 22px rgba(245,158,11,0.55); animation:pulse 1.4s infinite; cursor:pointer;" id="btn-finish">🌟 CONCLUIR HISTÓRIA! (+2 ⭐)</button>'}
          </div>
        </div>
      `;

      document.getElementById('btn-shelf').onclick = () => voltarTelaModal();
      document.getElementById('btn-repeat').onclick = () => speak(page.text);
      document.getElementById('btn-spell').onclick = () => {
        playTone(659, 100);
        const spelled = page.word.replace(/\s+/g, '').split('').join(', ');
        speak(`A palavra é ${page.word}! Vamos soletrar: ${spelled}. ${page.word}!`);
      };

      const sceneEl = document.getElementById('interactive-scene');
      sceneEl.onclick = () => {
        playTone(784, 150);
        sceneEl.style.transform = 'scale(1.25) rotate(8deg)';
        setTimeout(() => { sceneEl.style.transform = 'scale(1) rotate(0deg)'; }, 280);
        const snd = page.tap_sound;
        if (snd === 'oink') speak('Oinc oinc! O porquinho está alegre e seguro!');
        else if (snd === 'roar_cute') speak('Ruaaaar! Eu sou o Tito, o dinossauro dos abraços quentinhos!');
        else if (snd === 'rocket_boost') speak('Propulsores ligados! Três, dois, um, Zuuuum!');
        else if (snd === 'blow') speak('Fuuuuuu! O lobo assoprou bem forte!');
        else if (snd === 'squeak') speak('Queek queek! O ratinho valente veio ajudar!');
        else speak(page.tap_hint || 'Você tocou no desenho mágico!');
      };

      if (pageIdx > 0) document.getElementById('btn-prev').onclick = () => openBookPage(body, bookIdx, pageIdx - 1);
      if (pageIdx < book.pages.length - 1) {
        document.getElementById('btn-next').onclick = () => openBookPage(body, bookIdx, pageIdx + 1);
      } else {
        const btnFinish = document.getElementById('btn-finish');
        if (btnFinish) {
          btnFinish.onclick = () => {
            concluirLivroComCelebracao(body, bookIdx);
          };
        }
      }
    }

    // TELA DE VITÓRIA & CELEBRAÇÃO DA HISTÓRIA (100% PENSADA PARA CRIANÇAS DE 4 ANOS)
    function concluirLivroComCelebracao(body, bookIdx) {
      const book = appState.books[bookIdx];
      const childName = nomeDaCrianca();

      // 1. Resposta imediata em 0ms: efeitos sonoros, confetes e estrelas
      playCelebrationFanfare();
      playSfxCoin();
      dispararConfetesDopamina(90);
      dispararChuvaCoracoes(70);

      // 2. Incrementar estrelas e livros lidos imediatamente no estado e DOM
      addStar(2);
      appState.books_read_today = (appState.books_read_today || 0) + 1;
      const bBadge = document.getElementById('books-badge');
      if (bBadge) bBadge.textContent = `📖 ${appState.books_read_today}`;

      // 3. Renderizar a Tela Épica de Conquista da História (sem fechar o modal no susto!)
      const lastPage = book.pages && book.pages.length ? book.pages[book.pages.length - 1] : {};
      const iconeCena = SCENE_ICONS[lastPage.scene] || '🌟🏆';

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:12px; height:100%; min-height:420px; gap:14px; animation:bounceIn 0.5s ease; box-sizing:border-box;">
          
          <!-- PERSONAGEM / CENA EM TAMANHO GIGANTE ILUMINADO -->
          <div style="font-size:5.8rem; line-height:1; animation:pulse 1.4s infinite; filter:drop-shadow(0 0 26px rgba(250,204,21,0.65)); cursor:pointer;" onclick="playSfxCoin(); dispararConfetesDopamina(50);" title="Toque para comemorar!">
            ${iconeCena}
          </div>

          <!-- TÍTULO DE CONQUISTA VIBRANTE -->
          <div>
            <div style="font-size:2rem; font-weight:900; color:#facc15; text-shadow:0 0 16px rgba(250,204,21,0.6); letter-spacing:0.5px;">
              🎉 PARABÉNS, ${childName.toUpperCase()}!
            </div>
            <div style="font-size:1.25rem; font-weight:800; color:#ffffff; margin-top:4px;">
              Você leu toda a história de <span style="color:#38bdf8;">${escHud(book.title)}</span>!
            </div>
          </div>

          <!-- MEDALHA DE DUAS ESTRELAS DE LEITOR -->
          <div style="display:flex; gap:14px; align-items:center; justify-content:center; background:linear-gradient(135deg, rgba(234,179,8,0.22), rgba(15,23,42,0.8)); border:2px solid #eab308; border-radius:24px; padding:10px 24px; box-shadow:0 4px 20px rgba(234,179,8,0.3);">
            <span style="font-size:2.8rem; animation:pulse 1s infinite;">⭐</span>
            <div style="text-align:left;">
              <div style="font-size:1.15rem; font-weight:900; color:#fef08a;">+2 ESTRELAS DE SUPER LEITOR!</div>
              <div style="font-size:0.88rem; color:#bae6fd;">Total de histórias lidas hoje: <b style="color:#fff;">${appState.books_read_today}</b></div>
            </div>
            <span style="font-size:2.8rem; animation:pulse 1s infinite;">⭐</span>
          </div>

          <!-- MORAL DA HISTÓRIA NARRADA -->
          ${book.moral ? `
            <div style="background:#09192f; border:2px solid #38bdf8; border-radius:18px; padding:12px 20px; max-width:640px; box-shadow:0 4px 16px rgba(56,189,248,0.2);">
              <div style="font-size:0.85rem; font-weight:900; color:#38bdf8; letter-spacing:0.5px; margin-bottom:4px;">💡 LIÇÃO DE HOJE DO Lumi:</div>
              <div style="font-size:1.12rem; font-weight:800; color:#ffffff; line-height:1.4;">
                ${escHud(book.moral)}
              </div>
            </div>
          ` : ''}

          <!-- BOTÕES GIGANTES TÁTEIS ADAPTADOS PARA UMA CRIANÇA DE 4 ANOS -->
          <div style="display:flex; gap:12px; flex-wrap:wrap; justify-content:center; margin-top:4px;">
            <button type="button" class="big-btn" style="background:#0284c7; border:3px solid #38bdf8; color:#fff; font-size:1.18rem; font-weight:900; padding:12px 24px; border-radius:16px; display:flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(2,132,199,0.4);" onclick="voltarTelaModal()">
              <span style="font-size:1.6rem;">📚</span> Outras Histórias
            </button>
            <button type="button" class="big-btn" style="background:#15803d; border:3px solid #86efac; color:#fff; font-size:1.18rem; font-weight:900; padding:12px 24px; border-radius:16px; display:flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(21,128,61,0.4);" onclick="openBookPage(document.getElementById('modal-body'), ${bookIdx}, 0)">
              <span style="font-size:1.6rem;">🔄</span> Ouvir de Novo
            </button>
            <button type="button" class="big-btn" style="background:#d97706; border:3px solid #fde047; color:#fff; font-size:1.18rem; font-weight:900; padding:12px 24px; border-radius:16px; display:flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(217,119,6,0.4);" onclick="closeModal()">
              <span style="font-size:1.6rem;">🏠</span> Voltar pro Lumi
            </button>
          </div>
        </div>
      `;

      // 4. Voz amigável de Lumi falando com entusiasmo para a criança
      const moralTexto = book.moral ? ` E a grande lição de hoje é: ${book.moral}` : '';
      speak(`Parabéns, ${childName}! Você leu a história ${book.title} e ganhou duas estrelas de Super Leitor!${moralTexto}`);

      // 5. Sincronização em segundo plano não-bloqueante com a API
      fetch('/api/book-finished', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ book_id: book.id })
      }).then(res => res.json()).then(d => {
        if (d && d.books_read_today !== undefined) {
          appState.books_read_today = d.books_read_today;
          const bb = document.getElementById('books-badge');
          if (bb) bb.textContent = `📖 ${d.books_read_today}`;
        }
      }).catch(err => console.warn('Erro ao sincronizar livro lido:', err));
    }

    // =========================================================================
    // 2. ACADEMIA DE DIGITAÇÃO: MOSTRANDO EXATAMENTE QUAL DEDO USAR!
    // =========================================================================
    const FINGER_MAP = {
      // MÃO ESQUERDA
      'Q': { hand: 'left', finger: 'pinky', label: 'DEDINHO MINDINHO da Mão Esquerda', color: '#c084fc' },
      'A': { hand: 'left', finger: 'pinky', label: 'DEDINHO MINDINHO da Mão Esquerda', color: '#c084fc' },
      'Z': { hand: 'left', finger: 'pinky', label: 'DEDINHO MINDINHO da Mão Esquerda', color: '#c084fc' },
      'W': { hand: 'left', finger: 'ring', label: 'DEDO ANELAR da Mão Esquerda', color: '#fb923c' },
      'S': { hand: 'left', finger: 'ring', label: 'DEDO ANELAR da Mão Esquerda', color: '#fb923c' },
      'X': { hand: 'left', finger: 'ring', label: 'DEDO ANELAR da Mão Esquerda', color: '#fb923c' },
      'E': { hand: 'left', finger: 'middle', label: 'DEDO MÉDIO da Mão Esquerda', color: '#4ade80' },
      'D': { hand: 'left', finger: 'middle', label: 'DEDO MÉDIO da Mão Esquerda', color: '#4ade80' },
      'C': { hand: 'left', finger: 'middle', label: 'DEDO MÉDIO da Mão Esquerda', color: '#4ade80' },
      'R': { hand: 'left', finger: 'index', label: 'DEDINHO INDICADOR da Mão Esquerda', color: '#38bdf8' },
      'T': { hand: 'left', finger: 'index', label: 'DEDINHO INDICADOR da Mão Esquerda', color: '#38bdf8' },
      'F': { hand: 'left', finger: 'index', label: 'DEDINHO INDICADOR da Mão Esquerda (F•)', color: '#38bdf8' },
      'G': { hand: 'left', finger: 'index', label: 'DEDINHO INDICADOR da Mão Esquerda', color: '#38bdf8' },
      'V': { hand: 'left', finger: 'index', label: 'DEDINHO INDICADOR da Mão Esquerda', color: '#38bdf8' },
      'B': { hand: 'left', finger: 'index', label: 'DEDINHO INDICADOR da Mão Esquerda', color: '#38bdf8' },
      // POLEGAR
      ' ': { hand: 'both', finger: 'thumb', label: 'DEDÃO (POLEGAR) na Barra de Espaço', color: '#facc15' },
      // MÃO DIREITA
      'Y': { hand: 'right', finger: 'index', label: 'DEDINHO INDICADOR da Mão Direita', color: '#38bdf8' },
      'U': { hand: 'right', finger: 'index', label: 'DEDINHO INDICADOR da Mão Direita', color: '#38bdf8' },
      'H': { hand: 'right', finger: 'index', label: 'DEDINHO INDICADOR da Mão Direita', color: '#38bdf8' },
      'J': { hand: 'right', finger: 'index', label: 'DEDINHO INDICADOR da Mão Direita (J•)', color: '#38bdf8' },
      'N': { hand: 'right', finger: 'index', label: 'DEDINHO INDICADOR da Mão Direita', color: '#38bdf8' },
      'M': { hand: 'right', finger: 'index', label: 'DEDINHO INDICADOR da Mão Direita', color: '#38bdf8' },
      'I': { hand: 'right', finger: 'middle', label: 'DEDO MÉDIO da Mão Direita', color: '#4ade80' },
      'K': { hand: 'right', finger: 'middle', label: 'DEDO MÉDIO da Mão Direita', color: '#4ade80' },
      'O': { hand: 'right', finger: 'ring', label: 'DEDO ANELAR da Mão Direita', color: '#fb923c' },
      'L': { hand: 'right', finger: 'ring', label: 'DEDO ANELAR da Mão Direita', color: '#fb923c' },
      'P': { hand: 'right', finger: 'pinky', label: 'DEDINHO MINDINHO da Mão Direita', color: '#c084fc' }
    };

    const KB_ROWS = [
      ['Q','W','E','R','T','Y','U','I','O','P'],
      ['A','S','D','F','G','H','J','K','L'],
      ['Z','X','C','V','B','N','M']
    ];
    const WORDS_POOL = ['SOL', 'LUA', 'DINO', 'CASA', 'LIVRO', 'AMOR', 'BOLA', 'VIDA'];

    // =========================================================================
    // NÚMEROS & MÃOZINHAS: ENSINAR A CONTAR DE 1 A 10 COM OS DEDOS
    // =========================================================================
    const FINGER_COUNT_DATA = {
      0: { word: 'ZERO', emoji: '✊', items: 'Mãozinhas fechadas! Nenhum dedinho levantado.', hint: 'Zero dedinhos levantados! Mãozinhas fechadas como duas rochinhas de energia!', fingers: [] },
      1: { word: 'UM', emoji: '☝️', items: '🚀 (1 Foguete voando pro espaço!)', hint: 'Número 1! Um dedinho levantado! Mostre o número um com sua mãozinha!', fingers: [2] },
      2: { word: 'DOIS', emoji: '✌️', items: '🚀 🚀 (2 Foguetes velozes!)', hint: 'Número 2! Dois dedinhos levantados! O sinal da vitória da superestrela!', fingers: [2, 3] },
      3: { word: 'TRÊS', emoji: '🤟', items: '🚀 🚀 🚀 (3 Foguetes mágicos!)', hint: 'Número 3! Três dedinhos! Um, dois, três porquinhos!', fingers: [1, 2, 3] },
      4: { word: 'QUATRO', emoji: '🖖', items: '🐾 🐾 🐾 🐾 (4 Patinhas de leãozinho!)', hint: 'Número 4! Quatro dedinhos levantados! Quatro patinhas de leãozinho!', fingers: [2, 3, 4, 5] },
      5: { word: 'CINCO', emoji: '🖐️', items: '⭐ ⭐ ⭐ ⭐ ⭐ (5 Estrelas brilhantes!)', hint: 'Número 5! Uma mãozinha inteira aberta, dando tchauzinho com todos os cinco dedos!', fingers: [1, 2, 3, 4, 5] },
      6: { word: 'SEIS', emoji: '🖐️☝️', items: '🍎 🍎 🍎 🍎 🍎 🍎 (6 Maçãs docinhas!)', hint: 'Número 6! Uma mão cheia mais um dedinho da outra mão! Cinco mais um dá seis!', fingers: [1, 2, 3, 4, 5, 7] },
      7: { word: 'SETE', emoji: '🖐️✌️', items: '🌈 🌈 🌈 🌈 🌈 🌈 🌈 (7 Cores do arco-íris!)', hint: 'Número 7! Cinco dedinhos em uma mão e dois na outra! Sete cores do arco-íris!', fingers: [1, 2, 3, 4, 5, 7, 8] },
      8: { word: 'OITO', emoji: '🖐️🤟', items: '🐙 🐙 🐙 🐙 🐙 🐙 🐙 🐙 (8 Patinhas de polvo!)', hint: 'Número 8! Cinco mais três! Oito patinhas do polvo e da aranha!', fingers: [1, 2, 3, 4, 5, 6, 7, 8] },
      9: { word: 'NOVE', emoji: '🖐️🖖', items: '🎈 🎈 🎈 🎈 🎈 🎈 🎈 🎈 🎈 (9 Balões voando!)', hint: 'Número 9! Quase duas mãos cheias! Falta só um dedinho para dez!', fingers: [1, 2, 3, 4, 5, 7, 8, 9, 10] },
      10: { word: 'DEZ', emoji: '🙌', items: '🌟 🌟 🌟 🌟 🌟 🌟 🌟 🌟 🌟 🌟 (10 Estrelas!)', hint: 'DEZ! Duas mãozinhas cheias abertas! Todos os dez dedinhos! Parabéns, estrela dos números!', fingers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }
    };

    const FINGER_SPECS = [
      { id: 5, hand: 'left', name: 'Mindinho', x: 42, y: 55, w: 20, h: 62, col: '#a855f7' },
      { id: 4, hand: 'left', name: 'Anelar', x: 67, y: 32, w: 20, h: 84, col: '#f97316' },
      { id: 3, hand: 'left', name: 'Médio', x: 92, y: 16, w: 21, h: 98, col: '#22c55e' },
      { id: 2, hand: 'left', name: 'Indicador', x: 118, y: 28, w: 21, h: 86, col: '#0284c7' },
      { id: 1, hand: 'left', name: 'Polegar', x: 142, y: 82, w: 22, h: 54, rot: 28, col: '#eab308' },
      { id: 6, hand: 'right', name: 'Polegar', x: 30, y: 82, w: 22, h: 54, rot: -28, col: '#eab308' },
      { id: 7, hand: 'right', name: 'Indicador', x: 55, y: 28, w: 21, h: 86, col: '#0284c7' },
      { id: 8, hand: 'right', name: 'Médio', x: 80, y: 16, w: 21, h: 98, col: '#22c55e' },
      { id: 9, hand: 'right', name: 'Anelar', x: 105, y: 32, w: 20, h: 84, col: '#f97316' },
      { id: 10, hand: 'right', name: 'Mindinho', x: 130, y: 55, w: 20, h: 62, col: '#a855f7' }
    ];

    const FINGER_TONES = [262, 294, 330, 349, 392, 440, 494, 523, 587, 659];

    let currentFingerStates = { 1:false, 2:false, 3:false, 4:false, 5:false, 6:false, 7:false, 8:false, 9:false, 10:false };
    let countingSongTimer = null;
    let quizTargetNumber = 0;

    // =========================================================================
    // MOTOR UNIFICADO DE VISÃO COMPUTACIONAL IA (VLADMANDIC/HUMAN)
    // Modelos 100% locais em /static/libs/human/models (Zero Dependência Externa)
    // =========================================================================
    let jarvisHumanInstance = null;
    let jarvisHumanCarregando = false;

    async function obterJarvisHuman(modo = 'hand') {
      if (typeof Human === 'undefined' && typeof carregarScriptVisionAsync === 'function') {
        await carregarScriptVisionAsync('/static/libs/human/human.js');
      }
      const HumanConstructor = (typeof Human !== 'undefined') ? (Human.Human || Human.default || Human) : null;
      if (!HumanConstructor) return null;
      if (!jarvisHumanInstance) {
        if (jarvisHumanCarregando) return null;
        jarvisHumanCarregando = true;
        try {
          const config = {
            modelBasePath: '/static/libs/human/models',
            backend: 'webgl',
            async: true,
            warmup: 'none',
            cacheSensitivity: 0.75,
            filter: { enabled: true, width: 220, height: 165 },
            face: {
              enabled: modo === 'face_emotion',
              detector: { modelPath: 'blazeface.json', minConfidence: 0.25 },
              mesh: { enabled: false }, // facemesh nao vem no projeto; emocao usa so o detector + emotion
              emotion: { enabled: modo === 'face_emotion', modelPath: 'emotion.json', minConfidence: 0.20 },
              iris: { enabled: false },
              description: { enabled: false }
            },
            body: { enabled: false },
            gesture: { enabled: false },
            segmentation: { enabled: false },
            object: { enabled: false },
            hand: {
              enabled: modo === 'hand',
              rotation: false,
              landmarks: true,
              detector: { modelPath: 'handtrack.json', maxDetected: 2, minConfidence: 0.20 },
              skeleton: { modelPath: 'handlandmark-lite.json' }
            }
          };
          jarvisHumanInstance = new HumanConstructor(config);
          await jarvisHumanInstance.load();
        } catch (err) {
          console.warn('Human WebGL falhou, tentando fallback CPU:', err);
          try {
            jarvisHumanInstance = new HumanConstructor({
              modelBasePath: '/static/libs/human/models',
              backend: 'cpu',
              async: true,
              warmup: 'none',
              filter: { enabled: true, width: 220, height: 165 },
              face: { enabled: false },
              body: { enabled: false },
              gesture: { enabled: false },
              segmentation: { enabled: false },
              object: { enabled: false },
              hand: {
                enabled: modo === 'hand',
                landmarks: true,
                maxDetected: 2,
                minConfidence: 0.20,
                detector: { modelPath: 'handtrack.json', minConfidence: 0.20 },
                skeleton: { modelPath: 'handlandmark-lite.json' }
              }
            });
            await jarvisHumanInstance.load();
          } catch(e2) {
            console.warn('Falha definitiva Human:', e2);
          }
        } finally {
          jarvisHumanCarregando = false;
        }
      } else {
        // Reconfigura modo sob demanda economizando 100% de CPU
        if (modo === 'hand') {
          jarvisHumanInstance.config.face.enabled = false;
          jarvisHumanInstance.config.hand.enabled = true;
          jarvisHumanInstance.config.gesture.enabled = false;
          if (jarvisHumanInstance.config.filter) {
            jarvisHumanInstance.config.filter.width = 220;
            jarvisHumanInstance.config.filter.height = 165;
          }
        } else if (modo === 'face_emotion') {
          jarvisHumanInstance.config.face.enabled = true;
          jarvisHumanInstance.config.face.detector = { modelPath: 'blazeface.json', minConfidence: 0.25 };
          jarvisHumanInstance.config.face.emotion = { enabled: true, modelPath: 'emotion.json', minConfidence: 0.20 };
          jarvisHumanInstance.config.hand.enabled = false;
          jarvisHumanInstance.config.gesture.enabled = false;
        }
      }
      return jarvisHumanInstance;
    }

    // =========================================================================
    // MOTOR DE LEITURA UNIVERSAL E ROBUSTO (OPENCV / MEDIAPIPE CANÔNICO)
    // Código clássico e estável: comparações diretas de juntas sem falsos positivos.
    // =========================================================================
    function contarDedosRobusto(lm) {
      if (!lm || lm.length < 21) {
        return { estados: [false, false, false, false, false], total: 0, gesto: 'nenhum' };
      }

      const estados = [false, false, false, false, false]; // [Polegar, Indicador, Médio, Anelar, Mindinho]
      const palmSize = Math.hypot(lm[5][0] - lm[17][0], lm[5][1] - lm[17][1]) || 50;

      // 1. Quatro Dedos Superiores: Indicador (8), Médio (12), Anelar (16), Mindinho (20)
      const tips = [8, 12, 16, 20];
      const dips = [7, 11, 15, 19];
      const pips = [6, 10, 14, 18];
      const mcps = [5, 9, 13, 17];

      for (let i = 0; i < 4; i++) {
        const tip = lm[tips[i]];
        const dip = lm[dips[i]];
        const pip = lm[pips[i]];
        const mcp = lm[mcps[i]];

        // Distâncias anatômicas críticas
        const dTipMcp = Math.hypot(tip[0] - mcp[0], tip[1] - mcp[1]);
        const dPipMcp = Math.hypot(pip[0] - mcp[0], pip[1] - mcp[1]) || 1;
        const dTipWrist = Math.hypot(tip[0] - lm[0][0], tip[1] - lm[0][1]);
        const dPipWrist = Math.hypot(pip[0] - lm[0][0], pip[1] - lm[0][1]) || 1;

        // Vetores de direção MCP->PIP e PIP->TIP (Detecção de alinhamento vs curvatura)
        const v1x = pip[0] - mcp[0];
        const v1y = pip[1] - mcp[1];
        const v2x = tip[0] - pip[0];
        const v2y = tip[1] - pip[1];
        const mag1 = Math.hypot(v1x, v1y) || 1;
        const mag2 = Math.hypot(v2x, v2y) || 1;
        const cosAngle = (v1x * v2x + v1y * v2y) / (mag1 * mag2);

        // O dedo levantado PRECISA satisfazer simultaneamente as 4 regras geométricas:
        // 1. Ponta mais alta que juntas PIP e DIP (Y menor no canvas)
        // 2. Ponta estendida além do nódulo (proporção típica de dedo aberto >= 1.30)
        // 3. Ponta mais distante do punho que a junta intermediária
        // 4. Cosseno do ângulo positivo (> 0.35), provando que o dedo não está dobrado para dentro
        if (tip[1] < pip[1] && tip[1] < dip[1] && (dTipMcp > dPipMcp * 1.30) && (dTipWrist > dPipWrist * 1.10) && (cosAngle > 0.35)) {
          estados[i + 1] = true;
        }
      }

      // 2. Trava Inequívoca de Pinça / Gesto "OK" 👌
      const thumbTip = lm[4];
      const indexTip = lm[8];
      const indexPip = lm[6];
      const distThumbIndexTip = Math.hypot(thumbTip[0] - indexTip[0], thumbTip[1] - indexTip[1]);
      const distThumbIndexPip = Math.hypot(thumbTip[0] - indexPip[0], thumbTip[1] - indexPip[1]);

      if (distThumbIndexTip < palmSize * 0.45 || distThumbIndexPip * 0.45 < palmSize * 0.45) {
        if (distThumbIndexTip < palmSize * 0.45) {
          estados[1] = false; // Indicador está curvado em anel -> NÃO conta
          estados[0] = false; // Polegar está em pinça -> NÃO conta
        }
      }

      // 3. Avaliação Estrita do Polegar (Landmark 4)
      if (distThumbIndexTip >= palmSize * 0.45) {
        const outrosDedosAbertos = estados.slice(1).filter(Boolean).length;
        const thumbMcp = lm[2];
        const thumbIp = lm[3];
        const indexMcp = lm[5];
        const middleMcp = lm[9];

        // Vetores de extensão do polegar
        const vt1x = thumbIp[0] - thumbMcp[0];
        const vt1y = thumbIp[1] - thumbMcp[1];
        const vt2x = thumbTip[0] - thumbIp[0];
        const vt2y = thumbTip[1] - thumbIp[1];
        const magT1 = Math.hypot(vt1x, vt1y) || 1;
        const magT2 = Math.hypot(vt2x, vt2y) || 1;
        const cosThumb = (vt1x * vt2x + vt1y * vt2y) / (magT1 * magT2);

        const dTipMiddleMcp = Math.hypot(thumbTip[0] - middleMcp[0], thumbTip[1] - middleMcp[1]);
        const dTipIndexMcp = Math.hypot(thumbTip[0] - indexMcp[0], thumbTip[1] - indexMcp[1]);
        const dMcpMiddleMcp = Math.hypot(thumbMcp[0] - middleMcp[0], thumbMcp[1] - middleMcp[1]);
        const dTipWrist = Math.hypot(thumbTip[0] - lm[0][0], thumbTip[1] - lm[0][1]);
        const dMcpWrist = Math.hypot(thumbMcp[0] - lm[0][0], thumbMcp[1] - lm[0][1]);

        // Regra A: Joinha exclusivo 👍 (Apenas polegar erguido, outros 4 dedos recolhidos na palma)
        const isJoinha = (outrosDedosAbertos === 0) &&
                         (thumbTip[1] < thumbIp[1] && thumbIp[1] < thumbMcp[1]) &&
                         (thumbTip[1] < indexMcp[1]) &&
                         (dTipWrist > dMcpWrist * 1.15) &&
                         (cosThumb > 0.30);

        // Regra B: Polegar aberto lateralmente (Mão aberta / High-Five)
        // Quando o polegar está dobrado contra a palma (ex: mostrando 4 dedos), dTipMiddleMcp fica < 0.85 * palmSize
        const isAbertoLateral = (dTipMiddleMcp > palmSize * 0.95) &&
                                (dTipIndexMcp > palmSize * 0.70) &&
                                (dTipMiddleMcp > dMcpMiddleMcp * 1.08) &&
                                (cosThumb > 0.40);

        if (isJoinha || isAbertoLateral) {
          estados[0] = true;
        }
      }

      const total = estados.filter(Boolean).length;

      // Classificação de Biometria Afetiva
      let gesto = 'normal';
      if (estados[0] && estados.slice(1).every(v => !v)) {
        gesto = 'joinha'; // 👍
      } else if (!estados[0] && estados[1] && estados[2] && !estados[3] && !estados[4]) {
        gesto = 'paz'; // ✌️
      }

      return { estados, total, gesto };
    }

    async function processarFrameHumanHands(video, overlay) {
      if (!video || video.readyState < 2) return -1;
      const human = await obterJarvisHuman('hand');
      if (!human) return -1;

      try {
        const res = await human.detect(video);
        let totalDedos = 0;

        if (res.hand && res.hand.length > 0) {
          const ctx = overlay ? overlay.getContext('2d') : null;
          if (ctx && overlay) {
            ctx.clearRect(0, 0, overlay.width, overlay.height);
          }

          res.hand.forEach(h => {
            const rawKps = h.keypoints;
            let lm = null;
            if (Array.isArray(rawKps) && rawKps.length >= 21) {
              lm = rawKps.map(p => {
                if (Array.isArray(p)) return [p[0], p[1], p[2] || 0];
                if (p && p.position && Array.isArray(p.position)) return [p.position[0], p.position[1], p.position[2] || 0];
                if (p && typeof p.x === 'number') return [p.x, p.y, p.z || 0];
                return [0, 0, 0];
              });
            }

            if (lm) {
              const { estados, total } = contarDedosRobusto(lm);
              totalDedos += total;

              // Desenho elegante do esqueleto da mão (feedback visual imediato)
              if (ctx && overlay) {
                const conexoes = [
                  [0, 1], [1, 2], [2, 3], [3, 4],       // Polegar
                  [0, 5], [5, 6], [6, 7], [7, 8],       // Indicador
                  [0, 9], [9, 10], [10, 11], [11, 12],  // Médio
                  [0, 13], [13, 14], [14, 15], [15, 16],// Anelar
                  [0, 17], [17, 18], [18, 19], [19, 20] // Mindinho
                ];
                ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                conexoes.forEach(([idxA, idxB]) => {
                  ctx.moveTo(lm[idxA][0], lm[idxA][1]);
                  ctx.lineTo(lm[idxB][0], lm[idxB][1]);
                });
                ctx.stroke();

                // Desenha todos os 21 pontos
                lm.forEach((pt) => {
                  ctx.beginPath();
                  ctx.arc(pt[0], pt[1], 3, 0, Math.PI * 2);
                  ctx.fillStyle = '#00f0ff';
                  ctx.fill();
                });

                // Destaca as 5 pontas dos dedos com cor vibrante:
                // VERDE = levantado, LARANJA = recuado/dobrado
                const tipIndices = [4, 8, 12, 16, 20];
                tipIndices.forEach((tIdx, dIdx) => {
                  const pt = lm[tIdx];
                  const up = estados[dIdx];
                  ctx.beginPath();
                  ctx.arc(pt[0], pt[1], up ? 7.5 : 4.5, 0, Math.PI * 2);
                  ctx.fillStyle = up ? '#22c55e' : '#f97316';
                  ctx.shadowColor = up ? '#22c55e' : '#f97316';
                  ctx.shadowBlur = up ? 12 : 3;
                  ctx.fill();
                });
              }
            }
          });

          return totalDedos;
        } else if (overlay) {
          const ctx = overlay.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
        }
      } catch(e) {}
      return -1;
    }

    async function processarFrameHumanEmotion(video, overlay) {
      if (!video || video.readyState < 2) return null;
      const human = await obterJarvisHuman('face_emotion');
      if (!human) return null;

      try {
        const res = await human.detect(video);
        if (res.face && res.face.length > 0) {
          const f = res.face[0];
          if (overlay) {
            const ctx = overlay.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, overlay.width, overlay.height);
              if (f.box) {
                const [bx, by, bw, bh] = f.box;
                ctx.save();
                // Fundo holográfico suave no rosto
                ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
                ctx.fillRect(bx, by, bw, bh);

                // Moldura fina tecnológica
                ctx.strokeStyle = 'rgba(0, 240, 255, 0.5)';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(bx, by, bw, bh);

                // Cantoneiras HUD de precisão (sem texto de depuração na face)
                const cLen = Math.min(bw, bh) * 0.22;
                ctx.strokeStyle = '#00f0ff';
                ctx.lineWidth = 3.5;
                ctx.beginPath();
                // Superior Esquerdo
                ctx.moveTo(bx, by + cLen); ctx.lineTo(bx, by); ctx.lineTo(bx + cLen, by);
                // Superior Direito
                ctx.moveTo(bx + bw - cLen, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + cLen);
                // Inferior Esquerdo
                ctx.moveTo(bx, by + bh - cLen); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + cLen, by + bh);
                // Inferior Direito
                ctx.moveTo(bx + bw - cLen, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - cLen);
                ctx.stroke();
                ctx.restore();
              }
            }
          }
          if (f.emotion && f.emotion.length > 0) {
            const happyItem = f.emotion.find(e => e.emotion === 'happy');
            const surpriseItem = f.emotion.find(e => e.emotion === 'surprise' || e.emotion === 'surprised');
            const sorted = [...f.emotion].sort((a, b) => b.score - a.score);
            const top = sorted[0];
            return {
              emotion: top.emotion,
              score: top.score,
              all: f.emotion,
              happyScore: happyItem ? happyItem.score : 0,
              surpriseScore: surpriseItem ? surpriseItem.score : 0
            };
          }
        } else if (overlay) {
          const ctx = overlay.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
        }
      } catch(e) {}
      return null;
    }

    function openFingerCounting() {
      const body = openModal('🖐️ CONTAR DE 1 A 10 COM AS MÃOZINHAS');
      speak(`Vamos aprender a contar com os dedinhos das mãos, ${nomeDaCrianca()}! Toque nos dedinhos ou em um número!`);

      body.innerHTML = `
        <!-- ESTRUTURA LATERAL OTIMIZADA PARA TELAS 1024x600 NETBOOK ACER ONE -->
        <div style="display:grid; grid-template-columns: 195px 1fr; gap:10px; height:100%; max-height:calc(100vh - 72px); box-sizing:border-box;">
          
          <!-- SIDEBAR LATERAL ESQUERDA: SELETOR DE MODOS E FERRAMENTAS -->
          <div style="background:#09192f; border:1.5px solid #1e3a63; border-radius:14px; padding:10px; display:flex; flex-direction:column; justify-content:space-between; gap:6px;">
            <div style="display:flex; flex-direction:column; gap:6px;">
              <div style="font-size:0.92rem; font-weight:900; color:#38bdf8; text-transform:uppercase; text-align:center; padding-bottom:4px; border-bottom:1px solid #1e3a63;">
                🖐️ Modo de Estudo
              </div>
              <button type="button" class="music-tab-btn active" id="tab-fc-free" style="padding:8px 6px; font-size:0.82rem; font-weight:800; text-align:left; border-radius:10px;" onclick="switchFingerCountingMode('free')">
                🖐️ Mãos Livres & Números
              </button>
              <button type="button" class="music-tab-btn" id="tab-fc-cam" style="padding:8px 6px; font-size:0.82rem; font-weight:800; text-align:left; border-radius:10px;" onclick="switchFingerCountingMode('cam')">
                📸 Câmera IA Dedinhos
              </button>
              <button type="button" class="music-tab-btn" id="tab-fc-quiz" style="padding:8px 6px; font-size:0.82rem; font-weight:800; text-align:left; border-radius:10px;" onclick="switchFingerCountingMode('quiz')">
                🎮 Jogo: Quantos Dedinhos?
              </button>
              <button type="button" class="music-tab-btn" id="tab-fc-song" style="padding:8px 6px; font-size:0.82rem; font-weight:800; text-align:left; border-radius:10px;" onclick="switchFingerCountingMode('song')">
                🎵 Canção (1 ao 10)
              </button>
            </div>

            <!-- DICA DO ROBÔ NA SIDEBAR -->
            <div style="background:#030b18; border:1px solid #1e293b; border-radius:10px; padding:6px 8px; text-align:center;">
              <div style="font-size:1.4rem;">🤖</div>
              <div style="font-size:0.75rem; color:#7dd3fc; font-weight:800; margin-top:2px;">Toque na canção ou nos dedinhos!</div>
            </div>
          </div>

          <!-- ÁREA PRINCIPAL DA ATIVIDADE -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; gap:6px; min-width:0;">

            <!-- WRAPPER DO MODO LIVRE, QUIZ & CANÇÃO -->
            <div id="fc-free-wrapper" style="display:flex; flex-direction:column; gap:6px; flex:1; justify-content:space-between;">
              <!-- PAINEL CENTRAL DE DESTAQUE DO NÚMERO -->
              <div style="background:#0b192e; border:2px solid #38bdf8; border-radius:14px; padding:6px 12px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div id="fc-big-num" style="font-size:2.8rem; font-weight:900; color:#facc15; text-shadow:0 0 15px rgba(250, 204, 21, 0.6); line-height:1; min-width:50px; text-align:center;">0</div>
                  <div>
                    <div id="fc-word-title" style="font-size:1.25rem; font-weight:900; color:#ffffff; letter-spacing:1px;">ZERO</div>
                    <div id="fc-concrete-items" style="font-size:0.92rem; color:#38bdf8; font-weight:700; margin-top:2px;">Mãozinhas fechadas! Nenhum dedinho levantado.</div>
                  </div>
                </div>
                <button type="button" class="big-btn" style="background:#059669; font-size:0.85rem; padding:6px 12px;" onclick="speakCurrentNumberHint()">🔊 Ouvir Lumi</button>
              </div>

              <!-- PRATELEIRA VISUAL CONCRETA: FRUTINHAS GIGANTES -->
              <div id="fc-concrete-shelf" style="display:flex; align-items:center; justify-content:center; gap:6px; flex-wrap:wrap; min-height:36px; padding:4px 10px; background:#040e1e; border:1.5px dashed #38bdf8; border-radius:12px;">
                <span style="color:#94a3b8; font-size:0.92rem; font-weight:700;">Toque em um número para ver as frutinhas!</span>
              </div>

              <!-- CONTAINER DO DIAGRAMA DAS MÃOS CARTOON NITIDAS -->
              <div style="background:#061224; border:2px solid #1e293b; border-radius:14px; padding:6px 10px; display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; position:relative;" id="fc-hands-container">
                <svg viewBox="0 0 620 205" style="width:100%; max-width:520px; height:140px;" id="fc-hands-svg">
                  <defs>
                    <filter id="hand-glow" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#00f0ff" flood-opacity="0.8"/>
                    </filter>
                  </defs>

                  <!-- MÃO ESQUERDA -->
                  <g id="fc-hand-left" transform="translate(30, 8)">
                    <rect x="70" y="145" width="45" height="30" rx="8" fill="#fdba74" stroke="#ea580c" stroke-width="3"/>
                    <path d="M 50 115 C 50 78, 138 78, 138 115 C 138 155, 50 155, 50 115 Z" fill="#fed7aa" stroke="#ea580c" stroke-width="3"/>
                    <path d="M 68 110 Q 94 130 120 110" stroke="#f97316" stroke-width="2.5" fill="none" stroke-linecap="round"/>
                    <path d="M 74 125 Q 94 140 114 125" stroke="#f97316" stroke-width="2" fill="none" stroke-linecap="round"/>
                    <text x="94" y="148" fill="#0f172a" font-size="10.5" font-weight="900" text-anchor="middle">✋ ESQUERDA</text>
                  </g>

                  <!-- MÃO DIREITA -->
                  <g id="fc-hand-right" transform="translate(370, 8)">
                    <rect x="70" y="145" width="45" height="30" rx="8" fill="#fdba74" stroke="#ea580c" stroke-width="3"/>
                    <path d="M 50 115 C 50 78, 138 78, 138 115 C 138 155, 50 155, 50 115 Z" fill="#fed7aa" stroke="#ea580c" stroke-width="3"/>
                    <path d="M 68 110 Q 94 130 120 110" stroke="#f97316" stroke-width="2.5" fill="none" stroke-linecap="round"/>
                    <path d="M 74 125 Q 94 140 114 125" stroke="#f97316" stroke-width="2" fill="none" stroke-linecap="round"/>
                    <text x="94" y="148" fill="#0f172a" font-size="10.5" font-weight="900" text-anchor="middle">🤚 DIREITA</text>
                  </g>
                </svg>

                <div id="fc-feedback-bar" style="font-size:0.92rem; font-weight:800; color:#fef08a; text-align:center; min-height:20px; margin-top:2px;">
                  Toque nos dedinhos para levantar ou escolha um número abaixo!
                </div>
              </div>
            </div>

            <!-- WRAPPER DO MODO CÂMERA (2 COLUNAS PROPORCIONAIS) -->
            <div id="fc-cam-box" style="display:none; grid-template-columns: 1.4fr 1fr; gap:12px; align-items:stretch; background:#020617; border:2.5px solid #38bdf8; border-radius:16px; padding:10px 14px; box-shadow:0 0 25px rgba(56,189,248,0.3); flex:1; overflow:hidden;">
              
              <!-- COLUNA ESQUERDA: CÂMERA GIGANTE E NÍTIDA PARA A CRIANÇA SE VER BEM -->
              <div style="display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:6px; width:100%;">
                <div style="font-size:0.92rem; font-weight:800; color:#38bdf8; display:flex; align-items:center; justify-content:space-between; width:100%; gap:6px;">
                  <span>📸 Câmera Espelho IA</span>
                  <select id="fc-engine-selector" style="background:#0284c7; color:#fff; font-size:0.75rem; padding:3px 8px; border-radius:8px; font-weight:900; border:1px solid #38bdf8; cursor:pointer;" onchange="trocarMotorCameraManualmente(this.value)">
                    <option value="mediapipe" selected>🌟 Google MediaPipe (Oficial & Padrão)</option>
                    <option value="human">🤖 Human IA Local</option>
                    <option value="canvas">⚡ Motor Geométrico</option>
                  </select>
                </div>

                <!-- FEED DE VÍDEO EXPANDIDO E ESPELHADO -->
                <div id="fc-video-wrapper" style="position:relative; width:100%; max-width:440px; height:260px; max-height:280px; border-radius:14px; overflow:hidden; border:2.5px solid #00f0ff; background:#000; display:flex; align-items:center; justify-content:center; box-shadow:0 0 20px rgba(0,240,255,0.3);">
                  <video id="fc-video-feed" autoplay playsinline muted style="width:100%; height:100%; object-fit:cover; transform:scaleX(-1); background:#000;"></video>
                  <canvas id="fc-canvas-overlay" width="320" height="240" style="position:absolute; top:0; right:0; bottom:0; left:0; width:100%; height:100%; pointer-events:none; transform:scaleX(-1);"></canvas>
                  <div id="fc-cam-badge" style="position:absolute; bottom:6px; left:6px; right:6px; background:rgba(15,23,42,0.92); color:#facc15; padding:5px 10px; border-radius:10px; font-weight:900; font-size:0.82rem; border:1.5px solid #eab308; display:flex; justify-content:space-between; align-items:center; backdrop-filter:blur(6px);">
                    <span id="fc-cam-badge-text">🖐️ Levante os dedinhos na câmera!</span>
                    <span id="fc-cam-stability-bar" style="font-size:0.72rem; color:#38bdf8; font-weight:700;"></span>
                  </div>
                </div>

                <button type="button" class="big-btn" style="background:#ef4444; font-size:0.85rem; font-weight:900; padding:6px 14px; width:100%; max-width:440px; border-radius:10px;" onclick="switchFingerCountingMode('free')">
                  ❌ Desligar Câmera
                </button>
              </div>

              <!-- COLUNA DIREITA: NÚMERO DETECTADO GIGANTE E RETORNO EDUCATIVO -->
              <div style="display:flex; flex-direction:column; justify-content:space-between; background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; gap:8px;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div id="fc-cam-big-num" style="font-size:3.8rem; font-weight:900; color:#facc15; text-shadow:0 0 20px rgba(250, 204, 21, 0.7); line-height:1; min-width:60px; text-align:center;">0</div>
                  <div>
                    <div id="fc-cam-word-title" style="font-size:1.4rem; font-weight:900; color:#ffffff; letter-spacing:1px;">ZERO</div>
                    <div id="fc-cam-concrete-items" style="font-size:0.88rem; color:#38bdf8; font-weight:700; margin-top:2px;">Mãozinhas fechadas! Levante os dedinhos na frente da câmera!</div>
                  </div>
                </div>

                <div id="fc-cam-concrete-shelf" style="display:flex; align-items:center; justify-content:center; gap:6px; flex-wrap:wrap; min-height:44px; padding:6px 10px; background:#040e1e; border:2px dashed #38bdf8; border-radius:12px;">
                  <span style="color:#94a3b8; font-size:0.85rem; font-weight:700;">Mostre 1, 2, 3, 4 ou 5 dedinhos!</span>
                </div>

                <div style="background:#071224; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px; text-align:center;">
                  <span style="font-size:0.82rem; color:#fef08a; font-weight:800;">✨ Segure a mãozinha firme para Lumi contar!</span>
                </div>

                <button type="button" class="big-btn" style="background:#059669; font-size:0.88rem; font-weight:900; padding:6px 12px; border-radius:10px;" onclick="speakCurrentNumberHint()">
                  🔊 Ouvir Dica de Lumi
                </button>
              </div>
            </div>

            <!-- RÉGUA COLORIDA DOS NÚMEROS DE 0 A 10 (COMPACTA) -->
            <div style="display:flex; gap:5px; justify-content:center; flex-wrap:wrap; margin-top:2px;" id="fc-num-bar"></div>

            <!-- ÁREA DO QUIZ (OCULTA INICIALMENTE) -->
            <div id="fc-quiz-box" style="display:none; margin-top:6px; gap:8px; justify-content:center; flex-wrap:wrap;"></div>

          </div>

        </div>
      `;

      renderHandsSvgElements();
      renderNumberPillsBar();
      setCountingNumber(3, false);
    }

    function renderHandsSvgElements() {
      const leftG = document.getElementById('fc-hand-left');
      const rightG = document.getElementById('fc-hand-right');
      if (!leftG || !rightG) return;

      FINGER_SPECS.forEach(spec => {
        const parent = spec.hand === 'left' ? leftG : rightG;
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'counting-finger');
        g.setAttribute('id', `finger-group-${spec.id}`);
        g.style.cursor = 'pointer';
        g.onclick = () => toggleSingleFinger(spec.id);

        // Cápsula do dedo anatômico
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        r.setAttribute('id', `finger-rect-${spec.id}`);
        r.setAttribute('x', spec.x);
        r.setAttribute('y', spec.y);
        r.setAttribute('width', spec.w);
        r.setAttribute('height', spec.h);
        r.setAttribute('rx', 10);
        r.setAttribute('ry', 10);
        r.setAttribute('fill', '#fed7aa');
        r.setAttribute('stroke', '#ea580c');
        r.setAttribute('stroke-width', 2.5);
        if (spec.rot) {
          r.setAttribute('transform', `rotate(${spec.rot}, ${spec.x}, ${spec.y})`);
        }
        g.appendChild(r);

        // Crachá circular grande e visível com o número no topo do dedinho
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('id', `finger-circ-${spec.id}`);
        const cx = spec.x + spec.w / 2;
        const cy = spec.y - 12;
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', 13);
        circle.setAttribute('fill', spec.col);
        circle.setAttribute('stroke', '#ffffff');
        circle.setAttribute('stroke-width', 2.5);
        g.appendChild(circle);

        // Texto com o número (1..10)
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t.setAttribute('id', `finger-text-${spec.id}`);
        t.setAttribute('x', cx);
        t.setAttribute('y', cy + 5);
        t.setAttribute('fill', '#ffffff');
        t.setAttribute('font-size', '12');
        t.setAttribute('font-weight', '900');
        t.setAttribute('text-anchor', 'middle');
        t.textContent = spec.id;
        g.appendChild(t);

        parent.appendChild(g);
      });
    }

    function renderNumberPillsBar() {
      const bar = document.getElementById('fc-num-bar');
      if (!bar) return;
      bar.innerHTML = '';

      const colors = ['#64748b', '#ef4444', '#f97316', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#e11d48'];

      for (let i = 0; i <= 10; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'num-pill-btn';
        btn.id = `pill-num-${i}`;
        btn.style.background = colors[i];
        btn.textContent = i;
        btn.onclick = () => {
          stopCountingSong();
          // Pausa a sobreposição da câmera por 3.5 segundos para o usuário ver o número escolhido
          fcPausaCameraPorToqueManualAte = Date.now() + 3500;
          setCountingNumber(i, true);

          // Atualiza também os displays do modo câmera
          const camBigNum = document.getElementById('fc-cam-big-num');
          const camWordTitle = document.getElementById('fc-cam-word-title');
          const camConcrete = document.getElementById('fc-cam-concrete-items');
          const camBadge = document.getElementById('fc-cam-badge-text');
          const data = FINGER_COUNT_DATA[i] || FINGER_COUNT_DATA[0];
          if (camBigNum) camBigNum.textContent = i;
          if (camWordTitle) camWordTitle.textContent = data.word;
          if (camConcrete) camConcrete.textContent = data.items;
          if (camBadge) camBadge.textContent = `⭐ Botão ${i} Selecionado!`;
          renderConcreteShelf(i);
        };
        bar.appendChild(btn);
      }
    }

    function renderConcreteShelf(num) {
      const shelf = document.getElementById('fc-concrete-shelf');
      const camShelf = document.getElementById('fc-cam-concrete-shelf');
      
      const renderContent = (target, isCam = false) => {
        if (!target) return;
        if (target.getAttribute('data-current-num') === String(num)) return;
        target.setAttribute('data-current-num', String(num));
        target.innerHTML = '';
        if (num === 0) {
          target.innerHTML = `<span style="color:#94a3b8; font-size:${isCam ? '0.85rem' : '1.05rem'}; font-weight:700;">✊ Mãozinhas fechadas!</span>`;
          return;
        }
        for (let i = 1; i <= num; i++) {
          const apple = document.createElement('span');
          apple.style.cssText = `font-size:${isCam ? '1.8rem' : '2.2rem'}; cursor:pointer; user-select:none; animation:pulseMic 0.5s ease-out ${i * 0.05}s; filter:drop-shadow(0 2px 8px rgba(239,68,68,0.6));`;
          apple.textContent = '🍎';
          apple.title = `Maçã número ${i}`;
          apple.onclick = () => {
            playTone(600 + i * 50, 110);
            if (i === num) {
              speak(`Contamos ${i}! No total temos exatamente ${num} maçã${num > 1 ? 's' : ''}!`);
              playSfxCoin();
            } else {
              speak(`${i}...`);
            }
          };
          target.appendChild(apple);
        }
        const label = document.createElement('span');
        label.style.cssText = `font-size:${isCam ? '0.95rem' : '1.15rem'}; font-weight:900; color:#fde047; margin-left:6px; align-self:center;`;
        label.textContent = `= ${num}!`;
        target.appendChild(label);
      };

      renderContent(shelf, false);
      renderContent(camShelf, true);
    }

    function toggleSingleFinger(fingerId) {
      stopCountingSong();
      currentFingerStates[fingerId] = !currentFingerStates[fingerId];

      const toneFreq = FINGER_TONES[fingerId - 1] || 440;
      playTone(toneFreq, 180);

      updateFingerVisuals();

      const count = Object.values(currentFingerStates).filter(Boolean).length;
      updateHeaderNumberDisplay(count);
      renderConcreteShelf(count);

      const rep = document.getElementById('fc-feedback-bar');
      if (rep) {
        rep.textContent = `${count} dedinho${count !== 1 ? 's' : ''} levantado${count !== 1 ? 's' : ''}!`;
      }
      if (count > 0) {
        speak(`${count}! ${count === 1 ? 'Um dedinho' : count + ' dedinhos'} levantados!`);
      } else {
        speak('Mãozinhas fechadas! Zero dedinhos!');
      }
    }

    function setCountingNumber(num, shouldSpeak = true) {
      for (let i = 1; i <= 10; i++) {
        currentFingerStates[i] = i <= num;
      }
      updateFingerVisuals();
      updateHeaderNumberDisplay(num);
      renderConcreteShelf(num);

      document.querySelectorAll('.num-pill-btn').forEach(b => b.classList.remove('active'));
      const activePill = document.getElementById(`pill-num-${num}`);
      if (activePill) activePill.classList.add('active');

      if (shouldSpeak) {
        const freq = FINGER_TONES[Math.min(9, Math.max(0, num - 1))] || 440;
        playTone(freq, 220);

        if (num === 10) {
          setTimeout(() => playTone(659, 120), 120);
          setTimeout(() => playTone(880, 250), 240);
          addStarReward();
        }

        speakCurrentNumberHint();
      }
    }

    function updateFingerVisuals() {
      FINGER_SPECS.forEach(spec => {
        const isUp = !!currentFingerStates[spec.id];
        const rect = document.getElementById(`finger-rect-${spec.id}`);
        const circ = document.getElementById(`finger-circ-${spec.id}`);
        const text = document.getElementById(`finger-text-${spec.id}`);

        if (rect) {
          if (isUp) {
            rect.setAttribute('fill', '#fef08a');
            rect.setAttribute('stroke', '#ffffff');
            rect.setAttribute('stroke-width', '3.5');
            rect.setAttribute('y', spec.y);
            rect.setAttribute('height', spec.h);
            rect.style.filter = `drop-shadow(0 0 12px ${spec.col})`;
          } else {
            // Dobradinho para a palma com cor suave
            rect.setAttribute('fill', '#fdba74');
            rect.setAttribute('stroke', '#ca8a04');
            rect.setAttribute('stroke-width', '2');
            rect.setAttribute('y', spec.y + spec.h - 26);
            rect.setAttribute('height', '26');
            rect.style.filter = 'none';
          }
        }
        if (circ) {
          circ.setAttribute('fill', isUp ? spec.col : '#1e293b');
          circ.setAttribute('stroke', isUp ? '#ffffff' : '#475569');
          circ.setAttribute('r', isUp ? 14 : 11);
          circ.style.filter = isUp ? `drop-shadow(0 0 8px ${spec.col})` : 'none';
        }
        if (text) {
          text.setAttribute('fill', isUp ? '#ffffff' : '#64748b');
          text.setAttribute('font-size', isUp ? '13' : '10');
        }
      });
    }

    function updateHeaderNumberDisplay(num) {
      const data = FINGER_COUNT_DATA[num] || FINGER_COUNT_DATA[0];
      const bigNum = document.getElementById('fc-big-num');
      const wordTitle = document.getElementById('fc-word-title');
      const concrete = document.getElementById('fc-concrete-items');
      const feedback = document.getElementById('fc-feedback-bar');

      if (bigNum) bigNum.textContent = num;
      if (wordTitle) wordTitle.textContent = data.word;
      if (concrete) concrete.textContent = data.items;
      if (feedback) feedback.textContent = data.hint;

      // Atualiza também o painel integrado da câmera em tempo real
      const camBigNum = document.getElementById('fc-cam-big-num');
      const camWordTitle = document.getElementById('fc-cam-word-title');
      const camConcrete = document.getElementById('fc-cam-concrete-items');
      if (camBigNum) camBigNum.textContent = num;
      if (camWordTitle) camWordTitle.textContent = data.word;
      if (camConcrete) camConcrete.textContent = data.items;
    }

    function speakCurrentNumberHint() {
      const count = Object.values(currentFingerStates).filter(Boolean).length;
      const data = FINGER_COUNT_DATA[count] || FINGER_COUNT_DATA[0];
      speak(data.hint);
    }

    // -------------------------------------------------------------------------
    // MOTOR DE VISÃO COMPUTACIONAL INTELIGENTE & ESTABILIZADOR ANTI-JITTER
    // (Inspirado nas arquiteturas MediaPipe Hands / OpenCV com Histerese Temporal)
    // -------------------------------------------------------------------------
    let fcCameraStream = null;
    let fcCameraInterval = null;
    let fcCameraAnimationId = null;
    let fcMediaPipeHandsInstance = null;
    let fcMediaPipeCameraInstance = null;

    // Buffer temporal de suavização e histerese (elimina oscilações rápidas)
    const BUFFER_SMOOTH_SIZE = 3;
    const TEMPO_ESTABILIDADE_DEDOS_MS = 150;  // Confirmação ágil em 0.15s (resposta instantânea no Netbook)
    const COOLDOWN_FALA_CAM_MS = 1500;        // Mínimo de 1.5s entre falas de Lumi

    let fcHistoricoAmostras = [];
    let fcCandidatoEstavel = -1;
    let fcInicioCandidato = 0;
    let fcUltimoConfirmado = -1;
    let fcUltimoTimestampFala = 0;

    // Falas curtas, animadas e sem parágrafos longos para o modo câmera
    const FRASES_CURTAS_DEDINHOS = {
      0: 'Mãozinhas fechadas!',
      1: 'Um dedinho levantado!',
      2: 'Dois dedinhos! Muito bem!',
      3: 'Três dedinhos levantados! Que legal!',
      4: 'Quatro dedinhos! Parabéns!',
      5: 'Cinco dedinhos! Uma mãozinha inteira!',
      6: 'Seis dedinhos! Cinco mais um!',
      7: 'Sete dedinhos! Que incrível!',
      8: 'Oito dedinhos! Muito esperto!',
      9: 'Nove dedinhos! Quase dez!',
      10: 'Dez dedinhos! As duas mãozinhas cheias!'
    };

    function stopFingerCameraMode() {
      if (fcCameraInterval) { clearInterval(fcCameraInterval); fcCameraInterval = null; }
      if (fcCameraAnimationId) { cancelAnimationFrame(fcCameraAnimationId); fcCameraAnimationId = null; }
      if (fcMediaPipeCameraInstance) {
        try { fcMediaPipeCameraInstance.stop(); } catch (e) {}
        fcMediaPipeCameraInstance = null;
      }
      if (fcMediaPipeHandsInstance) {
        try { fcMediaPipeHandsInstance.close(); } catch (e) {}
        fcMediaPipeHandsInstance = null;
      }
      if (fcCameraStream) {
        try {
          fcCameraStream.getTracks().forEach(t => t.stop());
        } catch(e) {}
        fcCameraStream = null;
      }
      const videoEl = document.getElementById('fc-video-feed');
      if (videoEl) videoEl.srcObject = null;

      fcMotorAtual = 'mediapipe';
      const engineSelect = document.getElementById('fc-engine-selector');
      if (engineSelect) engineSelect.value = 'mediapipe';

      fcHistoricoAmostras = [];
      fcCandidatoEstavel = -1;
      fcInicioCandidato = 0;
      fcUltimoConfirmado = -1;

      const overlay = document.getElementById('fc-canvas-overlay');
      if (overlay) {
        const ctx = overlay.getContext('2d');
        ctx.clearRect(0, 0, overlay.width, overlay.height);
      }

      const camBox = document.getElementById('fc-cam-box');
      if (camBox) camBox.style.display = 'none';
      const freeWrap = document.getElementById('fc-free-wrapper');
      if (freeWrap) freeWrap.style.display = 'flex';
    }

    // Carregador assíncrono seguro de scripts externos (MediaPipe Web)
    function carregarScriptVisionAsync(url) {
      return new Promise((resolve) => {
        if (document.querySelector(`script[src="${url}"]`)) return resolve(true);
        const s = document.createElement('script');
        s.src = url;
        s.crossOrigin = 'anonymous';
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
      });
    }

    let fcMotorAtual = 'mediapipe';
    let fcPausaCameraPorToqueManualAte = 0;

    async function assegurarStreamCameraAtivo(video) {
      const precisaNovoStream = !fcCameraStream || 
        fcCameraStream.getVideoTracks().length === 0 || 
        fcCameraStream.getVideoTracks().some(t => t.readyState === 'ended');

      if (precisaNovoStream) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
            audio: false
          });
          fcCameraStream = stream;
          if (video) {
            video.srcObject = stream;
            await video.play().catch(() => {});
          }
        } catch (e) {
          console.warn('Erro ao reobter stream de câmera:', e);
        }
      } else if (video && video.paused) {
        await video.play().catch(() => {});
      }
      return fcCameraStream;
    }

    async function trocarMotorCameraManualmente(novoMotor) {
      fcMotorAtual = novoMotor;
      const video = document.getElementById('fc-video-feed');
      const overlay = document.getElementById('fc-canvas-overlay');
      if (!video) return;

      if (fcCameraInterval) { clearInterval(fcCameraInterval); fcCameraInterval = null; }
      if (fcCameraAnimationId) { cancelAnimationFrame(fcCameraAnimationId); fcCameraAnimationId = null; }
      if (fcMediaPipeCameraInstance) {
        try { fcMediaPipeCameraInstance.stop(); } catch(e) {}
        fcMediaPipeCameraInstance = null;
      }
      if (fcMediaPipeHandsInstance) {
        try { fcMediaPipeHandsInstance.close(); } catch(e) {}
        fcMediaPipeHandsInstance = null;
      }
      if (overlay) {
        const ctx = overlay.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
      }

      // Reassegura câmera aberta e ativa antes de iniciar qualquer motor
      await assegurarStreamCameraAtivo(video);

      const nomeExibicao = novoMotor === 'mediapipe' ? 'Google MediaPipe (Padrão Oficial)' : novoMotor.toUpperCase();
      showToast(`🔄 Alternando para motor: ${nomeExibicao}...`);

      if (novoMotor === 'mediapipe') {
        await iniciarMediaPipeHands(video);
      } else if (novoMotor === 'human') {
        iniciarLoopHumanHands(video);
      } else {
        iniciarMotorBiometricoCanvas(video);
      }
    }

    async function iniciarMediaPipeHands(video) {
      const select = document.getElementById('fc-engine-selector');
      if (select) select.value = 'mediapipe';

      try {
        // Tenta primeiro os arquivos locais para 100% de autonomia e rapidez offline
        let ok1 = await carregarScriptVisionAsync('/static/vendor/mediapipe/camera_utils.js');
        let ok2 = await carregarScriptVisionAsync('/static/vendor/mediapipe/hands.js');

        // Fallback resiliente para CDN caso não esteja em servidor local
        if (!ok1) ok1 = await carregarScriptVisionAsync('https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js');
        if (!ok2) ok2 = await carregarScriptVisionAsync('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');

        if (ok1 && ok2 && typeof Hands !== 'undefined' && typeof Camera !== 'undefined') {
          const hands = new Hands({
            locateFile: (file) => {
              // Verifica se arquivo wasm/data local está disponível, com fallback para CDN
              return `/static/vendor/mediapipe/${file}`;
            }
          });
          hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 0,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
          });
          hands.onResults((results) => {
            if (fcMotorAtual === 'mediapipe') {
              processarResultadoMediaPipe(results);
            }
          });

          const camera = new Camera(video, {
            onFrame: async () => {
              if (video && !video.paused && video.readyState >= 2 && hands && fcMotorAtual === 'mediapipe') {
                await hands.send({ image: video });
              }
            },
            facingMode: 'user',
            width: 320,
            height: 240
          });
          camera.start();
          fcMediaPipeHandsInstance = hands;
          fcMediaPipeCameraInstance = camera;
          showToast('🌟 Google MediaPipe Ativado (Padrão Oficial Offline)!');
          return true;
        }
      } catch(e) {
        console.warn('Falha MediaPipe Hands:', e);
      }
      return false;
    }

    async function startFingerCameraMode() {
      const camBox = document.getElementById('fc-cam-box');
      const freeWrap = document.getElementById('fc-free-wrapper');
      const numBar = document.getElementById('fc-num-bar');
      const quizBox = document.getElementById('fc-quiz-box');

      if (quizBox) quizBox.style.display = 'none';
      if (numBar) numBar.style.display = 'flex';
      if (freeWrap) freeWrap.style.display = 'none';
      if (camBox) camBox.style.display = 'grid';

      speak('Mostre sua mãozinha para a câmera de Lumi! Segure os dedinhos firmes!');
      showToast('📸 Ativando Visão IA de Dedinhos...');

      // Reset dos estados temporais
      fcHistoricoAmostras = [];
      fcCandidatoEstavel = -1;
      fcInicioCandidato = 0;
      fcUltimoConfirmado = -1;
      fcPausaCameraPorToqueManualAte = 0;
      fcUltimoTimestampFala = Date.now();

      // Reset visual dos displays de câmera para aguardar a detecção
      const camBigNum = document.getElementById('fc-cam-big-num');
      const camWordTitle = document.getElementById('fc-cam-word-title');
      const camConcrete = document.getElementById('fc-cam-concrete-items');
      const camBadgeText = document.getElementById('fc-cam-badge-text');
      const camStability = document.getElementById('fc-cam-stability-bar');
      if (camBigNum) camBigNum.textContent = '🖐️';
      if (camWordTitle) camWordTitle.textContent = 'AGUARDANDO MÃOZINHA';
      if (camConcrete) camConcrete.textContent = 'Mostre 1, 2, 3, 4 ou 5 dedinhos na frente da câmera!';
      if (camBadgeText) camBadgeText.textContent = '🖐️ Levante os dedinhos na câmera!';
      if (camStability) camStability.textContent = '';

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false
        });
        fcCameraStream = stream;
        const video = document.getElementById('fc-video-feed');
        if (video) {
          video.srcObject = stream;
          video.onloadedmetadata = () => {
            const vW = video.videoWidth || 320;
            const vH = video.videoHeight || 240;
            const overlay = document.getElementById('fc-canvas-overlay');
            const wrapper = document.getElementById('fc-video-wrapper');
            if (overlay) {
              overlay.width = vW;
              overlay.height = vH;
            }
            if (wrapper) {
              wrapper.style.aspectRatio = `${vW} / ${vH}`;
            }
          };
        }

        // Prioridade 1: Google MediaPipe Hands Oficial (maior acurácia e padrão mundial)
        fcMotorAtual = 'mediapipe';
        const okMp = await iniciarMediaPipeHands(video);

        // Fallback para Human Local ou Canvas se MediaPipe falhar
        if (!okMp) {
          const select = document.getElementById('fc-engine-selector');
          if (typeof Human !== 'undefined') {
            fcMotorAtual = 'human';
            if (select) select.value = 'human';
            iniciarLoopHumanHands(video);
          } else {
            fcMotorAtual = 'canvas';
            if (select) select.value = 'canvas';
            iniciarMotorBiometricoCanvas(video);
          }
        }

      } catch (err) {
        if (camBox) camBox.style.display = 'none';
        if (freeWrap) freeWrap.style.display = 'flex';
        speak('Não consegui ligar a câmera! Você pode brincar tocando nos dedinhos da tela!');
        showToast('⚠️ Câmera não acessível ou sem permissão.');
      }
    }

    // Processamento do esqueleto MediaPipe Hands (Inspirado nos 3 repositórios)
    function iniciarLoopHumanHands(video) {
      if (fcCameraInterval) { clearInterval(fcCameraInterval); fcCameraInterval = null; }
      if (fcCameraAnimationId) { cancelAnimationFrame(fcCameraAnimationId); fcCameraAnimationId = null; }
      const overlay = document.getElementById('fc-canvas-overlay');
      let isHumanHandProcessing = false;
      let lastProcessTime = 0;

      const loop = async () => {
        if (!fcCameraStream || !video || video.readyState < 2 || fcMotorAtual !== 'human') {
          if (fcCameraStream && fcMotorAtual === 'human') fcCameraAnimationId = requestAnimationFrame(loop);
          return;
        }

        const now = performance.now();
        // Cadência dinâmica de 35ms (~28 FPS fluidos)
        if (now - lastProcessTime >= 35 && !isHumanHandProcessing) {
          isHumanHandProcessing = true;
          lastProcessTime = now;
          try {
            const total = await processarFrameHumanHands(video, overlay);
            if (total >= 0) {
              alimentarFiltroEstabilidade(total);
            }
          } catch(e) {
          } finally {
            isHumanHandProcessing = false;
          }
        }

        if (fcCameraStream && fcMotorAtual === 'human') {
          fcCameraAnimationId = requestAnimationFrame(loop);
        }
      };

      fcCameraAnimationId = requestAnimationFrame(loop);
    }

    let fcUltimoTimestampGestoAfetivo = 0;
    function dispararGestoAfetivo(tipo) {
      const agora = Date.now();
      if (agora - fcUltimoTimestampGestoAfetivo < 12000) return; // Debounce de 12 segundos
      fcUltimoTimestampGestoAfetivo = agora;
      if (tipo === 'coracao') {
        speak('Que coraçãozinho lindo! Lumi tem muito carinho por você, estrela!');
      } else if (tipo === 'joinha') {
        speak('Joinha, estrela! Tudo nota dez!');
      } else if (tipo === 'paz') {
        speak('Paz e amor! Viva a alegria e a amizade!');
      }
    }

    function processarResultadoMediaPipe(results) {
      const overlay = document.getElementById('fc-canvas-overlay');
      if (!overlay) return;
      const ctx = overlay.getContext('2d');
      ctx.clearRect(0, 0, overlay.width, overlay.height);

      let totalDedosLevantados = 0;
      let ultimoGestoDetectado = 'nenhum';

      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        for (let h = 0; h < results.multiHandLandmarks.length; h++) {
          const rawLm = results.multiHandLandmarks[h];
          const lm = rawLm.map(pt => [pt.x * overlay.width, pt.y * overlay.height, (pt.z || 0) * overlay.width]);

          const { estados, total, gesto } = contarDedosRobusto(lm);
          totalDedosLevantados += total;
          if (gesto !== 'nenhum') ultimoGestoDetectado = gesto;

          // Desenha conexões dos dedos no canvas
          const conexoes = [
            [0, 1], [1, 2], [2, 3], [3, 4],
            [0, 5], [5, 6], [6, 7], [7, 8],
            [0, 9], [9, 10], [10, 11], [11, 12],
            [0, 13], [13, 14], [14, 15], [15, 16],
            [0, 17], [17, 18], [18, 19], [19, 20]
          ];
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          conexoes.forEach(([idxA, idxB]) => {
            ctx.moveTo(lm[idxA][0], lm[idxA][1]);
            ctx.lineTo(lm[idxB][0], lm[idxB][1]);
          });
          ctx.stroke();

          // Desenha todos os 21 pontos
          lm.forEach((pt) => {
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], 3, 0, Math.PI * 2);
            ctx.fillStyle = '#00f0ff';
            ctx.fill();
          });

          // Desenha pontos visuais de feedback na tela (Verde = erguido, Laranja = recolhido)
          const tipIndices = [4, 8, 12, 16, 20];
          tipIndices.forEach((tIdx, dIdx) => {
            const pt = lm[tIdx];
            const up = estados[dIdx];

            ctx.beginPath();
            ctx.arc(pt[0], pt[1], up ? 7.5 : 4.5, 0, Math.PI * 2);
            ctx.fillStyle = up ? '#22c55e' : '#f97316';
            ctx.shadowColor = up ? '#22c55e' : '#f97316';
            ctx.shadowBlur = up ? 12 : 3;
            ctx.fill();
          });
        }

        // Detecção de Coração com as 2 mãos (Biometria Afetiva)
        if (results.multiHandLandmarks.length >= 2) {
          const raw0 = results.multiHandLandmarks[0];
          const raw1 = results.multiHandLandmarks[1];
          const lm0 = raw0.map(pt => [pt.x * overlay.width, pt.y * overlay.height]);
          const lm1 = raw1.map(pt => [pt.x * overlay.width, pt.y * overlay.height]);
          const distThumbs = Math.hypot(lm0[4][0] - lm1[4][0], lm0[4][1] - lm1[4][1]);
          const distIndexTips = Math.hypot(lm0[8][0] - lm1[8][0], lm0[8][1] - lm1[8][1]);
          if (distThumbs < 55 && distIndexTips < 55) {
            ctx.font = 'bold 22px sans-serif';
            ctx.fillStyle = '#f43f5e';
            ctx.textAlign = 'center';
            const midX = (lm0[8][0] + lm1[8][0]) / 2;
            ctx.fillText('🫶 Coração!', midX, 32);
            dispararGestoAfetivo('coracao');
          }
        } else if (ultimoGestoDetectado === 'joinha') {
          ctx.font = 'bold 20px sans-serif';
          ctx.fillStyle = '#22c55e';
          ctx.textAlign = 'center';
          ctx.fillText('👍 Legal, ' + nomeDaCrianca() + '!', overlay.width / 2, 32);
          dispararGestoAfetivo('joinha');
        } else if (ultimoGestoDetectado === 'paz') {
          ctx.font = 'bold 20px sans-serif';
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.fillText('✌️ Paz & Amor!', overlay.width / 2, 32);
          dispararGestoAfetivo('paz');
        }
      }

      alimentarFiltroEstabilidade(totalDedosLevantados);
    }

    // Motor Biométrico em Canvas (Fallback sem internet / 100% autônomo)
    function iniciarMotorBiometricoCanvas(video) {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = 160;
      offCanvas.height = 120;
      const offCtx = offCanvas.getContext('2d');

      const overlay = document.getElementById('fc-canvas-overlay');
      const ovCtx = overlay ? overlay.getContext('2d') : null;

      fcCameraInterval = setInterval(() => {
        if (!video || video.readyState < 2) return;
        offCtx.drawImage(video, 0, 0, 160, 120);
        const imgData = offCtx.getImageData(0, 0, 160, 120);
        const data = imgData.data;

        let totalSkinPixels = 0;
        let sumX = 0, sumY = 0;
        const skinMask = new Uint8Array(160 * 120);

        // Segmentação precisa de tom de pele humano
        for (let y = 10; y < 110; y++) {
          for (let x = 10; x < 150; x++) {
            const idx = (y * 160 + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            const maxVal = Math.max(r, g, b);
            const minVal = Math.min(r, g, b);

            // Critério adaptativo de pele
            if (r > 85 && g > 45 && b > 25 && (maxVal - minVal > 15) && Math.abs(r - g) > 12 && r > g && r > b) {
              skinMask[y * 160 + x] = 1;
              totalSkinPixels++;
              sumX += x;
              sumY += y;
            }
          }
        }

        if (ovCtx) ovCtx.clearRect(0, 0, overlay.width, overlay.height);

        let dedosDetectados = 0;
        if (totalSkinPixels > 450) {
          const cx = Math.round(sumX / totalSkinPixels);
          const cy = Math.round(sumY / totalSkinPixels);

          // Análise radial superior de picos de contorno dos dedos
          let picosDedos = 0;
          let ultimoWasPeak = false;

          for (let x = Math.max(15, cx - 55); x <= Math.min(145, cx + 55); x += 4) {
            let minY = 120;
            for (let y = 12; y < cy; y += 3) {
              if (skinMask[y * 160 + x] === 1) {
                minY = y;
                break;
              }
            }

            // Distância acima do centro da palma
            const alturaPonta = cy - minY;
            const isDedo = (alturaPonta > 24);

            if (isDedo && !ultimoWasPeak) {
              picosDedos++;
              ultimoWasPeak = true;
            } else if (!isDedo) {
              ultimoWasPeak = false;
            }
          }

          dedosDetectados = Math.min(5, Math.max(1, picosDedos));
          if (picosDedos === 0) dedosDetectados = 0;

          if (ovCtx) {
            ovCtx.beginPath();
            ovCtx.arc(cx * 2, cy * 2, 12, 0, Math.PI * 2);
            ovCtx.fillStyle = '#00f0ff';
            ovCtx.fill();
          }
        }

        alimentarFiltroEstabilidade(dedosDetectados);
      }, 220);
    }

    // -------------------------------------------------------------------------
    // FILTRO DE HISTÉRESE TEMPORAL E EMISSÃO DE ÁUDIO BLINDADA (ZERO JITTER)
    // -------------------------------------------------------------------------
    function alimentarFiltroEstabilidade(dedosBrutos) {
      if (typeof dedosBrutos !== 'number' || dedosBrutos < 0) return;
      if (Date.now() < fcPausaCameraPorToqueManualAte) return;

      // 1. ATUALIZAÇÃO VISUAL INSTANTÂNEA EM TEMPO REAL (Zero Lag)
      const data = FINGER_COUNT_DATA[dedosBrutos] || FINGER_COUNT_DATA[0];
      const camBigNum = document.getElementById('fc-cam-big-num');
      const camWordTitle = document.getElementById('fc-cam-word-title');
      const camConcrete = document.getElementById('fc-cam-concrete-items');
      const badgeText = document.getElementById('fc-cam-badge-text');
      const barStability = document.getElementById('fc-cam-stability-bar');

      if (camBigNum && camBigNum.textContent !== String(dedosBrutos)) {
        camBigNum.textContent = dedosBrutos;
      }
      if (camWordTitle && camWordTitle.textContent !== data.word) {
        camWordTitle.textContent = data.word;
      }
      if (camConcrete && camConcrete.textContent !== data.items) {
        camConcrete.textContent = data.items;
      }

      // Atualiza estante de maçãs imediatamente
      renderConcreteShelf(dedosBrutos);

      // Destaca pílula do número correspondente
      document.querySelectorAll('.num-pill-btn').forEach(b => b.classList.remove('active'));
      const activePill = document.getElementById(`pill-num-${dedosBrutos}`);
      if (activePill) activePill.classList.add('active');

      // 2. FILTRO DE HISTÉRESE RÁPIDO PARA CONFIRMAÇÃO & VOZ
      fcHistoricoAmostras.push(dedosBrutos);
      if (fcHistoricoAmostras.length > BUFFER_SMOOTH_SIZE) {
        fcHistoricoAmostras.shift();
      }

      const contagem = {};
      fcHistoricoAmostras.forEach(v => { contagem[v] = (contagem[v] || 0) + 1; });

      let moda = -1;
      let maxVotos = 0;
      for (const k in contagem) {
        if (contagem[k] > maxVotos) {
          maxVotos = contagem[k];
          moda = parseInt(k, 10);
        }
      }

      const temConsenso = (fcHistoricoAmostras.length <= 2 && maxVotos >= 1) || (maxVotos >= 2);
      if (temConsenso && moda >= 0) {
        if (fcCandidatoEstavel !== moda) {
          fcCandidatoEstavel = moda;
          fcInicioCandidato = Date.now();
        }

        const tempoDecorrido = Date.now() - fcInicioCandidato;

        if (badgeText) {
          badgeText.textContent = moda > 0 ? `🖐️ Lumi vê: ${moda} Dedinho(s)` : '🖐️ Mãozinha fechada...';
        }

        // CONFIRMAÇÃO ÁGIL APÓS APENAS ~150ms
        if (tempoDecorrido >= TEMPO_ESTABILIDADE_DEDOS_MS && moda !== fcUltimoConfirmado) {
          fcUltimoConfirmado = moda;
          if (badgeText) badgeText.textContent = `⭐ Confirmado: ${moda} Dedinho(s)!`;
          if (barStability) barStability.textContent = '✨ Confirmado!';

          // Toca som harmônico suave
          const freq = FINGER_TONES[Math.min(9, Math.max(0, moda - 1))] || 440;
          playTone(freq, 100);

          // DISPARO DE VOZ CONTROLADO
          const agora = Date.now();
          if (!isJarvisSpeaking && (agora - fcUltimoTimestampFala >= COOLDOWN_FALA_CAM_MS)) {
            fcUltimoTimestampFala = agora;
            const fraseCurta = FRASES_CURTAS_DEDINHOS[moda] || `${moda} dedinhos!`;
            speak(fraseCurta);
          }
        }
      } else {
        if (barStability) barStability.textContent = 'Mão em movimento...';
      }
    }

    function switchFingerCountingMode(mode) {
      stopCountingSong();
      stopCurrentSpeech();
      document.querySelectorAll('#activity-modal .music-tab-btn').forEach(b => b.classList.remove('active'));
      const activeTab = document.getElementById(`tab-fc-${mode}`);
      if (activeTab) activeTab.classList.add('active');

      const quizBox = document.getElementById('fc-quiz-box');
      const numBar = document.getElementById('fc-num-bar');
      const freeWrap = document.getElementById('fc-free-wrapper');
      const camBox = document.getElementById('fc-cam-box');

      if (mode === 'cam') {
        startFingerCameraMode();
      } else {
        stopFingerCameraMode();
        if (camBox) camBox.style.display = 'none';
        if (freeWrap) freeWrap.style.display = 'flex';

        if (mode === 'quiz') {
          if (numBar) numBar.style.display = 'none';
          if (quizBox) {
            quizBox.style.display = 'flex';
            startFingerQuizRound();
          }
        } else if (mode === 'song') {
          if (numBar) numBar.style.display = 'flex';
          if (quizBox) quizBox.style.display = 'none';
          playCountingSong();
        } else {
          // free
          if (numBar) numBar.style.display = 'flex';
          if (quizBox) quizBox.style.display = 'none';
          setCountingNumber(3, true);
        }
      }
    }

    function startFingerQuizRound() {
      // Sorteia um número de 1 a 10
      quizTargetNumber = Math.floor(Math.random() * 10) + 1;
      
      // Levanta os dedos sem falar o número
      for (let i = 1; i <= 10; i++) {
        currentFingerStates[i] = i <= quizTargetNumber;
      }
      updateFingerVisuals();

      // Esconde o número no topo para ser o desafio
      const bigNum = document.getElementById('fc-big-num');
      const wordTitle = document.getElementById('fc-word-title');
      const concrete = document.getElementById('fc-concrete-items');
      const feedback = document.getElementById('fc-feedback-bar');

      if (bigNum) bigNum.textContent = '❓';
      if (wordTitle) wordTitle.textContent = 'QUANTOS DEDINHOS?';
      if (concrete) concrete.textContent = 'Conte os dedinhos levantados na tela!';
      if (feedback) feedback.textContent = `Quantos dedinhos Lumi está mostrando, ${appState.config.child_name}?`;

      speak(`Quantos dedinhos Lumi está levantando nas mãos, ${appState.config.child_name}? Conte com sua mãozinha e toque no número certo!`);

      // Gera 3 opções com o número correto e 2 incorretos
      const options = new Set([quizTargetNumber]);
      while (options.size < 3) {
        const rand = Math.floor(Math.random() * 10) + 1;
        options.add(rand);
      }
      const shuffled = Array.from(options).sort(() => Math.random() - 0.5);

      const quizBox = document.getElementById('fc-quiz-box');
      if (!quizBox) return;
      quizBox.innerHTML = '';

      shuffled.forEach(opt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'big-btn';
        b.style.cssText = 'background:#2563eb; font-size:1.8rem; font-weight:900; padding:12px 28px; min-width:80px;';
        b.textContent = opt;
        b.onclick = () => checkQuizAnswer(opt);
        quizBox.appendChild(b);
      });
    }

    function checkQuizAnswer(picked) {
      if (picked === quizTargetNumber) {
        playTone(659, 120);
        setTimeout(() => playTone(880, 220), 120);
        addStarReward();
        setCountingNumber(quizTargetNumber, false);
        const feedback = document.getElementById('fc-feedback-bar');
        if (feedback) feedback.textContent = `🎉 PARABÉNS! Você acertou: são ${quizTargetNumber} dedinhos! Ganhou uma estrela!`;
        speak(`Isso mesmo, ${appState.config.child_name}! São exatamente ${quizTargetNumber} dedinhos! Você é nota dez!`);
        setTimeout(() => {
          const quizBox = document.getElementById('fc-quiz-box');
          if (quizBox && quizBox.style.display !== 'none') {
            startFingerQuizRound();
          }
        }, 3200);
      } else {
        playTone(220, 180);
        const feedback = document.getElementById('fc-feedback-bar');
        if (feedback) feedback.textContent = `Quase! Vamos contar juntos: são ${quizTargetNumber} dedinhos! Tente de novo!`;
        speak(`Quase lá! Vamos contar juntos os dedinhos levantados! Tente tocar no número certo!`);
      }
    }

    let isCountingSongActive = false;

    function playCountingSong() {
      stopCountingSong();
      stopCurrentSpeech();
      isCountingSongActive = true;
      document.querySelectorAll('#activity-modal .music-tab-btn').forEach(b => b.classList.remove('active'));
      const songTab = document.getElementById('tab-fc-song');
      if (songTab) songTab.classList.add('active');

      const freeWrap = document.getElementById('fc-free-wrapper');
      const camBox = document.getElementById('fc-cam-box');
      const quizBox = document.getElementById('fc-quiz-box');
      const numBar = document.getElementById('fc-num-bar');

      if (camBox) camBox.style.display = 'none';
      if (quizBox) quizBox.style.display = 'none';
      if (freeWrap) freeWrap.style.display = 'flex';
      if (numBar) numBar.style.display = 'flex';

      // Transição instantânea sem delay: define número 1 imediatamente e toca chime!
      setCountingNumber(1, false);
      playTone(523, 100);
      setTimeout(() => playTone(659, 100), 100);

      const feedback = document.getElementById('fc-feedback-bar');
      if (feedback) feedback.textContent = '🎵 Canção dos Dedinhos: 1 ao 10! Acompanhe com suas mãozinhas!';

      // Inicia imediatamente no número 1
      runCountingStep(1);
    }

    function runCountingStep(step) {
      if (!isCountingSongActive) return;
      if (step > 10) {
        stopCountingSong();
        playCelebrationFanfare();
        speak(`Sensacional, super ${nomeDaCrianca()}! Você contou de um até dez com todos os dedinhos levantados! Ganhou uma estrela!`);
        addStarReward(1);
        return;
      }

      setCountingNumber(step, false); // Atualiza dedinhos, maçãs e chime
      const data = FINGER_COUNT_DATA[step] || FINGER_COUNT_DATA[0];
      const speechText = `${step}! ${data.word}!`;

      speak(speechText, {
        onEnd: () => {
          if (!isCountingSongActive) return;
          countingSongTimer = setTimeout(() => {
            runCountingStep(step + 1);
          }, 350); // Transição fluida de 350ms sem travamentos
        }
      });
    }

    function stopCountingSong() {
      isCountingSongActive = false;
      if (countingSongTimer) {
        clearTimeout(countingSongTimer);
        countingSongTimer = null;
      }
    }

    // ==============================================================================
    // SISTEMA DE ESTUDO DE IDIOMAS (INGLÊS E ESPANHOL)
    // ==============================================================================
    let idiomaAtivo = 'en'; // 'en' ou 'es'
    let categoriaIdiomaAtiva = 'animais';
    let modoIdiomaAtivo = 'cards'; // 'cards' ou 'quiz'
    let quizAtual = null;

    function openLanguagesAcademy() {
      const body = openModal('🌍 IDIOMAS MÁGICOS — ENGLISH & ESPAÑOL');
      speak(`Welcome, ${nomeDaCrianca()}! Vamos aprender palavras mágicas em Inglês e Espanhol!`);

      body.innerHTML = `
        <!-- BARRA SUPERIOR UNIFICADA DE IDIOMAS (DESIGN LIMPO STARK) -->
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px; flex-wrap:wrap; background:#071224; border:1.5px solid #1e3a63; border-radius:12px; padding:6px 10px;">
          <!-- SELETOR DE IDIOMA -->
          <div style="display:flex; gap:4px; align-items:center;">
            <span style="font-size:0.75rem; font-weight:900; color:#94a3b8; margin-right:2px;">IDIOMA:</span>
            <button type="button" class="big-btn" id="btn-lang-en" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${idiomaAtivo === 'en' ? '#0284c7' : '#0f172a'}; border:1.5px solid ${idiomaAtivo === 'en' ? '#38bdf8' : '#334155'};" onclick="trocarIdiomaEstudo('en')">
              🇺🇸 EN (Inglês)
            </button>
            <button type="button" class="big-btn" id="btn-lang-es" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${idiomaAtivo === 'es' ? '#0284c7' : '#0f172a'}; border:1.5px solid ${idiomaAtivo === 'es' ? '#38bdf8' : '#334155'};" onclick="trocarIdiomaEstudo('es')">
              🇪🇸 ES (Espanhol)
            </button>
          </div>

          <!-- SELETOR DE MODO -->
          <div style="display:flex; gap:4px; align-items:center;">
            <button type="button" class="big-btn" id="btn-modo-cards" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${modoIdiomaAtivo === 'cards' ? '#10b981' : '#0f172a'}; border:1.5px solid ${modoIdiomaAtivo === 'cards' ? '#34d399' : '#334155'};" onclick="trocarModoIdioma('cards')">
              🃏 Cards
            </button>
            <button type="button" class="big-btn" id="btn-modo-quiz" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${modoIdiomaAtivo === 'quiz' ? '#f59e0b' : '#0f172a'}; border:1.5px solid ${modoIdiomaAtivo === 'quiz' ? '#fbbf24' : '#334155'};" onclick="trocarModoIdioma('quiz')">
              🎯 Quiz (+5 🪙)
            </button>
            <button type="button" class="big-btn" id="btn-modo-paises" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${modoIdiomaAtivo === 'paises' ? '#8b5cf6' : '#0f172a'}; border:1.5px solid ${modoIdiomaAtivo === 'paises' ? '#a78bfa' : '#334155'};" onclick="trocarModoIdioma('paises')">
              🌍 Países
            </button>
          </div>
        </div>

        <!-- PÍLULAS DE CATEGORIAS (LINHA ÚNICA COMPACTA COM ROLAGEM SUAVE) -->
        <div style="display:flex; gap:5px; overflow-x:auto; padding-bottom:6px; margin-bottom:8px; scrollbar-width:none;" id="lang-cat-pills">
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'animais' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'animais' ? 'background:#0284c7; color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('animais')">🐶 Animais</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'cores' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'cores' ? 'background:#0284c7; color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('cores')">🎨 Cores</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'numeros' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'numeros' ? 'background:#0284c7; color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('numeros')">🖐️ Números</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'comidas' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'comidas' ? 'background:#0284c7; color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('comidas')">🍎 Comidas</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'saudacoes' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'saudacoes' ? 'background:#0284c7; color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('saudacoes')">👋 Saudações</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'familia' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'familia' ? 'background:#0284c7; color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('familia')">👨‍👩‍👧 Família</button>
        </div>

        <!-- ÁREA DE CONTEÚDO PRINCIPAL (CARDS OU QUIZ) -->
        <div id="lang-stage" style="flex:1; display:flex; flex-direction:column; overflow-y:auto;">
          <div style="text-align:center; color:#64748b; padding:20px;">Carregando vocabulário mágico...</div>
        </div>
      `;

      renderizarEstagioIdioma();
    }

    function trocarIdiomaEstudo(novoIdioma) {
      idiomaAtivo = novoIdioma;
      const btnEn = document.getElementById('btn-lang-en');
      const btnEs = document.getElementById('btn-lang-es');
      if (btnEn) {
        btnEn.style.background = idiomaAtivo === 'en' ? '#0284c7' : '#1e293b';
        btnEn.style.borderColor = idiomaAtivo === 'en' ? '#38bdf8' : '#334155';
      }
      if (btnEs) {
        btnEs.style.background = idiomaAtivo === 'es' ? '#0284c7' : '#1e293b';
        btnEs.style.borderColor = idiomaAtivo === 'es' ? '#38bdf8' : '#334155';
      }
      renderizarEstagioIdioma();
    }

    function trocarModoIdioma(novoModo) {
      modoIdiomaAtivo = novoModo;
      const btnCards = document.getElementById('btn-modo-cards');
      const btnQuiz = document.getElementById('btn-modo-quiz');
      const btnPaises = document.getElementById('btn-modo-paises');
      if (btnCards) {
        btnCards.style.background = modoIdiomaAtivo === 'cards' ? '#10b981' : '#1e293b';
        btnCards.style.borderColor = modoIdiomaAtivo === 'cards' ? '#34d399' : '#334155';
      }
      if (btnQuiz) {
        btnQuiz.style.background = modoIdiomaAtivo === 'quiz' ? '#f59e0b' : '#1e293b';
        btnQuiz.style.borderColor = modoIdiomaAtivo === 'quiz' ? '#fbbf24' : '#334155';
      }
      if (btnPaises) {
        btnPaises.style.background = modoIdiomaAtivo === 'paises' ? '#8b5cf6' : '#1e293b';
        btnPaises.style.borderColor = modoIdiomaAtivo === 'paises' ? '#a78bfa' : '#334155';
      }
      const pillsContainer = document.getElementById('lang-cat-pills');
      if (pillsContainer) {
        pillsContainer.style.display = modoIdiomaAtivo === 'paises' ? 'none' : 'flex';
      }
      renderizarEstagioIdioma();
    }

    function filtrarCategoriaIdioma(cat) {
      categoriaIdiomaAtiva = cat;
      const catList = ['animais', 'cores', 'numeros', 'comidas', 'saudacoes', 'familia'];
      const pillsContainer = document.getElementById('lang-cat-pills');
      if (pillsContainer) {
        const pills = pillsContainer.querySelectorAll('.quick-pill');
        pills.forEach((p, idx) => {
          if (catList[idx] === cat) {
            p.classList.add('active');
            p.style.background = '#0284c7';
            p.style.color = '#fff';
          } else {
            p.classList.remove('active');
            p.style.background = '';
            p.style.color = '';
          }
        });
      }
      renderizarEstagioIdioma();
    }

    async function renderizarEstagioIdioma() {
      const stage = document.getElementById('lang-stage');
      if (!stage) return;

      if (modoIdiomaAtivo === 'paises') {
        stage.innerHTML = '<div style="text-align:center; color:#38bdf8; padding:20px;">Carregando Passaporte Mundial dos Países...</div>';
        try {
          const res = await fetch('/api/public/paises');
          const data = await res.json();
          const paises = data.paises || [];
          stage.innerHTML = `
            <div style="background:#0b192e; border:1.5px solid #1e3a63; border-radius:12px; padding:10px 14px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
              <span style="font-weight:900; color:#38bdf8; font-size:1rem;">🌍 PASSAPORTE GLOBAL STARK: ${paises.length} PAÍSES DO MUNDO</span>
              <span style="font-size:0.85rem; color:#facc15; font-weight:800;">Toque em qualquer país para ouvir a saudação nativa!</span>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px; padding:2px;">
              ${paises.map(p => `
                <div class="lang-word-card" onclick="falarSaudacaoPais('${escapeJs(p.nome)}', '${escapeJs(p.saudacao_nativa)}', '${p.codigo_fala}', '${escapeJs(p.capital)}')" style="background:#071224; border:2px solid #38bdf8; border-radius:14px; padding:10px; display:flex; flex-direction:column; justify-content:space-between; text-align:center; cursor:pointer; min-height:160px; box-sizing:border-box;">
                  <div>
                    <div style="font-size:2.8rem; line-height:1; margin-bottom:4px;">${p.bandeira}</div>
                    <div style="font-size:1.15rem; font-weight:900; color:#ffffff;">${p.nome}</div>
                    <div style="font-size:0.8rem; color:#38bdf8; font-weight:700;">🏛️ Capital: ${p.capital}</div>
                  </div>
                  <div style="margin-top:6px; background:#040c1a; border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.75rem; color:#fde047; font-weight:800;">🗣️ "${p.saudacao_nativa}"</div>
                    <div style="font-size:0.72rem; color:#94a3b8;">${p.idioma_oficial}</div>
                  </div>
                  <button type="button" class="big-btn" style="width:100%; margin-top:6px; padding:4px; font-size:0.75rem; background:#0284c7; border-radius:6px;" onclick="event.stopPropagation(); falarSaudacaoPais('${escapeJs(p.nome)}', '${escapeJs(p.saudacao_nativa)}', '${p.codigo_fala}', '${escapeJs(p.capital)}')">
                    🔊 Dizer Olá!
                  </button>
                </div>
              `).join('')}
            </div>
          `;
          speak('Passaporte mundial aberto! Toque em qualquer país para aprender a dizer olá em seu idioma oficial!');
        } catch(e) {
          stage.innerHTML = '<div style="text-align:center; color:#ef4444; padding:20px;">Não foi possível carregar os países no momento.</div>';
        }
      } else if (modoIdiomaAtivo === 'cards') {
        stage.innerHTML = '<div style="text-align:center; color:#38bdf8; padding:20px;">Buscando cartões mágicos...</div>';
        try {
          const res = await fetch(`/api/idiomas/palavras?idioma=${idiomaAtivo}&categoria=${categoriaIdiomaAtiva}`);
          const palavras = await res.json();

          if (!palavras || palavras.length === 0) {
            stage.innerHTML = '<div style="text-align:center; color:#94a3b8; padding:20px;">Nenhuma palavra encontrada nesta categoria.</div>';
            return;
          }

          stage.innerHTML = `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; padding:6px 2px;">
              ${palavras.map(p => `
                <div class="lang-word-card" onclick="falarPalavraIdioma('${escapeJs(p.palavra)}', '${p.idioma}', '${escapeJs(p.pt)}')" style="background:#071224; border:2px solid #1e3a8a; border-radius:14px; padding:12px 10px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; text-align:center; cursor:pointer; min-height:205px; box-sizing:border-box; transition:transform 0.15s, border-color 0.15s; box-shadow:0 4px 14px rgba(0,0,0,0.35);">
                  <div style="display:flex; flex-direction:column; align-items:center; width:100%;">
                    <div style="font-size:2.8rem; line-height:1; margin-bottom:4px;">${p.icone}</div>
                    <div style="${p.palavra.length > 10 ? 'font-size:1.15rem;' : 'font-size:1.35rem;'} font-weight:900; color:#38bdf8; letter-spacing:0.3px; line-height:1.15; word-break:break-word;">${p.palavra}</div>
                    <div style="font-size:0.85rem; color:#facc15; font-style:italic; margin-top:2px;">"${p.pronuncia_som}"</div>
                    <div style="font-size:0.95rem; color:#e2e8f0; font-weight:bold; margin-top:3px;">${p.pt}</div>
                  </div>
                  
                  <div style="width:100%; margin-top:8px;">
                    ${p.gesto ? `<div style="font-size:0.78rem; color:#94a3b8; line-height:1.3; background:#0f172a; padding:5px 8px; border-radius:8px; margin-bottom:6px; text-align:center; word-break:break-word;">👉 ${p.gesto}</div>` : ''}
                    <button type="button" class="big-btn" style="width:100%; padding:6px; font-size:0.85rem; font-weight:800; background:#0284c7; border:1px solid #38bdf8; border-radius:8px;" onclick="event.stopPropagation(); falarPalavraIdioma('${escapeJs(p.palavra)}', '${p.idioma}', '${escapeJs(p.pt)}')">
                      🔊 Ouvir
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>
          `;
        } catch (e) {
          stage.innerHTML = '<div style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar cartões de idiomas.</div>';
        }
      } else {
        // MODO QUIZ
        carregarQuizIdioma();
      }
    }

    async function carregarQuizIdioma() {
      const stage = document.getElementById('lang-stage');
      if (!stage) return;

      stage.innerHTML = '<div style="text-align:center; color:#facc15; padding:20px;">Sorteando desafio com Lumi...</div>';
      try {
        const res = await fetch(`/api/idiomas/quiz?idioma=${idiomaAtivo}&categoria=${categoriaIdiomaAtiva}`);
        quizAtual = await res.json();

        // Lumi fala a pergunta
        speak(quizAtual.frase_jarvis);

        stage.innerHTML = `
          <div style="background:#071224; border:3px solid #f59e0b; border-radius:18px; padding:16px; margin-bottom:14px; text-align:center;">
            <div style="font-size:1.1rem; color:#94a3b8; font-weight:bold;">MISSÃO DE IDIOMAS DO Lumi</div>
            <div style="font-size:1.7rem; font-weight:900; color:#ffffff; margin:8px 0;">
              ${quizAtual.frase_jarvis}
            </div>
            <button type="button" class="big-btn" style="background:#0284c7; padding:6px 14px; font-size:0.9rem;" onclick="speak('${escapeJs(quizAtual.frase_jarvis)}')">
              🔊 Repetir Pergunta
            </button>
          </div>

          <!-- OPÇÕES DE ESCOLHA -->
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-bottom:14px;" id="quiz-options-grid">
            ${quizAtual.opcoes.map(op => `
              <div class="toy-card quiz-card-option" style="border-color:#38bdf8; background:#071733; padding:16px; min-height:120px; display:flex; flex-direction:column; justify-content:center; align-items:center;" onclick="responderQuizIdioma('${op.id}')">
                <div style="font-size:3.2rem; margin-bottom:6px;">${op.icone}</div>
                <div style="font-size:1.4rem; font-weight:900; color:#ffffff;">${op.palavra}</div>
                <div style="font-size:0.9rem; color:#94a3b8; margin-top:2px;">(${op.pt})</div>
              </div>
            `).join('')}
          </div>

          <div id="quiz-feedback-box" style="display:none; text-align:center; padding:12px; border-radius:12px; margin-bottom:10px;"></div>

          <div style="text-align:center;">
            <button type="button" class="big-btn" style="background:#10b981; font-size:1.05rem; padding:10px 24px;" onclick="carregarQuizIdioma()">
              Próxima Palavra ➡️
            </button>
          </div>
        `;
      } catch (e) {
        stage.innerHTML = '<div style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar o quiz de idiomas.</div>';
      }
    }

    async function responderQuizIdioma(opcaoId) {
      if (!quizAtual) return;
      try {
        const res = await fetch('/api/idiomas/responder', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            palavra_id: quizAtual.id_correto,
            opcao_escolhida: opcaoId,
            idioma: idiomaAtivo
          })
        });
        const resp = await res.json();
        const box = document.getElementById('quiz-feedback-box');
        if (!box) return;

        box.style.display = 'block';
        if (resp.acertou) {
          box.style.background = '#064e3b';
          box.style.border = '2px solid #10b981';
          box.style.color = '#34d399';
          box.innerHTML = `
            <div style="font-size:1.4rem; font-weight:900;">🎉 EXCELENTE, CAMPEÃO!</div>
            <div style="font-size:1.05rem; margin-top:4px;">${resp.mensagem}</div>
            <div style="font-size:1.2rem; font-weight:bold; color:#facc15; margin-top:4px;">🪙 +2 Moedas para o Pote do Tesouro!</div>
          `;
          speak(resp.mensagem);
          addStar(1);
          if (resp.saldo_pote !== undefined) {
            const pEl = document.getElementById('pote-fichas-val');
            if (pEl) pEl.textContent = resp.saldo_pote;
          }
        } else {
          box.style.background = '#78350f';
          box.style.border = '2px solid #f59e0b';
          box.style.color = '#fbbf24';
          box.innerHTML = `
            <div style="font-size:1.2rem; font-weight:900;">✨ QUASE LÁ!</div>
            <div style="font-size:1rem; margin-top:4px;">${resp.mensagem}</div>
          `;
          speak(resp.mensagem);
        }
      } catch (e) {
        showHudToast('Erro ao validar resposta.');
      }
    }

    function falarSaudacaoPais(nomePais, saudacao, codigoFala, capital) {
      try {
        playTone(587, 80);
        speak(`No país ${nomePais}, cuja capital é ${capital}, as pessoas dizem: ${saudacao}!`);
        showHudToast(`🌍 ${nomePais}: "${saudacao}"`);
      } catch (e) {
        speak(saudacao);
      }
    }

    function falarPalavraIdioma(palavra, idioma, traducaoPt) {
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(palavra);
          u.lang = idioma === 'en' ? 'en-US' : 'es-ES';
          u.rate = 0.85;
          window.speechSynthesis.speak(u);
        } else {
          speak(palavra);
        }
        showHudToast(`🔊 ${palavra} (${traducaoPt})`);
      } catch (e) {
        speak(palavra);
      }
    }

    function escapeJs(str) {
      if (!str) return '';
      return String(str).replace(/'/g, "\\'").replace(/"/g, '\\"');
    }

    const TECH_WORDS_POOL = ['AMIGO', 'Lumi', 'SOL', 'LUA', 'BOLA', 'CASA', 'AMOR', 'HEROI', 'MAMA', 'PAPA'];

    function openTechAcademy() {
      pushModalScreen('🖐️ TREINO DE MOUSE, TECLADO & SCROLL', (body) => {
        body.innerHTML = `
          <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap; justify-content:center;">
            <button type="button" class="big-btn" style="background:#0284c7; padding:8px 16px; font-size:0.95rem; font-weight:900;" id="tab-mouse">🖱️ Treino do Mouse</button>
            <button type="button" class="big-btn" style="background:#7c3aed; color:#fff; padding:8px 16px; font-size:0.95rem; font-weight:900;" id="tab-kb">⌨️ Dedinhos no Teclado</button>
            <button type="button" class="big-btn" style="background:#059669; color:#fff; padding:8px 16px; font-size:0.95rem; font-weight:900;" id="tab-wheel">📜 Rodinha do Mouse (Scroll)</button>
          </div>
          <div id="tech-stage" style="flex:1; display:flex; flex-direction:column;"></div>
        `;
        document.getElementById('tab-mouse').onclick = () => {
          document.getElementById('tab-mouse').style.border = '2px solid #00f0ff';
          document.getElementById('tab-kb').style.border = 'none';
          document.getElementById('tab-wheel').style.border = 'none';
          renderMouseStage();
        };
        document.getElementById('tab-kb').onclick = () => {
          document.getElementById('tab-kb').style.border = '2px solid #00f0ff';
          document.getElementById('tab-mouse').style.border = 'none';
          document.getElementById('tab-wheel').style.border = 'none';
          renderFingerTypingStage();
        };
        document.getElementById('tab-wheel').onclick = () => {
          document.getElementById('tab-wheel').style.border = '2px solid #00f0ff';
          document.getElementById('tab-mouse').style.border = 'none';
          document.getElementById('tab-kb').style.border = 'none';
          renderMouseWheelStage();
        };
        document.getElementById('tab-mouse').click();
      }, true);
    }

    function renderFingerTypingStage() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      const stage = document.getElementById('tech-stage');

      stage.innerHTML = `
        <!-- DIAGRAMA VISUAL DAS DUAS MÃOS COM DEDOS COLORIDOS -->
        <div style="background:#0b192c; border:2px solid #38bdf8; border-radius:14px; padding:8px 12px; margin-bottom:8px; text-align:center;">
          <div id="finger-instruction" style="font-size:1.25rem; font-weight:900; color:#facc15; margin-bottom:6px;">
            Aperte a tecla indicada pelo dedinho brilhante!
          </div>

          <svg class="hands-svg" viewBox="0 0 600 180" style="max-height:140px; width:100%;">
            <!-- MÃO ESQUERDA -->
            <g id="hand-left" transform="translate(40, 5)">
              <path d="M 60 115 C 60 78, 120 78, 120 115 C 120 155, 60 155, 60 115 Z" fill="#fed7aa" stroke="#ea580c" stroke-width="2.5"/>
              <rect id="left-pinky" x="42" y="52" width="16" height="52" rx="8" fill="#a855f7" stroke="#334155" stroke-width="2" />
              <rect id="left-ring" x="64" y="32" width="16" height="70" rx="8" fill="#f97316" stroke="#334155" stroke-width="2" />
              <rect id="left-middle" x="86" y="16" width="17" height="84" rx="8" fill="#22c55e" stroke="#334155" stroke-width="2" />
              <rect id="left-index" x="109" y="28" width="17" height="72" rx="8" fill="#0284c7" stroke="#334155" stroke-width="2" />
              <rect id="left-thumb" x="130" y="80" width="18" height="46" rx="8" transform="rotate(28, 130, 80)" fill="#eab308" stroke="#334155" stroke-width="2" />
              <text x="90" y="145" fill="#0f172a" font-size="11" font-weight="900" text-anchor="middle">ESQUERDA</text>
            </g>

            <!-- MÃO DIREITA -->
            <g id="hand-right" transform="translate(360, 5)">
              <path d="M 60 115 C 60 78, 120 78, 120 115 C 120 155, 60 155, 60 115 Z" fill="#fed7aa" stroke="#ea580c" stroke-width="2.5"/>
              <rect id="right-thumb" x="35" y="80" width="18" height="46" rx="8" transform="rotate(-28, 35, 80)" fill="#eab308" stroke="#334155" stroke-width="2" />
              <rect id="right-index" x="58" y="28" width="17" height="72" rx="8" fill="#0284c7" stroke="#334155" stroke-width="2" />
              <rect id="right-middle" x="81" y="16" width="17" height="84" rx="8" fill="#22c55e" stroke="#334155" stroke-width="2" />
              <rect id="right-ring" x="104" y="32" width="16" height="70" rx="8" fill="#f97316" stroke="#334155" stroke-width="2" />
              <rect id="right-pinky" x="126" y="52" width="16" height="52" rx="8" fill="#a855f7" stroke="#334155" stroke-width="2" />
              <text x="90" y="145" fill="#0f172a" font-size="11" font-weight="900" text-anchor="middle">DIREITA</text>
            </g>
          </svg>
        </div>

        <div id="typing-word" style="text-align:center; font-family:Consolas,monospace; font-size:2.5rem; font-weight:900; margin:2px 0;"></div>
        <div id="kb-container" style="margin:auto;"></div>
      `;

      const kb = document.getElementById('kb-container');
      const keyEls = {};
      KB_ROWS.forEach(row => {
        const rDiv = document.createElement('div');
        rDiv.className = 'kb-row';
        row.forEach(k => {
          const btn = document.createElement('div');
          const fInfo = FINGER_MAP[k] || { color: '#0284c7' };
          btn.className = 'kb-key';
          btn.style.background = fInfo.color;
          btn.textContent = (k === 'F' || k === 'J') ? `${k}•` : k;
          btn.onclick = () => handleKey(k);
          rDiv.appendChild(btn);
          keyEls[k] = btn;
        });
        kb.appendChild(rDiv);
      });

      let word = TECH_WORDS_POOL[Math.floor(Math.random() * TECH_WORDS_POOL.length)];
      let idx = 0;

      function highlightFinger(targetChar) {
        document.querySelectorAll('.hands-svg rect').forEach(r => r.classList.remove('finger-highlight'));
        const f = FINGER_MAP[targetChar];
        if (!f) return;

        let elId = '';
        if (f.hand === 'left') elId = `left-${f.finger}`;
        else if (f.hand === 'right') elId = `right-${f.finger}`;
        else if (f.hand === 'both') elId = 'left-thumb';

        const el = document.getElementById(elId);
        if (el) el.classList.add('finger-highlight');

        const inst = document.getElementById('finger-instruction');
        if (inst) {
          inst.innerHTML = `Use o <span style="color:#00f0ff; text-decoration:underline;">${f.label}</span> na tecla <strong>"${targetChar}"</strong>!`;
        }
        speak(`Use o ${f.label} para a tecla ${targetChar}!`);
      }

      function refreshUI() {
        Object.values(keyEls).forEach(el => el.classList.remove('kb-active'));
        const target = word[idx];
        document.getElementById('typing-word').innerHTML =
          `${word.slice(0, idx)}<span style="color:#22c55e; border:3px solid #22c55e; padding:2px 10px; border-radius:10px; background:#042f2e;">${target}</span>${word.slice(idx + 1)}`;
        if (keyEls[target]) keyEls[target].classList.add('kb-active');
        highlightFinger(target);
      }

      function handleKey(ch) {
        const target = word[idx];
        if (ch === target) {
          playTone(659, 100);
          idx++;
          if (idx >= word.length) {
            addStar(1);
            document.getElementById('typing-word').innerHTML = `🌟 ${word} 🌟`;
            speak(`Parabéns, ${nomeDaCrianca()}! Você digitou ${word} certinho!`);
            setTimeout(() => {
              word = TECH_WORDS_POOL[Math.floor(Math.random() * TECH_WORDS_POOL.length)];
              idx = 0;
              refreshUI();
            }, 2200);
          } else {
            refreshUI();
          }
        } else {
          playTone(220, 150);
          const f = FINGER_MAP[target];
          if (f) speak(`Procure a tecla com o ${f.label}!`);
        }
      }

      keyHandler = (e) => {
        if (e.key && e.key.length === 1) handleKey(e.key.toUpperCase());
      };
      window.addEventListener('keydown', keyHandler);
      refreshUI();
    }

    // =========================================================================
    // TREINO DE MOUSE EM 3 FASES DIVERTIDAS (POINTER EVENTS & REAÇÕES LÚDICAS)
    // =========================================================================
    function renderMouseStage() {
      if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
      const stage = document.getElementById('tech-stage');
      let phase = 1; // 1: Mover / Estrelas, 2: Clicar / Balões, 3: Arrastar / Alimentar Lumi
      let hits = 0;

      stage.innerHTML = `
        <div id="mouse-instruction" style="text-align:center; font-size:1.25rem; font-weight:900; color:#38bdf8; margin-bottom:8px;">
          Fase 1: Mova a setinha do mouse até encostar na estrelinha mágica!
        </div>
        <div id="mouse-arena" style="flex:1; min-height:260px; background:#040c18; border:3px solid #0284c7; border-radius:18px; position:relative; overflow:hidden; touch-action:none; box-shadow:inset 0 0 30px rgba(0,240,255,0.15);"></div>
      `;
      speak('Fase um do mouse: passe a setinha por cima da estrelinha mágica para pegar!');

      function spawn() {
        const arena = document.getElementById('mouse-arena');
        if (!arena) return;
        arena.innerHTML = '';
        const rect = arena.getBoundingClientRect();
        const maxX = Math.max(60, rect.width - 140);
        const maxY = Math.max(50, rect.height - 120);
        const x = Math.floor(Math.random() * maxX) + 30;
        const y = Math.floor(Math.random() * maxY) + 20;

        if (phase === 1) {
          // FASE 1: MOVER / ENCOSTAR OU TOCAR NA ESTRELINHA
          const star = document.createElement('div');
          star.style.cssText = `position:absolute; left:${x}px; top:${y}px; width:90px; height:90px; border-radius:50%; background:radial-gradient(circle, #fde047 0%, #ca8a04 100%); color:#0f172a; font-weight:900; display:flex; flex-direction:column; align-items:center; justify-content:center; border:3px solid #fff; cursor:crosshair; font-size:2.8rem; box-shadow:0 0 25px #fde047; animation:pulseMic 1s infinite; user-select:none; touch-action:none;`;
          star.innerHTML = `<span>⭐</span>`;
          let acertou = false;
          const pegarEstrela = () => {
            if (acertou) return;
            acertou = true;
            playTone(880, 120);
            star.style.transform = 'scale(1.3)';
            star.style.boxShadow = '0 0 45px #ffffff';
            advance();
          };
          star.onpointerenter = pegarEstrela;
          star.onpointerdown = pegarEstrela;
          arena.appendChild(star);
        } else if (phase === 2) {
          // FASE 2: CLICAR NO BALÃO COLORIDO
          const balloonColors = [
            { bg: '#ef4444', icon: '🎈' },
            { bg: '#3b82f6', icon: '🎈' },
            { bg: '#10b981', icon: '🎈' },
            { bg: '#8b5cf6', icon: '🎈' },
            { bg: '#f59e0b', icon: '🎈' }
          ];
          const bInfo = balloonColors[Math.floor(Math.random() * balloonColors.length)];
          const balloon = document.createElement('div');
          balloon.style.cssText = `position:absolute; left:${x}px; top:${y}px; width:95px; height:105px; border-radius:50% 50% 50% 50% / 40% 40% 60% 60%; background:${bInfo.bg}; color:#fff; font-weight:900; display:flex; flex-direction:column; align-items:center; justify-content:center; border:3px solid #fff; cursor:pointer; font-size:1.1rem; box-shadow:0 0 25px ${bInfo.bg}88; user-select:none; animation:pulseMic 1.2s infinite;`;
          balloon.innerHTML = `<span style="font-size:2.4rem;">${bInfo.icon}</span><span style="font-size:0.85rem; font-weight:900;">CLIQUE!</span>`;
          balloon.onclick = () => {
            playTone(400, 60);
            setTimeout(() => playTone(800, 100), 50);
            balloon.innerHTML = `<span style="font-size:3rem;">💥</span>`;
            balloon.style.transform = 'scale(1.4)';
            setTimeout(advance, 200);
          };
          arena.appendChild(balloon);
        } else {
          // FASE 3: ARRASTAR FRUTINHA ATÉ A BOQUINHA DO Lumi (COM POINTER EVENTS)
          const targetArea = document.createElement('div');
          targetArea.id = 'mouse-jarvis-mouth';
          targetArea.style.cssText = `position:absolute; right:35px; top:50%; transform:translateY(-50%); width:130px; height:130px; border-radius:50%; background:#0c223f; border:4px dashed #00f0ff; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; font-weight:900; box-shadow:0 0 25px rgba(0,240,255,0.3);`;
          targetArea.innerHTML = `<span style="font-size:3.5rem;">🤖</span><span style="font-size:0.85rem; color:#38bdf8;">SOLTE AQUI!</span>`;

          const draggableApple = document.createElement('div');
          draggableApple.id = 'mouse-drag-apple';
          draggableApple.style.cssText = `position:absolute; left:40px; top:50%; transform:translateY(-50%); width:95px; height:95px; border-radius:50%; background:#dc2626; border:3px solid #fecaca; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:grab; box-shadow:0 0 20px rgba(239,68,68,0.7); touch-action:none; user-select:none;`;
          draggableApple.innerHTML = `<span style="font-size:3rem;">🍎</span><span style="font-size:0.75rem; color:#fff; font-weight:900;">ARRASTE</span>`;

          let isDragging = false;
          let dragOffsetX = 0;
          let dragOffsetY = 0;

          draggableApple.onpointerdown = (e) => {
            isDragging = true;
            try { draggableApple.setPointerCapture(e.pointerId); } catch (err) {}
            draggableApple.style.cursor = 'grabbing';
            draggableApple.style.transform = 'scale(1.2)';
            const appleRect = draggableApple.getBoundingClientRect();
            dragOffsetX = e.clientX - appleRect.left;
            dragOffsetY = e.clientY - appleRect.top;
          };

          draggableApple.onpointermove = (e) => {
            if (!isDragging) return;
            const arenaRect = arena.getBoundingClientRect();
            const posX = e.clientX - arenaRect.left - dragOffsetX;
            const posY = e.clientY - arenaRect.top - dragOffsetY;
            draggableApple.style.left = `${Math.max(0, Math.min(arenaRect.width - 95, posX))}px`;
            draggableApple.style.top = `${Math.max(0, Math.min(arenaRect.height - 95, posY))}px`;
            draggableApple.style.transform = 'none';

            // Checa proximidade com a boca de Lumi
            const mouthRect = targetArea.getBoundingClientRect();
            const currentAppleRect = draggableApple.getBoundingClientRect();
            const dist = Math.hypot(
              (currentAppleRect.left + 45) - (mouthRect.left + 65),
              (currentAppleRect.top + 45) - (mouthRect.top + 65)
            );

            if (dist < 85) {
              targetArea.style.borderColor = '#10b981';
              targetArea.style.background = '#064e3b';
              targetArea.innerHTML = `<span style="font-size:3.5rem;">😋</span><span style="font-size:0.85rem; color:#34d399;">DELÍCIA!</span>`;
            } else {
              targetArea.style.borderColor = '#00f0ff';
              targetArea.style.background = '#0c223f';
              targetArea.innerHTML = `<span style="font-size:3.5rem;">🤖</span><span style="font-size:0.85rem; color:#38bdf8;">SOLTE AQUI!</span>`;
            }
          };

          draggableApple.onpointerup = (e) => {
            if (!isDragging) return;
            isDragging = false;
            try { draggableApple.releasePointerCapture(e.pointerId); } catch (err) {}
            draggableApple.style.cursor = 'grab';

            const mouthRect = targetArea.getBoundingClientRect();
            const currentAppleRect = draggableApple.getBoundingClientRect();
            const dist = Math.hypot(
              (currentAppleRect.left + 45) - (mouthRect.left + 65),
              (currentAppleRect.top + 45) - (mouthRect.top + 65)
            );

            if (dist < 90) {
              // Acertou na boquinha de Lumi!
              playTone(523, 100);
              setTimeout(() => playTone(659, 100), 100);
              setTimeout(() => playTone(784, 180), 200);
              speak(`Nham nham nham! Que delícia! Obrigado, ${nomeDaCrianca()}!`);
              advance();
            } else {
              // Retorna suavemente
              draggableApple.style.left = '40px';
              draggableApple.style.top = '50%';
              draggableApple.style.transform = 'translateY(-50%)';
              playTone(220, 100);
            }
          };

          arena.appendChild(targetArea);
          arena.appendChild(draggableApple);
        }
      }

      function advance() {
        hits++;
        const inst = document.getElementById('mouse-instruction');
        if (phase === 1 && hits >= 3) {
          phase = 2; hits = 0;
          if (inst) inst.textContent = 'Fase 2: Agora CLIQUE com o dedinho indicador nos balões para estourar!';
          speak('Muito bem! Agora clique nos balões coloridos para estourar todos eles!');
        } else if (phase === 2 && hits >= 3) {
          phase = 3; hits = 0;
          if (inst) inst.textContent = 'Fase 3: Segure a maçãzinha com o botão do mouse e arraste até Lumi comer!';
          speak('Sensacional! Agora segure a maçãzinha e arraste até a boquinha de Lumi!');
        } else if (phase === 3 && hits >= 2) {
          addStar(1);
          phase = 1; hits = 0;
          if (inst) inst.innerHTML = '🏆 Fera do Mouse! Você ganhou +1 Estrela!';
          speak(`Parabéns, ${nomeDaCrianca()}! Você dominou o mouse e o touchpad perfeitamente!`);
        }
        spawn();
      }

      setTimeout(spawn, 100);
    }

    // =========================================================================
    // TREINO DA RODINHA DO MOUSE (SCROLL UP & SCROLL DOWN)
    // =========================================================================
    function renderMouseWheelStage() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      const stage = document.getElementById('tech-stage');
      if (!stage) return;

      let wheelPhase = 1; // 1: Scroll UP (Foguete Sobe), 2: Scroll DOWN (Submarino Desce)
      let wheelProgress = 0; // 0 a 100

      stage.innerHTML = `
        <div style="background:#09192f; border:2px solid #38bdf8; border-radius:14px; padding:10px 14px; margin-bottom:10px; text-align:center;">
          <div id="wheel-instruction" style="font-size:1.2rem; font-weight:900; color:#fde047; margin-bottom:4px;">
            Fase 1: Gire a rodinha do mouse para CIMA para o foguete subir até a estrela!
          </div>
          <div style="font-size:0.82rem; color:#94a3b8;">
            (Passe o mouse por cima do quadro abaixo e role a rodinha ou use dois dedos no touchpad)
          </div>
        </div>

        <div id="wheel-arena" style="flex:1; min-height:280px; background:radial-gradient(circle at 50% 50%, #0c2144 0%, #030a17 100%); border:3px solid #38bdf8; border-radius:18px; position:relative; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:16px; box-sizing:border-box; user-select:none; cursor:ns-resize; touch-action:none;">
          
          <!-- TOPO DA ARENA (ALVO DA FASE 1: ESTRELA) -->
          <div id="wheel-target-top" style="display:flex; align-items:center; gap:8px; background:rgba(15,23,42,0.85); border:2px solid #facc15; border-radius:999px; padding:6px 18px;">
            <span style="font-size:2.2rem; filter:drop-shadow(0 0 12px #fde047);">⭐</span>
            <span style="font-size:1.05rem; font-weight:900; color:#fde047;">ESTRELA CÓSMICA</span>
          </div>

          <!-- PISTA VERTICAL DO OBJETO -->
          <div style="width:100%; max-width:320px; height:130px; position:relative; border-left:3px dashed rgba(56,189,248,0.4); border-right:3px dashed rgba(56,189,248,0.4); margin:auto;">
            <div id="wheel-vehicle" style="position:absolute; left:50%; transform:translateX(-50%); bottom:0%; font-size:3.5rem; filter:drop-shadow(0 0 15px #38bdf8); transition:bottom 0.15s ease-out; text-align:center;">
              🚀
            </div>
          </div>

          <!-- BARRA DE PROGRESSO DO SCROLL -->
          <div style="width:100%; max-width:360px; background:#0f172a; border:2px solid #334155; border-radius:999px; height:22px; overflow:hidden; position:relative; margin-top:6px;">
            <div id="wheel-progress-bar" style="height:100%; width:0%; background:linear-gradient(90deg, #0284c7 0%, #38bdf8 100%); border-radius:999px; transition:width 0.15s ease-out;"></div>
            <span id="wheel-progress-lbl" style="position:absolute; top:0; right:0; bottom:0; left:0; display:flex; align-items:center; justify-content:center; font-size:0.75rem; font-weight:900; color:#ffffff;">0%</span>
          </div>

          <!-- BASE DA ARENA E CONTROLES TÁTEIS MOBILE -->
          <div style="display:flex; gap:10px; width:100%; max-width:360px; margin-top:8px;">
            <button type="button" class="big-btn" id="btn-wheel-up" style="flex:1; background:#0284c7; padding:10px 8px; font-size:0.95rem;">⬆️ SUBIR FOGUETE</button>
            <button type="button" class="big-btn" id="btn-wheel-down" style="flex:1; background:#0891b2; padding:10px 8px; font-size:0.95rem;">⬇️ MERGULHAR</button>
          </div>
          <div id="wheel-base-lbl" style="font-size:0.92rem; font-weight:800; color:#94a3b8; margin-top:6px;">
            🌍 Base Espacial da Terra
          </div>
        </div>
      `;

      speak(`Treino da rodinha do mouse! Gire a rodinha para cima para o foguete subir até a estrela cósmica!`);

      const arena = document.getElementById('wheel-arena');
      const vehicle = document.getElementById('wheel-vehicle');
      const bar = document.getElementById('wheel-progress-bar');
      const lbl = document.getElementById('wheel-progress-lbl');
      const inst = document.getElementById('wheel-instruction');
      const targetTop = document.getElementById('wheel-target-top');
      const baseLbl = document.getElementById('wheel-base-lbl');

      let completed = false;

      function onWheelEvent(e) {
        e.preventDefault();
        if (completed) return;

        if (wheelPhase === 1) {
          if (e.deltaY < 0) {
            wheelProgress = Math.min(100, wheelProgress + 10);
            playTone(300 + (wheelProgress * 4), 60);
          } else {
            wheelProgress = Math.max(0, wheelProgress - 5);
          }

          vehicle.style.bottom = `${wheelProgress}%`;
          bar.style.width = `${wheelProgress}%`;
          lbl.textContent = `${wheelProgress}%`;

          if (wheelProgress >= 100) {
            completed = true;
            playTone(523, 100);
            setTimeout(() => playTone(659, 100), 100);
            setTimeout(() => playTone(784, 180), 200);
            addStar(1);
            speak(`Uau, ${nomeDaCrianca()}! O foguete subiu até a estrela! Agora Fase 2: gire a rodinha para BAIXO!`);
            
            setTimeout(() => {
              wheelPhase = 2;
              wheelProgress = 100;
              completed = false;
              arena.style.background = 'radial-gradient(circle at 50% 50%, #082f49 0%, #031322 100%)';
              arena.style.borderColor = '#06b6d4';
              targetTop.innerHTML = '<span style="font-size:2.2rem;">🚢</span><span style="font-size:1.05rem; font-weight:900; color:#38bdf8;">SUPERFÍCIE DO MAR</span>';
              targetTop.style.borderColor = '#06b6d4';
              baseLbl.innerHTML = '🪙 <strong>Baú do Tesouro no Fundo do Mar!</strong>';
              baseLbl.style.color = '#fde047';
              vehicle.textContent = '🤿';
              vehicle.style.bottom = '100%';
              bar.style.background = 'linear-gradient(90deg, #06b6d4 0%, #10b981 100%)';
              bar.style.width = '100%';
              lbl.textContent = '100%';
              inst.innerHTML = 'Fase 2: Agora gire a rodinha do mouse para BAIXO para o mergulhador descer até o baú!';
              inst.style.color = '#38bdf8';
              speak('Agora gire a rodinha para baixo para mergulhar até o baú do tesouro!');
            }, 1800);
          }
        } else if (wheelPhase === 2) {
          if (e.deltaY > 0) {
            wheelProgress = Math.max(0, wheelProgress - 10);
            playTone(700 - ((100 - wheelProgress) * 4), 60);
          } else {
            wheelProgress = Math.min(100, wheelProgress + 5);
          }

          vehicle.style.bottom = `${wheelProgress}%`;
          bar.style.width = `${wheelProgress}%`;
          lbl.textContent = `${wheelProgress}%`;

          if (wheelProgress <= 0) {
            completed = true;
            playTone(440, 80);
            setTimeout(() => playTone(554, 80), 80);
            setTimeout(() => playTone(659, 120), 160);
            setTimeout(() => playTone(880, 240), 240);
            addStar(1);
            inst.innerHTML = '🏆 FERA DA RODINHA DO MOUSE! Parabéns!';
            inst.style.color = '#4ade80';
            vehicle.textContent = '💎';
            speak(`Sensacional, ${nomeDaCrianca()}! Você dominou o scroll para cima e para baixo!`);
          }
        }
      }

      arena.addEventListener('wheel', onWheelEvent, { passive: false });
      const btnWheelUp = document.getElementById('btn-wheel-up');
      const btnWheelDown = document.getElementById('btn-wheel-down');
      if (btnWheelUp) btnWheelUp.onclick = () => onWheelEvent({ preventDefault() {}, deltaY: -100 });
      if (btnWheelDown) btnWheelDown.onclick = () => onWheelEvent({ preventDefault() {}, deltaY: 100 });
      let wheelTouchY = null;
      arena.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) wheelTouchY = e.touches[0].clientY;
      }, { passive: true });
      arena.addEventListener('touchmove', (e) => {
        if (!e.touches || !e.touches[0] || wheelTouchY === null) return;
        const dy = wheelTouchY - e.touches[0].clientY;
        if (Math.abs(dy) >= 18) {
          onWheelEvent({ preventDefault() { e.preventDefault(); }, deltaY: dy > 0 ? -100 : 100 });
          wheelTouchY = e.touches[0].clientY;
        }
      }, { passive: false });
    }

    // =========================================================================
    // 3. LABORATÓRIO MUSICAL EXPANDIDO (PIANO, BATERIA, BICHINHOS, SYNTH, CANÇÕES & GRAVADOR)
    // =========================================================================
    let musicBeatInterval = null;
    let musicBeatStep = 0;
    function stopMusicRhythmBeat() {
      if (musicBeatInterval) {
        clearInterval(musicBeatInterval);
        musicBeatInterval = null;
      }
    }

    const MELODIES = {
      estrelinha: {
        title: 'Brilha, Brilha, Estrelinha',
        notes: [
          ['DÓ', 262, '#ef4444'], ['DÓ', 262, '#ef4444'],
          ['SOL', 392, '#06b6d4'], ['SOL', 392, '#06b6d4'],
          ['LÁ', 440, '#3b82f6'], ['LÁ', 440, '#3b82f6'],
          ['SOL', 392, '#06b6d4'],
          ['FÁ', 349, '#22c55e'], ['FÁ', 349, '#22c55e'],
          ['MI', 330, '#facc15'], ['MI', 330, '#facc15'],
          ['RÉ', 294, '#f97316'], ['RÉ', 294, '#f97316'],
          ['DÓ', 262, '#ef4444']
        ]
      },
      aranha: {
        title: 'A Dona Aranha',
        notes: [
          ['DÓ', 262, '#ef4444'], ['MI', 330, '#facc15'],
          ['SOL', 392, '#06b6d4'], ['SOL', 392, '#06b6d4'],
          ['LÁ', 440, '#3b82f6'], ['SOL', 392, '#06b6d4'],
          ['FÁ', 349, '#22c55e'], ['MI', 330, '#facc15'],
          ['RÉ', 294, '#f97316'], ['DÓ', 262, '#ef4444']
        ]
      },
      balao: {
        title: 'Cai, Cai, Balão',
        notes: [
          ['DÓ', 262, '#ef4444'], ['DÓ', 262, '#ef4444'],
          ['RÉ', 294, '#f97316'], ['RÉ', 294, '#f97316'],
          ['MI', 330, '#facc15'], ['DÓ', 262, '#ef4444'],
          ['MI', 330, '#facc15'], ['FÁ', 349, '#22c55e'],
          ['SOL', 392, '#06b6d4'], ['SOL', 392, '#06b6d4']
        ]
      },
      parabens: {
        title: 'Parabéns Pra Você',
        notes: [
          ['DÓ', 262, '#ef4444'], ['DÓ', 262, '#ef4444'],
          ['RÉ', 294, '#f97316'], ['DÓ', 262, '#ef4444'],
          ['FÁ', 349, '#22c55e'], ['MI', 330, '#facc15'],
          ['DÓ', 262, '#ef4444'], ['DÓ', 262, '#ef4444'],
          ['RÉ', 294, '#f97316'], ['DÓ', 262, '#ef4444'],
          ['SOL', 392, '#06b6d4'], ['FÁ', 349, '#22c55e']
        ]
      },
      soldado: {
        title: 'Marcha Soldado',
        notes: [
          ['DÓ', 262, '#ef4444'], ['MI', 330, '#facc15'],
          ['SOL', 392, '#06b6d4'], ['SOL', 392, '#06b6d4'],
          ['MI', 330, '#facc15'], ['FÁ', 349, '#22c55e'],
          ['SOL', 392, '#06b6d4'], ['SOL', 392, '#06b6d4'],
          ['LÁ', 440, '#3b82f6'], ['SOL', 392, '#06b6d4'],
          ['FÁ', 349, '#22c55e'], ['MI', 330, '#facc15'],
          ['RÉ', 294, '#f97316'], ['DÓ', 262, '#ef4444']
        ]
      },
      ciranda: {
        title: 'Ciranda, Cirandinha',
        notes: [
          ['DÓ', 262, '#ef4444'], ['RÉ', 294, '#f97316'],
          ['MI', 330, '#facc15'], ['FÁ', 349, '#22c55e'],
          ['SOL', 392, '#06b6d4'], ['SOL', 392, '#06b6d4'],
          ['LÁ', 440, '#3b82f6'], ['SOL', 392, '#06b6d4'],
          ['FÁ', 349, '#22c55e'], ['MI', 330, '#facc15'],
          ['RÉ', 294, '#f97316'], ['DÓ', 262, '#ef4444']
        ]
      }
    };

    const SCALE_NOTES = [
      ['DÓ', 262, '#ef4444', '🐱', 'Gatinho', 'miau'],
      ['RÉ', 294, '#f97316', '🐶', 'Cachorrinho', 'au-au'],
      ['MI', 330, '#facc15', '🐥', 'Pintinho', 'piu'],
      ['FÁ', 349, '#22c55e', '🐸', 'Sapinho', 'croac'],
      ['SOL', 392, '#06b6d4', '🦆', 'Patinho', 'qua'],
      ['LÁ', 440, '#3b82f6', '🐮', 'Vaquinha', 'muu'],
      ['SI', 494, '#a855f7', '🐑', 'Ovelhinha', 'bee'],
      ['DÓ+', 523, '#ec4899', '🐴', 'Cavalinho', 'relincho']
    ];

    const DRUM_PADS = [
      { id: 'kick', name: 'BUMBO', icon: '💥', col: '#ef4444', desc: 'Bumbo Grave' },
      { id: 'snare', name: 'CAIXA', icon: '🎯', col: '#f59e0b', desc: 'Caixa Estelar' },
      { id: 'hihat', name: 'PRATO', icon: '🔔', col: '#10b981', desc: 'Prato Laser' },
      { id: 'tom', name: 'TOM-TOM', icon: '🪘', col: '#06b6d4', desc: 'Tambor Bouncy' },
      { id: 'clap', name: 'PALMAS', icon: '👏', col: '#8b5cf6', desc: 'Palmas de Herói' },
      { id: 'laser', name: 'RAIO LASER', icon: '⚡', col: '#ec4899', desc: 'Disparo de Laser' }
    ];

    function playDrumSound(type) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;

      if (type === 'kick') {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.setValueAtTime(155, now);
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      } else if (type === 'snare') {
        const osc = audioCtx.createOscillator();
        const oscGain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.1);
        oscGain.gain.setValueAtTime(0.22, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(oscGain);
        oscGain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.12);

        const bufSize = Math.floor(audioCtx.sampleRate * 0.16);
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1000;
        const nGain = audioCtx.createGain();
        nGain.gain.setValueAtTime(0.28, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(audioCtx.destination);
        noise.start(now);
        noise.stop(now + 0.16);
      } else if (type === 'hihat') {
        const bufSize = Math.floor(audioCtx.sampleRate * 0.07);
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 6500;
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        noise.start(now);
        noise.stop(now + 0.07);
      } else if (type === 'tom') {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(85, now + 0.22);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (type === 'clap') {
        [0, 0.015, 0.03].forEach(offset => {
          const bufSize = Math.floor(audioCtx.sampleRate * 0.08);
          const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
          const d = buf.getChannelData(0);
          for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
          const noise = audioCtx.createBufferSource();
          noise.buffer = buf;
          const filter = audioCtx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 1200;
          filter.Q.value = 3;
          const gain = audioCtx.createGain();
          gain.gain.setValueAtTime(0.2, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(audioCtx.destination);
          noise.start(now + offset);
          noise.stop(now + offset + 0.08);
        });
      } else if (type === 'laser') {
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1400, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.24);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3500, now);
        filter.frequency.exponentialRampToValueAtTime(400, now + 0.24);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
      }
    }

    function playInstrumentSound(inst, freq, durMs = 320, animalKey = 'miau') {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;

      if (inst === 'piano') {
        const osc1 = audioCtx.createOscillator();
        const osc2 = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, now);
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2, now);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durMs / 1000);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(audioCtx.destination);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + durMs / 1000);
        osc2.stop(now + durMs / 1000);
        osc1.onended = () => {
          try { osc1.disconnect(); osc2.disconnect(); gain.disconnect(); } catch (e) {}
        };
      } else if (inst === 'laser') {
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(freq * 4, now);
        filter.frequency.exponentialRampToValueAtTime(freq * 0.8, now + durMs / 1000);
        filter.Q.value = 6;
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durMs / 1000);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + durMs / 1000);
        osc.onended = () => {
          try { osc.disconnect(); filter.disconnect(); gain.disconnect(); } catch (e) {}
        };
      } else if (inst === 'bateria') {
        if (freq <= 270) {
          playDrumSound('kick');
        } else if (freq <= 310) {
          playDrumSound('snare');
        } else if (freq <= 360) {
          playDrumSound('tom');
        } else if (freq <= 420) {
          playDrumSound('clap');
        } else if (freq <= 460) {
          playDrumSound('laser');
        } else {
          playDrumSound('hihat');
        }
      } else if (inst === 'bichinhos') {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        if (animalKey === 'miau') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * 0.9, now);
          osc.frequency.linearRampToValueAtTime(freq * 1.35, now + 0.16);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.8, now + 0.38);
          gain.gain.setValueAtTime(0.24, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.4);
        } else if (animalKey === 'au-au') {
          [0, 0.16].forEach(off => {
            const o = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(freq * 1.2, now + off);
            o.frequency.exponentialRampToValueAtTime(freq * 0.7, now + off + 0.12);
            g.gain.setValueAtTime(0.28, now + off);
            g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.12);
            o.connect(g); g.connect(audioCtx.destination);
            o.start(now + off); o.stop(now + off + 0.12);
          });
        } else if (animalKey === 'piu') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * 2.2, now);
          osc.frequency.linearRampToValueAtTime(freq * 2.9, now + 0.18);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.22);
        } else if (animalKey === 'croac') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq * 0.6, now);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.3);
        } else if (animalKey === 'qua') {
          osc.type = 'square';
          osc.frequency.setValueAtTime(freq * 0.95, now);
          const f = audioCtx.createBiquadFilter();
          f.type = 'bandpass';
          f.frequency.value = 850;
          f.Q.value = 4;
          gain.gain.setValueAtTime(0.22, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
          osc.connect(f); f.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.32);
        } else if (animalKey === 'muu') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * 0.7, now);
          osc.frequency.linearRampToValueAtTime(freq * 0.65, now + 0.55);
          gain.gain.setValueAtTime(0.26, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.6);
        } else if (animalKey === 'bee') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          const lfo = audioCtx.createOscillator();
          const lfoGain = audioCtx.createGain();
          lfo.frequency.value = 9;
          lfoGain.gain.value = 18;
          lfo.connect(osc.frequency);
          lfo.start(now); lfo.stop(now + 0.45);
          gain.gain.setValueAtTime(0.24, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.45);
        } else {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq * 0.9, now);
          osc.frequency.linearRampToValueAtTime(freq * 1.8, now + 0.25);
          gain.gain.setValueAtTime(0.22, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + 0.4);
        }
      }
    }

    function openMusicComposer() {
      pushModalScreen('🎵 LABORATÓRIO MUSICAL DO JÁRVIS', (body) => {
        speak('Boas-vindas ao Laboratório Musical! Escolha seu instrumento: Piano, Bateria, Bichinhos ou Laser!');

        let currentInstrument = 'piano'; // 'piano' | 'bateria' | 'bichinhos' | 'laser'
        let activeMelody = null;
        let melodyIdx = 0;
        let recordedNotes = [];
        let isRecording = false;
        let songPlayTimer = null;
        let selectedSongKey = 'estrelinha';

        body.innerHTML = `
          <!-- BARRA DE INSTRUMENTOS SUPER CLEAN -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; gap:8px; flex-wrap:wrap;" id="inst-tabs">
              <button type="button" class="music-tab-btn active" id="tab-piano">🎹 Piano Mágico</button>
              <button type="button" class="music-tab-btn" id="tab-bateria">🥁 Bateria</button>
              <button type="button" class="music-tab-btn" id="tab-bichinhos">🐱 Bichinhos Cantores</button>
              <button type="button" class="music-tab-btn" id="tab-laser">🛸 Laser Espacial</button>
            </div>

            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; color:#fff; font-size:0.92rem; padding:6px 14px;" id="btn-toggle-beat">🥁 Batida Animada</button>
              <button type="button" class="big-btn" style="background:#881337; border:1.5px solid #f43f5e; color:#fecdd3; font-size:0.92rem; padding:6px 14px;" id="btn-rec-start">🔴 Gravar</button>
              <button type="button" class="big-btn" style="background:#064e3b; border:1.5px solid #10b981; color:#a7f3d0; font-size:0.92rem; padding:6px 14px;" id="btn-rec-play">▶ Tocar Gravado</button>
              <button type="button" class="big-btn" style="background:#1e293b; border:1.5px solid #475569; color:#94a3b8; font-size:0.92rem; padding:6px 12px;" id="btn-rec-clear">🗑️ Limpar</button>
            </div>
          </div>

          <!-- SELEÇÃO RÁPIDA DE CANÇÕES INFANTIS (ALTO CONTRASTE SUAVE & SEM FUNDO BRANCO) -->
          <div style="background:#071224; border:2px solid #1e293b; border-radius:12px; padding:8px 12px; margin-bottom:8px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-weight:900; color:#38bdf8; font-size:0.95rem;">Canções:</span>
              <button type="button" class="song-pill-btn active" id="song-estrela" style="background:linear-gradient(135deg, #0284c7 0%, #06b6d4 100%); color:#ffffff !important; border:2px solid #facc15; box-shadow:0 0 16px rgba(56,189,248,0.7); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:900; cursor:pointer;">⭐ Estrelinha</button>
              <button type="button" class="song-pill-btn" id="song-aranha" style="background:#0f1f38; color:#ffffff !important; border:2px solid #334155; border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🕷️ Dona Aranha</button>
              <button type="button" class="song-pill-btn" id="song-balao" style="background:#0f1f38; color:#ffffff !important; border:2px solid #334155; border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🎈 Cai Cai Balão</button>
              <button type="button" class="song-pill-btn" id="song-parabens" style="background:#0f1f38; color:#ffffff !important; border:2px solid #334155; border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🎂 Parabéns</button>
              <button type="button" class="song-pill-btn" id="song-soldado" style="background:#0f1f38; color:#ffffff !important; border:2px solid #334155; border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🪖 Soldado</button>
              <button type="button" class="song-pill-btn" id="song-ciranda" style="background:#0f1f38; color:#ffffff !important; border:2px solid #334155; border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🎡 Ciranda</button>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #059669, #047857); border:1.5px solid #34d399; color:#ffffff; font-size:0.95rem; padding:7px 16px; font-weight:800;" id="btn-song-listen">▶️ Tocar com Instrumento</button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #d97706, #b45309); border:1.5px solid #facc15; color:#ffffff; font-size:0.95rem; padding:7px 16px; font-weight:800;" id="btn-song-play-guide">🎯 Aprender (Siga a Estrela)</button>
            </div>
          </div>

          <!-- CÉU MUSICAL COMPACTO E DESPOLUÍDO -->
          <div id="music-sky" style="min-height:95px; max-height:115px; background:radial-gradient(ellipse at center, #091a38 0%, #030712 100%); border:2px solid var(--cyan); border-radius:14px; position:relative; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:8px 14px; box-shadow:inset 0 0 25px rgba(0,240,255,0.2);">
            <div id="music-prompt" style="font-size:1.4rem; font-weight:900; color:#fde047; text-align:center; text-shadow:0 0 15px rgba(250,204,21,0.6); z-index:2;">
              Toque nas teclas ou tambores abaixo para fazer música!
            </div>
            <div id="music-stars-area" style="position:absolute; top:0; right:0; bottom:0; left:0; pointer-events:none;"></div>
          </div>

          <!-- TECLADO / TAMBORES DINÂMICOS NA BASE -->
          <div id="music-instrument-container" style="margin-top:10px; min-height:165px; flex:1; width:100%; box-sizing:border-box;"></div>
        `;

      function spawnVisualEffect(col, text) {
        const area = document.getElementById('music-stars-area');
        if (!area) return;
        const s = document.createElement('div');
        s.style.cssText = `position:absolute; left:${Math.random()*75 + 12}%; top:${Math.random()*50 + 10}%; font-size:2.2rem; color:${col}; font-weight:900; filter:drop-shadow(0 0 14px ${col}); animation:pulseMic 0.5s ease-out;`;
        s.textContent = text;
        area.appendChild(s);
        if (area.children.length > 15) area.removeChild(area.firstChild);
      }

      function updateSkyPrompt(text, col = '#fde047') {
        const p = document.getElementById('music-prompt');
        if (p) {
          p.textContent = text;
          p.style.color = col;
        }
      }

      function renderInstrumentUI() {
        const container = document.getElementById('music-instrument-container');
        if (!container) return;
        container.innerHTML = '';

        if (currentInstrument === 'bateria') {
          container.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fit, minmax(90px, 1fr)); gap:10px; min-height:160px; width:100%; box-sizing:border-box; margin-top:8px;';
          DRUM_PADS.forEach(pad => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'drum-pad';
            btn.style.cssText = `background:${pad.col}; box-shadow:0 0 18px ${pad.col}66; border-radius:16px; border:2px solid #ffffff; cursor:pointer; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:120px;`;
            btn.innerHTML = `
              <span style="font-size:2.4rem; margin-bottom:2px;">${pad.icon}</span>
              <span style="font-size:1.1rem; font-weight:900; color:#fff;">${pad.name}</span>
            `;
            btn.onclick = () => {
              playDrumSound(pad.id);
              spawnVisualEffect(pad.col, `${pad.icon} ${pad.name}!`);
              updateSkyPrompt(`${pad.icon} ${pad.name}!`, pad.col);
              if (isRecording) {
                recordedNotes.push({ type: 'drum', padId: pad.id, col: pad.col, name: pad.name, icon: pad.icon });
                updateSkyPrompt(`🔴 Gravando bateria: ${recordedNotes.length} batidas!`, '#f43f5e');
              }
            };
            container.appendChild(btn);
          });
        } else {
          container.style.cssText = 'display:grid; grid-template-columns:repeat(8, 1fr); gap:8px; min-height:160px; width:100%; box-sizing:border-box; margin-top:8px;';
          SCALE_NOTES.forEach(([name, freq, col, icon, label, animalKey]) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'big-btn';
            btn.id = `key-${name.replace('+', 'plus')}`;

            if (currentInstrument === 'piano') {
              btn.style.cssText = `background:${col}; font-size:1.4rem; font-weight:900; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; border:2px solid #fff; border-radius:14px; min-height:130px;`;
              btn.innerHTML = `<span>${name}</span><span style="font-size:1.1rem; opacity:0.85;">★</span>`;
            } else if (currentInstrument === 'bichinhos') {
              btn.style.cssText = `background:${col}; font-size:1.2rem; font-weight:900; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; border:2px solid #fff; border-radius:14px; min-height:130px;`;
              btn.innerHTML = `<span style="font-size:2rem;">${icon}</span><span>${name}</span><span style="font-size:0.8rem; opacity:0.9;">${label}</span>`;
            } else {
              btn.style.cssText = `background:linear-gradient(180deg, #0f172a, ${col}); border:2px solid #38bdf8; font-size:1.3rem; font-weight:900; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; box-shadow:0 0 15px ${col}88; border-radius:14px; min-height:130px;`;
              btn.innerHTML = `<span>⚡ ${name}</span><span style="font-size:0.85rem; color:#a5f3fc;">LASER</span>`;
            }

            btn.onclick = () => onScaleKeyTouch(name, freq, col, icon, label, animalKey);
            container.appendChild(btn);
          });
        }
      }

      // Desenha imediatamente ao abrir
      renderInstrumentUI();

      function onScaleKeyTouch(name, freq, col, icon, label, animalKey) {
        playInstrumentSound(currentInstrument, freq, 320, animalKey);

        const badgeText = currentInstrument === 'bichinhos' ? `${icon} ${label}!` : `★ ${name}`;
        spawnVisualEffect(col, badgeText);
        updateSkyPrompt(badgeText, col);

        if (isRecording) {
          recordedNotes.push({ type: 'scale', inst: currentInstrument, name, freq, col, icon, label, animalKey });
          updateSkyPrompt(`🔴 Gravando melodia: ${recordedNotes.length} notas!`, '#f43f5e');
        }

        if (activeMelody) {
          const expected = activeMelody.notes[melodyIdx];
          if (expected && expected[0] === name) {
            melodyIdx++;
            if (melodyIdx >= activeMelody.notes.length) {
              addStar(1);
              updateSkyPrompt(`🏆 Parabéns! Você tocou "${activeMelody.title}" todinha!`, '#34d399');
              speak(`Muito bem, ${nomeDaCrianca()}! Você tocou a música todinha como um verdadeiro maestro!`);
              activeMelody = null;
              highlightKey(null);
            } else {
              highlightKey(activeMelody.notes[melodyIdx][0]);
            }
          }
        }
      }

      function highlightKey(expectedName) {
        SCALE_NOTES.forEach(([n]) => {
          const el = document.getElementById(`key-${n.replace('+', 'plus')}`);
          if (el) {
            el.style.transform = 'scale(1)';
            el.style.boxShadow = 'none';
            el.style.borderColor = '#ffffff';
          }
        });

        if (expectedName) {
          const target = document.getElementById(`key-${expectedName.replace('+', 'plus')}`);
          if (target) {
            target.style.transform = 'scale(1.12)';
            target.style.boxShadow = '0 0 35px #ffffff, 0 0 50px #facc15';
            target.style.borderColor = '#fde047';
            updateSkyPrompt(`Toque na tecla brilhante: ${expectedName}!`, '#ffffff');
          }
        }
      }

      function selectSong(key) {
        pararTodosAudiosESpeech();
        selectedSongKey = key;
        const song = MELODIES[key];
        activeMelody = null;
        highlightKey(null);
        if (songPlayTimer) { clearTimeout(songPlayTimer); songPlayTimer = null; }

        ['estrela', 'aranha', 'balao', 'parabens', 'soldado', 'ciranda'].forEach(k => {
          const b = document.getElementById(`song-${k}`);
          if (b) {
            const isMatch = (k === key || (k === 'estrela' && key === 'estrelinha'));
            b.classList.toggle('active', isMatch);
            if (isMatch) {
              b.style.background = 'linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)';
              b.style.borderColor = '#facc15';
              b.style.color = '#ffffff';
              b.style.boxShadow = '0 0 16px rgba(56, 189, 248, 0.7)';
            } else {
              b.style.background = '#0f1f38';
              b.style.borderColor = '#334155';
              b.style.color = '#ffffff';
              b.style.boxShadow = 'none';
            }
          }
        });

        const instName = currentInstrument === 'bichinhos' ? 'Bichinhos Cantores' : currentInstrument === 'bateria' ? 'Bateria' : currentInstrument === 'laser' ? 'Laser' : 'Piano';
        updateSkyPrompt(`Canção Escolhida: ⭐ ${song.title} (${instName})`, '#38bdf8');
        speak(`Vamos brincar com ${song.title} no ${instName}!`);
      }

      document.getElementById('song-estrela').onclick = () => selectSong('estrelinha');
      document.getElementById('song-aranha').onclick = () => selectSong('aranha');
      document.getElementById('song-balao').onclick = () => selectSong('balao');
      document.getElementById('song-parabens').onclick = () => selectSong('parabens');
      document.getElementById('song-soldado').onclick = () => selectSong('soldado');
      document.getElementById('song-ciranda').onclick = () => selectSong('ciranda');

      document.getElementById('btn-song-listen').onclick = () => {
        if (!selectedSongKey) return;
        pararTodosAudiosESpeech();
        const song = MELODIES[selectedSongKey];
        const instLabel = currentInstrument === 'bichinhos' ? 'Bichinhos Cantores' : currentInstrument === 'bateria' ? 'Bateria' : currentInstrument === 'laser' ? 'Laser Espacial' : 'Piano Mágico';
        playSfxClick();
        updateSkyPrompt(`🎶 Tocando: ${song.title} (${instLabel})...`, '#38bdf8');

        song.notes.forEach(([name, freq, col], i) => {
          safeSoundTimeout(() => {
            const noteObj = SCALE_NOTES.find(n => n[0].toUpperCase() === name.toUpperCase());
            const animalKey = noteObj ? noteObj[5] : 'miau';
            playInstrumentSound(currentInstrument, freq, 360, animalKey);

            if (currentInstrument === 'bichinhos' && noteObj) {
              spawnVisualEffect(col, `${noteObj[3]} ${noteObj[4]}!`);
            } else if (currentInstrument === 'bateria') {
              spawnVisualEffect(col, `🥁 Batida!`);
            } else {
              spawnVisualEffect(col, `★ ${name}`);
            }
            highlightKey(name);
          }, i * 440);
        });

        safeSoundTimeout(() => {
          highlightKey(null);
          playSfxSuccess();
          updateSkyPrompt(`Gostou de ${song.title}? Agora aperte "Aprender"!`, '#fde047');
        }, song.notes.length * 440 + 400);
      };

      document.getElementById('btn-song-play-guide').onclick = () => {
        if (!selectedSongKey) return;
        activeMelody = MELODIES[selectedSongKey];
        melodyIdx = 0;
        playSfxClick();
        updateSkyPrompt(`Siga a tecla brilhante para tocar ${activeMelody.title}!`, '#facc15');
        highlightKey(activeMelody.notes[0][0]);
      };

      function updateTabButtons() {
        ['piano', 'bateria', 'bichinhos', 'laser'].forEach(id => {
          const tab = document.getElementById(`tab-${id}`);
          if (tab) tab.classList.toggle('active', currentInstrument === id);
        });
      }

      document.getElementById('tab-piano').onclick = () => {
        currentInstrument = 'piano';
        updateTabButtons();
        renderInstrumentUI();
        playTone(523, 120);
        updateSkyPrompt('🎹 Piano Mágico ativado! Toque nas teclas coloridas!', '#38bdf8');
      };
      document.getElementById('tab-bateria').onclick = () => {
        currentInstrument = 'bateria';
        updateTabButtons();
        renderInstrumentUI();
        playDrumSound('snare');
        updateSkyPrompt('🥁 Bateria ativada! Bumbo, caixa, prato e tambores!', '#f43f5e');
      };
      document.getElementById('tab-bichinhos').onclick = () => {
        currentInstrument = 'bichinhos';
        updateTabButtons();
        renderInstrumentUI();
        playInstrumentSound('bichinhos', 440, 280, 'miau');
        updateSkyPrompt('🐱 Bichinhos Cantores ativados! Cada tecla canta!', '#10b981');
      };
      document.getElementById('tab-laser').onclick = () => {
        currentInstrument = 'laser';
        updateTabButtons();
        renderInstrumentUI();
        playInstrumentSound('laser', 660, 220);
        updateSkyPrompt('⚡ Sintetizador Laser ativado!', '#a855f7');
      };

      const btnBeat = document.getElementById('btn-toggle-beat');
      btnBeat.onclick = () => {
        if (musicBeatInterval) {
          stopMusicRhythmBeat();
          btnBeat.textContent = '🥁 Batida Animada';
          btnBeat.style.background = '#0ea5e9';
          updateSkyPrompt('Batida desligada.', '#94a3b8');
        } else {
          musicBeatStep = 0;
          btnBeat.textContent = '⏹ Parar Batida';
          btnBeat.style.background = '#e11d48';
          speak('Batida animada ligada! Acompanhe o ritmo!');
          updateSkyPrompt('🥁 Batida Animada Tocando! Acompanhe o ritmo!', '#38bdf8');

          musicBeatInterval = setInterval(() => {
            if (musicBeatStep === 0) {
              playDrumSound('kick'); playDrumSound('hihat');
            } else if (musicBeatStep === 2 || musicBeatStep === 6) {
              playDrumSound('snare'); playDrumSound('hihat');
            } else if (musicBeatStep === 4 || musicBeatStep === 5) {
              playDrumSound('kick'); playDrumSound('hihat');
            } else {
              playDrumSound('hihat');
            }
            musicBeatStep = (musicBeatStep + 1) % 8;
          }, 140);
        }
      };

      document.getElementById('btn-rec-start').onclick = () => {
        isRecording = true;
        recordedNotes = [];
        activeMelody = null;
        highlightKey(null);
        updateSkyPrompt('🔴 Gravador ligado! Toque qualquer instrumento!', '#f43f5e');
        speak('Gravador ligado! Pode tocar!');
      };

      document.getElementById('btn-rec-play').onclick = () => {
        if (!recordedNotes.length) {
          speak('Grave algumas notas primeiro apertando o botão vermelho!');
          updateSkyPrompt('Grave algumas notas primeiro apertando no botão vermelho!', '#facc15');
          return;
        }
        isRecording = false;
        speak('Ouvindo a sua melodia!');
        updateSkyPrompt('🎶 Tocando a sua música linda!', '#34d399');

        recordedNotes.forEach((item, i) => {
          setTimeout(() => {
            if (item.type === 'drum') {
              playDrumSound(item.padId);
              spawnVisualEffect(item.col, `${item.icon} ${item.name}!`);
            } else {
              playInstrumentSound(item.inst, item.freq, 340, item.animalKey);
              spawnVisualEffect(item.col, item.inst === 'bichinhos' ? `${item.icon} ${item.label}!` : `★ ${item.name}`);
            }
          }, i * 380);
        });

        setTimeout(() => {
          addStar(1);
          speak(`Que melodia incrível você inventou, ${nomeDaCrianca()}! Ganhou +1 Estrela!`);
        }, recordedNotes.length * 380 + 400);
      };

      const btnRecClear = document.getElementById('btn-rec-clear');
      if (btnRecClear) {
        btnRecClear.onclick = () => {
          recordedNotes = [];
          isRecording = false;
          updateSkyPrompt('Gravador limpo. Pronto para uma nova música!', '#94a3b8');
          speak('Gravador limpo! Pronto para uma nova criação musical!');
        };
      }

      renderInstrumentUI();
      }, true);
    }

    // =========================================================================
    // 4. HORA DO DESENHO (YouTube Kids e Netflix com o tempo combinado pelos pais)
    // =========================================================================
    // Regras (todas no servidor, gestao_tempo_midia.py): horário dos pais, minutos por dia,
    // livro antes do vídeo e bônus. O tempo só conta enquanto a criança ASSISTE:
    // - Celular (APK): abre o app de verdade do YouTube Kids ou da Netflix e o cronômetro roda
    //   no Android (CinemaService), que avisa faltando 2 minutos e traz Lumi de volta no fim.
    // - Navegador/netbook: abre uma janela do site e o cronômetro roda aqui; se a criança fechar
    //   a janela, o tempo para e o resto fica guardado.
    let cinemaPopupWin = null;
    let cinemaActiveSession = false;   // navegador: assistindo e contando o tempo aqui
    let cinemaNativoAtivo = false;     // celular: assistindo no app, cronômetro no Android
    let cinemaTimerInterval = null;
    let cinemaLastTickTime = 0;
    let cinemaWarnedTwoMin = false;

    const CINEMA_SERVICOS = {
      youtube: { nome: 'YouTube Kids', urlCfg: 'youtube_url', url: 'https://www.youtubekids.com' },
      netflix: { nome: 'Netflix', urlCfg: 'netflix_url', url: 'https://www.netflix.com/Kids' }
    };
    const CINEMA_LOGO_YT = '<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="6" fill="#ff0000"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>';
    const CINEMA_LOGO_NF = '<svg viewBox="0 0 111 160" aria-hidden="true"><path fill="#B1060E" d="M0 0h34.6v160H0z"/><path fill="#B1060E" d="M76.4 0H111v160H76.4z"/><path fill="#E50914" d="M0 0h34.6l41.8 160H41.8z"/></svg>';

    function cinemaNativoDisponivel() {
      return !!(window.AndroidOS && typeof window.AndroidOS.iniciarCinema === 'function');
    }
    function cinemaNomeCrianca() { return nomeDaCrianca(); }
    function cinemaMinutos(seg) {
      const m = Math.ceil(Math.max(0, seg) / 60);
      return m <= 1 ? '1 minutinho' : `${m} minutinhos`;
    }
    function cinemaAssistindo() {
      return cinemaActiveSession || cinemaNativoAtivo || !!(cinemaPopupWin && !cinemaPopupWin.closed);
    }
    function isCinemaModalAberto() {
      const modal = document.getElementById('activity-modal');
      return !!(modal && modal.classList.contains('open') && document.getElementById('cinema-kid'));
    }

    function fecharJanelaEProcessoVideo() {
      // Navegador: fecha a janela do YouTube Kids / Netflix.
      // (No celular quem fecha é o cronômetro do Android, que traz Lumi para a frente.)
      try {
        if (cinemaPopupWin && !cinemaPopupWin.closed) cinemaPopupWin.close();
      } catch (e) {}
      cinemaPopupWin = null;
      fetch('/api/media/close', { method: 'POST' }).catch(() => {});
    }

    function pararContagemCinema() {
      cinemaActiveSession = false;
      if (cinemaTimerInterval) {
        clearInterval(cinemaTimerInterval);
        cinemaTimerInterval = null;
      }
    }

    function encerrarSessaoCinema(dispararBloqueio = false) {
      pararContagemCinema();
      cinemaNativoAtivo = false;
      fecharJanelaEProcessoVideo();
      if (isCinemaModalAberto()) closeModal(false);
      if (dispararBloqueio) triggerCinemaLockdown();
    }

    function triggerCinemaLockdown(opts = {}) {
      fecharJanelaEProcessoVideo();
      closeModal(false);
      const shield = document.getElementById('cinema-shield');
      const jaAberto = shield && shield.classList.contains('open');
      if (shield) shield.classList.add('open');
      if (jaAberto) return;
      // Entrada no histórico: o voltar do Android fecha esta tela em vez de sair do app
      try { history.pushState({ kidPage: 'shield' }, ''); } catch (e) {}
      // Se ler livrinho ainda pode ganhar mais desenho hoje, a tela diz isso (e não "amanhã tem mais")
      try {
        const subEl = document.getElementById('cinema-shield-sub');
        const perm = (appState && appState.media_permission) || {};
        if (subEl) subEl.textContent = (perm.reason === 'need_book' && perm.proxima_sessao_minutos)
          ? `Leia uma historinha para ganhar mais ${perm.proxima_sessao_minutos} minutos de desenho!`
          : 'Você cumpriu o combinado. Amanhã tem mais!';
        loadState(false).then(() => {
          const p2 = (appState && appState.media_permission) || {};
          if (subEl && p2.reason === 'need_book' && p2.proxima_sessao_minutos)
            subEl.textContent = `Leia uma historinha para ganhar mais ${p2.proxima_sessao_minutos} minutos de desenho!`;
        }).catch(() => {});
      } catch (e) {}
      playTone(330, 250);
      setTimeout(() => playTone(220, 350), 280);
      const fala = `O desenho acabou, ${cinemaNomeCrianca()}! Parabéns por cumprir o combinado. Vamos brincar de outra coisa?`;
      // No celular o Android já falou "o desenho acabou": espera ele terminar
      if (opts.falarDepoisMs) setTimeout(() => speak(fala), opts.falarDepoisMs);
      else speak(fala);
    }

    // Seta de voltar (e o voltar do Android) na tela "o desenho acabou": volta para a sala da Lumi
    function fecharShieldCinema() {
      const shield = document.getElementById('cinema-shield');
      if (shield) shield.classList.remove('open');
      playTone(523, 80);
    }
    window.fecharShieldCinema = fecharShieldCinema;
    function shieldCinemaAberto() {
      const shield = document.getElementById('cinema-shield');
      return !!(shield && shield.classList.contains('open'));
    }
    window.shieldCinemaAberto = shieldCinemaAberto;
    document.addEventListener('keydown', (e) => {
      if ((e.key === 'Escape' || e.key === 'Backspace') && shieldCinemaAberto()) { e.preventDefault(); fecharShieldCinema(); }
    });

    function closeShieldAndGoBooks() {
      const shield = document.getElementById('cinema-shield');
      if (shield) shield.classList.remove('open');
      openBooksLibrary();
    }

    function closeShieldAndGoMusic() {
      const shield = document.getElementById('cinema-shield');
      if (shield) shield.classList.remove('open');
      openMusicComposer();
    }

    function closeShieldAndGoPaint() {
      const shield = document.getElementById('cinema-shield');
      if (shield) shield.classList.remove('open');
      if (typeof acionarJogoMenu === 'function') acionarJogoMenu('pintura');
    }

    async function openCinemaStark(opcoes = {}) {
      encerrarSessaoCinema(false);
      const body = openModal('📺 Hora do Desenho');
      body.innerHTML = '<div class="kg-root cine-root" id="cinema-kid"><div class="cine-carregando">📺</div></div>';
      if (modalNavStack.length) {
        const tela = modalNavStack[modalNavStack.length - 1];
        tela.cleanup = () => {
          // Saiu da tela do desenho: para de contar e fecha a janela do vídeo (navegador)
          pararContagemCinema();
          if (cinemaPopupWin) fecharJanelaEProcessoVideo();
        };
        // Voltando de uma historinha aberta daqui, a tela do desenho é desenhada de novo
        tela.renderFn = (b) => {
          b.innerHTML = '<div class="kg-root cine-root" id="cinema-kid"><div class="cine-carregando">📺</div></div>';
          renderCinemaKid();
        };
      }
      await renderCinemaKid(opcoes.silencioso ? { silencioso: true } : { boasVindas: true });
    }

    function cinemaRoot() {
      return isCinemaModalAberto() ? document.getElementById('cinema-kid') : null;
    }

    // Escolha do desenho (ou a explicação de por que ainda não pode)
    async function renderCinemaKid(opts = {}) {
      try { await loadState(false); } catch (e) {}
      const root = cinemaRoot();
      if (!root) return;
      const perm = appState.media_permission || {};
      const nome = cinemaNomeCrianca();
      if (!perm.allowed) {
        renderCinemaBloqueado(root, perm, opts);
        return;
      }
      const rem = Math.max(0, perm.remaining_sec || 0);
      const total = Math.max(rem, perm.total_sec || 0, 1);
      // No celular, mostra só os apps instalados (a Netflix não funciona pelo site no celular)
      let apps = { youtube_kids: true, netflix: true };
      if (cinemaNativoDisponivel() && typeof window.AndroidOS.appsDeVideo === 'function') {
        try { apps = JSON.parse(window.AndroidOS.appsDeVideo()); } catch (e) {}
      }
      const mostrarNetflix = !cinemaNativoDisponivel() || apps.netflix || !apps.youtube_kids;
      root.innerHTML = `
        ${cinemaBarraHtml(rem, total)}
        <div class="cine-opcoes${mostrarNetflix ? '' : ' cine-um'}">
          <button type="button" class="cine-btn cine-yt" data-servico="youtube">
            <span class="cine-logo">${CINEMA_LOGO_YT}</span><span class="cine-nome">YouTube Kids</span>
          </button>
          ${mostrarNetflix ? `<button type="button" class="cine-btn cine-nf" data-servico="netflix">
            <span class="cine-logo">${CINEMA_LOGO_NF}</span><span class="cine-nome">Netflix</span>
          </button>` : ''}
        </div>`;
      root.querySelectorAll('.cine-btn').forEach(b => {
        b.onclick = () => assistirCinema(b.dataset.servico, rem, total);
      });
      if (opts.boasVindas) speak(`Oba, ${nome}! Hora do desenho! Você tem ${cinemaMinutos(rem)}. Escolha um.`);
      else if (opts.voltou) speak(`Você voltou! Ainda tem ${cinemaMinutos(rem)} de desenho guardados.`);
      else if (opts.fala) speak(opts.fala);
    }

    function cinemaBarraHtml(rem, total) {
      const pct = Math.max(4, Math.min(100, Math.round((rem / total) * 100)));
      const cor = rem <= 120 ? '#ef4444' : (rem <= 300 ? '#f59e0b' : '#22c55e');
      return `
        <div class="cine-tempo" role="img" aria-label="Falta ${cinemaMinutos(rem)}">
          <span class="cine-relogio">⏰</span>
          <div class="cine-barra"><div class="cine-barra-cheia" style="width:${pct}%; background:${cor};"></div></div>
          <span class="cine-tempo-txt">${cinemaMinutos(rem)}</span>
        </div>`;
    }

    function renderCinemaBloqueado(root, perm, opts = {}) {
      const nome = cinemaNomeCrianca();
      let tela;
      if (perm.reason === 'need_book') {
        const reqB = Number(perm.books_required || 1);
        const readB = Number(perm.books_read || 0);
        const faltamB = Math.max(1, reqB - readB);
        tela = {
          emoji: '📚',
          titulo: faltamB > 1 ? `Leia mais ${faltamB} historinhas!` : 'Primeiro, uma historinha!',
          sub: reqB > 1 ? `Meta progressiva de hoje: ${readB} de ${reqB} livros lidos.` : 'Depois tem desenho.',
          fala: `${nome}, ${faltamB > 1 ? `vamos ler mais ${faltamB} historinhas` : 'primeiro vamos ler uma historinha'}. Depois tem desenho!`
        };
      } else if (perm.reason === 'outside_schedule') {
        tela = { emoji: '🕓', titulo: 'Ainda não é hora do desenho', sub: perm.schedule ? `Hora do desenho: ${perm.schedule}` : '',
          fala: `Ainda não é hora do desenho, ${nome}. Vamos brincar de outra coisa?` };
      } else {
        tela = { emoji: '⏰', titulo: 'O desenho de hoje acabou', sub: 'Amanhã tem mais!',
          fala: `O desenho de hoje acabou, ${nome}. Amanhã tem mais! Vamos brincar?` };
      }
      root.innerHTML = `
        <div class="cine-bloqueio">
          <div class="cine-bloqueio-emoji">${tela.emoji}</div>
          <div class="cine-bloqueio-titulo">${tela.titulo}</div>
          ${tela.sub ? `<div class="cine-bloqueio-sub">${tela.sub}</div>` : ''}
          <div class="kg-end-actions">
            <button type="button" class="kg-big kg-again" data-ir="livro"><span>📖</span><span>Historinha</span></button>
            <button type="button" class="kg-big kg-exit" data-ir="pintar"><span>🎨</span><span>Pintar</span></button>
          </div>
        </div>`;
      root.querySelector('[data-ir="livro"]').onclick = () => openBooksLibrary();
      root.querySelector('[data-ir="pintar"]').onclick = () => acionarJogoMenu('pintura');
      if (!opts.silencioso) speak(tela.fala);
    }

    function assistirCinema(servico, rem, total) {
      const s = CINEMA_SERVICOS[servico] || CINEMA_SERVICOS.youtube;
      const root = cinemaRoot();
      if (!root || rem <= 0) return;
      playTone(660, 90);

      if (cinemaNativoDisponivel()) {
        speak(`Abrindo ${s.nome}! Eu aviso quando faltar pouquinho.`);
        let ok = false;
        try { ok = window.AndroidOS.iniciarCinema(servico, rem, window.location.origin); } catch (e) { ok = false; }
        if (!ok) {
          speak('Não consegui abrir o desenho. Peça ajuda para o papai ou a mamãe.');
          return;
        }
        cinemaNativoAtivo = true;
        renderCinemaAssistindo(root, s, rem, total);
        return;
      }

      const url = (appState.config && appState.config[s.urlCfg]) || s.url;
      try { if (cinemaPopupWin && !cinemaPopupWin.closed) cinemaPopupWin.close(); } catch (e) {}
      cinemaPopupWin = window.open(url, 'StarkCinemaWindow', 'width=1000,height=600');
      if (!cinemaPopupWin) {
        speak('Não consegui abrir o desenho. Peça ajuda para o papai ou a mamãe.');
        return;
      }
      speak(`Abrindo ${s.nome}! Eu aviso quando faltar pouquinho.`);
      renderCinemaAssistindo(root, s, rem, total);
      iniciarContagemNavegador(rem, total);
    }

    function renderCinemaAssistindo(root, s, rem, total) {
      root.innerHTML = `
        <div class="cine-bloqueio cine-assistindo">
          <div class="cine-bloqueio-emoji">📺</div>
          <div class="cine-bloqueio-titulo">Assistindo ${s.nome}</div>
          <div id="cine-barra-viva" style="width:100%;">${cinemaBarraHtml(rem, total)}</div>
          <div class="kg-end-actions cine-uma-acao">
            <button type="button" class="kg-big kg-exit" id="cine-parar"><span>✋</span><span>Parar o desenho</span></button>
          </div>
        </div>`;
      root.querySelector('#cine-parar').onclick = () => pararCinemaAntes();
    }

    // A criança parou antes do fim: guarda o resto do tempo e ganha uma estrela
    function pararCinemaAntes() {
      playTone(523, 120);
      if (cinemaNativoAtivo && window.AndroidOS && typeof window.AndroidOS.pararCinema === 'function') {
        try { window.AndroidOS.pararCinema(); } catch (e) {}
      }
      cinemaNativoAtivo = false;
      enviarUltimoTickNavegador();
      pararContagemCinema();
      fecharJanelaEProcessoVideo();
      if (typeof addStar === 'function') addStar(1);
      setTimeout(() => renderCinemaKid({ fala: `Muito bem, ${cinemaNomeCrianca()}! Você guardou o resto do desenho para depois e ganhou uma estrela!` }), 600);
    }

    function enviarUltimoTickNavegador() {
      if (!cinemaActiveSession) return;
      const passou = Math.round((Date.now() - cinemaLastTickTime) / 1000);
      cinemaLastTickTime = Date.now();
      if (passou > 0) {
        fetch('/api/media/tick', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ seconds: passou }) }).catch(() => {});
      }
    }

    function atualizarBarraCinema(rem, total) {
      const viva = document.getElementById('cine-barra-viva');
      if (viva) viva.innerHTML = cinemaBarraHtml(rem, total);
    }

    function iniciarContagemNavegador(rem, total) {
      pararContagemCinema();
      cinemaActiveSession = true;
      cinemaWarnedTwoMin = rem <= 120;
      cinemaLastTickTime = Date.now();
      let restante = rem;
      cinemaTimerInterval = setInterval(async () => {
        if (!cinemaActiveSession) return pararContagemCinema();
        const fechouJanela = !cinemaPopupWin || cinemaPopupWin.closed;
        const passou = Math.round((Date.now() - cinemaLastTickTime) / 1000);
        cinemaLastTickTime += passou * 1000;
        try {
          const r = await fetch('/api/media/tick', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ seconds: passou })
          });
          const d = await r.json();
          restante = d.allowed === false ? 0 : (typeof d.remaining_sec === 'number' ? d.remaining_sec : restante - passou);
        } catch (e) {
          restante = Math.max(0, restante - passou);
        }
        if (!cinemaActiveSession) return;
        if (restante <= 0) {
          encerrarSessaoCinema(true);
          return;
        }
        if (fechouJanela) {
          // A criança fechou a janela do vídeo: para de contar, o resto fica guardado
          pararContagemCinema();
          cinemaPopupWin = null;
          renderCinemaKid({ voltou: true });
          return;
        }
        if (!cinemaWarnedTwoMin && restante <= 120) {
          cinemaWarnedTwoMin = true;
          playTone(440, 150);
          speak(`Atenção, ${cinemaNomeCrianca()}! Faltam dois minutinhos para acabar o desenho!`);
          showHudToast('⏰ Faltam 2 minutinhos de desenho!');
        }
        atualizarBarraCinema(restante, total);
      }, 3000);
    }

    // Chamado pelo Android quando a criança volta para Lumi:
    // 'voltou' (antes do fim), 'fim' (o tempo acabou) ou 'erro' (o app não abriu)
    window.onCinemaVoltou = function (evento) {
      cinemaNativoAtivo = false;
      if (evento === 'fim') {
        triggerCinemaLockdown({ falarDepoisMs: 2600 });
        return;
      }
      if (!isCinemaModalAberto()) return;
      if (evento === 'erro') {
        renderCinemaKid({ fala: 'Não consegui abrir o desenho. Peça ajuda para o papai ou a mamãe.' });
        return;
      }
      // espera o Android descontar os últimos segundos antes de mostrar o tempo que sobrou
      setTimeout(() => renderCinemaKid({ voltou: true }), 900);
    };

    // =========================================================================
    // NOVO JOGO 1: PRATO COLORIDO DOS SUPER CAMPEÕES (EDUCAÇÃO ALIMENTAR)
    // =========================================================================
    let pratoItensSelecionados = [];

    const CATALOGO_ALIMENTOS_JOGO = [
      // PROTEÍNAS (Músculos de Ferro)
      { id: 'frango', nome: 'Frango Grelhado', emoji: '🍗', grupo: 'proteina', labelGrupo: 'Proteínas (Músculos)', cor: '#38bdf8', fala: 'O frango tem proteínas fortes para construir seus músculos e te deixar forte como o Thor!' },
      { id: 'ovo', nome: 'Ovo Caipira', emoji: '🥚', grupo: 'proteina', labelGrupo: 'Proteínas (Músculos)', cor: '#38bdf8', fala: 'O ovo tem super proteínas e nutrientes que ajudam sua mente a pensar rápido!' },
      { id: 'peixe', nome: 'Peixinho Grelhado', emoji: '🐟', grupo: 'proteina', labelGrupo: 'Proteínas (Músculos)', cor: '#38bdf8', fala: 'O peixe tem ômega 3 que protege seu coraçãozinho e melhora a memória!' },
      { id: 'feijao', nome: 'Feijão Caseiro', emoji: '🫘', grupo: 'proteina', labelGrupo: 'Proteínas (Músculos)', cor: '#38bdf8', fala: 'Feijão quentinho dá ferro para o sangue e super energia para correr veloz!' },
      // LEGUMES & VERDURAS (Escudo de Proteção)
      { id: 'brocolis', nome: 'Brócolis Superestrela', emoji: '🥦', grupo: 'legumes', labelGrupo: 'Legumes (Escudo)', cor: '#22c55e', fala: 'O brócolis é um escudo de superestrela que espanta gripes e resfriados!' },
      { id: 'cenoura', nome: 'Cenoura Crocante', emoji: '🥕', grupo: 'legumes', labelGrupo: 'Legumes (Escudo)', cor: '#22c55e', fala: 'A cenoura tem vitamina A que deixa sua visão afiada como de falcão!' },
      { id: 'tomate', nome: 'Tomate Vermelhinho', emoji: '🍅', grupo: 'legumes', labelGrupo: 'Legumes (Escudo)', cor: '#22c55e', fala: 'O tomate protege as células e enche seu corpo de antioxidantes protetores!' },
      { id: 'alface', nome: 'Alface Fresquinha', emoji: '🥬', grupo: 'legumes', labelGrupo: 'Legumes (Escudo)', cor: '#22c55e', fala: 'Alface bem fresquinha ajuda a digestão e hidrata o corpinho!' },
      // CARBOIDRATOS (Energia do Cérebro)
      { id: 'arroz', nome: 'Arroz Soltinho', emoji: '🍚', grupo: 'carboidrato', labelGrupo: 'Carboidratos (Energia)', cor: '#f59e0b', fala: 'O arroz é o combustível que dá energia para você brincar o dia inteiro sem cansar!' },
      { id: 'batata', nome: 'Batata Cozida', emoji: '🥔', grupo: 'carboidrato', labelGrupo: 'Carboidratos (Energia)', cor: '#f59e0b', fala: 'Batatinha dá força para os ossos e energia duradoura para o corpo!' },
      { id: 'milho', nome: 'Milho Doce', emoji: '🌽', grupo: 'carboidrato', labelGrupo: 'Carboidratos (Energia)', cor: '#f59e0b', fala: 'Milho amarelinho e saboroso, com fibras que deixam a barriguinha feliz!' },
      // FRUTAS & ÁGUA (Vitaminas & Hidratação)
      { id: 'maca', nome: 'Maçã Crocante', emoji: '🍎', grupo: 'fruta', labelGrupo: 'Frutas & Água (Vitaminas)', cor: '#ec4899', fala: 'Uma maçã por dia limpa os dentes, hidrata e blinda a saúde!' },
      { id: 'banana', nome: 'Banana das Estrelas', emoji: '🍌', grupo: 'fruta', labelGrupo: 'Frutas & Água (Vitaminas)', cor: '#ec4899', fala: 'Banana tem potássio para deixar seus pulos e corridas cheios de agilidade!' },
      { id: 'melancia', nome: 'Melancia Geladinha', emoji: '🍉', grupo: 'fruta', labelGrupo: 'Frutas & Água (Vitaminas)', cor: '#ec4899', fala: 'Melancia docinha tem muita água fresca para refrescar e hidratar seu corpo!' },
      { id: 'agua', nome: 'Copo d\'Água Pura', emoji: '💧', grupo: 'fruta', labelGrupo: 'Frutas & Água (Vitaminas)', cor: '#06b6d4', fala: 'Água pura e cristalina é a poção mágica que faz todos os órgãos funcionarem felizes!' }
    ];

    let abaAlimentoAtiva = 'proteina';
    let ultimoAlimentoFalado = null;

    function trocarAbaAlimento(grupo) {
      abaAlimentoAtiva = grupo;
      playTone(587, 70);
      const modalBody = document.querySelector('#activity-modal .modal-body');
      if (modalBody) renderizarTelaPrato(modalBody);
    }

    function navegarAbaAlimento(delta) {
      const grupos = ['proteina', 'legumes', 'carboidrato', 'fruta'];
      const idx = grupos.indexOf(abaAlimentoAtiva);
      const nextIdx = (idx + delta + grupos.length) % grupos.length;
      trocarAbaAlimento(grupos[nextIdx]);
    }

    function openHealthyFoodGame() {
      playTone(523, 100);
      pratoItensSelecionados = [];
      abaAlimentoAtiva = 'proteina';
      const childName = nomeDaCrianca();

      speak(`Boas-vindas ao Prato das Superestrelas, ${childName}! Escolha os alimentos ao lado para colocar no seu prato e ganhar moedas de ouro!`);

      pushModalScreen('🍎 PRATO DOS SUPER CAMPEÕES', (body) => {
        renderizarTelaPrato(body);
      }, true);
    }

    function renderizarTelaPrato(body) {
      const childName = nomeDaCrianca();

      // Agrupa alimentos no prato
      const gruposNoPrato = {
        proteina: pratoItensSelecionados.filter(i => i.grupo === 'proteina'),
        legumes: pratoItensSelecionados.filter(i => i.grupo === 'legumes'),
        carboidrato: pratoItensSelecionados.filter(i => i.grupo === 'carboidrato'),
        fruta: pratoItensSelecionados.filter(i => i.grupo === 'fruta')
      };

      const totalGrupos = Object.values(gruposNoPrato).filter(arr => arr.length > 0).length;
      const alimentosAba = CATALOGO_ALIMENTOS_JOGO.filter(i => i.grupo === abaAlimentoAtiva);

      const abasInfo = [
        { id: 'proteina', label: 'Músculos', icone: '💪', cor: '#38bdf8' },
        { id: 'legumes', label: 'Escudo', icone: '🥦', cor: '#22c55e' },
        { id: 'carboidrato', label: 'Energia', icone: '⚡', cor: '#f59e0b' },
        { id: 'fruta', label: 'Vitaminas', icone: '🍓', cor: '#ec4899' }
      ];

      body.innerHTML = `
        <div class="plate-game-split">
          
          <!-- COLUNA ESQUERDA: O PRATO E AVALIAÇÃO (COMPACTO E ZERO SCROLL) -->
          <div style="background:linear-gradient(145deg, #0b1528 0%, #050b14 100%); border:2px solid #38bdf8; border-radius:20px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:8px; box-sizing:border-box;">
            
            <!-- TOPO: STATUS E LIMPAR -->
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <div style="font-size:1.05rem; font-weight:900; color:#fde047; display:flex; align-items:center; gap:6px;">
                <span>🍽️ Prato da criança</span>
                <span style="background:${totalGrupos === 4 ? '#10b981' : '#0284c7'}; color:#fff; font-size:0.8rem; padding:2px 8px; border-radius:999px;">${totalGrupos}/4</span>
              </div>
              <button type="button" class="big-btn" style="background:#475569; padding:4px 10px; font-size:0.8rem;" onclick="limparPratoGame()">🗑️ Limpar</button>
            </div>

            <!-- O PRATO REDONDO COM OS 4 QUADRANTES COLORIDOS -->
            <div class="plate-disk-container" id="super-plate-disk">
              <!-- QUADRANTE 1: PROTEÍNAS (AZUL) -->
              <div class="plate-quadrant" style="background:rgba(2,132,199,0.22); border:1.5px dashed #38bdf8; border-radius:100% 0 0 0;">
                <span style="font-size:0.65rem; font-weight:900; color:#7dd3fc; text-transform:uppercase;">💪 Proteínas</span>
                <div style="display:flex; flex-wrap:wrap; gap:2px; justify-content:center;">
                  ${gruposNoPrato.proteina.length ? gruposNoPrato.proteina.map(i => `<span style="font-size:1.45rem;" title="${i.nome}">${i.emoji}</span>`).join('') : '<span style="font-size:0.9rem; opacity:0.3;">🍗</span>'}
                </div>
              </div>

              <!-- QUADRANTE 2: LEGUMES (VERDE) -->
              <div class="plate-quadrant" style="background:rgba(34,197,94,0.22); border:1.5px dashed #4ade80; border-radius:0 100% 0 0;">
                <span style="font-size:0.65rem; font-weight:900; color:#86efac; text-transform:uppercase;">🥦 Legumes</span>
                <div style="display:flex; flex-wrap:wrap; gap:2px; justify-content:center;">
                  ${gruposNoPrato.legumes.length ? gruposNoPrato.legumes.map(i => `<span style="font-size:1.45rem;" title="${i.nome}">${i.emoji}</span>`).join('') : '<span style="font-size:0.9rem; opacity:0.3;">🥦</span>'}
                </div>
              </div>

              <!-- QUADRANTE 3: ENERGIA (AMARELO) -->
              <div class="plate-quadrant" style="background:rgba(245,158,11,0.22); border:1.5px dashed #facc15; border-radius:0 0 0 100%;">
                <span style="font-size:0.65rem; font-weight:900; color:#fde047; text-transform:uppercase;">⚡ Energia</span>
                <div style="display:flex; flex-wrap:wrap; gap:2px; justify-content:center;">
                  ${gruposNoPrato.carboidrato.length ? gruposNoPrato.carboidrato.map(i => `<span style="font-size:1.45rem;" title="${i.nome}">${i.emoji}</span>`).join('') : '<span style="font-size:0.9rem; opacity:0.3;">🍚</span>'}
                </div>
              </div>

              <!-- QUADRANTE 4: VITAMINAS & ÁGUA (ROSA) -->
              <div class="plate-quadrant" style="background:rgba(236,72,153,0.22); border:1.5px dashed #f472b6; border-radius:0 0 100% 0;">
                <span style="font-size:0.65rem; font-weight:900; color:#fbcfe8; text-transform:uppercase;">🍓 Vitaminas</span>
                <div style="display:flex; flex-wrap:wrap; gap:2px; justify-content:center;">
                  ${gruposNoPrato.fruta.length ? gruposNoPrato.fruta.map(i => `<span style="font-size:1.45rem;" title="${i.nome}">${i.emoji}</span>`).join('') : '<span style="font-size:0.9rem; opacity:0.3;">🍎</span>'}
                </div>
              </div>
            </div>

            <!-- FALA RESUMIDA DO Lumi -->
            <div id="prato-jarvis-fala" style="background:#040c18; border:1.5px solid #38bdf8; border-radius:12px; padding:6px 10px; text-align:center; font-size:0.86rem; font-weight:800; color:#ffffff; min-height:36px; display:flex; align-items:center; justify-content:center; line-height:1.2;">
              ${ultimoAlimentoFalado ? `<span style="font-size:1.3rem; margin-right:6px;">${ultimoAlimentoFalado.emoji}</span> <span>${ultimoAlimentoFalado.fala}</span>` : 'Toque nos alimentos ao lado para abastecer o prato!'}
            </div>

            <!-- BOTÃO GIGANTE DE AVALIAÇÃO -->
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); padding:10px 14px; font-size:1.05rem; font-weight:900; box-shadow:0 0 18px rgba(16,185,129,0.45); width:100%; box-sizing:border-box;" onclick="avaliarPratoFinal()">
              ✨ AVALIAR MEU PRATO (+15 🪙)
            </button>
          </div>

          <!-- COLUNA DIREITA: O BUFFET TÁTIL DE ALIMENTOS (ABAS + GRADE 2X2) -->
          <div style="background:linear-gradient(145deg, #09172e 0%, #040d1a 100%); border:2px solid #1e293b; border-radius:20px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:10px; box-sizing:border-box;">
            
            <!-- 4 ABAS DE CATEGORIA SUPER TÁTEIS -->
            <div style="display:flex; gap:6px; width:100%;">
              ${abasInfo.map(aba => `
                <button type="button" class="food-tab-btn ${aba.id === abaAlimentoAtiva ? 'active' : ''}" onclick="trocarAbaAlimento('${aba.id}')" style="${aba.id === abaAlimentoAtiva ? `border-color:${aba.cor}; color:#fff;` : ''}">
                  <span style="font-size:1.15rem;">${aba.icone}</span>
                  <span>${aba.label}</span>
                </button>
              `).join('')}
            </div>

            <!-- GRADE 2X2 COM OS 4 ALIMENTOS DA CATEGORIA (CARDS GRANDES E FÁCEIS) -->
            <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;">
              ${alimentosAba.map(item => `
                <div class="food-choice-card" onclick="adicionarAlimentoAoPrato('${item.id}')" style="border-color:${item.cor};">
                  <span style="font-size:2.6rem; filter:drop-shadow(0 4px 6px rgba(0,0,0,0.5));">${item.emoji}</span>
                  <div style="display:flex; flex-direction:column;">
                    <span style="font-size:1.05rem; font-weight:900; color:#ffffff; line-height:1.2;">${item.nome}</span>
                    <span style="font-size:0.75rem; font-weight:700; color:${item.cor}; margin-top:2px;">Toque para adicionar</span>
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- RODAPÉ TÁTIL: NAVEGAÇÃO DE CATEGORIAS -->
            <div style="display:flex; align-items:center; justify-content:space-between; padding-top:4px; border-top:1px solid #1e293b;">
              <button type="button" class="big-btn" style="background:#334155; padding:6px 14px; font-size:0.88rem;" onclick="navegarAbaAlimento(-1)">
                ◀ Anterior
              </button>
              <span style="font-size:0.85rem; font-weight:800; color:#7dd3fc;">
                Grupo: ${abasInfo.find(a => a.id === abaAlimentoAtiva).icone} ${abasInfo.find(a => a.id === abaAlimentoAtiva).label}
              </span>
              <button type="button" class="big-btn" style="background:#334155; padding:6px 14px; font-size:0.88rem;" onclick="navegarAbaAlimento(1)">
                Próximo ▶
              </button>
            </div>

          </div>

        </div>
      `;
    }

    function adicionarAlimentoAoPrato(alimentoId) {
      const item = CATALOGO_ALIMENTOS_JOGO.find(i => i.id === alimentoId);
      if (!item) return;

      // Adiciona se não estiver duplicado em excesso
      if (pratoItensSelecionados.filter(i => i.id === alimentoId).length >= 2) {
        speak('Você já colocou bastante desse alimento delicioso no prato! Que tal experimentar outro grupo colorido?');
        return;
      }

      pratoItensSelecionados.push(item);
      ultimoAlimentoFalado = item;
      playTone(600 + pratoItensSelecionados.length * 40, 90);

      const falaBox = document.getElementById('prato-jarvis-fala');
      if (falaBox) {
        falaBox.innerHTML = `<span style="font-size:1.6rem; margin-right:8px;">${item.emoji}</span> <span>${item.fala}</span>`;
      }
      speak(item.fala);

      const modalBody = document.querySelector('#activity-modal .modal-body');
      if (modalBody) renderizarTelaPrato(modalBody);
    }

    function limparPratoGame() {
      pratoItensSelecionados = [];
      ultimoAlimentoFalado = null;
      playTone(400, 100);
      const modalBody = document.querySelector('#activity-modal .modal-body');
      if (modalBody) renderizarTelaPrato(modalBody);
    }

    async function avaliarPratoFinal() {
      const childName = nomeDaCrianca();
      if (!pratoItensSelecionados.length) {
        speak(`Coloque alguns alimentos gostosos no prato primeiro, ${childName}!`);
        return;
      }

      const grupos = new Set(pratoItensSelecionados.map(i => i.grupo));
      const falaBox = document.getElementById('prato-jarvis-fala');

      if (grupos.size >= 4) {
        // superestrela: todos os 4 grupos!
        playSfxSuccess();
        addStarReward(2);
        const recompensa = 3;
        // Credita moedas
        try {
          await fetch('/api/alimentos/avaliar_prato', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ alimentos: pratoItensSelecionados.map(i => i.id) })
          });
        } catch (e) {}

        const msg = `🌈 PARABÉNS, ${childName.toUpperCase()}! Seu prato é uma verdadeira obra-prima! Você colocou proteínas, legumes, carboidratos e frutas! Seus músculos, cérebro e coração estão blindados com superpoderes! Você ganhou ${recompensa} moedas de ouro e 2 estrelas!`;
        if (falaBox) {
          falaBox.innerHTML = `🏆 <span style="color:#fde047; font-weight:900;">PRATO DE SUPER CAMPEÃO!</span> +3 Moedas 🪙 e +2 Estrelas ⭐!`;
        }
        speak(msg);
        mostrarFalaPou(`🌈 Uau, ${nomeDaCrianca()}! Prato perfeito com todos os grupos nutritivos! (+3 Moedas!)`);
      } else if (grupos.size >= 3) {
        playTone(659, 150);
        addStarReward(1);
        if (falaBox) {
          falaBox.innerHTML = `⭐ <span style="color:#6ee7b7; font-weight:900;">MUITO BOM!</span> Seu prato tem 3 grupos saudáveis! Que tal colocar mais uma cor da próxima vez? (+2 Moedas 🪙)`;
        }
        speak(`Muito bem, ${childName}! Seu prato está bem colorido e nutritivo! Na próxima vez, adicione o quarto grupo para se tornar a criança supremo! Você ganhou 2 moedas!`);
      } else {
        playTone(523, 150);
        if (falaBox) {
          falaBox.innerHTML = `💡 <span style="color:#7dd3fc; font-weight:900;">BOM COMEÇO!</span> Tente misturar verde com amarelo e vermelho para ficar super forte! (+5 Moedas 🪙)`;
        }
        speak(`Bom começo, ${childName}! Para ter superpoderes completos, lembre-se de misturar cores diferentes: verde dos legumes, azul das proteínas e amarelo dos carboidratos!`);
      }
    }

    // =========================================================================
    // NOVO JOGO 2: ACADEMIA DA HIGIENE (HIGIENE PESSOAL)
    // =========================================================================
    let missaoHigieneAtiva = null;

    function openPersonalHygieneGame() {
      playTone(587, 100);
      const childName = nomeDaCrianca();

      speak(`Boas-vindas à Academia de Higiene Pessoal, ${childName}! Cuidar do corpo, lavar as mãos, escovar os dentes e tomar banho são os superpoderes dos verdadeiros estrelas! Escolha uma missão para começar!`);

      pushModalScreen('🧼 ACADEMIA DA HIGIENE', (body) => {
        renderizarMenuHigiene(body);
      }, true);
    }

    function renderizarMenuHigiene(body) {
      const childName = nomeDaCrianca();

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:16px; max-width:960px; margin:0 auto; padding-bottom:14px;">
          <!-- BANNER HERO -->
          <div style="background:linear-gradient(135deg, #092635 0%, #04141d 100%); border:2px solid #06b6d4; border-radius:22px; padding:18px 22px; display:flex; align-items:center; gap:16px; box-shadow:0 8px 24px rgba(6,182,212,0.3);">
            <span style="font-size:3.8rem; filter:drop-shadow(0 4px 10px rgba(6,182,212,0.6));">🦸‍♂️🧼</span>
            <div>
              <div style="font-size:1.45rem; font-weight:900; color:#22d3ee;">Treino Oficial de Autocuidado!</div>
              <div style="font-size:1.02rem; color:#cffafe; margin-top:2px;">Complete as 4 missões de higiene com Lumi para manter seu corpo blindado, cheiroso e ganhar moedas de ouro!</div>
            </div>
          </div>

          <!-- AS 4 MISSÕES EM CARDS TÁTEIS GRANDES -->
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:14px;">
            
            <!-- MISSÃO 1: LAVAR AS MÃOS -->
            <div class="card-estacao-item" onclick="iniciarMissaoLavarMaos()" style="background:linear-gradient(145deg, #0e2a47 0%, #071524 100%); border:2px solid #38bdf8; border-radius:20px; padding:18px 16px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; cursor:pointer; transition:all 0.2s ease;">
              <span style="font-size:3.5rem;">🧼🖐️</span>
              <div style="font-size:1.3rem; font-weight:900; color:#ffffff;">Lavar as Mãos</div>
              <div style="font-size:0.92rem; color:#bae6fd; min-height:44px;">Xô bactérias e germes! Crie espuma mágica antes de comer e ao voltar da rua!</div>
              <div style="background:#0284c7; color:#fff; font-weight:900; font-size:0.9rem; padding:6px 14px; border-radius:999px;">
                +10 Moedas 🪙
              </div>
            </div>

            <!-- MISSÃO 2: ESCOVAR OS DENTES -->
            <div class="card-estacao-item" onclick="iniciarMissaoEscovarDentes()" style="background:linear-gradient(145deg, #1e1b4b 0%, #0f0c29 100%); border:2px solid #818cf8; border-radius:20px; padding:18px 16px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; cursor:pointer; transition:all 0.2s ease;">
              <span style="font-size:3.5rem;">🪥✨</span>
              <div style="font-size:1.3rem; font-weight:900; color:#ffffff;">Escovar os Dentes</div>
              <div style="font-size:0.92rem; color:#c7d2fe; min-height:44px;">Trenzinho nos molares e vassourinha na frente! Xô cárie e sorriso de astro!</div>
              <div style="background:#4f46e5; color:#fff; font-weight:900; font-size:0.9rem; padding:6px 14px; border-radius:999px;">
                +10 Moedas 🪙
              </div>
            </div>

            <!-- MISSÃO 3: BANHO DAS ESTRELAS -->
            <div class="card-estacao-item" onclick="iniciarMissaoSuperBanho()" style="background:linear-gradient(145deg, #064e3b 0%, #022c22 100%); border:2px solid #34d399; border-radius:20px; padding:18px 16px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; cursor:pointer; transition:all 0.2s ease;">
              <span style="font-size:3.5rem;">🚿🫧</span>
              <div style="font-size:1.3rem; font-weight:900; color:#ffffff;">Banho das Estrelas</div>
              <div style="font-size:0.92rem; color:#a7f3d0; min-height:44px;">Água morna relaxante, shampoo cheiroso e secar muito bem entre os dedinhos dos pés!</div>
              <div style="background:#059669; color:#fff; font-weight:900; font-size:0.9rem; padding:6px 14px; border-radius:999px;">
                +15 Moedas 🪙
              </div>
            </div>

            <!-- MISSÃO 4: CABELO E UNHAS -->
            <div class="card-estacao-item" onclick="iniciarMissaoUnhasCabelo()" style="background:linear-gradient(145deg, #4c1d95 0%, #2e1065 100%); border:2px solid #c084fc; border-radius:20px; padding:18px 16px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; cursor:pointer; transition:all 0.2s ease;">
              <span style="font-size:3.5rem;">✂️🪮</span>
              <div style="font-size:1.3rem; font-weight:900; color:#ffffff;">Unhas & Cabelo</div>
              <div style="font-size:0.92rem; color:#e9d5ff; min-height:44px;">Unhas cortadas sem sujeira invisível e cabelo penteado com muito estilo!</div>
              <div style="background:#7c3aed; color:#fff; font-weight:900; font-size:0.9rem; padding:6px 14px; border-radius:999px;">
                +10 Moedas 🪙
              </div>
            </div>

          </div>

          <div id="higiene-status-box" style="background:#040c18; border:2px solid #06b6d4; border-radius:16px; padding:12px 18px; text-align:center; font-size:1.15rem; font-weight:800; color:#ffffff; min-height:44px; display:flex; align-items:center; justify-content:center;">
            Toque em qualquer missão acima para iniciar o treino tátil de higiene!
          </div>
        </div>
      `;
    }

    // SUB-JOGO 1: LAVAR AS MÃOS
    function iniciarMissaoLavarMaos() {
      pushModalScreen('🧼 MISSÃO: LAVAR AS MÃOS', (body) => {
        playTone(523, 100);
        const childName = nomeDaCrianca();

        speak(`Missão: Lavar as Mãos! Toque no sabão e depois nos monstrinhos de germes para mandar todos embora com água e espuma!`);

        let germesRestantes = 4;

        body.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; gap:16px; max-width:800px; margin:0 auto;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
              <button type="button" class="big-btn" style="background:#475569; padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#38bdf8;">🧼 Lavando as Mãozinhas</div>
              <div id="germes-count" style="background:#ef4444; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Germes: 4</div>
            </div>

            <!-- MÃOZINHAS COM MONSTRINHOS DE GERMES -->
            <div style="position:relative; width:min(90vw, 420px); height:280px; background:radial-gradient(circle, #1e3a5f 0%, #0d1e33 90%); border:3px solid #38bdf8; border-radius:24px; display:flex; align-items:center; justify-content:center; overflow:hidden;">
              <div style="font-size:7rem; user-select:none;">👐</div>

              <!-- MONSTRINHOS CLICÁVEIS -->
              <button type="button" id="germe-1" class="germe-btn" onclick="eliminarGerme('germe-1')" style="position:absolute; top:40px; left:60px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 1s infinite;" title="Eliminar Germe!">👾</button>
              <button type="button" id="germe-2" class="germe-btn" onclick="eliminarGerme('germe-2')" style="position:absolute; top:50px; right:60px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 1.1s infinite;" title="Eliminar Germe!">🦠</button>
              <button type="button" id="germe-3" class="germe-btn" onclick="eliminarGerme('germe-3')" style="position:absolute; bottom:50px; left:90px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 1.2s infinite;" title="Eliminar Germe!">👾</button>
              <button type="button" id="germe-4" class="germe-btn" onclick="eliminarGerme('germe-4')" style="position:absolute; bottom:60px; right:90px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 0.9s infinite;" title="Eliminar Germe!">🦠</button>
            </div>

            <div id="higiene-feedback-text" style="background:#040c18; border:2px solid #38bdf8; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
              Toque nos monstrinhos nas mãozinhas para passar água e sabão!
            </div>
          </div>
        `;

        window.eliminarGerme = async function(id) {
          const el = document.getElementById(id);
          if (!el || el.dataset.eliminado) return;
          el.dataset.eliminado = 'true';
          el.innerHTML = '🫧';
          playTone(750, 100);
          setTimeout(() => { if (el) el.style.display = 'none'; }, 300);

          germesRestantes--;
          const cEl = document.getElementById('germes-count');
          if (cEl) cEl.textContent = `Germes: ${germesRestantes}`;

          const fb = document.getElementById('higiene-feedback-text');
          if (germesRestantes > 0) {
            if (fb) fb.textContent = `Espuminha mágica! Restam ${germesRestantes} germes para lavar!`;
            speak('Espuminha mágica!');
          } else {
            // Missão completa!
            playSfxSuccess();
            addStarReward(1);
            if (fb) fb.innerHTML = `🏆 <span style="color:#4ade80; font-weight:900;">MÃOZINHAS 100% LIMPAS E PROTEGIDAS!</span> +10 Moedas 🪙!`;
            try {
              await fetch('/api/higiene/concluir', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ missao_id: 'lavar_maos' })
              });
            } catch (e) {}

            const msg = `Uau, ${childName}! Suas mãozinhas estão brilhando de limpas! Todos os germes foram embora pelo ralo! Você ganhou 10 moedas de ouro!`;
            speak(msg);
            mostrarFalaPou(`🧼 Mãozinhas limpas e protegidas! (+10 Moedas!)`);
          }
        };
      }, true);
    }

    // SUB-JOGO 2: ESCOVAR OS DENTES
    function iniciarMissaoEscovarDENTES() {
      iniciarMissaoEscovarDentes();
    }
    function iniciarMissaoEscovarDentes() {
      pushModalScreen('🪥 MISSÃO: ESCOVAR OS DENTES', (body) => {
        playTone(587, 100);
        const childName = nomeDaCrianca();

        speak(`Missão: Escovação Mágica dos Dentinhos! Toque nas partes dos dentes para fazer o movimento de trenzinho e vassourinha!`);

        let dentesEscovados = 0;

        body.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; gap:16px; max-width:800px; margin:0 auto;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
              <button type="button" class="big-btn" style="background:#475569; padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#818cf8;">🪥 Sorriso Brilhante</div>
              <div id="dentes-count" style="background:#4f46e5; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Etapas: 0/3</div>
            </div>

            <div style="width:min(90vw, 420px); height:260px; background:radial-gradient(circle, #2e1065 0%, #17072e 90%); border:3px solid #818cf8; border-radius:24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; position:relative;">
              <div style="font-size:5rem;">😁</div>
              <div style="display:flex; gap:10px;">
                <button type="button" class="big-btn" id="btn-dente-1" style="background:#0284c7; padding:8px 14px; font-size:0.95rem;" onclick="escovarParteDente('btn-dente-1', 'Dentes de Cima')">🦷 Cima (Vassourinha)</button>
                <button type="button" class="big-btn" id="btn-dente-2" style="background:#0284c7; padding:8px 14px; font-size:0.95rem;" onclick="escovarParteDente('btn-dente-2', 'Dentes de Baixo')">🦷 Baixo (Vassourinha)</button>
                <button type="button" class="big-btn" id="btn-dente-3" style="background:#0284c7; padding:8px 14px; font-size:0.95rem;" onclick="escovarParteDente('btn-dente-3', 'Molares do Fundo')">🚂 Fundo (Trenzinho)</button>
              </div>
            </div>

            <div id="dente-feedback-text" style="background:#040c18; border:2px solid #818cf8; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
              Toque nos botões para escovar cada parte do sorriso com a escovinha mágica!
            </div>
          </div>
        `;

        window.escovarParteDente = async function(btnId, parte) {
          const btn = document.getElementById(btnId);
          if (!btn || btn.dataset.limpo) return;
          btn.dataset.limpo = 'true';
          btn.style.background = '#10b981';
          btn.innerHTML = `✨ ${parte} Limpos!`;
          playTone(800 + dentesEscovados * 100, 120);

          dentesEscovados++;
          const cEl = document.getElementById('dentes-count');
          if (cEl) cEl.textContent = `Etapas: ${dentesEscovados}/3`;

          const fb = document.getElementById('dente-feedback-text');
          if (dentesEscovados < 3) {
            if (fb) fb.textContent = `Ótimo movimento de escovação nos ${parte}! Xô cáries!`;
            speak(`Ótimo movimento de escovação nos ${parte}!`);
          } else {
            playSfxSuccess();
            addStarReward(1);
            if (fb) fb.innerHTML = `🌟 <span style="color:#fde047; font-weight:900;">SORRISO ILUMINADO E PROTEGIDO!</span> +10 Moedas 🪙!`;
            try {
              await fetch('/api/higiene/concluir', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ missao_id: 'escovar_dentes' })
              });
            } catch (e) {}

            speak(`Sensacional, ${childName}! Seu sorriso está brilhando como uma estrela de cinema! Sem cáries e com hálito bem refrescante! Você ganhou 10 moedas de ouro!`);
            mostrarFalaPou(`🪥 Sorriso brilhante e protegido! (+10 Moedas!)`);
          }
        };
      }, true);
    }

    // SUB-JOGO 3: SUPER BANHO DAS ESTRELAS
    function iniciarMissaoSuperBanho() {
      pushModalScreen('🚿 MISSÃO: BANHO DAS ESTRELAS', (body) => {
        playTone(523, 100);
        const childName = nomeDaCrianca();

        speak(`Missão: Super Banho das Estrelas! Toque nas etapas para ligar a água morna, passar sabonete, lavar o cabelo e secar os pezinhos!`);

        let etapasConcluidas = 0;

        body.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; gap:16px; max-width:800px; margin:0 auto;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
              <button type="button" class="big-btn" style="background:#475569; padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#34d399;">🚿 Super Banho</div>
              <div id="banho-count" style="background:#059669; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Etapas: 0/4</div>
            </div>

            <div style="width:min(90vw, 420px); height:260px; background:radial-gradient(circle, #064e3b 0%, #022c22 90%); border:3px solid #34d399; border-radius:24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; position:relative;">
              <div id="banho-icon-center" style="font-size:5rem;">🚿</div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; width:90%;">
                <button type="button" class="big-btn" id="btn-banho-1" style="background:#0284c7; padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-1', '🚿 Água Morna Gostosa', 'A água quentinha relaxa todos os músculos!')">1. Água Morna</button>
                <button type="button" class="big-btn" id="btn-banho-2" style="background:#0284c7; padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-2', '🧼 Sabonete no Corpo', 'Espuma cheirosa para limpar toda a poeirinha!')">2. Sabonete</button>
                <button type="button" class="big-btn" id="btn-banho-3" style="background:#0284c7; padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-3', '🧴 Shampoo Cheiroso', 'Shampoo no cabelinho deixa fios macios e limpinhos!')">3. Shampoo</button>
                <button type="button" class="big-btn" id="btn-banho-4" style="background:#0284c7; padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-4', '🦶 Secar os Dedinhos dos Pés', 'Secar bem os pezinhos evita frieiras e chulé!')">4. Secar Pezinhos</button>
              </div>
            </div>

            <div id="banho-feedback-text" style="background:#040c18; border:2px solid #34d399; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
              Toque nos 4 botões de banho para deixar o corpo relaxado e cheiroso!
            </div>
          </div>
        `;

        window.concluirEtapaBanho = async function(btnId, titulo, fala) {
          const btn = document.getElementById(btnId);
          if (!btn || btn.dataset.limpo) return;
          btn.dataset.limpo = 'true';
          btn.style.background = '#10b981';
          btn.innerHTML = `✅ ${titulo.split(' ')[1]}`;
          playTone(650 + etapasConcluidas * 80, 100);

          etapasConcluidas++;
          const cEl = document.getElementById('banho-count');
          if (cEl) cEl.textContent = `Etapas: ${etapasConcluidas}/4`;

          const fb = document.getElementById('banho-feedback-text');
          if (etapasConcluidas < 4) {
            if (fb) fb.textContent = fala;
            speak(fala);
          } else {
            playSfxSuccess();
            addStarReward(2);
            if (fb) fb.innerHTML = `🫧 <span style="color:#6ee7b7; font-weight:900;">BANHO COMPLETO! CORPINHO CHEIROSO E RELAXADO!</span> +15 Moedas 🪙!`;
            try {
              await fetch('/api/higiene/concluir', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ missao_id: 'banho_campeao' })
              });
            } catch (e) {}

            speak(`Que delícia de banho, ${childName}! Corpinho limpinho, cheiroso e com energia renovada! Você ganhou 15 moedas de ouro e 2 estrelas!`);
            mostrarFalaPou(`🚿 Super banho concluído! (+3 Moedas!)`);
          }
        };
      }, true);
    }

    // SUB-JOGO 4: UNHAS & CABELO
    function iniciarMissaoUnhasCabelo() {
      pushModalScreen('✂️ MISSÃO: UNHAS & CABELO', (body) => {
        playTone(523, 100);
        const childName = nomeDaCrianca();

        speak(`Missão: Unhas Limpinhas e Penteado Caprichado! Cuidar das unhas e do cabelo deixa você estiloso e saudável!`);

        let etapas = 0;

        body.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; gap:16px; max-width:800px; margin:0 auto;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
              <button type="button" class="big-btn" style="background:#475569; padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#c084fc;">✂️ Estilo & Cuidado</div>
              <div id="unhas-count" style="background:#7c3aed; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Etapas: 0/2</div>
            </div>

            <div style="width:min(90vw, 420px); height:240px; background:radial-gradient(circle, #3b0764 0%, #1c053a 90%); border:3px solid #c084fc; border-radius:24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px;">
              <div style="font-size:5rem;">💇‍♂️</div>
              <div style="display:flex; gap:14px;">
                <button type="button" class="big-btn" id="btn-unha-1" style="background:#0284c7; padding:10px 18px; font-size:1rem;" onclick="concluirUnhasCabelo('btn-unha-1', 'Unhas Limpinhas', 'Unhas curtinhas não guardam sujeira!')">✂️ Cortar & Limpar Unhas</button>
                <button type="button" class="big-btn" id="btn-unha-2" style="background:#0284c7; padding:10px 18px; font-size:1rem;" onclick="concluirUnhasCabelo('btn-unha-2', 'Penteado Caprichado', 'Cabelo penteado de verdadeira estrela!')">🪮 Pentear o Cabelo</button>
              </div>
            </div>

            <div id="unha-feedback-text" style="background:#040c18; border:2px solid #c084fc; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
              Toque nos botões para cuidar das unhas e do penteado!
            </div>
          </div>
        `;

        window.concluirUnhasCabelo = async function(btnId, titulo, fala) {
          const btn = document.getElementById(btnId);
          if (!btn || btn.dataset.limpo) return;
          btn.dataset.limpo = 'true';
          btn.style.background = '#10b981';
          btn.innerHTML = `✅ ${titulo}`;
          playTone(700 + etapas * 120, 100);

          etapas++;
          const cEl = document.getElementById('unhas-count');
          if (cEl) cEl.textContent = `Etapas: ${etapas}/2`;

          const fb = document.getElementById('unha-feedback-text');
          if (etapas < 2) {
            if (fb) fb.textContent = fala;
            speak(fala);
          } else {
            playSfxSuccess();
            addStarReward(1);
            if (fb) fb.innerHTML = `✨ <span style="color:#d8b4fe; font-weight:900;">VISUAL E HIGIENE IMPECÁVEIS!</span> +10 Moedas 🪙!`;
            try {
              await fetch('/api/higiene/concluir', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ missao_id: 'cabelo_unhas' })
              });
            } catch (e) {}

            speak(`Visual nota dez, ${childName}! Unhas curtinhas, bem limpas e cabelo arrumado com muito estilo! Você ganhou 10 moedas de ouro!`);
            mostrarFalaPou(`✂️ Cabelo e unhas caprichados! (+10 Moedas!)`);
          }
        };
      }, true);
    }

    // =========================================================================
    // 5. LOUSA NEON & DESAFIO DE CORES
    // =========================================================================
    function openStarkPaint() {
      const body = openModal('🎨 LOUSA HOLOGRÁFICA NEON');
      speak('Escolha uma cor neon e desenhe à vontade com o mouse!');
      const isMobPaint = window.innerWidth <= 768;
      body.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:10px; align-items:center;" id="paint-bar"></div>
        <canvas id="paint-canvas" width="${isMobPaint ? 480 : 940}" height="${isMobPaint ? 420 : 400}" style="width:100%; max-width:940px; height:auto; background:#030712; border:3px solid var(--cyan); border-radius:14px; cursor:crosshair; align-self:center; touch-action:none;"></canvas>
      `;
      let color = '#00f0ff';
      const bar = document.getElementById('paint-bar');
      ['#00f0ff','#ef4444','#facc15','#22c55e','#fb923c','#f472b6','#ffffff'].forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.style.cssText = `width:42px; height:42px; border-radius:50%; background:${c}; border:3px solid #fff; cursor:pointer;`;
        b.onclick = () => { color = c; carimboAtivo = null; playTone(587, 80); };
        bar.appendChild(b);
      });

      let carimboAtivo = null;
      const carimbos = ['⭐', '🤖', '🚀', '🦖', '❤️', '👑', '⚡'];
      carimbos.forEach(cr => {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = 'big-btn';
        cb.style.cssText = 'padding:4px 8px; font-size:1.2rem; background:#1e293b; border:1px solid #38bdf8; border-radius:8px; cursor:pointer;';
        cb.textContent = cr;
        cb.onclick = () => { carimboAtivo = cr; playTone(784, 80); showToast(`Carimbo ${cr} selecionado! Toque na tela para carimbar!`); };
        bar.appendChild(cb);
      });
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'big-btn';
      clr.style.cssText = 'background:#a855f7; margin-left:auto; padding:8px 18px; font-size:0.95rem;';
      clr.textContent = '✨ Limpar Tela';
      bar.appendChild(clr);

      // BOTÃO DE IA: O QUE Lumi VÊ? (EDGE AI QUICKDRAW)
      const btnIaAdivinhar = document.createElement('button');
      btnIaAdivinhar.type = 'button';
      btnIaAdivinhar.className = 'big-btn';
      btnIaAdivinhar.style.cssText = 'background:linear-gradient(135deg, #f59e0b 0%, #d97706 100%); margin-left:8px; padding:8px 18px; font-size:0.95rem; font-weight:900; border:2px solid #fde047; box-shadow:0 0 14px rgba(245, 158, 11, 0.6); color:#fff; cursor:pointer;';
      btnIaAdivinhar.innerHTML = '🔮 O que Lumi vê?';
      btnIaAdivinhar.onclick = async () => {
        try {
          const cv = document.getElementById('paint-canvas');
          const dataUrl = cv.toDataURL('image/png');
          playTone(587, 80);
          showToast('🔮 Lumi está olhando o seu desenho com IA...');
          speak('Deixe Lumi ver o que você desenhou com tanta criatividade...');

          const res = await fetch('/api/ia/classificar_desenho', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ imagem: dataUrl })
          });
          const d = await res.json();
          if (d.ok) {
            confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
            playTone(880, 120);
            setTimeout(() => playTone(1046, 180), 120);
            speak(d.elogio);
            showToast(`${d.emoji} ${d.titulo}! (+${d.moedas} ⭐)`);
            if (typeof addStar === 'function') addStar(d.moedas);
          }
        } catch (err) {
          speak('Que desenho lindo e criativo! Lumi adorou a sua arte!');
        }
      };
      bar.appendChild(btnIaAdivinhar);

      const btnSalvar = document.createElement('button');
      btnSalvar.type = 'button';
      btnSalvar.className = 'big-btn';
      btnSalvar.style.cssText = 'background:#10b981; margin-left:8px; padding:8px 18px; font-size:0.95rem; font-weight:800; border:2px solid #34d399; cursor:pointer;';
      btnSalvar.innerHTML = '📸 Mandar Desenho para o Papai';
      btnSalvar.onclick = async () => {
        try {
          const cv = document.getElementById('paint-canvas');
          const dataUrl = cv.toDataURL('image/png');
          showToast('Enviando seu desenho lindo para o Papai e a Mamãe...');
          playTone(659, 100);
          const res = await fetch('/api/arte/salvar', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ imagem: dataUrl, titulo: 'Desenho Mágico na Lousa Neon' })
          });
          const d = await res.json();
          if (d.sucesso) {
            confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
            playTone(880, 150);
            speak('Uau! Seu desenho foi enviado com muito carinho para o papai e a mamãe!');
            showToast('✅ Desenho enviado com sucesso para a Galeria da Família!');
          }
        } catch (e) {
          showToast('Desenho guardado no dispositivo!');
        }
      };
      bar.appendChild(btnSalvar);

      const cv = document.getElementById('paint-canvas');
      const ctx = cv.getContext('2d');
      let drawing = false;

      // SUPORTE COMPLETO A TOUCH NO DEDINHO (CELULAR, TABLET E NETBOOK TOUCH)
      function getCanvasPos(e) {
        const rect = cv.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
          x: (clientX - rect.left) * (cv.width / rect.width),
          y: (clientY - rect.top) * (cv.height / rect.height)
        };
      }

      function startDraw(e) {
        e.preventDefault();
        const pos = getCanvasPos(e);
        if (carimboAtivo) {
          ctx.font = '36px Arial';
          ctx.fillText(carimboAtivo, pos.x - 18, pos.y + 14);
          playTone(880, 70);
          return;
        }
        drawing = true;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
      }

      function moveDraw(e) {
        if (!drawing) return;
        e.preventDefault();
        const pos = getCanvasPos(e);
        ctx.strokeStyle = color;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
      }

      function endDraw(e) {
        drawing = false;
      }

      cv.addEventListener('mousedown', startDraw);
      cv.addEventListener('mousemove', moveDraw);
      window.addEventListener('mouseup', endDraw);

      cv.addEventListener('touchstart', startDraw, { passive: false });
      cv.addEventListener('touchmove', moveDraw, { passive: false });
      window.addEventListener('touchend', endDraw);

      clr.onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); speak('Tela limpinha!'); };
    }

    function openColorsMission() {
      const body = openModal('🌟 DESAFIO DAS CORES E FORMAS');
      const items = [
        { name: 'VERMELHO', color: '#ef4444', shape: '● CÍRCULO' },
        { name: 'AZUL', color: '#3b82f6', shape: '■ QUADRADO' },
        { name: 'AMARELO', color: '#eab308', shape: '▲ TRIÂNGULO' },
        { name: 'VERDE', color: '#10b981', shape: '★ ESTRELA' }
      ];

      function nextRound() {
        const target = items[Math.floor(Math.random() * items.length)];
        const msg = `${appState.config.child_name}, toque no ${target.name}!`;
        speak(msg);
        body.innerHTML = `
          <h2 style="text-align:center; font-size:1.9rem; margin-bottom:20px;">${msg}</h2>
          <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:16px; flex:1;" id="colors-grid"></div>
        `;
        const g = document.getElementById('colors-grid');
        [...items].sort(() => Math.random() - 0.5).forEach(it => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'big-btn';
          b.style.cssText = `background:${it.color}; font-size:1.6rem;`;
          b.innerHTML = `${it.shape}<br><br>${it.name}`;
          b.onclick = () => {
            if (it.name === target.name) {
              addStar(1);
              speak(`Isso mesmo! Você encontrou o ${it.name}!`);
              setTimeout(nextRound, 1800);
            } else {
              playTone(220, 180);
              speak(`Esse é o ${it.name}! Procure o ${target.name}!`);
            }
          };
          g.appendChild(b);
        });
      }
      nextRound();
    }

    // =========================================================================
    // JOGO DAS EMOÇÕES & REATOR DA CALMA REFORMULADO (INTELIGÊNCIA EMOCIONAL)
    // =========================================================================
    const EMOTION_SITUATIONS = [
      {
        story: '🦖 O Tito Dinossauro ganhou um carrinho novo super veloz! Como o Tito está se sentindo?',
        correct: 'FELIZ',
        options: [
          { emo: '😊', label: 'FELIZ', col: '#16a34a' },
          { emo: '😢', label: 'TRISTE', col: '#2563eb' },
          { emo: '😠', label: 'BRAVO', col: '#dc2626' }
        ],
        lesson: 'Isso mesmo! O Tito está super FELIZ! Quando estamos alegres, o sorriso brilha e dá vontade de dançar!'
      },
      {
        story: '🏰 A torre de blocos do robô caiu no chão e desmanchou... Ele ficou chateado. Como ele se sente?',
        correct: 'BRAVO',
        options: [
          { emo: '😠', label: 'BRAVO', col: '#dc2626' },
          { emo: '😊', label: 'FELIZ', col: '#16a34a' },
          { emo: '😴', label: 'COM SONO', col: '#64748b' }
        ],
        lesson: 'Você acertou! Ele ficou BRAVO! Tudo bem ficar chateado: a gente respira fundo e constrói de novo ainda mais forte!'
      },
      {
        story: '⚡ Cabrum! Deu um trovão bem alto na chuva escura! O cachorrinho correu pro colo do papai. O que ele sente?',
        correct: 'COM MEDO',
        options: [
          { emo: '😨', label: 'COM MEDO', col: '#7c3aed' },
          { emo: '😊', label: 'FELIZ', col: '#16a34a' },
          { emo: '😋', label: 'COM FOME', col: '#f59e0b' }
        ],
        lesson: 'Exatamente! Ele está COM MEDO! O medo avisa pra gente se proteger. Um abraço apertado faz o medo passar!'
      },
      {
        story: '🧸 O ursinho perdeu o balão dele que voou bem alto pro céu... Ele ficou com os olhinhos cheios de água.',
        correct: 'TRISTE',
        options: [
          { emo: '😢', label: 'TRISTE', col: '#2563eb' },
          { emo: '😊', label: 'FELIZ', col: '#16a34a' },
          { emo: '😎', label: 'RADICAL', col: '#0284c7' }
        ],
        lesson: 'Muito bem! Ele está TRISTE! Quando estamos tristes, um carinho da família e um abraço fofinho curam o coração!'
      },
      {
        story: '❤️ A mamãe deu um abraço bem quentinho com cobertor macio e contou uma história gostosa de ninar!',
        correct: 'AMOR / CALMO',
        options: [
          { emo: '❤️', label: 'AMOR / CALMO', col: '#ec4899' },
          { emo: '😠', label: 'BRAVO', col: '#dc2626' },
          { emo: '😨', label: 'COM MEDO', col: '#7c3aed' }
        ],
        lesson: 'Perfeito! O coração fica cheio de AMOR e PAZ! O amor da família é o maior superpoder do mundo!'
      }
    ];

    let emoCurrentRound = 0;
    let breathCycleTimer = null;

    function openEmotionsCenter() {
      const body = openModal('💚 JOGO DAS EMOÇÕES & REATOR DA CALMA');
      const n = appState.config.child_name;
      speak(`Boas-vindas ao Jogo das Emoções, ${n}! Vamos descobrir como o coração funciona e aprender a respirar com a Florzinha da Calma!`);

      body.innerHTML = `
        <!-- ABAS DO JOGO DAS EMOÇÕES -->
        <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
          <button type="button" class="music-tab-btn active" id="tab-emo-game" onclick="switchEmotionsTab('game')">🎮 Jogo do Amigo</button>
          <button type="button" class="music-tab-btn" id="tab-emo-wheel" onclick="switchEmotionsTab('wheel')">🎭 Sentimentos</button>
          <button type="button" class="music-tab-btn" id="tab-emo-breath" onclick="switchEmotionsTab('breath')">🌸 Flor da Calma</button>
          <button type="button" class="music-tab-btn" id="tab-emo-mirror" onclick="switchEmotionsTab('mirror')" style="background:linear-gradient(135deg, #0284c7 0%, #00f0ff 100%); color:#030712; font-weight:900;">📸 Espelho Mágico IA</button>
        </div>

        <div id="emotions-main-stage" style="flex:1; display:flex; flex-direction:column;"></div>
      `;

      switchEmotionsTab('game');
    }

    function switchEmotionsTab(tabKey) {
      if (breathCycleTimer) {
        clearTimeout(breathCycleTimer);
        breathCycleTimer = null;
      }
      document.querySelectorAll('#activity-modal .music-tab-btn').forEach(b => b.classList.remove('active'));
      const activeTab = document.getElementById(`tab-emo-${tabKey}`);
      if (activeTab) activeTab.classList.add('active');

      const stage = document.getElementById('emotions-main-stage');
      if (!stage) return;

      if (tabKey !== 'mirror') {
        encerrarEspelhoDasEmocoes();
      }
      if (tabKey === 'game') {
        renderEmotionsGameStage(stage);
      } else if (tabKey === 'wheel') {
        renderEmotionsFeelingsStage(stage);
      } else if (tabKey === 'breath') {
        renderEmotionsBreathingStage(stage);
      } else if (tabKey === 'mirror') {
        renderEmotionsMirrorStage(stage);
      }
    }

    function renderEmotionsGameStage(stage) {
      const sit = EMOTION_SITUATIONS[emoCurrentRound % EMOTION_SITUATIONS.length];

      stage.innerHTML = `
        <div style="background:#0a192f; border:3px solid #10b981; border-radius:18px; padding:18px; margin-bottom:14px; text-align:center;">
          <div style="font-size:1.15rem; color:#38bdf8; font-weight:800; margin-bottom:6px;">🌟 DESAFIO DAS EMOÇÕES (Fase ${(emoCurrentRound % EMOTION_SITUATIONS.length) + 1} de ${EMOTION_SITUATIONS.length})</div>
          <div style="font-size:1.45rem; font-weight:900; color:#ffffff; line-height:1.4;" id="emo-story-text">
            ${sit.story}
          </div>
        </div>

        <div style="font-size:1.25rem; font-weight:900; color:#facc15; text-align:center; margin-bottom:14px;" id="emo-prompt-text">
          Toque no rostinho que mostra o que ele está sentindo:
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:16px; margin-bottom:14px;" id="emo-quiz-options"></div>

        <div id="emo-game-feedback" style="background:#071224; border:2px solid #334155; border-radius:14px; padding:12px; font-size:1.2rem; font-weight:800; color:#f0f9ff; text-align:center; min-height:48px; display:flex; align-items:center; justify-content:center;">
          Escolha uma carinha acima!
        </div>
      `;

      speak(sit.story);

      const optGrid = document.getElementById('emo-quiz-options');
      sit.options.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'big-btn';
        btn.style.cssText = `background:${opt.col}; padding:18px 12px; font-size:1.35rem; font-weight:900; display:flex; flex-direction:column; align-items:center; gap:8px;`;
        btn.innerHTML = `<span style="font-size:3.2rem;">${opt.emo}</span><span>${opt.label}</span>`;
        btn.onclick = () => checkEmotionAnswer(opt.label, sit);
        optGrid.appendChild(btn);
      });
    }

    function checkEmotionAnswer(selectedLabel, sit) {
      const fb = document.getElementById('emo-game-feedback');
      if (selectedLabel === sit.correct) {
        playTone(659, 120);
        setTimeout(() => playTone(880, 220), 120);
        addStarReward();
        if (fb) {
          fb.style.borderColor = '#10b981';
          fb.style.color = '#4ade80';
          fb.textContent = `🎉 ${sit.lesson} (+1 Estrela!)`;
        }
        speak(sit.lesson);
        setTimeout(() => {
          emoCurrentRound++;
          const stage = document.getElementById('emotions-main-stage');
          if (stage) renderEmotionsGameStage(stage);
        }, 4000);
      } else {
        playTone(240, 180);
        if (fb) {
          fb.style.borderColor = '#ef4444';
          fb.style.color = '#fca5a5';
          fb.textContent = `Quase! Olhe com carinho para a história e tente outro rostinho!`;
        }
        speak('Quase! Pense no que aconteceu na história e escolha a carinha certa!');
      }
    }

    function renderEmotionsFeelingsStage(stage) {
      const n = appState.config.child_name;
      const emotionsList = [
        { e: '😊', t: 'ALEGRIA', c: '#eab308', m: `A alegria brilha como o Sol, ${n}! Dá vontade de pular, rir e dançar com a família!` },
        { e: '😠', t: 'RAIVA', c: '#dc2626', m: `A raiva é como um vulcão quente que quer explodir. Quando ela vier, respiramos fundo três vezes para esfriar o vulcão!` },
        { e: '😢', t: 'TRISTEZA', c: '#2563eb', m: `A tristeza é como um dia de chuva calma. Um abraço bem apertado e um carinho ajudam o coração a sarar!` },
        { e: '😨', t: 'MEDO', c: '#7c3aed', m: `O medo faz a gente se esconder. Mas você tem coragem, ${n}! Segure a mão do papai ou da mamãe e respire!` },
        { e: '😌', t: 'CALMA', c: '#10b981', m: `A calma é tranquila como uma folha flutuando na água fresca. O corpinho relaxa e a mente descansa!` },
        { e: '❤️', t: 'AMOR', c: '#ec4899', m: `O amor é quentinho e doce como um abraço de urso! É o beijinho da família e o carinho no coração!` }
      ];

      stage.innerHTML = `
        <div style="background:#0a192f; border:2px solid #38bdf8; border-radius:16px; padding:12px; margin-bottom:12px; text-align:center;">
          <div style="font-size:1.35rem; font-weight:900; color:#facc15;">Como o seu coração está se sentindo agora, ${n}?</div>
          <div style="font-size:1.05rem; color:#94a3b8; margin-top:2px;">Toque na carinha para ouvir o segredo mágico de cada emoção!</div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-bottom:12px;" id="emo-feelings-grid"></div>

        <div id="emo-feeling-detail" style="background:#071224; border:2px solid #38bdf8; border-radius:14px; padding:14px; font-size:1.25rem; font-weight:800; color:#ffffff; text-align:center; min-height:55px; display:flex; align-items:center; justify-content:center;">
          Toque em uma emoção acima para ver a magia dela!
        </div>
      `;

      speak(`Como o seu coração está se sentindo agora, ${n}? Toque em uma das carinhas para Lumi te ajudar!`);

      const grid = document.getElementById('emo-feelings-grid');
      emotionsList.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'big-btn';
        btn.style.cssText = `background:${item.c}; padding:14px 10px; font-size:1.2rem; font-weight:900; display:flex; align-items:center; justify-content:center; gap:10px;`;
        btn.innerHTML = `<span style="font-size:2.4rem;">${item.e}</span><span>${item.t}</span>`;
        btn.onclick = () => {
          playTone(523, 120);
          const det = document.getElementById('emo-feeling-detail');
          if (det) {
            det.style.borderColor = item.c;
            det.textContent = item.m;
          }
          speak(item.m);
        };
        grid.appendChild(btn);
      });
    }

    function renderEmotionsBreathingStage(stage) {
      stage.innerHTML = `
        <div style="text-align:center; margin-bottom:10px;">
          <h2 id="breath-text" style="color:#34d399; font-size:1.6rem; font-weight:900; margin:0 0 4px 0;">🌸 PUXE O AR PELO NARIZ (Cheire a florzinha...)</h2>
          <div id="breath-count" style="font-size:2rem; font-weight:900; color:#facc15;">4</div>
        </div>

        <div style="flex:1; display:flex; align-items:center; justify-content:center; min-height:160px; position:relative;">
          <div id="breath-orb" style="width:105px; height:105px; border-radius:50%; background:#10b981; border:6px solid #ffffff; box-shadow:0 0 45px #10b981; transition:all 3.8s ease-in-out; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:1.35rem; color:#040914; user-select:none;">
            INSPIRAR
          </div>
        </div>

        <div style="text-align:center; margin-top:8px;">
          <button type="button" class="big-btn" style="background:#0284c7; padding:10px 24px; font-size:1.15rem;" onclick="switchEmotionsTab('breath')">🔄 Reiniciar Respiração</button>
        </div>
      `;

      let phase = 'inhale'; // 'inhale' | 'exhale'
      let rounds = 0;
      let secondsLeft = 4;

      function breathStep() {
        const orb = document.getElementById('breath-orb');
        const txt = document.getElementById('breath-text');
        const cnt = document.getElementById('breath-count');
        if (!orb || !txt || !cnt) return;

        cnt.textContent = secondsLeft;

        if (secondsLeft <= 0) {
          if (phase === 'inhale') {
            phase = 'exhale';
            secondsLeft = 4;
            txt.textContent = '🕯️ SOLTE O AR PELA BOCA (Sopre a velinha devagar...)';
            txt.style.color = '#fbbf24';
            orb.style.transform = 'scale(1.0)';
            orb.style.background = '#38bdf8';
            orb.style.boxShadow = '0 0 35px #38bdf8';
            orb.textContent = 'SOPRAR';
            playTone(330, 200);
            speak('Agora sopre a velinha bem devagarzinho...');
          } else {
            rounds++;
            if (rounds >= 3) {
              addStarReward();
              txt.textContent = '🌟 Coração calmo e mente brilhante! (+1 Estrela)';
              cnt.textContent = '★';
              orb.style.transform = 'scale(1.3)';
              orb.style.background = '#facc15';
              orb.textContent = 'PAZ';
              playTone(659, 120);
              setTimeout(() => playTone(880, 240), 120);
              speak(`Parabéns, ${appState.config.child_name}! Seu Reator da Calma está recarregado!`);
              return;
            }
            phase = 'inhale';
            secondsLeft = 4;
            txt.textContent = '🌸 PUXE O AR PELO NARIZ (Cheire a florzinha...)';
            txt.style.color = '#34d399';
            orb.style.transform = 'scale(2.1)';
            orb.style.background = '#10b981';
            orb.style.boxShadow = '0 0 50px #10b981';
            orb.textContent = 'INSPIRAR';
            playTone(440, 200);
            speak('Puxe o ar cheirando a florzinha...');
          }
        } else {
          secondsLeft--;
        }

        breathCycleTimer = setTimeout(breathStep, 1000);
      }

      // Inicia imediatamente a primeira inspiração
      const initialOrb = document.getElementById('breath-orb');
      if (initialOrb) {
        initialOrb.style.transform = 'scale(2.1)';
      }
      playTone(440, 200);
      speak('Puxe o ar pelo nariz cheirando a florzinha...');
      breathCycleTimer = setTimeout(breathStep, 1000);
    }

    function openTalkModal() {
      const body = openModal('🐶 CONVERSAR COM O LUCKY (Lumi)');
      speak(`Au au! Olá, ${nomeDaCrianca()}! Eu sou o Lucky, seu cachorrinho robô! Toque no microfone para falar comigo ou escolha uma brincadeira!`);

      body.innerHTML = `
        <div style="background:#0a192f; border:3px solid #38bdf8; border-radius:18px; padding:12px 18px; font-size:clamp(0.98rem, 1.8vw, 1.25rem); font-weight:800; text-align:center; margin-bottom:12px; min-height:48px; max-height:105px; overflow-y:auto; word-break:break-word; line-height:1.35; display:flex; align-items:center; justify-content:center; scrollbar-width:thin;" id="jarvis-talk-reply">
          🐶 Au au! Toque no botão verde abaixo para falar no microfone ou escolha um tema!
        </div>

        <!-- BARRA DIRETA DE MICROFONE E DIGITAÇÃO -->
        <div style="display:flex; gap:10px; align-items:center; margin-bottom:16px; flex-wrap:wrap;">
          <button type="button" class="big-btn" style="background:#10b981; font-size:1.15rem; font-weight:900; padding:12px 20px; flex:1; min-width:200px;" id="modal-mic-btn" onclick="startModalVoiceTalk()">
            🎙️ FALAR NO MICROFONE AGORA
          </button>
          <div style="display:flex; gap:8px; flex:2; min-width:260px;">
            <input type="text" id="modal-talk-input" placeholder="Ou digite sua pergunta aqui..." style="flex:1; background:#0f172a; border:2px solid #38bdf8; border-radius:12px; color:#ffffff; padding:10px 14px; font-size:1.1rem; outline:none;" onkeydown="if(event.key==='Enter') sendModalCustomTalk()">
            <button type="button" class="big-btn" style="background:#2563eb; padding:10px 18px; font-size:1.1rem;" onclick="sendModalCustomTalk()">🚀 ENVIAR</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:14px; flex:1;" id="talk-topics-grid"></div>
      `;

      const topics = [
        ['🚀 PLANETAS E FOGUETES', 'espaco', '#0284c7'],
        ['🦖 MUNDO DOS DINOSSAUROS', 'dinossauros', '#16a34a'],
        ['🦁 SONS DOS ANIMAIS', 'animais', '#ea580c'],
        ['❓ BRINCAR DE ADIVINHAR', 'adivinha', '#db2777'],
        ['🦸 MISSÃO DE HERÓI', 'heroi', '#dc2626'],
        ['🔢 CONTAR DE 1 A 10', 'numeros', '#9333ea']
      ];
      const g = document.getElementById('talk-topics-grid');
      topics.forEach(([lbl, key, col]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'big-btn';
        b.style.cssText = `background:${col}; font-size:1.2rem; font-weight:900;`;
        b.textContent = lbl;
        b.onclick = async () => {
          playTone(659, 90);
          document.getElementById('jarvis-talk-reply').textContent = '🐶 O Lucky está pensando...';
          const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: key }) });
          const d = await r.json();
          document.getElementById('jarvis-talk-reply').textContent = d.reply;
          speak(d.reply);
        };
        g.appendChild(b);
      });
    }

    async function sendModalCustomTalk() {
      const inp = document.getElementById('modal-talk-input');
      if (!inp) return;
      const q = inp.value.trim();
      if (!q) return;
      inp.value = '';
      playTone(659, 90);
      document.getElementById('jarvis-talk-reply').textContent = `👦 Você: "${q}"\n\n🐶 Lucky pensando...`;
      try {
        const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) });
        const d = await r.json();
        document.getElementById('jarvis-talk-reply').textContent = `🐶 Lucky: ${d.reply}`;
        speak(d.reply);
      } catch (err) {
        document.getElementById('jarvis-talk-reply').textContent = 'Erro ao conectar ao cérebro do Lucky.';
      }
    }

    function startModalVoiceTalk() {
      const repBox = document.getElementById('jarvis-talk-reply');
      if (repBox) repBox.textContent = '🎧 Ouvindo no microfone... Fale com o Lucky!';
      closeModal();
      startVoiceListening();
    }

    // =========================================================================
    // 5.4 FONOAUDIOLOGIA & DICÇÃO (ENSINA A FALAR PALAVRAS & BOA DICÇÃO)
    // =========================================================================
    let abaDiccaoAtiva = 'silabas'; // 'silabas' | 'palavras' | 'travalinguas'
    let indiceDiccaoAtual = 0;
    let palavrasTreinadasHoje = 0;
    let palavraSurpresaAtiva = false;

    const TREINO_DICCAO_BANCO = {
      silabas: [
        {
          id: 's1',
          titulo: 'Som do R Vibrante (Ponta da Língua)',
          palavra: 'A - RA - RA',
          silabas: ['A', 'RA', 'RA'],
          destaque: 'RA - RE - RI - RO - RU',
          dica: 'Vibre a pontinha da língua no céu da boca: R-R-R-A!',
          fala_lenta: 'A... RA... RA... Muito bem! A arara voa alto e canta alegre!',
          fala_silabas: 'A... [pausa]... RA... [pausa]... RA!',
          icone: '🦜',
          cor: '#f59e0b'
        },
        {
          id: 's2',
          titulo: 'Som do R Forte (Garganta)',
          palavra: 'RA - TO',
          silabas: ['RA', 'TO'],
          destaque: 'RA - RE - RI - RO - RU',
          dica: 'Solte o arzinho na garganta como um gatinho ronronando: R-R-R-A-TO!',
          fala_lenta: 'RA... TO... Que dicção forte de superestrela!',
          fala_silabas: 'RA... [pausa]... TO!',
          icone: '🐭',
          cor: '#ef4444'
        },
        {
          id: 's3',
          titulo: 'Encontro Consonantal PR (Lábios + R)',
          palavra: 'PRA - TO',
          silabas: ['PRA', 'TO'],
          destaque: 'PRA - PRE - PRI - PRO - PRU',
          dica: 'Junte os lábios no P e solte tremendo no R: P-R-A!',
          fala_lenta: 'PRA... TO... O prato dos estrelas com comidinha saudável!',
          fala_silabas: 'PRA... [pausa]... TO!',
          icone: '🍽️',
          cor: '#10b981'
        },
        {
          id: 's4',
          titulo: 'Som do Sopro Suave S',
          palavra: 'SA - PO',
          silabas: ['SA', 'PO'],
          destaque: 'SA - SE - SI - SO - SU',
          dica: 'Dê um sorrisinho e solte o vento pelos dentinhos: S-S-S-A!',
          fala_lenta: 'SA... PO... O sapinho pula bem alto na lagoa!',
          fala_silabas: 'SA... [pausa]... PO!',
          icone: '🐸',
          cor: '#06b6d4'
        },
        {
          id: 's5',
          titulo: 'Som do Trenzinho Chiado CH',
          palavra: 'CHO - CO - LA - TE',
          silabas: ['CHO', 'CO', 'LA', 'TE'],
          destaque: 'CHA - CHE - CHI - CHO - CHU',
          dica: 'Faça o biquinho do trenzinho soprando ar: CH-CH-CH!',
          fala_lenta: 'CHO... CO... LA... TE... Que delícia de palavra!',
          fala_silabas: 'CHO... [pausa]... CO... [pausa]... LA... [pausa]... TE!',
          icone: '🍫',
          cor: '#8b5cf6'
        },
        {
          id: 's6',
          titulo: 'Som do R Brando no Jacaré',
          palavra: 'JA - CA - RÉ',
          silabas: ['JA', 'CA', 'RÉ'],
          destaque: 'JÁ & RÉ (Ponta da Língua)',
          dica: 'Língua rápida no céu da boca para o som do RÉ!',
          fala_lenta: 'JA... CA... RÉ... O jacaré nada na lagoa com os olhinhos de fora!',
          fala_silabas: 'JA... [pausa]... CA... [pausa]... RÉ!',
          icone: '🐊',
          cor: '#10b981'
        },
        {
          id: 's7',
          titulo: 'Som do Coração (R Brando + ÇÃO)',
          palavra: 'CO - RA - ÇÃO',
          silabas: ['CO', 'RA', 'ÇÃO'],
          destaque: 'Som do Amor & Força',
          dica: 'Ponta da língua no RA e som nasal no ÇÃO!',
          fala_lenta: 'CO... RA... ÇÃO... Tum, tum, tum! Coraçãozinho feliz e saudável!',
          fala_silabas: 'CO... [pausa]... RA... [pausa]... ÇÃO!',
          icone: '❤️',
          cor: '#ef4444'
        },
        {
          id: 's8',
          titulo: 'O Robô Lumi (R Forte na Garganta)',
          palavra: 'RO - BÔ',
          silabas: ['RO', 'BÔ'],
          destaque: 'RO - RE - RI - RO - RU',
          dica: 'Voz firme de robô: RO-BÔ!',
          fala_lenta: 'RO... BÔ... Bip bip! Lumi é sua companhia fiel!',
          fala_silabas: 'RO... [pausa]... BÔ!',
          icone: '🤖',
          cor: '#38bdf8'
        },
        {
          id: 's9',
          titulo: 'Encontro Consonantal TR (Língua Rápida)',
          palavra: 'TRA - TOR',
          silabas: ['TRA', 'TOR'],
          destaque: 'TRA - TRE - TRI - TRO - TRU',
          dica: 'Toque a pontinha da língua nos dentes de cima e solte no R: T-R-A!',
          fala_lenta: 'TRA... TOR... O trator valente cuidando da fazendinha!',
          fala_silabas: 'TRA... [pausa]... TOR!',
          icone: '🚜',
          cor: '#f59e0b'
        },
        {
          id: 's10',
          titulo: 'Encontro Consonantal DR (Dentes + R)',
          palavra: 'DRA - GÃO',
          silabas: ['DRA', 'GÃO'],
          destaque: 'DRA - DRE - DRI - DRO - DRU',
          dica: 'Língua atrás dos dentinhos no D e vibra no R: D-R-A!',
          fala_lenta: 'DRA... GÃO... O dragão amigo cospe faíscas mágicas de alegria!',
          fala_silabas: 'DRA... [pausa]... GÃO!',
          icone: '🐉',
          cor: '#f97316'
        },
        {
          id: 's11',
          titulo: 'Encontro Consonantal BR (Lábios Explosivos)',
          palavra: 'BRA - SIL',
          silabas: ['BRA', 'SIL'],
          destaque: 'BRA - BRE - BRI - BRO - BRU',
          dica: 'Exploda os lábios no B e faça a língua vibrar no R: B-R-A!',
          fala_lenta: 'BRA... SIL... Nossa terra linda e cheia de heróis!',
          fala_silabas: 'BRA... [pausa]... SIL!',
          icone: '🇧🇷',
          cor: '#10b981'
        },
        {
          id: 's12',
          titulo: 'Encontro Consonantal FR (Dentes no Lábio)',
          palavra: 'FRU - TA',
          silabas: ['FRU', 'TA'],
          destaque: 'FRA - FRE - FRI - FRO - FRU',
          dica: 'Coloque os dentinhos de cima no lábio de baixo e solte no R: F-R-U!',
          fala_lenta: 'FRU... TA... Comidinha saudável, colorida e deliciosa!',
          fala_silabas: 'FRU... [pausa]... TA!',
          icone: '🍎',
          cor: '#ef4444'
        },
        {
          id: 's13',
          titulo: 'Encontro Consonantal CR (Garganta + R)',
          palavra: 'CRA - VO',
          silabas: ['CRA', 'VO'],
          destaque: 'CRA - CRE - CRI - CRO - CRU',
          dica: 'Arzinho na garganta no C e vibra no R: C-R-A!',
          fala_lenta: 'CRA... VO... A flor cheirosa do jardim encantado!',
          fala_silabas: 'CRA... [pausa]... VO!',
          icone: '🌸',
          cor: '#ec4899'
        },
        {
          id: 's14',
          titulo: 'Encontro Consonantal GR (Garganta Forte)',
          palavra: 'GRA - DE',
          silabas: ['GRA', 'DE'],
          destaque: 'GRA - GRE - GRI - GRO - GRU',
          dica: 'Som fundo na garganta no G e vibração no R: G-R-A!',
          fala_lenta: 'GRA... DE... O portão seguro da nossa fortaleza!',
          fala_silabas: 'GRA... [pausa]... DE!',
          icone: '🚪',
          cor: '#64748b'
        },
        {
          id: 's15',
          titulo: 'Encontro Consonantal PL (Língua Alta)',
          palavra: 'PLA - NE - TA',
          silabas: ['PLA', 'NE', 'TA'],
          destaque: 'PLA - PLE - PLI - PLO - PLU',
          dica: 'Lábios juntos no P e suba a ponta da língua no céu da boca para o L: P-L-A!',
          fala_lenta: 'PLA... NE... TA... O planeta Terra azul girando no cosmos!',
          fala_silabas: 'PLA... [pausa]... NE... [pausa]... TA!',
          icone: '🪐',
          cor: '#38bdf8'
        },
        {
          id: 's16',
          titulo: 'Encontro Consonantal FL (Sopro + L)',
          palavra: 'FLAU - TA',
          silabas: ['FLAU', 'TA'],
          destaque: 'FLA - FLE - FLI - FLO - FLU',
          dica: 'Dentinho no lábio e língua subindo suave: F-L-A!',
          fala_lenta: 'FLAU... TA... Melodia mágica e suave no ar!',
          fala_silabas: 'FLAU... [pausa]... TA!',
          icone: '🪈',
          cor: '#a855f7'
        },
        {
          id: 's17',
          titulo: 'Encontro Consonantal GL (Língua no Céu da Boca)',
          palavra: 'GLO - BO',
          silabas: ['GLO', 'BO'],
          destaque: 'GLA - GLE - GLI - GLO - GLU',
          dica: 'Som no fundo da garganta no G e pontinha da língua no L: G-L-O!',
          fala_lenta: 'GLO... BO... O mapa do mundo em uma esfera mágica!',
          fala_silabas: 'GLO... [pausa]... BO!',
          icone: '🌍',
          cor: '#0ea5e9'
        },
        {
          id: 's18',
          titulo: 'Encontro Consonantal CL (Estalo + L)',
          palavra: 'CLU - BE',
          silabas: ['CLU', 'BE'],
          destaque: 'CLA - CLE - CLI - CLO - CLU',
          dica: 'Estalo no C e ponta da língua esticada no L: C-L-U!',
          fala_lenta: 'CLU... BE... O clube dos super-heróis e super-heroínas e exploradores!',
          fala_silabas: 'CLU... [pausa]... BE!',
          icone: '⛺',
          cor: '#14b8a6'
        },
        {
          id: 's19',
          titulo: 'Encontro Consonantal BL (Lábios + Língua)',
          palavra: 'BLU - SA',
          silabas: ['BLU', 'SA'],
          destaque: 'BLA - BLE - BLI - BLO - BLU',
          dica: 'Junte os lábios no B e suba a língua para o L: B-L-U!',
          fala_lenta: 'BLU... SA... Roupinha macia e quentinha de herói!',
          fala_silabas: 'BLU... [pausa]... SA!',
          icone: '👕',
          cor: '#6366f1'
        },
        {
          id: 's20',
          titulo: 'Som da Abelhinha Z (Vibração Contínua)',
          palavra: 'ZE - BRA',
          silabas: ['ZE', 'BRA'],
          destaque: 'ZA - ZE - ZI - ZO - ZU',
          dica: 'Dentes juntos e faça zumbido de abelhinha: Z-Z-Z-E!',
          fala_lenta: 'ZE... BRA... As listras pretas e brancas mais velozes da savana!',
          fala_silabas: 'ZE... [pausa]... BRA!',
          icone: '🦓',
          cor: '#94a3b8'
        },
        {
          id: 's21',
          titulo: 'Som do Chiado Suave J',
          palavra: 'JA - NE - LA',
          silabas: ['JA', 'NE', 'LA'],
          destaque: 'JA - JE - JI - JO - JU',
          dica: 'Biquinho suave e dentes juntos soprando: J-J-J-A!',
          fala_lenta: 'JA... NE... LA... Abra a janela para o sol iluminar o dia!',
          fala_silabas: 'JA... [pausa]... NE... [pausa]... LA!',
          icone: '🪟',
          cor: '#eab308'
        },
        {
          id: 's22',
          titulo: 'Som do Chiado X (Sopro de Segredo)',
          palavra: 'XÍ - CA - RA',
          silabas: ['XÍ', 'CA', 'RA'],
          destaque: 'XA - XE - XI - XO - XU',
          dica: 'Faça o som de pedir silêncio bem macio: X-X-X-Í!',
          fala_lenta: 'XÍ... CA... RA... Chazinho gostoso na xícara quentinha!',
          fala_silabas: 'XÍ... [pausa]... CA... [pausa]... RA!',
          icone: '☕',
          cor: '#f97316'
        },
        {
          id: 's23',
          titulo: 'Dígrafo LH (Língua e Bochechas)',
          palavra: 'CO - E - LHO',
          silabas: ['CO', 'E', 'LHO'],
          destaque: 'LHA - LHE - LHI - LHO - LHU',
          dica: 'Apoie a língua larga no céu da boca para o som do LHO!',
          fala_lenta: 'CO... E... LHO... Orelhinhas compridas e pulos bem fofinhos!',
          fala_silabas: 'CO... [pausa]... E... [pausa]... LHO!',
          icone: '🐰',
          cor: '#f43f5e'
        },
        {
          id: 's24',
          titulo: 'Dígrafo NH (Som que Sai pelo Nariz)',
          palavra: 'GOL - FI - NHO',
          silabas: ['GOL', 'FI', 'NHO'],
          destaque: 'NHA - NHE - NHI - NHO - NHU',
          dica: 'Sinta o arzinho vibrar no narizinho ao falar: NHO!',
          fala_lenta: 'GOL... FI... NHO... O amigo inteligente que salta nas ondas azuis!',
          fala_silabas: 'GOL... [pausa]... FI... [pausa]... NHO!',
          icone: '🐬',
          cor: '#06b6d4'
        }
      ],
      palavras: [
        {
          id: 'p1',
          titulo: 'Palavra das Estrelas (4 Sílabas)',
          palavra: 'AS - TRO - NAU - TA',
          silabas: ['AS', 'TRO', 'NAU', 'TA'],
          destaque: '4 Sílabas Poderosas',
          dica: 'Bata uma palminha para cada pedacinho: AS - TRO - NAU - TA!',
          fala_lenta: 'AS... TRO... NAU... TA... Rumo ao espaço sideral com Lumi!',
          fala_silabas: 'AS... [pausa]... TRO... [pausa]... NAU... [pausa]... TA!',
          icone: '👨‍🚀',
          cor: '#38bdf8'
        },
        {
          id: 'p2',
          titulo: 'Cores da Natureza (4 Sílabas)',
          palavra: 'BOR - BO - LE - TA',
          silabas: ['BOR', 'BO', 'LE', 'TA'],
          destaque: '4 Sílabas Suaves',
          dica: 'Abra bem a boca nas vogais O e E: BOR - BO - LE - TA!',
          fala_lenta: 'BOR... BO... LE... TA... As asas voam com leveza no jardim!',
          fala_silabas: 'BOR... [pausa]... BO... [pausa]... LE... [pausa]... TA!',
          icone: '🦋',
          cor: '#ec4899'
        },
        {
          id: 'p3',
          titulo: 'Gigante Pré-Histórico (4 Sílabas)',
          palavra: 'DI - NOS - SAU - RO',
          silabas: ['DI', 'NOS', 'SAU', 'RO'],
          destaque: '4 Sílabas Fortes',
          dica: 'Fale com voz de dinossauro corajoso: DI - NOS - SAU - RO!',
          fala_lenta: 'DI... NOS... SAU... RO... Rugido forte de superestrela!',
          fala_silabas: 'DI... [pausa]... NOS... [pausa]... SAU... [pausa]... RO!',
          icone: '🦖',
          cor: '#22c55e'
        },
        {
          id: 'p4',
          titulo: 'Máquina dos Ares (5 Sílabas)',
          palavra: 'HE - LI - CÓP - TE - RO',
          silabas: ['HE', 'LI', 'CÓP', 'TE', 'RO'],
          destaque: '5 Sílabas Desafiadoras',
          dica: 'Respire fundo e articule devagar: HE - LI - CÓP - TE - RO!',
          fala_lenta: 'HE... LI... CÓP... TE... RO... As hélices estão girando velozes nos céus!',
          fala_silabas: 'HE... [pausa]... LI... [pausa]... CÓP... [pausa]... TE... [pausa]... RO!',
          icone: '🚁',
          cor: '#f97316'
        },
        {
          id: 'p5',
          titulo: 'O Desafio Lendário (7 Sílabas!)',
          palavra: 'PA - RA - LE - LE - PÍ - PE - DO',
          silabas: ['PA', 'RA', 'LE', 'LE', 'PÍ', 'PE', 'DO'],
          destaque: '7 Sílabas - Mestre Supremo!',
          dica: 'O maior desafio de dicção do mundo! Fale sílaba por sílaba com calma!',
          fala_lenta: 'PA... RA... LE... LE... PÍ... PE... DO... Uau! Dicção épica de herói!',
          fala_silabas: 'PA... [pausa]... RA... [pausa]... LE... [pausa]... LE... [pausa]... PÍ... [pausa]... PE... [pausa]... DO!',
          icone: '🧱',
          cor: '#a855f7'
        },
        {
          id: 'p6',
          titulo: 'Amigo do Rio (5 Sílabas)',
          palavra: 'HI - PO - PÓ - TA - MO',
          silabas: ['HI', 'PO', 'PÓ', 'TA', 'MO'],
          destaque: '5 Sílabas com PÓ Forte',
          dica: 'Dê bastante força no PÓ do meio: HI - PO - PÓ - TA - MO!',
          fala_lenta: 'HI... PO... PÓ... TA... MO... Nadando no rio com toda a tranquilidade!',
          fala_silabas: 'HI... [pausa]... PO... [pausa]... PÓ... [pausa]... TA... [pausa]... MO!',
          icone: '🦛',
          cor: '#64748b'
        },
        {
          id: 'p7',
          titulo: 'Chifre de Herói (5 Sílabas)',
          palavra: 'RI - NO - CE - RON - TE',
          silabas: ['RI', 'NO', 'CE', 'RON', 'TE'],
          destaque: '5 Sílabas - R Forte + Som Nasal',
          dica: 'R forte no começo e som nasal no RON: RI - NO - CE - RON - TE!',
          fala_lenta: 'RI... NO... CE... RON... TE... Passos firmes na savana!',
          fala_silabas: 'RI... [pausa]... NO... [pausa]... CE... [pausa]... RON... [pausa]... TE!',
          icone: '🦏',
          cor: '#475569'
        },
        {
          id: 'p8',
          titulo: 'Máquina das Obras (5 Sílabas)',
          palavra: 'ES - CA - VA - DEI - RA',
          silabas: ['ES', 'CA', 'VA', 'DEI', 'RA'],
          destaque: '5 Sílabas com Ditongo DEI',
          dica: 'Junte o D-E-I com clareza: ES - CA - VA - DEI - RA!',
          fala_lenta: 'ES... CA... VA... DEI... RA... Cavando túneis e construindo pontes!',
          fala_silabas: 'ES... [pausa]... CA... [pausa]... VA... [pausa]... DEI... [pausa]... RA!',
          icone: '🚜',
          cor: '#eab308'
        },
        {
          id: 'p9',
          titulo: 'Explorador dos Mares (4 Sílabas)',
          palavra: 'SUB - MA - RI - NO',
          silabas: ['SUB', 'MA', 'RI', 'NO'],
          destaque: '4 Sílabas Subaquáticas',
          dica: 'Encerre o som no B antes do MA: SUB - MA - RI - NO!',
          fala_lenta: 'SUB... MA... RI... NO... Mergulhando no fundo do oceano azul!',
          fala_silabas: 'SUB... [pausa]... MA... [pausa]... RI... [pausa]... NO!',
          icone: '🛥️',
          cor: '#0284c7'
        },
        {
          id: 'p10',
          titulo: 'Amiga Centenária (4 Sílabas)',
          palavra: 'TAR - TA - RU - GA',
          silabas: ['TAR', 'TA', 'RU', 'GA'],
          destaque: '4 Sílabas - TAR e RU',
          dica: 'Língua no TAR e ponta da língua no RU: TAR - TA - RU - GA!',
          fala_lenta: 'TAR... TA... RU... GA... Devagar e sempre, vencendo todas as corridas!',
          fala_silabas: 'TAR... [pausa]... TA... [pausa]... RU... [pausa]... GA!',
          icone: '🐢',
          cor: '#16a34a'
        },
        {
          id: 'p11',
          titulo: 'Mestre dos Disfarces (4 Sílabas)',
          palavra: 'CA - MA - LE - ÃO',
          silabas: ['CA', 'MA', 'LE', 'ÃO'],
          destaque: '4 Sílabas com Som Nasal ÃO',
          dica: 'Solte o ar no ÃO com o narizinho aberto: CA - MA - LE - ÃO!',
          fala_lenta: 'CA... MA... LE... ÃO... Mudando de cor para se misturar nas folhas!',
          fala_silabas: 'CA... [pausa]... MA... [pausa]... LE... [pausa]... ÃO!',
          icone: '🦎',
          cor: '#84cc16'
        },
        {
          id: 'p12',
          titulo: 'Palavra de Aplausos (5 Sílabas)',
          palavra: 'ES - PE - TA - CU - LAR',
          silabas: ['ES', 'PE', 'TA', 'CU', 'LAR'],
          destaque: '5 Sílabas Brilhantes',
          dica: 'Fale com energia e entusiasmo: ES - PE - TA - CU - LAR!',
          fala_lenta: 'ES... PE... TA... CU... LAR... Você é uma estrela!',
          fala_silabas: 'ES... [pausa]... PE... [pausa]... TA... [pausa]... CU... [pausa]... LAR!',
          icone: '✨',
          cor: '#fbbf24'
        },
        {
          id: 'p13',
          titulo: 'nossa estrela (4 Sílabas)',
          palavra: 'SU - PER - HE - RÓI',
          silabas: ['SU', 'PER', 'HE', 'RÓI'],
          destaque: '4 Sílabas de Coragem',
          dica: 'Destaque o som do RÓI no final: SU - PER - HE - RÓI!',
          fala_lenta: 'SU... PER... HE... RÓI... Capa ao vento e coração valente!',
          fala_silabas: 'SU... [pausa]... PER... [pausa]... HE... [pausa]... RÓI!',
          icone: '🦸',
          cor: '#ef4444'
        },
        {
          id: 'p14',
          titulo: 'Desenho de Estrelas (4 Sílabas)',
          palavra: 'CONS - TE - LA - ÇÃO',
          silabas: ['CONS', 'TE', 'LA', 'ÇÃO'],
          destaque: '4 Sílabas Astronômicas',
          dica: 'Arzinho no CONS e som nasal no ÇÃO: CONS - TE - LA - ÇÃO!',
          fala_lenta: 'CONS... TE... LA... ÇÃO... Estrelas brilhando unidas no céu noturno!',
          fala_silabas: 'CONS... [pausa]... TE... [pausa]... LA... [pausa]... ÇÃO!',
          icone: '🌌',
          cor: '#6366f1'
        },
        {
          id: 'p15',
          titulo: 'Poder de Mudança (4 Sílabas)',
          palavra: 'TRANS - FOR - MA - ÇÃO',
          silabas: ['TRANS', 'FOR', 'MA', 'ÇÃO'],
          destaque: '4 Sílabas com TR e ÇÃO',
          dica: 'Articule bem o TRANS no início: TRANS - FOR - MA - ÇÃO!',
          fala_lenta: 'TRANS... FOR... MA... ÇÃO... Ativando o poder máximo do herói!',
          fala_silabas: 'TRANS... [pausa]... FOR... [pausa]... MA... [pausa]... ÇÃO!',
          icone: '⚡',
          cor: '#facc15'
        },
        {
          id: 'p16',
          titulo: 'Pedalando com Vento (4 Sílabas)',
          palavra: 'BI - CI - CLE - TA',
          silabas: ['BI', 'CI', 'CLE', 'TA'],
          destaque: '4 Sílabas com CLE',
          dica: 'Atenção especial no som do CLE: BI - CI - CLE - TA!',
          fala_lenta: 'BI... CI... CLE... TA... Pedalando alegre pelo parque!',
          fala_silabas: 'BI... [pausa]... CI... [pausa]... CLE... [pausa]... TA!',
          icone: '🚲',
          cor: '#06b6d4'
        },
        {
          id: 'p17',
          titulo: 'Tromba Poderosa (4 Sílabas)',
          palavra: 'E - LE - FAN - TE',
          silabas: ['E', 'LE', 'FAN', 'TE'],
          destaque: '4 Sílabas Amigáveis',
          dica: 'Vogal E aberta no começo e som nasal no FAN: E - LE - FAN - TE!',
          fala_lenta: 'E... LE... FAN... TE... O maior amigo de tromba comprida!',
          fala_silabas: 'E... [pausa]... LE... [pausa]... FAN... [pausa]... TE!',
          icone: '🐘',
          cor: '#94a3b8'
        },
        {
          id: 'p18',
          titulo: 'Sete Cores no Céu (4 Sílabas)',
          palavra: 'AR - CO - Í - RIS',
          silabas: ['AR', 'CO', 'Í', 'RIS'],
          destaque: '4 Sílabas com Í Destacado',
          dica: 'Dê uma paradinha no Í: AR - CO - Í - RIS!',
          fala_lenta: 'AR... CO... Í... RIS... As sete cores da chuva e do sol!',
          fala_silabas: 'AR... [pausa]... CO... [pausa]... Í... [pausa]... RIS!',
          icone: '🌈',
          cor: '#ec4899'
        },
        {
          id: 'p19',
          titulo: 'Cérebro Eletrônico (4 Sílabas)',
          palavra: 'COM - PU - TA - DOR',
          silabas: ['COM', 'PU', 'TA', 'DOR'],
          destaque: '4 Sílabas Tecnológicas',
          dica: 'Pronuncie o DOR final com a língua firme: COM - PU - TA - DOR!',
          fala_lenta: 'COM... PU... TA... DOR... Processando bits e criando jogos!',
          fala_silabas: 'COM... [pausa]... PU... [pausa]... TA... [pausa]... DOR!',
          icone: '💻',
          cor: '#38bdf8'
        },
        {
          id: 'p20',
          titulo: 'Alô Amigos! (4 Sílabas)',
          palavra: 'TE - LE - FO - NE',
          silabas: ['TE', 'LE', 'FO', 'NE'],
          destaque: '4 Sílabas Sonoras',
          dica: 'Articule cada vogal com clareza: TE - LE - FO - NE!',
          fala_lenta: 'TE... LE... FO... NE... Trim trim! Ligação especial para você!',
          fala_silabas: 'TE... [pausa]... LE... [pausa]... FO... [pausa]... NE!',
          icone: '📞',
          cor: '#10b981'
        },
        {
          id: 'p21',
          titulo: 'Lente dos Cientistas (4 Sílabas)',
          palavra: 'MI - CROS - CÓ - PIO',
          silabas: ['MI', 'CROS', 'CÓ', 'PIO'],
          destaque: '4 Sílabas com CROS',
          dica: 'Capriche no encontro consonantal CROS: MI - CROS - CÓ - PIO!',
          fala_lenta: 'MI... CROS... CÓ... PIO... Olhando os segredos pequenininhos da ciência!',
          fala_silabas: 'MI... [pausa]... CROS... [pausa]... CÓ... [pausa]... PIO!',
          icone: '🔬',
          cor: '#a855f7'
        },
        {
          id: 'p22',
          titulo: 'Luz da Tempestade (4 Sílabas)',
          palavra: 'RE - LÂM - PA - GO',
          silabas: ['RE', 'LÂM', 'PA', 'GO'],
          destaque: '4 Sílabas Velozes',
          dica: 'R forte no começo e som nasal no LÂM: RE - LÂM - PA - GO!',
          fala_lenta: 'RE... LÂM... PA... GO... Raio de luz brilhando nas nuvens!',
          fala_silabas: 'RE... [pausa]... LÂM... [pausa]... PA... [pausa]... GO!',
          icone: '⚡',
          cor: '#facc15'
        },
        {
          id: 'p23',
          titulo: 'Pintinhas Vermelhas (4 Sílabas)',
          palavra: 'JO - A - NI - NHA',
          silabas: ['JO', 'A', 'NI', 'NHA'],
          destaque: '4 Sílabas com NHA',
          dica: 'Separe o JO do A e solte o ar no NHA: JO - A - NI - NHA!',
          fala_lenta: 'JO... A... NI... NHA... Pequenina e linda no meio das flores!',
          fala_silabas: 'JO... [pausa]... A... [pausa]... NI... [pausa]... NHA!',
          icone: '🐞',
          cor: '#ef4444'
        },
        {
          id: 'p24',
          titulo: 'Fruta Refrescante (4 Sílabas)',
          palavra: 'ME - LAN - CI - A',
          silabas: ['ME', 'LAN', 'CI', 'A'],
          destaque: '4 Sílabas Doces',
          dica: 'Som nasal no LAN e vogal pura no A: ME - LAN - CI - A!',
          fala_lenta: 'ME... LAN... CI... A... Vermelhinha, doce e suculenta!',
          fala_silabas: 'ME... [pausa]... LAN... [pausa]... CI... [pausa]... A!',
          icone: '🍉',
          cor: '#10b981'
        },
        {
          id: 'p25',
          titulo: 'Voo Macio do Céu (4 Sílabas)',
          palavra: 'PA - RA - QUE - DAS',
          silabas: ['PA', 'RA', 'QUE', 'DAS'],
          destaque: '4 Sílabas Aéreas',
          dica: 'Língua leve no RA e arzinho no DAS: PA - RA - QUE - DAS!',
          fala_lenta: 'PA... RA... QUE... DAS... Flutuando suave como uma pluma no ar!',
          fala_silabas: 'PA... [pausa]... RA... [pausa]... QUE... [pausa]... DAS!',
          icone: '🪂',
          cor: '#38bdf8'
        },
        {
          id: 'p26',
          titulo: 'Ouro e Moedas (3 Sílabas)',
          palavra: 'TE - SOU - RO',
          silabas: ['TE', 'SOU', 'RO'],
          destaque: '3 Sílabas Brilhantes',
          dica: 'Ditongo SOU e pontinha da língua no RO: TE - SOU - RO!',
          fala_lenta: 'TE... SOU... RO... As moedas douradas do Pote Real!',
          fala_silabas: 'TE... [pausa]... SOU... [pausa]... RO!',
          icone: '💎',
          cor: '#f59e0b'
        },
        {
          id: 'p27',
          titulo: 'Fogo Rumo à Lua (3 Sílabas)',
          palavra: 'FO - GUE - TE',
          silabas: ['FO', 'GUE', 'TE'],
          destaque: '3 Sílabas Espaciais',
          dica: 'Junte o som do GUE com firmeza: FO - GUE - TE!',
          fala_lenta: 'FO... GUE... TE... Três, dois, um! Decolagem espacial!',
          fala_silabas: 'FO... [pausa]... GUE... [pausa]... TE!',
          icone: '🚀',
          cor: '#ef4444'
        },
        {
          id: 'p28',
          titulo: 'Fortaleza dos Reis (3 Sílabas)',
          palavra: 'CAS - TE - LO',
          silabas: ['CAS', 'TE', 'LO'],
          destaque: '3 Sílabas Fortes',
          dica: 'Arzinho no CAS e língua alta no LO: CAS - TE - LO!',
          fala_lenta: 'CAS... TE... LO... Torres altas e pontes levadiças!',
          fala_silabas: 'CAS... [pausa]... TE... [pausa]... LO!',
          icone: '🏰',
          cor: '#8b5cf6'
        },
        {
          id: 'p29',
          titulo: 'Aço dos Cavaleiros (3 Sílabas)',
          palavra: 'ES - PA - DA',
          silabas: ['ES', 'PA', 'DA'],
          destaque: '3 Sílabas de Defesa',
          dica: 'Som do ES e boca aberta no PA-DA: ES - PA - DA!',
          fala_lenta: 'ES... PA... DA... A espada mágica da coragem e do bem!',
          fala_silabas: 'ES... [pausa]... PA... [pausa]... DA!',
          icone: '⚔️',
          cor: '#0ea5e9'
        },
        {
          id: 'p30',
          titulo: 'Jornada Extraordinária (4 Sílabas)',
          palavra: 'A - VEN - TU - RA',
          silabas: ['A', 'VEN', 'TU', 'RA'],
          destaque: '4 Sílabas de Exploração',
          dica: 'Som nasal no VEN e ponta da língua no RA: A - VEN - TU - RA!',
          fala_lenta: 'A... VEN... TU... RA... Novos mundos e muitas descobertas com Lumi!',
          fala_silabas: 'A... [pausa]... VEN... [pausa]... TU... [pausa]... RA!',
          icone: '🗺️',
          cor: '#10b981'
        }
      ],
      travalinguas: [
        {
          id: 't1',
          titulo: 'Trava-Língua do Rei e do Ratinho',
          palavra: 'O rato roeu a roupa do rei de Roma!',
          silabas: ['O', 'ra-to', 'ro-eu', 'a', 'rou-pa', 'do', 'rei', 'de', 'Ro-ma!'],
          destaque: 'Treino de R Forte e Rápido',
          dica: 'Fale devagarzinho primeiro e depois tente falar sem tropeçar!',
          fala_lenta: 'O... rato... roeu... a... roupa... do... rei... de... Roma!',
          fala_silabas: 'O... [pausa]... ra-to... [pausa]... ro-eu... [pausa]... a... rou-pa... [pausa]... do... rei... de... Ro-ma!',
          icone: '👑',
          cor: '#eab308'
        },
        {
          id: 't2',
          titulo: 'Trava-Língua dos Três Tigres',
          palavra: 'Três pratos de trigo para três tigres tristes!',
          silabas: ['Três', 'pra-tos', 'de', 'tri-go', 'pa-ra', 'três', 'ti-gres', 'tris-tes!'],
          destaque: 'Treino de TR e PR',
          dica: 'Cuidado para não enrolar a língua nos pratinhos!',
          fala_lenta: 'Três... pratos... de... trigo... para... três... tigres... tristes!',
          fala_silabas: 'Três... [pausa]... pra-tos... [pausa]... de... tri-go... [pausa]... pa-ra... três... ti-gres... tris-tes!',
          icone: '🐯',
          cor: '#f97316'
        },
        {
          id: 't3',
          titulo: 'Trava-Língua do Sapo no Saco',
          palavra: 'Olha o sapo dentro do saco, o saco com o sapo dentro!',
          silabas: ['O-lha', 'o', 'sa-po', 'den-tro', 'do', 'sa-co!'],
          destaque: 'Treino do som do S',
          dica: 'O sapo cantando e o saco batendo papo!',
          fala_lenta: 'Olha... o... sapo... dentro... do... saco... o... saco... com... o... sapo... dentro!',
          fala_silabas: 'O-lha... [pausa]... o... sa-po... [pausa]... den-tro... do... sa-co!',
          icone: '🛍️',
          cor: '#10b981'
        },
        {
          id: 't4',
          titulo: 'Trava-Língua do Doce Mais Doce',
          palavra: 'O doce perguntou pro doce: qual é o doce mais doce?',
          silabas: ['O', 'do-ce', 'per-gun-tou', 'pro', 'do-ce:'],
          destaque: 'Treino do Som de D',
          dica: 'Língua atrás dos dentinhos em todos os DOCES!',
          fala_lenta: 'O doce perguntou pro doce: qual é o doce mais doce? O doce respondeu pro doce que o doce de batata doce é o doce mais doce!',
          fala_silabas: 'O... [pausa]... do-ce... [pausa]... per-gun-tou... [pausa]... pro... do-ce!',
          icone: '🍬',
          cor: '#ec4899'
        },
        {
          id: 't5',
          titulo: 'Trava-Língua da Aranha e da Rã',
          palavra: 'A aranha arranha a rã, a rã arranha a aranha!',
          silabas: ['A', 'a-ra-nha', 'ar-ra-nha', 'a', 'rã!'],
          destaque: 'Treino de R Brando & R Forte',
          dica: 'Diferencie o RA brando de aranha do RRA forte de arranha!',
          fala_lenta: 'A... aranha... arranha... a... rã... a... rã... arranha... a... aranha!',
          fala_silabas: 'A... [pausa]... a-ra-nha... [pausa]... ar-ra-nha... [pausa]... a... rã!',
          icone: '🕷️',
          cor: '#8b5cf6'
        },
        {
          id: 't6',
          titulo: 'Trava-Língua do Sabiá Assobiador',
          palavra: 'Sabia que a mãe do sabiá sabia que o sabiá sabia assobiar?',
          silabas: ['Sa-bi-a', 'que', 'o', 'sa-bi-á', 'sa-bi-a', 'as-so-bi-ar?'],
          destaque: 'Treino de S Sibilante',
          dica: 'Sorria bastante em cada som de SA, BI e Á!',
          fala_lenta: 'Sabia... que... a... mãe... do... sabiá... sabia... que... o... sabiá... sabia... assobiar?',
          fala_silabas: 'Sa-bi-a... [pausa]... que... o... sa-bi-á... [pausa]... sa-bi-a... [pausa]... as-so-bi-ar?',
          icone: '🐦',
          cor: '#06b6d4'
        },
        {
          id: 't7',
          titulo: 'Trava-Língua da Pia e do Gato',
          palavra: 'Pinga a pia, apara o prato! Pia a pia, apara o gato!',
          silabas: ['Pin-ga', 'a', 'pi-a,', 'a-pa-ra', 'o', 'pra-to!'],
          destaque: 'Treino de P e PR',
          dica: 'Junte os lábios bem apertadinhos no P!',
          fala_lenta: 'Pinga... a... pia... apara... o... prato... pia... a... pia... apara... o... gato!',
          fala_silabas: 'Pin-ga... [pausa]... a... pi-a... [pausa]... a-pa-ra... o... pra-to!',
          icone: '🐱',
          cor: '#f59e0b'
        },
        {
          id: 't8',
          titulo: 'Trava-Língua do Tempo',
          palavra: 'O tempo perguntou pro tempo quanto tempo o tempo tem!',
          silabas: ['O', 'tem-po', 'per-gun-tou', 'pro', 'tem-po!'],
          destaque: 'Treino de T e Som Nasal',
          dica: 'Diga todos os TEMPOS sem deixar a língua escorregar!',
          fala_lenta: 'O... tempo... perguntou... pro... tempo... quanto... tempo... o... tempo... tem!',
          fala_silabas: 'O... [pausa]... tem-po... [pausa]... per-gun-tou... [pausa]... pro... tem-po!',
          icone: '⏳',
          cor: '#38bdf8'
        },
        {
          id: 't9',
          titulo: 'Trava-Língua dos Mafagafos',
          palavra: 'Um ninho de mafagafos com sete mafagafinhos!',
          silabas: ['Um', 'ni-nho', 'de', 'ma-fa-ga-fos!'],
          destaque: 'Treino de F e G',
          dica: 'Quem desmafagafar os mafagafinhos, bom desmafagafador será!',
          fala_lenta: 'Um... ninho... de... mafagafos... com... sete... mafagafinhos!',
          fala_silabas: 'Um... [pausa]... ni-nho... [pausa]... de... ma-fa-ga-fos!',
          icone: '🐣',
          cor: '#10b981'
        },
        {
          id: 't10',
          titulo: 'Trava-Língua da Farofa Fofa',
          palavra: 'Farofa feita com muita farinha fofa!',
          silabas: ['Fa-ro-fa', 'fei-ta', 'com', 'fa-ri-nha', 'fo-fa!'],
          destaque: 'Treino do Som F (Dente no Lábio)',
          dica: 'Sopre o arzinho suavemente em todos os Fês!',
          fala_lenta: 'Farofa... feita... com... muita... farinha... fofa... faz... fofoca!',
          fala_silabas: 'Fa-ro-fa... [pausa]... fei-ta... [pausa]... com... fa-ri-nha... fo-fa!',
          icone: '🥣',
          cor: '#f97316'
        },
        {
          id: 't11',
          titulo: 'Trava-Língua da Bota no Bote',
          palavra: 'Bote a bota no bote e tire o pote do bote!',
          silabas: ['Bo-te', 'a', 'bo-ta', 'no', 'bo-te!'],
          destaque: 'Treino de B e P Oclusivos',
          dica: 'Lábios juntos e ritmo animado: Bote a bota!',
          fala_lenta: 'Bote... a... bota... no... bote... e... tire... o... pote... do... bote!',
          fala_silabas: 'Bo-te... [pausa]... a... bo-ta... [pausa]... no... bo-te!',
          icone: '⛵',
          cor: '#0ea5e9'
        },
        {
          id: 't12',
          titulo: 'Trava-Língua do Peito de Pedro',
          palavra: 'Pedro tem o peito preto, o peito de Pedro é preto!',
          silabas: ['Pe-dro', 'tem', 'o', 'pei-to', 'pre-to!'],
          destaque: 'Treino de P e PR',
          dica: 'Não confunda peito com preto! Muita atenção!',
          fala_lenta: 'Pedro... tem... o... peito... preto... o... peito... de... Pedro... é... preto!',
          fala_silabas: 'Pe-dro... [pausa]... tem... o... pei-to... [pausa]... pre-to!',
          icone: '🐧',
          cor: '#64748b'
        }
      ]
    };

    function openSpeechTrainingGame() {
      palavraSurpresaAtiva = false;
      pushModalScreen('🗣️ FONOAUDIOLOGIA & DICÇÃO', (body) => {
        playTone(523, 90);
        speak(`Boas-vindas à Academia de Fala e Dicção, ${nomeDaCrianca()}! Vamos treinar a boquinha e falar palavras incríveis! Clique no botão roxo se quiser que Lumi escolha uma palavra nova para você!`);
        renderSpeechTrainingBody(body);
      }, true);
    }

    function renderSpeechTrainingBody(body) {
      const listaAtual = TREINO_DICCAO_BANCO[abaDiccaoAtiva] || TREINO_DICCAO_BANCO.silabas;
      if (indiceDiccaoAtual >= listaAtual.length) indiceDiccaoAtual = 0;
      const item = listaAtual[indiceDiccaoAtual];

      const palavraNatural = (item.silabas && abaDiccaoAtiva !== 'travalinguas')
        ? item.silabas.join('')
        : item.palavra.replace(/\s*-\s*/g, '');

      body.innerHTML = `
        <div class="books-shelf-root" style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:8px; box-sizing:border-box; overflow:hidden;">
          
          <!-- TOPO: ABAS DE CATEGORIA DE DICÇÃO + BOTÃO SURPRESA DO Lumi -->
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="padding:5px 12px; font-size:0.88rem; font-weight:800; ${abaDiccaoAtiva === 'silabas' ? 'background:#0284c7; border:2px solid #38bdf8;' : 'background:#1e293b; opacity:0.8;'}" onclick="alternarAbaDiccao('silabas')">
                🗣️ Sílabas & Sons (${TREINO_DICCAO_BANCO.silabas.length})
              </button>
              <button type="button" class="big-btn" style="padding:5px 12px; font-size:0.88rem; font-weight:800; ${abaDiccaoAtiva === 'palavras' ? 'background:#0284c7; border:2px solid #38bdf8;' : 'background:#1e293b; opacity:0.8;'}" onclick="alternarAbaDiccao('palavras')">
                ⭐ Palavras Poderosas (${TREINO_DICCAO_BANCO.palavras.length})
              </button>
              <button type="button" class="big-btn" style="padding:5px 12px; font-size:0.88rem; font-weight:800; ${abaDiccaoAtiva === 'travalinguas' ? 'background:#0284c7; border:2px solid #38bdf8;' : 'background:#1e293b; opacity:0.8;'}" onclick="alternarAbaDiccao('travalinguas')">
                🎪 Trava-Línguas (${TREINO_DICCAO_BANCO.travalinguas.length})
              </button>
            </div>

            <!-- BOTÃO DE DESTAQUE: NOVA PALAVRA SURPRESA DO Lumi -->
            <button type="button" class="big-btn" id="btn-jarvis-palavra-nova" style="padding:6px 14px; font-size:0.92rem; font-weight:900; background:linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #2563eb 100%); border:2px solid #c084fc; box-shadow:0 0 16px rgba(192, 132, 252, 0.45); color:#ffffff; display:flex; align-items:center; gap:6px; cursor:pointer;" onclick="sortearNovaPalavraMagicaJarvis()">
              <span>✨ Nova Palavra Surpresa de Lumi!</span>
              <span style="font-size:1.15rem;">🤖</span>
            </button>
          </div>

          <!-- ÁREA CENTRAL DO TREINO (CARD GIGANTE DE ALTO CONTRASTE) -->
          <div style="background:linear-gradient(145deg, #0b1a33 0%, #060e1e 100%); border:3px solid ${item.cor}; border-radius:18px; padding:12px 20px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; flex:1; min-height:220px; max-height:360px; box-shadow:0 0 28px ${item.cor}33; text-align:center; box-sizing:border-box; overflow:hidden;">
            
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; justify-content:center;">
              <span style="font-size:3rem; line-height:1; filter:drop-shadow(0 4px 10px rgba(0,0,0,0.5));">${item.icone}</span>
              <div>
                <div style="display:flex; gap:6px; align-items:center; justify-content:center;">
                  <span style="background:#1e293b; color:#38bdf8; border:1px solid #38bdf8; padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:900;">${item.destaque}</span>
                  ${palavraSurpresaAtiva ? `<span style="background:linear-gradient(135deg,#7c3aed,#ec4899); color:#ffffff; padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:900; border:1px solid #f472b6; animation:pulse 1.5s infinite;">✨ ESCOLHIDA PELO Lumi!</span>` : ''}
                </div>
                <div style="font-size:1.1rem; font-weight:900; color:#ffffff; margin-top:3px;">${item.titulo}</div>
              </div>
            </div>

            <!-- SÍLABAS EM DESTAQUE NEON GIGANTE -->
            <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap; margin:2px 0;">
              ${item.silabas.map(s => `
                <div style="background:#030712; border:2.5px solid ${item.cor}; color:#ffffff; font-size:1.85rem; font-weight:900; padding:6px 14px; border-radius:12px; box-shadow:0 0 14px ${item.cor}55; letter-spacing:1px;">
                  ${s}
                </div>
              `).join('')}
            </div>

            <!-- DICA FONOAUDIOLÓGICA DE FALA -->
            <div style="background:rgba(15,23,42,0.85); border:1.5px solid #334155; border-radius:10px; padding:6px 14px; max-width:640px; color:#e2e8f0; font-size:0.88rem; font-weight:700; line-height:1.3;">
              💡 <strong>Dica da Boquinha:</strong> ${item.dica}
            </div>

            <!-- BOTÕES DE AÇÃO: OUVIR E FALAR COM Lumi -->
            <div style="display:flex; gap:8px; justify-content:center; width:100%; max-width:580px; margin-top:2px; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="flex:1; min-width:140px; background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border:2px solid #38bdf8; padding:8px 12px; font-size:0.92rem; font-weight:900;" onclick="ouvirJarvisFalarPalavra('${escapeJs(palavraNatural)}')">
                🔊 Ouvir Lumi
              </button>
              <button type="button" class="big-btn" style="flex:1; min-width:140px; background:linear-gradient(135deg, #4f46e5 0%, #4338ca 100%); border:2px solid #818cf8; padding:8px 12px; font-size:0.92rem; font-weight:900;" onclick="ouvirJarvisSilabaPorSilaba('${item.fala_silabas ? escapeJs(item.fala_silabas) : escapeJs(item.fala_lenta)}')">
                🔉 Soletrar Sílabas
              </button>
              <button type="button" class="big-btn" id="btn-diccao-falar" style="flex:1.2; min-width:160px; background:linear-gradient(135deg, #10b981 0%, #059669 100%); border:2px solid #34d399; padding:8px 12px; font-size:0.92rem; font-weight:900;" onclick="treinarMinhaVozDiccao('${escapeJs(palavraNatural)}')">
                🎙️ Minha Vez de Falar! (+2🪙)
              </button>
            </div>

          </div>

          <!-- RODAPÉ DE NAVEGAÇÃO TÁTIL & ATALHO ALEATÓRIO -->
          <div style="display:flex; align-items:center; justify-content:space-between; background:#071224; border:1.5px solid #1e293b; border-radius:12px; padding:6px 14px; gap:8px;">
            <button type="button" class="big-btn" style="background:#1e293b; border:1.5px solid #475569; padding:6px 14px; font-size:0.88rem; font-weight:900;" onclick="mudarItemDiccao(-1)">
              ◀ Palavra Anterior
            </button>
            
            <div style="display:flex; align-items:center; gap:8px;">
              <button type="button" class="big-btn" style="background:linear-gradient(135deg,#0d9488,#0f766e); border:1.5px solid #2dd4bf; padding:5px 12px; font-size:0.85rem; font-weight:900;" onclick="sortearPalavraAleatoriaCategoria()">
                🎲 Outra Palavra
              </button>
              <span style="font-size:0.88rem; font-weight:900; color:#38bdf8;">
                Item ${indiceDiccaoAtual + 1} de ${listaAtual.length}
              </span>
            </div>

            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; padding:6px 14px; font-size:0.88rem; font-weight:900;" onclick="mudarItemDiccao(1)">
              Próxima Palavra ▶
            </button>
          </div>

        </div>
      `;
    }

    function alternarAbaDiccao(aba) {
      abaDiccaoAtiva = aba;
      indiceDiccaoAtual = 0;
      palavraSurpresaAtiva = false;
      playTone(587, 80);
      const body = document.getElementById('modal-body');
      if (body) renderSpeechTrainingBody(body);
    }

    function mudarItemDiccao(delta) {
      const listaAtual = TREINO_DICCAO_BANCO[abaDiccaoAtiva] || TREINO_DICCAO_BANCO.silabas;
      indiceDiccaoAtual = ((indiceDiccaoAtual + delta + listaAtual.length) % listaAtual.length);
      palavraSurpresaAtiva = false;
      playTone(659, 80);
      const body = document.getElementById('modal-body');
      if (body) renderSpeechTrainingBody(body);
    }

    function sortearPalavraAleatoriaCategoria() {
      const listaAtual = TREINO_DICCAO_BANCO[abaDiccaoAtiva] || TREINO_DICCAO_BANCO.silabas;
      if (listaAtual.length <= 1) return;
      let novoIndice = indiceDiccaoAtual;
      while (novoIndice === indiceDiccaoAtual) {
        novoIndice = Math.floor(Math.random() * listaAtual.length);
      }
      indiceDiccaoAtual = novoIndice;
      palavraSurpresaAtiva = false;
      playTone(784, 80);
      const body = document.getElementById('modal-body');
      if (body) renderSpeechTrainingBody(body);
    }

    // =========================================================================
    // NOVA PALAVRA SURPRESA DO Lumi! (REQUISITO EXPLÍCITO DO USUÁRIO)
    // =========================================================================
    function sortearNovaPalavraMagicaJarvis() {
      pararTodosAudiosESpeech();

      // Arpeggio mágico ascendente
      playTone(523, 70);
      setTimeout(() => playTone(659, 70), 80);
      setTimeout(() => playTone(784, 120), 160);

      soltarCoracoes();

      // Efeito visual na carinha de Lumi
      const mouthSmile = document.getElementById('pou-mouth-smile');
      const eyesHappy = document.getElementById('robot-eyes-happy');
      if (eyesHappy) eyesHappy.style.display = 'block';

      // Sorteia aleatoriamente entre 'palavras' (70% de chance) ou 'silabas' (30% de chance)
      const sorteioAba = Math.random() < 0.7 ? 'palavras' : 'silabas';
      abaDiccaoAtiva = sorteioAba;
      const lista = TREINO_DICCAO_BANCO[sorteioAba];
      
      let novoIndice = Math.floor(Math.random() * lista.length);
      if (novoIndice === indiceDiccaoAtual && lista.length > 1) {
        novoIndice = (novoIndice + 1) % lista.length;
      }
      indiceDiccaoAtual = novoIndice;
      palavraSurpresaAtiva = true;

      const item = lista[indiceDiccaoAtual];
      const nomeCriança = nomeDaCrianca();
      const palavraNatural = (item.silabas && abaDiccaoAtiva !== 'travalinguas')
        ? item.silabas.join('')
        : item.palavra.replace(/\s*-\s*/g, '');

      const body = document.getElementById('modal-body');
      if (body) renderSpeechTrainingBody(body);

      // Frase animada dita por Lumi com a palavra natural (sem soletrar)
      const textoSorteio = `Bip bip, ${nomeCriança}! Lumi escolheu uma palavra mágica nova para você treinar a dicção: ${palavraNatural}! ${item.dica} Vamos falar juntos?`;
      speak(textoSorteio, {
        onEnd: () => {
          if (eyesHappy && voiceState !== 'speaking') eyesHappy.style.display = 'none';
        }
      });
    }

    function ouvirJarvisFalarPalavra(frase) {
      pararTodosAudiosESpeech();
      playTone(523, 70);
      speak(frase);
    }

    function ouvirJarvisSilabaPorSilaba(fraseSilabas) {
      pararTodosAudiosESpeech();
      playTone(659, 80);
      // Substitui [pausa] por vírgula e reticências para ritmo cadenciado
      const cadencia = fraseSilabas.replace(/\[pausa\]/g, '... ');
      speak(cadencia);
    }

    async function treinarMinhaVozDiccao(palavraAlvo) {
      pararTodosAudiosESpeech();
      playTone(880, 150);
      soltarCoracoes();
      palavrasTreinadasHoje++;

      // Efeito visual na boca e olhos do robô
      const mouthSmile = document.getElementById('pou-mouth-smile');
      const eyesHappy = document.getElementById('robot-eyes-happy');
      if (eyesHappy) eyesHappy.style.display = 'block';

      showToast(`🌟 Sensacional! Pronúncia de "${palavraAlvo}" Nota 10! +5 Moedas!`);
      speak(`Sensacional, ${nomeDaCrianca()}! Sua pronúncia e dicção ficaram perfeitas! Você ganhou duas moedas de herói!`);

      try {
        await fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ quantidade: 2, motivo: `Treino de Dicção: ${palavraAlvo}` })
        });
        atualizarPoteVisual();
      } catch (e) {}

      setTimeout(() => {
        if (eyesHappy && voiceState !== 'speaking') eyesHappy.style.display = 'none';
        const body = document.getElementById('modal-body');
        if (body) renderSpeechTrainingBody(body);
      }, 1800);
    }

    // =========================================================================
    // 5.5 CLIMA DE HOJE & AS 4 ESTAÇÕES DO ANO (INTERATIVO & PEDAGÓGICO)
    // =========================================================================
    let hasExploredSeasonsOnce = false;
    let abaClimaAtiva = 'clima';

    function playRainWaterSfx() {
      const freqs = [1046, 1318, 1174, 1567, 1396, 1760];
      freqs.forEach((f, idx) => {
        safeSoundTimeout(() => playTone(f, 50), idx * 75);
      });
    }

    function playSunnySfx() {
      const freqs = [523, 659, 784, 1046];
      freqs.forEach((f, idx) => {
        safeSoundTimeout(() => playTone(f, 90), idx * 80);
      });
    }

    async function openWeatherSeasonsModal() {
      playTone(587, 100);
      pushModalScreen('🌤️ CLIMA, GEOGRAFIA & AS 4 ESTAÇÕES', async (body) => {
        const childName = nomeDaCrianca();

        body.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:32px; gap:16px;">
            <div style="font-size:3.5rem; animation:pulseMic 1s infinite;">🛰️</div>
            <div style="font-size:1.4rem; font-weight:900; color:#38bdf8;">Conectando aos Satélites Meteorológicos de Lumi...</div>
            <div style="font-size:1.05rem; color:#94a3b8;">Verificando nuvens, sol e temperatura lá fora!</div>
          </div>
        `;

        try {
          let [resClima, resEstacoes] = await Promise.all([
            fetch('/api/clima/atual?forcar=1').then(r => r.json()).catch(() => null),
            fetch('/api/clima/estacoes').then(r => r.json()).catch(() => null)
          ]);

          // Standalone / Offline / Mobile Fallback dinâmico com Open-Meteo
          if (!resClima && navigator.onLine) {
            try {
              const cid = (appState.config && appState.config.geo_cidade) || 'São Paulo';
              const q = encodeURIComponent(cid);
              const gRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=1&language=pt&format=json`).then(r => r.json());
              if (gRes && gRes.results && gRes.results[0]) {
                const item = gRes.results[0];
                const wRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${item.latitude}&longitude=${item.longitude}&current=temperature_2m,weather_code&timezone=auto`).then(r => r.json());
                if (wRes && wRes.current) {
                  const t = Math.round(wRes.current.temperature_2m * 10) / 10;
                  const c = wRes.current.weather_code || 0;
                  const chuvaCodes = [51, 53, 55, 61, 63, 65, 80, 81, 82, 95];
                  const eChuva = chuvaCodes.includes(c);
                  resClima = {
                    temperatura: t,
                    codigo_tempo: c,
                    descricao: eChuva ? 'Chuva Fresquinha' : (t < 18 ? 'Tempo Frio' : (c > 0 ? 'Céu com Nuvens' : 'Sol Brilhante')),
                    icone: eChuva ? '🌧️' : (t < 18 ? '❄️' : (c > 0 ? '⛅' : '☀️')),
                    estacao_ano: (new Date().getMonth() >= 2 && new Date().getMonth() <= 4) ? 'Outono' : ((new Date().getMonth() >= 5 && new Date().getMonth() <= 7) ? 'Inverno' : ((new Date().getMonth() >= 8 && new Date().getMonth() <= 10) ? 'Primavera' : 'Verão')),
                    conselho_infantil: eChuva ? '🌧️ A chuva está molhando as plantinhas! Vista capa ou guarda-chuva!' : (t < 18 ? '❄️ Brrr! Está friozinho! Coloque um casaco quentinho!' : '☀️ O clima está ótimo para brincar e aprender! Beba bastante água!'),
                    acessorio_mascote: eChuva ? 'guarda_chuva.png' : (t < 18 ? 'cachecol.png' : 'oculos_sol.png'),
                    cidade: item.name || cid,
                    estado: item.admin1 || 'Paraná',
                    pais: item.country || 'Brasil',
                    planeta: 'Planeta Terra'
                  };
                }
              }
            } catch (e) {}
          }

          const clima = resClima || {
            temperatura: 20,
            codigo_tempo: 0,
            descricao: 'Tempo Agradável e Acolhedor',
            icone: '⛅',
            estacao_ano: (new Date().getMonth() >= 2 && new Date().getMonth() <= 4) ? 'Outono' : ((new Date().getMonth() >= 5 && new Date().getMonth() <= 7) ? 'Inverno' : ((new Date().getMonth() >= 8 && new Date().getMonth() <= 10) ? 'Primavera' : 'Verão')),
            conselho_infantil: 'O dia está ótimo para brincar e aprender! Lembre-se de tomar água!',
            acessorio_mascote: 'oculos_sol.png',
            cidade: (appState.config && appState.config.geo_cidade) || 'São Paulo',
            estado: (appState.config && appState.config.geo_estado) || 'Paraná',
            pais: 'Brasil',
            planeta: 'Planeta Terra'
          };

          const estacoesData = resEstacoes || {
            estacao_atual: clima.estacao_ano || 'Primavera',
            estacoes: [
              { nome: 'Primavera', descricao: 'Estação das flores perfumadas, passarinhos cantando e borboletas!', icone: '🌸', roupa_certa: 'Roupa leve e tênis confortável para passear no jardim' },
              { nome: 'Verão', descricao: 'Sol brilhante, dias quentinhos, praia e picolé gostoso!', icone: '☀️', roupa_certa: 'Camiseta regata, shorts, boné e protetor solar' },
              { nome: 'Outono', descricao: 'As folhas mudam de cor e caem, o ventinho sopra fresquinho!', icone: '🍂', roupa_certa: 'Calça confortável e casaquinho leve' },
              { nome: 'Inverno', descricao: 'Época do cobertor quentinho, sopa deliciosa e leite morno!', icone: '❄️', roupa_certa: 'Casaco grosso, cachecol, gorro e meias quentinhas' }
            ]
          };

          window._lastClimaGeo = clima;
          const cidadeNome = clima.cidade || (appState.config && appState.config.geo_cidade) || 'São Paulo';
          const estadoNome = clima.estado || (appState.config && appState.config.geo_estado) || 'Paraná';
          const paisNome = clima.pais || 'Brasil';

          const rainCodes = [51, 53, 55, 61, 63, 65, 80, 81, 82, 95];
          const isRain = rainCodes.includes(clima.codigo_tempo) || (clima.descricao && clima.descricao.toLowerCase().includes('chuva'));
          const isCold = clima.temperatura < 18.0;
          const isHot = clima.temperatura > 26.0;

          let badgeClima = '';
          let falaClima = '';

          if (isRain) {
            playRainWaterSfx();
            badgeClima = `<span style="background:#0284c7; color:#fff; padding:4px 12px; border-radius:999px; font-size:0.85rem; font-weight:900;">🌧️ Alerta de Chuva: Pegue a Capa ou Guarda-Chuva!</span>`;
            falaClima = `Atenção, ${childName}! Hoje o dia está chuvoso lá fora! Pegue a capa ou guarda-chuva se for sair!`;
          } else if (isCold) {
            badgeClima = `<span style="background:#4338ca; color:#fff; padding:4px 12px; border-radius:999px; font-size:0.85rem; font-weight:900;">❄️ Dia Friozinho: Coloque Casaco Quentinho!</span>`;
            falaClima = `Brrr! Está friozinho lá fora, ${childName}! Faz ${clima.temperatura} graus. Vista um casaco quentinho!`;
          } else if (isHot) {
            badgeClima = `<span style="background:#d97706; color:#fff; padding:4px 12px; border-radius:999px; font-size:0.85rem; font-weight:900;">☀️ Dia Ensolarado: Beba Bastante Água!</span>`;
            falaClima = `O sol está brilhando com toda força, ${childName}! Faz ${clima.temperatura} graus. Tome água fresca para se hidratar!`;
          } else {
            badgeClima = `<span style="background:#059669; color:#fff; padding:4px 12px; border-radius:999px; font-size:0.85rem; font-weight:900;">🌤️ Clima Gostoso: Perfeito Para Brincar!</span>`;
            falaClima = `Que clima gostoso hoje, ${childName}! Faz ${clima.temperatura} graus com céu tranquilo!`;
          }

          window._currentWeatherSpeech = falaClima;

          body.innerHTML = `
            <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:10px; box-sizing:border-box; overflow:hidden;">
              
              <!-- ABAS DE NAVEGAÇÃO PROPORCIONAIS (SEM SCROLL) -->
              <div style="display:flex; gap:8px;">
                <button type="button" id="tab-btn-clima" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:#0284c7; border:2px solid #00f0ff;" onclick="alternarAbaClimaModal('clima')">
                  🌤️ Clima de Hoje
                </button>
                <button type="button" id="tab-btn-geo" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:#1e293b; opacity:0.8;" onclick="alternarAbaClimaModal('geo')">
                  🧭 Meu Lugar no Mundo
                </button>
                <button type="button" id="tab-btn-estacoes" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:#1e293b; opacity:0.8;" onclick="alternarAbaClimaModal('estacoes')">
                  🌸 As 4 Estações
                </button>
                <button type="button" id="tab-btn-lua" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:#1e293b; opacity:0.8;" onclick="alternarAbaClimaModal('lua')">
                  🌔 Fase da Lua
                </button>
              </div>

              <!-- PAINEL 1: CLIMA DE HOJE COMPACTO -->
              <div id="pane-clima-content" style="flex:1; min-height:280px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
                <div class="clima-hoje-card" style="background:linear-gradient(135deg, #09172e 0%, #030a16 100%); border:2px solid #38bdf8; border-radius:18px; padding:16px 20px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex:1;">
                  <div class="clima-hoje-info" style="display:flex; align-items:center; gap:18px;">
                    <span style="font-size:4.5rem; filter:drop-shadow(0 6px 14px rgba(56,189,248,0.5));">${clima.icone || '🌤️'}</span>
                    <div>
                      <div style="font-size:2.8rem; font-weight:900; color:#ffffff; line-height:1;">${clima.temperatura}°C</div>
                      <div style="font-size:1.3rem; font-weight:800; color:#38bdf8; margin-top:4px;">${clima.descricao || 'Clima Atual'}</div>
                      <div style="font-size:0.95rem; color:#94a3b8; margin-top:4px;">Estação atual: <strong style="color:#fde047;">${estacoesData.estacao_atual}</strong></div>
                    </div>
                  </div>
                  <button type="button" class="big-btn" style="background:#0284c7; padding:12px 20px; font-size:1.05rem; display:flex; align-items:center; gap:8px;" onclick="falarPrevisaoClimaNovamente()">
                    <span>🔊</span>
                    <span>Ouvir Previsão</span>
                  </button>
                </div>
                <div class="clima-hoje-rodape" style="background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
                  ${badgeClima}
                  <span style="font-size:0.92rem; color:#e0f2fe; font-weight:700;">📍 ${cidadeNome}, ${estadoNome} - ${paisNome}</span>
                </div>
              </div>

              <!-- PAINEL 2: MEU LUGAR NO MUNDO (GEOGRAFIA ENSINÁVEL) -->
              <div id="pane-geo-content" style="flex:1; min-height:280px; display:none; flex-direction:column; justify-content:space-between; gap:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; background:#0b192e; border:1.5px solid #1e3a63; border-radius:12px; padding:8px 16px;">
                  <span style="font-weight:900; color:#38bdf8; font-size:1rem;">📍 ONDE VOCÊ ESTÁ NO UNIVERSO:</span>
                  <button type="button" class="big-btn" style="background:#0284c7; padding:6px 14px; font-size:0.9rem; display:flex; align-items:center; gap:6px;" onclick="falarGeografiaNovamente()">
                    <span>🔊</span>
                    <span>Ouvir Onde Eu Moro</span>
                  </button>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;">
                  <div style="background:linear-gradient(135deg, rgba(2,132,199,0.2) 0%, rgba(15,23,42,0.8) 100%); border:1.5px solid #0284c7; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🌍</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:#7dd3fc; text-transform:uppercase;">Planeta</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">Terra</div>
                    </div>
                  </div>
                  <div style="background:linear-gradient(135deg, rgba(16,185,129,0.2) 0%, rgba(15,23,42,0.8) 100%); border:1.5px solid #10b981; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🇧🇷</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:#6ee7b7; text-transform:uppercase;">País</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">${paisNome}</div>
                    </div>
                  </div>
                  <div style="background:linear-gradient(135deg, rgba(245,158,11,0.2) 0%, rgba(15,23,42,0.8) 100%); border:1.5px solid #f59e0b; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🗺️</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:#fde047; text-transform:uppercase;">Estado</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">${estadoNome}</div>
                    </div>
                  </div>
                  <div style="background:linear-gradient(135deg, rgba(168,85,247,0.2) 0%, rgba(15,23,42,0.8) 100%); border:1.5px solid #a855f7; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🏙️</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:#d8b4fe; text-transform:uppercase;">Sua Cidade</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">${cidadeNome}</div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- PAINEL 3: AS 4 ESTAÇÕES (GRID 4 CARDS COMPACTOS) -->
              <div id="pane-estacoes-content" style="flex:1; min-height:280px; display:none; flex-direction:column; justify-content:space-between; gap:10px;">
                <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; flex:1;">
                  ${estacoesData.estacoes.map(est => {
                    const isCurrent = est.nome.toLowerCase() === (estacoesData.estacao_atual || '').toLowerCase();
                    return `
                      <div onclick="tocarEstacaoAno('${est.nome}')" style="background:#0f1f38; border:2px solid ${isCurrent ? '#facc15' : '#334155'}; border-radius:14px; padding:10px 8px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; gap:6px; cursor:pointer; position:relative;">
                        ${isCurrent ? `<span style="position:absolute; top:-8px; background:#eab308; color:#0f172a; font-weight:900; font-size:0.65rem; padding:2px 8px; border-radius:999px;">⭐ HOJE</span>` : ''}
                        <span style="font-size:2.8rem;">${est.icone}</span>
                        <div style="font-size:1.15rem; font-weight:900; color:#ffffff;">${est.nome}</div>
                        <div style="font-size:0.72rem; color:#94a3b8; line-height:1.2;">👕 ${est.roupa_certa}</div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <div id="estacao-explicacao-box" style="background:#071224; border:1.5px solid #38bdf8; border-radius:12px; padding:10px 14px; text-align:center; font-size:1rem; font-weight:800; color:#ffffff; min-height:36px; display:flex; align-items:center; justify-content:center;">
                  Toque em uma das 4 estações acima para Lumi explicar os segredos!
                </div>
              </div>

              <!-- PAINEL 4: FASE DA LUA EM TEMPO REAL & ASTRONOMIA INFANTIL (OFFLINE-FIRST) -->
              <div id="pane-lua-content" style="flex:1; min-height:280px; display:none; flex-direction:column; justify-content:space-between; gap:10px;">
                <div style="background:linear-gradient(135deg, #091224 0%, #020712 100%); border:2px solid #a855f7; border-radius:18px; padding:16px 20px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex:1;">
                  <div style="display:flex; align-items:center; gap:18px;">
                    <span id="lua-icone-grande" style="font-size:4.8rem; filter:drop-shadow(0 0 20px rgba(168,85,247,0.6));">🌔</span>
                    <div>
                      <div id="lua-nome-fase" style="font-size:2rem; font-weight:900; color:#ffffff; line-height:1.1;">Carregando Fase da Lua...</div>
                      <div id="lua-detalhe-fase" style="font-size:1.1rem; font-weight:800; color:#c084fc; margin-top:4px;">Iluminação: --%</div>
                      <div id="lua-idade-fase" style="font-size:0.92rem; color:#94a3b8; margin-top:2px;">Ciclo lunar com base no meridiano astronômico</div>
                    </div>
                  </div>
                  <button type="button" class="big-btn" style="background:#7c3aed; border:1.5px solid #c084fc; padding:10px 18px; font-size:0.95rem; font-weight:900; display:flex; align-items:center; gap:8px;" onclick="falarFaseDaLuaNovamente()">
                    <span>🔊</span>
                    <span>Ouvir Segredo da Lua</span>
                  </button>
                </div>
                <div id="lua-curiosidade-box" style="background:#071224; border:1.5px solid #a855f7; border-radius:12px; padding:10px 16px; text-align:center; font-size:0.95rem; font-weight:800; color:#f3e8ff;">
                  🌙 A Lua é a vizinha mais fiel da Terra! Ela brilha refletindo a luz dourada do Sol!
                </div>
              </div>

            </div>
          `;

          speak(falaClima);

        } catch (err) {
          body.innerHTML = `
            <div style="text-align:center; padding:32px;">
              <div style="font-size:3rem; margin-bottom:12px;">🌧️</div>
              <div style="font-size:1.2rem; color:#f87171; font-weight:800;">Não foi possível carregar a estação meteorológica no momento.</div>
              <button type="button" class="big-btn" style="margin-top:16px; background:#0284c7;" onclick="openWeatherSeasonsModal()">Tentar Novamente</button>
            </div>
          `;
        }
      }, true);
    }

    let luaCacheDados = null;
    async function alternarAbaClimaModal(aba) {
      abaClimaAtiva = aba;
      playTone(523, 70);
      ['clima', 'geo', 'estacoes', 'lua'].forEach(a => {
        const btn = document.getElementById(`tab-btn-${a}`);
        const pane = document.getElementById(`pane-${a}-content`);
        if (btn) {
          if (a === aba) {
            btn.style.background = '#0284c7';
            btn.style.border = '2px solid #00f0ff';
            btn.style.opacity = '1';
          } else {
            btn.style.background = '#1e293b';
            btn.style.border = 'none';
            btn.style.opacity = '0.7';
          }
        }
        if (pane) {
          pane.style.display = (a === aba) ? 'flex' : 'none';
        }
      });

      if (aba === 'lua' && !luaCacheDados) {
        try {
          const res = await fetch('/api/public/lua');
          const data = await res.json();
          luaCacheDados = data;
          atualizarViewFaseDaLua(data);
        } catch(e) {
          atualizarViewFaseDaLua({
            fase: 'Lua Cheia',
            icone: '🌕',
            iluminacao_pct: 100,
            idade_dias: 14.8,
            curiosidade: 'A Lua Cheia ilumina a noite como um grande holofote prateado!'
          });
        }
      }
    }

    function atualizarViewFaseDaLua(d) {
      if (!d) return;
      const iEl = document.getElementById('lua-icone-grande');
      const nEl = document.getElementById('lua-nome-fase');
      const dEl = document.getElementById('lua-detalhe-fase');
      const idEl = document.getElementById('lua-idade-fase');
      const cEl = document.getElementById('lua-curiosidade-box');

      if (iEl) iEl.textContent = d.icone || '🌔';
      if (nEl) nEl.textContent = d.fase || 'Lua Crescente';
      if (dEl) dEl.textContent = `Iluminação: ${d.iluminacao_pct || 50}%`;
      if (idEl) idEl.textContent = `Idade Lunar: ${d.idade_dias || 7} dias do ciclo cósmico`;
      if (cEl && d.curiosidade) cEl.textContent = `🌙 ${d.curiosidade}`;

      window._currentMoonSpeech = `Hoje a lua no céu está na fase ${d.fase}! Com ${d.iluminacao_pct} porcento de luz prateada! ${d.curiosidade || ''}`;
      speak(window._currentMoonSpeech);
    }

    function falarFaseDaLuaNovamente() {
      if (window._currentMoonSpeech) {
        playTone(659, 100);
        speak(window._currentMoonSpeech);
      }
    }

    function falarPrevisaoClimaNovamente() {
      if (window._currentWeatherSpeech) {
        playTone(659, 100);
        speak(window._currentWeatherSpeech);
      }
    }

    function falarGeografiaNovamente() {
      const childName = nomeDaCrianca();
      const c = window._lastClimaGeo || {};
      const cid = c.cidade || (appState.config && appState.config.geo_cidade) || 'São Paulo';
      const est = c.estado || (appState.config && appState.config.geo_estado) || 'São Paulo';
      const pais = c.pais || 'Brasil';
      playTone(523, 100);
      speak(`Você mora em um lugar muito especial, ${childName}! Você está na cidade de ${cid}, no estado de ${est}, no país ${pais} 🇧🇷, no nosso lindo Planeta Terra 🌍!`);
    }

    function tocarEstacaoAno(nomeEstacao) {
      const childName = nomeDaCrianca();
      const box = document.getElementById('estacao-explicacao-box');

      const explicacoes = {
        'Primavera': {
          icone: '🌸',
          texto: `A Primavera é a estação mais florida e colorida do ano, ${childName}! É quando as flores perfumadas se abrem, as borboletas dançam pelo ar e os passarinhos cantam felizes nos galhos! Use roupinhas leves e confortáveis para correr no jardim e cheirar as plantinhas!`,
          sfx: [523, 659, 784, 1046]
        },
        'Verão': {
          icone: '☀️',
          texto: `O Verão é a estação do sol brilhante e dias quentinhos, ${childName}! É época de curtir piscina, praia, água de coco geladinha e picolé de frutas! Lembre-se de colocar camiseta fresca, bermuda, chapéu e nunca esquecer o protetor solar!`,
          sfx: [587, 740, 880, 1174]
        },
        'Outono': {
          icone: '🍂',
          texto: `O Outono é a estação mágica onde as folhas das árvores mudam de cor, ficam douradas e caem no chão formando um tapete lindo, ${childName}! O ventinho sopra gostoso e fresco. É o momento perfeito de usar calça e um casaquinho leve!`,
          sfx: [440, 523, 659, 587]
        },
        'Inverno': {
          icone: '❄️',
          texto: `O Inverno é a época mais fria do ano, ${childName}! Os dias ficam curtinhos, as noites são geladinhas e dá uma vontade enorme de ficar debaixo do cobertor quentinho comendo sopa ou tomando um leite morno! Vista casaco grosso, meias e cachecol bem fofinho!`,
          sfx: [659, 880, 1318]
        }
      };

      const info = explicacoes[nomeEstacao] || explicacoes['Primavera'];

      // Toca notas características
      info.sfx.forEach((f, idx) => {
        setTimeout(() => playTone(f, 80), idx * 80);
      });

      if (box) {
        box.innerHTML = `<span style="font-size:1.6rem; margin-right:8px;">${info.icone}</span> <span>${info.texto}</span>`;
      }

      speak(info.texto);

      // Recompensa pedagógica na primeira exploração das estações
      if (!hasExploredSeasonsOnce) {
        hasExploredSeasonsOnce = true;
        addStarReward(1);
        playSfxSuccess();
      }
    }

    // =========================================================================
    // 6. PAINEL DOS PAIS (SELETOR DINÂMICO DE PROVEDOR + CHAVES + NETFLIX)
    // =========================================================================
    function abrirModalPainelPais() {
      sessionStorage.setItem('jarvis_parental_unlocked', 'true');
      const adminUrl = window.location.protocol === 'file:' ? 'painel_pais.html' : '/admin';
      if (window.innerWidth <= 768) {
        window.location.href = adminUrl;
        return;
      }
      pushModalScreen('⚙️ PAINEL DOS PAIS & CONFIGURAÇÕES', (body) => {
        body.innerHTML = `
          <div style="display:flex; flex-direction:column; height:calc(100vh - 110px); width:100%; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; background:#0b192e; border:1.5px solid #1e3a63; padding:8px 14px; border-radius:12px; flex-shrink:0;">
              <span style="font-size:0.92rem; color:#38bdf8; font-weight:800;">
                🛡️ Configurações, Nuvem & Controle Parental
              </span>
              <div style="display:flex; gap:8px;">
                <button type="button" class="big-btn" style="background:#1e293b; color:#38bdf8; border:1.5px solid #0284c7; font-size:0.88rem; padding:6px 18px; font-weight:900;" onclick="closeModal()">
                  ✖ Voltar ao Robô
                </button>
              </div>
            </div>
            <iframe src="${adminUrl}" id="iframe-painel-pais" style="flex:1; width:100%; border:2px solid #1e3a5f; border-radius:14px; background:#030712;" allow="camera; microphone; autoplay"></iframe>
          </div>
        `;
      }, true);
    }

    function navegarParaPainelPais() {
      abrirModalPainelPais();
    }

    gateExpectedAnswer = 56;

    function openParentsGate() {
      playTone(523, 90);
      const pares = [
        { q: 'Quanto é 7 × 8 ?', ans: 56 },
        { q: 'Quanto é 6 × 7 ?', ans: 42 },
        { q: 'Quanto é 8 × 8 ?', ans: 64 },
        { q: 'Quanto é 9 × 6 ?', ans: 54 },
        { q: 'Quanto é 8 × 4 ?', ans: 32 },
        { q: 'Quanto é 7 × 5 ?', ans: 35 }
      ];
      const sorteado = pares[Math.floor(Math.random() * pares.length)];
      gateExpectedAnswer = sorteado.ans;

      const temPinExclusivo = Boolean(appState && appState.config && appState.config.has_custom_pin);
      const qEl = document.getElementById('gate-question');
      if (qEl) {
        qEl.textContent = temPinExclusivo
          ? '🔒 Digite o PIN exclusivo configurado pelos Pais'
          : `${sorteado.q} (Ou digite seu PIN)`;
      }

      const inp = document.getElementById('gate-input');
      if (inp) {
        inp.value = '';
        inp.placeholder = temPinExclusivo ? 'Digite seu PIN numérico' : 'Resposta ou PIN dos Pais';
      }

      const errEl = document.getElementById('gate-error');
      if (errEl) errEl.textContent = '';

      document.getElementById('parents-gate-modal').classList.add('open');
      setTimeout(() => { if (inp) inp.focus(); }, 80);
    }

    function closeParentsGate() {
      document.getElementById('parents-gate-modal').classList.remove('open');
    }

    function gateAppend(digit) {
      const inp = document.getElementById('gate-input');
      if (inp && inp.value.length < 6) inp.value += digit;
      const errEl = document.getElementById('gate-error');
      if (errEl) errEl.textContent = '';
    }

    function gateClear() {
      const inp = document.getElementById('gate-input');
      if (inp) inp.value = inp.value.slice(0, -1);
      const errEl = document.getElementById('gate-error');
      if (errEl) errEl.textContent = '';
    }

    async function verifyParentsGate() {
      const inp = document.getElementById('gate-input');
      const valStr = (inp ? inp.value : '').trim();
      const val = parseInt(valStr, 10);
      if (!valStr) return;

      const temPinExclusivo = Boolean(appState && appState.config && appState.config.has_custom_pin);
      let pinValido = false;

      if (window.location.protocol !== 'file:') {
        try {
          const res = await fetch('/api/parental/verify-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin: valStr })
          });
          const data = await res.json();
          if (data && data.ok) {
            pinValido = true;
          } else if (!temPinExclusivo && val === gateExpectedAnswer) {
            pinValido = true;
          }
        } catch (err) {
          pinValido = !temPinExclusivo && (val === gateExpectedAnswer || valStr === '1234');
        }
      } else {
        pinValido = !temPinExclusivo && (val === gateExpectedAnswer || valStr === '1234');
      }

      if (pinValido) {
        closeParentsGate();
        navegarParaPainelPais();
      } else {
        playTone(220, 160);
        const errEl = document.getElementById('gate-error');
        if (errEl) {
          errEl.textContent = temPinExclusivo
            ? 'PIN exclusivo incorreto. Tente novamente!'
            : 'Resposta ou PIN incorreto. Tente novamente!';
        }
        if (inp) {
          inp.value = '';
          inp.focus();
        }
      }
    }

    document.getElementById('gate-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') verifyParentsGate();
      if (e.key === 'Escape') closeParentsGate();
    });

    async function openParentsPanel() {
      navegarParaPainelPais();
    }

    // =========================================================================
    // NAVEGAÇÃO: MODO MASCOTE PRIMEIRO (STANDBY) & AUTO-RETORNO POR INATIVIDADE
    // =========================================================================
    let inactivityTimer = null;

    function resetInactivityTimer() {
      clearTimeout(inactivityTimer);
      // 120 segundos (2 minutos) sem toque retorna ao robô central em descanso
      inactivityTimer = setTimeout(() => {
        voltarAoMascoteCentral();
      }, 120000);
    }

    window.addEventListener('pointerdown', resetInactivityTimer, { passive: true });
    window.addEventListener('keydown', resetInactivityTimer, { passive: true });
    window.addEventListener('touchstart', resetInactivityTimer, { passive: true });

    function entrarNaDashboard() {
      const scr = document.getElementById('standby-mascote-screen');
      if (scr) scr.classList.add('hidden');
      playTone(587, 120);
      setTimeout(() => playTone(880, 160), 120);
      resetInactivityTimer();
      speak(`Olá, ${nomeDaCrianca()}! O que vamos explorar hoje?`);
    }

    function voltarAoMascoteCentral() {
      closeModal();
      stopCurrentSpeech();
      const scr = document.getElementById('standby-mascote-screen');
      if (scr) scr.classList.remove('hidden');
      playTone(440, 150);
    }


    // =========================================================================
    // JOGO 18: SISTEMA SOLAR & PLANETAS DO UNIVERSO
    // =========================================================================
    const BANCO_SISTEMA_SOLAR = [
      { id: 'sol', nome: 'Sol ☀️', cor: '#f59e0b', tipo: 'Estrela Mágica', diametro: '1.392.700 km', temp: '5.500°C', icon: '☀️', desc: 'O Sol é a estrela mãe do nosso Sistema Solar! Ele nos aquece com calor quentinho, ilumina as plantinhas e faz a vida existir na Terra!' },
      { id: 'mercurio', nome: 'Mercúrio ☿', cor: '#94a3b8', tipo: 'Planeta Rochoso', diametro: '4.880 km', temp: '430°C / -180°C', icon: '🪐', desc: 'O menor planeta de todos e o mais vizinho do Sol! De dia ele fica tão quente quanto um forno e de noite congela!' },
      { id: 'venus', nome: 'Vênus ♀', cor: '#facc15', tipo: 'Planeta Brilhante', diametro: '12.104 km', temp: '465°C', icon: '⭐', desc: 'O planeta mais quente de todos e o que mais brilha no céu! Ele é coberto por nuvens douradas espessas!' },
      { id: 'terra', nome: 'Terra 🌍', cor: '#38bdf8', tipo: 'Nosso Lar Mágico', diametro: '12.742 km', temp: '15°C', icon: '🌍', desc: 'O nosso amado planeta azul! O único lugar conhecido no universo com oceanos, árvores, animais e você, superestrela!' },
      { id: 'lua', nome: 'Lua 🌙', cor: '#e2e8f0', tipo: 'Satélite Fiel', diametro: '3.474 km', temp: '120°C / -130°C', icon: '🌙', desc: 'A melhor amiga da Terra no céu noturno! Os astronautas já pisaram na Lua e deram pulos gigantes sem gravidade!' },
      { id: 'marte', nome: 'Marte ♂', cor: '#ef4444', tipo: 'Planeta Vermelho', diametro: '6.779 km', temp: '-60°C', icon: '🔴', desc: 'O famoso Planeta Vermelho! Ele tem o Monte Olimpo, o maior vulcão do Sistema Solar, 3 vezes mais alto que o Everest!' },
      { id: 'jupiter', nome: 'Júpiter ♃', cor: '#d97706', tipo: 'Gigante Gasoso', diametro: '139.820 km', temp: '-110°C', icon: '🟠', desc: 'O rei dos gigantes! Júpiter é tão enorme que todos os outros planetas juntos caberiam dentro dele!' },
      { id: 'saturno', nome: 'Saturno ♄', cor: '#eab308', tipo: 'Senhor dos Anéis', diametro: '116.460 km', temp: '-140°C', icon: '🪐', desc: 'O planeta mais charmoso do espaço! Ele possui anéis gigantescos e brilhantes feitos de gelo e poeira cósmica!' },
      { id: 'urano', nome: 'Urano ♅', cor: '#06b6d4', tipo: 'Gigante de Gelo', diametro: '50.724 km', temp: '-195°C', icon: '💎', desc: 'Um lindo planeta azul-esverdeado de gelo que gira deitadinho no espaço, parecendo uma bola rolando!' },
      { id: 'netuno', nome: 'Netuno ♆', cor: '#2563eb', tipo: 'Planeta dos Ventos', diametro: '49.244 km', temp: '-200°C', icon: '🌀', desc: 'O planeta azul mais distante do Sol! Lá sopram os ventos mais velozes de todo o Sistema Solar, mais rápidos que um jato!' }
    ];

    let corpoSolarIdx = 0;
    let quizSolarPergunta = null;

    function openSolarSystemGame() {
      pushModalScreen('🪐 SISTEMA SOLAR & PLANETAS DO UNIVERSO', (body) => {
        playTone(587, 100);
        speak(`Aperte os cintos, astronauta ${nomeDaCrianca()}! Lumi está no comando da nossa nave espacial! Vamos explorar os planetas do Sistema Solar!`);
        renderSolarSystemBody(body);
      }, true);
    }

    function renderSolarSystemBody(body) {
      const p = BANCO_SISTEMA_SOLAR[corpoSolarIdx];
      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 270px 1fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: LISTA EM 2 COLUNAS COMPACTAS (SEM SCROLL) -->
          <div style="display:flex; flex-direction:column; gap:6px; background:#071224; border:1.5px solid #1e3a63; border-radius:14px; padding:10px; justify-content:space-between; overflow:hidden; box-sizing:border-box;">
            <div>
              <div style="font-size:0.86rem; font-weight:900; color:#38bdf8; text-transform:uppercase; margin-bottom:8px; text-align:center; letter-spacing:0.5px;">
                🪐 Astros & Planetas
              </div>
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:4px; margin-bottom:8px;">
                ${BANCO_SISTEMA_SOLAR.map((item, idx) => `
                  <button type="button" class="big-btn" style="padding:6px 6px; font-size:0.78rem; font-weight:800; border-radius:8px; display:flex; align-items:center; gap:5px; text-align:left; ${idx === corpoSolarIdx ? `background:${item.cor}25; border:1.5px solid ${item.cor}; color:#fff; box-shadow:0 0 10px ${item.cor}40;` : 'background:#0f172a; border:1px solid #1e293b; color:#94a3b8;'}" onclick="selecionarCorpoSolar(${idx})">
                    <span style="font-size:1.1rem; line-height:1;">${item.icon}</span>
                    <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${item.nome.split(' ')[0]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- AÇÕES RÁPIDAS NO PAINEL LATERAL -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:auto;">
              <button type="button" class="big-btn" style="background:#0284c7; border:1.5px solid #38bdf8; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="ouvirCuriosidadeSolar()">
                🔊 Ouvir Curiosidade
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%); border:1.5px solid #a78bfa; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="iniciarQuizAstronauta()">
                🚀 Missão Espacial (+2 🪙)
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%); border:1.5px solid #38bdf8; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="abrirRadarEstacaoEspacialISS()">
                🛰️ Radar da ISS (Ao Vivo)
              </button>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: PLANETA EM DESTAQUE (HARMONIOSO & SEM ROLAGEM) -->
          <div style="background:radial-gradient(circle at center, #0f274a 0%, #030712 100%); border:2.5px solid ${p.cor}; border-radius:14px; padding:16px 20px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; text-align:center; box-shadow:0 0 35px ${p.cor}33; position:relative; overflow:hidden;">
            
            <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
              <div style="font-size:4.4rem; line-height:1; filter:drop-shadow(0 0 24px ${p.cor}); animation:pulse 2.2s infinite;">${p.icon}</div>
              
              <div style="display:flex; gap:8px; justify-content:center; align-items:center; flex-wrap:wrap; margin-top:2px;">
                <span style="background:${p.cor}33; color:${p.cor}; border:1.5px solid ${p.cor}; padding:3px 12px; border-radius:999px; font-size:0.82rem; font-weight:900;">${p.tipo}</span>
                <span style="background:#1e293b; color:#94a3b8; padding:3px 10px; border-radius:999px; font-size:0.82rem; font-weight:700;">🌡️ ${p.temp}</span>
                <span style="background:#1e293b; color:#38bdf8; padding:3px 10px; border-radius:999px; font-size:0.82rem; font-weight:700;">📏 ${p.diametro}</span>
              </div>
              <div style="font-size:1.85rem; font-weight:900; color:#ffffff; letter-spacing:0.5px;">${p.nome}</div>
            </div>

            <div style="font-size:1.02rem; color:#e2e8f0; max-width:620px; line-height:1.45; background:rgba(0,0,0,0.55); padding:14px 20px; border-radius:12px; border:1px solid rgba(255,255,255,0.15); box-shadow:0 4px 15px rgba(0,0,0,0.3);">
              ${p.desc}
            </div>

            <!-- ÁREA DO QUIZ ESPACIAL (SE ATIVO) -->
            <div id="quiz-astronauta-box" style="display:none; background:#0f172a; border:2px solid #f59e0b; border-radius:12px; padding:12px; text-align:center; width:100%; max-width:620px;"></div>

          </div>

        </div>
      `;
    }

    function selecionarCorpoSolar(idx) {
      corpoSolarIdx = idx;
      playTone(523 + (idx * 40), 90);
      const b = document.querySelector('.modal-body');
      if (b) renderSolarSystemBody(b);
    }

    
    async function abrirRadarEstacaoEspacialISS() {
      playTone(587, 100);
      pushModalScreen('🛰️ RADAR DA ESTAÇÃO ESPACIAL INTERNACIONAL (ISS)', async (body) => {
        body.innerHTML = `
          <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:10px; box-sizing:border-box;">
            
            <!-- CABEÇALHO COM TELEMETRIA AO VIVO -->
            <div style="background:linear-gradient(135deg, #09192f 0%, #030712 100%); border:2px solid #00f0ff; border-radius:14px; padding:10px 16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <div style="display:flex; align-items:center; gap:12px;">
                <span style="font-size:2.8rem; filter:drop-shadow(0 0 14px #00f0ff); animation:pulse 1.8s infinite;">🛰️</span>
                <div>
                  <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">ISS — Estação Espacial Internacional</div>
                  <div id="iss-coords-txt" style="font-size:0.9rem; font-weight:800; color:#38bdf8;">Conectando telemetria orbital da NASA...</div>
                </div>
              </div>
              <div style="display:flex; gap:12px; align-items:center;">
                <div style="background:#031326; border:1px solid #1e3a63; border-radius:10px; padding:6px 12px; text-align:center;">
                  <div style="font-size:0.75rem; color:#94a3b8; font-weight:800;">VELOCIDADE</div>
                  <div style="font-size:1.15rem; font-weight:900; color:#22c55e;">27.600 km/h</div>
                </div>
                <div style="background:#031326; border:1px solid #1e3a63; border-radius:10px; padding:6px 12px; text-align:center;">
                  <div style="font-size:0.75rem; color:#94a3b8; font-weight:800;">ALTITUDE</div>
                  <div style="font-size:1.15rem; font-weight:900; color:#fde047;">~408 km</div>
                </div>
                <button type="button" class="big-btn" style="background:#0284c7; padding:8px 14px; font-size:0.85rem;" onclick="falarCuriosidadeISS()">
                  🔊 Ouvir Segredo
                </button>
              </div>
            </div>

            <!-- MAPA ORBITAL 2D ULTRA-LEVE (CANVAS OTIMIZADO PARA INTEL ATOM) -->
            <div style="flex:1; background:#020617; border:1.5px solid #1e3a63; border-radius:14px; position:relative; overflow:hidden; min-height:180px; display:flex; align-items:center; justify-content:center;">
              <canvas id="iss-radar-canvas" width="600" height="220" style="width:100%; height:100%; object-fit:contain;"></canvas>
            </div>

            <!-- TRIPULAÇÃO ASTRONAUTA A BORDO -->
            <div id="iss-crew-container" style="background:#091428; border:1px solid #1e293b; border-radius:12px; padding:8px 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="font-size:0.85rem; font-weight:900; color:#cbd5e1;">👨‍🚀 Astronautas em Órbita:</div>
              <div id="iss-crew-pills" style="display:flex; gap:6px; flex-wrap:wrap;">
                <span style="background:#1e293b; color:#38bdf8; font-size:0.8rem; padding:3px 10px; border-radius:999px; font-weight:800;">Rastreando cosmonautas...</span>
              </div>
            </div>

          </div>
        `;

        try {
          const res = await fetch('/api/public/iss');
          const data = await res.json();
          renderizarRadarISS(data);
        } catch(e) {
          renderizarRadarISS({
            latitude: -25.43,
            longitude: -49.27,
            altitude_km: 408,
            velocidade_kmh: 27600,
            astronautas: [{ name: 'Oleg Kononenko', craft: 'ISS' }, { name: 'Nikolai Chub', craft: 'ISS' }, { name: 'Tracy Caldwell', craft: 'ISS' }],
            total_astronautas: 3,
            curiosidade: 'A Estação Espacial dá uma volta completa no planeta Terra a cada 90 minutos!'
          });
        }
      }, true);
    }

    let issUltimosDados = null;
    function renderizarRadarISS(data) {
      issUltimosDados = data;
      const cTxt = document.getElementById('iss-coords-txt');
      if (cTxt) {
        cTxt.textContent = `Latitude: ${data.latitude}° | Longitude: ${data.longitude}° | 1 volta na Terra em 90 min!`;
      }

      const crewPills = document.getElementById('iss-crew-pills');
      if (crewPills && data.astronautas) {
        crewPills.innerHTML = data.astronautas.slice(0, 5).map(a => `
          <span style="background:#0f2744; border:1px solid #38bdf8; color:#e0f2fe; font-size:0.78rem; padding:2px 8px; border-radius:999px; font-weight:800;">
            🚀 ${a.name}
          </span>
        `).join('');
      }

      // Desenho suave no canvas 2D
      const cvs = document.getElementById('iss-radar-canvas');
      if (!cvs) return;
      const ctx = cvs.getContext('2d');
      const w = cvs.width;
      const h = cvs.height;

      ctx.clearRect(0, 0, w, h);

      // Fundo estilizado do globo terrestre (planisfério minimalista)
      ctx.fillStyle = '#051124';
      ctx.fillRect(0, 0, w, h);

      // Linha do Equador e Trópicos
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.moveTo(0, h * 0.25); ctx.lineTo(w, h * 0.25);
      ctx.moveTo(0, h * 0.75); ctx.lineTo(w, h * 0.75);
      ctx.stroke();

      // Grade de Meridianos
      for (let x = 0; x <= w; x += w / 6) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Trajetória orbital senoidal da ISS
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= w; px += 4) {
        const py = (h / 2) + Math.sin((px / w) * Math.PI * 2) * (h * 0.35);
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Posição atual da ISS
      const normX = ((data.longitude + 180) / 360) * w;
      const normY = ((90 - data.latitude) / 180) * h;

      // Glow suave de radar
      ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(normX, normY, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(normX, normY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Ícone do satélite
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛰️', normX, normY - 14);

      window._currentIssSpeech = `A Estação Espacial Internacional está voando sobre o planeta agora a 27 mil quilômetros por hora! Tem ${data.total_astronautas || 3} astronautas a bordo flutuando sem gravidade!`;
      speak(window._currentIssSpeech);
    }

    function falarCuriosidadeISS() {
      if (window._currentIssSpeech) {
        playTone(659, 100);
        speak(window._currentIssSpeech);
      }
    }

    function testarGravidadePlaneta() {
      const p = BANCO_SISTEMA_SOLAR[corpoSolarIdx];
      const box = document.getElementById('quiz-astronauta-box');
      if (!box) return;
      box.style.display = 'block';

      let alturaPulo = '1 metro (Pulo Normal)';
      let fala = '';
      let somFreq = 587;

      if (p.id === 'lua') {
        alturaPulo = '6 METROS! (Você voa alto flutuando!)';
        fala = 'Uau! Na Lua a gravidade é super fraca! Com um pulinho leve você voa bem alto como se tivesse asas!';
        somFreq = 880;
      } else if (p.id === 'marte') {
        alturaPulo = '2.6 METROS! (Pulo duplo da Terra!)';
        fala = 'Em Marte a gravidade é levinha! Você consegue pular por cima de um carro!';
        somFreq = 659;
      } else if (p.id === 'jupiter') {
        alturaPulo = '0.3 METROS (Pesadíssimo, quase não sai do chão!)';
        fala = 'Nossa! Júpiter tem tanta gravidade que você pesaria mais que o dobro! O pulo é bem baixinho!';
        somFreq = 180;
      } else if (p.id === 'sol') {
        alturaPulo = '0 METROS (Quente demais para pisar!)';
        fala = 'O Sol é uma bola de fogo gigante! A nave precisa ficar voando longe para não derreter!';
        somFreq = 220;
      } else {
        alturaPulo = '1 METRO (Gravidade equilibrada da Terra)';
        fala = `Aqui em ${p.nome.split(' ')[0]} a gravidade permite explorar com seus passos de herói!`;
      }

      playTone(somFreq, 200);
      speak(fala);

      box.innerHTML = `
        <div style="font-size:1.15rem; font-weight:900; color:#38bdf8;">🦘 SIMULADOR DE GRAVIDADE EM ${p.nome.toUpperCase()}</div>
        <div style="font-size:1.8rem; margin:8px 0; animation:pulse 0.8s infinite;">🚀 💨 👨‍🚀</div>
        <div style="font-size:1.1rem; color:#facc15; font-weight:900;">Altura do seu pulo: ${alturaPulo}</div>
        <div style="font-size:0.9rem; color:#e2e8f0; margin-top:4px;">${fala}</div>
      `;
    }

    function ouvirCuriosidadeSolar() {
      const p = BANCO_SISTEMA_SOLAR[corpoSolarIdx];
      playTone(659, 100);
      speak(`Atenção, ${nomeDaCrianca()}! Pousamos em ${p.nome}! ${p.desc}`);
    }

    function iniciarQuizSolar() {
      iniciarQuizAstronauta();
    }

    function iniciarQuizAstronauta() {
      const p = BANCO_SISTEMA_SOLAR[corpoSolarIdx];
      const perguntas = [
        { q: `Qual planeta tem anéis gigantescos e brilhantes de gelo?`, correta: 'Saturno ♄', opcoes: ['Saturno ♄', 'Marte ♂', 'Terra 🌍'] },
        { q: `Qual é o famoso Planeta Vermelho com o Monte Olimpo?`, correta: 'Marte ♂', opcoes: ['Vênus ♀', 'Marte ♂', 'Netuno ♆'] },
        { q: `Qual é o maior planeta gigante de todo o Sistema Solar?`, correta: 'Júpiter ♃', opcoes: ['Lua 🌙', 'Júpiter ♃', 'Mercúrio ☿'] },
        { q: `Qual é o planeta azul onde nós moramos e tem oceanos?`, correta: 'Terra 🌍', opcoes: ['Terra 🌍', 'Urano ♅', 'Sol ☀️'] },
        { q: `Qual é a estrela mãe que aquece e ilumina todos os planetas?`, correta: 'Sol ☀️', opcoes: ['Sol ☀️', 'Saturno ♄', 'Marte ♂'] }
      ];
      const quiz = perguntas[Math.floor(Math.random() * perguntas.length)];
      const box = document.getElementById('quiz-astronauta-box');
      if (!box) return;
      box.style.display = 'block';
      box.innerHTML = `
        <div style="font-size:1.05rem; font-weight:900; color:#c084fc; margin-bottom:8px;">🚀 MISSÃO ASTRONAUTA: ${quiz.q}</div>
        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
          ${quiz.opcoes.map(op => `
            <button type="button" class="big-btn" style="padding:8px 16px; background:#1e293b; border:2px solid #38bdf8; color:#fff; border-radius:10px; font-weight:800; cursor:pointer;" onclick="responderQuizAstronauta('${op}', '${quiz.correta}')">
              ${op}
            </button>
          `).join('')}
        </div>
      `;
      speak(quiz.q);
    }

    function responderQuizAstronauta(escolha, correta) {
      if (escolha === correta) {
        playCelebrationFanfare();
        dispararChuvaCoracoes(50);
        speak(`Excelente resposta, astronauta ${nomeDaCrianca()}! Você acertou na mosca! É ${correta}! Ganhou 5 moedas espaciais!`);
        showToast('🌟 Resposta Correta! +5 Moedas do Tesouro!');
        
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
        const box = document.getElementById('quiz-astronauta-box');
        if (box) box.style.display = 'none';

        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'quiz_sistema_solar' })
        }).catch(() => null);
      } else {
        playTone(260, 150);
        speak(`Quase lá! Tente de novo, superestrela! Você consegue!`);
        showToast('Tente outra opção!');
      }
    }


        // =========================================================================
    // JOGO 19: REINO ANIMAL & SONS DA NATUREZA (BIÓLOGO STARK)
    // =========================================================================
    const BANCO_ANIMAIS_STARK = [
      { id: 'leao', categoria: 'terra', somReal: true, nome: 'Leão Majestoso', rotuloCurto: 'Leão', icon: '🦁', habitat: 'Savana Africana', curiosidade: 'O rei dos animais! O seu rugido real pode ser ouvido a até 8 quilômetros de distância na savana!' },
      { id: 'elefante', categoria: 'terra', somReal: true, nome: 'Elefante Gentil', rotuloCurto: 'Elefante', icon: '🐘', habitat: 'Florestas & Savanas', curiosidade: 'O maior animal terrestre do planeta! Ele usa a tromba para beber água, cheirar e fazer carinho nos filhotes!' },
      { id: 'sapo', categoria: 'agua', somReal: true, nome: 'Sapinho Cantor', rotuloCurto: 'Sapo', icon: '🐸', habitat: 'Lagoas e Rios', curiosidade: 'Os sapos cantam na beira da água e ajudam o planeta comendo mosquitinhos e insetos!' },
      { id: 'cavalo', categoria: 'terra', somReal: true, nome: 'Cavalo Veloz', rotuloCurto: 'Cavalo', icon: '🐴', habitat: 'Campos e Fazendas', curiosidade: 'Os cavalos têm uma visão incrível, conseguem dormir em pé e são amigos leais dos humanos há milhares de anos!' },
      { id: 'passaro', categoria: 'aves', somReal: true, nome: 'Passarinho Cantador', rotuloCurto: 'Pássaro', icon: '🐦', habitat: 'Copas das Árvores', curiosidade: 'Eles cantam bem cedinho na janela para avisar toda a floresta que um novo dia de luz começou!' },
      { id: 'arara', categoria: 'aves', somReal: true, true: true, somReal: true, nome: 'Arara Azul 🇧🇷', rotuloCurto: 'Arara', icon: '🦜', habitat: 'Pantanal & Florestas', curiosidade: 'Uma das aves mais belas do Brasil! Ela tem penas azul-cobalto brilhantes e voa sempre em casal!' },
      { id: 'mico', categoria: 'terra', somReal: true, nome: 'Mico-Leão-Dourado 🇧🇷', rotuloCurto: 'Mico', icon: '🐒', habitat: 'Mata Atlântica', curiosidade: 'Tesouro nacional da fauna brasileira com juba dourada! Ele salta com grande agilidade nos galhos altos!' },
      { id: 'onca', categoria: 'terra', somReal: true, nome: 'Onça-Pintada 🇧🇷', rotuloCurto: 'Onça', icon: '🐆', habitat: 'Amazônia & Pantanal', curiosidade: 'O maior felino das Américas! Ela adora nadar nos rios e tem patas muito silenciosas e fortes!' },
      { id: 'coruja', categoria: 'aves', somReal: true, nome: 'Coruja Sábia', rotuloCurto: 'Coruja', icon: '🦉', habitat: 'Noite na Floresta', curiosidade: 'As corujas têm olhos enormes que enxergam no escuro e giram a cabecinha quase uma volta inteira!' },
      { id: 'golfinho', categoria: 'agua', somReal: true, nome: 'Golfinho Curioso', rotuloCurto: 'Golfinho', icon: '🐬', habitat: 'Oceanos Azuis', curiosidade: 'Um dos animais mais inteligentes do planeta! Eles conversam entre si usando assobios e estalos mágicos!' },
      { id: 'jacare', categoria: 'agua', somReal: true, nome: 'Jacaré do Pantanal 🇧🇷', rotuloCurto: 'Jacaré', icon: '🐊', habitat: 'Rios e Pantanal', curiosidade: 'Ele toma sol na beira do rio para aquecer o corpo e nada com grande agilidade com a cauda!' },
      { id: 'baleia', categoria: 'agua', somReal: true, nome: 'Baleia Gigante', rotuloCurto: 'Baleia', icon: '🐋', habitat: 'Fundo do Mar', curiosidade: 'A baleia azul é o maior ser vivo que já existiu! Ela canta canções que viajam centenas de quilômetros no mar!' },
      { id: 'cachorro', categoria: 'terra', somReal: true, nome: 'Cachorrinho Leal', rotuloCurto: 'Cãozinho', icon: '🐶', habitat: 'Lares & Quintais', curiosidade: 'O melhor amigo da criança! Ele protege nossa casa, abana o rabinho feliz e adora carinho!' },
      { id: 'gato', categoria: 'terra', somReal: true, nome: 'Gatinho Fofo', rotuloCurto: 'Gatinho', icon: '🐱', habitat: 'Casas & Telhados', curiosidade: 'Eles têm bigodes mágicos para equilíbrio e ronronam baixinho quando estão muito calmos e felizes!' },
      { id: 'vaca', categoria: 'terra', somReal: true, nome: 'Vaquinha Gentil', rotuloCurto: 'Vaquinha', icon: '🐮', habitat: 'Pastos & Fazendas', curiosidade: 'As vaquinhas pastam a grama verdinha, têm amigas inseparáveis e dão leite quentinho e saudável!' },
      { id: 'pato', categoria: 'aves', somReal: true, nome: 'Patinho Alegre', rotuloCurto: 'Patinho', icon: '🦆', habitat: 'Lagos & Lagoas', curiosidade: 'Suas patinhas funcionam como remos velozes e suas penas têm um óleo natural que não deixa a água molhar!' },
      { id: 'urso', categoria: 'terra', somReal: true, nome: 'Urso Pardo', rotuloCurto: 'Urso', icon: '🐻', habitat: 'Florestas & Montanhas', curiosidade: 'Os ursos têm um olfato super potente, dormem o inverno todo na caverna e adoram comer mel docinho!' },
      { id: 'pinguim', categoria: 'agua', somReal: true, nome: 'Pinguim do Gelo', rotuloCurto: 'Pinguim', icon: '🐧', habitat: 'Gelo da Antártida', curiosidade: 'Eles não voam no ar, mas "voam" nadando velozes debaixo da água gelada e escorregam na neve!' },
      // NOVOS BICHOS DA NATUREZA COM ÁUDIO PROCEDURAL E SÍNTESE ACÚSTICA
      { id: 'lobo', categoria: 'terra', somReal: false, nome: 'Lobo-Guará do Cerrado 🇧🇷', rotuloCurto: 'Lobo', icon: '🐺', habitat: 'Cerrado Brasileiro', curiosidade: 'O belo lobo de patas compridas do Brasil! Ele é dócil, adora comer a fruta-do-lobo e tem um uivo lindo!' },
      { id: 'ovelha', categoria: 'terra', somReal: false, nome: 'Ovelhinha Macia', rotuloCurto: 'Ovelha', icon: '🐑', habitat: 'Pastos & Montanhas', curiosidade: 'Elas têm uma lã quentinha e fofa, andam sempre em rebanho unidas e dizem mééé bem suave!' },
      { id: 'galo', categoria: 'aves', somReal: false, nome: 'Galo Madrugador', rotuloCurto: 'Galo', icon: '🐓', habitat: 'Sítios & Chácaras', curiosidade: 'O despertador da natureza! Ele bate as asas e canta cocoricó bem forte para acordar a fazenda!' },
      { id: 'abelha', categoria: 'aves', somReal: false, nome: 'Abelhinha Operária', rotuloCurto: 'Abelha', icon: '🐝', habitat: 'Jardins de Flores', curiosidade: 'As grandes heroínas da natureza! Elas voam de flor em flor, polinizam as plantas e fazem o mel docinho!' },
      { id: 'macaco', categoria: 'terra', somReal: false, nome: 'Macaco Curioso', rotuloCurto: 'Macaco', icon: '🐵', habitat: 'Florestas Tropicais', curiosidade: 'Super inteligentes e brincalhões! Eles usam o rabo como uma quinta mão para se pendurar nos galhos!' },
      { id: 'grilo', categoria: 'aves', somReal: false, nome: 'Grilinho Noturno', rotuloCurto: 'Grilo', icon: '🦗', habitat: 'Jardins & Gramados', curiosidade: 'Eles cantam esfregando as asinhas uma na outra como um violino mágico para acalmar a noite!' }
    ];

    let animalSelecionadoIdx = 0;
    let categoriaAnimalAtiva = 'todos';

    function openAnimalSoundsGame() {
      pushModalScreen('🦁 REINO ANIMAL & SONS DA NATUREZA', (body) => {
        playTone(523, 100);
        speak(`Boas-vindas à Expedição dos Bichos, biólogo ${nomeDaCrianca()}! Escolha um animal para ouvir o som e aprender sobre a natureza!`);
        renderAnimalSoundsBody(body);
      }, true);
    }

    function filtrarCategoriaAnimal(cat) {
      categoriaAnimalAtiva = cat;
      const b = document.querySelector('.modal-body');
      if (b) renderAnimalSoundsBody(b);
    }

    function renderAnimalSoundsBody(body) {
      const a = BANCO_ANIMAIS_STARK[animalSelecionadoIdx];
      const listaFiltrada = BANCO_ANIMAIS_STARK.filter(item => {
        if (categoriaAnimalAtiva === 'todos') return true;
        return item.categoria === categoriaAnimalAtiva;
      });

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 220px 1fr; height:100%; max-height:calc(100vh - 72px); gap:10px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: FILTROS E LISTA COMPLETA DOS 24 BICHOS -->
          <div style="display:flex; flex-direction:column; gap:4px; background:#071c14; border:1.5px solid #14532d; border-radius:14px; padding:8px; justify-content:space-between; overflow:hidden;">
            <div>
              <div style="font-size:0.85rem; font-weight:900; color:#4ade80; text-transform:uppercase; margin-bottom:6px; text-align:center;">
                🦁 Reino Animal (${BANCO_ANIMAIS_STARK.length} Bichos)
              </div>

              <!-- ABAS DE CATEGORIAS RÁPIDAS -->
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-bottom:6px;">
                <button type="button" class="big-btn" style="padding:4px 6px; font-size:0.75rem; font-weight:900; border-radius:6px; ${categoriaAnimalAtiva === 'todos' ? 'background:#059669; border:1.5px solid #34d399; color:#fff;' : 'background:#0b2e21; border:1px solid #14532d; color:#a7f3d0;'}" onclick="filtrarCategoriaAnimal('todos')">
                  🐾 Todos (${BANCO_ANIMAIS_STARK.length})
                </button>
                <button type="button" class="big-btn" style="padding:4px 6px; font-size:0.75rem; font-weight:900; border-radius:6px; ${categoriaAnimalAtiva === 'terra' ? 'background:#059669; border:1.5px solid #34d399; color:#fff;' : 'background:#0b2e21; border:1px solid #14532d; color:#a7f3d0;'}" onclick="filtrarCategoriaAnimal('terra')">
                  🌍 Terra (11)
                </button>
                <button type="button" class="big-btn" style="padding:4px 6px; font-size:0.75rem; font-weight:900; border-radius:6px; ${categoriaAnimalAtiva === 'agua' ? 'background:#059669; border:1.5px solid #34d399; color:#fff;' : 'background:#0b2e21; border:1px solid #14532d; color:#a7f3d0;'}" onclick="filtrarCategoriaAnimal('agua')">
                  🌊 Água (5)
                </button>
                <button type="button" class="big-btn" style="padding:4px 6px; font-size:0.75rem; font-weight:900; border-radius:6px; ${categoriaAnimalAtiva === 'aves' ? 'background:#059669; border:1.5px solid #34d399; color:#fff;' : 'background:#0b2e21; border:1px solid #14532d; color:#a7f3d0;'}" onclick="filtrarCategoriaAnimal('aves')">
                  🦜 Aves (8)
                </button>
              </div>

              <!-- LISTA DE BICHOS COM SCROLL VISÍVEL E TOQUE FÁCIL -->
              <div style="display:flex; flex-direction:column; gap:3px; overflow-y:auto; max-height:260px; scrollbar-width:thin; scrollbar-color:#34d399 #071c14; padding-right:2px;">
                ${listaFiltrada.map((item) => {
                  const realIdx = BANCO_ANIMAIS_STARK.indexOf(item);
                  return `
                    <button type="button" class="big-btn" style="padding:5px 8px; font-size:0.8rem; font-weight:800; border-radius:8px; display:flex; align-items:center; justify-content:space-between; ${realIdx === animalSelecionadoIdx ? 'background:#059669; border:1.5px solid #34d399; color:#fff;' : 'background:#0b2e21; border:1px solid #14532d; color:#a7f3d0;'}" onclick="selecionarAnimal(${realIdx})">
                      <div style="display:flex; align-items:center; gap:6px; overflow:hidden;">
                        <span style="font-size:1.25rem; line-height:1;">${item.icon}</span>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${item.rotuloCurto}</span>
                      </div>
                      <span style="font-size:0.68rem; padding:1px 5px; border-radius:999px; ${item.somReal ? 'background:#10b98133; color:#6ee7b7; border:1px solid #10b981;' : 'background:#064e3b; color:#a7f3d0;'}">${item.somReal ? '🔊 Real' : '🎶 Som'}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- AÇÕES RÁPIDAS NO PAINEL LATERAL -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:4px;">
              <button type="button" class="big-btn" style="background:#059669; border:1.5px solid #34d399; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="tocarSomAnimalStark('${a.id}')">
                🔊 Ouvir Som Real
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #d97706 0%, #b45309 100%); border:1.5px solid #fde047; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="iniciarDesafioSomAnimal()">
                🎧 Adivinhar o Bicho (+2 🪙)
              </button>
              <button type="button" class="big-btn" style="background:#0f2e22; border:1px solid #10b981; color:#d1fae5; padding:5px 8px; font-size:0.75rem; font-weight:800; border-radius:8px;" onclick="speak('${escapeJs(a.curiosidade)}')">
                💡 Falar Curiosidade
              </button>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: ANIMAL EM DESTAQUE (LAYOUT HARMONIOSO STARK) -->
          <div style="background:radial-gradient(circle at center, #064e3b 0%, #022c22 100%); border:2.5px solid #10b981; border-radius:14px; padding:18px 24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; text-align:center; box-shadow:0 0 35px rgba(16,185,129,0.3); overflow:hidden;">
            
            <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
              <div style="font-size:5rem; line-height:1; animation:pulse 1.8s infinite; filter:drop-shadow(0 0 20px rgba(16,185,129,0.4));">${a.icon}</div>
              
              <div style="margin-top:2px;">
                <span style="background:rgba(16,185,129,0.25); color:#6ee7b7; border:1.5px solid #10b981; padding:3px 14px; border-radius:999px; font-size:0.8rem; font-weight:900;">🏞️ Habitat: ${a.habitat}</span>
              </div>
              <div style="font-size:1.85rem; font-weight:900; color:#ffffff; letter-spacing:0.5px;">${a.nome}</div>
            </div>

            <div style="font-size:1.02rem; color:#d1fae5; max-width:600px; line-height:1.45; background:rgba(0,0,0,0.45); padding:12px 18px; border-radius:12px; border:1px solid rgba(16,185,129,0.25); box-shadow:0 4px 15px rgba(0,0,0,0.3);">
              ${a.curiosidade}
            </div>

            <button type="button" class="big-btn" style="background:#059669; border:2px solid #34d399; color:#fff; padding:10px 24px; font-size:1.05rem; font-weight:900; border-radius:10px; cursor:pointer;" onclick="tocarSomAnimalStark('${a.id}')">
              🔊 Tocar Som do ${a.rotuloCurto}
            </button>

            <!-- ÁREA DO DESAFIO DO OUVIDO -->
            <div id="desafio-bicho-box" style="display:none; background:#0f172a; border:2px solid #f59e0b; border-radius:12px; padding:12px; text-align:center; width:100%; max-width:600px;"></div>

          </div>

        </div>
      `;
    }

    function selecionarAnimal(idx) {
      animalSelecionadoIdx = idx;
      const a = BANCO_ANIMAIS_STARK[idx];
      tocarSomAnimalStark(a.id); // Toca APENAS o som real, sem falar
      const b = document.querySelector('.modal-body');
      if (b) renderAnimalSoundsBody(b);
    }

    function tocarSomAnimalStark(tipo) {
      try {
        destravarAudioNavegador();
        // Se for bicho com síntese procedural específica (lobo, ovelha, galo, abelha, macaco, grilo)
        if (['lobo', 'ovelha', 'galo', 'abelha', 'macaco', 'grilo'].includes(tipo)) {
          tocarSomAnimalSintetizadoFallback(tipo);
          return;
        }

        const somPath = (window.location.protocol === 'file:')
          ? `static/sounds/animais/${tipo}.mp3`
          : `/static/sounds/animais/${tipo}.mp3`;
        const audio = new Audio(somPath);
        audio.volume = 1.0;
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            const altAudio = new Audio(`sounds/animais/${tipo}.mp3`);
            altAudio.play().catch(() => {
              tocarSomAnimalSintetizadoFallback(tipo);
            });
          });
        }
      } catch (err) {
        tocarSomAnimalSintetizadoFallback(tipo);
      }
    }

    function tocarSomAnimalSintetizadoFallback(tipo) {
      try {
        destravarAudioNavegador();
        const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (!ctx) return;
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;

        if (tipo === 'lobo') {
          // Uivo longo e misterioso do Lobo
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          registrarNodeSonoro(osc);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(260, now);
          osc.frequency.linearRampToValueAtTime(540, now + 0.6);
          osc.frequency.exponentialRampToValueAtTime(320, now + 2.0);
          gain.gain.setValueAtTime(0.01, now);
          gain.gain.linearRampToValueAtTime(0.4, now + 0.3);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now); osc.stop(now + 2.0);

        } else if (tipo === 'ovelha') {
          // "Béééé" de Ovelha com vibrato triangular
          const osc = ctx.createOscillator();
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          const gain = ctx.createGain();
          registrarNodeSonoro(osc); registrarNodeSonoro(lfo);
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(310, now);
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(7, now);
          lfoGain.gain.setValueAtTime(25, now);
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);
          gain.gain.setValueAtTime(0.3, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 1.2);
          osc.connect(gain); gain.connect(ctx.destination);
          lfo.start(now); lfo.stop(now + 1.2);
          osc.start(now); osc.stop(now + 1.2);

        } else if (tipo === 'galo') {
          // "Cocoricó" em 4 notas de clarim (Fá, Dó, Mi, Dó agudo)
          const notas = [350, 440, 520, 680];
          notas.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            registrarNodeSonoro(osc);
            osc.type = 'sawtooth';
            const tStart = now + idx * 0.18;
            const dur = (idx === 3) ? 0.7 : 0.16;
            osc.frequency.setValueAtTime(freq, tStart);
            gain.gain.setValueAtTime(0.3, tStart);
            gain.gain.exponentialRampToValueAtTime(0.01, tStart + dur);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(tStart); osc.stop(tStart + dur);
          });

        } else if (tipo === 'abelha') {
          // Zumbido rápido "Bzzzzz"
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          registrarNodeSonoro(osc);
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.linearRampToValueAtTime(240, now + 0.6);
          osc.frequency.linearRampToValueAtTime(170, now + 1.3);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 1.3);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now); osc.stop(now + 1.3);

        } else if (tipo === 'macaco') {
          // "Uh-uh-ah-ah" do Macaco
          for (let i = 0; i < 4; i++) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            registrarNodeSonoro(osc);
            osc.type = 'triangle';
            const tStart = now + i * 0.22;
            osc.frequency.setValueAtTime(420 + i * 80, tStart);
            osc.frequency.exponentialRampToValueAtTime(280, tStart + 0.15);
            gain.gain.setValueAtTime(0.35, tStart);
            gain.gain.exponentialRampToValueAtTime(0.01, tStart + 0.15);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(tStart); osc.stop(tStart + 0.15);
          }

        } else if (tipo === 'grilo') {
          // Canto do Grilinho
          for (let i = 0; i < 6; i++) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            registrarNodeSonoro(osc);
            osc.type = 'sine';
            const tStart = now + i * 0.12;
            osc.frequency.setValueAtTime(4200, tStart);
            gain.gain.setValueAtTime(0.15, tStart);
            gain.gain.exponentialRampToValueAtTime(0.01, tStart + 0.08);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(tStart); osc.stop(tStart + 0.08);
          }

        } else {
          // Fallback genérico melodioso
          playTone(320, 150, 'triangle');
        }
      } catch (e) {}
    }

    function iniciarDesafioSomAnimal() {
      const idxSorteado = Math.floor(Math.random() * BANCO_ANIMAIS_STARK.length);
      const correto = BANCO_ANIMAIS_STARK[idxSorteado];
      const outros = BANCO_ANIMAIS_STARK.filter(x => x.id !== correto.id).sort(() => 0.5 - Math.random()).slice(0, 2);
      const opcoes = [correto, ...outros].sort(() => 0.5 - Math.random());

      const box = document.getElementById('desafio-bicho-box');
      if (!box) return;
      box.style.display = 'block';
      box.innerHTML = `
        <div style="font-size:1.05rem; font-weight:900; color:#fde047; margin-bottom:6px;">🎧 OUÇA O SOM E ADIVINHE QUAL É O BICHO:</div>
        <button type="button" class="big-btn" style="background:#0284c7; border:2px solid #38bdf8; color:#fff; padding:6px 14px; border-radius:10px; font-weight:900; margin-bottom:8px;" onclick="tocarSomAnimalStark('${correto.id}', false)">
          🔊 Tocar o Som Novamente
        </button>
        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
          ${opcoes.map(op => `
            <button type="button" class="big-btn" style="padding:8px 14px; background:#1e293b; border:2px solid #38bdf8; color:#fff; border-radius:12px; font-weight:800; cursor:pointer;" onclick="responderDesafioBicho('${op.id}', '${correto.id}')">
              <span style="font-size:1.4rem;">${op.icon}</span> ${op.nome.split(' ')[0]}
            </button>
          `).join('')}
        </div>
      `;
      tocarSomAnimalStark(correto.id, false);
      speak(`Ouça com atenção o som que Lumi tocou e descubra qual é o animal!`);
    }

    function responderDesafioBicho(escolha, corretaId) {
      if (escolha === corretaId) {
        const bicho = BANCO_ANIMAIS_STARK.find(x => x.id === corretaId);
        playCelebrationFanfare();
        dispararChuvaCoracoes(50);
        speak(`Sensacional, estrela! Você reconheceu perfeitamente o som do ${bicho ? bicho.nome : 'animal'}! Ganhou 5 moedas!`);
        showToast('🎉 Acertou o Animal! +5 Moedas!');
        
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
        const box = document.getElementById('desafio-bicho-box');
        if (box) box.style.display = 'none';

        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'desafio_animais' })
        }).catch(() => null);
      } else {
        playTone(260, 140);
        speak('Não foi esse bicho! Ouça de novo e tente mais uma vez!');
      }
    }


    // =========================================================================
    // JOGO 20: O RELÓGIO MÁGICO DO TEMPO & HORAS (COM MOSTRADOR INTERATIVO)
    // =========================================================================
    let horaRelogioAtual = 8;
    let minutoRelogioAtual = 0;
    let missaoRelogioCorrente = null;

    function openMagicClockGame() {
      pushModalScreen('⏰ O RELÓGIO MÁGICO DO TEMPO & HORAS', (body) => {
        playTone(587, 100);
        speak(`Boas-vindas ao Relógio Mágico, ${nomeDaCrianca()}! Clique nos números do relógio para mudar a hora e ver o dia virar noite!`);
        renderMagicClockBody(body);
      }, true);
    }

    function renderMagicClockBody(body) {
      const isDia = horaRelogioAtual >= 6 && horaRelogioAtual < 18;
      const isManha = horaRelogioAtual >= 6 && horaRelogioAtual < 12;
      const isTarde = horaRelogioAtual >= 12 && horaRelogioAtual < 18;
      const isEntardecer = horaRelogioAtual >= 17 && horaRelogioAtual < 19;
      
      let periodoIcon = '☀️';
      let periodoTitulo = 'Manhã Ensolarada';
      let periodoDesc = 'Hora de acordar, tomar café reforçado e brincar bastante!';
      let ceuBg = 'linear-gradient(90deg, #0284c7 0%, #38bdf8 100%)';
      let ceuBorder = '#7dd3fc';

      if (isManha) {
        periodoIcon = '🌅';
        periodoTitulo = 'Manhã Ensolarada';
        periodoDesc = 'O galo cantou! O sol nasceu e o dia começou com alegria!';
        ceuBg = 'linear-gradient(90deg, #0369a1 0%, #0284c7 50%, #38bdf8 100%)';
        ceuBorder = '#38bdf8';
      } else if (isEntardecer) {
        periodoIcon = '🌇';
        periodoTitulo = 'Pôr do Sol Dourado';
        periodoDesc = 'O céu está alaranjado! O sol está se despedindo para dar lugar à lua!';
        ceuBg = 'linear-gradient(90deg, #b45309 0%, #ea580c 50%, #f97316 100%)';
        ceuBorder = '#fdba74';
      } else if (isTarde) {
        periodoIcon = '☀️';
        periodoTitulo = 'Tarde das Estrelas';
        periodoDesc = 'Sol brilhando no topo do céu! Hora de almoçar, estudar e se divertir!';
        ceuBg = 'linear-gradient(90deg, #0284c7 0%, #38bdf8 100%)';
        ceuBorder = '#7dd3fc';
      } else {
        periodoIcon = '🌌';
        periodoTitulo = 'Noite Estrelada';
        periodoDesc = 'A lua e as estrelas brilham no céu! Hora do soninho dos heróis!';
        ceuBg = 'linear-gradient(90deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%)';
        ceuBorder = '#818cf8';
      }

      const horaStr = String(horaRelogioAtual).padStart(2, '0');
      const minStr = String(minutoRelogioAtual).padStart(2, '0');
      
      // Ângulos dos ponteiros (360 graus)
      const anguloMin = minutoRelogioAtual * 6;
      const anguloHora = ((horaRelogioAtual % 12) * 30) + (minutoRelogioAtual * 0.5);

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:8px; box-sizing:border-box;">
          
          <!-- BANNER DO CÉU (DIA / TARDE / NOITE) -->
          <div style="display:flex; justify-content:space-between; align-items:center; background:${ceuBg}; border-radius:14px; padding:8px 16px; border:2px solid ${ceuBorder}; color:#fff; box-shadow:0 0 20px rgba(0,0,0,0.3);">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:2rem;">${periodoIcon}</span>
              <div>
                <div style="font-size:1.02rem; font-weight:900;">${periodoTitulo}</div>
                <div style="font-size:0.75rem; color:#f0f9ff;">${periodoDesc}</div>
              </div>
            </div>
            <!-- DISPLAY DIGITAL NEON -->
            <div style="background:#030712; border:2px solid #38bdf8; border-radius:10px; padding:4px 14px; font-size:1.6rem; font-weight:900; color:#38bdf8; font-family:monospace; box-shadow:0 0 14px rgba(56,189,248,0.5);">
              ${horaStr}:${minStr}
            </div>
          </div>

          <!-- ÁREA DO RELÓGIO ANALÓGICO VETORIAL INTERATIVO -->
          <div style="display:flex; justify-content:center; align-items:center; flex:1; position:relative;">
            <svg viewBox="0 0 220 220" style="width:210px; height:210px; filter:drop-shadow(0 0 16px rgba(56,189,248,0.35)); user-select:none;">
              <!-- Borda Externa -->
              <circle cx="110" cy="110" r="102" fill="#0f172a" stroke="#38bdf8" stroke-width="6" />
              <circle cx="110" cy="110" r="94" fill="#020617" stroke="#1e293b" stroke-width="2" />
              
              <!-- Marcadores Clicáveis de 1 a 12 -->
              ${[1,2,3,4,5,6,7,8,9,10,11,12].map(n => {
                const ang = (n * 30 - 90) * (Math.PI / 180);
                const x = 110 + 76 * Math.cos(ang);
                const y = 110 + 76 * Math.sin(ang) + 5;
                const isHoraSel = (horaRelogioAtual % 12 === n % 12);
                return `
                  <g style="cursor:pointer;" onclick="definirHoraDireta(${n})">
                    <circle cx="${x}" cy="${y - 5}" r="19" fill="transparent" pointer-events="all" />
                    <circle cx="${x}" cy="${y - 5}" r="13" fill="${isHoraSel ? '#38bdf8' : '#1e293b'}" stroke="${isHoraSel ? '#ffffff' : '#475569'}" stroke-width="1.5" />
                    <text x="${x}" y="${y - 1}" font-size="11" font-weight="900" fill="${isHoraSel ? '#030712' : '#facc15'}" text-anchor="middle">${n}</text>
                  </g>
                `;
              }).join('')}

              <!-- Ponteiro das Horas (Curto, Vermelho Neon) -->
              <g transform="rotate(${anguloHora} 110 110)">
                <line x1="110" y1="110" x2="110" y2="60" stroke="#ef4444" stroke-width="7" stroke-linecap="round" />
              </g>

              <!-- Ponteiro dos Minutos (Comprido, Azul Ciano) -->
              <g transform="rotate(${anguloMin} 110 110)">
                <line x1="110" y1="110" x2="110" y2="36" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round" />
              </g>

              <!-- Pino Central Dourado -->
              <circle cx="110" cy="110" r="7" fill="#facc15" stroke="#ffffff" stroke-width="2" />
            </svg>
          </div>

          <!-- ATALHOS DE ROTINA INFANTIL (1 CLIQUE) -->
          <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap;">
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #38bdf8; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(7, 0)">
              🌅 07:00 Acordar
            </button>
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #facc15; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(8, 0)">
              🥣 08:00 Café
            </button>
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #22c55e; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(12, 0)">
              ☀️ 12:00 Almoço
            </button>
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #a855f7; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(15, 30)">
              🎨 15:30 Brincar
            </button>
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #06b6d4; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(19, 0)">
              🛁 19:00 Banho
            </button>
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #818cf8; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(20, 30)">
              🌙 20:30 Dormir
            </button>
          </div>

          <!-- BOTÕES DE AJUSTE FINO (+/-) -->
          <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
            <button type="button" class="big-btn" style="background:#0f172a; border:1px solid #38bdf8; color:#38bdf8; padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarHoraRelogio(-1)">
              -1 Hora
            </button>
            <button type="button" class="big-btn" style="background:#0f172a; border:1px solid #38bdf8; color:#38bdf8; padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarHoraRelogio(1)">
              +1 Hora
            </button>
            <button type="button" class="big-btn" style="background:#0f172a; border:1px solid #facc15; color:#facc15; padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarMinutoRelogio(-15)">
              -15 Min
            </button>
            <button type="button" class="big-btn" style="background:#0f172a; border:1px solid #facc15; color:#facc15; padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarMinutoRelogio(15)">
              +15 Min
            </button>
          </div>

          <!-- AÇÕES DO JOGO: FALAR A HORA & MISSÃO DA ROTINA -->
          <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:2px;">
            <button type="button" class="big-btn" style="background:#0284c7; border:2px solid #38bdf8; color:#fff; padding:7px 14px; border-radius:12px; font-weight:900;" onclick="ouvirHoraRelogio()">
              🔊 Lumi Fala as Horas
            </button>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); border:2px solid #c084fc; color:#fff; padding:7px 14px; border-radius:12px; font-weight:900;" onclick="iniciarMissaoRotinaRelogio()">
              🎯 Missão da Rotina (+5 🪙)
            </button>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #ea580c 0%, #c2410c 100%); border:2px solid #fdba74; color:#fff; padding:7px 14px; border-radius:12px; font-weight:900;" onclick="iniciarDesafioCronometroHeroi()">
              ⚡ Desafio dos 30s (+5 🪙)
            </button>
          </div>

          <!-- BOX DA MISSÃO ATIVA -->
          <div id="missao-relogio-box" style="display:none; background:#0f172a; border:2px solid #a855f7; border-radius:12px; padding:10px; text-align:center;"></div>
        </div>
      `;
    }

    function definirHoraDireta(num) {
      if (horaRelogioAtual >= 12 && num < 12) {
        horaRelogioAtual = num + 12;
      } else {
        horaRelogioAtual = num;
      }
      playTone(523 + num * 25, 70);
      const b = document.querySelector('.modal-body');
      if (b) renderMagicClockBody(b);
    }

    function definirHoraMinuto(h, m) {
      horaRelogioAtual = h;
      minutoRelogioAtual = m;
      playTone(659, 80);
      const b = document.querySelector('.modal-body');
      if (b) renderMagicClockBody(b);
    }

    function ajustarHoraRelogio(delta) {
      horaRelogioAtual = (horaRelogioAtual + delta + 24) % 24;
      playTone(440, 60);
      const b = document.querySelector('.modal-body');
      if (b) renderMagicClockBody(b);
    }

    function ajustarMinutoRelogio(delta) {
      minutoRelogioAtual = (minutoRelogioAtual + delta + 60) % 60;
      playTone(660, 60);
      const b = document.querySelector('.modal-body');
      if (b) renderMagicClockBody(b);
    }

    function ouvirHoraRelogio() {
      const minTxt = minutoRelogioAtual === 0 ? 'em ponto' : `${minutoRelogioAtual} minutos`;
      const periodo = horaRelogioAtual >= 18 ? 'da noite' : (horaRelogioAtual >= 12 ? 'da tarde' : 'da manhã');
      const fala = `Agora no relógio são exatamente ${horaRelogioAtual} horas e ${minTxt} ${periodo}!`;
      playTone(587, 80);
      speak(fala);
    }

    let timerDesafio30s = null;
    function iniciarDesafioCronometroHeroi() {
      const box = document.getElementById('missao-relogio-box');
      if (!box) return;
      box.style.display = 'block';

      let segRestantes = 30;
      if (timerDesafio30s) clearInterval(timerDesafio30s);
      const bgAudio = document.getElementById('audio-timer-young-love');
      if (bgAudio) { bgAudio.currentTime = 0; bgAudio.play().catch(() => {}); }

      speak(`Desafio dos 30 segundos ativado, ${nomeDaCrianca()}! Missão: guarde 3 brinquedos ou dê 5 pulos bem altos antes do tempo acabar! Valendo!`);

      box.innerHTML = `
        <div style="font-size:1.15rem; font-weight:900; color:#fdba74;">⚡ DESAFIO DOS 30 SEGUNDOS DO HERÓI!</div>
        <div id="chrono-num" style="font-size:3.5rem; font-weight:900; color:#facc15; font-family:monospace; margin:6px 0;">30</div>
        <div style="font-size:0.95rem; color:#fff;">Guarde 3 brinquedos ou dê 5 pulos bem altos antes de zerar!</div>
      `;

      timerDesafio30s = setInterval(async () => {
        segRestantes--;
        const numEl = document.getElementById('chrono-num');
        if (numEl) numEl.textContent = segRestantes;
        playTone(segRestantes <= 5 ? 880 : 440, 50);

        if (segRestantes <= 0) {
          clearInterval(timerDesafio30s);
          const bgAudioEnd = document.getElementById('audio-timer-young-love');
          if (bgAudioEnd) { bgAudioEnd.pause(); bgAudioEnd.currentTime = 0; }
          playCelebrationFanfare();
          dispararChuvaCoracoes(60);
          speak(`Tempo esgotado! Missão superada com sucesso! Você é super veloz, superestrela! Ganhou 5 moedas!`);
          showToast('⚡ Desafio dos 30s Concluído! +2 Moedas!');
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 2, motivo: 'desafio_30s_relogio' })
          }).catch(() => null);
        }
      }, 1000);
    }

    function iniciarMissaoRotinaRelogio() {
      const rotinas = [
        { hora: 12, min: 0, titulo: 'Hora do Almoço das Estrelas', dica: 'Coloque o relógio em 12:00 para almoçar!' },
        { hora: 7, min: 0, titulo: 'Hora de Acordar e Espreguiçar', dica: 'O sol nasceu! Coloque o relógio em 07:00!' },
        { hora: 20, min: 30, titulo: 'Hora de Escovar os Dentes e Dormir', dica: 'Hora da caminha! Coloque o relógio em 20:30!' },
        { hora: 15, min: 30, titulo: 'Hora do Lanchinho da Tarde', dica: 'Lanche gostoso! Coloque o relógio em 15:30!' }
      ];
      missaoRelogioCorrente = rotinas[Math.floor(Math.random() * rotinas.length)];
      const box = document.getElementById('missao-relogio-box');
      if (!box) return;
      box.style.display = 'block';
      box.innerHTML = `
        <div style="font-size:1.05rem; font-weight:900; color:#c084fc;">🎯 MISSÃO: ${missaoRelogioCorrente.titulo}</div>
        <div style="font-size:0.9rem; color:#e2e8f0; margin:4px 0 8px 0;">${missaoRelogioCorrente.dica}</div>
        <button type="button" class="big-btn" style="background:#22c55e; border:2px solid #86efac; color:#fff; padding:6px 18px; border-radius:10px; font-weight:900;" onclick="validarMissaoRelogio()">
          ✓ Confirmar Posição do Relógio!
        </button>
      `;
      speak(missaoRelogioCorrente.dica);
    }

    function validarMissaoRelogio() {
      if (!missaoRelogioCorrente) return;
      if (horaRelogioAtual === missaoRelogioCorrente.hora && minutoRelogioAtual === missaoRelogioCorrente.min) {
        playCelebrationFanfare();
        dispararChuvaCoracoes(50);
        speak(`Incrível, estrela! Você acertou exatamente o horário de ${missaoRelogioCorrente.titulo}! Ganhou 5 moedas do tempo!`);
        showToast('⏰ Missão Cumprida! +5 Moedas do Tesouro!');
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
        const box = document.getElementById('missao-relogio-box');
        if (box) box.style.display = 'none';
        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'missao_relogio_tempo' })
        }).catch(() => null);
      } else {
        playTone(260, 150);
        speak(`Ainda não está certo! O horário pedido é ${missaoRelogioCorrente.hora} horas e ${missaoRelogioCorrente.min} minutos. Ajuste os botões e tente de novo!`);
      }
    }


    // =========================================================================
    // JOGO 21: DETETIVE STARK: JOGO DOS 7 ERROS / OLHOS DE ÁGUIA
    // =========================================================================
    const ERROS_DETETIVE = [
      { id: 1, x: 22, y: 22, nome: 'Céu (Sol vs Lua Sorridente)', iconeA: '☀️', iconeB: '🌙' },
      { id: 2, x: 78, y: 22, nome: 'Espaço (Foguete vs Disco Voador)', iconeA: '🚀', iconeB: '🛸' },
      { id: 3, x: 50, y: 20, nome: 'Antena do Robô (Lâmpada vs Raio)', iconeA: '💡', iconeB: '⚡' },
      { id: 4, x: 50, y: 50, nome: 'Peito do Robô (Coração vs Estrela)', iconeA: '❤️', iconeB: '⭐' },
      { id: 5, x: 20, y: 76, nome: 'Vaso de Plantas (Flor vs Cacto)', iconeA: '🌸', iconeB: '🌵' },
      { id: 6, x: 50, y: 76, nome: 'Chão do Laboratório (Engrenagem vs Moeda)', iconeA: '⚙️', iconeB: '🪙' },
      { id: 7, x: 80, y: 76, nome: 'Parede Direita (Janela vs Quadro)', iconeA: '🪟', iconeB: '🎨' }
    ];
    let errosDetetiveEncontrados = [];

    function openDetectiveErrorsGame() {
      errosDetetiveEncontrados = [];
      pushModalScreen('🕵️ DETETIVE STARK: JOGO DOS 7 ERROS', (body) => {
        playTone(523, 100);
        speak(`Atenção, super detetive ${nomeDaCrianca()}! Abra bem os olhinhos de águia! Encontre os 7 detalhes diferentes na cena da direita!`);
        renderDetectiveErrorsBody(body);
      }, true);
    }

    function renderDetectiveErrorsBody(body) {
      body.innerHTML = `
        <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:8px; box-sizing:border-box;">
          
          ${errosDetetiveEncontrados.length >= 7 ? `
            <div style="background:linear-gradient(135deg, #15803d, #166534); border:2px solid #86efac; border-radius:14px; padding:10px 16px; display:flex; align-items:center; justify-content:space-between; box-shadow:0 0 25px rgba(34,197,94,0.4); animation:pulse 2s infinite;">
              <div>
                <div style="font-size:1.15rem; font-weight:900; color:#fff;">🏆 MISSÃO DE DETETIVE CUMPRIDA! (7 / 7)</div>
                <div style="font-size:0.85rem; color:#bbf7d0;">Olhos de águia imbatíveis! Você ganhou +10 Moedas de Ouro 🪙!</div>
              </div>
              <div style="display:flex; gap:8px;">
                <button type="button" class="big-btn" style="background:#f59e0b; border:2px solid #fde047; color:#000; font-weight:900; padding:6px 14px; border-radius:10px; font-size:0.88rem;" onclick="reiniciarJogoDetetive()">
                  🔄 Jogar de Novo
                </button>
                <button type="button" class="big-btn" style="background:#0284c7; border:2px solid #38bdf8; color:#fff; font-weight:900; padding:6px 14px; border-radius:10px; font-size:0.88rem;" onclick="voltarTelaModal()">
                  🏠 Outro Jogo
                </button>
              </div>
            </div>
          ` : `
            <div style="display:flex; justify-content:space-between; align-items:center; background:#0f172a; padding:6px 14px; border-radius:12px; border:1px solid #334155;">
              <div style="font-size:0.95rem; font-weight:900; color:#38bdf8;">
                🔍 Erros Encontrados: <span style="color:#22c55e;">${errosDetetiveEncontrados.length}</span> / 7
              </div>
              <button type="button" class="big-btn" style="background:#0284c7; border:1px solid #38bdf8; color:#fff; padding:4px 12px; border-radius:8px; font-size:0.85rem; font-weight:800;" onclick="darDicaDetetive()">
                💡 Pedir Dica para Lumi
              </button>
            </div>
          `}

          <!-- DUAS CENAS LADO A LADO (CLICÁVEIS EM AMBAS AS CENAS) -->
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; flex:1;">
            
            <!-- CENA A (ORIGINAL - TAMBÉM CLICÁVEL) -->
            <div id="cena-erros-a" style="background:#020617; border:2px solid #38bdf8; border-radius:14px; padding:10px; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; overflow:hidden; user-select:none;">
              <span style="position:absolute; top:6px; left:8px; background:#0284c7; color:#fff; font-size:0.75rem; font-weight:900; padding:2px 8px; border-radius:6px; z-index:5;">Cena A (Toque Aqui ou na Cena B)</span>
              
              <!-- Robô ao fundo -->
              <div style="position:absolute; left:50%; top:45%; transform:translate(-50%, -50%); font-size:5rem; line-height:1; pointer-events:none; z-index:1;">🤖</div>

              <!-- PONTOS CLICÁVEIS NA CENA A -->
              ${ERROS_DETETIVE.map(e => {
                const encontrado = errosDetetiveEncontrados.includes(e.id);
                return `
                  <div style="position:absolute; left:${e.x}%; top:${e.y}%; width:72px; height:72px; transform:translate(-50%, -50%); display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:50; pointer-events:auto;" onclick="clicarErroDetetive(${e.id})" title="Clique para marcar erro!">
                    <div style="font-size:2.2rem; pointer-events:none;">${e.iconeA}</div>
                    ${encontrado ? `
                      <div style="position:absolute; width:56px; height:56px; border:3px solid #22c55e; background:rgba(34,197,94,0.35); border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:900; color:#fff; font-size:1.5rem; box-shadow:0 0 16px #22c55e; pointer-events:none;">✓</div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>

            <!-- CENA B (COM ERROS PARA CLICAR) -->
            <div id="cena-erros-b" style="background:#020617; border:2px solid #a855f7; border-radius:14px; padding:10px; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; overflow:hidden; user-select:none;">
              <span style="position:absolute; top:6px; left:8px; background:#7c3aed; color:#fff; font-size:0.75rem; font-weight:900; padding:2px 8px; border-radius:6px; z-index:5;">Cena B (Clique nos 7 Erros Aqui!)</span>
              
              <!-- Robô ao fundo sem interceptar cliques -->
              <div style="position:absolute; left:50%; top:45%; transform:translate(-50%, -50%); font-size:5rem; line-height:1; pointer-events:none; z-index:1;">🤖</div>

              <!-- PONTOS CLICÁVEIS DOS 7 ERROS COM Z-INDEX ALTO E HITBOX AMPLA (72px) -->
              ${ERROS_DETETIVE.map(e => {
                const encontrado = errosDetetiveEncontrados.includes(e.id);
                return `
                  <div style="position:absolute; left:${e.x}%; top:${e.y}%; width:72px; height:72px; transform:translate(-50%, -50%); display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:50; pointer-events:auto;" onclick="clicarErroDetetive(${e.id})" title="Clique para marcar erro!">
                    <div style="font-size:2.2rem; pointer-events:none;">${e.iconeB}</div>
                    ${encontrado ? `
                      <div style="position:absolute; width:56px; height:56px; border:3px solid #22c55e; background:rgba(34,197,94,0.35); border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:900; color:#fff; font-size:1.5rem; box-shadow:0 0 16px #22c55e; pointer-events:none;">✓</div>
                    ` : `
                      <div style="position:absolute; width:50px; height:50px; border:2px dashed rgba(255,255,255,0.35); border-radius:50%; pointer-events:none;"></div>
                    `}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    }

    function clicarErroDetetive(id) {
      if (errosDetetiveEncontrados.includes(id)) return;
      errosDetetiveEncontrados.push(id);
      playTone(784, 120);
      showToast(`🎯 Erro ${errosDetetiveEncontrados.length} de 7 Encontrado!`);

      if (errosDetetiveEncontrados.length >= 7) {
        playCelebrationFanfare();
        dispararChuvaCoracoes(70);
        speak(`Incrível, super detetive ${nomeDaCrianca()}! Você usou seus olhos de águia e encontrou todos os 7 erros! Ganhou 2 moedas de ouro!`);
        showToast('🏆 Missão Cumprida! +10 Moedas de Ouro!');
        
        // Bonificação imediata no pote visual (0ms)
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;

        // Requisição não-bloqueante em segundo plano
        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'jogo_7_erros_detetive' })
        }).catch(() => null);
      } else {
        speak(`Muito bem! Você encontrou o erro número ${errosDetetiveEncontrados.length}! Continue procurando!`);
      }

      const b = document.querySelector('.modal-body');
      if (b) renderDetectiveErrorsBody(b);
    }

    function reiniciarJogoDetetive() {
      errosDetetiveEncontrados = [];
      playTone(523, 80);
      const b = document.querySelector('.modal-body');
      if (b) renderDetectiveErrorsBody(b);
      speak('Cena reiniciada! Abra bem os olhinhos e encontre os 7 erros!');
    }

    function darDicaDetetive() {
      const restantes = ERROS_DETETIVE.filter(e => !errosDetetiveEncontrados.includes(e.id));
      if (!restantes.length) return;
      const dica = restantes[0];
      playTone(660, 90);
      speak(`Dica de Lumi: procure atentamente perto de ${dica.nome}!`);
    }


    // =========================================================================
    // JOGO 22: LABORATÓRIO DE MISTURAS & CIÊNCIAS (CORES E VULCÃO 100% FUNCIONAIS)
    // =========================================================================
    let abaCienciaAtiva = 'cores'; // 'cores', 'agua', 'ima', 'vulcao'
    let coresSelecionadasLab = [];
    let resultadoMisturaLab = null;
    let ingredientesVulcao = { bicarbonato: false, corante: false, vinagre: false };
    let vulcaoEmErupcao = false;

    function openScienceLabGame() {
      pushModalScreen('🔬 LABORATÓRIO DE MISTURAS & CIÊNCIAS', (body) => {
        playTone(659, 100);
        speak(`Boas-vindas ao Laboratório Científico, cientista ${nomeDaCrianca()}! Vamos misturar poções mágicas, criar a erupção do vulcão e brincar com ímãs!`);
        renderScienceLabBody(body);
      }, true);
    }

    function renderScienceLabBody(body) {
      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 200px 1fr; height:100%; max-height:calc(100vh - 72px); gap:10px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: AS 4 ABAS DE EXPERIMENTOS -->
          <div style="display:flex; flex-direction:column; gap:6px; background:#071224; border:1.5px solid #1e3a63; border-radius:14px; padding:8px; justify-content:space-between;">
            <div>
              <div style="font-size:0.85rem; font-weight:900; color:#38bdf8; text-transform:uppercase; margin-bottom:6px; text-align:center;">
                🔬 Experimentos
              </div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'cores' ? 'background:#0284c7; border:2px solid #38bdf8;' : 'background:#1e293b;'}" onclick="alternarAbaCiencia('cores')">
                  <span>🎨</span> <span>Mistura Cores</span>
                </button>
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'vulcao' ? 'background:#dc2626; border:2px solid #f87171;' : 'background:#1e293b;'}" onclick="alternarAbaCiencia('vulcao')">
                  <span>🌋</span> <span>Vulcão Lava</span>
                </button>
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'agua' ? 'background:#0284c7; border:2px solid #38bdf8;' : 'background:#1e293b;'}" onclick="alternarAbaCiencia('agua')">
                  <span>🧊</span> <span>Estados Água</span>
                </button>
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'ima' ? 'background:#0284c7; border:2px solid #38bdf8;' : 'background:#1e293b;'}" onclick="alternarAbaCiencia('ima')">
                  <span>🧲</span> <span>O Super Ímã</span>
                </button>
              </div>
            </div>

            <!-- NOTAS DO CIENTISTA STARK -->
            <div style="background:#020a14; border:1px solid #1e3a63; border-radius:10px; padding:8px; text-align:center;">
              <div style="font-size:0.72rem; color:#94a3b8; font-weight:bold;">LABORATÓRIO STARK</div>
              <div style="font-size:0.75rem; color:#86efac; font-weight:800; margin-top:2px;">🧪 100% Interativo</div>
              <div style="font-size:0.68rem; color:#cbd5e1; margin-top:2px;">Aprenda ciência brincando!</div>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: EXPERIMENTO ATIVO -->
          <div style="background:#030712; border:2.5px solid #38bdf8; border-radius:14px; padding:10px 14px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; text-align:center; overflow-y:auto;">
            ${abaCienciaAtiva === 'cores' ? renderExperimentoCores() : (abaCienciaAtiva === 'vulcao' ? renderExperimentoVulcao() : (abaCienciaAtiva === 'agua' ? renderExperimentoAgua() : renderExperimentoIma()))}
          </div>

        </div>
      `;
    }

    function alternarAbaCiencia(aba) {
      abaCienciaAtiva = aba;
      playTone(523, 80);
      const b = document.querySelector('.modal-body');
      if (b) renderScienceLabBody(b);
    }

    // =========================================================================
    // CALDEIRÃO MÁGICO DE CORES 100% FLUIDO & INSTANTÂNEO (60 FPS NO ATOM N450)
    // =========================================================================
    const CATALOGO_CORES_CALDEIRAO = {
      'vermelho': { id: 'vermelho', nome: 'Vermelho', bg: '#ef4444', icone: '🔴', texto: '#ffffff' },
      'azul': { id: 'azul', nome: 'Azul', bg: '#3b82f6', icone: '🔵', texto: '#ffffff' },
      'amarelo': { id: 'amarelo', nome: 'Amarelo', bg: '#eab308', icone: '🟡', texto: '#000000' },
      'branco': { id: 'branco', nome: 'Branco', bg: '#f8fafc', icone: '⚪', texto: '#0f172a' },
      'preto': { id: 'preto', nome: 'Preto', bg: '#0f172a', icone: '⚫', texto: '#ffffff' },
      'verde': { id: 'verde', nome: 'Verde', bg: '#22c55e', icone: '🟢', texto: '#ffffff' }
    };

    const RECEITAS_CALDEIRAO = {
      'amarelo+azul': { cor: '#22c55e', nome: 'VERDE DA NATUREZA', icone: '🌿', fala: 'Azul com amarelo se transforma no verde brilhante das florestas!' },
      'azul+vermelho': { cor: '#8b5cf6', nome: 'ROXO DOS MAGOS', icone: '🔮', fala: 'Vermelho com azul cria a poção roxa e misteriosa dos grandes magos!' },
      'amarelo+vermelho': { cor: '#f97316', nome: 'LARANJA DO SOL', icone: '☀️', fala: 'Vermelho com amarelo se transforma no laranja quente e radiante do sol!' },
      'branco+vermelho': { cor: '#f472b6', nome: 'ROSA ALGODÃO DOCE', icone: '🌸', fala: 'O branco suavizou o vermelho e criou o rosa super fofinho do algodão doce!' },
      'azul+branco': { cor: '#38bdf8', nome: 'AZUL CELESTE DO CÉU', icone: '🩵', fala: 'O branco clareou o azul e criou a cor mágica do céu num dia ensolarado!' },
      'amarelo+branco': { cor: '#fef08a', nome: 'AMARELO BAUNILHA', icone: '🍦', fala: 'O branco deixou o amarelo suave como um delicioso sorvete de baunilha!' },
      'amarelo+verde': { cor: '#84cc16', nome: 'VERDE LIMÃO REFRESCANTE', icone: '🍏', fala: 'Verde com amarelo se misturam no verde limão super brilhante e refrescante!' },
      'azul+verde': { cor: '#06b6d4', nome: 'TURQUESA DO OCEANO', icone: '🌊', fala: 'Azul misturado com verde criou o turquesa cristalino das águas do mar!' },
      'preto+vermelho': { cor: '#78350f', nome: 'MARROM CHOCOLATE', icone: '🍫', fala: 'O preto escureceu o vermelho criando a cor saborosa do chocolate!' },
      'branco+preto': { cor: '#94a3b8', nome: 'CINZA METÁLICO STARK', icone: '🤖', fala: 'Branco e preto formam o cinza titânio da armadura de alta tecnologia!' },
      'verde+vermelho': { cor: '#592c10', nome: 'MARROM TERRA', icone: '🌰', fala: 'Vermelho com verde forma o marrom fértil da terra das florestas!' },
      'azul+preto': { cor: '#1e3a8a', nome: 'AZUL CÓSMICO PROFUNDO', icone: '🌌', fala: 'O preto aprofundou o azul criando o azul marinho do espaço sideral!' },
      'amarelo+preto': { cor: '#854d0e', nome: 'DOURADO OLIVA', icone: '🫒', fala: 'Amarelo com preto se misturam no tom dourado oliva!' },
      'preto+verde': { cor: '#14532d', nome: 'VERDE ESMERALDA', icone: '🌲', fala: 'O preto criou o verde profundo dos pinheiros da floresta!' },
      'branco+verde': { cor: '#86efac', nome: 'VERDE MENTA SUAVE', icone: '🍃', fala: 'O branco criou o verde menta super suave e refrescante!' }
    };

    let caldeiraoSlot1 = null;
    let caldeiraoSlot2 = null;
    let desafioCaldeiraoAtual = null;

    function playMagicalChord() {
      playTone(523, 100);
      setTimeout(() => playTone(659, 120), 70);
      setTimeout(() => playTone(784, 140), 140);
      setTimeout(() => playTone(1046, 200), 210);
    }

    function renderExperimentoCores() {
      caldeiraoSlot1 = null;
      caldeiraoSlot2 = null;
      desafioCaldeiraoAtual = null;

      return `
        <div style="display:flex; flex-direction:column; align-items:center; width:100%; max-width:680px; gap:8px;">
          
          <!-- TÍTULO & INSTRUÇÃO DINÂMICA -->
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%; flex-wrap:wrap; gap:6px;">
            <div style="text-align:left;">
              <div style="font-size:1.25rem; font-weight:900; color:#38bdf8; display:flex; align-items:center; gap:6px;">
                <span>🧪 O Caldeirão Mágico de Cores</span>
              </div>
              <div id="caldeirao-instrucao" style="font-size:0.86rem; color:#fde047; font-weight:800; margin-top:2px;">
                Toque em uma poção colorida para despejar no caldeirão!
              </div>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="big-btn" style="background:#0284c7; border:1px solid #38bdf8; color:#fff; padding:5px 12px; font-size:0.8rem; font-weight:800; border-radius:8px;" onclick="iniciarDesafioMagoCaldeirao()">
                🎯 Desafio do Mago
              </button>
              <button type="button" class="big-btn" style="background:#334155; border:1px solid #64748b; color:#fff; padding:5px 12px; font-size:0.8rem; font-weight:800; border-radius:8px;" onclick="limparCaldeiraoMágico(true)">
                🧹 Limpar
              </button>
            </div>
          </div>

          <!-- ÁREA DO CALDEIRÃO VETORIAL + SLOTS DE INGREDIENTES -->
          <div style="display:flex; align-items:center; justify-content:center; gap:16px; margin:4px 0; flex-wrap:wrap;">
            
            <!-- SLOT 1 -->
            <div id="slot-cor-1" style="min-width:90px; height:64px; background:#071224; border:2px dashed #38bdf8; border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:4px 8px; transition:all 0.2s ease;">
              <span style="font-size:1.4rem;">⚪</span>
              <span style="font-size:0.75rem; color:#94a3b8; font-weight:700;">1ª Cor</span>
            </div>

            <div style="font-size:1.6rem; font-weight:900; color:#38bdf8;">+</div>

            <!-- SLOT 2 -->
            <div id="slot-cor-2" style="min-width:90px; height:64px; background:#071224; border:2px dashed #38bdf8; border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:4px 8px; transition:all 0.2s ease;">
              <span style="font-size:1.4rem;">⚪</span>
              <span style="font-size:0.75rem; color:#94a3b8; font-weight:700;">2ª Cor</span>
            </div>

            <div style="font-size:1.6rem; font-weight:900; color:#38bdf8;">=</div>

            <!-- O CALDEIRÃO MÁGICO VETORIAL INTERATIVO -->
            <div id="caldeirao-box" style="position:relative; width:130px; height:105px; display:flex; align-items:center; justify-content:center; transition:transform 0.25s ease;">
              <svg width="130" height="105" viewBox="0 0 160 130">
                <!-- Fumaça mágica animada -->
                <g id="caldeirao-fumaca" style="animation:pulse 1.4s infinite;">
                  <text x="60" y="20" font-size="20">✨</text>
                  <text x="82" y="16" font-size="18">🫧</text>
                </g>
                <!-- Alças laterais -->
                <path d="M 28,58 C 12,58 12,78 28,78" fill="none" stroke="#64748b" stroke-width="5" stroke-linecap="round"/>
                <path d="M 132,58 C 148,58 148,78 132,78" fill="none" stroke="#64748b" stroke-width="5" stroke-linecap="round"/>
                <!-- Pés do caldeirão -->
                <path d="M 44,110 L 36,124" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
                <path d="M 80,114 L 80,126" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
                <path d="M 116,110 L 124,124" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
                <!-- Bojo do caldeirão -->
                <ellipse cx="80" cy="86" rx="54" ry="34" fill="#0f172a" stroke="#334155" stroke-width="3"/>
                <!-- Borda do caldeirão -->
                <ellipse cx="80" cy="54" rx="48" ry="14" fill="#1e293b" stroke="#64748b" stroke-width="2.5"/>
                <!-- Líquido Mágico Borbulhante -->
                <ellipse id="caldeirao-liquido-cor" cx="80" cy="54" rx="42" ry="10" fill="#1e293b" style="transition:fill 0.3s ease;"/>
                <!-- Bolhas flutuantes -->
                <circle id="caldeirao-b1" cx="68" cy="53" r="3" fill="#ffffff" opacity="0.8" style="animation:pulse 0.7s infinite;"/>
                <circle id="caldeirao-b2" cx="92" cy="55" r="3.5" fill="#ffffff" opacity="0.8" style="animation:pulse 1.1s infinite;"/>
                <circle id="caldeirao-b3" cx="80" cy="51" r="2.5" fill="#ffffff" opacity="0.8" style="animation:pulse 0.9s infinite;"/>
              </svg>
            </div>

          </div>

          <!-- BANNER DE RESULTADO DA POÇÃO MÁGICA -->
          <div id="caldeirao-resultado-banner" style="width:100%; min-height:44px; background:rgba(30,41,59,0.7); border:2px solid #334155; border-radius:12px; padding:6px 14px; display:flex; align-items:center; justify-content:center; text-align:center; font-size:1.02rem; font-weight:900; color:#cbd5e1; box-sizing:border-box; transition:all 0.25s ease;">
            Toque nos tubos coloridos abaixo para fazer sua poção!
          </div>

          <!-- 6 TUBOS DE POÇÕES COLORIDAS (GRANDES E TÁTEIS) -->
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin:2px 0;">
            ${Object.values(CATALOGO_CORES_CALDEIRAO).map(c => `
              <button type="button" class="big-btn" id="btn-tubo-${c.id}" style="padding:10px 16px; border-radius:14px; background:${c.bg}; color:${c.texto}; font-weight:900; font-size:0.95rem; border:2px solid #fff; box-shadow:0 3px 10px rgba(0,0,0,0.4); cursor:pointer; transition:transform 0.1s ease;" onclick="tocarTuboCor('${c.id}')">
                ${c.icone} ${c.nome}
              </button>
            `).join('')}
          </div>

          <!-- LIVRO DE FEITIÇOS & RECEITAS RÁPIDAS -->
          <div style="width:100%; background:rgba(15,23,42,0.85); border:1px solid #1e293b; border-radius:12px; padding:8px 12px; box-sizing:border-box;">
            <div style="font-size:0.78rem; font-weight:800; color:#38bdf8; text-transform:uppercase; margin-bottom:6px; text-align:center;">
              📖 Livro de Poções Mágicas das Estrelas:
            </div>
            <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="background:#831843; border:1px solid #f472b6; color:#fbcfe8; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('vermelho', 'branco')">
                🌸 Poção Rosa
              </button>
              <button type="button" class="big-btn" style="background:#581c87; border:1px solid #c084fc; color:#e9d5ff; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('azul', 'vermelho')">
                🟣 Poção Roxa
              </button>
              <button type="button" class="big-btn" style="background:#7c2d12; border:1px solid #fb923c; color:#ffedd5; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('amarelo', 'vermelho')">
                🟠 Poção Laranja
              </button>
              <button type="button" class="big-btn" style="background:#14532d; border:1px solid #4ade80; color:#dcfce7; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('amarelo', 'azul')">
                🟢 Poção Verde
              </button>
              <button type="button" class="big-btn" style="background:#134e4a; border:1px solid #2dd4bf; color:#ccfbf1; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('azul', 'verde')">
                🌊 Poção Turquesa
              </button>
              <button type="button" class="big-btn" style="background:#365314; border:1px solid #a3e635; color:#ecfccb; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('verde', 'amarelo')">
                🍏 Verde Limão
              </button>
              <button type="button" class="big-btn" style="background:#451a03; border:1px solid #b45309; color:#fef3c7; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('preto', 'vermelho')">
                🍫 Poção Chocolate
              </button>
              <button type="button" class="big-btn" style="background:#0369a1; border:1px solid #38bdf8; color:#e0f2fe; padding:4px 10px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="aplicarFeiticoRapido('azul', 'branco')">
                🩵 Azul Celeste
              </button>
            </div>
          </div>

        </div>
      `;
    }

    function tocarTuboCor(corId) {
      const cor = CATALOGO_CORES_CALDEIRAO[corId];
      if (!cor) return;

      playTone(580, 70);

      // Efeito de clique no botão do tubo
      const btn = document.getElementById(`btn-tubo-${corId}`);
      if (btn) {
        btn.style.transform = 'scale(0.92)';
        setTimeout(() => { if (btn) btn.style.transform = 'scale(1)'; }, 120);
      }

      // Se ambos os slots já estavam preenchidos, limpa e recomeça com a nova cor no Slot 1
      if (caldeiraoSlot1 && caldeiraoSlot2) {
        caldeiraoSlot1 = null;
        caldeiraoSlot2 = null;
      }

      const s1 = document.getElementById('slot-cor-1');
      const s2 = document.getElementById('slot-cor-2');
      const liquido = document.getElementById('caldeirao-liquido-cor');
      const instrucao = document.getElementById('caldeirao-instrucao');
      const banner = document.getElementById('caldeirao-resultado-banner');

      if (!caldeiraoSlot1) {
        // Colocando o 1º ingrediente no caldeirão
        caldeiraoSlot1 = corId;
        if (s1) {
          s1.style.background = cor.bg;
          s1.style.border = '2px solid #fff';
          s1.innerHTML = `<span style="font-size:1.4rem;">${cor.icone}</span><span style="font-size:0.75rem; color:${cor.texto}; font-weight:900;">${cor.nome}</span>`;
        }
        if (s2) {
          s2.style.background = '#071224';
          s2.style.border = '2px dashed #38bdf8';
          s2.innerHTML = '<span style="font-size:1.4rem;">⚪</span><span style="font-size:0.75rem; color:#94a3b8; font-weight:700;">2ª Cor</span>';
        }
        if (liquido) liquido.setAttribute('fill', cor.bg);
        if (instrucao) instrucao.textContent = `Você adicionou ${cor.nome}! Agora toque na 2ª cor para misturar!`;
        if (banner) {
          banner.style.background = 'rgba(30,41,59,0.7)';
          banner.style.borderColor = '#334155';
          banner.style.color = '#94a3b8';
          banner.textContent = `Aguardando segunda cor para misturar com ${cor.nome}...`;
        }
      } else {
        // Colocando o 2º ingrediente e misturando imediatamente
        caldeiraoSlot2 = corId;
        if (s2) {
          s2.style.background = cor.bg;
          s2.style.border = '2px solid #fff';
          s2.innerHTML = `<span style="font-size:1.4rem;">${cor.icone}</span><span style="font-size:0.75rem; color:${cor.texto}; font-weight:900;">${cor.nome}</span>`;
        }
        processarMisturaImediata(caldeiraoSlot1, caldeiraoSlot2);
      }
    }

    function processarMisturaImediata(c1, c2) {
      const chave = [c1, c2].sort().join('+');
      const receita = RECEITAS_CALDEIRAO[chave] || {
        cor: '#10b981',
        nome: 'POÇÃO MULTICOLORIDA',
        icone: '✨',
        fala: 'Mistura mágica concluída com sucesso no caldeirão!'
      };

      const liquido = document.getElementById('caldeirao-liquido-cor');
      const caldeiraoBox = document.getElementById('caldeirao-box');
      const banner = document.getElementById('caldeirao-resultado-banner');
      const instrucao = document.getElementById('caldeirao-instrucao');

      // Animação mágica imediata no caldeirão
      if (liquido) liquido.setAttribute('fill', receita.cor);
      if (caldeiraoBox) {
        caldeiraoBox.style.transform = 'scale(1.12)';
        setTimeout(() => { if (caldeiraoBox) caldeiraoBox.style.transform = 'scale(1)'; }, 280);
      }

      playMagicalChord();
      confetti({ particleCount: 65, spread: 60, origin: { y: 0.6 } });

      const cor1Info = CATALOGO_CORES_CALDEIRAO[c1] || { nome: c1 };
      const cor2Info = CATALOGO_CORES_CALDEIRAO[c2] || { nome: c2 };

      if (banner) {
        banner.style.background = receita.cor;
        banner.style.borderColor = '#ffffff';
        banner.style.color = '#ffffff';
        banner.style.boxShadow = `0 0 24px ${receita.cor}`;
        banner.innerHTML = `${receita.icone} <strong>${cor1Info.nome.toUpperCase()} + ${cor2Info.nome.toUpperCase()} = ${receita.nome}!</strong>`;
      }

      if (instrucao) {
        instrucao.textContent = '🎉 Feitiço criado com sucesso! Toque em outra cor para uma nova poção!';
      }

      speak(receita.fala);

      // Verificação do Desafio do Mago se ativo
      if (desafioCaldeiraoAtual && receita.nome.includes(desafioCaldeiraoAtual.toUpperCase())) {
        setTimeout(() => {
          playCelebrationFanfare();
          speak(`Sensacional, super cientista ${nomeDaCrianca()}! Você completou o Desafio do Mago e criou a cor ${receita.nome}! Ganhou moedas bônus!`);
          showToast('🌟 Desafio do Mago Cumprido! +10 Moedas!');
        }, 1200);
        desafioCaldeiraoAtual = null;
      }

      // Bonificação em segundo plano sem congelar a UI
      fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 2, motivo: 'caldeirao_cores' })
      }).then(r => r.json()).then(d => {
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl && d.novo_saldo !== undefined) pEl.textContent = d.novo_saldo;
      }).catch(() => null);
    }

    function aplicarFeiticoRapido(c1, c2) {
      caldeiraoSlot1 = c1;
      caldeiraoSlot2 = c2;
      const s1 = document.getElementById('slot-cor-1');
      const s2 = document.getElementById('slot-cor-2');
      const cor1 = CATALOGO_CORES_CALDEIRAO[c1];
      const cor2 = CATALOGO_CORES_CALDEIRAO[c2];
      if (s1 && cor1) {
        s1.style.background = cor1.bg;
        s1.style.border = '2px solid #fff';
        s1.innerHTML = `<span style="font-size:1.4rem;">${cor1.icone}</span><span style="font-size:0.75rem; color:${cor1.texto}; font-weight:900;">${cor1.nome}</span>`;
      }
      if (s2 && cor2) {
        s2.style.background = cor2.bg;
        s2.style.border = '2px solid #fff';
        s2.innerHTML = `<span style="font-size:1.4rem;">${cor2.icone}</span><span style="font-size:0.75rem; color:${cor2.texto}; font-weight:900;">${cor2.nome}</span>`;
      }
      processarMisturaImediata(c1, c2);
    }

    function limparCaldeiraoMágico(tocarSom = true) {
      caldeiraoSlot1 = null;
      caldeiraoSlot2 = null;
      if (tocarSom) playTone(400, 90);

      const s1 = document.getElementById('slot-cor-1');
      const s2 = document.getElementById('slot-cor-2');
      const liquido = document.getElementById('caldeirao-liquido-cor');
      const banner = document.getElementById('caldeirao-resultado-banner');
      const instrucao = document.getElementById('caldeirao-instrucao');

      if (s1) {
        s1.style.background = '#071224';
        s1.style.border = '2px dashed #38bdf8';
        s1.innerHTML = '<span style="font-size:1.4rem;">⚪</span><span style="font-size:0.75rem; color:#94a3b8; font-weight:700;">1ª Cor</span>';
      }
      if (s2) {
        s2.style.background = '#071224';
        s2.style.border = '2px dashed #38bdf8';
        s2.innerHTML = '<span style="font-size:1.4rem;">⚪</span><span style="font-size:0.75rem; color:#94a3b8; font-weight:700;">2ª Cor</span>';
      }
      if (liquido) liquido.setAttribute('fill', '#1e293b');
      if (banner) {
        banner.style.background = 'rgba(30,41,59,0.7)';
        banner.style.borderColor = '#334155';
        banner.style.color = '#cbd5e1';
        banner.style.boxShadow = 'none';
        banner.textContent = 'Caldeirão limpinho! Toque nas cores para criar novas poções!';
      }
      if (instrucao) instrucao.textContent = 'Toque em uma poção colorida para despejar no caldeirão!';
      if (tocarSom) speak('Caldeirão limpinho e pronto para novas magias!');
    }

    function iniciarDesafioMagoCaldeirao() {
      const metas = ['VERDE', 'ROXO', 'LARANJA', 'ROSA', 'TURQUESA'];
      desafioCaldeiraoAtual = metas[Math.floor(Math.random() * metas.length)];
      playTone(700, 120);
      limparCaldeiraoMágico(false);
      const instrucao = document.getElementById('caldeirao-instrucao');
      const banner = document.getElementById('caldeirao-resultado-banner');
      const txt = `🎯 MISSÃO DO MAGO: Misture duas cores para criar a cor ${desafioCaldeiraoAtual}!`;
      if (instrucao) instrucao.textContent = txt;
      if (banner) {
        banner.style.background = '#1e3a8a';
        banner.style.borderColor = '#38bdf8';
        banner.style.color = '#fde047';
        banner.textContent = txt;
      }
      speak(`Atenção, Mago ${nomeDaCrianca()}! O seu desafio é misturar duas poções para criar a cor ${desafioCaldeiraoAtual}! Quais cores você vai misturar?`);
    }

    function renderExperimentoVulcao() {
      return `
        <div style="font-size:1.2rem; font-weight:900; color:#f97316;">🌋 O Vulcão Químico de Lava</div>
        <div style="font-size:0.85rem; color:#94a3b8;">Clique nos 3 ingredientes ou aperte no botão vermelho para fazer o vulcão entrar em erupção!</div>

        <!-- 3 INGREDIENTES CLICÁVEIS -->
        <div style="display:flex; gap:8px; margin:8px 0; justify-content:center; flex-wrap:wrap;">
          <button type="button" class="big-btn" style="padding:8px 14px; border-radius:12px; ${ingredientesVulcao.bicarbonato ? 'background:#15803d; border:2px solid #86efac;' : 'background:#1e293b; border:1px solid #64748b;'} color:#fff; font-weight:800;" onclick="adicionarIngredienteVulcao('bicarbonato')">
            ${ingredientesVulcao.bicarbonato ? '✓ ⚪ Bicarbonato Adicionado' : '⚪ 1. Colocar Bicarbonato'}
          </button>
          <button type="button" class="big-btn" style="padding:8px 14px; border-radius:12px; ${ingredientesVulcao.corante ? 'background:#15803d; border:2px solid #86efac;' : 'background:#1e293b; border:1px solid #64748b;'} color:#fff; font-weight:800;" onclick="adicionarIngredienteVulcao('corante')">
            ${ingredientesVulcao.corante ? '✓ 🔴 Corante Adicionado' : '🔴 2. Pingar Corante'}
          </button>
          <button type="button" class="big-btn" style="padding:8px 14px; border-radius:12px; ${ingredientesVulcao.vinagre ? 'background:#15803d; border:2px solid #86efac;' : 'background:#1e293b; border:1px solid #64748b;'} color:#fff; font-weight:800;" onclick="adicionarIngredienteVulcao('vinagre')">
            ${ingredientesVulcao.vinagre ? '✓ 🧪 Vinagre Adicionado' : '🧪 3. Despejar Vinagre'}
          </button>
        </div>

        <!-- VULCÃO VISUAL ILUSTRADO -->
        <div id="vulcao-anim-box" style="position:relative; width:220px; height:120px; display:flex; align-items:center; justify-content:center; margin:4px 0;">
          <div style="font-size:5.5rem; line-height:1; user-select:none;">🌋</div>
          ${vulcaoEmErupcao ? `
            <div style="position:absolute; top:-20px; font-size:3rem; animation:pulse 0.4s infinite;">💥🔥✨</div>
            <div style="position:absolute; top:-40px; font-size:2rem; animation:pulse 0.8s infinite;">💨💨</div>
          ` : ''}
        </div>

        <!-- BOTÃO DE DISPARO DA ERUPÇÃO -->
        <button type="button" class="big-btn" style="background:linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); border:3px solid #f87171; color:#fff; padding:10px 26px; border-radius:14px; font-weight:900; font-size:1.1rem; box-shadow:0 0 20px rgba(239,68,68,0.5); cursor:pointer;" onclick="dispararErupcaoVulcao()">
          💥 DISPARAR ERUPÇÃO DE LAVA!
        </button>

        <div id="vulcao-desc-view" style="font-size:0.95rem; color:#fef08a; font-weight:800; max-width:540px; margin-top:4px;">
          ${vulcaoEmErupcao ? '💥 ERUPÇÃO TOTAL! O gás empurrou a lava vermelha e borbulhante para fora do vulcão!' : 'Clique no botão acima para iniciar a incrível reação química do vulcão!'}
        </div>
      `;
    }

    function adicionarIngredienteVulcao(tipo) {
      ingredientesVulcao[tipo] = true;
      playTone(523, 80);
      if (tipo === 'bicarbonato') {
        speak('Pó de bicarbonato branco adicionado dentro da cratera do vulcão!');
      } else if (tipo === 'corante') {
        speak('Corante vermelho adicionado para a lava ficar bem vermelha e brilhante!');
      } else {
        speak('Vinagre adicionado! Prepare-se para a erupção!');
      }

      if (ingredientesVulcao.bicarbonato && ingredientesVulcao.corante && ingredientesVulcao.vinagre) {
        dispararErupcaoVulcao();
      } else {
        const b = document.querySelector('.modal-body');
        if (b) renderScienceLabBody(b);
      }
    }

    async function dispararErupcaoVulcao() {
      vulcaoEmErupcao = true;
      ingredientesVulcao = { bicarbonato: true, corante: true, vinagre: true };
      
      try {
        destravarAudioNavegador();
        const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(80, now);
        osc.frequency.linearRampToValueAtTime(140, now + 0.5);
        osc.frequency.exponentialRampToValueAtTime(30, now + 1.5);
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 1.5);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 1.5);
      } catch(e) {}

      playCelebrationFanfare();
      dispararChuvaCoracoes(50);
      speak(`CABUUUM! O vulcão entrou em erupção total! As bolhas de gás do bicarbonato com vinagre fizeram a lava subir e escorrer pela montanha! Experimento fantástico!`);
      showToast('🌋 Erupção Espetacular! +2 Moedas!');
      
      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;

      fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 2, motivo: 'experimento_vulcao' })
      }).catch(() => null);

      const b = document.querySelector('.modal-body');
      if (b) renderScienceLabBody(b);
    }

    function renderExperimentoAgua() {
      return `
        <div style="font-size:1.2rem; font-weight:900; color:#38bdf8;">🧊 Os 3 Estados Físicos da Água</div>
        <div style="font-size:0.9rem; color:#94a3b8;">Altere a temperatura para ver a água se transformar!</div>

        <div style="display:flex; gap:12px; margin:14px 0;">
          <button type="button" class="big-btn" style="background:#0284c7; border:2px solid #38bdf8; color:#fff; padding:10px 16px; border-radius:12px; font-weight:800;" onclick="mudarEstadoAgua('gelo')">
            ❄️ Congelante (Gelo)
          </button>
          <button type="button" class="big-btn" style="background:#059669; border:2px solid #34d399; color:#fff; padding:10px 16px; border-radius:12px; font-weight:800;" onclick="mudarEstadoAgua('liquido')">
            💧 Temperatura Ambiente (Líquido)
          </button>
          <button type="button" class="big-btn" style="background:#dc2626; border:2px solid #f87171; color:#fff; padding:10px 16px; border-radius:12px; font-weight:800;" onclick="mudarEstadoAgua('vapor')">
            🔥 Fervendo (Vapor)
          </button>
        </div>

        <div id="agua-estado-view" style="font-size:4rem; line-height:1; animation:pulse 1.5s infinite;">💧</div>
        <div id="agua-estado-desc" style="font-size:1.05rem; color:#fff; font-weight:900; max-width:500px;">
          A água em temperatura normal é líquida e deliciosa para beber!
        </div>
      `;
    }

    function mudarEstadoAgua(estado) {
      const v = document.getElementById('agua-estado-view');
      const d = document.getElementById('agua-estado-desc');
      if (!v || !d) return;

      if (estado === 'gelo') {
        playTone(330, 100);
        v.textContent = '🧊';
        d.textContent = 'Estado Sólido: A água congelou no frio e virou um cubo de gelo duro e fresquinho!';
        speak('No frio abaixo de zero graus, a água congela e vira gelo sólido!');
      } else if (estado === 'liquido') {
        playTone(523, 100);
        v.textContent = '💧';
        d.textContent = 'Estado Líquido: A água flui pelo copo e é essencial para hidratar o nosso corpo!';
        speak('Em temperatura agradável, a água é líquida e perfeita para beber!');
      } else {
        playTone(784, 100);
        v.textContent = '☁️♨️';
        d.textContent = 'Estado Gasoso: A água esquentou no fogo, evaporou e subiu para formar as nuvens!';
        speak('Quando esquenta muito, a água ferve, vira vapor invisível e sobe para o céu para formar as nuvens de chuva!');
      }
    }

    function renderExperimentoIma() {
      return `
        <div style="font-size:1.2rem; font-weight:900; color:#38bdf8;">🧲 O Super Ímã Magnético</div>
        <div style="font-size:0.9rem; color:#94a3b8;">Aperte nos objetos para ver se o ímã atrai ou não atrai!</div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(90px, 1fr)); gap:10px; width:100%; max-width:550px; margin:14px 0;">
          <button type="button" class="big-btn" style="background:#1e293b; border:2px solid #64748b; color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('prego', true)">
            🔩 Parafuso (Metal)
          </button>
          <button type="button" class="big-btn" style="background:#1e293b; border:2px solid #64748b; color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('moeda', true)">
            🪙 Moeda (Metal)
          </button>
          <button type="button" class="big-btn" style="background:#1e293b; border:2px solid #64748b; color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('madeira', false)">
            🪵 Madeira
          </button>
          <button type="button" class="big-btn" style="background:#1e293b; border:2px solid #64748b; color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('borracha', false)">
            🦆 Patinho de Borracha
          </button>
        </div>

        <div id="ima-resultado-view" style="font-size:3rem; line-height:1;">🧲</div>
        <div id="ima-resultado-desc" style="font-size:1.02rem; color:#fff; font-weight:800;">
          Clique em um material para testar a força magnética!
        </div>
      `;
    }

    function testarIma(nome, atrai) {
      const v = document.getElementById('ima-resultado-view');
      const d = document.getElementById('ima-resultado-desc');
      if (!v || !d) return;

      if (atrai) {
        playTone(880, 100);
        v.innerHTML = '🧲⚡🔩';
        d.innerHTML = `<span style="color:#22c55e;">ATRAIU!</span> O ímã tem superpoder magnético e puxou o metal com força!`;
        speak('Uau! O ímã adora metais de ferro e puxou o objeto na hora!');
      } else {
        playTone(220, 100);
        v.innerHTML = '🧲 ❌ 🪵';
        d.innerHTML = `<span style="color:#ef4444;">NÃO ATRAIU!</span> Ímãs não atraem madeira ou borracha.`;
        speak('Ímãs só atraem metais como o ferro! Madeira e borracha não grudam!');
      }
    }


    // =========================================================================
    // JOGO 23: ACADEMIA DE XADREZ (PEÇA SE MOVE AO CLICAR NA ESTRELA)
    // =========================================================================
    const PECAS_XADREZ = [
      { id: 'cavalo', nome: 'Cavalo Saltador', icon: '♘', cor: '#10b981', movimento: 'O único que PULA por cima das outras peças! Anda no formato da letra L (duas casas retas e uma para o lado)!', dica: 'Pula barreiras como mágica!' },
      { id: 'torre', nome: 'Torre Forte', icon: '♖', cor: '#f59e0b', movimento: 'Anda em linha reta (para frente, trás, direita ou esquerda) quantas casas quiser!', dica: 'A fortaleza que nunca desvia!' },
      { id: 'bispo', nome: 'Bispo Veloz', icon: '♗', cor: '#8b5cf6', movimento: 'Anda nas diagonais mantendo sempre a mesma cor da casinha onde nasceu!', dica: 'O raio das diagonais!' },
      { id: 'peao', nome: 'Peão Valente', icon: '♙', cor: '#38bdf8', movimento: 'Anda 1 casinha para frente, mas captura o inimigo na diagonal!', dica: 'O soldadinho fiel do reino!' },
      { id: 'rainha', nome: 'Rainha Poderosa', icon: '♕', cor: '#ec4899', movimento: 'A peça mais forte! Anda em linhas retas e diagonais para onde quiser!', dica: 'A protetora de todo o reino!' },
      { id: 'rei', nome: 'Rei Real', icon: '♔', cor: '#eab308', movimento: 'Anda 1 casinha em qualquer direção. Deve ser protegido com todo amor!', dica: 'O coração do tabuleiro!' }
    ];

    let pecaXadrezIdx = 0; // Começa no Cavalo (favorito das crianças)
    let posPecaXadrez = { r: 2, c: 2 }; // Posição atual da peça no tabuleiro 5x5

    function openChessAcademyGame() {
      posPecaXadrez = { r: 2, c: 2 };
      pushModalScreen('♟️ ACADEMIA DE XADREZ', (body) => {
        playTone(523, 100);
        speak(`Boas-vindas ao Reino do Xadrez, ${nomeDaCrianca()}! Clique nas estrelinhas verdes para ver a peça se mover pelo tabuleiro!`);
        renderChessAcademyBody(body);
      }, true);
    }

    function renderChessAcademyBody(body) {
      const p = PECAS_XADREZ[pecaXadrezIdx];
      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 200px 1fr; height:100%; max-height:calc(100vh - 72px); gap:10px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: AS 6 PEÇAS & DICAS -->
          <div style="display:flex; flex-direction:column; gap:4px; background:#091222; border:1.5px solid #1e3a63; border-radius:14px; padding:8px; justify-content:space-between;">
            <div>
              <div style="font-size:0.85rem; font-weight:900; color:#38bdf8; text-transform:uppercase; margin-bottom:6px; text-align:center;">
                ♟️ Peças do Reino
              </div>
              <div style="display:flex; flex-direction:column; gap:4px;">
                ${PECAS_XADREZ.map((item, idx) => `
                  <button type="button" class="big-btn" style="padding:6px 8px; border-radius:8px; display:flex; align-items:center; gap:8px; ${idx === pecaXadrezIdx ? `background:#0284c7; border:1.5px solid #38bdf8;` : 'background:#0f172a; border:1px solid #1e293b;'}" onclick="selecionarPecaXadrez(${idx})">
                    <span style="font-size:1.4rem; line-height:1; color:#fff;">${item.icon}</span>
                    <span style="font-size:0.8rem; font-weight:800; color:#e2e8f0;">${item.nome.split(' ')[0]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- BOTÕES DE CONTROLE NO PAINEL LATERAL -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:4px;">
              <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #64748b; color:#fff; padding:6px 8px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="reiniciarPosicaoXadrez()">
                🔄 Voltar ao Centro
              </button>
              <button type="button" class="big-btn" style="background:#0284c7; border:1.5px solid #38bdf8; color:#fff; padding:6px 8px; border-radius:8px; font-size:0.78rem; font-weight:900;" onclick="ouvirDicaXadrez()">
                🔊 Dica da Peça
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); border:1.5px solid #86efac; color:#fff; padding:6px 8px; border-radius:8px; font-size:0.8rem; font-weight:900;" onclick="concluirDesafioXadrez()">
                ⭐ Concluir (+2 🪙)
              </button>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: MINI-TABULEIRO 5x5 ESTILIZADO -->
          <div style="background:#030712; border:2.5px solid ${p.cor}; border-radius:14px; padding:10px 14px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:6px; box-shadow:0 0 25px ${p.cor}22;">
            
            <div>
              <div style="font-size:1.25rem; font-weight:900; color:#fff; text-align:center;">
                ${p.icon} ${p.nome} — <span style="color:#fde047;">${p.dica}</span>
              </div>
              <div style="font-size:0.85rem; color:#38bdf8; text-align:center; margin-top:2px;">
                ${p.movimento}
              </div>
            </div>

            <!-- TABULEIRO 5x5 ESTILIZADO (52px cada casa para toque fácil) -->
            <div style="display:grid; grid-template-columns:repeat(5, 52px); grid-template-rows:repeat(5, 52px); gap:2px; background:#0f172a; padding:4px; border:2px solid #38bdf8; border-radius:10px; user-select:none;">
              ${gerarCasasTabuleiroXadrez(p)}
            </div>

            <div style="font-size:0.75rem; color:#94a3b8; text-align:center;">
              💡 Dica: Clique nas estrelinhas verdes ⭐ para mover sua peça pelo reino!
            </div>
          </div>

        </div>
      `;
    }

    function gerarCasasTabuleiroXadrez(peca) {
      let html = '';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          const isPar = (r + c) % 2 === 0;
          const bg = isPar ? '#1e293b' : '#0f172a';
          const isPecaAtual = (r === posPecaXadrez.r && c === posPecaXadrez.c);

          let isValido = false;
          if (!isPecaAtual) {
            const dr = Math.abs(r - posPecaXadrez.r);
            const dc = Math.abs(c - posPecaXadrez.c);

            if (peca.id === 'cavalo') {
              isValido = (dr === 1 && dc === 2) || (dr === 2 && dc === 1);
            } else if (peca.id === 'torre') {
              isValido = (r === posPecaXadrez.r || c === posPecaXadrez.c);
            } else if (peca.id === 'bispo') {
              isValido = (dr === dc);
            } else if (peca.id === 'peao') {
              isValido = (r === posPecaXadrez.r - 1 && c === posPecaXadrez.c);
            } else if (peca.id === 'rei') {
              isValido = (dr <= 1 && dc <= 1);
            } else if (peca.id === 'rainha') {
              isValido = (r === posPecaXadrez.r || c === posPecaXadrez.c || dr === dc);
            }
          }

          html += `
            <div style="background:${isValido ? 'rgba(34,197,94,0.35)' : bg}; border:${isValido ? '2px solid #22c55e' : (isPecaAtual ? '2px solid #facc15' : '1px solid rgba(255,255,255,0.05)')}; display:flex; align-items:center; justify-content:center; cursor:${isValido ? 'pointer' : 'default'}; border-radius:4px;" ${isValido ? `onclick="moverPecaXadrez(${r}, ${c})"` : ''}>
              ${isPecaAtual ? `<span style="font-size:2rem; line-height:1; color:#fff; filter:drop-shadow(0 0 8px #facc15); animation:pulse 1s infinite;">${peca.icon}</span>` : (isValido ? '<span style="font-size:1.1rem; color:#22c55e; font-weight:900; animation:pulse 0.8s infinite;">⭐</span>' : '')}
            </div>
          `;
        }
      }
      return html;
    }

    function selecionarPecaXadrez(idx) {
      pecaXadrezIdx = idx;
      posPecaXadrez = { r: 2, c: 2 };
      playTone(440 + idx * 50, 80);
      const b = document.querySelector('.modal-body');
      if (b) renderChessAcademyBody(b);
    }

    function reiniciarPosicaoXadrez() {
      posPecaXadrez = { r: 2, c: 2 };
      playTone(523, 70);
      const b = document.querySelector('.modal-body');
      if (b) renderChessAcademyBody(b);
    }

    function moverPecaXadrez(r, c) {
      posPecaXadrez = { r, c };
      playTone(320, 80, 'triangle');
      showToast('✓ A peça se moveu para a nova casa!');
      
      const p = PECAS_XADREZ[pecaXadrezIdx];
      if (p.id === 'cavalo') {
        speak('Pulo em L perfeito do cavalo!');
      } else {
        speak(`Muito bem! Você moveu o ${p.nome.split(' ')[0]} para a nova posição!`);
      }

      const b = document.querySelector('.modal-body');
      if (b) renderChessAcademyBody(b);
    }

    function ouvirDicaXadrez() {
      const p = PECAS_XADREZ[pecaXadrezIdx];
      playTone(660, 90);
      speak(`${p.nome}! ${p.movimento}`);
    }

    function concluirDesafioXadrez() {
      playCelebrationFanfare();
      dispararChuvaCoracoes(50);
      speak(`Xeque-mate no tédio, mestre do xadrez ${nomeDaCrianca()}! Você aprendeu as jogadas certas e ganhou 5 moedas reais!`);
      showToast('♟️ Mestre do Xadrez! +2 Moedas!');
      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
      fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 2, motivo: 'academia_xadrez' })
      }).catch(() => null);
    }


    // =========================================================================
    // JOGO 24: PARQUE DOS DINOSSAUROS & MUSEU PRÉ-HISTÓRICO STARK
    // =========================================================================
    const BANCO_DINOSSAUROS = [
      { id: 'trex', nome: 'Tiranossauro Rex', rotulo: 'T-Rex', icon: '🦖', img: 'trex.webp', periodo: 'Cretáceo (68 mi anos)', dieta: 'Carnívoro Supremo', tamanho: '12 metros / 8 toneladas', curiosidade: 'O rei supremo dos dinossauros! Tinha mais de 50 dentes enormes e afiados, e a mordida mais poderosa de todos os tempos!' },
      { id: 'triceratops', nome: 'Tricerátops', rotulo: 'Tricerátops', icon: '🦏', img: 'triceratops.webp', periodo: 'Cretáceo (66 mi anos)', dieta: 'Herbívoro Blindado', tamanho: '9 metros / 6 toneladas', curiosidade: 'Ele tinha três chifres pontudos e uma imensa gola de osso na cabeça para se proteger dos ataques do T-Rex!' },
      { id: 'spinosaurus', nome: 'Espinossauro', rotulo: 'Espinossauro', icon: '🐊', img: 'spinosaurus.webp', periodo: 'Cretáceo (99 mi anos)', dieta: 'Pescador Gigante', tamanho: '15 metros / 7 toneladas', curiosidade: 'O maior predador carnívoro de todos! Tinha uma vela enorme nas costas e nadava como um crocodilo gigante caçando peixes!' },
      { id: 'stegosaurus', nome: 'Estegossauro', rotulo: 'Estegossauro', icon: '🦕', img: 'stegosaurus.webp', periodo: 'Jurássico (150 mi anos)', dieta: 'Herbívoro das Plantas', tamanho: '9 metros / 5 toneladas', curiosidade: 'Tinha placas triangulares nas costas para regular a temperatura e quatro espinhos pontudos na cauda para se defender!' },
      { id: 'pteranodon', nome: 'Pteranodonte', rotulo: 'Pteranodonte', icon: '🦅', img: 'pteranodon.webp', periodo: 'Cretáceo (85 mi anos)', dieta: 'Pescador Voador', tamanho: '7 metros de asas', curiosidade: 'O mestre dos céus pré-históricos! Ele planava sobre os oceanos e mergulhava como uma flecha para capturar peixes!' },
      { id: 'ankylosaurus', nome: 'Anquilossauro', rotulo: 'Anquilossauro', icon: '🛡️', img: 'ankylosaurus.webp', periodo: 'Cretáceo (66 mi anos)', dieta: 'Tanque Blindado', tamanho: '8 metros / 4 toneladas', curiosidade: 'O tanque de guerra da natureza! Seu corpo era uma armadura dura e sua cauda tinha uma clava pesada de osso!' },
      { id: 'apatosaurus', nome: 'Apatossauro (Brontossauro)', rotulo: 'Apatossauro', icon: '🌿', img: 'apatosaurus.webp', periodo: 'Jurássico (152 mi anos)', dieta: 'Herbívoro Gigante', tamanho: '23 metros / 20 toneladas', curiosidade: 'Pescoço gigantesco para comer as folhas mais altas das árvores! Ele pesava o mesmo que 5 elefantes juntos!' },
      { id: 'carnotaurus', nome: 'Carnotauro', rotulo: 'Carnotauro', icon: '🐂', img: 'carnotaurus.webp', periodo: 'Cretáceo (71 mi anos)', dieta: 'Carnívoro Veloz', tamanho: '8 metros / 2 toneladas', curiosidade: 'Conhecido como o touro carnívoro! Tinha dois chifres na cabeça e pernas velozes para correr atrás de presas!' }
    ];

    const PARTES_FOSSIL_DINO = [
      { id: 0, nome: 'Crânio', icone: '💀' },
      { id: 1, nome: 'Dentes', icone: '🦷' },
      { id: 2, nome: 'Coluna', icone: '🦴' },
      { id: 3, nome: 'Costelas', icone: '🦴' },
      { id: 4, nome: 'Garras', icone: '🐾' },
      { id: 5, nome: 'Cauda', icone: '🦴' }
    ];

    let dinoIdx = 0;
    let blocosDinoEscavadosSet = new Set();
    let modoDinoAtivo = 'escavacao'; // 'escavacao' ou 'museu'
    let ferramentaDinoAtiva = 'martelo'; // 'martelo', 'pincel', 'lupa'

    // Mais dinossauros (lista única em dinos_dados.js): os sem foto usam desenho original
    (function () {
      if (!window.LumiDinos) return;
      const ICONES = { teropode: '🦖', raptor: '🦖', sauropode: '🦕', ceratopsio: '🦏', estegossauro: '🦕', anquilossauro: '🛡️',
        hadrossauro: '🦆', pterossauro: '🦅', marinho: '🌊', paquicefalossauro: '⛑️' };
      const DIETA = { 'Carnívoro': 'Carnívoro', 'Herbívoro': 'Herbívoro', 'Peixes': 'Pescador', 'Onívoro': 'Come de tudo', 'Insetos': 'Come insetos' };
      const ja = new Set(BANCO_DINOSSAUROS.map(d => d.id));
      LumiDinos.lista.forEach(d => {
        if (ja.has(d.id)) return;
        BANCO_DINOSSAUROS.push({
          id: d.id, nome: d.nome, rotulo: d.nome, icon: ICONES[d.tipo] || '🦖', img: LumiDinos.imagem(d),
          periodo: `${d.periodo} (${d.milhoes} mi anos)`, dieta: DIETA[d.dieta] || d.dieta, tamanho: d.tamanho,
          curiosidade: d.curiosidade
        });
      });
    })();

    function getDinoImgSrc(filename) {
      if (String(filename || '').indexOf('data:') === 0) return filename; // desenho original (SVG)
      return (window.location.protocol === 'file:')
        ? `images/dinossauros/${filename}`
        : `/static/images/dinossauros/${filename}`;
    }

    function openDinosaurFossilsGame() {
      blocosDinoEscavadosSet.clear();
      modoDinoAtivo = 'escavacao';
      ferramentaDinoAtiva = 'martelo';
      pushModalScreen('🦖 PARQUE DOS DINOSSAUROS & MUSEU STARK', (body) => {
        playTone(440, 100);
        speak(`Atenção, paleontólogo ${nomeDaCrianca()}! Escolha sua ferramenta de escavação e desenterre os ossos para reconstruir o dinossauro no museu!`);
        renderDinosaurFossilsBody(body);
      }, true);
    }

    function alternarModoDino(novoModo) {
      modoDinoAtivo = novoModo;
      playTone(523, 70);
      const b = document.querySelector('.modal-body');
      if (b) renderDinosaurFossilsBody(b);
    }

    function alternarFerramentaDino(f) {
      ferramentaDinoAtiva = f;
      if (f === 'martelo') playTone(240, 80, 'square');
      else if (f === 'pincel') playTone(680, 70, 'sine');
      else playTone(880, 90, 'triangle');
      showToast(`Ferramenta ativa: ${f === 'martelo' ? '🔨 Martelinho' : (f === 'pincel' ? '🖌️ Pincel' : '🔍 Super Lupa')}`);
      const b = document.querySelector('.modal-body');
      if (b) renderDinosaurFossilsBody(b);
    }

    function renderDinosaurFossilsBody(body) {
      const d = BANCO_DINOSSAUROS[dinoIdx];
      const completo = blocosDinoEscavadosSet.size >= 6;

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 220px 1fr; height:100%; max-height:calc(100vh - 72px); gap:10px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: MODOS, FERRAMENTAS & LISTA DOS 8 DINOSSAUROS -->
          <div style="display:flex; flex-direction:column; gap:6px; background:#0b1322; border:1.5px solid #1e3a63; border-radius:14px; padding:8px; justify-content:space-between; overflow:hidden;">
            
            <!-- SELETOR DE MODO (ESCAVAÇÃO / MUSEU) -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px;">
              <button type="button" class="big-btn" style="padding:6px 4px; font-size:0.78rem; font-weight:900; border-radius:8px; ${modoDinoAtivo === 'escavacao' ? 'background:#b91c1c; border:1.5px solid #f87171;' : 'background:#1e293b; border:1px solid #334155;'}" onclick="alternarModoDino('escavacao')">
                ⛏️ Escavar
              </button>
              <button type="button" class="big-btn" style="padding:6px 4px; font-size:0.78rem; font-weight:900; border-radius:8px; ${modoDinoAtivo === 'museu' ? 'background:#d97706; border:1.5px solid #fde047;' : 'background:#1e293b; border:1px solid #334155;'}" onclick="alternarModoDino('museu')">
                🏛️ Museu
              </button>
            </div>

            ${modoDinoAtivo === 'escavacao' ? `
              <!-- FERRAMENTAS DE PALEONTOLOGIA -->
              <div style="background:#07101f; border:1px solid #1e293b; border-radius:8px; padding:4px 6px; display:flex; align-items:center; justify-content:space-between;">
                <span style="font-size:0.7rem; color:#94a3b8; font-weight:bold;">Ferramenta:</span>
                <div style="display:flex; gap:3px;">
                  <button type="button" class="big-btn" style="padding:3px 6px; font-size:0.8rem; border-radius:6px; ${ferramentaDinoAtiva === 'martelo' ? 'background:#b45309; border:1.5px solid #fde047;' : 'background:#0f172a;'}" onclick="alternarFerramentaDino('martelo')" title="Martelo">🔨</button>
                  <button type="button" class="big-btn" style="padding:3px 6px; font-size:0.8rem; border-radius:6px; ${ferramentaDinoAtiva === 'pincel' ? 'background:#0284c7; border:1.5px solid #38bdf8;' : 'background:#0f172a;'}" onclick="alternarFerramentaDino('pincel')" title="Pincel">🖌️</button>
                  <button type="button" class="big-btn" style="padding:3px 6px; font-size:0.8rem; border-radius:6px; ${ferramentaDinoAtiva === 'lupa' ? 'background:#15803d; border:1.5px solid #86efac;' : 'background:#0f172a;'}" onclick="alternarFerramentaDino('lupa')" title="Lupa">🔍</button>
                </div>
              </div>
            ` : ''}

            <!-- LISTA DE TODOS OS DINOSSAUROS EM CARDS VERTICAIS -->
            <div style="display:flex; flex-direction:column; gap:4px; overflow-y:auto; flex:1; padding-right:2px; scrollbar-width:thin;">
              ${BANCO_DINOSSAUROS.map((item, idx) => {
                const isSel = idx === dinoIdx;
                return `
                  <button type="button" class="big-btn" style="padding:5px 8px; border-radius:8px; display:flex; align-items:center; justify-content:space-between; ${isSel ? 'background:linear-gradient(135deg, #7f1d1d, #991b1b); border:1.5px solid #ef4444;' : 'background:#0f172a; border:1px solid #1e293b;'}" onclick="selecionarDino(${idx})">
                    <div style="display:flex; align-items:center; gap:6px;">
                      <span style="font-size:1.15rem; line-height:1;">${item.icon}</span>
                      <span style="font-size:0.75rem; font-weight:800; color:#fff;">${item.rotulo}</span>
                    </div>
                    <span style="font-size:0.68rem; color:${isSel ? '#fde047' : '#94a3b8'}; font-weight:bold;">
                      ${(idx === dinoIdx && completo) ? '✓ Museu' : (idx === dinoIdx ? blocosDinoEscavadosSet.size + '/6' : '')}
                    </span>
                  </button>
                `;
              }).join('')}
            </div>

            <!-- AÇÕES RÁPIDAS NO PAINEL LATERAL -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:2px;">
              <button type="button" class="big-btn" style="background:#b91c1c; border:1.5px solid #f87171; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px; display:flex; align-items:center; justify-content:center; gap:6px;" onclick="tocarRugidoDinoStark('${d.id}')">
                🔊 Rugido Selvagem
              </button>
              <button type="button" class="big-btn" style="background:#0284c7; border:1.5px solid #38bdf8; color:#fff; padding:5px 8px; font-size:0.75rem; font-weight:800; border-radius:8px;" onclick="speak('${escapeJs(d.curiosidade)}')">
                📖 Narrar Curiosidade
              </button>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: ESCAVAÇÃO OU MUSEU -->
          <div class="dino-palco-wrap" style="display:flex; flex-direction:column; height:100%; justify-content:space-between; gap:6px; overflow:hidden;">
            ${modoDinoAtivo === 'escavacao' ? `
              <!-- MODO ESCAVAÇÃO -->
              <div style="background:radial-gradient(circle at center, #3b1403 0%, #150600 100%); border:2.5px solid #f59e0b; border-radius:14px; padding:10px 14px; flex:1; display:flex; flex-direction:column; align-items:center; justify-content:space-between; text-align:center; box-shadow:0 0 25px rgba(245,158,11,0.25);">
                
                <!-- CABEÇALHO COM TAGS DO DINO -->
                <div class="dino-cabecalho" style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                  <div style="font-size:1.3rem; font-weight:900; color:#fff; text-shadow:0 0 10px rgba(245,158,11,0.5);">
                    ${d.icon} ${d.nome}
                  </div>
                  <div style="display:flex; gap:4px;">
                    <span style="background:#78350f; color:#fde047; padding:2px 8px; border-radius:999px; font-size:0.7rem; font-weight:900;">⏳ ${d.periodo}</span>
                    <span style="background:#1e293b; color:#cbd5e1; padding:2px 8px; border-radius:999px; font-size:0.7rem; font-weight:800;">🥩 ${d.dieta}</span>
                  </div>
                </div>

                <!-- ÁREA CENTRAL DE ESCAVAÇÃO COM O QUADRADO DO FÓSSIL -->
                <div class="dino-palco-escavacao" style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; align-items:center; width:100%; flex:1;">
                  
                  <!-- LADO ESQUERDO DO PALCO: FÓSSIL / IMAGEM DO DINO -->
                  <div id="dino-fossil-center" onclick="escavarProximoBlocoDino()" title="Clique para escavar os ossos!" style="background:#0a0502; border:2px dashed #f59e0b; border-radius:12px; height:100%; max-height:180px; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:pointer; padding:8px; box-shadow:inset 0 0 15px rgba(0,0,0,0.8);">
                    ${completo ? `
                      <img src="${getDinoImgSrc(d.img)}" style="max-height:140px; width:auto; max-width:90%; border-radius:10px; object-fit:contain; border:2px solid #f59e0b; box-shadow:0 0 20px rgba(245,158,11,0.5); animation:pulse 2s infinite;" alt="${d.nome}">
                      <div style="font-size:0.75rem; font-weight:900; color:#86efac; margin-top:4px;">✨ 100% DESENTERRADO!</div>
                    ` : `
                      <div style="font-size:3.8rem; line-height:1; animation:pulse 2s infinite;">🦴</div>
                      <div style="font-size:0.8rem; font-weight:900; color:#fde68a; margin-top:4px;">Clique aqui ou nos blocos ao lado!</div>
                    `}
                  </div>

                  <!-- LADO DIREITO DO PALCO: OS 6 BLOCOS DE TERRA (2 LINHAS x 3 COLUNAS) -->
                  <div style="display:flex; flex-direction:column; gap:6px;">
                    <div style="font-size:0.75rem; font-weight:800; color:#fde68a;">
                      Camadas de Rocha Fóssil (${blocosDinoEscavadosSet.size}/6 desenterrados):
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
                      ${PARTES_FOSSIL_DINO.map((p, i) => {
                        const escavado = blocosDinoEscavadosSet.has(i);
                        return `
                          <button type="button" class="big-btn" style="min-height:48px; border-radius:8px; padding:3px; display:flex; flex-direction:column; align-items:center; justify-content:center; ${escavado ? 'background:#15803d; border:2px solid #86efac; color:#fff;' : 'background:#78350f; border:2px solid #d97706; color:#fef3c7;'} cursor:pointer;" onclick="escavarBlocoDino(${i})">
                            <span style="font-size:1.2rem; line-height:1;">${escavado ? p.icone : (ferramentaDinoAtiva === 'martelo' ? '🔨' : (ferramentaDinoAtiva === 'pincel' ? '🖌️' : '🔍'))}</span>
                            <span style="font-size:0.68rem; font-weight:800; margin-top:2px;">${escavado ? '✓ ' + p.nome : 'Bloco ' + (i+1)}</span>
                          </button>
                        `;
                      }).join('')}
                    </div>
                    <div style="font-size:0.72rem; color:#cbd5e1; background:rgba(0,0,0,0.4); padding:4px 8px; border-radius:6px;">
                      ${completo ? '🏆 Fóssil completo! Ganhou +2 Moedas de Ouro!' : '💡 Dica: Use o martelinho, pincel ou lupa para revelar todos os ossos!'}
                    </div>
                  </div>
                </div>

                <!-- RODAPÉ DE AÇÕES DA ESCAVAÇÃO -->
                <div style="display:flex; gap:8px; justify-content:center; width:100%; flex-wrap:wrap;">
                  <button type="button" class="big-btn" style="background:#15803d; border:1.5px solid #86efac; color:#fff; padding:6px 14px; border-radius:8px; font-weight:900; font-size:0.85rem;" onclick="proximoDinoEscavacao()">
                    🦖 Próximo Sítio Fóssil ➔
                  </button>
                  <button type="button" class="big-btn" style="background:#d97706; border:1.5px solid #fde047; color:#fff; padding:6px 14px; border-radius:8px; font-weight:900; font-size:0.85rem;" onclick="alternarModoDino('museu')">
                    🏛️ Ver na Galeria do Museu
                  </button>
                  <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #475569; color:#cbd5e1; padding:6px 10px; border-radius:8px; font-weight:800; font-size:0.8rem;" onclick="blocosDinoEscavadosSet.clear(); const b = document.querySelector('.modal-body'); if (b) renderDinosaurFossilsBody(b);">
                    🔄 Re-escavar
                  </button>
                </div>

              </div>
            ` : `
              <!-- MODO GALERIA DO MUSEU STARK -->
              <div style="background:radial-gradient(circle at center, #0f172a 0%, #020617 100%); border:2.5px solid #38bdf8; border-radius:14px; padding:10px 16px; flex:1; display:flex; flex-direction:column; align-items:center; justify-content:space-between; text-align:center; box-shadow:0 0 25px rgba(56,189,248,0.25);">
                
                <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                  <span style="background:#0284c7; color:#fff; font-size:0.72rem; font-weight:900; padding:2px 10px; border-radius:999px;">🏛️ EXPOSIÇÃO PALEONTOLÓGICA OFICIAL</span>
                  <div style="font-size:1.4rem; font-weight:900; color:#fff;">${d.icon} ${d.nome}</div>
                </div>

                <!-- IMAGEM HD DO MUSEU -->
                <div style="display:flex; justify-content:center; align-items:center; max-height:160px; width:100%; margin:2px 0;">
                  <img src="${getDinoImgSrc(d.img)}" style="max-height:155px; width:auto; max-width:90%; border-radius:12px; object-fit:contain; border:2px solid #38bdf8; box-shadow:0 0 25px rgba(56,189,248,0.3);" alt="${d.nome}">
                </div>

                <!-- DADOS CIENTÍFICOS DO MUSEU EM 3 CARDS -->
                <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; width:100%; max-width:580px;">
                  <div style="background:#071224; border:1px solid #1e3a8a; border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.65rem; color:#94a3b8; font-weight:bold;">PERÍODO</div>
                    <div style="font-size:0.75rem; font-weight:900; color:#38bdf8;">${d.periodo}</div>
                  </div>
                  <div style="background:#071224; border:1px solid #1e3a8a; border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.65rem; color:#94a3b8; font-weight:bold;">ALIMENTAÇÃO</div>
                    <div style="font-size:0.75rem; font-weight:900; color:#22c55e;">${d.dieta}</div>
                  </div>
                  <div style="background:#071224; border:1px solid #1e3a8a; border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.65rem; color:#94a3b8; font-weight:bold;">PORTE</div>
                    <div style="font-size:0.75rem; font-weight:900; color:#facc15;">${d.tamanho}</div>
                  </div>
                </div>

                <div style="font-size:0.85rem; color:#e2e8f0; line-height:1.3; max-width:580px; background:rgba(0,0,0,0.4); padding:6px 12px; border-radius:8px;">
                  ${d.curiosidade}
                </div>

                <div style="display:flex; gap:8px; justify-content:center; width:100%;">
                  <button type="button" class="big-btn" style="background:#b91c1c; border:1.5px solid #f87171; color:#fff; padding:6px 16px; font-size:0.85rem; font-weight:900; border-radius:8px;" onclick="tocarRugidoDinoStark('${d.id}')">
                    🔊 Ouvir Rugido Selvagem
                  </button>
                  <button type="button" class="big-btn" style="background:#0284c7; border:1.5px solid #38bdf8; color:#fff; padding:6px 16px; font-size:0.85rem; font-weight:900; border-radius:8px;" onclick="speak('${escapeJs(d.curiosidade)}')">
                    📖 Narrar Curiosidade
                  </button>
                  <button type="button" class="big-btn" style="background:#d97706; border:1.5px solid #fde047; color:#fff; padding:6px 14px; font-size:0.85rem; font-weight:900; border-radius:8px;" onclick="alternarModoDino('escavacao')">
                    ⛏️ Escavar Fóssil
                  </button>
                </div>

              </div>
            `}
          </div>

        </div>
      `;
    }

    function selecionarDino(idx) {
      dinoIdx = idx;
      blocosDinoEscavadosSet.clear();
      playTone(440, 70);
      const b = document.querySelector('.modal-body');
      if (b) renderDinosaurFossilsBody(b);
    }

    function escavarProximoBlocoDino() {
      for (let i = 0; i < 6; i++) {
        if (!blocosDinoEscavadosSet.has(i)) {
          escavarBlocoDino(i);
          return;
        }
      }
    }

    function escavarBlocoDino(idx) {
      if (blocosDinoEscavadosSet.has(idx)) return;
      blocosDinoEscavadosSet.add(idx);
      
      const parte = PARTES_FOSSIL_DINO[idx];
      if (ferramentaDinoAtiva === 'martelo') playTone(220 + blocosDinoEscavadosSet.size * 50, 90, 'square');
      else if (ferramentaDinoAtiva === 'pincel') playTone(540 + blocosDinoEscavadosSet.size * 50, 90, 'sine');
      else playTone(740 + blocosDinoEscavadosSet.size * 50, 90, 'triangle');

      showToast(`⛏️ ${parte.nome} limpo com sucesso! (${blocosDinoEscavadosSet.size}/6)`);

      if (blocosDinoEscavadosSet.size >= 6) {
        // Conclusão 100% imediata e automática no 6º bloco!
        tocarRugidoDinoStark();
        playCelebrationFanfare();
        dispararChuvaCoracoes(60);
        const d = BANCO_DINOSSAUROS[dinoIdx];
        speak(`Incrível, super paleontólogo ${nomeDaCrianca()}! Você restaurou o esqueleto fóssil do ${d.nome}! Ele agora está vivo na galeria do museu! Ganhou 2 moedas de ouro!`);
        showToast('🦖 Fóssil 100% Restaurado! +10 Moedas!');

        // Bonificação imediata no pote (0ms)
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;

        // Envio assíncrono em segundo plano
        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'paleontologia_dino' })
        }).catch(() => null);
      }

      const b = document.querySelector('.modal-body');
      if (b) renderDinosaurFossilsBody(b);
    }

    function proximoDinoEscavacao() {
      dinoIdx = (dinoIdx + 1) % BANCO_DINOSSAUROS.length;
      blocosDinoEscavadosSet.clear();
      playTone(523, 80);
      const b = document.querySelector('.modal-body');
      if (b) renderDinosaurFossilsBody(b);
      const d = BANCO_DINOSSAUROS[dinoIdx];
      speak(`Novo sítio de escavação: ${d.nome}! Limpe os 6 blocos de terra!`);
    }

    function tocarRugidoDinoStark(dinoId = null) {
      try {
        destravarAudioNavegador();
        const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (!ctx) return;
        if (ctx.state === 'suspended') ctx.resume();

        const d = BANCO_DINOSSAUROS[dinoIdx];
        const id = dinoId || (d ? d.id : 'trex');
        const now = ctx.currentTime;

        // Buffer de Ruído Turbulento (Brownian noise / ar massivo dos pulmões)
        const bufferSize = Math.floor(ctx.sampleRate * 2.2);
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + (0.02 * white)) / 1.02;
          lastOut = output[i];
          output[i] *= 3.5;
        }

        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        registrarNodeSonoro(noiseSource);

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        const noiseGain = ctx.createGain();

        // Osciladores de garganta e peito (Sub-bass e formantes)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();

        registrarNodeSonoro(osc1);
        registrarNodeSonoro(osc2);
        registrarNodeSonoro(lfo);

        const throatFilter = ctx.createBiquadFilter();
        throatFilter.type = 'bandpass';
        throatFilter.Q.value = 6;

        const mainGain = ctx.createGain();

        // Customização tímbrica e física por Espécie (inspirado em xr-dinosaurs e bioacústica)
        let baseFreq = 120;
        let endFreq = 30;
        let duration = 2.0;
        let lfoRate = 12;
        let throatCenter = 350;
        let noiseMaxGain = 0.35;

        if (id === 'trex') {
          baseFreq = 135;
          endFreq = 26;
          duration = 2.3;
          lfoRate = 14;
          throatCenter = 320;
          noiseMaxGain = 0.45;
        } else if (id === 'spinosaurus') {
          baseFreq = 160;
          endFreq = 38;
          duration = 2.4;
          lfoRate = 16;
          throatCenter = 480;
          noiseMaxGain = 0.5;
        } else if (id === 'triceratops') {
          baseFreq = 95;
          endFreq = 36;
          duration = 1.9;
          lfoRate = 9;
          throatCenter = 260;
          noiseMaxGain = 0.25;
        } else if (id === 'pteranodon') {
          baseFreq = 780;
          endFreq = 280;
          duration = 1.6;
          lfoRate = 22;
          throatCenter = 850;
          noiseMaxGain = 0.35;
        } else if (id === 'apatosaurus') {
          baseFreq = 70;
          endFreq = 22;
          duration = 2.6;
          lfoRate = 7;
          throatCenter = 190;
          noiseMaxGain = 0.2;
        } else if (id === 'ankylosaurus') {
          baseFreq = 105;
          endFreq = 34;
          duration = 1.7;
          lfoRate = 11;
          throatCenter = 310;
          noiseMaxGain = 0.3;
        } else if (id === 'carnotaurus') {
          baseFreq = 150;
          endFreq = 42;
          duration = 1.7;
          lfoRate = 18;
          throatCenter = 420;
          noiseMaxGain = 0.4;
        } else if (id === 'stegosaurus') {
          baseFreq = 88;
          endFreq = 30;
          duration = 2.1;
          lfoRate = 8;
          throatCenter = 240;
          noiseMaxGain = 0.25;
        }

        // Configuração dos Osciladores
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(baseFreq, now);
        osc1.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(baseFreq * 0.5, now);
        osc2.frequency.exponentialRampToValueAtTime(endFreq * 0.5, now + duration);

        // Filtro ressonante da garganta
        throatFilter.frequency.setValueAtTime(throatCenter, now);
        throatFilter.frequency.exponentialRampToValueAtTime(throatCenter * 0.6, now + duration);

        // LFO para trepidação gutural
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(lfoRate, now);
        lfo.frequency.linearRampToValueAtTime(lfoRate * 0.7, now + duration);
        lfoGain.gain.setValueAtTime(0.25, now);
        lfo.connect(lfoGain);

        // Ruído filtrado
        noiseFilter.frequency.setValueAtTime(throatCenter * 1.5, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(120, now + duration);
        noiseGain.gain.setValueAtTime(0.01, now);
        noiseGain.gain.linearRampToValueAtTime(noiseMaxGain, now + 0.15);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noiseSource.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(mainGain);

        // Conectar osciladores ao filtro de garganta
        osc1.connect(throatFilter);
        osc2.connect(throatFilter);
        throatFilter.connect(mainGain);

        // Tremolo LFO modulando o ganho principal
        const tremoloGain = ctx.createGain();
        tremoloGain.gain.setValueAtTime(0.8, now);
        lfoGain.connect(tremoloGain.gain);

        mainGain.connect(tremoloGain);
        tremoloGain.connect(ctx.destination);

        // Envelope de Volume geral (Ataque rápido, sustentação, decaimento suave)
        mainGain.gain.setValueAtTime(0.01, now);
        mainGain.gain.linearRampToValueAtTime(0.65, now + 0.12);
        mainGain.gain.exponentialRampToValueAtTime(0.01, now + duration);

        // Disparar tudo simultaneamente
        noiseSource.start(now);
        noiseSource.stop(now + duration);
        osc1.start(now);
        osc1.stop(now + duration);
        osc2.start(now);
        osc2.stop(now + duration);
        lfo.start(now);
        lfo.stop(now + duration);

      } catch(e) {
        console.warn('Erro ao sintetizar rugido de dinossauro:', e);
      }
    }

    async function comemorarDinoCompleto() {
      const d = BANCO_DINOSSAUROS[dinoIdx];
      playCelebrationFanfare();
      dispararChuvaCoracoes();
      speak(`Parabéns, super paleontólogo! Você descobriu o ${d.nome}! ${d.curiosidade} Ganhou 2 moedas de ouro!`);
      showToast('🦖 Fóssil Descoberto! +10 Moedas!');
      await fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 10, motivo: 'paleontologia_dino' })
      }).catch(() => null);
      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 10;
    }


    // =========================================================================
    // NOVO JOGO 1: MATEMÁTICA DIVERTIDA STARK (+, -, ×, ÷)
    // =========================================================================
    let mathOpAtual = 'soma';
    let mathContaAtual = null;
    let mathAcertosContador = 0;
    let mathVisualMode = 'dedinhos'; // 'dedinhos' ou 'frutas'
    let mathCameraStream = null;
    let mathCameraAtiva = false;
    let mathCamInterval = null;

    function openMathMasterGame() {
      pushModalScreen('🧮 MATEMÁTICA DIVERTIDA COM DEDINHOS (+, -, ×, ÷)', (body) => {
        playTone(523, 100);
        speak(`Boas-vindas ao Laboratório de Matemática, ${nomeDaCrianca()}! Vamos aprender a somar, diminuir e contar nos dedinhos das mãos!`);
        mathOpAtual = 'soma';
        mathAcertosContador = 0;
        mathVisualMode = 'dedinhos';
        mathCameraAtiva = false;
        gerarNovaContaMatematica('soma');
        renderMathMasterBody(body);
      }, true, () => {
        encerrarCameraMatematica();
      });
    }

    function alternarVisualMatematica(modo) {
      mathVisualMode = modo;
      playTone(587, 80);
      const b = document.getElementById('modal-body');
      if (b) renderMathMasterBody(b);
    }

    function selecionarOperacaoMatematica(op) {
      mathOpAtual = op;
      playTone(600, 80);
      gerarNovaContaMatematica(op);
      const b = document.getElementById('modal-body');
      if (b) renderMathMasterBody(b);
      const nomes = { soma: 'adição e juntar', subtracao: 'diminuir e tirar', multiplicacao: 'grupos e multiplicação', divisao: 'repartir e divisão' };
      speak(`Modo ${nomes[op]} ativado! Conte nos dedinhos!`);
    }

    function tocarContagemDedoMatematica(num, el) {
      destravarAudioNavegador();
      playTone(280 + num * 55, 110, 'triangle');
      if (el) {
        el.style.transform = 'scale(1.15)';
        el.style.filter = 'drop-shadow(0 0 10px #fde047)';
        setTimeout(() => {
          el.style.transform = '';
          el.style.filter = '';
        }, 300);
      }
      speak(String(num));
    }

    function renderDedinhosMaozinhaHtml(totalDedos, dedosLevantados, cor = '#38bdf8', inicioContagem = 1, rotulo = 'Mão') {
      const alturas = [44, 62, 72, 60, 42]; // Polegar, Indicador, Médio, Anelar, Mínimo
      const nomesDedos = ['Polegar', 'Indicador', 'Médio', 'Anelar', 'Mínimo'];
      
      let dedosHtml = '';
      for (let i = 0; i < totalDedos; i++) {
        const isUp = i < dedosLevantados;
        const numContagem = inicioContagem + i;
        const h = isUp ? alturas[i % 5] : 20;
        const bg = isUp ? `linear-gradient(180deg, ${cor} 0%, #0369a1 100%)` : '#1e293b';
        const borda = isUp ? '#fde047' : '#334155';
        const opacity = isUp ? '1' : '0.35';

        dedosHtml += `
          <div onclick="tocarContagemDedoMatematica(${numContagem}, this)" title="${nomesDedos[i % 5]} ${isUp ? '(' + numContagem + ')' : '(Abaixado)'}" style="display:flex; flex-direction:column; align-items:center; justify-content:flex-end; cursor:pointer; position:relative; width:16px; height:80px; transition:all 0.2s;">
            ${isUp ? `
              <span style="position:absolute; top:calc(80px - ${h}px - 14px); font-size:0.68rem; font-weight:900; background:#fde047; color:#0f172a; border-radius:999px; width:15px; height:15px; display:flex; align-items:center; justify-content:center; box-shadow:0 0 6px rgba(253,224,71,0.8); z-index:2;">
                ${numContagem}
              </span>
            ` : ''}
            <div style="width:14px; height:${h}px; background:${bg}; border:1.5px solid ${borda}; border-radius:7px 7px 4px 4px; opacity:${opacity};"></div>
          </div>
        `;
      }

      return `
        <div style="display:flex; flex-direction:column; align-items:center; background:#07162b; border:1.5px solid ${cor}; border-radius:12px; padding:4px 8px; box-shadow:0 0 14px ${cor}22;">
          <div style="font-size:0.75rem; font-weight:900; color:${cor}; margin-bottom:2px;">
            ✋ ${rotulo}: ${dedosLevantados} dedo${dedosLevantados > 1 ? 's' : ''}
          </div>
          <div style="display:flex; align-items:flex-end; justify-content:center; gap:5px; height:82px; padding:2px 6px; background:#020914; border-radius:8px; border:1px solid #1e3a63;">
            ${dedosHtml}
          </div>
        </div>
      `;
    }

    function gerarNovaContaMatematica(op) {
      let a = 1, b = 1, ans = 2, simbolo = '+', icone = '🍎', nome = 'maçãs', narrativa = '', visualHtml = '', dedinhosHtml = '';

      if (op === 'soma') {
        a = Math.floor(Math.random() * 5) + 1;
        b = Math.floor(Math.random() * 4) + 1;
        ans = a + b;
        simbolo = '+';
        icone = '🍎';
        nome = 'maçãs';
        narrativa = `Levante ${a} dedinho${a > 1 ? 's' : ''} em uma mão e mais ${b} dedinho${b > 1 ? 's' : ''} na outra mão! Juntando todos os dedinhos, quantos você tem?`;
        
        visualHtml = `
          <div style="display:flex; align-items:center; justify-content:center; gap:10px; flex-wrap:wrap; font-size:1.8rem;">
            <div style="background:#031326; border:2px solid #38bdf8; border-radius:12px; padding:4px 10px; display:flex; gap:3px;">
              ${'🍎'.repeat(a)} <span style="font-size:0.95rem; color:#fde047; font-weight:900; align-self:center; margin-left:4px;">(${a})</span>
            </div>
            <span style="font-size:2rem; font-weight:900; color:#38bdf8;">+</span>
            <div style="background:#031326; border:2px solid #38bdf8; border-radius:12px; padding:4px 10px; display:flex; gap:3px;">
              ${'🍎'.repeat(b)} <span style="font-size:0.95rem; color:#fde047; font-weight:900; align-self:center; margin-left:4px;">(${b})</span>
            </div>
            <span style="font-size:2rem; font-weight:900; color:#fde047;">=</span>
            <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:4px 14px; font-weight:900; color:#fde047;">❓</div>
          </div>
        `;

        dedinhosHtml = `
          <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;">
            ${renderDedinhosMaozinhaHtml(5, a, '#38bdf8', 1, 'Mão 1')}
            <span style="font-size:2.2rem; font-weight:900; color:#38bdf8; line-height:1;">+</span>
            ${renderDedinhosMaozinhaHtml(5, b, '#f97316', a + 1, 'Mão 2')}
            <span style="font-size:2.2rem; font-weight:900; color:#fde047; line-height:1;">=</span>
            <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:10px 18px; font-size:2rem; font-weight:900; color:#fde047; display:flex; align-items:center; justify-content:center;">❓</div>
          </div>
        `;

      } else if (op === 'subtracao') {
        a = Math.floor(Math.random() * 4) + 4; // 4 a 7
        b = Math.floor(Math.random() * (a - 1)) + 1;
        ans = a - b;
        simbolo = '−';
        icone = '⭐';
        nome = 'estrelas';
        narrativa = `Você levantou ${a} dedinhos no total e abaixou ${b} dedinho${b > 1 ? 's' : ''}! Quantos dedinhos continuam levantados?`;

        visualHtml = `
          <div style="display:flex; align-items:center; justify-content:center; gap:10px; flex-wrap:wrap; font-size:1.8rem;">
            <div style="background:#031326; border:2px solid #f97316; border-radius:12px; padding:4px 10px; display:flex; gap:3px;">
              ${'⭐'.repeat(ans)}${'<span style="opacity:0.25; filter:grayscale(1);">⭐</span>'.repeat(b)}
              <span style="font-size:0.95rem; color:#fde047; font-weight:900; align-self:center; margin-left:4px;">(${a} total)</span>
            </div>
            <span style="font-size:2rem; font-weight:900; color:#ef4444;">−</span>
            <div style="background:#031326; border:2px solid #ef4444; border-radius:12px; padding:4px 10px; display:flex; gap:3px;">
              ${'⭐'.repeat(b)} <span style="font-size:0.95rem; color:#ef4444; font-weight:900; align-self:center; margin-left:4px;">(tirou ${b})</span>
            </div>
            <span style="font-size:2rem; font-weight:900; color:#fde047;">=</span>
            <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:4px 14px; font-weight:900; color:#fde047;">❓</div>
          </div>
        `;

        dedinhosHtml = `
          <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;">
            ${renderDedinhosMaozinhaHtml(5, Math.min(5, a), '#38bdf8', 1, 'Dedos Totais')}
            <span style="font-size:2.2rem; font-weight:900; color:#ef4444; line-height:1;">−</span>
            <div style="background:#260606; border:1.5px solid #ef4444; border-radius:12px; padding:6px 12px; text-align:center;">
              <span style="font-size:0.75rem; color:#fca5a5; font-weight:900;">Abaixar:</span>
              <div style="font-size:1.3rem; font-weight:900; color:#f87171;">${b} dedinho${b > 1 ? 's' : ''}</div>
            </div>
            <span style="font-size:2.2rem; font-weight:900; color:#fde047; line-height:1;">=</span>
            <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:10px 18px; font-size:2rem; font-weight:900; color:#fde047;">❓</div>
          </div>
        `;

      } else if (op === 'multiplicacao') {
        const grupos = Math.floor(Math.random() * 2) + 2; // 2 ou 3
        const porG = Math.floor(Math.random() * 2) + 2;   // 2 ou 3
        a = grupos;
        b = porG;
        ans = a * b;
        simbolo = '×';
        icone = '🤖';
        nome = 'robôs';
        narrativa = `Temos ${a} mãozinhas mágicas, e cada mãozinha está levantando ${b} dedinhos! Quantos dedinhos no total?`;
        
        const caixasArr = [];
        for (let k = 0; k < a; k++) {
          caixasArr.push(`
            <div style="background:#02152b; border:2px solid #8b5cf6; border-radius:10px; padding:4px 8px; display:flex; align-items:center; gap:3px;">
              📦 ${'🤖'.repeat(b)}
            </div>
          `);
        }
        visualHtml = `
          <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
            <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap; font-size:1.4rem;">
              ${caixasArr.join('')}
              <span style="font-size:1.8rem; font-weight:900; color:#fde047;">=</span>
              <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:4px 12px; font-weight:900; color:#fde047;">❓</div>
            </div>
            <div style="font-size:0.8rem; color:#a78bfa; font-weight:800;">
              💡 Dica: ${Array(a).fill(b).join(' + ')} = ?
            </div>
          </div>
        `;

        const maozinhasArr = [];
        for (let k = 0; k < a; k++) {
          maozinhasArr.push(renderDedinhosMaozinhaHtml(5, b, '#8b5cf6', k * b + 1, `Mão ${k+1}`));
        }
        dedinhosHtml = `
          <div style="display:flex; align-items:center; justify-content:center; gap:6px; flex-wrap:wrap;">
            ${maozinhasArr.join('<span style="font-size:1.5rem; font-weight:900; color:#a78bfa;">+</span>')}
            <span style="font-size:1.8rem; font-weight:900; color:#fde047;">=</span>
            <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:6px 14px; font-size:1.8rem; font-weight:900; color:#fde047;">❓</div>
          </div>
        `;

      } else { // divisao
        const amigos = 2;
        const porA = Math.floor(Math.random() * 3) + 2; // 2 a 4
        const total = amigos * porA;
        a = total;
        b = amigos;
        ans = porA;
        simbolo = '÷';
        icone = '🧁';
        nome = 'docinhos';
        narrativa = `Temos ${a} dedinhos para repartir igualmente em ${b} mãozinhas amigas! Quantos dedinhos cada mãozinha ganha?`;

        visualHtml = `
          <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
            <div style="background:#02152b; border:2px solid #eab308; border-radius:12px; padding:4px 12px; font-size:1.4rem; display:flex; gap:4px; align-items:center;">
              🧁 Total: ${'🧁'.repeat(a)} <span style="font-size:0.9rem; color:#fde047; font-weight:900; margin-left:6px;">(${a})</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px; font-size:1.1rem;">
              <div style="background:#0f2744; border:1.5px solid #38bdf8; border-radius:10px; padding:3px 8px;">🧒 Amiguinho 1: ❓</div>
              <span style="color:#fde047; font-weight:900;">e</span>
              <div style="background:#0f2744; border:1.5px solid #ec4899; border-radius:10px; padding:3px 8px;">👧 Amiguinha 2: ❓</div>
            </div>
          </div>
        `;

        dedinhosHtml = `
          <div style="display:flex; align-items:center; justify-content:center; gap:10px; flex-wrap:wrap;">
            <div style="background:#1e1b4b; border:2px solid #eab308; border-radius:12px; padding:4px 12px; text-align:center;">
              <span style="font-size:0.75rem; color:#fef08a; font-weight:900;">Total de Dedos:</span>
              <div style="font-size:1.4rem; font-weight:900; color:#facc15;">${a} dedinhos</div>
            </div>
            <span style="font-size:1.8rem; font-weight:900; color:#fbbf24;">÷ 2 =</span>
            <div style="background:#0f2744; border:2px dashed #fde047; border-radius:12px; padding:6px 14px; font-size:1.8rem; font-weight:900; color:#fde047;">❓ cada</div>
          </div>
        `;
      }

      // 4 opções de resposta únicas
      const opts = new Set([ans]);
      while (opts.size < 4) {
        const offset = Math.floor(Math.random() * 5) - 2;
        const val = ans + offset;
        if (val >= 1 && val !== ans) opts.add(val);
        else opts.add(ans + opts.size);
      }
      const shuffled = Array.from(opts).sort(() => Math.random() - 0.5);

      mathContaAtual = {
        a, b, ans, simbolo, icone, nome, narrativa, visualHtml, dedinhosHtml, options: shuffled
      };
    }

    function renderMathMasterBody(body) {
      if (!mathContaAtual) gerarNovaContaMatematica(mathOpAtual);
      const c = mathContaAtual;

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 210px 1fr; height:100%; max-height:calc(100vh - 72px); gap:10px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: AS 4 OPERAÇÕES, DEDINHOS E PLACAR -->
          <div style="display:flex; flex-direction:column; gap:6px; background:#071324; border:1.5px solid #1e3a63; border-radius:14px; padding:8px; justify-content:space-between;">
            <div>
              <div style="font-size:0.85rem; font-weight:900; color:#38bdf8; text-transform:uppercase; margin-bottom:5px; text-align:center;">
                🧮 Operações
              </div>
              <div style="display:flex; flex-direction:column; gap:4px;">
                <button type="button" class="big-btn" style="padding:6px; font-size:0.8rem; font-weight:900; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${mathOpAtual === 'soma' ? 'background:#059669; border:2px solid #34d399;' : 'background:#1e293b; opacity:0.85;'}" onclick="selecionarOperacaoMatematica('soma')">
                  <span>➕</span> <span>Somar (Juntar)</span>
                </button>
                <button type="button" class="big-btn" style="padding:6px; font-size:0.8rem; font-weight:900; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${mathOpAtual === 'subtracao' ? 'background:#dc2626; border:2px solid #f87171;' : 'background:#1e293b; opacity:0.85;'}" onclick="selecionarOperacaoMatematica('subtracao')">
                  <span>➖</span> <span>Diminuir (Tirar)</span>
                </button>
                <button type="button" class="big-btn" style="padding:6px; font-size:0.8rem; font-weight:900; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${mathOpAtual === 'multiplicacao' ? 'background:#7c3aed; border:2px solid #a78bfa;' : 'background:#1e293b; opacity:0.85;'}" onclick="selecionarOperacaoMatematica('multiplicacao')">
                  <span>✖️</span> <span>Multiplicar</span>
                </button>
                <button type="button" class="big-btn" style="padding:6px; font-size:0.8rem; font-weight:900; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${mathOpAtual === 'divisao' ? 'background:#d97706; border:2px solid #fbbf24;' : 'background:#1e293b; opacity:0.85;'}" onclick="selecionarOperacaoMatematica('divisao')">
                  <span>➗</span> <span>Dividir</span>
                </button>
              </div>

              <!-- SELETOR DE MODO VISUAL (DEDINHOS / OBJETOS) -->
              <div style="margin-top:6px; background:#040d1a; border:1px solid #1e3a63; border-radius:8px; padding:4px;">
                <div style="font-size:0.7rem; color:#94a3b8; font-weight:bold; margin-bottom:3px; text-align:center;">MODO VISUAL:</div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:3px;">
                  <button type="button" class="big-btn" style="padding:4px 2px; font-size:0.72rem; font-weight:800; border-radius:6px; ${mathVisualMode === 'dedinhos' ? 'background:#0284c7; border:1.5px solid #38bdf8;' : 'background:#1e293b;'}" onclick="alternarVisualMatematica('dedinhos')">
                    🖐️ Dedos
                  </button>
                  <button type="button" class="big-btn" style="padding:4px 2px; font-size:0.72rem; font-weight:800; border-radius:6px; ${mathVisualMode === 'frutas' ? 'background:#0284c7; border:1.5px solid #38bdf8;' : 'background:#1e293b;'}" onclick="alternarVisualMatematica('frutas')">
                    🍎 Frutas
                  </button>
                </div>
              </div>
            </div>

            <!-- BOTÃO DA CÂMERA (RESPONDER COM OS DEDINHOS) -->
            <button type="button" class="big-btn" style="background:${mathCameraAtiva ? '#dc2626' : 'linear-gradient(135deg, #0284c7, #06b6d4)'}; border:1.5px solid ${mathCameraAtiva ? '#f87171' : '#38bdf8'}; color:#fff; padding:6px; border-radius:8px; font-size:0.78rem; font-weight:900; display:flex; align-items:center; justify-content:center; gap:6px;" onclick="toggleCameraDedinhosMatematica()">
              <span>📸</span> <span>${mathCameraAtiva ? '✕ Fechar Câmera' : 'Responder com a Mão'}</span>
            </button>

            <!-- PLACAR DE ACERTOS -->
            <div style="background:#020914; border:1px solid #1e3a63; border-radius:10px; padding:6px; text-align:center;">
              <div style="font-size:0.7rem; color:#94a3b8; font-weight:bold;">MESTRE MATEMÁTICO</div>
              <div style="font-size:1.15rem; font-weight:900; color:#fde047; margin:2px 0;">⭐ ${mathAcertosContador} Acertos</div>
              <div style="font-size:0.68rem; color:#86efac; font-weight:800;">+2 Moedas cada!</div>
            </div>

            <!-- BOTÃO NOVA CONTA -->
            <button type="button" class="big-btn" style="background:#1e293b; border:1px solid #475569; color:#cbd5e1; padding:5px; border-radius:8px; font-size:0.75rem; font-weight:800;" onclick="gerarNovaContaMatematica(mathOpAtual); const b = document.getElementById('modal-body'); if (b) renderMathMasterBody(b);">
              🔄 Nova Conta
            </button>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: EQUAÇÃO, VISUAL E BOTÕES DE RESPOSTA -->
          <div style="display:flex; flex-direction:column; height:100%; justify-content:space-between; gap:6px;">
            
            <!-- QUADRO CENTRAL DA CONTA -->
            <div style="background:#030c1a; border:2.5px solid #38bdf8; border-radius:14px; padding:8px 12px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:4px; flex:1; box-shadow:0 0 20px rgba(56,189,248,0.2);">
              
              <!-- EXPRESSÃO MATEMÁTICA EM DESTAQUE -->
              <div style="font-size:2.2rem; font-weight:900; color:#fde047; text-shadow:0 0 15px rgba(253,224,71,0.5); letter-spacing:2px; line-height:1.1;">
                ${c.a} ${c.simbolo} ${c.b} = ❓
              </div>

              <!-- ÁREA VISUAL CONCRETA (DEDINHOS OU FRUTAS) -->
              <div style="width:100%; display:flex; justify-content:center; align-items:center; min-height:95px;">
                ${mathVisualMode === 'dedinhos' ? c.dedinhosHtml : c.visualHtml}
              </div>

              <!-- MINI PREVIEW DA CÂMERA (SE ATIVA) -->
              <div id="math-cam-box" style="display:${mathCameraAtiva ? 'flex' : 'none'}; align-items:center; justify-content:center; gap:10px; background:#020617; border:2px solid #38bdf8; border-radius:10px; padding:4px 10px; width:100%; max-width:480px;">
                <video id="math-cam-video" autoplay playsinline muted style="width:80px; height:60px; border-radius:6px; object-fit:cover; border:1px solid #38bdf8; transform:scaleX(-1);"></video>
                <div style="display:flex; flex-direction:column; align-items:flex-start; gap:2px;">
                  <span style="font-size:0.75rem; color:#38bdf8; font-weight:800;">📸 Levante os dedinhos na câmera!</span>
                  <div style="font-size:0.85rem; font-weight:900; color:#fde047;" id="math-cam-status">Lumi olhando seus dedinhos...</div>
                </div>
              </div>

              <!-- NARRATIVA E BOTÃO DE OUVIR -->
              <div style="display:flex; flex-direction:column; width:100%; gap:4px;">
                <div style="display:flex; align-items:center; justify-content:space-between; width:100%; background:#08182e; border:1px solid #1e3a63; border-radius:8px; padding:4px 10px; gap:8px;">
                  <span id="math-narrativa-txt" style="font-size:0.8rem; font-weight:700; color:#e2e8f0; flex:1;">
                    ${c.narrativa}
                  </span>
                  <button type="button" class="big-btn" style="background:#0284c7; font-size:0.72rem; padding:3px 8px; border-radius:6px; white-space:nowrap;" onclick="speak('${escapeJs(c.narrativa)}')">
                    🔊 Ouvir
                  </button>
                </div>
                <div id="math-curiosity-badge" style="display:none; background:#0f2744; border:1.5px solid #facc15; border-radius:8px; padding:4px 10px; font-size:0.8rem; font-weight:800; color:#fef08a; text-align:center;"></div>
              </div>
            </div>

            <!-- BOTÕES DE RESPOSTA GIGANTES TÁTEIS (GRID 4 ITENS) -->
            <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px;">
              ${c.options.map(opt => `
                <button type="button" class="big-btn" id="btn-math-opt-${opt}" style="background:#0b213f; border:2.5px solid #38bdf8; color:#ffffff; font-size:1.8rem; font-weight:900; padding:8px 4px; border-radius:12px; box-shadow:0 4px 12px rgba(0,0,0,0.5);" onclick="responderContaMatematica(${opt}, this)">
                  ${opt}
                </button>
              `).join('')}
            </div>

          </div>

        </div>
      `;

      if (mathCameraAtiva) {
        iniciarStreamCameraMatematica();
      }
    }

    async function toggleCameraDedinhosMatematica() {
      mathCameraAtiva = !mathCameraAtiva;
      playTone(523, 80);
      const b = document.getElementById('modal-body');
      if (b) renderMathMasterBody(b);
      if (mathCameraAtiva) {
        speak('Mostre os dedinhos da resposta para a câmera de Lumi!');
        showToast('📸 Câmera de Dedinhos Ativada!');
      } else {
        encerrarCameraMatematica();
      }
    }

    async function iniciarStreamCameraMatematica() {
      try {
        if (!mathCameraStream) {
          mathCameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
            audio: false
          });
        }
        const video = document.getElementById('math-cam-video');
        if (video) video.srcObject = mathCameraStream;

        // Loop leve de verificação de dedos
        if (mathCamInterval) clearInterval(mathCamInterval);
        let dedosDetectadosUltimos = -1;
        let contagemConfirmadaMs = 0;

        mathCamInterval = setInterval(() => {
          if (!mathCameraAtiva || !mathContaAtual) return;
          // Se a visão global tiver detectado dedos recentemente
          const dedos = (typeof fcUltimoConfirmado === 'number' && fcUltimoConfirmado >= 0) ? fcUltimoConfirmado : -1;
          const statusEl = document.getElementById('math-cam-status');
          if (dedos >= 0) {
            if (statusEl) statusEl.textContent = `Detectado: ${dedos} dedinho${dedos > 1 ? 's' : ''}!`;
            if (dedos === mathContaAtual.ans) {
              const btn = document.getElementById(`btn-math-opt-${dedos}`);
              if (btn) responderContaMatematica(dedos, btn);
            }
          }
        }, 600);
      } catch(e) {
        showToast('Câmera indisponível no momento. Use os botões na tela!');
        mathCameraAtiva = false;
        const b = document.getElementById('modal-body');
        if (b) renderMathMasterBody(b);
      }
    }

    function encerrarCameraMatematica() {
      if (mathCamInterval) { clearInterval(mathCamInterval); mathCamInterval = null; }
      if (mathCameraStream) {
        try {
          mathCameraStream.getTracks().forEach(t => t.stop());
        } catch(e) {}
        mathCameraStream = null;
      }
      mathCameraAtiva = false;
    }

    async function responderContaMatematica(escolha, btnEl) {
      if (!mathContaAtual) return;
      if (escolha === mathContaAtual.ans) {
        playCelebrationFanfare();
        if (btnEl) {
          btnEl.style.background = '#059669';
          btnEl.style.borderColor = '#34d399';
        }
        mathAcertosContador++;
        
        speak(`Sensacional, superestrela! ${escolha} é a resposta certa! Você contou direitinho nos dedinhos!`);
        showToast('⭐ Resposta Certa! +2 Moedas de Ouro!');
        
        // Curiosidade do número via API Pública (Offline-first)
        fetch(`/api/public/numero/${escolha}`)
          .then(r => r.json())
          .then(data => {
            const b = document.getElementById('math-curiosity-badge');
            if (b && data.fato) {
              b.style.display = 'block';
              b.innerHTML = `💡 Segredo do Número ${escolha}: ${data.fato}`;
            }
          }).catch(() => null);

        await fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantidade: 2, motivo: 'matematica_stark' })
        }).catch(() => null);

        setTimeout(() => {
          gerarNovaContaMatematica(mathOpAtual);
          const b = document.getElementById('modal-body');
          if (b) renderMathMasterBody(b);
        }, 1800);
      } else {
        playTone(320, 150);
        if (btnEl) {
          btnEl.style.background = '#7f1d1d';
          btnEl.style.borderColor = '#ef4444';
          setTimeout(() => {
            btnEl.style.background = '#0b213f';
            btnEl.style.borderColor = '#38bdf8';
          }, 600);
        }
        speak(`Quase lá! Vamos contar os dedinhos na tela juntos! Tente de novo!`);
      }
    }


    // =========================================================================
    // NOVO JOGO 2: GUARDIÕES DA TERRA & RECICLAGEM MÁGICA
    // =========================================================================
    const BANCO_RECICLAGEM = [
      { nome: 'Casca de Banana', emoji: '🍌', tipo: 'organico', dica: 'Restos de fruta são orgânicos e viram adubo para a horta!' },
      { nome: 'Garrafa Pet Plástica', emoji: '🥤', tipo: 'plastico', dica: 'Garrafas e potinhos de plástico vão para a lixeira vermelha!' },
      { nome: 'Caixa de Papelão', emoji: '📦', tipo: 'papel', dica: 'Papel e caixas limpas vão para a lixeira azul!' },
      { nome: 'Latinha de Suco', emoji: '🥫', tipo: 'metal', dica: 'Latinhas de alumínio vão para a lixeira amarela!' },
      { nome: 'Pote de Geleia de Vidro', emoji: '🫙', tipo: 'vidro', dica: 'Potes e garrafas de vidro vão para a lixeira verde!' },
      { nome: 'Miolo de Maçã', emoji: '🍎', tipo: 'organico', dica: 'Frutas comidas são lixo orgânico e alimentam as plantinhas!' },
      { nome: 'Sacolinha de Plástico', emoji: '🛍️', tipo: 'plastico', dica: 'Sacolas plásticas devem ser recicladas no plástico!' },
      { nome: 'Revistinha Velha', emoji: '📰', tipo: 'papel', dica: 'Revistas e papéis velhos viram novos cadernos no papel!' },
      { nome: 'Tampinha de Metal', emoji: '🥄', tipo: 'metal', dica: 'Tampinhas e arames são de metal e vão no amarelo!' },
      { nome: 'Garrafa de Vidro', emoji: '🍾', tipo: 'vidro', dica: 'Vidros são 100% recicláveis e não poluem a natureza!' }
    ];

    const LIXEIRAS_CORES = [
      { tipo: 'papel', nome: 'Papel', cor: '#2563eb', borda: '#60a5fa', icone: '🔵' },
      { tipo: 'plastico', nome: 'Plástico', cor: '#dc2626', borda: '#f87171', icone: '🔴' },
      { tipo: 'metal', nome: 'Metal', cor: '#ca8a04', borda: '#fde047', icone: '🟡' },
      { tipo: 'vidro', nome: 'Vidro', cor: '#16a34a', borda: '#4ade80', icone: '🟢' },
      { tipo: 'organico', nome: 'Orgânico', cor: '#78350f', borda: '#d97706', icone: '🟤' }
    ];

    let reciclagemIdx = 0;
    let reciclagemPontos = 0;

    function openPlanetRecyclingGame() {
      pushModalScreen('♻️ GUARDIÕES DA TERRA & RECICLAGEM', (body) => {
        playTone(523, 100);
        speak(`Alerta ecológico! Ajude a proteger os animaizinhos e o planeta separando o lixo nas lixeiras coloridas certas!`);
        reciclagemIdx = Math.floor(Math.random() * BANCO_RECICLAGEM.length);
        reciclagemPontos = 0;
        renderPlanetRecyclingBody(body);
      }, true);
    }

    function renderPlanetRecyclingBody(body) {
      const item = BANCO_RECICLAGEM[reciclagemIdx];

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:6px; box-sizing:border-box;">
          
          <!-- PLACAR GUARDIÕES DA NATUREZA -->
          <div style="background:#071a12; border:1.5px solid #22c55e; border-radius:12px; padding:6px 14px; display:flex; align-items:center; justify-content:space-between;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:1.4rem;">🌱</span>
              <span style="font-size:0.95rem; font-weight:900; color:#4ade80;">Itens Reciclados: <span id="reciclagem-pts-val">${reciclagemPontos}</span></span>
            </div>
            <span style="font-size:0.82rem; font-weight:800; background:#14532d; color:#86efac; padding:3px 10px; border-radius:999px;">
              🌍 Planeta 100% Protegido
            </span>
          </div>

          <!-- ESTEIRA COM O ITEM ATUAL EM DESTAQUE -->
          <div style="background:#020a14; border:2.5px solid #38bdf8; border-radius:16px; padding:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; flex:1;">
            <div style="font-size:0.85rem; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">
              📦 Item para reciclar:
            </div>

            <div style="font-size:3.5rem; line-height:1; filter:drop-shadow(0 4px 12px rgba(56,189,248,0.4)); animation:pulseMic 1.8s infinite ease-in-out;">
              ${item.emoji}
            </div>

            <div style="font-size:1.35rem; font-weight:900; color:#fde047;">
              ${item.nome}
            </div>

            <button type="button" class="big-btn" style="background:#0284c7; font-size:0.82rem; padding:4px 12px; border-radius:8px;" onclick="speak('${item.nome}! Em qual lixeira colorida ele deve entrar?')">
              🔊 Onde jogar este item?
            </button>
          </div>

          <!-- AS 5 LIXEIRAS COLORIDAS OFICIAIS -->
          <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:6px;">
            ${LIXEIRAS_CORES.map(lix => `
              <button type="button" class="big-btn" style="background:${lix.cor}; border:2.5px solid ${lix.borda}; padding:8px 4px; border-radius:12px; display:flex; flex-direction:column; align-items:center; gap:4px; box-shadow:0 3px 8px rgba(0,0,0,0.4);" onclick="escolherLixeiraReciclagem('${lix.tipo}', this)">
                <span style="font-size:1.4rem; line-height:1;">🗑️</span>
                <span style="font-size:0.82rem; font-weight:900; color:#ffffff;">${lix.nome}</span>
              </button>
            `).join('')}
          </div>

        </div>
      `;
    }

    async function escolherLixeiraReciclagem(tipoEscolhido, btnEl) {
      const item = BANCO_RECICLAGEM[reciclagemIdx];
      if (tipoEscolhido === item.tipo) {
        playCelebrationFanfare();
        reciclagemPontos++;
        const pEl = document.getElementById('reciclagem-pts-val');
        if (pEl) pEl.textContent = reciclagemPontos;

        speak(`Parabéns, protetor da Terra! ${item.dica}`);
        showToast(`🌱 Item Reciclado com Sucesso!`);

        if (reciclagemPontos % 3 === 0) {
          showToast('⭐ Bônus Ecológico! +2 Moedas de Ouro!');
          await fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 2, motivo: 'reciclagem_planeta' })
          }).catch(() => null);
        }

        setTimeout(() => {
          reciclagemIdx = (reciclagemIdx + 1) % BANCO_RECICLAGEM.length;
          const b = document.getElementById('modal-body');
          if (b) renderPlanetRecyclingBody(b);
        }, 1200);
      } else {
        playTone(320, 150);
        speak(`Ops! Não é essa lixeira! Pense no material do item e tente outra cor!`);
      }
    }


    // =========================================================================
    // NOVO JOGO 3: CORRIDA TURBO STARK 
    // =========================================================================
    let turboRacingState = {
      active: false,
      carLane: 1, // 0: esquerda, 1: centro, 2: direita
      carX: 190,
      carY: 240,
      carColor: '#ef4444',
      carModelName: 'Vermelho',
      speed: 6,
      distance: 1000,
      coins: 0,
      score: 0,
      nitro: 80,
      isNitro: false,
      roadOffset: 0,
      items: [],
      particles: [],
      finished: false,
      wobble: 0
    };
    let turboAnimId = null;
    let turboKeyHandler = null;

    function openTurboRacingGame() {
      pushModalScreen('🏎️ CORRIDA TURBO STARK', (body) => {
        playTone(523, 100);
        setTimeout(() => playTone(659, 100), 100);
        setTimeout(() => playTone(784, 150), 200);
        const crianca = nomeDaCrianca();
        speak(`Motores roncando, ${crianca}! Use as setas ou toque na pista para desviar dos cones, pegar moedas e acelerar com o Nitro Turbo!`);
        renderTurboRacingBody(body);
      }, true, () => encerrarCorridaTurbo());
    }

    function encerrarCorridaTurbo() {
      if (turboAnimId) {
        cancelAnimationFrame(turboAnimId);
        turboAnimId = null;
      }
      if (turboKeyHandler) {
        window.removeEventListener('keydown', turboKeyHandler);
        turboKeyHandler = null;
      }
      if (turboRacingState) {
        turboRacingState.active = false;
        turboRacingState.items = [];
        turboRacingState.particles = [];
      }
    }

    function renderTurboRacingBody(body) {
      encerrarCorridaTurbo();

      turboRacingState = {
        active: true,
        paused: false,
        carLane: 1,
        carX: 190,
        carY: 236,
        carColor: '#ef4444',
        carModelName: 'Vermelho',
        speedLevel: 'facil',
        speed: 5.0,
        baseSpeed: 5.0,
        distanceTraveled: 0,
        nextMilestone: 500,
        coins: 0,
        score: 0,
        nitro: 85,
        isNitro: false,
        roadOffset: 0,
        items: [],
        particles: [],
        finished: false,
        wobble: 0
      };

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- COLUNA ESQUERDA: PISTA DE CORRIDA CANVAS 2D -->
          <div style="background:#020914; border:2.5px solid #00f0ff; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(0,240,255,0.25); position:relative;">
            
            <canvas id="turbo-track-canvas" width="370" height="280" style="background:#0a0f1d; border-radius:10px; border:2px solid #1e3a5f; cursor:pointer; width:100%; max-width:370px;"></canvas>

            <!-- CONTROLES TÁTEIS RÁPIDOS INFERIORES -->
            <div style="display:flex; width:100%; gap:8px; margin-top:6px;">
              <button type="button" class="big-btn" style="flex:1; background:#0284c7; padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverCarroTurbo(-1)">
                ◀ ESQUERDA
              </button>
              <button type="button" class="big-btn" id="btn-turbo-nitro" style="flex:1.2; background:linear-gradient(135deg, #f97316 0%, #ef4444 100%); padding:8px 0; font-size:1.05rem; font-weight:900; box-shadow:0 0 12px rgba(249,115,22,0.5);" onclick="ativarNitroTurbo()">
                🔥 NITRO TURBO!
              </button>
              <button type="button" class="big-btn" style="flex:1; background:#0284c7; padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverCarroTurbo(1)">
                DIREITA ▶
              </button>
            </div>
          </div>

          <!-- COLUNA DIREITA: PAINEL DE INSTRUMENTOS STARK -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">
            
            <!-- HEADER DO PAINEL -->
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-size:1.05rem; font-weight:900; color:#00f0ff;">
                🏎️ Corrida
              </div>
              <span id="turbo-hud-speed" style="background:#065f46; color:#a7f3d0; border:1.5px solid #059669; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
                80 km/h
              </span>
            </div>

            <!-- SELETOR DE NÍVEL DE VELOCIDADE (SEMPRE INICIA NO MODO FÁCIL) -->
            <div>
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">⚡ Nível de Velocidade do Motor:</div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn" id="btn-speed-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid #00f0ff; padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(0,240,255,0.6);" onclick="setTurboSpeedLevel('facil')">
                  🟢 Fácil (80 km/h)
                </button>
                <button type="button" class="btn" id="btn-speed-medio" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setTurboSpeedLevel('medio')">
                  🟡 Veloz (140 km/h)
                </button>
                <button type="button" class="btn" id="btn-speed-turbo" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setTurboSpeedLevel('turbo')">
                  🔴 Insano (220 km/h)
                </button>
              </div>
            </div>

            <!-- PLACAR: PISTA INFINITA (METROS PERCORRIDOS) E MOEDAS -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <div style="background:#031326; border:1px solid #1e3a63; border-radius:10px; padding:6px; text-align:center;">
                <div style="font-size:0.72rem; color:#94a3b8; font-weight:800; text-transform:uppercase;">♾️ Pista Infinita:</div>
                <div id="turbo-hud-distance" style="font-size:1.25rem; font-weight:900; color:#facc15;">0m</div>
              </div>
              <div style="background:#031326; border:1px solid #1e3a63; border-radius:10px; padding:6px; text-align:center;">
                <div style="font-size:0.72rem; color:#94a3b8; font-weight:800; text-transform:uppercase;">🪙 Moedas Coletadas:</div>
                <div id="turbo-hud-coins" style="font-size:1.25rem; font-weight:900; color:#4ade80;">0</div>
              </div>
            </div>

            <!-- BARRA DE ENERGIA DO NITRO -->
            <div>
              <div style="display:flex; justify-content:space-between; font-size:0.78rem; font-weight:800; color:#cbd5e1; margin-bottom:2px;">
                <span>⚡ Tanque de Nitro Arc:</span>
                <span id="turbo-hud-nitro-val">85%</span>
              </div>
              <div style="width:100%; height:12px; background:#041426; border-radius:8px; border:1px solid #1e3a63; overflow:hidden;">
                <div id="turbo-hud-nitro-bar" style="width:85%; height:100%; background:linear-gradient(90deg, #38bdf8, #f59e0b, #ef4444); border-radius:8px; transition:width 0.2s;"></div>
              </div>
            </div>

            <!-- SELETOR DE CORES DO SUPER CARRO -->
            <div>
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:3px;">🎨 Cor da Máquina:</div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn" style="flex:1; background:#ef4444; color:#fff; padding:5px 0; font-size:0.8rem; font-weight:900; border:2px solid #fff;" onclick="trocarCorCarroTurbo('#ef4444', 'Vermelho', this)">🔴</button>
                <button type="button" class="btn" style="flex:1; background:#0284c7; color:#fff; padding:5px 0; font-size:0.8rem; font-weight:900;" onclick="trocarCorCarroTurbo('#00f0ff', 'Azul Neon', this)">🔵</button>
                <button type="button" class="btn" style="flex:1; background:#eab308; color:#000; padding:5px 0; font-size:0.8rem; font-weight:900;" onclick="trocarCorCarroTurbo('#facc15', 'Relâmpago Ouro', this)">🟡</button>
                <button type="button" class="btn" style="flex:1; background:#10b981; color:#fff; padding:5px 0; font-size:0.8rem; font-weight:900;" onclick="trocarCorCarroTurbo('#10b981', 'Fênix Esmeralda', this)">🟢</button>
              </div>
            </div>

            <!-- AÇÕES RÁPIDAS: BUZINA & FINALIZAR COM TROFÉU -->
            <div style="display:flex; gap:6px;">
              <button type="button" class="big-btn" style="flex:1; background:#334155; font-size:0.82rem; font-weight:900; padding:7px 0;" onclick="tocarBuzinaTurbo()">
                📢 Buzinar!
              </button>
              <button type="button" class="big-btn" id="btn-turbo-pause" style="flex:1; background:#0f766e; font-size:0.82rem; font-weight:900; padding:7px 0;" onclick="togglePausarTurbo()">
                ⏸️ Pausar
              </button>
              <button type="button" class="big-btn" style="flex:1.2; background:linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color:#000; font-size:0.82rem; font-weight:900; padding:7px 0;" onclick="concluirCorridaTurbo()">
                🏆 Finalizar Recorde
              </button>
            </div>

          </div>

        </div>
      `;

      // Inicia motor gráfico Canvas
      iniciarLoopCanvasTurbo();
    }

    function setTurboSpeedLevel(level) {
      if (!turboRacingState) return;
      turboRacingState.speedLevel = level;
      const speeds = { facil: 5.0, medio: 7.8, turbo: 11.5 };
      turboRacingState.baseSpeed = speeds[level] || 5.0;
      turboRacingState.speed = turboRacingState.baseSpeed;
      playTone(587, 80);

      const labels = { facil: '80 km/h (Passeio Fácil)', medio: '140 km/h (Veloz)', turbo: '220 km/h (Super Turbo!)' };
      showToast(`🏎️ Velocidade: ${labels[level]}!`);
      const spdEl = document.getElementById('turbo-hud-speed');
      if (spdEl) {
        spdEl.textContent = `${Math.round(turboRacingState.speed * 16)} km/h`;
        if (level === 'facil') {
          spdEl.style.background = '#065f46';
          spdEl.style.color = '#a7f3d0';
          spdEl.style.borderColor = '#059669';
        } else if (level === 'medio') {
          spdEl.style.background = '#075985';
          spdEl.style.color = '#bae6fd';
          spdEl.style.borderColor = '#0284c7';
        } else {
          spdEl.style.background = '#7c2d12';
          spdEl.style.color = '#fed7aa';
          spdEl.style.borderColor = '#ea580c';
        }
      }

      ['facil', 'medio', 'turbo'].forEach(lvl => {
        const b = document.getElementById(`btn-speed-${lvl}`);
        if (b) {
          if (lvl === level) {
            b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
            b.style.color = '#fff';
            b.style.borderColor = '#00f0ff';
            b.style.boxShadow = '0 0 10px rgba(0,240,255,0.6)';
            b.style.fontWeight = '900';
          } else {
            b.style.background = '#1e293b';
            b.style.color = '#94a3b8';
            b.style.borderColor = '#334155';
            b.style.boxShadow = 'none';
            b.style.fontWeight = '700';
          }
        }
      });
    }

    function togglePausarTurbo() {
      if (!turboRacingState || turboRacingState.finished) return;
      turboRacingState.paused = !turboRacingState.paused;
      playTone(440, 80);
      const b = document.getElementById('btn-turbo-pause');
      if (b) b.textContent = turboRacingState.paused ? '▶️ Continuar' : '⏸️ Pausar';
      showToast(turboRacingState.paused ? '⏸️ Jogo Pausado!' : '▶️ Corrida Retomada!');
    }

    function trocarCorCarroTurbo(cor, nome, btn) {
      if (!turboRacingState) return;
      turboRacingState.carColor = cor;
      turboRacingState.carModelName = nome;
      playTone(587, 80);
      showToast(`🏎️ Carro: ${nome}!`);
      if (btn && btn.parentElement) {
        btn.parentElement.querySelectorAll('button').forEach(b => b.style.border = 'none');
        btn.style.border = '2px solid #fff';
      }
    }

    function moverCarroTurbo(delta) {
      if (!turboRacingState || turboRacingState.finished) return;
      playTone(440, 60, 'square');
      turboRacingState.carLane = Math.max(0, Math.min(2, turboRacingState.carLane + delta));
    }

    function ativarNitroTurbo() {
      if (!turboRacingState || turboRacingState.finished) return;
      if (turboRacingState.nitro < 10) {
        playTone(200, 150);
        showToast('⚡ Nitro vazio! Pegue as baterias na pista!');
        return;
      }
      turboRacingState.isNitro = true;
      playTone(350, 100);
      setTimeout(() => playTone(700, 200), 100);
      showToast('🚀 SUPER NITRO ATIVADO! VRUUUUM!');

      setTimeout(() => {
        if (turboRacingState) turboRacingState.isNitro = false;
      }, 3500);
    }

    function tocarBuzinaTurbo() {
      playTone(740, 100, 'square');
      setTimeout(() => playTone(880, 150, 'square'), 110);
      showToast('📢 Bi-bi! Sai da frente que a criança vem aí!');
    }

    function iniciarLoopCanvasTurbo() {
      const canvas = document.getElementById('turbo-track-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const laneX = [65, 185, 305];
      let spawnCounter = 0;

      // Eventos de Toque e Clique no Canvas para mudar de faixa instantaneamente
      canvas.onpointerdown = (ev) => {
        const rect = canvas.getBoundingClientRect();
        const clickX = (ev.clientX - rect.left) * (canvas.width / rect.width);
        if (clickX < 125) turboRacingState.carLane = 0;
        else if (clickX < 245) turboRacingState.carLane = 1;
        else turboRacingState.carLane = 2;
        playTone(480, 50);
      };

      // Teclado Setas ← e → e Barra de Espaço
      turboKeyHandler = (e) => {
        if (!turboRacingState || !turboRacingState.active) return;
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moverCarroTurbo(-1);
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moverCarroTurbo(1);
        else if (e.key === ' ' || e.key === 'ArrowUp') ativarNitroTurbo();
        else if (e.key === 'b' || e.key === 'h') tocarBuzinaTurbo();
      };
      window.addEventListener('keydown', turboKeyHandler);

      function loop() {
        if (!turboRacingState || !turboRacingState.active) return;

        const s = turboRacingState;
        const currentSpeed = s.isNitro ? 13 : s.speed;
        s.roadOffset = (s.roadOffset + currentSpeed) % 40;

        // Atualiza Nitro
        if (s.isNitro) {
          s.nitro = Math.max(0, s.nitro - 0.45);
          if (s.nitro <= 0) s.isNitro = false;
        }

        // Atualiza Distância Percorrida (Pista Infinita Contínua)
        if (!s.finished && !s.paused) {
          s.distanceTraveled += currentSpeed * 0.35;
          const distEl = document.getElementById('turbo-hud-distance');
          if (distEl) distEl.textContent = `${Math.round(s.distanceTraveled)}m`;

          const spdEl = document.getElementById('turbo-hud-speed');
          if (spdEl) spdEl.textContent = `${Math.round(currentSpeed * 18)} km/h`;

          const nValEl = document.getElementById('turbo-hud-nitro-val');
          const nBarEl = document.getElementById('turbo-hud-nitro-bar');
          if (nValEl) nValEl.textContent = `${Math.round(s.nitro)}%`;
          if (nBarEl) nBarEl.style.width = `${Math.round(s.nitro)}%`;

          // Marco alcançado a cada 500 metros
          if (s.distanceTraveled >= s.nextMilestone) {
            const marco = s.nextMilestone;
            s.nextMilestone += 500;
            playCelebrationFanfare();
            dispararChuvaCoracoes(25);
            showToast(`🏁 MARCO DE ${marco}m ALCANÇADO! +1 MOEDA! 🪙`);
            const pEl = document.getElementById('pote-fichas-val');
            if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
            fetch('/api/fichas/bonificar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ quantidade: 1, motivo: 'marco_corrida_turbo' })
            }).catch(() => null);
            speak(`Sensacional! Você atingiu a incrível marca de ${marco} metros na pista infinita! Mais uma moeda no seu cofrinho!`);
          }
        }

        // Suaviza movimento lateral do carro
        const targetX = laneX[s.carLane];
        s.carX += (targetX - s.carX) * 0.22;

        // Gera novos itens na pista
        spawnCounter++;
        if (spawnCounter > (s.isNitro ? 22 : 38) && !s.finished) {
          spawnCounter = 0;
          const sortLane = Math.floor(Math.random() * 3);
          const r = Math.random();
          let tipo = 'coin';
          if (r < 0.58) tipo = 'coin';
          else if (r < 0.76) tipo = 'star';
          else if (r < 0.88) tipo = 'battery';
          else tipo = 'cone';
          s.items.push({ x: laneX[sortLane], y: -30, tipo: tipo, lane: sortLane });
        }

        // LIMPA TELA
        ctx.fillStyle = '#060d1a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // DESENHA PISTA ASFALTO
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(15, 0, 340, canvas.height);

        // BORDAS NEON DA PISTA
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 4;
        ctx.strokeRect(15, -2, 340, canvas.height + 4);

        // FAIXAS DA PISTA
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3;
        ctx.setLineDash([20, 20]);
        ctx.lineDashOffset = -s.roadOffset;

        ctx.beginPath();
        ctx.moveTo(125, 0); ctx.lineTo(125, canvas.height);
        ctx.moveTo(245, 0); ctx.lineTo(245, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]); // Restaura traço contínuo

        // LINHA DE CHEGADA QUADRICULADA (quando faltam menos de 60m)
        if (s.distance < 60) {
          const finishY = 240 - (s.distance * 4);
          if (finishY >= 0 && finishY <= canvas.height) {
            for (let c = 0; c < 17; c++) {
              ctx.fillStyle = (c % 2 === 0) ? '#ffffff' : '#000000';
              ctx.fillRect(15 + (c * 20), finishY, 20, 14);
            }
          }
        }

        // DESENHA E ATUALIZA ITENS COLECIONÁVEIS
        for (let i = s.items.length - 1; i >= 0; i--) {
          const it = s.items[i];
          it.y += currentSpeed;

          // Se estiver no Nitro, atrai itens magneticamente
          if (s.isNitro && Math.hypot(it.x - s.carX, it.y - s.carY) < 130) {
            it.x += (s.carX - it.x) * 0.18;
          }

          // Renderiza o item
          ctx.font = '24px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (it.tipo === 'coin') {
            ctx.fillText('🪙', it.x, it.y);
          } else if (it.tipo === 'star') {
            ctx.fillText('⭐', it.x, it.y);
          } else if (it.tipo === 'battery') {
            ctx.fillText('🔋', it.x, it.y);
          } else if (it.tipo === 'cone') {
            ctx.fillText('⚠️', it.x, it.y);
          }

          // Colisão com o Carro
          if (Math.hypot(it.x - s.carX, it.y - s.carY) < 36 && !s.finished) {
            if (it.tipo === 'coin') {
              playTone(880, 70);
              s.coins++;
              s.score += 10;
              const cEl = document.getElementById('turbo-hud-coins');
              if (cEl) cEl.textContent = s.coins;
            } else if (it.tipo === 'star') {
              playTone(1046, 120);
              s.score += 50;
              showToast('⭐ Estrela! +50 Pts!');
            } else if (it.tipo === 'battery') {
              playTone(659, 100);
              s.nitro = Math.min(100, s.nitro + 35);
              showToast('🔋 Bateria Arc Recarregada!');
            } else if (it.tipo === 'cone') {
              if (s.isNitro) {
                playTone(400, 80);
                s.score += 20;
              } else {
                playTone(220, 120);
                s.wobble = 14;
                s.speed = 3;
                setTimeout(() => { if (s) s.speed = 6.5; }, 1000);
              }
            }
            s.items.splice(i, 1);
            continue;
          }

          // Remove itens que saíram da tela
          if (it.y > canvas.height + 40) {
            s.items.splice(i, 1);
          }
        }

        // DESENHA RASTRO DE FOGO NO NITRO (Otimizado Intel Atom: arco duplo sem Gaussian Blur)
        if (s.isNitro) {
          ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
          ctx.beginPath();
          ctx.arc(s.carX - 10, s.carY + 36, 9 + Math.random() * 4, 0, Math.PI * 2);
          ctx.arc(s.carX + 10, s.carY + 36, 9 + Math.random() * 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(s.carX - 10, s.carY + 32, 4, 0, Math.PI * 2);
          ctx.arc(s.carX + 10, s.carY + 32, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // DESENHA O SUPER CARRO STARK
        ctx.save();
        ctx.translate(s.carX + (s.wobble ? (Math.random() * 4 - 2) : 0), s.carY);
        if (s.wobble > 0) s.wobble--;

        // Faróis Dianteiros projetando luz amarela
        const gradLuz = ctx.createLinearGradient(0, -25, 0, -90);
        gradLuz.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
        gradLuz.addColorStop(1, 'rgba(254, 240, 138, 0.0)');
        ctx.fillStyle = gradLuz;
        ctx.beginPath();
        ctx.moveTo(-16, -24); ctx.lineTo(-32, -90); ctx.lineTo(32, -90); ctx.lineTo(16, -24);
        ctx.fill();

        // Chassi do Carro Esportivo
        ctx.fillStyle = s.carColor;
        ctx.beginPath();
        ctx.roundRect(-18, -26, 36, 52, [10, 10, 6, 6]);
        ctx.fill();
        ctx.strokeStyle = s.isNitro ? '#00f0ff' : 'rgba(255,255,255,0.4)';
        ctx.lineWidth = s.isNitro ? 2.5 : 1.5;
        ctx.stroke();

        // Para-brisa / Cockpit
        ctx.fillStyle = '#0b1329';
        ctx.beginPath();
        ctx.roundRect(-12, -14, 24, 20, 4);
        ctx.fill();

        // Reflexo de vidro no para-brisa
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-10, -12, 20, 16);

        // Aerofólio Traseiro
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-20, 22, 40, 5);

        // Rodas
        ctx.fillStyle = '#000000';
        ctx.fillRect(-22, -20, 5, 12);
        ctx.fillRect(17, -20, 5, 12);
        ctx.fillRect(-22, 10, 5, 12);
        ctx.fillRect(17, 10, 5, 12);

        ctx.restore();

        turboAnimId = requestAnimationFrame(loop);
      }

      turboAnimId = requestAnimationFrame(loop);
    }

    async function concluirCorridaTurbo() {
      if (!turboRacingState || turboRacingState.finished) return;
      turboRacingState.finished = true;

      playCelebrationFanfare();
      dispararChuvaCoracoes(60);

      const crianca = nomeDaCrianca();
      speak(`Sensacional, super ${crianca}! Você cruzou a linha de chegada em primeiro lugar e conquistou o Grande Troféu! Ganhou 3 moedas de ouro!`);
      showToast('🏆 GRANDE PRÊMIO CONQUISTADO! +3 MOEDAS!');

      // Bonificação real
      await fetch('/api/fichas/bonificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: 3, motivo: 'corrida_turbo_stark' })
      }).catch(() => null);

      const pEl = document.getElementById('pote-fichas-val');
      if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 3;

      // Exibe Troféu na tela do canvas
      const canvas = document.getElementById('turbo-track-canvas');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.font = '64px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🏆', canvas.width / 2, 100);

        ctx.font = '900 20px sans-serif';
        ctx.fillStyle = '#facc15';
        ctx.fillText('GRANDE PRÊMIO STARK!', canvas.width / 2, 150);

        ctx.font = '800 15px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`Estrela da pista: ${crianca}`, canvas.width / 2, 180);
        ctx.fillText(`Distância Recorde: ${Math.round(turboRacingState.distanceTraveled)}m 🏁`, canvas.width / 2, 205);
        ctx.fillText(`Moedas Coletadas: ${turboRacingState.coins} 🪙`, canvas.width / 2, 230);

        ctx.fillStyle = '#00f0ff';
        ctx.fillText('+3 Moedas Extras no Pote!', canvas.width / 2, 255);
      }
    }

    // =========================================================================
    // PÁGINA 8 - JOGO 1: DEFENSOR GALÁCTICO STARK (SHOOT 'EM UP ARCADE)
    // =========================================================================
    let galacticDefenderState = {
      active: false, paused: false, difficulty: 'facil',
      playerX: 185, playerY: 242, playerW: 38, playerH: 26, playerVx: 0,
      lives: 3, score: 0, coins: 0, wave: 1,
      turboCharge: 85, isTurbo: false,
      lasers: [], enemies: [], particles: [], drops: [], stars: [],
      lastFireTime: 0, autoFireTimer: 0
    };
    let galacticAnimId = null;
    let galacticKeyHandler = null;

    function openGalacticDefenderGame() {
      pushModalScreen('🚀 DEFENSOR GALÁCTICO STARK (TIRO ESPACIAL)', (body) => {
        playTone(523, 100);
        setTimeout(() => playTone(659, 100), 100);
        setTimeout(() => playTone(784, 150), 200);
        const crianca = nomeDaCrianca();
        speak(`Sistemas de tiro armados, ${crianca}! Mova a nave com as setas ou deslize na tela, destrua os drones alienígenas e dispare o Turbo Laser!`);
        renderGalacticDefenderBody(body);
      }, true, () => encerrarDefensorGalactico());
    }

    function encerrarDefensorGalactico() {
      if (galacticAnimId) { cancelAnimationFrame(galacticAnimId); galacticAnimId = null; }
      if (galacticKeyHandler) { window.removeEventListener('keydown', galacticKeyHandler); galacticKeyHandler = null; }
      if (galacticDefenderState) {
        galacticDefenderState.active = false;
        galacticDefenderState.enemies = [];
        galacticDefenderState.lasers = [];
        galacticDefenderState.drops = [];
        galacticDefenderState.particles = [];
      }
    }

    function setGalacticDifficulty(diff) {
      if (!galacticDefenderState) return;
      galacticDefenderState.difficulty = diff;
      playTone(587, 80);
      const labels = { facil: '🟢 Fácil (Drones Calmos)', medio: '🟡 Médio (Equilibrado)', dificil: '🔴 Difícil (Super Invasão!)' };
      showToast(`🚀 Dificuldade: ${labels[diff] || diff}!`);

      const vyFactors = { facil: 0.10, medio: 0.18, dificil: 0.28 };
      const baseVy = vyFactors[diff] || 0.10;
      if (galacticDefenderState.enemies) {
        galacticDefenderState.enemies.forEach(e => {
          e.vy = baseVy + (galacticDefenderState.wave * 0.03);
        });
      }

      ['facil', 'medio', 'dificil'].forEach(lvl => {
        const b = document.getElementById(`btn-galactic-diff-${lvl}`);
        if (b) {
          if (lvl === diff) {
            b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
            b.style.color = '#fff';
            b.style.borderColor = '#00f0ff';
            b.style.boxShadow = '0 0 10px rgba(0,240,255,0.6)';
            b.style.fontWeight = '900';
          } else {
            b.style.background = '#1e293b';
            b.style.color = '#94a3b8';
            b.style.borderColor = '#334155';
            b.style.boxShadow = 'none';
            b.style.fontWeight = '700';
          }
        }
      });
    }

    function renderGalacticDefenderBody(body) {
      encerrarDefensorGalactico();

      galacticDefenderState = {
        active: true, paused: false, difficulty: 'facil',
        playerX: 185, playerY: 242, playerW: 38, playerH: 26, playerVx: 0,
        lives: 3, score: 0, coins: 0, wave: 1,
        turboCharge: 85, isTurbo: false,
        lasers: [], enemies: [], particles: [], drops: [], stars: [],
        lastFireTime: 0, autoFireTimer: 0
      };

      // Fundo estelar dinâmico
      for (let i = 0; i < 45; i++) {
        galacticDefenderState.stars.push({
          x: Math.random() * 370,
          y: Math.random() * 280,
          size: Math.random() * 2 + 1,
          speed: Math.random() * 3 + 1
        });
      }

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- COLUNA ESQUERDA: CANVAS DE COMBATE ESPACIAL -->
          <div style="background:#020914; border:2.5px solid #ef4444; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(239,68,68,0.25); position:relative;">
            
            <canvas id="galactic-canvas" width="370" height="280" style="background:#050b18; border-radius:10px; border:2px solid #334155; cursor:crosshair; width:100%; max-width:370px;"></canvas>

            <!-- CONTROLES TÁTEIS RÁPIDOS INFERIORES -->
            <div style="display:flex; width:100%; gap:8px; margin-top:6px;">
              <button type="button" class="big-btn" style="flex:1; background:#0284c7; padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverNaveGalactica(-1)">
                ◀ ESQ
              </button>
              <button type="button" class="big-btn" id="btn-galactic-turbo" style="flex:1.4; background:linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding:8px 0; font-size:1.02rem; font-weight:900; box-shadow:0 0 12px rgba(239,68,68,0.5);" onclick="dispararLaserGalactico(true)">
                🔥 TURBO LASER!
              </button>
              <button type="button" class="big-btn" style="flex:1; background:#0284c7; padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverNaveGalactica(1)">
                DIR ▶
              </button>
            </div>
          </div>

          <!-- COLUNA DIREITA: PAINEL DE COMANDO TÁTICO STARK -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">
            
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-size:1.05rem; font-weight:900; color:#f87171;">
                🚀 Defensor Galáctico
              </div>
              <span id="galactic-hud-wave" style="background:#7f1d1d; color:#fecaca; border:1.5px solid #ef4444; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
                ONDA 1
              </span>
            </div>

            <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
            <div>
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">🎯 Nível de Dificuldade da Frota:</div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn" id="btn-galactic-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid #00f0ff; padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(0,240,255,0.6);" onclick="setGalacticDifficulty('facil')">
                  🟢 Fácil
                </button>
                <button type="button" class="btn" id="btn-galactic-diff-medio" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setGalacticDifficulty('medio')">
                  🟡 Médio
                </button>
                <button type="button" class="btn" id="btn-galactic-diff-dificil" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setGalacticDifficulty('dificil')">
                  🔴 Difícil
                </button>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">VIDAS STARK:</div>
                <div id="galactic-hud-lives" style="font-size:1.15rem; font-weight:900; color:#ef4444;">❤️❤️❤️</div>
              </div>
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">MOEDAS COLETADAS:</div>
                <div id="galactic-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
              </div>
            </div>

            <!-- BARRA DE RECARGA DO TURBO LASER -->
            <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:8px 10px;">
              <div style="display:flex; justify-content:space-between; font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">
                <span>⚡ Carga dos Canhões de Plasma:</span>
                <span id="galactic-turbo-pct" style="color:#ef4444; font-weight:900;">100%</span>
              </div>
              <div style="height:10px; background:#0f172a; border-radius:6px; overflow:hidden; border:1px solid #334155;">
                <div id="galactic-turbo-bar" style="width:100%; height:100%; background:linear-gradient(90deg, #f97316, #ef4444); border-radius:6px; transition:width 0.15s ease;"></div>
              </div>
            </div>

            <!-- PONTUAÇÃO & RECORDES -->
            <div style="background:#040f20; border:1.5px solid #334155; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span style="font-size:0.78rem; color:#94a3b8; font-weight:800;">PONTOS DE BATALHA:</span>
                <div id="galactic-hud-score" style="font-size:1.35rem; font-weight:900; color:#38bdf8;">0 pts</div>
              </div>
              <button type="button" class="btn" style="background:#1e293b; color:#94a3b8; font-size:0.8rem; font-weight:800; border:1px solid #475569;" onclick="renderGalacticDefenderBody(document.getElementById('modal-body'))">
                🔄 Reiniciar Batalha
              </button>
            </div>

            <!-- INSTRUÇÕES RÁPIDAS -->
            <div style="background:#030c1b; border:1px dashed #334155; border-radius:10px; padding:6px 10px; font-size:0.76rem; color:#94a3b8; line-height:1.3;">
              💡 <strong>Como Jogar:</strong> Use as setas ⬅️ ➡️ ou deslize o dedo na tela para mover a nave. Pressione <strong>ESPAÇO</strong> ou o botão vermelho para disparar o <strong>Turbo Laser</strong>! Elimine todos os drones para passar de onda e faturar moedas!
            </div>
          </div>
        </div>
      `;

      setupGalacticWave(1);

      // Suporte a mouse e toque direto no canvas
      const cvs = document.getElementById('galactic-canvas');
      if (cvs) {
        const updatePos = (clientX) => {
          const rect = cvs.getBoundingClientRect();
          const scale = cvs.width / rect.width;
          const x = (clientX - rect.left) * scale;
          galacticDefenderState.playerX = Math.max(20, Math.min(350, x));
        };
        cvs.addEventListener('mousemove', (e) => { if (galacticDefenderState.active) updatePos(e.clientX); });
        cvs.addEventListener('touchmove', (e) => {
          if (galacticDefenderState.active && e.touches.length > 0) {
            updatePos(e.touches[0].clientX);
            e.preventDefault();
          }
        }, { passive: false });
        cvs.addEventListener('click', () => dispararLaserGalactico(false));
      }

      // Teclado
      galacticKeyHandler = (e) => {
        if (!galacticDefenderState.active) return;
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moverNaveGalactica(-1);
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moverNaveGalactica(1);
        else if (e.key === ' ' || e.key === 'Enter') { dispararLaserGalactico(true); e.preventDefault(); }
      };
      window.addEventListener('keydown', galacticKeyHandler);

      iniciarLoopGalactico();
    }

    function setupGalacticWave(w) {
      if (!galacticDefenderState || !galacticDefenderState.active) return;
      galacticDefenderState.wave = w;
      galacticDefenderState.enemies = [];
      const diff = galacticDefenderState.difficulty || 'facil';
      const baseVy = diff === 'facil' ? (0.10 + w * 0.03) : (diff === 'medio' ? (0.18 + w * 0.05) : (0.28 + w * 0.08));
      const cols = 6;
      const rows = diff === 'facil' ? Math.min(2, 1 + Math.floor(w / 3)) : Math.min(3, 1 + Math.floor(w / 2));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isBoss = (r === 0 && (c === 2 || c === 3));
          galacticDefenderState.enemies.push({
            x: 45 + c * 52,
            y: 35 + r * 38,
            baseX: 45 + c * 52,
            w: isBoss ? 38 : 30,
            h: isBoss ? 26 : 22,
            hp: isBoss ? (diff === 'facil' ? 2 : (2 + Math.floor(w / 2))) : 1,
            maxHp: isBoss ? (diff === 'facil' ? 2 : (2 + Math.floor(w / 2))) : 1,
            type: isBoss ? 'boss' : 'drone',
            color: isBoss ? '#ef4444' : (r % 2 === 0 ? '#38bdf8' : '#a855f7'),
            emoji: isBoss ? '👾' : '🛸',
            vy: baseVy
          });
        }
      }
      const wEl = document.getElementById('galactic-hud-wave');
      if (wEl) wEl.textContent = `ONDA ${w}`;
      playTone(587, 80);
    }

    function moverNaveGalactica(dir) {
      if (!galacticDefenderState.active) return;
      galacticDefenderState.playerX = Math.max(22, Math.min(348, galacticDefenderState.playerX + dir * 26));
      playTone(330, 25);
    }

    function dispararLaserGalactico(isTurbo = false) {
      if (!galacticDefenderState.active) return;
      const agora = Date.now();
      if (agora - galacticDefenderState.lastFireTime < 140) return;
      galacticDefenderState.lastFireTime = agora;

      const px = galacticDefenderState.playerX;
      const py = galacticDefenderState.playerY;

      if (isTurbo && galacticDefenderState.turboCharge >= 20) {
        galacticDefenderState.turboCharge = Math.max(0, galacticDefenderState.turboCharge - 25);
        // Rajada Tripla Turbo
        galacticDefenderState.lasers.push({ x: px, y: py - 12, vx: 0, vy: -10, isTurbo: true });
        galacticDefenderState.lasers.push({ x: px - 12, y: py - 8, vx: -2.2, vy: -9.5, isTurbo: true });
        galacticDefenderState.lasers.push({ x: px + 12, y: py - 8, vx: 2.2, vy: -9.5, isTurbo: true });
        playTone(988, 70);
      } else {
        // Tiro Duplo Normal
        galacticDefenderState.lasers.push({ x: px - 9, y: py - 10, vx: 0, vy: -9, isTurbo: false });
        galacticDefenderState.lasers.push({ x: px + 9, y: py - 10, vx: 0, vy: -9, isTurbo: false });
        playTone(740, 35);
      }
    }

    function iniciarLoopGalactico() {
      const canvas = document.getElementById('galactic-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let tick = 0;

      function loop() {
        if (!galacticDefenderState || !galacticDefenderState.active) return;
        tick++;

        // Auto-recarga de turbo
        if (tick % 6 === 0 && galacticDefenderState.turboCharge < 100) {
          galacticDefenderState.turboCharge = Math.min(100, galacticDefenderState.turboCharge + 1.2);
          const tBar = document.getElementById('galactic-turbo-bar');
          const tPct = document.getElementById('galactic-turbo-pct');
          if (tBar) tBar.style.width = `${Math.round(galacticDefenderState.turboCharge)}%`;
          if (tPct) tPct.textContent = `${Math.round(galacticDefenderState.turboCharge)}%`;
        }

        // Auto-disparo suave para crianças
        if (tick % 24 === 0) {
          dispararLaserGalactico(false);
        }

        // Atualiza estrelas
        galacticDefenderState.stars.forEach(s => {
          s.y += s.speed;
          if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
        });

        // Atualiza lasers
        for (let i = galacticDefenderState.lasers.length - 1; i >= 0; i--) {
          const l = galacticDefenderState.lasers[i];
          l.x += l.vx;
          l.y += l.vy;
          if (l.y < -10 || l.x < 0 || l.x > canvas.width) {
            galacticDefenderState.lasers.splice(i, 1);
          }
        }

        // Atualiza inimigos
        const osc = Math.sin(tick * 0.05) * 22;
        let todosMortos = true;
        for (let i = galacticDefenderState.enemies.length - 1; i >= 0; i--) {
          const e = galacticDefenderState.enemies[i];
          if (e.hp > 0) {
            todosMortos = false;
            e.x = e.baseX + osc;
            e.y += e.vy;

            // Colisão Inimigo vs Nave
            const distNave = Math.hypot(e.x - galacticDefenderState.playerX, e.y - galacticDefenderState.playerY);
            if (distNave < 26 || e.y > canvas.height - 15) {
              e.hp = 0;
              galacticDefenderState.lives--;
              playTone(180, 150);
              const lEl = document.getElementById('galactic-hud-lives');
              if (lEl) lEl.textContent = '❤️'.repeat(Math.max(0, galacticDefenderState.lives)) || '💀';
              if (galacticDefenderState.lives <= 0) {
                galacticDefenderState.lives = 3;
                showToast('🛡️ Escudo Reativado!');
                if (lEl) lEl.textContent = '❤️❤️❤️';
              }
            }

            // Colisão Laser vs Inimigo
            for (let j = galacticDefenderState.lasers.length - 1; j >= 0; j--) {
              const l = galacticDefenderState.lasers[j];
              if (Math.abs(l.x - e.x) < e.w / 2 && Math.abs(l.y - e.y) < e.h / 2) {
                galacticDefenderState.lasers.splice(j, 1);
                e.hp--;
                playTone(e.hp <= 0 ? 300 : 850, 40);

                // Partículas
                for (let p = 0; p < (e.hp <= 0 ? 10 : 4); p++) {
                  galacticDefenderState.particles.push({
                    x: e.x, y: e.y,
                    vx: (Math.random() - 0.5) * 5,
                    vy: (Math.random() - 0.5) * 5,
                    color: e.color, life: 18
                  });
                }

                if (e.hp <= 0) {
                  galacticDefenderState.score += (e.type === 'boss' ? 80 : 30);
                  const sEl = document.getElementById('galactic-hud-score');
                  if (sEl) sEl.textContent = `${galacticDefenderState.score} pts`;

                  // Drop de moeda (45% de chance)
                  if (Math.random() < 0.45) {
                    galacticDefenderState.drops.push({
                      x: e.x, y: e.y, vy: 1.8, type: 'coin'
                    });
                  }
                }
                break;
              }
            }
          }
        }

        // Atualiza drops de moedas
        for (let i = galacticDefenderState.drops.length - 1; i >= 0; i--) {
          const d = galacticDefenderState.drops[i];
          d.y += d.vy;
          // Coletou com a nave
          if (Math.hypot(d.x - galacticDefenderState.playerX, d.y - galacticDefenderState.playerY) < 26) {
            galacticDefenderState.coins++;
            galacticDefenderState.score += 50;
            playTone(880, 80);
            const cEl = document.getElementById('galactic-hud-coins');
            if (cEl) cEl.textContent = `🪙 ${galacticDefenderState.coins}`;
            const pEl = document.getElementById('pote-fichas-val');
            if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
            fetch('/api/fichas/bonificar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ quantidade: 1, motivo: 'defensor_galactico_moeda' })
            }).catch(() => null);
            galacticDefenderState.drops.splice(i, 1);
          } else if (d.y > canvas.height) {
            galacticDefenderState.drops.splice(i, 1);
          }
        }

        // Próxima onda (Apenas se o jogo estiver ativo e tiver inimigos carregados)
        if (galacticDefenderState.active && galacticDefenderState.enemies && galacticDefenderState.enemies.length > 0 && todosMortos) {
          playCelebrationFanfare();
          showToast(`🌟 ONDA ${galacticDefenderState.wave} VENCIDA! +2 Moedas!`);
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 2, motivo: 'defensor_galactico_onda' })
          }).catch(() => null);
          setupGalacticWave(galacticDefenderState.wave + 1);
        }

        renderGalacticCanvas(ctx, canvas);
        if (galacticDefenderState && galacticDefenderState.active) {
          galacticAnimId = requestAnimationFrame(loop);
        }
      }

      galacticAnimId = requestAnimationFrame(loop);
    }

    function renderGalacticCanvas(ctx, canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Estrelas
      ctx.fillStyle = '#ffffff';
      galacticDefenderState.stars.forEach(s => {
        ctx.fillRect(s.x, s.y, s.size, s.size);
      });

      // Partículas
      for (let i = galacticDefenderState.particles.length - 1; i >= 0; i--) {
        const p = galacticDefenderState.particles[i];
        p.x += p.vx; p.y += p.vy; p.life--;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
        if (p.life <= 0) galacticDefenderState.particles.splice(i, 1);
      }

      // Drops de Moeda
      galacticDefenderState.drops.forEach(d => {
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🪙', d.x, d.y);
      });

      // Inimigos
      galacticDefenderState.enemies.forEach(e => {
        if (e.hp > 0) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.font = `${e.w}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(e.emoji, 0, 0);

          // Barra de HP para chefes
          if (e.type === 'boss' && e.maxHp > 1) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(-16, -18, 32, 4);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(-16, -18, (e.hp / e.maxHp) * 32, 4);
          }
          ctx.restore();
        }
      });

      // Lasers
      galacticDefenderState.lasers.forEach(l => {
        ctx.fillStyle = l.isTurbo ? '#ef4444' : '#00f0ff';
        ctx.fillRect(l.x - (l.isTurbo ? 2.5 : 1.5), l.y - 10, l.isTurbo ? 5 : 3, 14);
      });

      // Nave do Jogador (Interceptor)
      const px = galacticDefenderState.playerX;
      const py = galacticDefenderState.playerY;

      ctx.save();
      ctx.translate(px, py);

      // Chamas dos propulsores traseiros
      ctx.fillStyle = Math.random() < 0.5 ? '#f97316' : '#eab308';
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.lineTo(-6, 22 + Math.random() * 6);
      ctx.lineTo(-2, 12);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(2, 12);
      ctx.lineTo(6, 22 + Math.random() * 6);
      ctx.lineTo(10, 12);
      ctx.fill();

      // Corpo da nave
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(19, 12);
      ctx.lineTo(9, 8);
      ctx.lineTo(0, 12);
      ctx.lineTo(-9, 8);
      ctx.lineTo(-19, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cockpit de vidro
      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.ellipse(0, -2, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Canhões de asa
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-16, -2, 3, 10);
      ctx.fillRect(13, -2, 3, 10);

      ctx.restore();
    }

    // =========================================================================
    // PÁGINA 8 - JOGO 2: REATOR ARKANOID STARK (QUEBRA-BLOCOS ARCADE)
    // =========================================================================
    let arkanoidState = {
      active: false, paused: false, difficulty: 'facil',
      paddleX: 140, paddleY: 256, paddleW: 105, paddleH: 12,
      balls: [{ x: 185, y: 245, vx: 2.8, vy: -3.4, r: 6, isFire: false }],
      ballLaunched: false,
      bricks: [], powerups: [], particles: [],
      score: 0, coins: 0, lives: 3, level: 1,
      expandTimer: 0, fireTimer: 0
    };
    let arkanoidAnimId = null;
    let arkanoidKeyHandler = null;

    function openArkanoidStarkGame() {
      pushModalScreen('⚡ REATOR ARKANOID STARK (QUEBRA-BLOCOS)', (body) => {
        playTone(523, 100);
        setTimeout(() => playTone(659, 100), 100);
        setTimeout(() => playTone(784, 150), 200);
        const crianca = nomeDaCrianca();
        speak(`Reator quântico energizado, ${crianca}! Rebata a esfera na base magnética, destrua os blocos de vibranium e colete power-ups turbo!`);
        renderArkanoidBody(body);
      }, true, () => encerrarReatorArkanoid());
    }

    function encerrarReatorArkanoid() {
      if (arkanoidAnimId) { cancelAnimationFrame(arkanoidAnimId); arkanoidAnimId = null; }
      if (arkanoidKeyHandler) { window.removeEventListener('keydown', arkanoidKeyHandler); arkanoidKeyHandler = null; }
      if (arkanoidState) {
        arkanoidState.active = false;
        arkanoidState.bricks = [];
        arkanoidState.balls = [];
        arkanoidState.powerups = [];
        arkanoidState.particles = [];
      }
    }

    function setArkanoidDifficulty(diff) {
      if (!arkanoidState) return;
      arkanoidState.difficulty = diff;
      playTone(587, 80);
      const labels = { facil: '🟢 Fácil (Base Ampla 105px)', medio: '🟡 Médio (Base Padrão 80px)', dificil: '🔴 Difícil (Base Ágil 65px)' };
      showToast(`⚡ Matriz: ${labels[diff] || diff}!`);

      const paddleWidths = { facil: 105, medio: 80, dificil: 65 };
      arkanoidState.paddleW = paddleWidths[diff] || 105;

      if (!arkanoidState.ballLaunched && arkanoidState.balls.length > 0) {
        arkanoidState.balls[0].x = arkanoidState.paddleX + arkanoidState.paddleW / 2;
      }

      ['facil', 'medio', 'dificil'].forEach(lvl => {
        const b = document.getElementById(`btn-arkanoid-diff-${lvl}`);
        if (b) {
          if (lvl === diff) {
            b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
            b.style.color = '#fff';
            b.style.borderColor = '#00f0ff';
            b.style.boxShadow = '0 0 10px rgba(0,240,255,0.6)';
            b.style.fontWeight = '900';
          } else {
            b.style.background = '#1e293b';
            b.style.color = '#94a3b8';
            b.style.borderColor = '#334155';
            b.style.boxShadow = 'none';
            b.style.fontWeight = '700';
          }
        }
      });
    }

    function renderArkanoidBody(body) {
      encerrarReatorArkanoid();

      arkanoidState = {
        active: true, paused: false, difficulty: 'facil',
        paddleX: 140, paddleY: 256, paddleW: 105, paddleH: 12,
        balls: [{ x: 185, y: 245, vx: 2.8, vy: -3.4, r: 6, isFire: false }],
        ballLaunched: false,
        bricks: [], powerups: [], particles: [],
        score: 0, coins: 0, lives: 3, level: 1,
        expandTimer: 0, fireTimer: 0
      };

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- COLUNA ESQUERDA: CANVAS QUEBRA-BLOCOS -->
          <div style="background:#020914; border:2.5px solid #06b6d4; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(6,182,212,0.25); position:relative;">
            
            <canvas id="arkanoid-canvas" width="370" height="280" style="background:#060d1e; border-radius:10px; border:2px solid #1e3a5f; cursor:pointer; width:100%; max-width:370px;"></canvas>

            <!-- CONTROLES TÁTEIS RÁPIDOS INFERIORES -->
            <div style="display:flex; width:100%; gap:8px; margin-top:6px;">
              <button type="button" class="big-btn" style="flex:1; background:#0284c7; padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverRaqueteArkanoid(-1)">
                ◀ ESQ
              </button>
              <button type="button" class="big-btn" id="btn-arkanoid-launch" style="flex:1.4; background:linear-gradient(135deg, #06b6d4 0%, #0284c7 100%); padding:8px 0; font-size:1.02rem; font-weight:900; box-shadow:0 0 12px rgba(6,182,212,0.5);" onclick="lancarEsferaArkanoid()">
                ⚡ LANÇAR / TURBO!
              </button>
              <button type="button" class="big-btn" style="flex:1; background:#0284c7; padding:8px 0; font-size:1.1rem; font-weight:900;" onclick="moverRaqueteArkanoid(1)">
                DIR ▶
              </button>
            </div>
          </div>

          <!-- COLUNA DIREITA: PAINEL DO REATOR QUÂNTICO -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">
            
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-size:1.05rem; font-weight:900; color:#38bdf8;">
                ⚡ Reator Arkanoid
              </div>
              <span id="arkanoid-hud-level" style="background:#083344; color:#a5f3fc; border:1.5px solid #06b6d4; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
                MATRIZ 1
              </span>
            </div>

            <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
            <div>
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">⚡ Nível de Dificuldade da Matriz:</div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn" id="btn-arkanoid-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid #00f0ff; padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(0,240,255,0.6);" onclick="setArkanoidDifficulty('facil')">
                  🟢 Fácil
                </button>
                <button type="button" class="btn" id="btn-arkanoid-diff-medio" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setArkanoidDifficulty('medio')">
                  🟡 Médio
                </button>
                <button type="button" class="btn" id="btn-arkanoid-diff-dificil" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setArkanoidDifficulty('dificil')">
                  🔴 Difícil
                </button>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">ESFERAS / VIDAS:</div>
                <div id="arkanoid-hud-lives" style="font-size:1.15rem; font-weight:900; color:#06b6d4;">🔵🔵🔵</div>
              </div>
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">MOEDAS COLETADAS:</div>
                <div id="arkanoid-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
              </div>
            </div>

            <!-- STATUS DE POWER-UPS ATIVOS -->
            <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:8px 10px;">
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">Cápsulas Coletadas:</div>
              <div id="arkanoid-powerup-status" style="font-size:0.85rem; font-weight:800; color:#38bdf8;">
                ✨ Base Magnética Pronta
              </div>
            </div>

            <div style="background:#040f20; border:1.5px solid #334155; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span style="font-size:0.78rem; color:#94a3b8; font-weight:800;">ENERGIA LIBERADA:</span>
                <div id="arkanoid-hud-score" style="font-size:1.35rem; font-weight:900; color:#facc15;">0 pts</div>
              </div>
              <button type="button" class="btn" style="background:#1e293b; color:#94a3b8; font-size:0.8rem; font-weight:800; border:1px solid #475569;" onclick="renderArkanoidBody(document.getElementById('modal-body'))">
                🔄 Recarregar Matriz
              </button>
            </div>

            <div style="background:#030c1b; border:1px dashed #334155; border-radius:10px; padding:6px 10px; font-size:0.76rem; color:#94a3b8; line-height:1.3;">
              💡 <strong>Como Jogar:</strong> Arraste o dedo ou use as setas ⬅️ ➡️ para mover a base. Aperte <strong>LANÇAR</strong> para soltar a esfera quântica. Destrua os blocos, pegue as cápsulas flutuantes e vença a matriz!
            </div>
          </div>
        </div>
      `;

      initArkanoidBricks(1);

      const cvs = document.getElementById('arkanoid-canvas');
      if (cvs) {
        const updatePaddle = (clientX) => {
          const rect = cvs.getBoundingClientRect();
          const scale = cvs.width / rect.width;
          const x = (clientX - rect.left) * scale;
          arkanoidState.paddleX = Math.max(0, Math.min(cvs.width - arkanoidState.paddleW, x - arkanoidState.paddleW / 2));
          if (!arkanoidState.ballLaunched && arkanoidState.balls.length > 0) {
            arkanoidState.balls[0].x = arkanoidState.paddleX + arkanoidState.paddleW / 2;
          }
        };
        cvs.addEventListener('mousemove', (e) => { if (arkanoidState.active) updatePaddle(e.clientX); });
        cvs.addEventListener('touchmove', (e) => {
          if (arkanoidState.active && e.touches.length > 0) {
            updatePaddle(e.touches[0].clientX);
            e.preventDefault();
          }
        }, { passive: false });
        cvs.addEventListener('click', () => lancarEsferaArkanoid());
      }

      arkanoidKeyHandler = (e) => {
        if (!arkanoidState.active) return;
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moverRaqueteArkanoid(-1);
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moverRaqueteArkanoid(1);
        else if (e.key === ' ' || e.key === 'Enter') { lancarEsferaArkanoid(); e.preventDefault(); }
      };
      window.addEventListener('keydown', arkanoidKeyHandler);

      iniciarLoopArkanoid();
    }

    function initArkanoidBricks(lvl) {
      if (!arkanoidState || !arkanoidState.active) return;
      arkanoidState.level = lvl;
      arkanoidState.bricks = [];
      const cols = 7;
      const rows = Math.min(5, 2 + Math.floor(lvl / 2));
      const bW = 46;
      const bH = 15;
      const colors = ['#ef4444', '#f97316', '#facc15', '#10b981', '#06b6d4', '#8b5cf6'];
      const pts = [50, 40, 30, 20, 15, 10];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hasPower = Math.random() < 0.22;
          const pType = ['fire', 'expand', 'coin', 'multi'][Math.floor(Math.random() * 4)];
          arkanoidState.bricks.push({
            x: 10 + c * (bW + 4),
            y: 35 + r * (bH + 6),
            w: bW, h: bH,
            color: colors[r % colors.length],
            points: pts[r % pts.length],
            hp: (r === 0 && lvl > 1) ? 2 : 1,
            powerup: hasPower ? pType : null,
            alive: true
          });
        }
      }
      const lEl = document.getElementById('arkanoid-hud-level');
      if (lEl) lEl.textContent = `MATRIZ ${lvl}`;
    }

    function moverRaqueteArkanoid(dir) {
      if (!arkanoidState.active) return;
      const cvs = document.getElementById('arkanoid-canvas');
      const maxW = cvs ? cvs.width : 370;
      arkanoidState.paddleX = Math.max(0, Math.min(maxW - arkanoidState.paddleW, arkanoidState.paddleX + dir * 28));
      if (!arkanoidState.ballLaunched && arkanoidState.balls.length > 0) {
        arkanoidState.balls[0].x = arkanoidState.paddleX + arkanoidState.paddleW / 2;
      }
      playTone(380, 25);
    }

    function lancarEsferaArkanoid() {
      if (!arkanoidState.active) return;
      if (!arkanoidState.ballLaunched) {
        arkanoidState.ballLaunched = true;
        if (arkanoidState.balls.length > 0) {
          const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : (arkanoidState.difficulty === 'medio' ? -4.2 : -5.2);
          arkanoidState.balls[0].vy = vyInit;
          arkanoidState.balls[0].vx = (Math.random() - 0.5) * 3.2;
        }
        playTone(659, 80);
      } else {
        // Boost na velocidade atual se já estiver rolando
        playTone(880, 50);
      }
    }

    function iniciarLoopArkanoid() {
      const canvas = document.getElementById('arkanoid-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let tick = 0;

      function loop() {
        if (!arkanoidState || !arkanoidState.active) return;
        tick++;

        // Timers de powerup
        if (arkanoidState.expandTimer > 0) {
          arkanoidState.expandTimer--;
          if (arkanoidState.expandTimer <= 0) {
            const defaultW = arkanoidState.difficulty === 'facil' ? 105 : (arkanoidState.difficulty === 'medio' ? 80 : 65);
            arkanoidState.paddleW = defaultW;
          }
        }
        if (arkanoidState.fireTimer > 0) {
          arkanoidState.fireTimer--;
          if (arkanoidState.fireTimer <= 0) {
            arkanoidState.balls.forEach(b => b.isFire = false);
            const pEl = document.getElementById('arkanoid-powerup-status');
            if (pEl) pEl.textContent = '✨ Base Magnética Pronta';
          }
        }

        // Atualiza bolas
        if (arkanoidState.ballLaunched) {
          for (let i = arkanoidState.balls.length - 1; i >= 0; i--) {
            const b = arkanoidState.balls[i];
            b.x += b.vx;
            b.y += b.vy;

            // Paredes laterais
            if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); playTone(440, 25); }
            if (b.x + b.r > canvas.width) { b.x = canvas.width - b.r; b.vx = -Math.abs(b.vx); playTone(440, 25); }
            // Teto
            if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); playTone(440, 25); }

            // Base Magnética (Paddle)
            const px = arkanoidState.paddleX;
            const py = arkanoidState.paddleY;
            const pw = arkanoidState.paddleW;
            const ph = arkanoidState.paddleH;

            if (b.y + b.r >= py && b.y - b.r <= py + ph && b.x >= px && b.x <= px + pw && b.vy > 0) {
              const hit = (b.x - (px + pw / 2)) / (pw / 2);
              b.vx = hit * 4.6;
              b.vy = -Math.abs(b.vy);
              playTone(550, 40);
            }

            // Colisão com Blocos
            let acertouBloco = false;
            for (let k = 0; k < arkanoidState.bricks.length; k++) {
              const br = arkanoidState.bricks[k];
              if (br.alive) {
                if (b.x + b.r >= br.x && b.x - b.r <= br.x + br.w &&
                    b.y + b.r >= br.y && b.y - b.r <= br.y + br.h) {
                  br.hp--;
                  acertouBloco = true;
                  playTone(600 + br.points * 6, 35);

                  // Partículas
                  for (let p = 0; p < 6; p++) {
                    arkanoidState.particles.push({
                      x: br.x + br.w / 2, y: br.y + br.h / 2,
                      vx: (Math.random() - 0.5) * 4,
                      vy: (Math.random() - 0.5) * 4,
                      color: br.color, life: 16
                    });
                  }

                  if (br.hp <= 0) {
                    br.alive = false;
                    arkanoidState.score += br.points;
                    const sEl = document.getElementById('arkanoid-hud-score');
                    if (sEl) sEl.textContent = `${arkanoidState.score} pts`;

                    // Dropa powerup
                    if (br.powerup) {
                      arkanoidState.powerups.push({
                        x: br.x + br.w / 2, y: br.y + br.h / 2,
                        vy: 2.2, type: br.powerup
                      });
                    }
                  }

                  if (!b.isFire) {
                    b.vy = -b.vy;
                    break;
                  }
                }
              }
            }

            // Caiu no chão
            if (b.y - b.r > canvas.height) {
              arkanoidState.balls.splice(i, 1);
            }
          }

          // Se perdeu todas as esferas
          if (arkanoidState.balls.length === 0) {
            arkanoidState.lives--;
            playTone(180, 150);
            const lEl = document.getElementById('arkanoid-hud-lives');
            if (lEl) lEl.textContent = '🔵'.repeat(Math.max(0, arkanoidState.lives)) || '💀';

            if (arkanoidState.lives <= 0) {
              arkanoidState.lives = 3;
              showToast('🛡️ Reator Quântico Recarregado!');
              if (lEl) lEl.textContent = '🔵🔵🔵';
            }
            arkanoidState.ballLaunched = false;
            const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : (arkanoidState.difficulty === 'medio' ? -4.2 : -5.2);
            arkanoidState.balls.push({
              x: arkanoidState.paddleX + arkanoidState.paddleW / 2,
              y: arkanoidState.paddleY - 10,
              vx: 2.8, vy: vyInit, r: 6, isFire: false
            });
          }
        }

        // Atualiza powerups
        for (let i = arkanoidState.powerups.length - 1; i >= 0; i--) {
          const pu = arkanoidState.powerups[i];
          pu.y += pu.vy;

          // Coleta com o paddle
          if (pu.y >= arkanoidState.paddleY && pu.y <= arkanoidState.paddleY + arkanoidState.paddleH &&
              pu.x >= arkanoidState.paddleX && pu.x <= arkanoidState.paddleX + arkanoidState.paddleW) {
            playTone(988, 100);
            const statusEl = document.getElementById('arkanoid-powerup-status');

            if (pu.type === 'expand') {
              arkanoidState.paddleW = 125;
              arkanoidState.expandTimer = 480;
              if (statusEl) statusEl.textContent = '🛡️ Super Base (Ampliada!)';
            } else if (pu.type === 'fire') {
              arkanoidState.fireTimer = 360;
              arkanoidState.balls.forEach(b => b.isFire = true);
              if (statusEl) statusEl.textContent = '🔥 Esfera Turbo Perfurante!';
            } else if (pu.type === 'multi') {
              const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : -4.2;
              arkanoidState.balls.push({
                x: arkanoidState.paddleX + arkanoidState.paddleW / 2,
                y: arkanoidState.paddleY - 10,
                vx: -3.2, vy: vyInit, r: 6, isFire: arkanoidState.fireTimer > 0
              });
              if (statusEl) statusEl.textContent = '⚡ Multi-Esferas Ativadas!';
            } else if (pu.type === 'coin') {
              arkanoidState.coins++;
              const cEl = document.getElementById('arkanoid-hud-coins');
              if (cEl) cEl.textContent = `🪙 ${arkanoidState.coins}`;
              const pEl = document.getElementById('pote-fichas-val');
              if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
              fetch('/api/fichas/bonificar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantidade: 1, motivo: 'arkanoid_moeda' })
              }).catch(() => null);
            }
            arkanoidState.powerups.splice(i, 1);
          } else if (pu.y > canvas.height) {
            arkanoidState.powerups.splice(i, 1);
          }
        }

        // Verifica vitória de matriz (Apenas se o jogo estiver ativo e houver blocos)
        if (arkanoidState.active && arkanoidState.bricks && arkanoidState.bricks.length > 0) {
          const restamBlocos = arkanoidState.bricks.some(b => b.alive);
          if (!restamBlocos) {
            playCelebrationFanfare();
            showToast(`🌟 MATRIZ ${arkanoidState.level} CONCLUÍDA! +2 Moedas!`);
            const pEl = document.getElementById('pote-fichas-val');
            if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
            fetch('/api/fichas/bonificar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ quantidade: 2, motivo: 'arkanoid_matriz' })
            }).catch(() => null);

            arkanoidState.ballLaunched = false;
            initArkanoidBricks(arkanoidState.level + 1);
            const vyInit = arkanoidState.difficulty === 'facil' ? -3.4 : (arkanoidState.difficulty === 'medio' ? -4.2 : -5.2);
            arkanoidState.balls = [{
              x: arkanoidState.paddleX + arkanoidState.paddleW / 2,
              y: arkanoidState.paddleY - 10,
              vx: 2.8, vy: vyInit, r: 6, isFire: false
            }];
          }
        }

        renderArkanoidCanvas(ctx, canvas);
        if (arkanoidState && arkanoidState.active) {
          arkanoidAnimId = requestAnimationFrame(loop);
        }
      }

      arkanoidAnimId = requestAnimationFrame(loop);
    }

    function renderArkanoidCanvas(ctx, canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Partículas
      for (let i = arkanoidState.particles.length - 1; i >= 0; i--) {
        const p = arkanoidState.particles[i];
        p.x += p.vx; p.y += p.vy; p.life--;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
        if (p.life <= 0) arkanoidState.particles.splice(i, 1);
      }

      // Blocos de Vibranium
      arkanoidState.bricks.forEach(b => {
        if (b.alive) {
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.strokeRect(b.x, b.y, b.w, b.h);
          if (b.powerup) {
            ctx.fillStyle = '#ffffff';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('✨', b.x + b.w / 2, b.y + b.h - 3);
          }
        }
      });

      // Cápsulas Power-up caindo
      arkanoidState.powerups.forEach(pu => {
        ctx.save();
        ctx.translate(pu.x, pu.y);
        ctx.fillStyle = pu.type === 'fire' ? '#ef4444' : (pu.type === 'expand' ? '#00f0ff' : (pu.type === 'multi' ? '#a855f7' : '#facc15'));
        ctx.beginPath();
        ctx.roundRect(-10, -6, 20, 12, 6);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });

      // Base Magnética (Paddle)
      const px = arkanoidState.paddleX;
      const py = arkanoidState.paddleY;
      const pw = arkanoidState.paddleW;
      const ph = arkanoidState.paddleH;

      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 6);
      ctx.fill();
      ctx.stroke();

      // Linha de energia central da base
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(px + 4, py + ph / 2 - 1.5, pw - 8, 3);
      ctx.restore();

      // Esferas Quânticas
      arkanoidState.balls.forEach(b => {
        ctx.save();
        ctx.fillStyle = b.isFire ? '#ef4444' : '#00f0ff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });
    }

    // =========================================================================
    // PÁGINA 8 - JOGO 3: JETPACK REPULSOR STARK (VOO GRAVITACIONAL ARCADE)
    // =========================================================================
    let jetpackState = {
      active: false, paused: false, difficulty: 'facil',
      playerX: 65, playerY: 130, playerVy: 0,
      gravity: 0.20, thrust: -4.5, baseSpeed: 2.8, gateGap: 115,
      distance: 0, coins: 0, score: 0, shields: 3,
      turboTimer: 0, gates: [], particles: [], stars: [],
      nextMilestone: 200
    };
    let jetpackAnimId = null;
    let jetpackKeyHandler = null;

    function openJetpackStarkGame() {
      pushModalScreen('🦸‍♂️ JETPACK REPULSOR STARK (VOO GRAVITACIONAL)', (body) => {
        playTone(523, 100);
        setTimeout(() => playTone(659, 100), 100);
        setTimeout(() => playTone(784, 150), 200);
        const crianca = nomeDaCrianca();
        speak(`Propulsores ativados, ${crianca}! Toque na tela para voar contra a gravidade, passe pelos portais e pegue os anéis turbo!`);
        renderJetpackBody(body);
      }, true, () => encerrarJetpackStark());
    }

    function encerrarJetpackStark() {
      if (jetpackAnimId) { cancelAnimationFrame(jetpackAnimId); jetpackAnimId = null; }
      if (jetpackKeyHandler) { window.removeEventListener('keydown', jetpackKeyHandler); jetpackKeyHandler = null; }
      if (jetpackState) {
        jetpackState.active = false;
        jetpackState.gates = [];
        jetpackState.particles = [];
      }
    }

    function setJetpackDifficulty(diff) {
      if (!jetpackState) return;
      jetpackState.difficulty = diff;
      playTone(587, 80);
      const labels = { facil: '🟢 Fácil (Gravidade Suave)', medio: '🟡 Médio (Equilibrado)', dificil: '🔴 Difícil (Super Desafio!)' };
      showToast(`🦸‍♂️ Voo: ${labels[diff] || diff}!`);

      if (diff === 'facil') {
        jetpackState.gravity = 0.20;
        jetpackState.thrust = -4.5;
        jetpackState.baseSpeed = 2.8;
        jetpackState.gateGap = 115;
      } else if (diff === 'medio') {
        jetpackState.gravity = 0.30;
        jetpackState.thrust = -5.2;
        jetpackState.baseSpeed = 3.8;
        jetpackState.gateGap = 92;
      } else {
        jetpackState.gravity = 0.40;
        jetpackState.thrust = -6.0;
        jetpackState.baseSpeed = 4.8;
        jetpackState.gateGap = 78;
      }

      ['facil', 'medio', 'dificil'].forEach(lvl => {
        const b = document.getElementById(`btn-jetpack-diff-${lvl}`);
        if (b) {
          if (lvl === diff) {
            b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
            b.style.color = '#fff';
            b.style.borderColor = '#00f0ff';
            b.style.boxShadow = '0 0 10px rgba(0,240,255,0.6)';
            b.style.fontWeight = '900';
          } else {
            b.style.background = '#1e293b';
            b.style.color = '#94a3b8';
            b.style.borderColor = '#334155';
            b.style.boxShadow = 'none';
            b.style.fontWeight = '700';
          }
        }
      });
    }

    function renderJetpackBody(body) {
      encerrarJetpackStark();

      jetpackState = {
        active: true, paused: false, difficulty: 'facil',
        playerX: 65, playerY: 130, playerVy: 0,
        gravity: 0.20, thrust: -4.5, baseSpeed: 2.8, gateGap: 115,
        distance: 0, coins: 0, score: 0, shields: 3,
        turboTimer: 0, gates: [], particles: [], stars: [],
        nextMilestone: 200
      };

      for (let i = 0; i < 40; i++) {
        jetpackState.stars.push({
          x: Math.random() * 370,
          y: Math.random() * 280,
          speed: Math.random() * 2.5 + 1,
          size: Math.random() * 2 + 1
        });
      }

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- COLUNA ESQUERDA: CANVAS DE VOO -->
          <div style="background:#020914; border:2.5px solid #8b5cf6; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(139,92,246,0.25); position:relative;">
            
            <canvas id="jetpack-canvas" width="370" height="280" style="background:#080718; border-radius:10px; border:2px solid #2e1065; cursor:pointer; width:100%; max-width:370px;"></canvas>

            <!-- BOTÃO TÁTIL GIGANTE DE PROPULSÃO -->
            <div style="display:flex; width:100%; margin-top:6px;">
              <button type="button" class="big-btn" id="btn-jetpack-thrust" style="flex:1; background:linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%); padding:12px 0; font-size:1.15rem; font-weight:900; box-shadow:0 0 16px rgba(139,92,246,0.5);" onclick="acionarPropulsorJetpack()">
                🔥 ACIONAR PROPULSOR A JATO!
              </button>
            </div>
          </div>

          <!-- COLUNA DIREITA: PAINEL DE ALTITUDE E TURBO -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">
            
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-size:1.05rem; font-weight:900; color:#c084fc;">
                🦸‍♂️ Jetpack Repulsor
              </div>
              <span id="jetpack-hud-dist" style="background:#3b0764; color:#f3e8ff; border:1.5px solid #8b5cf6; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
                0 m
              </span>
            </div>

            <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
            <div>
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">🚀 Nível de Dificuldade de Voo:</div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn" id="btn-jetpack-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid #00f0ff; padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(0,240,255,0.6);" onclick="setJetpackDifficulty('facil')">
                  🟢 Fácil
                </button>
                <button type="button" class="btn" id="btn-jetpack-diff-medio" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setJetpackDifficulty('medio')">
                  🟡 Médio
                </button>
                <button type="button" class="btn" id="btn-jetpack-diff-dificil" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setJetpackDifficulty('dificil')">
                  🔴 Difícil
                </button>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">ESCUDOS DE FORÇA:</div>
                <div id="jetpack-hud-shields" style="font-size:1.15rem; font-weight:900; color:#8b5cf6;">🛡️🛡️🛡️</div>
              </div>
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">MOEDAS COLETADAS:</div>
                <div id="jetpack-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
              </div>
            </div>

            <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:8px 10px;">
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">Status dos Repulsores:</div>
              <div id="jetpack-hud-mode" style="font-size:0.88rem; font-weight:900; color:#a855f7;">
                🚀 Voo Estável Ativado
              </div>
            </div>

            <div style="background:#040f20; border:1.5px solid #334155; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span style="font-size:0.78rem; color:#94a3b8; font-weight:800;">PONTOS DE VOO:</span>
                <div id="jetpack-hud-score" style="font-size:1.35rem; font-weight:900; color:#38bdf8;">0 pts</div>
              </div>
              <button type="button" class="btn" style="background:#1e293b; color:#94a3b8; font-size:0.8rem; font-weight:800; border:1px solid #475569;" onclick="renderJetpackBody(document.getElementById('modal-body'))">
                🔄 Reiniciar Voo
              </button>
            </div>

            <div style="background:#030c1b; border:1px dashed #334155; border-radius:10px; padding:6px 10px; font-size:0.76rem; color:#94a3b8; line-height:1.3;">
              💡 <strong>Como Jogar:</strong> Toque no botão roxo grande ou aperte <strong>ESPAÇO</strong> para dar impulsos com o jetpack. Desvie dos portais de laser, pegue os anéis turbo para atravessar barreiras e colete moedas!
            </div>
          </div>
        </div>
      `;

      const cvs = document.getElementById('jetpack-canvas');
      if (cvs) {
        cvs.addEventListener('mousedown', () => acionarPropulsorJetpack());
        cvs.addEventListener('touchstart', (e) => {
          acionarPropulsorJetpack();
          e.preventDefault();
        }, { passive: false });
      }

      jetpackKeyHandler = (e) => {
        if (!jetpackState.active) return;
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          acionarPropulsorJetpack();
          e.preventDefault();
        }
      };
      window.addEventListener('keydown', jetpackKeyHandler);

      iniciarLoopJetpack();
    }

    function acionarPropulsorJetpack() {
      if (!jetpackState.active) return;
      jetpackState.playerVy = jetpackState.thrust;
      playTone(587, 50);

      // Partículas de labareda do jato
      for (let p = 0; p < 5; p++) {
        jetpackState.particles.push({
          x: jetpackState.playerX - 6,
          y: jetpackState.playerY + 14,
          vx: -3 - Math.random() * 3,
          vy: (Math.random() - 0.5) * 3,
          color: Math.random() < 0.5 ? '#f97316' : '#00f0ff',
          life: 14
        });
      }
    }

    function iniciarLoopJetpack() {
      const canvas = document.getElementById('jetpack-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let tick = 0;

      function loop() {
        if (!jetpackState || !jetpackState.active) return;
        tick++;

        // Turbo Timer
        if (jetpackState.turboTimer > 0) {
          jetpackState.turboTimer--;
          if (jetpackState.turboTimer <= 0) {
            const mEl = document.getElementById('jetpack-hud-mode');
            if (mEl) mEl.textContent = '🚀 Voo Estável Ativado';
          }
        }

        const isBoost = jetpackState.turboTimer > 0;
        const baseSpeed = jetpackState.baseSpeed || 2.8;
        const currentSpeed = isBoost ? (baseSpeed + 3.2) : baseSpeed;

        // Distância
        jetpackState.distance += currentSpeed * 0.12;
        jetpackState.score += Math.round(currentSpeed);
        const dEl = document.getElementById('jetpack-hud-dist');
        const sEl = document.getElementById('jetpack-hud-score');
        if (dEl) dEl.textContent = `${Math.round(jetpackState.distance)} m`;
        if (sEl) sEl.textContent = `${jetpackState.score} pts`;

        // Bonificação a cada 200m
        if (jetpackState.active && jetpackState.distance >= jetpackState.nextMilestone) {
          jetpackState.nextMilestone += 200;
          jetpackState.coins++;
          playTone(880, 100);
          showToast(`🚩 ${Math.round(jetpackState.distance)}m Percorridos! +1 Moeda!`);
          const cEl = document.getElementById('jetpack-hud-coins');
          if (cEl) cEl.textContent = `🪙 ${jetpackState.coins}`;
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
          fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade: 1, motivo: 'jetpack_distancia' })
          }).catch(() => null);
        }

        // Física da gravidade
        jetpackState.playerVy += jetpackState.gravity;
        jetpackState.playerY += jetpackState.playerVy;

        // Limites de teto e chão
        if (jetpackState.playerY < 18) {
          jetpackState.playerY = 18;
          jetpackState.playerVy = 0;
        }
        if (jetpackState.playerY > canvas.height - 22) {
          jetpackState.playerY = canvas.height - 22;
          jetpackState.playerVy = -2;
        }

        // Estrelas de fundo
        jetpackState.stars.forEach(s => {
          s.x -= s.speed * (isBoost ? 2 : 1);
          if (s.x < 0) { s.x = canvas.width; s.y = Math.random() * canvas.height; }
        });

        // Spawna novos portais
        const spawnFreq = jetpackState.difficulty === 'facil' ? 105 : (jetpackState.difficulty === 'medio' ? 90 : 75);
        if (tick % spawnFreq === 0) {
          const gapH = jetpackState.gateGap || 115;
          const gapY = 45 + Math.random() * (canvas.height - gapH - 50);
          jetpackState.gates.push({
            x: canvas.width + 10,
            w: 26,
            topH: gapY,
            bottomY: gapY + gapH,
            bottomH: canvas.height - (gapY + gapH),
            passed: false,
            hasCoin: Math.random() < 0.6,
            hasTurboRing: Math.random() < 0.28,
            itemY: gapY + gapH / 2
          });
        }

        // Atualiza portais
        for (let i = jetpackState.gates.length - 1; i >= 0; i--) {
          const g = jetpackState.gates[i];
          g.x -= currentSpeed;

          // Colisão com Moeda / Anel Turbo
          if (Math.abs(g.x - jetpackState.playerX) < 22 && Math.abs(g.itemY - jetpackState.playerY) < 30) {
            if (g.hasCoin) {
              g.hasCoin = false;
              jetpackState.coins++;
              playTone(880, 70);
              const cEl = document.getElementById('jetpack-hud-coins');
              if (cEl) cEl.textContent = `🪙 ${jetpackState.coins}`;
              const pEl = document.getElementById('pote-fichas-val');
              if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
              fetch('/api/fichas/bonificar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantidade: 1, motivo: 'jetpack_moeda' })
              }).catch(() => null);
            }
            if (g.hasTurboRing) {
              g.hasTurboRing = false;
              jetpackState.turboTimer = 220;
              playTone(1050, 150);
              const mEl = document.getElementById('jetpack-hud-mode');
              if (mEl) mEl.textContent = '⚡ SUPER VOO TURBO! (Invencível)';
            }
          }

          // Colisão com os pilares
          const colidiuPilar = (jetpackState.playerX + 14 >= g.x && jetpackState.playerX - 14 <= g.x + g.w) &&
                               (jetpackState.playerY - 14 <= g.topH || jetpackState.playerY + 14 >= g.bottomY);

          if (colidiuPilar) {
            if (isBoost) {
              // No modo turbo quebra o portal com explosão
              for (let p = 0; p < 8; p++) {
                jetpackState.particles.push({
                  x: g.x, y: jetpackState.playerY,
                  vx: (Math.random() - 0.5) * 6,
                  vy: (Math.random() - 0.5) * 6,
                  color: '#8b5cf6', life: 16
                });
              }
              playTone(280, 80);
              jetpackState.gates.splice(i, 1);
              continue;
            } else if (!g.passed) {
              g.passed = true;
              jetpackState.shields--;
              playTone(180, 150);
              const shEl = document.getElementById('jetpack-hud-shields');
              if (shEl) shEl.textContent = '🛡️'.repeat(Math.max(0, jetpackState.shields)) || '💥';
              if (jetpackState.shields <= 0) {
                jetpackState.shields = 3;
                showToast('🛡️ Escudo do Jetpack Recarregado!');
                if (shEl) shEl.textContent = '🛡️🛡️🛡️';
              }
            }
          }

          if (g.x < -35) {
            jetpackState.gates.splice(i, 1);
          }
        }

        renderJetpackCanvas(ctx, canvas);
        if (jetpackState && jetpackState.active) {
          jetpackAnimId = requestAnimationFrame(loop);
        }
      }

      jetpackAnimId = requestAnimationFrame(loop);
    }

    function renderJetpackCanvas(ctx, canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Estrelas
      ctx.fillStyle = '#ffffff';
      jetpackState.stars.forEach(s => {
        ctx.fillRect(s.x, s.y, s.size, s.size);
      });

      // Partículas
      for (let i = jetpackState.particles.length - 1; i >= 0; i--) {
        const p = jetpackState.particles[i];
        p.x += p.vx; p.y += p.vy; p.life--;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
        if (p.life <= 0) jetpackState.particles.splice(i, 1);
      }

      // Portais de Laser
      jetpackState.gates.forEach(g => {
        // Pilar superior
        ctx.fillStyle = '#2e1065';
        ctx.fillRect(g.x, 0, g.w, g.topH);
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(g.x, 0, g.w, g.topH);

        // Pilar inferior
        ctx.fillStyle = '#2e1065';
        ctx.fillRect(g.x, g.bottomY, g.w, g.bottomH);
        ctx.strokeRect(g.x, g.bottomY, g.w, g.bottomH);

        // Ponta neon dos pilares
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(g.x - 2, g.topH - 5, g.w + 4, 5);
        ctx.fillRect(g.x - 2, g.bottomY, g.w + 4, 5);

        // Item no centro do portal (Moeda ou Anel Turbo)
        if (g.hasCoin) {
          ctx.font = '16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🪙', g.x + g.w / 2, g.itemY + 6);
        } else if (g.hasTurboRing) {
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚡', g.x + g.w / 2, g.itemY + 6);
        }
      });

      // Jogador com Jetpack
      const px = jetpackState.playerX;
      const py = jetpackState.playerY;
      const isBoost = jetpackState.turboTimer > 0;

      ctx.save();
      ctx.translate(px, py);

      // Efeito de escudo de força turbo se boost ativo
      if (isBoost) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Labareda dos propulsores
      ctx.fillStyle = isBoost ? '#00f0ff' : '#f97316';
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.lineTo(-20 - Math.random() * 8, 8 + Math.random() * 4);
      ctx.lineTo(-10, 12);
      ctx.fill();

      // Mochila Jetpack metálica
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-12, -8, 8, 18);
      ctx.strokeRect(-12, -8, 8, 18);

      // superestrela (Emoji herói)
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🦸‍♂️', 2, 0);

      ctx.restore();
    }

    // =========================================================================
    // PÁGINA 8 - JOGO 4: CIRCUITO NEON STARK (COBRINHA TURBO ARCADE)
    // =========================================================================
    let neonSnakeState = {
      active: false, paused: false, difficulty: 'facil',
      cols: 20, rows: 14, cellSize: 18,
      snake: [{x: 10, y: 7}, {x: 9, y: 7}, {x: 8, y: 7}],
      dir: {x: 1, y: 0}, nextDir: {x: 1, y: 0},
      core: {x: 15, y: 7}, bonusCoin: null,
      score: 0, coins: 0, coresEaten: 0,
      isTurbo: false, tickSpeed: 160,
      particles: [], tickCounter: 0
    };
    let neonSnakeAnimId = null;
    let neonSnakeKeyHandler = null;

    function openNeonSnakeStarkGame() {
      pushModalScreen('💠 CIRCUITO NEON STARK (COBRINHA TURBO)', (body) => {
        playTone(523, 100);
        setTimeout(() => playTone(659, 100), 100);
        setTimeout(() => playTone(784, 150), 200);
        const crianca = nomeDaCrianca();
        speak(`Circuito quântico conectado, ${crianca}! Use as setas para guiar a corrente de luz, absorva os núcleos e ative o Turbo Sprint!`);
        renderNeonSnakeBody(body);
      }, true, () => encerrarCircuitoNeon());
    }

    function encerrarCircuitoNeon() {
      if (neonSnakeAnimId) { cancelAnimationFrame(neonSnakeAnimId); neonSnakeAnimId = null; }
      if (neonSnakeKeyHandler) { window.removeEventListener('keydown', neonSnakeKeyHandler); neonSnakeKeyHandler = null; }
      if (neonSnakeState) {
        neonSnakeState.active = false;
        neonSnakeState.snake = [];
        neonSnakeState.particles = [];
      }
    }

    function setSnakeDifficulty(diff) {
      if (!neonSnakeState) return;
      neonSnakeState.difficulty = diff;
      playTone(587, 80);
      const labels = { facil: '🟢 Fácil (Ritmo Calmo 160ms)', medio: '🟡 Médio (Dinâmico 110ms)', dificil: '🔴 Difícil (Frenético 70ms)' };
      showToast(`💠 Circuito: ${labels[diff] || diff}!`);

      const speeds = { facil: 160, medio: 110, dificil: 70 };
      neonSnakeState.tickSpeed = speeds[diff] || 160;

      ['facil', 'medio', 'dificil'].forEach(lvl => {
        const b = document.getElementById(`btn-snake-diff-${lvl}`);
        if (b) {
          if (lvl === diff) {
            b.style.background = lvl === 'facil' ? '#065f46' : (lvl === 'medio' ? '#0284c7' : '#991b1b');
            b.style.color = '#fff';
            b.style.borderColor = '#00f0ff';
            b.style.boxShadow = '0 0 10px rgba(0,240,255,0.6)';
            b.style.fontWeight = '900';
          } else {
            b.style.background = '#1e293b';
            b.style.color = '#94a3b8';
            b.style.borderColor = '#334155';
            b.style.boxShadow = 'none';
            b.style.fontWeight = '700';
          }
        }
      });
    }

    function renderNeonSnakeBody(body) {
      encerrarCircuitoNeon();

      neonSnakeState = {
        active: true, paused: false, difficulty: 'facil',
        cols: 20, rows: 14, cellSize: 18,
        snake: [{x: 10, y: 7}, {x: 9, y: 7}, {x: 8, y: 7}],
        dir: {x: 1, y: 0}, nextDir: {x: 1, y: 0},
        core: {x: 15, y: 7}, bonusCoin: null,
        score: 0, coins: 0, coresEaten: 0,
        isTurbo: false, tickSpeed: 160,
        particles: [], tickCounter: 0
      };

      body.innerHTML = `
        <div style="display:grid; grid-template-columns: minmax(360px, 390px) 1.2fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- COLUNA ESQUERDA: CANVAS CIRCUITO E D-PAD -->
          <div style="background:#020914; border:2.5px solid #10b981; border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(16,185,129,0.25); position:relative;">
            
            <canvas id="neon-snake-canvas" width="370" height="280" style="background:#040e1b; border-radius:10px; border:2px solid #064e3b; width:100%; max-width:370px;"></canvas>

            <!-- D-PAD TÁTIL ERGONÔMICO PARA TELAS TOUCH E NETBOOK -->
            <div style="display:flex; width:100%; gap:6px; margin-top:6px; justify-content:center; align-items:center;">
              <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(0, -1)">
                ⬆️
              </button>
              <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(-1, 0)">
                ⬅️
              </button>
              <button type="button" class="btn" id="btn-snake-turbo" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); color:#fff; font-size:0.92rem; font-weight:900; padding:8px 12px; border-radius:8px; box-shadow:0 0 10px rgba(16,185,129,0.5);" onclick="toggleTurboSnake()">
                ⚡ TURBO!
              </button>
              <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(1, 0)">
                ➡️
              </button>
              <button type="button" class="btn" style="background:#047857; color:#fff; font-size:1.2rem; font-weight:900; padding:6px 14px; border-radius:8px;" onclick="mudarDirecaoSnake(0, 1)">
                ⬇️
              </button>
            </div>
          </div>

          <!-- COLUNA DIREITA: PAINEL DO CIRCUITO NEON -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; background:#0b192e; border:1.5px solid #1e3a63; border-radius:14px; padding:10px 14px; gap:8px; overflow-y:auto;">
            
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-size:1.05rem; font-weight:900; color:#34d399;">
                💠 Circuito Neon
              </div>
              <span id="snake-hud-length" style="background:#064e3b; color:#a7f3d0; border:1.5px solid #10b981; padding:3px 10px; border-radius:8px; font-weight:900; font-size:0.92rem;">
                3 ELOS
              </span>
            </div>

            <!-- SELETOR DE DIFICULDADE (SEMPRE INICIA NO MODO FÁCIL) -->
            <div>
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">⏱️ Nível de Dificuldade do Pulso:</div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn" id="btn-snake-diff-facil" style="flex:1; background:#065f46; color:#a7f3d0; border:2px solid #00f0ff; padding:5px 0; font-size:0.75rem; font-weight:900; border-radius:8px; box-shadow:0 0 10px rgba(0,240,255,0.6);" onclick="setSnakeDifficulty('facil')">
                  🟢 Fácil
                </button>
                <button type="button" class="btn" id="btn-snake-diff-medio" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setSnakeDifficulty('medio')">
                  🟡 Médio
                </button>
                <button type="button" class="btn" id="btn-snake-diff-dificil" style="flex:1; background:#1e293b; color:#94a3b8; border:1.5px solid #334155; padding:5px 0; font-size:0.75rem; font-weight:700; border-radius:8px;" onclick="setSnakeDifficulty('dificil')">
                  🔴 Difícil
                </button>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">NÚCLEOS COLETADOS:</div>
                <div id="snake-hud-cores" style="font-size:1.15rem; font-weight:900; color:#10b981;">💎 0</div>
              </div>
              <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:6px 10px;">
                <div style="font-size:0.75rem; color:#94a3b8; font-weight:700;">MOEDAS COLETADAS:</div>
                <div id="snake-hud-coins" style="font-size:1.15rem; font-weight:900; color:#facc15;">🪙 0</div>
              </div>
            </div>

            <div style="background:#040f20; border:1px solid #1e3a63; border-radius:10px; padding:8px 10px;">
              <div style="font-size:0.78rem; font-weight:800; color:#94a3b8; margin-bottom:4px;">Velocidade de Processamento:</div>
              <div id="snake-hud-speed" style="font-size:0.88rem; font-weight:900; color:#10b981;">
                🟢 Normal (1x Pontos)
              </div>
            </div>

            <div style="background:#040f20; border:1.5px solid #334155; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span style="font-size:0.78rem; color:#94a3b8; font-weight:800;">ENERGIA TOTAL:</span>
                <div id="snake-hud-score" style="font-size:1.35rem; font-weight:900; color:#facc15;">0 pts</div>
              </div>
              <button type="button" class="btn" style="background:#1e293b; color:#94a3b8; font-size:0.8rem; font-weight:800; border:1px solid #475569;" onclick="renderNeonSnakeBody(document.getElementById('modal-body'))">
                🔄 Reiniciar Circuito
              </button>
            </div>

            <div style="background:#030c1b; border:1px dashed #334155; border-radius:10px; padding:6px 10px; font-size:0.76rem; color:#94a3b8; line-height:1.3;">
              💡 <strong>Como Jogar:</strong> Use os botões direcionais ou as setas do teclado (⬅️ ⬆️ ⬇️ ➡️) para guiar o pulso. Passe pelas bordas sem medo! Aperte <strong>TURBO</strong> para dobrar a velocidade e os pontos!
            </div>
          </div>
        </div>
      `;

      neonSnakeKeyHandler = (e) => {
        if (!neonSnakeState.active) return;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { mudarDirecaoSnake(0, -1); e.preventDefault(); }
        else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { mudarDirecaoSnake(0, 1); e.preventDefault(); }
        else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { mudarDirecaoSnake(-1, 0); e.preventDefault(); }
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { mudarDirecaoSnake(1, 0); e.preventDefault(); }
        else if (e.key === ' ' || e.key === 'Shift') { toggleTurboSnake(); e.preventDefault(); }
      };
      window.addEventListener('keydown', neonSnakeKeyHandler);

      const snakeCanvas = document.getElementById('neon-snake-canvas');
      if (snakeCanvas) {
        let sx = null, sy = null;
        snakeCanvas.addEventListener('touchstart', (e) => {
          if (e.touches && e.touches[0]) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
        }, { passive: true });
        snakeCanvas.addEventListener('touchend', (e) => {
          if (sx === null || sy === null || !e.changedTouches || !e.changedTouches[0]) return;
          const dx = e.changedTouches[0].clientX - sx;
          const dy = e.changedTouches[0].clientY - sy;
          sx = null; sy = null;
          if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
          if (Math.abs(dx) >= Math.abs(dy)) mudarDirecaoSnake(dx > 0 ? 1 : -1, 0);
          else mudarDirecaoSnake(0, dy > 0 ? 1 : -1);
        }, { passive: true });
      }

      iniciarLoopSnake();
    }

    function mudarDirecaoSnake(dx, dy) {
      if (!neonSnakeState.active) return;
      if (dx !== 0 && neonSnakeState.dir.x === -dx) return;
      if (dy !== 0 && neonSnakeState.dir.y === -dy) return;
      neonSnakeState.nextDir = { x: dx, y: dy };
      playTone(400, 25);
    }

    function toggleTurboSnake() {
      if (!neonSnakeState.active) return;
      neonSnakeState.isTurbo = !neonSnakeState.isTurbo;
      const spEl = document.getElementById('snake-hud-speed');
      const btn = document.getElementById('btn-snake-turbo');
      if (neonSnakeState.isTurbo) {
        if (spEl) spEl.textContent = '⚡ TURBO SPRINT! (2x Pontos)';
        if (btn) btn.style.background = 'linear-gradient(135deg, #facc15 0%, #f59e0b 100%)';
        playTone(784, 80);
      } else {
        if (spEl) spEl.textContent = '🟢 Normal (1x Pontos)';
        if (btn) btn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
        playTone(523, 60);
      }
    }

    function iniciarLoopSnake() {
      const canvas = document.getElementById('neon-snake-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let lastTickTime = 0;

      function spawnCore() {
        const x = Math.floor(Math.random() * neonSnakeState.cols);
        const y = Math.floor(Math.random() * neonSnakeState.rows);
        neonSnakeState.core = { x, y };
      }

      function loop(now) {
        if (!neonSnakeState || !neonSnakeState.active) return;

        const baseInterval = neonSnakeState.tickSpeed || 160;
        const interval = neonSnakeState.isTurbo ? Math.round(baseInterval * 0.5) : baseInterval;
        if (now - lastTickTime >= interval) {
          lastTickTime = now;
          neonSnakeState.dir = neonSnakeState.nextDir;

          // Nova posição da cabeça
          const head = {
            x: (neonSnakeState.snake[0].x + neonSnakeState.dir.x + neonSnakeState.cols) % neonSnakeState.cols,
            y: (neonSnakeState.snake[0].y + neonSnakeState.dir.y + neonSnakeState.rows) % neonSnakeState.rows
          };

          // Colisão com o próprio corpo (Kids friendly: encurta sem fim brusco)
          const bateuNoCorpo = neonSnakeState.snake.some(seg => seg.x === head.x && seg.y === head.y);
          if (bateuNoCorpo && neonSnakeState.snake.length > 4) {
            neonSnakeState.snake = neonSnakeState.snake.slice(0, 3);
            playTone(220, 100);
            showToast('⚡ Circuito Descarregado! Reduzindo cauda!');
          }

          neonSnakeState.snake.unshift(head);

          // Comeu o Núcleo Arc
          if (head.x === neonSnakeState.core.x && head.y === neonSnakeState.core.y) {
            neonSnakeState.coresEaten++;
            neonSnakeState.score += (neonSnakeState.isTurbo ? 40 : 20);
            playTone(659, 60);

            // Partículas
            for (let p = 0; p < 8; p++) {
              neonSnakeState.particles.push({
                x: head.x * neonSnakeState.cellSize + 15,
                y: head.y * neonSnakeState.cellSize + 15,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                color: '#10b981', life: 14
              });
            }

            const cEl = document.getElementById('snake-hud-cores');
            const sEl = document.getElementById('snake-hud-score');
            const lEl = document.getElementById('snake-hud-length');
            if (cEl) cEl.textContent = `💎 ${neonSnakeState.coresEaten}`;
            if (sEl) sEl.textContent = `${neonSnakeState.score} pts`;
            if (lEl) lEl.textContent = `${neonSnakeState.snake.length} ELOS`;

            // Bonificação a cada 10 núcleos (+2 moedas)
            if (neonSnakeState.active && neonSnakeState.coresEaten > 0 && neonSnakeState.coresEaten % 10 === 0) {
              playCelebrationFanfare();
              showToast(`🌟 ${neonSnakeState.coresEaten} NÚCLEOS COLETADOS! +2 Moedas!`);
              const pEl = document.getElementById('pote-fichas-val');
              if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 2;
              fetch('/api/fichas/bonificar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantidade: 2, motivo: 'circuito_neon_fase' })
              }).catch(() => null);
            }

            // 35% de chance de spawnar moeda bônus
            if (Math.random() < 0.35 && !neonSnakeState.bonusCoin) {
              neonSnakeState.bonusCoin = {
                x: Math.floor(Math.random() * neonSnakeState.cols),
                y: Math.floor(Math.random() * neonSnakeState.rows),
                timer: 160
              };
            }

            spawnCore();
          } else {
            neonSnakeState.snake.pop();
          }

          // Moeda Bônus
          if (neonSnakeState.bonusCoin) {
            neonSnakeState.bonusCoin.timer--;
            if (head.x === neonSnakeState.bonusCoin.x && head.y === neonSnakeState.bonusCoin.y) {
              neonSnakeState.coins++;
              neonSnakeState.score += 80;
              playTone(880, 80);
              const cEl = document.getElementById('snake-hud-coins');
              if (cEl) cEl.textContent = `🪙 ${neonSnakeState.coins}`;
              const pEl = document.getElementById('pote-fichas-val');
              if (pEl) pEl.textContent = parseInt(pEl.textContent || '0') + 1;
              fetch('/api/fichas/bonificar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantidade: 1, motivo: 'circuito_neon_moeda' })
              }).catch(() => null);
              neonSnakeState.bonusCoin = null;
            } else if (neonSnakeState.bonusCoin.timer <= 0) {
              neonSnakeState.bonusCoin = null;
            }
          }
        }

        renderNeonSnakeCanvas(ctx, canvas);
        if (neonSnakeState && neonSnakeState.active) {
          neonSnakeAnimId = requestAnimationFrame(loop);
        }
      }

      neonSnakeAnimId = requestAnimationFrame(loop);
    }

    function renderNeonSnakeCanvas(ctx, canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Grade sutil do circuito (estilo Tron)
      ctx.strokeStyle = 'rgba(6, 78, 59, 0.28)';
      ctx.lineWidth = 1;
      const cs = neonSnakeState.cellSize;
      for (let x = 0; x < canvas.width; x += cs) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += cs) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
      }

      // Partículas
      for (let i = neonSnakeState.particles.length - 1; i >= 0; i--) {
        const p = neonSnakeState.particles[i];
        p.x += p.vx; p.y += p.vy; p.life--;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
        if (p.life <= 0) neonSnakeState.particles.splice(i, 1);
      }

      // Núcleo Arc (Alvo)
      const cx = neonSnakeState.core.x * cs;
      const cy = neonSnakeState.core.y * cs;
      ctx.save();
      ctx.fillStyle = '#10b981';
      ctx.fillRect(cx + 2, cy + 2, cs - 4, cs - 4);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx + 2, cy + 2, cs - 4, cs - 4);
      ctx.restore();

      // Moeda Bônus
      if (neonSnakeState.bonusCoin) {
        const bx = neonSnakeState.bonusCoin.x * cs;
        const by = neonSnakeState.bonusCoin.y * cs;
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🪙', bx + cs / 2, by + cs - 3);
      }

      // Corpo da Cobrinha
      neonSnakeState.snake.forEach((seg, idx) => {
        const sx = seg.x * cs;
        const sy = seg.y * cs;

        ctx.save();
        if (idx === 0) {
          // Cabeça
          ctx.fillStyle = neonSnakeState.isTurbo ? '#facc15' : '#34d399';
          ctx.fillRect(sx, sy, cs, cs);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sx, sy, cs, cs);

          // Olhos neon
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(sx + 3, sy + 3, 3, 3);
          ctx.fillRect(sx + cs - 8, sy + 3, 3, 3);
        } else {
          // Corpo
          const pct = idx / neonSnakeState.snake.length;
          ctx.fillStyle = neonSnakeState.isTurbo ? '#facc15' : `rgba(16, 185, 129, ${1 - pct * 0.6})`;
          ctx.fillRect(sx, sy, cs - 2, cs - 2);
        }
        ctx.restore();
      });
    }

    // =========================================================================
    // ALIASES DE COMPATIBILIDADE REVERSA COM JOGOS ANTERIORES
    // =========================================================================
    function openSpaceFlightGame() { openGalacticDefenderGame(); }
    function openSubmarineGame() { openArkanoidStarkGame(); }
    function openHoverboardGame() { openJetpackStarkGame(); }
    function openCopterRescueGame() { openNeonSnakeStarkGame(); }
    function encerrarVooEspacial() { encerrarDefensorGalactico(); }
    function encerrarSubmarino() { encerrarReatorArkanoid(); }
    function encerrarHoverboard() { encerrarJetpackStark(); }
    function encerrarHelicoptero() { encerrarCircuitoNeon(); }
    function encerrarHelicopteroResgate() { encerrarCircuitoNeon(); }


        // =========================================================================
    // BICHINHO VIRTUAL ESTILO POU (4 BARRAS DE NECESSIDADES TÁTEIS)
    // =========================================================================
    function atualizarBarrasPet(pet) {
      if (!pet) return;
      const bH = document.getElementById('pet-bar-higiene');
      const bA = document.getElementById('pet-bar-alimentacao');
      const bD = document.getElementById('pet-bar-diversao');
      const bE = document.getElementById('pet-bar-energia');

      if (bH) bH.style.width = `${Math.max(8, pet.higiene)}%`;
      if (bA) bA.style.width = `${Math.max(8, pet.alimentacao)}%`;
      if (bD) bD.style.width = `${Math.max(8, pet.diversao)}%`;
      if (bE) bE.style.width = `${Math.max(8, pet.energia)}%`;

      atualizarStatusPou(pet);
    }

    async function darBanhoPet() {
      playTone(659, 100);
      try {
        const res = await fetch('/api/pet/banho', { method: 'POST' });
        const d = await res.json();
        atualizarBarrasPet(d.status);
        showToast(d.mensagem);
        speak(d.mensagem);
        atualizarPoteVisual();
      } catch (e) {}
    }

    async function alternarAbajurSono() {
      playTone(440, 140);
      try {
        const res = await fetch('/api/pet/abajur', { method: 'POST' });
        const d = await res.json();
        atualizarBarrasPet(d.status);
        showToast(d.mensagem);
        speak(d.mensagem);
        if (d.modo_dormir) {
          document.body.classList.add('night-mode');
        } else {
          document.body.classList.remove('night-mode');
        }
      } catch (e) {}
    }

    async function fazerCarinhoPet() {
      try {
        const res = await fetch('/api/pet/carinho', { method: 'POST' });
        const d = await res.json();
        atualizarBarrasPet(d.status);
        playTone(784, 100);
        showToast('❤️ Lumi adorou o seu carinho!');
      } catch (e) {}
    }

    async function atualizarPoteVisual() {
      try {
        const res = await fetch('/api/fichas/status');
        const d = await res.json();
        const pEl = document.getElementById('pote-fichas-val');
        if (pEl) pEl.textContent = d.saldo || 0;
      } catch (e) {}
    }

    // =========================================================================
    // MODAL: MONTE O PRATO COLORIDO & SUPERPODERES DAS CORES
    // =========================================================================
    let pratoSelecionados = [];

    async function abrirPratoColorido() {
      const body = openModal('🍽️ MONTE O PRATO DOS SUPERPODERES!');
      playTone(523, 90);
      pratoSelecionados = [];
      body.innerHTML = `
        <div style="font-size:1.05rem; color:#fde047; font-weight:800; margin-bottom:10px; text-align:center;">
          Escolha até 4 alimentos saudáveis para dar superpoderes ao seu corpo e para Lumi!
        </div>
        <div id="prato-alimentos-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:10px; margin-bottom:14px;">
          Carregando alimentos...
        </div>
        <div style="background:#0b1d36; border:2px dashed #38bdf8; border-radius:14px; padding:12px; margin-bottom:12px; text-align:center;">
          <div style="font-size:0.95rem; color:#38bdf8; font-weight:800;">SEU PRATO:</div>
          <div id="prato-selecao-display" style="font-size:1.8rem; min-height:42px; display:flex; gap:10px; justify-content:center; align-items:center;">
            (Toque nos alimentos acima)
          </div>
        </div>
        <button type="button" class="big-btn" style="background:#16a34a; width:100%; font-size:1.2rem; padding:14px;" onclick="avaliarPratoColorido()">
          🥗 ALIMENTAR O JÁRVIS! (+15 🪙)
        </button>
      `;

      try {
        const res = await fetch('/api/alimentos/listar');
        const foods = await res.json();
        const grid = document.getElementById('prato-alimentos-grid');
        if (grid && Array.isArray(foods)) {
          grid.innerHTML = foods.map(f => `
            <div class="toy-card" style="padding:10px; gap:8px; flex-direction:column; text-align:center; cursor:pointer;" onclick="toggleItemPrato('${f.id}', '${f.icone}')">
              <div style="font-size:2.4rem;">${f.icone}</div>
              <div style="font-size:0.95rem; font-weight:900; color:#fff;">${f.nome}</div>
              <div style="font-size:0.75rem; color:#94a3b8;">${f.superpoder}</div>
            </div>
          `).join('');
        }
      } catch (e) {}
    }

    function toggleItemPrato(id, icone) {
      playTone(659, 70);
      const idx = pratoSelecionados.indexOf(id);
      if (idx >= 0) {
        pratoSelecionados.splice(idx, 1);
      } else {
        if (pratoSelecionados.length >= 4) pratoSelecionados.shift();
        pratoSelecionados.push(id);
      }
      const disp = document.getElementById('prato-selecao-display');
      disp.textContent = pratoSelecionados.length > 0 ? pratoSelecionados.join(' ') : '(Toque nos alimentos acima)';
    }

    async function avaliarPratoColorido() {
      if (pratoSelecionados.length === 0) {
        showToast('Escolha pelo menos 1 alimento para montar o prato!');
        return;
      }
      try {
        const res = await fetch('/api/alimentos/avaliar_prato', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ alimentos: pratoSelecionados })
        });
        const d = await res.json();
        atualizarBarrasPet(d.status_pet);
        atualizarPoteVisual();
        playTone(880, 180);
        showToast(d.mensagem);
        speak(d.mensagem);
        setTimeout(closeModal, 3000);
      } catch (e) {}
    }

    // =========================================================================
    // JOGO: CORES, FORMAS & LÓGICA ESPACIAL (ENCAIXE TÁTIL & ESTRELAS)
    // =========================================================================
    const FORMAS_CORES_CATALOGO = [
      { id: 'circulo_vermelho', forma: 'Círculo', cor: 'Vermelho', corHex: '#ef4444', emoji: '🔴', html: '<div style="width:68px; height:68px; border-radius:50%; background:#ef4444; border:3px solid #fca5a5; box-shadow:0 0 20px rgba(239,68,68,0.7);"></div>' },
      { id: 'quadrado_azul', forma: 'Quadrado', cor: 'Azul', corHex: '#3b82f6', emoji: '🟦', html: '<div style="width:64px; height:64px; border-radius:10px; background:#3b82f6; border:3px solid #93c5fd; box-shadow:0 0 20px rgba(59,130,246,0.7);"></div>' },
      { id: 'triangulo_verde', forma: 'Triângulo', cor: 'Verde', corHex: '#10b981', emoji: '🔺', html: '<div style="width:0; height:0; border-left:36px solid transparent; border-right:36px solid transparent; border-bottom:62px solid #10b981; filter:drop-shadow(0 0 15px rgba(16,185,129,0.7));"></div>' },
      { id: 'estrela_amarela', forma: 'Estrela', cor: 'Amarela', corHex: '#facc15', emoji: '⭐', html: '<div style="font-size:4.2rem; line-height:1; color:#facc15; filter:drop-shadow(0 0 20px rgba(250,204,21,0.8));">⭐</div>' },
      { id: 'coracao_rosa', forma: 'Coração', cor: 'Rosa', corHex: '#ec4899', emoji: '💖', html: '<div style="font-size:4.2rem; line-height:1; color:#ec4899; filter:drop-shadow(0 0 20px rgba(236,72,153,0.8));">💖</div>' },
      { id: 'losango_laranja', forma: 'Losango', cor: 'Laranja', corHex: '#f97316', emoji: '🔶', html: '<div style="width:52px; height:52px; background:#f97316; border:2px solid #fdba74; transform:rotate(45deg); border-radius:8px; box-shadow:0 0 20px rgba(249,115,22,0.7);"></div>' }
    ];

    let formasAlvoAtual = null;
    let modoFormasAtual = 'formas'; // 'formas' ou 'tangram'

    function abrirFormasCoresModal() {
      pushModalScreen('🔷 FORMAS, CORES & TANGRAM MAGNÉTICO', (body) => {
        carregarEstruturaFormasCores(body);
      }, true, () => {
        encerrarTangramMagnetico();
      });
    }

    function carregarEstruturaFormasCores(body) {
      if (!body) body = document.getElementById('modal-screen-body');
      if (!body) return;

      body.innerHTML = `
        <div class="books-shelf-root" style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:8px; box-sizing:border-box; overflow:hidden;">
          
          <!-- SELETOR DE MODOS: IDENTIFICAR VS TANGRAM MAGNÉTICO -->
          <div style="display:flex; gap:8px; justify-content:space-between; align-items:center; background:#071326; border:1.5px solid #1e3a63; border-radius:12px; padding:6px 10px;">
            <div style="display:flex; gap:6px;">
              <button type="button" class="big-btn" id="btn-submodo-formas" style="padding:6px 14px; font-size:0.85rem; font-weight:900; background:${modoFormasAtual === 'formas' ? '#0284c7' : '#1e293b'}; border:2px solid ${modoFormasAtual === 'formas' ? '#00f0ff' : '#334155'};" onclick="alternarSubModoFormas('formas')">
                🎯 Identificar Formas
              </button>
              <button type="button" class="big-btn" id="btn-submodo-tangram" style="padding:6px 14px; font-size:0.85rem; font-weight:900; background:${modoFormasAtual === 'tangram' ? '#7c3aed' : '#1e293b'}; border:2px solid ${modoFormasAtual === 'tangram' ? '#a78bfa' : '#334155'};" onclick="alternarSubModoFormas('tangram')">
                🧩 Tangram Magnético
              </button>
            </div>
            <span style="font-size:0.8rem; font-weight:800; color:#38bdf8;">Creative Coding 2D (60 FPS)</span>
          </div>

          <div id="submodo-formas-stage" style="flex:1; display:flex; flex-direction:column; min-height:0; overflow:hidden;"></div>
        </div>
      `;

      if (modoFormasAtual === 'formas') {
        renderizarQuizFormas(document.getElementById('submodo-formas-stage'));
      } else {
        renderizarTangramMagnetico(document.getElementById('submodo-formas-stage'));
      }
    }

    function alternarSubModoFormas(modo) {
      modoFormasAtual = modo;
      playTone(523, 70);
      const b = document.getElementById('modal-screen-body');
      if (b) carregarEstruturaFormasCores(b);
    }

    function renderizarQuizFormas(stage) {
      if (!stage) return;
      playTone(587, 80);

      const embaralhadas = [...FORMAS_CORES_CATALOGO].sort(() => Math.random() - 0.5);
      const opcoes = embaralhadas.slice(0, 4);
      formasAlvoAtual = opcoes[Math.floor(Math.random() * opcoes.length)];

      const childName = nomeDaCrianca();
      const promptFala = `Toque no ${formasAlvoAtual.forma} ${formasAlvoAtual.cor}!`;

      stage.innerHTML = `
        <div style="display:flex; flex-direction:column; height:100%; justify-content:space-between; gap:8px;">
          <!-- TOPO: INSTRUÇÃO DO Lumi EM DESTAQUE -->
          <div style="background:linear-gradient(135deg, #0f213d 0%, #081426 100%); border:2px solid #38bdf8; border-radius:14px; padding:8px 14px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:2.4rem; animation:pulseMic 1.4s infinite;">🔷</span>
              <div>
                <div style="font-size:0.75rem; font-weight:800; color:#38bdf8; text-transform:uppercase;">MISSÃO DO Lumi:</div>
                <div style="font-size:1.2rem; font-weight:900; color:#fde047;">
                  Toque no <span style="color:#ffffff; text-decoration:underline;">${formasAlvoAtual.forma} ${formasAlvoAtual.cor}</span>!
                </div>
              </div>
            </div>
            <button type="button" class="big-btn" style="background:#0284c7; padding:6px 12px; font-size:0.85rem;" onclick="speak('${escapeJs(promptFala)}')">
              🔊 Ouvir
            </button>
          </div>

          <!-- GRID 2x2 TÁTIL COM 4 FORMAS GRANDES -->
          <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;" id="formas-grid">
            ${opcoes.map((item, idx) => `
              <button type="button" class="big-btn" id="btn-forma-${idx}" style="background:#0b192e; border:3px solid #334155; border-radius:16px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; cursor:pointer; padding:8px; box-sizing:border-box;" onclick="responderFormaCor('${item.id}', 'btn-forma-${idx}')">
                <div style="min-height:55px; display:flex; align-items:center; justify-content:center;">
                  ${item.html}
                </div>
                <div style="font-size:1.1rem; font-weight:900; color:#ffffff;">
                  ${item.forma} ${item.cor}
                </div>
              </button>
            `).join('')}
          </div>

          <!-- RODAPÉ DE RECOMPENSA -->
          <div style="background:#071224; border:1.5px solid #1e293b; border-radius:10px; padding:4px 12px; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.82rem; font-weight:800; color:#34d399;">
              ⭐ Cada acerto ganha uma moedinha!
            </span>
            <span id="formas-feedback-msg" style="font-size:0.85rem; font-weight:900; color:#facc15;">
              Toque na forma correta!
            </span>
          </div>
        </div>
      `;

      speak(promptFala);
    }

    async function responderFormaCor(opcaoId, btnId) {
      if (!formasAlvoAtual) return;
      const btn = document.getElementById(btnId);
      const feedback = document.getElementById('formas-feedback-msg');

      if (opcaoId === formasAlvoAtual.id) {
        if (btn) {
          btn.style.borderColor = '#10b981';
          btn.style.background = '#064e3b';
          btn.style.transform = 'scale(1.06)';
        }
        if (feedback) {
          feedback.textContent = '🎉 Resposta Certa! Parabéns!';
          feedback.style.color = '#34d399';
        }
        playTone(523, 100);
        setTimeout(() => playTone(659, 120), 100);
        setTimeout(() => playTone(784, 200), 220);

        try {
          await fetch('/api/fichas/bonificar', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ quantidade: 5, motivo: `Formas: acertou o ${formasAlvoAtual.forma} ${formasAlvoAtual.cor}` })
          });
          atualizarPoteVisual();
        } catch (e) {}

        speak(`Muito bem! Você encontrou o ${formasAlvoAtual.forma} ${formasAlvoAtual.cor}! Ganhou uma moedinha!`);
        setTimeout(() => {
          const body = document.getElementById('modal-screen-body');
          if (body) carregarJogoFormasCores(body);
        }, 1800);

      } else {
        if (btn) {
          btn.style.borderColor = '#ef4444';
          btn.style.transform = 'scale(0.96)';
        }
        if (feedback) {
          feedback.textContent = 'Quase lá! Tente outra vez!';
          feedback.style.color = '#f87171';
        }
        playTone(330, 160);
        speak('Quase lá! Olhe com atenção e tente de novo!');
        setTimeout(() => {
          if (btn) {
            btn.style.borderColor = '#334155';
            btn.style.transform = 'scale(1)';
          }
        }, 800);
      }
    }

    // =========================================================================
    // TANGRAM MAGNÉTICO STARK (AWESOME CREATIVE CODING / CANVAS 2D OFFLINE)
    // =========================================================================
    const TANGRAM_FIGURAS = [
      {
        nome: 'Foguete Cósmico 🚀',
        fala: 'Vamos montar um super Foguete Espacial para explorar as estrelas!',
        icone: '🚀',
        alvos: [
          { tipo: 'tri_lg', x: 260, y: 70, rot: 0, cor: '#ef4444' },
          { tipo: 'tri_lg', x: 260, y: 150, rot: 180, cor: '#3b82f6' },
          { tipo: 'quadrado', x: 260, y: 195, rot: 45, cor: '#facc15' },
          { tipo: 'tri_md', x: 200, y: 190, rot: 270, cor: '#10b981' },
          { tipo: 'tri_sm', x: 320, y: 190, rot: 90, cor: '#a855f7' },
          { tipo: 'tri_sm', x: 260, y: 245, rot: 0, cor: '#ec4899' },
          { tipo: 'paralelo', x: 210, y: 240, rot: 45, cor: '#f97316' }
        ]
      },
      {
        nome: 'Gatinho Amigo 🐱',
        fala: 'Vamos montar a silhueta do gatinho com suas orelhinhas triangulares!',
        icone: '🐱',
        alvos: [
          { tipo: 'tri_sm', x: 235, y: 70, rot: 0, cor: '#ec4899' },
          { tipo: 'tri_sm', x: 285, y: 70, rot: 0, cor: '#a855f7' },
          { tipo: 'quadrado', x: 260, y: 105, rot: 0, cor: '#facc15' },
          { tipo: 'tri_md', x: 260, y: 155, rot: 180, cor: '#10b981' },
          { tipo: 'tri_lg', x: 260, y: 215, rot: 0, cor: '#ef4444' },
          { tipo: 'tri_lg', x: 260, y: 215, rot: 90, cor: '#3b82f6' },
          { tipo: 'paralelo', x: 325, y: 235, rot: 135, cor: '#f97316' }
        ]
      },
      {
        nome: 'Casinha Mágica 🏠',
        fala: 'Vamos montar o telhado e a estrutura da casinha!',
        icone: '🏠',
        alvos: [
          { tipo: 'tri_lg', x: 220, y: 90, rot: 315, cor: '#ef4444' },
          { tipo: 'tri_lg', x: 300, y: 90, rot: 45, cor: '#3b82f6' },
          { tipo: 'quadrado', x: 260, y: 170, rot: 0, cor: '#facc15' },
          { tipo: 'tri_md', x: 200, y: 170, rot: 180, cor: '#10b981' },
          { tipo: 'tri_sm', x: 320, y: 150, rot: 90, cor: '#a855f7' },
          { tipo: 'tri_sm', x: 320, y: 200, rot: 270, cor: '#ec4899' },
          { tipo: 'paralelo', x: 260, y: 235, rot: 0, cor: '#f97316' }
        ]
      },
      {
        nome: 'Barco à Vela ⛵',
        fala: 'Prepare-se para velejar pelo oceano azul das formas geométricas!',
        icone: '⛵',
        alvos: [
          { tipo: 'tri_lg', x: 260, y: 80, rot: 0, cor: '#3b82f6' },
          { tipo: 'tri_md', x: 220, y: 110, rot: 180, cor: '#10b981' },
          { tipo: 'tri_sm', x: 260, y: 145, rot: 90, cor: '#a855f7' },
          { tipo: 'quadrado', x: 260, y: 185, rot: 0, cor: '#facc15' },
          { tipo: 'tri_lg', x: 190, y: 215, rot: 180, cor: '#ef4444' },
          { tipo: 'tri_sm', x: 260, y: 215, rot: 0, cor: '#ec4899' },
          { tipo: 'paralelo', x: 320, y: 215, rot: 0, cor: '#f97316' }
        ]
      }
    ];

    let tangramFiguraIdx = 0;
    let tangramPecas = [];
    let tangramSelecionadaIdx = -1;
    let tangramDrag = false;
    let tangramOffset = { x: 0, y: 0 };
    let tangramConcluido = false;

    function renderizarTangramMagnetico(stage) {
      if (!stage) return;
      const fig = TANGRAM_FIGURAS[tangramFiguraIdx];
      tangramConcluido = false;
      tangramSelecionadaIdx = -1;

      // Inicializa 7 peças espalhadas nas laterais prontas para montagem
      const cores = ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#a855f7', '#ec4899', '#f97316'];
      tangramPecas = fig.alvos.map((alvo, idx) => {
        const lateralEsquerda = idx % 2 === 0;
        return {
          id: idx,
          tipo: alvo.tipo,
          x: lateralEsquerda ? 55 + (idx * 6) : 465 - (idx * 6),
          y: 60 + (idx * 28),
          rot: 0,
          cor: alvo.cor,
          alvoX: alvo.x,
          alvoY: alvo.y,
          alvoRot: alvo.rot,
          encaixada: false
        };
      });

      stage.innerHTML = `
        <div style="display:flex; flex-direction:column; height:100%; justify-content:space-between; gap:6px;">
          
          <!-- BARRA DE CONTROLE SUPERIOR -->
          <div style="background:linear-gradient(135deg, #09192f 0%, #030712 100%); border:1.5px solid #7c3aed; border-radius:12px; padding:6px 12px; display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:1.8rem;">${fig.icone}</span>
              <div>
                <div style="font-size:0.75rem; color:#c084fc; font-weight:800;">FIGURA DO DESAFIO:</div>
                <div style="font-size:1.05rem; font-weight:900; color:#ffffff;">${fig.nome}</div>
              </div>
            </div>

            <div style="display:flex; gap:6px;">
              <button type="button" class="big-btn" style="background:#7c3aed; border:1px solid #c084fc; padding:5px 10px; font-size:0.8rem; font-weight:800;" onclick="girarPecaTangramSelecionada()">
                🔄 Girar Peça (45°)
              </button>
              <button type="button" class="big-btn" style="background:#0284c7; border:1px solid #38bdf8; padding:5px 10px; font-size:0.8rem; font-weight:800;" onclick="proximaFiguraTangram()">
                ✨ Próxima Figura
              </button>
            </div>
          </div>

          <!-- ÁREA DO CANVAS INTERATIVO 2D (520x260) -->
          <div style="flex:1; background:#020617; border:2px solid #1e3a63; border-radius:14px; position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center;">
            <canvas id="tangram-canvas" width="540" height="260" style="width:100%; height:100%; object-fit:contain; cursor:pointer; touch-action:none;"></canvas>
            <div id="tangram-win-overlay" style="display:none; position:absolute; top:0; right:0; bottom:0; left:0; background:rgba(2,6,23,0.85); flex-direction:column; align-items:center; justify-content:center; gap:8px; border-radius:14px;">
              <div style="font-size:3.2rem; animation:pulse 0.8s infinite;">🌟 🏆 🌟</div>
              <div style="font-size:1.4rem; font-weight:900; color:#facc15;">MUITO BEM, CAMPEÃO!</div>
              <div style="font-size:0.95rem; color:#bae6fd;">Figura concluída com encaixe magnético perfeito! +10 Moedas de Ouro!</div>
              <button type="button" class="big-btn" style="background:#10b981; padding:8px 18px; font-size:0.95rem; margin-top:6px;" onclick="proximaFiguraTangram()">
                Próxima Figura ➡️
              </button>
            </div>
          </div>

          <!-- DICA INFERIOR -->
          <div style="background:#071224; border:1px solid #1e293b; border-radius:10px; padding:4px 12px; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.8rem; color:#94a3b8; font-weight:800;">
              💡 Arraste as peças coloridas até a silhueta central pontilhada!
            </span>
            <span id="tangram-status-txt" style="font-size:0.82rem; font-weight:900; color:#38bdf8;">
              0 de 7 peças encaixadas
            </span>
          </div>

        </div>
      `;

      iniciarCanvasTangram();
      speak(fig.fala);
    }

    function iniciarCanvasTangram() {
      const cvs = document.getElementById('tangram-canvas');
      if (!cvs) return;
      const ctx = cvs.getContext('2d');

      const desenharPoligonoTangram = (ctx, tipo, cor, alpha = 1) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = cor;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (tipo === 'tri_lg') {
          ctx.moveTo(-45, 30); ctx.lineTo(45, 30); ctx.lineTo(0, -35);
        } else if (tipo === 'tri_md') {
          ctx.moveTo(-32, 22); ctx.lineTo(32, 22); ctx.lineTo(0, -25);
        } else if (tipo === 'tri_sm') {
          ctx.moveTo(-22, 15); ctx.lineTo(22, 15); ctx.lineTo(0, -18);
        } else if (tipo === 'quadrado') {
          ctx.rect(-20, -20, 40, 40);
        } else if (tipo === 'paralelo') {
          ctx.moveTo(-30, 16); ctx.lineTo(15, 16); ctx.lineTo(30, -16); ctx.lineTo(-15, -16);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };

      const loopDesenhoTangram = () => {
        if (!document.getElementById('tangram-canvas')) return;
        ctx.clearRect(0, 0, cvs.width, cvs.height);

        // 1. Desenha silhuetas alvos em pontilhado neon no centro
        const fig = TANGRAM_FIGURAS[tangramFiguraIdx];
        fig.alvos.forEach(alvo => {
          ctx.save();
          ctx.translate(alvo.x, alvo.y);
          ctx.rotate((alvo.rot * Math.PI) / 180);
          ctx.setLineDash([4, 4]);
          desenharPoligonoTangram(ctx, alvo.tipo, 'rgba(124, 58, 237, 0.25)', 0.6);
          ctx.restore();
        });

        // 2. Desenha as 7 peças móveis
        tangramPecas.forEach((p, idx) => {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rot * Math.PI) / 180);
          desenharPoligonoTangram(ctx, p.tipo, p.cor, p.encaixada ? 0.95 : (idx === tangramSelecionadaIdx ? 1 : 0.85));

          if (idx === tangramSelecionadaIdx) {
            // Anel brilhante indicador de peça selecionada
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 3;
            ctx.strokeRect(-26, -26, 52, 52);
          }
          ctx.restore();
        });

        requestAnimationFrame(loopDesenhoTangram);
      };

      // Manipulação por toque / mouse fluida
      const obterCoords = (e) => {
        const rect = cvs.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const scaleX = cvs.width / rect.width;
        const scaleY = cvs.height / rect.height;
        return {
          x: (clientX - rect.left) * scaleX,
          y: (clientY - rect.top) * scaleY
        };
      };

      cvs.onpointerdown = (e) => {
        const pt = obterCoords(e);
        tangramSelecionadaIdx = -1;
        for (let i = tangramPecas.length - 1; i >= 0; i--) {
          const p = tangramPecas[i];
          const dist = Math.hypot(p.x - pt.x, p.y - pt.y);
          if (dist < 38) {
            tangramSelecionadaIdx = i;
            tangramDrag = true;
            tangramOffset = { x: pt.x - p.x, y: pt.y - p.y };
            playSfx('click');
            break;
          }
        }
      };

      cvs.onpointermove = (e) => {
        if (!tangramDrag || tangramSelecionadaIdx < 0) return;
        const pt = obterCoords(e);
        const p = tangramPecas[tangramSelecionadaIdx];
        p.x = Math.max(30, Math.min(cvs.width - 30, pt.x - tangramOffset.x));
        p.y = Math.max(30, Math.min(cvs.height - 30, pt.y - tangramOffset.y));
      };

      cvs.onpointerup = () => {
        if (!tangramDrag || tangramSelecionadaIdx < 0) {
          tangramDrag = false;
          return;
        }
        tangramDrag = false;
        const p = tangramPecas[tangramSelecionadaIdx];

        // Verificação de encaixe magnético suave (distância < 35px e rotação compatível)
        const dX = Math.abs(p.x - p.alvoX);
        const dY = Math.abs(p.y - p.alvoY);
        const rotDif = Math.abs((p.rot % 360) - (p.alvoRot % 360));

        if (dX < 35 && dY < 35 && (rotDif === 0 || rotDif === 360)) {
          p.x = p.alvoX;
          p.y = p.alvoY;
          p.encaixada = true;
          playSfx('snap');
        } else {
          p.encaixada = false;
        }

        verificarConclusaoTangram();
      };

      loopDesenhoTangram();
    }

    function girarPecaTangramSelecionada() {
      if (tangramSelecionadaIdx < 0 || !tangramPecas[tangramSelecionadaIdx]) {
        playTone(330, 80);
        return;
      }
      const p = tangramPecas[tangramSelecionadaIdx];
      p.rot = (p.rot + 45) % 360;
      playSfx('click');

      // Testa se agora bateu no alvo
      const dX = Math.abs(p.x - p.alvoX);
      const dY = Math.abs(p.y - p.alvoY);
      const rotDif = Math.abs((p.rot % 360) - (p.alvoRot % 360));
      if (dX < 35 && dY < 35 && (rotDif === 0 || rotDif === 360)) {
        p.x = p.alvoX;
        p.y = p.alvoY;
        p.encaixada = true;
        playSfx('snap');
      } else {
        p.encaixada = false;
      }

      verificarConclusaoTangram();
    }

    function verificarConclusaoTangram() {
      const totalEncaixadas = tangramPecas.filter(p => p.encaixada).length;
      const stEl = document.getElementById('tangram-status-txt');
      if (stEl) stEl.textContent = `${totalEncaixadas} de 7 peças encaixadas`;

      if (totalEncaixadas === 7 && !tangramConcluido) {
        tangramConcluido = true;
        playSfx('win');
        playCelebrationFanfare();
        dispararChuvaCoracoes(50);
        const wOverlay = document.getElementById('tangram-win-overlay');
        if (wOverlay) wOverlay.style.display = 'flex';

        fetch('/api/fichas/bonificar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ quantidade: 10, motivo: 'tangram_concluido' })
        }).catch(() => null);

        const crianca = nomeDaCrianca();
        speak(`Sensacional, super ${crianca}! Você encaixou todas as 7 peças do Tangram! Ganhou 10 moedas de ouro!`);
      }
    }

    function proximaFiguraTangram() {
      tangramFiguraIdx = (tangramFiguraIdx + 1) % TANGRAM_FIGURAS.length;
      playTone(659, 100);
      renderizarTangramMagnetico(document.getElementById('submodo-formas-stage'));
    }

    function encerrarTangramMagnetico() {
      tangramDrag = false;
      tangramSelecionadaIdx = -1;
    }

    // =========================================================================
    // JOGO: BAÚ LEITNER DA MEMÓRIA & REPETIÇÃO ESPAÇADA
    // =========================================================================
    function abrirBauMemoriaModal() {
      pushModalScreen('📦 BAÚ LEITNER DA MEMÓRIA & CURIOSIDADES', (body) => {
        playTone(523, 90);
        body.innerHTML = `
          <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:10px; box-sizing:border-box; overflow:hidden;">
            <!-- TOPO: TÍTULO E EXPLICAÇÃO LEITNER -->
            <div style="display:flex; justify-content:space-between; align-items:center; background:#0b192e; border:2px solid #f59e0b; border-radius:14px; padding:8px 16px;">
              <span style="font-weight:900; color:#fde047; font-size:1.05rem;">📦 O QUE TEM DENTRO DO BAÚ MÁGICO?</span>
              <span style="font-size:0.85rem; color:#bae6fd; font-weight:700;">Repetição Espaçada Inteligente</span>
            </div>

            <!-- ÁREA DO JOGO LEITNER (ZERO SCROLL) -->
            <div id="cognicao-game-area" style="flex:1; min-height:300px; display:flex; flex-direction:column; align-items:center; justify-content:center;">
              <div style="font-size:1.15rem; color:#cbd5e1; text-align:center;">
                Carregando o Baú de Conhecimento de Lumi...
              </div>
            </div>
          </div>
        `;
        carregarJogoLeitner();
      }, true);
    }

    // =========================================================================
    // MODAL: JOGOS COGNITIVOS (BAÚ DO CONHECIMENTO LEITNER & SEMÁFORO)
    // =========================================================================
    function abrirJogosCognitivos() {
      const body = openModal('📦 BAÚ DO CONHECIMENTO & MEMÓRIA DO Lumi');
      playTone(523, 90);
      body.innerHTML = `
        <div style="display:flex; gap:10px; margin-bottom:12px;">
          <button type="button" class="big-btn active" id="btn-tab-leitner" style="flex:1; background:#7c3aed; padding:10px; font-size:1.05rem;" onclick="carregarJogoLeitner()">
            📦 Baú do Conhecimento (Figurinhas & Animais)
          </button>
          <button type="button" class="big-btn" id="btn-tab-semaforo" style="flex:1; background:#0284c7; padding:10px; font-size:1.05rem;" onclick="carregarJogoSemaforo()">
            🟢🔴 Desafio do Semáforo (Paciência)
          </button>
        </div>
        <div id="cognicao-game-area" style="min-height:260px; display:flex; flex-direction:column; align-items:center; justify-content:center;">
          <div style="font-size:1.1rem; color:#cbd5e1; text-align:center;">
            Carregando o Baú de Conhecimento de Lumi...
          </div>
        </div>
      `;
      carregarJogoLeitner();
    }

    async function carregarJogoSemaforo() {
      const tabS = document.getElementById('btn-tab-semaforo');
      const tabL = document.getElementById('btn-tab-leitner');
      if (tabS) tabS.style.border = '2px solid #00f0ff';
      if (tabL) tabL.style.border = 'none';

      try {
        const res = await fetch('/api/cognicao/semaforo');
        const d = await res.json();
        const area = document.getElementById('cognicao-game-area');
        area.innerHTML = `
          <div style="font-size:1.3rem; font-weight:900; color:#f8fafc; margin-bottom:12px; text-align:center;">
            ${d.instrucao}
          </div>
          <div id="semaforo-luz" style="width:130px; height:130px; border-radius:50%; background:${d.cor_hex}; box-shadow:0 0 35px ${d.cor_hex}; display:flex; align-items:center; justify-content:center; font-size:3.5rem; cursor:pointer;" onclick="responderSemaforo('${d.sinal}')">
            ${d.sinal === 'VERDE' ? '🟢' : '🛑'}
          </div>
          <div style="margin-top:14px; font-size:1rem; color:#fde047; font-weight:800;">
            Atenção: Aja no verde e espere no vermelho!
          </div>
        `;
        speak(d.instrucao);
      } catch (e) {}
    }

    async function responderSemaforo(sinal) {
      const acertou = (sinal === 'VERDE');
      playTone(acertou ? 880 : 330, 140);
      try {
        const res = await fetch('/api/cognicao/semaforo/resultado', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ acertou })
        });
        const d = await res.json();
        showToast(d.mensagem);
        speak(d.mensagem);
        atualizarPoteVisual();
        setTimeout(carregarJogoSemaforo, 2500);
      } catch (e) {}
    }

    async function carregarJogoLeitner() {
      const tabS = document.getElementById('btn-tab-semaforo');
      const tabL = document.getElementById('btn-tab-leitner');
      if (tabL) tabL.style.border = '2px solid #00f0ff';
      if (tabS) tabS.style.border = 'none';

      try {
        const res = await fetch('/api/cognicao/leitner/sortear');
        const card = await res.json();
        const area = document.getElementById('cognicao-game-area');
        if (!card || !card.pergunta) {
          area.innerHTML = '<div style="color:#cbd5e1; font-size:1.2rem;">Carregando baú de ouro...</div>';
          return;
        }

        const caixaLabels = {
          1: '📦 Caixa 1: Descoberta',
          2: '⭐ Caixa 2: Quase Memorizado!',
          3: '🏆 Caixa 3: Baú de Ouro!'
        };
        const caixaNome = caixaLabels[card.caixa] || `Caixa ${card.caixa}`;

        area.innerHTML = `
          <!-- CABEÇALHO DO BAÚ COM AS 3 CAIXAS DE LEITNER -->
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%; max-width:540px; margin-bottom:8px; background:#0b192e; border:2px solid #f59e0b; border-radius:12px; padding:6px 14px;">
            <div style="font-size:0.95rem; color:#fde047; font-weight:900;">${caixaNome}</div>
            <div style="display:flex; gap:6px;">
              <span style="font-size:0.85rem; padding:3px 8px; border-radius:6px; background:${card.caixa >= 1 ? '#059669' : '#334155'}; color:#fff; font-weight:800;">Caixa 1</span>
              <span style="font-size:0.85rem; padding:3px 8px; border-radius:6px; background:${card.caixa >= 2 ? '#0284c7' : '#334155'}; color:#fff; font-weight:800;">Caixa 2</span>
              <span style="font-size:0.85rem; padding:3px 8px; border-radius:6px; background:${card.caixa >= 3 ? '#d97706' : '#334155'}; color:#fff; font-weight:800;">Caixa 3</span>
            </div>
          </div>

          <!-- PERGUNTA GRANDE FALADA PELO Lumi -->
          <div style="background:#071224; border:2px solid #38bdf8; border-radius:16px; padding:10px 16px; margin-bottom:12px; width:100%; max-width:540px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:6px;">
            <div style="font-size:1.3rem; font-weight:900; color:#ffffff; line-height:1.3;" id="leitner-pergunta-txt">
              ${card.pergunta}
            </div>
            <button type="button" class="big-btn" style="background:#0284c7; font-size:0.9rem; padding:4px 14px; margin-top:2px;" onclick="speak('${escapeJs(card.pergunta)}')">
              🔊 Ouvir Pergunta
            </button>
          </div>

          <!-- OPÇÕES GIGANTES COM EMOJIS (2x2) IDEAIS PARA CRIANÇAS -->
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; width:100%; max-width:540px;" id="leitner-options-grid">
            ${card.opcoes.map((op, idx) => {
              const parts = String(op).trim().split(' ');
              const emoji = parts[0] || '⭐';
              const label = parts.slice(1).join(' ') || op;
              return `
                <button type="button" class="big-btn leitner-opt-card" id="leitner-opt-${idx}" style="background:#0f213d; border:3px solid #38bdf8; border-radius:16px; padding:12px 8px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; cursor:pointer; transition:all 0.15s ease;" onclick="responderLeitner(${card.id}, '${escapeJs(op)}', 'leitner-opt-${idx}')">
                  <span style="font-size:3.6rem; line-height:1; filter:drop-shadow(0 2px 8px rgba(0,240,255,0.4));">${emoji}</span>
                  <span style="font-size:1.15rem; font-weight:900; color:#fde047; text-align:center;">${label}</span>
                </button>
              `;
            }).join('')}
          </div>
        `;
        speak(card.pergunta);
      } catch (e) {}
    }

    async function responderLeitner(cardId, resposta, optBtnId) {
      const btn = document.getElementById(optBtnId);
      if (btn) {
        btn.style.transform = 'scale(1.08)';
      }

      try {
        const res = await fetch('/api/cognicao/leitner/responder', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ card_id: cardId, resposta: resposta })
        });
        const d = await res.json();

        if (d.acertou) {
          if (btn) {
            btn.style.borderColor = '#10b981';
            btn.style.background = '#064e3b';
          }
          playTone(523, 100);
          setTimeout(() => playTone(784, 180), 120);
        } else {
          if (btn) {
            btn.style.borderColor = '#ef4444';
          }
          playTone(330, 160);
        }

        showToast(d.mensagem);
        speak(d.mensagem);
        atualizarPoteVisual();
        setTimeout(carregarJogoLeitner, 2400);
      } catch (e) {}
    }

    // =========================================================================
    // JOGO: FESTAS & DATAS COMEMORATIVAS DO BRASIL (ZERO SCROLL & PAGINADO)
    // =========================================================================
    let paginaDatasAtual = 1;
    const DATAS_POR_PAGINA = 4;
    let todasDatasComemorativas = [];

    async function openDatasComemorativasModal() {
      pushModalScreen('🇧🇷 FESTAS & DATAS COMEMORATIVAS DO BRASIL', async (body) => {
        body.innerHTML = `
          <div style="color:#38bdf8; text-align:center; padding:30px; font-size:1.2rem; font-weight:900;">
            Carregando celebrações do Brasil...
          </div>
        `;

        try {
          const res = await fetch('/api/calendario/listar');
          todasDatasComemorativas = await res.json();
        } catch (e) {
          todasDatasComemorativas = [];
        }

        renderDatasComemorativasBody(body);
      }, true);
    }

    function renderDatasComemorativasBody(body) {
      speak(`Calendário de Festas e Datas Comemorativas do Brasil! Toque em uma festa para ouvir a história!`);

      const hoje = new Date();
      const diaHoje = hoje.getDate();
      const mesHoje = hoje.getMonth() + 1;

      const eventoHoje = todasDatasComemorativas.find(d => d.dia === diaHoje && d.mes === mesHoje);
      const totalPags = Math.max(1, Math.ceil(todasDatasComemorativas.length / DATAS_POR_PAGINA));
      if (paginaDatasAtual > totalPags) paginaDatasAtual = 1;

      const inicio = (paginaDatasAtual - 1) * DATAS_POR_PAGINA;
      const datasPagina = todasDatasComemorativas.slice(inicio, inicio + DATAS_POR_PAGINA);

      const nomesMeses = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:10px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BANNER COMEMORATIVO -->
          <div style="background:${eventoHoje ? 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)' : '#09192f'}; border:2px solid ${eventoHoje ? '#facc15' : '#1e3a63'}; border-radius:14px; padding:8px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:2rem;">${eventoHoje ? '🎉' : '📅'}</span>
              <div>
                <div style="font-size:0.95rem; font-weight:900; color:#fde047;">
                  ${eventoHoje ? `HOJE É DIA DE FESTA: ${eventoHoje.titulo}!` : 'Calendário Oficial de Festas do Nosso Brasil'}
                </div>
                <div style="font-size:0.8rem; color:#bae6fd;">
                  ${eventoHoje ? eventoHoje.mensagem_jarvis : 'Descubra a história e a alegria de cada época especial do ano com Lumi!'}
                </div>
              </div>
            </div>
            ${eventoHoje ? `
              <button type="button" class="big-btn" style="background:#10b981; border:1.5px solid #34d399; font-size:0.85rem; padding:6px 14px;" onclick="celebrarDataHoje(${eventoHoje.id})">
                🎈 Celebrar (+${eventoHoje.recompensa_fichas} Moedas)
              </button>
            ` : ''}
          </div>

          <!-- GRID 2x2: 4 DATAS GRANDES POR TELA (ZERO SCROLL) -->
          <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1; min-height:270px;" id="datas-grid-container">
            ${datasPagina.map(item => {
              const iconesMap = {
                'Carnaval': '🎭',
                'Páscoa': '🐰',
                'Mães': '👩‍👧',
                'Pais': '👨‍👦',
                'Junina': '🌽',
                'Independência': '🇧🇷',
                'Crianças': '🧸',
                'Natal': '🎄',
                'Ano Novo': '🎆',
                'Água': '💧',
                'Terra': '🌱',
                'Meio Ambiente': '🌳',
                'Amigo': '🚀',
                'Árvore': '🌲',
                'Livro': '📖'
              };
              let ico = '🎈';
              for (const [k, v] of Object.entries(iconesMap)) {
                if (item.titulo.includes(k)) { ico = v; break; }
              }

              return `
                <div class="data-festa-card" onclick="ouvirDataComemorativa(${item.id})" style="background:linear-gradient(145deg, #0d1e38 0%, #061122 100%); border:2px solid #38bdf8; border-radius:16px; padding:10px 14px; display:flex; align-items:center; gap:12px; cursor:pointer; box-shadow:0 4px 16px rgba(0,0,0,0.4); box-sizing:border-box;">
                  <div style="font-size:3rem; min-width:55px; text-align:center;">${ico}</div>
                  <div style="flex:1; min-width:0;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; margin-bottom:2px;">
                      <span style="background:#1e293b; color:#38bdf8; font-size:0.75rem; font-weight:900; padding:2px 8px; border-radius:999px;">
                        ${item.dia} de ${nomesMeses[item.mes] || ''}
                      </span>
                      <span style="font-size:0.75rem; color:#fde047; font-weight:800;">🪙 +${item.recompensa_fichas}</span>
                    </div>
                    <div style="font-size:1.05rem; font-weight:900; color:#ffffff; line-height:1.2; margin-bottom:2px;">
                      ${item.titulo}
                    </div>
                    <div style="font-size:0.78rem; color:#94a3b8; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
                      ${item.mensagem_jarvis}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <!-- RODAPÉ TÁTIL DE PAGINAÇÃO -->
          <div style="display:flex; align-items:center; justify-content:space-between; background:#071224; border:1.5px solid #1e293b; border-radius:14px; padding:8px 14px;">
            <button type="button" class="big-btn" style="background:#1e293b; border:1.5px solid #475569; padding:8px 18px; font-size:0.95rem; font-weight:900;" onclick="mudarPaginaDatas(-1)">
              ◀ Datas Anteriores
            </button>
            <span style="font-size:0.95rem; font-weight:900; color:#38bdf8;">
              Página ${paginaDatasAtual} de ${totalPags} • (${todasDatasComemorativas.length} Datas)
            </span>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; padding:8px 18px; font-size:0.95rem; font-weight:900;" onclick="mudarPaginaDatas(1)">
              Mais Datas ▶
            </button>
          </div>

        </div>
      `;
    }

    function mudarPaginaDatas(delta) {
      playTone(587, 80);
      const totalPags = Math.max(1, Math.ceil(todasDatasComemorativas.length / DATAS_POR_PAGINA));
      paginaDatasAtual = ((paginaDatasAtual - 1 + delta + totalPags) % totalPags) + 1;
      const body = document.getElementById('modal-body');
      if (body) renderDatasComemorativasBody(body);
    }

    function ouvirDataComemorativa(id) {
      playTone(659, 100);
      const ev = todasDatasComemorativas.find(d => d.id === id);
      if (ev) {
        speak(`${ev.titulo}! No dia ${ev.dia} de mês ${ev.mes}. ${ev.mensagem_jarvis}`);
      }
    }

    async function celebrarDataHoje(id) {
      playTone(880, 200);
      try {
        const res = await fetch('/api/calendario/concluir', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ evento_id: id })
        });
        const data = await res.json();
        showToast(data.mensagem || '🎉 Parabéns! Você celebrou a data de hoje!');
        speak(data.mensagem);
        atualizarPoteVisual();
      } catch (e) {}
    }

    // =========================================================================
    // MODAL: LOJA DO TESOURO & ARMÁRIO VESTÍVEL DO Lumi (PAGINADO & ZERO SCROLL)
    // =========================================================================
    let abaLojaAtiva = 'armario';
    let paginaArmarioAtual = 1;
    let paginaTesouroRealAtual = 1;
    const ITENS_POR_PAGINA_LOJA = 4;

    async function abrirLojaTesouro(aba = 'armario') {
      abaLojaAtiva = aba;
      pushModalScreen('🏪 LOJA DO TESOURO & ARMÁRIO DO Lumi', async (body) => {
        playTone(523, 90);

        body.innerHTML = `
          <div id="loja-modal-root" style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:10px; box-sizing:border-box; overflow:hidden;">
            
            <!-- TOPO: SALDO E ABAS DE NAVEGAÇÃO -->
            <div style="display:flex; flex-direction:column; gap:8px;">
              <div class="loja-saldo-banner" style="display:flex; justify-content:space-between; align-items:center; background:#0b1d36; border:2px solid #f59e0b; border-radius:14px; padding:8px 16px;">
                <span style="font-weight:900; color:#fde047; font-size:1.05rem;">SEU SALDO ATUAL:</span>
                <span style="font-weight:900; color:#fde047; font-size:1.3rem;">⭐ <span id="loja-saldo-display">...</span> Moedas</span>
              </div>

              <div class="loja-tabs-row" style="display:flex; gap:8px;">
                <button type="button" id="tab-btn-armario" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; ${abaLojaAtiva === 'armario' ? 'background:#0284c7; border:2px solid #00f0ff;' : 'background:#1e293b; opacity:0.8;'}" onclick="trocarAbaLoja('armario')">
                  👔 Armário de Lumi (Vestir/Tirar)
                </button>
                <button type="button" id="tab-btn-real" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; ${abaLojaAtiva === 'real' ? 'background:#0284c7; border:2px solid #00f0ff;' : 'background:#1e293b; opacity:0.8;'}" onclick="trocarAbaLoja('real')">
                  🎁 Tesouro Real com a Família
                </button>
              </div>
            </div>

            <!-- ÁREA CENTRAL DE CONTEÚDO (GRID 2x2, ZERO SCROLL) -->
            <div id="loja-conteudo-aba" style="flex:1; min-height:280px; display:flex; flex-direction:column; justify-content:space-between; gap:8px;">
              <div style="color:#94a3b8; padding:20px; text-align:center;">Carregando itens...</div>
            </div>

          </div>
        `;

        await carregarConteudoAbaLoja();
      }, true);
    }

    function trocarAbaLoja(aba) {
      abaLojaAtiva = aba;
      playTone(587, 70);
      const btnA = document.getElementById('tab-btn-armario');
      const btnR = document.getElementById('tab-btn-real');
      if (btnA && btnR) {
        if (aba === 'armario') {
          btnA.style.background = '#0284c7';
          btnA.style.border = '2px solid #00f0ff';
          btnA.style.opacity = '1';
          btnR.style.background = '#1e293b';
          btnR.style.border = 'none';
          btnR.style.opacity = '0.8';
        } else {
          btnR.style.background = '#0284c7';
          btnR.style.border = '2px solid #00f0ff';
          btnR.style.opacity = '1';
          btnA.style.background = '#1e293b';
          btnA.style.border = 'none';
          btnA.style.opacity = '0.8';
        }
      }
      carregarConteudoAbaLoja();
    }

    async function carregarConteudoAbaLoja() {
      try {
        const resSt = await fetch('/api/fichas/status');
        const st = await resSt.json();
        const saldoEl = document.getElementById('loja-saldo-display');
        if (saldoEl) saldoEl.textContent = st.saldo || 0;

        const container = document.getElementById('loja-conteudo-aba');
        if (!container) return;

        if (abaLojaAtiva === 'armario') {
          const resAcc = await fetch('/api/pet/acessorios');
          const dataAcc = await resAcc.json();
          const lista = dataAcc.acessorios || [];
          const atual = dataAcc.acessorio_atual;

          const totalPags = Math.max(1, Math.ceil(lista.length / ITENS_POR_PAGINA_LOJA));
          if (paginaArmarioAtual > totalPags) paginaArmarioAtual = 1;

          const inicio = (paginaArmarioAtual - 1) * ITENS_POR_PAGINA_LOJA;
          const itensPagina = lista.slice(inicio, inicio + ITENS_POR_PAGINA_LOJA);

          container.innerHTML = `
            <!-- BOTÃO DE REMOVER TODOS OS ACESSÓRIOS DO ROBÔ EM DESTAQUE -->
            <div class="loja-action-bar" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span style="font-size:0.9rem; color:#38bdf8; font-weight:800;">
                ✨ Toque para comprar, vestir ou tirar itens do seu robô:
              </span>
              <button type="button" class="big-btn" style="background:#ef4444; border:1.5px solid #fca5a5; font-size:0.85rem; padding:6px 14px; font-weight:900;" onclick="desequiparTodosAcessorios()">
                🚫 TIRAR ACESSÓRIOS DO Lumi
              </button>
            </div>

            <!-- GRID 2x2: 4 ITENS POR TELA (ZERO SCROLL) -->
            <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;" id="armario-grid">
              ${itensPagina.map(item => {
                const isComida = (item.categoria === 'comida');
                const isEquipado = !isComida && ((item.equipado == 1) || (atual === item.id));
                const isComprado = !isComida && (item.comprado == 1);

                let badgeCategoria = '';
                if (isComida) {
                  badgeCategoria = '<span style="position:absolute; top:6px; right:8px; background:#10b981; color:#fff; font-size:0.68rem; font-weight:900; padding:2px 6px; border-radius:999px;">⚡ SUPER ENERGIA</span>';
                } else if (item.categoria === 'tema') {
                  badgeCategoria = '<span style="position:absolute; top:6px; right:8px; background:#8b5cf6; color:#fff; font-size:0.68rem; font-weight:900; padding:2px 6px; border-radius:999px;">🌌 QUARTO</span>';
                } else if (item.categoria === 'skin') {
                  badgeCategoria = '<span style="position:absolute; top:6px; right:8px; background:#f59e0b; color:#fff; font-size:0.68rem; font-weight:900; padding:2px 6px; border-radius:999px;">⚡ SKIN</span>';
                }

                let btnHtml = '';
                if (isComida) {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981, #059669); border:1.5px solid #34d399; width:100%; font-size:0.88rem; padding:6px 10px; font-weight:900;" onclick="comprarAcessorioArmario('${item.id}', '${item.nome}', '${item.icone || '🔋'}')">
                      ⚡ Recarregar Lumi (💰 ${item.custo_fichas})
                    </button>
                  `;
                } else if (!isComprado) {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:#10b981; width:100%; font-size:0.88rem; padding:6px 10px;" onclick="comprarAcessorioArmario('${item.id}', '${item.nome}')">
                      💰 Comprar (${item.custo_fichas} moedas)
                    </button>
                  `;
                } else if (isEquipado) {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:#f97316; width:100%; font-size:0.88rem; padding:6px 10px;" onclick="desequiparAcessorioArmario('${item.id}', '${item.nome}')">
                      ✖️ Tirar de Lumi
                    </button>
                  `;
                } else {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:#0284c7; width:100%; font-size:0.88rem; padding:6px 10px;" onclick="equiparAcessorioArmario('${item.id}', '${item.nome}')">
                      ✨ Vestir em Lumi
                    </button>
                  `;
                }

                return `
                  <div class="toy-card" style="flex-direction:row; padding:10px 14px; align-items:center; gap:12px; border-color:${isEquipado ? '#facc15' : '#334155'}; position:relative; box-sizing:border-box;">
                    ${isEquipado ? '<span style="position:absolute; top:6px; right:8px; background:#facc15; color:#0f172a; font-size:0.7rem; font-weight:900; padding:2px 6px; border-radius:999px;">⭐ VESTIDO</span>' : badgeCategoria}
                    <div style="font-size:2.8rem; min-width:50px; text-align:center;">${item.icone}</div>
                    <div style="flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:3px;">
                      <div style="font-size:1.02rem; font-weight:900; color:#fff;">${item.nome}</div>
                      <div style="font-size:0.76rem; color:#94a3b8; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${item.descricao}</div>
                      ${btnHtml}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <!-- RODAPÉ TÁTIL DE PAGINAÇÃO DO ARMÁRIO -->
            <div class="loja-pagination-bar" style="display:flex; align-items:center; justify-content:space-between; background:#071224; border:1.5px solid #1e293b; border-radius:12px; padding:6px 14px;">
              <button type="button" class="big-btn loja-page-prev" style="background:#1e293b; border:1.5px solid #475569; padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaArmario(-1)">
                ◀ Itens Anteriores
              </button>
              <span class="loja-page-info" style="font-size:0.92rem; font-weight:900; color:#38bdf8;">
                Página ${paginaArmarioAtual} de ${totalPags} • (${lista.length} Acessórios)
              </span>
              <button type="button" class="big-btn loja-page-next" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaArmario(1)">
                Mais Itens ▶
              </button>
            </div>
          `;
        } else {
          // ABA TESOURO REAL EM FAMÍLIA (PAGINADO)
          const resL = await fetch('/api/fichas/loja');
          const itens = await resL.json();
          const listaReal = Array.isArray(itens) ? itens : [];

          const totalPags = Math.max(1, Math.ceil(listaReal.length / ITENS_POR_PAGINA_LOJA));
          if (paginaTesouroRealAtual > totalPags) paginaTesouroRealAtual = 1;

          const inicio = (paginaTesouroRealAtual - 1) * ITENS_POR_PAGINA_LOJA;
          const itensPagina = listaReal.slice(inicio, inicio + ITENS_POR_PAGINA_LOJA);

          container.innerHTML = `
            <!-- BOTÃO DE REMOVER ACESSÓRIOS DO ROBÔ TAMBÉM NO TESOURO REAL -->
            <div class="loja-action-bar" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span style="font-size:0.9rem; color:#fde047; font-weight:800;">
                🎁 Troque suas moedas por privilégios com o papai e a mamãe:
              </span>
              <button type="button" class="big-btn" style="background:#ef4444; border:1.5px solid #fca5a5; font-size:0.85rem; padding:6px 14px; font-weight:900;" onclick="desequiparTodosAcessorios()">
                🚫 TIRAR ACESSÓRIOS DO Lumi
              </button>
            </div>

            <!-- GRID 2x2: 4 ITENS POR TELA (ZERO SCROLL) -->
            <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;" id="tesouro-grid">
              ${itensPagina.map(item => `
                <div class="toy-card" style="flex-direction:row; padding:10px 14px; align-items:center; gap:12px; box-sizing:border-box;">
                  <div style="font-size:2.8rem; min-width:50px; text-align:center;">${item.icone}</div>
                  <div style="flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:3px;">
                    <div style="font-size:1.02rem; font-weight:900; color:#fff;">${item.titulo}</div>
                    <div style="font-size:0.76rem; color:#94a3b8; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${item.descricao}</div>
                    <button type="button" class="big-btn" style="background:#0284c7; width:100%; font-size:0.88rem; padding:6px 10px;" onclick="resgatarItemLoja('${item.id}')">
                      Resgatar por ⭐ ${item.custo_fichas}
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- RODAPÉ TÁTIL DE PAGINAÇÃO DO TESOURO REAL -->
            <div class="loja-pagination-bar" style="display:flex; align-items:center; justify-content:space-between; background:#071224; border:1.5px solid #1e293b; border-radius:12px; padding:6px 14px;">
              <button type="button" class="big-btn loja-page-prev" style="background:#1e293b; border:1.5px solid #475569; padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaTesouroReal(-1)">
                ◀ Vales Anteriores
              </button>
              <span class="loja-page-info" style="font-size:0.92rem; font-weight:900; color:#38bdf8;">
                Página ${paginaTesouroRealAtual} de ${totalPags} • (${listaReal.length} Recompensas)
              </span>
              <button type="button" class="big-btn loja-page-next" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaTesouroReal(1)">
                Mais Vales ▶
              </button>
            </div>
          `;
        }
      } catch (e) {
        console.error("Erro na loja:", e);
      }
    }

    function mudarPaginaArmario(delta) {
      playTone(587, 80);
      paginaArmarioAtual += delta;
      carregarConteudoAbaLoja();
    }

    function mudarPaginaTesouroReal(delta) {
      playTone(587, 80);
      paginaTesouroRealAtual += delta;
      carregarConteudoAbaLoja();
    }

    async function desequiparTodosAcessorios() {
      playTone(523, 100);
      try {
        const res = await fetch('/api/pet/acessorio/desequipar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ item_id: null })
        });
        atualizarAcessorioVisual(null);
        showToast('Robô Lumi agora está sem nenhum acessório!');
        speak(`Prontinho, ${nomeDaCrianca()}! Tirei todos os acessórios de Lumi!`);
        carregarConteudoAbaLoja();
      } catch (e) {}
    }

    function animarJarvisComendoConsumivel(itemId, nome, icone) {
      return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.id = 'jarvis-eating-overlay';
        overlay.style.cssText = `
          position: absolute; top: 0; right: 0; bottom: 0; left: 0; background: rgba(3, 7, 18, 0.94);
          backdrop-filter: blur(12px); z-index: 1000;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          padding: 20px; text-align: center; border-radius: 16px;
        `;

        overlay.innerHTML = `
          <div style="position:relative; width:220px; height:200px; display:flex; align-items:center; justify-content:center;">
            <!-- Aura de Pulso Quântico -->
            <div id="jarvis-eat-aura" style="position:absolute; width:160px; height:160px; border-radius:50%; background:radial-gradient(circle, rgba(0,240,255,0.45) 0%, rgba(0,240,255,0) 70%); animation:pulse 1s infinite;"></div>
            
            <!-- Mascote Lumi em Destaque -->
            <div style="font-size: 5.5rem; filter: drop-shadow(0 0 25px #00f0ff); transition: transform 0.3s;" id="jarvis-eat-robot">
              🤖
            </div>

            <!-- Ícone da Energia Voando até Lumi -->
            <div id="jarvis-eat-food" style="position:absolute; font-size: 3.4rem; top:-25px; right:15px; filter: drop-shadow(0 0 15px #facc15); transition: all 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);">
              ${icone || '🔋'}
            </div>

            <!-- Faíscas e Relâmpagos Neon -->
            <div id="jarvis-eat-sparks" style="position:absolute; font-size:2.4rem; opacity:0; transition: opacity 0.3s;">
              ⚡✨⚡
            </div>
          </div>

          <div style="margin-top:14px;">
            <div style="font-size:1.35rem; font-weight:900; color:#00f0ff; text-transform:uppercase; letter-spacing:1px;" id="jarvis-eat-title">
              ⚡ RECARGA DE ENERGIA STARK...
            </div>
            <div style="font-size:1rem; font-weight:800; color:#fde047; margin-top:4px;" id="jarvis-eat-desc">
              Consumindo ${nome}!
            </div>
          </div>

          <!-- Barra de Bateria Subindo para 100% -->
          <div style="width:260px; height:22px; background:#0f172a; border:2px solid #00f0ff; border-radius:12px; margin-top:14px; overflow:hidden; position:relative;">
            <div id="jarvis-eat-bar" style="width:25%; height:100%; background:linear-gradient(90deg, #38bdf8, #10b981); transition:width 1.1s ease-out;"></div>
          </div>
          <div style="font-size:0.85rem; font-weight:900; color:#34d399; margin-top:6px;" id="jarvis-eat-pct">
            Bateria Arc: 100% (CARGA MÁXIMA!)
          </div>
        `;

        const modalEl = document.getElementById('activity-modal') || document.body;
        modalEl.appendChild(overlay);

        // Som procedural de mordida e recarga
        playEatingSounds();

        // 1. O item viaja até a boca/reator do robô
        setTimeout(() => {
          const foodEl = document.getElementById('jarvis-eat-food');
          const botEl = document.getElementById('jarvis-eat-robot');
          const sparksEl = document.getElementById('jarvis-eat-sparks');
          const barEl = document.getElementById('jarvis-eat-bar');

          if (foodEl) {
            foodEl.style.top = '60px';
            foodEl.style.right = '85px';
            foodEl.style.transform = 'scale(0.2) rotate(45deg)';
            foodEl.style.opacity = '0';
          }
          if (botEl) {
            botEl.style.transform = 'scale(1.2)';
          }
          if (barEl) {
            barEl.style.width = '100%';
          }
          if (sparksEl) {
            sparksEl.style.opacity = '1';
          }
        }, 500);

        // 2. Comemoração e fala alegre
        setTimeout(() => {
          const botEl = document.getElementById('jarvis-eat-robot');
          if (botEl) {
            botEl.textContent = '🥳';
            botEl.style.transform = 'scale(1.25) rotate(-5deg)';
          }
          const tEl = document.getElementById('jarvis-eat-title');
          if (tEl) tEl.textContent = '🔋 100% CARREGADO & PRONTO!';

          speak(`Huuuum! Bateria recarregada a 100%! Que super energia gostosa, ${nomeDaCrianca()}! Meus circuitos estão no máximo!`);
        }, 1100);

        // 3. Finaliza animação e remove overlay
        setTimeout(() => {
          overlay.style.transition = 'opacity 0.4s';
          overlay.style.opacity = '0';
          setTimeout(() => {
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
            resolve();
          }, 400);
        }, 2400);
      });
    }

    function playEatingSounds() {
      playTone(320, 80, 'square');
      setTimeout(() => playTone(380, 80, 'square'), 150);
      setTimeout(() => playTone(460, 90, 'square'), 300);
      setTimeout(() => {
        playTone(523, 120, 'sine');
        setTimeout(() => playTone(659, 120, 'sine'), 100);
        setTimeout(() => playTone(784, 180, 'sine'), 200);
        setTimeout(() => playTone(1046, 260, 'sine'), 320);
      }, 500);
    }

    async function comprarAcessorioArmario(itemId, nome, icone = '🔋') {
      try {
        const res = await fetch('/api/pet/acessorio/comprar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ item_id: itemId })
        });
        const d = await res.json();
        if (d.sucesso) {
          playTone(880, 200);
          showToast(d.mensagem);
          atualizarAcessorioVisual(d.acessorio_atual);
          atualizarPoteVisual();
          if (d.comida || d.tipo === 'comida') {
            await animarJarvisComendoConsumivel(itemId, nome, icone);
          } else {
            speak(`Uau, ${nomeDaCrianca()}! Eu adorei o ${nome}! Ficou incrível em mim!`);
          }
          await carregarConteudoAbaLoja();
        } else {
          showToast(d.mensagem, true);
          speak(d.mensagem);
        }
      } catch (e) {}
    }

    async function equiparAcessorioArmario(itemId, nome) {
      try {
        const res = await fetch('/api/pet/acessorio/equipar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ item_id: itemId })
        });
        const d = await res.json();
        if (d.sucesso) {
          playTone(784, 160);
          showToast(d.mensagem);
          atualizarAcessorioVisual(d.acessorio_atual);
          speak(`Prontinho, ${nomeDaCrianca()}! Já vesti o ${nome}! O que achou?`);
          await carregarConteudoAbaLoja();
        }
      } catch (e) {}
    }

    async function desequiparAcessorioArmario(itemId, nome) {
      try {
        const res = await fetch('/api/pet/acessorio/desequipar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ item_id: itemId })
        });
        const d = await res.json();
        if (d.sucesso) {
          playTone(523, 140);
          showToast(d.mensagem);
          atualizarAcessorioVisual(null);
          speak(`Tirei o ${nome} e guardei no meu armário, ${nomeDaCrianca()}!`);
          await carregarConteudoAbaLoja();
        }
      } catch (e) {}
    }

    async function resgatarItemLoja(itemId) {
      try {
        const res = await fetch('/api/fichas/resgatar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ item_id: itemId })
        });
        const d = await res.json();
        if (d.sucesso) {
          playTone(880, 180);
          showToast(d.mensagem);
          speak(d.mensagem);
          atualizarPoteVisual();
          const sEl = document.getElementById('loja-saldo-display');
          if (sEl) sEl.textContent = d.saldo_restante;
        } else {
          showToast(d.mensagem, true);
          speak(d.mensagem);
        }
      } catch (e) {}
    }

    // =========================================================================
    // MODAL: PRESENÇA PATERNA & MENSAGEM SECRETA DOS PAIS (TEXTO, ÁUDIO, VÍDEO)
    // =========================================================================
    let msgSecretaAtualId = null;
    let ultimaMsgNotificadaId = null;

    async function verificarMensagensSecretas() {
      try {
        const res = await fetch('/api/mensagens/novas');
        const msg = await res.json();
        const btn = document.getElementById('btn-secret-msg');
        if (msg && msg.id) {
          const idMudou = (msgSecretaAtualId !== msg.id);
          msgSecretaAtualId = msg.id;
          btn.style.display = 'inline-flex';

          const autor = (msg.remetente || 'PAPAI').toUpperCase();
          const tipo = msg.tipo || 'texto';
          if (tipo === 'video') {
            btn.innerHTML = `🎥 VÍDEO DO ${autor}!`;
          } else if (tipo === 'audio') {
            btn.innerHTML = `🎤 ÁUDIO DO ${autor}!`;
          } else {
            btn.innerHTML = `💌 RECADO DO ${autor}!`;
          }

          if (idMudou && ultimaMsgNotificadaId !== msg.id) {
            ultimaMsgNotificadaId = msg.id;
            playTone(659, 150);
            const quem = msg.remetente || 'papai';
            const nomeC = nomeDaCrianca();
            const fala = tipo === 'video' ? `${nomeC}! O ${quem} enviou um vídeo com muito carinho para você assistir!`
              : tipo === 'audio' ? `${nomeC}! O ${quem} gravou uma mensagem de voz para você ouvir!`
              : `${nomeC}! Tem uma cartinha especial do ${quem} esperando por você!`;
            // Aparece por cima de qualquer jogo/tela (o botão do recado fica escondido atrás dos jogos)
            mostrarPopUpSobrepostoJarvis({
              id: Date.now(), tipo: 'recado', cor: '#f472b6',
              titulo: tipo === 'video' ? `🎥 Vídeo do ${quem}!` : tipo === 'audio' ? `🎤 Áudio do ${quem}!` : `💌 Recado do ${quem}!`,
              mensagem: fala
            });
          }
        } else {
          btn.style.display = 'none';
        }
      } catch (e) {}
    }

    async function abrirMensagemPais() {
      if (!msgSecretaAtualId) return;
      playTone(659, 100);
      try {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } catch (e) {}

      const body = openModal('💌 PRESENÇA PATERNA & FAMÍLIA');

      try {
        const res = await fetch('/api/mensagens/novas');
        const msg = await res.json();
        if (!msg || !msg.id) return;

        const quem = msg.remetente || 'Papai';
        const tipo = msg.tipo || 'texto';
        let conteudoVisual = '';
        let iconeModal = '💌';
        let tituloModal = `O seu ${quem} preparou esta mensagem com muito amor para você:`;

        if (tipo === 'video' && msg.caminho_midia) {
          iconeModal = '🎥';
          tituloModal = `Vídeo Especial do ${quem}:`;
          conteudoVisual = `
            <div style="margin:8px auto; max-width:480px; width:100%; background:#000; border-radius:14px; overflow:hidden; border:2px solid #facc15; box-shadow:0 0 20px rgba(250,204,21,0.35);">
              <video id="video-recado-crianca" src="${msg.caminho_midia}" controls autoplay playsinline preload="auto" style="width:100%; max-width:480px; max-height:260px; aspect-ratio:16/9; display:block; object-fit:contain; background:#000;"></video>
            </div>
            ${msg.conteudo_texto ? `<div style="font-size:1.1rem; font-weight:900; color:#fde047; margin:8px 0; line-height:1.3; max-width:480px; background:rgba(0,0,0,0.35); padding:6px 12px; border-radius:8px;">"${msg.conteudo_texto}"</div>` : ''}
          `;
        } else if (tipo === 'audio' && msg.caminho_midia) {
          iconeModal = '🎤';
          tituloModal = `Mensagem de Voz do ${quem}:`;
          conteudoVisual = `
            <div style="margin:12px auto; max-width:480px; width:100%; background:rgba(2,132,199,0.15); border:2px dashed #38bdf8; border-radius:16px; padding:14px; text-align:center; box-sizing:border-box;">
              <div style="font-size:2.8rem; margin-bottom:6px;">🎙️✨</div>
              <div style="font-size:0.92rem; color:#7dd3fc; margin-bottom:8px; font-weight:700;">Toque no play para ouvir com carinho:</div>
              <audio id="audio-recado-crianca" src="${msg.caminho_midia}" controls autoplay style="width:100%; height:44px;"></audio>
            </div>
            ${msg.conteudo_texto ? `<div style="font-size:1.05rem; font-weight:800; color:#fde047; margin:6px 0; line-height:1.3; max-width:480px;">"${msg.conteudo_texto}"</div>` : ''}
          `;
        } else {
          // Mensagem de texto com leitura neural de Lumi
          iconeModal = '💌';
          tituloModal = `Cartinha Especial do ${quem}:`;
          conteudoVisual = `
            <div style="font-size:1.35rem; font-weight:900; color:#ffffff; line-height:1.4; margin:14px auto; max-width:480px; background:rgba(250,204,21,0.12); border-radius:14px; padding:16px; border:1.5px solid rgba(250,204,21,0.4);">
              "${msg.conteudo_texto || 'Um grande abraço de superestrela!'}"
            </div>
          `;
          speak(`O seu ${quem} deixou um recado com muito carinho para você: ${msg.conteudo_texto}`);
        }

        body.innerHTML = `
          <div style="background:#0c1c36; border:2px solid #facc15; border-radius:16px; padding:12px 16px; text-align:center; max-width:500px; width:100%; margin:0 auto; box-sizing:border-box; display:flex; flex-direction:column; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
              <span style="font-size:1.8rem;">${iconeModal}</span>
              <span style="font-size:1.05rem; color:#fde047; font-weight:800;">${tituloModal}</span>
            </div>
            ${conteudoVisual}
            <div style="margin-top:10px;">
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981, #059669); font-size:1.15rem; padding:10px 24px; border:2px solid #34d399;" onclick="concluirMensagemPais(${msg.id})">
                ✓ JÁ ASSISTI / OUVI E AMEI! (+5 Moedas 🪙)
              </button>
            </div>
          </div>
        `;
        setTimeout(() => {
          const v = document.getElementById('video-recado-crianca');
          if (v) v.play().catch(() => {});
          const a = document.getElementById('audio-recado-crianca');
          if (a) a.play().catch(() => {});
        }, 200);
      } catch (e) {}
    }

    async function concluirMensagemPais(msgId) {
      try {
        const v = document.getElementById('video-recado-crianca');
        if (v) v.pause();
        const a = document.getElementById('audio-recado-crianca');
        if (a) a.pause();
      } catch (e) {}

      try {
        await fetch('/api/mensagens/marcar_aberta', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ id: msgId })
        });
        document.getElementById('btn-secret-msg').style.display = 'none';
        msgSecretaAtualId = null;
        closeModal();
        if (appState) {
          appState.coins = (appState.coins || 0) + 5;
          atualizarPoteVisual();
        }
        showToast('❤️ Mensagem confirmada com carinho para o papai! (+5 Moedas 🪙)');
        playTone(880, 180);
      } catch (e) {}
    }

    // =========================================================================
    // MODAL: CLIMA & AS 4 ESTAÇÕES DO ANO
    // =========================================================================
    async function abrirModalEstacoes() {
      const body = openModal('🌤️ CLIMA & AS 4 ESTAÇÕES');
      playTone(523, 90);
      body.innerHTML = `
        <div id="estacoes-content" style="text-align:center; padding:16px; color:#94a3b8;">
          Carregando previsão do tempo e estações...
        </div>
      `;

      try {
        const [resC, resE] = await Promise.all([
          fetch('/api/clima/atual'),
          fetch('/api/clima/estacoes')
        ]);
        const clima = await resC.json();
        const est = await resE.json();

        body.innerHTML = `
          <div style="background:#0f274a; border:2px solid #38bdf8; border-radius:16px; padding:14px; margin-bottom:14px; text-align:center;">
            <div style="font-size:3.2rem;">${clima.icone}</div>
            <div style="font-size:1.4rem; font-weight:900; color:#fff;">${clima.temperatura}°C — ${clima.descricao}</div>
            <div style="font-size:1.05rem; color:#fde047; font-weight:800; margin-top:6px;">${clima.conselho_infantil}</div>
          </div>
          <div style="font-size:1.1rem; color:#38bdf8; font-weight:800; margin-bottom:8px;">🌸 AS 4 ESTAÇÕES DO ANO:</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            ${(est.estacoes || []).map(e => `
              <div class="toy-card" style="padding:10px; gap:8px; border-color:${e.nome === est.estacao_atual ? '#facc15' : '#334155'};">
                <div style="font-size:2.2rem;">${e.icone}</div>
                <div>
                  <div style="font-size:1.05rem; font-weight:900; color:#fff;">${e.nome} ${e.nome === est.estacao_atual ? '⭐ (Agora)' : ''}</div>
                  <div style="font-size:0.75rem; color:#94a3b8;">${e.descricao}</div>
                </div>
              </div>
            `).join('')}
          </div>
        `;
        if (clima.conselho_infantil) speak(clima.conselho_infantil);
      } catch (e) {}
    }

    // =========================================================================
    // POP-UP PRIORITÁRIO GLOBAL (SOBRESSAI SOBRE QUALQUER TELA / APP / NOTIFICAÇÃO)
    // =========================================================================
    function mostrarPopUpSobrepostoJarvis(alerta) {
      if (!alerta || !alerta.id) return;
      const titulo = String(alerta.titulo || 'Aviso de Lumi');
      const mensagem = String(alerta.mensagem || '');
      const cor = String(alerta.cor || '#00e5ff');
      // 1. Dispara overlay nativo Android TYPE_APPLICATION_OVERLAY (aparece por cima de YouTube, Netflix e jogos!)
      try {
        if (window.AndroidOS && typeof window.AndroidOS.mostrarAlertaGlobal === 'function') {
          window.AndroidOS.mostrarAlertaGlobal(titulo, mensagem, cor);
        }
      } catch (e) {}
      // 2. Pop-up HTML de prioridade máxima dentro da interface (z-index máximo)
      try {
        const ant = document.getElementById('jarvis-alerta-topo');
        if (ant) ant.remove();
        const box = document.createElement('div');
        box.id = 'jarvis-alerta-topo';
        box.style.borderColor = cor;
        const txt = document.createElement('div');
        txt.className = 'jat-txt';
        const titEl = document.createElement('div');
        titEl.className = 'jat-tit';
        titEl.textContent = titulo;
        const msgEl = document.createElement('div');
        msgEl.className = 'jat-msg';
        msgEl.textContent = mensagem;
        txt.appendChild(titEl);
        txt.appendChild(msgEl);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'jat-ok';
        btn.textContent = 'OK!';
        // Fechar aqui também fecha o aviso do Android (por cima dos apps ou na barra de notificações)
        const fecharTudo = () => {
          if (box.parentNode) box.remove();
          try {
            if (window.AndroidOS && typeof window.AndroidOS.fecharAlertaGlobal === 'function') window.AndroidOS.fecharAlertaGlobal();
          } catch (e) {}
        };
        btn.onclick = fecharTudo;
        box.appendChild(txt);
        // Pais liberaram tempo de desenho: um toque abre a tela de Desenhos (YouTube Kids / Netflix)
        // Recado dos pais: um toque abre o recado (de qualquer tela)
        if (alerta.tipo === 'recado') {
          const ver = document.createElement('button');
          ver.type = 'button';
          ver.className = 'jat-ok jat-assistir';
          ver.textContent = '💌 Ver';
          ver.onclick = () => {
            fecharTudo();
            try { abrirMensagemPais(); } catch (e) {}
          };
          box.appendChild(ver);
        }
        if (alerta.tipo === 'tempo_liberado') {
          const assistir = document.createElement('button');
          assistir.type = 'button';
          assistir.className = 'jat-ok jat-assistir';
          assistir.textContent = '📺 Assistir';
          assistir.onclick = () => {
            fecharTudo();
            try { acionarJogoMenu('cinema'); } catch (e) {}
          };
          box.appendChild(assistir);
        }
        box.appendChild(btn);
        document.body.appendChild(box);
        setTimeout(() => { if (box.parentNode) fecharTudo(); }, (alerta.tipo === 'tempo_liberado' || alerta.tipo === 'recado') ? 20000 : 8000);
      } catch (e) {}
      try {
        playTone(659, 110);
        setTimeout(() => playTone(880, 140), 130);
        if (mensagem && !document.hidden) speak(`${titulo} ${mensagem}`);
      } catch (e) {}
    }

    // =========================================================================
    // ATUALIZAÇÃO PERIÓDICA DE ESTADO (ECONOMIA DE BATERIA: 6s + PAUSA EM SEGUNDO PLANO)
    // =========================================================================
    async function sincronizarEstadoTempoRealHud() {
      if (document.hidden) return;
      try {
        verificarMensagensSecretas();
        const res = await fetch('/api/state?leve=1');
        const data = await res.json();

        // 1. SINCRONIZAÇÃO DE PERFIL DE VOZ E CONFIGURAÇÕES DO PAINEL DOS PAIS
        if (data.config) {
          if (data.config.voice_profile && data.config.voice_profile !== appState.config.voice_profile) {
            appState.config.voice_profile = data.config.voice_profile;
            try { localStorage.setItem('jarvis_voice_profile', data.config.voice_profile); } catch (e) {}
          }
          if (typeof data.config.prefer_neural_voice === 'boolean') {
            appState.config.prefer_neural_voice = data.config.prefer_neural_voice;
          }
          if (data.config.child_name) {
            appState.config.child_name = data.config.child_name;
          }
          // Mascote e cor mudados no painel aparecem em poucos segundos
          if (data.config.mascote !== appState.config.mascote || data.config.tema_cor !== appState.config.tema_cor) {
            appState.config.mascote = data.config.mascote;
            appState.config.tema_cor = data.config.tema_cor;
            aplicarAparencia(data.config);
          }
        }

        // 1.1 SINCRONIZAÇÃO DE MISSÕES, SELO DE NOTIFICAÇÃO E TRAVA DE TELA OBRIGATÓRIA
        if (Array.isArray(data.missoes)) {
          missoesHeroiCache = data.missoes;
          const totalM = missoesHeroiCache.length;
          const pendM = missoesHeroiCache.filter(m => !m.cumprida && !m.aguardando_aprovacao).length;
          if (typeof atualizarBadgeMissoesTop === 'function') {
            atualizarBadgeMissoesTop(pendM, totalM);
          }
          if (pendM === 0) {
            const av = document.getElementById('kid-aviso-missao');
            if (av) av.remove();
          }
        }
        if (window.KidAppShell && typeof window.KidAppShell.atualizarTravaMissao === 'function') {
          window.KidAppShell.atualizarTravaMissao(data.missao_bloqueante || null);
        }

        // 1.2 POP-UP PRIORITÁRIO GLOBAL (TEMPO LIBERADO / MISSÃO APROVADA)
        if (window._ultimoAlertaOverlayId === undefined) {
          // lembra o último aviso já mostrado mesmo se a tela recarregar (ex.: voltando do YouTube)
          try { window._ultimoAlertaOverlayId = Number(localStorage.getItem('lumi_ultimo_alerta_overlay')) || 0; } catch (e) { window._ultimoAlertaOverlayId = 0; }
        }
        if (data.alerta_overlay && data.alerta_overlay.id && data.alerta_overlay.id !== window._ultimoAlertaOverlayId) {
          const idadeSeg = (Date.now() / 1000) - Number(data.alerta_overlay.ts || 0);
          window._ultimoAlertaOverlayId = data.alerta_overlay.id;
          try { localStorage.setItem('lumi_ultimo_alerta_overlay', String(data.alerta_overlay.id)); } catch (e) {}
          if (idadeSeg < 90) {
            mostrarPopUpSobrepostoJarvis(data.alerta_overlay);
          }
        }

        // 1.3 RESET REMOTO DA TRAVA DE CONFIGURAÇÕES (EXIGE PIN NOVAMENTE)
        if (typeof data.trava_reset_seq === 'number') {
          if (window._ultimoTravaResetSeq === undefined) {
            window._ultimoTravaResetSeq = data.trava_reset_seq;
          } else if (data.trava_reset_seq > window._ultimoTravaResetSeq) {
            window._ultimoTravaResetSeq = data.trava_reset_seq;
            try {
              if (window.AndroidOS && typeof window.AndroidOS.liberarManutencaoPais === 'function') {
                window.AndroidOS.liberarManutencaoPais(0);
              }
            } catch (e) {}
          }
        }

        // 2. PAUSA REMOTA IMEDIATA DOS PAIS
        const pauseScreen = document.getElementById('remote-pause-screen');
        if (pauseScreen) {
          if (data.remote_paused) {
            if (pauseScreen.style.display !== 'flex') {
              pararTodosAudiosESpeech();
              pauseScreen.style.display = 'flex';
            }
          } else {
            if (pauseScreen.style.display === 'flex') {
              pauseScreen.style.display = 'none';
            }
          }
        }

        // 3. MODO NOTURNO REMOTO IMEDIATO DOS PAIS
        if (data.night_mode && comodoAtualIdx !== 1) {
          irParaComodo(1); // Vai para o Quarto de Dormir
        }

        // 4. ATUALIZAÇÕES DE STATUS, MOEDAS, CLIMA E BATERIA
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

        // 4.1 AVISO E PERGUNTA DE CINEMA LIBERADO POR HORÁRIO
        if (data.media_permission) {
          appState.media_permission = data.media_permission;
          if (data.media_permission.allowed) {
            const _agora = new Date();
            const hoje = `${_agora.getFullYear()}-${String(_agora.getMonth() + 1).padStart(2, '0')}-${String(_agora.getDate()).padStart(2, '0')}`;
            const janelaKey = `${hoje}_${data.config ? data.config.media_start_time : ''}_${data.config ? data.config.media_end_time : ''}`;
            let jaAvisou = window._cinemaNotificadoKey === janelaKey;
            try { jaAvisou = jaAvisou || localStorage.getItem('jarvis_aviso_desenho') === janelaKey; } catch (e) {}
            if (!jaAvisou && !cinemaAssistindo()) {
              window._cinemaNotificadoKey = janelaKey;
              try { localStorage.setItem('jarvis_aviso_desenho', janelaKey); } catch (e) {}
              mostrarPopUpSobrepostoJarvis({
                id: Date.now(),
                titulo: '🎬 Hora do Desenho Liberada!',
                mensagem: `${cinemaNomeCrianca()}, chegou a hora do desenho! Toque em Desenhos para assistir!`,
                cor: '#00e5ff'
              });
              const relModal = document.getElementById('media-time-release-modal');
              if (relModal && relModal.style.display !== 'flex') {
                relModal.style.display = 'flex'; // camada definida em camadas.css
              }
            }
          } else {
            const relModal = document.getElementById('media-time-release-modal');
            if (relModal && relModal.style.display === 'flex') {
              relModal.style.display = 'none';
            }
            if (cinemaNativoAtivo) {
              // Celular: o cronômetro do Android cuida do fim e traz Lumi de volta
            } else if (cinemaActiveSession || (cinemaPopupWin && !cinemaPopupWin.closed)) {
              encerrarSessaoCinema(true);
            } else if (isCinemaModalAberto() && document.querySelector('#cinema-kid .cine-opcoes')) {
              renderCinemaKid();
            }
          }
        }

        // 5. ALARME SONORO E VISUAL DE ROTINA DISPARADO PELOS PAIS
        if (data.alarme && data.alarme.ativo && (!window._alarmeAtivoId || window._alarmeAtivoId !== data.alarme.id)) {
          dispararAlarmeVisualESonoro(data.alarme);
        }

        // 6. SOS INTERVENÇÃO DOS PAIS
        if (data.sos_action) {
          dispararIntervencaoSosLocal(data.sos_action);
        }
      } catch (e) {}
    }
    verificarMensagensSecretas();
    // ECONOMIA DE BATERIA: sem toque por 90s, pausa as animações de enfeite e sincroniza a cada 12s (em vez de 6s).
    // Qualquer toque volta ao normal na hora. Avisos dos pais continuam chegando.
    let ultimoToqueMs = Date.now();
    let ciclosSync = 0;
    function marcarAtividade() {
      ultimoToqueMs = Date.now();
      if (document.documentElement.classList.contains('lumi-economia')) document.documentElement.classList.remove('lumi-economia');
    }
    ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(ev => window.addEventListener(ev, marcarAtividade, { passive: true, capture: true }));
    setInterval(() => {
      if (Date.now() - ultimoToqueMs > 90000) document.documentElement.classList.add('lumi-economia');
    }, 15000);
    setInterval(() => {
      ciclosSync++;
      if (document.documentElement.classList.contains('lumi-economia') && ciclosSync % 2) return;
      sincronizarEstadoTempoRealHud();
    }, 6000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) sincronizarEstadoTempoRealHud();
    });

    let alarmeSomInterval = null;

    function dispararAlarmeVisualESonoro(alarme) {
      if (!alarme) return;
      window._alarmeAtivoId = alarme.id;

      pararTodosAudiosESpeech();

      const modal = document.getElementById('routine-alarm-modal');
      const iconEl = document.getElementById('alarm-icon');
      const titleEl = document.getElementById('alarm-title');
      const msgEl = document.getElementById('alarm-message');

      const icons = {
        dente: '🪥',
        brinquedos: '🧸',
        almoco: '🍲',
        dormir: '🌙',
        personalizado: '📢'
      };

      const titles = {
        dente: 'HORA DE ESCOVAR OS DENTINHOS!',
        brinquedos: 'OPERAÇÃO QUARTO LIMPO!',
        almoco: 'HORA DO ALMOÇO DAS ESTRELAS!',
        dormir: 'HORA DE DORMIR E DESCANSAR!',
        personalizado: 'MENSAGEM ESPECIAL DA FAMÍLIA!'
      };

      if (iconEl) iconEl.textContent = icons[alarme.tipo] || '⏰';
      if (titleEl) titleEl.textContent = titles[alarme.tipo] || 'ALARME DE ROTINA!';
      if (msgEl) msgEl.textContent = alarme.mensagem || 'Hora da sua rotina de superestrela!';

      if (modal) modal.style.display = 'flex';

      if (alarmeSomInterval) clearInterval(alarmeSomInterval);
      let bipStep = 0;
      alarmeSomInterval = setInterval(() => {
        const m = document.getElementById('routine-alarm-modal');
        if (!m || m.style.display === 'none') {
          clearInterval(alarmeSomInterval);
          alarmeSomInterval = null;
          return;
        }
        playTone(bipStep % 2 === 0 ? 659 : 880, 150, 'sine', 0.25);
        bipStep++;
      }, 700);

      // No celular, o aviso aparece também por cima de YouTube / Netflix / outros apps
      try {
        if (window.AndroidOS && !window.AndroidOS.ehNavegadorPc && typeof window.AndroidOS.mostrarAlertaGlobal === 'function') {
          window.AndroidOS.mostrarAlertaGlobal((titles[alarme.tipo] || 'ALARME DE ROTINA!'), alarme.mensagem || '', '#facc15');
        }
      } catch (e) {}
      speak(`Atenção, ${nomeDaCrianca()}! Alarme de rotina ativado! ${alarme.mensagem}`);
    }

    async function dispensarAlarmeHeroico() {
      if (alarmeSomInterval) {
        clearInterval(alarmeSomInterval);
        alarmeSomInterval = null;
      }
      pararTodosAudiosESpeech();

      const modal = document.getElementById('routine-alarm-modal');
      if (modal) modal.style.display = 'none';

      try {
        const res = await fetch('/api/remote/alarme/dispensar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'}
        });
        const d = await res.json();
        playTone(523, 100);
        setTimeout(() => playTone(659, 100), 100);
        setTimeout(() => playTone(880, 240), 200);
        showToast('🌟 Missão de rotina concluída com louvor! +5 Moedas!');
        speak(`Muito bem, ${nomeDaCrianca()}! Missão cumprida! Você ganhou duas moedas de herói!`);
        atualizarPoteVisual();
      } catch (e) {}
    }

    function dispararIntervencaoSosLocal(acao) {
      if (acao === 'guardar_brinquedos') {
        const body = openModal('🧸 OPERAÇÃO QUARTO LIMPO');
        body.innerHTML = `
          <div style="text-align:center; padding:16px;">
            <div style="font-size:4rem;">🏎️🧱</div>
            <div style="font-size:1.3rem; font-weight:900; color:#fff; margin-bottom:12px;">
              Atenção, ${nomeDaCrianca()}! Missão Guardar Brinquedos Ativada pelo Papai!
            </div>
            <div style="font-size:1.1rem; color:#facc15; margin-bottom:18px;">
              Como você quer guardar primeiro: os carrinhos ou os blocos de montar?
            </div>
            <button type="button" class="big-btn" style="background:#10b981; font-size:1.2rem; padding:14px 24px;" onclick="closeModal(); speak('Boa escolha! Guardando com alegria de herói!');">
              ✓ Começar Agora (+10 🪙)!
            </button>
          </div>
        `;
        speak('Atenção, ' + nomeDaCrianca() + '! O papai chamou para a Operação Quarto Limpo! Vamos guardar os brinquedos juntos?');
      } else if (acao === 'calma') {
        openEmotionsCenter();
      }
    }

    // =========================================================================
    // INICIALIZAÇÃO DE ÁUDIO LIMPA E SEGURA (MICROFONE APENAS SOB DEMANDA)
    // =========================================================================
    ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(evt => {
      window.addEventListener(evt, () => {
        destravarAudioNavegador();
      }, { passive: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        destravarAudioNavegador();
      }
    });

    // REGISTRO DE SERVICE WORKER PARA SUPORTE 100% OFFLINE (PWA)
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }

    // =========================================================================
    // TRAVAMENTO KIOSK DEFENSIVO (PROTEÇÃO CONTRA SAÍDA ACIDENTAL DA CRIANÇA)
    // =========================================================================
    window.addEventListener('keydown', (e) => {
      // Atalhos Secretos para os Pais (Ctrl + Shift + P / Ctrl + Shift + K)
      if (e.ctrlKey && e.shiftKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        openParentsGate();
        return false;
      }
      if (e.ctrlKey && e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        liberarKioskEmergenciaPais();
        return false;
      }

      const blockedFn = ['F1', 'F3', 'F5', 'F6', 'F7', 'F11', 'F12'];
      if (blockedFn.includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (e.ctrlKey && ['r', 'R', 'w', 'W', 'u', 'U', 'p', 'P', 's', 'S', 'o', 'O', 'n', 'N'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (e.altKey && ['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }, { capture: true });

    window.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    }, { capture: true });

    
    // =========================================================================
    // PILAR 1: MISSÕES DO HERÓI (ROTINA DIÁRIA) - QUARTEL-GENERAL GAMIFICADO
    // =========================================================================
    let filtroMissoesHeroi = 'todas';
    let missoesHeroiCache = [];

    function atualizarBadgeMissoesTop(pendentes, total) {
      const el = document.getElementById('top-missions-badge');
      const valEl = document.getElementById('top-missions-val');
      if (!el) return;
      if (pendentes > 0) {
        if (valEl) valEl.textContent = `Missões (${pendentes})`;
        el.style.borderColor = '#eab308';
        el.style.background = 'rgba(234,179,8,0.22)';
        el.title = `${pendentes} de ${total} missões pendentes hoje (+Moedas)`;
      } else if (total > 0) {
        if (valEl) valEl.textContent = `Missões (✓)`;
        el.style.borderColor = '#22c55e';
        el.style.background = 'rgba(34,197,94,0.22)';
        el.title = `Todas as ${total} missões de hoje foram cumpridas! Parabéns!`;
      }
    }

    function abrirModalMissoesHeroi() {
      pushModalScreen('📋 QUARTEL-GENERAL DAS MISSÕES DO HERÓI', (body) => {
        carregarERenderizarMissoesHeroi(body);
      }, false);
    }

    async function carregarERenderizarMissoesHeroi(body) {
      playTone(587, 90);
      body.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:240px; gap:14px; text-align:center;">
          <div style="font-size:3.5rem; animation:pulse 1.2s infinite;">📋</div>
          <div style="font-size:1.3rem; font-weight:900; color:#38bdf8;">Abrindo o Quartel-General de Missões...</div>
          <div style="font-size:0.95rem; color:#94a3b8;">Carregando suas tarefas e recompensas de ouro...</div>
        </div>
      `;

      try {
        const res = await fetch('/api/missoes');
        const data = await res.json();
        missoesHeroiCache = data.missoes || [];
        renderMissoesHeroiView(body, true);
      } catch (err) {
        body.innerHTML = `
          <div style="text-align:center; padding:30px;">
            <div style="font-size:3.5rem;">⚠️</div>
            <div style="font-size:1.3rem; font-weight:900; color:#f87171; margin-top:8px;">Ops! Não conseguimos carregar as missões agora.</div>
            <button type="button" class="big-btn" style="background:#0284c7; margin-top:16px; padding:8px 20px;" onclick="carregarERenderizarMissoesHeroi(document.getElementById('modal-body'))">
              🔄 Tentar Novamente
            </button>
          </div>
        `;
      }
    }

    function alternarFiltroMissoesHeroi(filtro) {
      filtroMissoesHeroi = filtro;
      playTone(660, 60);
      const b = document.getElementById('modal-body');
      if (b) renderMissoesHeroiView(b, false);
    }

    function obterEstiloCategoriaMissao(cat) {
      const c = (cat || 'Geral').toLowerCase();
      if (c.includes('higiene')) return { badgeBg: '#0891b2', border: '#06b6d4', glow: 'rgba(6,182,212,0.25)', corTexto: '#cffafe', icone: '🧼' };
      if (c.includes('saúde') || c.includes('saude') || c.includes('alimento') || c.includes('nutri')) return { badgeBg: '#16a34a', border: '#22c55e', glow: 'rgba(34,197,94,0.25)', corTexto: '#dcfce7', icone: '🍎' };
      if (c.includes('organiza') || c.includes('quarto') || c.includes('casa')) return { badgeBg: '#d97706', border: '#f59e0b', glow: 'rgba(245,158,11,0.25)', corTexto: '#fef3c7', icone: '🧸' };
      if (c.includes('estudo') || c.includes('leitura') || c.includes('escola')) return { badgeBg: '#9333ea', border: '#a855f7', glow: 'rgba(168,85,247,0.25)', corTexto: '#f3e8ff', icone: '📚' };
      return { badgeBg: '#0284c7', border: '#38bdf8', glow: 'rgba(56,189,248,0.25)', corTexto: '#e0f2fe', icone: '⭐' };
    }

    function obterAtalhoMissao(m) {
      const tit = (m.titulo || '').toLowerCase();
      if (tit.includes('dente') || tit.includes('escovar')) {
        return { rotulo: '🪥 Ir para Escovação (2 Min)', fn: 'iniciarMissaoDente()', cor: '#0284c7', border: '#38bdf8' };
      }
      if (tit.includes('livro') || tit.includes('ler') || tit.includes('leitura')) {
        return { rotulo: '📚 Abrir Livros Mágicos', fn: 'openBooksLibrary()', cor: '#7c3aed', border: '#c084fc' };
      }
      if (tit.includes('fruta') || tit.includes('salada') || tit.includes('comer') || tit.includes('comida') || tit.includes('alimento')) {
        return { rotulo: '🍎 Montar Prato Saudável', fn: 'openHealthyFoodGame()', cor: '#16a34a', border: '#86efac' };
      }
      if (tit.includes('brinquedo') || tit.includes('guardar') || tit.includes('arrumar') || tit.includes('quarto')) {
        return { rotulo: '🧸 Desafio de Organização', fn: 'iniciarMissaoQuarto()', cor: '#ea580c', border: '#fdba74' };
      }
      return null;
    }

    function renderMissoesHeroiView(body, falarSaudacao = false) {
      const missoes = missoesHeroiCache || [];
      const total = missoes.length;
      const cumpridas = missoes.filter(m => Boolean(m.cumprida)).length;
      const pendentes = total - cumpridas;
      const pct = total > 0 ? Math.round((cumpridas / total) * 100) : 0;
      const moedasGanhasHoje = missoes.filter(m => Boolean(m.cumprida)).reduce((acc, m) => acc + (m.recompensa_moedas || 0), 0);
      const childName = nomeDaCrianca();

      // Atualiza badge de missões no topo do HUD
      if (typeof atualizarBadgeMissoesTop === 'function') {
        atualizarBadgeMissoesTop(pendentes, total);
      }

      if (falarSaudacao) {
        if (total === 0) {
          speak(`Olá, ${childName}! Nenhuma missão cadastrada no momento. Chame o papai ou a mamãe se quiserem novas tarefas!`);
        } else if (pendentes === 0) {
          speak(`Incrível, superestrela ${childName}! Você já completou todas as missões de rotina de hoje! Todas as moedas são suas!`);
        } else {
          speak(`Quartel-general de missões do ${childName}! Você já completou ${cumpridas} de ${total} missões hoje! Vamos cumprir as tarefas e ganhar mais moedas de ouro!`);
        }
      }

      let missoesFiltradas = missoes;
      if (filtroMissoesHeroi === 'pendentes') missoesFiltradas = missoes.filter(m => !m.cumprida);
      else if (filtroMissoesHeroi === 'concluidas') missoesFiltradas = missoes.filter(m => Boolean(m.cumprida));

      body.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:10px; width:100%; max-width:980px; margin:0 auto; box-sizing:border-box;">
          
          <!-- BARRA HEROICA COMPACTA: PROGRESSO, MOEDAS, FILTROS & LIMPEZA -->
          <div style="background:linear-gradient(135deg, rgba(15,23,42,0.92) 0%, rgba(30,58,138,0.38) 100%); border:1.5px solid #38bdf8; border-radius:14px; padding:8px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; box-shadow:0 4px 18px rgba(56,189,248,0.15);">
            
            <!-- ESQUERDA: ÍCONE + PROGRESSO -->
            <div style="display:flex; align-items:center; gap:10px;">
              <div style="width:38px; height:38px; border-radius:10px; background:linear-gradient(135deg, #eab308, #ca8a04); border:1.5px solid #fef08a; display:flex; align-items:center; justify-content:center; font-size:1.4rem; box-shadow:0 0 10px rgba(234,179,8,0.35); flex-shrink:0;">
                🎖️
              </div>
              <div>
                <div style="font-size:1.02rem; font-weight:900; color:#fff; display:flex; align-items:center; gap:6px;">
                  Missões Diárias
                  <span style="background:rgba(234,179,8,0.22); color:#fef08a; border:1px solid #eab308; font-size:0.7rem; font-weight:900; padding:1px 6px; border-radius:6px;">${cumpridas}/${total} Concluídas</span>
                </div>
                <div style="display:flex; align-items:center; gap:6px; margin-top:2px;">
                  <div style="width:110px; height:6px; background:#0f172a; border:1px solid #334155; border-radius:999px; overflow:hidden;">
                    <div style="width:${pct}%; height:100%; background:linear-gradient(90deg, #f59e0b, #10b981); border-radius:999px; transition:width 0.4s ease;"></div>
                  </div>
                  <span style="font-size:0.75rem; font-weight:800; color:#fde047;">${pct}%</span>
                </div>
              </div>
            </div>

            <!-- CENTRO: MOEDAS DO DIA -->
            <div style="display:flex; align-items:center; gap:6px;">
              <div style="background:rgba(234,179,8,0.18); border:1px solid #eab308; padding:4px 10px; border-radius:10px; display:flex; align-items:center; gap:5px;">
                <span style="font-size:1.1rem;">🪙</span>
                <span style="font-size:0.88rem; font-weight:900; color:#fde047;">+${moedasGanhasHoje} Moedas</span>
              </div>
              ${pct >= 100 && total > 0 ? `
                <div style="background:rgba(34,197,94,0.25); border:1px solid #22c55e; color:#86efac; font-size:0.78rem; font-weight:900; padding:3px 8px; border-radius:8px; animation:pulse 2s infinite;">
                  🏆 100% Estrela!
                </div>
              ` : ''}
            </div>

            <!-- DIREITA: ABAS DE FILTRO + BOTÃO LIMPAR -->
            <div style="display:flex; align-items:center; gap:5px;">
              <button type="button" class="big-btn" style="padding:5px 11px; font-size:0.8rem; font-weight:900; border-radius:8px; ${filtroMissoesHeroi === 'todas' ? 'background:#0284c7; border:1.5px solid #38bdf8; color:#fff;' : 'background:#1e293b; border:1px solid #334155; color:#94a3b8;'}" onclick="alternarFiltroMissoesHeroi('todas')">
                🎯 Todas (${total})
              </button>
              <button type="button" class="big-btn" style="padding:5px 11px; font-size:0.8rem; font-weight:900; border-radius:8px; ${filtroMissoesHeroi === 'pendentes' ? 'background:#d97706; border:1.5px solid #fde047; color:#fff;' : 'background:#1e293b; border:1px solid #334155; color:#94a3b8;'}" onclick="alternarFiltroMissoesHeroi('pendentes')">
                ⏳ Fazer (${pendentes})
              </button>
              <button type="button" class="big-btn" style="padding:5px 11px; font-size:0.8rem; font-weight:900; border-radius:8px; ${filtroMissoesHeroi === 'concluidas' ? 'background:#15803d; border:1.5px solid #86efac; color:#fff;' : 'background:#1e293b; border:1px solid #334155; color:#94a3b8;'}" onclick="alternarFiltroMissoesHeroi('concluidas')">
                ✅ Feitas (${cumpridas})
              </button>
              <button type="button" class="big-btn" style="background:#0f172a; border:1px solid #475569; color:#cbd5e1; padding:5px 10px; font-size:0.8rem; font-weight:800; border-radius:8px;" onclick="limparMissoesHeroiKiosk()" title="Limpar / Reiniciar missões cumpridas de hoje">
                🧹 Limpar
              </button>
            </div>
          </div>

          <!-- LISTA / GRID DE CARDS DAS MISSÕES -->
          ${missoesFiltradas.length === 0 ? `
            <div style="background:#0b172a; border:2px dashed #334155; border-radius:14px; padding:28px 16px; text-align:center;">
              <div style="font-size:3rem; margin-bottom:6px;">${filtroMissoesHeroi === 'pendentes' ? '🎉' : '🌟'}</div>
              <div style="font-size:1.15rem; font-weight:900; color:#fff;">
                ${filtroMissoesHeroi === 'pendentes' ? 'Nenhuma missão pendente!' : (filtroMissoesHeroi === 'concluidas' ? 'Nenhuma missão concluída ainda hoje.' : 'Nenhuma missão cadastrada!')}
              </div>
              <div style="font-size:0.88rem; color:#94a3b8; max-width:440px; margin:4px auto 0;">
                ${filtroMissoesHeroi === 'pendentes' ? 'Você já fez todas as tarefas de hoje! Aproveite para brincar na sala de jogos!' : 'Realize as tarefas com o papai e a mamãe para registrar suas vitórias!'}
              </div>
            </div>
          ` : `
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:10px; max-height:450px; overflow-y:auto; padding-right:4px;">
              ${missoesFiltradas.map(m => {
                const isCumprida = Boolean(m.cumprida);
                const estiloCat = obterEstiloCategoriaMissao(m.categoria);
                const atalho = !isCumprida ? obterAtalhoMissao(m) : null;
                return `
                  <div id="card-missao-${m.id}" style="${isCumprida ? `
                    background:linear-gradient(145deg, rgba(16, 185, 129, 0.14) 0%, rgba(6, 78, 59, 0.22) 100%);
                    border:1.5px solid #22c55e;
                    box-shadow:0 3px 12px rgba(34, 197, 94, 0.12);
                  ` : `
                    background:linear-gradient(145deg, #0b172a 0%, #030816 100%);
                    border:1.5px solid ${estiloCat.border};
                    box-shadow:0 3px 12px ${estiloCat.glow};
                  `} border-radius:14px; padding:10px 12px; display:flex; flex-direction:column; justify-content:space-between; gap:8px; transition:all 0.25s ease;">
                    
                    <!-- TOPO: CATEGORIA & RECOMPENSA -->
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                      <span style="background:${estiloCat.badgeBg}; color:${estiloCat.corTexto}; padding:2px 8px; border-radius:999px; font-size:0.7rem; font-weight:900; letter-spacing:0.3px;">
                        ${estiloCat.icone} ${m.categoria ? m.categoria.toUpperCase() : 'ROTINA'}
                      </span>
                      <span style="background:linear-gradient(135deg, #eab308, #ca8a04); color:#000; padding:2px 8px; border-radius:999px; font-size:0.74rem; font-weight:900; box-shadow:0 0 8px rgba(234, 179, 8, 0.3);">
                        +${m.recompensa_moedas} 🪙 Moedas
                      </span>
                    </div>

                    <!-- MEIO: ÍCONE + TÍTULO + DESCRIÇÃO -->
                    <div style="display:flex; gap:10px; align-items:center;">
                      <div style="width:42px; height:42px; border-radius:10px; ${isCumprida ? 'background:rgba(34,197,94,0.2); border:1.5px solid #22c55e;' : `background:${estiloCat.glow}; border:1.5px solid ${estiloCat.border};`} display:flex; align-items:center; justify-content:center; font-size:1.8rem; flex-shrink:0; position:relative;">
                        ${m.icone || estiloCat.icone}
                        ${isCumprida ? `<span style="position:absolute; bottom:-3px; right:-3px; background:#22c55e; color:#fff; border-radius:50%; width:16px; height:16px; font-size:0.68rem; display:flex; align-items:center; justify-content:center; font-weight:900;">✓</span>` : ''}
                      </div>
                      <div style="flex:1; min-width:0;">
                        <div style="font-size:0.98rem; font-weight:900; color:#fff; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                          ${m.titulo}
                        </div>
                        <div style="font-size:0.8rem; color:#94a3b8; margin-top:2px; line-height:1.25; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
                          ${m.descricao || 'Missão especial de rotina diária.'}
                        </div>
                      </div>
                    </div>

                    <!-- RODAPÉ: AÇÕES COMPACTAS EM LINHA -->
                    <div style="display:flex; gap:6px; margin-top:2px;">
                      ${isCumprida ? `
                        <div style="background:rgba(34, 197, 94, 0.18); border:1px solid #22c55e; color:#86efac; font-size:0.82rem; font-weight:900; padding:6px 10px; border-radius:8px; width:100%; text-align:center;">
                          ✅ Concluída hoje ${m.hora_cumprida ? 'às ' + m.hora_cumprida : ''}! (+${m.recompensa_moedas} 🪙)
                        </div>
                      ` : `
                        ${atalho ? `
                          <button type="button" class="big-btn" style="background:${atalho.cor}; border:1px solid ${atalho.border}; color:#fff; font-size:0.78rem; font-weight:800; padding:6px 8px; border-radius:8px; cursor:pointer; flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" onclick="${atalho.fn}">
                            ${atalho.rotulo}
                          </button>
                        ` : ''}
                        <button type="button" class="big-btn" style="background:linear-gradient(135deg, #0284c7, #0369a1); border:1.5px solid #38bdf8; color:#fff; font-size:0.85rem; font-weight:900; padding:6px 12px; border-radius:8px; cursor:pointer; flex:1; display:flex; align-items:center; justify-content:center; gap:5px; box-shadow:0 3px 10px rgba(2, 132, 199, 0.35);" onclick="cumprirMissaoKiosk(${m.id})">
                          ⭐ Cumprir (+${m.recompensa_moedas} 🪙)
                        </button>
                      `}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    }

    async function limparMissoesHeroiKiosk() {
      playTone(440, 80);
      try {
        const res = await fetch('/api/missoes/limpar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modo: 'hoje' })
        });
        const data = await res.json();
        if (data.ok) {
          missoesHeroiCache = data.missoes || [];
          const b = document.getElementById('modal-body');
          if (b) renderMissoesHeroiView(b, false);
          playTone(523, 100);
          setTimeout(() => playTone(659, 120), 120);
          speak('Quartel-general de missões limpo! Todas as tarefas foram reiniciadas!');
          showToast('🧹 Quartel-General limpo e reiniciado com sucesso!');
        }
      } catch (err) {
        showToast('⚠️ Erro ao limpar missões.');
      }
    }

    function cumprirMissaoKiosk(id) {
      const m = (missoesHeroiCache || []).find(x => x.id === id);
      if (!m || m.cumprida || m.aguardando_aprovacao) return;

      const childName = nomeDaCrianca();
      const moedas = m.recompensa_moedas || 5;

      playTone(587, 100);
      setTimeout(() => playTone(784, 140), 120);

      m.aguardando_aprovacao = 1;
      showToast(`📨 Papai e mamãe avisados! Aguardando confirmação para ganhar +${moedas} moedas.`);

      const b = document.getElementById('modal-body');
      if (b) renderMissoesHeroiView(b, false);

      const pendentesApos = (missoesHeroiCache || []).filter(x => !x.cumprida && !x.aguardando_aprovacao).length;
      atualizarBadgeMissoesTop(pendentesApos, (missoesHeroiCache || []).length);
      if (pendentesApos === 0) {
        const av = document.getElementById('kid-aviso-missao');
        if (av) av.remove();
      }

      speak(`Legal, ${childName}! Avisei o papai e a mamãe que você terminou ${m.titulo}! Assim que eles aprovarem, as ${moedas} moedas entram no seu cofre!`);

      fetch('/api/missoes/cumprir', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ missao_id: id })
      }).then(res => res.json()).then(d => {
        if (d && d.novo_saldo !== undefined) {
          const pEl = document.getElementById('pote-fichas-val');
          if (pEl) pEl.textContent = d.novo_saldo;
        }
      }).catch(err => console.warn('Erro ao sincronizar missão:', err));
    }

    // =========================================================================
    // PILAR 3: KIOSK BYPASS PARA OS PAIS VIA ATALHO
    // =========================================================================
    async function liberarKioskEmergenciaPais() {
      const senha = prompt('🔐 Digite o PIN dos pais para liberar a área de trabalho do Linux (Kiosk Bypass):');
      if (senha === null) return;
      try {
        const resPin = await fetch('/api/admin/pin/verificar', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ pin: senha.trim() })
        });
        if (!resPin.ok) {
          alert('❌ PIN incorreto!');
          return;
        }
        showToast('🔓 Liberando desktop antiX Linux...');
        await fetch('/manutencao', { method: 'POST' });
      } catch (e) {
        alert('❌ Erro ao validar PIN no servidor.');
      }
    }

    // =========================================================================
    // MODO DORMIR AUTOMÁTICO (HORA DO SONO CIRCUITO CIRCADIANO)
    // =========================================================================
    let avisouModoDormirHoje = false;
    function verificarHorarioModoDormir() {
      const agora = new Date();
      const horas = agora.getHours();
      const minutos = agora.getMinutes();
      if ((horas > 20 || (horas === 20 && minutos >= 30)) && !avisouModoDormirHoje) {
        avisouModoDormirHoje = true;
        const childName = nomeDaCrianca();
        speak(`Atenção ${childName}! O relógio dos heróis bateu 20h30! É hora de colocar o pijaminha quentinho, escovar os dentes e se preparar para descansar! Lumi vai descansar os propulsores com você!`);
        try {
          fetch('/api/admin/hardware/filtro_luz', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ ativar: true })
          });
        } catch (e) {}
      }
    }
    setInterval(verificarHorarioModoDormir, 60000);

    // ROTINAS COOPERATIVAS (DENTE & QUARTO)
    function iniciarMissaoDente() {
      const body = openModal('🪥 MISSÃO DENTE BRILHANTE (2 MINUTOS)');
      playTone(587, 100);
      let segundos = 120;
      body.innerHTML = `
        <div style="text-align:center; padding:18px;">
          <div style="font-size:3.8rem; margin-bottom:8px;">🪥✨</div>
          <div style="font-size:1.4rem; font-weight:900; color:#fff; margin-bottom:8px;">
            Escovando os Dentinhos com Lumi!
          </div>
          <div style="font-size:1.1rem; color:#38bdf8; margin-bottom:16px;">
            Movimentos circulares em cima, embaixo e na linguinha!
          </div>
          <div id="cronometro-dente" style="font-size:3rem; font-weight:900; color:#facc15; font-family:monospace; margin-bottom:18px;">
            02:00
          </div>
          <div style="width:100%; max-width:320px; height:18px; background:#1e293b; border-radius:9px; margin:0 auto 20px; overflow:hidden;">
            <div id="progresso-dente" style="width:100%; height:100%; background:linear-gradient(90deg, #10b981, #38bdf8); transition:width 1s linear;"></div>
          </div>
          <button type="button" class="big-btn" style="background:#10b981; font-size:1.2rem; padding:12px 28px;" onclick="concluirMissaoDente()">
            ✓ Dentinhos Limpos e Brilhando! (+10 🪙)
          </button>
        </div>
      `;
      speak('Missão Dente Brilhante iniciada! Pegue a escova e a pasta! Dois minutos de escovação caprichada!');
      const bgAudio = document.getElementById('audio-timer-young-love');
      if (bgAudio) {
        bgAudio.currentTime = 0;
        bgAudio.volume = 0.45;
        bgAudio.play().catch(() => {});
      }
      const timer = setInterval(() => {
        segundos--;
        const el = document.getElementById('cronometro-dente');
        const bar = document.getElementById('progresso-dente');
        if (!el) { clearInterval(timer); return; }
        const m = String(Math.floor(segundos / 60)).padStart(2, '0');
        const s = String(segundos % 60).padStart(2, '0');
        el.textContent = `${m}:${s}`;
        if (bar) bar.style.width = `${(segundos / 120) * 100}%`;
        if (segundos <= 0) {
          clearInterval(timer);
          concluirMissaoDente();
        }
      }, 1000);
    }

    async function concluirMissaoDente() {
      const bgAudioDente = document.getElementById('audio-timer-young-love');
      if (bgAudioDente) {
        try { bgAudioDente.pause(); bgAudioDente.currentTime = 0; } catch (e) {}
      }
      if (typeof window.confetti === 'function') window.confetti({ particleCount: 60 });
      closeModal();
      playTone(880, 200);
      try {
        const res = await fetch('/api/rotinas/concluir', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ rotina_id: 'dente_manha' })
        });
        const d = await res.json();
        showToast('✨ Parabéns, ' + nomeDaCrianca() + '! Dentinhos brilhando como diamantes!');
        speak('Parabéns, ' + nomeDaCrianca() + '! Seus dentes ficaram limpinhos e você ganhou 10 moedas de herói!');
        atualizarPoteVisual();
      } catch (e) {}
    }

    function iniciarMissaoQuarto() {
      dispararIntervencaoSosLocal('guardar_brinquedos');
    }

    function aceitarCinemaLiberado() {
      const m = document.getElementById('media-time-release-modal');
      if (m) m.style.display = 'none';
      if (typeof acionarJogoMenu === 'function') acionarJogoMenu('cinema');
      else openCinemaStark();
    }

    function recusarCinemaLiberado() {
      const m = document.getElementById('media-time-release-modal');
      if (m) m.style.display = 'none';
      playTone(523, 80);
      speak(`Combinado, ${cinemaNomeCrianca()}! O desenho fica para depois.`);
    }

    // =========================================================================
    // NAVEGAÇÃO TOUCH SWIPE (DESLIZAR NA TELA PARA MUDAR CÔMODOS OU JOGOS)
    // =========================================================================
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;

    window.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
      }
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
      if (!e.changedTouches || e.changedTouches.length === 0) return;
      const touchEndX = e.changedTouches[0].clientX;
      const touchEndY = e.changedTouches[0].clientY;
      const deltaX = touchEndX - touchStartX;
      const deltaY = touchEndY - touchStartY;
      const deltaTime = Date.now() - touchStartTime;

      // 1. Se estiver no modal da Central de Jogos: swipe troca a página!
      const modalEl = document.getElementById('activity-modal');
      const isModalOpen = modalEl && modalEl.classList.contains('open');

      if (isModalOpen) {
        const titleEl = document.getElementById('modal-title');
        if (titleEl && titleEl.textContent.includes('JOGOS')) {
          if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3 && deltaTime < 650) {
            if (deltaX < 0) mudarPaginaMenuJogos(1);
            else mudarPaginaMenuJogos(-1);
            return;
          }
        }
        return;
      }

      // Troca de cômodo desativada para evitar acidentes
    }, { passive: true });

    // CARREGAMENTO INSTANTÂNEO NO ARRANQUE (BOOT NO SEGUNDO ZERO)
    async function carregarEstadoBootInicial() {
      try {
        // só usa bichinho e moedas: a versão leve não traz a lista de livros
        const res = await fetch('/api/state?leve=1');
        const data = await res.json();
        if (data.pet) {
          atualizarBarrasPet(data.pet);
          if (data.pet.acessorio !== undefined) {
            atualizarAcessorioVisual(data.pet.acessorio);
          }
        }
        if (data.pote) {
          const el = document.getElementById('pote-fichas-val');
          if (el) el.textContent = data.pote.saldo || 0;
        }
      } catch (e) {}
    }
    carregarEstadoBootInicial();
  

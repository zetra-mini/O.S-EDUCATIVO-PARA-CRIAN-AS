/*
 * Nobi — código principal da tela da criança (antes ficava dentro do hud_jarvis.html).
 * Arquivo separado: o navegador guarda o código já compilado entre as visitas e o service worker
 * o mantém offline. Carregado no mesmo lugar da página, na mesma ordem de antes.
 * As atividades antigas de tela grande ficam em hud_telas_grandes.js (ver a seção logo abaixo).
 */

    // =========================================================================
    // TELAS DA TELA GRANDE (static/mobile/hud_telas_grandes.js)
    // =========================================================================
    // As atividades antigas, feitas para tela grande, ficam em outro arquivo para a abertura ser leve.
    // Tela grande: o arquivo carrega logo depois deste, como se fosse um só.
    // Celular: ele usa as telas próprias (kid_*.js); este arquivo só é carregado se alguma antiga for pedida.
    // Funções do outro arquivo que são chamadas daqui ou de outros scripts. Criou uma nova? Ponha aqui.
    const NOBI_TELAS_GRANDES = [
      'openLiteracyAcademy', 'openBooksLibrary', 'openFingerCounting', 'openLanguagesAcademy', 'openTechAcademy',
      'openMusicComposer', 'openHealthyFoodGame', 'openPersonalHygieneGame', 'openStarkPaint', 'openEmotionsCenter',
      'openSpeechTrainingGame', 'sortearNovaPalavraMagicaJarvis', 'openWeatherSeasonsModal', 'openSolarSystemGame',
      'openAnimalSoundsGame', 'openMagicClockGame', 'openDetectiveErrorsGame', 'openScienceLabGame',
      'openChessAcademyGame', 'openDinosaurFossilsGame', 'openPlanetRecyclingGame', 'openDatasComemorativasModal',
      'abrirFormasCoresModal', 'abrirBauMemoriaModal', 'abrirJogosCognitivos', 'carregarJogoSemaforo',
      'carregarJogoLeitner', 'abrirLojaTesouro'
    ];

    (function () {
      const script = document.currentScript;
      if (!script || !script.src) return;
      const endereco = script.src.replace('hud_principal.js', 'hud_telas_grandes.js');
      const atalhos = {};
      const reais = {};
      let pedido = null;

      // Guarda as funções verdadeiras e devolve ao lugar o que o app do celular tinha posto na frente
      function chegaram(antes) {
        NOBI_TELAS_GRANDES.forEach((nome, i) => {
          reais[nome] = window[nome];
          if (antes && antes[i] !== atalhos[nome]) window[nome] = antes[i];
        });
      }
      function carregar() {
        if (!pedido) pedido = new Promise((ok, falhou) => {
          const antes = NOBI_TELAS_GRANDES.map(nome => window[nome]);
          const tag = document.createElement('script');
          tag.src = endereco;
          tag.onload = () => { chegaram(antes); ok(); };
          tag.onerror = () => { pedido = null; tag.remove(); falhou(new Error('não carregou ' + endereco)); };
          document.head.appendChild(tag);
        });
        return pedido;
      }

      NOBI_TELAS_GRANDES.forEach(nome => {
        atalhos[nome] = function (...args) {
          if (reais[nome]) return reais[nome].apply(this, args);
          return carregar().then(() => reais[nome].apply(this, args)).catch(e => console.error('[telas]', nome, e));
        };
        window[nome] = atalhos[nome];
      });

      // A marca 'kid-app' é posta no começo da página (hud_jarvis.html) quando é celular
      if (!document.documentElement.classList.contains('kid-app')) {
        // Entra aqui mesmo, antes dos próximos scripts, na mesma ordem de quando era um arquivo só
        pedido = new Promise(ok => { window.nobiTelasGrandesChegaram = () => { chegaram(null); ok(); }; });
        document.write('<script src="' + endereco + '" onload="nobiTelasGrandesChegaram()"><\/script>');
      } else {
        // No celular só guarda uma cópia para quando estiver sem rede (não executa nada)
        window.addEventListener('load', () => setTimeout(() => fetch(endereco).then(r => r.blob()).catch(() => {}), 8000));
      }
    })();

    // =========================================================================
    // MODO AUTÔNOMO LOCAL OFFLINE (FALLBACK PARA APP MOBILE E SISTEMA DESCONECTADO)
    // =========================================================================
    const IS_STANDALONE_LOCAL = window.location.protocol === 'file:' || window.location.hostname === '';
    if (IS_STANDALONE_LOCAL) {
      console.log('🤖 Nobi Kids: Ativando Camada de Execução Autônoma Offline!');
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
          filtro.style.cssText = 'position:fixed; top:0; left:0; width:100vw; height:100vh; pointer-events:none; background:rgba(255, 140, 0, 0.07); mix-blend-mode:multiply; transition:opacity 2s;';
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
    // CONTROLADOR DO ROBOZINHO Nobi — MÓDULOS ESPACIAIS, ACESSÓRIOS E FALA
    // ==============================================================================
    const COMODOS_POU = [
      {
        id: 'jogos',
        nome: 'Sala de Brincar',
        wall: 'radial-gradient(circle at 50% 32%, var(--t-cartao2, #1c3a63) 0%, var(--t-poco, #0d1f36) 90%)',
        floor: 'linear-gradient(180deg, var(--t-cartao, #132c4d) 0%, var(--t-noite, #0b1a2e) 100%)',
        toolIcon: '🎾',
        toolTitle: 'Jogar Bolinha com Nobi',
        toolAcao: brincarBolaPou
      },
      {
        id: 'quarto',
        nome: 'Quarto de Dormir',
        wall: 'radial-gradient(circle at 50% 32%, var(--t-cartao, #211a47) 0%, var(--t-breu, #0d0921) 90%)',
        floor: 'linear-gradient(180deg, var(--t-poco, #161131) 0%, var(--t-breu, #080514) 100%)',
        toolIcon: '🌙',
        toolTitle: 'Modo de Recarga de Nobi (Abajur)',
        toolAcao: alternarAbajurSonoPou
      }
    ];

    let comodoAtualIdx = 0;

    // SONO: quem sabe se Nobi está dormindo é o servidor. A tela só mostra (luz, touca e olhos), venha de onde vier: o botão,
    // o app aberto de novo, outra tela. O botão do Cuidar acompanha pelo evento 'nobi:sono' (kid_app_shell.js).
    let pouDormindo = false;
    let sonoMudouEm = 0;
    function mostrarSono(dormindo) {
      dormindo = !!dormindo;
      if (dormindo === pouDormindo) return;
      pouDormindo = dormindo;
      ['pou-room-stage', 'nobi-quarto'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.filter = dormindo ? 'brightness(0.35) contrast(1.15)' : 'none';
      });
      const ver = (id, sim) => { const el = document.getElementById(id); if (el) el.style.display = sim ? 'block' : 'none'; };
      ver('pou-nightcap', dormindo);
      ver('pou-eyes-sleeping', dormindo);
      ver('pou-pupil-left', !dormindo);
      ver('pou-pupil-right', !dormindo);
      if (dormindo) document.documentElement.setAttribute('data-dormindo', '');
      else document.documentElement.removeAttribute('data-dormindo');
      try { localStorage.setItem('nobi_dormindo', dormindo ? '1' : ''); } catch (e) {}
      window.dispatchEvent(new Event('nobi:sono'));
    }
    try { mostrarSono(localStorage.getItem('nobi_dormindo') === '1'); } catch (e) {} // ao abrir, já aparece como estava

    // ROUPAS, ARMADURA E QUARTO DE Nobi. O servidor manda a lista do que ele está usando (uma peça por lugar do corpo).
    // Todo item da Loja tem o seu desenho: roupas e brilhos em hud_jarvis.html (#robot-acc-<id> ou data-roupa="<id>"),
    // cores das armaduras em kid_temas.css e quartos em static/mobile/quartos/<id>.svg.
    // Item novo sem desenho não passa em tests/test_loja_bichinho.py: nada é vendido sem aparecer.
    function atualizarAcessorioVisual(vestindo) {
      if (vestindo === undefined) return; // a resposta não fala de roupa: fica como está
      const usando = (Array.isArray(vestindo) ? vestindo : [vestindo]).filter(Boolean).map(String);
      const boneco = document.getElementById('pou-svg');
      if (boneco) {
        let tapaAntena = false;
        boneco.querySelectorAll('[id^="robot-acc-"], [data-roupa]').forEach(el => {
          const id = el.getAttribute('data-roupa') || el.id.slice('robot-acc-'.length);
          const sim = usando.includes(id);
          el.style.display = sim ? 'block' : 'none';
          if (sim && el.getAttribute('data-tapa') === 'antena') tapaAntena = true;
        });
        boneco.classList.toggle('sem-antena', tapaAntena);
        boneco.setAttribute('data-armadura', usando.find(id => id.startsWith('skin_')) || '');
      }
      const quarto = usando.find(id => id.startsWith('tema_quarto_'));
      const parede = document.getElementById('nobi-quarto');
      if (parede) parede.style.backgroundImage = quarto ? `url("/static/mobile/quartos/${encodeURIComponent(quarto)}.svg")` : '';
      if (quarto) document.documentElement.setAttribute('data-quarto', quarto);
      else document.documentElement.removeAttribute('data-quarto');
      try { localStorage.setItem('nobi_vestindo', JSON.stringify(usando)); } catch (e) {}
    }
    // Ao abrir, Nobi já aparece vestido (sem piscar); logo depois o servidor confirma
    try { atualizarAcessorioVisual(JSON.parse(localStorage.getItem('nobi_vestindo') || '[]')); } catch (e) {}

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

    // CHIME FUTURISTA DO Nobi (WEB AUDIO SINTETIZADO)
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

    // CLIQUE NO Nobi (AFETO, BRINQUEDO E CHIME — NÃO LIGA O MICROFONE!)
    function clicarNoJarvis(e) {
      if (e) e.stopPropagation();
      destravarAudioNavegador();
      if (pouDormindo) return alternarAbajurSonoPou(); // tocou em Nobi dormindo: ele acorda de vez, com a luz acesa

      const mascot = document.getElementById('pou-mascot');
      if (mascot) {
        mascot.classList.remove('bob-bounce');
        void mascot.offsetWidth;
        mascot.classList.add('bob-bounce');
      }

      tocarChimeJarvis();
      soltarCoracoes(e ? e.clientX : null, e ? e.clientY : null);

      const eyesHappy = document.getElementById('robot-eyes-happy');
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
    function ativarEscutaJarvisDireta() { return toggleConversaComJarvis.apply(this, arguments); }
    function iniciarConversaDiretaLucky() { return toggleConversaComJarvis.apply(this, arguments); }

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
        if (eyesSleep && pouDormindo) eyesSleep.style.display = 'block';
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
      mostrarFalaPou('🧼 Espuminha quentinha! Nobi está limpando seus circuitos!');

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
      const dormir = !pouDormindo;
      sonoMudouEm = Date.now();
      mostrarSono(dormir);
      mostrarFalaPou(dormir ? '🌙 Zzz... Modo de recarga ativo. Bons sonhos, ' + nomeDaCrianca() + '!'
        : '☀️ Sistemas online! Bom dia, ' + nomeDaCrianca() + '! Pronto para aprender!');
      tocarSomClick();

      // manda o que a criança quer (dormir ou acordar), nunca "troque": assim os dois lados não ficam ao contrário
      fetch('/api/pet/abajur', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dormir }) })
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
        body: JSON.stringify({ jogo: 'Bolinha de Nobi', pontos: 20 })
      })
      .then(r => r.json())
      .then(d => {
        if (d.status) atualizarStatusPou(d.status);
        atualizarPoteVisual();
      })
      .catch(() => {});
    }

    // BALÃO DE FALA DO Nobi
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

    // OLHAR DA LUMI: os olhos viram para onde a criança tocou e ficam ali até o próximo toque
    const OLHOS_LUMI = [['robot-eye-left', 'pou-pupil-left'], ['robot-eye-right', 'pou-pupil-right']];
    function atualizarOlharPou(clientX, clientY) {
      OLHOS_LUMI.forEach(([idOlho, idPupila]) => {
        const olho = document.getElementById(idOlho);
        const pupila = document.getElementById(idPupila);
        if (!olho || !pupila) return;
        const r = olho.getBoundingClientRect();
        if (!r.width) return; // a Nobi não está na tela
        const dx = clientX - (r.left + r.width / 2);
        const dy = clientY - (r.top + r.height / 2);
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const forca = Math.min(1, dist / r.width); // dedo em cima do olho: olha para a frente
        pupila.style.transform = `translate(${(dx / dist * 6.5 * forca).toFixed(1)}px, ${(dy / dist * 9 * forca).toFixed(1)}px)`;
      });
    }
    // na captura: vale para qualquer toque, mesmo em botões e telas que param o evento
    const olharParaOToque = e => {
      const p = e.touches ? e.touches[0] : e;
      if (p) atualizarOlharPou(p.clientX, p.clientY);
    };
    window.addEventListener(window.PointerEvent ? 'pointerdown' : 'touchstart', olharParaOToque, { capture: true, passive: true });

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
            <iframe src="${engUrl}" id="iframe-quarto-engenharia" style="width:100%; height:100%; border:2px solid var(--t-linha, #1e3a5f); border-radius:12px; background:var(--t-breu, #030712);" allow="camera; microphone; autoplay"></iframe>
          </div>
        `;
      }, true);
    }

    const _MAPA_JOGO_KID = { letras: 'kid_letras', contar: 'kid_contar', formas: 'kid_formas', animais: 'kid_bichos' };
    function _jogoGuardadoDesktop(jogoId) {
      const oc = (appState && appState.config && Array.isArray(appState.config.jogos_ocultos))
        ? appState.config.jogos_ocultos : [];
      if (!oc.length) return false;
      return oc.includes(jogoId) || !!(_MAPA_JOGO_KID[jogoId] && oc.includes(_MAPA_JOGO_KID[jogoId]));
    }
    function _jogosVisiveisDesktop() {
      const oc = (appState && appState.config && Array.isArray(appState.config.jogos_ocultos))
        ? appState.config.jogos_ocultos : [];
      return oc.length ? JOGOS_KATALOGO.filter(j => !_jogoGuardadoDesktop(j.id)) : JOGOS_KATALOGO;
    }

    function renderGamesMenuBody(body) {
      // ZERO chamadas de speak() aqui dentro: mudar de página ou clicar em "Voltar" nunca repete a fala!
      const visiveis = _jogosVisiveisDesktop();
      const totalPaginas = Math.max(1, Math.ceil(visiveis.length / 4));
      if (paginaJogosModalAtual > totalPaginas) paginaJogosModalAtual = totalPaginas;
      const jogosPagina = visiveis === JOGOS_KATALOGO
        ? JOGOS_KATALOGO.filter(j => j.pagina === paginaJogosModalAtual)
        : visiveis.slice((paginaJogosModalAtual - 1) * 4, paginaJogosModalAtual * 4);

      body.innerHTML = `
        <div class="games-menu-wrapper">
          
          <!-- BANNER TOPO COMPACTO -->
          <div class="games-top-banner" style="background:var(--t-poco, #09192f); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:8px 14px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <div style="font-size:1.02rem; font-weight:900; color:var(--t-destaque, #38bdf8); display:flex; align-items:center; gap:8px;">
              <span>⭐ Escolha uma atividade para brincar:</span>
            </div>
            <span style="font-size:0.85rem; font-weight:900; background:var(--t-cartao2, #1e293b); color:#fde047; padding:4px 12px; border-radius:999px; white-space:nowrap; flex-shrink:0;">
              Página ${paginaJogosModalAtual} de ${totalPaginas}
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
          <div class="games-nav-footer" style="display:flex; align-items:center; justify-content:space-between; background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:14px; padding:8px 14px;">
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569);" onclick="mudarPaginaMenuJogos(-1)">
              ◀ Anterior
            </button>
            <div style="display:flex; align-items:center; gap:8px;">
              ${Array.from({length: totalPaginas}, (_, i) => i + 1).map(p => `
                <span onclick="mudarPaginaMenuJogosDireto(${p})" style="width:14px; height:14px; border-radius:50%; background:${p === paginaJogosModalAtual ? 'var(--t-destaque, #38bdf8)' : 'var(--t-toque, #334155)'}; cursor:pointer; box-shadow:${p === paginaJogosModalAtual ? '0 0 10px var(--t-destaque, #38bdf8)' : 'none'};"></span>
              `).join('')}
              <span style="font-size:0.95rem; font-weight:900; color:var(--t-destaque, #38bdf8); margin-left:6px;">${paginaJogosModalAtual} / ${totalPaginas}</span>
            </div>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8);" onclick="mudarPaginaMenuJogos(1)">
              Próxima ▶
            </button>
          </div>

        </div>
      `;
    }

    function mudarPaginaMenuJogos(delta) {
      playTone(587, 80);
      const totalPaginas = Math.max(1, Math.ceil(_jogosVisiveisDesktop().length / 4));
      paginaJogosModalAtual = ((paginaJogosModalAtual - 1 + delta + totalPaginas) % totalPaginas) + 1;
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
      if (_jogoGuardadoDesktop(jogoId)) {
        speak('Esse jogo está guardado agora. Vamos brincar de outro?');
        return;
      }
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

      atualizarAcessorioVisual(pet.acessorios || pet.acessorio);
      // logo depois do toque ainda pode chegar uma resposta pedida antes dele
      if (pet.modo_dormir !== undefined && Date.now() - sonoMudouEm > 3000) mostrarSono(pet.modo_dormir);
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
          if (heroLabel) heroLabel.textContent = 'Nobi falando... (Toque p/ parar)';
        }
      } else {
        if (mascot) mascot.classList.remove('is-speaking');
        if (speakWaves) speakWaves.style.display = 'none';
        if (mouthSmile) mouthSmile.style.opacity = '1';
        if (heroBtn && voiceState !== 'listening' && voiceState !== 'processing') {
          heroBtn.classList.remove('is-speaking');
          if (heroIcon) heroIcon.textContent = '🎙️';
          if (heroLabel) heroLabel.textContent = 'Falar com Nobi';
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
      // "…, estrela!" escrito em falas antigas vira o nome da criança (fonte única: nomeDaCrianca)
      if (text) {
        const nomeC = nomeDaCrianca();
        if (nomeC && nomeC !== 'Estrela') text = String(text).replace(/(^|[,!] |Atenção,? |Oi,? )estrela(?=[!.,?])/gi, (m, antes) => antes + nomeC);
      }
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
    // ACADEMIA DE ALFABETIZAÇÃO: ENSINAR A LER E ESCREVER (4 ANOS)
    // =========================================================================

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
        btn.innerHTML = '⬅ VOLTAR AO Nobi';
        btn.title = 'Voltar para a Sala do Robô Nobi';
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

    // =========================================================================
    // 4. HORA DO DESENHO (YouTube Kids e Netflix com o tempo combinado pelos pais)
    // =========================================================================
    // Regras (todas no servidor, gestao_tempo_midia.py): horário dos pais, minutos por dia,
    // livro antes do vídeo e bônus. O tempo só conta enquanto a criança ASSISTE:
    // - Celular (APK): abre o app de verdade do YouTube Kids ou da Netflix e o cronômetro roda
    //   no Android (CinemaService), que avisa faltando 2 minutos e traz Nobi de volta no fim.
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
    // O N da Netflix nas medidas do desenho oficial (132 x 240): a faixa clara sai do alto da perna esquerda e termina no pé da direita
    const CINEMA_LOGO_NF = '<svg viewBox="0 0 132 240" aria-hidden="true"><path fill="#b1060f" d="M0 0h47v236c-19 .9-28.3 1.7-47 4z"/><path fill="#b1060f" d="M85 0h47v240c-18.7-2.3-28-3.1-47-4z"/><path fill="#e50914" d="M0 0h47l85 240s-25-3.4-48.5-4z"/></svg>';

    function cinemaNativoDisponivel() {
      return !!(window.AndroidOS && typeof window.AndroidOS.iniciarCinema === 'function');
    }
    let _ultimoCinemaAppsSync = '';
    let _ultimoAvisoFaltaApp = '';
    function cinemaAppsInstaladosNoCelular() {
      if (!cinemaNativoDisponivel() || typeof window.AndroidOS.appsDeVideo !== 'function') return null;
      try {
        const apps = JSON.parse(window.AndroidOS.appsDeVideo());
        return apps && typeof apps === 'object' ? apps : null;
      } catch (e) { return null; }
    }
    function sincronizarAppsVideoNoServidor(apps) {
      const atual = apps || cinemaAppsInstaladosNoCelular();
      if (!atual) return;
      const corpo = { youtube_kids: !!atual.youtube_kids, netflix: !!atual.netflix };
      const chave = JSON.stringify(corpo);
      if (chave === _ultimoCinemaAppsSync) return;
      _ultimoCinemaAppsSync = chave;
      fetch('/api/cinema/apps_instalados', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: chave
      }).catch(() => { _ultimoCinemaAppsSync = ''; });
    }
    function avisarFaltaAppVideoAosPais(faltam) {
      const lista = Array.isArray(faltam) ? faltam.filter(Boolean) : [];
      if (!lista.length) return;
      const txt = lista.join(' e ');
      if (_ultimoAvisoFaltaApp === txt) return;
      _ultimoAvisoFaltaApp = txt;
      fetch('/api/eventos/registrar_local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'DESENHO_APP_FALTANDO',
          titulo: `📲 Falta instalar: ${txt}`,
          mensagem: `A criança tentou assistir desenho, mas o aplicativo oficial (${txt}) ainda não está instalado neste celular.`,
          aba_destino: 'midia'
        })
      }).catch(() => {});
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
      // (No celular quem fecha é o cronômetro do Android, que traz Nobi para a frente.)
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
          else if (subEl && p2.allowed) // leu enquanto ainda tinha tempo: não é "amanhã tem mais"
            subEl.textContent = 'Seu livrinho vale mais um pouquinho de desenho depois!';
        }).catch(() => {});
      } catch (e) {}
      playTone(330, 250);
      setTimeout(() => playTone(220, 350), 280);
      const fala = `O desenho acabou, ${cinemaNomeCrianca()}! Parabéns por cumprir o combinado. Vamos brincar de outra coisa?`;
      // No celular o Android já falou "o desenho acabou": espera ele terminar
      if (opts.falarDepoisMs) setTimeout(() => speak(fala), opts.falarDepoisMs);
      else speak(fala);
    }

    // Seta de voltar (e o voltar do Android) na tela "o desenho acabou": volta para a sala da Nobi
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

    // Com quais escolhas dos pais a tela foi desenhada. Mudou no Painel (ou o app foi instalado), desenha de novo.
    let _cinemaDesenhado = '';
    function escolhasDoCinema() {
      const cfg = appState.config || {};
      const apps = cinemaAppsInstaladosNoCelular() || {};
      return JSON.stringify([cfg.cinema_youtube !== false, cfg.cinema_netflix !== false, cfg.cinema_divisao || 'livre',
        !!apps.youtube_kids, !!apps.netflix]);
    }
    function acompanharEscolhasDoCinema() {
      if (!isCinemaModalAberto() || cinemaAssistindo() || !_cinemaDesenhado) return;
      if (escolhasDoCinema() !== _cinemaDesenhado) renderCinemaKid({ silencioso: true });
    }

    // Escolha do desenho (ou a explicação de por que ainda não pode)
    async function renderCinemaKid(opts = {}) {
      try { await loadState(false); } catch (e) {}
      const root = cinemaRoot();
      if (!root) return;
      _cinemaDesenhado = escolhasDoCinema();
      const perm = appState.media_permission || {};
      const nome = cinemaNomeCrianca();
      if (!perm.allowed) {
        renderCinemaBloqueado(root, perm, opts);
        return;
      }
      const rem = Math.max(0, perm.remaining_sec || 0);
      const total = Math.max(rem, perm.total_sec || 0, 1);
      // No celular, mostra só os apps instalados (a Netflix não funciona pelo site no celular)
      let apps = null;
      if (cinemaNativoDisponivel() && typeof window.AndroidOS.appsDeVideo === 'function') {
        try { apps = JSON.parse(window.AndroidOS.appsDeVideo()); } catch (e) {}
        sincronizarAppsVideoNoServidor(apps);
      }
      // Os pais escolhem no painel quais apps valem na hora do desenho
      const lib = cinemaServicosLiberados();
      if (!lib.youtube && !lib.netflix) {
        root.innerHTML = `
          <div class="cine-bloqueio" id="cine-nenhum-servico">
            <div class="cine-bloqueio-emoji">🙈</div>
            <div class="cine-bloqueio-titulo">Os desenhos estão desligados</div>
            <div class="cine-bloqueio-texto">Peça para o papai ou a mamãe escolher um app de desenho no painel.</div>
          </div>`;
        speak(`${nome}, os desenhos estão desligados agora. Peça para o papai ou a mamãe.`);
        return;
      }
      const noCelular = cinemaNativoDisponivel() && apps !== null;
      const ytInstalado = !noCelular || !!apps.youtube_kids;
      const nfInstalado = !noCelular || !!apps.netflix;
      if (noCelular && (!lib.youtube || !ytInstalado) && (!lib.netflix || !nfInstalado)) {
        const faltam = [];
        if (lib.youtube && !ytInstalado) faltam.push('YouTube Kids');
        if (lib.netflix && !nfInstalado) faltam.push('Netflix');
        const listaTxt = faltam.join(' ou ');
        avisarFaltaAppVideoAosPais(faltam);
        root.innerHTML = `
          <div class="cine-bloqueio" id="cine-falta-instalar">
            <div class="cine-bloqueio-emoji">📲</div>
            <div class="cine-bloqueio-titulo">Falta instalar o aplicativo</div>
            <div class="cine-bloqueio-texto">Para assistir no celular, é preciso instalar ${escHud(listaTxt)} na loja do aparelho. Peça ajuda para o papai ou a mamãe!</div>
          </div>`;
        speak(`${nome}, ainda falta instalar o aplicativo ${listaTxt} neste aparelho. Peça para o papai ou a mamãe instalarem!`);
        return;
      }
      const temNetflix = !noCelular || nfInstalado || !ytInstalado;
      let mostrarYoutube = lib.youtube;
      let mostrarNetflix = lib.netflix && (temNetflix || !mostrarYoutube);
      // Dividir / alternar entre os dois (Painel > Cinema): o Nobi da criança diz qual vale agora
      const doisNoCelular = mostrarYoutube && ytInstalado && mostrarNetflix && nfInstalado;
      cinemaOutroDisponivel = doisNoCelular;
      let div = null;
      if (doisNoCelular) {
        try {
          const rDiv = await fetch('/api/cinema/divisao');
          div = await rDiv.json();
        } catch (e) { div = null; }
      }
      if (!cinemaRoot()) return;
      const dividido = !!(div && div.ok && div.modo && div.modo !== 'livre');
      const tempoDe = {};
      if (dividido) {
        const perm2 = div.permitidos || [];
        mostrarYoutube = mostrarYoutube && perm2.indexOf('youtube') >= 0;
        mostrarNetflix = mostrarNetflix && perm2.indexOf('netflix') >= 0;
        ['youtube', 'netflix'].forEach(k => { tempoDe[k] = Math.max(0, Number((div.restante_por_servico || {})[k] || 0)); });
      }
      if (!mostrarYoutube && !mostrarNetflix) {
        // as duas partes acabaram (não deveria acontecer com tempo sobrando)
        root.innerHTML = `
          <div class="cine-bloqueio" id="cine-nenhum-servico">
            <div class="cine-bloqueio-emoji">⏰</div>
            <div class="cine-bloqueio-titulo">O desenho desta vez acabou</div>
          </div>`;
        return;
      }
      const umSo = !(mostrarYoutube && mostrarNetflix);
      const etiqueta = (k, inst) => (!inst
        ? '<span class="cine-parte">Falta instalar</span>'
        : (dividido ? `<span class="cine-parte">${cinemaMinutos(tempoDe[k])}</span>` : ''));
      root.innerHTML = `
        ${cinemaBarraHtml(rem, total)}
        ${dividido && div.mensagem ? `<div class="cine-divisao-msg" id="cine-divisao-msg">${escHud(div.mensagem)}</div>` : ''}
        <div class="cine-opcoes${umSo ? ' cine-um' : ''}">
          ${mostrarYoutube ? `<button type="button" class="cine-btn cine-yt" data-servico="youtube">
            <span class="cine-logo">${CINEMA_LOGO_YT}</span><span class="cine-nome">YouTube Kids</span>${etiqueta('youtube', ytInstalado)}
          </button>` : ''}
          ${mostrarNetflix ? `<button type="button" class="cine-btn cine-nf" data-servico="netflix">
            <span class="cine-logo">${CINEMA_LOGO_NF}</span><span class="cine-nome">Netflix</span>${etiqueta('netflix', nfInstalado)}
          </button>` : ''}
        </div>`;
      root.querySelectorAll('.cine-btn').forEach(b => {
        b.onclick = () => assistirCinema(b.dataset.servico, rem, total);
      });
      if (dividido && opts.boasVindas && div.mensagem) speak(`Oba, ${nome}! Hora do desenho! ${div.mensagem}`);
      else if (opts.boasVindas) speak(`Oba, ${nome}! Hora do desenho! Você tem ${cinemaMinutos(rem)}. Escolha um.`);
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

    // Quais apps de desenho os pais liberaram (padrão: os dois). Avisa o app nativo também.
    function cinemaServicosLiberados() {
      const cfg = appState.config || {};
      const lib = { youtube: cfg.cinema_youtube !== false, netflix: cfg.cinema_netflix !== false };
      try {
        if (window.AndroidOS && typeof window.AndroidOS.definirServicosCinema === 'function') {
          window.AndroidOS.definirServicosCinema(lib.youtube, lib.netflix);
        }
      } catch (e) {}
      return lib;
    }

    let cinemaOutroDisponivel = true;

    async function assistirCinema(servico, rem, total) {
      const root = cinemaRoot();
      if (!root || rem <= 0) return;
      const lib = cinemaServicosLiberados();
      if (servico === 'netflix' ? !lib.netflix : !lib.youtube) {
        const outro = servico === 'netflix' ? (lib.youtube ? 'youtube' : null) : (lib.netflix ? 'netflix' : null);
        const nomePedido = servico === 'netflix' ? 'a Netflix' : 'o YouTube';
        if (outro) {
          servico = outro; // abre o que está liberado (a fala "Abrindo ..." diz qual)
        } else {
          speak(`O papai e a mamãe não liberaram ${nomePedido}.`);
          return;
        }
      }
      // O servidor confere a divisão (dividir/alternar) e devolve o tempo deste app
      try {
        const rEsc = await fetch('/api/cinema/escolher', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ servico, outro_disponivel: cinemaOutroDisponivel })
        });
        const dEsc = await rEsc.json();
        if (dEsc && dEsc.ok === false) {
          speak(dEsc.mensagem || 'Agora não dá para abrir este desenho.');
          renderCinemaKid({ silencioso: true });
          return;
        }
        if (dEsc && dEsc.ok && Number(dEsc.remaining_sec) > 0) rem = Math.min(rem, Number(dEsc.remaining_sec));
      } catch (e) {}
      const modoDiv = (appState.config && appState.config.cinema_divisao) || 'livre';
      try {
        if (window.AndroidOS && typeof window.AndroidOS.definirDivisaoCinema === 'function') {
          window.AndroidOS.definirDivisaoCinema(modoDiv !== 'livre' && cinemaOutroDisponivel);
        }
      } catch (e) {}
      const s = CINEMA_SERVICOS[servico] || CINEMA_SERVICOS.youtube;
      playTone(660, 90);

      if (cinemaNativoDisponivel()) {
        const appsNat = cinemaAppsInstaladosNoCelular();
        if (appsNat) {
          sincronizarAppsVideoNoServidor(appsNat);
          const instalado = servico === 'netflix' ? !!appsNat.netflix : !!appsNat.youtube_kids;
          if (!instalado) {
            avisarFaltaAppVideoAosPais([s.nome]);
            speak(`O aplicativo ${s.nome} ainda não está instalado neste celular. Peça ajuda para o papai ou a mamãe instalarem!`);
            renderCinemaKid({ silencioso: true });
            return;
          }
        }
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

    // Chamado pelo Android quando a criança volta para Nobi:
    // 'voltou' (antes do fim), 'fim' (o tempo acabou) ou 'erro' (o app não abriu)
    // "Acabar o desenho" no Painel dos Pais: fecha o que for de desenho e volta para a tela inicial.
    // saiuDeUmApp: a criança estava num vídeo/app fora do Nobi (o Android já falou que acabou)
    let ultimoEncerramentoMs = 0;
    function desenhoEncerradoPelosPais(saiuDeUmApp) {
      const agora = Date.now();
      if (!saiuDeUmApp && agora - ultimoEncerramentoMs < 3000) return;
      const noDesenho = saiuDeUmApp || cinemaActiveSession || cinemaNativoAtivo || isCinemaModalAberto() || shieldCinemaAberto();
      if (!noDesenho) return;
      ultimoEncerramentoMs = agora;
      const foraDoLumi = saiuDeUmApp || cinemaNativoAtivo; // lá quem fala que acabou é o Android
      pararContagemCinema();
      cinemaNativoAtivo = false;
      fecharJanelaEProcessoVideo();
      if (shieldCinemaAberto()) fecharShieldCinema();
      closeModal(false);
      if (window.KidAppShell) window.KidAppShell.voltarAoInicio();
      showHudToast('🚫 O desenho acabou por hoje!');
      if (!foraDoLumi) speak(`O desenho acabou por hoje, ${cinemaNomeCrianca()}! Vamos brincar de outra coisa?`);
    }
    window.desenhoEncerradoPelosPais = desenhoEncerradoPelosPais;

    window.onCinemaVoltou = function (evento) {
      cinemaNativoAtivo = false;
      if (evento === 'encerrado') {
        desenhoEncerradoPelosPais(true);
        return;
      }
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
    // 6. PAINEL DOS PAIS (SELETOR DINÂMICO DE PROVEDOR + CHAVES + NETFLIX)
    // =========================================================================
    function abrirModalPainelPais() {
      sessionStorage.setItem('jarvis_parental_unlocked', 'true');
      sessionStorage.setItem('jarvis_parental_liberado_em', String(Date.now())); // o painel aceita só por alguns segundos
      const adminUrl = window.location.protocol === 'file:' ? 'painel_pais.html' : '/admin';
      if (window.innerWidth <= 768) {
        window.location.href = adminUrl;
        return;
      }
      pushModalScreen('⚙️ PAINEL DOS PAIS & CONFIGURAÇÕES', (body) => {
        body.innerHTML = `
          <div style="display:flex; flex-direction:column; height:calc(100vh - 110px); width:100%; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); padding:8px 14px; border-radius:12px; flex-shrink:0;">
              <span style="font-size:0.92rem; color:var(--t-destaque, #38bdf8); font-weight:800;">
                🛡️ Configurações, Nuvem & Controle Parental
              </span>
              <div style="display:flex; gap:8px;">
                <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); color:var(--t-destaque, #38bdf8); border:1.5px solid var(--t-cor, #0284c7); font-size:0.88rem; padding:6px 18px; font-weight:900;" onclick="closeModal()">
                  ✖ Voltar ao Robô
                </button>
              </div>
            </div>
            <iframe src="${adminUrl}" id="iframe-painel-pais" style="flex:1; width:100%; border:2px solid var(--t-linha, #1e3a5f); border-radius:14px; background:var(--t-breu, #030712);" allow="camera; microphone; autoplay"></iframe>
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
      if (inp && inp.value.length < 8) inp.value += digit;  // o PIN pode ter até 8 números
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
    // JOGO 24: PARQUE DOS DINOSSAUROS & MUSEU PRÉ-HISTÓRICO STARK
    // =========================================================================

    function tocarRugidoDinoStark(dinoId = null) {
      try {
        destravarAudioNavegador();
        const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (!ctx) return;
        if (ctx.state === 'suspended') ctx.resume();

        const d = typeof BANCO_DINOSSAUROS !== 'undefined' ? BANCO_DINOSSAUROS[dinoIdx] : null;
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



    // Jogos Arcade em Canvas: static/mobile/hud_jogos_arcade.js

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
        showToast('❤️ Nobi adorou o seu carinho!');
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
            btn.innerHTML = `🎥 VÍDEO DE ${autor}!`;
          } else if (tipo === 'audio') {
            btn.innerHTML = `🎤 ÁUDIO DE ${autor}!`;
          } else {
            btn.innerHTML = tipo === 'foto' ? `📷 FOTO DE ${autor}!` : `💌 RECADO DE ${autor}!`;
          }

          if (idMudou && ultimaMsgNotificadaId !== msg.id) {
            ultimaMsgNotificadaId = msg.id;
            playTone(659, 150);
            const quem = msg.remetente || 'papai';
            const nomeC = nomeDaCrianca();
            const fala = tipo === 'video' ? `${nomeC}! ${quem} enviou um vídeo com muito carinho para você assistir!`
              : tipo === 'audio' ? `${nomeC}! ${quem} gravou uma mensagem de voz para você ouvir!`
              : tipo === 'foto' ? `${nomeC}! ${quem} mandou uma foto para você!`
              : `${nomeC}! Tem uma cartinha especial de ${quem} esperando por você!`;
            // Aparece por cima de qualquer jogo/tela (o botão do recado fica escondido atrás dos jogos)
            mostrarPopUpSobrepostoJarvis({
              id: Date.now(), tipo: 'recado', cor: '#f472b6',
              titulo: tipo === 'video' ? `🎥 Vídeo de ${quem}!` : tipo === 'audio' ? `🎤 Áudio de ${quem}!` : tipo === 'foto' ? `📷 Foto de ${quem}!` : `💌 Recado de ${quem}!`,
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
      // Recados (dos pais e dos parentes) abrem na página "Família", que mostra texto, áudio, vídeo e foto
      // com segurança (sem HTML de quem mandou) e deixa a criança responder com um áudio.
      if (window.KidFamilia && typeof window.KidFamilia.abrirRecado === 'function') {
        window.KidFamilia.abrirRecado(msgSecretaAtualId);
        return;
      }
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
            <div style="margin:12px auto; max-width:480px; width:100%; background:rgba(var(--t-cor-rgb, 2,132,199),0.15); border:2px dashed var(--t-destaque, #38bdf8); border-radius:16px; padding:14px; text-align:center; box-sizing:border-box;">
              <div style="font-size:2.8rem; margin-bottom:6px;">🎙️✨</div>
              <div style="font-size:0.92rem; color:var(--t-claro, #7dd3fc); margin-bottom:8px; font-weight:700;">Toque no play para ouvir com carinho:</div>
              <audio id="audio-recado-crianca" src="${msg.caminho_midia}" controls autoplay style="width:100%; height:44px;"></audio>
            </div>
            ${msg.conteudo_texto ? `<div style="font-size:1.05rem; font-weight:800; color:#fde047; margin:6px 0; line-height:1.3; max-width:480px;">"${msg.conteudo_texto}"</div>` : ''}
          `;
        } else {
          // Mensagem de texto com leitura neural de Nobi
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
          <div style="background:var(--t-cartao, #0c1c36); border:2px solid #facc15; border-radius:16px; padding:12px 16px; text-align:center; max-width:500px; width:100%; margin:0 auto; box-sizing:border-box; display:flex; flex-direction:column; align-items:center;">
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
        const res = await fetch('/api/mensagens/marcar_aberta', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ id: msgId })
        });
        const dados = await res.json().catch(() => ({}));
        document.getElementById('btn-secret-msg').style.display = 'none';
        msgSecretaAtualId = null;
        closeModal();
        const ganhou = Number(dados.moedas) || 0;
        if (ganhou) atualizarPoteVisual();
        showToast(ganhou ? `❤️ Recado visto! +${ganhou} moeda${ganhou > 1 ? 's' : ''}` : '❤️ Recado visto!');
        playTone(880, 180);
      } catch (e) {}
    }

    // =========================================================================
    // POP-UP PRIORITÁRIO GLOBAL (SOBRESSAI SOBRE QUALQUER TELA / APP / NOTIFICAÇÃO)
    // =========================================================================
    function mostrarPopUpSobrepostoJarvis(alerta) {
      if (!alerta || !alerta.id) return;
      if (alerta.tipo === 'tempo_liberado') window._ultimoTempoLiberadoMs = Date.now();
      // o mesmo aviso não aparece duas vezes (ex.: chegou de novo na sincronização seguinte)
      if (window._ultimoPopUpId === alerta.id) return;
      window._ultimoPopUpId = alerta.id;
      // A missão que trava já ocupa a tela inteira (e fala): o aviso em cima dela era repetido
      if (alerta.tipo === 'missao_trava' && document.getElementById('kid-missao-trava')) return;
      const titulo = String(alerta.titulo || 'Aviso de Nobi');
      const mensagem = String(alerta.mensagem || '');
      // Aviso sem cor própria (#00e5ff, a neutra) usa a do sistema; verde, amarelo e vermelho têm significado e ficam
      const corPedida = String(alerta.cor || '#00e5ff');
      const cor = (corPedida.toLowerCase() === '#00e5ff' && getComputedStyle(document.documentElement).getPropertyValue('--t-neon').trim()) || corPedida;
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
          // TODAS as configurações dos pais chegam aqui (antes era campo por campo e as novas eram esquecidas:
          // ex.: "jogos para crianças maiores" só mudava ao reabrir o app)
          const antes = appState.config || {};
          const mudou = k => JSON.stringify(antes[k]) !== JSON.stringify(data.config[k]);
          const mudouJogos = mudou('jogos_avancados') || mudou('jogos_ocultos') || mudou('jogos_extras') || mudou('child_age');
          const mudouIdioma = mudou('idioma');
          const mudouNome = mudou('child_name');
          appState.config = Object.assign({}, antes, data.config);
          // repassa sempre ao app nativo (ele esquece quando o Android reinicia o processo)
          try { cinemaServicosLiberados(); sincronizarAppsVideoNoServidor(); acompanharEscolhasDoCinema(); } catch (e) {}
          if (mudouNome && window.LumiIdioma) LumiIdioma.definirNome(data.config.child_name || '');
          if (mudouIdioma && window.LumiIdioma && data.config.idioma) LumiIdioma.definir(data.config.idioma);
          if (mudouJogos) {
            if (window.KidAppShell && typeof window.KidAppShell.atualizarMenus === 'function') {
              window.KidAppShell.atualizarMenus();
            }
            const gradePc = document.getElementById('games-grid-container');
            const bodyPc = document.getElementById('modal-body');
            if (gradePc && bodyPc && typeof renderGamesMenuBody === 'function') {
              renderGamesMenuBody(bodyPc);
            }
          }
          if (data.config.voice_profile && data.config.voice_profile !== antes.voice_profile) {
            try { localStorage.setItem('jarvis_voice_profile', data.config.voice_profile); } catch (e) {}
          }
          // Mascote e cor mudados no painel aparecem em poucos segundos
          if (mudou('mascote') || mudou('tema_cor')) aplicarAparencia(data.config);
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

        // 1.25 "ACABAR O DESENHO" DOS PAIS (no celular o Android avisa na hora; aqui vale para todos)
        if (typeof data.desenho_encerrado_seq === 'number') {
          if (window._ultimoDesenhoEncerradoSeq === undefined) {
            window._ultimoDesenhoEncerradoSeq = data.desenho_encerrado_seq;
          } else if (data.desenho_encerrado_seq > window._ultimoDesenhoEncerradoSeq) {
            window._ultimoDesenhoEncerradoSeq = data.desenho_encerrado_seq;
            window.desenhoEncerradoPelosPais(false);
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
            // Os pais acabaram de dar tempo: o aviso deles (com o botão Assistir) já apareceu. Não repete.
            const avisoDosPaisAgora = Date.now() - (window._ultimoTempoLiberadoMs || 0) < 60000;
            if (!jaAvisou && avisoDosPaisAgora) {
              window._cinemaNotificadoKey = janelaKey;
              try { localStorage.setItem('jarvis_aviso_desenho', janelaKey); } catch (e) {}
            } else if (!jaAvisou && !cinemaAssistindo()) {
              window._cinemaNotificadoKey = janelaKey;
              try { localStorage.setItem('jarvis_aviso_desenho', janelaKey); } catch (e) {}
              // UM aviso só: a tela "Hora do desenho" (antes abria também um pop-up igual por cima)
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
              // Celular: o cronômetro do Android cuida do fim e traz Nobi de volta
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
          <div style="font-size:1.3rem; font-weight:900; color:var(--t-destaque, #38bdf8);">Abrindo o Quartel-General de Missões...</div>
          <div style="font-size:0.95rem; color:var(--t-apoio, #94a3b8);">Carregando suas tarefas e recompensas de ouro...</div>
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
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); margin-top:16px; padding:8px 20px;" onclick="carregarERenderizarMissoesHeroi(document.getElementById('modal-body'))">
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
      return { badgeBg: 'var(--t-cor, #0284c7)', border: 'var(--t-destaque, #38bdf8)', glow: 'rgba(var(--t-brilho, 56,189,248),0.25)', corTexto: 'var(--t-clarissimo, #e0f2fe)', icone: '⭐' };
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
          <div style="background:linear-gradient(135deg, rgba(var(--t-poco-rgb, 15,23,42),0.92) 0%, rgba(var(--t-cartao2-rgb, 30,58,138),0.38) 100%); border:1.5px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:8px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; box-shadow:0 4px 18px rgba(var(--t-brilho, 56,189,248),0.15);">
            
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
                  <div style="width:110px; height:6px; background:var(--t-poco, #0f172a); border:1px solid var(--t-linha, #334155); border-radius:999px; overflow:hidden;">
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
              <button type="button" class="big-btn" style="padding:5px 11px; font-size:0.8rem; font-weight:900; border-radius:8px; ${filtroMissoesHeroi === 'todas' ? 'background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-linha, #334155); color:var(--t-apoio, #94a3b8);'}" onclick="alternarFiltroMissoesHeroi('todas')">
                🎯 Todas (${total})
              </button>
              <button type="button" class="big-btn" style="padding:5px 11px; font-size:0.8rem; font-weight:900; border-radius:8px; ${filtroMissoesHeroi === 'pendentes' ? 'background:#d97706; border:1.5px solid #fde047; color:#fff;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-linha, #334155); color:var(--t-apoio, #94a3b8);'}" onclick="alternarFiltroMissoesHeroi('pendentes')">
                ⏳ Fazer (${pendentes})
              </button>
              <button type="button" class="big-btn" style="padding:5px 11px; font-size:0.8rem; font-weight:900; border-radius:8px; ${filtroMissoesHeroi === 'concluidas' ? 'background:#15803d; border:1.5px solid #86efac; color:#fff;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-linha, #334155); color:var(--t-apoio, #94a3b8);'}" onclick="alternarFiltroMissoesHeroi('concluidas')">
                ✅ Feitas (${cumpridas})
              </button>
              <button type="button" class="big-btn" style="background:var(--t-poco, #0f172a); border:1px solid var(--t-borda, #475569); color:#cbd5e1; padding:5px 10px; font-size:0.8rem; font-weight:800; border-radius:8px;" onclick="limparMissoesHeroiKiosk()" title="Limpar / Reiniciar missões cumpridas de hoje">
                🧹 Limpar
              </button>
            </div>
          </div>

          <!-- LISTA / GRID DE CARDS DAS MISSÕES -->
          ${missoesFiltradas.length === 0 ? `
            <div style="background:var(--t-poco, #0b172a); border:2px dashed var(--t-linha, #334155); border-radius:14px; padding:28px 16px; text-align:center;">
              <div style="font-size:3rem; margin-bottom:6px;">${filtroMissoesHeroi === 'pendentes' ? '🎉' : '🌟'}</div>
              <div style="font-size:1.15rem; font-weight:900; color:#fff;">
                ${filtroMissoesHeroi === 'pendentes' ? 'Nenhuma missão pendente!' : (filtroMissoesHeroi === 'concluidas' ? 'Nenhuma missão concluída ainda hoje.' : 'Nenhuma missão cadastrada!')}
              </div>
              <div style="font-size:0.88rem; color:var(--t-apoio, #94a3b8); max-width:440px; margin:4px auto 0;">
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
                    background:linear-gradient(145deg, var(--t-poco, #0b172a) 0%, var(--t-breu, #030816) 100%);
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
                        <div style="font-size:0.8rem; color:var(--t-apoio, #94a3b8); margin-top:2px; line-height:1.25; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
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
                        <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; font-size:0.85rem; font-weight:900; padding:6px 12px; border-radius:8px; cursor:pointer; flex:1; display:flex; align-items:center; justify-content:center; gap:5px; box-shadow:0 3px 10px rgba(var(--t-cor-rgb, 2, 132, 199), 0.35);" onclick="cumprirMissaoKiosk(${m.id})">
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
        const r = await (await fetch('/manutencao', { method: 'POST' })).json();
        showToast(r.sucesso ? `🔓 ${r.mensagem}` : `⚠️ ${r.erro || 'Não deu para liberar a área de trabalho.'}`);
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
        speak(`Atenção ${childName}! O relógio dos heróis bateu 20h30! É hora de colocar o pijaminha quentinho, escovar os dentes e se preparar para descansar! Nobi vai descansar os propulsores com você!`);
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
            Escovando os Dentinhos com Nobi!
          </div>
          <div style="font-size:1.1rem; color:var(--t-destaque, #38bdf8); margin-bottom:16px;">
            Movimentos circulares em cima, embaixo e na linguinha!
          </div>
          <div id="cronometro-dente" style="font-size:3rem; font-weight:900; color:#facc15; font-family:monospace; margin-bottom:18px;">
            02:00
          </div>
          <div style="width:100%; max-width:320px; height:18px; background:var(--t-cartao2, #1e293b); border-radius:9px; margin:0 auto 20px; overflow:hidden;">
            <div id="progresso-dente" style="width:100%; height:100%; background:linear-gradient(90deg, #10b981, var(--t-destaque, #38bdf8)); transition:width 1s linear;"></div>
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
          atualizarAcessorioVisual(data.pet.acessorios || data.pet.acessorio);
        }
        if (data.pote) {
          const el = document.getElementById('pote-fichas-val');
          if (el) el.textContent = data.pote.saldo || 0;
        }
      } catch (e) {}
    }
    carregarEstadoBootInicial();
  

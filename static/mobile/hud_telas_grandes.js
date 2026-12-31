/*
 * Nobi — atividades antigas, desenhadas para tela grande (antes ficavam no hud_principal.js).
 * Quem carrega é o hud_principal.js: em tela grande logo depois dele; no celular só se uma for pedida.
 * Função daqui chamada por outro arquivo precisa estar na lista NOBI_TELAS_GRANDES (hud_principal.js).
 * Aqui não pode haver código que dependa de ter rodado na abertura da página.
 */

    // Módulo de Monitor de Bateria e Voz/STT extraído para static/mobile/hud_voz_bateria.js

    // =========================================================================
    // ESPELHO MÁGICO DAS EMOÇÕES IA (VLADMANDIC/HUMAN)
    // =========================================================================
    let emoMirrorStream = null;
    let emoMirrorInterval = null;
    let emoUltimaEmocaoDetectada = '';
    let emoCooldownFalaMs = 0;
    
    // 10 OPÇÕES DE CARINHAS EXPRESSIVAS E HEROICAS PARA A CRIANÇA
    const LISTA_DESAFIOS_EMOCOES = [
      { chave: 'happy', nome: 'Alegre / Sorrindo', emoji: '😄', dica: 'Dê um grande sorriso mostrando os dentinhos para Nobi!' },
      { chave: 'surprise', nome: 'Surpreso(a) / Boca Aberta', emoji: '😲', dica: 'Abra bem a boca e arregale os olhinhos de surpresa!' },
      { chave: 'neutral', nome: 'Calmo & Focado', emoji: '😌', dica: 'Fique bem calmo, relaxado e sereno olhando para Nobi!' },
      { chave: 'angry', nome: 'Valente & Corajoso', emoji: '😠', dica: 'Faça uma carinha bem firme e corajosa de superestrela!' },
      { chave: 'wink', nome: 'Piscadela de Estrela', emoji: '😉', dica: 'Pisque um olhinho bem charmoso para a câmera de Nobi!' },
      { chave: 'tongue', nome: 'Careta / Língua de Fora', emoji: '😜', dica: 'Faça uma careta bem divertida mostrando a pontinha da língua!' },
      { chave: 'hero', nome: 'Pose de Super-superestrela', emoji: '🦸‍♂️', dica: 'Olhe com determinação e faça cara de quem vai salvar o dia!' },
      { chave: 'love', nome: 'Carinho & Beijinho', emoji: '😍', dica: 'Mande um beijinho com muito carinho para Nobi!' },
      { chave: 'sleepy', nome: 'Bocejo & Preguicinha', emoji: '🥱', dica: 'Abra um bocejo bem gostoso com a mãozinha na boca!' },
      { chave: 'silly', nome: 'Careta Maluquinha', emoji: '🤪', dica: 'Faça uma careta bem doidinha e divertida para rirmos juntos!' }
    ];
    let emoDesafioAtual = LISTA_DESAFIOS_EMOCOES[0];

    const MAPA_EMOCOES_HUMAN = {
      happy: { pt: 'Muito Feliz & Sorrindo!', emoji: '😄', cor: '#10b981', fala: 'Que sorriso lindo e contagiante, estrela!' },
      surprise: { pt: 'Uau! Que Surpresa!', emoji: '😲', cor: '#fbbf24', fala: 'Olhos bem abertos! Você parece super surpreso!' },
      surprised: { pt: 'Uau! Que Surpresa!', emoji: '😲', cor: '#fbbf24', fala: 'Olhos bem abertos! Você parece super surpreso!' },
      sad: { pt: 'Carinha Triste', emoji: '😢', cor: '#38bdf8', fala: 'Vejo uma carinha triste. Nobi está aqui com você, estrela!' },
      angry: { pt: 'Bravo / Chateado', emoji: '😠', cor: '#ef4444', fala: 'Parece que você está bravinho! Que tal respirar fundo com a flor da calma?' },
      neutral: { pt: 'Calmo & Sereno', emoji: '😌', cor: '#a855f7', fala: 'Você está super calmo e tranquilo!' },
      fear: { pt: 'Assustado / Espantado', emoji: '😨', cor: '#7c3aed', fala: 'Nobi está aqui para te proteger, estrela!' },
      disgust: { pt: 'Carinha de Eca!', emoji: '😝', cor: '#f97316', fala: 'Que careta engraçada você fez!' }
    };

    function renderEmotionsMirrorStage(stage) {
      stage.innerHTML = `
        <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:10px; height:100%; max-height:calc(100vh - 120px); box-sizing:border-box;">
          
          <!-- LADO ESQUERDO: CÂMERA DO ESPELHO MÁGICO -->
          <div style="background:var(--t-breu, #020914); border:2.5px solid var(--t-neon, #00f0ff); border-radius:14px; padding:8px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; box-shadow:0 0 20px rgba(var(--t-neon-rgb, 0,240,255),0.25); position:relative; overflow:hidden;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center; margin-bottom:4px;">
              <span style="font-size:0.82rem; font-weight:900; color:var(--t-destaque, #38bdf8);">📸 CÂMERA AO VIVO</span>
              <button type="button" class="btn" style="background:#ef4444; color:#fff; font-size:0.75rem; font-weight:900; padding:3px 10px; border-radius:6px;" onclick="desligarCameraEspelhoManualmente()">
                🔴 Desligar Câmera
              </button>
            </div>
            
            <div style="position:relative; width:100%; max-width:440px; height:210px; border-radius:10px; overflow:hidden; background:#000;">
              <video id="emo-mirror-video" autoplay playsinline muted style="width:100%; height:100%; object-fit:cover; transform:scaleX(-1);"></video>
              <canvas id="emo-mirror-overlay" style="position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; transform:scaleX(-1);"></canvas>
            </div>
            
            <div id="emo-detected-box" style="margin-top:6px; background:var(--t-poco, #0a192f); border:1.5px solid var(--t-destaque, #38bdf8); border-radius:10px; padding:4px 10px; width:100%; text-align:center;">
              <span id="emo-detected-emoji" style="font-size:1.6rem; margin-right:8px;">🤖</span>
              <span id="emo-detected-text" style="font-size:0.95rem; font-weight:900; color:#ffffff;">Olhe para a câmera de Nobi...</span>
            </div>
          </div>

          <!-- LADO DIREITO: DESAFIO DA MÍMICA & MISSÃO (+2 🪙) -->
          <div style="background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; display:flex; flex-direction:column; justify-content:space-between; overflow-y:auto;">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.82rem; font-weight:900; color:var(--t-destaque, #38bdf8); text-transform:uppercase;">
                  🎭 Desafio da Mímica Facial (+2 🪙)
                </span>
                <span style="font-size:0.75rem; background:var(--t-noite, #031326); color:#facc15; padding:2px 8px; border-radius:6px; font-weight:800;">
                  10 Carinhas
                </span>
              </div>
              <div style="font-size:1.1rem; font-weight:900; color:#facc15; margin:4px 0;" id="emo-desafio-titulo">
                Missão: Faça uma Carinha ${emoDesafioAtual.nome}!
              </div>
              <div style="font-size:2.8rem; text-align:center; margin:4px 0; animation:pulse 1.5s infinite;" id="emo-desafio-emoji">
                ${emoDesafioAtual.emoji}
              </div>
              <div style="font-size:0.85rem; color:#cbd5e1; line-height:1.3; background:var(--t-noite, #041426); padding:6px 10px; border-radius:8px; border:1px solid var(--t-linha, #1e3a63);" id="emo-desafio-dica">
                ${emoDesafioAtual.dica}
              </div>

              <!-- BARRA DE SELEÇÃO RÁPIDA DAS 10 CARINHAS -->
              <div style="margin-top:6px;">
                <div style="font-size:0.75rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-bottom:3px;">👉 Toque para escolher qualquer carinha:</div>
                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                  ${LISTA_DESAFIOS_EMOCOES.map(op => `
                    <button type="button" class="btn" style="background:${op.chave === emoDesafioAtual.chave ? 'var(--t-cor, #0284c7)' : 'var(--t-cartao2, #1e293b)'}; border:1.5px solid ${op.chave === emoDesafioAtual.chave ? 'var(--t-neon, #00f0ff)' : 'var(--t-toque, #334155)'}; font-size:1.15rem; padding:2px 7px; border-radius:6px; cursor:pointer;" onclick="selecionarDesafioEmocaoDireto('${op.chave}')" title="${op.nome}">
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
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7) 0%, var(--t-cor2, #0369a1) 100%); color:#fff; font-size:0.85rem; font-weight:900; padding:6px;" onclick="sortearNovoDesafioEmocao()">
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

        speak('Espelho Mágico ativado! Dê um belo sorriso para a câmera de Nobi!');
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
          <div style="background:var(--t-poco, #0b192e); border:3px solid var(--t-destaque, #38bdf8); border-radius:20px; padding:12px; display:flex; flex-direction:column; align-items:center; flex:1; gap:10px;">
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="font-size:1.15rem; font-weight:900; color:#fde047;" id="trace-title-msg">
                ✍️ Passe o mouse ou o dedinho por cima da letrinha para acender o neon!
              </div>
              <div style="display:flex; gap:6px; overflow-x:auto; max-width:640px; padding-bottom:4px; scrollbar-width:thin;" id="trace-char-buttons"></div>
            </div>

            <div style="position:relative; width:100%; max-width:520px; height:260px; background:var(--t-breu, #040a17); border:3px dashed var(--t-destaque, #38bdf8); border-radius:18px; display:flex; align-items:center; justify-content:center; overflow:hidden; touch-action:none; box-shadow:inset 0 0 30px rgba(var(--t-neon-rgb, 0,240,255),0.15);">
              <canvas id="trace-canvas" width="520" height="260" style="width:100%; height:100%; cursor:crosshair; touch-action:none;"></canvas>
              <div id="trace-star-guide" style="position:absolute; pointer-events:none; transition:all 0.3s ease;"></div>
            </div>

            <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; justify-content:center;">
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:8px 18px; font-size:1rem;" id="btn-clear-trace">🧹 Limpar Traço</button>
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
          b.style.cssText = `background:var(--t-cartao2, #1e293b); border:2px solid ${item.col}; padding:5px 12px; font-size:1.1rem; font-weight:900; color:#fff; min-width:38px;`;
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
              <span style="background:rgba(var(--t-poco-rgb, 15,23,42),0.92); border:1.5px solid #22c55e; border-radius:10px; padding:3px 10px; font-size:0.8rem; color:#4ade80; font-weight:900; white-space:nowrap; margin-top:2px; box-shadow:0 4px 12px rgba(0,0,0,0.5);">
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
            activeBtn.style.boxShadow = '0 0 15px var(--t-neon, #00f0ff)';
            activeBtn.style.transform = 'scale(1.15)';
          }
          const item = TRACE_CHARS.find(x => x.c === char) || { name: char };
          const title = document.getElementById('trace-title-msg');
          if (title) title.innerHTML = `✍️ Traçando: <span style="color:var(--t-neon, #00f0ff); font-size:1.3rem;">${item.name}</span> — Siga o ponto verde!`;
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
          <div id="letter-showcase" style="background:var(--t-poco, #0f172a); border:3px solid var(--t-destaque, #38bdf8); border-radius:20px; padding:16px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-around; flex-wrap:wrap; gap:16px;">
            <div style="font-size:7rem; font-weight:900; color:#ef4444; text-shadow:0 0 30px rgba(239,68,68,0.7);" id="showcase-letter">A</div>
            <div style="text-align:center;">
              <div style="font-size:5rem;" id="showcase-icon">🐝</div>
              <div style="font-size:2.2rem; font-weight:900; color:#facc15;" id="showcase-word">Abelha</div>
              <div style="font-size:1.3rem; font-weight:700; color:var(--t-apoio, #94a3b8);" id="showcase-sound">Som: /ááá/</div>
            </div>
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); font-size:1.2rem; padding:14px 22px;" id="btn-repeat-letter">🔊 Ouvir Som da Letra</button>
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
          btn.style.background = 'var(--t-poco, #0b1528)';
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
          <div style="background:var(--t-poco, #0f172a); border:3px solid #10b981; border-radius:20px; padding:20px; display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; gap:16px;">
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
          btn.style.cssText = 'background:var(--t-cartao2, #1e293b); border:3px solid var(--t-destaque, #38bdf8); font-size:2.4rem; padding:12px 28px; font-weight:900;';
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

            document.getElementById('word-instruction').innerHTML = `🏆 PARABÉNS! Você escreveu <span style="color:var(--t-destaque, #38bdf8);">${item.word}</span>!`;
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
          <div style="background:var(--t-poco, #0f172a); border:3px solid #8b5cf6; border-radius:20px; padding:20px; display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; gap:16px;">
            <div style="font-size:1.8rem; font-weight:900; color:#facc15; text-align:center;">
              Qual desenho começa com a letrinha <span style="font-size:3.5rem; color:var(--t-destaque, #38bdf8);">${q.letter}</span>?
            </div>
            <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:18px; width:100%; max-width:680px; margin-top:14px;" id="quiz-options"></div>
          </div>
        `;

        const opts = document.getElementById('quiz-options');
        q.choices.forEach(c => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'big-btn';
          b.style.cssText = 'background:var(--t-cartao2, #1e293b); border:3px solid var(--t-borda, #475569); padding:20px; display:flex; flex-direction:column; align-items:center; gap:8px; border-radius:18px;';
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
      speak('Hora de treinar o mouse! Mova o cursor, clique e arraste com Nobi!');
      body.innerHTML = `
        <div id="tech-stage" style="flex:1; display:flex; flex-direction:column;"></div>
      `;
      renderMouseStage();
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

    // Só passa a página depois de ouvir (Painel > Leitura). Páginas já ouvidas deste livro:
    let leituraHud = { bookIdx: -1, ouvidas: new Set(), timers: [] };

    function limparTimersLeituraHud() {
      if (leituraHud && Array.isArray(leituraHud.timers)) {
        leituraHud.timers.forEach(id => { try { clearTimeout(id); } catch (e) {} });
        leituraHud.timers = [];
      }
    }

    function reiniciarSessaoLeituraHud(bookIdx) {
      limparTimersLeituraHud();
      const book = (appState.books && appState.books[bookIdx]) ? appState.books[bookIdx] : null;
      leituraHud = { bookIdx, ouvidas: new Set(), timers: [] };
      if (book) {
        fetch('/api/book-started', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ book_id: book.id || 'livro_geral', paginas: (book.pages || []).length })
        }).catch(() => {});
      }
      return book;
    }

    function abrirLeitorDeLivro(bookIdx, pageIdx = 0) {
      const book = reiniciarSessaoLeituraHud(bookIdx);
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
          <div style="background:var(--t-poco, #09192f); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:8px 12px; display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
              <div style="font-size:1.05rem; font-weight:900; color:#ffffff; display:flex; align-items:center; gap:6px;">
                <span>📖 Histórias de Virtudes da criança</span>
                <span style="font-size:0.8rem; background:var(--t-cartao2, #1e293b); color:var(--t-claro, #7dd3fc); padding:2px 8px; border-radius:999px;">Lidos hoje: ${appState.books_read_today}</span>
              </div>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); border:1.5px solid #c084fc; font-size:0.88rem; padding:6px 14px; display:flex; align-items:center; gap:6px;" onclick="abrirGeradorHistoriaModal()">
                <span>✨ Criar Nova História com Nobi</span>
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
          <div style="display:flex; align-items:center; justify-content:space-between; background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:6px 14px;" id="shelf-pagination-footer">
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569); padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaLivros(-1)">
              ◀ Livros Anteriores
            </button>
            <span id="shelf-page-info" style="font-size:0.92rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
              Página 1 de 1
            </span>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaLivros(1)">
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
          <div style="grid-column:1/-1; grid-row:1/-1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; color:var(--t-apoio, #94a3b8); text-align:center;">
            <div style="font-size:2.8rem; margin-bottom:6px;">📖✨</div>
            <div style="font-size:1.15rem; font-weight:800; color:#facc15;">Nenhum livro encontrado nesta virtude ainda!</div>
            <div style="font-size:0.9rem; margin-top:4px;">Toque no botão roxo acima para Nobi criar uma história inédita!</div>
          </div>
        `;
        return;
      }

      const inicio = (paginaLivrosAtual - 1) * LIVROS_POR_PAGINA;
      const livrosPagina = filtered.slice(inicio, inicio + LIVROS_POR_PAGINA);

      livrosPagina.forEach((b) => {
        const globalIdx = appState.books.indexOf(b);
        const card = document.createElement('div');
        card.style.cssText = `background:linear-gradient(145deg, var(--t-cartao, #0d1e38) 0%, var(--t-noite, #061122) 100%); border:2px solid ${b.theme_color || 'var(--t-destaque, #38bdf8)'}; border-radius:14px; padding:10px 12px; display:flex; flex-direction:column; justify-content:space-between; gap:6px; cursor:pointer; box-shadow:0 4px 16px rgba(0,0,0,0.4); transition:all 0.15s ease; box-sizing:border-box;`;
        card.innerHTML = `
          <div style="display:flex; gap:10px; align-items:flex-start;">
            <span style="font-size:2.4rem; filter:drop-shadow(0 3px 6px rgba(0,0,0,0.5));">${b.cover_emoji || '📘'}</span>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; margin-bottom:2px;">
                <span style="background:rgba(var(--t-poco-rgb, 15,23,42),0.9); border:1px solid ${b.theme_color || 'var(--t-destaque, #38bdf8)'}; border-radius:999px; padding:2px 8px; font-size:0.7rem; font-weight:800; color:var(--t-clarinho, #bae6fd);">
                  ${b.category || 'Virtude'}
                </span>
                <span style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">${b.pages.length} págs</span>
              </div>
              <h3 style="font-size:1.02rem; font-weight:900; color:#ffffff; line-height:1.25; margin:0; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
                ${escHud(b.title)}
              </h3>
            </div>
          </div>
          ${b.moral ? `<div style="font-size:0.8rem; color:var(--t-claro, #93c5fd); font-style:italic; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; background:rgba(var(--t-poco-rgb, 15,23,42),0.5); padding:3px 6px; border-radius:6px;">"${b.moral}"</div>` : ''}
          <div style="display:flex; justify-content:flex-end;">
            <button type="button" class="big-btn" style="background:${b.theme_color || 'var(--t-cor, #0284c7)'}; color:#ffffff; font-size:0.85rem; padding:5px 14px; font-weight:900; border-radius:8px; width:100%; text-align:center;">
              ▶ Ler História Agora
            </button>
          </div>
        `;
        card.onclick = () => abrirLeitorDeLivro(globalIdx, 0);
        grid.appendChild(card);
      });
    }

    function abrirGeradorHistoriaModal() {
      pushModalScreen('✨ GERADOR DE HISTÓRIAS COM Nobi', (body) => {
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
            <div style="background:var(--t-poco, #09192f); border:2px solid #7c3aed; border-radius:18px; padding:16px; text-align:center;">
              <div style="font-size:2.8rem; margin-bottom:4px;">✨📖</div>
              <div style="font-size:1.4rem; font-weight:900; color:#c084fc;">Gerador de Histórias com o Robô Nobi</div>
              <div style="font-size:1.02rem; color:#e0e7ff; margin-top:4px;">
                Qual virtude você quer aprender na nova história para <strong>${childName}</strong>?
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr; gap:10px;" id="virtudes-list">
              ${virtudes.map(v => `
                <button type="button" class="big-btn" style="background:var(--t-cartao, #0f1f38); border:2px solid var(--t-destaque, #3b82f6); border-radius:14px; padding:14px 18px; text-align:left; display:flex; justify-content:space-between; align-items:center; transition:all 0.2s;" onclick="executarGeracaoHistoria('${v.id}')">
                  <div>
                    <div style="font-size:1.2rem; font-weight:900; color:#facc15;">${v.nome}</div>
                    <div style="font-size:0.9rem; color:var(--t-apoio, #94a3b8); margin-top:2px;">${v.desc}</div>
                  </div>
                  <span style="font-size:1.6rem; color:var(--t-destaque, #38bdf8);">➔</span>
                </button>
              `).join('')}
            </div>

            <button type="button" class="big-btn" style="background:var(--t-toque, #334155); padding:10px 18px;" onclick="voltarTelaModal()">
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
          <div style="font-size:1.45rem; font-weight:900; color:var(--t-destaque, #38bdf8);">Nobi está escrevendo e ilustrando uma história mágica inédita para ${childName}...</div>
          <div style="font-size:1.05rem; color:var(--t-apoio, #94a3b8);">Criando lição de vida, palavras mágicas e desafios ilustrados!</div>
        </div>
      `;

      speak(`Nobi está escrevendo e ilustrando uma história mágica inédita sobre esse tema para você, ${childName}! Aguarde um segundinho!`);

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

    function openBookPage(body, bookIdx, pageIdx) {
      const book = appState.books[bookIdx];
      const page = book.pages[pageIdx];
      limparTimersLeituraHud();
      if (leituraHud.bookIdx !== bookIdx) reiniciarSessaoLeituraHud(bookIdx);
      const exigeOuvir = !(appState.config && appState.config.leitura_exigir_ouvir === false);
      const palavras = String(page.text || '').trim().split(/\s+/).filter(Boolean).length;
      const minimoMs = Math.max(3000, Math.min(20000, palavras * 420));
      const inicioPagina = Date.now();
      const sessaoLeitura = leituraHud;
      const liberarPagina = () => {
        if (leituraHud !== sessaoLeitura) return;
        sessaoLeitura.ouvidas.add(pageIdx);
        const b = document.getElementById('btn-next') || document.getElementById('btn-finish');
        if (b && b.dataset.pagina === String(pageIdx)) { b.style.opacity = '1'; b.style.filter = 'none'; }
      };
      const travada = () => exigeOuvir && !leituraHud.ouvidas.has(pageIdx);
      playTone(587, 100);
      speak(page.text, {
        onEnd: () => {
          const tid = setTimeout(liberarPagina, Math.max(0, Math.min(3000, minimoMs / 2) - (Date.now() - inicioPagina)));
          if (leituraHud === sessaoLeitura) sessaoLeitura.timers.push(tid);
        }
      });
      sessaoLeitura.timers.push(setTimeout(liberarPagina, minimoMs + 2500));

      body.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <button type="button" class="big-btn" style="background:var(--t-toque, #334155); padding:8px 16px; font-size:0.95rem;" id="btn-shelf">📚 Outras Histórias</button>
          <span style="color:var(--t-destaque, #38bdf8); font-weight:900; font-size:1.2rem;">${escHud(book.title)} — Página ${pageIdx + 1} de ${book.pages.length}</span>
        </div>
        <div style="flex:1; background:var(--t-poco, #0b192c); border:3px solid ${book.theme_color}; border-radius:18px; display:grid; grid-template-columns:340px 1fr; gap:24px; padding:20px; align-items:center;">
          <div style="background:var(--t-noite, #081221); border-radius:16px; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:18px; gap:14px; text-align:center;">
            <div id="interactive-scene" style="font-size:5.5rem; cursor:pointer; filter:drop-shadow(0 0 16px ${book.theme_color}); transition:transform 0.15s;" title="Toque no desenho para fuçar!">
              ${SCENE_ICONS[page.scene] || page.emoji || book.cover_emoji || '🌟'}
            </div>
            <div style="color:var(--t-destaque, #38bdf8); font-weight:800; font-size:0.95rem;">
              👉 ${escHud(page.tap_hint || 'Toque no desenho para fuçar!')}
            </div>
            <button type="button" class="big-btn" style="background:#facc15; color:var(--t-poco, #0f172a); font-size:1.6rem; padding:10px 22px;" id="btn-spell">
              🔤 ${escHud(page.word)}
            </button>
          </div>
          <div style="display:flex; flex-direction:column; gap:16px;">
            <div id="book-page-text-content" style="font-size:1.85rem; font-weight:800; line-height:1.55; color:#ffffff;">
              ${escHud(page.text)}
            </div>
            ${page.decision ? `
              <div id="decision-box" style="background:var(--t-noite, #071120); border:2px dashed #facc15; border-radius:16px; padding:16px; display:flex; flex-direction:column; gap:12px;">
                <div style="font-size:1.25rem; font-weight:900; color:#facc15;">🤔 ${page.decision.question}</div>
                <div style="display:flex; gap:14px; flex-wrap:wrap;">
                  ${page.decision.options.map((opt, i) => `
                    <button type="button" class="big-btn btn-decision-opt" data-opt-idx="${i}" style="flex:1; background:var(--t-cartao2, #1e293b); border:3px solid var(--t-destaque, #38bdf8); font-size:1.25rem; padding:12px; display:flex; align-items:center; justify-content:center; gap:10px;">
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
            ${pageIdx > 0 ? '<button type="button" class="big-btn" style="background:var(--t-borda, #475569); margin-right:10px;" id="btn-prev">⬅ Anterior</button>' : ''}
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7);" id="btn-repeat">🔊 Ouvir História</button>
          </div>
          <div>
            ${pageIdx < book.pages.length - 1
              ? '<button type="button" class="big-btn" style="background:#10b981; font-size:1.2rem; padding:14px 26px;" id="btn-next">Próxima Página ➡</button>'
              : '<button type="button" class="big-btn" style="background:linear-gradient(135deg, #f59e0b, #d97706); border:3px solid #fef08a; color:var(--t-poco, #0f172a); font-size:1.3rem; font-weight:900; padding:14px 28px; border-radius:18px; box-shadow:0 0 22px rgba(245,158,11,0.55); animation:pulse 1.4s infinite; cursor:pointer;" id="btn-finish">🌟 CONCLUIR HISTÓRIA! (+2 ⭐)</button>'}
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

      const avisoTravado = (b) => {
        playTone(220, 120); // sem falar: não corta a história
        if (b && typeof b.animate === 'function') {
          try {
            b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 350 });
          } catch (e) {}
        }
        const t = document.getElementById('subtitle-bar');
        if (t) t.textContent = '👂 Escute a página até o fim';
      };
      const btnAvancar = document.getElementById('btn-next') || document.getElementById('btn-finish');
      if (btnAvancar) {
        btnAvancar.dataset.pagina = String(pageIdx);
        if (travada()) { btnAvancar.style.opacity = '0.45'; btnAvancar.style.filter = 'grayscale(1)'; }
      }
      if (pageIdx > 0) document.getElementById('btn-prev').onclick = () => openBookPage(body, bookIdx, pageIdx - 1);
      if (pageIdx < book.pages.length - 1) {
        document.getElementById('btn-next').onclick = (e) => {
          if (travada()) { avisoTravado(e.currentTarget); return; }
          openBookPage(body, bookIdx, pageIdx + 1);
        };
      } else {
        const btnFinish = document.getElementById('btn-finish');
        if (btnFinish) {
          btnFinish.onclick = (e) => {
            if (travada()) { avisoTravado(e.currentTarget); return; }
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
              Você leu toda a história de <span style="color:var(--t-destaque, #38bdf8);">${escHud(book.title)}</span>!
            </div>
          </div>

          <!-- MEDALHA DE DUAS ESTRELAS DE LEITOR -->
          <div style="display:flex; gap:14px; align-items:center; justify-content:center; background:linear-gradient(135deg, rgba(234,179,8,0.22), rgba(var(--t-poco-rgb, 15,23,42),0.8)); border:2px solid #eab308; border-radius:24px; padding:10px 24px; box-shadow:0 4px 20px rgba(234,179,8,0.3);">
            <span style="font-size:2.8rem; animation:pulse 1s infinite;">⭐</span>
            <div style="text-align:left;">
              <div style="font-size:1.15rem; font-weight:900; color:#fef08a;">+2 ESTRELAS DE SUPER LEITOR!</div>
              <div style="font-size:0.88rem; color:var(--t-clarinho, #bae6fd);">Total de histórias lidas hoje: <b style="color:#fff;">${appState.books_read_today}</b></div>
            </div>
            <span style="font-size:2.8rem; animation:pulse 1s infinite;">⭐</span>
          </div>

          <!-- MORAL DA HISTÓRIA NARRADA -->
          ${book.moral ? `
            <div style="background:var(--t-poco, #09192f); border:2px solid var(--t-destaque, #38bdf8); border-radius:18px; padding:12px 20px; max-width:640px; box-shadow:0 4px 16px rgba(var(--t-brilho, 56,189,248),0.2);">
              <div style="font-size:0.85rem; font-weight:900; color:var(--t-destaque, #38bdf8); letter-spacing:0.5px; margin-bottom:4px;">💡 LIÇÃO DE HOJE DO Nobi:</div>
              <div style="font-size:1.12rem; font-weight:800; color:#ffffff; line-height:1.4;">
                ${escHud(book.moral)}
              </div>
            </div>
          ` : ''}

          <!-- BOTÕES GIGANTES TÁTEIS ADAPTADOS PARA UMA CRIANÇA DE 4 ANOS -->
          <div style="display:flex; gap:12px; flex-wrap:wrap; justify-content:center; margin-top:4px;">
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:3px solid var(--t-destaque, #38bdf8); color:#fff; font-size:1.18rem; font-weight:900; padding:12px 24px; border-radius:16px; display:flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(var(--t-cor-rgb, 2,132,199),0.4);" onclick="voltarTelaModal()">
              <span style="font-size:1.6rem;">📚</span> Outras Histórias
            </button>
            <button type="button" class="big-btn" style="background:#15803d; border:3px solid #86efac; color:#fff; font-size:1.18rem; font-weight:900; padding:12px 24px; border-radius:16px; display:flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(21,128,61,0.4);" onclick="reiniciarSessaoLeituraHud(${bookIdx}); openBookPage(document.getElementById('modal-body'), ${bookIdx}, 0)">
              <span style="font-size:1.6rem;">🔄</span> Ouvir de Novo
            </button>
            <button type="button" class="big-btn" style="background:#d97706; border:3px solid #fde047; color:#fff; font-size:1.18rem; font-weight:900; padding:12px 24px; border-radius:16px; display:flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(217,119,6,0.4);" onclick="closeModal()">
              <span style="font-size:1.6rem;">🏠</span> Voltar pro Nobi
            </button>
          </div>
        </div>
      `;

      // 4. Voz amigável de Nobi falando com entusiasmo para a criança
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
    // =========================================================================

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
          <div style="background:var(--t-poco, #09192f); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px; display:flex; flex-direction:column; justify-content:space-between; gap:6px;">
            <div style="display:flex; flex-direction:column; gap:6px;">
              <div style="font-size:0.92rem; font-weight:900; color:var(--t-destaque, #38bdf8); text-transform:uppercase; text-align:center; padding-bottom:4px; border-bottom:1px solid var(--t-linha, #1e3a63);">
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
            <div style="background:var(--t-breu, #030b18); border:1px solid var(--t-cartao2, #1e293b); border-radius:10px; padding:6px 8px; text-align:center;">
              <div style="font-size:1.4rem;">🤖</div>
              <div style="font-size:0.75rem; color:var(--t-claro, #7dd3fc); font-weight:800; margin-top:2px;">Toque na canção ou nos dedinhos!</div>
            </div>
          </div>

          <!-- ÁREA PRINCIPAL DA ATIVIDADE -->
          <div style="display:flex; flex-direction:column; justify-content:space-between; gap:6px; min-width:0;">

            <!-- WRAPPER DO MODO LIVRE, QUIZ & CANÇÃO -->
            <div id="fc-free-wrapper" style="display:flex; flex-direction:column; gap:6px; flex:1; justify-content:space-between;">
              <!-- PAINEL CENTRAL DE DESTAQUE DO NÚMERO -->
              <div style="background:var(--t-poco, #0b192e); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:6px 12px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div id="fc-big-num" style="font-size:2.8rem; font-weight:900; color:#facc15; text-shadow:0 0 15px rgba(250, 204, 21, 0.6); line-height:1; min-width:50px; text-align:center;">0</div>
                  <div>
                    <div id="fc-word-title" style="font-size:1.25rem; font-weight:900; color:#ffffff; letter-spacing:1px;">ZERO</div>
                    <div id="fc-concrete-items" style="font-size:0.92rem; color:var(--t-destaque, #38bdf8); font-weight:700; margin-top:2px;">Mãozinhas fechadas! Nenhum dedinho levantado.</div>
                  </div>
                </div>
                <button type="button" class="big-btn" style="background:#059669; font-size:0.85rem; padding:6px 12px;" onclick="speakCurrentNumberHint()">🔊 Ouvir Nobi</button>
              </div>

              <!-- PRATELEIRA VISUAL CONCRETA: FRUTINHAS GIGANTES -->
              <div id="fc-concrete-shelf" style="display:flex; align-items:center; justify-content:center; gap:6px; flex-wrap:wrap; min-height:36px; padding:4px 10px; background:var(--t-breu, #040e1e); border:1.5px dashed var(--t-destaque, #38bdf8); border-radius:12px;">
                <span style="color:var(--t-apoio, #94a3b8); font-size:0.92rem; font-weight:700;">Toque em um número para ver as frutinhas!</span>
              </div>

              <!-- CONTAINER DO DIAGRAMA DAS MÃOS CARTOON NITIDAS -->
              <div style="background:var(--t-noite, #061224); border:2px solid var(--t-cartao2, #1e293b); border-radius:14px; padding:6px 10px; display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; position:relative;" id="fc-hands-container">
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
            <div id="fc-cam-box" style="display:none; grid-template-columns: 1.4fr 1fr; gap:12px; align-items:stretch; background:var(--t-breu, #020617); border:2.5px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:10px 14px; box-shadow:0 0 25px rgba(var(--t-brilho, 56,189,248),0.3); flex:1; overflow:hidden;">
              
              <!-- COLUNA ESQUERDA: CÂMERA GIGANTE E NÍTIDA PARA A CRIANÇA SE VER BEM -->
              <div style="display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:6px; width:100%;">
                <div style="font-size:0.92rem; font-weight:800; color:var(--t-destaque, #38bdf8); display:flex; align-items:center; justify-content:space-between; width:100%; gap:6px;">
                  <span>📸 Câmera Espelho IA</span>
                  <select id="fc-engine-selector" style="background:var(--t-cor, #0284c7); color:#fff; font-size:0.75rem; padding:3px 8px; border-radius:8px; font-weight:900; border:1px solid var(--t-destaque, #38bdf8); cursor:pointer;" onchange="trocarMotorCameraManualmente(this.value)">
                    <option value="mediapipe" selected>🌟 Google MediaPipe (Oficial & Padrão)</option>
                    <option value="human">🤖 Human IA Local</option>
                    <option value="canvas">⚡ Motor Geométrico</option>
                  </select>
                </div>

                <!-- FEED DE VÍDEO EXPANDIDO E ESPELHADO -->
                <div id="fc-video-wrapper" style="position:relative; width:100%; max-width:440px; height:260px; max-height:280px; border-radius:14px; overflow:hidden; border:2.5px solid var(--t-neon, #00f0ff); background:#000; display:flex; align-items:center; justify-content:center; box-shadow:0 0 20px rgba(var(--t-neon-rgb, 0,240,255),0.3);">
                  <video id="fc-video-feed" autoplay playsinline muted style="width:100%; height:100%; object-fit:cover; transform:scaleX(-1); background:#000;"></video>
                  <canvas id="fc-canvas-overlay" width="320" height="240" style="position:absolute; top:0; right:0; bottom:0; left:0; width:100%; height:100%; pointer-events:none; transform:scaleX(-1);"></canvas>
                  <div id="fc-cam-badge" style="position:absolute; bottom:6px; left:6px; right:6px; background:rgba(var(--t-poco-rgb, 15,23,42),0.92); color:#facc15; padding:5px 10px; border-radius:10px; font-weight:900; font-size:0.82rem; border:1.5px solid #eab308; display:flex; justify-content:space-between; align-items:center; backdrop-filter:blur(6px);">
                    <span id="fc-cam-badge-text">🖐️ Levante os dedinhos na câmera!</span>
                    <span id="fc-cam-stability-bar" style="font-size:0.72rem; color:var(--t-destaque, #38bdf8); font-weight:700;"></span>
                  </div>
                </div>

                <button type="button" class="big-btn" style="background:#ef4444; font-size:0.85rem; font-weight:900; padding:6px 14px; width:100%; max-width:440px; border-radius:10px;" onclick="switchFingerCountingMode('free')">
                  ❌ Desligar Câmera
                </button>
              </div>

              <!-- COLUNA DIREITA: NÚMERO DETECTADO GIGANTE E RETORNO EDUCATIVO -->
              <div style="display:flex; flex-direction:column; justify-content:space-between; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 14px; gap:8px;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div id="fc-cam-big-num" style="font-size:3.8rem; font-weight:900; color:#facc15; text-shadow:0 0 20px rgba(250, 204, 21, 0.7); line-height:1; min-width:60px; text-align:center;">0</div>
                  <div>
                    <div id="fc-cam-word-title" style="font-size:1.4rem; font-weight:900; color:#ffffff; letter-spacing:1px;">ZERO</div>
                    <div id="fc-cam-concrete-items" style="font-size:0.88rem; color:var(--t-destaque, #38bdf8); font-weight:700; margin-top:2px;">Mãozinhas fechadas! Levante os dedinhos na frente da câmera!</div>
                  </div>
                </div>

                <div id="fc-cam-concrete-shelf" style="display:flex; align-items:center; justify-content:center; gap:6px; flex-wrap:wrap; min-height:44px; padding:6px 10px; background:var(--t-breu, #040e1e); border:2px dashed var(--t-destaque, #38bdf8); border-radius:12px;">
                  <span style="color:var(--t-apoio, #94a3b8); font-size:0.85rem; font-weight:700;">Mostre 1, 2, 3, 4 ou 5 dedinhos!</span>
                </div>

                <div style="background:var(--t-noite, #071224); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 10px; text-align:center;">
                  <span style="font-size:0.82rem; color:#fef08a; font-weight:800;">✨ Segure a mãozinha firme para Nobi contar!</span>
                </div>

                <button type="button" class="big-btn" style="background:#059669; font-size:0.88rem; font-weight:900; padding:6px 12px; border-radius:10px;" onclick="speakCurrentNumberHint()">
                  🔊 Ouvir Dica de Nobi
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
          target.innerHTML = `<span style="color:var(--t-apoio, #94a3b8); font-size:${isCam ? '0.85rem' : '1.05rem'}; font-weight:700;">✊ Mãozinhas fechadas!</span>`;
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
    const COOLDOWN_FALA_CAM_MS = 1500;        // Mínimo de 1.5s entre falas de Nobi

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

      speak('Mostre sua mãozinha para a câmera de Nobi! Segure os dedinhos firmes!');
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
        speak(`Que coraçãozinho lindo! Nobi tem muito carinho por você, ${nomeDaCrianca()}!`);
      } else if (tipo === 'joinha') {
        speak(`Joinha, ${nomeDaCrianca()}! Tudo nota dez!`);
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
          badgeText.textContent = moda > 0 ? `🖐️ Nobi vê: ${moda} Dedinho(s)` : '🖐️ Mãozinha fechada...';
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
      if (feedback) feedback.textContent = `Quantos dedinhos Nobi está mostrando, ${appState.config.child_name}?`;

      speak(`Quantos dedinhos Nobi está levantando nas mãos, ${appState.config.child_name}? Conte com sua mãozinha e toque no número certo!`);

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
        b.style.cssText = 'background:var(--t-cor, #2563eb); font-size:1.8rem; font-weight:900; padding:12px 28px; min-width:80px;';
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
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px; flex-wrap:wrap; background:var(--t-noite, #071224); border:1.5px solid var(--t-linha, #1e3a63); border-radius:12px; padding:6px 10px;">
          <!-- SELETOR DE IDIOMA -->
          <div style="display:flex; gap:4px; align-items:center;">
            <span style="font-size:0.75rem; font-weight:900; color:var(--t-apoio, #94a3b8); margin-right:2px;">IDIOMA:</span>
            <button type="button" class="big-btn" id="btn-lang-en" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${idiomaAtivo === 'en' ? 'var(--t-cor, #0284c7)' : 'var(--t-poco, #0f172a)'}; border:1.5px solid ${idiomaAtivo === 'en' ? 'var(--t-destaque, #38bdf8)' : 'var(--t-toque, #334155)'};" onclick="trocarIdiomaEstudo('en')">
              🇺🇸 EN (Inglês)
            </button>
            <button type="button" class="big-btn" id="btn-lang-es" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${idiomaAtivo === 'es' ? 'var(--t-cor, #0284c7)' : 'var(--t-poco, #0f172a)'}; border:1.5px solid ${idiomaAtivo === 'es' ? 'var(--t-destaque, #38bdf8)' : 'var(--t-toque, #334155)'};" onclick="trocarIdiomaEstudo('es')">
              🇪🇸 ES (Espanhol)
            </button>
          </div>

          <!-- SELETOR DE MODO -->
          <div style="display:flex; gap:4px; align-items:center;">
            <button type="button" class="big-btn" id="btn-modo-cards" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${modoIdiomaAtivo === 'cards' ? '#10b981' : 'var(--t-poco, #0f172a)'}; border:1.5px solid ${modoIdiomaAtivo === 'cards' ? '#34d399' : 'var(--t-toque, #334155)'};" onclick="trocarModoIdioma('cards')">
              🃏 Cards
            </button>
            <button type="button" class="big-btn" id="btn-modo-quiz" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${modoIdiomaAtivo === 'quiz' ? '#f59e0b' : 'var(--t-poco, #0f172a)'}; border:1.5px solid ${modoIdiomaAtivo === 'quiz' ? '#fbbf24' : 'var(--t-toque, #334155)'};" onclick="trocarModoIdioma('quiz')">
              🎯 Quiz (+5 🪙)
            </button>
            <button type="button" class="big-btn" id="btn-modo-paises" style="padding:5px 12px; font-size:0.85rem; font-weight:900; border-radius:8px; background:${modoIdiomaAtivo === 'paises' ? '#8b5cf6' : 'var(--t-poco, #0f172a)'}; border:1.5px solid ${modoIdiomaAtivo === 'paises' ? '#a78bfa' : 'var(--t-toque, #334155)'};" onclick="trocarModoIdioma('paises')">
              🌍 Países
            </button>
          </div>
        </div>

        <!-- PÍLULAS DE CATEGORIAS (LINHA ÚNICA COMPACTA COM ROLAGEM SUAVE) -->
        <div style="display:flex; gap:5px; overflow-x:auto; padding-bottom:6px; margin-bottom:8px; scrollbar-width:none;" id="lang-cat-pills">
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'animais' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'animais' ? 'background:var(--t-cor, #0284c7); color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('animais')">🐶 Animais</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'cores' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'cores' ? 'background:var(--t-cor, #0284c7); color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('cores')">🎨 Cores</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'numeros' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'numeros' ? 'background:var(--t-cor, #0284c7); color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('numeros')">🖐️ Números</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'comidas' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'comidas' ? 'background:var(--t-cor, #0284c7); color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('comidas')">🍎 Comidas</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'saudacoes' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'saudacoes' ? 'background:var(--t-cor, #0284c7); color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('saudacoes')">👋 Saudações</button>
          <button type="button" class="quick-pill ${categoriaIdiomaAtiva === 'familia' ? 'active' : ''}" style="padding:4px 10px; font-size:0.8rem; font-weight:800; border-radius:999px; ${categoriaIdiomaAtiva === 'familia' ? 'background:var(--t-cor, #0284c7); color:#fff;' : ''}" onclick="filtrarCategoriaIdioma('familia')">👨‍👩‍👧 Família</button>
        </div>

        <!-- ÁREA DE CONTEÚDO PRINCIPAL (CARDS OU QUIZ) -->
        <div id="lang-stage" style="flex:1; display:flex; flex-direction:column; overflow-y:auto;">
          <div style="text-align:center; color:var(--t-apagado, #64748b); padding:20px;">Carregando vocabulário mágico...</div>
        </div>
      `;

      renderizarEstagioIdioma();
    }

    function trocarIdiomaEstudo(novoIdioma) {
      idiomaAtivo = novoIdioma;
      const btnEn = document.getElementById('btn-lang-en');
      const btnEs = document.getElementById('btn-lang-es');
      if (btnEn) {
        btnEn.style.background = idiomaAtivo === 'en' ? 'var(--t-cor, #0284c7)' : 'var(--t-cartao2, #1e293b)';
        btnEn.style.borderColor = idiomaAtivo === 'en' ? 'var(--t-destaque, #38bdf8)' : 'var(--t-linha, #334155)';
      }
      if (btnEs) {
        btnEs.style.background = idiomaAtivo === 'es' ? 'var(--t-cor, #0284c7)' : 'var(--t-cartao2, #1e293b)';
        btnEs.style.borderColor = idiomaAtivo === 'es' ? 'var(--t-destaque, #38bdf8)' : 'var(--t-linha, #334155)';
      }
      renderizarEstagioIdioma();
    }

    function trocarModoIdioma(novoModo) {
      modoIdiomaAtivo = novoModo;
      const btnCards = document.getElementById('btn-modo-cards');
      const btnQuiz = document.getElementById('btn-modo-quiz');
      const btnPaises = document.getElementById('btn-modo-paises');
      if (btnCards) {
        btnCards.style.background = modoIdiomaAtivo === 'cards' ? '#10b981' : 'var(--t-cartao2, #1e293b)';
        btnCards.style.borderColor = modoIdiomaAtivo === 'cards' ? '#34d399' : 'var(--t-linha, #334155)';
      }
      if (btnQuiz) {
        btnQuiz.style.background = modoIdiomaAtivo === 'quiz' ? '#f59e0b' : 'var(--t-cartao2, #1e293b)';
        btnQuiz.style.borderColor = modoIdiomaAtivo === 'quiz' ? '#fbbf24' : 'var(--t-linha, #334155)';
      }
      if (btnPaises) {
        btnPaises.style.background = modoIdiomaAtivo === 'paises' ? '#8b5cf6' : 'var(--t-cartao2, #1e293b)';
        btnPaises.style.borderColor = modoIdiomaAtivo === 'paises' ? '#a78bfa' : 'var(--t-linha, #334155)';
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
            p.style.background = 'var(--t-cor, #0284c7)';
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
        stage.innerHTML = '<div style="text-align:center; color:var(--t-destaque, #38bdf8); padding:20px;">Carregando Passaporte Mundial dos Países...</div>';
        try {
          const res = await fetch('/api/public/paises');
          const data = await res.json();
          const paises = data.paises || [];
          stage.innerHTML = `
            <div style="background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:12px; padding:10px 14px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
              <span style="font-weight:900; color:var(--t-destaque, #38bdf8); font-size:1rem;">🌍 PASSAPORTE GLOBAL STARK: ${paises.length} PAÍSES DO MUNDO</span>
              <span style="font-size:0.85rem; color:#facc15; font-weight:800;">Toque em qualquer país para ouvir a saudação nativa!</span>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px; padding:2px;">
              ${paises.map(p => `
                <div class="lang-word-card" onclick="falarSaudacaoPais('${escapeJs(p.nome)}', '${escapeJs(p.saudacao_nativa)}', '${p.codigo_fala}', '${escapeJs(p.capital)}')" style="background:var(--t-noite, #071224); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:10px; display:flex; flex-direction:column; justify-content:space-between; text-align:center; cursor:pointer; min-height:160px; box-sizing:border-box;">
                  <div>
                    <div style="font-size:2.8rem; line-height:1; margin-bottom:4px;">${p.bandeira}</div>
                    <div style="font-size:1.15rem; font-weight:900; color:#ffffff;">${p.nome}</div>
                    <div style="font-size:0.8rem; color:var(--t-destaque, #38bdf8); font-weight:700;">🏛️ Capital: ${p.capital}</div>
                  </div>
                  <div style="margin-top:6px; background:var(--t-breu, #040c1a); border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.75rem; color:#fde047; font-weight:800;">🗣️ "${p.saudacao_nativa}"</div>
                    <div style="font-size:0.72rem; color:var(--t-apoio, #94a3b8);">${p.idioma_oficial}</div>
                  </div>
                  <button type="button" class="big-btn" style="width:100%; margin-top:6px; padding:4px; font-size:0.75rem; background:var(--t-cor, #0284c7); border-radius:6px;" onclick="event.stopPropagation(); falarSaudacaoPais('${escapeJs(p.nome)}', '${escapeJs(p.saudacao_nativa)}', '${p.codigo_fala}', '${escapeJs(p.capital)}')">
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
        stage.innerHTML = '<div style="text-align:center; color:var(--t-destaque, #38bdf8); padding:20px;">Buscando cartões mágicos...</div>';
        try {
          const res = await fetch(`/api/idiomas/palavras?idioma=${idiomaAtivo}&categoria=${categoriaIdiomaAtiva}`);
          const palavras = await res.json();

          if (!palavras || palavras.length === 0) {
            stage.innerHTML = '<div style="text-align:center; color:var(--t-apoio, #94a3b8); padding:20px;">Nenhuma palavra encontrada nesta categoria.</div>';
            return;
          }

          stage.innerHTML = `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; padding:6px 2px;">
              ${palavras.map(p => `
                <div class="lang-word-card" onclick="falarPalavraIdioma('${escapeJs(p.palavra)}', '${p.idioma}', '${escapeJs(p.pt)}')" style="background:var(--t-noite, #071224); border:2px solid var(--t-borda, #1e3a8a); border-radius:14px; padding:12px 10px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; text-align:center; cursor:pointer; min-height:205px; box-sizing:border-box; transition:transform 0.15s, border-color 0.15s; box-shadow:0 4px 14px rgba(0,0,0,0.35);">
                  <div style="display:flex; flex-direction:column; align-items:center; width:100%;">
                    <div style="font-size:2.8rem; line-height:1; margin-bottom:4px;">${p.icone}</div>
                    <div style="${p.palavra.length > 10 ? 'font-size:1.15rem;' : 'font-size:1.35rem;'} font-weight:900; color:var(--t-destaque, #38bdf8); letter-spacing:0.3px; line-height:1.15; word-break:break-word;">${p.palavra}</div>
                    <div style="font-size:0.85rem; color:#facc15; font-style:italic; margin-top:2px;">"${p.pronuncia_som}"</div>
                    <div style="font-size:0.95rem; color:#e2e8f0; font-weight:bold; margin-top:3px;">${p.pt}</div>
                  </div>
                  
                  <div style="width:100%; margin-top:8px;">
                    ${p.gesto ? `<div style="font-size:0.78rem; color:var(--t-apoio, #94a3b8); line-height:1.3; background:var(--t-poco, #0f172a); padding:5px 8px; border-radius:8px; margin-bottom:6px; text-align:center; word-break:break-word;">👉 ${p.gesto}</div>` : ''}
                    <button type="button" class="big-btn" style="width:100%; padding:6px; font-size:0.85rem; font-weight:800; background:var(--t-cor, #0284c7); border:1px solid var(--t-destaque, #38bdf8); border-radius:8px;" onclick="event.stopPropagation(); falarPalavraIdioma('${escapeJs(p.palavra)}', '${p.idioma}', '${escapeJs(p.pt)}')">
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

      stage.innerHTML = '<div style="text-align:center; color:#facc15; padding:20px;">Sorteando desafio com Nobi...</div>';
      try {
        const res = await fetch(`/api/idiomas/quiz?idioma=${idiomaAtivo}&categoria=${categoriaIdiomaAtiva}`);
        quizAtual = await res.json();

        // Nobi fala a pergunta
        speak(quizAtual.frase_jarvis);

        stage.innerHTML = `
          <div style="background:var(--t-noite, #071224); border:3px solid #f59e0b; border-radius:18px; padding:16px; margin-bottom:14px; text-align:center;">
            <div style="font-size:1.1rem; color:var(--t-apoio, #94a3b8); font-weight:bold;">MISSÃO DE IDIOMAS DO Nobi</div>
            <div style="font-size:1.7rem; font-weight:900; color:#ffffff; margin:8px 0;">
              ${quizAtual.frase_jarvis}
            </div>
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:6px 14px; font-size:0.9rem;" onclick="speak('${escapeJs(quizAtual.frase_jarvis)}')">
              🔊 Repetir Pergunta
            </button>
          </div>

          <!-- OPÇÕES DE ESCOLHA -->
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-bottom:14px;" id="quiz-options-grid">
            ${quizAtual.opcoes.map(op => `
              <div class="toy-card quiz-card-option" style="border-color:var(--t-destaque, #38bdf8); background:var(--t-poco, #071733); padding:16px; min-height:120px; display:flex; flex-direction:column; justify-content:center; align-items:center;" onclick="responderQuizIdioma('${op.id}')">
                <div style="font-size:3.2rem; margin-bottom:6px;">${op.icone}</div>
                <div style="font-size:1.4rem; font-weight:900; color:#ffffff;">${op.palavra}</div>
                <div style="font-size:0.9rem; color:var(--t-apoio, #94a3b8); margin-top:2px;">(${op.pt})</div>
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

    const TECH_WORDS_POOL = ['AMIGO', 'NOBI', 'SOL', 'LUA', 'BOLA', 'CASA', 'AMOR', 'HEROI', 'MAMA', 'PAPA'];

    function openTechAcademy() {
      pushModalScreen('🖐️ TREINO DE MOUSE, TECLADO & SCROLL', (body) => {
        body.innerHTML = `
          <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap; justify-content:center;">
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:8px 16px; font-size:0.95rem; font-weight:900;" id="tab-mouse">🖱️ Treino do Mouse</button>
            <button type="button" class="big-btn" style="background:#7c3aed; color:#fff; padding:8px 16px; font-size:0.95rem; font-weight:900;" id="tab-kb">⌨️ Dedinhos no Teclado</button>
            <button type="button" class="big-btn" style="background:#059669; color:#fff; padding:8px 16px; font-size:0.95rem; font-weight:900;" id="tab-wheel">📜 Rodinha do Mouse (Scroll)</button>
          </div>
          <div id="tech-stage" style="flex:1; display:flex; flex-direction:column;"></div>
        `;
        document.getElementById('tab-mouse').onclick = () => {
          document.getElementById('tab-mouse').style.border = '2px solid var(--t-neon, #00f0ff)';
          document.getElementById('tab-kb').style.border = 'none';
          document.getElementById('tab-wheel').style.border = 'none';
          renderMouseStage();
        };
        document.getElementById('tab-kb').onclick = () => {
          document.getElementById('tab-kb').style.border = '2px solid var(--t-neon, #00f0ff)';
          document.getElementById('tab-mouse').style.border = 'none';
          document.getElementById('tab-wheel').style.border = 'none';
          renderFingerTypingStage();
        };
        document.getElementById('tab-wheel').onclick = () => {
          document.getElementById('tab-wheel').style.border = '2px solid var(--t-neon, #00f0ff)';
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
        <div style="background:var(--t-poco, #0b192c); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:8px 12px; margin-bottom:8px; text-align:center;">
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
          inst.innerHTML = `Use o <span style="color:var(--t-neon, #00f0ff); text-decoration:underline;">${f.label}</span> na tecla <strong>"${targetChar}"</strong>!`;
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
      let phase = 1; // 1: Mover / Estrelas, 2: Clicar / Balões, 3: Arrastar / Alimentar Nobi
      let hits = 0;

      stage.innerHTML = `
        <div id="mouse-instruction" style="text-align:center; font-size:1.25rem; font-weight:900; color:var(--t-destaque, #38bdf8); margin-bottom:8px;">
          Fase 1: Mova a setinha do mouse até encostar na estrelinha mágica!
        </div>
        <div id="mouse-arena" style="flex:1; min-height:260px; background:var(--t-breu, #040c18); border:3px solid var(--t-cor, #0284c7); border-radius:18px; position:relative; overflow:hidden; touch-action:none; box-shadow:inset 0 0 30px rgba(var(--t-neon-rgb, 0,240,255),0.15);"></div>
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
          // FASE 3: ARRASTAR FRUTINHA ATÉ A BOQUINHA DO Nobi (COM POINTER EVENTS)
          const targetArea = document.createElement('div');
          targetArea.id = 'mouse-jarvis-mouth';
          targetArea.style.cssText = `position:absolute; right:35px; top:50%; transform:translateY(-50%); width:130px; height:130px; border-radius:50%; background:var(--t-cartao, #0c223f); border:4px dashed var(--t-neon, #00f0ff); display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; font-weight:900; box-shadow:0 0 25px rgba(var(--t-neon-rgb, 0,240,255),0.3);`;
          targetArea.innerHTML = `<span style="font-size:3.5rem;">🤖</span><span style="font-size:0.85rem; color:var(--t-destaque, #38bdf8);">SOLTE AQUI!</span>`;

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

            // Checa proximidade com a boca de Nobi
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
              targetArea.style.borderColor = 'var(--t-neon, #00f0ff)';
              targetArea.style.background = 'var(--t-cartao, #0c223f)';
              targetArea.innerHTML = `<span style="font-size:3.5rem;">🤖</span><span style="font-size:0.85rem; color:var(--t-destaque, #38bdf8);">SOLTE AQUI!</span>`;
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
              // Acertou na boquinha de Nobi!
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
          if (inst) inst.textContent = 'Fase 3: Segure a maçãzinha com o botão do mouse e arraste até Nobi comer!';
          speak('Sensacional! Agora segure a maçãzinha e arraste até a boquinha de Nobi!');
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
        <div style="background:var(--t-poco, #09192f); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:10px 14px; margin-bottom:10px; text-align:center;">
          <div id="wheel-instruction" style="font-size:1.2rem; font-weight:900; color:#fde047; margin-bottom:4px;">
            Fase 1: Gire a rodinha do mouse para CIMA para o foguete subir até a estrela!
          </div>
          <div style="font-size:0.82rem; color:var(--t-apoio, #94a3b8);">
            (Passe o mouse por cima do quadro abaixo e role a rodinha ou use dois dedos no touchpad)
          </div>
        </div>

        <div id="wheel-arena" style="flex:1; min-height:280px; background:radial-gradient(circle at 50% 50%, var(--t-cartao, #0c2144) 0%, var(--t-breu, #030a17) 100%); border:3px solid var(--t-destaque, #38bdf8); border-radius:18px; position:relative; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:16px; box-sizing:border-box; user-select:none; cursor:ns-resize; touch-action:none;">
          
          <!-- TOPO DA ARENA (ALVO DA FASE 1: ESTRELA) -->
          <div id="wheel-target-top" style="display:flex; align-items:center; gap:8px; background:rgba(var(--t-poco-rgb, 15,23,42),0.85); border:2px solid #facc15; border-radius:999px; padding:6px 18px;">
            <span style="font-size:2.2rem; filter:drop-shadow(0 0 12px #fde047);">⭐</span>
            <span style="font-size:1.05rem; font-weight:900; color:#fde047;">ESTRELA CÓSMICA</span>
          </div>

          <!-- PISTA VERTICAL DO OBJETO -->
          <div style="width:100%; max-width:320px; height:130px; position:relative; border-left:3px dashed rgba(var(--t-brilho, 56,189,248),0.4); border-right:3px dashed rgba(var(--t-brilho, 56,189,248),0.4); margin:auto;">
            <div id="wheel-vehicle" style="position:absolute; left:50%; transform:translateX(-50%); bottom:0%; font-size:3.5rem; filter:drop-shadow(0 0 15px var(--t-destaque, #38bdf8)); transition:bottom 0.15s ease-out; text-align:center;">
              🚀
            </div>
          </div>

          <!-- BARRA DE PROGRESSO DO SCROLL -->
          <div style="width:100%; max-width:360px; background:var(--t-poco, #0f172a); border:2px solid var(--t-linha, #334155); border-radius:999px; height:22px; overflow:hidden; position:relative; margin-top:6px;">
            <div id="wheel-progress-bar" style="height:100%; width:0%; background:linear-gradient(90deg, var(--t-cor, #0284c7) 0%, var(--t-destaque, #38bdf8) 100%); border-radius:999px; transition:width 0.15s ease-out;"></div>
            <span id="wheel-progress-lbl" style="position:absolute; top:0; right:0; bottom:0; left:0; display:flex; align-items:center; justify-content:center; font-size:0.75rem; font-weight:900; color:#ffffff;">0%</span>
          </div>

          <!-- BASE DA ARENA E CONTROLES TÁTEIS MOBILE -->
          <div style="display:flex; gap:10px; width:100%; max-width:360px; margin-top:8px;">
            <button type="button" class="big-btn" id="btn-wheel-up" style="flex:1; background:var(--t-cor, #0284c7); padding:10px 8px; font-size:0.95rem;">⬆️ SUBIR FOGUETE</button>
            <button type="button" class="big-btn" id="btn-wheel-down" style="flex:1; background:var(--t-cor2, #0891b2); padding:10px 8px; font-size:0.95rem;">⬇️ MERGULHAR</button>
          </div>
          <div id="wheel-base-lbl" style="font-size:0.92rem; font-weight:800; color:var(--t-apoio, #94a3b8); margin-top:6px;">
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
              inst.style.color = 'var(--t-destaque, #38bdf8)';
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
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; font-size:0.92rem; padding:6px 14px;" id="btn-toggle-beat">🥁 Batida Animada</button>
              <button type="button" class="big-btn" style="background:#881337; border:1.5px solid #f43f5e; color:#fecdd3; font-size:0.92rem; padding:6px 14px;" id="btn-rec-start">🔴 Gravar</button>
              <button type="button" class="big-btn" style="background:#064e3b; border:1.5px solid #10b981; color:#a7f3d0; font-size:0.92rem; padding:6px 14px;" id="btn-rec-play">▶ Tocar Gravado</button>
              <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569); color:var(--t-apoio, #94a3b8); font-size:0.92rem; padding:6px 12px;" id="btn-rec-clear">🗑️ Limpar</button>
            </div>
          </div>

          <!-- SELEÇÃO RÁPIDA DE CANÇÕES INFANTIS (ALTO CONTRASTE SUAVE & SEM FUNDO BRANCO) -->
          <div style="background:var(--t-noite, #071224); border:2px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:8px 12px; margin-bottom:8px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-weight:900; color:var(--t-destaque, #38bdf8); font-size:0.95rem;">Canções:</span>
              <button type="button" class="song-pill-btn active" id="song-estrela" style="background:linear-gradient(135deg, var(--t-cor, #0284c7) 0%, var(--t-destaque, #06b6d4) 100%); color:#ffffff !important; border:2px solid #facc15; box-shadow:0 0 16px rgba(var(--t-brilho, 56,189,248),0.7); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:900; cursor:pointer;">⭐ Estrelinha</button>
              <button type="button" class="song-pill-btn" id="song-aranha" style="background:var(--t-cartao, #0f1f38); color:#ffffff !important; border:2px solid var(--t-linha, #334155); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🕷️ Dona Aranha</button>
              <button type="button" class="song-pill-btn" id="song-balao" style="background:var(--t-cartao, #0f1f38); color:#ffffff !important; border:2px solid var(--t-linha, #334155); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🎈 Cai Cai Balão</button>
              <button type="button" class="song-pill-btn" id="song-parabens" style="background:var(--t-cartao, #0f1f38); color:#ffffff !important; border:2px solid var(--t-linha, #334155); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🎂 Parabéns</button>
              <button type="button" class="song-pill-btn" id="song-soldado" style="background:var(--t-cartao, #0f1f38); color:#ffffff !important; border:2px solid var(--t-linha, #334155); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🪖 Soldado</button>
              <button type="button" class="song-pill-btn" id="song-ciranda" style="background:var(--t-cartao, #0f1f38); color:#ffffff !important; border:2px solid var(--t-linha, #334155); border-radius:999px; padding:6px 14px; font-size:0.95rem; font-weight:800; cursor:pointer;">🎡 Ciranda</button>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #059669, #047857); border:1.5px solid #34d399; color:#ffffff; font-size:0.95rem; padding:7px 16px; font-weight:800;" id="btn-song-listen">▶️ Tocar com Instrumento</button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #d97706, #b45309); border:1.5px solid #facc15; color:#ffffff; font-size:0.95rem; padding:7px 16px; font-weight:800;" id="btn-song-play-guide">🎯 Aprender (Siga a Estrela)</button>
            </div>
          </div>

          <!-- CÉU MUSICAL COMPACTO E DESPOLUÍDO -->
          <div id="music-sky" style="min-height:95px; max-height:115px; background:radial-gradient(ellipse at center, var(--t-poco, #091a38) 0%, var(--t-breu, #030712) 100%); border:2px solid var(--cyan); border-radius:14px; position:relative; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:8px 14px; box-shadow:inset 0 0 25px rgba(var(--t-neon-rgb, 0,240,255),0.2);">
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
              btn.style.cssText = `background:linear-gradient(180deg, var(--t-poco, #0f172a), ${col}); border:2px solid var(--t-destaque, #38bdf8); font-size:1.3rem; font-weight:900; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; box-shadow:0 0 15px ${col}88; border-radius:14px; min-height:130px;`;
              btn.innerHTML = `<span>⚡ ${name}</span><span style="font-size:0.85rem; color:var(--t-clarinho, #a5f3fc);">LASER</span>`;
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
              b.style.background = 'linear-gradient(135deg, var(--t-cor, #0284c7) 0%, var(--t-destaque, #06b6d4) 100%)';
              b.style.borderColor = '#facc15';
              b.style.color = '#ffffff';
              b.style.boxShadow = '0 0 16px rgba(var(--t-brilho, 56, 189, 248), 0.7)';
            } else {
              b.style.background = 'var(--t-cartao, #0f1f38)';
              b.style.borderColor = 'var(--t-linha, #334155)';
              b.style.color = '#ffffff';
              b.style.boxShadow = 'none';
            }
          }
        });

        const instName = currentInstrument === 'bichinhos' ? 'Bichinhos Cantores' : currentInstrument === 'bateria' ? 'Bateria' : currentInstrument === 'laser' ? 'Laser' : 'Piano';
        updateSkyPrompt(`Canção Escolhida: ⭐ ${song.title} (${instName})`, 'var(--t-destaque, #38bdf8)');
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
        updateSkyPrompt(`🎶 Tocando: ${song.title} (${instLabel})...`, 'var(--t-destaque, #38bdf8)');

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
        updateSkyPrompt('🎹 Piano Mágico ativado! Toque nas teclas coloridas!', 'var(--t-destaque, #38bdf8)');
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
          updateSkyPrompt('🥁 Batida Animada Tocando! Acompanhe o ritmo!', 'var(--t-destaque, #38bdf8)');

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
          <div style="background:linear-gradient(145deg, var(--t-poco, #0b1528) 0%, var(--t-breu, #050b14) 100%); border:2px solid var(--t-destaque, #38bdf8); border-radius:20px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:8px; box-sizing:border-box;">
            
            <!-- TOPO: STATUS E LIMPAR -->
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <div style="font-size:1.05rem; font-weight:900; color:#fde047; display:flex; align-items:center; gap:6px;">
                <span>🍽️ Prato da criança</span>
                <span style="background:${totalGrupos === 4 ? '#10b981' : 'var(--t-cor, #0284c7)'}; color:#fff; font-size:0.8rem; padding:2px 8px; border-radius:999px;">${totalGrupos}/4</span>
              </div>
              <button type="button" class="big-btn" style="background:var(--t-borda, #475569); padding:4px 10px; font-size:0.8rem;" onclick="limparPratoGame()">🗑️ Limpar</button>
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

            <!-- FALA RESUMIDA DO Nobi -->
            <div id="prato-jarvis-fala" style="background:var(--t-breu, #040c18); border:1.5px solid var(--t-destaque, #38bdf8); border-radius:12px; padding:6px 10px; text-align:center; font-size:0.86rem; font-weight:800; color:#ffffff; min-height:36px; display:flex; align-items:center; justify-content:center; line-height:1.2;">
              ${ultimoAlimentoFalado ? `<span style="font-size:1.3rem; margin-right:6px;">${ultimoAlimentoFalado.emoji}</span> <span>${ultimoAlimentoFalado.fala}</span>` : 'Toque nos alimentos ao lado para abastecer o prato!'}
            </div>

            <!-- BOTÃO GIGANTE DE AVALIAÇÃO -->
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); padding:10px 14px; font-size:1.05rem; font-weight:900; box-shadow:0 0 18px rgba(16,185,129,0.45); width:100%; box-sizing:border-box;" onclick="avaliarPratoFinal()">
              ✨ AVALIAR MEU PRATO (+15 🪙)
            </button>
          </div>

          <!-- COLUNA DIREITA: O BUFFET TÁTIL DE ALIMENTOS (ABAS + GRADE 2X2) -->
          <div style="background:linear-gradient(145deg, var(--t-poco, #09172e) 0%, var(--t-breu, #040d1a) 100%); border:2px solid var(--t-cartao2, #1e293b); border-radius:20px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:10px; box-sizing:border-box;">
            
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
            <div style="display:flex; align-items:center; justify-content:space-between; padding-top:4px; border-top:1px solid var(--t-cartao2, #1e293b);">
              <button type="button" class="big-btn" style="background:var(--t-toque, #334155); padding:6px 14px; font-size:0.88rem;" onclick="navegarAbaAlimento(-1)">
                ◀ Anterior
              </button>
              <span style="font-size:0.85rem; font-weight:800; color:var(--t-claro, #7dd3fc);">
                Grupo: ${abasInfo.find(a => a.id === abaAlimentoAtiva).icone} ${abasInfo.find(a => a.id === abaAlimentoAtiva).label}
              </span>
              <button type="button" class="big-btn" style="background:var(--t-toque, #334155); padding:6px 14px; font-size:0.88rem;" onclick="navegarAbaAlimento(1)">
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
          falaBox.innerHTML = `💡 <span style="color:var(--t-claro, #7dd3fc); font-weight:900;">BOM COMEÇO!</span> Tente misturar verde com amarelo e vermelho para ficar super forte! (+5 Moedas 🪙)`;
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
          <div style="background:linear-gradient(135deg, var(--t-cartao, #092635) 0%, var(--t-noite, #04141d) 100%); border:2px solid var(--t-destaque, #06b6d4); border-radius:22px; padding:18px 22px; display:flex; align-items:center; gap:16px; box-shadow:0 8px 24px rgba(var(--t-brilho, 6,182,212),0.3);">
            <span style="font-size:3.8rem; filter:drop-shadow(0 4px 10px rgba(var(--t-brilho, 6,182,212),0.6));">🦸‍♂️🧼</span>
            <div>
              <div style="font-size:1.45rem; font-weight:900; color:var(--t-destaque, #22d3ee);">Treino Oficial de Autocuidado!</div>
              <div style="font-size:1.02rem; color:var(--t-clarissimo, #cffafe); margin-top:2px;">Complete as 4 missões de higiene com Nobi para manter seu corpo blindado, cheiroso e ganhar moedas de ouro!</div>
            </div>
          </div>

          <!-- AS 4 MISSÕES EM CARDS TÁTEIS GRANDES -->
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:14px;">
            
            <!-- MISSÃO 1: LAVAR AS MÃOS -->
            <div class="card-estacao-item" onclick="iniciarMissaoLavarMaos()" style="background:linear-gradient(145deg, var(--t-cartao2, #0e2a47) 0%, var(--t-noite, #071524) 100%); border:2px solid var(--t-destaque, #38bdf8); border-radius:20px; padding:18px 16px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; cursor:pointer; transition:all 0.2s ease;">
              <span style="font-size:3.5rem;">🧼🖐️</span>
              <div style="font-size:1.3rem; font-weight:900; color:#ffffff;">Lavar as Mãos</div>
              <div style="font-size:0.92rem; color:var(--t-clarinho, #bae6fd); min-height:44px;">Xô bactérias e germes! Crie espuma mágica antes de comer e ao voltar da rua!</div>
              <div style="background:var(--t-cor, #0284c7); color:#fff; font-weight:900; font-size:0.9rem; padding:6px 14px; border-radius:999px;">
                +10 Moedas 🪙
              </div>
            </div>

            <!-- MISSÃO 2: ESCOVAR OS DENTES -->
            <div class="card-estacao-item" onclick="iniciarMissaoEscovarDentes()" style="background:linear-gradient(145deg, var(--t-cartao, #1e1b4b) 0%, var(--t-noite, #0f0c29) 100%); border:2px solid #818cf8; border-radius:20px; padding:18px 16px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; cursor:pointer; transition:all 0.2s ease;">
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

          <div id="higiene-status-box" style="background:var(--t-breu, #040c18); border:2px solid var(--t-destaque, #06b6d4); border-radius:16px; padding:12px 18px; text-align:center; font-size:1.15rem; font-weight:800; color:#ffffff; min-height:44px; display:flex; align-items:center; justify-content:center;">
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
              <button type="button" class="big-btn" style="background:var(--t-borda, #475569); padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:var(--t-destaque, #38bdf8);">🧼 Lavando as Mãozinhas</div>
              <div id="germes-count" style="background:#ef4444; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Germes: 4</div>
            </div>

            <!-- MÃOZINHAS COM MONSTRINHOS DE GERMES -->
            <div style="position:relative; width:min(90vw, 420px); height:280px; background:radial-gradient(circle, var(--t-toque, #1e3a5f) 0%, var(--t-cartao, #0d1e33) 90%); border:3px solid var(--t-destaque, #38bdf8); border-radius:24px; display:flex; align-items:center; justify-content:center; overflow:hidden;">
              <div style="font-size:7rem; user-select:none;">👐</div>

              <!-- MONSTRINHOS CLICÁVEIS -->
              <button type="button" id="germe-1" class="germe-btn" onclick="eliminarGerme('germe-1')" style="position:absolute; top:40px; left:60px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 1s infinite;" title="Eliminar Germe!">👾</button>
              <button type="button" id="germe-2" class="germe-btn" onclick="eliminarGerme('germe-2')" style="position:absolute; top:50px; right:60px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 1.1s infinite;" title="Eliminar Germe!">🦠</button>
              <button type="button" id="germe-3" class="germe-btn" onclick="eliminarGerme('germe-3')" style="position:absolute; bottom:50px; left:90px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 1.2s infinite;" title="Eliminar Germe!">👾</button>
              <button type="button" id="germe-4" class="germe-btn" onclick="eliminarGerme('germe-4')" style="position:absolute; bottom:60px; right:90px; font-size:2.8rem; background:none; border:none; cursor:pointer; animation:pulseMic 0.9s infinite;" title="Eliminar Germe!">🦠</button>
            </div>

            <div id="higiene-feedback-text" style="background:var(--t-breu, #040c18); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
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
              <button type="button" class="big-btn" style="background:var(--t-borda, #475569); padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#818cf8;">🪥 Sorriso Brilhante</div>
              <div id="dentes-count" style="background:#4f46e5; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Etapas: 0/3</div>
            </div>

            <div style="width:min(90vw, 420px); height:260px; background:radial-gradient(circle, #2e1065 0%, #17072e 90%); border:3px solid #818cf8; border-radius:24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; position:relative;">
              <div style="font-size:5rem;">😁</div>
              <div style="display:flex; gap:10px;">
                <button type="button" class="big-btn" id="btn-dente-1" style="background:var(--t-cor, #0284c7); padding:8px 14px; font-size:0.95rem;" onclick="escovarParteDente('btn-dente-1', 'Dentes de Cima')">🦷 Cima (Vassourinha)</button>
                <button type="button" class="big-btn" id="btn-dente-2" style="background:var(--t-cor, #0284c7); padding:8px 14px; font-size:0.95rem;" onclick="escovarParteDente('btn-dente-2', 'Dentes de Baixo')">🦷 Baixo (Vassourinha)</button>
                <button type="button" class="big-btn" id="btn-dente-3" style="background:var(--t-cor, #0284c7); padding:8px 14px; font-size:0.95rem;" onclick="escovarParteDente('btn-dente-3', 'Molares do Fundo')">🚂 Fundo (Trenzinho)</button>
              </div>
            </div>

            <div id="dente-feedback-text" style="background:var(--t-breu, #040c18); border:2px solid #818cf8; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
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
              <button type="button" class="big-btn" style="background:var(--t-borda, #475569); padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#34d399;">🚿 Super Banho</div>
              <div id="banho-count" style="background:#059669; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Etapas: 0/4</div>
            </div>

            <div style="width:min(90vw, 420px); height:260px; background:radial-gradient(circle, #064e3b 0%, #022c22 90%); border:3px solid #34d399; border-radius:24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; position:relative;">
              <div id="banho-icon-center" style="font-size:5rem;">🚿</div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; width:90%;">
                <button type="button" class="big-btn" id="btn-banho-1" style="background:var(--t-cor, #0284c7); padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-1', '🚿 Água Morna Gostosa', 'A água quentinha relaxa todos os músculos!')">1. Água Morna</button>
                <button type="button" class="big-btn" id="btn-banho-2" style="background:var(--t-cor, #0284c7); padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-2', '🧼 Sabonete no Corpo', 'Espuma cheirosa para limpar toda a poeirinha!')">2. Sabonete</button>
                <button type="button" class="big-btn" id="btn-banho-3" style="background:var(--t-cor, #0284c7); padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-3', '🧴 Shampoo Cheiroso', 'Shampoo no cabelinho deixa fios macios e limpinhos!')">3. Shampoo</button>
                <button type="button" class="big-btn" id="btn-banho-4" style="background:var(--t-cor, #0284c7); padding:8px 10px; font-size:0.9rem;" onclick="concluirEtapaBanho('btn-banho-4', '🦶 Secar os Dedinhos dos Pés', 'Secar bem os pezinhos evita frieiras e chulé!')">4. Secar Pezinhos</button>
              </div>
            </div>

            <div id="banho-feedback-text" style="background:var(--t-breu, #040c18); border:2px solid #34d399; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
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
              <button type="button" class="big-btn" style="background:var(--t-borda, #475569); padding:8px 16px;" onclick="voltarTelaModal()">⬅ Voltar às Missões</button>
              <div style="font-size:1.3rem; font-weight:900; color:#c084fc;">✂️ Estilo & Cuidado</div>
              <div id="unhas-count" style="background:#7c3aed; color:#fff; font-weight:900; padding:6px 14px; border-radius:999px;">Etapas: 0/2</div>
            </div>

            <div style="width:min(90vw, 420px); height:240px; background:radial-gradient(circle, #3b0764 0%, #1c053a 90%); border:3px solid #c084fc; border-radius:24px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px;">
              <div style="font-size:5rem;">💇‍♂️</div>
              <div style="display:flex; gap:14px;">
                <button type="button" class="big-btn" id="btn-unha-1" style="background:var(--t-cor, #0284c7); padding:10px 18px; font-size:1rem;" onclick="concluirUnhasCabelo('btn-unha-1', 'Unhas Limpinhas', 'Unhas curtinhas não guardam sujeira!')">✂️ Cortar & Limpar Unhas</button>
                <button type="button" class="big-btn" id="btn-unha-2" style="background:var(--t-cor, #0284c7); padding:10px 18px; font-size:1rem;" onclick="concluirUnhasCabelo('btn-unha-2', 'Penteado Caprichado', 'Cabelo penteado de verdadeira estrela!')">🪮 Pentear o Cabelo</button>
              </div>
            </div>

            <div id="unha-feedback-text" style="background:var(--t-breu, #040c18); border:2px solid #c084fc; border-radius:14px; padding:12px 20px; font-size:1.15rem; font-weight:800; color:#ffffff; text-align:center;">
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
        <canvas id="paint-canvas" width="${isMobPaint ? 480 : 940}" height="${isMobPaint ? 420 : 400}" style="width:100%; max-width:940px; height:auto; background:var(--t-breu, #030712); border:3px solid var(--cyan); border-radius:14px; cursor:crosshair; align-self:center; touch-action:none;"></canvas>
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
        cb.style.cssText = 'padding:4px 8px; font-size:1.2rem; background:var(--t-cartao2, #1e293b); border:1px solid var(--t-destaque, #38bdf8); border-radius:8px; cursor:pointer;';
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

      // BOTÃO DE IA: O QUE Nobi VÊ? (EDGE AI QUICKDRAW)
      const btnIaAdivinhar = document.createElement('button');
      btnIaAdivinhar.type = 'button';
      btnIaAdivinhar.className = 'big-btn';
      btnIaAdivinhar.style.cssText = 'background:linear-gradient(135deg, #f59e0b 0%, #d97706 100%); margin-left:8px; padding:8px 18px; font-size:0.95rem; font-weight:900; border:2px solid #fde047; box-shadow:0 0 14px rgba(245, 158, 11, 0.6); color:#fff; cursor:pointer;';
      btnIaAdivinhar.innerHTML = '🔮 O que Nobi vê?';
      btnIaAdivinhar.onclick = async () => {
        try {
          const cv = document.getElementById('paint-canvas');
          const dataUrl = cv.toDataURL('image/png');
          playTone(587, 80);
          showToast('🔮 Nobi está olhando o seu desenho com IA...');
          speak('Deixe Nobi ver o que você desenhou com tanta criatividade...');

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
          speak('Que desenho lindo e criativo! Nobi adorou a sua arte!');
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
          <button type="button" class="music-tab-btn" id="tab-emo-mirror" onclick="switchEmotionsTab('mirror')" style="background:linear-gradient(135deg, var(--t-cor, #0284c7) 0%, var(--t-neon, #00f0ff) 100%); color:var(--t-breu, #030712); font-weight:900;">📸 Espelho Mágico IA</button>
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
        <div style="background:var(--t-poco, #0a192f); border:3px solid #10b981; border-radius:18px; padding:18px; margin-bottom:14px; text-align:center;">
          <div style="font-size:1.15rem; color:var(--t-destaque, #38bdf8); font-weight:800; margin-bottom:6px;">🌟 DESAFIO DAS EMOÇÕES (Fase ${(emoCurrentRound % EMOTION_SITUATIONS.length) + 1} de ${EMOTION_SITUATIONS.length})</div>
          <div style="font-size:1.45rem; font-weight:900; color:#ffffff; line-height:1.4;" id="emo-story-text">
            ${sit.story}
          </div>
        </div>

        <div style="font-size:1.25rem; font-weight:900; color:#facc15; text-align:center; margin-bottom:14px;" id="emo-prompt-text">
          Toque no rostinho que mostra o que ele está sentindo:
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:16px; margin-bottom:14px;" id="emo-quiz-options"></div>

        <div id="emo-game-feedback" style="background:var(--t-noite, #071224); border:2px solid var(--t-linha, #334155); border-radius:14px; padding:12px; font-size:1.2rem; font-weight:800; color:var(--t-clarissimo, #f0f9ff); text-align:center; min-height:48px; display:flex; align-items:center; justify-content:center;">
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
        <div style="background:var(--t-poco, #0a192f); border:2px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:12px; margin-bottom:12px; text-align:center;">
          <div style="font-size:1.35rem; font-weight:900; color:#facc15;">Como o seu coração está se sentindo agora, ${n}?</div>
          <div style="font-size:1.05rem; color:var(--t-apoio, #94a3b8); margin-top:2px;">Toque na carinha para ouvir o segredo mágico de cada emoção!</div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-bottom:12px;" id="emo-feelings-grid"></div>

        <div id="emo-feeling-detail" style="background:var(--t-noite, #071224); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:14px; font-size:1.25rem; font-weight:800; color:#ffffff; text-align:center; min-height:55px; display:flex; align-items:center; justify-content:center;">
          Toque em uma emoção acima para ver a magia dela!
        </div>
      `;

      speak(`Como o seu coração está se sentindo agora, ${n}? Toque em uma das carinhas para Nobi te ajudar!`);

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
          <div id="breath-orb" style="width:105px; height:105px; border-radius:50%; background:#10b981; border:6px solid #ffffff; box-shadow:0 0 45px #10b981; transition:all 3.8s ease-in-out; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:1.35rem; color:var(--t-breu, #040914); user-select:none;">
            INSPIRAR
          </div>
        </div>

        <div style="text-align:center; margin-top:8px;">
          <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:10px 24px; font-size:1.15rem;" onclick="switchEmotionsTab('breath')">🔄 Reiniciar Respiração</button>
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
      const body = openModal('🐶 CONVERSAR COM O LUCKY (Nobi)');
      speak(`Au au! Olá, ${nomeDaCrianca()}! Eu sou o Lucky, seu cachorrinho robô! Toque no microfone para falar comigo ou escolha uma brincadeira!`);

      body.innerHTML = `
        <div style="background:var(--t-poco, #0a192f); border:3px solid var(--t-destaque, #38bdf8); border-radius:18px; padding:12px 18px; font-size:clamp(0.98rem, 1.8vw, 1.25rem); font-weight:800; text-align:center; margin-bottom:12px; min-height:48px; max-height:105px; overflow-y:auto; word-break:break-word; line-height:1.35; display:flex; align-items:center; justify-content:center; scrollbar-width:thin;" id="jarvis-talk-reply">
          🐶 Au au! Toque no botão verde abaixo para falar no microfone ou escolha um tema!
        </div>

        <!-- BARRA DIRETA DE MICROFONE E DIGITAÇÃO -->
        <div style="display:flex; gap:10px; align-items:center; margin-bottom:16px; flex-wrap:wrap;">
          <button type="button" class="big-btn" style="background:#10b981; font-size:1.15rem; font-weight:900; padding:12px 20px; flex:1; min-width:200px;" id="modal-mic-btn" onclick="startModalVoiceTalk()">
            🎙️ FALAR NO MICROFONE AGORA
          </button>
          <div style="display:flex; gap:8px; flex:2; min-width:260px;">
            <input type="text" id="modal-talk-input" placeholder="Ou digite sua pergunta aqui..." style="flex:1; background:var(--t-poco, #0f172a); border:2px solid var(--t-destaque, #38bdf8); border-radius:12px; color:#ffffff; padding:10px 14px; font-size:1.1rem; outline:none;" onkeydown="if(event.key==='Enter') sendModalCustomTalk()">
            <button type="button" class="big-btn" style="background:var(--t-cor, #2563eb); padding:10px 18px; font-size:1.1rem;" onclick="sendModalCustomTalk()">🚀 ENVIAR</button>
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
          titulo: 'O Robô Nobi (R Forte na Garganta)',
          palavra: 'RO - BÔ',
          silabas: ['RO', 'BÔ'],
          destaque: 'RO - RE - RI - RO - RU',
          dica: 'Voz firme de robô: RO-BÔ!',
          fala_lenta: 'RO... BÔ... Bip bip! Nobi é sua companhia fiel!',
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
          fala_lenta: 'AS... TRO... NAU... TA... Rumo ao espaço sideral com Nobi!',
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
          fala_lenta: 'A... VEN... TU... RA... Novos mundos e muitas descobertas com Nobi!',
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
        speak(`Boas-vindas à Academia de Fala e Dicção, ${nomeDaCrianca()}! Vamos treinar a boquinha e falar palavras incríveis! Clique no botão roxo se quiser que Nobi escolha uma palavra nova para você!`);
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
          
          <!-- TOPO: ABAS DE CATEGORIA DE DICÇÃO + BOTÃO SURPRESA DO Nobi -->
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="padding:5px 12px; font-size:0.88rem; font-weight:800; ${abaDiccaoAtiva === 'silabas' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-cartao2, #1e293b); opacity:0.8;'}" onclick="alternarAbaDiccao('silabas')">
                🗣️ Sílabas & Sons (${TREINO_DICCAO_BANCO.silabas.length})
              </button>
              <button type="button" class="big-btn" style="padding:5px 12px; font-size:0.88rem; font-weight:800; ${abaDiccaoAtiva === 'palavras' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-cartao2, #1e293b); opacity:0.8;'}" onclick="alternarAbaDiccao('palavras')">
                ⭐ Palavras Poderosas (${TREINO_DICCAO_BANCO.palavras.length})
              </button>
              <button type="button" class="big-btn" style="padding:5px 12px; font-size:0.88rem; font-weight:800; ${abaDiccaoAtiva === 'travalinguas' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-cartao2, #1e293b); opacity:0.8;'}" onclick="alternarAbaDiccao('travalinguas')">
                🎪 Trava-Línguas (${TREINO_DICCAO_BANCO.travalinguas.length})
              </button>
            </div>

            <!-- BOTÃO DE DESTAQUE: NOVA PALAVRA SURPRESA DO Nobi -->
            <button type="button" class="big-btn" id="btn-jarvis-palavra-nova" style="padding:6px 14px; font-size:0.92rem; font-weight:900; background:linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #2563eb 100%); border:2px solid #c084fc; box-shadow:0 0 16px rgba(192, 132, 252, 0.45); color:#ffffff; display:flex; align-items:center; gap:6px; cursor:pointer;" onclick="sortearNovaPalavraMagicaJarvis()">
              <span>✨ Nova Palavra Surpresa de Nobi!</span>
              <span style="font-size:1.15rem;">🤖</span>
            </button>
          </div>

          <!-- ÁREA CENTRAL DO TREINO (CARD GIGANTE DE ALTO CONTRASTE) -->
          <div style="background:linear-gradient(145deg, var(--t-poco, #0b1a33) 0%, var(--t-noite, #060e1e) 100%); border:3px solid ${item.cor}; border-radius:18px; padding:12px 20px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; flex:1; min-height:220px; max-height:360px; box-shadow:0 0 28px ${item.cor}33; text-align:center; box-sizing:border-box; overflow:hidden;">
            
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; justify-content:center;">
              <span style="font-size:3rem; line-height:1; filter:drop-shadow(0 4px 10px rgba(0,0,0,0.5));">${item.icone}</span>
              <div>
                <div style="display:flex; gap:6px; align-items:center; justify-content:center;">
                  <span style="background:var(--t-cartao2, #1e293b); color:var(--t-destaque, #38bdf8); border:1px solid var(--t-destaque, #38bdf8); padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:900;">${item.destaque}</span>
                  ${palavraSurpresaAtiva ? `<span style="background:linear-gradient(135deg,#7c3aed,#ec4899); color:#ffffff; padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:900; border:1px solid #f472b6; animation:pulse 1.5s infinite;">✨ ESCOLHIDA PELO Nobi!</span>` : ''}
                </div>
                <div style="font-size:1.1rem; font-weight:900; color:#ffffff; margin-top:3px;">${item.titulo}</div>
              </div>
            </div>

            <!-- SÍLABAS EM DESTAQUE NEON GIGANTE -->
            <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap; margin:2px 0;">
              ${item.silabas.map(s => `
                <div style="background:var(--t-breu, #030712); border:2.5px solid ${item.cor}; color:#ffffff; font-size:1.85rem; font-weight:900; padding:6px 14px; border-radius:12px; box-shadow:0 0 14px ${item.cor}55; letter-spacing:1px;">
                  ${s}
                </div>
              `).join('')}
            </div>

            <!-- DICA FONOAUDIOLÓGICA DE FALA -->
            <div style="background:rgba(var(--t-poco-rgb, 15,23,42),0.85); border:1.5px solid var(--t-linha, #334155); border-radius:10px; padding:6px 14px; max-width:640px; color:#e2e8f0; font-size:0.88rem; font-weight:700; line-height:1.3;">
              💡 <strong>Dica da Boquinha:</strong> ${item.dica}
            </div>

            <!-- BOTÕES DE AÇÃO: OUVIR E FALAR COM Nobi -->
            <div style="display:flex; gap:8px; justify-content:center; width:100%; max-width:580px; margin-top:2px; flex-wrap:wrap;">
              <button type="button" class="big-btn" style="flex:1; min-width:140px; background:linear-gradient(135deg, var(--t-cor, #0284c7) 0%, var(--t-cor2, #0369a1) 100%); border:2px solid var(--t-destaque, #38bdf8); padding:8px 12px; font-size:0.92rem; font-weight:900;" onclick="ouvirJarvisFalarPalavra('${escapeJs(palavraNatural)}')">
                🔊 Ouvir Nobi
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
          <div style="display:flex; align-items:center; justify-content:space-between; background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:6px 14px; gap:8px;">
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569); padding:6px 14px; font-size:0.88rem; font-weight:900;" onclick="mudarItemDiccao(-1)">
              ◀ Palavra Anterior
            </button>
            
            <div style="display:flex; align-items:center; gap:8px;">
              <button type="button" class="big-btn" style="background:linear-gradient(135deg,#0d9488,#0f766e); border:1.5px solid #2dd4bf; padding:5px 12px; font-size:0.85rem; font-weight:900;" onclick="sortearPalavraAleatoriaCategoria()">
                🎲 Outra Palavra
              </button>
              <span style="font-size:0.88rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
                Item ${indiceDiccaoAtual + 1} de ${listaAtual.length}
              </span>
            </div>

            <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); padding:6px 14px; font-size:0.88rem; font-weight:900;" onclick="mudarItemDiccao(1)">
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
    // NOVA PALAVRA SURPRESA DO Nobi! (REQUISITO EXPLÍCITO DO USUÁRIO)
    // =========================================================================
    function sortearNovaPalavraMagicaJarvis() {
      pararTodosAudiosESpeech();

      // Arpeggio mágico ascendente
      playTone(523, 70);
      setTimeout(() => playTone(659, 70), 80);
      setTimeout(() => playTone(784, 120), 160);

      soltarCoracoes();

      // Efeito visual na carinha de Nobi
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

      // Frase animada dita por Nobi com a palavra natural (sem soletrar)
      const textoSorteio = `Bip bip, ${nomeCriança}! Nobi escolheu uma palavra mágica nova para você treinar a dicção: ${palavraNatural}! ${item.dica} Vamos falar juntos?`;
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

      showToast(`🌟 Sensacional! Você falou "${palavraAlvo}" muito bem! +2 moedas`);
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
            <div style="font-size:1.4rem; font-weight:900; color:var(--t-destaque, #38bdf8);">Conectando aos Satélites Meteorológicos de Nobi...</div>
            <div style="font-size:1.05rem; color:var(--t-apoio, #94a3b8);">Verificando nuvens, sol e temperatura lá fora!</div>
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
                <button type="button" id="tab-btn-clima" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:var(--t-cor, #0284c7); border:2px solid var(--t-neon, #00f0ff);" onclick="alternarAbaClimaModal('clima')">
                  🌤️ Clima de Hoje
                </button>
                <button type="button" id="tab-btn-geo" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:var(--t-cartao2, #1e293b); opacity:0.8;" onclick="alternarAbaClimaModal('geo')">
                  🧭 Meu Lugar no Mundo
                </button>
                <button type="button" id="tab-btn-estacoes" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:var(--t-cartao2, #1e293b); opacity:0.8;" onclick="alternarAbaClimaModal('estacoes')">
                  🌸 As 4 Estações
                </button>
                <button type="button" id="tab-btn-lua" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; background:var(--t-cartao2, #1e293b); opacity:0.8;" onclick="alternarAbaClimaModal('lua')">
                  🌔 Fase da Lua
                </button>
              </div>

              <!-- PAINEL 1: CLIMA DE HOJE COMPACTO -->
              <div id="pane-clima-content" style="flex:1; min-height:280px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
                <div class="clima-hoje-card" style="background:linear-gradient(135deg, var(--t-poco, #09172e) 0%, var(--t-breu, #030a16) 100%); border:2px solid var(--t-destaque, #38bdf8); border-radius:18px; padding:16px 20px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex:1;">
                  <div class="clima-hoje-info" style="display:flex; align-items:center; gap:18px;">
                    <span style="font-size:4.5rem; filter:drop-shadow(0 6px 14px rgba(var(--t-brilho, 56,189,248),0.5));">${clima.icone || '🌤️'}</span>
                    <div>
                      <div style="font-size:2.8rem; font-weight:900; color:#ffffff; line-height:1;">${clima.temperatura}°C</div>
                      <div style="font-size:1.3rem; font-weight:800; color:var(--t-destaque, #38bdf8); margin-top:4px;">${clima.descricao || 'Clima Atual'}</div>
                      <div style="font-size:0.95rem; color:var(--t-apoio, #94a3b8); margin-top:4px;">Estação atual: <strong style="color:#fde047;">${estacoesData.estacao_atual}</strong></div>
                    </div>
                  </div>
                  <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:12px 20px; font-size:1.05rem; display:flex; align-items:center; gap:8px;" onclick="falarPrevisaoClimaNovamente()">
                    <span>🔊</span>
                    <span>Ouvir Previsão</span>
                  </button>
                </div>
                <div class="clima-hoje-rodape" style="background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
                  ${badgeClima}
                  <span style="font-size:0.92rem; color:var(--t-clarissimo, #e0f2fe); font-weight:700;">📍 ${cidadeNome}, ${estadoNome} - ${paisNome}</span>
                </div>
              </div>

              <!-- PAINEL 2: MEU LUGAR NO MUNDO (GEOGRAFIA ENSINÁVEL) -->
              <div id="pane-geo-content" style="flex:1; min-height:280px; display:none; flex-direction:column; justify-content:space-between; gap:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; background:var(--t-poco, #0b192e); border:1.5px solid var(--t-linha, #1e3a63); border-radius:12px; padding:8px 16px;">
                  <span style="font-weight:900; color:var(--t-destaque, #38bdf8); font-size:1rem;">📍 ONDE VOCÊ ESTÁ NO UNIVERSO:</span>
                  <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:6px 14px; font-size:0.9rem; display:flex; align-items:center; gap:6px;" onclick="falarGeografiaNovamente()">
                    <span>🔊</span>
                    <span>Ouvir Onde Eu Moro</span>
                  </button>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;">
                  <div style="background:linear-gradient(135deg, rgba(var(--t-cor-rgb, 2,132,199),0.2) 0%, rgba(var(--t-poco-rgb, 15,23,42),0.8) 100%); border:1.5px solid var(--t-cor, #0284c7); border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🌍</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:var(--t-claro, #7dd3fc); text-transform:uppercase;">Planeta</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">Terra</div>
                    </div>
                  </div>
                  <div style="background:linear-gradient(135deg, rgba(16,185,129,0.2) 0%, rgba(var(--t-poco-rgb, 15,23,42),0.8) 100%); border:1.5px solid #10b981; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🇧🇷</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:#6ee7b7; text-transform:uppercase;">País</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">${paisNome}</div>
                    </div>
                  </div>
                  <div style="background:linear-gradient(135deg, rgba(245,158,11,0.2) 0%, rgba(var(--t-poco-rgb, 15,23,42),0.8) 100%); border:1.5px solid #f59e0b; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
                    <div style="font-size:2.8rem;">🗺️</div>
                    <div>
                      <div style="font-size:0.75rem; font-weight:800; color:#fde047; text-transform:uppercase;">Estado</div>
                      <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">${estadoNome}</div>
                    </div>
                  </div>
                  <div style="background:linear-gradient(135deg, rgba(168,85,247,0.2) 0%, rgba(var(--t-poco-rgb, 15,23,42),0.8) 100%); border:1.5px solid #a855f7; border-radius:14px; padding:12px; display:flex; align-items:center; gap:12px;">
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
                      <div onclick="tocarEstacaoAno('${est.nome}')" style="background:var(--t-cartao, #0f1f38); border:2px solid ${isCurrent ? '#facc15' : 'var(--t-toque, #334155)'}; border-radius:14px; padding:10px 8px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; gap:6px; cursor:pointer; position:relative;">
                        ${isCurrent ? `<span style="position:absolute; top:-8px; background:#eab308; color:var(--t-poco, #0f172a); font-weight:900; font-size:0.65rem; padding:2px 8px; border-radius:999px;">⭐ HOJE</span>` : ''}
                        <span style="font-size:2.8rem;">${est.icone}</span>
                        <div style="font-size:1.15rem; font-weight:900; color:#ffffff;">${est.nome}</div>
                        <div style="font-size:0.72rem; color:var(--t-apoio, #94a3b8); line-height:1.2;">👕 ${est.roupa_certa}</div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <div id="estacao-explicacao-box" style="background:var(--t-noite, #071224); border:1.5px solid var(--t-destaque, #38bdf8); border-radius:12px; padding:10px 14px; text-align:center; font-size:1rem; font-weight:800; color:#ffffff; min-height:36px; display:flex; align-items:center; justify-content:center;">
                  Toque em uma das 4 estações acima para Nobi explicar os segredos!
                </div>
              </div>

              <!-- PAINEL 4: FASE DA LUA EM TEMPO REAL & ASTRONOMIA INFANTIL (OFFLINE-FIRST) -->
              <div id="pane-lua-content" style="flex:1; min-height:280px; display:none; flex-direction:column; justify-content:space-between; gap:10px;">
                <div style="background:linear-gradient(135deg, var(--t-noite, #091224) 0%, var(--t-breu, #020712) 100%); border:2px solid #a855f7; border-radius:18px; padding:16px 20px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex:1;">
                  <div style="display:flex; align-items:center; gap:18px;">
                    <span id="lua-icone-grande" style="font-size:4.8rem; filter:drop-shadow(0 0 20px rgba(168,85,247,0.6));">🌔</span>
                    <div>
                      <div id="lua-nome-fase" style="font-size:2rem; font-weight:900; color:#ffffff; line-height:1.1;">Carregando Fase da Lua...</div>
                      <div id="lua-detalhe-fase" style="font-size:1.1rem; font-weight:800; color:#c084fc; margin-top:4px;">Iluminação: --%</div>
                      <div id="lua-idade-fase" style="font-size:0.92rem; color:var(--t-apoio, #94a3b8); margin-top:2px;">Ciclo lunar com base no meridiano astronômico</div>
                    </div>
                  </div>
                  <button type="button" class="big-btn" style="background:#7c3aed; border:1.5px solid #c084fc; padding:10px 18px; font-size:0.95rem; font-weight:900; display:flex; align-items:center; gap:8px;" onclick="falarFaseDaLuaNovamente()">
                    <span>🔊</span>
                    <span>Ouvir Segredo da Lua</span>
                  </button>
                </div>
                <div id="lua-curiosidade-box" style="background:var(--t-noite, #071224); border:1.5px solid #a855f7; border-radius:12px; padding:10px 16px; text-align:center; font-size:0.95rem; font-weight:800; color:#f3e8ff;">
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
              <button type="button" class="big-btn" style="margin-top:16px; background:var(--t-cor, #0284c7);" onclick="openWeatherSeasonsModal()">Tentar Novamente</button>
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
            btn.style.background = 'var(--t-cor, #0284c7)';
            btn.style.border = '2px solid var(--t-neon, #00f0ff)';
            btn.style.opacity = '1';
          } else {
            btn.style.background = 'var(--t-cartao2, #1e293b)';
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
        speak(`Aperte os cintos, astronauta ${nomeDaCrianca()}! Nobi está no comando da nossa nave espacial! Vamos explorar os planetas do Sistema Solar!`);
        renderSolarSystemBody(body);
      }, true);
    }

    function renderSolarSystemBody(body) {
      const p = BANCO_SISTEMA_SOLAR[corpoSolarIdx];
      body.innerHTML = `
        <div style="display:grid; grid-template-columns: 270px 1fr; height:100%; max-height:calc(100vh - 72px); gap:12px; box-sizing:border-box; overflow:hidden;">
          
          <!-- BARRA LATERAL ESQUERDA: LISTA EM 2 COLUNAS COMPACTAS (SEM SCROLL) -->
          <div style="display:flex; flex-direction:column; gap:6px; background:var(--t-noite, #071224); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:10px; justify-content:space-between; overflow:hidden; box-sizing:border-box;">
            <div>
              <div style="font-size:0.86rem; font-weight:900; color:var(--t-destaque, #38bdf8); text-transform:uppercase; margin-bottom:8px; text-align:center; letter-spacing:0.5px;">
                🪐 Astros & Planetas
              </div>
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:4px; margin-bottom:8px;">
                ${BANCO_SISTEMA_SOLAR.map((item, idx) => `
                  <button type="button" class="big-btn" style="padding:6px 6px; font-size:0.78rem; font-weight:800; border-radius:8px; display:flex; align-items:center; gap:5px; text-align:left; ${idx === corpoSolarIdx ? `background:${item.cor}25; border:1.5px solid ${item.cor}; color:#fff; box-shadow:0 0 10px ${item.cor}40;` : 'background:var(--t-poco, #0f172a); border:1px solid var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8);'}" onclick="selecionarCorpoSolar(${idx})">
                    <span style="font-size:1.1rem; line-height:1;">${item.icon}</span>
                    <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${item.nome.split(' ')[0]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- AÇÕES RÁPIDAS NO PAINEL LATERAL -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:auto;">
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="ouvirCuriosidadeSolar()">
                🔊 Ouvir Curiosidade
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%); border:1.5px solid #a78bfa; color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="iniciarQuizAstronauta()">
                🚀 Missão Espacial (+2 🪙)
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-destaque, #0ea5e9) 0%, var(--t-cor2, #0369a1) 100%); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; padding:6px 8px; font-size:0.8rem; font-weight:900; border-radius:8px;" onclick="abrirRadarEstacaoEspacialISS()">
                🛰️ Radar da ISS (Ao Vivo)
              </button>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: PLANETA EM DESTAQUE (HARMONIOSO & SEM ROLAGEM) -->
          <div style="background:radial-gradient(circle at center, var(--t-cartao, #0f274a) 0%, var(--t-breu, #030712) 100%); border:2.5px solid ${p.cor}; border-radius:14px; padding:16px 20px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; text-align:center; box-shadow:0 0 35px ${p.cor}33; position:relative; overflow:hidden;">
            
            <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
              <div style="font-size:4.4rem; line-height:1; filter:drop-shadow(0 0 24px ${p.cor}); animation:pulse 2.2s infinite;">${p.icon}</div>
              
              <div style="display:flex; gap:8px; justify-content:center; align-items:center; flex-wrap:wrap; margin-top:2px;">
                <span style="background:${p.cor}33; color:${p.cor}; border:1.5px solid ${p.cor}; padding:3px 12px; border-radius:999px; font-size:0.82rem; font-weight:900;">${p.tipo}</span>
                <span style="background:var(--t-cartao2, #1e293b); color:var(--t-apoio, #94a3b8); padding:3px 10px; border-radius:999px; font-size:0.82rem; font-weight:700;">🌡️ ${p.temp}</span>
                <span style="background:var(--t-cartao2, #1e293b); color:var(--t-destaque, #38bdf8); padding:3px 10px; border-radius:999px; font-size:0.82rem; font-weight:700;">📏 ${p.diametro}</span>
              </div>
              <div style="font-size:1.85rem; font-weight:900; color:#ffffff; letter-spacing:0.5px;">${p.nome}</div>
            </div>

            <div style="font-size:1.02rem; color:#e2e8f0; max-width:620px; line-height:1.45; background:rgba(0,0,0,0.55); padding:14px 20px; border-radius:12px; border:1px solid rgba(255,255,255,0.15); box-shadow:0 4px 15px rgba(0,0,0,0.3);">
              ${p.desc}
            </div>

            <!-- ÁREA DO QUIZ ESPACIAL (SE ATIVO) -->
            <div id="quiz-astronauta-box" style="display:none; background:var(--t-poco, #0f172a); border:2px solid #f59e0b; border-radius:12px; padding:12px; text-align:center; width:100%; max-width:620px;"></div>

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
            <div style="background:linear-gradient(135deg, var(--t-poco, #09192f) 0%, var(--t-breu, #030712) 100%); border:2px solid var(--t-neon, #00f0ff); border-radius:14px; padding:10px 16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <div style="display:flex; align-items:center; gap:12px;">
                <span style="font-size:2.8rem; filter:drop-shadow(0 0 14px var(--t-neon, #00f0ff)); animation:pulse 1.8s infinite;">🛰️</span>
                <div>
                  <div style="font-size:1.35rem; font-weight:900; color:#ffffff;">ISS — Estação Espacial Internacional</div>
                  <div id="iss-coords-txt" style="font-size:0.9rem; font-weight:800; color:var(--t-destaque, #38bdf8);">Conectando telemetria orbital da NASA...</div>
                </div>
              </div>
              <div style="display:flex; gap:12px; align-items:center;">
                <div style="background:var(--t-noite, #031326); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 12px; text-align:center;">
                  <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:800;">VELOCIDADE</div>
                  <div style="font-size:1.15rem; font-weight:900; color:#22c55e;">27.600 km/h</div>
                </div>
                <div style="background:var(--t-noite, #031326); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:6px 12px; text-align:center;">
                  <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:800;">ALTITUDE</div>
                  <div style="font-size:1.15rem; font-weight:900; color:#fde047;">~408 km</div>
                </div>
                <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:8px 14px; font-size:0.85rem;" onclick="falarCuriosidadeISS()">
                  🔊 Ouvir Segredo
                </button>
              </div>
            </div>

            <!-- MAPA ORBITAL 2D ULTRA-LEVE (CANVAS OTIMIZADO PARA INTEL ATOM) -->
            <div style="flex:1; background:var(--t-breu, #020617); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; position:relative; overflow:hidden; min-height:180px; display:flex; align-items:center; justify-content:center;">
              <canvas id="iss-radar-canvas" width="600" height="220" style="width:100%; height:100%; object-fit:contain;"></canvas>
            </div>

            <!-- TRIPULAÇÃO ASTRONAUTA A BORDO -->
            <div id="iss-crew-container" style="background:var(--t-poco, #091428); border:1px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:8px 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="font-size:0.85rem; font-weight:900; color:#cbd5e1;">👨‍🚀 Astronautas em Órbita:</div>
              <div id="iss-crew-pills" style="display:flex; gap:6px; flex-wrap:wrap;">
                <span style="background:var(--t-cartao2, #1e293b); color:var(--t-destaque, #38bdf8); font-size:0.8rem; padding:3px 10px; border-radius:999px; font-weight:800;">Rastreando cosmonautas...</span>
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
          <span style="background:var(--t-cartao, #0f2744); border:1px solid var(--t-destaque, #38bdf8); color:var(--t-clarissimo, #e0f2fe); font-size:0.78rem; padding:2px 8px; border-radius:999px; font-weight:800;">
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
        <div style="font-size:1.15rem; font-weight:900; color:var(--t-destaque, #38bdf8);">🦘 SIMULADOR DE GRAVIDADE EM ${p.nome.toUpperCase()}</div>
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
            <button type="button" class="big-btn" style="padding:8px 16px; background:var(--t-cartao2, #1e293b); border:2px solid var(--t-destaque, #38bdf8); color:#fff; border-radius:10px; font-weight:800; cursor:pointer;" onclick="responderQuizAstronauta('${op}', '${quiz.correta}')">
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
            <div id="desafio-bicho-box" style="display:none; background:var(--t-poco, #0f172a); border:2px solid #f59e0b; border-radius:12px; padding:12px; text-align:center; width:100%; max-width:600px;"></div>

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
        <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8); color:#fff; padding:6px 14px; border-radius:10px; font-weight:900; margin-bottom:8px;" onclick="tocarSomAnimalStark('${correto.id}', false)">
          🔊 Tocar o Som Novamente
        </button>
        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
          ${opcoes.map(op => `
            <button type="button" class="big-btn" style="padding:8px 14px; background:var(--t-cartao2, #1e293b); border:2px solid var(--t-destaque, #38bdf8); color:#fff; border-radius:12px; font-weight:800; cursor:pointer;" onclick="responderDesafioBicho('${op.id}', '${correto.id}')">
              <span style="font-size:1.4rem;">${op.icon}</span> ${op.nome.split(' ')[0]}
            </button>
          `).join('')}
        </div>
      `;
      tocarSomAnimalStark(correto.id, false);
      speak(`Ouça com atenção o som que Nobi tocou e descubra qual é o animal!`);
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
                <div style="font-size:0.75rem; color:var(--t-clarissimo, #f0f9ff);">${periodoDesc}</div>
              </div>
            </div>
            <!-- DISPLAY DIGITAL NEON -->
            <div style="background:var(--t-breu, #030712); border:2px solid var(--t-destaque, #38bdf8); border-radius:10px; padding:4px 14px; font-size:1.6rem; font-weight:900; color:var(--t-destaque, #38bdf8); font-family:monospace; box-shadow:0 0 14px rgba(var(--t-brilho, 56,189,248),0.5);">
              ${horaStr}:${minStr}
            </div>
          </div>

          <!-- ÁREA DO RELÓGIO ANALÓGICO VETORIAL INTERATIVO -->
          <div style="display:flex; justify-content:center; align-items:center; flex:1; position:relative;">
            <svg viewBox="0 0 220 220" style="width:210px; height:210px; filter:drop-shadow(0 0 16px rgba(var(--t-brilho, 56,189,248),0.35)); user-select:none;">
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
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid var(--t-destaque, #38bdf8); color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(7, 0)">
              🌅 07:00 Acordar
            </button>
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid #facc15; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(8, 0)">
              🥣 08:00 Café
            </button>
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid #22c55e; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(12, 0)">
              ☀️ 12:00 Almoço
            </button>
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid #a855f7; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(15, 30)">
              🎨 15:30 Brincar
            </button>
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid var(--t-destaque, #06b6d4); color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(19, 0)">
              🛁 19:00 Banho
            </button>
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid #818cf8; color:#fff; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800;" onclick="definirHoraMinuto(20, 30)">
              🌙 20:30 Dormir
            </button>
          </div>

          <!-- BOTÕES DE AJUSTE FINO (+/-) -->
          <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
            <button type="button" class="big-btn" style="background:var(--t-poco, #0f172a); border:1px solid var(--t-destaque, #38bdf8); color:var(--t-destaque, #38bdf8); padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarHoraRelogio(-1)">
              -1 Hora
            </button>
            <button type="button" class="big-btn" style="background:var(--t-poco, #0f172a); border:1px solid var(--t-destaque, #38bdf8); color:var(--t-destaque, #38bdf8); padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarHoraRelogio(1)">
              +1 Hora
            </button>
            <button type="button" class="big-btn" style="background:var(--t-poco, #0f172a); border:1px solid #facc15; color:#facc15; padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarMinutoRelogio(-15)">
              -15 Min
            </button>
            <button type="button" class="big-btn" style="background:var(--t-poco, #0f172a); border:1px solid #facc15; color:#facc15; padding:5px 12px; border-radius:10px; font-weight:800;" onclick="ajustarMinutoRelogio(15)">
              +15 Min
            </button>
          </div>

          <!-- AÇÕES DO JOGO: FALAR A HORA & MISSÃO DA ROTINA -->
          <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:2px;">
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8); color:#fff; padding:7px 14px; border-radius:12px; font-weight:900;" onclick="ouvirHoraRelogio()">
              🔊 Nobi Fala as Horas
            </button>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); border:2px solid #c084fc; color:#fff; padding:7px 14px; border-radius:12px; font-weight:900;" onclick="iniciarMissaoRotinaRelogio()">
              🎯 Missão da Rotina (+5 🪙)
            </button>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, #ea580c 0%, #c2410c 100%); border:2px solid #fdba74; color:#fff; padding:7px 14px; border-radius:12px; font-weight:900;" onclick="iniciarDesafioCronometroHeroi()">
              ⚡ Desafio dos 30s (+5 🪙)
            </button>
          </div>

          <!-- BOX DA MISSÃO ATIVA -->
          <div id="missao-relogio-box" style="display:none; background:var(--t-poco, #0f172a); border:2px solid #a855f7; border-radius:12px; padding:10px; text-align:center;"></div>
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
                <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8); color:#fff; font-weight:900; padding:6px 14px; border-radius:10px; font-size:0.88rem;" onclick="voltarTelaModal()">
                  🏠 Outro Jogo
                </button>
              </div>
            </div>
          ` : `
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--t-poco, #0f172a); padding:6px 14px; border-radius:12px; border:1px solid var(--t-linha, #334155);">
              <div style="font-size:0.95rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
                🔍 Erros Encontrados: <span style="color:#22c55e;">${errosDetetiveEncontrados.length}</span> / 7
              </div>
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1px solid var(--t-destaque, #38bdf8); color:#fff; padding:4px 12px; border-radius:8px; font-size:0.85rem; font-weight:800;" onclick="darDicaDetetive()">
                💡 Pedir Dica para Nobi
              </button>
            </div>
          `}

          <!-- DUAS CENAS LADO A LADO (CLICÁVEIS EM AMBAS AS CENAS) -->
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; flex:1;">
            
            <!-- CENA A (ORIGINAL - TAMBÉM CLICÁVEL) -->
            <div id="cena-erros-a" style="background:var(--t-breu, #020617); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:10px; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; overflow:hidden; user-select:none;">
              <span style="position:absolute; top:6px; left:8px; background:var(--t-cor, #0284c7); color:#fff; font-size:0.75rem; font-weight:900; padding:2px 8px; border-radius:6px; z-index:5;">Cena A (Toque Aqui ou na Cena B)</span>
              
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
            <div id="cena-erros-b" style="background:var(--t-breu, #020617); border:2px solid #a855f7; border-radius:14px; padding:10px; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; overflow:hidden; user-select:none;">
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
      speak(`Dica de Nobi: procure atentamente perto de ${dica.nome}!`);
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
          <div style="display:flex; flex-direction:column; gap:6px; background:var(--t-noite, #071224); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:8px; justify-content:space-between;">
            <div>
              <div style="font-size:0.85rem; font-weight:900; color:var(--t-destaque, #38bdf8); text-transform:uppercase; margin-bottom:6px; text-align:center;">
                🔬 Experimentos
              </div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'cores' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-cartao2, #1e293b);'}" onclick="alternarAbaCiencia('cores')">
                  <span>🎨</span> <span>Mistura Cores</span>
                </button>
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'vulcao' ? 'background:#dc2626; border:2px solid #f87171;' : 'background:var(--t-cartao2, #1e293b);'}" onclick="alternarAbaCiencia('vulcao')">
                  <span>🌋</span> <span>Vulcão Lava</span>
                </button>
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'agua' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-cartao2, #1e293b);'}" onclick="alternarAbaCiencia('agua')">
                  <span>🧊</span> <span>Estados Água</span>
                </button>
                <button type="button" class="big-btn" style="padding:8px 8px; font-size:0.82rem; font-weight:800; border-radius:8px; text-align:left; display:flex; align-items:center; gap:6px; ${abaCienciaAtiva === 'ima' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-cartao2, #1e293b);'}" onclick="alternarAbaCiencia('ima')">
                  <span>🧲</span> <span>O Super Ímã</span>
                </button>
              </div>
            </div>

            <!-- NOTAS DO CIENTISTA STARK -->
            <div style="background:var(--t-breu, #020a14); border:1px solid var(--t-linha, #1e3a63); border-radius:10px; padding:8px; text-align:center;">
              <div style="font-size:0.72rem; color:var(--t-apoio, #94a3b8); font-weight:bold;">LABORATÓRIO STARK</div>
              <div style="font-size:0.75rem; color:#86efac; font-weight:800; margin-top:2px;">🧪 100% Interativo</div>
              <div style="font-size:0.68rem; color:#cbd5e1; margin-top:2px;">Aprenda ciência brincando!</div>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: EXPERIMENTO ATIVO -->
          <div style="background:var(--t-breu, #030712); border:2.5px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:10px 14px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; text-align:center; overflow-y:auto;">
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
              <div style="font-size:1.25rem; font-weight:900; color:var(--t-destaque, #38bdf8); display:flex; align-items:center; gap:6px;">
                <span>🧪 O Caldeirão Mágico de Cores</span>
              </div>
              <div id="caldeirao-instrucao" style="font-size:0.86rem; color:#fde047; font-weight:800; margin-top:2px;">
                Toque em uma poção colorida para despejar no caldeirão!
              </div>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1px solid var(--t-destaque, #38bdf8); color:#fff; padding:5px 12px; font-size:0.8rem; font-weight:800; border-radius:8px;" onclick="iniciarDesafioMagoCaldeirao()">
                🎯 Desafio do Mago
              </button>
              <button type="button" class="big-btn" style="background:var(--t-toque, #334155); border:1px solid var(--t-apagado, #64748b); color:#fff; padding:5px 12px; font-size:0.8rem; font-weight:800; border-radius:8px;" onclick="limparCaldeiraoMágico(true)">
                🧹 Limpar
              </button>
            </div>
          </div>

          <!-- ÁREA DO CALDEIRÃO VETORIAL + SLOTS DE INGREDIENTES -->
          <div style="display:flex; align-items:center; justify-content:center; gap:16px; margin:4px 0; flex-wrap:wrap;">
            
            <!-- SLOT 1 -->
            <div id="slot-cor-1" style="min-width:90px; height:64px; background:var(--t-noite, #071224); border:2px dashed var(--t-destaque, #38bdf8); border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:4px 8px; transition:all 0.2s ease;">
              <span style="font-size:1.4rem;">⚪</span>
              <span style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">1ª Cor</span>
            </div>

            <div style="font-size:1.6rem; font-weight:900; color:var(--t-destaque, #38bdf8);">+</div>

            <!-- SLOT 2 -->
            <div id="slot-cor-2" style="min-width:90px; height:64px; background:var(--t-noite, #071224); border:2px dashed var(--t-destaque, #38bdf8); border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:4px 8px; transition:all 0.2s ease;">
              <span style="font-size:1.4rem;">⚪</span>
              <span style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">2ª Cor</span>
            </div>

            <div style="font-size:1.6rem; font-weight:900; color:var(--t-destaque, #38bdf8);">=</div>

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
          <div id="caldeirao-resultado-banner" style="width:100%; min-height:44px; background:rgba(var(--t-cartao2-rgb, 30,41,59),0.7); border:2px solid var(--t-linha, #334155); border-radius:12px; padding:6px 14px; display:flex; align-items:center; justify-content:center; text-align:center; font-size:1.02rem; font-weight:900; color:#cbd5e1; box-sizing:border-box; transition:all 0.25s ease;">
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
          <div style="width:100%; background:rgba(var(--t-poco-rgb, 15,23,42),0.85); border:1px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:8px 12px; box-sizing:border-box;">
            <div style="font-size:0.78rem; font-weight:800; color:var(--t-destaque, #38bdf8); text-transform:uppercase; margin-bottom:6px; text-align:center;">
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
          s2.style.background = 'var(--t-noite, #071224)';
          s2.style.border = '2px dashed var(--t-destaque, #38bdf8)';
          s2.innerHTML = '<span style="font-size:1.4rem;">⚪</span><span style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">2ª Cor</span>';
        }
        if (liquido) liquido.setAttribute('fill', cor.bg);
        if (instrucao) instrucao.textContent = `Você adicionou ${cor.nome}! Agora toque na 2ª cor para misturar!`;
        if (banner) {
          banner.style.background = 'rgba(var(--t-cartao2-rgb, 30,41,59),0.7)';
          banner.style.borderColor = 'var(--t-linha, #334155)';
          banner.style.color = 'var(--t-apoio, #94a3b8)';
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
        s1.style.background = 'var(--t-noite, #071224)';
        s1.style.border = '2px dashed var(--t-destaque, #38bdf8)';
        s1.innerHTML = '<span style="font-size:1.4rem;">⚪</span><span style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">1ª Cor</span>';
      }
      if (s2) {
        s2.style.background = 'var(--t-noite, #071224)';
        s2.style.border = '2px dashed var(--t-destaque, #38bdf8)';
        s2.innerHTML = '<span style="font-size:1.4rem;">⚪</span><span style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); font-weight:700;">2ª Cor</span>';
      }
      if (liquido) liquido.setAttribute('fill', '#1e293b');
      if (banner) {
        banner.style.background = 'rgba(var(--t-cartao2-rgb, 30,41,59),0.7)';
        banner.style.borderColor = 'var(--t-linha, #334155)';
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
        banner.style.background = 'var(--t-cartao2, #1e3a8a)';
        banner.style.borderColor = 'var(--t-destaque, #38bdf8)';
        banner.style.color = '#fde047';
        banner.textContent = txt;
      }
      speak(`Atenção, Mago ${nomeDaCrianca()}! O seu desafio é misturar duas poções para criar a cor ${desafioCaldeiraoAtual}! Quais cores você vai misturar?`);
    }

    function renderExperimentoVulcao() {
      return `
        <div style="font-size:1.2rem; font-weight:900; color:#f97316;">🌋 O Vulcão Químico de Lava</div>
        <div style="font-size:0.85rem; color:var(--t-apoio, #94a3b8);">Clique nos 3 ingredientes ou aperte no botão vermelho para fazer o vulcão entrar em erupção!</div>

        <!-- 3 INGREDIENTES CLICÁVEIS -->
        <div style="display:flex; gap:8px; margin:8px 0; justify-content:center; flex-wrap:wrap;">
          <button type="button" class="big-btn" style="padding:8px 14px; border-radius:12px; ${ingredientesVulcao.bicarbonato ? 'background:#15803d; border:2px solid #86efac;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-apagado, #64748b);'} color:#fff; font-weight:800;" onclick="adicionarIngredienteVulcao('bicarbonato')">
            ${ingredientesVulcao.bicarbonato ? '✓ ⚪ Bicarbonato Adicionado' : '⚪ 1. Colocar Bicarbonato'}
          </button>
          <button type="button" class="big-btn" style="padding:8px 14px; border-radius:12px; ${ingredientesVulcao.corante ? 'background:#15803d; border:2px solid #86efac;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-apagado, #64748b);'} color:#fff; font-weight:800;" onclick="adicionarIngredienteVulcao('corante')">
            ${ingredientesVulcao.corante ? '✓ 🔴 Corante Adicionado' : '🔴 2. Pingar Corante'}
          </button>
          <button type="button" class="big-btn" style="padding:8px 14px; border-radius:12px; ${ingredientesVulcao.vinagre ? 'background:#15803d; border:2px solid #86efac;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-apagado, #64748b);'} color:#fff; font-weight:800;" onclick="adicionarIngredienteVulcao('vinagre')">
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
        <div style="font-size:1.2rem; font-weight:900; color:var(--t-destaque, #38bdf8);">🧊 Os 3 Estados Físicos da Água</div>
        <div style="font-size:0.9rem; color:var(--t-apoio, #94a3b8);">Altere a temperatura para ver a água se transformar!</div>

        <div style="display:flex; gap:12px; margin:14px 0;">
          <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:2px solid var(--t-destaque, #38bdf8); color:#fff; padding:10px 16px; border-radius:12px; font-weight:800;" onclick="mudarEstadoAgua('gelo')">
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
        <div style="font-size:1.2rem; font-weight:900; color:var(--t-destaque, #38bdf8);">🧲 O Super Ímã Magnético</div>
        <div style="font-size:0.9rem; color:var(--t-apoio, #94a3b8);">Aperte nos objetos para ver se o ímã atrai ou não atrai!</div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(90px, 1fr)); gap:10px; width:100%; max-width:550px; margin:14px 0;">
          <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:2px solid var(--t-apagado, #64748b); color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('prego', true)">
            🔩 Parafuso (Metal)
          </button>
          <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:2px solid var(--t-apagado, #64748b); color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('moeda', true)">
            🪙 Moeda (Metal)
          </button>
          <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:2px solid var(--t-apagado, #64748b); color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('madeira', false)">
            🪵 Madeira
          </button>
          <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:2px solid var(--t-apagado, #64748b); color:#fff; padding:10px; border-radius:12px; font-weight:800;" onclick="testarIma('borracha', false)">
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
          <div style="display:flex; flex-direction:column; gap:4px; background:var(--t-noite, #091222); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:8px; justify-content:space-between;">
            <div>
              <div style="font-size:0.85rem; font-weight:900; color:var(--t-destaque, #38bdf8); text-transform:uppercase; margin-bottom:6px; text-align:center;">
                ♟️ Peças do Reino
              </div>
              <div style="display:flex; flex-direction:column; gap:4px;">
                ${PECAS_XADREZ.map((item, idx) => `
                  <button type="button" class="big-btn" style="padding:6px 8px; border-radius:8px; display:flex; align-items:center; gap:8px; ${idx === pecaXadrezIdx ? `background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8);` : 'background:var(--t-poco, #0f172a); border:1px solid var(--t-cartao2, #1e293b);'}" onclick="selecionarPecaXadrez(${idx})">
                    <span style="font-size:1.4rem; line-height:1; color:#fff;">${item.icon}</span>
                    <span style="font-size:0.8rem; font-weight:800; color:#e2e8f0;">${item.nome.split(' ')[0]}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- BOTÕES DE CONTROLE NO PAINEL LATERAL -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:4px;">
              <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid var(--t-apagado, #64748b); color:#fff; padding:6px 8px; border-radius:8px; font-size:0.78rem; font-weight:800;" onclick="reiniciarPosicaoXadrez()">
                🔄 Voltar ao Centro
              </button>
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; padding:6px 8px; border-radius:8px; font-size:0.78rem; font-weight:900;" onclick="ouvirDicaXadrez()">
                🔊 Dica da Peça
              </button>
              <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%); border:1.5px solid #86efac; color:#fff; padding:6px 8px; border-radius:8px; font-size:0.8rem; font-weight:900;" onclick="concluirDesafioXadrez()">
                ⭐ Concluir (+2 🪙)
              </button>
            </div>
          </div>

          <!-- PALCO PRINCIPAL DIREITO: MINI-TABULEIRO 5x5 ESTILIZADO -->
          <div style="background:var(--t-breu, #030712); border:2.5px solid ${p.cor}; border-radius:14px; padding:10px 14px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:6px; box-shadow:0 0 25px ${p.cor}22;">
            
            <div>
              <div style="font-size:1.25rem; font-weight:900; color:#fff; text-align:center;">
                ${p.icon} ${p.nome} — <span style="color:#fde047;">${p.dica}</span>
              </div>
              <div style="font-size:0.85rem; color:var(--t-destaque, #38bdf8); text-align:center; margin-top:2px;">
                ${p.movimento}
              </div>
            </div>

            <!-- TABULEIRO 5x5 ESTILIZADO (52px cada casa para toque fácil) -->
            <div style="display:grid; grid-template-columns:repeat(5, 52px); grid-template-rows:repeat(5, 52px); gap:2px; background:var(--t-poco, #0f172a); padding:4px; border:2px solid var(--t-destaque, #38bdf8); border-radius:10px; user-select:none;">
              ${gerarCasasTabuleiroXadrez(p)}
            </div>

            <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8); text-align:center;">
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
          const bg = isPar ? 'var(--t-cartao2, #1e293b)' : 'var(--t-poco, #0f172a)';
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
          <div style="display:flex; flex-direction:column; gap:6px; background:var(--t-noite, #0b1322); border:1.5px solid var(--t-linha, #1e3a63); border-radius:14px; padding:8px; justify-content:space-between; overflow:hidden;">
            
            <!-- SELETOR DE MODO (ESCAVAÇÃO / MUSEU) -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px;">
              <button type="button" class="big-btn" style="padding:6px 4px; font-size:0.78rem; font-weight:900; border-radius:8px; ${modoDinoAtivo === 'escavacao' ? 'background:#b91c1c; border:1.5px solid #f87171;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-linha, #334155);'}" onclick="alternarModoDino('escavacao')">
                ⛏️ Escavar
              </button>
              <button type="button" class="big-btn" style="padding:6px 4px; font-size:0.78rem; font-weight:900; border-radius:8px; ${modoDinoAtivo === 'museu' ? 'background:#d97706; border:1.5px solid #fde047;' : 'background:var(--t-cartao2, #1e293b); border:1px solid var(--t-linha, #334155);'}" onclick="alternarModoDino('museu')">
                🏛️ Museu
              </button>
            </div>

            ${modoDinoAtivo === 'escavacao' ? `
              <!-- FERRAMENTAS DE PALEONTOLOGIA -->
              <div style="background:var(--t-noite, #07101f); border:1px solid var(--t-cartao2, #1e293b); border-radius:8px; padding:4px 6px; display:flex; align-items:center; justify-content:space-between;">
                <span style="font-size:0.7rem; color:var(--t-apoio, #94a3b8); font-weight:bold;">Ferramenta:</span>
                <div style="display:flex; gap:3px;">
                  <button type="button" class="big-btn" style="padding:3px 6px; font-size:0.8rem; border-radius:6px; ${ferramentaDinoAtiva === 'martelo' ? 'background:#b45309; border:1.5px solid #fde047;' : 'background:var(--t-poco, #0f172a);'}" onclick="alternarFerramentaDino('martelo')" title="Martelo">🔨</button>
                  <button type="button" class="big-btn" style="padding:3px 6px; font-size:0.8rem; border-radius:6px; ${ferramentaDinoAtiva === 'pincel' ? 'background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8);' : 'background:var(--t-poco, #0f172a);'}" onclick="alternarFerramentaDino('pincel')" title="Pincel">🖌️</button>
                  <button type="button" class="big-btn" style="padding:3px 6px; font-size:0.8rem; border-radius:6px; ${ferramentaDinoAtiva === 'lupa' ? 'background:#15803d; border:1.5px solid #86efac;' : 'background:var(--t-poco, #0f172a);'}" onclick="alternarFerramentaDino('lupa')" title="Lupa">🔍</button>
                </div>
              </div>
            ` : ''}

            <!-- LISTA DE TODOS OS DINOSSAUROS EM CARDS VERTICAIS -->
            <div style="display:flex; flex-direction:column; gap:4px; overflow-y:auto; flex:1; padding-right:2px; scrollbar-width:thin;">
              ${BANCO_DINOSSAUROS.map((item, idx) => {
                const isSel = idx === dinoIdx;
                return `
                  <button type="button" class="big-btn" style="padding:5px 8px; border-radius:8px; display:flex; align-items:center; justify-content:space-between; ${isSel ? 'background:linear-gradient(135deg, #7f1d1d, #991b1b); border:1.5px solid #ef4444;' : 'background:var(--t-poco, #0f172a); border:1px solid var(--t-cartao2, #1e293b);'}" onclick="selecionarDino(${idx})">
                    <div style="display:flex; align-items:center; gap:6px;">
                      <span style="font-size:1.15rem; line-height:1;">${item.icon}</span>
                      <span style="font-size:0.75rem; font-weight:800; color:#fff;">${item.rotulo}</span>
                    </div>
                    <span style="font-size:0.68rem; color:${isSel ? '#fde047' : 'var(--t-apoio, #94a3b8)'}; font-weight:bold;">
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
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; padding:5px 8px; font-size:0.75rem; font-weight:800; border-radius:8px;" onclick="speak('${escapeJs(d.curiosidade)}')">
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
                    <span style="background:var(--t-cartao2, #1e293b); color:#cbd5e1; padding:2px 8px; border-radius:999px; font-size:0.7rem; font-weight:800;">🥩 ${d.dieta}</span>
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
                  <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1px solid var(--t-borda, #475569); color:#cbd5e1; padding:6px 10px; border-radius:8px; font-weight:800; font-size:0.8rem;" onclick="blocosDinoEscavadosSet.clear(); const b = document.querySelector('.modal-body'); if (b) renderDinosaurFossilsBody(b);">
                    🔄 Re-escavar
                  </button>
                </div>

              </div>
            ` : `
              <!-- MODO GALERIA DO MUSEU STARK -->
              <div style="background:radial-gradient(circle at center, var(--t-poco, #0f172a) 0%, var(--t-breu, #020617) 100%); border:2.5px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:10px 16px; flex:1; display:flex; flex-direction:column; align-items:center; justify-content:space-between; text-align:center; box-shadow:0 0 25px rgba(var(--t-brilho, 56,189,248),0.25);">
                
                <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                  <span style="background:var(--t-cor, #0284c7); color:#fff; font-size:0.72rem; font-weight:900; padding:2px 10px; border-radius:999px;">🏛️ EXPOSIÇÃO PALEONTOLÓGICA OFICIAL</span>
                  <div style="font-size:1.4rem; font-weight:900; color:#fff;">${d.icon} ${d.nome}</div>
                </div>

                <!-- IMAGEM HD DO MUSEU -->
                <div style="display:flex; justify-content:center; align-items:center; max-height:160px; width:100%; margin:2px 0;">
                  <img src="${getDinoImgSrc(d.img)}" style="max-height:155px; width:auto; max-width:90%; border-radius:12px; object-fit:contain; border:2px solid var(--t-destaque, #38bdf8); box-shadow:0 0 25px rgba(var(--t-brilho, 56,189,248),0.3);" alt="${d.nome}">
                </div>

                <!-- DADOS CIENTÍFICOS DO MUSEU EM 3 CARDS -->
                <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; width:100%; max-width:580px;">
                  <div style="background:var(--t-noite, #071224); border:1px solid var(--t-borda, #1e3a8a); border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.65rem; color:var(--t-apoio, #94a3b8); font-weight:bold;">PERÍODO</div>
                    <div style="font-size:0.75rem; font-weight:900; color:var(--t-destaque, #38bdf8);">${d.periodo}</div>
                  </div>
                  <div style="background:var(--t-noite, #071224); border:1px solid var(--t-borda, #1e3a8a); border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.65rem; color:var(--t-apoio, #94a3b8); font-weight:bold;">ALIMENTAÇÃO</div>
                    <div style="font-size:0.75rem; font-weight:900; color:#22c55e;">${d.dieta}</div>
                  </div>
                  <div style="background:var(--t-noite, #071224); border:1px solid var(--t-borda, #1e3a8a); border-radius:8px; padding:4px 6px;">
                    <div style="font-size:0.65rem; color:var(--t-apoio, #94a3b8); font-weight:bold;">PORTE</div>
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
                  <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1.5px solid var(--t-destaque, #38bdf8); color:#fff; padding:6px 16px; font-size:0.85rem; font-weight:900; border-radius:8px;" onclick="speak('${escapeJs(d.curiosidade)}')">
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


    // NOVO JOGO 1 (Continhas +, -, ×, ÷): agora em static/mobile/continhas.js (leitor de dedos: leitor_dedos.js)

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
          <div style="background:var(--t-breu, #020a14); border:2.5px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; flex:1;">
            <div style="font-size:0.85rem; font-weight:800; color:var(--t-apoio, #94a3b8); text-transform:uppercase; letter-spacing:1px;">
              📦 Item para reciclar:
            </div>

            <div style="font-size:3.5rem; line-height:1; filter:drop-shadow(0 4px 12px rgba(var(--t-brilho, 56,189,248),0.4)); animation:pulseMic 1.8s infinite ease-in-out;">
              ${item.emoji}
            </div>

            <div style="font-size:1.35rem; font-weight:900; color:#fde047;">
              ${item.nome}
            </div>

            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); font-size:0.82rem; padding:4px 12px; border-radius:8px;" onclick="speak('${item.nome}! Em qual lixeira colorida ele deve entrar?')">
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
    // MODAL: MONTE O PRATO COLORIDO & SUPERPODERES DAS CORES
    // =========================================================================
    let pratoSelecionados = [];

    async function abrirPratoColorido() {
      const body = openModal('🍽️ MONTE O PRATO DOS SUPERPODERES!');
      playTone(523, 90);
      pratoSelecionados = [];
      body.innerHTML = `
        <div style="font-size:1.05rem; color:#fde047; font-weight:800; margin-bottom:10px; text-align:center;">
          Escolha até 4 alimentos saudáveis para dar superpoderes ao seu corpo e para Nobi!
        </div>
        <div id="prato-alimentos-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:10px; margin-bottom:14px;">
          Carregando alimentos...
        </div>
        <div style="background:var(--t-cartao, #0b1d36); border:2px dashed var(--t-destaque, #38bdf8); border-radius:14px; padding:12px; margin-bottom:12px; text-align:center;">
          <div style="font-size:0.95rem; color:var(--t-destaque, #38bdf8); font-weight:800;">SEU PRATO:</div>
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
              <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8);">${f.superpoder}</div>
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
          <div style="display:flex; gap:8px; justify-content:space-between; align-items:center; background:var(--t-noite, #071326); border:1.5px solid var(--t-linha, #1e3a63); border-radius:12px; padding:6px 10px;">
            <div style="display:flex; gap:6px;">
              <button type="button" class="big-btn" id="btn-submodo-formas" style="padding:6px 14px; font-size:0.85rem; font-weight:900; background:${modoFormasAtual === 'formas' ? 'var(--t-cor, #0284c7)' : 'var(--t-cartao2, #1e293b)'}; border:2px solid ${modoFormasAtual === 'formas' ? 'var(--t-neon, #00f0ff)' : 'var(--t-toque, #334155)'};" onclick="alternarSubModoFormas('formas')">
                🎯 Identificar Formas
              </button>
              <button type="button" class="big-btn" id="btn-submodo-tangram" style="padding:6px 14px; font-size:0.85rem; font-weight:900; background:${modoFormasAtual === 'tangram' ? '#7c3aed' : 'var(--t-cartao2, #1e293b)'}; border:2px solid ${modoFormasAtual === 'tangram' ? '#a78bfa' : 'var(--t-toque, #334155)'};" onclick="alternarSubModoFormas('tangram')">
                🧩 Tangram Magnético
              </button>
            </div>
            <span style="font-size:0.8rem; font-weight:800; color:var(--t-destaque, #38bdf8);">Creative Coding 2D (60 FPS)</span>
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
          <!-- TOPO: INSTRUÇÃO DO Nobi EM DESTAQUE -->
          <div style="background:linear-gradient(135deg, var(--t-cartao, #0f213d) 0%, var(--t-noite, #081426) 100%); border:2px solid var(--t-destaque, #38bdf8); border-radius:14px; padding:8px 14px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:2.4rem; animation:pulseMic 1.4s infinite;">🔷</span>
              <div>
                <div style="font-size:0.75rem; font-weight:800; color:var(--t-destaque, #38bdf8); text-transform:uppercase;">MISSÃO DO Nobi:</div>
                <div style="font-size:1.2rem; font-weight:900; color:#fde047;">
                  Toque no <span style="color:#ffffff; text-decoration:underline;">${formasAlvoAtual.forma} ${formasAlvoAtual.cor}</span>!
                </div>
              </div>
            </div>
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); padding:6px 12px; font-size:0.85rem;" onclick="speak('${escapeJs(promptFala)}')">
              🔊 Ouvir
            </button>
          </div>

          <!-- GRID 2x2 TÁTIL COM 4 FORMAS GRANDES -->
          <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;" id="formas-grid">
            ${opcoes.map((item, idx) => `
              <button type="button" class="big-btn" id="btn-forma-${idx}" style="background:var(--t-poco, #0b192e); border:3px solid var(--t-linha, #334155); border-radius:16px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; cursor:pointer; padding:8px; box-sizing:border-box;" onclick="responderFormaCor('${item.id}', 'btn-forma-${idx}')">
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
          <div style="background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:10px; padding:4px 12px; display:flex; justify-content:space-between; align-items:center;">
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
            btn.style.borderColor = 'var(--t-linha, #334155)';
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
          <div style="background:linear-gradient(135deg, var(--t-poco, #09192f) 0%, var(--t-breu, #030712) 100%); border:1.5px solid #7c3aed; border-radius:12px; padding:6px 12px; display:flex; justify-content:space-between; align-items:center;">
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
              <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); border:1px solid var(--t-destaque, #38bdf8); padding:5px 10px; font-size:0.8rem; font-weight:800;" onclick="proximaFiguraTangram()">
                ✨ Próxima Figura
              </button>
            </div>
          </div>

          <!-- ÁREA DO CANVAS INTERATIVO 2D (520x260) -->
          <div style="flex:1; background:var(--t-breu, #020617); border:2px solid var(--t-linha, #1e3a63); border-radius:14px; position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center;">
            <canvas id="tangram-canvas" width="540" height="260" style="width:100%; height:100%; object-fit:contain; cursor:pointer; touch-action:none;"></canvas>
            <div id="tangram-win-overlay" style="display:none; position:absolute; top:0; right:0; bottom:0; left:0; background:rgba(var(--t-breu-rgb, 2,6,23),0.85); flex-direction:column; align-items:center; justify-content:center; gap:8px; border-radius:14px;">
              <div style="font-size:3.2rem; animation:pulse 0.8s infinite;">🌟 🏆 🌟</div>
              <div style="font-size:1.4rem; font-weight:900; color:#facc15;">MUITO BEM, CAMPEÃO!</div>
              <div style="font-size:0.95rem; color:var(--t-clarinho, #bae6fd);">Figura concluída com encaixe magnético perfeito! +10 Moedas de Ouro!</div>
              <button type="button" class="big-btn" style="background:#10b981; padding:8px 18px; font-size:0.95rem; margin-top:6px;" onclick="proximaFiguraTangram()">
                Próxima Figura ➡️
              </button>
            </div>
          </div>

          <!-- DICA INFERIOR -->
          <div style="background:var(--t-noite, #071224); border:1px solid var(--t-cartao2, #1e293b); border-radius:10px; padding:4px 12px; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.8rem; color:var(--t-apoio, #94a3b8); font-weight:800;">
              💡 Arraste as peças coloridas até a silhueta central pontilhada!
            </span>
            <span id="tangram-status-txt" style="font-size:0.82rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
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
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--t-poco, #0b192e); border:2px solid #f59e0b; border-radius:14px; padding:8px 16px;">
              <span style="font-weight:900; color:#fde047; font-size:1.05rem;">📦 O QUE TEM DENTRO DO BAÚ MÁGICO?</span>
              <span style="font-size:0.85rem; color:var(--t-clarinho, #bae6fd); font-weight:700;">Repetição Espaçada Inteligente</span>
            </div>

            <!-- ÁREA DO JOGO LEITNER (ZERO SCROLL) -->
            <div id="cognicao-game-area" style="flex:1; min-height:300px; display:flex; flex-direction:column; align-items:center; justify-content:center;">
              <div style="font-size:1.15rem; color:#cbd5e1; text-align:center;">
                Carregando o Baú de Conhecimento de Nobi...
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
      const body = openModal('📦 BAÚ DO CONHECIMENTO & MEMÓRIA DO Nobi');
      playTone(523, 90);
      body.innerHTML = `
        <div style="display:flex; gap:10px; margin-bottom:12px;">
          <button type="button" class="big-btn active" id="btn-tab-leitner" style="flex:1; background:#7c3aed; padding:10px; font-size:1.05rem;" onclick="carregarJogoLeitner()">
            📦 Baú do Conhecimento (Figurinhas & Animais)
          </button>
          <button type="button" class="big-btn" id="btn-tab-semaforo" style="flex:1; background:var(--t-cor, #0284c7); padding:10px; font-size:1.05rem;" onclick="carregarJogoSemaforo()">
            🟢🔴 Desafio do Semáforo (Paciência)
          </button>
        </div>
        <div id="cognicao-game-area" style="min-height:260px; display:flex; flex-direction:column; align-items:center; justify-content:center;">
          <div style="font-size:1.1rem; color:#cbd5e1; text-align:center;">
            Carregando o Baú de Conhecimento de Nobi...
          </div>
        </div>
      `;
      carregarJogoLeitner();
    }

    async function carregarJogoSemaforo() {
      const tabS = document.getElementById('btn-tab-semaforo');
      const tabL = document.getElementById('btn-tab-leitner');
      if (tabS) tabS.style.border = '2px solid var(--t-neon, #00f0ff)';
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
      if (tabL) tabL.style.border = '2px solid var(--t-neon, #00f0ff)';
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
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%; max-width:540px; margin-bottom:8px; background:var(--t-poco, #0b192e); border:2px solid #f59e0b; border-radius:12px; padding:6px 14px;">
            <div style="font-size:0.95rem; color:#fde047; font-weight:900;">${caixaNome}</div>
            <div style="display:flex; gap:6px;">
              <span style="font-size:0.85rem; padding:3px 8px; border-radius:6px; background:${card.caixa >= 1 ? '#059669' : 'var(--t-toque, #334155)'}; color:#fff; font-weight:800;">Caixa 1</span>
              <span style="font-size:0.85rem; padding:3px 8px; border-radius:6px; background:${card.caixa >= 2 ? '#0284c7' : '#334155'}; color:#fff; font-weight:800;">Caixa 2</span>
              <span style="font-size:0.85rem; padding:3px 8px; border-radius:6px; background:${card.caixa >= 3 ? '#d97706' : 'var(--t-toque, #334155)'}; color:#fff; font-weight:800;">Caixa 3</span>
            </div>
          </div>

          <!-- PERGUNTA GRANDE FALADA PELO Nobi -->
          <div style="background:var(--t-noite, #071224); border:2px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:10px 16px; margin-bottom:12px; width:100%; max-width:540px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:6px;">
            <div style="font-size:1.3rem; font-weight:900; color:#ffffff; line-height:1.3;" id="leitner-pergunta-txt">
              ${card.pergunta}
            </div>
            <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); font-size:0.9rem; padding:4px 14px; margin-top:2px;" onclick="speak('${escapeJs(card.pergunta)}')">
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
                <button type="button" class="big-btn leitner-opt-card" id="leitner-opt-${idx}" style="background:var(--t-cartao, #0f213d); border:3px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:12px 8px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; cursor:pointer; transition:all 0.15s ease;" onclick="responderLeitner(${card.id}, '${escapeJs(op)}', 'leitner-opt-${idx}')">
                  <span style="font-size:3.6rem; line-height:1; filter:drop-shadow(0 2px 8px rgba(var(--t-neon-rgb, 0,240,255),0.4));">${emoji}</span>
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
          <div style="color:var(--t-destaque, #38bdf8); text-align:center; padding:30px; font-size:1.2rem; font-weight:900;">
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
          <div style="background:${eventoHoje ? 'linear-gradient(135deg, var(--t-toque, #1e3a8a) 0%, var(--t-cartao2, #172554) 100%)' : 'var(--t-poco, #09192f)'}; border:2px solid ${eventoHoje ? '#facc15' : 'var(--t-toque, #1e3a63)'}; border-radius:14px; padding:8px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:2rem;">${eventoHoje ? '🎉' : '📅'}</span>
              <div>
                <div style="font-size:0.95rem; font-weight:900; color:#fde047;">
                  ${eventoHoje ? `HOJE É DIA DE FESTA: ${eventoHoje.titulo}!` : 'Calendário Oficial de Festas do Nosso Brasil'}
                </div>
                <div style="font-size:0.8rem; color:var(--t-clarinho, #bae6fd);">
                  ${eventoHoje ? eventoHoje.mensagem_jarvis : 'Descubra a história e a alegria de cada época especial do ano com Nobi!'}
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
                <div class="data-festa-card" onclick="ouvirDataComemorativa(${item.id})" style="background:linear-gradient(145deg, var(--t-cartao, #0d1e38) 0%, var(--t-noite, #061122) 100%); border:2px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:10px 14px; display:flex; align-items:center; gap:12px; cursor:pointer; box-shadow:0 4px 16px rgba(0,0,0,0.4); box-sizing:border-box;">
                  <div style="font-size:3rem; min-width:55px; text-align:center;">${ico}</div>
                  <div style="flex:1; min-width:0;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; margin-bottom:2px;">
                      <span style="background:var(--t-cartao2, #1e293b); color:var(--t-destaque, #38bdf8); font-size:0.75rem; font-weight:900; padding:2px 8px; border-radius:999px;">
                        ${item.dia} de ${nomesMeses[item.mes] || ''}
                      </span>
                      <span style="font-size:0.75rem; color:#fde047; font-weight:800;">🪙 +${item.recompensa_fichas}</span>
                    </div>
                    <div style="font-size:1.05rem; font-weight:900; color:#ffffff; line-height:1.2; margin-bottom:2px;">
                      ${item.titulo}
                    </div>
                    <div style="font-size:0.78rem; color:var(--t-apoio, #94a3b8); line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
                      ${item.mensagem_jarvis}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <!-- RODAPÉ TÁTIL DE PAGINAÇÃO -->
          <div style="display:flex; align-items:center; justify-content:space-between; background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:14px; padding:8px 14px;">
            <button type="button" class="big-btn" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569); padding:8px 18px; font-size:0.95rem; font-weight:900;" onclick="mudarPaginaDatas(-1)">
              ◀ Datas Anteriores
            </button>
            <span style="font-size:0.95rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
              Página ${paginaDatasAtual} de ${totalPags} • (${todasDatasComemorativas.length} Datas)
            </span>
            <button type="button" class="big-btn" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); padding:8px 18px; font-size:0.95rem; font-weight:900;" onclick="mudarPaginaDatas(1)">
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
    // MODAL: LOJA DO TESOURO & ARMÁRIO VESTÍVEL DO Nobi (PAGINADO & ZERO SCROLL)
    // =========================================================================
    let abaLojaAtiva = 'armario';
    let paginaArmarioAtual = 1;
    let paginaTesouroRealAtual = 1;
    const ITENS_POR_PAGINA_LOJA = 4;

    async function abrirLojaTesouro(aba = 'armario') {
      abaLojaAtiva = aba;
      pushModalScreen('🏪 LOJA DO TESOURO & ARMÁRIO DO Nobi', async (body) => {
        playTone(523, 90);

        body.innerHTML = `
          <div id="loja-modal-root" style="display:flex; flex-direction:column; height:100%; max-height:calc(100vh - 72px); justify-content:space-between; gap:10px; box-sizing:border-box; overflow:hidden;">
            
            <!-- TOPO: SALDO E ABAS DE NAVEGAÇÃO -->
            <div style="display:flex; flex-direction:column; gap:8px;">
              <div class="loja-saldo-banner" style="display:flex; justify-content:space-between; align-items:center; background:var(--t-cartao, #0b1d36); border:2px solid #f59e0b; border-radius:14px; padding:8px 16px;">
                <span style="font-weight:900; color:#fde047; font-size:1.05rem;">SEU SALDO ATUAL:</span>
                <span style="font-weight:900; color:#fde047; font-size:1.3rem;">⭐ <span id="loja-saldo-display">...</span> Moedas</span>
              </div>

              <div class="loja-tabs-row" style="display:flex; gap:8px;">
                <button type="button" id="tab-btn-armario" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; ${abaLojaAtiva === 'armario' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-neon, #00f0ff);' : 'background:var(--t-cartao2, #1e293b); opacity:0.8;'}" onclick="trocarAbaLoja('armario')">
                  👔 Armário de Nobi (Vestir/Tirar)
                </button>
                <button type="button" id="tab-btn-quartos" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; ${abaLojaAtiva === 'quartos' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-neon, #00f0ff);' : 'background:var(--t-cartao2, #1e293b); opacity:0.8;'}" onclick="trocarAbaLoja('quartos')">
                  🏠 Quartos de Nobi
                </button>
                <button type="button" id="tab-btn-real" class="big-btn" style="flex:1; padding:8px 12px; font-size:0.95rem; font-weight:900; ${abaLojaAtiva === 'real' ? 'background:var(--t-cor, #0284c7); border:2px solid var(--t-neon, #00f0ff);' : 'background:var(--t-cartao2, #1e293b); opacity:0.8;'}" onclick="trocarAbaLoja('real')">
                  🎁 Tesouro Real com a Família
                </button>
              </div>
            </div>

            <!-- ÁREA CENTRAL DE CONTEÚDO (GRID 2x2, ZERO SCROLL) -->
            <div id="loja-conteudo-aba" style="flex:1; min-height:280px; display:flex; flex-direction:column; justify-content:space-between; gap:8px;">
              <div style="color:var(--t-apoio, #94a3b8); padding:20px; text-align:center;">Carregando itens...</div>
            </div>

          </div>
        `;

        await carregarConteudoAbaLoja();
      }, true);
    }

    function trocarAbaLoja(aba) {
      abaLojaAtiva = aba;
      playTone(587, 70);
      ['armario', 'quartos', 'real'].forEach(a => {
        const b = document.getElementById('tab-btn-' + a);
        if (!b) return;
        b.style.background = a === aba ? 'var(--t-cor, #0284c7)' : 'var(--t-cartao2, #1e293b)';
        b.style.border = a === aba ? '2px solid var(--t-neon, #00f0ff)' : 'none';
        b.style.opacity = a === aba ? '1' : '0.8';
      });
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

        if (abaLojaAtiva !== 'real') {
          const soQuartos = abaLojaAtiva === 'quartos';
          const resAcc = await fetch('/api/pet/acessorios');
          const dataAcc = await resAcc.json();
          const lista = (dataAcc.acessorios || []).filter(x => (x.categoria === 'tema') === soQuartos);
          const atual = dataAcc.acessorio_atual;
          const quartoEmUso = soQuartos && lista.find(x => x.equipado == 1);

          const totalPags = Math.max(1, Math.ceil(lista.length / ITENS_POR_PAGINA_LOJA));
          if (paginaArmarioAtual > totalPags) paginaArmarioAtual = 1;
          if (paginaArmarioAtual < 1) paginaArmarioAtual = totalPags;

          const inicio = (paginaArmarioAtual - 1) * ITENS_POR_PAGINA_LOJA;
          const itensPagina = lista.slice(inicio, inicio + ITENS_POR_PAGINA_LOJA);

          container.innerHTML = `
            <!-- BOTÃO DE REMOVER TODOS OS ACESSÓRIOS DO ROBÔ EM DESTAQUE -->
            <div class="loja-action-bar" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span style="font-size:0.9rem; color:var(--t-destaque, #38bdf8); font-weight:800;">
                ${soQuartos ? '✨ Toque para comprar ou trocar o quarto de Nobi:' : '✨ Toque para comprar, vestir ou tirar itens do seu robô:'}
              </span>
              ${soQuartos && !quartoEmUso ? '' : `<button type="button" class="big-btn" style="background:#ef4444; border:1.5px solid #fca5a5; font-size:0.85rem; padding:6px 14px; font-weight:900;" onclick="${soQuartos ? `desequiparAcessorioArmario('${quartoEmUso.id}', '${quartoEmUso.nome}')` : 'desequiparTodosAcessorios()'}">
                ${soQuartos ? '🏠 TIRAR O QUARTO' : '🚫 TIRAR ACESSÓRIOS DO Nobi'}
              </button>`}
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
                    <button type="button" class="big-btn" style="background:linear-gradient(135deg, #10b981, #059669); border:1.5px solid #34d399; width:100%; font-size:0.88rem; padding:6px 10px; font-weight:900;" onclick="comprarAcessorioArmario('${item.id}', '${item.nome}', '${item.icone || '🔋'}', this)">
                      ⚡ Recarregar Nobi (💰 ${item.custo_fichas})
                    </button>
                  `;
                } else if (!isComprado) {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:#10b981; width:100%; font-size:0.88rem; padding:6px 10px;" onclick="comprarAcessorioArmario('${item.id}', '${item.nome}', '🔋', this)">
                      💰 Comprar (${item.custo_fichas} moedas)
                    </button>
                  `;
                } else if (isEquipado) {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:#f97316; width:100%; font-size:0.88rem; padding:6px 10px;" onclick="desequiparAcessorioArmario('${item.id}', '${item.nome}')">
                      ✖️ ${item.categoria === 'tema' ? 'Tirar o quarto' : 'Tirar de Nobi'}
                    </button>
                  `;
                } else {
                  btnHtml = `
                    <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); width:100%; font-size:0.88rem; padding:6px 10px;" onclick="equiparAcessorioArmario('${item.id}', '${item.nome}')">
                      ✨ ${item.categoria === 'tema' ? 'Usar este quarto' : 'Vestir em Nobi'}
                    </button>
                  `;
                }

                return `
                  <div class="toy-card" style="flex-direction:row; padding:10px 14px; align-items:center; gap:12px; border-color:${isEquipado ? '#facc15' : 'var(--t-toque, #334155)'}; position:relative; box-sizing:border-box;">
                    ${isEquipado ? '<span style="position:absolute; top:6px; right:8px; background:#facc15; color:var(--t-poco, #0f172a); font-size:0.7rem; font-weight:900; padding:2px 6px; border-radius:999px;">' + (soQuartos ? '⭐ EM USO' : '⭐ VESTIDO') + '</span>' : badgeCategoria}
                    ${soQuartos ? `<img src="/static/mobile/quartos/${encodeURIComponent(item.id)}.svg" alt="" style="width:44%; height:100%; max-height:168px; object-fit:cover; border-radius:10px;" />`
                      : `<div style="font-size:2.8rem; min-width:50px; text-align:center;">${item.icone}</div>`}
                    <div style="flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:3px;">
                      <div style="font-size:1.02rem; font-weight:900; color:#fff;">${item.nome}</div>
                      <div style="font-size:0.76rem; color:var(--t-apoio, #94a3b8); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${item.descricao}</div>
                      ${btnHtml}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <!-- RODAPÉ TÁTIL DE PAGINAÇÃO DO ARMÁRIO (com uma página só, não aparece) -->
            <div class="loja-pagination-bar" style="display:${totalPags > 1 ? 'flex' : 'none'}; align-items:center; justify-content:space-between; background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:6px 14px;">
              <button type="button" class="big-btn loja-page-prev" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569); padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaArmario(-1)">
                ◀ Itens Anteriores
              </button>
              <span class="loja-page-info" style="font-size:0.92rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
                Página ${paginaArmarioAtual} de ${totalPags} • (${lista.length} Acessórios)
              </span>
              <button type="button" class="big-btn loja-page-next" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaArmario(1)">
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
          if (paginaTesouroRealAtual < 1) paginaTesouroRealAtual = totalPags;

          const inicio = (paginaTesouroRealAtual - 1) * ITENS_POR_PAGINA_LOJA;
          const itensPagina = listaReal.slice(inicio, inicio + ITENS_POR_PAGINA_LOJA);

          container.innerHTML = `
            <!-- BOTÃO DE REMOVER ACESSÓRIOS DO ROBÔ TAMBÉM NO TESOURO REAL -->
            <div class="loja-action-bar" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span style="font-size:0.9rem; color:#fde047; font-weight:800;">
                🎁 Troque suas moedas por privilégios com o papai e a mamãe:
              </span>
              <button type="button" class="big-btn" style="background:#ef4444; border:1.5px solid #fca5a5; font-size:0.85rem; padding:6px 14px; font-weight:900;" onclick="desequiparTodosAcessorios()">
                🚫 TIRAR ACESSÓRIOS DO Nobi
              </button>
            </div>

            <!-- GRID 2x2: 4 ITENS POR TELA (ZERO SCROLL) -->
            <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:10px; flex:1;" id="tesouro-grid">
              ${itensPagina.map(item => `
                <div class="toy-card" style="flex-direction:row; padding:10px 14px; align-items:center; gap:12px; box-sizing:border-box;">
                  <div style="font-size:2.8rem; min-width:50px; text-align:center;">${item.icone}</div>
                  <div style="flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:3px;">
                    <div style="font-size:1.02rem; font-weight:900; color:#fff;">${item.titulo}</div>
                    <div style="font-size:0.76rem; color:var(--t-apoio, #94a3b8); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${item.descricao}</div>
                    <button type="button" class="big-btn" style="background:var(--t-cor, #0284c7); width:100%; font-size:0.88rem; padding:6px 10px;" onclick="resgatarItemLoja('${item.id}', this)">
                      Resgatar por ⭐ ${item.custo_fichas}
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- RODAPÉ TÁTIL DE PAGINAÇÃO DO TESOURO REAL -->
            <div class="loja-pagination-bar" style="display:flex; align-items:center; justify-content:space-between; background:var(--t-noite, #071224); border:1.5px solid var(--t-cartao2, #1e293b); border-radius:12px; padding:6px 14px;">
              <button type="button" class="big-btn loja-page-prev" style="background:var(--t-cartao2, #1e293b); border:1.5px solid var(--t-borda, #475569); padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaTesouroReal(-1)">
                ◀ Vales Anteriores
              </button>
              <span class="loja-page-info" style="font-size:0.92rem; font-weight:900; color:var(--t-destaque, #38bdf8);">
                Página ${paginaTesouroRealAtual} de ${totalPags} • (${listaReal.length} Recompensas)
              </span>
              <button type="button" class="big-btn loja-page-next" style="background:linear-gradient(135deg, var(--t-cor, #0284c7), var(--t-cor2, #0369a1)); border:1.5px solid var(--t-destaque, #38bdf8); padding:6px 16px; font-size:0.92rem;" onclick="mudarPaginaTesouroReal(1)">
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
          body: JSON.stringify({ so_roupa: true }) // o quarto comprado fica: ele tem a aba dele
        });
        atualizarAcessorioVisual((await res.json()).acessorios);
        showToast('Robô Nobi agora está sem nenhum acessório!');
        speak(`Prontinho, ${nomeDaCrianca()}! Tirei todos os acessórios de Nobi!`);
        carregarConteudoAbaLoja();
      } catch (e) {}
    }

    function animarJarvisComendoConsumivel(itemId, nome, icone) {
      return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.id = 'jarvis-eating-overlay';
        overlay.style.cssText = `
          position: absolute; top: 0; right: 0; bottom: 0; left: 0; background: rgba(var(--t-breu-rgb, 3, 7, 18), 0.94);
          backdrop-filter: blur(12px); z-index: 1000;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          padding: 20px; text-align: center; border-radius: 16px;
        `;

        overlay.innerHTML = `
          <div style="position:relative; width:220px; height:200px; display:flex; align-items:center; justify-content:center;">
            <!-- Aura de Pulso Quântico -->
            <div id="jarvis-eat-aura" style="position:absolute; width:160px; height:160px; border-radius:50%; background:radial-gradient(circle, rgba(var(--t-neon-rgb, 0,240,255),0.45) 0%, rgba(var(--t-neon-rgb, 0,240,255),0) 70%); animation:pulse 1s infinite;"></div>
            
            <!-- Mascote Nobi em Destaque -->
            <div style="font-size: 5.5rem; filter: drop-shadow(0 0 25px var(--t-neon, #00f0ff)); transition: transform 0.3s;" id="jarvis-eat-robot">
              🤖
            </div>

            <!-- Ícone da Energia Voando até Nobi -->
            <div id="jarvis-eat-food" style="position:absolute; font-size: 3.4rem; top:-25px; right:15px; filter: drop-shadow(0 0 15px #facc15); transition: all 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);">
              ${icone || '🔋'}
            </div>

            <!-- Faíscas e Relâmpagos Neon -->
            <div id="jarvis-eat-sparks" style="position:absolute; font-size:2.4rem; opacity:0; transition: opacity 0.3s;">
              ⚡✨⚡
            </div>
          </div>

          <div style="margin-top:14px;">
            <div style="font-size:1.35rem; font-weight:900; color:var(--t-neon, #00f0ff); text-transform:uppercase; letter-spacing:1px;" id="jarvis-eat-title">
              ⚡ RECARGA DE ENERGIA STARK...
            </div>
            <div style="font-size:1rem; font-weight:800; color:#fde047; margin-top:4px;" id="jarvis-eat-desc">
              Consumindo ${nome}!
            </div>
          </div>

          <!-- Barra de Bateria Subindo para 100% -->
          <div style="width:260px; height:22px; background:var(--t-poco, #0f172a); border:2px solid var(--t-neon, #00f0ff); border-radius:12px; margin-top:14px; overflow:hidden; position:relative;">
            <div id="jarvis-eat-bar" style="width:25%; height:100%; background:linear-gradient(90deg, var(--t-destaque, #38bdf8), #10b981); transition:width 1.1s ease-out;"></div>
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

    async function comprarAcessorioArmario(itemId, nome, icone = '🔋', btn = null) {
      const botao = btn || (typeof event !== 'undefined' && event && (event.currentTarget || (event.target && event.target.closest && event.target.closest('button')))) || null;
      if (botao && botao.disabled) return;
      if (botao) botao.disabled = true;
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
          atualizarAcessorioVisual(d.acessorios);
          atualizarPoteVisual();
          if (d.comida || d.tipo === 'comida') {
            await animarJarvisComendoConsumivel(itemId, nome, icone);
          } else {
            speak(itemId.startsWith('tema_quarto_') ? `Uau, ${nomeDaCrianca()}! Adorei o meu quarto novo!`
              : `Uau, ${nomeDaCrianca()}! Eu adorei o ${nome}! Ficou incrível em mim!`);
          }
          await carregarConteudoAbaLoja();
        } else {
          showToast(d.mensagem, true);
          speak(d.mensagem);
        }
      } catch (e) {} finally {
        if (botao) botao.disabled = false;
      }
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
          atualizarAcessorioVisual(d.acessorios);
          speak(itemId.startsWith('tema_quarto_') ? `Prontinho, ${nomeDaCrianca()}! Olha o meu quarto! O que achou?`
            : `Prontinho, ${nomeDaCrianca()}! Já vesti o ${nome}! O que achou?`);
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
          atualizarAcessorioVisual(d.acessorios);
          speak(`Tirei o ${nome} e guardei no meu armário, ${nomeDaCrianca()}!`);
          await carregarConteudoAbaLoja();
        }
      } catch (e) {}
    }

    async function resgatarItemLoja(itemId, btn = null) {
      const botao = btn || (typeof event !== 'undefined' && event && (event.currentTarget || (event.target && event.target.closest && event.target.closest('button')))) || null;
      if (botao && botao.disabled) return;
      if (botao) botao.disabled = true;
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
      } catch (e) {} finally {
        if (botao) botao.disabled = false;
      }
    }

    // =========================================================================
    // MODAL: CLIMA & AS 4 ESTAÇÕES DO ANO
    // =========================================================================
    async function abrirModalEstacoes() {
      const body = openModal('🌤️ CLIMA & AS 4 ESTAÇÕES');
      playTone(523, 90);
      body.innerHTML = `
        <div id="estacoes-content" style="text-align:center; padding:16px; color:var(--t-apoio, #94a3b8);">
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
          <div style="background:var(--t-cartao, #0f274a); border:2px solid var(--t-destaque, #38bdf8); border-radius:16px; padding:14px; margin-bottom:14px; text-align:center;">
            <div style="font-size:3.2rem;">${clima.icone}</div>
            <div style="font-size:1.4rem; font-weight:900; color:#fff;">${clima.temperatura}°C — ${clima.descricao}</div>
            <div style="font-size:1.05rem; color:#fde047; font-weight:800; margin-top:6px;">${clima.conselho_infantil}</div>
          </div>
          <div style="font-size:1.1rem; color:var(--t-destaque, #38bdf8); font-weight:800; margin-bottom:8px;">🌸 AS 4 ESTAÇÕES DO ANO:</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            ${(est.estacoes || []).map(e => `
              <div class="toy-card" style="padding:10px; gap:8px; border-color:${e.nome === est.estacao_atual ? '#facc15' : 'var(--t-toque, #334155)'};">
                <div style="font-size:2.2rem;">${e.icone}</div>
                <div>
                  <div style="font-size:1.05rem; font-weight:900; color:#fff;">${e.nome} ${e.nome === est.estacao_atual ? '⭐ (Agora)' : ''}</div>
                  <div style="font-size:0.75rem; color:var(--t-apoio, #94a3b8);">${e.descricao}</div>
                </div>
              </div>
            `).join('')}
          </div>
        `;
        if (clima.conselho_infantil) speak(clima.conselho_infantil);
      } catch (e) {}
    }

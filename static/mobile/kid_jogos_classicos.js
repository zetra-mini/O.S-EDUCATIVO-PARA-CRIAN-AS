/*
 * Nobi Kids — Os jogos antigos refeitos para 4 anos (celular)
 * ----------------------------------------------------------------
 * Histórias, Limpinho, Relógio, Corrida e Dinos, com as mesmas regras de
 * kid_games.js: uma tela só, sem rolar, tudo falado, botões grandes e errar
 * não tira nada. Usa o motor de kid_games.js (KidGames.u) e as mesmas rotas
 * do servidor dos jogos antigos (livro lido, missões de higiene, Nobi feliz).
 */
(function () {
  'use strict';

  const K = window.KidGames;
  if (!K || !K.u) return;
  const { chamar, falar, tom, embaralhar, sortear, escolher, nomeCrianca, confete, recompensar, abrirQuiz, mostrarFim } = K.u;

  // appState é um "let" global do HUD: visível pelo nome, mas não em window
  const estado = () => (typeof appState !== 'undefined' ? appState : window.appState);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  // Cor de livro vinda do servidor: só aceita #rgb/#rrggbb, senão usa a cor padrão
  const corSegura = (c, padrao) => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : padrao);
  const vibrar = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };
  const FX = () => window.NobiEfeitos || null; // página que acompanha o dedo, capa que cresce (efeitos.js)

  // Guarda no aparelho o que já ganhou prêmio hoje (repetir é divertido, mas não dá moeda de novo)
  function jaGanhouHoje(chave, id) {
    try { return (JSON.parse(localStorage.getItem(`jarvis_${chave}_${hoje()}`) || '[]')).includes(id); } catch (e) { return false; }
  }
  function marcarGanhoHoje(chave, id) {
    try {
      const k = `jarvis_${chave}_${hoje()}`;
      const lista = JSON.parse(localStorage.getItem(k) || '[]');
      if (!lista.includes(id)) lista.push(id);
      localStorage.setItem(k, JSON.stringify(lista));
    } catch (e) {}
  }

  // Abre uma tela de jogo. Cada vez que a tela é desenhada (inclusive ao voltar
  // para ela) ganha uma sessão nova: timers de uma tela que saiu não fazem nada.
  function abrirTela(titulo, montar, aoFechar) {
    let s = 0;
    chamar('pushModalScreen', titulo, (body) => {
      s = K.u.novaSessao();
      const minha = s;
      body.innerHTML = '';
      const root = document.createElement('div');
      root.className = 'kg-root';
      root.dataset.s = String(minha);
      body.appendChild(root);
      const vivo = () => K.u.ativa(minha) && root.isConnected;
      const depois = (ms, fn) => setTimeout(() => { if (vivo()) fn(); }, ms);
      montar(root, { vivo, depois });
    }, true, () => {
      if (aoFechar) { try { aoFechar(); } catch (e) {} }
      K.u.encerrar(s);
    });
  }

  // Esfregar com o dedo: chama aoTocar(x, y) enquanto o dedo arrasta na área
  function esfregarEm(area, aoTocar) {
    let apertado = false;
    const tocar = e => aoTocar(e.clientX, e.clientY);
    area.addEventListener('pointerdown', e => {
      apertado = true;
      try { area.setPointerCapture(e.pointerId); } catch (err) {}
      tocar(e);
    });
    area.addEventListener('pointermove', e => { if (apertado) tocar(e); });
    const soltar = () => { apertado = false; };
    area.addEventListener('pointerup', soltar);
    area.addEventListener('pointercancel', soltar);
    area.addEventListener('lostpointercapture', soltar);
  }

  // Bolhinha de efeito onde o dedo passou
  function efeito(area, x, y, emoji, classe) {
    const r = area.getBoundingClientRect();
    const b = document.createElement('span');
    b.className = classe || 'kx-bolha';
    b.textContent = emoji;
    b.style.left = `${x - r.left}px`;
    b.style.top = `${y - r.top}px`;
    area.appendChild(b);
    setTimeout(() => b.remove(), 900);
  }

  // Posições espalhadas (em %) sem uma ficar em cima da outra
  function posicoesEspalhadas(n, min, max, distancia) {
    const pts = [];
    let tentativas = 0;
    while (pts.length < n && tentativas < 400) {
      tentativas++;
      const p = { x: min + Math.random() * (max - min), y: min + Math.random() * (max - min) };
      if (pts.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= distancia)) pts.push(p);
    }
    while (pts.length < n) pts.push({ x: min + Math.random() * (max - min), y: min + Math.random() * (max - min) });
    return pts;
  }

  // ======================================================================
  // 📖 HISTÓRIAS: estante com capas grandes e livro que Nobi lê
  // ======================================================================
  const CENA_PADRAO = '📖';
  const cenaDe = (pagina, livro) => {
    const mapa = (typeof SCENE_ICONS !== 'undefined') ? SCENE_ICONS : {};
    // páginas novas trazem o próprio desenho em "emoji"
    return pagina.emoji || mapa[pagina.scene] || livro.cover_emoji || CENA_PADRAO;
  };
  const SONS_CENA = {
    heartbeat: [[110, 140], [0, 120], [110, 160]],
    swoosh: [[880, 70], [660, 70], [440, 90]],
    roar_cute: [[150, 220], [120, 260]],
    oink: [[520, 90], [440, 120]],
    blow: [[300, 120], [260, 160]],
    rocket_boost: [[300, 90], [500, 90], [800, 160]]
  };
  function somDaCena(tipo, agendar) {
    const seq = SONS_CENA[tipo] || [[784, 90], [988, 90], [1175, 160]];
    const run = agendar || ((ms, fn) => setTimeout(fn, ms));
    let t = 0;
    seq.forEach(([f, d]) => { if (f) run(t, () => tom(f, d)); t += d + 30; });
  }

  let colecoesLivros = [];
  const ILU = () => window.KidIlustracao || null;

  async function carregarLivros() {
    let livros = null;
    try {
      const r = await fetch('/api/livros');
      const d = await r.json();
      if (d && Array.isArray(d.colecoes)) colecoesLivros = d.colecoes.filter(c => c && !c.oculta && c.total > 0);
      if (d && Array.isArray(d.livros) && d.livros.length) {
        livros = d.livros;
        const st = estado();
        if (st) st.books = d.livros;
      }
    } catch (e) {}
    if (!livros) { const st = estado(); livros = (st && st.books) || []; }
    return livros.filter(b => b && Array.isArray(b.pages) && b.pages.length);
  }

  // Painel > Leitura: "Só passa a página depois de ouvir" (padrão: ligado)
  function exigeOuvir() {
    const st = estado();
    return !(st && st.config && st.config.leitura_exigir_ouvir === false);
  }
  // Tempo mínimo em uma página (se a voz não avisar o fim): ~ o tempo de ouvir o texto
  function tempoMinimoPagina(texto) {
    const palavras = String(texto || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(3000, Math.min(20000, palavras * 420));
  }
  // 6 anos ou mais: a criança lê sozinha (o 🔊 ajuda) e pode trocar para o Nobi ler
  const CHAVE_SOZINHO = 'jk_leio_sozinho';
  const faixaLeitor = () => (window.KidIdade ? window.KidIdade.faixa('3-5') : '3-5');
  const lembrarSozinho = () => { try { return localStorage.getItem(CHAVE_SOZINHO) !== '0'; } catch (e) { return true; } };
  // tempo de ler a página antes de poder virar (quem lê melhor espera menos)
  function tempoLendoSozinho(texto) {
    const palavras = String(texto || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(4000, Math.min(25000, palavras * (faixaLeitor() === '6-8' ? 500 : 300)));
  }
  // deOnde: página em que a leitura começa (com marcador, só falta ouvir o resto)
  function avisarInicioLeitura(livro, deOnde) {
    fetch('/api/book-started', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: livro.id || 'livro_geral', paginas: (livro.pages || []).length - (deOnde || 0) })
    }).catch(() => {});
  }

  // Marcador: a história que ficou pela metade guarda a página. A capa ganha a fitinha 🔖 e a barra de quanto já foi.
  // Vale só no mesmo dia: ler libera o desenho de hoje, então a história de hoje é ouvida inteira hoje.
  const CHAVE_MARCADOR = 'jk_marcador_livros';
  function lerMarcadores() {
    let todos = {};
    try { todos = JSON.parse(localStorage.getItem(CHAVE_MARCADOR)) || {}; } catch (e) {}
    Object.keys(todos).forEach(id => { if (!todos[id] || todos[id].dia !== hoje()) delete todos[id]; });
    return todos;
  }
  const idDoLivro = livro => String(livro.id || livro.title || '');
  function paginaMarcada(livro) {
    const m = lerMarcadores()[idDoLivro(livro)];
    return m && m.pagina > 0 && m.pagina < livro.pages.length ? m.pagina : 0;
  }
  function marcarPagina(livro, pagina) {
    const todos = lerMarcadores();
    if (pagina > 0) todos[idDoLivro(livro)] = { pagina, dia: hoje() };
    else delete todos[idDoLivro(livro)];
    try { localStorage.setItem(CHAVE_MARCADOR, JSON.stringify(todos)); } catch (e) {}
  }

  function registrarLeitura(livro) {
    // Toda leitura ouvida até o fim conta para liberar o desenho; moedas extras só na 1ª leitura daquele livro no dia
    const jaPremiado = jaGanhouHoje('livros', livro.id);
    fetch('/api/book-finished', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: livro.id || 'livro_geral', ja_premiado: jaPremiado })
    }).then(r => r.json()).then(d => {
      if (d && d.ok && !jaPremiado) marcarGanhoHoje('livros', livro.id);
      const st = estado();
      if (st && d && d.books_read_today !== undefined) st.books_read_today = d.books_read_today;
      chamar('atualizarPoteVisual');
    }).catch(() => {});
  }

  const POR_PAGINA = 4;
  let paginaEstante = 0;
  let estanteJaAbriu = false;
  const CHAVE_COLECAO = 'jk_colecao_livros';
  const FALA_COLECAO = {
    licoes: 'Histórias de lições para crescer forte!',
    contos: 'Contos de fadas: os três porquinhos, a chapeuzinho e muito mais!',
    escola: 'Histórias da escola!',
    biblia: 'Histórias da Bíblia!'
  };
  function lerColecao() { try { return localStorage.getItem(CHAVE_COLECAO) || ''; } catch (e) { return ''; } }
  function salvarColecao(c) { try { localStorage.setItem(CHAVE_COLECAO, c); } catch (e) {} }

  // Capa = fundo da primeira página + o desenho do livro
  function desenharCapa(alvo, livro) {
    const ilu = ILU();
    if (!ilu) { alvo.innerHTML = `<span class="kh-capa">${esc(livro.cover_emoji || '📘')}</span>`; return; }
    const primeira = (livro.pages || [])[0];
    const cena = ilu.cenaDaPagina(primeira, livro);
    ilu.desenhar(alvo, { fundo: cena.fundo, itens: [[livro.cover_emoji || '📘', 50, 94, 2.4, '']] }, { mini: true });
  }

  K.registrar('historias', () => {
    abrirTela('📖 Histórias', async (root, t) => {
      root.classList.add('kh-estante');
      root.innerHTML = '<div class="kx-carregando">📚</div>';
      const todos = await carregarLivros();
      if (!t.vivo()) return;
      if (!todos.length) {
        root.innerHTML = '<div class="kx-vazio"><span>📚</span></div>';
        falar('Ainda não tem histórias aqui. Peça para o papai ou a mamãe criar uma!');
        return;
      }
      const colecoes = colecoesLivros.filter(c => todos.some(b => (b.colecao || 'licoes') === c.id));
      let colecao = lerColecao();
      if (!colecoes.some(c => c.id === colecao)) colecao = colecoes.length ? colecoes[0].id : '';
      let livros = [];
      let total = 1;

      function escolherColecao(c) {
        colecao = c;
        livros = colecao ? todos.filter(b => (b.colecao || 'licoes') === colecao) : todos;
        total = Math.max(1, Math.ceil(livros.length / POR_PAGINA));
        if (paginaEstante >= total) paginaEstante = 0;
      }
      escolherColecao(colecao);
      // Ao abrir, a estante já mostra a página do livro que ficou pela metade
      const comecado = livros.findIndex(paginaMarcada);
      if (!estanteJaAbriu && comecado >= 0) paginaEstante = Math.floor(comecado / POR_PAGINA);
      estanteJaAbriu = true;

      function desenhar() {
        const ini = paginaEstante * POR_PAGINA;
        const lote = livros.slice(ini, ini + POR_PAGINA);
        root.innerHTML = `
          ${colecoes.length > 1 ? `
            <div class="kh-colecoes" role="tablist">
              ${colecoes.map(c => `
                <button type="button" class="kh-colecao${c.id === colecao ? ' on' : ''}" data-c="${esc(c.id)}" role="tab" aria-selected="${c.id === colecao}">
                  <span class="kh-colecao-ic">${esc(c.emoji)}</span><span class="kh-colecao-nome">${esc(c.nome)}</span>
                </button>`).join('')}
            </div>` : ''}
          <div class="kh-livros">
            ${lote.map((b, i) => `
              <button type="button" class="kh-livro" data-i="${ini + i}" style="--c:${corSegura(b.theme_color, '#0284c7')}" aria-label="${esc(b.title)}">
                <span class="kh-capa-cena"></span>
                ${paginaMarcada(b) ? `<span class="kh-marca" aria-hidden="true">🔖</span>
                <span class="kh-andou" aria-hidden="true"><i style="width:${Math.round(100 * paginaMarcada(b) / b.pages.length)}%"></i></span>` : ''}
                <span class="kh-nome">${esc(b.title)}</span>
                ${jaGanhouHoje('livros', b.id) ? '<span class="kx-feito" aria-hidden="true">✓</span>' : ''}
              </button>`).join('')}
          </div>
          ${total > 1 ? `
            <div class="kh-paginas">
              <button type="button" class="kh-seta" data-d="-1" aria-label="Livros de antes">◀</button>
              <div class="kh-bolinhas">${Array.from({ length: total }, (_, i) => `<span class="${i === paginaEstante ? 'on' : ''}"></span>`).join('')}</div>
              <button type="button" class="kh-seta" data-d="1" aria-label="Mais livros">▶</button>
            </div>` : ''}`;
        root.querySelectorAll('.kh-livro').forEach(btn => {
          desenharCapa(btn.querySelector('.kh-capa-cena'), livros[+btn.dataset.i]);
          btn.addEventListener('click', () => {
            tom(784, 90);
            abrirLivro(livros[+btn.dataset.i], btn.querySelector('.kh-capa-cena').getBoundingClientRect());
          });
        });
        root.querySelectorAll('.kh-seta').forEach(btn => btn.addEventListener('click', () => {
          tom(587, 70);
          paginaEstante = (paginaEstante + (+btn.dataset.d) + total) % total;
          desenhar();
        }));
        root.querySelectorAll('.kh-colecao').forEach(btn => btn.addEventListener('click', () => {
          if (btn.dataset.c === colecao) return;
          tom(659, 80);
          paginaEstante = 0;
          escolherColecao(btn.dataset.c);
          salvarColecao(colecao);
          desenhar();
          falar(FALA_COLECAO[colecao] || 'Escolha uma história!');
        }));
      }
      desenhar();
      // Arrastar o dedo também troca de página; na última, a estante estica e volta
      if (FX()) FX().virarComDedo(root, {
        alvo: () => root.querySelector('.kh-livros'),
        tem: lado => paginaEstante + lado >= 0 && paginaEstante + lado < total,
        ir: lado => {
          tom(587, 70);
          paginaEstante += lado;
          desenhar();
          FX().entrar(root.querySelector('.kh-livros'), lado);
        }
      });
      if (livros.slice(paginaEstante * POR_PAGINA, (paginaEstante + 1) * POR_PAGINA).some(paginaMarcada)) {
        falar('Quer continuar a história que você começou? É a que tem a fitinha!');
        return;
      }
      falar(colecoes.length > 1
        ? 'Escolha uma história! Lá em cima tem contos, escola e muito mais.'
        : (total > 1 ? 'Escolha uma história! A setinha mostra mais livros.' : 'Escolha uma história para Nobi ler!'));
    });
  });

  function destacarPalavra(texto, palavra) {
    const t = esc(texto);
    if (!palavra) return t;
    const p = esc(palavra).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return t.replace(new RegExp(`(${p})`, 'i'), '<b>$1</b>');
  }

  let dicaMostrada = false;

  function abrirLivro(livro, capa) {
    let pag = paginaMarcada(livro);
    let continuando = pag > 0;
    // Páginas que a criança já ouviu até o fim: só elas deixam avançar
    const ouvidas = new Set(livro.pages.map((_, i) => i).slice(0, pag));
    const podeSozinho = faixaLeitor() !== '3-5';
    let sozinho = podeSozinho && lembrarSozinho();
    avisarInicioLeitura(livro, pag);
    abrirTela('📖 ' + (livro.title || 'História'), (root, t) => {
      root.classList.add('kh-leitor');
      root.style.setProperty('--c', corSegura(livro.theme_color, '#0284c7'));

      function liberarPagina(n) {
        ouvidas.add(n);
        if (n !== pag || !t.vivo()) return;
        const prox = root.querySelector('.kh-prox');
        if (prox && prox.isConnected) {
          prox.classList.remove('kh-travado');
          prox.removeAttribute('aria-disabled');
          prox.classList.add('kx-chamando');
        }
      }

      function ler() {
        const p = livro.pages[pag];
        const n = pag;
        const prox = root.querySelector('.kh-prox');
        if (prox) prox.classList.remove('kx-chamando');
        if (continuando) { // primeiro avisa por que a história não começou do começo; depois lê
          continuando = false;
          chamar('speak', 'Vamos continuar de onde paramos!', { onEnd: () => { if (t.vivo() && n === pag) ler(); } });
          t.depois(tempoMinimoPagina(p.text) + 6000, () => liberarPagina(n));
          return;
        }
        const inicio = Date.now();
        const minimo = tempoMinimoPagina(p.text);
        // Acabou de falar: libera (mas nunca antes de um tempinho mínimo, caso a voz esteja desligada)
        chamar('speak', p.text, { onEnd: () => {
          const resta = Math.max(0, Math.min(3000, minimo / 2) - (Date.now() - inicio));
          t.depois(resta, () => liberarPagina(n));
        } });
        // Se a voz não avisar o fim (foi interrompida ou falhou), libera depois do tempo de ouvir
        t.depois(minimo + 2500, () => liberarPagina(n));
      }

      // lendo sozinho: sem voz, a página libera depois do tempo de ler
      function esperarLeitura() {
        const n = pag;
        if (continuando) { continuando = false; falar('Vamos continuar de onde paramos!'); }
        t.depois(tempoLendoSozinho(livro.pages[n].text), () => liberarPagina(n));
      }

      function paginaTravada() {
        return exigeOuvir() && !ouvidas.has(pag);
      }

      function avisarTravado() {
        const prox = root.querySelector('.kh-prox');
        if (prox) {
          prox.classList.remove('kx-nao');
          void prox.offsetWidth;
          prox.classList.add('kx-nao');
        }
        const dica = root.querySelector('.kh-dica-ouvir');
        if (dica) {
          dica.classList.add('kh-dica-mostra');
          t.depois(2200, () => dica.classList.remove('kh-dica-mostra'));
        }
        vibrar(40);
        tom(220, 120); // sem falar: não corta a história que está sendo lida
      }

      function desenhar() {
        const p = livro.pages[pag];
        const ultima = pag === livro.pages.length - 1;
        root.innerHTML = `
          <div class="kg-top">
            <div class="kh-progresso" aria-label="Página ${pag + 1} de ${livro.pages.length}">
              ${livro.pages.map((_, i) => `<span class="${i < pag ? 'lida' : i === pag ? 'agora' : ''}"></span>`).join('')}
            </div>
            ${podeSozinho ? `<button type="button" class="kh-modo" aria-pressed="${sozinho}">${sozinho ? '👀 Eu leio' : '🔊 Nobi lê'}</button>` : ''}
            <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
          </div>
          <div class="kh-pagina">
            <div class="kh-cena"><span>${esc(cenaDe(p, livro))}</span></div>
            <div class="kh-texto">${destacarPalavra(p.text, p.word)}</div>
          </div>
          <div class="kh-controles">
            <button type="button" class="kh-btn kh-ant" aria-label="Página anterior" ${pag === 0 ? 'disabled' : ''}>◀</button>
            <button type="button" class="kh-btn kh-prox${ultima ? ' kh-fim' : ''}${exigeOuvir() && !ouvidas.has(pag) ? ' kh-travado' : ''}" aria-label="${ultima ? 'Terminar a história' : 'Próxima página'}">${ultima ? '⭐' : '▶'}</button>
            <div class="kh-dica-ouvir" aria-live="polite">${sozinho ? '👀 Leia a página até o fim' : '👂 Escute a página até o fim'}</div>
          </div>`;

        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); ler(); });
        const modo = root.querySelector('.kh-modo');
        if (modo) modo.addEventListener('click', () => {
          tom(587, 70);
          sozinho = !sozinho;
          try { localStorage.setItem(CHAVE_SOZINHO, sozinho ? '1' : '0'); } catch (e) {}
          chamar('stopCurrentSpeech');
          desenhar();
        });
        let x0 = null;
        let arrastou = false;
        const cena = root.querySelector('.kh-cena');
        const ilu = ILU();
        if (ilu) {
          cena.classList.add('kh-ilustrada');
          ilu.desenhar(cena, ilu.cenaDaPagina(p, livro), {
            dica: pag === 0 && !dicaMostrada,
            podeTocar: () => { if (arrastou) { arrastou = false; return false; } return true; },
            aoTocar: item => {
              dicaMostrada = true;
              if (item[5]) falar(String(item[5]));
            }
          });
        } else {
          cena.addEventListener('click', () => {
            if (arrastou) { arrastou = false; return; }
            somDaCena(p.tap_sound, t.depois);
            vibrar(30);
            cena.classList.remove('kx-pulo');
            void cena.offsetWidth;
            cena.classList.add('kx-pulo');
            if (p.word) falar(`A palavra mágica é ${p.word.toLowerCase()}!`);
          });
        }
        // Tocar na palavra mágica: Nobi fala a palavra
        const magica = root.querySelector('.kh-texto b');
        if (magica) {
          magica.setAttribute('role', 'button');
          magica.addEventListener('click', () => {
            if (arrastou) { arrastou = false; return; }
            tom(880, 70);
            magica.classList.remove('kx-pulo');
            void magica.offsetWidth;
            magica.classList.add('kx-pulo');
            falar(`${p.word.toLowerCase()}!`);
          });
        }
        root.querySelector('.kh-ant').addEventListener('click', () => irPara(pag - 1));
        root.querySelector('.kh-prox').addEventListener('click', () => {
          if (paginaTravada()) { avisarTravado(); return; }
          if (ultima) terminar(); else irPara(pag + 1);
        });

        // Arrastar o dedo para o lado também vira a página (sem disparar o toque no desenho)
        const folha = root.querySelector('.kh-pagina');
        folha.addEventListener('pointerdown', e => { x0 = e.clientX; arrastou = false; });
        folha.addEventListener('pointermove', e => {
          if (x0 === null) return;
          const dx = e.clientX - x0;
          if (Math.abs(dx) >= 24) arrastou = true;
          // a folha acompanha o dedo; sem página para lá (ou sem ouvir esta até o fim), ela resiste
          if (arrastou && FX()) FX().arrastar(folha, dx, dx < 0 ? !ultima && !paginaTravada() : pag > 0);
        });
        folha.addEventListener('pointerup', e => {
          if (x0 === null) return;
          const dx = e.clientX - x0;
          x0 = null;
          if (FX()) FX().soltar(folha);
          if (Math.abs(dx) < 60) return;
          arrastou = true;
          if (dx < 0 && !ultima) { if (paginaTravada()) avisarTravado(); else irPara(pag + 1); }
          else if (dx > 0 && pag > 0) irPara(pag - 1);
        });
        folha.addEventListener('pointercancel', () => { x0 = null; arrastou = false; if (FX()) FX().soltar(folha); });
        if (sozinho) esperarLeitura(); else ler();
      }

      function irPara(n) {
        if (n < 0 || n >= livro.pages.length) return;
        tom(n > pag ? 698 : 523, 80);
        const frente = n > pag;
        pag = n;
        marcarPagina(livro, n);
        desenhar();
        const folha = root.querySelector('.kh-pagina');
        if (folha) folha.classList.add(frente ? 'kh-vira-frente' : 'kh-vira-tras');
      }

      function terminar() {
        registrarLeitura(livro);
        marcarPagina(livro, 0);
        const nome = nomeCrianca();
        mostrarFim(root, {
          trofeu: livro.cover_emoji || '📚',
          titulo: `Muito bem, ${nome}!`,
          estrelas: 2,
          fala: `Parabéns, ${nome}! ${sozinho ? 'Você leu a história todinha!' : 'Você ouviu a história todinha!'}${livro.moral ? ' A lição de hoje é: ' + livro.moral : ''}`,
          iconeRepetir: '🔁', textoRepetir: 'De novo',
          aoRepetir: () => { pag = 0; ouvidas.clear(); avisarInicioLeitura(livro); desenhar(); },
          iconeSair: '📚', textoSair: 'Outra'
        });
      }

      desenhar();
      if (FX() && capa) FX().crescerDe(root.querySelector('.kh-cena'), capa); // a capa tocada cresce e vira a página
    });
  }

  // ======================================================================
  // 🧼 LIMPINHO: lavar as mãos, escovar os dentes, banho e cabelo
  // ======================================================================
  const MISSOES = [
    {
      id: 'lavar_maos', nome: 'Mãos', emoji: '🖐️', figura: '🙌', cor: '#0ea5e9', sujeira: '🦠',
      passos: [
        { item: '🧼', fala: 'Vamos lavar as mãos! Toque no sabonete!', efeito: '💦', feito: 'Que espuma cheirosa!' },
        { esfregar: true, fala: 'Agora esfregue as mãozinhas para tirar os germes!', feito: 'Xô, germes!' },
        { item: '🚰', fala: 'Toque na torneira para enxaguar!', efeito: '💧' }
      ],
      fim: 'Mãozinhas limpinhas! Lave sempre antes de comer e quando voltar da rua!'
    },
    {
      id: 'escovar_dentes', nome: 'Dentes', emoji: '🦷', figura: '😁', cor: '#6366f1', sujeira: '🦠',
      passos: [
        { item: '🦷', fala: 'Vamos escovar os dentes! Toque no dentinho!', efeito: '💦', feito: 'Pasta na escova!' },
        { esfregar: true, fala: 'Esfregue os dentinhos, para cima e para baixo!', feito: 'Dentes brilhando!' },
        { item: '💧', fala: 'Toque na água para bochechar!', efeito: '💧' }
      ],
      fim: 'Que sorriso lindo! Escove os dentes depois de comer e antes de dormir!'
    },
    {
      id: 'banho_campeao', nome: 'Banho', emoji: '🛁', figura: '🧒', cor: '#10b981', sujeira: '🟤',
      passos: [
        { item: '🧴', fala: 'Hora do banho! Toque no sabonete!', efeito: '💦', feito: 'Quanta espuma!' },
        { esfregar: true, fala: 'Esfregue para tirar toda a sujeira!', feito: 'Tudo limpinho!' },
        { item: '🚿', fala: 'Toque no chuveiro para tirar a espuma!', efeito: '💧' }
      ],
      fim: 'Banho tomado! Agora é só secar bem e ficar cheiroso!'
    },
    {
      id: 'cabelo_unhas', nome: 'Cabelo', emoji: '💇', figura: '👧', cor: '#a855f7', sujeira: '🌀',
      passos: [
        { item: '💇', fala: 'Vamos pentear o cabelo! Toque aqui!', efeito: '✨', feito: 'Pente na mão!' },
        { esfregar: true, fala: 'Passe o dedo para desembaraçar o cabelo!', feito: 'Cabelo arrumado!' },
        { item: '✨', fala: 'Toque no brilho para ver como ficou!', efeito: '✨' }
      ],
      fim: 'Que lindo! E lembre de pedir para o papai ou a mamãe cortar as unhas!'
    }
  ];

  K.registrar('higiene', () => {
    abrirTela('🧼 Limpinho', (root) => {
      root.classList.add('kl-menu');
      root.innerHTML = `
        <div class="kl-grade">
          ${MISSOES.map(m => `
            <button type="button" class="kl-missao" data-id="${m.id}" style="--c:${m.cor}" aria-label="${m.nome}">
              <span class="kl-missao-emoji">${m.emoji}</span>
              <span class="kl-missao-nome">${m.nome}</span>
              ${jaGanhouHoje('limpinho', m.id) ? '<span class="kx-feito" aria-hidden="true">✓</span>' : ''}
            </button>`).join('')}
        </div>`;
      root.querySelectorAll('.kl-missao').forEach(b => b.addEventListener('click', () => {
        tom(784, 90);
        abrirMissao(MISSOES.find(m => m.id === b.dataset.id));
      }));
      falar('Vamos ficar limpinhos! O que você quer fazer?');
    });
  });

  function abrirMissao(m) {
    abrirTela(`${m.emoji} ${m.nome}`, (root, t) => {
      root.classList.add('kl-missao-tela');
      root.style.setProperty('--c', m.cor);
      let passo = 0;

      function montar() {
        passo = 0;
        root.innerHTML = `
          <div class="kg-top">
            <div class="kg-stars">${m.passos.map(() => '<span class="kg-star">★</span>').join('')}</div>
            <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
          </div>
          <div class="kl-cena"><div class="kl-alvo"><span class="kl-figura">${m.figura}</span></div></div>
          <div class="kl-acao"></div>`;
        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); falar(m.passos[passo].fala); });
        mostrarPasso();
      }

      function estrelas() {
        root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < passo));
      }

      function mostrarPasso() {
        const p = m.passos[passo];
        const cena = root.querySelector('.kl-cena');
        const acao = root.querySelector('.kl-acao');
        estrelas();
        if (p.esfregar) {
          acao.innerHTML = '<span class="kl-dedo" aria-hidden="true">👆</span>';
          cena.classList.add('kl-esfregando');
          const n = 6;
          const alvo = cena.querySelector('.kl-alvo');
          const germes = posicoesEspalhadas(n, 14, 86, 24).map(pt => {
            const g = document.createElement('span');
            g.className = 'kl-germe';
            g.textContent = m.sujeira;
            g.style.left = pt.x + '%';
            g.style.top = pt.y + '%';
            g.style.animationDelay = (-Math.random()).toFixed(2) + 's';
            alvo.appendChild(g);
            return g;
          });
          let restam = n;
          let ultimaBolha = 0;
          esfregarEm(cena, (x, y) => {
            if (passo >= m.passos.length || !m.passos[passo].esfregar) return;
            const agora = Date.now();
            if (agora - ultimaBolha > 90) { ultimaBolha = agora; efeito(cena, x, y, '💦'); }
            germes.forEach(g => {
              if (g.classList.contains('kl-saiu')) return;
              const b = g.getBoundingClientRect();
              const raio = Math.max(b.width * 0.8, 36);
              if (Math.hypot(x - (b.left + b.width / 2), y - (b.top + b.height / 2)) > raio) return;
              g.classList.add('kl-saiu');
              restam--;
              tom(880 + (n - restam) * 60, 70);
              vibrar(15);
              if (restam === Math.floor(n / 2)) falar('Isso! Continue esfregando!');
              if (restam === 0) {
                cena.classList.remove('kl-esfregando');
                falar(p.feito);
                t.depois(1600, proximo);
              }
            });
          });
        } else {
          acao.innerHTML = `<button type="button" class="kl-item" aria-label="Tocar">${p.item}</button>`;
          const item = acao.querySelector('.kl-item');
          item.addEventListener('click', () => {
            if (item.disabled) return;
            item.disabled = true;
            tom(988, 90); t.depois(100, () => tom(1319, 120));
            vibrar(25);
            for (let i = 0; i < 9; i++) {
              t.depois(i * 90, () => {
                const r = cena.getBoundingClientRect();
                efeito(cena, r.left + r.width * (0.2 + Math.random() * 0.6), r.top + r.height * (0.15 + Math.random() * 0.6), p.efeito, 'kx-bolha kx-cai');
              });
            }
            if (p.feito) falar(p.feito);
            t.depois(1500, proximo);
          });
        }
        falar(p.fala);
      }

      function proximo() {
        passo++;
        root.querySelectorAll('.kl-germe').forEach(g => g.remove());
        if (passo < m.passos.length) return mostrarPasso();
        estrelas();
        terminar();
      }

      function terminar() {
        const primeira = !jaGanhouHoje('limpinho', m.id);
        if (primeira) {
          fetch('/api/higiene/concluir', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ missao_id: m.id })
          }).then(r => r.json()).then(d => {
            if (d && d.sucesso) marcarGanhoHoje('limpinho', m.id);
            if (d && d.status_pet) chamar('atualizarStatusPou', d.status_pet);
            chamar('atualizarPoteVisual');
          }).catch(() => {});
        } else {
          recompensar('Limpinho');
        }
        const nome = nomeCrianca();
        mostrarFim(root, {
          trofeu: '✨' + m.emoji,
          titulo: `Limpinho, ${nome}!`,
          estrelas: 3,
          fala: `Muito bem, ${nome}! ${m.fim}`,
          iconeRepetir: '🔁', textoRepetir: 'De novo',
          aoRepetir: montar,
          iconeSair: '🧼', textoSair: 'Outra'
        });
      }

      montar();
    });
  }

  // ======================================================================
  // ⏰ RELÓGIO: até 5 anos, manhã, tarde e noite + horas cheias no relógio de ponteiro;
  //    6 a 8, horas e meias; 9 a 12, minutos e quanto tempo passou
  // ======================================================================
  const PERIODOS = [
    { id: 'manha', nome: 'Manhã', emoji: '🌅' },
    { id: 'tarde', nome: 'Tarde', emoji: '☀️' },
    { id: 'noite', nome: 'Noite', emoji: '🌙' }
  ];
  const ROTINA = [
    { e: '🐓', fala: 'O galo cantou e o sol está nascendo! Que hora do dia é?', certa: 'manha', elogio: 'Isso! De manhã o sol nasce!' },
    { e: '🥣', fala: 'Acordar e tomar o café da manhã! Que hora do dia é?', certa: 'manha', elogio: 'Isso! O café é de manhã!' },
    { e: '🍪', fala: 'Depois do almoço vem o lanchinho! Que hora do dia é?', certa: 'tarde', elogio: 'Isso! O lanchinho é de tarde!' },
    { e: '🎠', fala: 'Depois do almoço, hora de brincar no parquinho! Que hora do dia é?', certa: 'tarde', elogio: 'Isso! De tarde a gente brinca!' },
    { e: '😴', fala: 'Hora de dormir na caminha! Que hora do dia é?', certa: 'noite', elogio: 'Isso! A gente dorme de noite!' },
    { e: '⭐', fala: 'As estrelas estão brilhando no céu escuro! Que hora do dia é?', certa: 'noite', elogio: 'Isso! As estrelas aparecem de noite!' },
    { e: '🦉', fala: 'A coruja acordou e o céu está escuro! Que hora do dia é?', certa: 'noite', elogio: 'Isso! A coruja passeia de noite!' }
  ];
  const HORAS_FEM = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];

  function relogioSvg(h, m) {
    const num = [];
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * 2 * Math.PI;
      num.push(`<text x="${(100 + 74 * Math.sin(a)).toFixed(1)}" y="${(100 - 74 * Math.cos(a)).toFixed(1)}">${i}</text>`);
    }
    const ang = (h % 12) * 30 + (m || 0) * 0.5;
    const giroMinuto = m ? ` transform="rotate(${m * 6} 100 100)"` : '';
    return `
      <svg class="kr-relogio" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="96" fill="#facc15"/>
        <circle cx="100" cy="100" r="88" fill="#ffffff"/>
        <g class="kr-numeros">${num.join('')}</g>
        <line x1="100" y1="100" x2="100" y2="42" stroke="#3b82f6" stroke-width="6" stroke-linecap="round"${giroMinuto}/>
        <line x1="100" y1="100" x2="100" y2="56" stroke="#f97316" stroke-width="11" stroke-linecap="round" transform="rotate(${ang} 100 100)"/>
        <circle cx="100" cy="100" r="8" fill="#1e293b"/>
      </svg>`;
  }

  // Para quem já lê (6 a 12): as frases em cada língua vão prontas para a voz
  const hora = (h, m) => `${h}:${String(m).padStart(2, '0')}`;
  const depoisDe = (h, m, mais) => { const t = ((h % 12) * 60 + m + mais + 720) % 720; return [Math.floor(t / 60) || 12, t % 60]; };
  const FRASES_HORA = {
    pt: {
      que: 'Que horas são?', sim: 'Isso!',
      sao: (h, m) => `${h === 1 ? 'É' : 'São'} ${HORAS_FEM[h]}${!m ? (h === 1 ? ' hora' : ' horas') : m === 30 ? ' e meia' : ' e ' + m}!`,
      daqui: mais => (mais === 60 ? 'Daqui a uma hora, que horas serão?' : 'Daqui a meia hora, que horas serão?'),
      acabou: (ini, dur) => `O desenho começou às ${ini} e durou ${dur} minutos. Que horas acabou?`,
      passou: (ini, fim) => `Quantos minutos passaram das ${ini} até as ${fim}?`
    },
    en: {
      que: 'What time is it?', sim: 'Yes!',
      sao: (h, m) => (!m ? `It's ${h} o'clock!` : m === 30 ? `It's half past ${h}!` : `It's ${hora(h, m)}!`),
      daqui: mais => (mais === 60 ? 'What time will it be in one hour?' : 'What time will it be in half an hour?'),
      acabou: (ini, dur) => `The cartoon started at ${ini} and lasted ${dur} minutes. What time did it end?`,
      passou: (ini, fim) => `How many minutes went by from ${ini} to ${fim}?`
    },
    es: {
      que: '¿Qué hora es?', sim: '¡Sí!',
      sao: (h, m) => `${h === 1 ? '¡Es la' : '¡Son las'} ${h}${m === 30 ? ' y media' : m ? ' y ' + m : ''}!`,
      daqui: mais => (mais === 60 ? 'Dentro de una hora, ¿qué hora será?' : 'Dentro de media hora, ¿qué hora será?'),
      acabou: (ini, dur) => `El dibujo empezó a las ${ini} y duró ${dur} minutos. ¿A qué hora terminó?`,
      passou: (ini, fim) => `¿Cuántos minutos pasaron de las ${ini} a las ${fim}?`
    }
  };

  function relogioGrande(faixa) {
    const nove = faixa === '9-12';
    const KI = window.KidIdade;
    const L = KI.noIdioma(FRASES_HORA);
    const unicas = lista => lista.filter((x, i) => lista.indexOf(x) === i);
    // certa + 3 erradas parecidas (o erro comum primeiro)
    const escolhas = (certa, erradas) => embaralhar([certa, ...unicas(erradas).filter(x => x !== certa).slice(0, 3)])
      .map(t => KI.opTexto(t, t, 'kr-hora', true));
    const pergunta = (topo, texto) => `<div class="kj-quadro">${topo}<div class="kr-pergunta">${texto}</div></div>`;
    const rodada = (i, nivel) => {
      const h = KI.entre(1, 12);
      if (!nove) {
        const m = escolher([0, 30]);
        if (nivel === 0) {
          const [h1, m1] = depoisDe(h, m, 60), [h0, m0] = depoisDe(h, m, -60);
          return {
            fala: L.que, elogio: `${L.sim} ${L.sao(h, m)}`, prompt: pergunta(relogioSvg(h, m), L.que), certa: hora(h, m),
            opcoes: escolhas(hora(h, m), [hora(h, m ? 0 : 30), hora(h1, m1), hora(h0, m0), hora(h1, m ? 0 : 30)])
          };
        }
        const mais = i % 2 ? 30 : 60;
        const [hf, mf] = depoisDe(h, m, mais);
        return {
          fala: L.daqui(mais), elogio: `${L.sim} ${L.sao(hf, mf)}`, prompt: pergunta(relogioSvg(h, m), L.daqui(mais)), certa: hora(hf, mf),
          opcoes: escolhas(hora(hf, mf), [hora(h, m), hora(...depoisDe(h, m, mais === 60 ? 30 : 60)), hora(...depoisDe(hf, mf, 60)), hora(...depoisDe(hf, mf, 30))])
        };
      }
      const m = KI.entre(1, 11) * 5;
      if (nivel === 0) {
        const trocado = hora(m / 5, (h * 5) % 60); // leu um ponteiro pelo outro
        return {
          fala: L.que, elogio: `${L.sim} ${L.sao(h, m)}`, prompt: pergunta(relogioSvg(h, m), L.que), certa: hora(h, m),
          opcoes: escolhas(hora(h, m), [trocado, hora(...depoisDe(h, m, 60)), hora(...depoisDe(h, m, 5)), hora(...depoisDe(h, m, -5))])
        };
      }
      const dura = escolher([15, 20, 25, 35, 40, 45, 50, 70, 90]);
      const fim = depoisDe(h, m, dura), ini = hora(h, m), acaba = hora(...fim);
      if (i % 2 === 0) {
        const frase = L.acabou(ini, dura);
        return {
          fala: frase, elogio: `${L.sim} ${L.sao(...fim)}`, prompt: pergunta('<div class="kg-big-emoji">📺</div>', frase), certa: acaba,
          opcoes: escolhas(acaba, [hora(...depoisDe(...fim, 10)), hora(...depoisDe(...fim, -10)), hora(...depoisDe(...fim, 60)), hora(...depoisDe(h, m, dura - 60))])
        };
      }
      const frase = L.passou(ini, acaba);
      return {
        fala: frase, elogio: `${L.sim} ${dura} min!`, prompt: pergunta('<div class="kg-big-emoji">⏳</div>', frase), certa: `${dura} min`,
        opcoes: escolhas(`${dura} min`, [`${dura + 10} min`, `${dura - 10} min`, `${dura + 60} min`, `${dura + 5} min`])
      };
    };
    abrirQuiz({
      titulo: '⏰ Relógio',
      nomeJogo: 'Relógio',
      idFase: nove ? 'Relógio9' : 'Relógio6',
      fases: 2,
      rodada: (i, nivel) => Object.assign(rodada(i, nivel), { cols: 2, jaTraduzido: true })
    });
  }

  K.registrar('relogio', () => {
    const faixa = window.KidIdade ? window.KidIdade.faixa('3-5') : '3-5';
    if (faixa !== '3-5') return relogioGrande(faixa);
    let usadas = [];
    let horas = [];
    abrirQuiz({
      titulo: '⏰ Relógio',
      nomeJogo: 'Relógio',
      rodada: (i) => {
        if (i === 0) { usadas = []; horas = []; }
        if (i % 2 === 0) {
          const q = sortear(ROTINA.filter(r => !usadas.some(u => u.certa === r.certa) || usadas.length >= 3), 1, usadas)[0] || escolher(ROTINA);
          usadas.push(q);
          return {
            fala: q.fala,
            elogio: q.elogio,
            prompt: `<div class="kg-big-emoji">${q.e}</div>`,
            certa: q.certa,
            cols: 3,
            opcoes: PERIODOS.map(p => ({ id: p.id, nome: p.nome, classe: `kr-ceu kr-${p.id}`, html: `<span class="kg-emoji">${p.emoji}</span><span class="kg-label">${p.nome}</span>` }))
          };
        }
        const h = sortear([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 1, horas)[0];
        horas.push(h);
        const outras = sortear([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(x => x !== h), 2);
        return {
          fala: 'Para qual número o ponteiro pequeno, o laranja, está apontando?',
          elogio: h === 1 ? 'Isso! É uma hora!' : `Isso! São ${HORAS_FEM[h]} horas!`,
          prompt: relogioSvg(h),
          certa: h,
          cols: 3,
          opcoes: embaralhar([h, ...outras]).map(x => ({ id: x, nome: String(x), classe: 'kg-num', html: `<span class="kg-digit">${x}</span>` }))
        };
      }
    });
  });

  // ======================================================================
  // 🏎️ CORRIDA: toque na pista para mudar de faixa e pegue 10 estrelas
  // ======================================================================
  const CARRO_SVG = `
    <svg viewBox="0 0 60 100" aria-hidden="true">
      <rect x="3" y="14" width="9" height="20" rx="3" fill="#111827"/>
      <rect x="48" y="14" width="9" height="20" rx="3" fill="#111827"/>
      <rect x="3" y="66" width="9" height="20" rx="3" fill="#111827"/>
      <rect x="48" y="66" width="9" height="20" rx="3" fill="#111827"/>
      <rect x="8" y="4" width="44" height="92" rx="17" fill="#ef4444"/>
      <rect x="26" y="4" width="8" height="92" fill="#ffffff" opacity="0.85"/>
      <rect x="14" y="24" width="32" height="18" rx="6" fill="#bae6fd"/>
      <rect x="16" y="64" width="28" height="12" rx="5" fill="#bae6fd"/>
      <circle cx="16" cy="9" r="3.5" fill="#fde047"/>
      <circle cx="44" cy="9" r="3.5" fill="#fde047"/>
    </svg>`;
  const META_CORRIDA = 10;
  const limpezas = [];
  const limparCorrida = () => { limpezas.splice(0).forEach(f => { try { f(); } catch (e) {} }); };

  K.registrar('corrida', () => {
    abrirTela('🏎️ Corrida', (root, t) => {
      root.classList.add('kc-root');

      function iniciar() {
        limparCorrida();
        root.innerHTML = `
          <div class="kc-topo">
            <div class="kc-barra"><div class="kc-barra-cheia"></div><span class="kc-carrinho">🏎️</span></div>
            <span class="kc-bandeira">🏁</span>
          </div>
          <div class="kc-pista">
            <div class="kc-linhas"></div>
            <div class="kc-carro">${CARRO_SVG}</div>
            <div class="kc-contagem"></div>
          </div>`;
        const pista = root.querySelector('.kc-pista');
        const carro = root.querySelector('.kc-carro');
        const contagem = root.querySelector('.kc-contagem');
        const barra = root.querySelector('.kc-barra-cheia');
        const carrinho = root.querySelector('.kc-carrinho');

        let faixa = 1;
        let W = 0, H = 0;
        let itens = [];
        let estrelas = 0;
        let rodando = false;
        let chegada = null;
        let ultimo = 0;
        let proximoItem = 0;
        let seguidosCone = 0;
        let criados = 0;
        let batidas = 0;
        const VEL = 0.3;          // fração da pista por segundo
        const Y_CARRO = 0.84;

        function medir() {
          const r = pista.getBoundingClientRect();
          W = r.width; H = r.height;
          const tam = Math.max(34, Math.min(W / 3 * 0.62, H * 0.13));
          pista.style.setProperty('--kc-tam', tam + 'px');
        }
        medir();
        const aoMudarTamanho = () => { if (t.vivo()) medir(); };
        window.addEventListener('resize', aoMudarTamanho);
        limpezas.push(() => window.removeEventListener('resize', aoMudarTamanho));

        function moverCarro(n) {
          faixa = Math.max(0, Math.min(2, n));
          carro.style.left = `${(faixa + 0.5) * 100 / 3}%`;
        }
        moverCarro(1);

        pista.addEventListener('pointerdown', e => {
          const r = pista.getBoundingClientRect();
          const n = Math.floor((e.clientX - r.left) / (r.width / 3));
          if (n !== faixa) { tom(660 + n * 80, 60); vibrar(10); }
          moverCarro(n);
        });
        const teclas = e => {
          if (!t.vivo()) return;
          if (e.key === 'ArrowLeft') moverCarro(faixa - 1);
          if (e.key === 'ArrowRight') moverCarro(faixa + 1);
        };
        window.addEventListener('keydown', teclas);
        limpezas.push(() => window.removeEventListener('keydown', teclas));

        function criarItem() {
          criados++;
          let tipo = 'estrela';
          if (criados > 3 && seguidosCone < 1 && Math.random() < 0.32) tipo = 'cone';
          seguidosCone = tipo === 'cone' ? seguidosCone + 1 : 0;
          const el = document.createElement('span');
          el.className = 'kc-item kc-' + tipo;
          el.textContent = tipo === 'cone' ? '🚧' : '⭐';
          pista.appendChild(el);
          itens.push({ el, tipo, faixa: Math.floor(Math.random() * 3), y: -0.08, feito: false });
        }

        function pegarEstrela(it) {
          it.feito = true;
          it.el.classList.add('kc-pego');
          setTimeout(() => it.el.remove(), 400);
          estrelas++;
          tom(988, 60); t.depois(70, () => tom(1319, 90));
          vibrar(15);
          const pct = Math.min(100, (estrelas / META_CORRIDA) * 100);
          barra.style.width = pct + '%';
          carrinho.style.left = pct + '%';
          if (estrelas === 5) falar('Metade! Continue!');
          if (estrelas === META_CORRIDA - 1) falar('Só mais uma estrela!');
          if (estrelas >= META_CORRIDA) {
            chegada = document.createElement('div');
            chegada.className = 'kc-chegada';
            pista.appendChild(chegada);
            chegada.y = -0.1;
            falar('Olha a linha de chegada!');
          }
        }

        function bater(it) {
          it.feito = true;
          it.el.classList.add('kc-derrubado');
          batidas++;
          tom(200, 160);
          vibrar(60);
          carro.classList.remove('kc-rodou');
          void carro.offsetWidth;
          carro.classList.add('kc-rodou');
          if (batidas === 1 || batidas % 3 === 0) falar('Opa! Desvie dos cones!');
        }

        function passo(ts) {
          if (!t.vivo() || !rodando) return;
          const dt = Math.min(0.05, ultimo ? (ts - ultimo) / 1000 : 0);
          ultimo = ts;
          if (!chegada) {
            proximoItem -= dt;
            if (proximoItem <= 0) { criarItem(); proximoItem = 1.05; }
          }
          itens.forEach(it => {
            it.y += VEL * dt;
            it.el.style.transform = `translate(${((it.faixa + 0.5) * W / 3).toFixed(1)}px, ${(it.y * H).toFixed(1)}px) translate(-50%, -50%)`;
            if (!it.feito && it.faixa === faixa && Math.abs(it.y - Y_CARRO) < 0.075) {
              if (chegada) it.feito = true;
              else if (it.tipo === 'estrela') pegarEstrela(it);
              else bater(it);
            }
          });
          itens = itens.filter(it => { if (it.y > 1.12) { it.el.remove(); return false; } return true; });
          if (chegada) {
            chegada.y += VEL * dt;
            chegada.style.transform = `translateY(${(chegada.y * H).toFixed(1)}px)`;
            if (chegada.y >= Y_CARRO - 0.04) return venceu();
          }
          requestAnimationFrame(passo);
        }

        function venceu() {
          rodando = false;
          pista.classList.add('kc-parada');
          carro.classList.add('kc-festa');
          limparCorrida();
          confete();
          t.depois(1300, () => {
            const nome = nomeCrianca();
            mostrarFim(root, {
              jogo: 'Corrida',
              trofeu: '🏆',
              titulo: `Você chegou, ${nome}!`,
              estrelas: 5,
              fala: `Você cruzou a linha de chegada! Parabéns, ${nome}! Você pegou dez estrelas!`,
              aoRepetir: iniciar
            });
          });
        }

        // 3, 2, 1, já!
        falar('Toque na pista para mudar o carro de lugar e pegue as estrelas!');
        const seq = ['3', '2', '1', 'Já!'];
        seq.forEach((txt, k) => t.depois(2600 + k * 800, () => {
          contagem.textContent = txt;
          contagem.classList.remove('kx-pulo');
          void contagem.offsetWidth;
          contagem.classList.add('kx-pulo');
          tom(k < 3 ? 523 : 1047, k < 3 ? 120 : 260);
          if (k === seq.length - 1) {
            t.depois(600, () => { contagem.textContent = ''; });
            rodando = true;
            pista.classList.add('kc-andando');
            ultimo = 0;
            requestAnimationFrame(passo);
          }
        }));
      }

      iniciar();
    }, limparCorrida);
  });

  // ======================================================================
  // 🦖 DINOS: tire a areia com o dedo e descubra o dinossauro
  // ======================================================================
  const DINOS = [
    { id: 'trex', nome: 'Tiranossauro Rex', fala: 'Ele era o rei dos dinossauros, com dentes enormes!', som: 'rugido' },
    { id: 'triceratops', nome: 'Tricerátops', fala: 'Ele tinha três chifres na cabeça!', som: 'grave' },
    { id: 'stegosaurus', nome: 'Estegossauro', fala: 'Ele tinha placas nas costas e espinhos na cauda!', som: 'grave' },
    { id: 'apatosaurus', nome: 'Apatossauro', fala: 'Ele tinha um pescoço bem comprido para comer as folhas das árvores!', som: 'grave' },
    { id: 'pteranodon', nome: 'Pteranodonte', fala: 'Ele voava bem alto no céu, como um passarinho gigante!', som: 'grito' },
    { id: 'ankylosaurus', nome: 'Anquilossauro', fala: 'Ele tinha uma armadura bem dura, como uma tartaruga!', som: 'grave' },
    { id: 'spinosaurus', nome: 'Espinossauro', fala: 'Ele adorava nadar e pescar peixes no rio!', som: 'rugido' },
    { id: 'carnotaurus', nome: 'Carnotauro', fala: 'Ele tinha dois chifrinhos e corria muito rápido!', som: 'rugido' }
  ];
  // Lista única com todos os dinossauros (dinos_dados.js); a lista acima fica de reserva
  if (window.LumiDinos && LumiDinos.lista.length) {
    DINOS.length = 0;
    LumiDinos.lista.forEach(d => DINOS.push({ id: d.id, nome: d.nome, fala: d.fala, som: d.som }));
  }
  const RODADAS_DINO = 4;
  const imgDino = id => {
    const d = window.LumiDinos && LumiDinos.porId(id);
    return d ? LumiDinos.imagem(d, true) : `/static/images/dinossauros/recorte/${id}.webp`;
  };

  let audioDino = null;
  function somDino(tipo) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioDino = audioDino || new AC();
      if (audioDino.state === 'suspended') audioDino.resume();
      const c = audioDino;
      const t0 = c.currentTime;
      const dur = tipo === 'grito' ? 0.7 : 1.2;
      const o = c.createOscillator();
      o.type = tipo === 'grito' ? 'square' : 'sawtooth';
      const [f1, f2] = tipo === 'grito' ? [1100, 600] : tipo === 'grave' ? [90, 50] : [150, 60];
      o.frequency.setValueAtTime(f1, t0);
      o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      const lfo = c.createOscillator();
      lfo.frequency.value = tipo === 'grito' ? 14 : 26;
      const lg = c.createGain();
      lg.gain.value = tipo === 'grito' ? 60 : 22;
      lfo.connect(lg); lg.connect(o.frequency);
      const filtro = c.createBiquadFilter();
      filtro.type = 'lowpass';
      filtro.frequency.value = tipo === 'grito' ? 2400 : 750;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.45, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(filtro); filtro.connect(g); g.connect(c.destination);
      o.start(t0); lfo.start(t0);
      o.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
    } catch (e) {}
  }

  K.registrar('dinos', () => {
    abrirTela('🦖 Dinos', (root, t) => {
      root.classList.add('kd-root');
      let rodada = 0;
      let fila = [];

      function nova() {
        if (rodada === 0) fila = sortear(DINOS, RODADAS_DINO);
        const d = fila[rodada];
        const COLS = 4, LINHAS = 3;
        root.innerHTML = `
          <div class="kg-top">
            <div class="kg-stars">${Array.from({ length: RODADAS_DINO }, (_, i) => `<span class="kg-star${i < rodada ? ' on' : ''}">★</span>`).join('')}</div>
            <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
          </div>
          <div class="kd-cava">
            <img class="kd-dino" src="${imgDino(d.id)}" alt="" draggable="false">
            <div class="kd-areia" style="--cols:${COLS}; --linhas:${LINHAS}">
              ${Array.from({ length: COLS * LINHAS }, (_, i) => `<span class="kd-bloco" style="--r:${(Math.random() * 8 - 4).toFixed(1)}deg; --tom:${(Math.random() * 14 - 7).toFixed(0)}%">${i % 5 === 2 ? '🦴' : ''}</span>`).join('')}
            </div>
            <span class="kd-pincel" aria-hidden="true">🖌️</span>
            <div class="kd-nome"></div>
          </div>
          <div class="kd-rodape"></div>`;
        const cava = root.querySelector('.kd-cava');
        const blocos = [...root.querySelectorAll('.kd-bloco')];
        const dino = root.querySelector('.kd-dino');
        let restam = blocos.length;
        let achou = false;
        let ultimaPoeira = 0;

        const pergunta = 'Tem um dinossauro escondido na areia! Passe o dedo para tirar a areia!';
        root.querySelector('.kg-repeat').addEventListener('click', () => {
          tom(660, 60);
          if (achou) { somDino(d.som); t.depois(700, () => falar(`É o ${d.nome}! ${d.fala}`)); } else falar(pergunta);
        });

        esfregarEm(cava, (x, y) => {
          if (achou) return;
          const agora = Date.now();
          if (agora - ultimaPoeira > 110) { ultimaPoeira = agora; efeito(cava, x, y, '💨', 'kx-bolha kx-poeira'); }
          blocos.forEach(b => {
            if (b.classList.contains('kd-limpo')) return;
            const r = b.getBoundingClientRect();
            if (x < r.left - 6 || x > r.right + 6 || y < r.top - 6 || y > r.bottom + 6) return;
            b.classList.add('kd-limpo');
            restam--;
            tom(330 + Math.random() * 120, 40);
            if (restam === Math.floor(blocos.length / 2)) falar('Estou vendo alguma coisa! Continue!');
            if (restam <= Math.floor(blocos.length * 0.25)) achar();
          });
        });

        function achar() {
          achou = true;
          blocos.forEach(b => b.classList.add('kd-limpo'));
          cava.classList.add('kd-achou');
          root.querySelector('.kd-nome').textContent = d.nome;
          somDino(d.som);
          vibrar([40, 60, 40]);
          confete();
          rodada++;
          root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < rodada));
          t.depois(800, () => falar(`Você achou! É o ${d.nome}! ${d.fala}`));
          const achouEm = Date.now();
          cava.addEventListener('click', () => {
            if (Date.now() - achouEm < 900) return;
            somDino(d.som);
            dino.classList.remove('kx-pulo');
            void dino.offsetWidth;
            dino.classList.add('kx-pulo');
            t.depois(600, () => falar(`${d.nome}!`));
          });
          const rodape = root.querySelector('.kd-rodape');
          t.depois(1200, () => {
            rodape.innerHTML = `<button type="button" class="kg-big kg-again kd-proximo"><span>${rodada >= RODADAS_DINO ? '🏆' : '▶'}</span></button>`;
            rodape.querySelector('.kd-proximo').addEventListener('click', () => {
              tom(784, 80);
              if (rodada >= RODADAS_DINO) terminar(); else nova();
            });
          });
        }

        falar(pergunta);
      }

      function terminar() {
        const nome = nomeCrianca();
        mostrarFim(root, {
          jogo: 'Dinos',
          trofeu: '🦖',
          titulo: `Que aventura, ${nome}!`,
          estrelas: RODADAS_DINO,
          fala: `Parabéns, ${nome}! Você achou quatro dinossauros! Que exploração incrível!`,
          aoRepetir: () => { rodada = 0; nova(); }
        });
      }

      nova();
    });
  });
})();

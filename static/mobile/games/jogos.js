/* TELA 03 — CENTRAL DE JOGOS COGNITIVOS & ARCADE */
(function (global) {
  'use strict';
  const Core = global.JarvisMobileCore;
  const Screens = global.JarvisMobileScreens || (global.JarvisMobileScreens = {});

  const JOGOS = [
    { id: 'animais', icone: '🦁', nome: 'Animais', cat: 'mundo' },
    { id: 'dinossauros', icone: '🦖', nome: 'Dinossauros', cat: 'mundo' },
    { id: 'biblioteca', icone: '📚', nome: 'Histórias', cat: 'educar' },
    { id: 'pet', icone: '🤖', nome: 'Meu Pet', cat: 'mundo' },
    { id: 'desenhos', icone: '🎬', nome: 'Desenhos', cat: 'mundo' },
    { id: 'rotinas', icone: '📋', nome: 'Missões', cat: 'mundo' },
    { id: 'higiene', icone: '🧼', nome: 'Higiene', cat: 'mundo' },
    { id: 'alimentacao', icone: '🍎', nome: 'Comida', cat: 'mundo' },
    { id: 'emocoes', icone: '💚', nome: 'Emoções', cat: 'educar' },
    { id: 'idiomas', icone: '🌍', nome: 'Idiomas', cat: 'educar' },
    { id: 'letras', icone: '🔤', nome: 'Letras', cat: 'educar' },
    { id: 'contar_dedos', icone: '🖐️', nome: 'Dedinhos', cat: 'educar' },
    { id: 'matematica', icone: '🧮', nome: 'Contar', cat: 'educar' },
    { id: 'cores', icone: '🎨', nome: 'Cores', cat: 'educar' },
    { id: 'pintura', icone: '🖌️', nome: 'Pintura', cat: 'educar' },
    { id: 'teclado_musical', icone: '🎵', nome: 'Música', cat: 'educar' },
    { id: 'treino_fala', icone: '🗣️', nome: 'Fala', cat: 'educar' },
    { id: 'semaforo', icone: '🚦', nome: 'Semáforo', cat: 'educar' },
    { id: 'clima_mundo', icone: '🌤️', nome: 'Clima', cat: 'mundo' },
    { id: 'relogio', icone: '⏰', nome: 'Relógio', cat: 'educar' },
    { id: 'espaco', icone: '🪐', nome: 'Planetas', cat: 'mundo' },
    { id: 'laboratorio', icone: '🔬', nome: 'Ciências', cat: 'educar' },
    { id: 'reciclagem', icone: '♻️', nome: 'Reciclar', cat: 'mundo' },
    { id: 'detetive', icone: '🕵️', nome: '7 Erros', cat: 'educar' },
    { id: 'formas_xadrez', icone: '♟️', nome: 'Formas', cat: 'educar' },
    { id: 'datas', icone: '🇧🇷', nome: 'Festas', cat: 'mundo' },
    { id: 'treino_toque', icone: '🎯', nome: 'Toque Tech', cat: 'educar' },
    { id: 'cartoes_magicos', icone: '📦', nome: 'Cartões', cat: 'educar' },
    { id: 'engenharia', icone: '⚙️', nome: 'Engenharia', cat: 'educar' },
    { id: 'corrida_turbo', icone: '🏎️', nome: 'Corrida', cat: 'arcade' },
    { id: 'nave_espacial', icone: '🚀', nome: 'Nave', cat: 'arcade' },
    { id: 'quebra_blocos', icone: '⚡', nome: 'Blocos', cat: 'arcade' },
    { id: 'voo_jetpack', icone: '🦸', nome: 'Jetpack', cat: 'arcade' },
    { id: 'aventura_resgate', icone: '🚁', nome: 'Resgate', cat: 'arcade' },
    { id: 'cobrinha', icone: '🐍', nome: 'Cobrinha', cat: 'arcade' },
  ];

  Screens.jogos = {
    id: 'jogos',
    mount(container) {
      let filtro = 'todos';
      const body = Core.renderSubScreen(container, {
        title: 'Jogos',
        bodyHtml: `
          <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px;">
            <button type="button" class="jk-tab-btn active" data-f="todos" style="min-height:46px; font-size:0.85rem;">Todos</button>
            <button type="button" class="jk-tab-btn" data-f="educar" style="min-height:46px; font-size:0.85rem;">Educar</button>
            <button type="button" class="jk-tab-btn" data-f="mundo" style="min-height:46px; font-size:0.85rem;">Mundo</button>
            <button type="button" class="jk-tab-btn" data-f="arcade" style="min-height:46px; font-size:0.85rem;">Arcade</button>
          </div>
          <div id="jk-jogos-grid" class="jk-grid-2"></div>
          <button type="button" id="jk-btn-classic-mode" class="jk-btn-3d jk-btn-sun" style="min-height:64px; font-size:1rem;">
            🖥️ Abrir Versão Completa Clássica
          </button>
        `,
      });

      const grid = body.querySelector('#jk-jogos-grid');
      const render = () => {
        const list = filtro === 'todos' ? JOGOS : JOGOS.filter((j) => j.cat === filtro);
        grid.innerHTML = list.map((j) => `
          <button type="button" class="jk-tile-btn" data-go="${j.id}">
            <span class="jk-tile-icon">${j.icone}</span>
            <span>${j.nome}</span>
          </button>
        `).join('');
      };

      body.querySelectorAll('[data-f]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Core.vibrate(20);
          filtro = btn.getAttribute('data-f');
          body.querySelectorAll('[data-f]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          render();
        });
      });

      grid.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-go]');
        if (!b) return;
        Core.vibrate(25);
        Core.navigate(b.getAttribute('data-go'));
      });

      const classicBtn = body.querySelector('#jk-btn-classic-mode');
      if (classicBtn) {
        classicBtn.addEventListener('click', () => {
          Core.vibrate(25);
          global.location.href = '/';
        });
      }

      render();
    },
    unmount() {},
  };
})(window);

/* MÓDULO 1 — SONS DOS ANIMAIS (static/sounds/animais/*.mp3) */
(function (global) {
  'use strict';
  const R = global.MobileRouter;
  if (!R) return;

  const ANIMAIS = [
    { id: 'leao', nome: 'Leão', emoji: '🦁', cor: 'km-card-sun' },
    { id: 'cachorro', nome: 'Cachorro', emoji: '🐶', cor: 'km-card-sky' },
    { id: 'gato', nome: 'Gato', emoji: '🐱', cor: 'km-card-berry' },
    { id: 'vaca', nome: 'Vaca', emoji: '🐮', cor: 'km-card-mint' },
    { id: 'elefante', nome: 'Elefante', emoji: '🐘', cor: 'km-card-grape' },
    { id: 'mico', nome: 'Macaco', emoji: '🐒', cor: 'km-card-sun' },
    { id: 'pato', nome: 'Pato', emoji: '🦆', cor: 'km-card-mint' },
    { id: 'sapo', nome: 'Sapo', emoji: '🐸', cor: 'km-card-mint' },
    { id: 'cavalo', nome: 'Cavalo', emoji: '🐴', cor: 'km-card-sun' },
    { id: 'coruja', nome: 'Coruja', emoji: '🦉', cor: 'km-card-grape' },
    { id: 'arara', nome: 'Arara', emoji: '🦜', cor: 'km-card-berry' },
    { id: 'pinguim', nome: 'Pinguim', emoji: '🐧', cor: 'km-card-sky' },
    { id: 'urso', nome: 'Urso', emoji: '🐻', cor: 'km-card-sun' },
    { id: 'jacare', nome: 'Jacaré', emoji: '🐊', cor: 'km-card-mint' },
    { id: 'golfinho', nome: 'Golfinho', emoji: '🐬', cor: 'km-card-sky' },
    { id: 'baleia', nome: 'Baleia', emoji: '🐳', cor: 'km-card-sky' },
  ];

  R.register('animais', (stage) => {
    stage.innerHTML = `
      <div class="km-scroll-grid">
        ${ANIMAIS.map((a) => `
          <button type="button" class="km-tile ${a.cor}" data-sound="${a.id}" data-nome="${a.nome}">
            <span class="km-tile-emoji" aria-hidden="true">${a.emoji}</span>
            <span>${a.nome}</span>
          </button>
        `).join('')}
      </div>
    `;

    stage.querySelectorAll('[data-sound]').forEach((btn) => {
      btn.addEventListener('click', () => {
        R.vibrate(30);
        R.stopAllAudio();
        const id = btn.getAttribute('data-sound');
        const nome = btn.getAttribute('data-nome');
        const audio = R.trackAudio(new Audio(`/static/sounds/animais/${id}.mp3`));
        audio.play().catch(() => {
          R.speak(nome);
        });
      });
    });

    return () => {
      R.stopAllAudio();
    };
  });
})(window);

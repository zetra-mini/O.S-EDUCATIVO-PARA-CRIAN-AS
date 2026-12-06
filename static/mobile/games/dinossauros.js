/* MÓDULO 2 — PARQUE DOS DINOSSAUROS (static/images/dinossauros/*.webp) */
(function (global) {
  'use strict';
  const R = global.MobileRouter;
  if (!R) return;

  const DINOS = [
    { file: 'trex.webp', nome: 'T-Rex', fala: 'ROAAAR! Eu sou o Tiranossauro Rex!' },
    { file: 'triceratops.webp', nome: 'Tricerátops', fala: 'Eu sou o Tricerátops e tenho três chifres!' },
    { file: 'apatosaurus.webp', nome: 'Apatossauro', fala: 'Olha meu pescoço gigante para comer folhas!' },
    { file: 'stegosaurus.webp', nome: 'Estegossauro', fala: 'Eu tenho placas bonitas nas minhas costas!' },
    { file: 'pteranodon.webp', nome: 'Pteranodonte', fala: 'Eu voo bem alto nas nuvens!' },
    { file: 'ankylosaurus.webp', nome: 'Anquilossauro', fala: 'Eu tenho uma armadura super forte!' },
    { file: 'carnotaurus.webp', nome: 'Carnotauro', fala: 'Eu sou o Carnotauro veloz!' },
    { file: 'spinosaurus.webp', nome: 'Espinossauro', fala: 'Eu adoro nadar nos rios!' },
  ];

  R.register('dinossauros', (stage) => {
    let idx = 0;

    stage.innerHTML = `
      <div class="km-dino-stage" id="km-dino-card">
        <img id="km-dino-img" class="km-dino-img" src="" alt="Dinossauro" />
        <div id="km-dino-name" style="font-size:1.75rem; font-weight:900;"></div>
      </div>

      <div class="km-row-2">
        <button type="button" id="km-dino-prev" class="km-big-btn km-card-sun">⬅️</button>
        <button type="button" id="km-dino-next" class="km-big-btn km-card-sun">➡️</button>
      </div>

      <button type="button" id="km-dino-speak" class="km-big-btn km-card-mint">
        <span aria-hidden="true">🔊</span>
        <span>Ouvir</span>
      </button>
    `;

    const imgEl = stage.querySelector('#km-dino-img');
    const nameEl = stage.querySelector('#km-dino-name');

    const render = () => {
      const d = DINOS[idx];
      imgEl.src = `/static/images/dinossauros/${d.file}`;
      imgEl.alt = d.nome;
      nameEl.textContent = d.nome;
    };

    stage.querySelector('#km-dino-prev').addEventListener('click', () => {
      R.vibrate(25);
      idx = (idx - 1 + DINOS.length) % DINOS.length;
      render();
      R.speak(DINOS[idx].nome);
    });

    stage.querySelector('#km-dino-next').addEventListener('click', () => {
      R.vibrate(25);
      idx = (idx + 1) % DINOS.length;
      render();
      R.speak(DINOS[idx].nome);
    });

    const speakCurrent = () => {
      R.vibrate(35);
      R.speak(DINOS[idx].fala);
    };

    stage.querySelector('#km-dino-speak').addEventListener('click', speakCurrent);
    stage.querySelector('#km-dino-card').addEventListener('click', speakCurrent);

    render();
    return () => {};
  });
})(window);

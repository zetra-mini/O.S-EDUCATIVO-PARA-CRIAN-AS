/*
 * Jogos de descobrir o mundo por idade (docs/JOGOS_POR_IDADE.md). 6 a 8 anos: Corpo Humano. 9 a 12: Mapa do
 * Brasil, Bandeiras, Linha do Tempo, Cadeia Alimentar e Ciclo da Água e Internet Segura.
 */
(function () {
  'use strict';
  const Id = window.KidIdade;
  if (!Id) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, embaralhar, sortear, escolher, tom } = M;

  // ======================================================================
  // 🦴 CORPO HUMANO: partes do corpo, órgãos e o que cada um faz
  // ======================================================================
  // [chave, x, y] em cima do desenho (em % da largura e da altura)
  const PARTES = [['cabeca', 50, 9], ['pescoco', 50, 22], ['ombro', 66, 30], ['cotovelo', 80, 44], ['mao', 87, 60],
    ['barriga', 50, 46], ['joelho', 43, 76], ['pe', 63, 95]];
  const ORGAOS = [['cerebro', 50, 13], ['pulmao', 30, 45], ['coracao', 59, 48], ['estomago', 63, 67], ['intestino', 48, 84]];
  const NOMES = {
    pt: { cabeca: 'a cabeça', pescoco: 'o pescoço', ombro: 'o ombro', cotovelo: 'o cotovelo', mao: 'a mão', barriga: 'a barriga', joelho: 'o joelho', pe: 'o pé',
      cerebro: 'o cérebro', pulmao: 'o pulmão', coracao: 'o coração', estomago: 'o estômago', intestino: 'o intestino' },
    en: { cabeca: 'the head', pescoco: 'the neck', ombro: 'the shoulder', cotovelo: 'the elbow', mao: 'the hand', barriga: 'the belly', joelho: 'the knee', pe: 'the foot',
      cerebro: 'the brain', pulmao: 'the lung', coracao: 'the heart', estomago: 'the stomach', intestino: 'the intestine' },
    es: { cabeca: 'la cabeza', pescoco: 'el cuello', ombro: 'el hombro', cotovelo: 'el codo', mao: 'la mano', barriga: 'la barriga', joelho: 'la rodilla', pe: 'el pie',
      cerebro: 'el cerebro', pulmao: 'el pulmón', coracao: 'el corazón', estomago: 'el estómago', intestino: 'el intestino' }
  };
  const FRASES_CORPO = {
    pt: { onde: x => `Onde fica ${x}? Toque!`, certo: x => `Isso! É ${x}!`, errado: x => `Aí é ${x}.` },
    en: { onde: x => `Where is ${x}? Tap it!`, certo: x => `Yes! That's ${x}!`, errado: x => `That's ${x}.` },
    es: { onde: x => `¿Dónde está ${x}? ¡Toca!`, certo: x => `¡Sí! ¡Es ${x}!`, errado: x => `Eso es ${x}.` }
  };
  const FUNCOES = {
    pt: [['coracao', 'Qual órgão empurra o sangue pelo corpo?'], ['cerebro', 'Com qual órgão a gente pensa?'], ['pulmao', 'Onde o ar que respiramos vai parar?'],
      ['estomago', 'Onde a comida vai depois de engolir?'], ['intestino', 'Onde o corpo aproveita a comida?']],
    en: [['coracao', 'Which organ pushes blood around the body?'], ['cerebro', 'Which organ do we think with?'], ['pulmao', 'Where does the air we breathe go?'],
      ['estomago', 'Where does food go after swallowing?'], ['intestino', 'Where does the body soak up the food?']],
    es: [['coracao', '¿Qué órgano empuja la sangre por el cuerpo?'], ['cerebro', '¿Con qué órgano pensamos?'], ['pulmao', '¿A dónde va el aire que respiramos?'],
      ['estomago', '¿A dónde va la comida después de tragar?'], ['intestino', '¿Dónde aprovecha el cuerpo la comida?']]
  };
  const PELE = '#f2c29a', CAMISA = '#22c55e', CALCA = '#7c3aed';
  const BONECO = `<svg viewBox="0 0 200 360" aria-hidden="true">
    <path d="M72 92 L128 92 L136 190 L64 190 Z" fill="${CAMISA}"/>
    <path d="M76 96 L44 160 L30 214" stroke="${PELE}" stroke-width="18" fill="none" stroke-linecap="round"/>
    <path d="M124 96 L156 160 L170 214" stroke="${PELE}" stroke-width="18" fill="none" stroke-linecap="round"/>
    <path d="M68 188 L132 188 L134 214 L116 214 L122 330 L104 330 L100 230 L96 330 L78 330 L84 214 L66 214 Z" fill="${CALCA}"/>
    <ellipse cx="78" cy="340" rx="20" ry="10" fill="#f97316"/><ellipse cx="124" cy="340" rx="20" ry="10" fill="#f97316"/>
    <circle cx="28" cy="220" r="13" fill="${PELE}"/><circle cx="172" cy="220" r="13" fill="${PELE}"/>
    <rect x="90" y="66" width="20" height="30" fill="${PELE}"/>
    <circle cx="100" cy="40" r="34" fill="${PELE}"/>
    <path d="M67 34 Q70 2 100 4 Q132 4 134 36 Q120 16 100 18 Q82 18 67 34 Z" fill="#7c2d12"/>
    <circle cx="88" cy="42" r="4" fill="#1f2937"/><circle cx="112" cy="42" r="4" fill="#1f2937"/>
    <path d="M88 56 Q100 66 112 56" stroke="#9f1239" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
  const TRONCO = `<svg viewBox="0 0 200 260" aria-hidden="true">
    <circle cx="100" cy="40" r="38" fill="${PELE}"/>
    <path d="M86 70 L114 70 L116 88 L170 104 Q178 150 170 260 L30 260 Q22 150 30 104 L84 88 Z" fill="${PELE}"/>
    <path d="M72 34 Q70 14 92 16 Q100 6 112 16 Q132 14 128 36 Q134 52 114 54 Q102 62 92 54 Q68 56 72 34 Z" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/>
    <path d="M100 18 L100 56 M84 28 Q94 34 88 44 M116 28 Q106 36 114 44" stroke="#be185d" stroke-width="2" fill="none"/>
    <path d="M90 96 Q58 92 46 120 Q40 150 46 162 Q66 166 90 150 Z" fill="#fda4af" stroke="#be123c" stroke-width="2"/>
    <path d="M110 96 Q142 92 154 120 Q160 150 154 162 Q134 166 110 150 Z" fill="#fda4af" stroke="#be123c" stroke-width="2"/>
    <path d="M118 112 C130 100 148 112 142 126 C138 136 126 144 116 152 C106 140 96 132 98 122 C100 110 112 108 118 112 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/>
    <path d="M110 164 Q146 158 150 180 Q150 204 118 206 Q102 206 100 196 Q122 196 124 184 Q120 176 108 178 Z" fill="#fb923c" stroke="#c2410c" stroke-width="2"/>
    <path d="M62 214 Q96 204 134 214 Q146 224 132 230 Q70 220 66 232 Q70 244 132 236 Q146 246 130 252 Q94 244 66 250 Q52 232 62 214 Z" fill="#f472b6" stroke="#be185d" stroke-width="2"/></svg>`;
  let pedidos = [];
  K.registrar('corpo', Id.rodadas({
    titulo: '🦴 Corpo Humano', nomeJogo: 'Corpo Humano', fases: 3,
    montar(j) {
      const lingua = Id.idioma(), nomes = NOMES[lingua] || NOMES.pt, f = FRASES_CORPO[lingua] || FRASES_CORPO.pt;
      const pontos = j.nivel === 0 ? PARTES : ORGAOS;
      if (!j.rodada) pedidos = [];
      const opcoes = j.nivel === 2 ? Id.noIdioma(FUNCOES) : pontos.map(p => [p[0], f.onde(nomes[p[0]])]);
      const item = sortear(opcoes, 1, pedidos)[0] || escolher(opcoes);
      pedidos.push(item);
      const [alvo, pergunta] = item;
      j.palco.dataset.alvo = alvo;
      j.palco.innerHTML = `
        <p class="kj-pergunta" data-no-i18n>${pergunta}</p>
        <div class="kj-corpo ${j.nivel === 0 ? 'inteiro' : 'tronco'}">${j.nivel === 0 ? BONECO : TRONCO}
          ${pontos.map(([p, x, y]) => `<button type="button" class="kj-ponto" data-p="${p}" style="left:${x}%; top:${y}%" aria-label="Ponto"></button>`).join('')}
        </div>`;
      j.palco.querySelectorAll('.kj-ponto').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        if (b.dataset.p === alvo) { b.classList.add('certo'); j.acertou(f.certo(nomes[alvo]), { pronto: true }); }
        else j.errou(b, f.errado(nomes[b.dataset.p]), true);
      }));
      j.dizer(pergunta, true);
    }
  }));
})();

/*
 * Jogos novos de 3 a 5 anos (docs/JOGOS_POR_IDADE.md): Quebra-cabeça, Monte a Torre, Rima, Sílabas, Respirar e
 * Repita o Ritmo. A criança não lê: tudo é falado e as figuras são grandes.
 */
(function () {
  'use strict';
  const Id = window.KidIdade;
  if (!Id) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, abrirTela, embaralhar, sortear, escolher, tom, confete, chamar } = M;

  // ======================================================================
  // 🧩 QUEBRA-CABEÇA: toque numa peça e depois no lugar dela
  // ======================================================================
  const CENAS_QC = [
    '<rect width="120" height="120" fill="#7dd3fc"/><rect y="76" width="120" height="44" fill="#4ade80"/><circle cx="98" cy="20" r="13" fill="#facc15"/><text x="36" y="102" font-size="52" text-anchor="middle">🐮</text><text x="90" y="92" font-size="40" text-anchor="middle">🌳</text>',
    '<rect width="120" height="120" fill="#38bdf8"/><rect y="84" width="120" height="36" fill="#fde68a"/><text x="42" y="66" font-size="48" text-anchor="middle">🐠</text><text x="92" y="44" font-size="30" text-anchor="middle">🐙</text><text x="80" y="108" font-size="34" text-anchor="middle">🦀</text><circle cx="18" cy="18" r="7" fill="#e0f2fe"/>',
    '<rect width="120" height="120" fill="#312e81"/><circle cx="24" cy="24" r="3" fill="#fde68a"/><circle cx="64" cy="14" r="2" fill="#fde68a"/><circle cx="104" cy="60" r="3" fill="#fde68a"/><text x="48" y="78" font-size="56" text-anchor="middle">🚀</text><circle cx="92" cy="30" r="16" fill="#f97316"/><circle cx="24" cy="102" r="12" fill="#22c55e"/>',
    '<rect width="120" height="120" fill="#bae6fd"/><rect y="70" width="120" height="50" fill="#86efac"/><text x="30" y="70" font-size="34" text-anchor="middle">🦋</text><text x="34" y="108" font-size="36" text-anchor="middle">🌻</text><text x="82" y="100" font-size="50" text-anchor="middle">🐶</text><circle cx="96" cy="24" r="14" fill="#fbbf24"/>'
  ];
  const GRADES_QC = [[2, 2], [3, 2], [3, 3]];
  const pecaQc = (cena, cols, rows, i) => {
    const w = 120 / cols, h = 120 / rows;
    return `<svg viewBox="${(i % cols) * w} ${Math.floor(i / cols) * h} ${w} ${h}" aria-hidden="true">${cena}</svg>`;
  };
  let cenasUsadas = [];
  K.registrar('quebra_cabeca', Id.rodadas({
    titulo: '🧩 Quebra-cabeça', nomeJogo: 'Quebra-cabeça', rodadas: 3, fases: 3,
    montar(j) {
      const [cols, rows] = GRADES_QC[j.nivel];
      if (j.rodada === 0) cenasUsadas = [];
      const cena = sortear(CENAS_QC, 1, cenasUsadas)[0] || escolher(CENAS_QC);
      cenasUsadas.push(cena);
      const n = cols * rows;
      let escolhida = null, colocadas = 0, erros = 0;
      j.palco.innerHTML = `
        <div class="kj-qc" style="--c:${cols}; --r:${rows}">
          ${Array.from({ length: n }, (_, i) => `<button type="button" class="kj-qc-lugar${j.nivel < 2 ? ' com-guia' : ''}" data-i="${i}" aria-label="Lugar">${j.nivel < 2 ? pecaQc(cena, cols, rows, i) : ''}</button>`).join('')}
        </div>
        <div class="kj-bandeja" style="--c:${cols}; --r:${rows}">
          ${embaralhar(Array.from({ length: n }, (_, i) => i)).map(i => `<button type="button" class="kj-qc-peca" data-i="${i}" aria-label="Peça">${pecaQc(cena, cols, rows, i)}</button>`).join('')}
        </div>`;
      const pecas = j.palco.querySelectorAll('.kj-qc-peca');
      pecas.forEach(p => p.addEventListener('click', () => {
        if (j.travado()) return;
        pecas.forEach(o => o.classList.toggle('sel', o === p));
        escolhida = p; tom(600, 60);
      }));
      j.palco.querySelectorAll('.kj-qc-lugar').forEach(l => l.addEventListener('click', () => {
        if (j.travado() || l.classList.contains('cheio')) return;
        if (!escolhida) { j.dizer('Primeiro toque numa peça!'); return; }
        if (l.dataset.i !== escolhida.dataset.i) {
          erros++;
          j.errou(l);
          if (erros >= 2) j.palco.querySelector(`.kj-qc-lugar[data-i="${escolhida.dataset.i}"]`).classList.add('kj-dica');
          return;
        }
        erros = 0;
        l.classList.add('cheio'); l.classList.remove('kj-dica');
        l.innerHTML = pecaQc(cena, cols, rows, +l.dataset.i);
        escolhida.remove(); escolhida = null;
        tom(784, 90); colocadas++;
        if (colocadas === n) j.acertou('Você montou o quebra-cabeça!', { espera: 2400 });
      }));
      j.dizer(j.rodada === 0 ? 'Toque numa peça e depois no lugar dela!' : 'Monte mais um!');
    }
  }));

  // ======================================================================
  // 🏗️ MONTE A TORRE: copiar o modelo, de baixo para cima
  // ======================================================================
  const BLOCOS_TORRE = [
    { cor: '#ef4444', nome: 'vermelho' }, { cor: '#3b82f6', nome: 'azul' },
    { cor: '#facc15', nome: 'amarelo' }, { cor: '#22c55e', nome: 'verde' }
  ];
  const FORMAS_TORRE = ['■', '●', '▲'];
  K.registrar('torre_modelo', Id.rodadas({
    titulo: '🏗️ Monte a Torre', nomeJogo: 'Monte a Torre', fases: 3,
    montar(j) {
      const altura = [3, 4, 5][j.nivel];
      const comForma = j.nivel === 2;
      const cores = BLOCOS_TORRE.slice(0, j.nivel === 0 ? 3 : 4);
      const pecas = [];
      cores.forEach(c => (comForma ? FORMAS_TORRE.slice(0, 2) : ['']).forEach(f => pecas.push({ id: c.nome + f, cor: c.cor, forma: f })));
      const modelo = Array.from({ length: altura }, () => escolher(pecas));
      let feitos = 0;
      const bloco = p => `<span class="kj-bloco" style="--c:${p.cor}">${p.forma}</span>`;
      j.palco.innerHTML = `
        <div class="kj-torres">
          <div class="kj-torre kj-torre-modelo" aria-label="Modelo">${modelo.map(bloco).join('')}</div>
          <div class="kj-torre kj-torre-minha">${modelo.map((_, i) => `<span class="kj-vaga" data-k="${i}"></span>`).join('')}</div>
        </div>
        <div class="kj-paleta">${pecas.map(p => `<button type="button" class="kj-btn kj-bloco-btn" data-id="${p.id}" aria-label="Bloco">${bloco(p)}</button>`).join('')}</div>`;
      j.palco.querySelectorAll('.kj-bloco-btn').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        const p = pecas.find(x => x.id === b.dataset.id);
        if (p.id !== modelo[feitos].id) {
          j.errou(j.palco.querySelector('.kj-torre-modelo'), 'Olhe a torre! Qual vem agora?');
          return;
        }
        const vaga = j.palco.querySelector(`.kj-vaga[data-k="${feitos}"]`);
        vaga.outerHTML = bloco(p);
        tom(400 + feitos * 80, 90);
        feitos++;
        if (feitos === altura) j.acertou('Torre igualzinha! Muito bem!');
      }));
      j.dizer('Monte a torre igual ao modelo! Comece de baixo.');
    }
  }));

  // ======================================================================
  // 🎵 RIMA: qual figura rima com esta? (os sons mudam de língua para língua)
  // ======================================================================
  const RIMAS = {
    pt: [[['gato', '🐱'], ['pato', '🦆'], ['rato', '🐭'], ['sapato', '👟']],
      [['pão', '🍞'], ['mão', '✋'], ['avião', '✈️'], ['limão', '🍋'], ['leão', '🦁'], ['coração', '❤️'], ['balão', '🎈']],
      [['foguete', '🚀'], ['sorvete', '🍦']], [['uva', '🍇'], ['luva', '🧤'], ['chuva', '🌧️']],
      [['vela', '🕯️'], ['panela', '🍳']], [['mel', '🍯'], ['anel', '💍'], ['papel', '📄']],
      [['sol', '☀️'], ['caracol', '🐌'], ['girassol', '🌻'], ['anzol', '🎣']],
      [['abelha', '🐝'], ['ovelha', '🐑'], ['orelha', '👂']], [['bola', '⚽'], ['sacola', '🛍️'], ['viola', '🎻']],
      [['queijo', '🧀'], ['beijo', '💋']]],
    en: [[['cat', '🐱'], ['hat', '🎩'], ['bat', '🦇']], [['dog', '🐶'], ['frog', '🐸']], [['bee', '🐝'], ['tree', '🌳'], ['key', '🔑']],
      [['star', '⭐'], ['car', '🚗']], [['moon', '🌙'], ['spoon', '🥄']], [['cake', '🍰'], ['snake', '🐍']], [['bear', '🐻'], ['pear', '🍐']],
      [['sock', '🧦'], ['clock', '⏰']], [['train', '🚂'], ['rain', '🌧️']], [['fox', '🦊'], ['box', '📦']], [['mouse', '🐭'], ['house', '🏠']],
      [['boat', '⛵'], ['goat', '🐐']], [['nose', '👃'], ['rose', '🌹']], [['whale', '🐋'], ['snail', '🐌']]],
    es: [[['gato', '🐱'], ['pato', '🦆'], ['zapato', '👟']], [['ratón', '🐭'], ['avión', '✈️'], ['limón', '🍋'], ['corazón', '❤️'], ['balón', '⚽']],
      [['casa', '🏠'], ['taza', '☕']], [['sol', '☀️'], ['caracol', '🐌'], ['girasol', '🌻']], [['abeja', '🐝'], ['oveja', '🐑'], ['oreja', '👂']],
      [['rana', '🐸'], ['manzana', '🍎'], ['campana', '🔔']], [['queso', '🧀'], ['hueso', '🦴'], ['beso', '💋']], [['flor', '🌸'], ['tambor', '🥁']],
      [['puente', '🌉'], ['fuente', '⛲']]]
  };
  const FRASES_RIMA = {
    pt: { pergunta: (a, ops) => `${a}! O que rima com ${a}? ${ops}?`, ou: 'ou', elogio: (a, b) => `Isso! ${a} rima com ${b}!` },
    en: { pergunta: (a, ops) => `${a}! What rhymes with ${a}? ${ops}?`, ou: 'or', elogio: (a, b) => `Yes! ${a} rhymes with ${b}!` },
    es: { pergunta: (a, ops) => `¡${a}! ¿Qué rima con ${a}? ¿${ops}?`, ou: 'o', elogio: (a, b) => `¡Sí! ¡${a} rima con ${b}!` }
  };
  const figura = ([nome, emoji]) => ({ id: nome, nome, html: `<span class="kg-emoji">${emoji}</span><span class="kg-label" data-no-i18n>${nome}</span>` });
  K.registrar('rima', () => {
    let usados = [];
    abrirQuiz({
      titulo: '🎵 Rima', nomeJogo: 'Rima', fases: 2,
      rodada: (i, nivel) => {
        const grupos = Id.noIdioma(RIMAS), f = Id.noIdioma(FRASES_RIMA);
        if (i === 0) usados = [];
        const g = sortear(grupos, 1, usados)[0] || escolher(grupos);
        usados.push(g);
        const [a, b] = sortear(g, 2);
        const outros = sortear(grupos.filter(x => x !== g), nivel ? 3 : 2).map(x => escolher(x));
        const ops = embaralhar([b, ...outros]);
        const lista = ops.slice(0, -1).map(x => x[0]).join(', ') + ` ${f.ou} ` + ops[ops.length - 1][0];
        return {
          jaTraduzido: true,
          fala: f.pergunta(a[0], lista),
          elogio: f.elogio(a[0], b[0]),
          prompt: `<div class="kg-word"><span class="kg-big-emoji">${a[1]}</span><span class="kg-word-text" data-no-i18n>${a[0]}</span></div>`,
          certa: b[0], cols: ops.length === 4 ? 2 : 3,
          opcoes: ops.map(figura)
        };
      }
    });
  });

  // ======================================================================
  // 👏 SÍLABAS: uma palma para cada pedaço da palavra
  // ======================================================================
  const SILABAS = {
    pt: [['🐱', 'ga-to'], ['⚽', 'bo-la'], ['🍞', 'pão'], ['🍌', 'ba-na-na'], ['🐘', 'e-le-fan-te'], ['☀️', 'sol'], ['🍎', 'ma-çã'],
      ['🐊', 'ja-ca-ré'], ['🦋', 'bor-bo-le-ta'], ['🚂', 'trem'], ['🐸', 'sa-po'], ['🐒', 'ma-ca-co'], ['🏠', 'ca-sa'], ['🍓', 'mo-ran-go'],
      ['🐢', 'tar-ta-ru-ga'], ['🌸', 'flor'], ['🦒', 'gi-ra-fa'], ['🚲', 'bi-ci-cle-ta']],
    en: [['🐱', 'cat'], ['🐶', 'dog'], ['🍌', 'ba-na-na'], ['🐘', 'el-e-phant'], ['☀️', 'sun'], ['🍎', 'ap-ple'], ['🐯', 'ti-ger'],
      ['🍉', 'wa-ter-mel-on'], ['🦋', 'but-ter-fly'], ['🚂', 'train'], ['🐸', 'frog'], ['🐒', 'mon-key'], ['🐰', 'rab-bit'],
      ['🦖', 'di-no-saur'], ['🍓', 'straw-ber-ry'], ['🐢', 'tur-tle'], ['🐊', 'al-li-ga-tor'], ['🐟', 'fish']],
    es: [['🐱', 'ga-to'], ['🐶', 'pe-rro'], ['🍞', 'pan'], ['🍌', 'ba-na-na'], ['🐘', 'e-le-fan-te'], ['☀️', 'sol'], ['🍎', 'man-za-na'],
      ['🦋', 'ma-ri-po-sa'], ['🚂', 'tren'], ['🐸', 'ra-na'], ['🐒', 'mo-no'], ['🏠', 'ca-sa'], ['🍓', 'fre-sa'], ['🐢', 'tor-tu-ga'],
      ['🌸', 'flor'], ['🐰', 'co-ne-jo'], ['🚲', 'bi-ci-cle-ta']]
  };
  const FAIXA_SILABAS = [[1, 2], [2, 3], [3, 4]];
  const FRASES_SIL = {
    pt: { bata: p => `Bata palmas para cada pedacinho: ${p}!`, certo: (s, n) => `Isso! ${s}! ${['', 'Uma palma', 'Duas palmas', 'Três palmas', 'Quatro palmas'][n]}!`, errado: s => `Vamos juntos: ${s}. Tente de novo!` },
    en: { bata: p => `Clap once for each part: ${p}!`, certo: (s, n) => `Yes! ${s}! ${['', 'One clap', 'Two claps', 'Three claps', 'Four claps'][n]}!`, errado: s => `Let's say it together: ${s}. Try again!` },
    es: { bata: p => `¡Da una palmada por cada pedacito: ${p}!`, certo: (s, n) => `¡Sí! ¡${s}! ¡${['', 'Una palmada', 'Dos palmadas', 'Tres palmadas', 'Cuatro palmadas'][n]}!`, errado: s => `Vamos juntos: ${s}. ¡Otra vez!` }
  };
  let silUsadas = [];
  K.registrar('silabas', Id.rodadas({
    titulo: '👏 Sílabas', nomeJogo: 'Sílabas', fases: 3,
    montar(j) {
      const f = Id.noIdioma(FRASES_SIL);
      const [min, max] = FAIXA_SILABAS[j.nivel];
      const banco = Id.noIdioma(SILABAS).filter(([, s]) => { const n = s.split('-').length; return n >= min && n <= max; });
      if (j.rodada === 0) silUsadas = [];
      const item = sortear(banco, 1, silUsadas)[0] || escolher(banco);
      silUsadas.push(item);
      const [emoji, divisao] = item;
      const partes = divisao.split('-'), palavra = partes.join('');
      let palmas = 0;
      j.palco.innerHTML = `
        <div class="kj-destaque"><span class="kg-big-emoji">${emoji}</span><b data-no-i18n>${palavra}</b></div>
        <div class="kj-palmas" aria-live="polite"></div>
        <div class="kj-linha">
          <button type="button" class="kj-btn kj-palmar" data-n="${partes.length}" aria-label="Bater palma">👏</button>
          <button type="button" class="kj-btn kj-ok" aria-label="Pronto">✅</button>
        </div>`;
      const caixa = j.palco.querySelector('.kj-palmas');
      j.palco.querySelector('.kj-palmar').addEventListener('click', () => {
        if (j.travado() || palmas >= 6) return;
        palmas++; tom(520, 50);
        const m = document.createElement('span'); m.textContent = '👏'; caixa.appendChild(m);
        if (window.NobiEfeitos) window.NobiEfeitos.pulsar(m);
        if (partes[palmas - 1]) Id.falarPronto(partes[palmas - 1]);
      });
      j.palco.querySelector('.kj-ok').addEventListener('click', () => {
        if (j.travado()) return;
        if (palmas === partes.length) { j.acertou(f.certo(partes.join(', '), partes.length), { pronto: true, espera: 2600 }); return; }
        caixa.textContent = ''; palmas = 0;
        j.errou(j.palco.querySelector('.kj-destaque'), f.errado(partes.join(', ')), true);
      });
      j.dizer(f.bata(palavra), true);
    }
  }));

  // ======================================================================
  // 🌬️ RESPIRAR COM NOBI: cheirar a flor (o balão cresce) e soprar a velinha (diminui)
  // ======================================================================
  const VEZES_RESPIRAR = 4;
  const PUXA_MS = 3200, SOLTA_MS = 4200;
  K.registrar('respirar', () => abrirTela('🌬️ Respirar', (root, ctx) => {
    root.classList.add('kj-root');
    function iniciar() {
      let vez = 0;
      root.innerHTML = `
        <div class="kg-top"><div class="kg-stars">${'<span class="kg-star">★</span>'.repeat(VEZES_RESPIRAR)}</div>
          <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button></div>
        <div class="kj-palco kj-resp">
          <div class="kj-resp-bolha"><span>🤖</span></div>
          <div class="kj-resp-dica" aria-live="polite"><span class="kj-resp-icone">🌸</span></div>
        </div>`;
      const bolha = root.querySelector('.kj-resp-bolha'), icone = root.querySelector('.kj-resp-icone');
      let ultima = 'Vamos respirar juntos. Cheire a flor e depois sopre a velinha.';
      root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); Id.falar(ultima); });
      const dizer = t => { ultima = t; Id.falar(t); };
      function puxar() {
        icone.textContent = '🌸';
        bolha.style.transitionDuration = PUXA_MS + 'ms';
        bolha.classList.add('cheia');
        dizer('Cheire a flor, puxando o ar bem devagar.');
        ctx.depois(PUXA_MS + 400, soltar);
      }
      function soltar() {
        icone.textContent = '🕯️';
        bolha.style.transitionDuration = SOLTA_MS + 'ms';
        bolha.classList.remove('cheia');
        dizer('Agora sopre a velinha, soltando o ar devagarinho.');
        ctx.depois(SOLTA_MS + 400, () => {
          vez++;
          root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < vez));
          tom(523, 120);
          if (vez >= VEZES_RESPIRAR) ctx.fim(root, { nomeJogo: 'Respirar', estrelas: VEZES_RESPIRAR, fala: 'Que calma gostosa! Você respirou muito bem.', deNovo: () => { root.classList.add('kj-root'); iniciar(); } });
          else puxar();
        });
      }
      Id.falar(ultima);
      ctx.depois(3600, puxar);
    }
    iniciar();
  }));

  // ======================================================================
  // 🥁 REPITA O RITMO: ouvir os instrumentos e tocar na mesma ordem
  // ======================================================================
  const INSTRUMENTOS = [
    { e: '🥁', f: 180, cor: '#f97316' }, { e: '🔔', f: 988, cor: '#eab308' }, { e: '👏', f: 520, cor: '#22c55e' }, { e: '🎺', f: 330, cor: '#3b82f6' }
  ];
  K.registrar('ritmo', Id.rodadas({
    titulo: '🥁 Ritmo', nomeJogo: 'Ritmo', fases: 3,
    montar(j) {
      const n = j.nivel + 2; // quantos instrumentos
      const tamanho = [2, 3, 4][j.nivel] + (j.rodada >= 3 ? 1 : 0);
      const seq = Array.from({ length: tamanho }, () => Math.floor(Math.random() * n));
      let pos = 0, tocando = false;
      j.palco.innerHTML = `
        <div class="kj-ritmo-pontos">${seq.map(() => '<i></i>').join('')}</div>
        <div class="kj-ritmo" style="--c:${n === 3 ? 3 : 2}">${INSTRUMENTOS.slice(0, n).map((x, k) => `<button type="button" class="kj-btn kj-tambor" data-k="${k}" style="--c:${x.cor}" aria-label="Instrumento">${x.e}</button>`).join('')}</div>`;
      const botoes = j.palco.querySelectorAll('.kj-tambor');
      const pontos = j.palco.querySelectorAll('.kj-ritmo-pontos i');
      j.palco.dataset.seq = seq.join(','); // o teste toca a mesma ordem
      function bater(k) {
        const b = botoes[k];
        tom(INSTRUMENTOS[k].f, 160);
        b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
        j.ctx.depois(300, () => b.classList.remove('on'));
      }
      function ouvir() {
        tocando = true; pos = 0;
        pontos.forEach(p => p.classList.remove('on'));
        seq.forEach((k, i) => j.ctx.depois(700 + i * 650, () => bater(k)));
        j.ctx.depois(700 + seq.length * 650, () => { tocando = false; });
      }
      botoes.forEach(b => b.addEventListener('click', () => {
        if (tocando || j.travado()) return;
        const k = +b.dataset.k;
        bater(k);
        if (k !== seq[pos]) { j.errou(b, 'Quase! Escute de novo.'); j.ctx.depois(1600, ouvir); tocando = true; return; }
        pontos[pos].classList.add('on');
        pos++;
        if (pos === seq.length) j.acertou('Que ritmo! Muito bem!');
      }));
      j.guardarFala(() => ouvir());
      Id.falar(j.rodada === 0 ? 'Escute o ritmo e toque igual!' : 'Escute!');
      j.ctx.depois(j.rodada === 0 ? 2200 : 900, ouvir);
    }
  }));
})();

/*
 * 9 a 12 anos: a versão difícil dos jogos de sempre (docs/JOGOS_POR_IDADE.md). O menu continua o mesmo: quem tem
 * 9 anos ou mais abre estes no lugar (KidIdade.maior). Controles embaixo, onde o polegar alcança.
 */
(function () {
  'use strict';
  if (!window.KidGames || !window.KidGames.motor || !window.KidIdade || !window.KidMotores) return;
  const K = window.KidGames;
  const M = K.motor;
  const { tom, embaralhar, sortear } = M;
  const Id = window.KidIdade;
  const Motor = window.KidMotores;
  const L = () => ({ en: 1, es: 2 }[Id.idioma()] || 0);
  const espera = texto => Math.min(6500, 1800 + texto.length * 60); // dá tempo de ouvir a explicação

  // ======================================================================
  // 🔳 QUADRADO MÁGICO com números
  // ======================================================================
  const TX_MAGICO = {
    pt: { regra: s => `Cada linha, coluna e diagonal soma ${s}.`, semSoma: 'Todas as linhas somam o mesmo. Descubra quanto e complete!', nao: s => `Assim não dá ${s}. Confira a linha, a coluna e a diagonal.`, naoSem: 'Esse não vai aí. Some uma linha completa.', certo: s => `Isso! Tudo soma ${s}!`, casa: 'Casa' },
    en: { regra: s => `Every row, column and diagonal adds up to ${s}.`, semSoma: 'All rows add up to the same. Find out how much and complete it!', nao: s => `That doesn't make ${s}. Check the row, the column and the diagonal.`, naoSem: "That one doesn't go there. Add up a full row.", certo: s => `Yes! Everything adds up to ${s}!`, casa: 'Square' },
    es: { regra: s => `Cada fila, columna y diagonal suma ${s}.`, semSoma: 'Todas las filas suman lo mismo. ¡Descubre cuánto y completa!', nao: s => `Así no da ${s}. Revisa la fila, la columna y la diagonal.`, naoSem: 'Ese no va ahí. Suma una fila completa.', certo: s => `¡Sí! ¡Todo suma ${s}!`, casa: 'Casilla' }
  };
  K.registrar('quadrado_magico', Id.rodadas({
    titulo: '🔳 Quadrado Mágico', nomeJogo: 'Quadrado Mágico', idFase: 'Quadrado Mágico 9', rodadas: 3, fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_MAGICO), q = Motor.quadradoMagico(j.nivel);
      const regra = q.mostraSoma ? t.regra(q.soma) : t.semSoma;
      j.palco.classList.add('kj-polegar');
      j.palco.dataset.alvo = q.resposta.join(',');
      j.palco.innerHTML = `${Id.enunciado(regra)}
        <div class="kj-magico" data-no-i18n>${q.grade.map((v, i) =>
          `<button type="button" class="kj-mag-casa${v ? ' dada' : ''}" data-i="${i}" aria-label="${t.casa} ${i + 1}">${v || ''}</button>`).join('')}</div>
        <div class="kj-embaixo kj-mag-fichas" style="--n:${q.fichas.length <= 5 ? q.fichas.length : Math.ceil(q.fichas.length / 2)}" data-no-i18n>${q.fichas.map(v =>
          `<button type="button" class="kj-btn kj-mag-ficha" data-v="${v}">${v}</button>`).join('')}</div>`;
      const casas = [...j.palco.querySelectorAll('.kj-mag-casa')];
      let escolhida = null;
      const escolherCasa = casa => { escolhida = casa; casas.forEach(b => b.classList.toggle('sel', b === casa)); };
      casas.forEach(b => b.addEventListener('click', () => {
        if (j.travado() || b.textContent) return;
        tom(600, 50);
        escolherCasa(b);
      }));
      escolherCasa(casas.find(b => !b.textContent));
      j.palco.querySelectorAll('.kj-mag-ficha').forEach(ficha => ficha.addEventListener('click', () => {
        if (j.travado() || !escolhida) return;
        if (q.resposta[Number(escolhida.dataset.i)] !== Number(ficha.dataset.v)) {
          j.errou(ficha, q.mostraSoma ? t.nao(q.soma) : t.naoSem, true);
          return;
        }
        escolhida.textContent = ficha.dataset.v;
        escolhida.classList.add('posta');
        ficha.disabled = true;
        tom(784, 90);
        const proxima = casas.find(b => !b.textContent);
        escolherCasa(proxima || null);
        if (!proxima) j.acertou(t.certo(q.soma), { pronto: true });
      }));
      j.dizer(regra, true);
    }
  }));

  // ======================================================================
  // 🕵️ DETETIVE DE ENIGMAS: quem tem o quê, só com as pistas
  // ======================================================================
  const NOMES = ['Ana', 'Beto', 'Caio', 'Duda'];
  const item = (e, pt, en, es) => ({ e, tem: [pt, en, es], nao: ['não ' + pt, "doesn't " + en.replace(/^has/, 'have').replace(/^eats/, 'eat'), 'no ' + es] });
  const COISAS = [
    { icone: '🐾', itens: [
      item('🐶', 'tem o cachorro', 'has the dog', 'tiene el perro'),
      item('🐱', 'tem o gato', 'has the cat', 'tiene el gato'),
      item('🐟', 'tem o peixe', 'has the fish', 'tiene el pez'),
      item('🐢', 'tem a tartaruga', 'has the turtle', 'tiene la tortuga') ] },
    { icone: '🍽️', itens: [
      item('🍎', 'come maçã', 'eats apples', 'come manzana'),
      item('🍌', 'come banana', 'eats bananas', 'come plátano'),
      item('🍇', 'come uva', 'eats grapes', 'come uvas'),
      item('🍓', 'come morango', 'eats strawberries', 'come fresas') ] }
  ];
  const TX_ENIGMA = {
    pt: { um: 'Cada um tem um bicho diferente. Quem tem qual?', dois: 'Cada um tem um bicho e uma comida diferentes. Quem tem o quê?', nao: n => `Ainda não bate. Leia de novo a pista ${n}.`, certo: 'Isso! Você desvendou o enigma!', casa: 'de quem é', junto: (a, b) => `Quem ${a.tem[0]} também ${b.tem[0]}.`, longe: (a, b) => `Quem ${a.tem[0]} ${b.nao[0]}.` },
    en: { um: 'Each one has a different pet. Who has which?', dois: 'Each one has a different pet and food. Who has what?', nao: n => `Not yet. Read clue ${n} again.`, certo: 'Yes! You solved the puzzle!', casa: 'whose', junto: (a, b) => `Whoever ${a.tem[1]} also ${b.tem[1]}.`, longe: (a, b) => `Whoever ${a.tem[1]} ${b.nao[1]}.` },
    es: { um: 'Cada uno tiene una mascota distinta. ¿Quién tiene cuál?', dois: 'Cada uno tiene una mascota y una comida distintas. ¿Quién tiene qué?', nao: n => `Todavía no. Lee otra vez la pista ${n}.`, certo: '¡Sí! ¡Resolviste el enigma!', casa: 'de quién es', junto: (a, b) => `Quien ${a.tem[2]} también ${b.tem[2]}.`, longe: (a, b) => `Quien ${a.tem[2]} ${b.nao[2]}.` }
  };
  const TAMANHOS = [[3, 1], [3, 2], [4, 2]]; // [pessoas, tipos de coisa]
  K.registrar('enigma', Id.rodadas({
    titulo: '🕵️ Enigmas', nomeJogo: 'Detetive', idFase: 'Detetive 9', rodadas: 3, fases: 3,
    montar(j) {
      const t = Id.noIdioma(TX_ENIGMA), l = L();
      const [n, tipos] = TAMANHOS[j.nivel];
      const coisas = COISAS.slice(0, tipos).map(c => ({ icone: c.icone, itens: sortear(c.itens, n) }));
      const { solucao, pistas } = Motor.enigma(n, tipos);
      const coisa = (c, i) => coisas[c].itens[i];
      const frase = x => (x.t === 'tem' || x.t === 'nao' ? `${NOMES[x.p]} ${coisa(x.c, x.i)[x.t][l]}.` : t[x.t](coisa(x.c1, x.i1), coisa(x.c2, x.i2)));
      const frases = pistas.map(frase);
      const intro = tipos === 1 ? t.um : t.dois;
      j.palco.classList.add('kj-polegar');
      j.palco.dataset.alvo = solucao.map(linha => linha.join('')).join('|');
      j.palco.innerHTML = `${Id.enunciado(intro)}
        <ol class="kj-pistas" data-no-i18n>${frases.map(f => `<li>${f}</li>`).join('')}</ol>
        <div class="kj-embaixo kj-enigma" data-no-i18n>
          <div class="kj-enigma-tab" style="--n:${n}"><span></span>${NOMES.slice(0, n).map(nome => `<b>${nome}</b>`).join('')}
            ${coisas.map((c, ci) => `<i>${c.icone}</i>${NOMES.slice(0, n).map((nome, p) =>
              `<button type="button" class="kj-enigma-casa" data-c="${ci}" data-p="${p}" aria-label="${t.casa} ${nome}"></button>`).join('')}`).join('')}</div>
          <div class="kj-enigma-itens" style="--n:${n}"></div>
        </div>`;
      const escolha = coisas.map(() => Array(n).fill(null));
      const casas = [...j.palco.querySelectorAll('.kj-enigma-casa')];
      const itens = j.palco.querySelector('.kj-enigma-itens');
      const linhasPista = [...j.palco.querySelectorAll('.kj-pistas li')];
      let atual = [0, 0]; // [tipo, pessoa]
      function pintar() {
        casas.forEach(b => {
          const c = Number(b.dataset.c), p = Number(b.dataset.p), i = escolha[c][p];
          b.textContent = i === null ? '❓' : coisa(c, i).e;
          b.classList.toggle('sel', c === atual[0] && p === atual[1]);
        });
        itens.innerHTML = coisas[atual[0]].itens.map((x, i) =>
          `<button type="button" class="kj-btn kj-enigma-item${escolha[atual[0]].includes(i) ? ' usado' : ''}" data-i="${i}" aria-label="${x.tem[l]}">${x.e}</button>`).join('');
      }
      casas.forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        atual = [Number(b.dataset.c), Number(b.dataset.p)];
        tom(600, 50);
        pintar();
      }));
      itens.addEventListener('click', ev => {
        const b = ev.target.closest('.kj-enigma-item');
        if (!b || j.travado()) return;
        const [c, p] = atual, i = Number(b.dataset.i), antes = escolha[c].indexOf(i);
        if (antes >= 0) escolha[c][antes] = null; // cada coisa é de uma pessoa só
        escolha[c][p] = i;
        tom(660 + i * 60, 70);
        linhasPista.forEach(li => li.classList.remove('errada'));
        const vaga = casas.find(x => escolha[Number(x.dataset.c)][Number(x.dataset.p)] === null);
        if (vaga) atual = [Number(vaga.dataset.c), Number(vaga.dataset.p)];
        pintar();
        if (vaga) return;
        const errada = pistas.findIndex(x => !Motor.valePista(x, escolha));
        if (errada < 0) { j.acertou(t.certo, { pronto: true }); return; }
        linhasPista[errada].classList.add('errada');
        j.errou(linhasPista[errada], t.nao(errada + 1), true);
      });
      pintar();
      j.dizer(intro, true);
      j.guardarFala(() => Id.falarPronto(`${intro} ${frases.join(' ')}`));
    }
  }));

  // ======================================================================
  // Perguntas com explicação (planetas e laboratório). Cada uma: [figura, pergunta, [certa, outras...], explicação]
  // ======================================================================
  const TX_QUIZ = {
    pt: { isso: 'Isso!', tente: 'Ainda não. Pense mais um pouco.' },
    en: { isso: 'Yes!', tente: 'Not yet. Think a bit more.' },
    es: { isso: '¡Sí!', tente: 'Todavía no. Piensa un poco más.' }
  };
  let filaPerguntas = [];
  function perguntar(j, banco) {
    const l = L(), t = Id.noIdioma(TX_QUIZ);
    if (!j.rodada) filaPerguntas = embaralhar(banco);
    const [figura, pergunta, opcoes, explica] = filaPerguntas[j.rodada % filaPerguntas.length];
    j.palco.classList.add('kj-polegar');
    j.palco.innerHTML = `${Id.enunciado(pergunta[l], `<div class="kj-figura">${figura}</div>`)}<p class="kj-explica" data-no-i18n aria-live="polite"></p>`;
    const g = Id.respostas(j, embaralhar(opcoes.map((o, v) => ({ v, html: Id.esc(o[l]) }))), 0,
      () => { j.palco.querySelector('.kj-explica').textContent = explica[l]; return `${t.isso} ${explica[l]}`; },
      t.tente, espera(explica[l]));
    g.classList.add('kj-lista', 'kj-embaixo');
    j.dizer(pergunta[l], true);
  }

  // ---------- Planetas ----------
  const PLANETAS = [
    ['mercurio', '#9ca3af', 'Mercúrio', 'Mercury', 'Mercurio'], ['venus', '#e7c37a', 'Vênus', 'Venus', 'Venus'],
    ['terra', '#3b82f6', 'Terra', 'Earth', 'Tierra'], ['marte', '#ef4444', 'Marte', 'Mars', 'Marte'],
    ['jupiter', '#d9a066', 'Júpiter', 'Jupiter', 'Júpiter'], ['saturno', '#e3c16f', 'Saturno', 'Saturn', 'Saturno'],
    ['urano', '#67e8f9', 'Urano', 'Uranus', 'Urano'], ['netuno', '#2563eb', 'Netuno', 'Neptune', 'Neptuno']
  ];
  const nomePlaneta = i => [PLANETAS[i][2], PLANETAS[i][3], PLANETAS[i][4]];
  const TX_ORDEM = {
    pt: { regra: 'Toque nos planetas em ordem: do mais perto do Sol ao mais longe.', nao: 'Esse fica mais longe. Qual vem antes?', certo: 'Isso! Você colocou os planetas em ordem!' },
    en: { regra: 'Tap the planets in order: from the closest to the Sun to the farthest.', nao: 'That one is farther away. Which comes first?', certo: 'Yes! You put the planets in order!' },
    es: { regra: 'Toca los planetas en orden: del más cercano al Sol al más lejano.', nao: 'Ese está más lejos. ¿Cuál va antes?', certo: '¡Sí! ¡Pusiste los planetas en orden!' }
  };
  const SISTEMA = [
    ['☀️', ['Qual é o planeta mais perto do Sol?', 'Which planet is closest to the Sun?', '¿Cuál es el planeta más cercano al Sol?'],
      [nomePlaneta(0), nomePlaneta(1), nomePlaneta(2), nomePlaneta(3)],
      ['Mercúrio é o primeiro planeta a partir do Sol.', 'Mercury is the first planet from the Sun.', 'Mercurio es el primer planeta desde el Sol.']],
    ['🔭', ['Qual é o maior planeta?', 'Which is the biggest planet?', '¿Cuál es el planeta más grande?'],
      [nomePlaneta(4), nomePlaneta(5), nomePlaneta(7), nomePlaneta(2)],
      ['Júpiter é tão grande que caberiam mais de mil Terras dentro dele.', 'Jupiter is so big that more than a thousand Earths could fit inside it.', 'Júpiter es tan grande que dentro caben más de mil Tierras.']],
    ['🔭', ['Qual é o menor planeta?', 'Which is the smallest planet?', '¿Cuál es el planeta más pequeño?'],
      [nomePlaneta(0), nomePlaneta(3), nomePlaneta(1), nomePlaneta(7)],
      ['Mercúrio é o menor: é só um pouco maior que a nossa Lua.', 'Mercury is the smallest: only a bit bigger than our Moon.', 'Mercurio es el más pequeño: solo un poco más grande que nuestra Luna.']],
    ['🔭', ['Qual é o planeta vermelho?', 'Which is the red planet?', '¿Cuál es el planeta rojo?'],
      [nomePlaneta(3), nomePlaneta(1), nomePlaneta(4), nomePlaneta(5)],
      ['O chão de Marte tem ferrugem, por isso ele é avermelhado.', 'The ground on Mars has rust, so it looks reddish.', 'El suelo de Marte tiene óxido, por eso se ve rojizo.']],
    ['🔥', ['Qual é o planeta mais quente?', 'Which is the hottest planet?', '¿Cuál es el planeta más caliente?'],
      [nomePlaneta(1), nomePlaneta(0), nomePlaneta(3), nomePlaneta(4)],
      ['As nuvens grossas de Vênus prendem o calor.', 'The thick clouds of Venus trap the heat.', 'Las nubes espesas de Venus atrapan el calor.']],
    ['🔭', ['Qual planeta tem anéis que dá para ver bem?', 'Which planet has rings that are easy to see?', '¿Qué planeta tiene anillos que se ven bien?'],
      [nomePlaneta(5), nomePlaneta(3), nomePlaneta(1), nomePlaneta(0)],
      ['Os anéis de Saturno são feitos de pedaços de gelo e pedra.', "Saturn's rings are made of pieces of ice and rock.", 'Los anillos de Saturno son pedazos de hielo y roca.']],
    ['🔭', ['Qual é o planeta mais longe do Sol?', 'Which planet is farthest from the Sun?', '¿Cuál es el planeta más lejano del Sol?'],
      [nomePlaneta(7), nomePlaneta(6), nomePlaneta(5), nomePlaneta(4)],
      ['Netuno é o oitavo planeta, o mais distante.', 'Neptune is the eighth planet, the most distant.', 'Neptuno es el octavo planeta, el más lejano.']],
    ['🔭', ['Qual planeta gira deitado, quase de lado?', 'Which planet spins lying down, almost on its side?', '¿Qué planeta gira acostado, casi de lado?'],
      [nomePlaneta(6), nomePlaneta(7), nomePlaneta(5), nomePlaneta(4)],
      ['Urano é tão inclinado que parece rolar em volta do Sol.', 'Uranus is so tilted that it seems to roll around the Sun.', 'Urano está tan inclinado que parece rodar alrededor del Sol.']],
    ['🚀', ['Quantos planetas tem o Sistema Solar?', 'How many planets are in the Solar System?', '¿Cuántos planetas tiene el Sistema Solar?'],
      [['8', '8', '8'], ['7', '7', '7'], ['9', '9', '9'], ['12', '12', '12']],
      ['São oito. Desde 2006, Plutão é chamado de planeta anão.', 'There are eight. Since 2006, Pluto is called a dwarf planet.', 'Son ocho. Desde 2006, Plutón se llama planeta enano.']]
  ];
  const ESPACO = [
    ['☀️', ['O que é o Sol?', 'What is the Sun?', '¿Qué es el Sol?'],
      [['Uma estrela', 'A star', 'Una estrella'], ['Um planeta', 'A planet', 'Un planeta'], ['Uma lua', 'A moon', 'Una luna']],
      ['O Sol é a estrela mais perto de nós.', 'The Sun is the closest star to us.', 'El Sol es la estrella más cercana a nosotros.']],
    ['🌍', ['Por que existem o dia e a noite?', 'Why do we have day and night?', '¿Por qué existen el día y la noche?'],
      [['Porque a Terra gira', 'Because the Earth spins', 'Porque la Tierra gira'], ['Porque o Sol apaga', 'Because the Sun switches off', 'Porque el Sol se apaga'], ['Porque a Lua tampa o Sol', 'Because the Moon covers the Sun', 'Porque la Luna tapa el Sol']],
      ['A Terra gira: o lado virado para o Sol está de dia.', 'The Earth spins: the side facing the Sun has daytime.', 'La Tierra gira: el lado que mira al Sol está de día.']],
    ['🌍', ['Quanto tempo a Terra leva para dar uma volta no Sol?', 'How long does the Earth take to go around the Sun?', '¿Cuánto tarda la Tierra en dar la vuelta al Sol?'],
      [['Um ano', 'One year', 'Un año'], ['Um dia', 'One day', 'Un día'], ['Um mês', 'One month', 'Un mes']],
      ['Uma volta inteira leva um ano, uns 365 dias.', 'One full trip takes a year, about 365 days.', 'Una vuelta entera dura un año, unos 365 días.']],
    ['⛅', ['Por que existem as estações do ano?', 'Why do we have seasons?', '¿Por qué existen las estaciones?'],
      [['Porque a Terra é inclinada', 'Because the Earth is tilted', 'Porque la Tierra está inclinada'], ['Porque o Sol muda de tamanho', 'Because the Sun changes size', 'Porque el Sol cambia de tamaño'], ['Por causa das nuvens', 'Because of the clouds', 'Por culpa de las nubes']],
      ['Como a Terra é inclinada, cada parte recebe mais ou menos sol durante o ano.', 'Because the Earth is tilted, each part gets more or less sunlight during the year.', 'Como la Tierra está inclinada, cada parte recibe más o menos sol durante el año.']],
    ['🌙', ['Por que a Lua brilha?', 'Why does the Moon shine?', '¿Por qué brilla la Luna?'],
      [['Ela reflete a luz do Sol', 'It reflects sunlight', 'Refleja la luz del Sol'], ['Ela tem fogo', 'It is on fire', 'Tiene fuego'], ['Ela é uma estrela', 'It is a star', 'Es una estrella']],
      ['A Lua não faz luz: ela reflete a luz do Sol.', 'The Moon makes no light: it reflects sunlight.', 'La Luna no produce luz: refleja la del Sol.']],
    ['🌞', ['No eclipse do Sol, quem fica na frente dele?', 'In a solar eclipse, what gets in front of the Sun?', 'En un eclipse de Sol, ¿quién se pone delante?'],
      [['A Lua', 'The Moon', 'La Luna'], ['A Terra', 'The Earth', 'La Tierra'], ['Marte', 'Mars', 'Marte']],
      ['A Lua passa entre o Sol e a Terra. Nunca olhe direto para o Sol!', 'The Moon passes between the Sun and the Earth. Never look straight at the Sun!', 'La Luna pasa entre el Sol y la Tierra. ¡Nunca mires directo al Sol!']],
    ['🚀', ['O que mantém os planetas girando em volta do Sol?', 'What keeps the planets going around the Sun?', '¿Qué mantiene a los planetas girando alrededor del Sol?'],
      [['A gravidade', 'Gravity', 'La gravedad'], ['O vento', 'The wind', 'El viento'], ['Ímãs gigantes', 'Giant magnets', 'Imanes gigantes']],
      ['A gravidade do Sol puxa os planetas e não deixa que eles escapem.', "The Sun's gravity pulls the planets and keeps them from flying away.", 'La gravedad del Sol atrae a los planetas y no deja que se escapen.']],
    ['⭐', ['Como se chama a nossa galáxia?', 'What is our galaxy called?', '¿Cómo se llama nuestra galaxia?'],
      [['Via Láctea', 'Milky Way', 'Vía Láctea'], ['Andrômeda', 'Andromeda', 'Andrómeda'], ['Sistema Solar', 'Solar System', 'Sistema Solar']],
      ['O Sistema Solar fica na galáxia chamada Via Láctea.', 'The Solar System is in the galaxy called the Milky Way.', 'El Sistema Solar está en la galaxia llamada Vía Láctea.']],
    ['🌙', ['Quem foi a primeira pessoa a pisar na Lua?', 'Who was the first person to walk on the Moon?', '¿Quién fue la primera persona en pisar la Luna?'],
      [['Neil Armstrong', 'Neil Armstrong', 'Neil Armstrong'], ['Santos Dumont', 'Santos Dumont', 'Santos Dumont'], ['Isaac Newton', 'Isaac Newton', 'Isaac Newton']],
      ['O astronauta Neil Armstrong pisou na Lua em 1969.', 'Astronaut Neil Armstrong walked on the Moon in 1969.', 'El astronauta Neil Armstrong pisó la Luna en 1969.']]
  ];
  const bolinha = i => `<span class="kj-planeta kj-pl-${PLANETAS[i][0]}" style="--c:${PLANETAS[i][1]}"></span>`;
  K.registrar('planetas_maiores', Id.rodadas({
    titulo: '🔭 Planetas', nomeJogo: 'Planetas', idFase: 'Planetas 9', rodadas: 5, fases: 3,
    montar(j) {
      if (j.nivel) { perguntar(j, j.nivel === 1 ? SISTEMA : ESPACO); return; }
      const t = Id.noIdioma(TX_ORDEM), l = L();
      const todos = PLANETAS.map((p, i) => i);
      const quais = j.rodada === 4 ? todos : sortear(todos, 5); // a última rodada é com os oito
      j.palco.classList.add('kj-polegar');
      j.palco.innerHTML = Id.enunciado(t.regra, '<div class="kj-figura">☀️</div>');
      const lista = Id.emOrdem(j, quais.map(i => ({ v: i, figura: bolinha(i), texto: nomePlaneta(i)[l] })), t.certo, t.nao);
      lista.classList.add('kj-embaixo');
      if (quais.length > 5) lista.classList.add('kj-ordem2');
      j.dizer(t.regra, true);
    }
  }));

  // ---------- 🧪 Laboratório: misturas, mudanças de estado e experiências ----------
  const NA_AGUA = { some: ['Some na água', 'It dissolves', 'Se disuelve'], boia: ['Fica em cima', 'It floats', 'Queda arriba'], afunda: ['Vai para o fundo', 'It sinks', 'Se va al fondo'] };
  const agua = (figura, pergunta, certa, explica) => [figura, pergunta, [certa].concat(['some', 'boia', 'afunda'].filter(x => x !== certa)).map(x => NA_AGUA[x]), explica];
  const MISTURAR = [
    agua('🧂', ['Uma colher de sal na água. O que acontece?', 'A spoon of salt in water. What happens?', 'Una cucharada de sal en agua. ¿Qué pasa?'], 'some',
      ['O sal se dissolve: a gente não vê, mas a água fica salgada.', "The salt dissolves: you can't see it, but the water tastes salty.", 'La sal se disuelve: no se ve, pero el agua queda salada.']),
    agua('🍬', ['Açúcar na água, mexendo bem. O que acontece?', 'Sugar in water, stirred well. What happens?', 'Azúcar en agua, removiendo bien. ¿Qué pasa?'], 'some',
      ['O açúcar se dissolve e a água fica doce.', 'The sugar dissolves and the water turns sweet.', 'El azúcar se disuelve y el agua queda dulce.']),
    agua('🛢️', ['Óleo na água. Para onde o óleo vai?', 'Oil in water. Where does the oil go?', 'Aceite en agua. ¿A dónde va el aceite?'], 'boia',
      ['O óleo não se mistura com a água e, por ser mais leve, fica por cima.', "Oil doesn't mix with water and, being lighter, stays on top.", 'El aceite no se mezcla con el agua y, al ser más ligero, queda arriba.']),
    agua('🏖️', ['Um punhado de areia na água. O que acontece?', 'A handful of sand in water. What happens?', 'Un puñado de arena en agua. ¿Qué pasa?'], 'afunda',
      ['A areia não se dissolve: os grãos descem para o fundo.', "Sand doesn't dissolve: the grains go down to the bottom.", 'La arena no se disuelve: los granos bajan al fondo.']),
    agua('🍎', ['Uma maçã inteira na água. O que acontece?', 'A whole apple in water. What happens?', 'Una manzana entera en agua. ¿Qué pasa?'], 'boia',
      ['A maçã tem ar por dentro, por isso ela boia.', 'An apple has air inside, so it floats.', 'La manzana tiene aire por dentro, por eso flota.']),
    agua('🔑', ['Uma chave na água. O que acontece?', 'A key in water. What happens?', 'Una llave en agua. ¿Qué pasa?'], 'afunda',
      ['O metal é muito pesado para o tamanho dele, por isso a chave afunda.', 'Metal is very heavy for its size, so the key sinks.', 'El metal pesa mucho para su tamaño, por eso la llave se hunde.']),
    agua('🥚', ['Um ovo fresco num copo de água sem sal. O que acontece?', 'A fresh egg in a glass of plain water. What happens?', 'Un huevo fresco en un vaso de agua sin sal. ¿Qué pasa?'], 'afunda',
      ['Na água sem sal, o ovo fresco afunda.', 'In plain water, a fresh egg sinks.', 'En agua sin sal, el huevo fresco se hunde.']),
    agua('🥚🧂', ['Um ovo em água com muito, muito sal. O que acontece?', 'An egg in very, very salty water. What happens?', 'Un huevo en agua con muchísima sal. ¿Qué pasa?'], 'boia',
      ['A água com muito sal fica mais pesada e consegue segurar o ovo.', 'Very salty water is heavier and can hold the egg up.', 'El agua muy salada pesa más y logra sostener el huevo.'])
  ];
  const ESTADOS = [
    ['❄️☀️', ['O gelo no sol vira o quê?', 'What does ice in the sun turn into?', '¿En qué se convierte el hielo al sol?'],
      [['Água', 'Water', 'Agua'], ['Vapor de uma vez', 'Steam right away', 'Vapor de golpe'], ['Areia', 'Sand', 'Arena']],
      ['É o derretimento: o gelo esquenta e vira água.', 'This is melting: the ice warms up and becomes water.', 'Es la fusión: el hielo se calienta y se vuelve agua.']],
    ['💧', ['Água dentro do congelador vira o quê?', 'What does water in the freezer turn into?', '¿En qué se convierte el agua en el congelador?'],
      [['Gelo', 'Ice', 'Hielo'], ['Vapor', 'Steam', 'Vapor'], ['Óleo', 'Oil', 'Aceite']],
      ['É a solidificação: com muito frio, a água fica dura.', 'This is freezing: when very cold, water turns hard.', 'Es la solidificación: con mucho frío, el agua se endurece.']],
    ['🔥💧', ['A água fervendo na panela solta o quê?', 'What comes out of boiling water?', '¿Qué suelta el agua al hervir?'],
      [['Vapor', 'Steam', 'Vapor'], ['Gelo', 'Ice', 'Hielo'], ['Sal', 'Salt', 'Sal']],
      ['A água vira vapor e sobe. Cuidado: queima!', 'Water turns into steam and rises. Careful: it burns!', 'El agua se vuelve vapor y sube. ¡Cuidado: quema!']],
    ['🥤', ['Um copo bem gelado fica molhado por fora. De onde vem essa água?', 'A very cold glass gets wet outside. Where does that water come from?', 'Un vaso muy frío se moja por fuera. ¿De dónde sale esa agua?'],
      [['Do ar', 'From the air', 'Del aire'], ['De dentro do copo', 'From inside the glass', 'De dentro del vaso'], ['Da mesa', 'From the table', 'De la mesa']],
      ['É a condensação: o vapor do ar encosta no copo frio e vira gotas.', 'This is condensation: vapor in the air touches the cold glass and becomes drops.', 'Es la condensación: el vapor del aire toca el vaso frío y se vuelve gotas.']],
    ['👕☀️', ['A roupa molhada no varal seca. Para onde foi a água?', 'Wet clothes dry on the line. Where did the water go?', 'La ropa mojada se seca al sol. ¿A dónde fue el agua?'],
      [['Virou vapor no ar', 'It became vapor in the air', 'Se volvió vapor en el aire'], ['Sumiu para sempre', 'It vanished forever', 'Desapareció para siempre'], ['Virou gelo', 'It became ice', 'Se volvió hielo']],
      ['É a evaporação: aos poucos a água vira vapor e vai para o ar.', 'This is evaporation: little by little the water becomes vapor and goes into the air.', 'Es la evaporación: poco a poco el agua se vuelve vapor y va al aire.']],
    ['☁️🌧️', ['Do que as nuvens são feitas?', 'What are clouds made of?', '¿De qué están hechas las nubes?'],
      [['De gotinhas de água', 'Tiny water drops', 'De gotitas de agua'], ['De fumaça', 'Smoke', 'De humo'], ['De algodão', 'Cotton', 'De algodón']],
      ['Quando as gotinhas se juntam e ficam pesadas, chove.', 'When the drops join and get heavy, it rains.', 'Cuando las gotitas se juntan y pesan mucho, llueve.']]
  ];
  const EXPERIENCIAS = [
    ['🧪', ['Vinagre com bicarbonato de sódio. O que acontece?', 'Vinegar with baking soda. What happens?', 'Vinagre con bicarbonato. ¿Qué pasa?'],
      [['Faz muitas bolhas', 'It makes lots of bubbles', 'Hace muchas burbujas'], ['Vira gelo', 'It turns into ice', 'Se vuelve hielo'], ['Fica azul', 'It turns blue', 'Se pone azul']],
      ['Os dois juntos soltam um gás, o gás carbônico. Dá para fazer com um adulto!', 'Together they release a gas, carbon dioxide. You can try it with an adult!', 'Juntos sueltan un gas, dióxido de carbono. ¡Puedes probarlo con un adulto!']],
    ['🧲', ['O que o ímã consegue puxar?', 'What can a magnet pull?', '¿Qué puede atraer un imán?'],
      [['Um clipe de aço', 'A steel paper clip', 'Un clip de acero'], ['Um lápis de madeira', 'A wooden pencil', 'Un lápiz de madera'], ['Um copo de plástico', 'A plastic cup', 'Un vaso de plástico']],
      ['O ímã atrai coisas de ferro e de aço.', 'Magnets attract things made of iron and steel.', 'El imán atrae cosas de hierro y de acero.']],
    ['🏖️💧', ['Como separar a areia da água?', 'How can you separate sand from water?', '¿Cómo separar la arena del agua?'],
      [['Coando num filtro', 'Pouring it through a filter', 'Colándola por un filtro'], ['Soprando', 'Blowing on it', 'Soplando'], ['Colocando sal', 'Adding salt', 'Echando sal']],
      ['O filtro deixa a água passar e segura a areia.', 'The filter lets the water through and keeps the sand.', 'El filtro deja pasar el agua y retiene la arena.']],
    ['🧂💧', ['Como tirar o sal da água do mar?', 'How can you get the salt out of sea water?', '¿Cómo sacar la sal del agua de mar?'],
      [['Deixando a água evaporar', 'Letting the water evaporate', 'Dejando evaporar el agua'], ['Coando num pano', 'Pouring it through a cloth', 'Colándola con un paño'], ['Usando um ímã', 'Using a magnet', 'Usando un imán']],
      ['A água vai embora como vapor e o sal fica. É assim que as salinas fazem.', 'The water leaves as vapor and the salt stays. Salt farms work like this.', 'El agua se va como vapor y la sal se queda. Así funcionan las salinas.']],
    ['📎🏖️', ['Como tirar pregos que caíram na areia, sem catar um por um?', 'How can you get nails out of sand without picking them one by one?', '¿Cómo sacar clavos de la arena sin recogerlos uno a uno?'],
      [['Com um ímã', 'With a magnet', 'Con un imán'], ['Com água quente', 'With hot water', 'Con agua caliente'], ['Com um ventilador', 'With a fan', 'Con un ventilador']],
      ['O ímã puxa os pregos de ferro e deixa a areia.', 'The magnet pulls the iron nails and leaves the sand.', 'El imán atrae los clavos de hierro y deja la arena.']],
    ['🌱', ['Uma planta fica muitos dias sem luz. O que acontece?', 'A plant goes many days without light. What happens?', 'Una planta pasa muchos días sin luz. ¿Qué pasa?'],
      [['Fica fraca e amarelada', 'It gets weak and yellowish', 'Se pone débil y amarillenta'], ['Cresce mais verde', 'It grows greener', 'Crece más verde'], ['Não muda nada', 'Nothing changes', 'No cambia nada']],
      ['A planta usa a luz para fazer o próprio alimento.', 'Plants use light to make their own food.', 'La planta usa la luz para fabricar su alimento.']],
    ['🌈', ['Quando o arco-íris aparece?', 'When does a rainbow appear?', '¿Cuándo aparece el arco iris?'],
      [['Quando o sol bate nas gotas de chuva', 'When sunlight hits raindrops', 'Cuando el sol da en las gotas de lluvia'], ['Quando a Lua está cheia', 'When the Moon is full', 'Cuando hay luna llena'], ['Quando venta muito', 'When it is very windy', 'Cuando hace mucho viento']],
      ['As gotas separam a luz do sol em várias cores.', 'The drops split sunlight into many colors.', 'Las gotas separan la luz del sol en varios colores.']]
  ];
  K.registrar('laboratorio', Id.rodadas({
    titulo: '🧪 Laboratório', nomeJogo: 'Misturas', idFase: 'Misturas 9', rodadas: 5, fases: 3,
    montar(j) { perguntar(j, [MISTURAR, ESTADOS, EXPERIENCIAS][j.nivel]); }
  }));
})();

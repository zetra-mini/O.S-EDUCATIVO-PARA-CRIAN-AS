/*
 * Jogos de palavras por idade (docs/JOGOS_POR_IDADE.md). 6 a 8 anos: Monte a Palavra, Caça-Palavras e Leia e
 * Responda. 9 a 12: Fábrica de Palavras, Cruzadinha, Qual se escreve? e Leia e Descubra.
 * Cada língua tem o seu banco (sílabas e rimas mudam), por isso o conteúdo não passa pelo tradutor.
 */
(function () {
  'use strict';
  const Id = window.KidIdade;
  const Motor = window.KidMotores;
  if (!Id || !Motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, embaralhar, sortear, escolher, tom } = M;

  // ======================================================================
  // 🔤 MONTE A PALAVRA: em português e espanhol, por sílabas; em inglês, por letras
  // ======================================================================
  const PALAVRAS = {
    pt: [
      [['🐱', 'ga-to'], ['🐸', 'sa-po'], ['🦆', 'pa-to'], ['🏠', 'ca-sa'], ['⚽', 'bo-la'], ['🌙', 'lu-a'], ['🐄', 'va-ca'], ['🍰', 'bo-lo'], ['🌹', 'ro-sa'], ['🕯️', 've-la'], ['🎲', 'da-do'], ['🐻', 'ur-so']],
      [['🍌', 'ba-na-na'], ['🐒', 'ma-ca-co'], ['🐊', 'ja-ca-ré'], ['🍅', 'to-ma-te'], ['🦒', 'gi-ra-fa'], ['👟', 'sa-pa-to'], ['🥕', 'ce-nou-ra'], ['🐪', 'ca-me-lo'], ['🍓', 'mo-ran-go']],
      [['🐘', 'e-le-fan-te'], ['🦋', 'bor-bo-le-ta'], ['🍫', 'cho-co-la-te'], ['🐢', 'tar-ta-ru-ga'], ['🍍', 'a-ba-ca-xi'], ['🍉', 'me-lan-ci-a'], ['🚲', 'bi-ci-cle-ta']]
    ],
    en: [
      [['🐱', 'c-a-t'], ['🐶', 'd-o-g'], ['☀️', 's-u-n'], ['🐷', 'p-i-g'], ['🚌', 'b-u-s'], ['🎩', 'h-a-t'], ['🐄', 'c-o-w'], ['🐝', 'b-e-e'], ['🔑', 'k-e-y'], ['🥚', 'e-g-g']],
      [['🐸', 'f-r-o-g'], ['🦆', 'd-u-c-k'], ['🐟', 'f-i-s-h'], ['🍰', 'c-a-k-e'], ['🌙', 'm-o-o-n'], ['🌳', 't-r-e-e'], ['⭐', 's-t-a-r'], ['📖', 'b-o-o-k'], ['🥛', 'm-i-l-k']],
      [['🍎', 'a-p-p-l-e'], ['🐯', 't-i-g-e-r'], ['🦓', 'z-e-b-r-a'], ['🐴', 'h-o-r-s-e'], ['🏠', 'h-o-u-s-e'], ['🍌', 'b-a-n-a-n-a'], ['🐰', 'r-a-b-b-i-t'], ['🐢', 't-u-r-t-l-e'], ['🐵', 'm-o-n-k-e-y']]
    ],
    es: [
      [['🐱', 'ga-to'], ['🐸', 'sa-po'], ['🦆', 'pa-to'], ['🏠', 'ca-sa'], ['🌙', 'lu-na'], ['🐄', 'va-ca'], ['🌹', 'ro-sa'], ['🐶', 'pe-rro'], ['🎂', 'tor-ta'], ['🎲', 'da-do']],
      [['🍎', 'man-za-na'], ['🍌', 'ba-na-na'], ['🍅', 'to-ma-te'], ['🦒', 'ji-ra-fa'], ['👟', 'za-pa-to'], ['🐰', 'co-ne-jo'], ['🐴', 'ca-ba-llo'], ['🐔', 'ga-lli-na'], ['⚽', 'pe-lo-ta'], ['🐢', 'tor-tu-ga']],
      [['🥕', 'za-na-ho-ria'], ['🦋', 'ma-ri-po-sa'], ['🐘', 'e-le-fan-te'], ['🍫', 'cho-co-la-te'], ['🚲', 'bi-ci-cle-ta'], ['🐊', 'co-co-dri-lo']]
    ]
  };
  const FRASES_MONTE = {
    pt: { monte: p => `Monte a palavra: ${p}!`, certo: p => `${p}! Muito bem!`, errado: 'Essa não é a próxima!' },
    en: { monte: p => `Build the word: ${p}!`, certo: p => `${p}! Well done!`, errado: "That's not the next one!" },
    es: { monte: p => `¡Arma la palabra: ${p}!`, certo: p => `¡${p}! ¡Muy bien!`, errado: '¡Esa no es la siguiente!' }
  };
  let usadas = [];
  K.registrar('monte_palavra', Id.rodadas({
    titulo: '🔤 Monte a Palavra', nomeJogo: 'Monte a Palavra', fases: 3,
    montar(j) {
      const banco = Id.noIdioma(PALAVRAS), f = Id.noIdioma(FRASES_MONTE);
      if (!j.rodada) usadas = [];
      const item = sortear(banco[j.nivel], 1, usadas)[0] || escolher(banco[j.nivel]);
      usadas.push(item);
      const [emoji, divisao] = item;
      const pedacos = divisao.split('-'), palavra = pedacos.join('');
      // pedaços de outras palavras, para escolher de verdade
      const sobras = [...new Set([].concat(...banco[j.nivel].filter(x => x !== item).map(x => x[1].split('-'))))].filter(p => !pedacos.includes(p));
      const fichas = embaralhar(pedacos.concat(sortear(sobras, j.nivel)));
      let feitos = 0;
      j.palco.innerHTML = `
        <div class="kj-destaque"><span class="kg-big-emoji">${emoji}</span></div>
        <div class="kj-vagas" data-resposta="${pedacos.join('|')}" data-no-i18n>${pedacos.map(() => '<span></span>').join('')}</div>
        <div class="kj-linha" data-no-i18n>${fichas.map(p => `<button type="button" class="kj-btn kj-ficha">${p}</button>`).join('')}</div>`;
      j.palco.querySelectorAll('.kj-ficha').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        if (b.textContent !== pedacos[feitos]) { j.errou(b, f.errado, true); return; }
        const vaga = j.palco.querySelectorAll('.kj-vagas span')[feitos];
        vaga.textContent = b.textContent; vaga.classList.add('cheia');
        b.disabled = true; b.style.visibility = 'hidden';
        tom(440 + feitos * 60, 80);
        feitos++;
        if (feitos === pedacos.length) { j.acertou(f.certo(palavra), { pronto: true }); return; }
        if (pedacos[0].length > 1) Id.falarPronto(b.textContent); // fala a sílaba
      }));
      j.dizer(f.monte(palavra), true);
    }
  }));

  // ======================================================================
  // 🔍 CAÇA-PALAVRAS: toque na primeira e na última letra
  // ======================================================================
  const CACA = {
    pt: ['GATO', 'SAPO', 'BOLA', 'CASA', 'PATO', 'LUA', 'SOL', 'FLOR', 'PEIXE', 'VACA', 'MAPA', 'UVA', 'RATO', 'BOLO', 'DEDO', 'PIPA', 'LOBO', 'URSO', 'NUVEM', 'LIVRO'],
    en: ['CAT', 'DOG', 'SUN', 'MOON', 'TREE', 'FISH', 'BIRD', 'BALL', 'STAR', 'CAKE', 'FROG', 'DUCK', 'BOOK', 'MILK', 'LION', 'SHIP'],
    es: ['GATO', 'SAPO', 'SOL', 'LUNA', 'FLOR', 'PATO', 'CASA', 'PEZ', 'VACA', 'MESA', 'NUBE', 'OSO', 'LOBO', 'DADO', 'LEON', 'TREN']
  };
  const TAMANHOS_CACA = [[6, 3, [[0, 1]]], [7, 4, [[0, 1], [1, 0]]], [8, 5, [[0, 1], [1, 0], [1, 1]]]];
  const FRASES_CACA = {
    pt: { ache: 'Ache as palavras! Toque na primeira e na última letra.', achou: p => `Achou ${p}!`, fim: 'Achou todas as palavras!' },
    en: { ache: 'Find the words! Tap the first and the last letter.', achou: p => `You found ${p}!`, fim: 'You found all the words!' },
    es: { ache: '¡Encuentra las palabras! Toca la primera y la última letra.', achou: p => `¡Encontraste ${p}!`, fim: '¡Encontraste todas las palabras!' }
  };
  K.registrar('caca_palavras', Id.rodadas({
    titulo: '🔍 Caça-Palavras', nomeJogo: 'Caça-Palavras', rodadas: 2, fases: 3,
    montar(j) {
      const [tam, quantas, direcoes] = TAMANHOS_CACA[j.nivel];
      const f = Id.noIdioma(FRASES_CACA);
      const palavras = sortear(Id.noIdioma(CACA).filter(p => p.length <= tam - 1), quantas);
      const quadro = Motor.caca(palavras, tam, direcoes) || Motor.caca(palavras.slice(0, 3), tam, [[0, 1]]);
      const faltam = quadro.posicoes.map(p => p.palavra);
      let inicio = null;
      j.palco.dataset.pos = JSON.stringify(quadro.posicoes);
      j.palco.innerHTML = `
        <div class="kj-linha kj-alvos" data-no-i18n>${faltam.map(p => `<span data-p="${p}">${p}</span>`).join('')}</div>
        <div class="kj-caca" style="--n:${tam}" data-no-i18n>${quadro.grade.map((l, r) => l.map((x, c) =>
          `<button type="button" data-r="${r}" data-c="${c}">${x}</button>`).join('')).join('')}</div>`;
      const casa = (r, c) => j.palco.querySelector(`.kj-caca [data-r="${r}"][data-c="${c}"]`);
      j.palco.querySelectorAll('.kj-caca button').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        if (!inicio) { inicio = b; b.classList.add('sel'); tom(600, 50); return; }
        const [r0, c0, r1, c1] = [+inicio.dataset.r, +inicio.dataset.c, +b.dataset.r, +b.dataset.c];
        inicio.classList.remove('sel');
        const primeira = inicio;
        inicio = null;
        if (primeira === b) return;
        const lido = Motor.lerReta(quadro.grade, r0, c0, r1, c1);
        const palavra = [lido, [...lido].reverse().join('')].find(p => faltam.includes(p));
        if (!palavra) { j.errou(b); return; }
        const n = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
        for (let k = 0; k <= n; k++) casa(r0 + Math.sign(r1 - r0) * k, c0 + Math.sign(c1 - c0) * k).classList.add('achada');
        faltam.splice(faltam.indexOf(palavra), 1);
        j.palco.querySelector(`.kj-alvos [data-p="${palavra}"]`).classList.add('achada');
        tom(784, 120);
        if (!faltam.length) j.acertou(f.fim, { pronto: true });
        else Id.falarPronto(f.achou(palavra.toLowerCase()));
      }));
      j.dizer(f.ache, true);
    }
  }));

  // ======================================================================
  // 📗 LEIA E RESPONDA: a criança lê; o 🔊 lê junto se ela pedir
  // [desenho, texto, pergunta, certa, errada, errada]
  // ======================================================================
  const LEITURAS = {
    pt: [
      [
        ['🐶', 'O Tito tem um cachorro. O nome dele é Bidu. Bidu gosta de correr no parque.', 'Qual é o nome do cachorro?', 'Bidu', 'Tito', 'Parque'],
        ['🍎', 'Ana foi à feira com o avô. Eles compraram maçãs vermelhas.', 'O que eles compraram?', 'Maçãs', 'Bananas', 'Pães'],
        ['🌧️', 'Hoje está chovendo. Lia vai usar botas e guarda-chuva.', 'Por que Lia vai usar botas?', 'Porque está chovendo', 'Porque vai dormir', 'Porque está sol'],
        ['🐢', 'A tartaruga anda devagar. Mas ela não desiste e chega ao lago.', 'Aonde a tartaruga chegou?', 'Ao lago', 'À praia', 'À escola'],
        ['🎂', 'Sábado é o aniversário do Caio. Ele vai fazer sete anos.', 'Quantos anos Caio vai fazer?', 'Sete', 'Seis', 'Dez'],
        ['🌱', 'Nina plantou uma semente. Ela coloca água todo dia.', 'O que Nina faz todo dia?', 'Coloca água', 'Come a semente', 'Corta a planta']
      ],
      [
        ['🐝', 'As abelhas voam de flor em flor. Elas juntam néctar para fazer mel. Quando voam, levam pólen de uma flor para outra. Assim, as plantas conseguem dar frutos.', 'O que as abelhas levam de uma flor para outra?', 'Pólen', 'Terra', 'Pedras'],
        ['🚲', 'Pedro ganhou uma bicicleta azul. No começo, ele caiu algumas vezes. Ele respirou fundo e tentou de novo. Depois de uma semana, já andava sozinho.', 'O que Pedro fez depois de cair?', 'Tentou de novo', 'Desistiu', 'Trocou de bicicleta'],
        ['🌕', 'À noite, a Lua aparece no céu. Ela não tem luz própria. A Lua reflete a luz do Sol. Por isso ela parece brilhar.', 'De onde vem a luz que vemos na Lua?', 'Do Sol', 'Da própria Lua', 'Dos postes'],
        ['🦷', 'Sofia estava com dor de dente. A mãe a levou ao dentista. O dentista cuidou do dente e ensinou a escovar direito. Agora Sofia escova os dentes depois de comer.', 'Quem cuidou do dente de Sofia?', 'O dentista', 'A professora', 'O vizinho'],
        ['📚', 'Na escola há uma biblioteca. Toda sexta, cada criança escolhe um livro. Depois de ler, ela conta a história aos amigos. Miguel escolheu um livro sobre dinossauros.', 'Sobre o que é o livro de Miguel?', 'Dinossauros', 'Carros', 'Planetas'],
        ['🌳', 'Perto da casa de Bia há uma árvore grande. Os passarinhos fazem ninho nos galhos. No verão, a família faz piquenique na sombra. Bia gosta de cuidar da árvore.', 'Onde a família faz piquenique?', 'Na sombra da árvore', 'Dentro de casa', 'Na praia']
      ]
    ],
    en: [
      [
        ['🐶', 'Tito has a dog. His name is Buddy. Buddy likes to run in the park.', "What is the dog's name?", 'Buddy', 'Tito', 'Park'],
        ['🍎', 'Ana went to the market with her grandpa. They bought red apples.', 'What did they buy?', 'Apples', 'Bananas', 'Bread'],
        ['🌧️', 'It is raining today. Lia will wear boots and take an umbrella.', 'Why will Lia wear boots?', 'Because it is raining', 'Because she will sleep', 'Because it is sunny'],
        ['🐢', 'The turtle walks slowly. But it does not give up and gets to the lake.', 'Where did the turtle get to?', 'The lake', 'The beach', 'The school'],
        ['🎂', "Saturday is Cai's birthday. He will be seven years old.", 'How old will Cai be?', 'Seven', 'Six', 'Ten'],
        ['🌱', 'Nina planted a seed. She gives it water every day.', 'What does Nina do every day?', 'She gives it water', 'She eats the seed', 'She cuts the plant']
      ],
      [
        ['🐝', 'Bees fly from flower to flower. They collect nectar to make honey. As they fly, they carry pollen from one flower to another. This helps plants grow fruit.', 'What do bees carry between flowers?', 'Pollen', 'Soil', 'Stones'],
        ['🚲', 'Pedro got a blue bike. At first he fell a few times. He took a deep breath and tried again. After one week, he could ride on his own.', 'What did Pedro do after falling?', 'He tried again', 'He gave up', 'He got another bike'],
        ['🌕', 'At night, the Moon shows up in the sky. It has no light of its own. The Moon reflects the light of the Sun. That is why it seems to shine.', 'Where does the Moon light come from?', 'From the Sun', 'From the Moon itself', 'From street lamps'],
        ['🦷', 'Sofia had a toothache. Her mom took her to the dentist. The dentist took care of the tooth and showed her how to brush. Now Sofia brushes after meals.', "Who took care of Sofia's tooth?", 'The dentist', 'The teacher', 'The neighbor'],
        ['📚', 'There is a library at school. Every Friday, each child picks a book. After reading, they tell the story to friends. Miguel picked a book about dinosaurs.', "What is Miguel's book about?", 'Dinosaurs', 'Cars', 'Planets'],
        ['🌳', 'Near Bia’s house there is a big tree. Birds build nests in its branches. In summer, the family has picnics in its shade. Bia likes to take care of the tree.', 'Where does the family have picnics?', 'In the shade of the tree', 'Inside the house', 'At the beach']
      ]
    ],
    es: [
      [
        ['🐶', 'Tito tiene un perro. Se llama Toby. A Toby le gusta correr en el parque.', '¿Cómo se llama el perro?', 'Toby', 'Tito', 'Parque'],
        ['🍎', 'Ana fue al mercado con su abuelo. Compraron manzanas rojas.', '¿Qué compraron?', 'Manzanas', 'Plátanos', 'Panes'],
        ['🌧️', 'Hoy está lloviendo. Lía usará botas y paraguas.', '¿Por qué Lía usará botas?', 'Porque está lloviendo', 'Porque va a dormir', 'Porque hace sol'],
        ['🐢', 'La tortuga camina despacio. Pero no se rinde y llega al lago.', '¿A dónde llegó la tortuga?', 'Al lago', 'A la playa', 'A la escuela'],
        ['🎂', 'El sábado es el cumpleaños de Caio. Va a cumplir siete años.', '¿Cuántos años va a cumplir Caio?', 'Siete', 'Seis', 'Diez'],
        ['🌱', 'Nina sembró una semilla. Le pone agua todos los días.', '¿Qué hace Nina todos los días?', 'Le pone agua', 'Se come la semilla', 'Corta la planta']
      ],
      [
        ['🐝', 'Las abejas vuelan de flor en flor. Juntan néctar para hacer miel. Al volar, llevan polen de una flor a otra. Así las plantas pueden dar frutos.', '¿Qué llevan las abejas de flor en flor?', 'Polen', 'Tierra', 'Piedras'],
        ['🚲', 'Pedro recibió una bicicleta azul. Al principio se cayó algunas veces. Respiró hondo e intentó otra vez. Después de una semana ya andaba solo.', '¿Qué hizo Pedro después de caerse?', 'Intentó otra vez', 'Se rindió', 'Cambió de bicicleta'],
        ['🌕', 'Por la noche, la Luna aparece en el cielo. No tiene luz propia. La Luna refleja la luz del Sol. Por eso parece brillar.', '¿De dónde viene la luz de la Luna?', 'Del Sol', 'De la propia Luna', 'De los faroles'],
        ['🦷', 'A Sofía le dolía un diente. Su mamá la llevó al dentista. El dentista cuidó el diente y le enseñó a cepillarse bien. Ahora Sofía se cepilla después de comer.', '¿Quién cuidó el diente de Sofía?', 'El dentista', 'La maestra', 'El vecino'],
        ['📚', 'En la escuela hay una biblioteca. Cada viernes, cada niño elige un libro. Después de leerlo, lo cuenta a sus amigos. Miguel eligió un libro de dinosaurios.', '¿De qué trata el libro de Miguel?', 'De dinosaurios', 'De carros', 'De planetas'],
        ['🌳', 'Cerca de la casa de Bia hay un árbol grande. Los pajaritos hacen nidos en sus ramas. En verano, la familia hace picnic a su sombra. A Bia le gusta cuidar el árbol.', '¿Dónde hace picnic la familia?', 'A la sombra del árbol', 'Dentro de casa', 'En la playa']
      ]
    ]
  };
  const INSTRUCAO_LEIA = { pt: 'Leia e responda! Se quiser ouvir, toque no alto-falante.', en: 'Read and answer! Tap the speaker to hear it.', es: '¡Lee y responde! Toca el altavoz para escuchar.' };
  // pergunta de leitura (usada também em Leia e Descubra)
  function leitura(item, instrucao, elogio) {
    const [desenho, texto, pergunta, certa, ...erradas] = item;
    let ouviu = false;
    return {
      jaTraduzido: true, lista: true, elogio,
      perguntar: () => { Id.falarPronto(ouviu ? `${texto} ${pergunta}` : instrucao); ouviu = true; },
      prompt: `<div class="kj-leitura"><span class="kj-leitura-fig">${desenho}</span><p>${texto}</p><p class="kj-pergunta">${pergunta}</p></div>`,
      certa, cols: 1,
      opcoes: embaralhar([certa, ...erradas]).map(t => Id.opTexto(t, t))
    };
  }
  const ELOGIO_LEIA = { pt: 'Isso! Você leu com atenção!', en: 'Yes! You read carefully!', es: '¡Sí! ¡Leíste con atención!' };
  K.registrar('leia_responda', () => {
    let fila = [];
    abrirQuiz({
      titulo: '📗 Leia e Responda', nomeJogo: 'Leia e Responda', fases: 2, rodadas: 4,
      rodada: (i, nivel) => {
        if (!i) fila = embaralhar(Id.noIdioma(LEITURAS)[nivel]);
        return leitura(fila[i % fila.length], Id.noIdioma(INSTRUCAO_LEIA), Id.noIdioma(ELOGIO_LEIA));
      }
    });
  });

  // ======================================================================
  // 🔤 SOM DAS LETRAS (6 anos em diante, é o "Letras" de quem já passou das vogais), melhor com um adulto:
  //    ouve a palavra e acha 1) a primeira letra, 2) o pedaço (em inglês, o fim), 3) a palavra escrita
  // ======================================================================
  // [figura, palavra, pedaço (sílaba do começo; em inglês, o fim que rima), duas palavras parecidas]
  const SONS = {
    pt: [['⚽', 'bola', 'bo', 'bota', 'bala'], ['🐱', 'gato', 'ga', 'galo', 'rato'], ['🦆', 'pato', 'pa', 'pote', 'gato'],
      ['🏠', 'casa', 'ca', 'cama', 'capa'], ['🎲', 'dado', 'da', 'dedo', 'dama'], ['🐭', 'rato', 'ra', 'gato', 'rabo'],
      ['🐮', 'vaca', 'va', 'faca', 'vela'], ['🌙', 'lua', 'lu', 'rua', 'luva'], ['🐸', 'sapo', 'sa', 'sopa', 'saco'],
      ['🔥', 'fogo', 'fo', 'foca', 'foto'], ['🍎', 'maçã', 'ma', 'mala', 'maca'], ['🥛', 'leite', 'lei', 'leque', 'pente']],
    en: [['🐱', 'cat', 'at', 'cap', 'cot'], ['🐶', 'dog', 'og', 'dig', 'log'], ['☀️', 'sun', 'un', 'son', 'bun'],
      ['🎩', 'hat', 'at', 'hot', 'ham'], ['🐷', 'pig', 'ig', 'big', 'pin'], ['🛏️', 'bed', 'ed', 'bad', 'red'],
      ['🐔', 'hen', 'en', 'ten', 'hem'], ['🦊', 'fox', 'ox', 'box', 'fix'], ['🚌', 'bus', 'us', 'bug', 'gas'],
      ['🐛', 'bug', 'ug', 'bag', 'big'], ['🧢', 'cap', 'ap', 'cup', 'cat'], ['🕸️', 'web', 'eb', 'wet', 'bed']],
    es: [['⚽', 'pelota', 'pe', 'paleta', 'pelusa'], ['🐱', 'gato', 'ga', 'gata', 'pato'], ['🦆', 'pato', 'pa', 'palo', 'gato'],
      ['🏠', 'casa', 'ca', 'cama', 'capa'], ['🌙', 'luna', 'lu', 'lana', 'cuna'], ['🐸', 'rana', 'ra', 'rama', 'lana'],
      ['🐮', 'vaca', 'va', 'vela', 'boca'], ['🔥', 'fuego', 'fue', 'juego', 'fuera'], ['🎲', 'dado', 'da', 'dedo', 'nado'],
      ['👟', 'zapato', 'za', 'zapallo', 'pato'], ['🍎', 'manzana', 'man', 'manzano', 'banana'], ['🥄', 'cuchara', 'cu', 'cuchillo', 'cuerda']]
  };
  const FRASES_SOM = {
    pt: { junto: 'Com um adulto', chame: 'Chame um adulto para brincar junto!', letra: p => `${p}! Com que letra começa?`,
      pedaco: p => `${p}! Com que pedaço começa?`, palavra: p => `Ache a palavra ${p}!`,
      certoLetra: (p, l) => `Isso! ${p} começa com ${l}!`, certoPedaco: (p, s) => `Isso! ${p} começa com ${s}!`, certoPalavra: p => `Isso! ${p}!` },
    en: { junto: 'With a grown-up', chame: 'Ask a grown-up to play with you!', letra: p => `${p}! What letter does it start with?`,
      pedaco: p => `${p}! How does it end?`, palavra: p => `Find the word ${p}!`,
      certoLetra: (p, l) => `Yes! ${p} starts with ${l}!`, certoPedaco: (p, s) => `Yes! ${p} ends with ${s}!`, certoPalavra: p => `Yes! ${p}!` },
    es: { junto: 'Con un adulto', chame: '¡Llama a un adulto para jugar juntos!', letra: p => `¡${p}! ¿Con qué letra empieza?`,
      pedaco: p => `¡${p}! ¿Con qué sílaba empieza?`, palavra: p => `¡Encuentra la palabra ${p}!`,
      certoLetra: (p, l) => `¡Sí! ¡${p} empieza con ${l}!`, certoPedaco: (p, s) => `¡Sí! ¡${p} empieza con ${s}!`, certoPalavra: p => `¡Sí! ¡${p}!` }
  };
  // letras que se confundem no som ou no desenho
  const CONFUNDE = { b: 'pd', c: 'gs', d: 'bt', f: 'vt', g: 'cj', h: 'nk', l: 'ri', m: 'nw', n: 'mh', p: 'bq', r: 'lp', s: 'zc', t: 'df', v: 'fb', w: 'mv', z: 'sn' };
  const VOG = 'aeiou';
  const pedacosParecidos = s => [
    (CONFUNDE[s[0]] || 'm')[0] + s.slice(1),
    s.replace(/[aeiou]/, v => VOG[(VOG.indexOf(v) + 1) % 5]),
    s.replace(/[aeiou]/, v => VOG[(VOG.indexOf(v) + 3) % 5])
  ].filter(x => x !== s);
  window.KidSomLetras = () => {
    const banco = Id.noIdioma(SONS), f = Id.noIdioma(FRASES_SOM), en = Id.idioma() === 'en';
    let vistas = [];
    abrirQuiz({
      titulo: '🔤 Som das Letras',
      nomeJogo: 'Letras',
      idFase: 'Letras6',
      fases: 3,
      rodada: (i, nivel) => {
        if (i === 0) vistas = [];
        const item = sortear(banco, 1, vistas)[0] || escolher(banco);
        vistas.push(item);
        const [emoji, palavra, pedaco, parecida1, parecida2] = item;
        const Maiuscula = palavra.charAt(0).toUpperCase() + palavra.slice(1);
        let fala, elogio, certa, outras;
        if (nivel === 0) {
          certa = palavra[0].toUpperCase();
          const iniciais = banco.map(x => x[1][0].toUpperCase()).filter(l => l !== certa);
          outras = [...new Set((CONFUNDE[palavra[0]] || '').toUpperCase().split('').concat(embaralhar(iniciais)))].filter(l => l !== certa).slice(0, 3);
          fala = f.letra(Maiuscula); elogio = f.certoLetra(Maiuscula, certa);
        } else if (nivel === 1) {
          certa = pedaco.toUpperCase();
          const rimas = en ? embaralhar([...new Set(banco.map(x => x[2]).filter(x => x !== pedaco))]) : pedacosParecidos(pedaco);
          outras = rimas.slice(0, 2).map(x => x.toUpperCase());
          fala = f.pedaco(Maiuscula); elogio = f.certoPedaco(Maiuscula, pedaco);
        } else {
          certa = palavra.toUpperCase();
          outras = [parecida1.toUpperCase(), parecida2.toUpperCase()];
          fala = f.palavra(palavra); elogio = f.certoPalavra(Maiuscula);
        }
        return {
          fala: i === 0 ? `${f.chame} ${fala}` : fala,
          elogio,
          prompt: `<div class="kj-quadro"><div class="kg-big-emoji">${emoji}</div><div class="kj-adulto">👨‍👩‍👧 ${f.junto}</div></div>`,
          certa,
          cols: nivel === 0 ? 2 : nivel === 1 ? 3 : 1,
          lista: nivel === 2,
          opcoes: embaralhar([certa, ...outras]).map(t => Id.opTexto(t, t, nivel === 2 ? 'kj-palavra' : 'kj-grande', true)),
          jaTraduzido: true
        };
      }
    });
  };

  // ======================================================================
  // 🏭 FÁBRICA DE PALAVRAS (9 a 12): prefixo, sufixo e palavra composta
  // ======================================================================
  // fase 1: [palavra, pedaço da frente certo, o que quer dizer]
  const PREFIXOS = {
    pt: [['fazer', 're', 'fazer de novo'], ['feliz', 'in', 'que não está feliz'], ['montar', 'des', 'o contrário de montar'], ['ver', 'pre', 'ver antes'],
      ['possível', 'im', 'que não dá para fazer'], ['ler', 're', 'ler outra vez'], ['ligar', 'des', 'o contrário de ligar'], ['solo', 'sub', 'o que fica embaixo do chão'],
      ['mercado', 'super', 'um mercado bem grande'], ['paciente', 'im', 'que não tem paciência'], ['aquecer', 'pre', 'aquecer antes']],
    en: [['do', 're', 'to do again'], ['happy', 'un', 'not happy'], ['lock', 'un', 'the opposite of lock'], ['view', 'pre', 'to see before'],
      ['possible', 'im', 'that cannot be done'], ['read', 're', 'to read again'], ['connect', 'dis', 'the opposite of connect'], ['marine', 'sub', 'something that goes under the sea'],
      ['market', 'super', 'a very big store'], ['patient', 'im', 'who cannot wait'], ['heat', 'pre', 'to heat before']],
    es: [['hacer', 're', 'hacer de nuevo'], ['feliz', 'in', 'que no está feliz'], ['montar', 'des', 'lo contrario de montar'], ['ver', 'pre', 'ver antes'],
      ['posible', 'im', 'que no se puede hacer'], ['leer', 're', 'leer otra vez'], ['conectar', 'des', 'lo contrario de conectar'], ['suelo', 'sub', 'lo que está bajo el suelo'],
      ['mercado', 'super', 'un mercado muy grande'], ['paciente', 'im', 'que no tiene paciencia'], ['calentar', 'pre', 'calentar antes']]
  };
  const PEDACOS_FRENTE = { pt: ['re', 'in', 'des', 'pre', 'im', 'sub', 'super'], en: ['re', 'un', 'dis', 'pre', 'im', 'sub', 'super'], es: ['re', 'in', 'des', 'pre', 'im', 'sub', 'super'] };
  // fase 2: [palavra, o que se quer dizer, a certa, errada, errada]
  const SUFIXOS = {
    pt: [['sapato', 'quem conserta sapatos', 'sapateiro', 'sapataria', 'sapatinho'], ['pão', 'a loja que faz pão', 'padaria', 'padeiro', 'pãozinho'],
      ['flor', 'quem vende flores', 'florista', 'floresta', 'florzinha'], ['livro', 'a loja de livros', 'livraria', 'livreiro', 'livrinho'],
      ['triste', 'o que sente quem está triste', 'tristeza', 'tristonho', 'entristecer'], ['feliz', 'o que sente quem está feliz', 'felicidade', 'felizmente', 'infeliz'],
      ['rápido', 'de um jeito rápido', 'rapidamente', 'rapidez', 'rapidinho'], ['jardim', 'quem cuida do jardim', 'jardineiro', 'jardinagem', 'jardinzinho'],
      ['sorvete', 'a loja de sorvetes', 'sorveteria', 'sorveteiro', 'sorvetinho'], ['dente', 'quem cuida dos dentes', 'dentista', 'dentadura', 'dentinho']],
    en: [['teach', 'a person who teaches', 'teacher', 'teaching', 'teachable'], ['happy', 'the feeling of being happy', 'happiness', 'happily', 'unhappy'],
      ['quick', 'in a quick way', 'quickly', 'quickness', 'quicker'], ['garden', 'a person who takes care of a garden', 'gardener', 'gardening', 'gardens'],
      ['bake', 'the shop where they bake bread', 'bakery', 'baker', 'baking'], ['paint', 'a person who paints', 'painter', 'painting', 'painted'],
      ['help', 'someone who helps', 'helper', 'helpful', 'helpless'], ['friend', 'being friends with someone', 'friendship', 'friendly', 'friends'],
      ['care', 'someone who pays close attention', 'careful', 'careless', 'carer'], ['book', 'a small cupboard for books', 'bookcase', 'booklet', 'bookshop']],
    es: [['zapato', 'quien arregla zapatos', 'zapatero', 'zapatería', 'zapatito'], ['pan', 'la tienda donde hacen pan', 'panadería', 'panadero', 'panecillo'],
      ['flor', 'quien vende flores', 'florista', 'floresta', 'florecita'], ['libro', 'la tienda de libros', 'librería', 'librero', 'librito'],
      ['triste', 'lo que siente quien está triste', 'tristeza', 'tristón', 'entristecer'], ['feliz', 'lo que siente quien está feliz', 'felicidad', 'felizmente', 'infeliz'],
      ['rápido', 'de manera rápida', 'rápidamente', 'rapidez', 'rapidito'], ['jardín', 'quien cuida el jardín', 'jardinero', 'jardinería', 'jardincito'],
      ['helado', 'la tienda de helados', 'heladería', 'heladero', 'heladito'], ['diente', 'quien cuida los dientes', 'dentista', 'dentadura', 'dientecito']]
  };
  // fase 3: [começo, fim certo, o que é, a palavra inteira]
  const COMPOSTAS = {
    pt: [['guarda', 'chuva', 'protege da água que cai', 'guarda-chuva'], ['beija', 'flor', 'passarinho que visita as flores', 'beija-flor'],
      ['gira', 'sol', 'flor que acompanha o sol', 'girassol'], ['para', 'quedas', 'abre no céu para descer devagar', 'paraquedas'],
      ['arco', 'íris', 'aparece no céu com várias cores', 'arco-íris'], ['quebra', 'cabeça', 'jogo de juntar peças', 'quebra-cabeça'],
      ['porta', 'malas', 'lugar do carro para a bagagem', 'porta-malas'], ['passa', 'tempo', 'o que se faz para se divertir', 'passatempo']],
    en: [['rain', 'bow', 'colors in the sky after rain', 'rainbow'], ['sun', 'flower', 'a flower that follows the sun', 'sunflower'],
      ['tooth', 'brush', 'we clean our teeth with it', 'toothbrush'], ['butter', 'fly', 'an insect with pretty wings', 'butterfly'],
      ['basket', 'ball', 'a game with a hoop', 'basketball'], ['snow', 'man', 'made of snow', 'snowman'],
      ['back', 'pack', 'we carry our books in it', 'backpack'], ['cup', 'cake', 'a small sweet cake', 'cupcake']],
    es: [['para', 'guas', 'protege de la lluvia', 'paraguas'], ['gira', 'sol', 'flor que sigue al sol', 'girasol'],
      ['saca', 'puntas', 'afila el lápiz', 'sacapuntas'], ['rompe', 'cabezas', 'juego de unir piezas', 'rompecabezas'],
      ['para', 'caídas', 'se abre en el cielo para bajar despacio', 'paracaídas'], ['cumple', 'años', 'el día en que naciste', 'cumpleaños'],
      ['lava', 'platos', 'sirve para lavar la vajilla', 'lavaplatos'], ['espanta', 'pájaros', 'muñeco que cuida el campo', 'espantapájaros']]
  };
  const TX_FABRICA = {
    pt: { frente: (q, p) => `Que pedaço vai na frente de ${p} para dizer: ${q}?`, depois: (q) => `Qual palavra quer dizer: ${q}?`,
      junta: (q, a) => `${a} mais o quê? É: ${q}.`, certo: (p, q) => `Isso! ${p}: ${q}!` },
    en: { frente: (q, p) => `Which piece goes before ${p} to mean: ${q}?`, depois: (q) => `Which word means: ${q}?`,
      junta: (q, a) => `${a} plus what? It is: ${q}.`, certo: (p, q) => `Yes! ${p}: ${q}!` },
    es: { frente: (q, p) => `¿Qué pedazo va delante de ${p} para decir: ${q}?`, depois: (q) => `¿Qué palabra quiere decir: ${q}?`,
      junta: (q, a) => `¿${a} más qué? Es: ${q}.`, certo: (p, q) => `¡Sí! ¡${p}: ${q}!` }
  };
  const oficina = (antes, depois, dica) => `<div class="kj-fabrica"><div class="kj-pecas-palavra">${antes}<b>+</b>${depois}</div><p>${dica}</p></div>`;
  const peca = t => `<span class="kj-peca-palavra">${t}</span>`;
  const LACUNA = '<span class="kj-peca-palavra vazia">?</span>';
  K.registrar('fabrica', () => {
    let usadas = [];
    abrirQuiz({
      titulo: '🏭 Fábrica de Palavras', nomeJogo: 'Fábrica de Palavras', fases: 3,
      rodada: (i, nivel) => {
        if (!i) usadas = [];
        const banco = Id.noIdioma([PREFIXOS, SUFIXOS, COMPOSTAS][nivel]), t = Id.noIdioma(TX_FABRICA);
        const item = sortear(banco, 1, usadas)[0] || escolher(banco);
        usadas.push(item);
        let fala, elogio, certa, outras, prompt;
        if (nivel === 0) {
          const [palavra, pref, quer] = item, inteira = (pref + palavra).toUpperCase();
          certa = pref.toUpperCase() + '-';
          outras = sortear(Id.noIdioma(PEDACOS_FRENTE).filter(x => x !== pref), 2).map(x => x.toUpperCase() + '-');
          fala = t.frente(quer, palavra); elogio = t.certo(inteira, quer);
          prompt = oficina(LACUNA, peca(palavra.toUpperCase()), quer);
        } else if (nivel === 1) {
          const [palavra, quer, boa, ruim1, ruim2] = item;
          certa = boa; outras = [ruim1, ruim2];
          fala = t.depois(quer); elogio = t.certo(boa, quer);
          prompt = oficina(peca(palavra.toUpperCase()), LACUNA, quer);
        } else {
          const [comeco, fim, quer, inteira] = item;
          certa = fim.toUpperCase();
          outras = sortear(banco.filter(x => x[1] !== fim), 2).map(x => x[1].toUpperCase());
          fala = t.junta(quer, comeco); elogio = t.certo(inteira, quer);
          prompt = oficina(peca(comeco.toUpperCase()), LACUNA, quer);
        }
        return { fala, elogio, prompt, certa, lista: true, cols: 1, jaTraduzido: true, // uma embaixo da outra: a palavra não quebra
          opcoes: embaralhar([certa, ...outras]).map(x => Id.opTexto(x, x, 'kj-palavra', true)) };
      }
    });
  });

  // ======================================================================
  // ✏️ CRUZADINHA (9 a 12): toque numa pista e escreva a palavra com as letras
  // ======================================================================
  const PISTAS = {
    pt: [['GATO', 'Animal que mia'], ['SOL', 'Brilha no céu de dia'], ['LUA', 'Aparece no céu à noite'], ['CASA', 'Onde a gente mora'], ['ESCOLA', 'Lugar onde se aprende'],
      ['LIVRO', 'Tem páginas e histórias'], ['PEIXE', 'Vive na água e nada'], ['FLOR', 'Parte colorida da planta'], ['CHUVA', 'Água que cai das nuvens'], ['MAR', 'Água salgada'],
      ['BOLA', 'Usada no futebol'], ['PATO', 'Faz quá-quá'], ['VACA', 'Dá leite'], ['URSO', 'Grande e gosta de mel'], ['ZEBRA', 'Animal de listras'], ['PLANETA', 'A Terra é um'],
      ['ABELHA', 'Faz mel'], ['DENTE', 'A gente escova'], ['NUVEM', 'Branca e fofa no céu'], ['FOGO', 'É quente e brilha'], ['PONTE', 'Passa por cima do rio'], ['TREM', 'Anda nos trilhos'],
      ['NAVIO', 'Viaja no mar'], ['SAPATO', 'Vai no pé'], ['CAVALO', 'Animal que relincha'], ['JANELA', 'Abre para entrar luz']],
    en: [['CAT', 'It says meow'], ['SUN', 'Shines in the day'], ['MOON', 'We see it at night'], ['HOUSE', 'Where we live'], ['SCHOOL', 'Where we learn'],
      ['BOOK', 'It has pages and stories'], ['FISH', 'It swims in water'], ['FLOWER', 'Colorful part of a plant'], ['RAIN', 'Water from clouds'], ['SEA', 'Salty water'],
      ['BALL', 'Used in soccer'], ['DUCK', 'It says quack'], ['COW', 'It gives milk'], ['BEAR', 'Big and loves honey'], ['ZEBRA', 'Striped animal'], ['PLANET', 'Earth is one'],
      ['BEE', 'It makes honey'], ['TOOTH', 'We brush it'], ['CLOUD', 'White and fluffy in the sky'], ['FIRE', 'Hot and bright'], ['BRIDGE', 'Goes over a river'], ['TRAIN', 'Runs on rails'],
      ['SHIP', 'Sails on the sea'], ['SHOE', 'Worn on a foot'], ['HORSE', 'It neighs'], ['WINDOW', 'It lets light in']],
    es: [['GATO', 'Animal que maúlla'], ['SOL', 'Brilla de día'], ['LUNA', 'Se ve de noche'], ['CASA', 'Donde vivimos'], ['ESCUELA', 'Donde aprendemos'],
      ['LIBRO', 'Tiene páginas e historias'], ['PEZ', 'Nada en el agua'], ['FLOR', 'Parte colorida de la planta'], ['LLUVIA', 'Agua que cae de las nubes'], ['MAR', 'Agua salada'],
      ['PELOTA', 'Se usa en el fútbol'], ['PATO', 'Dice cua cua'], ['VACA', 'Da leche'], ['OSO', 'Grande y ama la miel'], ['CEBRA', 'Animal de rayas'], ['PLANETA', 'La Tierra es uno'],
      ['ABEJA', 'Hace miel'], ['DIENTE', 'Lo cepillamos'], ['NUBE', 'Blanca y suave en el cielo'], ['FUEGO', 'Caliente y brillante'], ['PUENTE', 'Pasa sobre el agua'], ['TREN', 'Va por las vías'],
      ['BARCO', 'Navega en el mar'], ['ZAPATO', 'Va en el pie'], ['CABALLO', 'Relincha'], ['VENTANA', 'Deja entrar la luz']]
  };
  const TX_CRUZ = {
    pt: { ache: 'Cruzadinha! Leia a pista e escreva a palavra.', fim: 'Cruzadinha completa!', nao: 'Essa letra não é a próxima.', antes: 'Pista anterior', depois: 'Próxima pista' },
    en: { ache: 'Crossword! Read the clue and write the word.', fim: 'Crossword complete!', nao: 'That is not the next letter.', antes: 'Previous clue', depois: 'Next clue' },
    es: { ache: '¡Crucigrama! Lee la pista y escribe la palabra.', fim: '¡Crucigrama completo!', nao: 'Esa no es la siguiente letra.', antes: 'Pista anterior', depois: 'Siguiente pista' }
  };
  const ALFABETO = 'ABCDEFGHIJLMNOPRSTUVZ';
  K.registrar('cruzadinha', Id.rodadas({
    titulo: '✏️ Cruzadinha', nomeJogo: 'Cruzadinha', fases: 3, rodadas: 2,
    montar(j) {
      const t = Id.noIdioma(TX_CRUZ), quantas = 4 + j.nivel;
      const itens = sortear(Id.noIdioma(PISTAS), 14).map(([palavra, dica]) => ({ palavra, dica }));
      const cz = Motor.cruzadinha(itens, quantas);
      // numera pela casa onde começa (de cima para baixo, da esquerda para a direita)
      const inicios = [...new Set(cz.palavras.map(p => p.r * 100 + p.c))].sort((a, b) => a - b);
      const palavras = cz.palavras.map(p => Object.assign({ n: inicios.indexOf(p.r * 100 + p.c) + 1 }, p)).sort((a, b) => a.n - b.n);
      const casas = p => [...p.palavra].map((l, k) => [p.r + (p.h ? 0 : k), p.c + (p.h ? k : 0)]);
      const escritas = new Map(); // 'r,c' -> letra
      const pronta = p => casas(p).every(([r, c]) => escritas.has(`${r},${c}`));
      const falta = p => casas(p).map(([r, c], k) => (escritas.has(`${r},${c}`) ? '' : p.palavra[k])).join('');
      let atual = 0, banco = [];
      j.palco.innerHTML = `
        <div class="kj-cz" style="--col:${cz.colunas};--lin:${cz.linhas}" data-no-i18n></div>
        <div class="kj-cz-pista">
          <button type="button" class="kj-btn kj-cz-seta" data-d="-1" aria-label="${t.antes}" data-no-i18n>◀</button>
          <p class="kj-cz-dica" data-no-i18n></p>
          <button type="button" class="kj-btn kj-cz-seta" data-d="1" aria-label="${t.depois}" data-no-i18n>▶</button>
        </div>
        <div class="kj-linha kj-cz-banco" data-no-i18n></div>`;
      const grade = j.palco.querySelector('.kj-cz'), dica = j.palco.querySelector('.kj-cz-dica'), caixa = j.palco.querySelector('.kj-cz-banco');
      function desenharGrade() {
        const p = palavras[atual], daVez = new Set(casas(p).map(([r, c]) => `${r},${c}`));
        const proxima = casas(p).find(([r, c]) => !escritas.has(`${r},${c}`));
        let h = '';
        for (let r = 0; r < cz.linhas; r++) for (let c = 0; c < cz.colunas; c++) {
          const usada = palavras.some(q => casas(q).some(([y, x]) => y === r && x === c));
          if (!usada) { h += '<span></span>'; continue; }
          const num = palavras.find(q => q.r === r && q.c === c);
          const id = `${r},${c}`;
          h += `<button type="button" class="kj-cz-casa${daVez.has(id) ? ' da-vez' : ''}${proxima && proxima[0] === r && proxima[1] === c ? ' proxima' : ''}" data-r="${r}" data-c="${c}">${num ? `<small>${num.n}</small>` : ''}${escritas.get(id) || ''}</button>`;
        }
        grade.innerHTML = h;
      }
      function escolherPalavra(k, falar) {
        atual = k;
        const p = palavras[atual];
        const resto = falta(p);
        banco = embaralhar([...resto].concat(sortear([...ALFABETO].filter(l => !p.palavra.includes(l)), 3)));
        dica.textContent = `${p.n} ${p.h ? '➡️' : '⬇️'} ${p.dica}`;
        dica.dataset.falta = resto;
        caixa.innerHTML = banco.map(l => `<button type="button" class="kj-btn kj-cz-letra">${l}</button>`).join('');
        desenharGrade();
        j.guardarFala(() => Id.falarPronto(p.dica));
        if (falar) Id.falarPronto(p.dica);
      }
      const proximaAberta = (de, passo) => {
        for (let k = 1; k <= palavras.length; k++) {
          const x = (de + passo * k + palavras.length * k) % palavras.length;
          if (!pronta(palavras[x])) return x;
        }
        return -1;
      };
      grade.addEventListener('click', e => {
        const casa = e.target.closest('.kj-cz-casa');
        if (!casa || j.travado()) return;
        const r = +casa.dataset.r, c = +casa.dataset.c;
        const aqui = palavras.map((q, k) => k).filter(k => casas(palavras[k]).some(([y, x]) => y === r && x === c) && !pronta(palavras[k]));
        if (aqui.length) escolherPalavra(aqui.includes(atual) && aqui.length > 1 ? aqui.find(k => k !== atual) : aqui[0], true);
      });
      j.palco.querySelectorAll('.kj-cz-seta').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        const k = proximaAberta(atual, +b.dataset.d);
        if (k >= 0) escolherPalavra(k, true);
      }));
      caixa.addEventListener('click', e => {
        const b = e.target.closest('.kj-cz-letra');
        if (!b || j.travado()) return;
        const p = palavras[atual], resto = falta(p);
        if (b.textContent !== resto[0]) { j.errou(b, t.nao, true); return; }
        const [r, c] = casas(p).find(([y, x]) => !escritas.has(`${y},${x}`));
        escritas.set(`${r},${c}`, b.textContent);
        b.remove();
        tom(520, 60);
        dica.dataset.falta = falta(p);
        if (!pronta(p)) { desenharGrade(); return; }
        tom(784, 120);
        const k = proximaAberta(atual, 1);
        if (k < 0) { desenharGrade(); j.acertou(t.fim, { pronto: true }); return; }
        escolherPalavra(k, false);
        Id.falarPronto(`${p.palavra.toLowerCase()}! ${palavras[k].dica}`);
      });
      escolherPalavra(0, false);
      j.dizer(t.ache, true);
      j.guardarFala(() => Id.falarPronto(palavras[atual].dica));
    }
  }));

  // ======================================================================
  // 🔡 QUAL SE ESCREVE? (9 a 12): escolher o jeito certo
  // [figura, certa, errada, errada] em três níveis
  // ======================================================================
  const ESCRITA = {
    pt: [
      [['🏠', 'casa', 'caza', 'cassa'], ['🌹', 'rosa', 'roza', 'rossa'], ['🔑', 'chave', 'xave', 'chavi'], ['🐟', 'peixe', 'peiche', 'pexe'], ['🚗', 'carro', 'caro', 'carru'], ['🍫', 'chocolate', 'xocolate', 'chocolati'], ['🏫', 'escola', 'iscola', 'escolla'], ['🌧️', 'chuva', 'xuva', 'chuvva']],
      [['🍎', 'maçã', 'massã', 'masã'], ['🐦', 'pássaro', 'pásaro', 'passaro'], ['🦒', 'girafa', 'jirafa', 'girrafa'], ['🍒', 'cereja', 'sereja', 'cerega'], ['🧀', 'queijo', 'quejo', 'keijo'], ['🎒', 'mochila', 'moxila', 'mochilha'], ['☕', 'xícara', 'chícara', 'xicara'], ['🦁', 'leão', 'leãu', 'lião']],
      [['👑', 'princesa', 'princeza', 'prinsesa'], ['⏰', 'relógio', 'relójio', 'relogio'], ['🎂', 'aniversário', 'aniverssário', 'anivercário'], ['🐇', 'coelho', 'coelio', 'coêlho'], ['🌳', 'árvore', 'árvori', 'arvore'], ['🏥', 'hospital', 'ospital', 'hospitau'], ['🧹', 'vassoura', 'vasoura', 'vaçoura'], ['🚲', 'bicicleta', 'bicicreta', 'bicecleta']]
    ],
    en: [
      [['🐦', 'bird', 'berd', 'burd'], ['🌳', 'tree', 'tre', 'trea'], ['🎂', 'cake', 'caik', 'kake'], ['🔑', 'key', 'kee', 'kay'], ['🏫', 'school', 'scool', 'shcool'], ['⏰', 'clock', 'clok', 'klock'], ['🌙', 'night', 'nite', 'nigth'], ['🍎', 'apple', 'appel', 'aple']],
      [['🐢', 'turtle', 'turtel', 'tertle'], ['🌈', 'rainbow', 'rainbo', 'raynbow'], ['🎁', 'present', 'presant', 'pressent'], ['🦒', 'giraffe', 'girafe', 'jiraffe'], ['🍌', 'banana', 'bananna', 'bannana'], ['👑', 'queen', 'quen', 'qween'], ['🌧️', 'weather', 'wether', 'weathar'], ['🧀', 'cheese', 'chese', 'cheeze']],
      [['🐘', 'elephant', 'elefant', 'elephent'], ['🚲', 'bicycle', 'bycicle', 'bicicle'], ['📚', 'library', 'libary', 'liberry'], ['🍓', 'strawberry', 'strawbery', 'strauberry'], ['☂️', 'umbrella', 'umbrela', 'umberella'], ['🏥', 'hospital', 'hospitel', 'hopsital'], ['🦋', 'butterfly', 'buterfly', 'butterfli'], ['🌋', 'volcano', 'volcanoe', 'vulcano']]
    ],
    es: [
      [['🏠', 'casa', 'caza', 'cassa'], ['🔑', 'llave', 'yave', 'llabe'], ['🌳', 'árbol', 'arbol', 'árvol'], ['🐔', 'gallina', 'gayina', 'galina'], ['🌧️', 'lluvia', 'yuvia', 'lluvya'], ['👟', 'zapato', 'sapato', 'capato'], ['🐴', 'caballo', 'cavallo', 'cabayo'], ['🌙', 'noche', 'noxe', 'nochee']],
      [['🐦', 'pájaro', 'págaro', 'pajaro'], ['🍎', 'manzana', 'mansana', 'manzanna'], ['🐝', 'abeja', 'abega', 'aveja'], ['🥚', 'huevo', 'uevo', 'huebo'], ['🍦', 'helado', 'elado', 'helao'], ['⏰', 'reloj', 'relog', 'reló'], ['🦒', 'jirafa', 'girafa', 'jiraffa'], ['🐢', 'tortuga', 'tortuja', 'torttuga']],
      [['👑', 'princesa', 'princeza', 'prinsesa'], ['🏥', 'hospital', 'ospital', 'hozpital'], ['🧹', 'escoba', 'escova', 'eskoba'], ['🌋', 'volcán', 'bolcán', 'volcan'], ['🚲', 'bicicleta', 'bicecleta', 'vicicleta'], ['🎈', 'globo', 'glovo', 'grobo'], ['❄️', 'hielo', 'yelo', 'ielo'], ['🐳', 'ballena', 'vallena', 'ballenna']]
    ]
  };
  const TX_ESCRITA = {
    pt: { qual: p => `Qual é o jeito certo de escrever ${p}?`, certo: p => `Isso! ${p}!` },
    en: { qual: p => `Which is the right way to spell ${p}?`, certo: p => `Yes! ${p}!` },
    es: { qual: p => `¿Cómo se escribe ${p}?`, certo: p => `¡Sí! ¡${p}!` }
  };
  K.registrar('qual_escreve', () => {
    let fila = [];
    abrirQuiz({
      titulo: '🔡 Qual se escreve?', nomeJogo: 'Qual se escreve', fases: 3,
      rodada: (i, nivel) => {
        if (!i) fila = embaralhar(Id.noIdioma(ESCRITA)[nivel]);
        const [figura, certa, ...erradas] = fila[i % fila.length], t = Id.noIdioma(TX_ESCRITA);
        return { fala: t.qual(certa), elogio: t.certo(certa), prompt: `<div class="kg-big-emoji">${figura}</div>`,
          certa, lista: true, cols: 1, jaTraduzido: true, opcoes: embaralhar([certa, ...erradas]).map(x => Id.opTexto(x, x, 'kj-palavra', true)) };
      }
    });
  });

  // ======================================================================
  // 🔎 LEIA E DESCUBRA (9 a 12): a resposta não está escrita, é preciso pensar
  // ======================================================================
  const DESCOBERTAS = {
    pt: [
      [
        ['🌧️', 'Quando Rafa acordou, o chão do quintal estava molhado e havia poças perto do portão. O céu ainda estava cinza.', 'O que aconteceu durante a noite?', 'Choveu', 'Nevou', 'Fez muito sol'],
        ['🚌', 'Marina arrumou a mochila, vestiu o uniforme e pegou o lanche. O ônibus amarelo parou na porta de casa.', 'Para onde Marina vai?', 'Para a escola', 'Para a praia', 'Para o cinema'],
        ['🎂', 'Os amigos apagaram a luz e se esconderam atrás do sofá. Na mesa havia um bolo com dez velinhas. Theo abriu a porta.', 'Por que os amigos se esconderam?', 'Para fazer uma surpresa', 'Porque estavam com medo', 'Para tirar um cochilo'],
        ['🐶', 'Thor latia perto da porta, com a coleira na boca. Dona Lu calçou o tênis.', 'O que Thor queria?', 'Passear', 'Tomar banho', 'Dormir'],
        ['🌱', 'A planta de Bruno estava com as folhas caídas e a terra bem seca. Bruno pegou o regador.', 'Do que a planta precisava?', 'De água', 'De escuro', 'De menos terra'],
        ['🦷', 'Lia comeu muito doce e não escovou os dentes por vários dias. Depois, começou a doer quando ela mastigava.', 'Qual pode ser a causa da dor?', 'Uma cárie', 'Uma gripe', 'O frio']
      ],
      [
        ['🐝', 'Num jardim sem abelhas, as flores abriam, mas quase nenhuma virava fruta. Os vizinhos plantaram mais flores e pararam de usar veneno. Meses depois, as abelhas voltaram e o pé de maracujá ficou carregado.', 'Por que o maracujá ficou carregado?', 'As abelhas levaram o pólen das flores', 'O veneno fez crescer frutas', 'As flores pararam de abrir'],
        ['🚲', 'Caio queria andar de bicicleta no parque. Olhou o céu, viu nuvens escuras e ouviu um trovão. Guardou a bicicleta e pegou um jogo de tabuleiro.', 'Por que Caio mudou de ideia?', 'Porque ia chover', 'Porque o pneu furou', 'Porque o parque sumiu'],
        ['🧭', 'Na caixa havia uma bússola, um mapa antigo e um caderno com desenhos de ilhas. Na tampa, a tia de Nina escreveu: para a nossa próxima aventura.', 'O que a tia e Nina vão fazer?', 'Explorar um lugar juntas', 'Fazer um bolo', 'Arrumar o armário'],
        ['⚽', 'No último minuto, o time de Duda perdia por um gol. Duda chutou, a bola bateu na trave e entrou. Em seguida, o juiz apitou o fim do jogo.', 'Como o jogo terminou?', 'Empatado', 'O time de Duda perdeu', 'O time de Duda ganhou de três'],
        ['♻️', 'Sofia separou as cascas de fruta e colocou na composteira. Semanas depois, pegou de lá um material escuro e colocou na horta.', 'O que aconteceu com as cascas?', 'Viraram adubo', 'Viraram plástico', 'Viraram pedras'],
        ['🔦', 'Faltou luz no bairro. O avô acendeu uma lanterna e fez sombras de bichos na parede, contando histórias. As crianças nem viram quando a luz voltou.', 'Por que as crianças não viram a luz voltar?', 'Porque estavam se divertindo', 'Porque estavam dormindo', 'Porque a luz não voltou']
      ]
    ],
    en: [
      [
        ['🌧️', 'When Rafa woke up, the yard was wet and there were puddles by the gate. The sky was still gray.', 'What happened during the night?', 'It rained', 'It snowed', 'It was very sunny'],
        ['🚌', 'Marina packed her bag, put on her uniform and took her snack. The yellow bus stopped at her door.', 'Where is Marina going?', 'To school', 'To the beach', 'To the movies'],
        ['🎂', 'The friends turned off the light and hid behind the sofa. On the table there was a cake with ten candles. Theo opened the door.', 'Why did the friends hide?', 'To make a surprise', 'Because they were scared', 'To take a nap'],
        ['🐶', 'Thor was barking by the door with his leash in his mouth. Mrs. Lu put on her sneakers.', 'What did Thor want?', 'To go for a walk', 'To take a bath', 'To sleep'],
        ['🌱', "Bruno's plant had drooping leaves and very dry soil. Bruno picked up the watering can.", 'What did the plant need?', 'Water', 'Darkness', 'Less soil'],
        ['🦷', 'Lia ate a lot of candy and did not brush her teeth for days. Then it started to hurt when she chewed.', 'What may have caused the pain?', 'A cavity', 'A cold', 'The weather']
      ],
      [
        ['🐝', 'In a garden with no bees, flowers opened but few became fruit. The neighbors planted more flowers and stopped using poison. Months later the bees came back and the passion fruit vine was full.', 'Why was the vine full of fruit?', 'The bees carried pollen between flowers', 'The poison made fruit grow', 'The flowers stopped opening'],
        ['🚲', 'Caio wanted to ride his bike in the park. He looked at the sky, saw dark clouds and heard thunder. He put the bike away and got a board game.', 'Why did Caio change his mind?', 'It was going to rain', 'The tire was flat', 'The park was gone'],
        ['🧭', 'In the box there was a compass, an old map and a book with drawings of islands. On the lid, Nina’s aunt wrote: for our next adventure.', 'What will Nina and her aunt do?', 'Explore a place together', 'Bake a cake', 'Tidy the closet'],
        ['⚽', "In the last minute, Duda's team was losing by one goal. Duda kicked, the ball hit the post and went in. Then the referee ended the game.", 'How did the game end?', 'In a draw', "Duda's team lost", "Duda's team won by three"],
        ['♻️', 'Sofia put fruit peels in the compost bin. Weeks later, she took out a dark material and put it in her garden.', 'What happened to the peels?', 'They became compost', 'They became plastic', 'They became stones'],
        ['🔦', 'The power went out. Grandpa turned on a flashlight and made animal shadows on the wall while telling stories. The kids did not even notice when the power came back.', 'Why did the kids not notice?', 'Because they were having fun', 'Because they were asleep', 'Because the power did not come back']
      ]
    ],
    es: [
      [
        ['🌧️', 'Cuando Rafa despertó, el patio estaba mojado y había charcos junto al portón. El cielo seguía gris.', '¿Qué pasó durante la noche?', 'Llovió', 'Nevó', 'Hizo mucho sol'],
        ['🚌', 'Marina preparó la mochila, se puso el uniforme y tomó su merienda. El autobús amarillo paró en su puerta.', '¿A dónde va Marina?', 'A la escuela', 'A la playa', 'Al cine'],
        ['🎂', 'Los amigos apagaron la luz y se escondieron detrás del sofá. En la mesa había un pastel con diez velas. Theo abrió la puerta.', '¿Por qué se escondieron los amigos?', 'Para dar una sorpresa', 'Porque tenían miedo', 'Para dormir una siesta'],
        ['🐶', 'Thor ladraba junto a la puerta, con la correa en la boca. Doña Lu se puso las zapatillas.', '¿Qué quería Thor?', 'Salir a pasear', 'Bañarse', 'Dormir'],
        ['🌱', 'La planta de Bruno tenía las hojas caídas y la tierra muy seca. Bruno tomó la regadera.', '¿Qué necesitaba la planta?', 'Agua', 'Oscuridad', 'Menos tierra'],
        ['🦷', 'Lía comió muchos dulces y no se cepilló los dientes varios días. Luego empezó a dolerle al masticar.', '¿Cuál puede ser la causa del dolor?', 'Una caries', 'Un resfriado', 'El frío']
      ],
      [
        ['🐝', 'En un jardín sin abejas, las flores se abrían, pero casi ninguna daba fruta. Los vecinos plantaron más flores y dejaron de usar veneno. Meses después, volvieron las abejas y la planta de maracuyá se llenó.', '¿Por qué se llenó de frutas?', 'Las abejas llevaron el polen de flor en flor', 'El veneno hizo crecer las frutas', 'Las flores dejaron de abrir'],
        ['🚲', 'Caio quería andar en bici en el parque. Miró el cielo, vio nubes oscuras y oyó un trueno. Guardó la bici y tomó un juego de mesa.', '¿Por qué Caio cambió de idea?', 'Porque iba a llover', 'Porque se pinchó la rueda', 'Porque el parque desapareció'],
        ['🧭', 'En la caja había una brújula, un mapa antiguo y un cuaderno con dibujos de islas. En la tapa, la tía de Nina escribió: para nuestra próxima aventura.', '¿Qué harán Nina y su tía?', 'Explorar un lugar juntas', 'Hacer un pastel', 'Ordenar el armario'],
        ['⚽', 'En el último minuto, el equipo de Duda perdía por un gol. Duda pateó, el balón pegó en el palo y entró. Enseguida el árbitro terminó el partido.', '¿Cómo terminó el partido?', 'Empatado', 'El equipo de Duda perdió', 'El equipo de Duda ganó por tres'],
        ['♻️', 'Sofía puso las cáscaras de fruta en la compostera. Semanas después, sacó un material oscuro y lo puso en su huerta.', '¿Qué pasó con las cáscaras?', 'Se volvieron abono', 'Se volvieron plástico', 'Se volvieron piedras'],
        ['🔦', 'Se fue la luz. El abuelo encendió una linterna e hizo sombras de animales en la pared mientras contaba cuentos. Los niños ni notaron cuando volvió la luz.', '¿Por qué los niños no lo notaron?', 'Porque se estaban divirtiendo', 'Porque estaban dormidos', 'Porque la luz no volvió']
      ]
    ]
  };
  const INSTRUCAO_DESCUBRA = { pt: 'Leia e descubra! A resposta não está escrita: pense nas pistas.', en: 'Read and find out! The answer is not written: think about the clues.', es: '¡Lee y descubre! La respuesta no está escrita: piensa en las pistas.' };
  const ELOGIO_DESCUBRA = { pt: 'Isso! Você juntou as pistas!', en: 'Yes! You put the clues together!', es: '¡Sí! ¡Juntaste las pistas!' };
  K.registrar('leia_descubra', () => {
    let fila = [];
    abrirQuiz({
      titulo: '🔎 Leia e Descubra', nomeJogo: 'Leia e Descubra', fases: 2, rodadas: 4,
      rodada: (i, nivel) => {
        if (!i) fila = embaralhar(Id.noIdioma(DESCOBERTAS)[nivel]);
        return leitura(fila[i % fila.length], Id.noIdioma(INSTRUCAO_DESCUBRA), Id.noIdioma(ELOGIO_DESCUBRA));
      }
    });
  });
})();

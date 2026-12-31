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
})();

/**
 * DINOSSAUROS DO LUMI — lista única (usada pelo jogo "Dinos" e pelo Museu dos Dinossauros).
 *
 *   window.LumiDinos.lista          -> todos os dinossauros
 *   window.LumiDinos.imagem(dino)   -> foto (os 8 primeiros) ou desenho original (SVG) do formato do corpo
 *
 * Para acrescentar um dinossauro: uma linha na LISTA. "tipo" escolhe o desenho:
 *   teropode, raptor, sauropode, ceratopsio, estegossauro, anquilossauro, hadrossauro,
 *   pterossauro, marinho, paquicefalossauro
 */
(function (global) {
  'use strict';

  // id, nome, tipo, cor do corpo, cor da barriga, período, milhões de anos, dieta, tamanho, fala curta, curiosidade, som
  var L = [
    // ---- com foto ----
    ['trex', 'Tiranossauro Rex', 'teropode', '#65a30d', '#d9f99d', 'Cretáceo', 68, 'Carnívoro', '12 metros', 'Ele era o rei dos dinossauros, com dentes enormes!', 'Tinha mais de 50 dentes e a mordida mais forte de todos os tempos!', 'rugido', 'trex.webp'],
    ['triceratops', 'Tricerátops', 'ceratopsio', '#ea580c', '#fed7aa', 'Cretáceo', 66, 'Herbívoro', '9 metros', 'Ele tinha três chifres na cabeça!', 'Usava os três chifres e a gola de osso para se proteger.', 'grave', 'triceratops.webp'],
    ['stegosaurus', 'Estegossauro', 'estegossauro', '#16a34a', '#bbf7d0', 'Jurássico', 150, 'Herbívoro', '9 metros', 'Ele tinha placas nas costas e espinhos na cauda!', 'As placas das costas ajudavam a esquentar e esfriar o corpo.', 'grave', 'stegosaurus.webp'],
    ['apatosaurus', 'Apatossauro', 'sauropode', '#0891b2', '#a5f3fc', 'Jurássico', 152, 'Herbívoro', '23 metros', 'Ele tinha um pescoço bem comprido para comer as folhas das árvores!', 'Pesava tanto quanto cinco elefantes juntos!', 'grave', 'apatosaurus.webp'],
    ['pteranodon', 'Pteranodonte', 'pterossauro', '#dc2626', '#fecaca', 'Cretáceo', 85, 'Peixes', '7 metros de asas', 'Ele voava bem alto no céu, como um passarinho gigante!', 'Não era dinossauro: era um réptil voador, primo dos dinossauros!', 'grito', 'pteranodon.webp'],
    ['ankylosaurus', 'Anquilossauro', 'anquilossauro', '#a16207', '#fde68a', 'Cretáceo', 66, 'Herbívoro', '8 metros', 'Ele tinha uma armadura bem dura, como uma tartaruga!', 'A ponta da cauda era uma bola de osso para se defender.', 'grave', 'ankylosaurus.webp'],
    ['spinosaurus', 'Espinossauro', 'teropode', '#7c3aed', '#ddd6fe', 'Cretáceo', 99, 'Peixes', '15 metros', 'Ele adorava nadar e pescar peixes no rio!', 'Tinha uma vela enorme nas costas e nadava como um crocodilo.', 'rugido', 'spinosaurus.webp'],
    ['carnotaurus', 'Carnotauro', 'teropode', '#b91c1c', '#fecdd3', 'Cretáceo', 71, 'Carnívoro', '8 metros', 'Ele tinha dois chifrinhos e corria muito rápido!', 'Os bracinhos dele eram ainda menores que os do T-Rex!', 'rugido', 'carnotaurus.webp'],
    // ---- desenhos originais ----
    ['velociraptor', 'Velocirraptor', 'raptor', '#ca8a04', '#fef08a', 'Cretáceo', 75, 'Carnívoro', '2 metros', 'Ele era pequeno, esperto e tinha penas!', 'Era do tamanho de um peru e tinha uma garra curvada em cada pé.', 'grito'],
    ['brachiosaurus', 'Braquiossauro', 'sauropode', '#0d9488', '#99f6e4', 'Jurássico', 154, 'Herbívoro', '22 metros', 'Ele era tão alto que olhava por cima das árvores!', 'As patas da frente eram mais compridas que as de trás, como uma girafa.', 'grave'],
    ['diplodocus', 'Diplodoco', 'sauropode', '#4d7c0f', '#d9f99d', 'Jurássico', 150, 'Herbívoro', '26 metros', 'A cauda dele parecia um chicote bem comprido!', 'Era tão comprido quanto três ônibus em fila!', 'grave'],
    ['parasaurolophus', 'Parassaurolofo', 'hadrossauro', '#db2777', '#fbcfe8', 'Cretáceo', 75, 'Herbívoro', '9 metros', 'Ele tinha uma crista que fazia um som de corneta!', 'A crista oca funcionava como um trompete para chamar os amigos.', 'grave'],
    ['pachycephalosaurus', 'Paquicefalossauro', 'paquicefalossauro', '#9333ea', '#e9d5ff', 'Cretáceo', 68, 'Herbívoro', '4 metros', 'Ele tinha a cabeça bem durinha, como um capacete!', 'O topo da cabeça era um osso grosso de até 25 centímetros.', 'grave'],
    ['allosaurus', 'Alossauro', 'teropode', '#c2410c', '#fed7aa', 'Jurássico', 150, 'Carnívoro', '10 metros', 'Ele era um grande caçador do Jurássico!', 'Tinha dois chifrinhos em cima dos olhos.', 'rugido'],
    ['giganotosaurus', 'Giganotossauro', 'teropode', '#475569', '#cbd5e1', 'Cretáceo', 97, 'Carnívoro', '13 metros', 'Ele era um gigante da Argentina!', 'Era ainda mais comprido que o T-Rex!', 'rugido'],
    ['iguanodon', 'Iguanodonte', 'hadrossauro', '#15803d', '#bbf7d0', 'Cretáceo', 125, 'Herbívoro', '10 metros', 'Ele tinha um polegar pontudo, como um espinho!', 'Foi um dos primeiros dinossauros descobertos pelos cientistas.', 'grave'],
    ['styracosaurus', 'Estiracossauro', 'ceratopsio', '#e11d48', '#fecdd3', 'Cretáceo', 75, 'Herbívoro', '5 metros', 'Ele tinha uma coroa de chifres na cabeça!', 'Tinha seis chifres compridos em volta da gola.', 'grave'],
    ['dilophosaurus', 'Dilofossauro', 'teropode', '#0369a1', '#bae6fd', 'Jurássico', 193, 'Carnívoro', '7 metros', 'Ele tinha duas cristas na cabeça!', 'As duas cristas finas pareciam um penteado bem estiloso.', 'rugido'],
    ['compsognathus', 'Compsognato', 'raptor', '#65a30d', '#ecfccb', 'Jurássico', 150, 'Insetos', '1 metro', 'Ele era do tamanho de uma galinha!', 'Era um dos menores dinossauros: corria muito rápido.', 'grito'],
    ['gallimimus', 'Galimimo', 'raptor', '#f59e0b', '#fef3c7', 'Cretáceo', 70, 'Onívoro', '6 metros', 'Ele corria rapidinho como um avestruz!', 'Podia correr quase tão rápido quanto um carro na cidade.', 'grito'],
    ['therizinosaurus', 'Terizinossauro', 'raptor', '#a3a3a3', '#f5f5f5', 'Cretáceo', 70, 'Herbívoro', '10 metros', 'Ele tinha garras gigantes, maiores que uma régua!', 'As garras tinham quase um metro, mas ele comia plantas!', 'grave'],
    ['oviraptor', 'Ovirraptor', 'raptor', '#f97316', '#ffedd5', 'Cretáceo', 75, 'Onívoro', '2 metros', 'Ele cuidava dos ovinhos no ninho!', 'Chocava os ovos como uma galinha, protegendo com os braços de penas.', 'grito'],
    ['microraptor', 'Microrraptor', 'raptor', '#1d4ed8', '#bfdbfe', 'Cretáceo', 120, 'Carnívoro', '80 centímetros', 'Ele tinha quatro asinhas de penas!', 'Planava entre as árvores com penas nos braços e nas pernas.', 'grito'],
    ['argentinosaurus', 'Argentinossauro', 'sauropode', '#78716c', '#e7e5e4', 'Cretáceo', 94, 'Herbívoro', '35 metros', 'Ele foi um dos maiores animais que já existiram!', 'Pesava tanto quanto 15 elefantes!', 'grave'],
    ['amargasaurus', 'Amargassauro', 'sauropode', '#be185d', '#fbcfe8', 'Cretáceo', 129, 'Herbívoro', '10 metros', 'Ele tinha espinhos no pescoço!', 'Duas fileiras de espinhos enfeitavam o pescoço dele.', 'grave'],
    ['mamenchisaurus', 'Mamenquissauro', 'sauropode', '#047857', '#a7f3d0', 'Jurássico', 160, 'Herbívoro', '26 metros', 'O pescoço dele era o mais comprido de todos!', 'Só o pescoço tinha mais de 15 metros!', 'grave'],
    ['protoceratops', 'Protocerátops', 'ceratopsio', '#d97706', '#fde68a', 'Cretáceo', 75, 'Herbívoro', '2 metros', 'Ele era um primo pequenininho do Tricerátops!', 'Era do tamanho de uma ovelha e vivia no deserto.', 'grave'],
    ['pentaceratops', 'Pentacerátops', 'ceratopsio', '#9a3412', '#fdba74', 'Cretáceo', 75, 'Herbívoro', '7 metros', 'O nome dele quer dizer cara com cinco chifres!', 'Tinha uma das maiores cabeças de todos os animais da Terra.', 'grave'],
    ['kentrosaurus', 'Kentrossauro', 'estegossauro', '#ca8a04', '#fef9c3', 'Jurássico', 152, 'Herbívoro', '4 metros', 'Ele tinha espinhos por toda a cauda!', 'Era um primo menor do Estegossauro, cheio de espinhos.', 'grave'],
    ['euoplocephalus', 'Euoplocéfalo', 'anquilossauro', '#57534e', '#d6d3d1', 'Cretáceo', 75, 'Herbívoro', '6 metros', 'Até as pálpebras dele tinham armadura!', 'Tinha placas de osso até em cima dos olhos.', 'grave'],
    ['nodosaurus', 'Nodossauro', 'anquilossauro', '#4d7c0f', '#d9f99d', 'Cretáceo', 110, 'Herbívoro', '6 metros', 'Ele era coberto de bolinhas duras!', 'Não tinha bola na cauda, mas era todo coberto de escudos.', 'grave'],
    ['edmontosaurus', 'Edmontossauro', 'hadrossauro', '#2563eb', '#bfdbfe', 'Cretáceo', 68, 'Herbívoro', '12 metros', 'Ele tinha um bico de pato!', 'Tinha centenas de dentinhos para mastigar plantas.', 'grave'],
    ['corythosaurus', 'Coritossauro', 'hadrossauro', '#0891b2', '#cffafe', 'Cretáceo', 77, 'Herbívoro', '9 metros', 'A crista dele parecia um capacete!', 'A crista redonda parecia o capacete de um soldado antigo.', 'grave'],
    ['maiasaura', 'Maiassaura', 'hadrossauro', '#e879f9', '#fae8ff', 'Cretáceo', 76, 'Herbívoro', '9 metros', 'O nome dela quer dizer boa mamãe lagarto!', 'Cuidava dos filhotes no ninho até eles crescerem.', 'grave'],
    ['quetzalcoatlus', 'Quetzalcoatlo', 'pterossauro', '#0284c7', '#e0f2fe', 'Cretáceo', 68, 'Carnívoro', '11 metros de asas', 'Ele era um réptil voador do tamanho de um avião pequeno!', 'Quando ficava de pé, era alto como uma girafa!', 'grito'],
    ['pterodactylus', 'Pterodáctilo', 'pterossauro', '#a855f7', '#f3e8ff', 'Jurássico', 150, 'Peixes', '1 metro de asas', 'Ele era um voador pequeno e ágil!', 'Foi o primeiro réptil voador descoberto pelos cientistas.', 'grito'],
    ['plesiosaurus', 'Plesiossauro', 'marinho', '#0e7490', '#a5f3fc', 'Jurássico', 190, 'Peixes', '3 metros', 'Ele nadava no mar com quatro nadadeiras!', 'Não era dinossauro: era um réptil marinho de pescoço comprido.', 'grave'],
    ['mosasaurus', 'Mossassauro', 'marinho', '#1e3a8a', '#93c5fd', 'Cretáceo', 70, 'Peixes', '15 metros', 'Ele era o grande rei do mar!', 'Um réptil marinho enorme, parente dos lagartos de hoje.', 'rugido'],
    ['elasmosaurus', 'Elasmossauro', 'marinho', '#0f766e', '#99f6e4', 'Cretáceo', 80, 'Peixes', '14 metros', 'O pescoço dele era metade do corpo!', 'Tinha 72 ossinhos só no pescoço!', 'grave'],
    ['baryonyx', 'Barionix', 'teropode', '#4338ca', '#c7d2fe', 'Cretáceo', 125, 'Peixes', '9 metros', 'Ele pescava com uma garra enorme!', 'Tinha um focinho comprido como o de um crocodilo.', 'rugido'],
    ['ceratosaurus', 'Ceratossauro', 'teropode', '#be123c', '#fecdd3', 'Jurássico', 153, 'Carnívoro', '6 metros', 'Ele tinha um chifre no nariz!', 'Tinha um chifre no focinho e dois em cima dos olhos.', 'rugido'],
    ['utahraptor', 'Utahraptor', 'raptor', '#b45309', '#fde68a', 'Cretáceo', 126, 'Carnívoro', '6 metros', 'Ele era o maior dos raptores!', 'Tinha penas e uma garra de 24 centímetros em cada pé.', 'grito'],
    ['deinonychus', 'Deinonico', 'raptor', '#334155', '#cbd5e1', 'Cretáceo', 115, 'Carnívoro', '3 metros', 'O nome dele quer dizer garra terrível!', 'Era rápido e esperto, e andava em grupo.', 'grito'],
    ['troodon', 'Troodonte', 'raptor', '#65a30d', '#ecfccb', 'Cretáceo', 76, 'Onívoro', '2 metros', 'Ele era um dos dinossauros mais espertos!', 'Tinha um cérebro grande e olhos grandes para ver no escuro.', 'grito'],
    ['saltasaurus', 'Saltassauro', 'sauropode', '#9d174d', '#fbcfe8', 'Cretáceo', 70, 'Herbívoro', '12 metros', 'Ele tinha armadura nas costas!', 'Era um pescoçudo com escudinhos de osso na pele.', 'grave'],
    ['stygimoloch', 'Estigimoloque', 'paquicefalossauro', '#15803d', '#bbf7d0', 'Cretáceo', 66, 'Herbívoro', '3 metros', 'Ele tinha chifrinhos em volta da cabeça!', 'A cabeça tinha um capacete de osso cheio de espinhos.', 'grave'],
    ['irritator', 'Irritator', 'teropode', '#16a34a', '#dcfce7', 'Cretáceo', 110, 'Peixes', '7 metros', 'Ele foi encontrado no Brasil!', 'Viveu onde hoje é o Ceará e pescava peixes.', 'rugido'],
    ['staurikosaurus', 'Estauricossauro', 'raptor', '#ea580c', '#ffedd5', 'Triássico', 233, 'Carnívoro', '2 metros', 'Ele foi um dos primeiros dinossauros do mundo, e era do Brasil!', 'Viveu no Rio Grande do Sul, muito antes do T-Rex.', 'grito']
  ];

  var lista = L.map(function (r) {
    return {
      id: r[0], nome: r[1], tipo: r[2], cor: r[3], barriga: r[4], periodo: r[5], milhoes: r[6],
      dieta: r[7], tamanho: r[8], fala: r[9], curiosidade: r[10], som: r[11], foto: r[12] || null
    };
  });

  // ---------------------------------------------------------------------------
  // DESENHOS ORIGINAIS (SVG) por formato de corpo. viewBox 0 0 200 150, olhando para a direita.
  // ---------------------------------------------------------------------------
  function olho(x, y, r) {
    r = r || 7;
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff"/>' +
      '<circle cx="' + (x + r * 0.25) + '" cy="' + y + '" r="' + (r * 0.55) + '" fill="#1e293b"/>' +
      '<circle cx="' + (x + r * 0.45) + '" cy="' + (y - r * 0.3) + '" r="' + (r * 0.2) + '" fill="#fff"/>';
  }
  function sorriso(x, y, w) {
    return '<path d="M' + x + ' ' + y + ' q' + (w / 2) + ' ' + (w / 3) + ' ' + w + ' 0" stroke="#1e293b" stroke-width="2.5" fill="none" stroke-linecap="round"/>';
  }
  function bochecha(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="4" fill="#fb7185" opacity=".45"/>'; }

  var CORPOS = {
    teropode: function (c, b) {
      return '<path d="M20 105 Q45 70 80 78 L120 70 Q130 60 128 45 Q130 22 160 20 Q190 20 190 45 Q190 62 168 66 L150 70 Q150 100 128 108 Q90 118 60 110 Z" fill="' + c + '"/>' +
        '<path d="M88 104 Q110 108 125 98 Q132 88 128 80 Q110 92 88 92 Z" fill="' + b + '"/>' +
        '<path d="M150 74 l10 10 l-4 3 l-9 -8z" fill="' + c + '"/>' +
        '<rect x="80" y="104" width="14" height="30" rx="6" fill="' + c + '"/><rect x="108" y="102" width="14" height="32" rx="6" fill="' + c + '"/>' +
        '<ellipse cx="87" cy="136" rx="11" ry="5" fill="' + c + '"/><ellipse cx="115" cy="136" rx="11" ry="5" fill="' + c + '"/>' +
        olho(165, 36) + sorriso(168, 56, 16) + bochecha(160, 50) +
        '<path d="M176 60 l4 4 l3 -4 l3 4 l3 -4" stroke="#fff" stroke-width="2" fill="none"/>';
    },
    raptor: function (c, b) {
      return '<path d="M15 90 Q50 75 85 82 Q110 78 125 70 Q128 50 150 45 Q178 42 182 58 Q184 70 162 72 L140 78 Q138 104 115 110 Q80 116 50 102 Z" fill="' + c + '"/>' +
        '<path d="M90 104 Q112 108 128 96 Q130 88 126 84 Q110 94 90 94 Z" fill="' + b + '"/>' +
        '<path d="M60 84 l-8 -14 l10 6 l2 -14 l6 14 l6 -12 l2 16z" fill="' + b + '" opacity=".8"/>' +
        '<path d="M128 84 l14 10 l-3 4 l-14 -8z" fill="' + c + '"/>' +
        '<path d="M92 106 l-4 26 l10 0 l3 -24z M110 104 l2 28 l10 0 l-2 -28z" fill="' + c + '"/>' +
        '<path d="M86 132 l-6 4 M122 132 l6 4" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>' +
        olho(160, 56, 6) + sorriso(165, 66, 12) + bochecha(156, 64);
    },
    sauropode: function (c, b) {
      return '<path d="M10 100 Q40 92 60 86 Q75 62 110 62 Q140 62 148 80 Q152 60 156 40 Q160 18 176 16 Q194 16 194 30 Q194 40 182 42 Q170 44 168 56 Q164 80 158 98 Q150 112 120 114 L70 114 Q40 112 10 100 Z" fill="' + c + '"/>' +
        '<path d="M70 108 Q105 114 140 104 Q146 96 144 90 Q108 102 72 98 Z" fill="' + b + '"/>' +
        '<rect x="70" y="104" width="15" height="32" rx="6" fill="' + c + '"/><rect x="90" y="106" width="15" height="30" rx="6" fill="' + c + '"/>' +
        '<rect x="122" y="104" width="15" height="32" rx="6" fill="' + c + '"/><rect x="140" y="100" width="15" height="36" rx="6" fill="' + c + '"/>' +
        olho(181, 26, 5) + sorriso(181, 34, 9) + bochecha(176, 33);
    },
    ceratopsio: function (c, b) {
      return '<path d="M15 98 Q40 78 75 72 Q110 66 132 78 Q150 92 146 108 Q120 120 70 118 Q35 116 15 98 Z" fill="' + c + '"/>' +
        '<path d="M118 50 Q140 30 160 44 Q170 60 160 78 Q140 92 122 84 Z" fill="' + b + '" stroke="' + c + '" stroke-width="6"/>' +
        '<path d="M138 70 Q150 52 172 58 Q192 66 188 84 Q182 98 160 98 Q140 96 138 70 Z" fill="' + c + '"/>' +
        '<path d="M150 60 l-6 -26 l12 22z M164 58 l4 -26 l4 26z M184 78 l12 -6 l-8 12z" fill="#fef3c7" stroke="#a16207" stroke-width="1.5"/>' +
        '<path d="M70 110 Q100 116 130 106 Q134 100 130 96 Q100 106 72 102 Z" fill="' + b + '"/>' +
        '<rect x="48" y="108" width="16" height="26" rx="6" fill="' + c + '"/><rect x="70" y="110" width="16" height="24" rx="6" fill="' + c + '"/>' +
        '<rect x="108" y="108" width="16" height="26" rx="6" fill="' + c + '"/><rect x="128" y="104" width="16" height="30" rx="6" fill="' + c + '"/>' +
        olho(164, 74, 6) + sorriso(172, 88, 10) + bochecha(162, 86);
    },
    estegossauro: function (c, b) {
      return '<path d="M48 60 l10 -26 l10 26z M70 54 l12 -30 l12 30z M94 54 l12 -28 l12 28z M118 60 l10 -22 l10 22z" fill="#f97316" stroke="#9a3412" stroke-width="2"/>' +
        '<path d="M10 92 Q40 60 90 56 Q140 56 158 82 Q170 76 182 78 Q196 82 192 96 Q186 106 170 102 Q150 116 100 118 Q50 118 10 92 Z" fill="' + c + '"/>' +
        '<path d="M8 92 l-6 -12 l10 6z M16 88 l-4 -14 l10 8z" fill="#fef3c7" stroke="#a16207" stroke-width="1.5"/>' +
        '<path d="M70 112 Q110 118 150 104 Q154 98 150 94 Q110 106 72 104 Z" fill="' + b + '"/>' +
        '<rect x="56" y="108" width="15" height="28" rx="6" fill="' + c + '"/><rect x="78" y="110" width="15" height="26" rx="6" fill="' + c + '"/>' +
        '<rect x="122" y="106" width="15" height="30" rx="6" fill="' + c + '"/><rect x="142" y="100" width="15" height="36" rx="6" fill="' + c + '"/>' +
        olho(180, 86, 5) + sorriso(183, 94, 7);
    },
    anquilossauro: function (c, b) {
      return '<path d="M30 100 Q50 66 100 64 Q150 64 166 88 Q178 84 188 88 Q198 96 190 106 Q180 112 166 108 Q140 122 100 122 Q55 122 30 100 Z" fill="' + c + '"/>' +
        '<g fill="' + b + '" opacity=".9"><circle cx="70" cy="80" r="6"/><circle cx="92" cy="74" r="6"/><circle cx="114" cy="74" r="6"/><circle cx="136" cy="80" r="6"/>' +
        '<circle cx="80" cy="94" r="5"/><circle cx="104" cy="90" r="5"/><circle cx="128" cy="94" r="5"/></g>' +
        '<path d="M32 100 Q18 100 10 92" stroke="' + c + '" stroke-width="9" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="10" cy="88" rx="10" ry="8" fill="' + b + '" stroke="' + c + '" stroke-width="3"/>' +
        '<rect x="60" y="112" width="16" height="22" rx="6" fill="' + c + '"/><rect x="82" y="114" width="16" height="20" rx="6" fill="' + c + '"/>' +
        '<rect x="118" y="114" width="16" height="20" rx="6" fill="' + c + '"/><rect x="140" y="110" width="16" height="24" rx="6" fill="' + c + '"/>' +
        olho(180, 94, 5) + sorriso(182, 102, 8);
    },
    hadrossauro: function (c, b) {
      return '<path d="M15 96 Q45 76 85 78 Q115 76 128 64 Q132 46 150 40 Q154 22 168 26 Q170 36 164 42 Q186 44 192 60 Q194 72 176 74 L150 80 Q146 104 120 110 Q85 116 55 106 Z" fill="' + c + '"/>' +
        '<path d="M176 64 Q196 62 196 70 Q194 76 178 74 Z" fill="#fde68a" stroke="#a16207" stroke-width="1.5"/>' +
        '<path d="M90 106 Q114 110 130 98 Q134 88 130 84 Q112 96 90 96 Z" fill="' + b + '"/>' +
        '<rect x="86" y="104" width="14" height="30" rx="6" fill="' + c + '"/><rect x="110" y="100" width="14" height="34" rx="6" fill="' + c + '"/>' +
        '<path d="M140 84 l10 16 l-5 2 l-9 -14z" fill="' + c + '"/>' +
        olho(166, 54, 6) + bochecha(162, 64);
    },
    pterossauro: function (c, b) {
      return '<path d="M100 72 Q60 40 8 52 Q40 62 52 78 Q72 74 100 84 Z" fill="' + c + '" opacity=".95"/>' +
        '<path d="M100 72 Q140 40 192 52 Q160 62 148 78 Q128 74 100 84 Z" fill="' + c + '" opacity=".95"/>' +
        '<ellipse cx="100" cy="84" rx="18" ry="22" fill="' + c + '"/><ellipse cx="100" cy="90" rx="11" ry="14" fill="' + b + '"/>' +
        '<path d="M92 64 Q100 46 112 56 Q140 58 156 66 Q136 70 112 70 Q102 74 92 64 Z" fill="' + c + '"/>' +
        '<path d="M96 58 Q82 40 74 34 Q92 40 102 54 Z" fill="' + b + '"/>' +
        '<path d="M90 104 l-4 14 M110 104 l4 14" stroke="' + c + '" stroke-width="5" stroke-linecap="round"/>' +
        olho(106, 60, 5);
    },
    marinho: function (c, b) {
      return '<path d="M0 132 Q50 122 100 132 T200 132 V150 H0 Z" fill="#38bdf8" opacity=".35"/>' +
        '<path d="M20 100 Q40 90 60 92 Q90 78 120 90 Q140 74 150 50 Q156 30 172 30 Q190 32 186 48 Q182 58 170 56 Q162 80 150 100 Q140 118 100 118 Q60 118 20 100 Z" fill="' + c + '"/>' +
        '<path d="M70 112 Q100 118 136 106 Q140 100 136 96 Q100 108 72 104 Z" fill="' + b + '"/>' +
        '<path d="M70 108 Q52 130 36 128 Q50 118 60 104z M128 106 Q140 130 156 128 Q144 118 138 102z" fill="' + c + '"/>' +
        olho(174, 40, 5) + sorriso(176, 48, 8);
    },
    paquicefalossauro: function (c, b) {
      return '<path d="M15 98 Q45 80 85 82 Q112 80 126 66 Q126 44 146 34 Q176 24 186 48 Q190 66 172 72 L150 78 Q146 104 120 110 Q85 116 55 108 Z" fill="' + c + '"/>' +
        '<path d="M132 50 Q140 22 166 24 Q186 28 186 48 Q160 36 132 50 Z" fill="' + b + '" stroke="' + c + '" stroke-width="3"/>' +
        '<g fill="#fef3c7" stroke="#a16207" stroke-width="1"><circle cx="134" cy="54" r="3"/><circle cx="182" cy="56" r="3"/><circle cx="176" cy="66" r="3"/></g>' +
        '<path d="M90 104 Q114 108 128 98 Q132 90 128 86 Q112 96 90 96 Z" fill="' + b + '"/>' +
        '<rect x="86" y="104" width="14" height="30" rx="6" fill="' + c + '"/><rect x="110" y="100" width="14" height="34" rx="6" fill="' + c + '"/>' +
        olho(164, 52, 6) + sorriso(166, 64, 10) + bochecha(158, 62);
    }
  };

  var cacheSvg = {};
  function svg(d) {
    if (cacheSvg[d.id]) return cacheSvg[d.id];
    var corpo = (CORPOS[d.tipo] || CORPOS.teropode)(d.cor, d.barriga);
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150">' +
      '<ellipse cx="100" cy="140" rx="80" ry="7" fill="#000" opacity=".15"/>' + corpo + '</svg>';
    cacheSvg[d.id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
    return cacheSvg[d.id];
  }

  /** Foto (com fundo) ou desenho original. recorte=true: foto sem fundo (jogo de escavar). */
  function imagem(d, recorte) {
    if (!d) return '';
    if (d.foto) return '/static/images/dinossauros/' + (recorte ? 'recorte/' : '') + d.foto;
    return svg(d);
  }

  global.LumiDinos = { lista: lista, imagem: imagem, porId: function (id) {
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
    return null;
  } };
})(window);

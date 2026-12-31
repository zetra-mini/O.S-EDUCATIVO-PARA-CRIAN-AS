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

  // ======================================================================
  // 9 A 12 ANOS. Cada língua tem o seu texto aqui mesmo (já vai pronto, sem passar pelo tradutor)
  // ======================================================================
  const { unicos, enunciado, respostas, emOrdem, esc } = Id;
  const tx = banco => Id.noIdioma(banco);
  const coluna = () => ({ en: 1, es: 2 }[Id.idioma()] || 0); // qual das três línguas em listas [pt, en, es]

  // 🗺️ MAPA DO BRASIL em quadradinhos: cada estado mais ou menos onde fica
  // [sigla, linha, coluna, região, artigo, nome, capital]
  const ESTADOS = [
    ['RR', 0, 1, 'N', 'o', 'Roraima', 'Boa Vista'], ['AP', 0, 3, 'N', 'o', 'Amapá', 'Macapá'],
    ['AM', 1, 1, 'N', 'o', 'Amazonas', 'Manaus'], ['PA', 1, 2, 'N', 'o', 'Pará', 'Belém'], ['MA', 1, 3, 'NE', 'o', 'Maranhão', 'São Luís'],
    ['CE', 1, 4, 'NE', 'o', 'Ceará', 'Fortaleza'], ['RN', 1, 5, 'NE', 'o', 'Rio Grande do Norte', 'Natal'],
    ['AC', 2, 0, 'N', 'o', 'Acre', 'Rio Branco'], ['RO', 2, 1, 'N', '', 'Rondônia', 'Porto Velho'], ['TO', 2, 2, 'N', 'o', 'Tocantins', 'Palmas'],
    ['PI', 2, 3, 'NE', 'o', 'Piauí', 'Teresina'], ['PE', 2, 4, 'NE', '', 'Pernambuco', 'Recife'], ['PB', 2, 5, 'NE', 'a', 'Paraíba', 'João Pessoa'],
    ['MT', 3, 1, 'CO', '', 'Mato Grosso', 'Cuiabá'], ['GO', 3, 2, 'CO', '', 'Goiás', 'Goiânia'], ['BA', 3, 3, 'NE', 'a', 'Bahia', 'Salvador'],
    ['SE', 3, 4, 'NE', '', 'Sergipe', 'Aracaju'], ['AL', 3, 5, 'NE', '', 'Alagoas', 'Maceió'],
    ['MS', 4, 1, 'CO', '', 'Mato Grosso do Sul', 'Campo Grande'], ['DF', 4, 2, 'CO', 'o', 'Distrito Federal', 'Brasília'],
    ['MG', 4, 3, 'SE', '', 'Minas Gerais', 'Belo Horizonte'], ['ES', 4, 4, 'SE', 'o', 'Espírito Santo', 'Vitória'],
    ['SP', 5, 2, 'SE', '', 'São Paulo', 'São Paulo'], ['RJ', 5, 3, 'SE', 'o', 'Rio de Janeiro', 'Rio de Janeiro'],
    ['PR', 6, 2, 'S', 'o', 'Paraná', 'Curitiba'], ['SC', 7, 2, 'S', '', 'Santa Catarina', 'Florianópolis'], ['RS', 8, 2, 'S', 'o', 'Rio Grande do Sul', 'Porto Alegre']
  ];
  const REGIOES = { N: ['Norte', 'North', 'Norte'], NE: ['Nordeste', 'Northeast', 'Nordeste'], CO: ['Centro-Oeste', 'Central-West', 'Centro-Oeste'],
    SE: ['Sudeste', 'Southeast', 'Sudeste'], S: ['Sul', 'South', 'Sur'] };
  const comArtigo = e => (e[4] ? `${e[4]} ${e[5]}` : e[5]);
  const doEstado = e => `${e[4] === 'o' ? 'do' : e[4] === 'a' ? 'da' : 'de'} ${e[5]}`;
  const TX_BRASIL = {
    pt: { onde: e => `Onde fica ${comArtigo(e)}? Toque!`, certo: e => `Isso! ${comArtigo(e)}!`, errado: e => `Aí é ${comArtigo(e)}.`,
      capital: e => `Qual é a capital ${doEstado(e)}?`, certoCap: e => `Isso! ${e[6]} é a capital ${doEstado(e)}!`, pense: 'Pense no estado e tente de novo.',
      regiao: r => `Toque num estado da região ${r}!`, certoReg: (e, r) => `Isso! ${comArtigo(e)} fica no ${r}!`, temCapital: c => `Onde fica o estado cuja capital é ${c}?` },
    en: { onde: e => `Where is ${e[5]}? Tap it!`, certo: e => `Yes! ${e[5]}!`, errado: e => `That's ${e[5]}.`,
      capital: e => `What is the capital of ${e[5]}?`, certoCap: e => `Yes! ${e[6]} is the capital of ${e[5]}!`, pense: 'Think about the state and try again.',
      regiao: r => `Tap a state in the ${r} region!`, certoReg: (e, r) => `Yes! ${e[5]} is in the ${r}!`, temCapital: c => `Which state has ${c} as its capital?` },
    es: { onde: e => `¿Dónde está ${e[5]}? ¡Toca!`, certo: e => `¡Sí! ¡${e[5]}!`, errado: e => `Eso es ${e[5]}.`,
      capital: e => `¿Cuál es la capital de ${e[5]}?`, certoCap: e => `¡Sí! ¡${e[6]} es la capital de ${e[5]}!`, pense: 'Piensa en el estado e inténtalo otra vez.',
      regiao: r => `¡Toca un estado de la región ${r}!`, certoReg: (e, r) => `¡Sí! ¡${e[5]} está en el ${r}!`, temCapital: c => `¿Qué estado tiene a ${c} como capital?` }
  };
  const desenharMapa = destaque => `<div class="kj-mapa" data-no-i18n>${ESTADOS.map(([uf, l, c, reg]) =>
    `<button type="button" class="kj-uf r-${reg}${uf === destaque ? ' aqui' : ''}" data-uf="${uf}" style="grid-row:${l + 1}; grid-column:${c + 1}" aria-label="${uf}">${uf}</button>`).join('')}</div>`;
  const porSigla = uf => ESTADOS.find(e => e[0] === uf);
  let perguntados = [];
  K.registrar('mapa_brasil', Id.rodadas({
    titulo: '🗺️ Mapa do Brasil', nomeJogo: 'Mapa do Brasil', fases: 3,
    montar(j) {
      const t = tx(TX_BRASIL);
      if (!j.rodada) perguntados = [];
      // o Distrito Federal não é estado: fica de fora das perguntas de capital
      const banco = ESTADOS.filter(e => !perguntados.includes(e[0]) && (j.nivel === 0 || e[0] !== 'DF'));
      const e = escolher(banco);
      perguntados.push(e[0]);
      if (j.nivel === 1) {
        const pergunta = t.capital(e);
        j.palco.innerHTML = enunciado(pergunta, desenharMapa(e[0]).replace('kj-mapa', 'kj-mapa pequeno'));
        const erradas = sortear(ESTADOS.filter(x => x[0] !== e[0] && x[3] === e[3] && x[0] !== 'DF').map(x => x[6]), 2);
        while (erradas.length < 2) { const c = escolher(ESTADOS)[6]; if (c !== e[6] && !erradas.includes(c)) erradas.push(c); }
        respostas(j, embaralhar([e[6], ...erradas]), e[6], t.certoCap(e), t.pense);
        j.dizer(pergunta, true);
        return;
      }
      let pergunta, vale;
      if (j.nivel === 2 && j.rodada % 2 === 0) { // por região: qualquer estado dela serve
        const r = REGIOES[e[3]][coluna()];
        pergunta = t.regiao(r);
        vale = x => x[3] === e[3];
        j.palco.dataset.alvo = e[0];
        j.palco.innerHTML = enunciado(pergunta) + desenharMapa();
      } else {
        pergunta = j.nivel === 2 ? t.temCapital(e[6]) : t.onde(e);
        vale = x => x[0] === e[0];
        j.palco.innerHTML = enunciado(pergunta) + desenharMapa();
        j.palco.dataset.alvo = e[0];
      }
      let erros = 0;
      j.palco.querySelectorAll('.kj-uf').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        const x = porSigla(b.dataset.uf);
        if (vale(x)) {
          b.classList.add('certo');
          j.acertou(j.nivel === 2 && j.rodada % 2 === 0 ? t.certoReg(x, REGIOES[x[3]][coluna()]) : t.certo(x), { pronto: true });
          return;
        }
        erros++;
        j.errou(b, t.errado(x), true);
        if (erros >= 2) j.palco.querySelector(`.kj-uf[data-uf="${e[0]}"]`).classList.add('dica');
      }));
      j.dizer(pergunta, true);
    }
  }));

  // 🚩 PAÍSES E BANDEIRAS
  // [bandeira, [pt, en, es], continente, [capital pt, en, es] ou null]
  const PAISES = [
    ['🇧🇷', ['Brasil', 'Brazil', 'Brasil'], 'SA', ['Brasília', 'Brasília', 'Brasilia']],
    ['🇦🇷', ['Argentina', 'Argentina', 'Argentina'], 'SA', ['Buenos Aires', 'Buenos Aires', 'Buenos Aires']],
    ['🇺🇾', ['Uruguai', 'Uruguay', 'Uruguay'], 'SA', ['Montevidéu', 'Montevideo', 'Montevideo']],
    ['🇨🇱', ['Chile', 'Chile', 'Chile'], 'SA', ['Santiago', 'Santiago', 'Santiago']],
    ['🇵🇪', ['Peru', 'Peru', 'Perú'], 'SA', ['Lima', 'Lima', 'Lima']],
    ['🇨🇴', ['Colômbia', 'Colombia', 'Colombia'], 'SA', ['Bogotá', 'Bogotá', 'Bogotá']],
    ['🇺🇸', ['Estados Unidos', 'United States', 'Estados Unidos'], 'NA', ['Washington', 'Washington', 'Washington']],
    ['🇨🇦', ['Canadá', 'Canada', 'Canadá'], 'NA', ['Ottawa', 'Ottawa', 'Ottawa']],
    ['🇲🇽', ['México', 'Mexico', 'México'], 'NA', ['Cidade do México', 'Mexico City', 'Ciudad de México']],
    ['🇨🇺', ['Cuba', 'Cuba', 'Cuba'], 'NA', ['Havana', 'Havana', 'La Habana']],
    ['🇵🇹', ['Portugal', 'Portugal', 'Portugal'], 'EU', ['Lisboa', 'Lisbon', 'Lisboa']],
    ['🇪🇸', ['Espanha', 'Spain', 'España'], 'EU', ['Madri', 'Madrid', 'Madrid']],
    ['🇫🇷', ['França', 'France', 'Francia'], 'EU', ['Paris', 'Paris', 'París']],
    ['🇮🇹', ['Itália', 'Italy', 'Italia'], 'EU', ['Roma', 'Rome', 'Roma']],
    ['🇩🇪', ['Alemanha', 'Germany', 'Alemania'], 'EU', ['Berlim', 'Berlin', 'Berlín']],
    ['🇬🇧', ['Reino Unido', 'United Kingdom', 'Reino Unido'], 'EU', ['Londres', 'London', 'Londres']],
    ['🇬🇷', ['Grécia', 'Greece', 'Grecia'], 'EU', ['Atenas', 'Athens', 'Atenas']],
    ['🇸🇪', ['Suécia', 'Sweden', 'Suecia'], 'EU', ['Estocolmo', 'Stockholm', 'Estocolmo']],
    ['🇯🇵', ['Japão', 'Japan', 'Japón'], 'AS', ['Tóquio', 'Tokyo', 'Tokio']],
    ['🇨🇳', ['China', 'China', 'China'], 'AS', ['Pequim', 'Beijing', 'Pekín']],
    ['🇮🇳', ['Índia', 'India', 'India'], 'AS', ['Nova Délhi', 'New Delhi', 'Nueva Delhi']],
    ['🇰🇷', ['Coreia do Sul', 'South Korea', 'Corea del Sur'], 'AS', ['Seul', 'Seoul', 'Seúl']],
    ['🇪🇬', ['Egito', 'Egypt', 'Egipto'], 'AF', ['Cairo', 'Cairo', 'El Cairo']],
    ['🇿🇦', ['África do Sul', 'South Africa', 'Sudáfrica'], 'AF', null],
    ['🇰🇪', ['Quênia', 'Kenya', 'Kenia'], 'AF', ['Nairóbi', 'Nairobi', 'Nairobi']],
    ['🇦🇴', ['Angola', 'Angola', 'Angola'], 'AF', ['Luanda', 'Luanda', 'Luanda']],
    ['🇲🇿', ['Moçambique', 'Mozambique', 'Mozambique'], 'AF', ['Maputo', 'Maputo', 'Maputo']],
    ['🇦🇺', ['Austrália', 'Australia', 'Australia'], 'OC', ['Camberra', 'Canberra', 'Canberra']]
  ];
  const CONTINENTES = { SA: ['América do Sul', 'South America', 'América del Sur'], NA: ['América do Norte', 'North America', 'América del Norte'],
    EU: ['Europa', 'Europe', 'Europa'], AS: ['Ásia', 'Asia', 'Asia'], AF: ['África', 'Africa', 'África'], OC: ['Oceania', 'Oceania', 'Oceanía'] };
  const TX_PAISES = {
    pt: { deQuem: 'De que país é esta bandeira?', qual: p => `Qual é a bandeira do país: ${p}?`, continente: p => `Em que continente fica o país ${p}?`,
      capital: p => `Qual é a capital do país ${p}?`, certo: v => `Isso! ${v}!`, pense: 'Olhe com calma e tente de novo.' },
    en: { deQuem: 'Which country has this flag?', qual: p => `Which is the flag of ${p}?`, continente: p => `Which continent is ${p} in?`,
      capital: p => `What is the capital of ${p}?`, certo: v => `Yes! ${v}!`, pense: 'Look carefully and try again.' },
    es: { deQuem: '¿De qué país es esta bandera?', qual: p => `¿Cuál es la bandera de ${p}?`, continente: p => `¿En qué continente está ${p}?`,
      capital: p => `¿Cuál es la capital de ${p}?`, certo: v => `¡Sí! ¡${v}!`, pense: 'Mira con calma e inténtalo otra vez.' }
  };
  K.registrar('bandeiras', Id.rodadas({
    titulo: '🚩 Bandeiras', nomeJogo: 'Bandeiras', fases: 3,
    montar(j) {
      const t = tx(TX_PAISES), k = coluna();
      if (!j.rodada) perguntados = [];
      const banco = PAISES.filter(p => !perguntados.includes(p[0]) && (j.nivel < 2 || p[3]));
      const p = escolher(banco), outros = () => sortear(PAISES.filter(x => x[0] !== p[0]), 3);
      perguntados.push(p[0]);
      const nome = p[1][k];
      if (j.nivel === 0) {
        j.palco.innerHTML = enunciado(t.deQuem, `<div class="kj-bandeira">${p[0]}</div>`);
        respostas(j, embaralhar([nome, ...outros().slice(0, 2).map(x => x[1][k])]), nome, t.certo(nome), t.pense);
        j.dizer(t.deQuem, true);
        return;
      }
      if (j.nivel === 1) {
        j.palco.innerHTML = enunciado(t.qual(nome));
        respostas(j, embaralhar([p, ...outros()]).map(x => ({ v: x[0], classe: 'kj-bandeira-btn', rotulo: x[1][k] })), p[0], t.certo(nome), t.pense);
        j.dizer(t.qual(nome), true);
        return;
      }
      const capital = j.rodada % 2 === 0;
      const certa = capital ? p[3][k] : CONTINENTES[p[2]][k];
      const pergunta = capital ? t.capital(nome) : t.continente(nome);
      const erradas = capital ? sortear(PAISES.filter(x => x[3] && x[0] !== p[0]), 2).map(x => x[3][k])
        : sortear(Object.keys(CONTINENTES).filter(c => c !== p[2]), 2).map(c => CONTINENTES[c][k]);
      j.palco.innerHTML = enunciado(pergunta, `<div class="kj-bandeira">${p[0]}</div>`);
      respostas(j, embaralhar([certa, ...erradas]), certa, t.certo(certa), t.pense);
      j.dizer(pergunta, true);
    }
  }));

  // ⏳ LINHA DO TEMPO: tocar do mais antigo para o mais novo
  // [figura, ano, [pt, en, es], [quando: pt, en, es] (só para os muito antigos)]
  const MUNDO = [
    ['🦕', -66000000, ['Os dinossauros desapareceram', 'The dinosaurs died out', 'Los dinosaurios desaparecieron'], ['há 66 milhões de anos', '66 million years ago', 'hace 66 millones de años']],
    ['🖐️', -30000, ['Pessoas pintavam em cavernas', 'People painted in caves', 'La gente pintaba en cuevas'], ['há 30 mil anos', '30,000 years ago', 'hace 30 mil años']],
    ['🔺', -2500, ['Os egípcios fizeram as pirâmides', 'Egyptians built the pyramids', 'Los egipcios hicieron las pirámides'], ['há uns 4500 anos', 'about 4,500 years ago', 'hace unos 4500 años']],
    ['🏛️', -27, ['Os romanos fizeram um grande império', 'The Romans built a great empire', 'Los romanos hicieron un gran imperio'], ['há uns 2000 anos', 'about 2,000 years ago', 'hace unos 2000 años']],
    ['⛵', 1492, ['Colombo chegou à América', 'Columbus reached America', 'Colón llegó a América']],
    ['💡', 1879, ['A lâmpada de Edison acendeu', "Edison's light bulb lit up", 'La bombilla de Edison se encendió']],
    ['✈️', 1906, ['Santos Dumont voou no 14-Bis', 'Santos Dumont flew the 14-Bis', 'Santos Dumont voló en el 14-Bis']],
    ['🚀', 1969, ['Pessoas pisaram na Lua', 'People walked on the Moon', 'Personas pisaron la Luna']],
    ['🌐', 1991, ['A internet ficou aberta ao público', 'The web opened to everyone', 'La web se abrió a todos']],
    ['📱', 2007, ['O celular de tela de toque ficou famoso', 'Touchscreen phones became popular', 'Los celulares táctiles se hicieron famosos']]
  ];
  const BRASIL_HISTORIA = [
    ['⛵', 1500, ['Os portugueses chegaram ao Brasil', 'The Portuguese arrived in Brazil', 'Los portugueses llegaron a Brasil']],
    ['👑', 1808, ['A família real veio morar aqui', 'The royal family moved to Brazil', 'La familia real vino a vivir aquí']],
    ['🇧🇷', 1822, ['O Brasil ficou independente', 'Brazil became independent', 'Brasil se independizó']],
    ['📜', 1888, ['A escravidão acabou (Lei Áurea)', 'Slavery ended (Golden Law)', 'Terminó la esclavitud (Ley Áurea)']],
    ['🏛️', 1889, ['O Brasil virou República', 'Brazil became a Republic', 'Brasil se volvió República']],
    ['✈️', 1906, ['Santos Dumont voou no 14-Bis', 'Santos Dumont flew the 14-Bis', 'Santos Dumont voló en el 14-Bis']],
    ['🏙️', 1960, ['Brasília ficou pronta', 'Brasília was opened', 'Se inauguró Brasilia']],
    ['📘', 1988, ['A Constituição de hoje foi feita', 'Today’s Constitution was written', 'Se hizo la Constitución de hoy']],
    ['⚽', 2002, ['O Brasil ganhou a quinta Copa', 'Brazil won its fifth World Cup', 'Brasil ganó su quinta Copa']]
  ];
  const TX_LINHA = {
    pt: { toque: 'Toque do mais antigo para o mais novo!', certo: 'Isso! Você montou a linha do tempo!', antes: 'Qual aconteceu antes?' },
    en: { toque: 'Tap from the oldest to the newest!', certo: 'Yes! You built the timeline!', antes: 'Which one happened first?' },
    es: { toque: '¡Toca del más antiguo al más nuevo!', certo: '¡Sí! ¡Armaste la línea del tiempo!', antes: '¿Cuál pasó primero?' }
  };
  K.registrar('linha_tempo', Id.rodadas({
    titulo: '⏳ Linha do Tempo', nomeJogo: 'Linha do Tempo', fases: 3, rodadas: 3,
    montar(j) {
      const t = tx(TX_LINHA), k = coluna();
      const banco = j.nivel === 2 ? BRASIL_HISTORIA : MUNDO;
      const eventos = sortear(banco, j.nivel === 0 ? 3 : 4);
      j.palco.innerHTML = enunciado(t.toque);
      emOrdem(j, eventos.map(([figura, ano, texto, quando]) => ({ v: ano, figura, texto: texto[k], depois: quando ? quando[k] : String(ano) })), t.certo, t.antes);
      j.dizer(t.toque, true);
    }
  }));

  // 🌱 NATUREZA: cadeia alimentar, ciclos e perguntas
  const CADEIAS = [
    [['☀️', 'O Sol', 'The Sun', 'El Sol'], ['🌿', 'O capim', 'Grass', 'El pasto'], ['🦗', 'O gafanhoto', 'The grasshopper', 'El saltamontes'], ['🐸', 'O sapo', 'The frog', 'La rana'], ['🐍', 'A cobra', 'The snake', 'La serpiente']],
    [['☀️', 'O Sol', 'The Sun', 'El Sol'], ['🌱', 'A planta', 'The plant', 'La planta'], ['🐛', 'A lagarta', 'The caterpillar', 'La oruga'], ['🐦', 'O passarinho', 'The little bird', 'El pajarito'], ['🦅', 'O gavião', 'The hawk', 'El gavilán']],
    [['☀️', 'O Sol', 'The Sun', 'El Sol'], ['🌿', 'As algas', 'Seaweed', 'Las algas'], ['🦐', 'O camarão', 'The shrimp', 'El camarón'], ['🐟', 'O peixe', 'The fish', 'El pez'], ['🦈', 'O tubarão', 'The shark', 'El tiburón']]
  ];
  const CICLOS = [
    [['☀️', 'O sol esquenta a água', 'The sun heats the water', 'El sol calienta el agua'], ['💨', 'A água vira vapor e sobe', 'Water turns into vapor and rises', 'El agua se vuelve vapor y sube'],
      ['☁️', 'O vapor vira nuvem', 'The vapor becomes a cloud', 'El vapor se vuelve nube'], ['🌧️', 'Cai a chuva', 'The rain falls', 'Cae la lluvia'], ['🌊', 'A água volta ao rio e ao mar', 'Water goes back to rivers and sea', 'El agua vuelve al río y al mar']],
    [['🌰', 'A semente fica na terra', 'The seed rests in the soil', 'La semilla queda en la tierra'], ['🌱', 'Nasce um broto', 'A sprout appears', 'Nace un brote'], ['🌿', 'A planta cresce', 'The plant grows', 'La planta crece'],
      ['🌸', 'Aparece a flor', 'A flower appears', 'Aparece la flor'], ['🍎', 'A flor vira fruto', 'The flower becomes fruit', 'La flor se vuelve fruto']],
    [['🥚', 'A borboleta põe ovos', 'The butterfly lays eggs', 'La mariposa pone huevos'], ['🐛', 'Sai uma lagarta', 'A caterpillar hatches', 'Sale una oruga'], ['🌰', 'A lagarta faz o casulo', 'The caterpillar makes a cocoon', 'La oruga hace el capullo'], ['🦋', 'Sai a borboleta', 'The butterfly comes out', 'Sale la mariposa']]
  ];
  // [pergunta, certa, errada, errada] — cada uma [figura, pt, en, es]; a pergunta [pt, en, es]
  const PERGUNTAS_NATUREZA = [
    [['Quem faz o próprio alimento?', 'Who makes its own food?', '¿Quién fabrica su propio alimento?'], ['🌳', 'A árvore', 'The tree', 'El árbol'], ['🦁', 'O leão', 'The lion', 'El león'], ['🍄', 'O cogumelo', 'The mushroom', 'El hongo']],
    [['Quem come só plantas?', 'Who eats only plants?', '¿Quién come solo plantas?'], ['🐄', 'A vaca', 'The cow', 'La vaca'], ['🦁', 'O leão', 'The lion', 'El león'], ['🦅', 'O gavião', 'The hawk', 'El gavilán']],
    [['Quem come outros bichos?', 'Who eats other animals?', '¿Quién come otros animales?'], ['🐯', 'O tigre', 'The tiger', 'El tigre'], ['🐑', 'A ovelha', 'The sheep', 'La oveja'], ['🐇', 'O coelho', 'The rabbit', 'El conejo']],
    [['Quem transforma restos em nutrientes para a terra?', 'Who turns leftovers into nutrients for the soil?', '¿Quién convierte los restos en nutrientes para la tierra?'], ['🍄', 'Os fungos', 'Fungi', 'Los hongos'], ['🐘', 'O elefante', 'The elephant', 'El elefante'], ['🐦', 'O passarinho', 'The bird', 'El pájaro']],
    [['De onde a planta tira energia?', 'Where does a plant get its energy?', '¿De dónde saca energía la planta?'], ['☀️', 'Da luz do Sol', 'From sunlight', 'De la luz del Sol'], ['🌙', 'Da Lua', 'From the Moon', 'De la Luna'], ['🔥', 'Do fogo', 'From fire', 'Del fuego']],
    [['Quando a água vira vapor, chamamos de...', 'When water turns into vapor, we call it...', 'Cuando el agua se vuelve vapor, es...'], ['💨', 'Evaporação', 'Evaporation', 'Evaporación'], ['🧺', 'Condensação', 'Condensation', 'Condensación'], ['❄️', 'Congelamento', 'Freezing', 'Congelación']],
    [['Do que são feitas as nuvens?', 'What are clouds made of?', '¿De qué están hechas las nubes?'], ['💧', 'De gotinhas de água', 'Tiny drops of water', 'De gotitas de agua'], ['🐑', 'De algodão', 'Cotton', 'De algodón'], ['🔥', 'De fumaça', 'Smoke', 'De humo']],
    [['Se os sapos sumirem, o que acontece com os gafanhotos?', 'If frogs disappear, what happens to grasshoppers?', 'Si desaparecen las ranas, ¿qué pasa con los saltamontes?'], ['📈', 'Ficam muitos', 'There are many more', 'Hay muchos más'], ['📉', 'Somem também', 'They vanish too', 'También desaparecen'], ['🐸', 'Viram sapos', 'They become frogs', 'Se vuelven ranas']]
  ];
  const TX_NATUREZA = {
    pt: { cadeia: 'Quem come quem? Toque na ordem, começando pelo Sol.', ciclo: 'Toque na ordem em que acontece!', certo: 'Isso! Essa é a ordem da natureza!', dica: 'Pense no que vem antes.', certa: v => `Isso! ${v}!`, pense: 'Pense como um cientista.' },
    en: { cadeia: 'Who eats whom? Tap in order, starting with the Sun.', ciclo: 'Tap in the order it happens!', certo: "Yes! That is nature's order!", dica: 'Think about what comes first.', certa: v => `Yes! ${v}!`, pense: 'Think like a scientist.' },
    es: { cadeia: '¿Quién se come a quién? Toca en orden, empezando por el Sol.', ciclo: '¡Toca en el orden en que pasa!', certo: '¡Sí! ¡Ese es el orden de la naturaleza!', dica: 'Piensa en lo que va primero.', certa: v => `¡Sí! ¡${v}!`, pense: 'Piensa como un científico.' }
  };
  let fila = [];
  K.registrar('natureza', Id.rodadas({
    titulo: '🌱 Natureza', nomeJogo: 'Natureza', fases: 3, rodadas: 3,
    montar(j) {
      const t = tx(TX_NATUREZA), k = coluna() + 1; // as listas são [figura, pt, en, es]
      if (j.nivel < 2) {
        const bancos = j.nivel === 0 ? CADEIAS : CICLOS;
        if (!j.rodada) fila = embaralhar(bancos);
        const passos = fila[j.rodada % fila.length], pergunta = j.nivel === 0 ? t.cadeia : t.ciclo;
        j.palco.innerHTML = enunciado(pergunta);
        emOrdem(j, passos.map((x, i) => ({ v: i + 1, figura: x[0], texto: x[k] })), t.certo, t.dica);
        j.dizer(pergunta, true);
        return;
      }
      if (!j.rodada) fila = embaralhar(PERGUNTAS_NATUREZA);
      const [q, certa, ...erradas] = fila[j.rodada % fila.length], pergunta = q[k - 1];
      j.palco.innerHTML = enunciado(pergunta, `<div class="kj-figura">🔬</div>`);
      respostas(j, embaralhar([certa, ...erradas]).map(x => ({ v: x[k], html: `${x[0]}<br>${x[k]}`, classe: 'kj-frase-curta' })), certa[k], t.certa(certa[k]), t.pense);
      j.dizer(pergunta, true);
    }
  }));

  // 🛡️ INTERNET SEGURA: o que fazer. [figura, situação, o certo, o errado, o errado] em cada língua
  const INTERNET = {
    pt: [
      [['📷', 'Um desconhecido pede uma foto sua pela internet.', 'Não envio e conto a um adulto', 'Envio uma bem bonita', 'Envio só desta vez'],
        ['🎁', 'Aparece: VOCÊ GANHOU UM PRÊMIO! Clique aqui!', 'Não clico e mostro a um adulto', 'Clico bem rápido', 'Escrevo meu endereço'],
        ['🏠', 'Um jogo pede seu nome completo e onde você mora.', 'Pergunto a um adulto antes', 'Escrevo tudo', 'Escrevo o endereço da escola'],
        ['🔑', 'Um colega pede a sua senha para jogar.', 'Não dou: senha é segredo', 'Dou, porque é colega', 'Anoto no caderno dele'],
        ['😨', 'Chega uma mensagem que deixa você com medo.', 'Conto a um adulto de confiança', 'Guardo segredo', 'Respondo xingando'],
        ['📸', 'Você quer postar uma foto de um amigo.', 'Pergunto se ele deixa', 'Posto sem avisar', 'Posto escondido'],
        ['👀', 'Seus olhos ardem de tanto olhar para a tela.', 'Paro e descanso', 'Continuo mais um pouco', 'Aumento o brilho']],
      [['🔗', 'Uma mensagem diz que sua conta vai sumir se você não digitar a senha num link.', 'É golpe: não digito e chamo um adulto', 'Digito rápido para não perder', 'Mando a senha de um amigo'],
        ['📰', 'Uma notícia muito estranha chega no grupo.', 'Confiro se é verdade antes de repassar', 'Repasso para todos', 'Aumento um pouco a história'],
        ['💳', 'Um jogo pede dinheiro de verdade para abrir um baú.', 'Não compro sem os pais deixarem', 'Uso o cartão escondido', 'Peço para um desconhecido'],
        ['🤫', 'Um adulto desconhecido pede para conversar em segredo.', 'É perigoso: conto logo aos meus pais', 'Guardo o segredo', 'Converso só um pouquinho'],
        ['📲', 'Você quer instalar um aplicativo novo.', 'Peço para um adulto ver antes', 'Instalo qualquer um', 'Desligo a proteção do celular'],
        ['📍', 'Alguém que você conheceu num jogo quer encontrar você.', 'Digo não e conto a um adulto', 'Vou sozinho', 'Peço o endereço da pessoa'],
        ['💬', 'Um colega está sendo xingado no grupo.', 'Não participo e conto a um adulto', 'Rio junto', 'Repasso a mensagem']]
    ],
    en: [
      [['📷', 'A stranger online asks for a photo of you.', "I don't send it and tell an adult", 'I send a nice one', 'I send it just this once'],
        ['🎁', 'A message says: YOU WON A PRIZE! Click here!', "I don't click and show an adult", 'I click fast', 'I type my address'],
        ['🏠', 'A game asks for your full name and where you live.', 'I ask an adult first', 'I type everything', 'I type the school address'],
        ['🔑', 'A classmate asks for your password to play.', "I don't give it: it's secret", 'I give it, we are friends', 'I write it on a paper for them'],
        ['😨', 'You get a message that scares you.', 'I tell a trusted adult', 'I keep it a secret', 'I answer with insults'],
        ['📸', 'You want to post a photo of a friend.', 'I ask if it is okay', 'I post without asking', 'I post it secretly'],
        ['👀', 'Your eyes hurt from looking at the screen.', 'I stop and rest', 'I keep going a bit', 'I turn the brightness up']],
      [['🔗', 'A message says your account will be deleted unless you type your password in a link.', "It's a trick: I don't, and I call an adult", "I type fast so I don't lose it", "I send a friend's password"],
        ['📰', 'A very strange piece of news arrives in the group.', 'I check if it is true before sharing', 'I send it to everyone', 'I make the story bigger'],
        ['💳', 'A game asks for real money to open a chest.', "I don't buy without my parents", 'I use their card secretly', 'I ask a stranger'],
        ['🤫', 'An unknown adult asks to talk in secret.', 'That is dangerous: I tell my parents', 'I keep the secret', 'I chat just a little'],
        ['📲', 'You want to install a new app.', 'I ask an adult to check it first', 'I install any app', "I turn off the phone's protection"],
        ['📍', 'Someone you met in a game wants to meet you.', 'I say no and tell an adult', 'I go alone', 'I ask for their address'],
        ['💬', 'A classmate is being insulted in the group.', "I don't join and I tell an adult", 'I laugh along', 'I forward the message']]
    ],
    es: [
      [['📷', 'Un desconocido te pide una foto por internet.', 'No la envío y le cuento a un adulto', 'Envío una bonita', 'La envío solo esta vez'],
        ['🎁', 'Aparece: ¡GANASTE UN PREMIO! ¡Haz clic aquí!', 'No hago clic y se lo muestro a un adulto', 'Hago clic rápido', 'Escribo mi dirección'],
        ['🏠', 'Un juego pide tu nombre completo y dónde vives.', 'Le pregunto a un adulto antes', 'Escribo todo', 'Escribo la dirección de la escuela'],
        ['🔑', 'Un compañero pide tu contraseña para jugar.', 'No se la doy: es secreta', 'Se la doy, es mi compañero', 'La anoto en su cuaderno'],
        ['😨', 'Te llega un mensaje que te da miedo.', 'Se lo cuento a un adulto de confianza', 'Lo guardo en secreto', 'Contesto con insultos'],
        ['📸', 'Quieres publicar una foto de un amigo.', 'Le pregunto si puedo', 'Publico sin avisar', 'Publico a escondidas'],
        ['👀', 'Te arden los ojos de tanto mirar la pantalla.', 'Paro y descanso', 'Sigo un poco más', 'Subo el brillo']],
      [['🔗', 'Un mensaje dice que tu cuenta se borrará si no escribes la contraseña en un enlace.', 'Es una trampa: no la escribo y llamo a un adulto', 'La escribo rápido para no perderla', 'Mando la de un amigo'],
        ['📰', 'Llega al grupo una noticia muy rara.', 'Reviso si es verdad antes de reenviar', 'La reenvío a todos', 'Le agrego un poco'],
        ['💳', 'Un juego pide dinero de verdad para abrir un cofre.', 'No compro sin permiso de mis padres', 'Uso la tarjeta a escondidas', 'Se lo pido a un desconocido'],
        ['🤫', 'Un adulto desconocido quiere hablar en secreto.', 'Es peligroso: se lo cuento a mis padres', 'Guardo el secreto', 'Hablo solo un poquito'],
        ['📲', 'Quieres instalar una aplicación nueva.', 'Pido que un adulto la vea antes', 'Instalo cualquiera', 'Quito la protección del celular'],
        ['📍', 'Alguien que conociste en un juego quiere verte.', 'Digo que no y se lo cuento a un adulto', 'Voy solo', 'Le pido su dirección'],
        ['💬', 'Están insultando a un compañero en el grupo.', 'No participo y se lo cuento a un adulto', 'Me río también', 'Reenvío el mensaje']]
    ]
  };
  const INSTRUCAO_INTERNET = { pt: 'Detetive da internet: o que você faz?', en: 'Internet detective: what do you do?', es: 'Detective de internet: ¿qué haces?' };
  const ELOGIO_INTERNET = { pt: 'Isso! Você sabe se proteger!', en: 'Yes! You know how to stay safe!', es: '¡Sí! ¡Sabes cuidarte!' };
  K.registrar('internet_segura', () => {
    let lista = [];
    abrirQuiz({
      titulo: '🛡️ Internet Segura', nomeJogo: 'Internet Segura', fases: 2,
      rodada: (i, nivel) => {
        if (!i) lista = embaralhar(tx(INTERNET)[nivel]);
        const [figura, situacao, certa, ...erradas] = lista[i % lista.length];
        return { jaTraduzido: true, lista: true, cols: 1, elogio: tx(ELOGIO_INTERNET), fala: `${situacao} ${tx(INSTRUCAO_INTERNET)}`,
          prompt: `<div class="kj-leitura"><span class="kj-leitura-fig">${figura}</span><p>${situacao}</p></div>`,
          certa, opcoes: embaralhar([certa, ...erradas]).map(x => Id.opTexto(x, x, '', true)) };
      }
    });
  });
})();

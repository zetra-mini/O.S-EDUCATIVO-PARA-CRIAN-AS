/*
 * Lista única dos jogos do celular: o menu da criança (kid_app_shell.js) e o Painel dos Pais leem daqui.
 * id = id do JOGOS_KATALOGO; nome = nome curto que a criança entende.
 * kid: jogo refeito para 4 anos (kid_games.js). avancado: só aparece se os pais liberarem.
 * fixo: tem controle próprio no Painel (tempo de desenho, apps liberados) e não entra na lista de guardar.
 * serve: idades em que o jogo é indicado (docs/JOGOS_POR_IDADE.md). Sem ele, é só diversão.
 * novo: jogo feito junto com a lista por idade: só aparece nas idades dele.
 * apelidos: outros jeitos de pedir o jogo por voz.
 *
 * A IDADE ESCOLHE O QUE APARECE (nobiAparece, no fim deste arquivo). Jogo que já existia continua aparecendo para
 * quem é menor e some só para quem já passou da idade. Os pais mandam por cima: desligam (jogos_ocultos) ou ligam
 * fora da idade (jogos_extras).
 */
window.NOBI_FAIXAS = [
  { id: '3-5', de: 3, ate: 5 },
  { id: '6-8', de: 6, ate: 8 },
  { id: '9-12', de: 9, ate: 12 }
];
window.NOBI_CATEGORIAS = [
  { id: 'ler', nome: 'Ler', emoji: '📚', cor: '#f97316', escura: '#c2410c', fala: 'Vamos ler!',
    itens: [
      { id: 'kid_letras', kid: 'letras', nome: 'Letras', emoji: '🔤', serve: '3-5 6-8' },
      { id: 'kid_inicial', kid: 'inicial', nome: 'Começa com', emoji: '🅱️' },
      { id: 'historias', kid: 'historias', nome: 'Histórias', emoji: '📖', serve: '3-5 6-8' },
      { id: 'idiomas', kid: 'ingles', nome: 'Inglês', emoji: '🌎', serve: '3-5 6-8 9-12' },
      { id: 'diccao', kid: 'falar_bem', nome: 'Falar Bem', emoji: '🗣️', serve: '3-5' },
      { id: 'leitner', kid: 'memoria', nome: 'Memória', emoji: '🎁', serve: '3-5' },
      // Jogos por idade (docs/JOGOS_POR_IDADE.md): "novo" só aparece nas idades dele
      { id: 'kid_rima', kid: 'rima', nome: 'Rima', emoji: '🎵', serve: '3-5', novo: true },
      { id: 'kid_silabas', kid: 'silabas', nome: 'Sílabas', emoji: '👏', serve: '3-5', novo: true },
      { id: 'kid_palavra', kid: 'monte_palavra', nome: 'Monte a Palavra', emoji: '🔤', serve: '6-8', novo: true },
      { id: 'kid_caca', kid: 'caca_palavras', nome: 'Caça-Palavras', emoji: '🔍', serve: '6-8', novo: true },
      { id: 'kid_leia', kid: 'leia_responda', nome: 'Leia e Responda', emoji: '📗', serve: '6-8', novo: true, apelidos: ['leitura', 'ler e responder'] },
      { id: 'kid_fabrica', kid: 'fabrica', nome: 'Fábrica de Palavras', emoji: '🏭', serve: '9-12', novo: true, apelidos: ['fabrica'] },
      { id: 'kid_cruzada', kid: 'cruzadinha', nome: 'Cruzadinha', emoji: '✏️', serve: '9-12', novo: true, apelidos: ['palavras cruzadas'] },
      { id: 'kid_escreve', kid: 'qual_escreve', nome: 'Qual se escreve?', emoji: '🔡', serve: '9-12', novo: true, apelidos: ['como se escreve', 'ortografia'] },
      { id: 'kid_descubra', kid: 'leia_descubra', nome: 'Leia e Descubra', emoji: '🔎', serve: '9-12', novo: true }
    ] },
  { id: 'numeros', nome: 'Números', emoji: '🔢', cor: '#3b82f6', escura: '#1d4ed8', fala: 'Vamos brincar com os números!',
    itens: [
      { id: 'xadrez', kid: 'xadrez', nome: 'Xadrez', emoji: '♞', serve: '6-8 9-12' },
      { id: 'kid_contar', kid: 'contar', nome: 'Contar', emoji: '✋', serve: '3-5' },
      { id: 'kid_balao_num', kid: 'balao_num', nome: 'Números', emoji: '🎈', serve: '3-5' },
      { id: 'kid_cesta', kid: 'cesta', nome: 'Cesta', emoji: '🧺', serve: '3-5' },
      { id: 'kid_formas', kid: 'formas', nome: 'Formas', emoji: '🔷', serve: '3-5' },
      { id: 'kid_ordem', kid: 'ordem', nome: 'Em ordem', emoji: '📏', serve: '3-5' },
      { id: 'kid_padrao', kid: 'padroes', nome: 'O que vem?', emoji: '🔴', serve: '3-5' },
      { id: 'kid_trilha_sapo', kid: 'trilha_sapo', nome: 'Sapo e Dado', emoji: '🐸', serve: '3-5' },
      { id: 'kid_lanche', kid: 'lanche_bichos', nome: 'Lanche', emoji: '🍪', serve: '3-5' },
      { id: 'kid_trenzinho', kid: 'trenzinho', nome: 'Trenzinho', emoji: '🚂' },
      { id: 'kid_liga_pontos', kid: 'liga_pontos', nome: 'Liga-Pontos', emoji: '⭐' },
      { id: 'kid_memoria_num', kid: 'memoria_numeros', nome: 'Pares', emoji: '🃏' },
      // 3ª página: jogos de lógica (kid_jogos_logica.js)
      { id: 'kid_matriz', kid: 'matriz', nome: 'Quadrado Mágico', emoji: '🔳', serve: '6-8 9-12' },
      { id: 'kid_balanca', kid: 'balanca', nome: 'Balança', emoji: '⚖️', serve: '6-8' },
      { id: 'kid_setas', kid: 'setas', nome: 'Setas', emoji: '🧭', serve: '6-8' },
      { id: 'kid_turma', kid: 'turma', nome: 'Da Turma', emoji: '🗂️', serve: '3-5' },
      { id: 'kid_detetive', kid: 'detetive', nome: 'Detetive', emoji: '🕵️', apelidos: ['enigma', 'enigmas'], serve: '6-8 9-12' },
      { id: 'kid_onde_mora', kid: 'onde_mora', nome: 'Onde Mora?', emoji: '🏡' },
      { id: 'matematica', nome: 'Continhas', emoji: '➕', avancado: true, serve: '6-8 9-12' },
      { id: 'kid_tabuada', kid: 'tabuada', nome: 'Tabuada', emoji: '✖️', serve: '6-8 9-12', novo: true },
      { id: 'kid_reta', kid: 'reta', nome: 'Onde Fica?', emoji: '📍', serve: '6-8', novo: true, apelidos: ['onde fica o numero', 'reta'] },
      { id: 'kid_dezenas', kid: 'dezenas', nome: 'Dezenas', emoji: '🔟', serve: '6-8', novo: true, apelidos: ['dezenas e unidades'] },
      { id: 'kid_mercado', kid: 'mercadinho', nome: 'Mercadinho', emoji: '🛒', serve: '6-8', novo: true, apelidos: ['mercado'] },
      { id: 'kid_fracoes', kid: 'fracoes', nome: 'Frações', emoji: '🍕', serve: '9-12', novo: true },
      { id: 'kid_calculo', kid: 'calculo', nome: 'Cálculo Mental', emoji: '⚡', serve: '9-12', novo: true, apelidos: ['contas de cabeça', 'calculo'] },
      { id: 'kid_decimais', kid: 'decimais', nome: 'Porcentagem', emoji: '💯', serve: '9-12', novo: true, apelidos: ['decimais', 'virgula'] },
      { id: 'kid_medidas', kid: 'medidas', nome: 'Medidas', emoji: '📐', serve: '9-12', novo: true, apelidos: ['perimetro'] },
      { id: 'kid_mesada', kid: 'mesada', nome: 'Mesada', emoji: '🐷', serve: '9-12', novo: true, apelidos: ['cofrinho'] }
    ] },
  { id: 'descobrir', nome: 'Descobrir', emoji: '🌍', cor: '#16a34a', escura: '#15803d', fala: 'Vamos descobrir o mundo!',
    itens: [
      { id: 'kid_bichos', kid: 'bichos_explorar', nome: 'Sons dos Bichos', emoji: '🦁', serve: '3-5' },
      { id: 'kid_bicho_som', kid: 'bichos_som', nome: 'Que Bicho É?', emoji: '🔊' },
      { id: 'dinossauros', kid: 'dinos', nome: 'Dinos', emoji: '🦖' },
      { id: 'solar', kid: 'planetas', nome: 'Planetas', emoji: '🪐', serve: '6-8 9-12' },
      { id: 'clima', kid: 'tempo', nome: 'Clima', emoji: '⛅', serve: '6-8' },
      { id: 'reciclagem', kid: 'reciclar', nome: 'Reciclar', emoji: '♻️', serve: '6-8' },
      { id: 'kid_corpo', kid: 'corpo', nome: 'Corpo Humano', emoji: '🦴', serve: '6-8', novo: true, apelidos: ['corpo'] },
      { id: 'kid_brasil', kid: 'mapa_brasil', nome: 'Mapa do Brasil', emoji: '🗺️', serve: '9-12', novo: true, apelidos: ['estados', 'capitais'] },
      { id: 'kid_paises', kid: 'bandeiras', nome: 'Bandeiras', emoji: '🚩', serve: '9-12', novo: true, apelidos: ['paises'] },
      { id: 'kid_linha', kid: 'linha_tempo', nome: 'Linha do Tempo', emoji: '⏳', serve: '9-12', novo: true },
      { id: 'kid_ciclos', kid: 'natureza', nome: 'Natureza', emoji: '🌱', serve: '9-12', novo: true, apelidos: ['cadeia alimentar', 'ciclo da agua'] }
    ] },
  { id: 'criar', nome: 'Criar', emoji: '🎨', cor: '#db2777', escura: '#be185d', fala: 'Vamos criar!',
    itens: [
      { id: 'pintura', kid: 'pintar', nome: 'Pintar', emoji: '🖌️', serve: '3-5' },
      { id: 'kid_cores', kid: 'cores', nome: 'Cores', emoji: '🌈', serve: '3-5' },
      { id: 'ciencias', kid: 'misturas', nome: 'Misturas', emoji: '🧪', apelidos: ['laboratorio'], serve: '9-12' },
      { id: 'kid_carimbos', kid: 'carimbos', nome: 'Carimbos', emoji: '🌳' },
      { id: 'musica', kid: 'musica', nome: 'Música', emoji: '🎹', serve: '3-5 6-8' },
      { id: 'engenharia', kid: 'robo', nome: 'Robô', emoji: '🤖', serve: '6-8' },
      { id: 'kid_quebra', kid: 'quebra_cabeca', nome: 'Quebra-cabeça', emoji: '🧩', serve: '3-5', novo: true },
      { id: 'kid_torre', kid: 'torre_modelo', nome: 'Monte a Torre', emoji: '🏗️', serve: '3-5', novo: true },
      { id: 'kid_ritmo', kid: 'ritmo', nome: 'Ritmo', emoji: '🥁', serve: '3-5', novo: true, apelidos: ['repita o ritmo'] },
      { id: 'kid_tangram', kid: 'tangram', nome: 'Tangram', emoji: '🔺', serve: '6-8', novo: true },
      { id: 'kid_gira', kid: 'gira', nome: 'Gira e Encaixa', emoji: '🔄', serve: '6-8', novo: true, apelidos: ['gira'] },
      { id: 'kid_espelho', kid: 'espelho', nome: 'Espelho', emoji: '🦋', serve: '6-8', novo: true },
      { id: 'kid_vistas', kid: 'vistas_3d', nome: 'Vistas 3D', emoji: '🏗️', serve: '9-12', novo: true, apelidos: ['cubos'] },
      { id: 'kid_blocos', kid: 'programar', nome: 'Programar', emoji: '🤖', serve: '9-12', novo: true, apelidos: ['blocos de programar'] }
    ] },
  { id: 'meudia', nome: 'Meu Dia', emoji: '🌈', cor: '#9333ea', escura: '#7e22ce', fala: 'Vamos cuidar de você!',
    itens: [
      { id: 'relogio', kid: 'relogio', nome: 'Relógio', emoji: '⏰', serve: '6-8 9-12' },
      { id: 'higiene', kid: 'higiene', nome: 'Limpinho', emoji: '🧼', serve: '3-5' },
      { id: 'prato', kid: 'comer_bem', nome: 'Comer Bem', emoji: '🍎', serve: '3-5' },
      { id: 'emocoes', kid: 'emocoes', nome: 'Emoções', emoji: '😊', serve: '3-5 6-8 9-12' },
      { id: 'semaforo', kid: 'esperar', nome: 'Esperar', emoji: '🚦', serve: '3-5' },
      { id: 'datas', kid: 'festas', nome: 'Festas', emoji: '🎉' },
      { id: 'kid_respirar', kid: 'respirar', nome: 'Respirar', emoji: '🌬️', serve: '3-5', novo: true, apelidos: ['respirar com nobi'] },
      { id: 'kid_internet', kid: 'internet_segura', nome: 'Internet Segura', emoji: '🛡️', serve: '9-12', novo: true, apelidos: ['detetive da internet', 'internet'] }
    ] },
  { id: 'brincar', nome: 'Brincar', emoji: '🎮', cor: '#dc2626', escura: '#b91c1c', fala: 'Hora de brincar!',
    itens: [
      { id: 'cinema', nome: 'Desenhos', emoji: '📺', fixo: true },
      { id: 'meus_apps', kid: 'meus_apps', nome: 'Meus Apps', emoji: '📱', fixo: true },
      { id: 'kid_baloes', kid: 'baloes', nome: 'Balões', emoji: '🎈' },
      { id: 'detetive', kid: 'diferente', nome: 'Diferente', emoji: '🔍', serve: '3-5' },
      { id: 'kid_sombras', kid: 'sombras', nome: 'Sombras', emoji: '👤', serve: '3-5' },
      { id: 'corrida_turbo', kid: 'corrida', nome: 'Corrida', emoji: '🏎️' },
      { id: 'circuito_neon', kid: 'cobrinha', nome: 'Cobrinha', emoji: '🐍', serve: '6-8' },
      { id: 'kid_toupeira', kid: 'toupeira', nome: 'Toupeira', emoji: '🐹' },
      { id: 'kid_pescaria', kid: 'pescaria', nome: 'Pescaria', emoji: '🎣' },
      { id: 'kid_ovo', kid: 'ovo_surpresa', nome: 'Ovo Surpresa', emoji: '🥚' },
      { id: 'kid_lava_jato', kid: 'lava_jato', nome: 'Lava-Jato', emoji: '🧽' },
      { id: 'kid_orquestra', kid: 'orquestra', nome: 'Orquestra', emoji: '🎶' },
      { id: 'defensor_galactico', nome: 'Naves', emoji: '🚀', avancado: true },
      { id: 'reator_arkanoid', nome: 'Blocos', emoji: '🧱', avancado: true },
      { id: 'jetpack_repulsor', nome: 'Voar', emoji: '🦸', avancado: true },
      { id: 'kid_sequencia', kid: 'sequencia', nome: 'Sequência', emoji: '🧠', serve: '6-8', novo: true, apelidos: ['repita a sequencia'] },
      { id: 'kid_tabuleiros', kid: 'tabuleiros', nome: 'Tabuleiros', emoji: '♟️', serve: '6-8 9-12', novo: true, apelidos: ['damas', 'jogo da velha', 'quatro em linha', 'tabuleiro'] },
      { id: 'kid_sudoku', kid: 'sudoku', nome: 'Sudoku', emoji: '🔢', serve: '9-12', novo: true },
      { id: 'kid_nono', kid: 'figura_escondida', nome: 'Figura Escondida', emoji: '🖼️', serve: '9-12', novo: true, apelidos: ['nonograma'] },
      { id: 'kid_mapa', kid: 'mapa_tesouro', nome: 'Mapa do Tesouro', emoji: '🗺️', serve: '9-12', novo: true, apelidos: ['tesouro', 'coordenadas'] }
    ] }
];

// ---------- A idade escolhe o que aparece: regra única (app da criança, voz e Painel dos Pais) ----------
// '' = idade não informada. Menos de 3 conta como 3 a 5; mais de 12, como 9 a 12.
window.nobiFaixa = idade => {
  const n = Number(idade) || 0;
  return n <= 0 ? '' : n <= 5 ? '3-5' : n <= 8 ? '6-8' : '9-12';
};
const nobiServe = item => String(item.serve || '').split(' ').filter(Boolean);
// O jogo é desta idade, sem contar o que os pais ligaram ou desligaram
window.nobiDaIdade = (item, idade) => {
  const serve = nobiServe(item);
  if (!serve.length) return true; // só diversão: toda idade
  const faixa = window.nobiFaixa(idade);
  // Idade não informada: os jogos de sempre, mais os novos que não pedem leitura
  if (!faixa) return !item.novo || serve.includes('3-5');
  if (serve.includes(faixa)) return true;
  if (item.novo) return false;
  const menor = Math.min(...window.NOBI_FAIXAS.filter(f => serve.includes(f.id)).map(f => f.de));
  return Number(idade) < menor; // quem é menor continua vendo o que já via
};
// Por que o jogo não está no menu da criança: '' (está), 'guardado' (os pais desligaram), 'maiores' (é para
// quando crescer) ou 'menor' (já passou da idade: sai do menu, mas abre se a criança ou o sistema pedir).
window.nobiPorQueNao = (item, config) => {
  const c = config || {};
  const lista = v => (Array.isArray(v) ? v : []);
  if (lista(c.jogos_ocultos).includes(item.id)) return 'guardado';
  if (lista(c.jogos_extras).includes(item.id)) return '';
  const faixa = window.nobiFaixa(c.child_age);
  if (item.avancado && !c.jogos_avancados && !(faixa && nobiServe(item).includes(faixa))) return 'maiores';
  if (window.nobiDaIdade(item, c.child_age)) return '';
  const idade = Number(c.child_age) || 0;
  return window.NOBI_FAIXAS.some(f => nobiServe(item).includes(f.id) && f.de > idade) ? 'maiores' : 'menor';
};
window.nobiAparece = (item, config) => !window.nobiPorQueNao(item, config);

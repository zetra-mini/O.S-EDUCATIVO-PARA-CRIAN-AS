/*
 * Lista única dos jogos do celular: o menu da criança (kid_app_shell.js) e o Painel dos Pais leem daqui.
 * id = id do JOGOS_KATALOGO; nome = nome curto que a criança entende.
 * kid: jogo refeito para 4 anos (kid_games.js). avancado: só aparece se os pais liberarem.
 * fixo: tem controle próprio no Painel (tempo de desenho, apps liberados) e não entra na lista de guardar.
 */
window.NOBI_CATEGORIAS = [
  { id: 'ler', nome: 'Ler', emoji: '📚', cor: '#f97316', escura: '#c2410c', fala: 'Vamos ler!',
    itens: [
      { id: 'kid_letras', kid: 'letras', nome: 'Letras', emoji: '🔤' },
      { id: 'kid_inicial', kid: 'inicial', nome: 'Começa com', emoji: '🅱️' },
      { id: 'historias', kid: 'historias', nome: 'Histórias', emoji: '📖' },
      { id: 'idiomas', kid: 'ingles', nome: 'Inglês', emoji: '🌎' },
      { id: 'diccao', kid: 'falar_bem', nome: 'Falar Bem', emoji: '🗣️' },
      { id: 'leitner', kid: 'memoria', nome: 'Memória', emoji: '🎁' }
    ] },
  { id: 'numeros', nome: 'Números', emoji: '🔢', cor: '#3b82f6', escura: '#1d4ed8', fala: 'Vamos brincar com os números!',
    itens: [
      { id: 'xadrez', kid: 'xadrez', nome: 'Xadrez', emoji: '♞' },
      { id: 'kid_contar', kid: 'contar', nome: 'Contar', emoji: '✋' },
      { id: 'kid_balao_num', kid: 'balao_num', nome: 'Números', emoji: '🎈' },
      { id: 'kid_cesta', kid: 'cesta', nome: 'Cesta', emoji: '🧺' },
      { id: 'kid_formas', kid: 'formas', nome: 'Formas', emoji: '🔷' },
      { id: 'kid_ordem', kid: 'ordem', nome: 'Em ordem', emoji: '📏' },
      { id: 'kid_padrao', kid: 'padroes', nome: 'O que vem?', emoji: '🔴' },
      { id: 'kid_trilha_sapo', kid: 'trilha_sapo', nome: 'Sapo e Dado', emoji: '🐸' },
      { id: 'kid_lanche', kid: 'lanche_bichos', nome: 'Lanche', emoji: '🍪' },
      { id: 'kid_trenzinho', kid: 'trenzinho', nome: 'Trenzinho', emoji: '🚂' },
      { id: 'kid_liga_pontos', kid: 'liga_pontos', nome: 'Liga-Pontos', emoji: '⭐' },
      { id: 'kid_memoria_num', kid: 'memoria_numeros', nome: 'Pares', emoji: '🃏' },
      // 3ª página: jogos de lógica (kid_jogos_logica.js)
      { id: 'kid_matriz', kid: 'matriz', nome: 'Quadrado Mágico', emoji: '🔳' },
      { id: 'kid_balanca', kid: 'balanca', nome: 'Balança', emoji: '⚖️' },
      { id: 'kid_setas', kid: 'setas', nome: 'Setas', emoji: '🧭' },
      { id: 'kid_turma', kid: 'turma', nome: 'Da Turma', emoji: '🗂️' },
      { id: 'kid_detetive', kid: 'detetive', nome: 'Detetive', emoji: '🕵️' },
      { id: 'kid_onde_mora', kid: 'onde_mora', nome: 'Onde Mora?', emoji: '🏡' },
      { id: 'matematica', nome: 'Continhas', emoji: '➕', avancado: true }
    ] },
  { id: 'descobrir', nome: 'Descobrir', emoji: '🌍', cor: '#16a34a', escura: '#15803d', fala: 'Vamos descobrir o mundo!',
    itens: [
      { id: 'kid_bichos', kid: 'bichos_explorar', nome: 'Sons dos Bichos', emoji: '🦁' },
      { id: 'kid_bicho_som', kid: 'bichos_som', nome: 'Que Bicho É?', emoji: '🔊' },
      { id: 'dinossauros', kid: 'dinos', nome: 'Dinos', emoji: '🦖' },
      { id: 'solar', kid: 'planetas', nome: 'Planetas', emoji: '🪐' },
      { id: 'clima', kid: 'tempo', nome: 'Clima', emoji: '⛅' },
      { id: 'reciclagem', kid: 'reciclar', nome: 'Reciclar', emoji: '♻️' }
    ] },
  { id: 'criar', nome: 'Criar', emoji: '🎨', cor: '#db2777', escura: '#be185d', fala: 'Vamos criar!',
    itens: [
      { id: 'pintura', kid: 'pintar', nome: 'Pintar', emoji: '🖌️' },
      { id: 'kid_cores', kid: 'cores', nome: 'Cores', emoji: '🌈' },
      { id: 'ciencias', kid: 'misturas', nome: 'Misturas', emoji: '🧪' },
      { id: 'kid_carimbos', kid: 'carimbos', nome: 'Carimbos', emoji: '🌳' },
      { id: 'musica', kid: 'musica', nome: 'Música', emoji: '🎹' },
      { id: 'engenharia', kid: 'robo', nome: 'Robô', emoji: '🤖' }
    ] },
  { id: 'meudia', nome: 'Meu Dia', emoji: '🌈', cor: '#9333ea', escura: '#7e22ce', fala: 'Vamos cuidar de você!',
    itens: [
      { id: 'relogio', kid: 'relogio', nome: 'Relógio', emoji: '⏰' },
      { id: 'higiene', kid: 'higiene', nome: 'Limpinho', emoji: '🧼' },
      { id: 'prato', kid: 'comer_bem', nome: 'Comer Bem', emoji: '🍎' },
      { id: 'emocoes', kid: 'emocoes', nome: 'Emoções', emoji: '😊' },
      { id: 'semaforo', kid: 'esperar', nome: 'Esperar', emoji: '🚦' },
      { id: 'datas', kid: 'festas', nome: 'Festas', emoji: '🎉' }
    ] },
  { id: 'brincar', nome: 'Brincar', emoji: '🎮', cor: '#dc2626', escura: '#b91c1c', fala: 'Hora de brincar!',
    itens: [
      { id: 'cinema', nome: 'Desenhos', emoji: '📺', fixo: true },
      { id: 'meus_apps', kid: 'meus_apps', nome: 'Meus Apps', emoji: '📱', fixo: true },
      { id: 'kid_baloes', kid: 'baloes', nome: 'Balões', emoji: '🎈' },
      { id: 'detetive', kid: 'diferente', nome: 'Diferente', emoji: '🔍' },
      { id: 'kid_sombras', kid: 'sombras', nome: 'Sombras', emoji: '👤' },
      { id: 'corrida_turbo', kid: 'corrida', nome: 'Corrida', emoji: '🏎️' },
      { id: 'circuito_neon', kid: 'cobrinha', nome: 'Cobrinha', emoji: '🐍' },
      { id: 'kid_toupeira', kid: 'toupeira', nome: 'Toupeira', emoji: '🐹' },
      { id: 'kid_pescaria', kid: 'pescaria', nome: 'Pescaria', emoji: '🎣' },
      { id: 'kid_ovo', kid: 'ovo_surpresa', nome: 'Ovo Surpresa', emoji: '🥚' },
      { id: 'kid_lava_jato', kid: 'lava_jato', nome: 'Lava-Jato', emoji: '🧽' },
      { id: 'kid_orquestra', kid: 'orquestra', nome: 'Orquestra', emoji: '🎶' },
      { id: 'defensor_galactico', nome: 'Naves', emoji: '🚀', avancado: true },
      { id: 'reator_arkanoid', nome: 'Blocos', emoji: '🧱', avancado: true },
      { id: 'jetpack_repulsor', nome: 'Voar', emoji: '🦸', avancado: true }
    ] }
];

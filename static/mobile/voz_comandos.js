/*
 * O QUE A CRIANÇA PODE PEDIR FALANDO
 * ----------------------------------------------------------------------------
 * Fonte única para:
 *   - a voz (hud_voz_bateria.js): "abrir <nome do jogo>" e "ajuda";
 *   - a ajuda da criança (kid_app_shell.js) e a aba "Instruções de uso" do Painel;
 *   - o teste que fala cada frase daqui (tests_e2e/test_voz_comandos.py).
 * Só entra aqui o que funciona de verdade: pedido novo precisa passar no teste.
 *
 * frase: o que dizer ({jogo} = nome de um jogo). tambem: outros jeitos de dizer. pais: explicação no Painel.
 * crianca: aparece na ajuda dela. so: idiomas em que funciona (sem "so" = os três).
 */
(function () {
  'use strict';

  window.NOBI_COMANDOS = [
    { id: 'jogo', emoji: '🎮', frase: 'abrir {jogo}', tambem: ['vamos jogar {jogo}'], crianca: true,
      pais: 'Abre o jogo pelo nome. Se ele estiver guardado ou for para crianças maiores, Nobi avisa e não abre.' },
    { id: 'jogos', emoji: '🕹️', frase: 'abrir jogos', crianca: true, pais: 'Mostra todos os jogos.' },
    { id: 'historias', emoji: '📖', frase: 'abrir histórias', crianca: true, pais: 'Abre os livros, que Nobi lê em voz alta.' },
    { id: 'pintar', emoji: '🎨', frase: 'quero pintar', crianca: true, pais: 'Abre o desenho livre.' },
    { id: 'loja', emoji: '🎁', frase: 'abrir a loja', crianca: true, pais: 'Onde a criança troca as moedas.' },
    { id: 'missoes', emoji: '📋', frase: 'abrir missões', crianca: true, pais: 'As tarefas do dia.' },
    { id: 'apps', emoji: '📱', frase: 'abrir meus apps', crianca: true, pais: 'Os aplicativos que vocês liberaram.' },
    { id: 'desenho', emoji: '📺', frase: 'quero assistir desenho', crianca: true,
      pais: 'Nobi confere o tempo de desenho. Se não puder agora, explica o que fazer.' },
    { id: 'horas', emoji: '🕐', frase: 'que horas são?', crianca: true, pais: 'Nobi diz a hora.' },
    { id: 'tempo', emoji: '🌦️', frase: 'como está o tempo?', tambem: ['vai chover hoje?'], crianca: true,
      pais: 'Mostra se tem sol, chuva ou frio hoje e o que vestir.' },
    { id: 'brilho', emoji: '🔆', frase: 'aumenta o brilho', tambem: ['diminui o brilho', 'brilho 5%'], crianca: true,
      pais: 'Muda o brilho do celular inteiro, de 5% a 100%.' },
    { id: 'boa_noite', emoji: '🌙', frase: 'boa noite', crianca: true, so: ['pt'], pais: 'Nobi se despede.' },
    { id: 'ajuda', emoji: '❓', frase: 'ajuda', pais: 'Mostra estes pedidos na tela da criança.' }
  ];

  const idioma = () => (window.LumiIdioma ? window.LumiIdioma.atual() : 'pt');
  // Texto no idioma da tela (dicionário); {jogo} e {frase} entram depois
  const texto = (s, vars) => window.LumiIdioma ? window.LumiIdioma.t(s, vars)
    : Object.keys(vars || {}).reduce((r, k) => r.split('{' + k + '}').join(vars[k]), s);
  const noCelular = () => document.documentElement.classList.contains('kid-app');

  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // "balão" = "Balões", "forma" = "Formas": a mesma regra vale para o que se diz e para o nome do jogo
  const chave = t => norm(t).split(' ').map(p => p.replace(/(oes|aes)$/, 'ao').replace(/([^s])s$/, '$1')).join(' ');

  // ---------- Entender o pedido ----------
  const FIM = /(?: (?:por favor|pra mim|para mim|agora|de novo|please|ahora|otra vez))+$/;
  const AJUDA = /^(?:me )?(?:ajuda|ajude|comandos)$|^(?:o que|oq) (?:voce|vc|tu) (?:sabe|pode|consegue) fazer$|^(?:o que|oq) (?:eu )?posso (?:falar|dizer|pedir)$|^help(?: me)?$|^what can (?:you do|i say)$|^ayuda(?:me)?$|^que (?:sabes|puedes) hacer$/;
  const PINTAR = /^(?:(?:eu )?(?:quero|queria|vamos|i want to|let s|quiero) )?(?:pintar|desenhar|paint|draw|dibujar)$/;
  const DESENHO = /^(?:i want to )?watch cartoons$|^(?:quiero )?ver (?:los )?dibujos$/; // em português o servidor já entende
  const VERBO = /^(?:(?:eu )?(?:quero|queria|vamos a|vamos|posso|pode|deixa eu|i want to|i wanna|let s|can i|quiero|puedo) )?(?:abrir|abre|abra|jogar|joga|brincar(?: de| com)?|iniciar|comecar|ver|open|play|start|see|jugar(?: al| a| con)?|juega(?: al| a)?)(?: |$)/;
  const JOGO = /^(?:o |um |the |el |un )?(?:jogo|game|juego)(?: (?:de|da|do|das|dos|of|del))?(?: |$)/;
  const ARTIGO = /^(?:o|a|os|as|um|uma|meu|minha|meus|minhas|no|na|the|my|el|la|los|las|un|una|mi|mis) /;
  const SUFIXO = / game$/;

  // "como está o tempo?" no celular abre a tela do tempo. Vale a frase inteira, para não pegar
  // "o tempo de desenho" nem "vai chover amanhã" (a previsão quem responde é o servidor).
  const TEMPO = new RegExp('^(?:' + [
    'como (?:esta|ta|vai estar|vai ficar) o (?:tempo|clima)',
    '(?:(?:qual(?: e| esta)?|como (?:esta|ta)) )?(?:a )?(?:temperatura|previsao(?: do (?:tempo|clima))?)',
    '(?:(?:eu )?(?:quero|queria) )?(?:ver|mostra|mostrar|me mostra) (?:a )?(?:previsao(?: do tempo)?|temperatura)',
    'quantos graus(?: (?:esta|ta|faz|esta fazendo|ta fazendo))?',
    '(?:sera que )?(?:vai|esta|ta) (?:chover|chovendo)',
    '(?:sera que )?(?:vai (?:fazer|estar|ficar)|esta fazendo|ta fazendo|faz|esta|ta) (?:frio|calor|sol)',
    '(?:o )?clima', '(?:o )?tempo (?:hoje|la fora)',
    '(?:what s|what is|how s|how is) the (?:weather|temperature)(?: like)?', '(?:the )?weather',
    '(?:is it|will it)(?: going to| gonna)? (?:rain|raining)', 'is it (?:cold|hot|sunny)',
    'que (?:tiempo (?:hace|va a hacer)|temperatura (?:hace|hay))', 'como esta el (?:tiempo|clima)',
    'cuantos grados (?:hace|hay)', 'va a llover', 'esta lloviendo', 'hace (?:frio|calor|sol)'
  ].join('|') + ')(?: (?:de hoje|para hoje|pra hoje|hoje|la fora|ai fora|na rua|today|outside|hoy|afuera))*$');

  // "o jogo das formas" -> "das formas", "formas"...: cada jeito é comparado com os nomes
  function variacoes(resto) {
    const v = new Set([resto]);
    for (const x of v) for (const r of [JOGO, ARTIGO, SUFIXO]) { const y = x.replace(r, '').trim(); if (y) v.add(y); }
    return [...v].map(chave);
  }

  const LUGARES = {
    loja: ['Loja', () => abrirLojaTesouro()],
    missoes: ['Missões', () => abrirModalMissoesHeroi()],
    meus_apps: ['Meus Apps', () => abrirMeusApps()],
    jogos: ['Jogos', () => openGamesMenuModal(1)]
  };
  const itens = () => (window.NOBI_CATEGORIAS || []).flatMap(c => c.itens).filter(i => !i.fixo);

  function alvos() {
    // na versão de aparelho grande só abre o que existe no catálogo dele
    const doPC = (typeof JOGOS_KATALOGO !== 'undefined') ? JOGOS_KATALOGO.map(j => j.id) : [];
    const lista = itens().filter(i => noCelular() || doPC.includes(i.id)).map(i => ({ id: i.id, nome: i.nome, apelidos: i.apelidos }));
    // Em português "abrir a loja", "abrir missões"... o HUD já entende; em inglês e espanhol, é aqui
    if (idioma() !== 'pt') Object.keys(LUGARES).forEach(id => lista.push({ id, nome: LUGARES[id][0] }));
    return lista.map(a => ({ id: a.id, nome: a.nome,
      chaves: [a.nome, texto(a.nome), ...(a.apelidos || []), ...(a.apelidos || []).map(texto)].map(chave) }));
  }

  const abrirAlvo = a => (a ? { tipo: 'abrir', id: a.id, nome: a.nome } : null);

  /** O que a frase pede: {tipo:'abrir', id, nome} | {tipo:'ajuda'} | {tipo:'tempo'} | {tipo:'desenho'} | null (segue o caminho de sempre) */
  function entender(frase) {
    const f = norm(frase).replace(FIM, '');
    if (!f) return null;
    if (AJUDA.test(f)) return { tipo: 'ajuda' };
    if (TEMPO.test(f) && noCelular()) return { tipo: 'tempo' }; // no aparelho grande segue o caminho de sempre
    if (DESENHO.test(f)) return { tipo: 'desenho' };
    if (PINTAR.test(f)) return abrirAlvo(alvos().find(a => a.id === 'pintura'));
    const resto = VERBO.test(f) ? f.replace(VERBO, '') : (JOGO.test(f) ? f : '');
    if (!resto) return null;
    const ditos = variacoes(resto);
    return abrirAlvo(alvos().find(a => a.chaves.some(c => ditos.includes(c))));
  }

  // ---------- Fazer ----------
  /** Abre o jogo ou o lugar pedido. Devolve a fala de recusa, quando houver (no celular, o app da criança avisa sozinho). */
  function abrir(id) {
    if (LUGARES[id]) { LUGARES[id][1](); return ''; }
    if (!noCelular() && typeof _jogoGuardadoDesktop === 'function' && _jogoGuardadoDesktop(id)) return 'Esse jogo está guardado agora. Vamos brincar de outro?';
    window.acionarJogoMenu(id);
    return '';
  }

  /** "Nobi, ajuda": no celular abre a tela com os pedidos; nos outros, Nobi diz a lista */
  function abrirAjuda() {
    if (window.KidAppShell && window.KidAppShell.abrirAjuda) {
      window.KidAppShell.abrirAjuda();
      return 'Olha o que você pode me pedir! Toque num desenho para ouvir.';
    }
    return 'Você pode me pedir para abrir um jogo, a loja ou as missões, perguntar as horas, mudar o brilho ou dizer boa noite!';
  }

  // ---------- Para as telas de ajuda ----------
  const doIdioma = () => window.NOBI_COMANDOS.filter(c => !c.so || c.so.includes(idioma()));
  const frase = (s, jogo) => texto(s, jogo ? { jogo: texto(jogo) } : undefined);

  // Um jogo que a criança vê agora, para o exemplo "abrir ___"
  function jogoDeExemplo(config) {
    const serve = i => i && (window.nobiAparece ? window.nobiAparece(i, config) : true);
    const todos = itens();
    const item = ['kid_pescaria', 'kid_baloes', 'leitner', 'kid_formas', 'kid_contar', 'historias']
      .map(id => todos.find(i => i.id === id)).find(serve) || todos.find(serve);
    return item ? item.nome : 'Pescaria';
  }

  window.NobiVoz = { entender, abrir, abrirAjuda, doIdioma, frase, texto, idioma, jogoDeExemplo, chave };
})();

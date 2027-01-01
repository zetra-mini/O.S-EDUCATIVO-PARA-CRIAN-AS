/**
 * PAINEL DOS PAIS COM CARA DE APLICATIVO (celular)
 * ----------------------------------------------------------------------------
 * O que faz, só quando a tela é de celular (classe "pp-app" no <html>):
 *   - barra de cima com o nome da tela, seta de voltar, "?" e sino;
 *   - "Mais" vira uma página com a lista do resto do painel;
 *   - os cartões grandes viram linhas de uma lista e abrem em TELA INTEIRA;
 *   - o botão Voltar do celular fecha a tela aberta em vez de sair do painel.
 *
 * Como mexer: o que vira linha, em que grupo e com que cor está em PLANO.
 *   listas   grupos de linhas; cada linha abre um cartão em tela inteira
 *   editores cartões que só abrem por um botão (missão nova, regras de um app)
 *   novo     botão redondo de criar
 *   fim      cartões que ficam abertos, mas depois das listas
 * Cartão que não aparece em PLANO fica aberto direto na aba, antes das listas.
 * Títulos e ajuda de cada cartão continuam em PainelPaisGuia (painel_pais.html).
 * O visual está em painel_app.css. No computador este arquivo não muda nada.
 */
(function () {
  'use strict';

  const H = document.documentElement;
  // Qual tela é "de celular": a mesma conta que o topo do painel_pais.html faz antes de desenhar
  const CONSULTA = window.matchMedia(window.PAINEL_TELA_DE_APP);
  const GUIA = window.PainelPaisGuia || { ABAS: {}, CARTOES: {} };

  // Abas da barra de baixo. As outras moram em "Mais".
  const NA_BARRA = ['status', 'missoes', 'tesouros', 'midia'];

  // Em cada aba: grupos de linhas que abrem em tela inteira, e o botão de criar.
  const PLANO = {
    status: {
      listas: [
        { titulo: 'Falar com a criança', telas: [
          { t: 'recados', ico: '💌', cor: 'rosa', texto: 'Escreva, grave a voz ou um vídeo' },
          { t: 'chamar', ico: '⏰', cor: 'ouro', texto: 'Escovar os dentes, almoçar, dormir...' },
          { t: 'familia', ico: '👪', cor: 'roxo', texto: 'Recados e chamadas dos parentes' }
        ] },
        { titulo: 'Acompanhar', telas: [
          { t: 'linha', ico: '🕒', cor: 'azul', texto: 'O que já aconteceu hoje' },
          { t: 'habitos', ico: '📈', cor: 'verde', texto: 'Missões, livros e fala de hoje' }
        ] }
      ]
    },
    missoes: { editores: ['nova_missao'], novo: { texto: 'Nova missão', tela: 'nova_missao' } },
    tesouros: { editores: ['novo_produto'], novo: { texto: 'Novo produto', acao: 'novoProdutoLoja' } },
    midia: {
      listas: [
        { titulo: 'Regras', telas: [
          { t: 'desenhos', ico: '🎬', cor: 'azul', texto: 'Horário e minutos por dia' },
          { t: 'apps', ico: '📱', cor: 'verde', texto: 'Quais a criança pode usar' },
          { t: 'brilho_celular', ico: '🔆', cor: 'ouro', texto: 'De 5% a 100%, no celular inteiro' },
          { t: 'jogos', ico: '🎮', cor: 'roxo', texto: 'Quais aparecem para a criança' }
        ] },
        { titulo: 'Proteção do celular', telas: [
          { t: 'trava', ico: '🔐', cor: 'vermelho', texto: 'Só abrem com o PIN de vocês' },
          { t: 'anuncios', ico: '🛡️', cor: 'roxo', texto: 'No celular inteiro, inclusive nos jogos' }
        ] }
      ],
      editores: ['app_editor']
    },
    livros: {
      listas: [{ telas: [{ t: 'estante', ico: '📖', cor: 'azul', texto: 'Tudo o que ela tem para ler' }] }],
      editores: ['nova_hist'],
      novo: { texto: 'Nova história', tela: 'nova_hist' }
    },
    perfil: {
      listas: [
        { titulo: 'Criança', telas: [
          { t: 'perfil', ico: '🧒', cor: 'azul', texto: 'Como Nobi chama a criança' },
          { t: 'cidade', ico: '📍', cor: 'verde', texto: 'Para a previsão do tempo' }
        ] },
        { titulo: 'Nobi', telas: [
          { t: 'aparencia', ico: '🐾', cor: 'rosa', texto: 'Robô, gatinho, dinossauro ou unicórnio' },
          { t: 'voz', ico: '🔊', cor: 'roxo', texto: 'Escolha quem fala' }
        ] }
      ]
    },
    ia: {
      listas: [{ telas: [{ t: 'ia_denuncia', ico: '🚩', cor: 'vermelho', texto: 'Veja e denuncie uma resposta ruim' }] }],
      editores: ['ia_opcao']
    },
    remoto: {
      listas: [
        { titulo: 'Usar o Painel no seu celular', telas: [
          { t: 'app_pais', ico: '📲', cor: 'azul', texto: 'Código QR e como instalar' },
          { t: 'wifi_casa', ico: '🏠', cor: 'verde', texto: 'No mesmo Wi-Fi de casa' },
          { t: 'tunel', ico: '🌍', cor: 'ouro', texto: 'Link grátis para qualquer lugar' },
          { t: 'dominio', ico: '🌐', cor: 'roxo', texto: 'Se vocês já têm um endereço' }
        ] },
        { titulo: 'Segurança', telas: [
          { t: 'senha_rede', ico: '🔐', cor: 'vermelho', texto: 'Para entrar de outro aparelho' }
        ] }
      ]
    },
    hardware: {
      listas: [
        { titulo: 'Proteção e dados', telas: [
          { t: 'pin', ico: '🔑', cor: 'ouro', texto: 'Abre o Painel e as Configurações' },
          { t: 'backup', ico: '💾', cor: 'azul', texto: 'Guardar ou trazer de volta' },
          { t: 'privacidade', ico: '🔒', cor: 'roxo', texto: 'Política e apagar tudo' },
          { t: 'whatsapp', ico: '📱', cor: 'verde', texto: 'O resumo do dia no seu WhatsApp' },
          { t: 'codigo_aberto', ico: '🌍', cor: 'rosa', texto: 'Sem assinatura e sem anúncios' }
        ] },
        { titulo: 'Este aparelho', telas: [
          { t: 'wifi', ico: '📶', cor: 'azul', texto: 'Rede conectada' },
          { t: 'volume', ico: '🔊', cor: 'verde', texto: 'Som do aparelho' },
          { t: 'brilho', ico: '💡', cor: 'ouro', texto: 'Brilho da tela e luz noturna' },
          { t: 'energia', ico: '⚙️', cor: 'vermelho', texto: 'Reiniciar e desligar' }
        ] }
      ]
    },
    diag: {
      listas: [{ titulo: 'Consertar', telas: [
        { t: 'micro', ico: '🎙️', cor: 'roxo', texto: 'Ver se o Nobi consegue ouvir' },
        { t: 'logs', ico: '📋', cor: 'azul', texto: 'Erros e avisos do sistema' }
      ] }]
    }
  };

  const SVG = {
    seta: '<svg class="pp-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    mais: '<svg class="pp-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
  };

  let ligado = false;
  let estado = { pp: 1, aba: 'status', pag: '', tela: '', camada: '', n: 0 };
  let depoisDeVoltar = null;
  const rolagem = {};
  const resumos = {};
  const titulos = {}; // nome que a tela ganhou agora ("Editar produto")
  const linhas = {};

  const el = id => document.getElementById(id);
  const cartao = chave => document.querySelector('.card[data-ajuda="' + chave + '"]');
  const semEmoji = t => String(t || '').replace(/^[^A-Za-zÀ-ÿ0-9+]+/, '').trim();
  const nomeDaPagina = e => (e.pag || e.aba) + '/' + e.tela;

  // --------------------------------------------------------------- desenho
  function pintar(novo, voltando) {
    const antes = estado;
    const mudouPagina = nomeDaPagina(antes) !== nomeDaPagina(novo);
    if (mudouPagina) rolagem[nomeDaPagina(antes)] = window.scrollY;
    estado = novo;
    if (!ligado) return;

    const pane = el('pane-' + novo.aba);
    if (pane && !pane.classList.contains('active')) window.ativarAbaPainel(novo.aba);

    const aberto = novo.tela ? cartao(novo.tela) : null;
    document.querySelectorAll('.card.pp-aberta').forEach(c => { if (c !== aberto) c.classList.remove('pp-aberta', 'pp-anima'); });
    H.classList.toggle('pp-em-tela', !!aberto);
    H.classList.toggle('pp-em-mais', novo.pag === 'mais');
    H.classList.toggle('pp-em-alertas', novo.pag === 'alertas');
    H.classList.toggle('pp-fora-do-inicio', novo.aba !== 'status');
    if (aberto) {
      aberto.classList.remove('pp-fechado');
      aberto.classList.add('pp-aberta');
      aberto.classList.toggle('pp-anima', mudouPagina && !voltando);
      if (mudouPagina && !voltando) aoAbrirTela(novo.tela);
    } else if (mudouPagina && !voltando) {
      const alvo = novo.pag === 'mais' ? document.querySelector('.mobile-drawer') : pane;
      if (alvo) { alvo.classList.remove('pp-anima'); void alvo.offsetWidth; alvo.classList.add('pp-anima'); }
    }
    pintarBarras(novo, aberto);
    if (mudouPagina) {
      const onde = voltando ? (rolagem[nomeDaPagina(novo)] || 0) : 0;
      zerarBarra(onde); // página nova: a barra de baixo volta ao tamanho normal
      window.scrollTo(0, onde);
    }
    aoRolar();
  }

  function pintarBarras(e, aberto) {
    const aba = GUIA.ABAS[e.aba] || {};
    const dentroDeMais = NA_BARRA.indexOf(e.aba) < 0;
    let titulo = e.aba === 'status' ? 'Painel dos Pais' : (aba.nome || '');
    let sub = '';
    if (aberto) titulo = semEmoji(titulos[e.tela] || (GUIA.CARTOES[e.tela] || {}).t);
    else if (e.pag === 'mais') titulo = 'Mais';
    else if (e.pag === 'alertas') titulo = 'Alertas';
    else if (e.aba === 'status') sub = nomeDoFilho();
    el('pp-titulo').textContent = titulo;
    el('mobile-active-tab-lbl').textContent = sub;
    el('pp-voltar').hidden = !(aberto || e.pag === 'alertas' || (dentroDeMais && !e.pag));
    el('pp-topo-ajuda').hidden = !!e.pag;
    const naBarra = e.pag === 'mais' || dentroDeMais ? 'mais' : e.aba;
    document.querySelectorAll('.mobile-nav-btn').forEach(b =>
      b.classList.toggle('active', b.id === 'mobile-nav-mais' ? naBarra === 'mais' : b.dataset.tab === naBarra));
    const novo = (PLANO[e.aba] || {}).novo;
    H.classList.toggle('pp-tem-novo', !!novo && !aberto && !e.pag);
    document.querySelectorAll('.pp-novo').forEach(b => { b.style.display = (!aberto && !e.pag && b.dataset.aba === e.aba) ? '' : 'none'; });
  }

  function nomeDoFilho() {
    return (window.nomeDaCrianca ? window.nomeDaCrianca() : '') || '';
  }

  // Encolhe e volta em alturas diferentes: perto do topo a barra não fica indo e voltando
  function aoRolar() {
    H.classList.toggle('pp-rolou', ligado && window.scrollY > (H.classList.contains('pp-rolou') ? 4 : 24));
    barraDeBaixo(window.scrollY);
  }

  // Barra de baixo como no Instagram: encolhe quando a página desce e volta ao tamanho quando sobe.
  // Só decide depois de alguns pontos na mesma direção, para um dedo tremendo não ficar trocando.
  let rolagemAntes = 0, caminho = 0;
  function zerarBarra(onde) {
    rolagemAntes = onde || 0;
    caminho = 0;
    H.classList.remove('pp-barra-menor');
  }
  function barraDeBaixo(y) {
    const fim = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const pos = Math.min(Math.max(y, 0), fim); // o "quique" do iPhone nas pontas não conta
    const passo = pos - rolagemAntes;
    rolagemAntes = pos;
    if (pos < 24) { zerarBarra(pos); return; }
    if (!passo) return;
    caminho = (passo > 0) === (caminho > 0) ? caminho + passo : passo;
    if (ligado && caminho > 12) H.classList.add('pp-barra-menor');
    else if (caminho < -12) H.classList.remove('pp-barra-menor');
  }

  function aoAbrirTela(chave) {
    const f = (window.PainelAoAbrir || {})[chave];
    if (typeof f === 'function') { try { f(); } catch (e) {} }
  }

  // --------------------------------------------------------------- histórico (botão Voltar)
  function semAncora() { return location.pathname + location.search; }
  function limpo(mudancas) { return Object.assign({ pp: 1, aba: estado.aba, pag: '', tela: '', camada: '' }, mudancas); }

  function avancar(mudancas) {
    const novo = Object.assign(limpo(mudancas), { n: estado.n + 1 });
    history.pushState(novo, '', semAncora());
    pintar(novo, false);
  }
  function trocar(mudancas) {
    const novo = Object.assign(limpo(mudancas), { n: estado.n });
    history.replaceState(novo, '', semAncora());
    pintar(novo, false);
  }
  // Volta até a profundidade pedida e só então mostra a página nova: o Voltar do celular fica curto
  function irNaProfundidade(alvo, mudancas) {
    if (estado.n < alvo) { avancar(mudancas); return; }
    if (estado.n === alvo) { trocar(mudancas); return; }
    depoisDeVoltar = () => trocar(mudancas);
    history.go(alvo - estado.n);
  }

  function aoVoltar(ev) {
    if (!ligado) return;
    const st = ev.state && ev.state.pp ? ev.state : Object.assign(limpo({}), { n: estado.n });
    fecharCamadas();
    if (depoisDeVoltar) {
      const f = depoisDeVoltar; depoisDeVoltar = null;
      estado = Object.assign({}, estado, { n: st.n });
      f();
      return;
    }
    pintar(st, true);
  }

  // --------------------------------------------------------------- ações
  function irParaAba(aba) {
    if (!estado.pag && !estado.tela && estado.aba === aba) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (aba === 'status') { irNaProfundidade(0, { aba: 'status' }); return; }
    if (NA_BARRA.indexOf(aba) >= 0) { irNaProfundidade(1, { aba: aba }); return; }
    avancar({ aba: aba }); // veio da página "Mais": a seta volta para lá
  }
  function abrirMais() {
    if (estado.pag === 'mais') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    irNaProfundidade(1, { pag: 'mais' });
  }
  function abrirTela(chave) {
    if (estado.tela === chave) return;
    const c = cartao(chave);
    if (!c) return;
    const pane = c.closest('.tab-pane');
    const aba = pane ? pane.id.replace('pane-', '') : estado.aba;
    if (estado.tela) trocar({ aba: aba, tela: chave }); else avancar({ aba: aba, tela: chave });
  }
  function fecharTela(chave) {
    if (!estado.tela || (chave && estado.tela !== chave)) return;
    voltar();
  }
  function voltar() {
    if (estado.n > 0) { history.back(); return; }
    trocar(estado.tela || estado.pag ? {} : { aba: 'status' });
  }

  // Ajuda, guia do iPhone e perguntas: o Voltar do celular fecha a folha
  let camadaAberta = null; // { nome, fechar }
  function abrirCamada(nome, fechar) {
    camadaAberta = { nome: nome, fechar: fechar };
    if (!ligado) return;
    const novo = Object.assign({}, estado, { camada: nome, n: estado.n + 1 });
    history.pushState(novo, '', semAncora());
    estado = novo;
  }
  function fecharCamadas() {
    const c = camadaAberta; camadaAberta = null;
    if (c) { try { c.fechar(); } catch (e) {} }
  }
  // Fecha por um botão da própria folha: tira também a entrada do histórico. Promete avisar quando terminar.
  function encerrarCamada(nome) {
    if (!camadaAberta || camadaAberta.nome !== nome) return Promise.resolve();
    camadaAberta = null;
    if (!ligado || estado.camada !== nome) return Promise.resolve();
    return new Promise(pronto => {
      let feito = false;
      const fim = () => { if (!feito) { feito = true; pronto(); } };
      window.addEventListener('popstate', () => setTimeout(fim, 0), { once: true });
      setTimeout(fim, 700);
      history.back();
    });
  }

  // --------------------------------------------------------------- linhas das listas
  function criarLinha(info) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pp-linha';
    b.innerHTML = '<span class="pp-linha-ico"></span><span class="pp-linha-txt"><b></b><span></span></span><span class="pp-linha-seta">' + SVG.seta + '</span>';
    const ico = b.querySelector('.pp-linha-ico');
    ico.textContent = info.ico;
    if (info.cor) ico.classList.add(info.cor);
    b.querySelector('b').textContent = semEmoji((GUIA.CARTOES[info.t] || {}).t);
    b.dataset.texto = info.texto || '';
    b.querySelector('.pp-linha-txt span').textContent = resumos[info.t] || b.dataset.texto;
    b.addEventListener('click', () => abrirTela(info.t));
    linhas[info.t] = b;
    return b;
  }

  function montarListas() {
    Object.keys(PLANO).forEach(aba => {
      const pane = el('pane-' + aba);
      const plano = PLANO[aba];
      if (!pane) return;
      (plano.listas || []).forEach(grupo => {
        const lista = document.createElement('section');
        lista.className = 'pp-lista';
        if (grupo.titulo) {
          const t = document.createElement('div');
          t.className = 'pp-lista-tit';
          t.textContent = grupo.titulo;
          lista.appendChild(t);
        }
        const corpo = document.createElement('div');
        corpo.className = 'pp-lista-corpo';
        grupo.telas.forEach(info => {
          const c = cartao(info.t);
          if (!c) return;
          c.classList.add('pp-tela');
          const linha = criarLinha(info);
          ['pp-so-pc', 'pp-so-android'].forEach(k => { if (c.classList.contains(k)) linha.classList.add(k); });
          corpo.appendChild(linha);
        });
        lista.appendChild(corpo);
        // grupo só de computador (ou só de Android) some inteiro, com o título
        ['pp-so-pc', 'pp-so-android'].forEach(k => {
          if (corpo.children.length && Array.from(corpo.children).every(l => l.classList.contains(k))) lista.classList.add(k);
        });
        pane.appendChild(lista);
      });
      (plano.editores || []).forEach(chave => { const c = cartao(chave); if (c) c.classList.add('pp-tela'); });
      (plano.fim || []).forEach(chave => { const c = cartao(chave); if (c) pane.appendChild(c); });
      if (plano.novo) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pp-novo';
        b.dataset.aba = aba;
        b.innerHTML = SVG.mais + '<span></span>';
        b.querySelector('span').textContent = plano.novo.texto;
        b.addEventListener('click', () => { if (plano.novo.acao) window[plano.novo.acao](); else abrirTela(plano.novo.tela); });
        document.body.appendChild(b);
      }
    });
    // Cantos redondos dos grupos da página "Mais"
    document.querySelectorAll('.drawer-item').forEach(b => b.classList.toggle('pp-na-barra', NA_BARRA.indexOf(b.dataset.tab) >= 0));
    let grupo = [];
    const fechaGrupo = () => { if (grupo.length) { grupo[0].classList.add('pp-primeiro'); grupo[grupo.length - 1].classList.add('pp-ultimo'); } grupo = []; };
    const gaveta = document.querySelector('.mobile-drawer');
    if (gaveta) Array.from(gaveta.children).forEach(n => {
      if (n.classList.contains('drawer-grupo')) fechaGrupo();
      else if (n.classList.contains('drawer-item') && !n.classList.contains('pp-na-barra')) grupo.push(n);
    });
    fechaGrupo();
  }

  // Texto vivo embaixo do nome da linha ("Desligado", "3 apps liberados"...)
  function resumo(chave, texto) {
    resumos[chave] = texto;
    const l = linhas[chave];
    if (l) l.querySelector('.pp-linha-txt span').textContent = texto || l.dataset.texto || '';
  }
  // Bolinha com número na barra de baixo
  function conta(aba, quantos) {
    const b = document.querySelector('.mobile-nav-btn[data-tab="' + aba + '"] .pp-conta');
    if (b) b.textContent = quantos > 0 ? (quantos > 9 ? '9+' : String(quantos)) : '';
  }

  // --------------------------------------------------------------- liga / desliga conforme a tela
  function conferirTela() {
    const quer = CONSULTA.matches;
    H.classList.toggle('pp-app', quer);
    if (quer === ligado) return;
    ligado = quer;
    try { history.scrollRestoration = quer ? 'manual' : 'auto'; } catch (e) {}
    if (quer) {
      const guardado = history.state && history.state.pp ? history.state : null;
      const ativo = document.querySelector('.tab-pane.active');
      const aba = ativo ? ativo.id.replace('pane-', '') : 'status';
      const st = guardado || Object.assign(limpo({ aba: aba }), { n: 0 });
      st.camada = '';
      if (!el('pane-' + st.aba)) st.aba = 'status';
      history.replaceState(st, '', location.href);
      estado = Object.assign({}, st, { pag: '?', tela: '' }); // força a primeira pintura
      pintar(st, false);
    } else {
      ['pp-em-tela', 'pp-em-mais', 'pp-em-alertas', 'pp-tem-novo', 'pp-rolou', 'pp-barra-menor', 'pp-fora-do-inicio'].forEach(c => H.classList.remove(c));
      document.querySelectorAll('.card.pp-aberta').forEach(c => c.classList.remove('pp-aberta', 'pp-anima'));
      window.ativarAbaPainel(estado.aba);
    }
  }

  window.PainelApp = {
    ativo: () => ligado,
    irParaAba: irParaAba,
    trocarAba: aba => trocar({ aba: aba }),
    abrirMais: abrirMais,
    abrirAlertas: () => { if (estado.pag !== 'alertas') avancar({ pag: 'alertas' }); },
    abrirTela: abrirTela,
    fecharTela: fecharTela,
    voltar: voltar,
    ajudaDaqui: () => window.abrirAjudaPais(estado.tela || estado.aba),
    abrirCamada: abrirCamada,
    encerrarCamada: encerrarCamada,
    resumo: resumo,
    titulo: (chave, texto) => { titulos[chave] = texto; if (ligado) pintarBarras(estado, estado.tela ? cartao(estado.tela) : null); },
    conta: conta,
    atualizarTopo: () => { if (ligado) pintarBarras(estado, estado.tela ? cartao(estado.tela) : null); },
    estado: () => Object.assign({}, estado)
  };

  // --------------------------------------------------------------- gestos
  // Deslizar entre as abas, deslizar da borda para voltar e segurar a barra de baixo para os atalhos
  function instalarGestosBarra() {
    const ORDEM = NA_BARRA.concat('mais');
    // No Safari do iPhone quem volta pela borda é o próprio sistema: os dois juntos voltariam duas telas.
    // O app Nobi Pais do iPhone não tem esse gesto, então lá é este que vale.
    const ehIphone = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const noAppDoIphone = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.jarvisPais);
    const bordaDoSistema = ehIphone && !noAppDoIphone;

    // Só vale quando o dedo começa na própria página: nunca por cima de pergunta, menu ou tela do PIN,
    // nem em campo de escrever ou em lista que rola de lado
    function podeDeslizar(alvo) {
      if (estado.camada || !alvo || !alvo.closest) return false;
      if (!alvo.closest('.tab-pane, .mobile-drawer, #modal-central-alertas, header') || alvo.closest('input, textarea, select, audio, video')) return false;
      for (let n = alvo; n && n !== document.body; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return false;
      }
      return true;
    }
    // Passou da primeira ou da última aba: a página estica um pouco e volta, para mostrar que acabou
    function esticar(paraDireita) {
      const pagina = estado.pag === 'mais' ? document.querySelector('.mobile-drawer') : el('pane-' + estado.aba);
      if (!pagina) return;
      pagina.classList.remove('pp-anima', 'pp-estica-dir', 'pp-estica-esq');
      void pagina.offsetWidth;
      pagina.classList.add(paraDireita ? 'pp-estica-dir' : 'pp-estica-esq');
    }

    let inicio = null;
    document.addEventListener('touchstart', ev => {
      const t = ev.touches[0];
      inicio = ligado && ev.touches.length === 1 && podeDeslizar(ev.target) ? { x: t.clientX, y: t.clientY, quando: Date.now() } : null;
    }, { passive: true });
    document.addEventListener('touchcancel', () => { inicio = null; }, { passive: true }); // o sistema ficou com o gesto
    document.addEventListener('touchend', ev => {
      const de = inicio;
      inicio = null;
      if (!de || !ligado || ev.changedTouches.length !== 1 || Date.now() - de.quando > 550) return;
      const dx = ev.changedTouches[0].clientX - de.x;
      const dy = ev.changedTouches[0].clientY - de.y;
      if (Math.abs(dx) < 76 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      // Da borda esquerda: o mesmo que tocar na seta de voltar
      if (de.x < 36 && dx > 0 && !el('pp-voltar').hidden) {
        if (!bordaDoSistema) voltar();
        return;
      }
      if (estado.tela || estado.pag === 'alertas') return;
      const aqui = ORDEM.indexOf(estado.pag || estado.aba);
      if (aqui < 0) return;
      const destino = ORDEM[aqui + (dx < 0 ? 1 : -1)];
      if (!destino) esticar(dx > 0);
      else if (destino === 'mais') abrirMais();
      else irParaAba(destino);
    }, { passive: true });

    // Segurar qualquer item da barra de baixo: atalhos e busca no alcance do polegar
    function abrirAtalhosDaBarra() {
      const pausa = document.querySelector('#btn-pause-toggle span:last-child');
      window.menuPais({
        ico: '⚡',
        titulo: 'Atalhos',
        opcoes: [
          { ico: '🔍', texto: 'Buscar no painel', acao: () => window.abrirBuscaGlobalPais() },
          { ico: '🎁', texto: '+15 min de desenho', acao: () => window.giveBonus(15) },
          { ico: '⏯️', texto: pausa ? pausa.textContent : 'Pausar a tela', acao: () => window.togglePause() },
          { ico: '➕', texto: 'Nova missão', acao: () => abrirTela('nova_missao') }
        ]
      });
    }
    let relogio = null;
    let segurando = false;
    // A folha abre com o dedo ainda na tela: o toque de soltar não pode valer num botão dela
    window.addEventListener('click', ev => { if (segurando) { ev.preventDefault(); ev.stopPropagation(); } }, true);
    ['pointerup', 'pointercancel'].forEach(tipo => window.addEventListener(tipo, () => {
      clearTimeout(relogio);
      if (segurando) setTimeout(() => { segurando = false; }, 350);
    }, { passive: true }));
    document.querySelectorAll('.mobile-bottom-nav .mobile-nav-btn').forEach(btn => {
      btn.addEventListener('pointerdown', () => {
        clearTimeout(relogio);
        if (ligado) relogio = setTimeout(() => { segurando = true; abrirAtalhosDaBarra(); }, 450);
      }, { passive: true });
      btn.addEventListener('pointerleave', () => clearTimeout(relogio), { passive: true });
      btn.addEventListener('contextmenu', ev => ev.preventDefault());
    });
  }

  montarListas();
  instalarGestosBarra();
  window.addEventListener('popstate', aoVoltar);
  window.addEventListener('scroll', aoRolar, { passive: true });
  if (CONSULTA.addEventListener) CONSULTA.addEventListener('change', conferirTela); else CONSULTA.addListener(conferirTela);
  conferirTela();
})();

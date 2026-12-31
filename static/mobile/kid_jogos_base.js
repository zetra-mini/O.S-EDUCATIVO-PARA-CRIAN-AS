/*
 * Base dos jogos por idade (docs/JOGOS_POR_IDADE.md): idade, idioma e um motor de rodadas para os jogos que não
 * são "pergunta → figura". Mesmas regras de kid_games.js: errar não tira nada, tudo pode ser ouvido, comemoração
 * no fim e a fase fica guardada no aparelho.
 */
(function () {
  'use strict';
  if (!window.KidGames || !window.KidGames.motor) return;
  const K = window.KidGames;
  const M = K.motor;
  const { chamar, tom, confete, escolher } = M;

  const config = () => { try { return (typeof appState !== 'undefined' && appState.config) || {}; } catch (e) { return {}; } };
  const idade = () => Number(config().child_age) || 0;
  // '3-5', '6-8' ou '9-12'; com a idade não informada, "padrao" (o jogo diz qual)
  const faixa = padrao => (window.nobiFaixa ? window.nobiFaixa(idade()) : '') || padrao || '3-5';
  const idioma = () => (window.LumiIdioma ? window.LumiIdioma.atual() : 'pt');
  // Conteúdo escrito para cada língua (rimas, sílabas, textos): { pt, en, es }
  const noIdioma = banco => banco[idioma()] || banco.pt;
  const T = (texto, vars) => {
    if (window.LumiIdioma) return window.LumiIdioma.t(texto, vars);
    return vars ? Object.keys(vars).reduce((s, k) => s.split('{' + k + '}').join(vars[k]), texto) : texto;
  };
  const falar = t => chamar('speak', t);
  const falarPronto = t => chamar('speak', t, { jaTraduzido: true }); // já está no idioma: não traduz de novo
  const num = n => (idioma() === 'en' ? String(n) : String(n).replace('.', ','));
  const moeda = () => (idioma() === 'pt' ? 'R$' : '$');
  const entre = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Resposta escrita (para quem já lê); o texto já vem no idioma quando "pronto"
  const opTexto = (id, texto, extra, pronto) => ({
    id, nome: String(texto), classe: 'kj-texto' + (extra ? ' ' + extra : ''),
    html: `<span${pronto ? ' data-no-i18n' : ''}>${esc(texto)}</span>`
  });

  const ELOGIOS = ['Muito bem!', 'Isso aí!', 'Você conseguiu!', 'Acertou!'];
  const TENTE = ['Quase! Tente outra vez!', 'Ops! Tenta de novo!'];

  /**
   * Jogo por rodadas: def.montar(j) desenha a rodada em j.palco e chama j.acertou() / j.errou().
   * def: { titulo, nomeJogo, rodadas, fases, idFase, faseInicial, montar }  (titulo e fases podem ser funções)
   */
  function rodadas(def) {
    const valor = v => (typeof v === 'function' ? v() : v);
    return () => M.abrirTela(valor(def.titulo), (root, ctx) => {
      root.classList.add('kj-root');
      const TOTAL = def.rodadas || 5;
      const FASES = valor(def.fases) || 1;
      const chave = valor(def.idFase) || def.nomeJogo;
      let nivel = Math.max(0, Math.min(FASES - 1, M.faseDe(chave, valor(def.faseInicial) || 0)));
      let feitas = 0, travado = false, repetir = null;

      function montar() {
        travado = false;
        repetir = null;
        root.innerHTML = `
          <div class="kg-top">
            ${FASES > 1 ? `<div class="kg-fase" aria-label="Fase ${nivel + 1}"><span>🏅</span><b>${nivel + 1}</b></div>` : ''}
            <div class="kg-stars">${Array.from({ length: TOTAL }, (_, i) => `<span class="kg-star${i < feitas ? ' on' : ''}">★</span>`).join('')}</div>
            <button type="button" class="kg-repeat" aria-label="Ouvir de novo">🔊</button>
          </div>
          <div class="kj-palco"></div>`;
        root.querySelector('.kg-repeat').addEventListener('click', () => { tom(660, 60); if (repetir) repetir(); });
        def.montar(j(root.querySelector('.kj-palco')));
      }

      function j(palco) {
        const api = {
          palco, ctx, nivel, rodada: feitas,
          // o que o 🔊 repete; já fala na hora
          dizer(texto, pronto) {
            repetir = () => (pronto ? falarPronto(texto) : falar(texto));
            repetir();
          },
          // troca o que o 🔊 repete sem falar agora
          guardarFala(fn) { repetir = fn; },
          travado: () => travado,
          travar(v) { travado = v !== false; },
          acertou(elogio, o) {
            if (travado && !(o && o.forcar)) return;
            travado = true;
            feitas++;
            root.querySelectorAll('.kg-star').forEach((s, i) => s.classList.toggle('on', i < feitas));
            tom(523, 90); ctx.depois(90, () => tom(659, 90)); ctx.depois(180, () => tom(784, 160));
            confete();
            if (o && o.pronto) falarPronto(elogio); else falar(elogio || escolher(ELOGIOS));
            ctx.depois((o && o.espera) || 1900, () => (feitas >= TOTAL ? fim() : montar()));
          },
          errou(el, dica, pronto) {
            tom(220, 160);
            if (el) {
              el.classList.remove('kj-nao'); void el.offsetWidth; el.classList.add('kj-nao');
              ctx.depois(500, () => el.classList.remove('kj-nao'));
            }
            if (dica) (pronto ? falarPronto : falar)(dica);
            else falar(escolher(TENTE));
          }
        };
        return api;
      }

      function recomecar() { feitas = 0; montar(); }

      function fim() {
        if (FASES < 2) { ctx.fim(root, { nomeJogo: def.nomeJogo, estrelas: TOTAL, deNovo: () => { root.classList.add('kj-root'); recomecar(); } }); return; }
        const nome = M.nomeCrianca();
        const subiu = nivel < FASES - 1;
        const feita = nivel + 1;
        if (subiu) { nivel++; M.salvarFase(chave, nivel); }
        K.u.mostrarFim(root, {
          jogo: def.nomeJogo, estrelas: TOTAL,
          trofeu: subiu ? '🏅' : '🏆',
          titulo: subiu ? `Fase ${feita} completa!` : `Todas as fases, ${nome}!`,
          fala: subiu ? `Parabéns, ${nome}! Você passou para a fase ${nivel + 1}! Vai ficar um pouquinho mais difícil. Vamos?`
                      : `Uau, ${nome}! Você terminou todas as fases! Você é uma estrela!`,
          iconeRepetir: subiu ? '🚀' : '🔁',
          textoRepetir: subiu ? `Fase ${nivel + 1}` : 'De novo',
          aoRepetir: () => recomecar()
        });
      }

      if (def.aoAbrir) def.aoAbrir({ root, ctx, nivel });
      montar();
    });
  }

  // ---------- peças de tela que vários jogos usam (o texto já vem no idioma da criança) ----------
  const unicos = (certo, ideias, quantas = 3) => [...new Set(ideias.map(String))].filter(x => x !== String(certo)).slice(0, quantas);
  const enunciado = (texto, figura) => `<div class="kj-enunciado" data-no-i18n>${figura || ''}<p>${texto}</p></div>`;
  /**
   * Respostas em botões (2 colunas). opcoes: texto ou {v, html, rotulo, classe}. "elogio" pode ser texto ou função.
   * A certa fica em data-alvo no palco. "espera": quanto ficar na tela depois do acerto (para ouvir uma explicação).
   */
  function respostas(j, opcoes, certa, elogio, dica, espera) {
    const g = document.createElement('div');
    g.className = 'kj-grade2';
    const todas = opcoes.map(o => (typeof o === 'object' ? o : { v: o }));
    const longo = todas.some(o => !o.html && String(o.v).length > 8) ? ' kj-longo' : ''; // todas do mesmo tamanho
    g.innerHTML = todas.map(o =>
      `<button type="button" class="kj-btn kj-resp${o.classe ? ' ' + o.classe : ''}${longo}" data-v="${esc(o.v)}" data-no-i18n${o.rotulo ? ` aria-label="${esc(o.rotulo)}"` : ''}>${o.html || esc(o.v)}</button>`).join('');
    j.palco.appendChild(g);
    j.palco.dataset.alvo = certa;
    g.querySelectorAll('.kj-resp').forEach(b => b.addEventListener('click', () => {
      if (j.travado()) return;
      if (b.dataset.v === String(certa)) {
        b.classList.add('certo'); g.classList.add('kj-mostrar');
        j.acertou(typeof elogio === 'function' ? elogio() : elogio, { pronto: true, espera });
      } else j.errou(b, dica, true);
    }));
    return g;
  }
  /** Toque na ordem certa (menor "v" primeiro). itens: [{v, figura, texto, depois (aparece quando acerta)}] */
  function emOrdem(j, itens, elogio, dica) {
    const certos = itens.slice().sort((a, b) => a.v - b.v);
    let feitos = 0;
    const lista = document.createElement('div');
    lista.className = 'kj-ordem';
    lista.innerHTML = M.embaralhar(itens).map(x => `<button type="button" class="kj-btn kj-cartao" data-v="${x.v}" data-no-i18n>
      <span class="kj-cartao-fig">${x.figura}</span><span class="kj-cartao-txt">${esc(x.texto)}<small></small></span><b></b></button>`).join('');
    j.palco.appendChild(lista);
    lista.querySelectorAll('.kj-cartao').forEach(b => b.addEventListener('click', () => {
      if (j.travado() || b.disabled) return;
      const certo = certos[feitos];
      if (Number(b.dataset.v) !== certo.v) { j.errou(b, dica, true); return; }
      feitos++;
      b.querySelector('b').textContent = feitos;
      if (certo.depois) b.querySelector('small').textContent = certo.depois;
      b.disabled = true;
      b.classList.add('certo');
      tom(440 + feitos * 80, 90);
      if (feitos === certos.length) j.acertou(elogio, { pronto: true });
    }));
    return lista;
  }

  // 9 a 12: os jogos de sempre abrem a versão difícil deles (kid_jogos_maiores.js)
  const maior = id => faixa() === '9-12' && K.existe(id) && K.abrir(id);

  window.KidIdade = { idade, faixa, idioma, noIdioma, T, falar, falarPronto, num, moeda, entre, esc, opTexto, rodadas,
    unicos, enunciado, respostas, emOrdem, maior };
})();

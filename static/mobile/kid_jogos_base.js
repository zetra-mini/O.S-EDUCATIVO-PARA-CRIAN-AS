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

  window.KidIdade = { idade, faixa, idioma, noIdioma, T, falar, falarPronto, num, moeda, entre, esc, opTexto, rodadas };
})();

/*
 * Nobi Kids — Meus Apps (Apps instalados no celular com temporizador)
 * ------------------------------------------------------------------------
 * Mostra para a criança de 4 anos apenas os aplicativos liberados pelos pais,
 * com o ícone real do app e quantos minutinhos restam hoje.
 * No Android APK, o tempo é controlado pelo serviço nativo em primeiro plano
 * (CinemaService em modo "app"), que avisa faltando 2 minutos e traz Nobi
 * de volta para a frente quando o tempo termina.
 */
(function () {
  'use strict';
  const K = window.KidGames;
  if (!K || !K.motor) return;
  const { abrirTela, falar, tom, confete, chamar } = K.motor;

  const POR_PAGINA = 6;
  let estadoAtual = {
    root: null,
    ctx: null,
    apps: [],
    pagina: 0,
    jogando: null,
    recarregar: null
  };

  const esc = (t) => String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const iconeSeguro = (u) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || ''));

  function nomeCrianca() {
    // fonte única: nomeDaCrianca() do HUD
    if (typeof window.nomeDaCrianca === 'function') return window.nomeDaCrianca();
    try {
      const st = typeof appState !== 'undefined' ? appState : window.appState;
      const n = st && st.config && st.config.child_name;
      if (n && !/super her|pequeno inventor|^\s*campe[ãa]o\s*$|^\s*superestrela\s*$/i.test(n)) return n;
    } catch (e) {}
    return 'Estrela';
  }

  function textoMinutos(seg) {
    const m = Math.ceil(Math.max(0, Number(seg) || 0) / 60);
    if (m <= 0) return 'Acabou';
    return m === 1 ? '1 min' : `${m} min`;
  }

  function textoMinutosFala(seg) {
    const m = Math.ceil(Math.max(0, Number(seg) || 0) / 60);
    return m <= 1 ? '1 minutinho' : `${m} minutinhos`;
  }

  function androidDisponivel() {
    return !!(window.AndroidOS && typeof window.AndroidOS.iniciarAppControlado === 'function');
  }

  function sincronizarLockTask(pacotes) {
    try {
      if (window.AndroidOS && typeof window.AndroidOS.atualizarAppsLockTask === 'function' && Array.isArray(pacotes)) {
        window.AndroidOS.atualizarAppsLockTask(JSON.stringify(pacotes));
      }
    } catch (e) {}
  }

  function seloApp(app) {
    if (!app.allowed) {
      if (app.reason === 'need_book') return { cls: 'bloqueio', txt: '📚 Livro' };
      if (app.reason === 'outside_schedule') return { cls: 'bloqueio', txt: '🕓 Horário' };
      if (app.reason === 'blocked') return { cls: 'fim', txt: '🔒 Pausado' };
      return { cls: 'fim', txt: '⏰ Acabou' };
    }
    if (app.sempre_liberado) return { cls: '', txt: '♾️ Sempre livre' };
    const rem = Math.max(0, Number(app.remaining_sec) || 0);
    if (rem <= 180) return { cls: 'fim', txt: `⏰ ${textoMinutos(rem)}` };
    if (rem <= 360) return { cls: 'aviso', txt: `⏰ ${textoMinutos(rem)}` };
    return { cls: '', txt: `⏰ ${textoMinutos(rem)}` };
  }

  function renderIconeHtml(app, grande) {
    if (iconeSeguro(app.icone)) {
      return grande
        ? `<div class="ka-estado-ico"><img src="${app.icone}" alt="" /></div>`
        : `<div class="ka-ico-wrap"><img class="ka-ico" src="${app.icone}" alt="" /></div>`;
    }
    return grande
      ? `<div class="ka-estado-emoji">📱</div>`
      : `<div class="ka-ico-wrap"><span class="ka-ico-emoji">📱</span></div>`;
  }

  function renderVazio(root, falaTexto) {
    root.innerHTML = `
      <div class="ka-estado" data-sem-apps>
        <div class="ka-estado-emoji">📱</div>
        <div class="ka-estado-titulo">Ainda não tem apps aqui</div>
        <div class="ka-estado-sub">Peça ao papai ou à mamãe para liberar seus jogos no Painel dos Pais!</div>
        <div class="ka-acoes">
          <button type="button" class="kg-big kg-again" data-ir="livro"><span>📖</span><span>Historinha</span></button>
          <button type="button" class="kg-big kg-exit" data-ir="pintar"><span>🎨</span><span>Pintar</span></button>
        </div>
      </div>`;
    root.querySelector('[data-ir="livro"]').onclick = () => chamar('openBooksLibrary');
    root.querySelector('[data-ir="pintar"]').onclick = () => chamar('acionarJogoMenu', 'pintura');
    if (falaTexto) falar(falaTexto);
  }

  function renderBloqueado(root, app, veioDoFim) {
    const nome = nomeCrianca();
    const appNome = esc(app.nome || 'este app');
    let info;
    if (app.reason === 'need_book') {
      info = {
        emoji: '📚',
        titulo: 'Primeiro, uma historinha!',
        sub: `Depois você pode abrir ${app.nome}.`,
        fala: `${nome}, primeiro vamos ler uma historinha! Depois o ${app.nome} fica liberado!`
      };
    } else if (app.reason === 'outside_schedule') {
      info = {
        emoji: '🕓',
        titulo: 'Ainda não é a hora',
        sub: app.schedule ? `Horário combinado: ${app.schedule}` : 'Vamos brincar de outra coisa agora!',
        fala: `Ainda não é hora do ${app.nome}, ${nome}. Vamos brincar de outra coisa?`
      };
    } else if (app.reason === 'blocked') {
      info = {
        emoji: '🔒',
        titulo: 'App pausado pelos pais',
        sub: 'Vamos escolher outra brincadeira divertida!',
        fala: `Os pais pausaram o ${app.nome} hoje, ${nome}. Vamos escolher outro jogo bem legal!`
      };
    } else {
      info = {
        emoji: veioDoFim ? '🌟' : '⏰',
        titulo: `O tempo no ${app.nome} acabou!`,
        sub: veioDoFim ? 'Parabéns por respeitar o combinado! Amanhã tem mais!' : 'Amanhã tem mais!',
        fala: veioDoFim
          ? `O tempo no ${app.nome} acabou, ${nome}! Parabéns por respeitar o combinado! Vamos ouvir uma historinha ou pintar?`
          : `O tempo de hoje no ${app.nome} já acabou, ${nome}. Amanhã tem mais!`
      };
    }
    root.innerHTML = `
      <div class="ka-estado">
        <div class="ka-estado-emoji">${info.emoji}</div>
        <div class="ka-estado-titulo">${esc(info.titulo)}</div>
        <div class="ka-estado-sub">${esc(info.sub)}</div>
        <div class="ka-acoes">
          <button type="button" class="kg-big kg-again" data-ir="livro"><span>📖</span><span>Historinha</span></button>
          <button type="button" class="kg-big kg-exit" data-ir="voltar"><span>📱</span><span>Ver Apps</span></button>
        </div>
      </div>`;
    root.querySelector('[data-ir="livro"]').onclick = () => chamar('openBooksLibrary');
    root.querySelector('[data-ir="voltar"]').onclick = () => {
      tom(523, 80);
      if (estadoAtual.recarregar) estadoAtual.recarregar({ silencioso: true });
    };
    if (veioDoFim) confete();
    falar(info.fala);
  }

  function renderJogando(root, app) {
    const rem = Math.max(0, Number(app.remaining_sec) || 0);
    const total = Math.max(rem, Number(app.total_sec) || 1);
    const pct = Math.max(5, Math.min(100, Math.round((rem / total) * 100)));
    const cor = rem <= 120 ? '#ef4444' : (rem <= 300 ? '#f59e0b' : '#22c55e');
    root.innerHTML = `
      <div class="ka-estado">
        ${renderIconeHtml(app, true)}
        <div class="ka-estado-titulo">Jogando ${esc(app.nome)}</div>
        <div class="ka-estado-sub">⏰ Tempo restante: ${esc(textoMinutosFala(rem))}</div>
        <div class="ka-barra-wrap">
          <div class="ka-barra-fill" style="width:${pct}%; background:${cor};"></div>
        </div>
        <div class="ka-acoes">
          <button type="button" class="kg-big kg-exit" id="ka-parar-antes"><span>✋</span><span>Parei (+1 ⭐)</span></button>
        </div>
      </div>`;
    root.querySelector('#ka-parar-antes').onclick = () => {
      tom(659, 90);
      estadoAtual.jogando = null;
      try {
        if (window.AndroidOS && typeof window.AndroidOS.pararAppControlado === 'function') {
          window.AndroidOS.pararAppControlado();
        }
      } catch (e) {}
      chamar('addStar', 1);
      confete();
      const nome = nomeCrianca();
      if (estadoAtual.ctx) {
        estadoAtual.ctx.depois(700, () => {
          if (estadoAtual.recarregar) {
            estadoAtual.recarregar({ fala: `Muito bem, ${nome}! Você guardou o resto do tempo e ganhou uma estrela!` });
          }
        });
      }
    };
  }

  function abrirAppEscolhido(root, app) {
    tom(700, 80);
    if (!app.allowed) {
      renderBloqueado(root, app, false);
      return;
    }
    if (!androidDisponivel()) {
      root.innerHTML = `
        <div class="ka-estado">
          ${renderIconeHtml(app, true)}
          <div class="ka-estado-titulo">${esc(app.nome)}</div>
          <div class="ka-estado-sub">Este aplicativo abre diretamente no celular Android (${esc(textoMinutosFala(app.remaining_sec))} disponíveis hoje).</div>
          <div class="ka-acoes">
            <button type="button" class="kg-big kg-exit" data-ir="voltar"><span>⬅️</span><span>Voltar</span></button>
          </div>
        </div>`;
      root.querySelector('[data-ir="voltar"]').onclick = () => {
        if (estadoAtual.recarregar) estadoAtual.recarregar({ silencioso: true });
      };
      falar(`No celular Android, o ${app.nome} abre com ${textoMinutosFala(app.remaining_sec)} de uso!`);
      return;
    }

    if (app.sempre_liberado && window.AndroidOS
        && (typeof window.AndroidOS.abrirAppSempreLiberado === 'function' || typeof window.AndroidOS.abrirApp === 'function')) {
      falar(`Abrindo ${app.nome}! Este app está sempre liberado pelo papai e pela mamãe!`);
      let okSempre = false;
      try {
        // abrirAppSempreLiberado avisa o bloqueio do quiosque para não fechar o app (APK novo);
        // em APKs antigos cai no abrirApp de antes
        okSempre = typeof window.AndroidOS.abrirAppSempreLiberado === 'function'
          ? !!window.AndroidOS.abrirAppSempreLiberado(app.pacote)
          : !!window.AndroidOS.abrirApp(app.pacote);
      } catch (e) { okSempre = false; }
      if (!okSempre) {
        falar(`Não consegui abrir o ${app.nome}. Peça ajuda para o papai ou a mamãe!`);
      }
      return;
    }

    const rem = Math.max(1, Number(app.remaining_sec) || 0);
    falar(`Abrindo ${app.nome}! Você tem ${textoMinutosFala(rem)}. Eu aviso quando faltar pouquinho!`);
    let ok = false;
    try {
      ok = !!window.AndroidOS.iniciarAppControlado(app.pacote, app.nome, rem, window.location.origin);
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      falar(`Não consegui abrir o ${app.nome}. Peça ajuda para o papai ou a mamãe!`);
      return;
    }
    estadoAtual.jogando = app;
    renderJogando(root, app);
  }

  function renderGrade(root, apps, pagina) {
    const totalPag = Math.max(1, Math.ceil(apps.length / POR_PAGINA));
    pagina = Math.max(0, Math.min(totalPag - 1, pagina));
    estadoAtual.pagina = pagina;

    const fatia = apps.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
    let cardsHtml = fatia.map((app, i) => {
      const idx = pagina * POR_PAGINA + i;
      const selo = seloApp(app);
      return `
        <button type="button" class="ka-card${app.allowed ? '' : ' ka-travado'}" data-idx="${idx}" aria-label="${esc(app.nome)}">
          ${renderIconeHtml(app, false)}
          <span class="ka-nome">${esc(app.nome)}</span>
          <span class="ka-pill ${selo.cls}">${esc(selo.txt)}</span>
        </button>`;
    }).join('');
    for (let k = fatia.length; k < POR_PAGINA; k++) {
      cardsHtml += '<span class="ka-vazio" aria-hidden="true"></span>';
    }

    const dotsHtml = Array.from({ length: totalPag }, (_, k) => `<span class="${k === pagina ? 'on' : ''}"></span>`).join('');
    root.innerHTML = `
      <div class="ka-grid">${cardsHtml}</div>
      <nav class="ka-pager"${totalPag < 2 ? ' hidden' : ''}>
        <button type="button" class="ka-pager-btn" id="ka-prev" aria-label="Apps anteriores"${pagina === 0 ? ' disabled' : ''}>⬅️</button>
        <div class="ka-pager-dots">${dotsHtml}</div>
        <button type="button" class="ka-pager-btn" id="ka-next" aria-label="Mais apps"${pagina === totalPag - 1 ? ' disabled' : ''}>➡️</button>
      </nav>`;

    root.querySelectorAll('.ka-card').forEach(btn => {
      btn.onclick = () => {
        const app = apps[Number(btn.dataset.idx)];
        if (app) abrirAppEscolhido(root, app);
      };
    });
    const prev = root.querySelector('#ka-prev');
    const next = root.querySelector('#ka-next');
    if (prev) prev.onclick = () => { tom(523, 70); renderGrade(root, apps, pagina - 1); };
    if (next) next.onclick = () => { tom(784, 70); renderGrade(root, apps, pagina + 1); };
  }

  K.registrar('meus_apps', () => abrirTela('📱 Meus Apps', (root, ctx) => {
    root.classList.add('ka-root');
    estadoAtual.root = root;
    estadoAtual.ctx = ctx;
    estadoAtual.jogando = null;

    ctx.aoFechar(() => {
      if (estadoAtual.root === root) {
        estadoAtual.root = null;
        estadoAtual.ctx = null;
        estadoAtual.recarregar = null;
      }
    });

    async function carregar(opts = {}) {
      if (!ctx.vivo()) return;
      root.innerHTML = '<div class="ka-estado"><div class="ka-estado-emoji">📱</div><div class="ka-estado-titulo">Carregando seus apps...</div></div>';
      try {
        const res = await fetch('/api/apps/permitidos', { cache: 'no-store' });
        const data = await res.json();
        if (!ctx.vivo()) return;
        const lista = (data && data.apps) || [];
        estadoAtual.apps = lista;
        sincronizarLockTask((data && data.pacotes) || []);
        if (!lista.length) {
          renderVazio(root, opts.silencioso ? '' : 'Ainda não tem nenhum app liberado aqui. Peça ao papai ou à mamãe no Painel dos Pais!');
          return;
        }
        renderGrade(root, lista, estadoAtual.pagina);
        if (opts.fala) falar(opts.fala);
        else if (opts.boasVindas) falar(`Oba, ${nomeCrianca()}! Escolha um app para brincar!`);
      } catch (e) {
        if (!ctx.vivo()) return;
        renderVazio(root, 'Não consegui carregar seus apps agora.');
      }
    }

    // Com a tela aberta, o que os pais ligam ou desligam no Painel aparece ou some em poucos segundos
    const retrato = (apps) => JSON.stringify(apps.map(a => [a.pacote, a.nome, seloApp(a)]));
    async function acompanharPainel() {
      const naLista = () => ctx.vivo() && estadoAtual.root === root && root.querySelector('.ka-grid, [data-sem-apps]');
      if (naLista() && !document.hidden) {
        try {
          const data = await (await fetch('/api/apps/permitidos', { cache: 'no-store' })).json();
          const lista = (data && data.ok && data.apps) || null;
          if (lista && naLista() && retrato(lista) !== retrato(estadoAtual.apps)) {
            estadoAtual.apps = lista;
            sincronizarLockTask(data.pacotes || []);
            if (lista.length) renderGrade(root, lista, estadoAtual.pagina);
            else renderVazio(root, '');
          }
        } catch (e) {}
      }
      ctx.depois(6000, acompanharPainel);
    }

    estadoAtual.recarregar = carregar;
    carregar({ boasVindas: true });
    ctx.depois(6000, acompanharPainel);
  }));

  window.abrirMeusApps = function () {
    K.abrir('meus_apps');
  };

  // Chamado pelo Android (MainActivity) quando a criança volta de um app controlado:
  // 'app_voltou:<pkg>' | 'app_fim:<pkg>' | 'app_erro:<pkg>'
  window.onAppExternoVoltou = function (evento) {
    const raw = String(evento || '');
    const sep = raw.indexOf(':');
    const tipo = sep >= 0 ? raw.slice(0, sep) : raw;
    const pacote = sep >= 0 ? raw.slice(sep + 1) : '';
    const appJogado = estadoAtual.jogando || estadoAtual.apps.find(a => a.pacote === pacote) || { nome: 'o app', pacote };
    estadoAtual.jogando = null;

    if (tipo === 'app_fim') {
      chamar('addStar', 1);
      if (estadoAtual.root && estadoAtual.ctx && estadoAtual.ctx.vivo()) {
        renderBloqueado(estadoAtual.root, Object.assign({}, appJogado, { allowed: false, reason: 'time_up' }), true);
      } else {
        falar(`O tempo no ${appJogado.nome} acabou, ${nomeCrianca()}! Parabéns por respeitar o combinado! Você ganhou uma estrela!`);
      }
      return;
    }

    if (tipo === 'app_erro') {
      if (estadoAtual.recarregar) {
        estadoAtual.recarregar({ fala: `Não consegui abrir o ${appJogado.nome}. Peça ajuda para o papai ou a mamãe.` });
      }
      return;
    }

    // Voltou antes de acabar o tempo: aguarda o tick final do serviço Android salvar no banco
    if (estadoAtual.recarregar && estadoAtual.ctx && estadoAtual.ctx.vivo()) {
      estadoAtual.ctx.depois(900, () => {
        if (estadoAtual.recarregar) {
          estadoAtual.recarregar({ fala: `Você voltou! O resto do tempo do ${appJogado.nome} ficou guardado.` });
        }
      });
    }
  };

  // Ao iniciar o HUD no Android, já sincroniza os pacotes liberados na whitelist do Modo Empresarial
  if (window.AndroidOS && typeof window.AndroidOS.atualizarAppsLockTask === 'function') {
    fetch('/api/apps/permitidos', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { if (d && Array.isArray(d.pacotes)) sincronizarLockTask(d.pacotes); })
      .catch(() => {});
  }
})();

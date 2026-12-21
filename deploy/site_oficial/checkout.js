/* Site oficial do Lumi: downloads + compra com PIX + entrega do código Pais PRO na tela. */
(function () {
  'use strict';

  // Configuração. Os links de download também podem vir do servidor (/api/checkout/config,
  // variáveis APK_KIDS_URL / APK_PAIS_URL / WHATSAPP_ESCOLA na Render), que têm prioridade.
  const CONFIG_SITE = {
    API: '',              // mesma origem (o site e o checkout rodam juntos na Render)
    APK_KIDS_URL: 'https://github.com/zetra-mini/lumi-privacidade/releases/latest/download/lumi-kids.apk',
    APK_PAIS_URL: 'https://github.com/zetra-mini/lumi-privacidade/releases/latest/download/lumi-pais.apk',
    WHATSAPP_ESCOLA: '5593991540851',
    EMAIL_COMERCIAL: 'giulersoncaldeiragomes@gmail.com',
    INTERVALO_STATUS_MS: 4000,
  };

  const NOMES = { mensal: 'Pais PRO Mensal · R$ 24,90/mês', anual: 'Pais PRO Anual · R$ 179,00/ano', vitalicio: 'Pais PRO Vitalício · R$ 299,90' };
  const VALORES = { mensal: 24.90, anual: 179.00, vitalicio: 299.90 };
  const $ = (id) => document.getElementById(id);
  let planoAtual = '';
  let pagamentoAtual = null;
  let consulta = null;

  // Captura UTMs / click IDs de anúncios (Meta, Google, TikTok) e preserva na sessão
  function coletarUtms() {
    const chaves = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid', 'ttclid'];
    const params = new URLSearchParams(window.location.search || '');
    let salvo = {};
    try { salvo = JSON.parse(sessionStorage.getItem('lumi_utm') || '{}') || {}; } catch (e) {}
    chaves.forEach(k => {
      const v = params.get(k);
      if (v) salvo[k] = v.slice(0, 120);
    });
    try { sessionStorage.setItem('lumi_utm', JSON.stringify(salvo)); } catch (e) {}
    return salvo;
  }
  const UTMS_ATUAIS = coletarUtms();

  function iniciarPixelsAds(cfg) {
    if (cfg.meta_pixel_id && !window.fbq) {
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', cfg.meta_pixel_id);
      window.fbq('track', 'PageView');
      window.fbq('track', 'ViewContent', { content_name: 'Lumi Kids Landing' });
    }
    if (cfg.ga4_measurement_id && !window.gtag) {
      const s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.ga4_measurement_id);
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function(){ window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', cfg.ga4_measurement_id);
    }
    if (cfg.tiktok_pixel_id && !window.ttq) {
      !function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie'];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var i='https://analytics.tiktok.com/i18n/pixel/events.js';ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement('script');o.type='text/javascript';o.async=!0;o.src=i+'?sdkid='+e+'&lib='+t;var a=document.getElementsByTagName('script')[0];a.parentNode.insertBefore(o,a)};ttq.load(cfg.tiktok_pixel_id);ttq.page()}(window,document,'ttq');
    }
  }

  function dispararEventoAds(evento, plano) {
    const val = VALORES[plano] || 0;
    try {
      if (typeof window.fbq === 'function') window.fbq('track', evento, { value: val, currency: 'BRL', content_name: plano || 'Lumi' });
      if (typeof window.gtag === 'function') {
        const gaEv = evento === 'InitiateCheckout' ? 'begin_checkout' : (evento === 'Purchase' ? 'purchase' : evento);
        window.gtag('event', gaEv, { value: val, currency: 'BRL', items: [{ item_id: plano || 'pro', item_name: NOMES[plano] || 'Pais PRO' }] });
      }
      if (window.ttq && typeof window.ttq.track === 'function') {
        const ttEv = evento === 'Purchase' ? 'CompletePayment' : evento;
        window.ttq.track(ttEv, { value: val, currency: 'BRL' });
      }
    } catch (e) {}
  }

  function toast(txt) {
    const t = $('toast');
    t.textContent = txt;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  async function copiar(texto, msg) {
    try {
      await navigator.clipboard.writeText(texto);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = texto;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      ta.remove();
    }
    toast(msg);
  }

  // ------------------------------------------------------------ downloads
  function aplicarLinks() {
    const pares = [['btn-apk-kids', CONFIG_SITE.APK_KIDS_URL], ['btn-apk-pais', CONFIG_SITE.APK_PAIS_URL]];
    pares.forEach(([id, url]) => {
      const a = $(id);
      if (!a) return;
      if (url) {
        a.href = url;
        a.onclick = null;
      } else {
        a.href = '#baixar';
        a.onclick = (ev) => {
          ev.preventDefault();
          const av = $('aviso-download');
          av.textContent = a.dataset.falta + ' Volte em breve.';
          av.hidden = false;
        };
      }
    });
  }

  function abrirModalEscola() {
    fecharMenuHamburguer();
    const m = $('modal-escola');
    if (!m) return;
    m.hidden = false;
    setTimeout(() => { if ($('esc-nome')) $('esc-nome').focus(); }, 50);
  }

  function fecharModalEscola() {
    if ($('modal-escola')) $('modal-escola').hidden = true;
  }

  function enviarPedidoEscola(ev) {
    ev.preventDefault();
    const nome = ($('esc-nome') && $('esc-nome').value || '').trim();
    const qtd = ($('esc-qtd') && $('esc-qtd').value || '').trim();
    const msg = 'Olá! Quero conhecer a licença institucional do Lumi Kids para minha escola.'
      + (nome ? '\n🏫 Instituição: ' + nome : '')
      + (qtd ? '\n📱 Aparelhos/Alunos: ' + qtd : '');
    const fone = (CONFIG_SITE.WHATSAPP_ESCOLA || '5593991540851').replace(/\D/g, '');
    const url = 'https://wa.me/' + fone + '?text=' + encodeURIComponent(msg);
    const novaJanela = window.open(url, '_blank', 'noopener');
    if (!novaJanela) {
      window.location.href = url;
    }
  }

  async function lerJsonSeguro(r) {
    const txt = await r.text();
    try {
      return JSON.parse(txt || '{}');
    } catch (e) {
      throw new Error('O servidor respondeu com erro temporário (HTTP ' + r.status + '). Tente novamente em instantes.');
    }
  }

  async function carregarConfig() {
    try {
      const r = await fetch(CONFIG_SITE.API + '/api/checkout/config');
      const d = await lerJsonSeguro(r);
      if (d && d.ok) {
        if (d.apk_kids_url) CONFIG_SITE.APK_KIDS_URL = d.apk_kids_url;
        if (d.apk_pais_url) CONFIG_SITE.APK_PAIS_URL = d.apk_pais_url;
        if (d.whatsapp_escola) CONFIG_SITE.WHATSAPP_ESCOLA = d.whatsapp_escola;
        iniciarPixelsAds(d);
      }
    } catch (e) { /* site aberto sem o servidor: usa o CONFIG_SITE */ }
    aplicarLinks();
  }

  // ------------------------------------------------------------ compra
  function mostrarEtapa(qual) {
    ['etapa-email', 'etapa-pix', 'etapa-licenca'].forEach(id => { $(id).hidden = id !== qual; });
  }

  function abrirCompra(plano) {
    planoAtual = plano;
    pagamentoAtual = null;
    $('modal-titulo').textContent = NOMES[plano] || 'Pais PRO';
    $('compra-erro').textContent = '';
    mostrarEtapa('etapa-email');
    $('modal-compra').hidden = false;
    dispararEventoAds('InitiateCheckout', plano);
    setTimeout(() => $('compra-email').focus(), 50);
  }

  function abrirMenuHamburguer(focarRecuperacao) {
    const m = $('menu-hamburguer');
    if (!m) return;
    m.hidden = false;
    if ($('btn-abrir-menu')) $('btn-abrir-menu').setAttribute('aria-expanded', 'true');
    if (focarRecuperacao && $('rec-email')) {
      setTimeout(() => $('rec-email').focus(), 60);
    }
  }

  function fecharMenuHamburguer() {
    const m = $('menu-hamburguer');
    if (!m) return;
    m.hidden = true;
    if ($('btn-abrir-menu')) $('btn-abrir-menu').setAttribute('aria-expanded', 'false');
  }

  function fecharCompra() {
    $('modal-compra').hidden = true;
    clearInterval(consulta);
    consulta = null;
  }

  async function gerarPix(ev) {
    ev.preventDefault();
    const email = $('compra-email').value.trim().toLowerCase();
    const whatsapp = $('compra-whatsapp').value.trim();
    const btn = $('btn-gerar-pix');
    $('compra-erro').textContent = '';
    btn.disabled = true;
    btn.textContent = 'Gerando PIX…';
    try {
      const r = await fetch(CONFIG_SITE.API + '/api/checkout/criar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, whatsapp, plano: planoAtual, utm: UTMS_ATUAIS }),
      });
      const d = await lerJsonSeguro(r);
      if (!r.ok || !d.ok) throw new Error(d.erro || 'Não foi possível gerar o PIX.');
      pagamentoAtual = { id: d.payment_id, email };
      try { localStorage.setItem('lumi_ultimo_pagamento', JSON.stringify(pagamentoAtual)); } catch (e) {}
      $('pix-qr').src = d.qr_code_base64 ? 'data:image/png;base64,' + d.qr_code_base64 : '';
      $('pix-qr').hidden = !d.qr_code_base64;
      $('pix-copia').value = d.qr_code || '';
      $('pix-id').textContent = d.payment_id;
      mostrarEtapa('etapa-pix');
      clearInterval(consulta);
      consulta = setInterval(consultarStatus, CONFIG_SITE.INTERVALO_STATUS_MS);
    } catch (e) {
      $('compra-erro').textContent = '❌ ' + (e.message || e);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Gerar PIX';
    }
  }

  async function consultarStatus() {
    if (!pagamentoAtual) return;
    try {
      const q = '?id=' + encodeURIComponent(pagamentoAtual.id) + '&email=' + encodeURIComponent(pagamentoAtual.email);
      const r = await fetch(CONFIG_SITE.API + '/api/checkout/status' + q);
      const d = await lerJsonSeguro(r);
      if (d && d.status === 'approved' && d.codigo_licenca) {
        clearInterval(consulta);
        consulta = null;
        dispararEventoAds('Purchase', d.plano || planoAtual);
        mostrarLicenca(d.codigo_licenca, true);
      } else if (d && (d.status === 'rejected' || d.status === 'cancelled' || d.status === 'expired')) {
        clearInterval(consulta);
        consulta = null;
        try { localStorage.removeItem('lumi_ultimo_pagamento'); } catch (e) {}
        if ($('modal-compra').hidden) return;
        mostrarEtapa('etapa-email');
        $('compra-erro').textContent = 'O PIX expirou ou foi cancelado. Gere um novo.';
      }
    } catch (e) { /* rede oscilou: tenta de novo no próximo ciclo */ }
  }

  function atualizarBannerLicencaSalva() {
    try {
      const salva = JSON.parse(localStorage.getItem('lumi_licenca_salva') || 'null');
      const box = $('licenca-salva-banner');
      if (box && salva && salva.codigo) {
        box.hidden = false;
        if ($('rec-email') && salva.email && !$('rec-email').value) $('rec-email').value = salva.email;
      }
    } catch (e) {}
  }

  function mostrarLicenca(codigo, autoAtivar) {
    $('licenca-codigo').value = codigo;
    const deepUrl = 'lumipais://licenca?codigo=' + encodeURIComponent(codigo);
    $('btn-ativar-app').href = deepUrl;
    $('btn-salvar-wpp').href = 'https://wa.me/?text=' + encodeURIComponent(
      'Meu código Lumi Pais PRO (guarde!):\n' + codigo +
      '\n\nPara ativar: Lumi Kids → Painel dos Pais → Plano Pais PRO → colar o código → Ativar.');
    $('modal-compra').hidden = false;
    mostrarEtapa('etapa-licenca');
    try {
      const emailSalvo = (pagamentoAtual && pagamentoAtual.email) || ($('compra-email') && $('compra-email').value.trim().toLowerCase()) || ($('rec-email') && $('rec-email').value.trim().toLowerCase()) || '';
      localStorage.setItem('lumi_licenca_salva', JSON.stringify({ codigo, email: emailSalvo, ts: Date.now() }));
      localStorage.removeItem('lumi_ultimo_pagamento');
    } catch (e) {}
    atualizarBannerLicencaSalva();
    if (autoAtivar) {
      copiar(codigo, '🎉 Pagamento aprovado! Código copiado automaticamente!');
    }
  }

  // ------------------------------------------------------------ recuperar código (automático só pelo e-mail)
  async function recuperar(ev) {
    ev.preventDefault();
    const st = $('rec-status');
    const btn = $('btn-recuperar');
    st.textContent = 'Buscando sua compra automaticamente…';
    if (btn) btn.disabled = true;
    try {
      const payload = { email: $('rec-email').value.trim().toLowerCase() };
      const pidOpt = ($('rec-id') && $('rec-id').value || '').trim();
      if (pidOpt) payload.payment_id = pidOpt;
      const r = await fetch(CONFIG_SITE.API + '/api/checkout/reenviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await lerJsonSeguro(r);
      if (!r.ok || !d.ok) throw new Error(d.erro || 'Compra não encontrada.');
      st.textContent = '✅ Compra localizada! Seu código foi aberto na tela.';
      fecharMenuHamburguer();
      $('modal-titulo').textContent = 'Seu código Pais PRO';
      mostrarLicenca(d.codigo_licenca, false);
    } catch (e) {
      st.textContent = '❌ ' + (e.message || e);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ------------------------------------------------------------ início
  document.querySelectorAll('[data-plano]').forEach(b => b.addEventListener('click', () => abrirCompra(b.dataset.plano)));
  $('modal-fechar').addEventListener('click', fecharCompra);
  $('modal-compra').addEventListener('click', (ev) => { if (ev.target === $('modal-compra')) fecharCompra(); });
  $('etapa-email').addEventListener('submit', gerarPix);
  $('btn-copiar-pix').addEventListener('click', () => copiar($('pix-copia').value, '📋 Código PIX copiado!'));
  $('btn-copiar-licenca').addEventListener('click', () => copiar($('licenca-codigo').value, '📋 Código da licença copiado!'));
  $('form-recuperar').addEventListener('submit', recuperar);
  if ($('btn-abrir-salva')) {
    $('btn-abrir-salva').addEventListener('click', () => {
      try {
        const salva = JSON.parse(localStorage.getItem('lumi_licenca_salva') || 'null');
        if (salva && salva.codigo) {
          fecharMenuHamburguer();
          $('modal-titulo').textContent = 'Sua Licença Pais PRO';
          mostrarLicenca(salva.codigo, false);
        }
      } catch (e) {}
    });
  }
  if ($('btn-abrir-menu')) $('btn-abrir-menu').addEventListener('click', () => abrirMenuHamburguer(false));
  if ($('btn-fechar-menu')) $('btn-fechar-menu').addEventListener('click', fecharMenuHamburguer);
  if ($('menu-hamburguer')) {
    $('menu-hamburguer').addEventListener('click', (ev) => {
      if (ev.target === $('menu-hamburguer')) fecharMenuHamburguer();
    });
    $('menu-hamburguer').querySelectorAll('.gaveta-item').forEach(a => a.addEventListener('click', fecharMenuHamburguer));
  }
  if ($('link-rodape-recuperar')) {
    $('link-rodape-recuperar').addEventListener('click', (ev) => {
      ev.preventDefault();
      abrirMenuHamburguer(true);
    });
  }
  if ($('btn-escola')) $('btn-escola').addEventListener('click', abrirModalEscola);
  if ($('btn-gaveta-escola')) $('btn-gaveta-escola').addEventListener('click', abrirModalEscola);
  if ($('escola-fechar')) $('escola-fechar').addEventListener('click', fecharModalEscola);
  if ($('modal-escola')) {
    $('modal-escola').addEventListener('click', (ev) => {
      if (ev.target === $('modal-escola')) fecharModalEscola();
    });
  }
  if ($('form-escola')) $('form-escola').addEventListener('submit', enviarPedidoEscola);
  if ($('btn-copiar-contato-escola')) {
    $('btn-copiar-contato-escola').addEventListener('click', () => {
      copiar('WhatsApp: +55 93 99154-0851 | E-mail: ' + CONFIG_SITE.EMAIL_COMERCIAL, '📋 WhatsApp e e-mail copiados!');
    });
  }
  atualizarBannerLicencaSalva();
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      fecharCompra();
      fecharMenuHamburguer();
      fecharModalEscola();
    }
  });

  const gal = $('galeria-fones');
  if (gal && $('gal-prev') && $('gal-next')) {
    $('gal-prev').addEventListener('click', () => gal.scrollBy({ left: -284, behavior: 'smooth' }));
    $('gal-next').addEventListener('click', () => gal.scrollBy({ left: 284, behavior: 'smooth' }));
  }

  // No celular, recolhe por padrão os dois guias passo-a-passo para manter a página enxuta
  if (window.matchMedia && window.matchMedia('(max-width: 779px)').matches) {
    document.querySelectorAll('.ajuda-card[open]').forEach(d => d.removeAttribute('open'));
  }

  // Voltou para a página com um PIX em aberto (ex.: foi pagar no app do banco): continua esperando
  try {
    const salvo = JSON.parse(localStorage.getItem('lumi_ultimo_pagamento') || 'null');
    if (salvo && salvo.id && salvo.email) {
      pagamentoAtual = salvo;
      consultarStatus();
    }
  } catch (e) {}

  carregarConfig();
})();

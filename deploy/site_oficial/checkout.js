/* Site oficial do Lumi: downloads + compra com PIX + entrega do código Pais PRO na tela. */
(function () {
  'use strict';

  // Configuração. Os links de download também podem vir do servidor (/api/checkout/config,
  // variáveis APK_KIDS_URL / APK_PAIS_URL / WHATSAPP_ESCOLA na Render), que têm prioridade.
  const CONFIG_SITE = {
    API: '',              // mesma origem (o site e o checkout rodam juntos na Render)
    APK_KIDS_URL: '',     // ex.: https://github.com/<usuario>/<repo-publico>/releases/latest/download/lumi-kids.apk
    APK_PAIS_URL: '',
    WHATSAPP_ESCOLA: '',  // só números, com DDI e DDD: 5511999999999
    INTERVALO_STATUS_MS: 4000,
  };

  const NOMES = { mensal: 'Pais PRO Mensal · R$ 24,90/mês', anual: 'Pais PRO Anual · R$ 179,00/ano', vitalicio: 'Pais PRO Vitalício · R$ 299,90' };
  const $ = (id) => document.getElementById(id);
  let planoAtual = '';
  let pagamentoAtual = null;
  let consulta = null;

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
    const esc = $('btn-escola');
    if (esc && CONFIG_SITE.WHATSAPP_ESCOLA) {
      esc.href = 'https://wa.me/' + CONFIG_SITE.WHATSAPP_ESCOLA + '?text=' + encodeURIComponent('Olá! Quero saber do Lumi para a minha escola.');
      esc.target = '_blank';
      esc.rel = 'noopener';
    } else if (esc) {
      esc.textContent = '🏫 Sou Escola (falar por e-mail)';
    }
  }

  async function carregarConfig() {
    try {
      const r = await fetch(CONFIG_SITE.API + '/api/checkout/config');
      const d = await r.json();
      if (d && d.ok) {
        if (d.apk_kids_url) CONFIG_SITE.APK_KIDS_URL = d.apk_kids_url;
        if (d.apk_pais_url) CONFIG_SITE.APK_PAIS_URL = d.apk_pais_url;
        if (d.whatsapp_escola) CONFIG_SITE.WHATSAPP_ESCOLA = d.whatsapp_escola;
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
    setTimeout(() => $('compra-email').focus(), 50);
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
        body: JSON.stringify({ email, whatsapp, plano: planoAtual }),
      });
      const d = await r.json();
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
      const d = await r.json();
      if (d && d.status === 'approved' && d.codigo_licenca) {
        clearInterval(consulta);
        consulta = null;
        mostrarLicenca(d.codigo_licenca);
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

  function mostrarLicenca(codigo) {
    $('licenca-codigo').value = codigo;
    $('btn-ativar-app').href = 'lumipais://licenca?codigo=' + encodeURIComponent(codigo);
    $('btn-salvar-wpp').href = 'https://wa.me/?text=' + encodeURIComponent(
      'Meu código Lumi Pais PRO (guarde!):\n' + codigo +
      '\n\nPara ativar: Lumi Kids → Painel dos Pais → Plano Pais PRO → colar o código → Ativar.');
    $('modal-compra').hidden = false;
    mostrarEtapa('etapa-licenca');
    try { localStorage.removeItem('lumi_ultimo_pagamento'); } catch (e) {}
  }

  // ------------------------------------------------------------ recuperar código
  async function recuperar(ev) {
    ev.preventDefault();
    const st = $('rec-status');
    st.textContent = 'Procurando…';
    try {
      const r = await fetch(CONFIG_SITE.API + '/api/checkout/reenviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: $('rec-email').value.trim().toLowerCase(), payment_id: $('rec-id').value.trim() }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.erro || 'Não encontrado.');
      st.textContent = '';
      $('modal-titulo').textContent = 'Seu código Pais PRO';
      mostrarLicenca(d.codigo_licenca);
    } catch (e) {
      st.textContent = '❌ ' + (e.message || e);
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
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharCompra(); });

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

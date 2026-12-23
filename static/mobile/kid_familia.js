/*
 * FAMÍLIA DE LONGE na tela da criança (familia_recados.py no servidor):
 *  - página "Família": cada parente com os recados dele (texto, áudio, vídeo, foto);
 *    a criança responde com um áudio.
 *  - chamada chegando: o celular toca, mostra quem é e dois botões grandes (atender / agora não).
 *    Só os parentes ligam; daqui não sai ligação para ninguém.
 * Tudo vem DESLIGADO de fábrica: o botão 💌 e as chamadas só aparecem depois que os pais ligam no Painel.
 * Câmera e microfone: esta tela nunca pergunta (LumiPermissoes só lê o que os pais já liberaram).
 * Os recados são marcados como vistos pela mesma rota dos recados dos pais (/api/mensagens/marcar_aberta).
 */
(function () {
  'use strict';
  const ICE_SEM_RELE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const MAX_RESPOSTA_SEG = 60;
  let dados = { pessoas: [], novos: 0, ligado: false, chamadas: false };
  let pessoaAberta = null;
  let perm = { camera: false, microfone: false };

  function nome() { try { return window.nomeDaCrianca ? window.nomeDaCrianca() : ''; } catch (e) { return ''; } }
  function falar(t) { try { if (typeof window.speak === 'function') window.speak(t); } catch (e) {} }
  function bip(f, ms) { try { if (typeof window.playTone === 'function') window.playTone(f, ms || 140); } catch (e) {} }
  function el(tag, cls, texto) { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  function android() { return window.AndroidOS || null; }

  async function lerPermissoes() {
    if (!window.LumiPermissoes) return perm;
    try { perm = await window.LumiPermissoes.informar(); } catch (e) {}
    return perm;
  }

  // =================================================================== RECADOS
  // O 💌 divide o canto esquerdo do topo com as moedas: um ou outro (regra no kid_familia.css).
  function montarBotaoTopo() {
    if (document.getElementById('kid-familia-btn')) return true;
    const topo = document.querySelector('html.kid-app .pou-top-bar');
    if (!topo) return false;
    const b = el('button', '');
    b.type = 'button'; b.id = 'kid-familia-btn'; b.setAttribute('aria-label', 'Recados da família');
    b.innerHTML = '<span class="kid-familia-ic">💌</span><span id="kid-familia-selo" class="kid-selo" style="display:none">0</span>';
    b.onclick = () => { bip(659); abrir(); };
    const lugar = topo.firstElementChild && topo.firstElementChild.tagName === 'DIV' ? topo.firstElementChild : topo;
    lugar.insertBefore(b, lugar.firstChild);
    mostrarSelo();
    return true;
  }

  async function atualizar() {
    try {
      const r = await fetch('/api/familia/crianca');
      if (!r.ok) return;
      dados = await r.json();
    } catch (e) { return; }
    mostrarSelo();
    const pag = document.getElementById('kid-familia');
    if (pag && pag.classList.contains('aberta')) {
      if (pessoaAberta) {
        const p = (dados.pessoas || []).find(x => x.chave === pessoaAberta);
        if (p) renderPessoa(p, false);
      } else renderLista();
    }
  }

  function mostrarSelo() {
    // 💌 no lugar das moedas: com os recados da família ligados pelos pais, ou com recado novo dos
    // próprios pais (com a família desligada, "novos" só conta os dos pais) até a criança abrir.
    document.documentElement.classList.toggle('kf-recados-no-topo', !!dados.ligado || (dados.novos || 0) > 0);
    const selo = document.getElementById('kid-familia-selo');
    if (selo) { selo.textContent = String(dados.novos || 0); selo.style.display = dados.novos ? '' : 'none'; }
  }

  function pagina() {
    let pag = document.getElementById('kid-familia');
    if (pag) return pag;
    pag = el('section', '');
    pag.id = 'kid-familia';
    pag.setAttribute('role', 'dialog');
    // mesmo topo das outras telas: só a seta (volta um passo); sem X
    pag.innerHTML = '<header class="kf-topo"><button type="button" class="kf-voltar" aria-label="Voltar">⬅</button>'
      + '<div class="kf-titulo"></div><span class="kf-espaco"></span></header>'
      + '<div class="kf-corpo"></div>';
    pag.querySelector('.kf-voltar').onclick = () => { bip(520); if (pessoaAberta) { pararMidias(); pararResposta(true); pessoaAberta = null; renderLista(); } else fechar(); };
    document.body.appendChild(pag);
    return pag;
  }

  function abrir(chavePessoa) {
    const pag = pagina();
    pag.classList.add('aberta');
    pessoaAberta = null;
    const p = chavePessoa && (dados.pessoas || []).find(x => x.chave === chavePessoa);
    if (p) renderPessoa(p, true); else renderLista();
    atualizar();
  }

  function fechar() {
    pararMidias();
    pararResposta(true);
    const pag = document.getElementById('kid-familia');
    if (pag) pag.classList.remove('aberta');
    pessoaAberta = null;
  }

  function pararMidias() {
    document.querySelectorAll('#kid-familia audio, #kid-familia video').forEach(m => { try { m.pause(); } catch (e) {} });
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
  }

  function renderLista() {
    const pag = pagina();
    pag.querySelector('.kf-titulo').textContent = '💌 Família';
    const corpo = pag.querySelector('.kf-corpo');
    corpo.innerHTML = '';
    const lista = dados.pessoas || [];
    if (!lista.length) {
      corpo.appendChild(el('div', 'kf-vazio', 'Ainda não chegou recado da família.'));
      return;
    }
    const grade = el('div', 'kf-grade');
    lista.forEach(p => {
      const b = el('button', 'kf-pessoa' + (p.novos ? ' tem-novo' : ''));
      b.type = 'button';
      b.appendChild(el('span', 'kf-emoji', p.emoji));
      b.appendChild(el('span', 'kf-nome', p.nome));
      if (p.novos) b.appendChild(el('span', 'kf-novos', String(p.novos)));
      b.onclick = () => { bip(659); renderPessoa(p, true); };
      grade.appendChild(b);
    });
    corpo.appendChild(grade);
  }

  function marcarVisto(r) {
    if (r.direcao !== 'para_crianca' || r.visto) return;
    r.visto = true;
    fetch('/api/mensagens/marcar_aberta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id }) })
      .then(() => atualizar()).catch(() => {});
  }

  function renderPessoa(p, primeiraVez) {
    const pag = pagina();
    pessoaAberta = p.chave;
    pag.querySelector('.kf-titulo').textContent = `${p.emoji} ${p.nome}`;
    const corpo = pag.querySelector('.kf-corpo');
    if (!primeiraVez && corpo.querySelector('.kf-gravando')) return; // não atrapalha a gravação
    const tocando = Array.from(corpo.querySelectorAll('audio, video')).some(m => !m.paused);
    if (!primeiraVez && tocando) return;
    corpo.innerHTML = '';
    const recados = (p.recados || []).slice().reverse(); // mais novo primeiro
    let primeiroTextoNovo = null;
    recados.forEach(r => {
      const dele = r.direcao === 'da_crianca';
      const c = el('div', 'kf-recado' + (dele ? ' meu' : '') + (!r.visto && !dele ? ' novo' : ''));
      if (dele) c.appendChild(el('div', 'kf-de', `🎤 ${nome() || 'Você'} respondeu`));
      if (r.tipo === 'foto' && r.midia) {
        const img = el('img', 'kf-foto'); img.alt = 'Foto'; img.src = r.midia; c.appendChild(img);
      } else if (r.tipo === 'video' && r.midia) {
        const v = el('video', 'kf-video'); v.src = r.midia; v.controls = true; v.playsInline = true; v.preload = 'metadata';
        v.addEventListener('play', () => marcarVisto(r));
        c.appendChild(v);
      } else if (r.tipo === 'audio' && r.midia) {
        const a = el('audio', ''); a.src = r.midia; a.preload = 'metadata';
        const b = el('button', 'kf-ouvir', '▶️ Ouvir');
        b.type = 'button';
        b.onclick = () => { pararMidias(); a.currentTime = 0; a.play().catch(() => {}); marcarVisto(r); };
        a.addEventListener('play', () => { b.textContent = '🔊 Tocando...'; });
        a.addEventListener('ended', () => { b.textContent = '▶️ Ouvir de novo'; });
        a.addEventListener('pause', () => { if (!a.ended) b.textContent = '▶️ Ouvir'; });
        c.appendChild(b); c.appendChild(a);
      }
      if (r.texto) {
        const t = el('div', 'kf-texto', r.texto);
        c.appendChild(t);
        const ouvir = el('button', 'kf-ler', '🔊');
        ouvir.type = 'button'; ouvir.setAttribute('aria-label', 'Ouvir o recado');
        ouvir.onclick = () => { pararMidias(); falar(`${p.nome} escreveu: ${r.texto}`); marcarVisto(r); };
        c.appendChild(ouvir);
        if (!dele && !r.visto && !primeiroTextoNovo) primeiroTextoNovo = r;
      }
      if (r.tipo === 'foto' || (r.tipo === 'texto')) marcarVisto(r);
      corpo.appendChild(c);
    });
    if (!recados.length) corpo.appendChild(el('div', 'kf-vazio', `${p.nome} ainda não mandou recado.`));
    // responder com áudio: só se os pais já liberaram o microfone (esta tela nunca pergunta)
    if (p.parente_id && perm.microfone) {
      const resp = el('button', 'kf-responder', `🎤 Mandar um áudio para ${p.nome}`);
      resp.type = 'button';
      resp.onclick = () => gravarResposta(p, resp);
      corpo.insertBefore(resp, corpo.firstChild);
    }
    if (primeiraVez && primeiroTextoNovo) falar(`${p.nome} escreveu: ${primeiroTextoNovo.texto}`);
  }

  // ----- resposta da criança (só áudio, até 1 minuto)
  let resposta = null;
  function pararResposta(descartar) {
    if (!resposta) return;
    const r = resposta;
    if (descartar) r.descartar = true;
    clearInterval(r.timer);
    try { if (r.rec.state === 'recording') r.rec.stop(); } catch (e) {}
    if (descartar) { r.stream.getTracks().forEach(t => t.stop()); resposta = null; }
  }

  async function gravarResposta(p, botao) {
    if (resposta) { pararResposta(false); return; }
    if (!window.MediaRecorder || !navigator.mediaDevices) { falar('Não consigo gravar aqui.'); return; }
    await lerPermissoes();
    if (!perm.microfone) { botao.remove(); return; } // os pais tiraram o microfone: some o botão, sem perguntar
    pararMidias();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { falar('Não consegui usar o microfone agora.'); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : {});
    const partes = [];
    resposta = { rec, stream, timer: null, inicio: Date.now(), descartar: false };
    rec.ondataavailable = e => { if (e.data && e.data.size) partes.push(e.data); };
    rec.onstop = async () => {
      const r = resposta || { descartar: true };
      stream.getTracks().forEach(t => t.stop());
      resposta = null;
      botao.classList.remove('kf-gravando');
      botao.textContent = `🎤 Mandar um áudio para ${p.nome}`;
      if (r.descartar || !partes.length) return;
      const blob = new Blob(partes, { type: rec.mimeType || mime || 'audio/webm' });
      botao.disabled = true; botao.textContent = 'Enviando... ✉️';
      try {
        const res = await fetch(`/api/familia/crianca/responder?parente_id=${encodeURIComponent(p.parente_id)}`,
          { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
        const d = await res.json();
        if (res.ok && d.ok) { bip(880, 180); falar(`Pronto! ${p.nome} vai ouvir o seu áudio.`); atualizar(); }
        else falar('Não deu para mandar. Vamos tentar de novo?');
      } catch (e) { falar('Não deu para mandar. Vamos tentar de novo?'); }
      botao.disabled = false; botao.textContent = `🎤 Mandar um áudio para ${p.nome}`;
    };
    rec.start(1000);
    bip(880, 120);
    botao.classList.add('kf-gravando');
    resposta.timer = setInterval(() => {
      const s = Math.floor((Date.now() - resposta.inicio) / 1000);
      botao.textContent = `🔴 Gravando ${s}s · toque para enviar`;
      if (s >= MAX_RESPOSTA_SEG) pararResposta(false);
    }, 300);
  }

  // =================================================================== CHAMADA (só recebe)
  let chamada = null;      // { id, nome, emoji, tipo, oferta, estado }
  let ligacao = null;      // { pc, stream, inicio, relogio }
  let toque = null;
  let icePronto = null;    // pedido dos endereços (relé) feito enquanto toca, para atender mais rápido

  function pedirIce() {
    return fetch('/api/familia/ice').then(r => (r.ok ? r.json() : null))
      .then(d => (d && Array.isArray(d.iceServers) && d.iceServers.length ? d.iceServers : ICE_SEM_RELE))
      .catch(() => ICE_SEM_RELE);
  }

  function telaChamada() {
    let t = document.getElementById('lumi-chamada');
    if (t) return t;
    t = el('div', '');
    t.id = 'lumi-chamada';
    t.innerHTML = '<video class="lc-dele" playsinline autoplay></video><audio class="lc-audio" autoplay></audio>'
      + '<video class="lc-meu" playsinline autoplay muted></video>'
      + '<div class="lc-quem"><div class="lc-emoji"></div><div class="lc-nome"></div><div class="lc-status"></div></div>'
      + '<div class="lc-botoes"></div>';
    document.body.appendChild(t);
    return t;
  }

  function tocarCampainha(ligar) {
    clearInterval(toque); toque = null;
    if (!ligar) return;
    const anel = () => { bip(880, 220); setTimeout(() => bip(740, 220), 300); };
    anel();
    toque = setInterval(anel, 1800);
  }

  // ícone grande num círculo branco e a palavra embaixo: a criança ainda não lê
  function botaoChamada(cls, icone, texto, acao) {
    const b = el('button', cls);
    b.type = 'button';
    b.appendChild(el('span', 'lc-ic', icone));
    b.appendChild(el('span', 'lc-tx', texto));
    b.onclick = () => acao();
    return b;
  }

  function mostrarTocando(c) {
    const t = telaChamada();
    t.className = 'tocando aberta';
    t.querySelector('.lc-emoji').textContent = c.emoji || '📞';
    t.querySelector('.lc-nome').textContent = c.nome;
    t.querySelector('.lc-status').textContent = c.tipo === 'video' ? '🎥 Chamada de vídeo' : '📞 Está ligando!';
    const bt = t.querySelector('.lc-botoes');
    bt.innerHTML = '';
    bt.appendChild(botaoChamada('lc-nao', '✖', 'Agora não', desligar));
    bt.appendChild(botaoChamada('lc-sim', c.tipo === 'video' ? '🎥' : '📞', 'Atender', atender));
    tocarCampainha(true);
    pararMidias();
    icePronto = pedirIce();
    lerPermissoes();
    try { window.dispatchEvent(new CustomEvent('lumi:chamada', { detail: { estado: 'tocando' } })); } catch (e) {}
    setTimeout(() => { if (chamada && chamada.estado === 'tocando') falar(`${c.nome} está ligando! Toque no botão verde para atender.`); }, 400);
  }

  function esperarCandidatos(pc) {
    return new Promise(ok => {
      if (pc.iceGatheringState === 'complete') { ok(); return; }
      const fim = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', fim); ok(); } };
      pc.addEventListener('icegatheringstatechange', fim);
      setTimeout(ok, 4000);
    });
  }

  async function atender() {
    if (!chamada || ligacao || chamada.atendendo || chamada.estado === 'encerrada') return;
    const c = chamada;
    c.atendendo = true; // dois toques rápidos no verde não abrem duas ligações
    tocarCampainha(false);
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
    const a = android(); if (a && a.chamadaDaFamiliaAtendidaOuAcabou) { try { a.chamadaDaFamiliaAtendidaOuAcabou(); } catch (e) {} }
    const t = telaChamada();
    t.className = 'conectando aberta' + (c.tipo === 'video' ? ' video' : '');
    t.querySelector('.lc-status').textContent = 'Conectando...';
    const bt = t.querySelector('.lc-botoes');
    bt.innerHTML = '';
    const tchau = el('button', 'lc-nao', '👋 Tchau'); tchau.type = 'button'; tchau.onclick = desligar;
    bt.appendChild(tchau);
    // Só usa o que os pais liberaram no Painel; nada de pergunta para a criança.
    // Sem câmera: atende só com a voz. Sem microfone: só ouve (o parente fica sabendo).
    await lerPermissoes();
    const querVideo = c.tipo === 'video' && perm.camera;
    let stream = null;
    if (perm.microfone || querVideo) {
      const video = querVideo ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: perm.microfone, video }); }
      catch (e) {
        try { stream = perm.microfone ? await navigator.mediaDevices.getUserMedia({ audio: true }) : null; } catch (e2) { stream = null; }
      }
    }
    const iceServers = await (icePronto || pedirIce());
    // desligaram (ou a criança tocou em Tchau) enquanto preparava: não abre nada
    if (chamada !== c || c.estado === 'encerrada') { if (stream) stream.getTracks().forEach(tr => tr.stop()); return; }
    const temVideo = !!(stream && stream.getVideoTracks().length);
    const temAudio = !!(stream && stream.getAudioTracks().length);
    const classe = (c.tipo === 'video' ? ' video' : '') + (temVideo ? '' : ' sem-camera');
    t.className = 'conectando aberta' + classe;
    const pc = new RTCPeerConnection({ iceServers });
    ligacao = { pc, stream: stream || new MediaStream(), inicio: 0, relogio: null };
    if (stream) stream.getTracks().forEach(tr => pc.addTrack(tr, stream));
    pc.ontrack = e => {
      const s = e.streams[0];
      if (c.tipo === 'video') t.querySelector('.lc-dele').srcObject = s;
      else t.querySelector('.lc-audio').srcObject = s;
    };
    pc.onconnectionstatechange = () => {
      if (!ligacao || ligacao.pc !== pc) return;
      if (pc.connectionState === 'connected' && !ligacao.inicio) {
        ligacao.inicio = Date.now();
        t.className = 'em-chamada aberta' + classe;
        ligacao.relogio = setInterval(() => {
          const s = Math.floor((Date.now() - ligacao.inicio) / 1000);
          t.querySelector('.lc-status').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        }, 1000);
      }
      if (pc.connectionState === 'failed') { falar('A ligação não conseguiu conectar.'); desligar(); }
    };
    if (temVideo) t.querySelector('.lc-meu').srcObject = stream;
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: c.oferta });
      await pc.setLocalDescription(await pc.createAnswer());
      await esperarCandidatos(pc);
      const r = await fetch('/api/familia/chamada/atender', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, resposta: pc.localDescription.sdp, sem_camera: c.tipo === 'video' && !temVideo, sem_microfone: !temAudio }) });
      if (!r.ok) { t.querySelector('.lc-status').textContent = 'A chamada já tinha acabado.'; setTimeout(fecharChamada, 2500); return; }
      chamada.estado = 'em_andamento';
      setTimeout(() => { if (ligacao && ligacao.pc === pc && !ligacao.inicio) { falar('A ligação não conseguiu conectar.'); desligar(); } }, 25000);
    } catch (e) {
      t.querySelector('.lc-status').textContent = 'Não deu para atender.';
      setTimeout(desligar, 2500);
    }
  }

  function desligar() {
    const c = chamada;
    if (c) fetch('/api/familia/chamada/desligar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id }) }).catch(() => {});
    fecharChamada();
  }

  function fecharChamada() {
    tocarCampainha(false);
    icePronto = null;
    const a = android(); if (a && a.chamadaDaFamiliaAtendidaOuAcabou) { try { a.chamadaDaFamiliaAtendidaOuAcabou(); } catch (e) {} }
    if (ligacao) {
      clearInterval(ligacao.relogio);
      try { ligacao.pc.close(); } catch (e) {}
      ligacao.stream.getTracks().forEach(t => t.stop());
      ligacao = null;
    }
    const t = document.getElementById('lumi-chamada');
    if (t) {
      t.className = '';
      ['.lc-dele', '.lc-meu', '.lc-audio'].forEach(s => { const m = t.querySelector(s); if (m) m.srcObject = null; });
    }
    if (chamada) chamada.estado = 'encerrada';
    try { window.dispatchEvent(new CustomEvent('lumi:chamada', { detail: { estado: 'encerrada' } })); } catch (e) {}
  }

  async function vigiarChamada() {
    let d = null;
    try { const r = await fetch('/api/familia/chamada'); if (r.ok) d = await r.json(); } catch (e) {}
    const c = d && d.chamada;
    if (c && c.estado === 'tocando' && (!chamada || chamada.id !== c.id || chamada.estado === 'encerrada')) {
      chamada = c;
      mostrarTocando(c);
    } else if (chamada && chamada.estado !== 'encerrada' && (!c || c.id !== chamada.id || c.estado === 'encerrada')) {
      const ja = !!ligacao && !!ligacao.inicio;
      fecharChamada();
      if (ja) falar('A ligação acabou. Tchau!');
    }
  }

  function iniciar() {
    let tentativas = 0;
    const botao = setInterval(() => { if (montarBotaoTopo() || ++tentativas > 40) clearInterval(botao); }, 500);
    lerPermissoes();
    atualizar().then(() => { if (dados.chamadas) vigiarChamada(); });
    setInterval(() => { if (!document.hidden) atualizar(); }, 20000);
    // chamadas desligadas pelos pais: não fica perguntando a cada 2 s (a lista de 20 s avisa quando ligarem)
    setInterval(() => { if ((dados.chamadas && !document.hidden) || (chamada && chamada.estado !== 'encerrada')) vigiarChamada(); }, 2000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      lerPermissoes();
      atualizar().then(() => { if (dados.chamadas) vigiarChamada(); });
    });
  }

  window.KidFamilia = {
    abrir,
    verificarChamada: () => atualizar().then(() => vigiarChamada()),
    abrirRecado(id) {
      const p = (dados.pessoas || []).find(x => (x.recados || []).some(r => r.id === id));
      abrir(p ? p.chave : null);
      if (!p) atualizar().then(() => { const q = (dados.pessoas || []).find(x => (x.recados || []).some(r => r.id === id)); if (q) renderPessoa(q, true); });
    },
    atualizar,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

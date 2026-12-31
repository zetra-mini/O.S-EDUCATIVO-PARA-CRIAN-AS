/*
 * Painel dos Pais — Recados, Estante, Logs, Missões, Arte, Hardware e Família
 * (extraído de templates/painel_pais.html para modularização).
 */
// PRESENÇA PATERNA: MENSAGENS DE TEXTO, ÁUDIO E VÍDEO
// =========================================================================
let abaRecadoAtual = 'texto';
let mediaRecorderAudio = null;
let audioChunks = [];
let audioBase64Gravado = null;
let timerAudioId = null;
let timerAudioSec = 0;

let mediaRecorderVideo = null;
let videoChunks = [];
let videoBase64Gravado = null;
let videoStreamAtual = null;
let timerVideoId = null;
let timerVideoSec = 0;

function mudarAbaRecado(tipo) {
  abaRecadoAtual = tipo;
  ['texto', 'audio', 'video'].forEach(t => {
    const btn = document.getElementById(`tab-btn-${t}`);
    const box = document.getElementById(`box-recado-${t}`);
    if (btn) btn.classList.toggle('active', t === tipo);
    if (box) box.style.display = (t === tipo) ? '' : 'none';
  });
}

async function enviarRecadoTexto() {
  const remetente = document.getElementById('sel-remetente-recado')?.value || 'Papai';
  const txt = (document.getElementById('txt-recado')?.value || '').trim();
  if (!txt) {
    showToast('Escreva o recado antes de enviar.');
    return;
  }
  try {
    const res = await fetch('/api/mensagens/enviar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remetente, autor: remetente, tipo: 'texto', texto: txt })
    });
    const data = await res.json();
    if (data.sucesso) {
      document.getElementById('txt-recado').value = '';
      showToast('💌 Recado enviado.');
      carregarRecados();
    } else {
      showToast('⚠️ ' + (data.mensagem || 'Erro ao enviar recado.'));
    }
  } catch (e) {
    showToast('Erro de conexão ao enviar recado.');
  }
}
const enviarRecado = enviarRecadoTexto;

async function toggleGravacaoAudio() {
  const btn = document.getElementById('btn-gravar-audio');
  const timerEl = document.getElementById('audio-rec-timer');
  const secEl = document.getElementById('audio-rec-sec');
  const wrapPreview = document.getElementById('wrap-audio-preview');
  const audioPlayer = document.getElementById('audio-player-preview');

  if (!mediaRecorderAudio || mediaRecorderAudio.state === 'inactive') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      mediaRecorderAudio = new MediaRecorder(stream);
      mediaRecorderAudio.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunks.push(e.data);
      };
      mediaRecorderAudio.onstop = () => {
        const blob = new Blob(audioChunks, { type: mediaRecorderAudio.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          audioBase64Gravado = reader.result;
          audioPlayer.src = reader.result;
          wrapPreview.style.display = '';
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(track => track.stop());
      };
      mediaRecorderAudio.start(250);
      btn.textContent = '⏹️ Parar de gravar';
      btn.className = 'btn btn-danger';
      timerEl.style.display = '';
      timerAudioSec = 0;
      secEl.textContent = '00:00';
      timerAudioId = setInterval(() => {
        timerAudioSec++;
        const mins = String(Math.floor(timerAudioSec / 60)).padStart(2, '0');
        const secs = String(timerAudioSec % 60).padStart(2, '0');
        secEl.textContent = `${mins}:${secs}`;
      }, 1000);
    } catch (err) {
      showToast('⚠️ Erro ao acessar microfone: ' + (err.message || 'Permissão negada'));
    }
  } else {
    mediaRecorderAudio.stop();
    clearInterval(timerAudioId);
    btn.textContent = '🎙️ Gravar de novo';
    btn.className = 'btn btn-purple';
    timerEl.style.display = 'none';
  }
}

function aoCarregarArquivoAudio(input) {
  if (input.files && input.files[0]) {
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = (e) => {
      audioBase64Gravado = e.target.result;
      const player = document.getElementById('audio-player-preview');
      player.src = e.target.result;
      document.getElementById('wrap-audio-preview').style.display = '';
      showToast('🎵 Áudio pronto. Agora toque em Enviar.');
    };
    reader.readAsDataURL(file);
  }
}

async function enviarRecadoAudio() {
  const remetente = document.getElementById('sel-remetente-recado')?.value || 'Papai';
  const legenda = (document.getElementById('txt-legenda-audio')?.value || '').trim();
  if (!audioBase64Gravado) {
    showToast('Grave a voz ou escolha um áudio primeiro.');
    return;
  }
  showToast('⏳ Enviando o áudio...');
  try {
    const res = await fetch('/api/mensagens/enviar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        remetente,
        autor: remetente,
        tipo: 'audio',
        texto: legenda,
        midia_base64: audioBase64Gravado
      })
    });
    let data = {};
    try {
      data = await res.json();
    } catch (jsonErr) {
      data = { sucesso: false, mensagem: 'Resposta inesperada do servidor (HTTP ' + res.status + ')' };
    }
    if (res.ok && data.sucesso) {
      showToast('🎤 Áudio enviado.');
      audioBase64Gravado = null;
      document.getElementById('wrap-audio-preview').style.display = 'none';
      document.getElementById('txt-legenda-audio').value = '';
      const fInput = document.getElementById('file-audio-recado');
      if (fInput) fInput.value = '';
      carregarRecados();
    } else {
      showToast('⚠️ ' + (data.mensagem || ('Erro HTTP ' + res.status + ' ao enviar áudio.')));
    }
  } catch (e) {
    showToast('⚠️ Erro ao enviar áudio: ' + (e.message || 'Verifique a conexão.'));
  }
}

async function toggleGravacaoVideo() {
  const btn = document.getElementById('btn-gravar-video');
  const livePreview = document.getElementById('video-live-preview');
  const wrapPreview = document.getElementById('wrap-video-preview');
  const videoPlayer = document.getElementById('video-player-preview');
  const timerEl = document.getElementById('video-rec-timer');
  const secEl = document.getElementById('video-rec-sec');

  if (!mediaRecorderVideo || mediaRecorderVideo.state === 'inactive') {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast('Aqui o vídeo é gravado pela câmera do celular. Abrindo...');
        document.getElementById('file-video-recado')?.click();
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 480, max: 480 },
          height: { ideal: 360, max: 360 },
          frameRate: { ideal: 24, max: 24 }
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true
        }
      });
      videoStreamAtual = stream;
      livePreview.srcObject = stream;
      livePreview.style.display = 'block';
      wrapPreview.style.display = 'none';

      videoChunks = [];
      let mime = 'video/webm';
      if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
        if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')) mime = 'video/webm;codecs=vp8,opus';
        else if (MediaRecorder.isTypeSupported('video/mp4')) mime = 'video/mp4';
      }

      const recOptions = {
        mimeType: mime,
        videoBitsPerSecond: 450000 // 450 kbps: Ultra leve e fluido para o Intel Atom N450
      };
      try {
        mediaRecorderVideo = new MediaRecorder(stream, recOptions);
      } catch (eRec) {
        mediaRecorderVideo = new MediaRecorder(stream);
      }
      mediaRecorderVideo.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) videoChunks.push(e.data);
      };
      mediaRecorderVideo.onstop = () => {
        const blob = new Blob(videoChunks, { type: mime });
        const reader = new FileReader();
        reader.onloadend = () => {
          videoBase64Gravado = reader.result;
          videoPlayer.src = reader.result;
          wrapPreview.style.display = '';
          livePreview.style.display = 'none';
          showToast('🎬 Vídeo pronto. Agora toque em Enviar.');
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(t => t.stop());
      };

      mediaRecorderVideo.start(500);
      btn.textContent = '⏹️ Parar de gravar';
      btn.className = 'btn btn-danger';
      timerEl.style.display = '';
      timerVideoSec = 0;
      secEl.textContent = '00:00';
      timerVideoId = setInterval(() => {
        timerVideoSec++;
        const mins = String(Math.floor(timerVideoSec / 60)).padStart(2, '0');
        const secs = String(timerVideoSec % 60).padStart(2, '0');
        secEl.textContent = `${mins}:${secs}`;
      }, 1000);
    } catch (err) {
      showToast('⚠️ A câmera não abriu. Escolha um vídeo pronto, logo abaixo.');
    }
  } else {
    finalizarGravacaoVideo();
  }
}

function finalizarGravacaoVideo() {
  if (mediaRecorderVideo && mediaRecorderVideo.state !== 'inactive') {
    try { mediaRecorderVideo.stop(); } catch(e) {}
  }
  if (timerVideoId) clearInterval(timerVideoId);
  const btn = document.getElementById('btn-gravar-video');
  if (btn) {
    btn.textContent = '📹 Gravar de novo';
    btn.className = 'btn btn-purple';
  }
  const timerEl = document.getElementById('video-rec-timer');
  if (timerEl) timerEl.style.display = 'none';
}

function aoCarregarArquivoVideo(input) {
  if (input.files && input.files[0]) {
    const file = input.files[0];
    if (file.size > 22 * 1024 * 1024) {
      const mb = Math.round(file.size / (1024 * 1024));
      showToast(`⚠️ Esse vídeo tem ${mb} MB e o limite é 20 MB. Grave um mais curto.`);
      input.value = '';
      return;
    }
    showToast('⏳ Preparando o vídeo...');
    const reader = new FileReader();
    reader.onload = (e) => {
      videoBase64Gravado = e.target.result;
      const player = document.getElementById('video-player-preview');
      player.src = e.target.result;
      document.getElementById('wrap-video-preview').style.display = '';
      showToast('🎥 Vídeo pronto. Agora toque em Enviar.');
    };
    reader.readAsDataURL(file);
  }
}

async function enviarRecadoVideo() {
  const remetente = document.getElementById('sel-remetente-recado')?.value || 'Papai';
  const legenda = (document.getElementById('txt-legenda-video')?.value || '').trim();

  // Se o usuário ainda estiver com a câmera gravando, finaliza e aguarda o blob
  if (mediaRecorderVideo && mediaRecorderVideo.state === 'recording') {
    showToast('⏳ Terminando a gravação...');
    finalizarGravacaoVideo();
    let espera = 0;
    while (!videoBase64Gravado && espera < 35) {
      await new Promise(r => setTimeout(r, 100));
      espera++;
    }
  }

  if (!videoBase64Gravado) {
    showToast('Grave um vídeo ou escolha um pronto primeiro.');
    return;
  }

  const btnEnviar = document.getElementById('btn-enviar-video');
  if (btnEnviar) {
    btnEnviar.disabled = true;
    btnEnviar.textContent = 'Enviando...';
  }
  showToast('⏳ Enviando o vídeo...');

  try {
    const res = await fetch('/api/mensagens/enviar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        remetente,
        autor: remetente,
        tipo: 'video',
        texto: legenda,
        midia_base64: videoBase64Gravado
      })
    });
    let data = {};
    try {
      data = await res.json();
    } catch (jsonErr) {
      data = { sucesso: false, erro: 'Resposta inesperada do servidor (HTTP ' + res.status + ')' };
    }
    if (res.ok && data.sucesso) {
      showToast('🎥 Vídeo enviado.');
      videoBase64Gravado = null;
      document.getElementById('wrap-video-preview').style.display = 'none';
      document.getElementById('txt-legenda-video').value = '';
      const fInput = document.getElementById('file-video-recado');
      if (fInput) fInput.value = '';
      carregarRecados();
    } else {
      showToast('⚠️ ' + (data.erro || data.mensagem || ('Erro HTTP ' + res.status + ' ao enviar vídeo.')));
    }
  } catch (e) {
    showToast('⚠️ Erro ao enviar vídeo: ' + (e.message || 'Verifique a conexão.'));
  } finally {
    if (btnEnviar) {
      btnEnviar.disabled = false;
      btnEnviar.textContent = 'Enviar vídeo';
    }
  }
}

// Redesenha a lista só quando muda (senão o áudio ou o vídeo que está tocando para a cada 15 s)
const _listasDesenhadas = {};
function desenharSeMudou(id, dados, html) {
  const box = document.getElementById(id);
  if (!box) return false;
  const agora = JSON.stringify(dados);
  if (_listasDesenhadas[id] === agora) return false;
  if (Array.from(box.querySelectorAll('audio, video')).some(m => !m.paused && !m.ended)) return false;
  _listasDesenhadas[id] = agora;
  box.innerHTML = html();
  return true;
}

const RECADO_TIPOS = { texto: ['✍️', 'Texto'], audio: ['🎤', 'Áudio'], video: ['🎥', 'Vídeo'], foto: ['📷', 'Foto'] };
function cartaoRecado(m) {
  const daCrianca = m.direcao === 'da_crianca';
  const [ico, tipo] = RECADO_TIPOS[m.tipo] || RECADO_TIPOS.texto;
  const caminho = String(m.caminho_midia || '');
  const src = (caminho.startsWith('/static/') || caminho.startsWith('/familia/midia/')) ? escHtml(caminho) : '';
  let selo = '<span class="pp-selo aviso">Enviado</span>';
  if (daCrianca) selo = '';
  else if (m.status === 'RECEBIDA') selo = '<span class="pp-selo info">Chegou</span>';
  else if (m.status === 'ABERTA') selo = `<span class="pp-selo ok">Visto ${escHtml(horaDeCasa(m.data_abertura))}</span>`;
  const midia = !src ? '' : m.tipo === 'audio' ? `<audio controls preload="none" src="${src}"></audio>`
    : m.tipo === 'video' ? `<video controls playsinline preload="metadata" src="${src}"></video>`
    : m.tipo === 'foto' ? `<img alt="" loading="lazy" src="${src}">` : '';
  return `
    <div class="pp-item pp-em-coluna">
      <div class="pp-item-cab">
        <div class="pp-item-ico">${ico}</div>
        <div class="pp-item-txt"><b>${escHtml(daCrianca ? `${m.remetente || aCrianca()} respondeu` : (m.remetente || 'Papai'))}</b><span>${tipo} · ${escHtml(horaDeCasa(m.data_envio))}</span></div>
        ${selo}
      </div>
      ${m.conteudo_texto ? `<div class="pp-recado-txt" data-no-i18n>${escHtml(m.conteudo_texto)}</div>` : ''}
      ${midia ? `<div class="pp-item-midia">${midia}</div>` : ''}
    </div>`;
}
async function carregarRecados() {
  try {
    const lista = await (await fetch('/api/mensagens/historico')).json();
    if (!Array.isArray(lista)) return;
    desenharSeMudou('historico-mensagens', lista, () => lista.length ? lista.map(cartaoRecado).join('')
      : '<div class="pp-vazio">Nenhum recado ainda. Mande o primeiro!</div>');
    const ultimo = lista.find(m => m.direcao !== 'da_crianca');
    if (window.PainelApp && ultimo) {
      // "já foi visto" é novidade: depois de um tempo a linha volta ao texto normal
      const abriu = dataDeCasa(ultimo.data_abertura);
      const novidade = !!abriu && Date.now() - abriu.getTime() < AVISO_DURA_SEG * 1000;
      window.PainelApp.resumo('recados', ultimo.status !== 'ABERTA' ? 'O último ainda não foi aberto'
        : novidade ? `O último já foi visto (${horaDeCasa(ultimo.data_abertura)})` : '');
    }
  } catch (e) {}
}

let colecoesLivrosAdmin = [];
function desenharColecoesAdmin() {
  const box = document.getElementById('adm-colecoes-lista');
  if (!box) return;
  box.innerHTML = colecoesLivrosAdmin.map(c => `
    <label class="pp-chave">
      <span class="pp-item-ico">${escHtml(c.emoji)}</span>
      <span class="pp-chave-txt"><b>${escHtml(c.nome)}</b><span>${plural(Number(c.total || 0), 'livro', 'livros')}</span></span>
      <input type="checkbox" class="pp-liga" data-colecao="${escHtml(c.id)}" ${c.oculta ? '' : 'checked'} onchange="salvarColecoesAdmin(this)" />
    </label>`).join('');
}
async function salvarColecoesAdmin(chk) {
  const ocultas = Array.from(document.querySelectorAll('#adm-colecoes-lista input[data-colecao]'))
    .filter(i => !i.checked).map(i => i.dataset.colecao);
  try {
    const res = await fetch('/api/admin/livros/colecoes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ocultas })
    });
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) { showToast('🔒 Entre no painel com o PIN dos pais.'); }
    else if (d.ok) { showToast('📚 ' + (d.mensagem || 'Estante atualizada.')); }
    else { showToast('⚠️ ' + (d.mensagem || 'Não deu certo.')); }
  } catch (e) { showToast('⚠️ Não consegui salvar.'); }
  carregarLivrosAdmin();
}

async function carregarLivrosAdmin() {
  try {
    const res = await fetch('/api/livros?todos=1');
    const data = await res.json();
    if (Array.isArray(data.colecoes)) { colecoesLivrosAdmin = data.colecoes; desenharColecoesAdmin(); }
    const nomeColecao = id => (colecoesLivrosAdmin.find(x => x.id === (id || 'licoes')) || {}).nome || '';
    livrosAdminCache = data.livros || [];
    document.getElementById('admin-books-list').innerHTML = livrosAdminCache.map((b, i) => {
      const nossa = b.origem === 'ia_dinamica';
      const miolo = `<div class="pp-item-ico">${escHtml(b.cover_emoji || '📖')}</div>
        <div class="pp-item-txt"><b>${escHtml(b.title)}</b><span>${escHtml(nossa ? 'Criada por vocês' : nomeColecao(b.colecao))} · ${plural((b.pages || []).length, 'página', 'páginas')}</span></div>`;
      return nossa ? `<button type="button" class="pp-item pp-toque" onclick="abrirLivroAdmin(${i})">${miolo}<span class="pp-pontos" aria-hidden="true">⋯</span></button>`
        : `<div class="pp-item">${miolo}</div>`;
    }).join('') || '<div class="pp-vazio">Nenhum livro na estante.</div>';
    if (window.PainelApp) window.PainelApp.resumo('estante', plural(livrosAdminCache.length, 'livro', 'livros'));
  } catch (e) {}
}
let livrosAdminCache = [];
function abrirLivroAdmin(i) {
  const b = livrosAdminCache[i];
  if (!b) return;
  menuPais({ ico: b.cover_emoji || '📖', titulo: b.title, texto: b.moral || '', opcoes: [{ ico: '🗑️', texto: 'Apagar esta história', perigo: true, acao: () => excluirLivroAdmin(b.id) }] });
}

// A história é montada pelo próprio Nobi (biblioteca_livros.gerar_historia_ia), com o nome do cadastro
async function gerarLivroIaAdmin() {
  const btn = document.getElementById('btn-criar-historia');
  btn.disabled = true;
  try {
    const res = await fetch('/api/livros/gerar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tema: document.getElementById('adm-livro-tema').value, child_name: nomeDaCrianca() })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { showToast('⚠️ ' + (data.erro || 'Não consegui criar a história.')); return; }
    showToast(`✅ "${data.livro.title}" já está na estante.`);
    if (emTelaDeApp()) window.PainelApp.fecharTela('nova_hist');
    carregarLivrosAdmin();
  } catch (e) {
    showToast('⚠️ Sem conexão com o Nobi.');
  } finally {
    btn.disabled = false;
  }
}

async function excluirLivroAdmin(bookId) {
  if (!(await perguntarPais({ titulo: 'Apagar esta história?', texto: 'Ela some da estante da criança.', sim: '🗑️ Apagar', perigo: true }))) return;
  try {
    const res = await fetch('/api/livros/excluir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: bookId }) });
    const d = await res.json().catch(() => ({}));
    showToast(res.ok && d.ok ? 'História apagada.' : '⚠️ ' + (d.erro || 'Não consegui apagar.'));
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
  carregarLivrosAdmin();
}

let todosLogsAdmin = [];
let filtroLogAtual = 'TODOS';

async function carregarLogsAdmin() {
  const box = document.getElementById('admin-logs-container');
  if (!box) return;
  try {
    const data = await (await fetch('/api/admin/logs?limite=150')).json();
    todosLogsAdmin = Array.isArray(data.logs) ? data.logs : (Array.isArray(data) ? data : []);
    const quantos = nivel => todosLogsAdmin.filter(l => (l.nivel || '').toUpperCase() === nivel).length;
    const erros = quantos('ERRO');
    document.getElementById('diag-logs-erros').textContent = erros;
    document.getElementById('count-log-todos').textContent = todosLogsAdmin.length;
    document.getElementById('count-log-erro').textContent = erros;
    document.getElementById('count-log-alerta').textContent = quantos('ALERTA');
    document.getElementById('count-log-info').textContent = quantos('INFO');
    renderizarLogsAdmin();
    if (window.PainelApp) window.PainelApp.resumo('logs', erros ? plural(erros, 'erro', 'erros') : 'Nenhum erro');
  } catch (e) {
    box.innerHTML = '<div class="pp-aviso ruim">Não deu para ler os registros.</div>';
  }
}

function filtrarLogsAdmin(filtro) {
  filtroLogAtual = filtro;
  ['todos', 'erro', 'alerta', 'info'].forEach(f =>
    document.getElementById(`flt-log-${f}`).classList.toggle('active', f.toUpperCase() === filtro));
  renderizarLogsAdmin();
}

const NIVEIS_LOG = { ERRO: ['erro', 'Erro'], ALERTA: ['aviso', 'Aviso'] };
function renderizarLogsAdmin() {
  const box = document.getElementById('admin-logs-container');
  if (!box) return;
  const filtrados = filtroLogAtual === 'TODOS' ? todosLogsAdmin
    : todosLogsAdmin.filter(l => (l.nivel || '').toUpperCase() === filtroLogAtual);
  box.innerHTML = filtrados.length ? filtrados.map(l => {
    const [selo, nome] = NIVEIS_LOG[(l.nivel || '').toUpperCase()] || ['ok', 'Info'];
    return `<div class="pp-item pp-em-coluna">
      <div class="pp-cabeca"><span class="pp-selo ${selo}">${nome}</span><span class="pp-item-hora">${escHtml(horaDeCasa(l.data_hora))}</span></div>
      <div class="pp-item-txt"><b>${escHtml(l.mensagem || '')}</b><span>${escHtml(l.modulo || 'SISTEMA')}</span></div>
      ${l.detalhes ? `<details class="pp-mais"><summary>Detalhes</summary><div class="pp-dica pp-tecnico">${escHtml(l.detalhes)}</div></details>` : ''}
    </div>`;
  }).join('') : '<div class="pp-vazio">Nenhum registro aqui.</div>';
}

async function limparLogsAdmin() {
  if (!await perguntarPais({ titulo: 'Limpar os registros?', texto: 'Apaga só esta lista técnica.', sim: 'Limpar', perigo: true })) return;
  try {
    const d = await (await fetch('/api/admin/logs/limpar', { method: 'POST' })).json();
    showToast(d.mensagem || d.erro || 'Registros limpos.');
    carregarLogsAdmin();
  } catch (e) {
    showToast('Não deu para limpar os registros.');
  }
}

async function limparRecadosAdmin() {
  if (!await perguntarPais({ titulo: 'Apagar os recados?', texto: 'Apaga o histórico de recados da família guardado neste aparelho.', sim: 'Apagar', perigo: true })) return;
  try {
    const d = await (await fetch('/api/admin/mensagens/limpar', { method: 'POST' })).json();
    showToast(d.mensagem || d.erro || 'Recados apagados.');
    carregarRecados();
  } catch (e) {
    showToast('Não deu para apagar os recados.');
  }
}

function limparHistoricoTudoAdmin() {
  menuPais({
    ico: '🗑️', titulo: 'Apagar históricos',
    texto: 'Somem os registros, os recados, o histórico das moedas, os pedidos da loja e a linha do tempo. Não dá para desfazer.',
    opcoes: [
      { ico: '🧹', texto: 'Apagar e manter as moedas', perigo: true, acao: () => apagarHistoricos(false) },
      { ico: '💰', texto: 'Apagar e voltar para 10 moedas', perigo: true, acao: () => apagarHistoricos(true) }
    ]
  });
}

async function apagarHistoricos(zerarMoedas) {
  try {
    const d = await (await fetch('/api/admin/historico/limpar_tudo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetar_saldo: zerarMoedas })
    })).json();
    showToast(d.mensagem || d.erro || 'Históricos apagados.');
    carregarLogsAdmin();
    carregarRecados();
    carregarEstadoGeral(true);
  } catch (e) {
    showToast('Não deu para apagar os históricos.');
  }
}



// =========================================================================
// CONTROLE DE HARDWARE & ENERGIA (antiX Linux)
// =========================================================================

// =========================================================================
// PILAR 1: MISSÕES DE ROTINA & HÁBITOS (COM APROVAÇÃO E TRAVA DE TELA)
// =========================================================================
let missoesAdminCache = [];
let missoesAnterioresCache = [];
const missaoAdmin = id => missoesAdminCache.find(m => Number(m.id) === Number(id));
// Aviso de outro dia: vale as moedas daquele dia e não mexe na trava da tela (quem trava é a missão de hoje)
function linhaMissaoAnteriorAdmin(m) {
  const id = parseInt(m.id, 10) || 0;
  const dia = String(m.data_dia || '');
  const moedas = plural(Number(m.recompensa_moedas || 0), 'moeda', 'moedas');
  const quando = m.etiqueta_quando || 'Feita ontem';
  const hora = m.hora_sinalizada ? ` às ${escHtml(m.hora_sinalizada)}` : '';
  return `
    <div class="pp-item pp-em-coluna pp-espera" data-missao-anterior-dia="${escHtml(dia)}">
      <div class="pp-item-cab">
        <div class="pp-item-ico">${escHtml(m.icone || '⭐')}</div>
        <div class="pp-item-txt"><b>${escHtml(m.titulo)}</b><span>${escHtml(moedas)}</span><div class="pp-selos" style="margin-top:6px;"><span class="pp-selo aviso">${escHtml(quando)}${hora}</span></div></div>
      </div>
      <div class="pp-botoes">
        <button type="button" class="btn btn-success" onclick="aprovarMissaoAdmin(${id}, '${escHtml(dia)}')">✅ Aprovar</button>
        <button type="button" class="btn" onclick="reabrirMissaoAdmin(${id}, '${escHtml(dia)}')">Não aprovar</button>
      </div>
    </div>`;
}
function linhaMissaoAdmin(m) {
  const id = parseInt(m.id, 10) || 0;
  const moedas = plural(Number(m.recompensa_moedas || 0), 'moeda', 'moedas');
  const trava = m.trava_tela ? '<span class="pp-selo erro">🔒 Trava a tela</span>' : '';
  const cab = selo => `
    <div class="pp-item-ico">${escHtml(m.icone || '⭐')}</div>
    <div class="pp-item-txt"><b>${escHtml(m.titulo)}</b><span>${escHtml(moedas)}</span>${selo || trava ? `<div class="pp-selos" style="margin-top:6px;">${selo}${trava}</div>` : ''}</div>`;
  if (!m.cumprida && m.aguardando_aprovacao) {
    return `
      <div class="pp-item pp-em-coluna pp-espera">
        <div class="pp-item-cab">${cab(`<span class="pp-selo aviso">Disse "Já fiz!" às ${escHtml(m.hora_sinalizada || '')}</span>`)}</div>
        <div class="pp-botoes">
          <button type="button" class="btn btn-success" onclick="aprovarMissaoAdmin(${id}, '${escHtml(m.data_dia || '')}')">✅ Aprovar</button>
          <button type="button" class="btn" onclick="reabrirMissaoAdmin(${id})">↩️ Refazer</button>
        </div>
      </div>`;
  }
  return `
    <button type="button" class="pp-item pp-toque${m.cumprida ? ' pp-feita' : ''}" onclick="abrirMissaoAdmin(${id})">
      ${cab(m.cumprida ? `<span class="pp-selo ok">Feita às ${escHtml(m.hora_cumprida || '')}</span>` : '')}
      <span class="pp-pontos" aria-hidden="true">⋯</span>
    </button>`;
}
function desenharMissoesAdmin(missoes, anteriores) {
  missoesAdminCache = missoes || [];
  if (anteriores !== undefined) missoesAnterioresCache = anteriores || [];
  const total = missoesAdminCache.length;
  const feitas = missoesAdminCache.filter(m => m.cumprida).length;
  const esperaHoje = missoesAdminCache.filter(m => m.aguardando_aprovacao && !m.cumprida).length;
  const espera = esperaHoje + missoesAnterioresCache.length;
  const pTit = document.getElementById('missoes-feitas');
  if (!pTit) return;
  pTit.textContent = total ? `${feitas} de ${plural(total, 'feita', 'feitas')}` : 'Nenhuma missão';
  document.getElementById('missoes-resumo').textContent = !total && !missoesAnterioresCache.length ? 'Crie a primeira: a criança recebe um aviso na hora.'
    : espera ? `${espera === 1 ? 'Uma missão espera' : espera + ' missões esperam'} vocês aprovarem`
    : feitas === total ? 'Tudo feito por hoje!' : 'Amanhã a lista começa de novo.';
  document.getElementById('missoes-barra').style.width = (total ? Math.round(feitas / total * 100) : 0) + '%';
  // As que esperam os pais ficam em cima (primeiro as de hoje, que podem estar travando a tela); as feitas, embaixo
  const peso = m => m.cumprida ? 2 : m.aguardando_aprovacao ? 0 : 1;
  const lista = missoesAdminCache.slice().sort((a, b) => peso(a) - peso(b));
  const chaveRender = { lista, anteriores: missoesAnterioresCache };
  desenharSeMudou('missoes-admin-lista', chaveRender, () =>
    lista.slice(0, esperaHoje).map(linhaMissaoAdmin).join('') + missoesAnterioresCache.map(linhaMissaoAnteriorAdmin).join('')
      + lista.slice(esperaHoje).map(linhaMissaoAdmin).join(''));
}
function abrirMissaoAdmin(id) {
  const m = missaoAdmin(id);
  if (!m) return;
  menuPais({
    ico: m.icone || '⭐', titulo: m.titulo,
    texto: [m.descricao, plural(Number(m.recompensa_moedas || 0), 'moeda', 'moedas')].filter(Boolean).join(' · '),
    opcoes: [
      m.cumprida
        ? { ico: '↩️', texto: 'Pedir para fazer de novo', sub: 'A missão volta para a lista de hoje.', acao: () => reabrirMissaoAdmin(id) }
        : { ico: '✅', texto: 'Marcar como feita', sub: 'A criança ganha as moedas agora.', acao: () => aprovarMissaoAdmin(id) },
      m.trava_tela
        ? { ico: '🔓', texto: 'Não travar mais a tela', acao: () => alternarTravaMissaoAdmin(id, false) }
        : { ico: '🔒', texto: 'Travar a tela até vocês aprovarem', sub: 'Vale todo dia, enquanto a missão não for feita.', acao: () => alternarTravaMissaoAdmin(id, true) },
      { ico: '🗑️', texto: 'Apagar a missão', perigo: true, acao: () => excluirMissaoAdmin(id) }
    ]
  });
}
async function carregarMissoesAdmin() {
  try {
    const data = await (await fetch('/api/admin/missoes')).json();
    desenharMissoesAdmin(data.missoes || [], data.missoes_aguardando_anteriores || []);
  } catch (e) {
    if (!missoesAdminCache.length) document.getElementById('missoes-admin-lista').innerHTML = '<div class="pp-vazio">Não consegui carregar as missões. Confira a conexão.</div>';
  }
}

async function criarNovaMissaoAdmin() {
  const campo = id => document.getElementById(id);
  const titulo = campo('nova-missao-titulo').value.trim();
  const icone = campo('nova-missao-icone').value || '⭐';
  const figura = document.querySelector('[data-campo="nova-missao-icone"] [data-v="' + icone + '"]');
  const trava_tela = campo('nova-missao-trava').checked;
  if (!titulo) { showToast('Escreva o que a criança vai fazer.'); campo('nova-missao-titulo').focus(); return; }
  const botao = campo('btn-criar-missao');
  botao.disabled = true;
  try {
    const res = await fetch('/api/admin/missoes', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        titulo: titulo, descricao: campo('nova-missao-desc').value.trim(), icone: icone, trava_tela: trava_tela,
        recompensa_moedas: parseInt(campo('nova-missao-moedas').value, 10) || 10,
        categoria: (figura && figura.dataset.assunto) || 'Geral'
      })
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      showToast(trava_tela ? '🔒 Missão criada. A tela fica travada até vocês aprovarem.' : '✅ Missão criada. A criança já recebeu o aviso.');
      campo('nova-missao-titulo').value = '';
      campo('nova-missao-desc').value = '';
      campo('nova-missao-trava').checked = false;
      marcarEscolha('nova-missao-icone', '⭐');
      marcarEscolha('nova-missao-moedas', '10');
      if (window.PainelApp) window.PainelApp.fecharTela('nova_missao');
      carregarMissoesAdmin();
      carregarLinhaTempoAdmin();
    } else {
      showToast('⚠️ ' + (d.erro || 'Não consegui criar a missão.'));
    }
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
  botao.disabled = false;
}

async function aprovarMissaoAdmin(id, dataDia) {
  try {
    const payload = { missao_id: id };
    if (dataDia) payload.data_dia = dataDia;
    const res = await fetch('/api/admin/missoes/aprovar', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      const ganhou = d.recompensa ? ` ${aCrianca()} ganhou ${plural(d.recompensa, 'moeda', 'moedas')}.` : '';
      showToast(`🎉 Missão aprovada.${ganhou}${d.liberou_tela ? ' A tela foi liberada.' : ''}`);
      desenharMissoesAdmin(d.missoes || [], d.missoes_aguardando_anteriores || []);
      carregarEstadoGeral(true);
    } else {
      showToast('⚠️ ' + (d.erro || d.mensagem || 'Não consegui aprovar.'));
    }
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
}

async function reabrirMissaoAdmin(id, dataDia) {
  try {
    const payload = { missao_id: id };
    if (dataDia) payload.data_dia = dataDia;
    const res = await fetch('/api/admin/missoes/reabrir', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      showToast(dataDia ? 'O aviso saiu da lista, sem moedas.' : '↩️ A missão voltou para a lista de hoje.');
      desenharMissoesAdmin(d.missoes || [], d.missoes_aguardando_anteriores || []);
    }
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
}

async function alternarTravaMissaoAdmin(id, trava) {
  try {
    const res = await fetch('/api/admin/missoes/trava', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ missao_id: id, trava_tela: !!trava })
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      showToast(trava ? '🔒 A tela fica travada até vocês aprovarem esta missão.' : '🔓 Esta missão não trava mais a tela.');
      carregarMissoesAdmin();
    }
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
}

async function excluirMissaoAdmin(id) {
  const m = missaoAdmin(id);
  if (!(await perguntarPais({ titulo: 'Apagar esta missão?', texto: m ? m.titulo : '', sim: '🗑️ Apagar', perigo: true }))) return;
  try {
    const res = await fetch(`/api/admin/missoes/${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (d.ok) {
      showToast('Missão apagada.');
      carregarMissoesAdmin();
    }
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
}

// =========================================================================
// GALERIA: desenhos que a criança mandou da lousa
// =========================================================================
let galeriaAdminCache = [];
const dataCurta = s => { const p = String(s || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}` : ''; };
async function carregarArteAdmin() {
  try {
    const data = await (await fetch('/api/admin/arte')).json();
    const ehImagem = u => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || ''));
    galeriaAdminCache = (data.galeria || []).filter(a => ehImagem(a.imagem_base64));
    const chave = galeriaAdminCache.map(a => a.id);
    desenharSeMudou('galeria-arte-grid', chave, () => !galeriaAdminCache.length
      ? '<div class="pp-vazio">Nenhum desenho ainda. Quando a criança desenhar na lousa e tocar em <b>Mandar desenho</b>, ele aparece aqui.</div>'
      : galeriaAdminCache.map(a => `
        <button type="button" class="pp-foto" onclick="abrirDesenhoAdmin(${parseInt(a.id, 10) || 0})">
          <img src="${a.imagem_base64}" alt="" loading="lazy" />
          <b>${escHtml(a.titulo)}</b><span>${escHtml(dataCurta(a.data_dia))} às ${escHtml(a.hora)}</span>
        </button>`).join(''));
  } catch (e) {
    if (!galeriaAdminCache.length) document.getElementById('galeria-arte-grid').innerHTML = '<div class="pp-vazio">Não consegui carregar os desenhos. Confira a conexão.</div>';
  }
}
function abrirDesenhoAdmin(id) {
  const a = galeriaAdminCache.find(x => Number(x.id) === Number(id));
  if (!a) return;
  const tipo = a.imagem_base64.slice(11, a.imagem_base64.indexOf(';'));
  menuPais({
    titulo: a.titulo, texto: `${dataCurta(a.data_dia)} às ${a.hora}`, imagem: a.imagem_base64,
    opcoes: [
      { ico: '⬇️', texto: 'Baixar o desenho', acao: () => guardarImagemPais(`desenho-${a.data_dia}-${id}.${tipo === 'png' || tipo === 'webp' ? tipo : 'jpg'}`, a.imagem_base64) },
      { ico: '🗑️', texto: 'Apagar o desenho', perigo: true, acao: () => excluirArteAdmin(id) }
    ]
  });
}
async function excluirArteAdmin(id) {
  if (!(await perguntarPais({ titulo: 'Apagar este desenho?', texto: 'Ele some da galeria e não dá para voltar atrás.', sim: '🗑️ Apagar', perigo: true }))) return;
  try {
    const d = await (await fetch(`/api/admin/arte/${id}`, { method: 'DELETE' })).json();
    if (d.ok) { showToast('Desenho apagado.'); carregarArteAdmin(); }
  } catch (e) { showToast('⚠️ Sem conexão com o Nobi.'); }
}

// =========================================================================
// PILAR 4: LINHA DO TEMPO DIÁRIA
// =========================================================================
async function carregarLinhaTempoAdmin() {
  try {
    const data = await (await fetch('/api/admin/linha_tempo')).json();
    if (!data.ok) return;
    const eventos = data.eventos || [];
    desenharSeMudou('linha-tempo-lista', eventos, () => eventos.length ? eventos.map(ev => `
      <div class="pp-item">
        <div class="pp-item-ico">${escHtml(ev.icone || '🌟')}</div>
        <div class="pp-item-txt"><b>${escHtml(ev.titulo)}</b><span>${escHtml(ev.descricao || '')}</span></div>
        <div class="pp-item-hora">${escHtml(ev.hora)}</div>
      </div>`).join('') : '<div class="pp-vazio">Nada por enquanto. Missões, livros, desenhos e compras de hoje aparecem aqui.</div>');
    if (window.PainelApp) window.PainelApp.resumo('linha', eventos.length ? `${eventos[0].titulo} · ${eventos[0].hora}` : 'Nada por enquanto');
  } catch (e) {}
}

// =========================================================================
// WI-FI E HARDWARE REFORMULADOS
// =========================================================================
function mostrarRedeWifi(rede) {
  const ligada = !!(rede && rede.conectado);
  document.getElementById('hw-wifi-ativo-ssid').textContent = ligada ? rede.ssid : 'Sem Wi-Fi';
  document.getElementById('hw-wifi-ativo-detalhes').textContent = ligada
    ? ['Conectado', rede.signal && `sinal ${rede.signal}`, rede.security, rede.ip && `endereço ${rede.ip}`].filter(Boolean).join(' · ')
    : 'Toque em Procurar redes para conectar.';
  if (window.PainelApp) window.PainelApp.resumo('wifi', ligada ? `Conectado: ${rede.ssid}` : 'Sem Wi-Fi');
}

async function carregarStatusWifiAdmin(mostrarToast = false) {
  try {
    const rede = (await (await fetch('/api/admin/hardware/wifi/status')).json()).rede_conectada;
    mostrarRedeWifi(rede);
    if (mostrarToast) showToast(rede && rede.conectado ? `Conectado a ${rede.ssid}` : 'Nenhuma rede Wi-Fi conectada.');
  } catch (e) {
    document.getElementById('hw-wifi-ativo-ssid').textContent = 'Não deu para conferir';
  }
}

function mostrarVolume(d) {
  const tem = !!d && d.volume !== null && d.volume !== undefined;
  if (tem) document.getElementById('hw-volume-range').value = d.volume;
  document.getElementById('hw-volume-val').textContent = tem ? `${d.volume}%` : '—';
  document.getElementById('hw-volume-aviso').textContent = (d && d.erro) || '';
  if (window.PainelApp) window.PainelApp.resumo('volume', tem ? `${d.volume}%${d.mutado ? ' · sem som' : ''}` : 'Sem controle por aqui');
}

async function carregarHardwareAdmin() {
  carregarPlanoProAdmin();
  await carregarInfoSyncPais();
  if (_dispositivoAlvo === 'android') return; // Wi-Fi, volume e luz daqui são só do computador
  try { mostrarVolume(await (await fetch('/volume')).json()); } catch (e) {}
  carregarStatusWifiAdmin();
  if (!emTelaDeApp()) escanearWifiAdmin();
}

async function escanearWifiAdmin() {
  const lista = document.getElementById('hw-wifi-lista');
  lista.innerHTML = '<div class="pp-vazio">Procurando redes...</div>';
  try {
    const data = await (await fetch('/api/admin/hardware/wifi/scan')).json();
    mostrarRedeWifi(data.rede_conectada);
    const redes = data.redes || [];
    lista.innerHTML = redes.length ? redes.map(r => `
      <button type="button" class="pp-item pp-toque${r.conectado ? ' on' : ''}" data-ssid="${escHtml(r.ssid)}" ${r.conectado ? 'disabled' : 'onclick="conectarWifiPrompt(this.dataset.ssid)"'}>
        <span class="pp-item-ico">📶</span>
        <span class="pp-item-txt"><b>${escHtml(r.ssid)}</b><span>${escHtml([r.conectado && 'Conectada', r.signal && `sinal ${r.signal}`, r.security].filter(Boolean).join(' · ') || 'Toque para conectar')}</span></span>
      </button>`).join('') : '<div class="pp-vazio">Nenhuma rede encontrada.</div>';
  } catch (e) {
    lista.innerHTML = '<div class="pp-aviso ruim">Não deu para procurar redes.</div>';
  }
}

async function conectarWifiPrompt(ssid) {
  const senha = await perguntarPais({ titulo: `Senha da rede ${ssid}`, sim: 'Conectar', campo: { type: 'password', autocomplete: 'off', placeholder: 'Senha do Wi-Fi' } });
  if (senha === null) return;
  showToast(`Conectando em ${ssid}...`);
  try {
    const res = await fetch('/api/admin/hardware/wifi/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ssid, senha })
    });
    const d = await res.json();
    showToast(d.sucesso ? `✅ ${d.mensagem}` : (d.erro || 'Não deu para conectar.'));
    if (d.sucesso) escanearWifiAdmin();
  } catch (e) { showToast('Sem conexão com o aparelho.'); }
}

async function alterarVolumeAdmin(val) {
  document.getElementById('hw-volume-val').textContent = `${val}%`;
  try {
    mostrarVolume(await (await fetch('/volume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volume: parseInt(val, 10) })
    })).json());
  } catch (e) { showToast('Sem conexão com o aparelho.'); }
}

async function alternarMuteAdmin() {
  try {
    const d = await (await fetch('/volume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mute: true })
    })).json();
    mostrarVolume(d);
    if (d.sucesso !== false) showToast(d.mutado ? '🔇 Sem som' : '🔊 Com som');
  } catch (e) { showToast('Sem conexão com o aparelho.'); }
}

async function alterarBrilhoAdmin(val) {
  try {
    const d = await (await fetch('/api/admin/hardware/brilho', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brilho: parseFloat(val) })
    })).json();
    document.getElementById('hw-brilho-aviso').textContent = d.sucesso === false ? (d.erro || '') : '';
  } catch (e) {}
}

async function aplicarFiltroLuzAdmin(ativar) {
  try {
    const d = await (await fetch('/api/admin/hardware/filtro_luz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ativar })
    })).json();
    showToast(d.sucesso ? (ativar ? '🌙 Luz noturna ligada' : '☀️ Luz normal') : (d.erro || 'Não deu para mudar a luz.'));
  } catch (e) { showToast('Sem conexão com o aparelho.'); }
}

async function liberarKioskAdmin() {
  if (!await perguntarPais({ titulo: 'Liberar a área de trabalho?', texto: 'O modo criança fecha até o aparelho reiniciar.', sim: 'Liberar' })) return;
  try {
    const d = await (await fetch('/manutencao', { method: 'POST' })).json();
    showToast(d.sucesso ? d.mensagem : (d.erro || 'Não deu para liberar.'));
  } catch (e) { showToast('Sem conexão com o aparelho.'); }
}

async function dispararEnergiaAdmin(acao) {
  const verbo = acao === 'reboot' ? 'Reiniciar' : 'Desligar';
  if (!await perguntarPais({ titulo: `${verbo} o aparelho agora?`, sim: verbo, perigo: true })) return;
  try {
    const d = await (await fetch('/api/admin/hardware/energia', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao })
    })).json();
    showToast(d.sucesso ? (d.mensagem || `${verbo}...`) : (d.erro || 'Não deu certo.'));
  } catch (e) { showToast('Sem conexão com o aparelho.'); }
}


// ===== FAMÍLIA DE LONGE (familia_recados.py) =====
let familiaDados = null;
function conviteFamiliaTexto() {
  if (!familiaDados || !familiaDados.link || !familiaDados.chave) return '';
  const nome = nomeDaCrianca() || 'a criança';
  const oQue = familiaDados.chamadas_ligadas ? 'mandar recados (texto, áudio, vídeo e foto) e ligar para' : 'mandar recados (texto, áudio, vídeo e foto) para';
  return `Oi! Para ${oQue} ${nome}, abra ${familiaDados.link} e use a chave ${familiaDados.chave}. Na primeira vez, coloque seu nome e quem você é dele(a).`;
}
function renderFamiliaAdmin(d) {
  familiaDados = d;
  const link = document.getElementById('fam-link');
  if (!link) return;
  // os dois botões (vêm desligados de fábrica)
  document.getElementById('fam-recados').checked = !!d.recados_ligados;
  document.getElementById('fam-recados-txt').textContent = d.recados_ligados
    ? 'Ligado: quem tem a chave manda recados. O botão 💌 fica no lugar das moedas, na tela da criança.'
    : 'Desligado: ninguém de fora manda nada. Só os recados de vocês chegam.';
  const cham = document.getElementById('fam-chamadas');
  cham.checked = !!d.chamadas_ligadas;
  cham.disabled = !d.recados_ligados;
  document.getElementById('fam-chamadas-linha').classList.toggle('pp-apagada', !d.recados_ligados);
  document.getElementById('fam-chamadas-txt').textContent = !d.recados_ligados ? 'Ligue os recados primeiro.'
    : d.chamadas_ligadas ? 'Ligado: os parentes podem ligar e a criança atende.'
    : 'Desligado: os parentes só mandam recados.';
  mostrarEl('fam-ligado', d.recados_ligados);
  mostrarEl('fam-chamadas-extra', d.chamadas_ligadas);
  renderAparelhoFamilia(d);
  renderReleFamilia(d.rele || {});
  link.textContent = d.link || 'Só no Wi-Fi de casa';
  mostrarEl('fam-sem-dominio', !d.link);
  document.getElementById('fam-chave').textContent = d.chave || 'Entrada fechada';
  const pode = !!(d.link && d.chave);
  document.getElementById('fam-btn-convite').disabled = !pode;
  document.getElementById('fam-btn-whats').disabled = !pode;
  const agora = document.getElementById('fam-chamada-agora');
  if (d.chamada_agora) {
    agora.textContent = `📞 ${d.chamada_agora.nome}: ${d.chamada_agora.estado === 'tocando' ? 'tocando agora' : 'em chamada agora'} (${d.chamada_agora.tipo === 'video' ? 'vídeo' : 'voz'})`;
  }
  mostrarEl('fam-chamada-agora', !!d.chamada_agora);
  const lista = d.parentes || [];
  desenharSeMudou('fam-parentes', lista, () => lista.length ? lista.map(p => `
    <div class="pp-item pp-em-coluna">
      <div class="pp-item-cab">
        <div class="pp-item-ico">${escHtml(p.emoji)}</div>
        <div class="pp-item-txt"><b data-no-i18n>${escHtml(p.nome_exibicao)}</b><span>${escHtml(p.parentesco_rotulo)} · último acesso: ${escHtml(horaDeCasa(p.ultimo_acesso) || 'ainda não')}</span></div>
        ${p.bloqueado ? '<span class="pp-selo erro">Bloqueado</span>' : ''}
      </div>
      <div class="pp-botoes">
        <button type="button" class="btn btn-p" onclick="acaoParenteFamilia(${Number(p.id)}, '${p.bloqueado ? 'desbloquear' : 'bloquear'}')">${p.bloqueado ? '✅ Desbloquear' : '🚫 Bloquear'}</button>
        <button type="button" class="btn btn-p btn-perigo" onclick="acaoParenteFamilia(${Number(p.id)}, 'apagar')">🗑️ Apagar</button>
      </div>
    </div>`).join('') : '<div class="pp-vazio">Ninguém entrou ainda. Mande o convite para a família.</div>');
  if (window.PainelApp) {
    window.PainelApp.resumo('familia', !d.recados_ligados ? 'Desligado'
      : `${d.chamadas_ligadas ? 'Recados e chamadas ligados' : 'Recados ligados'} · ${plural(lista.length, 'parente', 'parentes')}`);
  }
}
// Câmera e microfone do celular da criança: quem libera são os pais, aqui. A tela da criança nunca pergunta.
function renderAparelhoFamilia(d) {
  const box = document.getElementById('fam-aparelho');
  if (!box) return;
  const ap = d.aparelho;
  box.textContent = '';
  const linha = document.createElement('div');
  const falta = ap ? [!ap.camera && 'a câmera', !ap.microfone && 'o microfone'].filter(Boolean) : null;
  if (!ap) linha.textContent = '📷 Câmera e microfone do celular da criança: ainda sem notícia. Abra o app da criança uma vez.';
  else if (!falta.length) linha.textContent = '✅ Câmera e microfone liberados no celular da criança.';
  else linha.textContent = `⚠️ Falta liberar ${falta.join(' e ')} no celular da criança. Sem câmera ela atende só com a voz; sem microfone, só escuta. Ela nunca vê pergunta sobre isso.`;
  box.appendChild(linha);
  if (ap && !falta.length) return;
  if (d.neste_aparelho) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-primary';
    b.textContent = '📷 Liberar câmera e microfone agora';
    b.onclick = liberarCameraMicrofoneFamilia;
    box.appendChild(b);
  } else {
    const dica = document.createElement('div');
    dica.className = 'pp-dica';
    dica.textContent = 'Para liberar, abra o Painel dos Pais no celular da criança e toque em "Liberar câmera e microfone". O celular vai perguntar: toque em Permitir.';
    box.appendChild(dica);
  }
}
async function liberarCameraMicrofoneFamilia() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showToast('Este aparelho não tem câmera ou microfone para chamadas.'); return; }
  let s = null;
  try { s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }); }
  catch (e) { try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e2) { s = null; } }
  if (s) s.getTracks().forEach(t => t.stop());
  const p = window.LumiPermissoes ? await window.LumiPermissoes.informar() : null;
  if (p && p.camera && p.microfone) showToast('✅ Câmera e microfone liberados para as chamadas.');
  else if (window.AndroidOS) showToast('Não ficou liberado. Dá para liberar depois nas Configurações do celular: Apps › Nobi Kids › Permissões.');
  else showToast('Não ficou liberado. Libere a câmera e o microfone deste site nas configurações do navegador.');
  carregarFamiliaAdmin();
}
function renderReleFamilia(r) {
  const st = document.getElementById('fam-rele-status');
  if (!st) return;
  if (r.ligado) {
    const quando = r.testado_em ? new Date(r.testado_em * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    st.textContent = `✅ Ponte ligada (chave …${r.fim_id}${quando ? ', testada em ' + quando : ''}). Ela só entra quando os dois celulares não se acham direto.`;
  } else {
    st.textContent = 'Ponte desligada. No Wi-Fi a chamada costuma funcionar sem ela. Na internet do chip, às vezes os dois celulares não se acham: aí a chamada precisa passar por uma ponte da Cloudflare, a mesma empresa do domínio.';
  }
  if (r.erro) st.textContent += ` ⚠️ ${r.erro}`;
  mostrarEl('fam-rele-como', !r.ligado);
  mostrarEl('fam-rele-botoes', r.ligado);
}
async function salvarReleFamilia() {
  const campo = document.getElementById('fam-rele-texto');
  const texto = (campo.value || '').trim();
  if (!texto) { showToast('Cole o ID e o segredo da chave.'); return; }
  const btn = document.getElementById('fam-rele-salvar');
  btn.disabled = true; btn.textContent = 'Testando com a Cloudflare...';
  const ok = await postFamiliaAdmin('/api/admin/familia/rele', { acao: 'salvar', texto });
  btn.disabled = false; btn.textContent = '💾 Salvar e testar';
  if (ok) { campo.value = ''; showToast('✅ Ponte ligada: a Cloudflare aceitou a chave.'); }
}
async function releFamilia(acao) {
  if (acao === 'remover' && !await perguntarPais({ titulo: 'Tirar a chave da ponte?', texto: 'Na internet do chip, algumas chamadas podem deixar de conectar.', sim: 'Tirar', perigo: true })) return;
  const ok = await postFamiliaAdmin('/api/admin/familia/rele', { acao });
  if (ok && acao === 'testar') showToast('✅ A Cloudflare respondeu: a ponte está funcionando.');
}
async function carregarFamiliaAdmin() {
  try {
    const r = await fetch('/api/admin/familia');
    if (!r.ok) return;
    const d = await r.json();
    // Painel aberto no próprio aparelho da criança: lê agora o que está liberado (sem perguntar nada)
    if (d.neste_aparelho && window.LumiPermissoes) {
      try { d.aparelho = Object.assign({}, d.aparelho || {}, await window.LumiPermissoes.informar()); } catch (e) {}
    }
    renderFamiliaAdmin(d);
  } catch (e) {}
}
async function postFamiliaAdmin(url, corpo) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
    const d = await r.json();
    if (r.ok && d.ok !== false) { renderFamiliaAdmin(d); return true; }
    showToast(d.erro || 'Não deu certo. Tente de novo.');
  } catch (e) { showToast('Sem conexão com o Nobi.'); }
  carregarFamiliaAdmin(); // volta os botões para o que vale de verdade
  return false;
}
async function definirRecadosFamilia(ligados) {
  if (!ligados && !await perguntarPais({ titulo: 'Desligar os recados da família?', texto: 'Ninguém de fora manda mais nada, as chamadas param e a criança deixa de ver os recados dos parentes. Dá para ligar de novo quando quiser.', sim: 'Desligar', perigo: true })) {
    document.getElementById('fam-recados').checked = true;
    return;
  }
  postFamiliaAdmin('/api/admin/familia/recados', { ligados });
}
async function trocarChaveFamilia(acao) {
  if (acao === 'desligar' && !await perguntarPais({ titulo: 'Fechar a entrada?', texto: 'Ninguém novo consegue entrar até você gerar uma chave nova. Quem já entrou continua.', sim: 'Fechar', perigo: true })) return;
  if (acao === 'nova' && familiaDados && familiaDados.chave && !await perguntarPais({ titulo: 'Gerar uma chave nova?', texto: 'A chave antiga para de funcionar para quem ainda não entrou.', sim: 'Gerar' })) return;
  postFamiliaAdmin('/api/admin/familia/chave', { acao });
}
async function definirChamadasFamilia(ligadas) {
  const ok = await postFamiliaAdmin('/api/admin/familia/chamadas', { ligadas });
  // ligou aqui no celular da criança: já pede câmera e microfone para os pais (a criança nunca vê essa pergunta)
  if (ok && ligadas && familiaDados && familiaDados.neste_aparelho) {
    const ap = familiaDados.aparelho || {};
    if (!ap.camera || !ap.microfone) liberarCameraMicrofoneFamilia();
  }
}
async function acaoParenteFamilia(id, acao) {
  if (acao === 'apagar' && !await perguntarPais({ titulo: 'Apagar este parente?', texto: 'Os recados dele também são apagados.', sim: 'Apagar', perigo: true })) return;
  postFamiliaAdmin('/api/admin/familia/parente', { id, acao });
}
async function copiarConviteFamilia() {
  const t = conviteFamiliaTexto();
  if (!t) return;
  copiarTexto(t, 'Convite copiado. Cole no grupo da família.');
}
function mandarConviteWhatsApp() {
  const t = conviteFamiliaTexto();
  if (t) abrirLink('https://wa.me/?text=' + encodeURIComponent(t));
}

// =========================================================================
// INSTRUÇÕES DE USO: pedidos por voz (voz_comandos.js) e idade dos jogos (jogos_dados.js)
// =========================================================================
function blocoInstrucao(tag, classe, texto) {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (texto) n.textContent = texto;
  return n;
}

function pintarPedidosPorVoz() {
  const caixa = document.getElementById('pp-voz-lista');
  const voz = window.NobiVoz;
  if (!caixa || !voz) return;
  const jogo = voz.jogoDeExemplo(adminConfig);
  caixa.textContent = '';
  voz.doIdioma().forEach(c => {
    const corpo = blocoInstrucao('div');
    corpo.appendChild(blocoInstrucao('b', '', `“${voz.frase(c.frase, jogo)}”`));
    const outras = (c.tambem || []).map(f => `“${voz.frase(f, jogo)}”`);
    if (outras.length) corpo.appendChild(blocoInstrucao('small', '', `${voz.texto('Também:')} ${outras.join(' · ')}`));
    corpo.appendChild(blocoInstrucao('span', '', voz.texto(c.pais)));
    const linha = blocoInstrucao('div', 'pp-pedido');
    linha.append(blocoInstrucao('span', 'pp-pedido-ico', c.emoji), corpo);
    caixa.appendChild(linha);
  });
}

// Os jogos de cada faixa de idade; quem escolhe o que a criança vê é a regra de jogos_dados.js
function pintarJogosPorIdade() {
  const caixa = document.getElementById('pp-idades');
  const voz = window.NobiVoz;
  const faixas = window.NOBI_FAIXAS || [];
  if (!caixa || !voz || !faixas.length) return;
  const jogos = (window.NOBI_CATEGORIAS || []).flatMap(c => c.itens).filter(i => !i.fixo);
  const idade = Number(adminConfig.child_age) || 0;
  const nomes = lista => {
    const d = blocoInstrucao('div', 'pp-tags');
    lista.forEach(i => d.appendChild(blocoInstrucao('span', 'pp-tag', `${i.emoji} ${voz.texto(i.nome)}`)));
    return d;
  };
  caixa.textContent = '';
  faixas.forEach(f => {
    const daCrianca = idade >= f.de && idade <= f.ate;
    const tem = campo => String(campo || '').split(' ').includes(f.id);
    const bloco = blocoInstrucao('div', 'pp-faixa' + (daCrianca ? ' pp-da-crianca' : ''));
    bloco.dataset.faixa = f.id;
    bloco.appendChild(blocoInstrucao('div', 'pp-sec', voz.texto(`${f.de} a ${f.ate} anos`) + (daCrianca ? ` · ${voz.texto('idade da criança')}` : '')));
    const indicados = jogos.filter(i => tem(i.serve));
    const quase = jogos.filter(i => tem(i.falta));
    bloco.appendChild(blocoInstrucao('div', 'pp-faixa-sub', voz.texto(indicados.length ? 'Indicados' : 'Ainda não há jogo feito para esta idade.')));
    if (indicados.length) bloco.appendChild(nomes(indicados));
    if (quase.length) bloco.append(blocoInstrucao('div', 'pp-faixa-sub', voz.texto('Já temos, mas falta um nível para essa idade')), nomes(quase));
    caixa.appendChild(bloco);
  });
  const diversao = jogos.filter(i => !i.serve && !i.falta);
  if (diversao.length) {
    const bloco = blocoInstrucao('div', 'pp-faixa');
    bloco.append(blocoInstrucao('div', 'pp-sec', voz.texto('Só diversão')), nomes(diversao));
    caixa.appendChild(bloco);
  }
}

function pintarInstrucoes() {
  pintarPedidosPorVoz();
  pintarJogosPorIdade();
}
pintarInstrucoes(); // se a configuração chegou antes deste arquivo


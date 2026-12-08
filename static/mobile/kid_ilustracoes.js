/*
 * 🎨 Ilustrações dos livros (celular)
 * Cada página vira uma cena: fundo desenhado em SVG + personagens (emojis) que a
 * criança toca para mexer, ouvir um som e, às vezes, uma falinha.
 *
 * cena = { fundo: 'campo', itens: [[emoji, x%, y%(base), tamanho, 'anim', 'fala?'], ...] }
 * Páginas sem cena (feitas pela IA ou pelos pais) ganham uma cena automática.
 * Feito para WebView antigo: sem :has, sem inset, sem unidades cq e sem ResizeObserver obrigatório.
 */
(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // Fundos (SVG 200x120, cortado para preencher a cena)
  // --------------------------------------------------------------------------
  let uid = 0;
  const grad = (id, cima, baixo) =>
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cima}"/><stop offset="1" stop-color="${baixo}"/></linearGradient></defs>`;
  const ceuDia = id => grad(id, '#38bdf8', '#bae6fd') + `<rect width="200" height="120" fill="url(#${id})"/>`;
  const sol = (x, y) => `<circle cx="${x}" cy="${y}" r="11" fill="#fde047"/><circle cx="${x}" cy="${y}" r="15" fill="#fde047" opacity="0.25"/>`;
  const nuvem = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s || 1})" fill="#fff" opacity="0.92"><circle cx="0" cy="0" r="6"/><circle cx="8" cy="-3" r="8"/><circle cx="17" cy="0" r="6"/><rect x="0" y="0" width="17" height="6"/></g>`;
  const morros = (c1, c2) => `<path d="M0 86 Q40 64 90 84 T200 80 V120 H0Z" fill="${c1}"/><path d="M0 96 Q60 82 120 96 T200 94 V120 H0Z" fill="${c2}"/>`;
  const estrelas = n => Array.from({ length: n }, (_, i) =>
    `<circle cx="${(i * 37 + 11) % 200}" cy="${(i * 23 + 7) % 70}" r="${i % 3 ? 0.8 : 1.3}" fill="#fff" opacity="${i % 2 ? 0.6 : 0.95}"/>`).join('');
  const arvore = (x, y, s, cor) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-2" y="-4" width="4" height="12" fill="#92400e"/><circle cx="0" cy="-10" r="9" fill="${cor || '#16a34a'}"/><circle cx="-6" cy="-6" r="6" fill="${cor || '#16a34a'}"/><circle cx="6" cy="-6" r="6" fill="${cor || '#16a34a'}"/></g>`;
  const pinheiro = (x, y, s, cor) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-1.5" y="0" width="3" height="6" fill="#78350f"/><path d="M0 -20 L9 0 H-9Z" fill="${cor || '#166534'}"/><path d="M0 -28 L7 -10 H-7Z" fill="${cor || '#166534'}"/></g>`;
  const flor = (x, y, c) => `<g transform="translate(${x} ${y})"><rect x="-0.4" y="0" width="0.8" height="5" fill="#15803d"/><circle cx="0" cy="0" r="1.8" fill="${c}"/><circle cx="0" cy="0" r="0.7" fill="#fde047"/></g>`;
  const ondas = (y, cor) => `<path d="M0 ${y} Q12.5 ${y - 4} 25 ${y} T50 ${y} T75 ${y} T100 ${y} T125 ${y} T150 ${y} T175 ${y} T200 ${y} V120 H0Z" fill="${cor}"/>`;
  const parede = (cor, rodape) => `<rect width="200" height="120" fill="${cor}"/><rect y="88" width="200" height="32" fill="${rodape}"/><rect y="86" width="200" height="3" fill="rgba(0,0,0,0.15)"/>`;
  const janela = (x, y, conteudo) => `<g transform="translate(${x} ${y})"><rect width="34" height="28" rx="2" fill="#7dd3fc"/>${conteudo || ''}<rect width="34" height="28" rx="2" fill="none" stroke="#f8fafc" stroke-width="2.5"/><path d="M17 0 V28 M0 14 H34" stroke="#f8fafc" stroke-width="2"/></g>`;
  const piso = cor => Array.from({ length: 9 }, (_, i) => `<path d="M${i * 25} 89 V120" stroke="${cor}" stroke-width="0.8"/>`).join('');

  const FUNDOS = {
    campo: id => ceuDia(id) + sol(170, 22) + nuvem(30, 24) + nuvem(110, 16, 0.8) + morros('#4ade80', '#22c55e') + flor(40, 104, '#f472b6') + flor(150, 108, '#facc15'),
    floresta: id => grad(id, '#7dd3fc', '#d9f99d') + `<rect width="200" height="120" fill="url(#${id})"/>` + nuvem(70, 20, 0.8) +
      pinheiro(14, 86, 1.6, '#15803d') + arvore(48, 84, 1.5, '#16a34a') + pinheiro(150, 88, 1.8, '#166534') + arvore(186, 86, 1.4, '#22c55e') +
      `<path d="M0 90 Q100 80 200 90 V120 H0Z" fill="#15803d"/><path d="M0 100 Q100 94 200 102 V120 H0Z" fill="#166534"/>`,
    noite: id => grad(id, '#0b1026', '#1e3a8a') + `<rect width="200" height="120" fill="url(#${id})"/>` + estrelas(26) +
      `<circle cx="164" cy="22" r="10" fill="#fef9c3"/><circle cx="160" cy="19" r="10" fill="#0f1a44" opacity="0.6"/>` + morros('#1e293b', '#0f172a'),
    ceu: id => ceuDia(id) + nuvem(20, 30) + nuvem(120, 20, 1.1) + nuvem(80, 70, 0.9) + nuvem(160, 84, 0.8),
    espaco: id => grad(id, '#020617', '#312e81') + `<rect width="200" height="120" fill="url(#${id})"/>` + estrelas(40) +
      `<circle cx="168" cy="96" r="16" fill="#a855f7" opacity="0.8"/><ellipse cx="168" cy="96" rx="24" ry="4" fill="none" stroke="#e9d5ff" stroke-width="1.2" opacity="0.7"/>`,
    mar: id => ceuDia(id) + sol(170, 20) + nuvem(40, 22) + ondas(76, '#0ea5e9') + ondas(88, '#0284c7') + ondas(102, '#0369a1'),
    praia: id => ceuDia(id) + sol(30, 20) + nuvem(120, 20) + ondas(72, '#0ea5e9') + `<path d="M0 92 Q100 80 200 88 V120 H0Z" fill="#fde68a"/>` +
      `<circle cx="160" cy="108" r="1.5" fill="#f59e0b"/><circle cx="60" cy="112" r="1.2" fill="#f59e0b"/>`,
    fundo_mar: id => grad(id, '#0ea5e9', '#082f49') + `<rect width="200" height="120" fill="url(#${id})"/>` +
      [20, 60, 120, 175].map((x, i) => `<path d="M${x} 120 Q${x - 5} ${104 - i * 2} ${x} ${92 - i * 3} Q${x + 5} ${80 - i * 2} ${x} ${70 - i}" stroke="#22c55e" stroke-width="2.5" fill="none"/>`).join('') +
      [30, 90, 150].map((x, i) => `<circle cx="${x}" cy="${30 + i * 12}" r="${2 + i}" fill="none" stroke="#e0f2fe" stroke-width="0.8" opacity="0.7"/>`).join('') +
      `<path d="M0 110 Q100 100 200 112 V120 H0Z" fill="#fde68a" opacity="0.7"/>`,
    rio: id => ceuDia(id) + sol(30, 20) + nuvem(130, 18) + `<path d="M0 80 Q60 70 120 80 T200 76 V120 H0Z" fill="#4ade80"/>` +
      `<path d="M0 92 Q50 84 100 94 T200 90 V106 Q150 112 100 104 T0 108Z" fill="#38bdf8"/>` + `<path d="M0 108 Q100 102 200 106 V120 H0Z" fill="#22c55e"/>`,
    casa: () => parede('#fde68a', '#b45309') + piso('#92400e') + janela(30, 24, `<circle cx="26" cy="7" r="4" fill="#fde047"/>`) +
      `<rect x="130" y="40" width="22" height="28" rx="2" fill="#f472b6" opacity="0.6"/><rect x="133" y="43" width="16" height="22" fill="#fff" opacity="0.5"/>` +
      `<ellipse cx="100" cy="110" rx="48" ry="6" fill="#ef4444" opacity="0.45"/>`,
    quarto: () => parede('#312e81', '#4338ca') + piso('#3730a3') + janela(140, 22, `<rect width="34" height="28" fill="#0b1026"/><circle cx="12" cy="9" r="4" fill="#fef9c3"/>`) +
      estrelas(8).replace(/fill="#fff"/g, 'fill="#c7d2fe"') + `<ellipse cx="100" cy="110" rx="50" ry="6" fill="#a78bfa" opacity="0.35"/>`,
    cozinha: () => parede('#ecfccb', '#a16207') + Array.from({ length: 10 }, (_, i) => `<rect x="${i * 20 + 2}" y="54" width="16" height="12" fill="#bef264" opacity="0.6"/>`).join('') +
      `<rect y="66" width="200" height="22" fill="#78350f"/><rect y="66" width="200" height="4" fill="#a16207"/>` + janela(150, 14),
    banheiro: () => parede('#e0f2fe', '#7dd3fc') + Array.from({ length: 50 }, (_, i) => `<rect x="${(i % 10) * 20 + 1}" y="${Math.floor(i / 10) * 18 + 1}" width="18" height="16" fill="#bae6fd" opacity="0.7"/>`).join('') +
      `<rect x="10" y="14" width="30" height="36" rx="10" fill="#f8fafc" opacity="0.85"/>`,
    escola: () => parede('#fef3c7', '#d97706') + piso('#b45309') +
      `<rect x="54" y="14" width="92" height="50" rx="3" fill="#166534" stroke="#92400e" stroke-width="3"/>` +
      `<text x="64" y="36" font-size="12" fill="#f0fdf4" font-family="sans-serif">A B C</text><text x="104" y="54" font-size="11" fill="#fef08a" font-family="sans-serif">1 2 3</text>` +
      janela(160, 22) + `<rect x="8" y="30" width="30" height="40" fill="#f87171" opacity="0.4"/><rect x="12" y="34" width="22" height="6" fill="#fff" opacity="0.6"/>`,
    patio: id => ceuDia(id) + sol(30, 18) + nuvem(120, 16) +
      `<rect x="120" y="36" width="70" height="50" fill="#f97316"/><path d="M114 38 L155 14 L196 38Z" fill="#dc2626"/><rect x="148" y="62" width="14" height="24" fill="#7c2d12"/>` +
      `<rect x="126" y="46" width="12" height="10" fill="#bae6fd"/><rect x="172" y="46" width="12" height="10" fill="#bae6fd"/>` +
      `<rect y="80" width="200" height="40" fill="#86efac"/>` + Array.from({ length: 12 }, (_, i) => `<rect x="${i * 10 + 2}" y="70" width="3" height="16" fill="#fff"/>`).join('') + `<rect x="0" y="74" width="118" height="2" fill="#fff"/>`,
    cidade: id => ceuDia(id) + sol(176, 18) + [[6, 40, 26, '#94a3b8'], [34, 28, 22, '#64748b'], [58, 46, 30, '#a8a29e'], [92, 34, 24, '#78716c'], [118, 50, 28, '#94a3b8'], [148, 30, 22, '#64748b'], [172, 44, 26, '#a8a29e']]
      .map(([x, y, w, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${90 - y}" fill="${c}"/>` +
        Array.from({ length: 3 }, (_, k) => `<rect x="${x + 4 + k * 7}" y="${y + 6}" width="4" height="5" fill="#fef9c3" opacity="0.8"/>`).join('')).join('') +
      `<rect y="88" width="200" height="32" fill="#d6d3d1"/><rect y="88" width="200" height="3" fill="#a8a29e"/>`,
    deserto: id => grad(id, '#fdba74', '#fef3c7') + `<rect width="200" height="120" fill="url(#${id})"/>` + sol(160, 24) +
      `<path d="M0 84 Q50 66 100 82 T200 78 V120 H0Z" fill="#fbbf24"/><path d="M0 98 Q70 86 140 98 T200 96 V120 H0Z" fill="#f59e0b"/>` +
      `<g transform="translate(34 80)"><rect x="-1.5" y="-16" width="3" height="16" fill="#15803d"/><rect x="-6" y="-12" width="2" height="7" fill="#15803d"/><rect x="4" y="-10" width="2" height="6" fill="#15803d"/></g>`,
    chuva: id => grad(id, '#64748b', '#cbd5e1') + `<rect width="200" height="120" fill="url(#${id})"/>` + nuvem(10, 20, 1.4).replace('#fff', '#94a3b8') + nuvem(110, 14, 1.6).replace('#fff', '#94a3b8') +
      Array.from({ length: 26 }, (_, i) => `<path class="ki-gota" d="M${(i * 41) % 200} ${(i * 17) % 80 + 30} l-2 6" stroke="#e0f2fe" stroke-width="1" stroke-linecap="round"/>`).join('') +
      morros('#65a30d', '#4d7c0f'),
    tempestade: id => grad(id, '#1e293b', '#475569') + `<rect width="200" height="120" fill="url(#${id})"/>` + nuvem(10, 16, 1.6).replace('#fff', '#334155') + nuvem(120, 12, 1.8).replace('#fff', '#334155') +
      Array.from({ length: 22 }, (_, i) => `<path class="ki-gota" d="M${(i * 43) % 200} ${(i * 19) % 60 + 26} l-3 7" stroke="#cbd5e1" stroke-width="1" stroke-linecap="round"/>`).join('') +
      ondas(80, '#1d4ed8') + ondas(92, '#1e40af') + ondas(106, '#1e3a8a'),
    neve: id => grad(id, '#cbd5e1', '#f1f5f9') + `<rect width="200" height="120" fill="url(#${id})"/>` +
      pinheiro(30, 84, 1.6, '#14532d') + pinheiro(170, 86, 1.4, '#14532d') + `<path d="M0 84 Q100 72 200 84 V120 H0Z" fill="#fff"/>` +
      Array.from({ length: 30 }, (_, i) => `<circle class="ki-neve" cx="${(i * 29) % 200}" cy="${(i * 13) % 80}" r="1" fill="#fff"/>`).join(''),
    montanha: id => ceuDia(id) + sol(30, 20) + `<path d="M10 96 L70 30 L130 96Z" fill="#78716c"/><path d="M58 44 L70 30 L82 44 L74 40 L66 46Z" fill="#fff"/>` +
      `<path d="M90 96 L150 22 L210 96Z" fill="#a8a29e"/><path d="M138 36 L150 22 L162 36 L154 32 L146 38Z" fill="#fff"/>` +
      `<path d="M0 90 Q100 80 200 92 V120 H0Z" fill="#65a30d"/>`,
    jardim: id => ceuDia(id) + sol(170, 20) + nuvem(40, 22, 0.9) + `<path d="M0 84 Q100 76 200 84 V120 H0Z" fill="#4ade80"/>` +
      Array.from({ length: 14 }, (_, i) => flor(8 + i * 14, 92 + (i % 3) * 7, ['#f472b6', '#facc15', '#a78bfa', '#fb7185'][i % 4])).join(''),
    cova: () => `<rect width="200" height="120" fill="#292524"/><path d="M-10 120 V60 Q100 -10 210 60 V120Z" fill="#57534e"/><path d="M10 120 V70 Q100 10 190 70 V120Z" fill="#44403c"/>` +
      `<ellipse cx="100" cy="112" rx="90" ry="10" fill="#78716c"/><circle cx="40" cy="70" r="2" fill="#a8a29e"/><circle cx="160" cy="76" r="3" fill="#a8a29e"/>` +
      `<rect x="88" y="0" width="24" height="10" fill="#fde68a" opacity="0.5"/>`,
    estabulo: () => `<rect width="200" height="120" fill="#78350f"/>` + Array.from({ length: 10 }, (_, i) => `<rect x="${i * 20}" y="0" width="19" height="90" fill="#92400e"/>`).join('') +
      `<path d="M0 10 H200" stroke="#451a03" stroke-width="4"/><path d="M0 0 L200 90" stroke="#451a03" stroke-width="3" opacity="0.5"/>` +
      janela(140, 18, `<rect width="34" height="28" fill="#0b1026"/><path d="M17 6 l2 5 h5 l-4 3 l2 5 l-5 -3 l-5 3 l2 -5 l-4 -3 h5z" fill="#fde047"/>`) +
      `<rect y="90" width="200" height="30" fill="#ca8a04"/>` + Array.from({ length: 30 }, (_, i) => `<path d="M${(i * 7) % 200} ${94 + (i % 4) * 6} l4 -3" stroke="#fde047" stroke-width="0.8"/>`).join(''),
    lab: () => `<rect width="200" height="120" fill="#0f172a"/>` + Array.from({ length: 11 }, (_, i) => `<path d="M${i * 20} 0 V120 M0 ${i * 12} H200" stroke="#1e3a5f" stroke-width="0.5"/>`).join('') +
      `<rect x="10" y="20" width="40" height="26" rx="2" fill="#0e7490" opacity="0.6"/><path d="M14 38 l8 -8 l6 5 l10 -12 l8 6" stroke="#67e8f9" fill="none" stroke-width="1.2"/>` +
      `<rect x="150" y="16" width="38" height="30" rx="2" fill="#0e7490" opacity="0.5"/><circle cx="169" cy="31" r="9" fill="none" stroke="#22d3ee" stroke-width="1.2"/>` +
      `<rect y="88" width="200" height="32" fill="#1e293b"/><rect y="88" width="200" height="2" fill="#22d3ee" opacity="0.6"/>`
  };

  function svgFundo(nome) {
    const f = FUNDOS[nome] || FUNDOS.campo;
    uid++;
    return `<svg class="ki-fundo" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${f('kig' + uid)}</svg>`;
  }

  // --------------------------------------------------------------------------
  // Cena automática para páginas sem ilustração (IA ou pais)
  // --------------------------------------------------------------------------
  const PISTAS = [
    [/noite|lua|estrela|dormir|sono|sonh/i, 'noite'], [/espaço|planeta|foguete|galáxia/i, 'espaco'],
    [/chuva|chove|poça/i, 'chuva'], [/tempestade|trovão|raio/i, 'tempestade'], [/neve|frio|inverno/i, 'neve'],
    [/fundo do mar|peixe|baleia/i, 'fundo_mar'], [/praia|areia/i, 'praia'], [/mar|barco|navio|onda/i, 'mar'],
    [/rio|lago|ponte/i, 'rio'], [/floresta|bosque|mata|árvore/i, 'floresta'], [/montanha|morro/i, 'montanha'],
    [/flor|jardim|borboleta/i, 'jardim'], [/escola|professor|sala de aula|recreio/i, 'escola'],
    [/cozinha|comida|prato|bolo|almoço|jantar/i, 'cozinha'], [/dente|escova|banho|banheiro/i, 'banheiro'],
    [/quarto|cama/i, 'quarto'], [/casa|sala/i, 'casa'], [/cidade|rua/i, 'cidade'], [/deserto|camelo/i, 'deserto'],
    [/robô|laboratório|invent|cientista/i, 'lab'], [/céu|nuvem|voar|pássaro|passarinho/i, 'ceu']
  ];

  // Separa "🐷🌾" em ["🐷","🌾"] mantendo juntos os emojis com ZWJ, tons de pele e variações
  function separarEmojis(txt) {
    const cps = Array.from(String(txt || ''));
    const saida = [];
    for (let i = 0; i < cps.length; i++) {
      const c = cps[i];
      const cod = c.codePointAt(0);
      const junta = cod === 0xFE0F || cod === 0x200D || (cod >= 0x1F3FB && cod <= 0x1F3FF) || cod === 0x20E3;
      if (saida.length && (junta || (cps[i - 1] && cps[i - 1].codePointAt(0) === 0x200D))) saida[saida.length - 1] += c;
      else if (!/\s/.test(c)) saida.push(c);
    }
    return saida;
  }

  function cenaAutomatica(pagina, livro) {
    const texto = (pagina && pagina.text) || '';
    let fundo = 'campo';
    for (const [re, f] of PISTAS) { if (re.test(texto)) { fundo = f; break; } }
    // SCENE_ICONS é uma constante global do HUD (não fica em window)
    const mapa = (typeof SCENE_ICONS !== 'undefined' && SCENE_ICONS) || window.SCENE_ICONS || {};
    const fonte = (pagina && (pagina.emoji || mapa[pagina.scene])) || (livro && livro.cover_emoji) || '📖';
    const emojis = separarEmojis(fonte).slice(0, 3);
    const lugares = emojis.length === 1 ? [[50, 90, 1.6]] : emojis.length === 2 ? [[38, 90, 1.4], [68, 70, 0.9]] : [[50, 90, 1.4], [24, 62, 0.8], [78, 56, 0.8]];
    return {
      fundo,
      itens: emojis.map((e, i) => [e, lugares[i][0], lugares[i][1], lugares[i][2], i === 0 ? 'balanca' : 'flutua'])
    };
  }

  function cenaDaPagina(pagina, livro) {
    const c = pagina && pagina.cena;
    if (c && typeof c === 'object' && Array.isArray(c.itens)) return c;
    return cenaAutomatica(pagina, livro);
  }

  // --------------------------------------------------------------------------
  // Desenho e toque
  // --------------------------------------------------------------------------
  const ANIMS = ['pula', 'balanca', 'flutua', 'gira', 'pisca', 'treme', 'anda'];
  const num = (v, min, max, pad) => { const n = Number(v); return isFinite(n) ? Math.max(min, Math.min(max, n)) : pad; };

  function tocarSom(i) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = tocarSom.ctx || (tocarSom.ctx = new Ctx());
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      const notas = [523, 587, 659, 784, 880, 988];
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(notas[i % notas.length], ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(notas[i % notas.length] * 1.5, ctx.currentTime + 0.12);
      g.gain.setValueAtTime(0.18, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.26);
    } catch (e) {}
  }

  // Ajusta o tamanho dos personagens à cena: 1.0 = 1/4 da altura, sem passar de 1/5 da largura
  // (em pé, a cena fica alta e estreita e os personagens não podem se espremer)
  function ajustar(el) {
    const h = el.clientHeight || el.offsetHeight;
    const w = el.clientWidth || el.offsetWidth;
    if (h > 0 && w > 0) el.style.fontSize = Math.round(Math.min(h * 0.25, w * 0.2)) + 'px';
  }
  let vigiando = false;
  function vigiarTamanho() {
    if (vigiando) return;
    vigiando = true;
    window.addEventListener('resize', () => {
      const cenas = document.querySelectorAll('.ki-cena');
      for (let i = 0; i < cenas.length; i++) ajustar(cenas[i]);
    });
  }

  /**
   * Desenha a cena dentro de "alvo".
   * opts.aoTocar(item, indice) — chamada quando a criança toca num personagem
   * opts.podeTocar() — devolve false para ignorar o toque (ex.: estava arrastando para virar a página)
   * opts.mini — capa da estante: sem toques
   */
  function desenhar(alvo, cena, opts) {
    opts = opts || {};
    const c = cena || cenaAutomatica(null, null);
    const div = document.createElement('div');
    div.className = 'ki-cena' + (opts.mini ? ' ki-mini' : '');
    div.setAttribute('data-fundo', String(c.fundo || 'campo'));
    div.innerHTML = svgFundo(c.fundo);
    (c.itens || []).slice(0, 8).forEach((it, i) => {
      if (!Array.isArray(it) || !it[0]) return;
      const x = num(it[1], 0, 100, 50), y = num(it[2], 0, 100, 90), tam = num(it[3], 0.2, 3, 1);
      const anims = String(it[4] || '').split(/\s+/);
      const anim = anims.find(a => ANIMS.indexOf(a) >= 0);
      const vira = anims.indexOf('vira') >= 0;
      const fora = document.createElement(opts.mini ? 'span' : 'button');
      if (!opts.mini) { fora.type = 'button'; fora.setAttribute('aria-label', it[5] ? String(it[5]) : 'Personagem'); }
      fora.className = 'ki-item';
      fora.style.left = x + '%';
      fora.style.top = y + '%';
      fora.style.fontSize = tam + 'em';
      fora.style.zIndex = String(Math.round(y));
      // camadas: posição > toque > espelho > animação parada (cada uma com seu transform)
      const toque = document.createElement('span');
      toque.className = 'ki-toque';
      const espelho = document.createElement('span');
      espelho.className = 'ki-espelho' + (vira ? ' ki-vira' : '');
      const dentro = document.createElement('span');
      dentro.className = 'ki-emoji' + (anim && !opts.mini ? ' ki-' + anim : '');
      dentro.style.animationDelay = (i * 0.37 % 1.4).toFixed(2) + 's';
      dentro.textContent = String(it[0]);
      espelho.appendChild(dentro);
      toque.appendChild(espelho);
      fora.appendChild(toque);
      if (!opts.mini) {
        fora.addEventListener('click', ev => {
          ev.stopPropagation();
          if (opts.podeTocar && !opts.podeTocar()) return;
          toque.classList.remove('ki-tocado');
          void toque.offsetWidth;
          toque.classList.add('ki-tocado');
          const dica = alvo.querySelector('.ki-dica');
          if (dica) dica.parentNode.removeChild(dica);
          tocarSom(i);
          try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
          if (opts.aoTocar) opts.aoTocar(it, i);
        });
      }
      div.appendChild(fora);
    });
    if (opts.dica && !opts.mini) {
      const primeiro = (c.itens || []).find(it => Array.isArray(it) && it[0]);
      if (primeiro) {
        const mao = document.createElement('span');
        mao.className = 'ki-dica';
        mao.setAttribute('aria-hidden', 'true');
        mao.textContent = '👆';
        mao.style.left = num(primeiro[1], 0, 100, 50) + '%';
        mao.style.top = num(primeiro[2], 0, 100, 90) + '%';
        div.appendChild(mao);
      }
    }
    alvo.innerHTML = '';
    alvo.appendChild(div);
    ajustar(div);
    // Algumas telas só têm tamanho depois de entrar na página
    setTimeout(() => ajustar(div), 60);
    vigiarTamanho();
    return div;
  }

  window.KidIlustracao = { desenhar, cenaDaPagina, cenaAutomatica, separarEmojis, FUNDOS: Object.keys(FUNDOS) };
})();

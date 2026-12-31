/*
 * Jogos de números por idade (docs/JOGOS_POR_IDADE.md). 6 a 8 anos: Tabuada, Onde Fica? (reta), Dezenas e
 * Mercadinho. 9 a 12 anos: Frações, Cálculo Mental, Porcentagem, Medidas e Mesada.
 */
(function () {
  'use strict';
  const Id = window.KidIdade;
  if (!Id) return;
  const K = window.KidGames;
  const M = K.motor;
  const { abrirQuiz, embaralhar, sortear, escolher, tom } = M;
  const entre = Id.entre;
  const opNumero = x => ({ id: x, nome: String(x), classe: 'kg-num', html: `<span class="kg-digit">${x}</span>` });
  // três números parecidos com a resposta (sem repetir, sem negativos)
  const parecidos = (r, ideias) => sortear([...new Set(ideias)].filter(x => x >= 0 && x !== r), 3);

  // ======================================================================
  // ✖️ TABUADA (6 a 8: 2, 3, 5 e 10; 9 a 12: até 12)
  // ======================================================================
  K.registrar('tabuada', () => {
    const grande = Id.faixa('6-8') === '9-12';
    const fatores = grande ? [[3, 4, 6], [7, 8, 9], [6, 7, 8, 9, 11, 12]] : [[2, 10], [2, 5], [2, 3, 5, 10]];
    let ultima = '';
    abrirQuiz({
      titulo: '✖️ Tabuada', nomeJogo: 'Tabuada', idFase: grande ? 'Tabuada9' : 'Tabuada', fases: 3, rodadas: 6,
      rodada: (i, nivel) => {
        let a, b;
        do { a = escolher(fatores[nivel]); b = entre(2, grande ? 12 : 10); } while (`${a}x${b}` === ultima);
        ultima = `${a}x${b}`;
        const r = a * b;
        // na primeira fase dos menores, as bolinhas mostram o que é "3 vezes 4"
        const bolinhas = !grande && !nivel && r <= 30 ? `<div class="kj-bolinhas" style="--c:${b}">${'<i></i>'.repeat(r)}</div>` : '';
        return {
          fala: `Quanto é ${a} vezes ${b}?`, elogio: `Isso! ${a} vezes ${b} é ${r}!`,
          prompt: `<div class="kj-conta"><b data-no-i18n>${a} × ${b}</b>${bolinhas}</div>`,
          certa: r, cols: 2,
          opcoes: embaralhar([r, ...parecidos(r, [r + a, r - a, r + b, r - b, r + 1, r - 1, r + 10, a + b])]).map(opNumero)
        };
      }
    });
  });

  // ======================================================================
  // 📏 ONDE FICA? — a criança toca na reta onde mora o número
  // ======================================================================
  const RETAS = [
    { max: 10, folga: 0.6, traco: 1, rotulos: [0, 5, 10] },
    { max: 20, folga: 1.2, traco: 1, rotulos: [0, 10, 20] },
    { max: 100, folga: 6, traco: 10, rotulos: [0, 50, 100] }
  ];
  let retaUsados = [];
  K.registrar('reta', Id.rodadas({
    titulo: '📏 Onde Fica?', nomeJogo: 'Onde Fica', fases: 3,
    montar(j) {
      const R = RETAS[j.nivel];
      if (!j.rodada) retaUsados = [];
      let alvo;
      do { alvo = entre(1, R.max - 1); } while (R.rotulos.includes(alvo) || retaUsados.includes(alvo));
      retaUsados.push(alvo);
      let erros = 0;
      const em = v => `left:${(v / R.max) * 100}%`;
      const tracos = Array.from({ length: R.max / R.traco + 1 }, (_, k) => `<i class="kj-traco" style="${em(k * R.traco)}"></i>`).join('');
      j.palco.innerHTML = `
        <div class="kj-destaque"><b class="kj-alvo" data-no-i18n>${alvo}</b></div>
        <div class="kj-reta-caixa">
          <div class="kj-reta" data-max="${R.max}" data-alvo="${alvo}">
            <div class="kj-reta-linha"></div>
            ${tracos}
            ${R.rotulos.map(v => `<b class="kj-rotulo" data-no-i18n style="${em(v)}">${v}</b>`).join('')}
            <span class="kj-reta-marca" hidden>📍</span>
            <span class="kj-reta-certa" style="${em(alvo)}" hidden></span>
          </div>
        </div>
        <div class="kj-lado" aria-live="polite"></div>`;
      const reta = j.palco.querySelector('.kj-reta'), marca = j.palco.querySelector('.kj-reta-marca');
      const lado = j.palco.querySelector('.kj-lado');
      reta.addEventListener('click', e => {
        if (j.travado()) return;
        const caixa = reta.getBoundingClientRect();
        const v = Math.max(0, Math.min(R.max, ((e.clientX - caixa.left) / caixa.width) * R.max));
        marca.style.left = `${(v / R.max) * 100}%`;
        marca.hidden = false;
        if (Math.abs(v - alvo) <= R.folga) { lado.textContent = '✅'; j.acertou(`Isso! Aí fica o ${alvo}!`); return; }
        erros++;
        lado.textContent = v < alvo ? '➡️' : '⬅️';
        j.errou(null, v < alvo ? 'Mais para a direita!' : 'Mais para a esquerda!');
        if (erros >= 2) j.palco.querySelector('.kj-reta-certa').hidden = false;
      });
      j.dizer(`Onde fica o número ${alvo}?`);
    }
  }));

  // ======================================================================
  // 🧱 DEZENAS E UNIDADES: barras de dez e quadradinhos soltos
  // ======================================================================
  const BARRA = '<span class="kj-barra">' + '<i></i>'.repeat(10) + '</span>';
  const material = (d, u) => `<div class="kj-mat">${BARRA.repeat(d)}<span class="kj-soltos">${'<i></i>'.repeat(u)}</span></div>`;
  K.registrar('dezenas', Id.rodadas({
    titulo: '🧱 Dezenas', nomeJogo: 'Dezenas', fases: 3,
    montar(j) {
      const n = entre(11, [39, 59, 99][j.nivel]);
      if (j.nivel === 1) { // montar o número
        let d = 0, u = 0;
        j.palco.innerHTML = `
          <div class="kj-destaque"><b class="kj-alvo" data-no-i18n>${n}</b></div>
          <div class="kj-bancada" data-alvo="${n}"></div>
          <div class="kj-linha">
            <button type="button" class="kj-btn kj-mais" data-v="10" aria-label="Mais dez">➕ ${BARRA}</button>
            <button type="button" class="kj-btn kj-mais" data-v="1" aria-label="Mais um">➕ <span class="kj-soltos"><i></i></span></button>
            <button type="button" class="kj-btn kj-ok" aria-label="Pronto">✅</button>
          </div>`;
        const bancada = j.palco.querySelector('.kj-bancada');
        const desenhar = () => { bancada.innerHTML = material(d, u); };
        bancada.addEventListener('click', e => { // toque numa peça para tirar
          if (j.travado()) return;
          if (e.target.closest('.kj-barra')) { d--; tom(330, 60); desenhar(); }
          else if (e.target.closest('.kj-soltos i')) { u--; tom(330, 60); desenhar(); }
        });
        j.palco.querySelectorAll('.kj-mais').forEach(b => b.addEventListener('click', () => {
          if (j.travado()) return;
          if (b.dataset.v === '10') d = Math.min(9, d + 1); else u = Math.min(19, u + 1);
          tom(520, 60); desenhar();
        }));
        j.palco.querySelector('.kj-ok').addEventListener('click', () => {
          if (j.travado()) return;
          if (d * 10 + u === n) j.acertou(`Isso! É o ${n}!`);
          else j.errou(bancada, 'Conte as barras de dez e os quadradinhos!');
        });
        desenhar();
        j.dizer(`Monte o número ${n}!`);
        return;
      }
      // ler o número: a troca de lugar (47 e 74) confunde de propósito
      const d = Math.floor(n / 10), u = n % 10;
      const opcoes = embaralhar([n, ...parecidos(n, [u * 10 + d, n + 10, n - 10, n + 1, n - 1, d + u])]);
      j.palco.innerHTML = `
        <div class="kj-bancada">${material(d, u)}</div>
        <div class="kj-grade2">${opcoes.map(x => `<button type="button" class="kj-btn kj-resp" data-v="${x}">${x}</button>`).join('')}</div>`;
      j.palco.dataset.alvo = n;
      j.palco.querySelectorAll('.kj-resp').forEach(b => b.addEventListener('click', () => {
        if (j.travado()) return;
        if (+b.dataset.v === n) { b.classList.add('certo'); j.acertou(`Isso! É o ${n}!`); }
        else j.errou(b, 'Cada barra vale dez!');
      }));
      j.dizer('Que número é este?');
    }
  }));

  // ======================================================================
  // 🛒 MERCADINHO: pagar com as moedas certas e dar o troco
  // ======================================================================
  const PRODUTOS = [
    ['🍎', { pt: 'a maçã', en: 'the apple', es: 'la manzana' }], ['🍌', { pt: 'a banana', en: 'the banana', es: 'el plátano' }],
    ['🍦', { pt: 'o sorvete', en: 'the ice cream', es: 'el helado' }], ['⚽', { pt: 'a bola', en: 'the ball', es: 'la pelota' }],
    ['🧸', { pt: 'o ursinho', en: 'the teddy bear', es: 'el osito' }], ['🎈', { pt: 'o balão', en: 'the balloon', es: 'el globo' }],
    ['✏️', { pt: 'o lápis', en: 'the pencil', es: 'el lápiz' }], ['🚗', { pt: 'o carrinho', en: 'the toy car', es: 'el carrito' }],
    ['🍪', { pt: 'o biscoito', en: 'the cookie', es: 'la galleta' }], ['🖍️', { pt: 'o giz de cera', en: 'the crayon', es: 'el crayón' }]
  ];
  const maiuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
  const FRASES_MERCADO = {
    pt: {
      um: (p, v) => `${maiuscula(p)} custa ${v} reais. Pague com as moedas!`,
      dois: (a, b) => `Compre ${a} e ${b}. Quanto dá? Pague com as moedas!`,
      troco: (p, v, pago) => `Você pagou com ${pago} reais. ${maiuscula(p)} custa ${v} reais. Dê o troco!`,
      falta: 'Está faltando dinheiro!', sobra: 'Tem dinheiro a mais!', certo: 'Isso! Conta certinha!'
    },
    en: {
      um: (p, v) => `${maiuscula(p)} costs ${v} dollars. Pay with the coins!`,
      dois: (a, b) => `Buy ${a} and ${b}. How much is it? Pay with the coins!`,
      troco: (p, v, pago) => `You paid with ${pago} dollars. ${maiuscula(p)} costs ${v} dollars. Give the change!`,
      falta: 'Some money is missing!', sobra: "That's too much money!", certo: 'Yes! Exactly right!'
    },
    es: {
      um: (p, v) => `${maiuscula(p)} cuesta ${v} pesos. ¡Paga con las monedas!`,
      dois: (a, b) => `Compra ${a} y ${b}. ¿Cuánto es? ¡Paga con las monedas!`,
      troco: (p, v, pago) => `Pagaste con ${pago} pesos. ${maiuscula(p)} cuesta ${v} pesos. ¡Da el cambio!`,
      falta: '¡Falta dinero!', sobra: '¡Hay dinero de más!', certo: '¡Sí! ¡La cuenta exacta!'
    }
  };
  K.registrar('mercadinho', Id.rodadas({
    titulo: '🛒 Mercadinho', nomeJogo: 'Mercadinho', fases: 3,
    montar(j) {
      const lingua = Id.idioma(), f = FRASES_MERCADO[lingua] || FRASES_MERCADO.pt, cifra = Id.moeda();
      const [a, b] = sortear(PRODUTOS, 2);
      let itens, alvo, fala, pago = 0;
      if (j.nivel === 0) {
        const v = entre(2, 10);
        itens = [[a, v]]; alvo = v; fala = f.um(a[1][lingua], v);
      } else if (j.nivel === 1) {
        const v = entre(2, 10), w = entre(2, 10);
        itens = [[a, v], [b, w]]; alvo = v + w; fala = f.dois(a[1][lingua], b[1][lingua]);
      } else {
        const v = entre(3, 18);
        pago = v < 10 ? 10 : 20;
        itens = [[a, v]]; alvo = pago - v; fala = f.troco(a[1][lingua], v, pago);
      }
      const moedas = j.nivel === 0 ? [1, 2, 5] : [1, 2, 5, 10];
      let postas = [];
      j.palco.innerHTML = `
        <div class="kj-linha">${itens.map(([p, v]) => `<span class="kj-produto"><span>${p[0]}</span><b data-no-i18n>${cifra} ${v}</b></span>`).join('')}
          ${pago ? `<span class="kj-produto kj-pago"><span>💵</span><b data-no-i18n>${cifra} ${pago}</b></span>` : ''}</div>
        <div class="kj-caixa" data-alvo="${alvo}" aria-live="polite"></div>
        <div class="kj-soma"><b data-no-i18n></b></div>
        <div class="kj-linha">${moedas.map(v => `<button type="button" class="kj-moeda kj-m${v}" data-v="${v}" data-no-i18n>${v}</button>`).join('')}
          <button type="button" class="kj-btn kj-ok" aria-label="Pronto">✅</button></div>`;
      const caixa = j.palco.querySelector('.kj-caixa'), soma = j.palco.querySelector('.kj-soma b');
      const total = () => postas.reduce((s, v) => s + v, 0);
      const desenhar = () => {
        caixa.innerHTML = postas.map((v, i) => `<button type="button" class="kj-moeda mini kj-m${v}" data-i="${i}" aria-label="Tirar" data-no-i18n>${v}</button>`).join('');
        soma.textContent = `${cifra} ${total()}`;
      };
      caixa.addEventListener('click', e => {
        const m = e.target.closest('.kj-moeda');
        if (!m || j.travado()) return;
        postas.splice(+m.dataset.i, 1); tom(330, 60); desenhar();
      });
      j.palco.querySelectorAll('.kj-linha > .kj-moeda').forEach(m => m.addEventListener('click', () => {
        if (j.travado() || postas.length >= 20) return;
        postas.push(+m.dataset.v); tom(880, 50); desenhar();
      }));
      j.palco.querySelector('.kj-ok').addEventListener('click', () => {
        if (j.travado()) return;
        if (total() === alvo) j.acertou(f.certo, { pronto: true });
        else j.errou(caixa, total() < alvo ? f.falta : f.sobra, true);
      });
      desenhar();
      j.dizer(fala, true);
    }
  }));
  // ======================================================================
  // 9 A 12 ANOS. Cada língua tem o seu texto aqui mesmo (já vai pronto, sem passar pelo tradutor)
  // ======================================================================
  const tx = banco => Id.noIdioma(banco);
  const dinheiro = v => `${Id.moeda()} ${Id.num(Number.isInteger(v) ? v : v.toFixed(2))}`;
  const unicos = (certo, ideias, quantas = 3) => [...new Set(ideias.map(String))].filter(x => x !== String(certo)).slice(0, quantas);
  // Respostas em botões (2 colunas). data-alvo fica no palco; "elogio" pode ser texto ou função
  function respostas(j, opcoes, certa, elogio, dica, onde) {
    const g = document.createElement('div');
    g.className = 'kj-grade2';
    g.innerHTML = opcoes.map(o => (typeof o === 'object' ? o : { v: o })).map(o =>
      `<button type="button" class="kj-btn kj-resp${o.classe ? ' ' + o.classe : ''}" data-v="${Id.esc(o.v)}" data-no-i18n${o.rotulo ? ` aria-label="${Id.esc(o.rotulo)}"` : ''}>${o.html || Id.esc(o.v)}</button>`).join('');
    (onde || j.palco).appendChild(g);
    j.palco.dataset.alvo = certa;
    g.querySelectorAll('.kj-resp').forEach(b => b.addEventListener('click', () => {
      if (j.travado()) return;
      if (b.dataset.v === String(certa)) {
        b.classList.add('certo'); g.classList.add('kj-mostrar');
        j.acertou(typeof elogio === 'function' ? elogio() : elogio, { pronto: true });
      } else j.errou(b, dica, true);
    }));
    return g;
  }
  // enunciado: texto grande (com figura, se tiver)
  const enunciado = (texto, figura) => `<div class="kj-enunciado" data-no-i18n>${figura || ''}<p>${texto}</p></div>`;

  // 🍕 FRAÇÕES: ver a parte pintada, achar na reta e comparar
  const PARTES = {
    pt: { 2: ['meio', 'meios'], 3: ['terço', 'terços'], 4: ['quarto', 'quartos'], 5: ['quinto', 'quintos'], 6: ['sexto', 'sextos'], 8: ['oitavo', 'oitavos'], 10: ['décimo', 'décimos'] },
    en: { 2: ['half', 'halves'], 3: ['third', 'thirds'], 4: ['quarter', 'quarters'], 5: ['fifth', 'fifths'], 6: ['sixth', 'sixths'], 8: ['eighth', 'eighths'], 10: ['tenth', 'tenths'] },
    es: { 2: ['medio', 'medios'], 3: ['tercio', 'tercios'], 4: ['cuarto', 'cuartos'], 5: ['quinto', 'quintos'], 6: ['sexto', 'sextos'], 8: ['octavo', 'octavos'], 10: ['décimo', 'décimos'] }
  };
  const UNIDADES = {
    pt: ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'],
    en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
    es: ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve']
  };
  const nomeFracao = (n, d) => `${tx(UNIDADES)[n] || n} ${tx(PARTES)[d][n === 1 ? 0 : 1]}`;
  const fracHtml = (n, d) => `<span class="kj-frac" data-no-i18n><b>${n}</b><b>${d}</b></span>`;
  const DENS = [2, 3, 4, 5, 6, 8, 10];
  // outras frações que NÃO valem o mesmo que n/d (nem entre si)
  function outrasFracoes(n, d, ideias, quantas) {
    const out = [];
    const serve = ([a, b]) => DENS.includes(b) && a > 0 && a < b && a * d !== n * b && !out.some(([x, y]) => a * y === x * b);
    embaralhar(ideias).forEach(f => { if (out.length < quantas && serve(f)) out.push(f); });
    for (let k = 0; out.length < quantas && k < 200; k++) { const b = escolher(DENS), f = [entre(1, b - 1), b]; if (serve(f)) out.push(f); }
    return out;
  }
  function pizza(d, pintadas) {
    const ponto = k => { const a = (k / d) * 2 * Math.PI - Math.PI / 2; return `${(50 + 46 * Math.cos(a)).toFixed(2)},${(50 + 46 * Math.sin(a)).toFixed(2)}`; };
    return `<svg class="kj-pizza" viewBox="0 0 100 100" aria-hidden="true">${Array.from({ length: d }, (_, k) =>
      `<path d="M50,50 L${ponto(k)} A46,46 0 0 1 ${ponto(k + 1)} Z"${k < pintadas ? ' class="cheia"' : ''}></path>`).join('')}</svg>`;
  }
  const botaoFracao = ([a, b]) => ({ v: `${a}/${b}`, rotulo: nomeFracao(a, b),
    html: `${fracHtml(a, b)}<span class="kj-barrinha"><i style="width:${((100 * a) / b).toFixed(1)}%"></i></span>` });
  const TX_FRAC = {
    pt: { pintada: 'Que fração da pizza está pintada?', onde: v => `Onde fica ${v}? Toque na reta!`, maior: 'Qual é a maior fração?', igual: v => `Qual é igual a ${v}?`,
      certo: v => `Isso! ${v}!`, partes: 'Conte as partes iguais e as pintadas.', esq: 'Mais para a esquerda!', dir: 'Mais para a direita!', pense: 'Imagine as duas pizzas do mesmo tamanho.' },
    en: { pintada: 'What fraction of the pizza is colored?', onde: v => `Where is ${v}? Tap the number line!`, maior: 'Which is the biggest fraction?', igual: v => `Which one is equal to ${v}?`,
      certo: v => `Yes! ${v}!`, partes: 'Count the equal parts and the colored ones.', esq: 'A bit to the left!', dir: 'A bit to the right!', pense: 'Picture two pizzas of the same size.' },
    es: { pintada: '¿Qué fracción de la pizza está pintada?', onde: v => `¿Dónde está ${v}? ¡Toca la recta!`, maior: '¿Cuál es la fracción más grande?', igual: v => `¿Cuál es igual a ${v}?`,
      certo: v => `¡Sí! ¡${v}!`, partes: 'Cuenta las partes iguales y las pintadas.', esq: '¡Más a la izquierda!', dir: '¡Más a la derecha!', pense: 'Imagina dos pizzas del mismo tamaño.' }
  };
  K.registrar('fracoes', Id.rodadas({
    titulo: '🍕 Frações', nomeJogo: 'Frações', fases: 3,
    montar(j) {
      const t = tx(TX_FRAC);
      if (j.nivel === 0) {
        const d = escolher([2, 3, 4, 5, 6, 8]), n = entre(1, d - 1);
        const ops = embaralhar([[n, d], ...outrasFracoes(n, d, [[d - n, d], [n, d + 1], [n + 1, d], [n, d - 1], [1, d], [n, d + 2]], 3)]);
        j.palco.innerHTML = pizza(d, n);
        respostas(j, ops.map(botaoFracao), `${n}/${d}`, t.certo(nomeFracao(n, d)), t.partes);
        j.dizer(t.pintada, true);
        return;
      }
      if (j.nivel === 1) { // na reta: vale o risquinho mais perto do toque
        const d = escolher([2, 4, 5, 8, 10]), max = d <= 4 && j.rodada >= 3 ? 2 : 1;
        let n;
        do { n = entre(1, d * max - 1); } while (n === d);
        const em = v => `left:${(v / max) * 100}%`;
        j.palco.innerHTML = `
          <div class="kj-destaque">${fracHtml(n, d)}</div>
          <div class="kj-reta-caixa"><div class="kj-reta" data-max="${max}" data-alvo="${n / d}">
            <div class="kj-reta-linha"></div>
            ${Array.from({ length: d * max + 1 }, (_, k) => `<i class="kj-traco" style="${em(k / d)}"></i>`).join('')}
            ${Array.from({ length: max + 1 }, (_, k) => `<b class="kj-rotulo" data-no-i18n style="${em(k)}">${k}</b>`).join('')}
            <span class="kj-reta-marca" hidden>📍</span>
          </div></div>`;
        const reta = j.palco.querySelector('.kj-reta'), marca = j.palco.querySelector('.kj-reta-marca');
        reta.addEventListener('click', e => {
          if (j.travado()) return;
          const caixa = reta.getBoundingClientRect();
          const k = Math.round(Math.max(0, Math.min(max, ((e.clientX - caixa.left) / caixa.width) * max)) * d);
          marca.style.left = `${(k / d / max) * 100}%`;
          marca.hidden = false;
          if (k === n) j.acertou(t.certo(nomeFracao(n, d)), { pronto: true });
          else j.errou(null, k < n ? t.dir : t.esq, true);
        });
        j.dizer(t.onde(nomeFracao(n, d)), true);
        return;
      }
      if (j.rodada % 2 === 0) { // a maior
        const um = outrasFracoes(0, 1, [], 3);
        const certa = um.reduce((a, b) => (b[0] * a[1] > a[0] * b[1] ? b : a));
        j.palco.innerHTML = enunciado(t.maior);
        respostas(j, um.map(botaoFracao), `${certa[0]}/${certa[1]}`, t.certo(nomeFracao(certa[0], certa[1])), t.pense);
        j.dizer(t.maior, true);
        return;
      }
      const [a, b] = escolher([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5]]);
      const igual = escolher([2, 3, 4, 5].map(k => [a * k, b * k]).filter(([, y]) => DENS.includes(y)));
      const ops = embaralhar([igual, ...outrasFracoes(a, b, [[a + 1, b + 1], [a + 2, b + 2], [b - a, b]], 2)]);
      j.palco.innerHTML = enunciado(t.igual(nomeFracao(a, b)), `<div class="kj-destaque">${fracHtml(a, b)}</div>`);
      respostas(j, ops.map(botaoFracao), `${igual[0]}/${igual[1]}`, t.certo(nomeFracao(igual[0], igual[1])), t.pense);
      j.dizer(t.igual(nomeFracao(a, b)), true);
    }
  }));

  // ⚡ CÁLCULO MENTAL: seis contas; guarda o melhor tempo pensando (sem relógio correndo na tela)
  function contaDeCabeca(nivel) {
    if (nivel === 0) {
      if (Math.random() < 0.5) { const a = entre(18, 69), b = entre(5, 29); return [`${a} + ${b}`, a + b, [a + b - 10]]; }
      const a = entre(40, 99), b = entre(5, 29); return [`${a} − ${b}`, a - b, [a - b + 10]];
    }
    if (nivel === 1) {
      const tipo = entre(0, 2);
      if (tipo === 0) { const a = entre(3, 40), m = escolher([10, 100]); return [`${a} × ${m}`, a * m, [a * m * 10, (a * m) / 10, a + m]]; }
      if (tipo === 1) { const a = entre(11, 25), b = entre(3, 6); return [`${a} × ${b}`, a * b, [a * b + a, a * b - b]]; }
      const b = entre(3, 9), q = entre(6, 20); return [`${b * q} ÷ ${b}`, q, [q + b, q - 1]];
    }
    const tipo = entre(0, 2);
    if (tipo === 0) { const a = entre(3, 9), b = entre(3, 9), c = entre(2, 20); return [`${a} × ${b} + ${c}`, a * b + c, [a * (b + c)]]; }
    if (tipo === 1) { const b = entre(3, 9), c = entre(3, 9), a = entre(b * c + 1, 100); return [`${a} − ${b} × ${c}`, a - b * c, [(a - b) * c]]; }
    const a = entre(2, 12), b = entre(2, 12), c = entre(2, 6); return [`(${a} + ${b}) × ${c}`, (a + b) * c, [a + b * c]];
  }
  const TX_CALC = {
    pt: { calcule: 'Calcule de cabeça!', certo: v => `Isso! ${v}!`, tempo: (s, r) => `Muito bem! Você pensou ${s} segundos. Seu recorde é ${r}.`, novo: s => `Recorde novo! Só ${s} segundos!`,
      dicas: ['Faça primeiro as dezenas.', 'Use a tabuada que você já sabe.', 'Primeiro os parênteses e as vezes, depois mais e menos.'] },
    en: { calcule: 'Work it out in your head!', certo: v => `Yes! ${v}!`, tempo: (s, r) => `Well done! You took ${s} seconds. Your best is ${r}.`, novo: s => `New record! Only ${s} seconds!`,
      dicas: ['Do the tens first.', 'Use the times tables you know.', 'Brackets and times first, then plus and minus.'] },
    es: { calcule: '¡Calcula de cabeza!', certo: v => `¡Sí! ¡${v}!`, tempo: (s, r) => `¡Muy bien! Pensaste ${s} segundos. Tu récord es ${r}.`, novo: s => `¡Nuevo récord! ¡Solo ${s} segundos!`,
      dicas: ['Haz primero las decenas.', 'Usa las tablas que ya sabes.', 'Primero paréntesis y multiplicaciones, luego sumas y restas.'] }
  };
  const CONTAS_CALCULO = 6; // mais que isso, as estrelas empurram o 🔊 para fora
  let pensando = 0;
  K.registrar('calculo', Id.rodadas({
    titulo: '⚡ Cálculo Mental', nomeJogo: 'Cálculo Mental', rodadas: CONTAS_CALCULO, fases: 3,
    montar(j) {
      const t = tx(TX_CALC);
      if (!j.rodada) pensando = 0;
      const [conta, r, erros] = contaDeCabeca(j.nivel);
      const inicio = Date.now();
      j.palco.innerHTML = `<div class="kj-destaque"><b class="kj-alvo kj-expr" data-no-i18n>${conta}</b></div><div class="kj-recorde" data-no-i18n></div>`;
      const ops = embaralhar([String(r), ...unicos(r, [...erros, r + 1, r - 1, r + 10, r - 10, r + 2].filter(x => x > 0 && Number.isInteger(x)))]);
      respostas(j, ops, r, () => {
        pensando += Date.now() - inicio;
        if (j.rodada < CONTAS_CALCULO - 1) return t.certo(r);
        const seg = Math.max(1, Math.round(pensando / 1000)), chave = 'jk_recorde_calculo_' + j.nivel;
        let recorde = 0;
        try { recorde = Number(localStorage.getItem(chave)) || 0; if (!recorde || seg < recorde) localStorage.setItem(chave, seg); } catch (e) {}
        j.palco.querySelector('.kj-recorde').textContent = `⏱️ ${seg} s · 🏆 ${recorde && recorde < seg ? recorde : seg} s`;
        return recorde && seg >= recorde ? t.tempo(seg, recorde) : t.novo(seg);
      }, t.dicas[j.nivel]);
      j.dizer(t.calcule, true);
    }
  }));

  // 💯 PORCENTAGEM: números com vírgula, por cento e desconto
  const TX_PORC = {
    pt: { maior: 'Qual número é o maior?', soma: (a, b) => `Quanto é ${a} mais ${b}?`, porc: (p, n) => `Quanto é ${p}% de ${n}?`,
      desconto: (coisa, preco, p) => `${coisa} custa ${preco}. Com ${p}% de desconto, quanto você paga?`, igual: v => `${v} é o mesmo que quantos por cento?`,
      certo: v => `Isso! ${v}!`, dica0: 'Olhe primeiro os décimos, logo depois da vírgula.', dica1: '50% é a metade. 10% é dividir por 10.', dica2: 'Tire do preço o valor do desconto.' },
    en: { maior: 'Which number is the biggest?', soma: (a, b) => `How much is ${a} plus ${b}?`, porc: (p, n) => `What is ${p}% of ${n}?`,
      desconto: (coisa, preco, p) => `${coisa} costs ${preco}. With ${p}% off, how much do you pay?`, igual: v => `${v} is the same as what percent?`,
      certo: v => `Yes! ${v}!`, dica0: 'Look at the tenths first, right after the point.', dica1: '50% is half. 10% means divide by 10.', dica2: 'Take the discount off the price.' },
    es: { maior: '¿Qué número es el mayor?', soma: (a, b) => `¿Cuánto es ${a} más ${b}?`, porc: (p, n) => `¿Cuánto es el ${p}% de ${n}?`,
      desconto: (coisa, preco, p) => `${coisa} cuesta ${preco}. Con ${p}% de descuento, ¿cuánto pagas?`, igual: v => `¿${v} es lo mismo que qué porcentaje?`,
      certo: v => `¡Sí! ¡${v}!`, dica0: 'Mira primero las décimas, justo después de la coma.', dica1: 'El 50% es la mitad. El 10% es dividir entre 10.', dica2: 'Quita el descuento del precio.' }
  };
  const COISAS_LOJA = {
    pt: [['👟', 'Um tênis'], ['⚽', 'Uma bola'], ['🎮', 'Um jogo'], ['🎒', 'Uma mochila']],
    en: [['👟', 'A pair of sneakers'], ['⚽', 'A ball'], ['🎮', 'A game'], ['🎒', 'A backpack']],
    es: [['👟', 'Un par de tenis'], ['⚽', 'Una pelota'], ['🎮', 'Un juego'], ['🎒', 'Una mochila']]
  };
  K.registrar('decimais', Id.rodadas({
    titulo: '💯 Porcentagem', nomeJogo: 'Porcentagem', fases: 3,
    montar(j) {
      const t = tx(TX_PORC);
      if (j.nivel === 0 && j.rodada % 2 === 0) { // o maior: 0,7 é maior que 0,65
        const a = entre(2, 9), valores = [a / 10, (a * 10 - entre(1, 5)) / 100, a / 100];
        const txt = v => Id.num(v);
        j.palco.innerHTML = enunciado(t.maior);
        respostas(j, embaralhar(valores).map(v => ({ v: txt(v) })), txt(valores[0]), t.certo(txt(valores[0])), t.dica0);
        j.dizer(t.maior, true);
        return;
      }
      if (j.nivel === 0) { // somar dinheiro
        const preco = () => entre(2, 12) + escolher([0, 0.25, 0.5, 0.75]);
        const a = preco(), b = preco(), r = a + b;
        const pergunta = t.soma(dinheiro(a), dinheiro(b));
        j.palco.innerHTML = enunciado(pergunta);
        respostas(j, embaralhar([dinheiro(r), ...unicos(dinheiro(r), [r + 1, r - 1, r + 0.25, r - 0.25, r + 0.5].map(dinheiro))]), dinheiro(r), t.certo(dinheiro(r)), t.dica0);
        j.dizer(pergunta, true);
        return;
      }
      if (j.nivel === 1) {
        const p = escolher([10, 20, 25, 50, 75]), base = escolher([20, 40, 60, 80, 100, 200, 300]), r = (base * p) / 100;
        const pergunta = t.porc(p, base);
        j.palco.innerHTML = enunciado(pergunta, `<div class="kj-porc"><i style="width:${p}%"></i></div>`);
        respostas(j, embaralhar([String(r), ...unicos(r, [base - r, p, r * 2, r + 10, base / 10, r + 5].filter(x => x > 0))]), r, t.certo(r), t.dica1);
        j.dizer(pergunta, true);
        return;
      }
      if (j.rodada % 2 === 0) { // desconto
        const [figura, coisa] = escolher(tx(COISAS_LOJA));
        const preco = escolher([40, 60, 80, 120, 200]), p = escolher([10, 20, 25, 50]), r = (preco * (100 - p)) / 100;
        const pergunta = t.desconto(coisa, dinheiro(preco), p);
        j.palco.innerHTML = enunciado(pergunta, `<div class="kj-figura">${figura}</div>`);
        respostas(j, embaralhar([dinheiro(r), ...unicos(dinheiro(r), [preco - p, (preco * p) / 100, preco + p, r + 10].map(dinheiro))]), dinheiro(r), t.certo(dinheiro(r)), t.dica2);
        j.dizer(pergunta, true);
        return;
      }
      const [dec, p] = escolher([[0.5, 50], [0.25, 25], [0.1, 10], [0.75, 75], [0.2, 20], [0.05, 5]]);
      const pergunta = t.igual(Id.num(dec));
      j.palco.innerHTML = enunciado(pergunta);
      respostas(j, embaralhar([`${p}%`, ...unicos(`${p}%`, [p * 10, p / 10, p * 2, 100 - p].map(x => `${Id.num(x)}%`))]), `${p}%`, t.certo(`${p}%`), t.dica1);
      j.dizer(pergunta, true);
    }
  }));

  // 📐 MEDIDAS: área e perímetro, e trocar de unidade
  const TX_MED = {
    pt: { area: 'Qual é a área? Conte os quadradinhos.', perim: 'Qual é o perímetro? Conte os lados em volta.', troca: (n, a, b) => `${n} ${a} são quantos ${b}?`,
      areaM: (c, l) => `O quintal mede ${c} metros por ${l} metros. Qual é a área?`, perimM: (c, l) => `O quintal mede ${c} metros por ${l} metros. Qual é o perímetro?`,
      certo: v => `Isso! ${v}!`, dArea: 'Área é o que fica dentro: conte os quadradinhos.', dPerim: 'Perímetro é a volta toda: some os lados.', dTroca: 'Pense em quantos cabem em um só.',
      u: { m: 'metros', cm: 'centímetros', km: 'quilômetros', mm: 'milímetros', kg: 'quilos', g: 'gramas', L: 'litros', mL: 'mililitros', h: 'horas', min: 'minutos', s: 'segundos' } },
    en: { area: 'What is the area? Count the squares.', perim: 'What is the perimeter? Count the sides all around.', troca: (n, a, b) => `${n} ${a} are how many ${b}?`,
      areaM: (c, l) => `The yard is ${c} meters by ${l} meters. What is its area?`, perimM: (c, l) => `The yard is ${c} meters by ${l} meters. What is its perimeter?`,
      certo: v => `Yes! ${v}!`, dArea: 'Area is what is inside: count the squares.', dPerim: 'Perimeter is the way around: add the sides.', dTroca: 'Think how many fit in just one.',
      u: { m: 'meters', cm: 'centimeters', km: 'kilometers', mm: 'millimeters', kg: 'kilograms', g: 'grams', L: 'liters', mL: 'milliliters', h: 'hours', min: 'minutes', s: 'seconds' } },
    es: { area: '¿Cuál es el área? Cuenta los cuadraditos.', perim: '¿Cuál es el perímetro? Cuenta los lados de alrededor.', troca: (n, a, b) => `¿${n} ${a} son cuántos ${b}?`,
      areaM: (c, l) => `El patio mide ${c} metros por ${l} metros. ¿Cuál es el área?`, perimM: (c, l) => `El patio mide ${c} metros por ${l} metros. ¿Cuál es el perímetro?`,
      certo: v => `¡Sí! ¡${v}!`, dArea: 'El área es lo de dentro: cuenta los cuadraditos.', dPerim: 'El perímetro es toda la vuelta: suma los lados.', dTroca: 'Piensa cuántos caben en uno solo.',
      u: { m: 'metros', cm: 'centímetros', km: 'kilómetros', mm: 'milímetros', kg: 'kilos', g: 'gramos', L: 'litros', mL: 'mililitros', h: 'horas', min: 'minutos', s: 'segundos' } }
  };
  const TROCAS = [['m', 'cm', 100], ['km', 'm', 1000], ['kg', 'g', 1000], ['L', 'mL', 1000], ['h', 'min', 60], ['min', 's', 60], ['cm', 'mm', 10]];
  // figura em quadradinhos: um retângulo, às vezes sem um canto
  function figuraQuadrados() {
    const larg = entre(2, 5), alt = entre(2, 4), casas = new Set();
    for (let r = 0; r < alt; r++) for (let c = 0; c < larg; c++) casas.add(`${r},${c}`);
    if (larg >= 3 && Math.random() < 0.6) {
      const lc = entre(1, larg - 2), ac = entre(1, alt - 1);
      for (let r = 0; r < ac; r++) for (let c = larg - lc; c < larg; c++) casas.delete(`${r},${c}`);
    }
    const lista = [...casas].map(x => x.split(',').map(Number));
    const bordas = [];
    lista.forEach(([r, c]) => {
      if (!casas.has(`${r - 1},${c}`)) bordas.push([c, r, c + 1, r]);
      if (!casas.has(`${r + 1},${c}`)) bordas.push([c, r + 1, c + 1, r + 1]);
      if (!casas.has(`${r},${c - 1}`)) bordas.push([c, r, c, r + 1]);
      if (!casas.has(`${r},${c + 1}`)) bordas.push([c + 1, r, c + 1, r + 1]);
    });
    const svg = `<svg class="kj-figq" viewBox="-0.15 -0.15 ${larg + 0.3} ${alt + 0.3}" aria-hidden="true">
      ${lista.map(([r, c]) => `<rect x="${c}" y="${r}" width="1" height="1"></rect>`).join('')}
      ${bordas.map(([x1, y1, x2, y2]) => `<line class="kj-borda" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`).join('')}</svg>`;
    return { svg, area: lista.length, perimetro: bordas.length };
  }
  const retanguloMedido = (c, l) => `<div class="kj-retangulo" style="--c:${c};--l:${l}"><span data-no-i18n>${c} m</span><span data-no-i18n>${l} m</span></div>`;
  K.registrar('medidas', Id.rodadas({
    titulo: '📐 Medidas', nomeJogo: 'Medidas', fases: 3,
    montar(j) {
      const t = tx(TX_MED), area = j.rodada % 2 === 0;
      if (j.nivel === 0) {
        const f = figuraQuadrados(), r = area ? f.area : f.perimetro, outro = area ? f.perimetro : f.area;
        const pergunta = area ? t.area : t.perim;
        j.palco.innerHTML = enunciado(pergunta, f.svg);
        const g = respostas(j, embaralhar([String(r), ...unicos(r, [outro, r + 1, r - 1, r + 2].filter(x => x > 0))]), r, t.certo(r), area ? t.dArea : t.dPerim);
        g.addEventListener('click', () => { if (!j.travado()) j.palco.querySelector('.kj-figq').classList.add('contorno'); });
        j.dizer(pergunta, true);
        return;
      }
      if (j.nivel === 1) {
        const [de, para, fator] = escolher(TROCAS), n = entre(2, 9), r = n * fator;
        const pergunta = t.troca(n, t.u[de], t.u[para]);
        j.palco.innerHTML = `<div class="kj-destaque"><b class="kj-alvo kj-expr" data-no-i18n>${n} ${de} = ? ${para}</b></div>`;
        const ideias = [n * 10, n * 100, n * 1000, n * 60, r + fator, n + fator];
        respostas(j, embaralhar([String(r), ...unicos(r, embaralhar(ideias))]), r, t.certo(`${r} ${t.u[para]}`), t.dTroca);
        j.dizer(pergunta, true);
        return;
      }
      const c = entre(4, 12), l = entre(2, c - 1), un = area ? 'm²' : 'm';
      const r = area ? c * l : 2 * (c + l);
      const pergunta = area ? t.areaM(c, l) : t.perimM(c, l);
      j.palco.innerHTML = enunciado(pergunta, retanguloMedido(c, l));
      const ideias = [area ? 2 * (c + l) : c * l, c + l, 2 * c + l, r + 2, r - 2];
      respostas(j, embaralhar([`${r} ${un}`, ...unicos(`${r} ${un}`, ideias.filter(x => x > 0).map(x => `${x} ${un}`))]), `${r} ${un}`, t.certo(`${r} ${un}`), area ? t.dArea : t.dPerim);
      j.dizer(pergunta, true);
    }
  }));

  // 🐷 MESADA: precisar ou querer, contas de guardar e um mês de cofrinho
  // [figura, pt, en, es, precisa?]
  const DESEJOS = [
    ['💧', 'Água', 'Water', 'Agua', true], ['🍚', 'Comida', 'Food', 'Comida', true], ['💊', 'Remédio', 'Medicine', 'Medicina', true],
    ['✏️', 'Lápis para a escola', 'Pencils for school', 'Lápices para la escuela', true], ['👟', 'Um sapato que sirva', 'Shoes that fit', 'Zapatos de tu talla', true],
    ['🧥', 'Um casaco no frio', 'A coat for cold days', 'Un abrigo para el frío', true], ['🧼', 'Sabonete', 'Soap', 'Jabón', true],
    ['🎮', 'Um videogame novo', 'A new video game', 'Un videojuego nuevo', false], ['🍭', 'Um pirulito', 'A lollipop', 'Una paleta', false],
    ['🧸', 'Mais um bicho de pelúcia', 'One more stuffed toy', 'Otro peluche', false], ['🎈', 'Um balão', 'A balloon', 'Un globo', false],
    ['🍫', 'Chocolate', 'Chocolate', 'Chocolate', false], ['⚽', 'Uma bola nova', 'A new ball', 'Una pelota nueva', false], ['🕶️', 'Óculos da moda', 'Cool sunglasses', 'Lentes de moda', false]
  ];
  const METAS = [['🛹', 'um skate', 'a skateboard', 'un monopatín', 35], ['🎨', 'um estojo de pintura', 'an art kit', 'un estuche de pintura', 35], ['⚽', 'uma bola oficial', 'a match ball', 'un balón de verdad', 40]];
  const OFERTAS = [['🍭', 'um pirulito', 'a lollipop', 'una paleta', 3], ['🎈', 'um balão', 'a balloon', 'un globo', 2], ['🍦', 'um sorvete', 'an ice cream', 'un helado', 5],
    ['🎬', 'um cinema', 'a movie', 'una película', 8], ['🃏', 'figurinhas', 'trading cards', 'estampas', 4], ['🥤', 'um suco', 'a juice', 'un jugo', 4], ['🍿', 'uma pipoca', 'popcorn', 'palomitas', 5]];
  const lingua = () => ({ en: 2, es: 3 }[Id.idioma()] || 1);
  const TX_MESADA = {
    pt: { item: n => `${n}: a gente precisa ou só quer?`, precisa: 'Preciso', quer: 'Só quero', certoPrecisa: n => `Isso! ${n}: precisa.`, certoQuer: n => `Isso! ${n} é um desejo: dá para esperar.`, pense: 'Dá para viver bem sem isso?',
      semanas: (m, total) => `Você ganha ${m} por semana e guarda tudo. Em quantas semanas junta ${total}?`, dias: d => `Você guarda ${d} por dia. Quanto junta em uma semana?`,
      sobra: (tinha, gastou) => `Você tinha ${tinha} e gastou ${gastou}. Quanto sobrou?`, falta: (preco, tem) => `O brinquedo custa ${preco} e você já tem ${tem}. Quanto falta?`,
      metade: v => `Você ganhou ${v} e guardou a metade. Quanto guardou?`, certo: v => `Isso! ${v}!`, conta: 'Faça a conta com calma.',
      meta: (n, p) => `Você quer ${n}, que custa ${p}.`, semana: (s, m) => `Semana ${s}: você ganhou ${m}.`, oferta: (n, p) => `Aparece ${n} por ${p}. Guardar ou comprar?`,
      guardar: 'Guardar tudo', comprar: 'Comprar', guardou: c => `Guardou! O cofrinho tem ${c}.`, comprou: (n, c) => `Você comprou ${n}. O cofrinho tem ${c}.`,
      conseguiu: (c, n) => `Você juntou ${c} e comprou ${n}! Que planejamento!`, faltou: (c, f, n) => `Você juntou ${c}. Faltaram ${f} para ${n}. Da próxima vez, guarde um pouco mais!` },
    en: { item: n => `${n}: do you need it or just want it?`, precisa: 'Need it', quer: 'Just want it', certoPrecisa: n => `Yes! ${n}: you need it.`, certoQuer: n => `Yes! ${n} is a wish: it can wait.`, pense: 'Can you live well without it?',
      semanas: (m, total) => `You get ${m} a week and save it all. How many weeks to get ${total}?`, dias: d => `You save ${d} a day. How much do you have after a week?`,
      sobra: (tinha, gastou) => `You had ${tinha} and spent ${gastou}. How much is left?`, falta: (preco, tem) => `The toy costs ${preco} and you have ${tem}. How much is missing?`,
      metade: v => `You got ${v} and saved half. How much did you save?`, certo: v => `Yes! ${v}!`, conta: 'Take your time with the math.',
      meta: (n, p) => `You want ${n}, which costs ${p}.`, semana: (s, m) => `Week ${s}: you got ${m}.`, oferta: (n, p) => `There is ${n} for ${p}. Save or buy?`,
      guardar: 'Save it all', comprar: 'Buy', guardou: c => `Saved! Your piggy bank has ${c}.`, comprou: (n, c) => `You bought ${n}. Your piggy bank has ${c}.`,
      conseguiu: (c, n) => `You saved ${c} and got ${n}! Great planning!`, faltou: (c, f, n) => `You saved ${c}. You needed ${f} more for ${n}. Save a bit more next time!` },
    es: { item: n => `${n}: ¿lo necesitas o solo lo quieres?`, precisa: 'Lo necesito', quer: 'Solo lo quiero', certoPrecisa: n => `¡Sí! ${n}: se necesita.`, certoQuer: n => `¡Sí! ${n} es un deseo: puede esperar.`, pense: '¿Se puede vivir bien sin eso?',
      semanas: (m, total) => `Te dan ${m} por semana y lo guardas todo. ¿En cuántas semanas juntas ${total}?`, dias: d => `Guardas ${d} por día. ¿Cuánto juntas en una semana?`,
      sobra: (tinha, gastou) => `Tenías ${tinha} y gastaste ${gastou}. ¿Cuánto quedó?`, falta: (preco, tem) => `El juguete cuesta ${preco} y ya tienes ${tem}. ¿Cuánto falta?`,
      metade: v => `Te dieron ${v} y guardaste la mitad. ¿Cuánto guardaste?`, certo: v => `¡Sí! ¡${v}!`, conta: 'Haz la cuenta con calma.',
      meta: (n, p) => `Quieres ${n}, que cuesta ${p}.`, semana: (s, m) => `Semana ${s}: te dieron ${m}.`, oferta: (n, p) => `Hay ${n} por ${p}. ¿Guardar o comprar?`,
      guardar: 'Guardar todo', comprar: 'Comprar', guardou: c => `¡Guardado! La alcancía tiene ${c}.`, comprou: (n, c) => `Compraste ${n}. La alcancía tiene ${c}.`,
      conseguiu: (c, n) => `¡Juntaste ${c} y compraste ${n}! ¡Qué buen plan!`, faltou: (c, f, n) => `Juntaste ${c}. Faltaron ${f} para ${n}. ¡La próxima vez guarda un poco más!` }
  };
  let cofre = { saldo: 0, meta: METAS[0], ofertas: [] };
  let contasMesada = [];
  K.registrar('mesada', Id.rodadas({
    titulo: '🐷 Mesada', nomeJogo: 'Mesada', fases: 3,
    montar(j) {
      const t = tx(TX_MESADA), k = lingua();
      if (j.nivel === 0) {
        if (!j.rodada) contasMesada = embaralhar(sortear(DESEJOS.filter(d => d[4]), 3).concat(sortear(DESEJOS.filter(d => !d[4]), 2)));
        const d = contasMesada[j.rodada % contasMesada.length], certa = d[4] ? 'precisa' : 'quer';
        const pergunta = t.item(d[k]);
        j.palco.innerHTML = enunciado(d[k], `<div class="kj-figura">${d[0]}</div>`);
        respostas(j, [{ v: 'precisa', classe: 'kj-frase-curta', html: `✅<br>${t.precisa}` }, { v: 'quer', classe: 'kj-frase-curta', html: `🎁<br>${t.quer}` }], certa,
          d[4] ? t.certoPrecisa(d[k]) : t.certoQuer(d[k]), t.pense);
        j.dizer(pergunta, true);
        return;
      }
      if (j.nivel === 1) {
        if (!j.rodada) contasMesada = embaralhar([0, 1, 2, 3, 4]);
        const tipo = contasMesada[j.rodada % 5];
        let pergunta, r, ideias, dinheiroNaResposta = true;
        if (tipo === 0) { const m = escolher([5, 10]); r = entre(3, 8); pergunta = t.semanas(dinheiro(m), dinheiro(m * r)); ideias = [r + 1, r - 1, m, r + 2]; dinheiroNaResposta = false; }
        else if (tipo === 1) { const d = entre(2, 6); r = d * 7; pergunta = t.dias(dinheiro(d)); ideias = [d * 5, d + 7, r + d, r - d]; }
        else if (tipo === 2) { const a = entre(20, 50), b = entre(3, 18); r = a - b; pergunta = t.sobra(dinheiro(a), dinheiro(b)); ideias = [a + b, r + 10, r - 1, r + 1]; }
        else if (tipo === 3) { const p = entre(25, 60), tem = entre(5, 20); r = p - tem; pergunta = t.falta(dinheiro(p), dinheiro(tem)); ideias = [p + tem, r + 10, r - 5, r + 1]; }
        else { const v = entre(6, 30) * 2; r = v / 2; pergunta = t.metade(dinheiro(v)); ideias = [v, r + 2, r - 2, v * 2]; }
        const txt = v => (dinheiroNaResposta ? dinheiro(v) : String(v));
        j.palco.innerHTML = enunciado(pergunta, '<div class="kj-figura">🐷</div>');
        respostas(j, embaralhar([txt(r), ...unicos(txt(r), ideias.filter(x => x > 0).map(txt))]), txt(r), t.certo(txt(r)), t.conta);
        j.dizer(pergunta, true);
        return;
      }
      // um mês de mesada: 5 semanas, guardar ou gastar. Toda escolha vale; no fim, dá para comprar?
      if (!j.rodada) cofre = { saldo: 0, meta: escolher(METAS), ofertas: sortear(OFERTAS, 5) };
      const semanada = 10, meta = cofre.meta, oferta = cofre.ofertas[j.rodada % 5], ultima = j.rodada === 4;
      cofre.saldo += semanada;
      const fala = `${j.rodada ? '' : t.meta(meta[k], dinheiro(meta[4])) + ' '}${t.semana(j.rodada + 1, dinheiro(semanada))} ${t.oferta(oferta[k], dinheiro(oferta[4]))}`;
      j.palco.innerHTML = `
        <div class="kj-linha" data-no-i18n>
          <span class="kj-produto"><span>${meta[0]}</span><b>🎯 ${dinheiro(meta[4])}</b></span>
          <span class="kj-produto kj-pago"><span>🐷</span><b class="kj-saldo">${dinheiro(cofre.saldo)}</b></span>
        </div>
        ${enunciado(t.oferta(oferta[k], dinheiro(oferta[4])), `<div class="kj-figura">${oferta[0]}</div>`)}
        <div class="kj-escolhas" data-no-i18n>
          <button type="button" class="kj-btn verde kj-guardar">🐷 ${t.guardar}</button>
          <button type="button" class="kj-btn kj-comprar">${oferta[0]} ${t.comprar} (${dinheiro(oferta[4])})</button>
        </div>`;
      const escolher2 = comprar => {
        if (j.travado()) return;
        if (comprar) cofre.saldo -= oferta[4];
        j.palco.querySelector('.kj-saldo').textContent = dinheiro(cofre.saldo);
        let fim = comprar ? t.comprou(oferta[k], dinheiro(cofre.saldo)) : t.guardou(dinheiro(cofre.saldo));
        if (ultima) fim = cofre.saldo >= meta[4] ? t.conseguiu(dinheiro(cofre.saldo), meta[k]) : t.faltou(dinheiro(cofre.saldo), dinheiro(meta[4] - cofre.saldo), meta[k]);
        j.acertou(fim, { pronto: true, espera: ultima ? 4500 : 2600 });
      };
      j.palco.querySelector('.kj-guardar').addEventListener('click', () => escolher2(false));
      j.palco.querySelector('.kj-comprar').addEventListener('click', () => escolher2(true));
      j.dizer(fala, true);
    }
  }));
})();

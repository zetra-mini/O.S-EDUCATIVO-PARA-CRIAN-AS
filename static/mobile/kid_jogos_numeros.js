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
})();

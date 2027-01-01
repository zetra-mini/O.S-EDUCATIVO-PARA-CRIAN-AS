/*
 * Nobi — efeitos de tela (fonte única: app da criança e Painel dos Pais)
 * ----------------------------------------------------------------------
 * Os movimentos que o docs/UX.md pede ficam aqui, uma vez só:
 *   pulsar(el)             o que mudou dá um pulo curto: confirma sem precisar ler
 *   trocaSuave(el)         ícone que muda: o velho sai e o novo entra, desfocando
 *   crescerDe(el, origem)  a tela nova cresce de onde o dedo tocou
 *   revelar(el, forma)     a figura aparece por uma máscara (círculo ou de baixo para cima)
 *   entrar(el, lado)       página nova entra pelo lado de onde veio
 *   arrastar(el, dx, tem)  a página acompanha o dedo; se não tem outra para lá, estica
 *   soltar(el)             o dedo saiu: a página volta para o lugar
 *   virarComDedo(caixa, o) os dois acima juntos, para listas com páginas
 *
 * Só usa transform, opacity e máscara, e desfoque só em coisa pequena: roda no celular fraco e no netbook.
 * Quem pediu "menos movimento" no aparelho não vê nada disso, e o resultado na tela é o mesmo.
 */
(function () {
  'use strict';
  const CURVA = 'cubic-bezier(0.2, 0.8, 0.3, 1)';
  const calma = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function animar(el, quadros, ms, espera) {
    if (!el || typeof el.animate !== 'function' || document.hidden || calma()) return null;
    return el.animate(quadros, { duration: ms, delay: espera || 0, easing: CURVA, fill: 'backwards' });
  }

  function pulsar(el, espera) {
    return animar(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.4 }, { transform: 'scale(1)' }], 340, espera);
  }

  function trocaSuave(el) {
    if (!el || el.dataset.suave) return;
    el.dataset.suave = '1';
    let antes = el.textContent;
    new MutationObserver(() => {
      const velho = antes;
      antes = el.textContent;
      if (velho === antes || !el.parentNode) return;
      const sai = el.cloneNode(false);
      sai.removeAttribute('id');
      sai.setAttribute('aria-hidden', 'true');
      sai.textContent = velho;
      const como = getComputedStyle(el);
      Object.assign(sai.style, {
        position: 'absolute', left: el.offsetLeft + 'px', top: el.offsetTop + 'px', width: el.offsetWidth + 'px', height: el.offsetHeight + 'px',
        margin: '0', fontSize: como.fontSize, lineHeight: como.lineHeight, pointerEvents: 'none'
      });
      const nitido = { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' };
      const longe = { opacity: 0, filter: 'blur(6px)', transform: 'scale(0.6)' };
      const saindo = animar(sai, [nitido, longe], 220);
      if (!saindo) return;
      el.parentNode.appendChild(sai);
      saindo.onfinish = saindo.oncancel = () => sai.remove();
      animar(el, [longe, nitido], 220);
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }

  function lugar(el) {
    const r = el.getBoundingClientRect();
    // tela cheia que ainda está entrando pelo lado: vale onde ela vai ficar, não onde está agora
    return getComputedStyle(el).position === 'fixed'
      ? { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight } : r;
  }
  function crescerDe(el, origem) {
    if (!el || !origem) return null;
    const a = origem.getBoundingClientRect ? origem.getBoundingClientRect() : origem;
    const b = lugar(el);
    if (!a.width || !b.width) return null;
    let x = a.left + a.width / 2 - (b.left + b.width / 2);
    let y = a.top + a.height / 2 - (b.top + b.height / 2);
    let escala = Math.max(0.2, Math.min(1, a.width / b.width));
    let opacidade = 0.6, ms = 180;
    // Tela inteira: começa já grande e quase sem transparência. No celular simples os primeiros quadros demoram,
    // e uma tela pequena e apagada parecia lenta. Ela continua saindo do ponto tocado.
    if (getComputedStyle(el).position === 'fixed') {
      escala = Math.max(0.6, escala);
      x *= 1 - escala;
      y *= 1 - escala;
      opacidade = 0.85;
      ms = 140;
    }
    return animar(el, [
      { opacity: opacidade, transform: `translate(${x}px, ${y}px) scale(${escala})` },
      { opacity: 1, transform: 'translate(0px, 0px) scale(1)' }
    ], ms);
  }

  function revelar(el, forma, espera) {
    const [fechada, aberta] = forma === 'subir'
      ? ['inset(100% -20% -20% -20%)', 'inset(-20% -20% -20% -20%)']
      : ['circle(0% at 50% 50%)', 'circle(100% at 50% 50%)'];
    return animar(el, [{ clipPath: fechada }, { clipPath: aberta }], 420, espera);
  }

  function entrar(el, lado) {
    return animar(el, [{ opacity: 0.5, transform: `translateX(${(lado || 0) * 40}px)` }, { opacity: 1, transform: 'translateX(0px)' }], 140);
  }

  // Quanto mais puxa, mais resiste: é assim que o dedo entende que não tem mais página
  function elastico(x, largura) {
    const w = largura || 360;
    return Math.sign(x) * (1 - 1 / (Math.abs(x) * 0.55 / w + 1)) * w;
  }
  function arrastar(el, dx, tem) {
    if (calma()) return;
    el.style.transform = `translateX(${Math.round(tem ? dx : elastico(dx, el.offsetWidth))}px)`;
  }
  function soltar(el) {
    const estava = el.style.transform;
    el.style.transform = '';
    if (estava) animar(el, [{ transform: estava }, { transform: 'translateX(0px)' }], 180);
  }

  // o.alvo(): o que anda com o dedo · o.tem(lado): existe página para lá (-1 antes, 1 depois)? · o.ir(lado): mostra
  function virarComDedo(caixa, o) {
    if (!caixa || caixa.dataset.vira) return;
    caixa.dataset.vira = '1';
    caixa.style.touchAction = 'pan-y';
    let de = null, dx = 0, andou = false, alvo = null;
    caixa.addEventListener('touchstart', e => {
      const t = e.touches[0];
      alvo = e.touches.length === 1 ? o.alvo() : null;
      de = alvo && alvo.contains(e.target) ? { x: t.clientX, y: t.clientY } : null;
      dx = 0;
      andou = false;
    }, { passive: true });
    caixa.addEventListener('touchmove', e => {
      if (!de) return;
      const x = e.touches[0].clientX - de.x, y = e.touches[0].clientY - de.y;
      if (!andou) {
        if (Math.abs(x) < 14 && Math.abs(y) < 14) return;
        if (Math.abs(x) < Math.abs(y) * 1.3) { de = null; return; } // está indo para cima ou para baixo
        andou = true;
      }
      dx = x;
      arrastar(alvo, dx, o.tem(dx < 0 ? 1 : -1));
    }, { passive: true });
    const largou = valeu => {
      if (!de || !andou) { de = null; return; }
      de = null;
      const lado = dx < 0 ? 1 : -1;
      if (valeu && Math.abs(dx) > 56 && o.tem(lado)) { alvo.style.transform = ''; o.ir(lado); } else soltar(alvo);
    };
    caixa.addEventListener('touchend', () => largou(true), { passive: true });
    caixa.addEventListener('touchcancel', () => largou(false), { passive: true });
  }

  window.NobiEfeitos = { pulsar, trocaSuave, crescerDe, revelar, entrar, elastico, arrastar, soltar, virarComDedo };
})();

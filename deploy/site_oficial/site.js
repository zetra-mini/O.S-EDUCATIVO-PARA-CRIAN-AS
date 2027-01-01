/* As brincadeiras do site: o combinado, o bichinho, os pedidos por voz, os jogos por idade e o carrossel.
   Nada é salvo nem enviado. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const todos = (seletor, onde) => Array.from((onde || document).querySelectorAll(seletor));
  const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- O combinado: missão → aprovação dos pais → moedas → prêmio; livrinho → desenho ---------- */
  const demo = $('demo');
  if (demo) {
    const PRECO = 10;
    let moedas = 0;

    const reagir = (cara, fala) => {
      $('demo-robo').src = 'img/' + cara + '.webp';
      $('demo-fala').textContent = fala;
    };
    const mostrarMoedas = () => {
      $('demo-moedas').textContent = moedas;
      $('demo-premio').disabled = moedas < PRECO;
    };
    // estrela voando do botão até as moedas
    const voar = (origem) => {
      if (semMovimento || !document.body.animate) return;
      const de = origem.getBoundingClientRect();
      const ate = $('demo-moedas').getBoundingClientRect();
      if (ate.top < 0 || ate.top > window.innerHeight) return;
      const estrela = document.createElement('span');
      estrela.className = 'voando';
      estrela.textContent = '⭐';
      estrela.setAttribute('aria-hidden', 'true');
      estrela.style.left = de.left + de.width / 2 + 'px';
      estrela.style.top = de.top + 'px';
      document.body.appendChild(estrela);
      estrela.animate(
        [{ transform: 'translate(0, 0) scale(1.4)' }, { transform: `translate(${ate.left - de.left - de.width / 2}px, ${ate.top - de.top}px) scale(0.8)` }],
        { duration: 700, easing: 'cubic-bezier(.3,.7,.3,1)' }
      ).finished.finally(() => estrela.remove());
    };
    const avisar = (texto, rotulo, aoTocar) => {
      const lista = $('demo-avisos');
      const vazio = lista.querySelector('.demo-vazio');
      if (vazio) vazio.remove();
      const item = document.createElement('li');
      const txt = document.createElement('span');
      txt.textContent = texto;
      item.appendChild(txt);
      if (rotulo) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-verde';
        b.textContent = rotulo;
        b.addEventListener('click', () => aoTocar(item, b));
        item.appendChild(b);
      }
      lista.appendChild(item);
    };

    todos('[data-missao]', demo).forEach((botao) => {
      botao.addEventListener('click', () => {
        const ganho = Number(botao.dataset.moedas);
        botao.disabled = true;
        botao.textContent = 'Esperando';
        reagir('nobi-feliz', 'Boa! Agora seus pais vão conferir.');
        avisar(botao.dataset.missao + ': feito?', 'Aprovar', (item, b) => {
          moedas += ganho;
          voar(b);
          mostrarMoedas();
          botao.textContent = '✓ +' + ganho;
          b.remove();
          item.firstChild.textContent = botao.dataset.missao + ': aprovado';
          reagir('nobi-festa', 'Conferido! Olha as moedas!');
        });
      });
    });

    $('demo-ler').addEventListener('click', () => {
      $('demo-ler').disabled = true;
      $('demo-ler').textContent = '✓ Lido';
      $('demo-desenho').textContent = '📺 Desenho liberado!';
      reagir('nobi-tv', 'Livrinho lido! Hora do desenho.');
      avisar('Leu um livrinho: o desenho abriu sozinho.');
    });

    $('demo-premio').addEventListener('click', () => {
      if (moedas < PRECO) return;
      moedas -= PRECO;
      mostrarMoedas();
      reagir('nobi-festa', 'Passeio combinado!');
      avisar('Trocou 10 moedas por um passeio no parque. Vocês combinam o dia.');
    });

    $('demo-recomecar').addEventListener('click', () => {
      moedas = 0;
      todos('[data-missao]', demo).forEach((b) => { b.disabled = false; b.textContent = 'Já fiz!'; });
      $('demo-ler').disabled = false;
      $('demo-ler').textContent = 'Ler';
      $('demo-desenho').textContent = '📺 Desenho: falta ler 1 livrinho';
      const vazio = document.createElement('li');
      vazio.className = 'demo-vazio';
      vazio.textContent = 'Nada esperando por vocês.';
      $('demo-avisos').replaceChildren(vazio);
      reagir('bicho-robo', 'Bora começar? Toque em “Já fiz!”');
      mostrarMoedas();
    });
  }

  /* ---------- Monte o bichinho (o desenho, as cores e os quartos são os do app) ---------- */
  const palco = $('vestir-palco');
  const robo = palco && palco.querySelector('#pou-svg');
  if (robo) {
    const raiz = document.documentElement;
    const marcado = (nome) => (document.querySelector(`input[name="${nome}"]:checked`) || {}).value || '';
    const vestir = () => {
      const bicho = marcado('bicho');
      const cor = marcado('cor');
      if (bicho && bicho !== 'robo') raiz.setAttribute('data-mascote', bicho); else raiz.removeAttribute('data-mascote');
      if (cor && cor !== 'azul') raiz.setAttribute('data-tema', cor); else raiz.removeAttribute('data-tema');
      const usando = todos('input[name="roupa"]:checked').map((i) => i.value);
      let tapaAntena = false;
      todos('[id^="robot-acc-"], [data-roupa]', robo).forEach((el) => {
        const id = el.getAttribute('data-roupa') || el.id.slice('robot-acc-'.length);
        const sim = usando.includes(id);
        el.style.display = sim ? 'block' : 'none';
        if (sim && el.getAttribute('data-tapa') === 'antena') tapaAntena = true;
      });
      robo.classList.toggle('sem-antena', tapaAntena);
      const quarto = marcado('quarto');
      palco.style.backgroundImage = quarto ? `url("nobi/quartos/tema_quarto_${quarto}.svg")` : '';
    };
    todos('input[name="bicho"], input[name="cor"], input[name="roupa"], input[name="quarto"]').forEach((entrada) => {
      entrada.addEventListener('change', () => {
        // uma peça por lugar (cabeça, olhos...)
        if (entrada.name === 'roupa' && entrada.checked) {
          todos(`input[name="roupa"][data-lugar="${entrada.dataset.lugar}"]`).forEach((o) => { if (o !== entrada) o.checked = false; });
        }
        vestir();
      });
    });
    vestir();

    // os olhos olham para onde a pessoa toca, como no app
    const pupilas = todos('.pou-pupil', robo);
    let quadro = 0;
    const olhar = (ev) => {
      if (quadro) return;
      const { clientX, clientY } = ev;
      quadro = requestAnimationFrame(() => {
        quadro = 0;
        const c = robo.getBoundingClientRect();
        const dx = clientX - (c.left + c.width / 2);
        const dy = clientY - (c.top + c.height * 0.35);
        const dist = Math.hypot(dx, dy) || 1;
        const passo = Math.min(1, dist / 200) * 4;
        pupilas.forEach((p) => { p.style.transform = `translate(${(dx / dist) * passo}px, ${(dy / dist) * passo}px)`; });
      });
    };
    window.addEventListener('pointermove', olhar, { passive: true });
    window.addEventListener('pointerdown', olhar, { passive: true });
  }

  /* ---------- Pedidos por voz (frases que o app entende: static/mobile/voz_comandos.js) ---------- */
  const resposta = $('voz-resposta');
  if (resposta) {
    const agora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const RESPOSTAS = {
      'abrir histórias': ['nobi-le', () => 'Abrindo os livros! 📖'],
      'quero pintar': ['nobi-feliz', () => 'Hora de pintar! 🎨'],
      'abrir a loja': ['nobi-festa', () => 'Vamos ver o que suas moedas compram! 🎁'],
      'que horas são?': ['bicho-robo', () => 'Agora são ' + agora() + '. 🕐'],
      'como está o tempo?': ['bicho-robo', () => 'Abrindo a tela do tempo! 🌦️'],
      'boa noite': ['nobi-dorme', () => 'Boa noite! Até amanhã. 💤']
    };
    todos('[data-pedido]').forEach((botao) => {
      botao.addEventListener('click', () => {
        const r = RESPOSTAS[botao.dataset.pedido];
        if (!r) return;
        $('voz-robo').src = 'img/' + r[0] + '.webp';
        resposta.textContent = r[1]();
      });
    });
  }

  /* ---------- Jogos por idade (lista do app: static/mobile/jogos_dados.js) ---------- */
  const cantos = $('jogos-cantos');
  if (cantos && window.NOBI_CATEGORIAS) {
    const mostrar = (faixa) => {
      let total = 0;
      const cartoes = [];
      window.NOBI_CATEGORIAS.forEach((categoria) => {
        const jogos = categoria.itens.filter((j) => String(j.serve || '').split(' ').includes(faixa));
        if (!jogos.length) return;
        total += jogos.length;
        const cartao = document.createElement('article');
        cartao.className = 'canto';
        cartao.style.setProperty('--escura', categoria.escura);
        const titulo = document.createElement('h3');
        const desenho = document.createElement('span');
        desenho.setAttribute('aria-hidden', 'true');
        desenho.textContent = categoria.emoji;
        const quantos = document.createElement('small');
        quantos.textContent = jogos.length;
        titulo.append(desenho, categoria.nome, quantos);
        const lista = document.createElement('ul');
        jogos.forEach((j) => {
          const item = document.createElement('li');
          item.textContent = j.emoji + ' ' + j.nome;
          lista.appendChild(item);
        });
        cartao.append(titulo, lista);
        cartoes.push(cartao);
      });
      cantos.replaceChildren(...cartoes);
      $('jogos-total').textContent = `${total} jogos para ${faixa.replace('-', ' a ')} anos`;
    };
    todos('input[name="idade"]').forEach((i) => i.addEventListener('change', () => mostrar(i.value)));
    mostrar((document.querySelector('input[name="idade"]:checked') || {}).value || '3-5');
  }

  /* ---------- Barra de baixar (celular): só depois que os botões da capa saem da tela ---------- */
  const barra = document.querySelector('.barra-mobile');
  const botoesCapa = document.querySelector('.hero .acoes');
  if (barra && botoesCapa && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => barra.classList.toggle('escondida', e.isIntersecting)).observe(botoesCapa);
  }

  /* ---------- Carrossel das telas ---------- */
  const trilho = $('trilho');
  if (trilho) {
    const telas = todos('figure', trilho);
    const carrossel = trilho.closest('.carrossel');
    const pontos = carrossel.querySelector('.pontos');
    // a tela mais perto do meio
    const atual = () => {
      const meio = trilho.getBoundingClientRect().left + trilho.clientWidth / 2;
      let melhor = 0, menor = Infinity;
      telas.forEach((t, i) => {
        const r = t.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - meio);
        if (d < menor) { menor = d; melhor = i; }
      });
      return melhor;
    };
    const irPara = (i) => {
      const r = telas[(i + telas.length) % telas.length].getBoundingClientRect();
      const meio = trilho.getBoundingClientRect().left + trilho.clientWidth / 2;
      trilho.scrollBy({ left: r.left + r.width / 2 - meio, behavior: semMovimento ? 'auto' : 'smooth' });
    };
    const marcar = (i) => todos('button', pontos).forEach((b, j) => b.setAttribute('aria-current', String(i === j)));
    telas.forEach((t, i) => {
      const ponto = document.createElement('button');
      ponto.type = 'button';
      ponto.setAttribute('aria-label', 'Ver a tela ' + (i + 1) + ': ' + t.querySelector('figcaption b').textContent);
      ponto.addEventListener('click', () => irPara(i));
      pontos.appendChild(ponto);
    });
    marcar(0);
    todos('[data-passo]', carrossel).forEach((b) => b.addEventListener('click', () => irPara(atual() + Number(b.dataset.passo))));
    let pedido = 0, parado = 0, ultima = 0;
    trilho.addEventListener('scroll', () => {
      if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; marcar(atual()); });
      clearTimeout(parado);
      parado = setTimeout(() => {
        const i = atual();
        if (i !== ultima) { ultima = i; $('carrossel-aviso').textContent = 'Tela ' + (i + 1) + ' de ' + telas.length; }
      }, 150);
    }, { passive: true });
  }
})();

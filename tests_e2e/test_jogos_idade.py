"""
Jogos por idade (docs/JOGOS_POR_IDADE.md): cada jogo novo é jogado de verdade até a comemoração, e o menu da
criança mostra o que combina com a idade.

O relógio do navegador é adiantado (page.clock) para não esperar as pausas entre uma rodada e outra.
"""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401
from test_painel_toque import _celular, _fim

SEM_AVISOS = "#media-time-release-modal,#jarvis-alerta-topo,#routine-alarm-modal{display:none!important}"
CALADO = """() => { window.__falas = []; window.playTone = () => {};
  window.speak = (t, o) => { window.__falas.push(t); if (o && o.onEnd) setTimeout(o.onEnd, 5); };
  window.confetti = () => {}; }"""


@pytest.fixture(scope="module")
def casa():
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4, "idioma": "pt"})
        yield base


def _crianca(navegador, base, largura=393, altura=851):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=True, has_touch=True,
                                reduced_motion="reduce")
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.clock.install()
    pg.goto(base + "/")
    pg.wait_for_function("() => window.KidAppShell && window.KidGames && window.KidIdade")
    # a idade chega do servidor: sem ela o jogo abriria como de 3 a 5 anos
    pg.wait_for_function("() => typeof appState !== 'undefined' && appState.config && appState.config.child_age !== undefined")
    pg.clock.run_for(2000)
    pg.add_style_tag(content=SEM_AVISOS)
    pg.evaluate(CALADO)
    return pg


def _fim_do_jogo(pg):
    return pg.locator("#modal-body .kg-end").count() == 1


def _robo(pg):
    missao = pg.get_attribute("#modal-body .kj-missao", "data-alvo").split(",")
    # o menor pedaço que, repetido, faz a missão inteira
    vezes = next(v for v in (3, 2, 1) if len(missao) % v == 0 and missao == missao[:len(missao) // v] * v
                 and (v == 1 or pg.locator("#modal-body .kj-vezes").count()))
    for c in missao[:len(missao) // vezes]:
        _clicar(pg, f'.kg-cmd[data-id="{c}"]')
    for _ in range(vezes - 1):
        _clicar(pg, ".kj-vezes")
    _clicar(pg, ".kg-play")
    pg.clock.run_for(len(missao) * 900 + 600)


def _abrir(pg, jogo, fase=0, chave=None):
    pg.evaluate("try { closeModal(false) } catch (e) {}")
    pg.clock.run_for(400)
    pg.evaluate("localStorage.clear()")  # cada jogo começa na primeira fase (ou na pedida)
    if fase:
        pg.evaluate("([k, f]) => localStorage.setItem('jk_fase_' + k, f)", [chave or CHAVE_FASE[jogo], str(fase)])
    assert pg.evaluate(f"KidGames.abrir('{jogo}')"), jogo
    pg.clock.run_for(600)
    if fase:
        assert pg.inner_text("#modal-body .kg-fase b") == str(fase + 1), (jogo, fase)


def _clicar(pg, seletor):
    # dispatchEvent: peças desenhadas (SVG) não têm .click()
    pg.evaluate("""s => { const e = document.querySelector('#modal-body ' + s); if (!e) throw new Error('sem ' + s);
        e.dispatchEvent(new MouseEvent('click', { bubbles: true })); }""", seletor)


def _clicar_tela(pg, seletor):
    pg.evaluate("s => document.querySelector(s).click()", seletor)


# ---------- como cada jogo se resolve ----------
def _quiz(pg):
    """Motor de perguntas: toca nas opções até a certa (depois de 2 erros ela pisca)."""
    for _ in range(12):
        if pg.evaluate("!!document.querySelector('#modal-body .kg-opt.kg-ok')"):
            break
        _clicar(pg, ".kg-opt.kg-hint" if pg.locator("#modal-body .kg-opt.kg-hint").count() else ".kg-opt:not(.kg-dim):not(.kg-no)")
        pg.clock.run_for(600)


def _quebra_cabeca(pg):
    for i in pg.eval_on_selector_all("#modal-body .kj-qc-peca", "l => l.map(e => e.dataset.i)"):
        _clicar(pg, f'.kj-qc-peca[data-i="{i}"]')
        _clicar(pg, f'.kj-qc-lugar[data-i="{i}"]')


def _torre(pg):
    modelo = pg.eval_on_selector_all("#modal-body .kj-torre-modelo .kj-bloco",
                                     "l => l.map(e => [e.style.getPropertyValue('--c'), e.textContent])")
    for cor, forma in modelo:
        pg.evaluate("""([cor, forma]) => [...document.querySelectorAll('#modal-body .kj-bloco-btn')].find(b => {
            const s = b.firstElementChild; return s.style.getPropertyValue('--c') === cor && s.textContent === forma; }).click()""", [cor, forma])


def _silabas(pg):
    for _ in range(int(pg.get_attribute("#modal-body .kj-palmar", "data-n"))):
        _clicar(pg, ".kj-palmar")
    _clicar(pg, ".kj-ok")


def _ritmo(pg):
    pg.clock.run_for(5000)  # Nobi toca o ritmo primeiro
    for k in pg.get_attribute("#modal-body .kj-palco", "data-seq").split(","):
        _clicar(pg, f'.kj-tambor[data-k="{k}"]')
        pg.clock.run_for(100)


def _so_esperar(pg):
    pg.clock.run_for(5000)


def _reta(pg):
    reta = pg.locator("#modal-body .kj-reta")
    alvo, maximo = float(reta.get_attribute("data-alvo")), float(reta.get_attribute("data-max"))
    caixa = reta.bounding_box()
    pg.mouse.click(caixa["x"] + caixa["width"] * alvo / maximo, caixa["y"] + caixa["height"] / 2)


def _dezenas(pg):
    bancada = pg.locator("#modal-body .kj-bancada[data-alvo]")
    if bancada.count():  # montar o número
        n = int(bancada.get_attribute("data-alvo"))
        for _ in range(n // 10):
            _clicar(pg, '.kj-mais[data-v="10"]')
        for _ in range(n % 10):
            _clicar(pg, '.kj-mais[data-v="1"]')
        _clicar(pg, ".kj-ok")
    else:
        _clicar(pg, f'.kj-resp[data-v="{pg.get_attribute("#modal-body .kj-palco", "data-alvo")}"]')


def _mercadinho(pg):
    falta = int(pg.get_attribute("#modal-body .kj-caixa", "data-alvo"))
    moedas = sorted((int(v) for v in pg.eval_on_selector_all("#modal-body .kj-linha > .kj-moeda", "l => l.map(e => e.dataset.v)")), reverse=True)
    for v in moedas:
        while falta >= v:
            _clicar(pg, f'.kj-linha > .kj-moeda[data-v="{v}"]')
            falta -= v
    _clicar(pg, ".kj-ok")


def _monte_palavra(pg):
    for pedaco in pg.get_attribute("#modal-body .kj-vagas", "data-resposta").split("|"):
        pg.evaluate("p => [...document.querySelectorAll('#modal-body .kj-ficha')].find(b => !b.disabled && b.textContent === p).click()", pedaco)


def _caca(pg):
    for p in json.loads(pg.get_attribute("#modal-body .kj-palco", "data-pos")):
        _clicar(pg, f'.kj-caca [data-r="{p["r0"]}"][data-c="{p["c0"]}"]')
        _clicar(pg, f'.kj-caca [data-r="{p["r1"]}"][data-c="{p["c1"]}"]')


def _tangram(pg):
    for k in pg.eval_on_selector_all("#modal-body .kj-peca", "l => l.map(e => e.dataset.k)"):
        _clicar(pg, f'.kj-peca[data-k="{k}"]')
        while pg.locator("#modal-body .kj-virar").count() and pg.get_attribute(f'#modal-body .kj-peca[data-k="{k}"]', "data-giro") != "0":
            _clicar(pg, ".kj-virar")
        _clicar(pg, f'.kj-vao[data-k="{k}"]')


def _espelho(pg):
    for casa in pg.get_attribute("#modal-body .kj-espelho", "data-alvo").split(","):
        r, c = casa.split(":")
        _clicar(pg, f'.kj-azulejo[data-r="{r}"][data-c="{c}"]')


def _sequencia(pg):
    pg.clock.run_for(7000)  # os quadrados acendem primeiro
    for k in pg.get_attribute("#modal-body .kj-blocos", "data-seq").split(","):
        _clicar(pg, f'.kj-quad[data-k="{k}"]')
        pg.clock.run_for(100)


def _corpo(pg):
    _clicar(pg, f'.kj-ponto[data-p="{pg.get_attribute("#modal-body .kj-palco", "data-alvo")}"]')


def _velha(pg):
    if pg.locator('#modal-body .kj-jogo[data-j="velha"]').count():
        _clicar(pg, '.kj-jogo[data-j="velha"]')
    for _ in range(9):
        if _fim_do_jogo(pg) or not pg.locator("#modal-body .kj-velha").count():
            return
        pg.evaluate("() => { const c = [...document.querySelectorAll('#modal-body .kj-velha button')].find(b => !b.textContent); if (c) c.click(); }")
        pg.clock.run_for(1000)


def _esperar(pg):
    """Toca só quando é a vez: verde e, depois que a regra muda (3 acertos na fase 2), roxo."""
    for _ in range(60):
        fase2 = pg.locator("#modal-body .kg-fase").count() == 1
        estrelas = pg.locator("#modal-body .kg-star.on").count()
        vez = "purple" if fase2 and estrelas >= 3 else "green"
        if pg.locator(f"#modal-body .kg-light.{vez}").count():
            _clicar(pg, ".kg-light")
            return
        pg.clock.run_for(300)


def _resposta(pg):
    _clicar(pg, f'.kj-resp[data-v="{pg.get_attribute("#modal-body .kj-palco", "data-alvo")}"]')


def _fracoes(pg):
    if pg.locator("#modal-body .kj-reta").count():
        _reta(pg)
    else:
        _resposta(pg)


def _mesada(pg):
    if pg.locator("#modal-body .kj-guardar").count():
        _clicar(pg, ".kj-guardar")
    else:
        _resposta(pg)


def _cruzadinha(pg):
    for _ in range(80):
        if _fim_do_jogo(pg) or not pg.locator("#modal-body .kj-cz-dica").count():
            return
        falta = pg.get_attribute("#modal-body .kj-cz-dica", "data-falta")
        if not falta:
            return  # rodada completa: a próxima cruzadinha vem em seguida
        pg.evaluate("l => [...document.querySelectorAll('#modal-body .kj-cz-letra')].find(b => b.textContent === l).click()", falta[0])


def _mapa(pg):
    if pg.locator("#modal-body .kj-mapa:not(.pequeno)").count():
        _clicar(pg, f'.kj-uf[data-uf="{pg.get_attribute("#modal-body .kj-palco", "data-alvo")}"]')
    else:
        _resposta(pg)


def _em_ordem(pg):
    if not pg.locator("#modal-body .kj-ordem").count():
        _resposta(pg)
        return
    for v in sorted(pg.eval_on_selector_all("#modal-body .kj-cartao", "l => l.map(e => Number(e.dataset.v))")):
        _clicar(pg, f'.kj-cartao[data-v="{v}"]')


def _programar(pg):
    """Monta o programa que o próprio mapa traz como solução e roda."""
    repetir = pg.locator("#modal-body .kj-prog-repetir")
    if repetir.count() and repetir.get_attribute("aria-pressed") != "true":
        _clicar(pg, ".kj-prog-repetir")
    for bloco in pg.get_attribute("#modal-body .kj-palco", "data-alvo").split():
        for _ in range(int(bloco[1:] or 1)):
            _clicar(pg, f'.kj-prog-bloco[data-c="{bloco[0]}"]')
    _clicar(pg, ".kj-prog-rodar")
    pg.clock.run_for(9000)


def _sudoku(pg):
    alvo = pg.get_attribute("#modal-body .kj-palco", "data-alvo")
    for i, numero in enumerate(alvo):
        casa = f'.kj-su-casa[data-i="{i}"]'
        if not pg.inner_text("#modal-body " + casa).strip():
            _clicar(pg, casa)
            _clicar(pg, f'.kj-su-num[data-v="{numero}"]')


def _nono(pg):
    for i, ch in enumerate(pg.get_attribute("#modal-body .kj-palco", "data-alvo")):
        if ch == "#":
            _clicar(pg, f'.kj-nono-casa[data-i="{i}"]')


def _tesouro(pg):
    _clicar(pg, f'.kj-tes-casa[data-p="{pg.get_attribute("#modal-body .kj-palco", "data-alvo")}"]')


RESOLVER = {
    "quebra_cabeca": _quebra_cabeca, "torre_modelo": _torre, "rima": _quiz, "silabas": _silabas, "ritmo": _ritmo,
    "respirar": _so_esperar, "emocoes": _quiz, "esperar": _esperar,
    # 6 a 8 anos
    "tabuada": _quiz, "reta": _reta, "dezenas": _dezenas, "mercadinho": _mercadinho, "monte_palavra": _monte_palavra,
    "caca_palavras": _caca, "leia_responda": _quiz, "corpo": _corpo, "tangram": _tangram, "gira": _quiz,
    "espelho": _espelho, "sequencia": _sequencia, "tabuleiros": _velha,
    # 9 a 12 anos
    "fracoes": _fracoes, "calculo": _resposta, "decimais": _resposta, "medidas": _resposta, "mesada": _mesada,
    "fabrica": _quiz, "cruzadinha": _cruzadinha, "qual_escreve": _quiz, "leia_descubra": _quiz,
    "mapa_brasil": _mapa, "bandeiras": _resposta, "linha_tempo": _em_ordem, "natureza": _em_ordem, "internet_segura": _quiz,
    "vistas_3d": _resposta, "programar": _programar, "sudoku": _sudoku, "figura_escondida": _nono, "mapa_tesouro": _tesouro,
}
# as fases seguintes de cada jogo: a chave em que a fase fica guardada
CHAVE_FASE = {
    "quebra_cabeca": "Quebra-cabeça", "torre_modelo": "Monte a Torre", "rima": "Rima", "silabas": "Sílabas", "ritmo": "Ritmo",
    "tabuada": "Tabuada", "reta": "Onde Fica", "dezenas": "Dezenas", "mercadinho": "Mercadinho", "monte_palavra": "Monte a Palavra",
    "caca_palavras": "Caça-Palavras", "leia_responda": "Leia e Responda", "corpo": "Corpo Humano", "tangram": "Tangram",
    "gira": "Gira e Encaixa", "espelho": "Espelho", "sequencia": "Sequência",
    "fracoes": "Frações", "calculo": "Cálculo Mental", "decimais": "Porcentagem", "medidas": "Medidas", "mesada": "Mesada",
    "fabrica": "Fábrica de Palavras", "cruzadinha": "Cruzadinha", "qual_escreve": "Qual se escreve", "leia_descubra": "Leia e Descubra",
    "mapa_brasil": "Mapa do Brasil", "bandeiras": "Bandeiras", "linha_tempo": "Linha do Tempo", "natureza": "Natureza",
    "internet_segura": "Internet Segura", "vistas_3d": "Vistas 3D", "programar": "Programar",
    "sudoku": "Sudoku", "figura_escondida": "Figura Escondida", "mapa_tesouro": "Mapa do Tesouro",
}
FASES = {
    "quebra_cabeca": 3, "torre_modelo": 3, "rima": 2, "silabas": 3, "ritmo": 3, "tabuada": 3, "reta": 3, "dezenas": 3,
    "mercadinho": 3, "monte_palavra": 3, "caca_palavras": 3, "leia_responda": 2, "corpo": 3, "tangram": 3, "gira": 3,
    "espelho": 3, "sequencia": 3, "fracoes": 3, "calculo": 3, "decimais": 3, "medidas": 3, "mesada": 3,
    "fabrica": 3, "cruzadinha": 3, "qual_escreve": 3, "leia_descubra": 2, "mapa_brasil": 3, "bandeiras": 3, "linha_tempo": 3,
    "natureza": 3, "internet_segura": 2, "vistas_3d": 3, "programar": 3,
    "sudoku": 3, "figura_escondida": 3, "mapa_tesouro": 3,
}


def _jogar(pg, jogo, resolver=None):
    for _ in range(14):
        if _fim_do_jogo(pg):
            break
        (resolver or RESOLVER[jogo])(pg)
        pg.clock.run_for(3500)
    assert _fim_do_jogo(pg), (jogo, pg.inner_text("#modal-body")[:300], pg.erros)
    assert not pg.erros, pg.erros


@pytest.mark.parametrize("jogo", list(RESOLVER))
def test_jogo_vai_ate_a_comemoracao(casa, navegador, jogo):
    pg = _crianca(navegador, casa)
    _abrir(pg, jogo)
    _jogar(pg, jogo)
    pg.context.close()


@pytest.mark.parametrize("jogo,fase", [(j, f) for j, n in FASES.items() for f in range(1, n)])
def test_as_outras_fases_tambem_vao_ate_o_fim(casa, navegador, jogo, fase):
    pg = _crianca(navegador, casa)
    _abrir(pg, jogo, fase)
    _jogar(pg, jogo)
    pg.context.close()


def _magico(pg):
    for i, v in enumerate(pg.get_attribute("#modal-body .kj-palco", "data-alvo").split(",")):
        if not pg.inner_text(f'#modal-body .kj-mag-casa[data-i="{i}"]').strip():
            _clicar(pg, f'.kj-mag-casa[data-i="{i}"]')
            _clicar(pg, f'.kj-mag-ficha[data-v="{v}"]')


def _enigma(pg):
    for c, linha in enumerate(pg.get_attribute("#modal-body .kj-palco", "data-alvo").split("|")):
        for pessoa, coisa in enumerate(linha):
            _clicar(pg, f'.kj-enigma-casa[data-c="{c}"][data-p="{pessoa}"]')
            _clicar(pg, f'.kj-enigma-item[data-i="{coisa}"]')


def _mate(pg):
    for casa_ in pg.get_attribute("#modal-body .kj-palco", "data-alvo").split("-"):
        _clicar(pg, f'.kx-casa[data-i="{casa_}"]')


# os níveis que os jogos de sempre ganharam para quem tem 6 anos ou mais
NIVEIS = [("relogio", 7, "Relógio6", range(2), _quiz), ("relogio", 10, "Relógio9", range(2), _quiz),
          ("robo", 7, "RobôMissão", range(3), _robo), ("letras", 7, "Letras6", range(3), _quiz),
          ("ingles", 7, "Inglês", range(11, 13), _quiz), ("ingles", 10, "Inglês", range(13, 15), _quiz),
          ("tempo", 7, "Clima6", range(2), _quiz),
          # 9 anos ou mais: a versão difícil do mesmo jogo
          ("matriz", 10, "Quadrado Mágico 9", range(3), _magico), ("detetive", 10, "Detetive 9", range(3), _enigma),
          ("planetas", 10, "Planetas 9", range(3), _em_ordem), ("misturas", 10, "Misturas 9", range(3), _resposta),
          ("xadrez_mate", 10, "Xeque-mate", range(3), _mate)]


@pytest.mark.parametrize("jogo,idade,chave,fase,resolver",
                         [(j, i, c, f, r) for j, i, c, fases, r in NIVEIS for f in fases],
                         ids=[f"{j}-{i}anos-fase{f + 1}" for j, i, _, fases, _ in NIVEIS for f in fases])
def test_os_niveis_das_outras_idades(casa, navegador, jogo, idade, chave, fase, resolver):
    _api(casa, "/api/config", {"child_age": idade})
    try:
        pg = _crianca(navegador, casa)
        _abrir(pg, jogo, fase, chave)
        _jogar(pg, jogo, resolver)
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_historia_lendo_sozinho_a_partir_dos_6(casa, navegador):
    _api(casa, "/api/config", {"child_age": 7})
    try:
        pg = _crianca(navegador, casa)
        pg.evaluate("KidGames.abrir('historias')")
        pg.wait_for_selector(".kh-livro", timeout=15000)
        _clicar(pg, ".kh-livro")
        pg.wait_for_selector("#modal-body .kh-modo", timeout=15000)
        assert "Eu leio" in pg.inner_text("#modal-body .kh-modo")
        assert pg.locator("#modal-body .kh-prox.kh-travado").count() == 1  # tem que dar tempo de ler
        pg.clock.run_for(30000)
        assert pg.locator("#modal-body .kh-prox.kh-travado").count() == 0
        _clicar(pg, ".kh-modo")
        assert "Nobi lê" in pg.inner_text("#modal-body .kh-modo")
        assert not pg.erros, pg.erros
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_musica_de_cabeca(casa, navegador):
    _api(casa, "/api/config", {"child_age": 7})
    try:
        pg = _crianca(navegador, casa)
        pg.evaluate("() => { window.__notas = []; window.playTone = f => window.__notas.push(f); }")
        apertar = lambda k: pg.evaluate("k => document.querySelector('.kg-key[data-k=\"' + k + '\"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))", k)
        assert pg.evaluate("KidGames.abrir('musica')")
        pg.clock.run_for(600)
        _clicar(pg, '.kg-mus-card[data-id="livre"]')  # descobre o som de cada tecla
        pg.evaluate("window.__notas = []")
        for k in range(8):
            apertar(k)
        som = pg.evaluate("window.__notas")
        _clicar(pg, ".kg-mus-voltar")
        _clicar(pg, '.kg-mus-card[data-id="paozinho"]')
        _clicar(pg, ".kg-mus-decor")
        for _ in range(12):
            pg.evaluate("window.__notas = []")
            pg.clock.run_for(12000)  # Nobi toca o pedaço
            pedaco = [som.index(f) for f in pg.evaluate("window.__notas") if f in som]
            assert pedaco, "Nobi tinha que tocar um pedaço"
            for k in pedaco:
                apertar(k)
            if pg.evaluate("window.__falas.some(f => /Você tocou|Você é um músico|Você aprendeu/.test(f))"):
                break
        assert pg.evaluate("window.__falas.some(f => /Você tocou|Você é um músico|Você aprendeu/.test(f))"), pg.evaluate("window.__falas")
        assert not pg.erros, pg.erros
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


@pytest.mark.parametrize("idade,maior", [(7, 100), (10, 999)])
def test_continhas_grandes(casa, navegador, idade, maior):
    _api(casa, "/api/config", {"child_age": idade})
    try:
        pg = _crianca(navegador, casa)
        pg.evaluate("openMathMasterGame()")
        pg.clock.run_for(800)
        for op in ("soma", "subtracao", "multiplicacao", "divisao"):
            pg.evaluate("op => document.querySelector('.ct-opbtn[data-op=' + op + ']').click()", op)
            conta = pg.evaluate("LumiContinhas._estado.conta")
            assert conta["grande"] and conta["a"] <= maior, conta
            assert len(set(conta["opts"])) == 4 and conta["ans"] in conta["opts"], conta
            assert pg.locator("#ct-btn-cam").is_hidden()  # dedinhos só vão até 10
            antes = pg.inner_text("#ct-acertos")
            _clicar_tela(pg, f'.ct-resp[data-v="{conta["ans"]}"]')
            assert int(pg.inner_text("#ct-acertos")) == int(antes) + 1, (op, conta)
            pg.clock.run_for(2500)
        assert not pg.erros, pg.erros
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_calculo_guarda_o_melhor_tempo(casa, navegador):
    pg = _crianca(navegador, casa)
    _abrir(pg, "calculo")
    _jogar(pg, "calculo")
    assert int(pg.evaluate("localStorage.getItem('jk_recorde_calculo_0')")) >= 1
    assert any("Recorde" in f for f in pg.evaluate("window.__falas"))
    pg.context.close()


def test_mesada_guardando_tudo_da_para_comprar(casa, navegador):
    pg = _crianca(navegador, casa)
    _abrir(pg, "mesada", 2)
    _jogar(pg, "mesada")
    assert any("compraste" in f.lower() or "comprou" in f.lower() for f in pg.evaluate("window.__falas"))
    pg.context.close()


# os níveis de quem é mais velho (o mesmo jogo, outro conteúdo)
@pytest.mark.parametrize("jogo,idade", [("emocoes", 7), ("emocoes", 10), ("esperar", 7)])
def test_nivel_da_idade(casa, navegador, jogo, idade):
    _api(casa, "/api/config", {"child_age": idade})
    try:
        pg = _crianca(navegador, casa)
        _abrir(pg, jogo)
        if jogo == "emocoes":  # para quem já lê: pergunta e respostas escritas
            assert pg.locator("#modal-body .kg-opt.kj-texto").count() == 3
        else:
            assert pg.locator("#modal-body .kg-fase").count() == 1
        _jogar(pg, jogo)
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def _menu(pg, categoria):
    """Os jogos que a criança vê numa categoria (todas as páginas)."""
    pg.evaluate(f"KidAppShell.abrirCategoria('{categoria}')")
    pg.clock.run_for(600)
    nomes = []
    while True:
        nomes += pg.eval_on_selector_all("#kid-cat-list .kid-act-name", "l => l.map(e => e.textContent)")
        mais = pg.locator("#kid-cat-pager button[aria-label='Mais jogos']")
        if not mais.count() or mais.is_disabled():
            return nomes
        mais.click()
        pg.clock.run_for(600)


def test_a_idade_libera_os_jogos_e_os_pais_liberam_outros(casa, navegador):
    """A idade da primeira configuração (4 anos) já libera os jogos certos; no Painel os pais liberam mais."""
    pg = _crianca(navegador, casa)
    menu = _menu(pg, "descobrir")
    assert menu and "Mapa do Brasil" not in menu  # de 9 a 12 não vem liberado aos 4
    _fim(pg)
    try:
        pais = _celular(navegador, casa)
        pais.evaluate("PainelApp.irParaAba('midia')")
        pais.wait_for_timeout(300)
        pais.evaluate("PainelApp.abrirTela('jogos')")
        pais.wait_for_timeout(600)
        botao = pais.locator('#adm-jogos-lista [data-jogo="kid_brasil"]')
        assert botao.get_attribute("aria-pressed") == "false"
        botao.scroll_into_view_if_needed()
        botao.click()
        pais.wait_for_timeout(900)
        assert botao.get_attribute("aria-pressed") == "true"
        _fim(pais)
        pg = _crianca(navegador, casa)
        assert "Mapa do Brasil" in _menu(pg, "descobrir")
        _fim(pg)
    finally:
        _api(casa, "/api/config", {"jogos_extras": []})


def test_programar_errado_bate_e_deixa_arrumar(casa, navegador):
    pg = _crianca(navegador, casa)
    _abrir(pg, "programar")
    for _ in range(6):
        _clicar(pg, '.kj-prog-bloco[data-c="A"]')
    assert pg.locator("#modal-body .kj-prog-chip").count() == 1  # tocar de novo no mesmo bloco soma
    _clicar(pg, '.kj-prog-bloco[data-c="A"]')  # passou de 6: vira outro
    _clicar(pg, ".kj-prog-rodar")
    pg.clock.run_for(9000)
    assert any("parede" in f or "antes da estrela" in f for f in pg.evaluate("window.__falas"))
    assert pg.locator("#modal-body .kg-star.on").count() == 0
    assert pg.locator("#modal-body .kj-prog-chip").count() == 2  # o programa continua lá para arrumar
    _clicar(pg, '.kj-prog-chip[data-i="1"]')  # tocar num bloco montado tira
    assert pg.locator("#modal-body .kj-prog-chip").count() == 1
    _fim(pg)


@pytest.mark.parametrize("largura,altura", [(360, 640), (412, 915)])
def test_programar_controles_ao_alcance_do_polegar(casa, navegador, largura, altura):
    pg = _crianca(navegador, casa, largura, altura)
    _abrir(pg, "programar", 2)  # a fase com mais botões
    for c in ("A", "E", "D", "S", "A"):  # programa montado não pode empurrar os botões para fora
        _clicar(pg, f'.kj-prog-bloco[data-c="{c}"]')
    caixas = pg.eval_on_selector_all("#modal-body :is(.kj-prog-bloco, .kj-prog-rodar, .kj-prog-apagar, .kj-prog-repetir)",
                                     "l => l.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.top, r.bottom]; })")
    assert len(caixas) == 7 and min(min(c[0], c[1]) for c in caixas) >= 56
    assert min(c[2] for c in caixas) > altura / 2 and max(c[3] for c in caixas) <= altura  # embaixo e sem rolar
    _fim(pg)


def test_sudoku_numero_errado_nao_entra(casa, navegador):
    pg = _crianca(navegador, casa)
    _abrir(pg, "sudoku")
    alvo = pg.get_attribute("#modal-body .kj-palco", "data-alvo")
    i = next(k for k in range(len(alvo)) if not pg.inner_text(f'#modal-body .kj-su-casa[data-i="{k}"]').strip())
    _clicar(pg, f'.kj-su-casa[data-i="{i}"]')
    _clicar(pg, f'.kj-su-num[data-v="{int(alvo[i]) % 4 + 1}"]')  # outro número
    assert not pg.inner_text(f'#modal-body .kj-su-casa[data-i="{i}"]').strip()
    assert any("linha" in f for f in pg.evaluate("window.__falas")[1:])
    _fim(pg)


def test_figura_escondida_da_para_terminar_so_com_dicas(casa, navegador):
    pg = _crianca(navegador, casa)
    _abrir(pg, "figura_escondida")
    for _ in range(30):
        if pg.locator("#modal-body .kg-star.on").count():
            break
        _clicar(pg, ".kj-nono-dica")
    assert pg.locator("#modal-body .kg-star.on").count() == 1
    _fim(pg)


def test_mapa_do_tesouro_diz_onde_a_crianca_tocou(casa, navegador):
    pg = _crianca(navegador, casa)
    _abrir(pg, "mapa_tesouro")
    certo = pg.get_attribute("#modal-body .kj-palco", "data-alvo")
    errado = "0,0" if certo != "0,0" else "1,0"
    _clicar(pg, f'.kj-tes-casa[data-p="{errado}"]')
    nome = "A1" if errado == "0,0" else "B1"
    assert pg.inner_text(f'#modal-body .kj-tes-casa[data-p="{errado}"]').strip() == nome
    _fim(pg)


@pytest.mark.parametrize("jogo,de_menor,de_maior", [
    ("matriz", ".klg-grade", ".kj-magico"), ("detetive", ".klg-pistas", ".kj-pistas"),
    ("planetas", ".kg-space", ".kj-ordem"), ("misturas", ".kg-mix", ".kj-lista")])
def test_a_versao_dificil_so_abre_a_partir_dos_9(casa, navegador, jogo, de_menor, de_maior):
    try:
        for idade, ve, nao_ve in ((8, de_menor, de_maior), (9, de_maior, de_menor)):
            _api(casa, "/api/config", {"child_age": idade})
            pg = _crianca(navegador, casa)
            _abrir(pg, jogo)
            assert pg.locator("#modal-body " + ve).count() and not pg.locator("#modal-body " + nao_ve).count(), (jogo, idade)
            assert not pg.erros, pg.erros
            pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_partida_de_xadrez_contra_o_nobi_e_em_familia(casa, navegador):
    _api(casa, "/api/config", {"child_age": 10})
    try:
        pg = _crianca(navegador, casa)
        _abrir(pg, "xadrez")
        assert pg.locator("#modal-body .kx-hub-btn").count() == 6
        _clicar(pg, '.kx-hub-btn[data-id="xadrez_partida"]')
        pg.clock.run_for(600)
        tabuleiro = lambda: pg.eval_on_selector_all("#modal-body .kx-casa", "l => l.map(e => e.textContent)")
        inicio = tabuleiro()
        _clicar(pg, '.kx-casa[data-i="52"]')  # peão do rei
        assert pg.locator("#modal-body .kx-casa.pode").count() == 2
        _clicar(pg, '.kx-casa[data-i="36"]')
        pg.clock.run_for(1500)  # o Nobi responde
        depois = tabuleiro()
        assert depois[:32] != inicio[:32] and pg.inner_text("#modal-body .kj-vez") == "Sua vez!"
        _clicar(pg, ".kx-dica")
        assert pg.locator("#modal-body .kx-casa.kx-marca").count() == 2
        _clicar(pg, ".kx-voltar")
        assert tabuleiro() == inicio
        # em família: o mate mais curto do xadrez termina a partida
        _clicar(pg, ".kx-modo8")
        pg.clock.run_for(300)
        for de, para in ((53, 45), (12, 28), (54, 38), (3, 39)):
            _clicar(pg, f'.kx-casa[data-i="{de}"]')
            _clicar(pg, f'.kx-casa[data-i="{para}"]')
        pg.clock.run_for(2500)
        assert _fim_do_jogo(pg) and not pg.erros, pg.erros
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_quem_tem_menos_de_9_nao_ve_partida_no_xadrez(casa, navegador):
    _api(casa, "/api/config", {"child_age": 7})
    try:
        pg = _crianca(navegador, casa)
        _abrir(pg, "xadrez")
        assert pg.locator("#modal-body .kx-hub-btn").count() == 4
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_nos_desafios_o_erro_nao_passa(casa, navegador):
    _api(casa, "/api/config", {"child_age": 10})
    try:
        pg = _crianca(navegador, casa)
        # quadrado mágico: número errado não entra
        _abrir(pg, "matriz")
        alvo = pg.get_attribute("#modal-body .kj-palco", "data-alvo").split(",")
        vaga = next(i for i in range(9) if not pg.inner_text(f'#modal-body .kj-mag-casa[data-i="{i}"]').strip())
        errado = next(v for v in pg.eval_on_selector_all("#modal-body .kj-mag-ficha", "l => l.map(e => e.dataset.v)") if v != alvo[vaga])
        _clicar(pg, f'.kj-mag-casa[data-i="{vaga}"]')
        _clicar(pg, f'.kj-mag-ficha[data-v="{errado}"]')
        assert not pg.inner_text(f'#modal-body .kj-mag-casa[data-i="{vaga}"]').strip()
        # enigma: resposta trocada mostra a pista que não bate
        _abrir(pg, "detetive")
        certo = pg.get_attribute("#modal-body .kj-palco", "data-alvo")
        trocado = certo[1] + certo[0] + certo[2:]
        for pessoa, coisa in enumerate(trocado):
            _clicar(pg, f'.kj-enigma-casa[data-p="{pessoa}"]')
            _clicar(pg, f'.kj-enigma-item[data-i="{coisa}"]')
        pg.clock.run_for(2500)
        assert pg.locator("#modal-body .kj-pistas li.errada").count() == 1
        assert not pg.locator("#modal-body .kg-star.on").count()
        # xeque-mate: um lance que não é mate não mexe o tabuleiro
        _abrir(pg, "xadrez_mate")
        de, para = map(int, pg.get_attribute("#modal-body .kj-palco", "data-alvo").split("-"))
        antes = pg.eval_on_selector_all("#modal-body .kx-casa", "l => l.map(e => e.textContent)")
        _clicar(pg, f'.kx-casa[data-i="{de}"]')
        outros = [i for i in pg.eval_on_selector_all("#modal-body .kx-casa.pode", "l => l.map(e => Number(e.dataset.i))") if i != para]
        if outros:
            _clicar(pg, f'.kx-casa[data-i="{outros[0]}"]')
            assert pg.eval_on_selector_all("#modal-body .kx-casa", "l => l.map(e => e.textContent)") == antes
        assert not pg.erros, pg.erros
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4})


def test_o_que_ja_sai_no_idioma_nao_volta_para_o_tradutor(casa, navegador):
    """Figura Escondida, Cruzadinha e o fim do Xadrez já vêm no idioma: o app não pede tradução de novo."""
    _api(casa, "/api/config", {"child_age": 10, "idioma": "en"})
    try:
        pg = _crianca(navegador, casa)
        pedidas = []
        pg.on("request", lambda r: r.url.endswith("/api/traduzir") and pedidas.extend(r.post_data_json["textos"]))
        pg.evaluate("() => { window.__falas = []; window.speak = (t, o) => window.__falas.push([t, !!(o && o.jaTraduzido)]); }")
        for jogo in ("figura_escondida", "cruzadinha"):
            _abrir(pg, jogo)
            pg.clock.run_for(1500)
        assert pg.locator("#modal-body .kj-cz-seta").count() == 2
        _abrir(pg, "xadrez")
        _clicar(pg, '.kx-hub-btn[data-id="xadrez_partida"]')
        pg.clock.run_for(600)
        _clicar(pg, ".kx-modo8")
        pg.clock.run_for(300)
        for de, para in ((53, 45), (12, 28), (54, 38), (3, 39)):
            _clicar(pg, f'.kx-casa[data-i="{de}"]')
            _clicar(pg, f'.kx-casa[data-i="{para}"]')
        pg.clock.run_for(2500)
        pg.wait_for_timeout(800)  # o tradutor junta os pedidos antes de mandar
        assert _fim_do_jogo(pg) and not pg.erros, pg.erros
        fim = [pronto for texto, pronto in pg.evaluate("window.__falas") if "Black won" in texto]
        assert fim == [True], fim
        assert not {"Paint", "Empty", "Hint", "Previous clue", "Next clue", "Checkmate! Black won!"} & set(pedidas), pedidas
        pg.context.close()
    finally:
        _api(casa, "/api/config", {"child_age": 4, "idioma": "pt"})

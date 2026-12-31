"""
Jogos por idade (docs/JOGOS_POR_IDADE.md): cada jogo novo é jogado de verdade até a comemoração, e o menu da
criança mostra o que combina com a idade.

O relógio do navegador é adiantado (page.clock) para não esperar as pausas entre uma rodada e outra.
"""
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


def _abrir(pg, jogo):
    pg.evaluate("try { closeModal(false) } catch (e) {}")
    pg.clock.run_for(400)
    assert pg.evaluate(f"KidGames.abrir('{jogo}')"), jogo
    pg.clock.run_for(600)
    pg.evaluate("localStorage.clear()")  # cada jogo começa na primeira fase


def _clicar(pg, seletor):
    pg.evaluate("s => { const e = document.querySelector('#modal-body ' + s); if (!e) throw new Error('sem ' + s); e.click(); }", seletor)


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


RESOLVER = {
    "quebra_cabeca": _quebra_cabeca, "torre_modelo": _torre, "rima": _quiz, "silabas": _silabas, "ritmo": _ritmo,
    "respirar": _so_esperar, "emocoes": _quiz, "esperar": _esperar,
}


def _jogar(pg, jogo):
    for _ in range(14):
        if _fim_do_jogo(pg):
            break
        RESOLVER[jogo](pg)
        pg.clock.run_for(3500)
    assert _fim_do_jogo(pg), (jogo, pg.inner_text("#modal-body")[:300], pg.erros)
    assert not pg.erros, pg.erros


@pytest.mark.parametrize("jogo", list(RESOLVER))
def test_jogo_vai_ate_a_comemoracao(casa, navegador, jogo):
    pg = _crianca(navegador, casa)
    _abrir(pg, jogo)
    _jogar(pg, jogo)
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

"""
Abertura leve: as atividades antigas de tela grande ficam em hud_telas_grandes.js.
Em tela grande o arquivo carrega junto, como se fosse um só; no celular, só se uma atividade antiga for pedida.
"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401
from test_painel_toque import _fim

RODOU = "() => typeof BANCO_DINOSSAUROS !== 'undefined'"  # só existe se o arquivo grande rodou
ABRIR = """async n => { await window[n](); await new Promise(ok => setTimeout(ok, 250));
  const m = document.getElementById('activity-modal');
  const r = { aberto: m.classList.contains('open'), titulo: document.getElementById('modal-title').textContent };
  closeModal(false); return r; }"""


@pytest.fixture(scope="module")
def casa():
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4, "idioma": "pt"})
        yield base


def _pagina(navegador, base, celular):
    tamanho = {"width": 390, "height": 844} if celular else {"width": 1280, "height": 720}
    ctx = navegador.new_context(viewport=tamanho, is_mobile=celular, has_touch=celular)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(base + "/")
    pg.wait_for_function("() => window.NOBI_CATEGORIAS && typeof closeModal === 'function' && window.KidGames")
    pg.wait_for_timeout(1200)
    pg.evaluate("() => { window.speak = () => {}; window.playTone = () => {}; window.confetti = () => {}; }")
    return pg


def test_em_tela_grande_carrega_junto_e_as_telas_abrem(navegador, casa):
    pg = _pagina(navegador, casa, celular=False)
    assert pg.evaluate(RODOU)
    # entra logo depois do principal e antes dos outros, como quando era um arquivo só
    ordem = pg.evaluate("() => [...document.scripts].map(s => s.src.split('/').pop().split('?')[0]).filter(n => n.startsWith('hud_'))")
    assert ordem == ["hud_principal.js", "hud_telas_grandes.js", "hud_jogos_arcade.js", "hud_voz_bateria.js"]
    nomes = [n for n in pg.evaluate("() => NOBI_TELAS_GRANDES") if n.startswith(("open", "abrir"))]
    assert len(nomes) > 20
    for nome in nomes + ["abrirModalSemaforo", "abrirModalLeitner"]:
        assert pg.evaluate(ABRIR, nome)["aberto"], nome
    _fim(pg)


def test_no_celular_so_carrega_se_pedirem_e_as_telas_do_celular_continuam(navegador, casa):
    pg = _pagina(navegador, casa, celular=True)
    assert not pg.evaluate(RODOU)

    # atividades que têm tela própria no celular: abrem a do celular, sem carregar o arquivo grande
    antes = {n: pg.evaluate(ABRIR, n)
             for n in ("openBooksLibrary", "openStarkPaint", "openLiteracyAcademy", "openWeatherSeasonsModal")}
    assert all(r["aberto"] for r in antes.values()), antes
    assert not pg.evaluate(RODOU)

    # se algo pedir uma atividade que só existe na antiga, o arquivo vem na hora do pedido, uma vez só
    pg.evaluate("() => { abrirModalLeitner(); abrirModalLeitner(); }")
    pg.wait_for_function("() => /BAÚ/.test(document.getElementById('modal-title').textContent)")
    assert pg.evaluate(RODOU)
    assert pg.locator("script[src*='hud_telas_grandes']").count() == 1
    pg.evaluate("closeModal(false)")

    # carregar o arquivo não pode devolver as telas de tela grande ao lugar das do celular
    assert pg.evaluate("""() => ['openBooksLibrary', 'openStarkPaint', 'openLiteracyAcademy', 'openWeatherSeasonsModal']
        .every(n => window[n].__kid)""")
    depois = {n: pg.evaluate(ABRIR, n) for n in antes}
    assert depois == antes
    _fim(pg)

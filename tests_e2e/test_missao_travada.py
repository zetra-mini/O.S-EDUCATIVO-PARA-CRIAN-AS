"""
Missão que trava a tela: a tela inteira já diz o que fazer. Nenhum aviso por cima dela.
"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401
from test_painel_toque import _fim


@pytest.fixture(scope="module")
def casa():
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4, "idioma": "pt"})
        yield base


def test_missao_que_trava_nao_ganha_aviso_por_cima(navegador, casa):
    ctx = navegador.new_context(viewport={"width": 393, "height": 851}, is_mobile=True, has_touch=True, service_workers="block")
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(casa + "/")
    pg.wait_for_function("() => window.KidAppShell && typeof showToast === 'function'")
    pg.wait_for_timeout(1500)
    r = _api(casa, "/api/admin/missoes", {"titulo": "Guardar os brinquedos", "descricao": "x", "recompensa": 1,
                                          "icone": "⭐", "trava_tela": True})
    assert r.get("trava_tela") is True, r
    pg.wait_for_selector("#kid-missao-trava", timeout=20000)
    pg.wait_for_timeout(5000)  # tempo de o aviso da missão nova chegar
    assert pg.locator("#jarvis-alerta-topo").count() == 0
    _fim(pg)

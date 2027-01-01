"""
Dentro do app Nobi Pais (Android ou iPhone) o Painel ocupa a tela inteira: a faixa de cima do app sai,
e o "Trocar de aparelho" (e o "Atualizar") passam para o próprio Painel. Fora do app nada disso aparece.
"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _entrar_painel, navegador, servidor  # noqa: F401
from test_painel_toque import _celular, _fim

# O que cada app oferece à página; __app guarda o que o Painel pediu
APP_ANDROID = """window.__app = [];
window.JarvisPaisBridge = { telaCheia: () => __app.push('tela_cheia'), abrirSeletorDispositivos: () => __app.push('aparelhos') };"""
APP_IPHONE = """window.__app = []; window.NobiPaisTelaCheia = true;
window.webkit = { messageHandlers: { jarvisPais: { postMessage: (m) => __app.push(m.type) } } };"""
APP_ANTIGO = """window.__app = [];
window.JarvisPaisBridge = { abrirSeletorDispositivos: () => __app.push('aparelhos') };"""

NA_ENTRADA = "#parental-gate-modal .gate-trocar"
NO_MENU = ".mobile-drawer .drawer-item.pp-so-nobi-pais"


def _pedidos(pg):
    return pg.evaluate("() => (window.__app || []).filter(t => t === 'tela_cheia' || t === 'aparelhos')")


@pytest.mark.parametrize("app", [APP_ANDROID, APP_IPHONE], ids=["android", "iphone"])
def test_no_app_o_painel_pede_tela_cheia_e_tem_o_trocar_de_aparelho(servidor, navegador, app):
    pg = _celular(navegador, servidor, 320, 568, entrar=False, antes=app, service_workers="block")
    assert _pedidos(pg) == ["tela_cheia"], "o app não foi avisado logo na tela do PIN"
    botao = pg.locator(NA_ENTRADA)
    assert botao.is_visible()
    assert botao.bounding_box()["height"] >= 44
    assert pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth"), "sobrou para o lado"
    botao.click()
    assert _pedidos(pg) == ["tela_cheia", "aparelhos"]

    _entrar_painel(pg)
    assert not pg.locator("#btn-topo-trocar-aparelho").is_visible(), "no celular fica no menu Mais, não no topo"
    pg.click("#mobile-nav-mais")
    pg.wait_for_timeout(500)
    trocar = pg.locator(NO_MENU, has_text="Trocar de aparelho")
    assert trocar.is_visible() and pg.locator(NO_MENU, has_text="Atualizar a tela").is_visible()
    trocar.click()
    assert _pedidos(pg)[-1] == "aparelhos"
    _fim(pg)


@pytest.mark.parametrize("app", [APP_ANDROID, APP_IPHONE], ids=["android_tablet", "ipad"])
def test_no_tablet_e_ipad_o_painel_em_tela_cheia_mostra_trocar_e_atualizar_no_topo(servidor, navegador, app):
    pg = _celular(navegador, servidor, 1024, 768, entrar=False, antes=app, service_workers="block")
    assert _pedidos(pg) == ["tela_cheia"]
    _entrar_painel(pg)
    trocar = pg.locator("#btn-topo-trocar-aparelho")
    recarregar = pg.locator("#btn-topo-recarregar")
    assert trocar.is_visible() and recarregar.is_visible()
    trocar.click()
    assert _pedidos(pg)[-1] == "aparelhos"
    _fim(pg)


@pytest.mark.parametrize("app", ["", APP_ANTIGO], ids=["navegador", "app_antigo"])
def test_fora_do_app_novo_nada_muda(servidor, navegador, app):
    pg = _celular(navegador, servidor, entrar=False, antes=app, service_workers="block")
    assert _pedidos(pg) == []
    assert not pg.locator(NA_ENTRADA).is_visible()
    _entrar_painel(pg)
    assert not pg.locator("#btn-topo-trocar-aparelho").is_visible()
    pg.click("#mobile-nav-mais")
    pg.wait_for_timeout(500)
    assert pg.locator(NO_MENU).count() == 2
    assert not any(pg.locator(NO_MENU).nth(i).is_visible() for i in range(2))
    _fim(pg)

    pg_pc = _celular(navegador, servidor, 1024, 768, entrar=True, antes=app, service_workers="block")
    assert not pg_pc.locator("#btn-topo-trocar-aparelho").is_visible()
    assert not pg_pc.locator("#btn-topo-recarregar").is_visible()
    _fim(pg_pc)

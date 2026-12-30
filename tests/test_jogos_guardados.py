"""Os pais escolhem quais jogos aparecem: uma lista só para o menu e o Painel; o servidor só guarda ids do menu."""
from pathlib import Path

import jarvis_brain
import run_server as rs

RAIZ = Path(__file__).resolve().parent.parent


def ler(*partes):
    return RAIZ.joinpath(*partes).read_text(encoding="utf-8")


def test_servidor_so_guarda_ids_no_formato_do_menu():
    junk = ["kid_trenzinho", "kid_trenzinho", "<script>", 5, "a" * 41, "xadrez"]
    assert rs._ids_de_jogos(junk) == ["kid_trenzinho", "xadrez"]
    assert rs._ids_de_jogos("kid_trenzinho") == [] and rs._ids_de_jogos(None) == []
    assert jarvis_brain.DEFAULT_CONFIG["jogos_ocultos"] == []


def test_menu_e_painel_leem_a_mesma_lista():
    for pagina in ("hud_jarvis.html", "painel_pais.html"):
        assert "/static/mobile/jogos_dados.js" in ler("templates", pagina), pagina
    hud = ler("templates", "hud_jarvis.html")
    assert hud.index("/static/mobile/jogos_dados.js") < hud.index("/static/mobile/kid_app_shell.js")
    assert "/static/mobile/jogos_dados.js" in ler("static", "sw.js")
    assert "window.NOBI_CATEGORIAS" in ler("static", "mobile", "kid_app_shell.js")
    assert "window.NOBI_CATEGORIAS" in ler("templates", "painel_pais.html")
    hud_js = ler("static", "mobile", "hud_principal.js")
    assert "_jogoGuardadoDesktop" in hud_js and "Esse jogo está guardado agora" in hud_js
    bv = ler("static", "mobile", "boas_vindas.js")
    assert "t !== '⌫' && pin.digitado.length >= 4" in bv

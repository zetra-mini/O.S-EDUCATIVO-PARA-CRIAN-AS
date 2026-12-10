"""Jogos originais de lógica e linguagem (kid_jogos_logica.js) registrados e no menu."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
JS = (RAIZ / "static" / "mobile" / "kid_jogos_logica.js").read_text(encoding="utf-8")
MENU = (RAIZ / "static" / "mobile" / "kid_app_shell.js").read_text(encoding="utf-8")
HUD = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")

JOGOS = ["matriz", "balanca", "setas", "turma", "detetive", "onde_mora"]


def test_jogos_registrados_e_no_menu():
    for j in JOGOS:
        assert f"K.registrar('{j}'" in JS, j
        assert f"kid: '{j}'" in MENU, j


def test_carrega_depois_do_motor_de_jogos():
    pos = lambda f: HUD.index(f'<script src="/static/mobile/{f}')
    assert pos("kid_games.js") < pos("kid_games_mais.js") < pos("kid_jogos_logica.js") < pos("kid_app_shell.js")
    assert "/static/mobile/kid_jogos_logica.js" in (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")


def test_ingles_ganhou_fases_novas_e_emojis_antigos():
    mais = (RAIZ / "static" / "mobile" / "kid_games_mais.js").read_text(encoding="utf-8")
    for palavra in ("'Head'", "'Shirt'", "'Teddy bear'", "'Grandma'", "'Swim'", "'Flower'"):
        assert palavra in mais
    # emoji até a versão 11 (Android antigo mostra quadradinho)
    for f in ("kid_jogos_logica.js", "dinos_dados.js", "boas_vindas.js"):
        txt = (RAIZ / "static" / "mobile" / f).read_text(encoding="utf-8")
        assert not [c for c in txt if ord(c) >= 0x1FA70], f

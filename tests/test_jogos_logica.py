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


def test_classes_da_logica_nao_colidem_com_o_limpinho():
    """O menu do Limpinho usa .kl-grade (kid_games.css). Os jogos de lógica usavam o mesmo
    nome em kid_games_mais.css (carregado depois) e espremiam o menu do Limpinho em 3 colunas
    finas. Lógica agora usa o prefixo klg-; o kl- é só do Limpinho."""
    import re
    css_mais = (RAIZ / "static" / "mobile" / "kid_games_mais.css").read_text(encoding="utf-8")
    css_base = (RAIZ / "static" / "mobile" / "kid_games.css").read_text(encoding="utf-8")
    assert not re.search(r"\.kl-[a-z]", css_mais), "kid_games_mais.css não pode estilizar classes kl- do Limpinho"
    assert not re.search(r"\bkl-[a-z]", JS), "kid_jogos_logica.js deve usar o prefixo klg-"
    assert "klg-grade" in JS and ".klg-grade" in css_mais
    assert ".kl-grade" in css_base and ".kl-missao" in css_base

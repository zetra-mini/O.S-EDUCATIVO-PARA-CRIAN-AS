"""Música: várias canções nas 8 teclas e modo Aprender com a tecla brilhando."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
JS = (RAIZ / "static" / "mobile" / "kid_games_mais.js").read_text(encoding="utf-8")
CSS = (RAIZ / "static" / "mobile" / "kid_games_mais.css").read_text(encoding="utf-8")


def test_muitas_musicas_e_todas_cabem_nas_8_teclas():
    musicas = re.findall(r"\{ id: '([a-z]+)', e: '[^']+', n: '([^']+)', m: '([^']+)' \}", JS)
    assert len(musicas) >= 12
    for mid, nome, mel in musicas:
        for tok in mel.split():
            assert re.fullmatch(r"[0-7]-*", tok), (nome, tok)


def test_modo_aprender_destaca_a_proxima_tecla():
    assert "classList.add('guia')" in JS and "kg-dedo" in JS
    assert ".kg-key.guia" in CSS and "@keyframes kgGuia" in CSS
    # tocar em Aprender cancela o "ouvir" automático
    assert "if (s0 === sessao) ouvir(aprender)" in JS

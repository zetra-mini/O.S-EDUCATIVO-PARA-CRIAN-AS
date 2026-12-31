"""A tela de abertura usa só as cores que o sistema já tem.

Ela não carrega o CSS do app, então as cores são escritas nela; já nasceu em roxo, com o resto do sistema em azul.
"""
import re
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
# Onde a paleta mora: temas da criança, casca do app, boas-vindas, desenhos dos ícones e o Painel dos Pais
PALETA = ("static/mobile/kid_temas.css", "static/mobile/kid_app_shell.css", "static/mobile/boas_vindas.css",
          "static/mobile/kid_ilustracoes.js", "static/mobile/painel_app.css", "templates/painel_pais.html")


def _cores(arquivo):
    """Todas as cores do arquivo como #rrggbb, venham de #abc, #aabbcc ou rgba()."""
    texto = (RAIZ / arquivo).read_text(encoding="utf-8").lower()
    cores = {f"#{c}" for c in re.findall(r"#([0-9a-f]{6})\b", texto)}
    cores |= {"#" + "".join(2 * x for x in c) for c in re.findall(r"#([0-9a-f]{3})\b", texto)}
    return cores | {"#%02x%02x%02x" % tuple(map(int, c)) for c in re.findall(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", texto)}


@pytest.mark.parametrize("tela", ["templates/abertura.html"])
def test_so_usa_cores_que_o_sistema_ja_tem(tela):
    sistema = set().union(*map(_cores, PALETA))
    usadas = _cores(tela)
    assert len(usadas) > 5  # leu mesmo as cores
    assert usadas - sistema == set(), "cor que só existe nesta tela: use uma da paleta (docs/UX.md)"

"""Lista única de dinossauros (dinos_dados.js) usada pelos dois jogos."""
import re
from pathlib import Path
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
JS = (RAIZ / "static" / "mobile" / "dinos_dados.js").read_text(encoding="utf-8")
TIPOS = {"teropode", "raptor", "sauropode", "ceratopsio", "estegossauro", "anquilossauro",
         "hadrossauro", "pterossauro", "marinho", "paquicefalossauro"}


def test_lista_grande_ids_unicos_e_tipos_com_desenho():
    linhas = re.findall(r"^\s*\['([a-z]+)', '([^']+)', '([a-z]+)'", JS, re.M)
    assert len(linhas) >= 40
    ids = [l[0] for l in linhas]
    assert len(ids) == len(set(ids))
    for _, nome, tipo in linhas:
        assert tipo in TIPOS, (nome, tipo)
    for t in TIPOS:
        assert f"    {t}: function" in JS, t


def test_fotos_existentes_e_os_dois_jogos_usam_a_lista():
    for foto in re.findall(r"'([a-z]+\.webp)'\]", JS):
        assert (RAIZ / "static" / "images" / "dinossauros" / foto).exists(), foto
        assert (RAIZ / "static" / "images" / "dinossauros" / "recorte" / foto).exists(), foto
    assert "LumiDinos.lista.forEach" in texto_principal()
    assert "LumiDinos.lista.forEach" in (RAIZ / "static" / "mobile" / "kid_jogos_classicos.js").read_text(encoding="utf-8")
    hud = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    assert hud.index("dinos_dados.js") < hud.index("hud_principal.js") < hud.index("kid_jogos_classicos.js")

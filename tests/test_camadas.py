"""O mapa único de camadas (static/mobile/camadas.css) mantém o aviso dos pais por cima de tudo."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CAMADAS = (RAIZ / "static" / "mobile" / "camadas.css").read_text(encoding="utf-8")
HUD = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")


def _z(seletor):
    m = re.search(re.escape(seletor) + r"\s*\{\s*z-index:\s*(\d+)\s*!important", CAMADAS)
    assert m, f"{seletor} não está no camadas.css"
    return int(m.group(1))


def test_alarme_dos_pais_fica_acima_das_outras_telas():
    alarme = _z("#routine-alarm-modal")
    for tela in (".modal-overlay", ".standby-screen", "#media-time-release-modal", "#cinema-shield",
                 "#remote-pause-screen", "#battery-alert-banner", "html.kid-app #kid-missao-trava"):
        assert alarme > _z(tela), tela


def test_ordem_das_telas():
    assert _z(".modal-overlay") < _z("#media-time-release-modal") < _z("#cinema-shield") < _z("#remote-pause-screen")
    assert _z("#jarvis-alerta-topo") >= _z("#routine-alarm-modal")


def test_camadas_css_e_o_ultimo_css_da_tela():
    links = re.findall(r'<link rel="stylesheet" href="([^"]+)"', HUD)
    assert links and "camadas.css" in links[-1]

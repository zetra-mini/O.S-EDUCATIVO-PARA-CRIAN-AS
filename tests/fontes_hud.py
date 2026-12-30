"""A tela da criança = hud_jarvis.html + o código principal em static/mobile/hud_principal.js."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]


def texto_hud() -> str:
    html = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    js = (RAIZ / "static" / "mobile" / "hud_principal.js").read_text(encoding="utf-8")
    arcade = (RAIZ / "static" / "mobile" / "hud_jogos_arcade.js").read_text(encoding="utf-8")
    voz = (RAIZ / "static" / "mobile" / "hud_voz_bateria.js").read_text(encoding="utf-8")
    return html + "\n" + js + "\n" + arcade + "\n" + voz

"""A tela da criança = hud_jarvis.html + o código principal (hud_principal.js e, separado dele, hud_telas_grandes.js)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]


def texto_principal() -> str:
    """O código principal inteiro, nos dois arquivos em que ele fica."""
    pasta = RAIZ / "static" / "mobile"
    return "\n".join((pasta / n).read_text(encoding="utf-8") for n in ("hud_principal.js", "hud_telas_grandes.js"))


def texto_hud() -> str:
    html = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    js = texto_principal()
    arcade = (RAIZ / "static" / "mobile" / "hud_jogos_arcade.js").read_text(encoding="utf-8")
    voz = (RAIZ / "static" / "mobile" / "hud_voz_bateria.js").read_text(encoding="utf-8")
    return html + "\n" + js + "\n" + arcade + "\n" + voz

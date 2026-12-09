"""Telas da criança no WebView antigo do Android (sem `gap` em flexbox)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]


def test_correcao_do_gap_carregada_e_guardada_offline():
    hud = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    i_head = hud.index("</head>")
    assert hud.index("/static/mobile/flex_gap_polyfill.js") < i_head  # roda antes de montar as telas
    assert "/static/mobile/flex_gap_polyfill.js" in (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")


def test_correcao_so_age_sem_suporte_e_respeita_margens_auto():
    js = (RAIZ / "static" / "mobile" / "flex_gap_polyfill.js").read_text(encoding="utf-8")
    assert "if (!window.__LUMI_SIMULAR_SEM_FLEX_GAP && suportaFlexGap()) return;" in js
    assert "!== 'auto'" in js  # não estraga botões alinhados com margin: auto
    assert "data-lumi-gap-orig" in js  # telas que mudam continuam espaçadas

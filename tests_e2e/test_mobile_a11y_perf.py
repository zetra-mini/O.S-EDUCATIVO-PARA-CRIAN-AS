"""Testes E2E mobile de acessibilidade, responsividade e cabeçalhos de segurança (Playwright)."""
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import ESCONDER, _porta_livre, navegador, servidor  # noqa: F401


@pytest.mark.parametrize("largura,altura", [(360, 800), (800, 360)])
def test_hud_mobile_sem_overflow_e_com_seguranca(servidor, navegador, largura, altura):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=True)
    try:
        pag = ctx.new_page()
        resp = pag.goto(servidor + "/", wait_until="domcontentloaded")
        assert resp is not None and resp.status == 200
        headers = {k.lower(): v for k, v in resp.headers.items()}
        assert headers.get("x-content-type-options") == "nosniff"
        assert "strict-origin" in (headers.get("referrer-policy") or "")

        pag.add_style_tag(content=ESCONDER)
        pag.wait_for_timeout(400)
        overflow = pag.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth")
        assert overflow is True, f"Overflow horizontal detectado em {largura}x{altura}"

        sem_nome = pag.evaluate(
            """() => Array.from(document.querySelectorAll('button')).filter(b => {
                const st = window.getComputedStyle(b);
                if (st.display === 'none' || st.visibility === 'hidden' || b.offsetParent === null) return false;
                const txt = (b.innerText || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
                return txt.length === 0;
            }).length"""
        )
        assert sem_nome == 0, f"{sem_nome} botão(ões) visível(eis) sem nome acessível em {largura}x{altura}"
    finally:
        ctx.close()

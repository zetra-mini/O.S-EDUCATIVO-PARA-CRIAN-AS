"""
Auditoria Automatizada Mobile (Criança de 4 Anos) — JARVIS Kids OS.
Verifica em viewports 360x800 (portrait) e 800x360 (landscape) via Playwright (quando disponível)
e valida rotas HTTP, CSS mobile, lazy-loading e sintaxe JS quando executado em modo headless.
"""

import asyncio
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT_DIR)


def validar_auditoria_estatica_e_http() -> dict:
    import run_server as rs
    from microdot.test_client import TestClient

    client = TestClient(rs.app)
    resultados = {"rotas": {}, "checks": {}, "erros": []}

    async def checar():
        for rota in ("/", "/engenharia", "/static/css/mobile_kids_4anos.css",
                     "/static/js/android_bridge_fallback.js", "/static/js/game_router_ribs.js",
                     "/static/js/mobile_canvas_adapter.js"):
            res = await client.get(rota)
            resultados["rotas"][rota] = res.status_code
            if res.status_code != 200:
                resultados["erros"].append(f"Rota {rota} retornou HTTP {res.status_code}")

    asyncio.run(checar())

    hud_html = open(os.path.join(ROOT_DIR, "templates", "hud_jarvis.html"), "r", encoding="utf-8").read()
    eng_html = open(os.path.join(ROOT_DIR, "templates", "quarto_engenharia.html"), "r", encoding="utf-8").read()
    css_mobile = open(os.path.join(ROOT_DIR, "static", "css", "mobile_kids_4anos.css"), "r", encoding="utf-8").read()

    resultados["checks"]["hud_carrega_css_mobile"] = "/static/css/mobile_kids_4anos.css" in hud_html
    resultados["checks"]["eng_carrega_css_mobile"] = "/static/css/mobile_kids_4anos.css" in eng_html
    resultados["checks"]["human_lazy_loaded"] = '<script src="/static/libs/human/human.js"></script>' not in hud_html
    resultados["checks"]["css_100dvh"] = "100dvh" in css_mobile
    resultados["checks"]["css_overflow_x_hidden"] = "overflow-x: hidden" in css_mobile
    resultados["checks"]["css_overscroll_none"] = "overscroll-behavior: none" in css_mobile

    for k, ok in resultados["checks"].items():
        if not ok:
            resultados["erros"].append(f"Check falhou: {k}")

    if shutil.which("node"):
        for tpl_name, content in (("hud_jarvis.html", hud_html), ("quarto_engenharia.html", eng_html)):
            blocks = [b for b in re.findall(r"<script[^>]*>(.*?)</script>", content, re.S) if b.strip()]
            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
                tmp.write("\n;\n".join(blocks))
                tmp_path = tmp.name
            try:
                rc = subprocess.call(["node", "--check", tmp_path])
                if rc != 0:
                    resultados["erros"].append(f"Erro de sintaxe JS em {tpl_name}")
            finally:
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    return resultados


def auditar_com_playwright(base_url: str = "http://127.0.0.1:8000") -> dict:
    from playwright.sync_api import sync_playwright

    relatorio = {"viewports": {}, "erros": []}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for vp in ((360, 800), (800, 360)):
            page = browser.new_page(viewport={"width": vp[0], "height": vp[1]})
            console_errors = []
            page.on("pageerror", lambda err: console_errors.append(str(err)))
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)

            page.goto(base_url, wait_until="networkidle", timeout=15000)
            metrics = page.evaluate("""() => {
                const overflow = document.documentElement.scrollWidth > window.innerWidth;
                const btns = Array.from(document.querySelectorAll('.modal-body .big-btn, .pou-bottom-btn'));
                const smallBtns = btns.filter(b => {
                    const r = b.getBoundingClientRect();
                    return r.width > 0 && r.height > 0 && (r.width < 56 || r.height < 56);
                }).length;
                return {
                    scrollWidth: document.documentElement.scrollWidth,
                    innerWidth: window.innerWidth,
                    overflow: overflow,
                    smallBtns: smallBtns
                };
            }""")
            metrics["consoleErrors"] = console_errors
            relatorio["viewports"][f"{vp[0]}x{vp[1]}"] = metrics
            if metrics["overflow"] or console_errors:
                relatorio["erros"].append(f"Falha viewport {vp[0]}x{vp[1]}: {metrics}")
            page.close()
        browser.close()
    return relatorio


def main():
    print("=== Auditoria Mobile 4 Anos — JARVIS Kids OS ===")
    res = validar_auditoria_estatica_e_http()
    print("Rotas HTTP:", res["rotas"])
    print("Checks Mobile UX:", res["checks"])

    try:
        import playwright  # noqa: F401
        if len(sys.argv) > 1 and sys.argv[1].startswith("http"):
            pw_res = auditar_com_playwright(sys.argv[1])
            print("Playwright Viewports (360x800 / 800x360):", pw_res["viewports"])
            res["erros"].extend(pw_res["erros"])
    except ImportError:
        print("Playwright não instalado neste host; auditoria HTTP + estática + JS concluída.")

    if res["erros"]:
        print("ERROS ENCONTRADOS:", res["erros"])
        sys.exit(1)
    print("✅ Auditoria mobile aprovada com zero erros!")


if __name__ == "__main__":
    main()

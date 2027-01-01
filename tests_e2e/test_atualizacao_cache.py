"""
Depois de atualizar o Nobi, a PRIMEIRA abertura já tem que usar os arquivos novos.

O service worker (static/sw.js e static/pais-sw.js) guarda os arquivos para abrir sem rede. Na 6.22.1 ele passou a
ignorar o "?v=" da versão: a primeira abertura depois de atualizar mostrava a tela nova com o JavaScript antigo.
Aqui um servidorzinho faz o papel do aparelho: versão 1, depois versão 2, com os service workers de verdade.
"""
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import navegador  # noqa: F401

RAIZ = Path(__file__).resolve().parent.parent
VERSAO = (RAIZ / "VERSION").read_text(encoding="utf-8").strip()
RODANDO = "window.VERSAO_DO_JS"


def _aparelho(pagina, arquivo_sw):
    estado = {"v": 1}

    class Aparelho(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            v, caminho = estado["v"], self.path.split("?")[0]
            if caminho == pagina:
                corpo, tipo = (f'<!doctype html><meta charset="utf-8"><body>'
                               f'<script src="/static/mobile/painel_app.js?v=9.9.{v}"></script>'), "text/html"
            elif caminho == "/sw-de-teste.js":
                corpo, tipo = arquivo_sw.read_text(encoding="utf-8").replace(VERSAO, f"9.9.{v}"), "application/javascript"
            else:  # os arquivos da lista do service worker: qualquer um serve, com a versão escrita dentro
                corpo, tipo = f"window.VERSAO_DO_JS = {v};", "application/javascript"
            dados = corpo.encode()
            self.send_response(200)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(len(dados)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(dados)

    servidor = ThreadingHTTPServer(("127.0.0.1", 0), Aparelho)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    return servidor, estado


@pytest.mark.parametrize("pagina, sw", [("/", "sw.js"), ("/pais", "pais-sw.js")])
def test_primeira_abertura_depois_de_atualizar_usa_os_arquivos_novos(navegador, pagina, sw):
    servidor, estado = _aparelho(pagina, RAIZ / "static" / sw)
    base = f"http://127.0.0.1:{servidor.server_port}"
    ctx = navegador.new_context()
    try:
        pg = ctx.new_page()
        pg.goto(base + pagina)
        pg.evaluate("() => navigator.serviceWorker.register('/sw-de-teste.js').then(() => navigator.serviceWorker.ready)")
        pg.wait_for_function("() => !!navigator.serviceWorker.controller")
        pg.reload()
        assert pg.evaluate(RODANDO) == 1

        estado["v"] = 2  # o aparelho atualizou
        pg.reload()
        assert pg.evaluate(RODANDO) == 2, "a primeira abertura rodou o JavaScript da versão anterior"

        # sem rede continua abrindo, com o que ficou guardado
        pg.wait_for_timeout(1500)
        ctx.set_offline(True)
        pg.reload()
        assert pg.evaluate(RODANDO) == 2
    finally:
        ctx.close()
        servidor.shutdown()

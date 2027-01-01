"""
Os códigos QR que abrem o Painel no celular dos pais: a última etapa do primeiro uso e a opção Android do Painel.
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401
from test_painel_toque import _celular, _fim

PIN = "4829"
APK = re.compile(r"^https://github\.com/zetra-mini/[^/]+/releases/download/v(\d+\.\d+\.\d+)/nobi-pais-\1-android\.apk$")
TAMANHOS = [(320, 568), (360, 640), (393, 851), (640, 360), (851, 393), (800, 1280), (1366, 768)]
ANDROID = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
CODIGO_NA_TELA = "() => { const i = document.querySelector('.bv-qr img'); return i && i.complete && i.naturalWidth > 0 }"


@pytest.fixture
def aparelho_novo(navegador):
    """O celular da criança na última etapa do primeiro uso, com tudo já respondido."""
    with _ligar_servidor() as base:
        # sem o service worker: o pg.route não enxerga os pedidos que passam por ele
        ctx = navegador.new_context(viewport={"width": 393, "height": 851}, is_mobile=True, has_touch=True, service_workers="block")
        ctx.set_default_timeout(15000)
        pg = ctx.new_page()
        pg.erros = []
        pg.on("pageerror", lambda e: pg.erros.append(str(e)))
        pg.goto(base + "/")
        _ate_os_codigos(pg)
        yield base, pg
        ctx.close()


def _ate_os_codigos(pg):
    pg.click('.bv-op[data-v="pt"]')
    pg.wait_for_selector('.bv-op[data-v="robo"]')
    pg.click(".bv-seguir")
    pg.click(".bv-seguir")
    pg.fill(".bv-nome", "Teste")
    pg.click(".bv-seguir")
    pg.click('.bv-op[data-v="4"]')
    pg.click(".bv-seguir")
    for _ in range(2):
        for d in PIN:
            pg.click(f'.bv-tecla[data-t="{d}"]')
        pg.wait_for_timeout(500)
    pg.wait_for_selector(".bv-dos-pais")


def test_no_app_android_as_protecoes_abrem_depois_do_pin_e_antes_dos_codigos(navegador):
    with _ligar_servidor() as base:
        ctx = navegador.new_context(viewport={"width": 393, "height": 851}, is_mobile=True, has_touch=True, service_workers="block")
        ctx.set_default_timeout(15000)
        pg = ctx.new_page()
        pg.erros = []
        pg.on("pageerror", lambda e: pg.erros.append(str(e)))
        pg.goto(base + "/")
        pg.wait_for_selector('.bv-op[data-v="pt"]')
        # o app do celular da criança oferece a ponte; guarda o que já estava salvo e na tela na hora da chamada
        pg.evaluate("""() => { window.__pedidos = [];
          window.AndroidOS.primeiroUsoConcluido = () => window.__pedidos.push(
            { codigos: !!document.querySelector('.bv-dos-pais'),
              salvo: JSON.parse((() => { const x = new XMLHttpRequest(); x.open('GET', '/api/state', false); x.send(); return x.responseText; })()).config.boas_vindas_ok }); }""")
        _ate_os_codigos(pg)
        assert pg.evaluate("() => window.__pedidos") == [{"codigos": True, "salvo": True}]
        _fim(pg)


def test_ultima_etapa_cabe_em_qualquer_celular_com_um_codigo_por_vez(aparelho_novo):
    base, pg = aparelho_novo
    convite = json.loads(urllib.request.urlopen(base + "/api/pais/convite", timeout=10).read())
    assert APK.match(convite["android"]["url"]) and convite["iphone"]["url"].endswith("/pais")
    assert pg.eval_on_selector_all(".bv-pontos i", "e => e.every(x => x.className === 'on')")
    for largura, altura in TAMANHOS:
        pg.set_viewport_size({"width": largura, "height": altura})
        for celular in ("android", "iphone"):
            pg.click(f'.bv-aba[data-v="{celular}"]')
            pg.wait_for_function(CODIGO_NA_TELA)
            assert pg.locator(".bv-qr img").count() == 1  # dois na tela confundem a câmera
            lido = pg.evaluate("new URL(document.querySelector('.bv-qr img').src).searchParams.get('url')")
            assert lido == convite[celular]["url"]
            m = pg.evaluate("""() => { const c = document.getElementById('lumi-boas-vindas'); c.scrollTop = 0;
              const b = document.querySelector('.bv-seguir').getBoundingClientRect(), q = document.querySelector('.bv-qr img').getBoundingClientRect();
              return { topo: document.querySelector('.bv-titulo').getBoundingClientRect().top, fim: innerHeight - b.bottom, codigo: Math.min(q.width, q.height),
                       lado: c.scrollWidth - c.clientWidth, abas: Math.min(...[...document.querySelectorAll('.bv-aba')].map(a => a.getBoundingClientRect().height)), botao: b.height }; }""")
            assert m["topo"] >= 0 and m["fim"] >= 0 and m["lado"] <= 0, (largura, altura, celular, m)
            assert m["codigo"] >= 140 and m["abas"] >= 44 and m["botao"] >= 44, (largura, altura, celular, m)
    pg.set_viewport_size({"width": 393, "height": 851})
    pg.click(".bv-seguir")
    pg.wait_for_selector("#lumi-boas-vindas", state="detached")
    pg.wait_for_function("() => nomeDaCrianca() === 'Teste'")
    assert pg.erros == []


def test_fechar_o_app_na_ultima_etapa_nao_repete_o_cadastro(aparelho_novo):
    base, pg = aparelho_novo
    pg.reload()
    pg.wait_for_function("() => !!window.KidAppShell && nomeDaCrianca() === 'Teste'")
    pg.wait_for_timeout(1500)
    assert not pg.is_visible("#lumi-boas-vindas")
    assert json.loads(urllib.request.urlopen(base + "/api/admin/pin/status", timeout=5).read())["has_custom_pin"] is True
    assert pg.erros == []


def test_sem_wifi_a_tela_explica_e_o_codigo_aparece_sozinho(aparelho_novo):
    base, pg = aparelho_novo
    convite = json.loads(urllib.request.urlopen(base + "/api/pais/convite", timeout=10).read())
    pg.route("**/api/pais/convite", lambda rota: rota.fulfill(json={**convite, "iphone": {"tipo": "painel", "url": ""}}))
    pg.click('.bv-aba[data-v="iphone"]')
    pg.get_by_text("Liguem o Wi-Fi deste aparelho: o código aparece aqui sozinho.").wait_for()
    assert pg.locator(".bv-qr img").count() == 0 and pg.is_enabled(".bv-seguir")  # não prende a criança aqui
    pg.unroute("**/api/pais/convite")  # ligaram o Wi-Fi
    pg.wait_for_function(CODIGO_NA_TELA)
    assert pg.erros == []


def test_painel_mostra_o_codigo_do_app_android(navegador):
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4})
        for agente, da_para_baixar in ((ANDROID, True), (None, False)):
            pg = _celular(navegador, base, largura=320, altura=640, **({"user_agent": agente} if agente else {}))
            pg.evaluate("PainelApp.abrirTela('app_pais')")
            painel = pg.locator("#sync-pais-qr-img").get_attribute("src")
            assert "url=" not in painel and pg.is_visible("#adm-sync-pais-box") and not pg.is_visible("#adm-qr-baixar")
            pg.click("#adm-qr-android")
            pg.wait_for_function("() => /nobi-pais-/.test(document.getElementById('sync-pais-qr-img').src)")
            assert APK.match(pg.evaluate("new URL(document.getElementById('sync-pais-qr-img').src).searchParams.get('url')"))
            assert pg.is_visible("#adm-qr-dica-android") and not pg.is_visible("#adm-sync-pais-box")
            assert pg.is_visible("#adm-qr-baixar") is da_para_baixar  # no iPhone e no PC não há o que baixar
            assert APK.match(pg.locator("#adm-qr-baixar a").get_attribute("href"))
            assert pg.evaluate("[...document.querySelectorAll('#adm-sync-pais-card .media-tab-btn')].every(b => b.scrollWidth <= b.clientWidth)")
            # voltar para "Em casa" deixa tudo como era
            pg.click("#adm-qr-casa")
            pg.wait_for_function("() => !/nobi-pais-/.test(document.getElementById('sync-pais-qr-img').src)")
            assert pg.is_visible("#adm-sync-pais-box") and pg.is_visible("#adm-qr-guia") and not pg.is_visible("#adm-qr-dica-android")
            _fim(pg)

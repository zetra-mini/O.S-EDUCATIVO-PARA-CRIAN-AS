"""Site oficial + checkout PIX na Render: a licença sai assinada pelo próprio planos_assinatura.py."""
import asyncio
import datetime
import importlib.util
import os
import re
from pathlib import Path

import planos_assinatura as pa
from tests.test_planos_assinatura import _TEST_D1, _TEST_N1, _TEST_N2

RAIZ = Path(__file__).resolve().parent.parent
EMAIL = "mae.teste@exemplo.com"


def _carregar_app():
    spec = importlib.util.spec_from_file_location("checkout_render_app", RAIZ / "deploy/checkout_render/app.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _pagamento(plano, valor, email=EMAIL, status="approved", dias_atras=0):
    aprovado = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=dias_atras)
    return {"id": 123456789, "status": status, "currency_id": "BRL", "transaction_amount": valor,
            "date_approved": aprovado.isoformat(), "metadata": {"email": email, "plano": plano}}


def test_fluxo_pix_cria_aprova_e_entrega_licenca(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    app_mod = _carregar_app()
    monkeypatch.setenv("LUMI_RSA_N_HEX", format(_TEST_N1, "x"))
    monkeypatch.setenv("LUMI_RSA_D_HEX", format(_TEST_D1, "x"))
    chamadas = []
    respostas = {}

    def falso_mp(metodo, caminho, corpo=None, idempotencia=""):
        chamadas.append((metodo, caminho, corpo, idempotencia))
        if metodo == "POST":
            return {"id": 123456789, "status": "pending", "point_of_interaction": {"transaction_data": {
                "qr_code": "00020126PIXCOPIAECOLA", "qr_code_base64": "iVBORw0KGgo=", "ticket_url": "https://mp/t"}}}
        return respostas["pag"]

    monkeypatch.setattr(app_mod, "chamar_mercado_pago", falso_mp)
    from microdot.test_client import TestClient

    async def fluxo():
        c = TestClient(app_mod.app)
        assert (await c.get("/healthz")).status_code == 200
        r = await c.get("/")
        assert r.status_code == 200 and "Nobi" in r.text
        r = await c.post("/api/checkout/criar", body={"email": "nao-e-email", "plano": "anual"})
        assert r.status_code == 400
        r = await c.post("/api/checkout/criar", body={"email": EMAIL, "plano": "premium"})
        assert r.status_code == 400
        for plano, valor, vitalicia, dias in (("mensal", 24.90, False, 35), ("anual", 179.00, False, 370),
                                             ("vitalicio", 299.90, True, None)):
            r = await c.post("/api/checkout/criar", body={"email": EMAIL.upper(), "plano": plano})
            assert r.status_code == 200 and r.json["ok"] and r.json["qr_code"] and r.json["valor"] == valor
            metodo, caminho, corpo, idem = chamadas[-1]
            assert caminho == "/v1/payments" and corpo["payment_method_id"] == "pix"
            assert corpo["transaction_amount"] == valor and corpo["metadata"] == {"email": EMAIL, "plano": plano, "whatsapp": ""}
            assert idem  # X-Idempotency-Key
            # ainda não pagou
            respostas["pag"] = _pagamento(plano, valor, status="pending")
            r = await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")
            assert r.json["ok"] and r.json["status"] == "pending" and "codigo_licenca" not in r.json
            # pagou
            respostas["pag"] = _pagamento(plano, valor)
            r = await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")
            assert r.json["status"] == "approved"
            ok, info = pa.validar_codigo_licenca(r.json["codigo_licenca"], public_n=_TEST_N1)
            assert ok and info["email"] == EMAIL and info["vitalicia"] is vitalicia
            if dias:
                esperado = (datetime.datetime.now(datetime.timezone.utc).date() + datetime.timedelta(days=dias)).isoformat()
                assert info["expira_em"] == esperado
            else:
                assert info["expira_em"] == "2099-12-31"
            # outra chave não aceita
            assert pa.validar_codigo_licenca(r.json["codigo_licenca"], public_n=_TEST_N2)[0] is False
        # consultar dias depois devolve o MESMO código (validade conta da aprovação)
        respostas["pag"] = _pagamento("anual", 179.00, dias_atras=10)
        r1 = await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")
        ok, info = pa.validar_codigo_licenca(r1.json["codigo_licenca"], public_n=_TEST_N1)
        aprov = datetime.datetime.now(datetime.timezone.utc).date() - datetime.timedelta(days=10)
        assert info["expira_em"] == (aprov + datetime.timedelta(days=370)).isoformat()
        r2 = await c.post("/api/checkout/reenviar", body={"email": EMAIL, "payment_id": "123456789"})
        assert r2.json["codigo_licenca"] == r1.json["codigo_licenca"]
        # golpes: pagou menos, e-mail trocado, plano inventado
        respostas["pag"] = _pagamento("vitalicio", 24.90)
        r = await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")
        assert r.json["status"] == "valor_menor" and "codigo_licenca" not in r.json
        respostas["pag"] = _pagamento("anual", 179.00, email="outro@exemplo.com")
        r = await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")
        assert r.json["status"] == "email_diferente" and "codigo_licenca" not in r.json
        r = await c.post("/api/checkout/reenviar", body={"email": EMAIL, "payment_id": "123456789"})
        assert r.status_code == 404
        respostas["pag"] = _pagamento("vip", 1.00)
        r = await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")
        assert r.json["status"] == "plano_invalido"
        # tolerância de 5 centavos
        respostas["pag"] = _pagamento("mensal", 24.86)
        assert (await c.get(f"/api/checkout/status?id=123456789&email={EMAIL}")).json["status"] == "approved"

    asyncio.run(fluxo())


def test_sem_token_ou_sem_chave_avisa_e_nao_finge(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    app_mod = _carregar_app()
    monkeypatch.delenv("MERCADO_PAGO_ACCESS_TOKEN", raising=False)
    monkeypatch.delenv("LUMI_RSA_D_HEX", raising=False)
    from microdot.test_client import TestClient

    async def fluxo():
        c = TestClient(app_mod.app)
        r = await c.post("/api/checkout/criar", body={"email": EMAIL, "plano": "mensal"})
        assert r.status_code == 502 and "MERCADO_PAGO_ACCESS_TOKEN" in r.json["erro"]
        cfg = (await c.get("/api/checkout/config")).json
        assert cfg["pagamento_configurado"] is False and cfg["precos"]["vitalicio"] == 299.90

    asyncio.run(fluxo())
    try:
        app_mod.emitir_licenca(EMAIL, "mensal", datetime.date.today())
        raise AssertionError("emitiu sem chave")
    except app_mod.ErroMercadoPago:
        pass


def test_webhook_confere_assinatura(monkeypatch):
    import hashlib
    import hmac as _hmac
    app_mod = _carregar_app()
    monkeypatch.setenv("MP_WEBHOOK_SECRET", "segredo-teste")
    manifesto = "id:987;request-id:req-1;ts:1700000000;"
    v1 = _hmac.new(b"segredo-teste", manifesto.encode(), hashlib.sha256).hexdigest()
    assert app_mod.assinatura_webhook_ok({"x-signature": f"ts=1700000000,v1={v1}", "x-request-id": "req-1"}, "987")
    assert not app_mod.assinatura_webhook_ok({"x-signature": "ts=1700000000,v1=00", "x-request-id": "req-1"}, "987")


def test_precos_do_checkout_iguais_aos_do_app():
    app_mod = _carregar_app()
    assert app_mod.PLANOS["mensal"]["valor"] == pa.PRECOS_OFICIAIS["mensal"]
    assert app_mod.PLANOS["anual"]["valor"] == pa.PRECOS_OFICIAIS["anual"]
    assert app_mod.PLANOS["vitalicio"]["valor"] == pa.PRECOS_OFICIAIS["vitalicio"]


def test_deep_link_e_ativacao_automatica():
    manifest = (RAIZ / "deploy/android_pais_app/app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
    assert 'android:scheme="lumipais"' in manifest and 'android:host="licenca"' in manifest
    assert "android.intent.category.BROWSABLE" in manifest
    java = (RAIZ / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/MainActivity.java").read_text(encoding="utf-8")
    assert "public String consumirLicencaPendente()" in java and '"licenca_pendente"' in java
    assert java.count("guardarLicencaDoLink(") >= 3  # onCreate, onNewIntent e a própria função
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "params.get('licenca')" in painel and "history.replaceState" in painel
    assert "consumirLicencaPendente" in painel and "ativarLicencaProAdmin();" in painel


def test_site_e_render_sem_segredos():
    site = RAIZ / "deploy/site_oficial"
    html = (site / "index.html").read_text(encoding="utf-8")
    for trecho in ("btn-apk-kids", "btn-apk-pais", "Adicionar à Tela de Início",
                   "100% Gratuito", "Código Aberto", "R$ 0",
                   "github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS",
                   "docs/privacidade-lumi-kids.md", "docs/privacidade-lumi-pais.md",
                   "docs/termos-de-uso.md",
                   "Sou Escola"):
        assert trecho in html, trecho
    assert (RAIZ / "LICENSE").is_file() and "MIT License" in (RAIZ / "LICENSE").read_text(encoding="utf-8")
    js = (site / "checkout.js").read_text(encoding="utf-8")
    for trecho in ("/api/checkout/criar", "/api/checkout/status", "lumipais://licenca?codigo=", "https://wa.me/?text="):
        assert trecho in js, trecho
    render = (RAIZ / "render.yaml").read_text(encoding="utf-8")
    assert "healthCheckPath: /healthz" in render and "python deploy/checkout_render/app.py" in render
    for chave in ("MERCADO_PAGO_ACCESS_TOKEN", "MERCADO_PAGO_PUBLIC_KEY", "LUMI_RSA_N_HEX", "LUMI_RSA_D_HEX"):
        assert re.search(rf"- key: {chave}\n\s+sync: false", render), chave
    # nenhum segredo escrito em arquivo nenhum do site/checkout
    arquivos = list(site.glob("*.*")) + [RAIZ / "render.yaml"] + list((RAIZ / "deploy/checkout_render").glob("*.*"))
    for arq in arquivos:
        txt = arq.read_text(encoding="utf-8")
        assert not re.search(r"APP_USR-[0-9a-f-]{20,}|TEST-[0-9]{10,}", txt), arq   # tokens do Mercado Pago
        assert not re.search(r"[0-9a-fA-F]{300,}", txt), arq                       # chave RSA em hex
    # regras do WebView também no site (vale para quem abrir no app)
    css = (site / "estilos.css").read_text(encoding="utf-8")
    for proibido in ("backdrop-filter", "inset:", ":has("):
        assert proibido not in css and proibido not in html


def test_seo_aio_ads_site_oficial_e_rotas_checkout():
    from microdot.test_client import TestClient
    import deploy.checkout_render.app as ck

    site = RAIZ / "deploy" / "site_oficial"
    html = (site / "index.html").read_text(encoding="utf-8")
    for trecho in (
        'rel="canonical"',
        'name="robots"',
        'property="og:type"',
        'name="twitter:card"',
        '"@type": "SoftwareApplication"',
        '"@type": "FAQPage"',
        '"@type": "Organization"',
        'id="faq"',
        'Testado em criança real',
        'barra-mobile',
    ):
        assert trecho in html, trecho

    assert "OAI-SearchBot" in (site / "robots.txt").read_text(encoding="utf-8")
    assert "<urlset" in (site / "sitemap.xml").read_text(encoding="utf-8")
    assert "Nobi Kids" in (site / "llms.txt").read_text(encoding="utf-8")

    js = (site / "checkout.js").read_text(encoding="utf-8")
    assert "utm_source" in js and "InitiateCheckout" in js and "Purchase" in js

    async def _rotas():
        c = TestClient(ck.app)
        for path in ("/", "/pais", "/pais/manifest.json", "/pais/sw.js", "/static/icons/pais-icon-180.png", "/robots.txt", "/sitemap.xml", "/llms.txt", "/api/checkout/config"):
            r = await c.get(path)
            assert r.status_code == 200, path
        r_cfg = await c.get("/api/checkout/config")
        assert "meta_pixel_id" in r_cfg.json and "ga4_measurement_id" in r_cfg.json

    asyncio.run(_rotas())


def test_recuperacao_automatica_so_por_email_e_sanitizacao_env(monkeypatch):
    from microdot.test_client import TestClient
    app_mod = _carregar_app()
    n_hex = format(_TEST_N1, "x")
    d_hex = format(_TEST_D1, "x")
    # Simula colagem multilinha / com prefixo KEY= na Render
    bloco = f"MERCADO_PAGO_ACCESS_TOKEN=TEST-1234567890-abcdef # comentario\nLUMI_RSA_N_HEX={n_hex}\nLUMI_RSA_D_HEX={d_hex}\n"
    monkeypatch.setenv("MERCADO_PAGO_ACCESS_TOKEN", bloco)
    monkeypatch.delenv("LUMI_RSA_N_HEX", raising=False)
    monkeypatch.delenv("LUMI_RSA_D_HEX", raising=False)

    assert app_mod._obter_mp_token() == "TEST-1234567890-abcdef"
    assert app_mod._licenca_pronta() is True

    def falso_mp_busca(metodo, caminho, corpo=None, idempotencia=""):
        assert caminho.startswith("/v1/payments/search?")
        p_anual = _pagamento("anual", 179.00, email=EMAIL, dias_atras=2)
        p_anual["id"] = 987654321
        return {
            "results": [
                _pagamento("mensal", 24.90, email=EMAIL, dias_atras=5),
                p_anual,
            ]
        }

    monkeypatch.setattr(app_mod, "chamar_mercado_pago", falso_mp_busca)

    async def _fluxo():
        c = TestClient(app_mod.app)
        cfg = (await c.get("/api/checkout/config")).json
        assert cfg["pagamento_configurado"] is True and cfg["licenca_configurada"] is True
        # Recupera informando APENAS o e-mail (sem payment_id) e devolve o plano mais vantajoso (anual)
        r = await c.post("/api/checkout/reenviar", body={"email": EMAIL})
        assert r.status_code == 200 and r.json["ok"] and r.json["plano"] == "anual"
        ok, info = pa.validar_codigo_licenca(r.json["codigo_licenca"], public_n=_TEST_N1)
        assert ok and info["email"] == EMAIL
        # E-mail sem compra aprovada retorna 404 amigável em JSON
        r_404 = await c.post("/api/checkout/reenviar", body={"email": "outro@exemplo.com"})
        assert r_404.status_code == 404 and "erro" in r_404.json

    asyncio.run(_fluxo())


def test_modo_gratuito_nunca_cobra(monkeypatch):
    app_mod = _carregar_app()
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", True)

    def nao_pode(*a, **k):
        raise AssertionError("gerou PIX com o app gratuito")

    monkeypatch.setattr(app_mod, "chamar_mercado_pago", nao_pode)
    from microdot.test_client import TestClient

    async def fluxo():
        r = await TestClient(app_mod.app).post("/api/checkout/criar", body={"email": EMAIL, "plano": "anual"})
        assert r.status_code == 410 and r.json["gratuito"] is True

    asyncio.run(fluxo())


def _github_falso(monkeypatch, erro=False):
    """A última versão publicada, sem ir ao GitHub (mesmo jeito de test_versao_nova)."""
    import sys
    import types
    import versao_nova as vn

    base = f"https://github.com/{vn.REPOSITORIO}/releases/download/v9.0.0"

    class Resposta:
        def raise_for_status(self):
            pass

        def json(self):
            return {"tag_name": "v9.0.0", "assets": [
                {"name": "nobi-kids-os-9.0.0-android.apk", "browser_download_url": f"{base}/nobi-kids-os-9.0.0-android.apk"}]}

    def get(url, **kw):
        if erro:
            raise OSError("sem internet")
        return Resposta()

    monkeypatch.setitem(sys.modules, "requests", types.SimpleNamespace(get=get))
    vn._cache.update(quando=0.0, dados=None)
    return base


def test_botoes_de_baixar_apontam_para_a_ultima_versao(monkeypatch):
    app_mod = _carregar_app()
    monkeypatch.delenv("APK_KIDS_URL", raising=False)
    monkeypatch.delenv("APK_PAIS_URL", raising=False)
    from microdot.test_client import TestClient

    async def config():
        return (await TestClient(app_mod.app).get("/api/checkout/config")).json

    base = _github_falso(monkeypatch)
    cfg = asyncio.run(config())
    assert cfg["versao"] == "9.0.0"
    assert cfg["apk_kids_url"] == f"{base}/nobi-kids-os-9.0.0-android.apk"
    assert cfg["apk_pais_url"] == f"{base}/nobi-pais-9.0.0-android.apk"
    # link escrito à mão na Render continua mandando
    monkeypatch.setenv("APK_KIDS_URL", "https://exemplo.com/meu.apk")
    assert asyncio.run(config())["apk_kids_url"] == "https://exemplo.com/meu.apk"
    monkeypatch.delenv("APK_KIDS_URL")
    # sem resposta do GitHub não inventa endereço: o site fica com a página de versões
    _github_falso(monkeypatch, erro=True)
    cfg = asyncio.run(config())
    assert cfg["versao"] == "" and cfg["apk_kids_url"] == "" and cfg["apk_pais_url"] == ""
    import versao_nova
    versao_nova._cache.update(quando=0.0, dados=None)  # não deixa a falha guardada para os outros testes


def test_tudo_que_a_pagina_pede_o_servidor_entrega():
    """Imagem, estilo, letra ou script que falte na rota vira quadrado quebrado ou botão morto."""
    from microdot.test_client import TestClient

    app_mod = _carregar_app()
    html = (RAIZ / "deploy/site_oficial/index.html").read_text(encoding="utf-8")
    js = (RAIZ / "deploy/site_oficial/site.js").read_text(encoding="utf-8")
    css = (RAIZ / "deploy/site_oficial/estilos.css").read_text(encoding="utf-8")
    locais = set(re.findall(r'(?:src|href)="((?:img/|fonts/|nobi/|static/|estilos|checkout|site)[^"]+)"', html))
    locais |= set(re.findall(r'url\("((?:img|fonts)/[^"]+)"\)', css))
    # o script troca as carinhas do Nobi e os quartos
    caras = set(re.findall(r"'((?:nobi|bicho)-[a-z]+)'", js))
    locais |= {f"img/{c}.webp" for c in caras}
    locais |= {f"nobi/quartos/tema_quarto_{q}.svg" for q in re.findall(r'name="quarto" value="([a-z]+)"', html)}
    assert {"site.js?v=3", "nobi/temas.css", "nobi/jogos_dados.js", "fonts/fredoka.woff2"} <= locais
    assert len(caras) >= 5 and any(u.endswith(".webp") for u in locais)

    async def fluxo():
        c = TestClient(app_mod.app)
        for u in sorted(locais):
            r = await c.get("/" + u.split("?")[0])
            assert r.status_code == 200, u
            if u.endswith(".webp"):
                assert r.headers["Content-Type"] == "image/webp", u
        assert (await c.get("/img/nobi-og.jpg")).status_code == 200
        for fora in ("/img/..%2Fapp.py", "/nobi/hud_principal.js", "/nobi/quartos/..%2F..%2F..%2Frun_server.py",
                     "/fonts/LICENCA.txt"):
            assert (await c.get(fora)).status_code == 404, fora

    asyncio.run(fluxo())


def test_o_site_mostra_o_que_o_app_tem():
    """O site usa o robô, a loja e os pedidos por voz do próprio app: mudou lá, este teste avisa aqui."""
    from microdot.test_client import TestClient

    app_mod = _carregar_app()
    html = (RAIZ / "deploy/site_oficial/index.html").read_text(encoding="utf-8")
    loja = (RAIZ / "banco_dados.py").read_text(encoding="utf-8")

    async def pagina():
        return (await TestClient(app_mod.app).get("/")).text

    servida = asyncio.run(pagina())
    assert 'id="pou-svg"' in servida and "<!-- nobi:robo -->" not in servida  # o robô do app, não a figura reserva
    roupas = re.findall(r'name="roupa" value="([a-z0-9_]+)" data-lugar="([a-z]+)"', html)
    assert len(roupas) >= 6
    for roupa, lugar in roupas:
        assert f'id="robot-acc-{roupa}"' in servida or f'data-roupa="{roupa}"' in servida, roupa
        venda = re.search(rf'\("{roupa}",[^\n]*"([a-z]+)", \d+, \d+\)', loja)
        assert venda and venda.group(1) == lugar, f"{roupa}: na loja do app não é um item de {lugar}"
    for quarto in re.findall(r'name="quarto" value="([a-z]+)"', html):
        assert f'("tema_quarto_{quarto}",' in loja, quarto

    voz = (RAIZ / "static/mobile/voz_comandos.js").read_text(encoding="utf-8")
    pedidos = re.findall(r'data-pedido="([^"]+)"', html)
    assert len(pedidos) >= 5
    for frase in pedidos:
        assert f"'{frase}'" in voz, f"o app não entende: {frase}"

"""Testa as 5 melhorias aplicadas: segurança WebView/HTTP, VAD/voz infantil PT-BR, SEO/perf landing, a11y e personas."""
import asyncio
import json
import re
import struct
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]


def test_seguranca_headers_limites_e_webview():
    from microdot.test_client import TestClient
    import run_server

    async def _checar():
        client = TestClient(run_server.app)
        r = await client.get("/api/state")
        hdrs = {k.lower(): v for k, v in r.headers.items()}
        assert hdrs.get("x-content-type-options") == "nosniff"
        assert "strict-origin" in (hdrs.get("referrer-policy") or "")

        # Limite de logs protegido contra DoS por parâmetro abusivo (cap <= 500)
        r_logs = await client.get("/api/admin/logs?limite=999999")
        assert r_logs.status_code in (200, 401)
        if r_logs.status_code == 200:
            assert len(r_logs.json.get("logs", [])) <= 500

    asyncio.run(_checar())

    main_java = (
        RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/MainActivity.java"
    ).read_text(encoding="utf-8")
    assert "setAllowContentAccess(false);" in main_java
    assert "setAllowFileAccessFromFileURLs(false);" in main_java
    assert "setAllowUniversalAccessFromFileURLs(false);" in main_java


def test_vad_energia_e_limpeza_fala_infantil_ptbr():
    import escuta_jarvis as ej

    silencio = struct.pack("<8h", *([0] * 8))
    fala = struct.pack("<8h", *([3000, -3000] * 4))
    assert ej.avaliar_energia_pcm16(silencio)["tem_fala"] is False
    assert ej.avaliar_energia_pcm16(fala)["tem_fala"] is True

    # Filtra alucinações comuns do Whisper/ASR em silêncio
    assert ej.normalizar_fala_infantil_ptbr("Obrigado por assistir.") == ""
    assert ej.normalizar_fala_infantil_ptbr("Legendas por comunidade") == ""

    # Normaliza pronúncias infantis de 'Nobi' e repetições
    assert ej.normalizar_fala_infantil_ptbr("Oi nobe tudo bem") == "Oi Nobi tudo bem"
    assert ej.normalizar_fala_infantil_ptbr("olá novi me conta uma história") == "olá Nobi me conta uma história"
    assert ej.normalizar_fala_infantil_ptbr("Nobi Nobi o que é lua") == "Nobi o que é lua"


def test_crianca_que_diz_so_musica_e_atendida():
    """Na 6.21.8 "música" e "amém" sozinhos viraram ruído: a criança pedia música e o Nobi não ouvia."""
    import escuta_jarvis as ej

    for fala in ("música", "Música!", "musica", "amém", "Amém."):
        assert ej.normalizar_fala_infantil_ptbr(fala) == fala
    for ruido in ("[Música]", "(risos)", "[ Aplausos ]", "(silêncio)."):
        assert ej.normalizar_fala_infantil_ptbr(ruido) == ""


def test_landing_perf_a11y_e_personas_mobile():
    idx = (RAIZ / "deploy/site_oficial/index.html").read_text(encoding="utf-8")
    assert 'rel="preload" as="style"' in idx
    assert 'name="apple-mobile-web-app-title" content="Nobi Kids"' in idx
    assert 'loading="lazy"' in idx

    # Garante zero tag malformada e nenhum botão sem label acessível no painel
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "<buttontype=" not in painel
    for m in re.finditer(r"<button\b([^>]*)>(.*?)</button>", painel, re.S):
        attrs, inner = m.group(1), m.group(2)
        clean_inner = re.sub(r"<[^>]+>", "", inner).strip()
        if not clean_inner:
            assert "aria-label=" in attrs or "title=" in attrs

    # Personas mobile-agent-testers válidas
    personas = json.loads((RAIZ / "docs/MOBILE_AGENT_TESTERS_PERSONAS.json").read_text(encoding="utf-8"))
    ids = {p["id"] for p in personas}
    assert {"pai_leigo_android", "crianca_4anos_android", "pais_mobile_web_pwa", "revisor_ios_appstore"}.issubset(ids)
    assert (RAIZ / "docs/MOBILE_AGENT_TESTERS.md").is_file()
    assert (RAIZ / "tests_e2e/test_mobile_a11y_perf.py").is_file()


def test_20_topicos_ux_404_e_indicar():
    from microdot.test_client import TestClient
    import run_server

    async def _checar():
        client = TestClient(run_server.app)
        r_404_html = await client.get("/pagina-que-nao-existe")
        assert r_404_html.status_code == 404 and "404" in r_404_html.text and "Nobi" in r_404_html.text

        r_404_api = await client.get("/api/rota-que-nao-existe")
        assert r_404_api.status_code == 404 and r_404_api.json.get("ok") is False

        r_ind = await client.get("/indicar")
        assert r_ind.status_code == 200 and "Indique o Nobi Kids" in r_ind.text

    asyncio.run(_checar())

    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    for token in (
        "pp-skeleton",
        "pp-ocupado",
        "pp-carregando-global",
        "pp-vazio-box",
        "ppDebounce",
        "ppValidarCampo",
        "ppRenderizarTabela",
        "abrirBuscaGlobalPais",
        "adm-apps-filtro-regra",
        "adm-apps-lote-barra",
        "abrirIndicacaoPais",
        "aplicarLoteAppsAdmin",
    ):
        assert token in painel, f"Falta {token} em painel_pais.html"


def test_politicas_termos_e_links_unificados():
    import pagina_privacidade

    for key in ("kids", "pais", "termos"):
        url = pagina_privacidade.LINK_PUBLICO[key]
        assert "O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/" in url
        assert "lumi-privacidade" not in url

    kids_md = (RAIZ / "docs/privacidade-lumi-kids.md").read_text(encoding="utf-8")
    assert "chamadas de vídeo familiares" in kids_md
    assert "br.com.nobikids.app" in kids_md
    assert "termos-de-uso.md" in kids_md

    # A criança só atende: quem liga é sempre o parente, e tudo da família vem desligado
    termos_md = (RAIZ / "docs/termos-de-uso.md").read_text(encoding="utf-8")
    ios = (RAIZ / "deploy/ios_kids_app/Sources/LumiKidsApp.swift").read_text(encoding="utf-8")
    assert "Recados e chamadas da família" in kids_md and "Quem liga é sempre o parente" in kids_md
    assert "iniciadas pelo usuário" not in kids_md and "A criança nunca inicia chamadas" in termos_md
    assert "a criança ou os pais iniciam" not in ios

    pais_md = (RAIZ / "docs/privacidade-lumi-pais.md").read_text(encoding="utf-8")
    assert "br.com.nobikids.pais" in pais_md
    assert "termos-de-uso.md" in pais_md

    for rel in (
        "deploy/ios_kids_app/Sources/LumiKidsApp.swift",
        "deploy/ios_pais_app/Sources/JarvisPaisApp.swift",
        "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/DemoEPrivacidadePais.java",
        "deploy/site_oficial/index.html",
        "deploy/site_oficial/llms.txt",
        "templates/painel_pais.html",
    ):
        txt = (RAIZ / rel).read_text(encoding="utf-8")
        assert "lumi-privacidade" not in txt, f"{rel} ainda referencia lumi-privacidade"

    assert "abrirTermosUsoAdmin" in (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")

    # Rotas /privacidade e /termos ativas no checkout Render
    from microdot.test_client import TestClient
    import importlib.util

    spec = importlib.util.spec_from_file_location("checkout_render_app", str(RAIZ / "deploy/checkout_render/app.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    async def _checar_render():
        c = TestClient(mod.app)
        rp = await c.get("/privacidade")
        rt = await c.get("/termos")
        assert rp.status_code == 200 and "Nobi Kids" in rp.text
        assert rt.status_code == 200 and "Termos de Uso" in rt.text

    asyncio.run(_checar_render())


def test_barra_menu_moderna_pilula_e_gestos():
    css = (RAIZ / "static/mobile/painel_app.css").read_text(encoding="utf-8")
    for token in ("backdrop-filter: blur", "border-radius: 28px", "ppNavPop", "pp-rolou header"):
        assert token in css

    js = (RAIZ / "static/mobile/painel_app.js").read_text(encoding="utf-8")
    for token in ("instalarGestosBarra", "abrirBuscaGlobalPais", "Deslizar entre as abas", "voltar();"):
        assert token in js


def test_correcoes_pos_auditoria_62113():
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    for arq in ("painel_app.css", "efeitos.js", "painel_app.js"):
        assert f"'{arq}'" in painel and f"/static/mobile/{arq}?v=" in painel
    assert "!_dispositivoAlvo && !!window.AndroidOS" in painel

    gradle = (RAIZ / "deploy/android_app/app/build.gradle").read_text(encoding="utf-8")
    sh = (RAIZ / "deploy/android_app/build_apk.sh").read_text(encoding="utf-8")
    for arq in ("painel_app.css", "painel_app.js", "efeitos.js"):
        assert arq in gradle and arq in sh

    ios_pais = (RAIZ / "deploy/ios_pais_app/Sources/JarvisPaisApp.swift").read_text(encoding="utf-8")
    assert '["http", "https", "mailto", "tel"].contains(sch)' in ios_pais

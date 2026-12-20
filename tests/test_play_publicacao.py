"""Pontos que reprovam na Google Play: política no app, apagar dados, IA com consentimento, preço com período."""
import asyncio
import os
import sqlite3
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def test_politica_de_privacidade_dentro_do_app():
    import pagina_privacidade as pp
    for qual in ("kids", "pais"):
        h = pp.pagina_html(qual)
        assert "<h1>Política de Privacidade" in h
        assert pp.LINK_PUBLICO[qual] in h
        assert "Como apagar os dados" in h
    assert "<table>" in pp.pagina_html("kids")          # tabela dos serviços externos
    from microdot.test_client import TestClient
    import run_server

    async def fluxo():
        c = TestClient(run_server.app)
        r = await c.get("/privacidade")
        assert r.status_code == 200 and "Lumi Kids" in r.text
        r = await c.get("/privacidade/pais")
        assert r.status_code == 200 and "Lumi Pais" in r.text

    asyncio.run(fluxo())
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert 'href="/privacidade"' in painel and "apagarTodosOsDadosLumi()" in painel
    # o APK leva os textos da política
    assert 'cp "$ROOT_DIR"/docs/privacidade-*.md' in (RAIZ / "deploy/android_app/build_apk.sh").read_text()


def test_politicas_contam_tudo_que_sai_do_aparelho():
    kids = (RAIZ / "docs/privacidade-lumi-kids.md").read_text(encoding="utf-8")
    for servico in ("Gemini", "OpenAI", "Groq", "Open-Meteo", "Wikipédia", "jsDelivr", "aceitarem o aviso", "Apagar todos os dados"):
        assert servico in kids, servico
    pais = (RAIZ / "docs/privacidade-lumi-pais.md").read_text(encoding="utf-8")
    assert "Google Play" in pais and "Apagar todos os dados" in pais
    # nenhum serviço externo esquecido no código: robohash (mandava o nome) saiu
    assert "robohash" not in (RAIZ / "integracoes_externas.py").read_text(encoding="utf-8")


def test_apagar_todos_os_dados(tmp_path):
    import backup_dados
    db = tmp_path / "b.db"
    with sqlite3.connect(db) as c:
        c.execute("CREATE TABLE moedas (v INTEGER)")
        c.execute("INSERT INTO moedas VALUES (50)")
    (tmp_path / "backups").mkdir()
    (tmp_path / "backups" / "x.json").write_text("{}")
    recados = tmp_path / "recados"
    recados.mkdir()
    (recados / "a.webm").write_text("x")
    uso = tmp_path / "uso.json"
    uso.write_text("{}")
    res = backup_dados.apagar_tudo(str(db), pastas_extras=[str(recados)], arquivos_extras=[str(uso)])
    assert res["ok"] and "moedas" in res["tabelas"]
    with sqlite3.connect(db) as c:
        assert c.execute("SELECT COUNT(*) FROM moedas").fetchone()[0] == 0
    assert not (tmp_path / "backups").exists() and not recados.exists() and not uso.exists()

    # pelo servidor: sem digitar APAGAR não apaga nada
    from microdot.test_client import TestClient
    import run_server

    async def fluxo():
        c = TestClient(run_server.app)
        r = await c.post("/api/admin/apagar_tudo", body={"confirmar": "sim"})
        assert r.status_code == 400

    asyncio.run(fluxo())


def test_ia_na_internet_so_com_aceite_dos_pais_e_sem_o_nome():
    import jarvis_brain
    b = jarvis_brain.JarvisBrain()
    cfg = dict(b.config)
    try:
        b.config.update({"child_name": "Miguel", "active_provider": "gemini", "gemini_api_key": "x" * 39,
                         "ia_nuvem_consentimento": False})
        chamou = []
        b._call_gemini_interactions = lambda *a, **k: chamou.append(1) or "resposta da nuvem"
        ans, engine = b._try_smart_conversation_ia("por que o céu é azul?")
        assert engine == "offline" and not chamou            # sem aceite: nada sai do aparelho
        b.config["ia_nuvem_consentimento"] = True
        ans, engine = b._try_smart_conversation_ia("por que o céu é azul?")
        assert engine == "gemini" and chamou
        assert "Miguel" not in b._child_system_instruction()   # o nome real não vai para a nuvem
        b.config["active_provider"] = "llama_local"
        assert "Miguel" in b._child_system_instruction()
    finally:
        b.config.clear()
        b.config.update(cfg)
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "payload.ia_nuvem_consentimento = true;" in painel


def test_preco_da_play_sempre_com_periodo():
    java = (RAIZ / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/PlayBillingManager.java").read_text(encoding="utf-8")
    assert '"P1Y".equals(periodo) ? "/ano"' in java and '"/mês"' in java


def test_sem_permissao_de_fotos():
    for m in ("deploy/android_app/app/src/main/AndroidManifest.xml", "deploy/android_pais_app/app/src/main/AndroidManifest.xml"):
        txt = (RAIZ / m).read_text(encoding="utf-8")
        for perm in ("READ_MEDIA_IMAGES", "READ_EXTERNAL_STORAGE", "READ_MEDIA_VIDEO", "MANAGE_EXTERNAL_STORAGE"):
            assert perm not in txt, (m, perm)


def test_blindagem_completa_consentimento_nome_revogacao_e_demo_pais():
    import idiomas
    import jarvis_brain

    b = jarvis_brain.JarvisBrain()
    cfg = dict(b.config)
    try:
        # 1. ask_topic_detailed e entrada com nome real nunca enviam o nome para a nuvem e personalizam na volta
        captured_prompts = []
        b.config.update({
            "child_name": "Miguel",
            "active_provider": "gemini",
            "gemini_api_key": "x" * 39,
            "ia_nuvem_consentimento": True,
        })
        b._call_gemini_interactions = lambda p, *a, **k: (captured_prompts.append(p) or "Olá, Estrela! O Sol é gigante!")
        res_topico = b.ask_topic_detailed("espaco")
        assert "Miguel" in res_topico["reply"]
        assert all("Miguel" not in p for p in captured_prompts)

        captured_prompts.clear()
        ans_custom = b.ask_custom("Oi Lumi, eu sou o Miguel!")
        assert "Miguel" in ans_custom
        assert all("Miguel" not in p for p in captured_prompts)

        # 2. Modo 'ollama' (sem servidor local) e modo 'offline' NUNCA vazam para Gemini sem consentimento
        captured_prompts.clear()
        b._call_ollama = lambda *a, **k: ""
        b.config.update({"active_provider": "ollama", "ia_nuvem_consentimento": False})
        b._try_smart_conversation_ia("teste sem consentimento")
        assert not captured_prompts

        b.config.update({"active_provider": "offline", "ia_nuvem_consentimento": True})
        b._try_smart_conversation_ia("teste modo offline estrito")
        assert not captured_prompts

        # 3. idiomas.py respeita ia_nuvem_consentimento == False (não tenta nuvem)
        b.config.update({"ia_nuvem_consentimento": False, "llama_local_url": "http://127.0.0.1:1/v1/chat/completions"})
        trad = idiomas.Tradutor(None, b)
        assert trad._chamar_ia('["Olá"]') == ""
    finally:
        b.config.clear()
        b.config.update(cfg)

    # 4. Revogação LGPD no painel e Modo Demonstração + Política offline no Lumi Pais
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert 'id="adm-ia-consentimento"' in painel
    assert "alternarConsentimentoIaNuvem" in painel
    assert "abrirPoliticaPrivacidadeAdmin" in painel

    demo_java = (RAIZ / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/DemoEPrivacidadePais.java").read_text(encoding="utf-8")
    assert "construirHtmlDemonstracao" in demo_java and "construirHtmlPrivacidade" in demo_java
    main_pais = (RAIZ / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/MainActivity.java").read_text(encoding="utf-8")
    assert "abrirModoDemonstracao" in main_pais and "abrirPoliticaPrivacidade" in main_pais
    gradle_pais = (RAIZ / "deploy/android_pais_app/app/build.gradle").read_text(encoding="utf-8")
    assert "copiarPoliticaPais" in gradle_pais

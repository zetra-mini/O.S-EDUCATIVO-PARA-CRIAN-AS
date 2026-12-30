"""Testes abrangentes das entregas da versão 6.0.0 do Nobi Kids OS."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402
import json
import os
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent


def _ler(*partes) -> str:
    return (RAIZ.joinpath(*partes)).read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# 1. Dificuldade progressiva de leitura ao liberar tempo de tela
# ---------------------------------------------------------------------------
def test_dificuldade_progressiva_livros_e_reset(tmp_path, monkeypatch):
    from banco_dados import DatabaseManager
    from gestao_tempo_midia import MediaTimeManager

    db_teste = DatabaseManager(str(tmp_path / "prog.db"))

    class FakeBrain:
        name = "Campeão"
        config = {
            "require_book_before_media": True,
            "book_difficulty_step": 1,
            "media_start_time": "00:00",
            "media_end_time": "23:59",
            "media_daily_minutes": 15,
        }

        def load_config(self):
            pass

    mgr = MediaTimeManager(FakeBrain(), database=db_teste)
    assert mgr.get_required_books_now() == 1
    p0 = mgr.check_permission()
    assert not p0["allowed"] and p0["reason"] == "need_book" and p0["books_required"] == 1

    # Lê 1 livro -> libera 1º ciclo
    mgr.record_book_read("livro_1")
    p1 = mgr.check_permission()
    assert p1["allowed"] is True

    # Simula uso e nova liberação de tempo pelos pais -> dificuldade sobe para 2 livros!
    mgr.add_watched_seconds(120)
    mgr.grant_bonus_minutes(15)
    assert mgr.get_cycles_unlocked_today() >= 1
    assert mgr.get_required_books_now() == 2
    p2 = mgr.check_permission()
    assert not p2["allowed"] and p2["reason"] == "need_book" and p2["books_required"] == 2

    # Lê 2º livro -> libera novamente
    mgr.record_book_read("livro_2")
    p3 = mgr.check_permission()
    assert p3["allowed"] is True

    # Reset pelos pais volta para 1 livro
    mgr.reset_difficulty_today()
    assert mgr.get_cycles_unlocked_today() == 0
    assert mgr.get_required_books_now() == 1


# ---------------------------------------------------------------------------
# 2. Catálogo remoto de apps do celular da criança (Android/iOS/PC)
# ---------------------------------------------------------------------------
def test_catalogo_remoto_apps_sincronizacao(tmp_path):
    from banco_dados import DatabaseManager
    from controle_apps_android import AndroidAppsManager
    from gestao_tempo_midia import MediaTimeManager

    db_teste = DatabaseManager(str(tmp_path / "apps.db"))

    class FakeBrain:
        config = {"require_book_before_media": False}
        def load_config(self):
            pass

    media = MediaTimeManager(FakeBrain(), database=db_teste)
    apps_mgr = AndroidAppsManager(FakeBrain(), media, database=db_teste)
    qtd = apps_mgr.sincronizar_catalogo_dispositivo([
        {"pacote": "com.duolingo", "nome": "Duolingo", "icone": "", "sistema": False, "protegido": False, "oculto": False},
        {"pacote": "com.netflix.mediaclient", "nome": "Netflix", "icone": "", "sistema": False, "protegido": False, "oculto": False},
        {"pacote": "invalido!", "nome": "Ruim"},
    ])
    assert qtd == 2
    lista = apps_mgr.listar_catalogo_dispositivo()
    pacotes = [a["pacote"] for a in lista]
    assert "com.duolingo" in pacotes and "com.netflix.mediaclient" in pacotes


# ---------------------------------------------------------------------------
# 3. Missões com trava de tela selecionável e aprovação obrigatória dos pais
# ---------------------------------------------------------------------------
def test_missoes_trava_tela_e_aprovacao_pais(tmp_path, monkeypatch):
    import banco_dados as bd

    db_teste = bd.DatabaseManager(str(tmp_path / "missoes.db"))
    monkeypatch.setattr(bd, "db", db_teste)

    mid = bd.adicionar_missao_rotina(
        "Ler 1 livro mágico",
        "Antes de assistir desenho",
        10,
        "📚",
        "Leitura",
        trava_tela=True,
    )
    bloq = bd.obter_missao_bloqueante_hoje()
    assert bloq is not None and bloq["id"] == mid and bloq["trava_tela"] == 1

    # Criança avisa "Já fiz!" -> aguarda aprovação e tela continua travada
    av = bd.sinalizar_missao_crianca(mid)
    assert av["ok"] and av["aguardando_aprovacao"] is True and av["trava_tela"] is True
    bloq2 = bd.obter_missao_bloqueante_hoje()
    assert bloq2 is not None and bloq2["aguardando_aprovacao"] == 1

    # Pais aprovam -> conclui missão, destrava tela e credita moedas
    ap = bd.cumprir_missao_rotina(mid)
    assert ap["ok"] and ap["sucesso"] and ap["liberou_tela"] is True
    assert bd.obter_missao_bloqueante_hoje() is None

    # Pais podem reabrir e alternar trava
    assert bd.reabrir_missao_rotina(mid)["ok"] is True
    assert bd.obter_missao_bloqueante_hoje() is not None
    assert bd.definir_trava_missao_rotina(mid, False) is True
    assert bd.obter_missao_bloqueante_hoje() is None


# ---------------------------------------------------------------------------
# 4. IA local llama.cpp (Redmi Note 8 Pro) com fallback lúdico instantâneo
# ---------------------------------------------------------------------------
def test_ai_edge_llama_local_fallback_e_pausa():
    from ai_edge_engine import EdgeAIEngine

    eng = EdgeAIEngine()
    eng.pausar_llama_para_app_externo()
    st = eng.obter_status()
    assert st["llama_pausado"] is True
    assert "qwen2.5-1.5b-instruct-q4_k_m.gguf" in st["llama_modelo"]

    # Quando pausado (ex.: durante YouTube Kids/Netflix), responde instantaneamente sem rede
    r = eng.consultar_llama_local("Oi Jarvis, qual seu dinossauro favorito?", nome_crianca="Leo")
    assert r["ok"] is False and r["engine"] == "edge_deterministico" and len(r["reply"]) > 10

    eng.retomar_llama_sob_demanda()
    assert eng.obter_status()["llama_pausado"] is False


def test_rotas_servidor_v6_integracao(tmp_path):
    import asyncio
    import run_server
    from microdot.test_client import TestClient

    cliente = TestClient(run_server.app)
    prov_orig = run_server.brain.config.get("active_provider", "gemini")

    async def rodar():
        # 1. Reset trava de configurações
        r_trava = await cliente.post("/api/admin/trava/reset")
        assert r_trava.status_code == 200 and r_trava.json["ok"] is True
        seq = r_trava.json["trava_reset_seq"]
        assert seq >= 1

        # 2. Bônus de tempo dispara alerta_overlay global
        r_bonus = await cliente.post(
            "/api/media/bonus",
            body=json.dumps({"minutes": 10}),
            headers={"Content-Type": "application/json"},
        )
        assert r_bonus.status_code == 200 and r_bonus.json["ok"] is True

        # 3. /api/state expõe trava_reset_seq, alerta_overlay, livros_necessarios e llama_local_url
        r_st = await cliente.get("/api/state")
        assert r_st.status_code == 200
        st = r_st.json
        assert st["trava_reset_seq"] == seq
        assert st["alerta_overlay"] is not None and "Tempo" in st["alerta_overlay"]["titulo"]
        assert "llama_local_url" in st["config"]
        assert "livros_necessarios" in st

        # 4. Pausa e retomada do llama.cpp via loopback
        r_p = await cliente.post("/api/edge/pausar_llama")
        assert r_p.status_code == 200 and r_p.json["llama_pausado"] is True
        r_r = await cliente.post("/api/edge/retomar_llama")
        assert r_r.status_code == 200 and r_r.json["llama_pausado"] is False

        # 5. Modo Voz Instantânea (prefer_neural_voice=False) persiste e volta no /api/state
        r_cfg = await cliente.post(
            "/api/config",
            body=json.dumps({"prefer_neural_voice": False}),
            headers={"Content-Type": "application/json"},
        )
        assert r_cfg.status_code == 200 and r_cfg.json["config"]["prefer_neural_voice"] is False
        r_st2 = await cliente.get("/api/state")
        assert r_st2.status_code == 200 and r_st2.json["config"]["prefer_neural_voice"] is False
        # Restaura padrão
        await cliente.post(
            "/api/config",
            body=json.dumps({"prefer_neural_voice": True}),
            headers={"Content-Type": "application/json"},
        )

        # 6. Testar IA Local llama.cpp sem Errno 111 (processa no dispositivo servidor e responde ao painel)
        r_llm = await cliente.post(
            "/api/provider/test",
            body=json.dumps({"provider": "llama_local", "model": "qwen2.5-1.5b-instruct-q4_k_m.gguf"}),
            headers={"Content-Type": "application/json"},
        )
        assert r_llm.status_code == 200
        assert r_llm.json["ok"] is True
        assert "111" not in r_llm.json["message"]
        assert "Errno" not in r_llm.json["message"]

        # 7. App Sempre Liberado (sem limite diário/horário/livro)
        r_sempre = await cliente.post(
            "/api/admin/apps/sempre_liberado",
            body=json.dumps({"pacote": "com.exemplo.semprelivre", "nome": "App Sempre", "sempre_liberado": True}),
            headers={"Content-Type": "application/json"},
        )
        assert r_sempre.status_code == 200 and r_sempre.json["app"]["sempre_liberado"] is True
        assert r_sempre.json["app"]["allowed"] is True
        r_tick = await cliente.post(
            "/api/apps/tick",
            body=json.dumps({"pacote": "com.exemplo.semprelivre", "seconds": 120}),
            headers={"Content-Type": "application/json"},
        )
        assert r_tick.status_code == 200 and r_tick.json["allowed"] is True and r_tick.json["sempre_liberado"] is True
        await cliente.post(
            "/api/admin/apps/remover",
            body=json.dumps({"pacote": "com.exemplo.semprelivre"}),
            headers={"Content-Type": "application/json"},
        )

        # 8. Preferência do modelo Llama 3.2 GGUF persiste em /api/config -> /api/state -> /api/edge/llama/status
        mod_orig = run_server.brain.config.get("llama_local_model", "qwen2.5-1.5b-instruct-q4_k_m.gguf")
        r_mod = await cliente.post(
            "/api/config",
            body=json.dumps({"active_provider": "llama_local", "llama_local_model": "Llama-3.2-1B-Instruct-Q4_K_M.gguf"}),
            headers={"Content-Type": "application/json"},
        )
        assert r_mod.status_code == 200 and r_mod.json["config"]["llama_local_model"] == "Llama-3.2-1B-Instruct-Q4_K_M.gguf"
        r_st3 = await cliente.get("/api/state")
        assert r_st3.status_code == 200 and r_st3.json["config"]["llama_local_model"] == "Llama-3.2-1B-Instruct-Q4_K_M.gguf"
        r_llst = await cliente.get("/api/edge/llama/status")
        assert r_llst.status_code == 200 and r_llst.json["llama_modelo"] == "Llama-3.2-1B-Instruct-Q4_K_M.gguf"
        run_server.brain.config["llama_local_model"] = mod_orig
        run_server.brain.config["active_provider"] = prov_orig
        run_server.brain.config["mode"] = prov_orig
        run_server.brain.save_config()
        run_server.brain.sync_edge_llama_config()

    asyncio.run(rodar())


# ---------------------------------------------------------------------------
# 5. Contrato das otimizações iOS, Painel dos Pais, HUD e Android nativo
# ---------------------------------------------------------------------------
def test_aes_cache_chaves_ios_performance():
    js = _ler("static", "js", "jarvis_aes256_gcm.js")
    assert "_pureKeyCache" in js
    assert "pbkdf2Sha256PureCached" in js
    assert "limparCacheChaves" in js


def test_painel_pais_v6_recursos_e_mobile_limpo():
    html = _ler("templates", "painel_pais.html")
    painel_tudo = html + "\n" + _ler("static", "mobile", "painel_secoes.js")
    for trecho in (
        "X-Sync-Password",
        "modo-dispositivo-android",
        "pp-so-pc",
        "atab-llama_local",
        "nova-missao-trava",
        "aprovarMissaoAdmin",
        "alternarTravaMissaoAdmin",
        "resetarTravaConfigRemoto",
        "resetarDificuldadeLivrosAdmin",
        "catalogo_dispositivo",
        "adm-book-step",
        "salvarModeloProvedorInstantaneo",
        "obterNomeProvedorAtivo",
        "LLAMA_MODELOS_LABELS",
        "Llama-3.2-1B-Instruct-Q4_K_M.gguf",
        "adm-llama-web-rag",
        "llama_local_web_rag",
    ):
        assert trecho in painel_tudo, f"Trecho ausente no painel_pais: {trecho}"
    # Remoção de backdrop-filter pesado no mobile
    assert "backdrop-filter:" not in html


def test_android_nativo_bateria_overlay_e_auto_reset():
    main_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
    lock_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AppLockMonitorService.java")
    cine_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "CinemaService.java")
    ov_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "OverlayAlertaHelper.java")
    bridge_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AndroidBridge.java")
    manifest = _ler("deploy", "android_app", "app", "src", "main", "AndroidManifest.xml")
    pais_srv = _ler("deploy", "android_pais_app", "app", "src", "main", "java", "br", "com", "jarviskids", "pais", "ParentMonitorService.java")

    assert "addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)" not in main_java
    assert "webView.pauseTimers()" in main_java
    assert "resetarSeRetornouDeManutencao" in main_java
    assert "ACTION_SCREEN_OFF" in lock_java
    assert "encerrarAppEmSegundoPlano" in cine_java
    assert "TYPE_APPLICATION_OVERLAY" in ov_java
    assert "mostrarAlertaGlobal" in bridge_java
    assert "sincronizarCatalogoAppsComServidor" in bridge_java
    assert "KILL_BACKGROUND_PROCESSES" in manifest
    assert "POLL_INTERVAL_TELA_APAGADA_MS" in pais_srv


def test_doc_redmi_note_8_pro_tem_guia_llama():
    doc = _ler("docs", "MODO_EMPRESARIAL_REDMI_NOTE_8_PRO.md")
    assert "qwen2.5-1.5b-instruct-q4_k_m.gguf" in doc
    assert "-c 512 -t 4" in doc
    assert "8081" in doc


def test_busca_conhecimento_seguro_rag_e_fallback(monkeypatch, tmp_path):
    import busca_conhecimento_seguro as bcs
    from jarvis_brain import JarvisBrain

    bcs.limpar_cache_busca_segura()

    # 1. Extração limpa de tópico PT-BR e detecção de conversa curta
    assert bcs.extrair_termo_busca_ptbr("Oi Jarvis, o que é uma girafa?") == "girafa"
    assert bcs.extrair_termo_busca_ptbr("Oi Jarvis, tudo bem") == ""
    assert bcs.eh_conteudo_seguro("Como funciona um vulcão") is True
    assert bcs.eh_conteudo_seguro("falar sobre arma de fogo e violencia") is False

    # 2. Bloqueio preventivo não faz chamada HTTP
    chamadas = []

    def fake_get_json(url, timeout=2.2):
        chamadas.append(url)
        if "Girafa" in url or "girafa" in url:
            return {
                "type": "standard",
                "title": "Girafa",
                "extract": "A girafa é um mamífero africano e o animal terrestre mais alto do mundo. Ela usa seu pescoço comprido para comer folhas no topo das árvores.",
            }
        raise RuntimeError("offline")

    monkeypatch.setattr(bcs, "_http_get_json", fake_get_json)

    bloq = bcs.buscar_fato_educativo_seguro("me fala sobre pornografia")
    assert bloq["ok"] is False
    assert chamadas == []

    # 3. Busca segura funciona e armazena em cache
    res_ok = bcs.buscar_fato_educativo_seguro("O que é uma girafa?")
    assert res_ok["ok"] is True
    assert res_ok["titulo"] == "Girafa"
    assert "pescoço" in res_ok["resumo"]
    qtd_antes = len(chamadas)
    res_cache = bcs.buscar_fato_educativo_seguro("O que é uma girafa?")
    assert res_cache["cache_hit"] is True
    assert len(chamadas) == qtd_antes

    # 4. Integração com JarvisBrain em modo llama_local (RAG + fallback offline)
    monkeypatch.setattr("jarvis_brain.CONFIG_PATH", str(tmp_path / "cfg_rag.json"))
    brain = JarvisBrain()
    brain.config["active_provider"] = "llama_local"
    brain.config["mode"] = "llama_local"
    brain.config["llama_local_model"] = "Llama-3.2-1B-Instruct-Q4_K_M.gguf"
    brain.config["llama_local_web_rag"] = True

    from ai_edge_engine import edge_engine
    monkeypatch.setattr(
        edge_engine,
        "consultar_llama_local",
        lambda *a, **kw: {
            "ok": False,
            "engine": "edge_deterministico",
            "reply": "fallback",
            "ctx_recebido": kw.get("contexto_fato", ""),
        },
    )

    resp_web, eng_web = brain._try_smart_conversation("O que é uma girafa?")
    assert eng_web == "edge_local_web"
    assert "animal terrestre mais alto" in resp_web

    # Quando pais desligam llama_local_web_rag, nenhuma busca web acontece
    brain.config["llama_local_web_rag"] = False
    resp_off, eng_off = brain._try_smart_conversation("O que é uma girafa?")
    assert eng_off == "edge_local_celular"
    assert "girafa" not in resp_off.lower() or "descoberta legal" not in resp_off.lower()

    # 5. Fast-path 0ms e cooldown offline (economia de bateria)
    qtd_antes_fp = len(chamadas)
    resp_fp, eng_fp = brain._try_smart_conversation("Quem é o Homem-Aranha?")
    assert eng_fp == "edge_instantaneo_0ms"
    assert "Peter Parker" in resp_fp
    assert len(chamadas) == qtd_antes_fp

    # Garante que palavras como "ruminantes" e "banana" não ativam falso positivo de NaN
    limpa_girafa = brain.sanitizar_resposta_infantil(
        "Olha que descoberta legal, Campeão! A girafa é um mamífero ruminante que adora comer folhas e banana!"
    )
    assert "ruminante" in limpa_girafa and "banana" in limpa_girafa

    bcs.limpar_cache_busca_segura()
    chamadas_falha = []

    def fake_offline(url, timeout=1.6):
        chamadas_falha.append(url)
        raise TimeoutError("sem wifi")

    monkeypatch.setattr(bcs, "_http_get_json", fake_offline)
    r_err1 = bcs.buscar_fato_educativo_seguro("O que é um vulcão?")
    r_err2 = bcs.buscar_fato_educativo_seguro("O que é um planeta?")
    assert r_err1["ok"] is False and r_err2["ok"] is False
    assert r_err2["motivo"] == "cooldown_offline_bateria"
    assert len(chamadas_falha) == 1


def test_tts_android_edge_tts_atualizado_e_ponte_pais():
    gradle = _ler("deploy", "android_app", "app", "build.gradle")
    assert "edge-tts==6.1.12" not in gradle
    assert "edge-tts>=7.2.0" in gradle

    pais_java = _ler("deploy", "android_pais_app", "app", "src", "main", "java", "br", "com", "jarviskids", "pais", "MainActivity.java")
    assert "TextToSpeech" in pais_java
    assert "falarTexto" in pais_java

    ios_swift = _ler("deploy", "ios_pais_app", "Sources", "JarvisPaisApp.swift")
    assert "mediaTypesRequiringUserActionForPlayback" in ios_swift

    html = _ler("templates", "painel_pais.html")
    assert "adm-tts-player" in html
    assert "_falarFallbackDispositivoPais" in html
    assert "JarvisPaisBridge.falarTexto" in html

    voz_py = _ler("voz_jarvis.py")
    assert "SSL_CERT_FILE" in voz_py
    assert "ssl.create_default_context" in voz_py


def test_compatibilidade_universal_qualquer_celular():
    from ai_edge_engine import EdgeAIEngine

    gradle = _ler("deploy", "android_app", "app", "build.gradle")
    assert '"arm64-v8a", "x86_64"' in gradle

    emb_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "EmbeddedPythonServer.java")
    assert "wakeLock.acquire(45000L)" in emb_java

    lock_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AppLockMonitorService.java")
    for pkg in ("com.android.settings", "com.miui.securitycenter", "com.samsung.android.lool", "com.coloros.safecenter", "com.oplus.safecenter", "com.vivo.permissionmanager"):
        assert pkg in lock_java

    st = EdgeAIEngine().obter_status()
    assert "Redmi" not in st["otimizado_para"]
    assert "ram_total_mb" in st and "threads_recomendadas" in st and "modelo_recomendado" in st


def test_persistencia_voz_neural_e_fallback_genero():
    hud = texto_hud()
    assert "const ttsTimeoutMs = options.fast ? 5000 : 6500;" in hud
    assert "speakNativeWithProfile" in hud
    assert "leticia|sulafat|aoede|kore" in hud

    main_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
    assert "speakNativeWithProfile" in main_java
    assert "aplicarPerfilVozNativaAndroid" in main_java
    # sair pelo botão Início tem que CHAMAR a volta (a função antiga, reafirmarFocoKiosk, existia sem ninguém chamar)
    saiu = main_java[main_java.index("protected void onUserLeaveHint()"):]
    assert "VoltaAoLumi.criancaSaiu(this)" in saiu[:saiu.index("\n    }")]
    volta_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "VoltaAoLumi.java")
    assert "moveTaskToFront" in volta_java and "ACTION_CLOSE_SYSTEM_DIALOGS" in volta_java

    lock_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AppLockMonitorService.java")
    assert "trazerLumiParaFrente" in lock_java
    assert "isLiberadoTemporariamente" in lock_java

    manifest = _ler("deploy", "android_app", "app", "src", "main", "AndroidManifest.xml")
    assert "REORDER_TASKS" in manifest

    overlay_java = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "OverlayAlertaHelper.java")
    assert "fecharAtualSincrono()" in overlay_java
    assert "fecharEste.run()" in overlay_java


def test_cinco_melhorias_v682():
    import backup_dados

    # 1. Backup seguro sem PIN/sal e com whitelist
    for seg in ("parental_pin", "sync_salt", "opencode_cli_path"):
        assert seg in backup_dados.CONFIG_FORA
    assert backup_dados.filtrar_config_segura({"child_name": "Bia", "parental_pin": "9999", "extra": 1}, {"child_name"}) == {"child_name": "Bia"}

    # 2. GuardaMiniPlayer solta AudioFocus automaticamente após 3 min
    guarda = _ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "GuardaMiniPlayer.java")
    assert "handler.removeCallbacksAndMessages(null);" in guarda
    assert "GUARDA_MS + 1000L" in guarda

    # 3. Leitor de dedos sem loop 60fps e pausa ao apagar tela
    leitor = _ler("static", "mobile", "leitor_dedos.js")
    assert "requestAnimationFrame" not in leitor
    assert "setTimeout(laço, 110)" in leitor
    assert "visibilitychange" in leitor

    # 4. Tradução com fallback local llama-server
    idiomas_py = _ler("idiomas.py")
    assert "llama_local_url" in idiomas_py
    assert "llama_local_model" in idiomas_py

    # 5. Modularização hud_voz_bateria.js carregada e cacheada no SW
    voz_js = _ler("static", "mobile", "hud_voz_bateria.js")
    assert "mostrarAvisoBateria" in voz_js and "pararMicrofoneTotalmente" in voz_js
    assert "hud_voz_bateria.js" in _ler("templates", "hud_jarvis.html")
    assert "hud_voz_bateria.js" in _ler("static", "sw.js")

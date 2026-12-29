"""Regressões: missão na porta 8000, pausa acima de tudo, recados com rolagem fixa e bloqueio imediato."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
OS = RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os"


def test_app_lock_usa_porta_8000_e_pausa_acima_de_tudo():
    s = (OS / "AppLockMonitorService.java").read_text(encoding="utf-8")
    assert "http://127.0.0.1:8000/api/android/tarefa_ativa" in s
    assert "127.0.0.1:5000" not in s
    assert "mostrarPausaTelaAcimaDeTudo" in s
    assert "mostrarBloqueioAppAcimaDeTudo" in s


def test_overlay_helper_tem_cortina_pausa_e_bloqueio():
    s = (OS / "OverlayAlertaHelper.java").read_text(encoding="utf-8")
    assert "public static void mostrarPausaTelaAcimaDeTudo(" in s
    assert "public static void mostrarBloqueioAppAcimaDeTudo(" in s
    assert "TYPE_APPLICATION_OVERLAY" in s


def test_acessibilidade_nao_atrasa_bloqueio_sem_sessao_ativa():
    s = (OS / "LumiKioskAccessibilityService.java").read_text(encoding="utf-8")
    bloco = s.split("private void avaliar(", 1)[1].split("private boolean kioskAtivo(", 1)[0]
    assert "if (!reconferencia && emSessao)" in bloco
    assert "saindoDoLumi || emSessao" not in bloco


def test_familia_html_conversa_nao_cresce_infinitamente():
    html = (RAIZ / "templates/familia.html").read_text(encoding="utf-8")
    assert "height: 240px; max-height: 36vh; overflow-y: auto;" in html


def test_hora_exata_responde_antes_do_relogio_magico():
    voz = (RAIZ / "static/mobile/hud_voz_bateria.js").read_text(encoding="utf-8")
    assert voz.index("que horas|horas sao") < voz.index("openMagicClockGame()")


def test_missoes_iniciais_nao_voltam_apos_excluidas_no_reinicio(tmp_path):
    import sqlite3
    from banco_dados import DatabaseManager

    db_file = tmp_path / "teste_missoes.db"
    mgr = DatabaseManager(db_path=str(db_file))
    with sqlite3.connect(str(db_file)) as c:
        assert c.execute("SELECT COUNT(*) FROM missoes_rotina;").fetchone()[0] == 5
        c.execute("DELETE FROM missoes_rotina;")
        c.commit()
    # Simula reiniciar o app / desligar e ligar o celular
    DatabaseManager(db_path=str(db_file))
    with sqlite3.connect(str(db_file)) as c:
        assert c.execute("SELECT COUNT(*) FROM missoes_rotina;").fetchone()[0] == 0


def test_totp_2fa_offline_e_uri():
    from seguranca_aes import gerar_codigo_totp, gerar_segredo_totp, gerar_uri_totp, verificar_codigo_totp

    seg = gerar_segredo_totp()
    assert len(seg) >= 16
    # Deve funcionar usando time.time() real (sem timestamp explicito)
    cod_agora = gerar_codigo_totp(seg)
    assert len(cod_agora) == 6 and cod_agora.isdigit()
    assert verificar_codigo_totp(seg, cod_agora, janela=1)

    cod = gerar_codigo_totp(seg, timestamp=1_700_000_000)
    assert len(cod) == 6 and cod.isdigit()
    assert verificar_codigo_totp(seg, cod, janela=1, timestamp=1_700_000_000)
    assert not verificar_codigo_totp(seg, "000000" if cod != "000000" else "111111", janela=0, timestamp=1_700_000_000)
    uri = gerar_uri_totp(seg, conta="Pais", emissor="Lumi Kids")
    assert uri.startswith("otpauth://totp/") and f"secret={seg}" in uri


def test_painel_tem_2fa_e_turnstile():
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "gate-2fa-input" in painel
    assert "gate-turnstile-wrap" in painel
    assert "adm-2fa-card" in painel
    assert "_syncMetaRede = info;" in painel
    assert "window.turnstile.reset(_turnstileWidgetId)" in painel
    srv = (RAIZ / "run_server.py").read_text(encoding="utf-8")
    assert "/api/admin/seguranca/2fa/ativar" in srv
    assert "challenges.cloudflare.com/turnstile/v0/siteverify" in srv
    assert "_verificar_2fa_na_entrada" in srv
    assert "_verificar_turnstile_na_entrada" in srv


def test_assistente_permissoes_obrigatorio_existe_e_esta_ligado():
    ass = (OS / "AssistentePermissoesActivity.java").read_text(encoding="utf-8")
    assert "todasObrigatoriasAtivas" in ass
    assert "deveMostrarNaInicializacao" in ass
    assert "Pular e configurar depois" in ass
    assert "ACTION_USAGE_ACCESS_SETTINGS" in ass
    assert "ACTION_MANAGE_OVERLAY_PERMISSION" in ass
    assert "ACTION_ACCESSIBILITY_SETTINGS" in ass
    manifest = (RAIZ / "deploy/android_app/app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
    assert "AssistentePermissoesActivity" in manifest
    main = (OS / "MainActivity.java").read_text(encoding="utf-8")
    assert "AssistentePermissoesActivity.deveMostrarNaInicializacao" in main
    painel = (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "banner-permissoes-pendentes" in painel


def test_catalogo_gemma_e_filtro_por_ram():
    from ai_edge_engine import LLAMA_MODELOS_DISPONIVEIS, edge_engine

    assert "gemma-3-1b-it-Q4_K_M.gguf" in LLAMA_MODELOS_DISPONIVEIS
    assert "gemma-3-270m-it-Q4_K_M.gguf" in LLAMA_MODELOS_DISPONIVEIS
    assert "gemma-2-2b-it-Q4_K_M.gguf" in LLAMA_MODELOS_DISPONIVEIS

    # Celular 4 GB RAM (~3800 MB): nao exibe modelos pesados de 1.5B/2B/3B que travam a MIUI
    m4 = {x["id"]: x for x in edge_engine.listar_modelos_compativeis(3800)}
    assert "gemma-3-1b-it-Q4_K_M.gguf" in m4 and m4["gemma-3-1b-it-Q4_K_M.gguf"]["recomendado"] is True
    assert "gemma-3-270m-it-Q4_K_M.gguf" in m4
    assert "qwen2.5-0.5b-instruct-q4_k_m.gguf" in m4
    assert "Llama-3.2-1B-Instruct-Q4_K_M.gguf" in m4
    assert "gemma-2-2b-it-Q4_K_M.gguf" not in m4
    assert "qwen2.5-3b-instruct-q4_k_m.gguf" not in m4

    # Celular 6 GB RAM (~5600 MB): libera 1.5B mas ainda oculta 2B/3B
    m6 = {x["id"] for x in edge_engine.listar_modelos_compativeis(5600)}
    assert "qwen2.5-1.5b-instruct-q4_k_m.gguf" in m6
    assert "gemma-2-2b-it-Q4_K_M.gguf" not in m6

    # Celular 8 GB+ RAM (~7800 MB): libera todos os 11 modelos
    m8 = edge_engine.listar_modelos_compativeis(7800)
    assert len(m8) == len(LLAMA_MODELOS_DISPONIVEIS)


def test_ativacao_2fa_e_bloqueio_chora_e_grita():
    import asyncio
    import json
    import run_server
    import seguranca_aes
    from microdot.test_client import TestClient

    client = TestClient(run_server.app)
    r1 = asyncio.run(client.get("/api/admin/seguranca/2fa?gerar=1"))
    assert r1.status_code == 200 and r1.json["segredo_temporario"]
    seg = r1.json["segredo_temporario"]
    cod = seguranca_aes.gerar_codigo_totp(seg)
    r2 = asyncio.run(
        client.post(
            "/api/admin/seguranca/2fa/ativar",
            body=json.dumps({"segredo": seg, "codigo": cod}),
            headers={"Content-Type": "application/json"},
        )
    )
    assert r2.status_code == 200 and r2.json["totp_ativo"] is True
    # Limpa estado para nao afetar outros testes
    asyncio.run(
        client.post(
            "/api/admin/seguranca/2fa/desativar",
            body="{}",
            headers={"Content-Type": "application/json"},
        )
    )

    voz = (RAIZ / "static/mobile/hud_voz_bateria.js").read_text(encoding="utf-8")
    assert r"\b(que horas|horas sao|que hora e|" in voz


def test_turnstile_e_avisos_funcionam_de_fora():
    import asyncio
    import run_server
    import seguranca_aes
    from microdot.test_client import TestClient

    client = TestClient(run_server.app)
    ant_site = run_server.brain.config.get("turnstile_site_key", "")
    ant_sec = run_server.brain.config.get("turnstile_secret_key", "")
    ant_2fa = run_server.brain.config.get("totp_ativo", False)
    ant_tsec = run_server.brain.config.get("totp_segredo", "")
    ant_pin = run_server.brain.config.get("parental_pin", "")
    try:
        run_server.brain.config["parental_pin"] = "4321"
        run_server.brain.config["turnstile_site_key"] = "0xTESTESITE"
        run_server.brain.config["turnstile_secret_key"] = "0xTESTESECRET"
        run_server.brain.config["totp_ativo"] = True
        run_server.brain.config["totp_segredo"] = seguranca_aes.gerar_segredo_totp()

        hdr_fora = {"Host": "lumi.trycloudflare.com", "CF-Connecting-IP": "203.0.113.9"}
        # 1. /api/sync/info de fora deve devolver turnstile_site_key e totp_ativo para desenhar a caixinha
        r_info = asyncio.run(client.get("/api/sync/info", headers=hdr_fora))
        assert r_info.json.get("de_fora") is True
        assert r_info.json.get("turnstile_site_key") == "0xTESTESITE"
        assert r_info.json.get("totp_ativo") is True

        # 2. Apps dos pais (Android/iPhone/PC) continuam recebendo avisos via X-Admin-Pin mesmo com 2FA+Turnstile
        r_ev = asyncio.run(client.get("/api/admin/eventos", headers={**hdr_fora, "X-Admin-Pin": "4321"}))
        assert r_ev.status_code == 200

        # 3. Mas alterar/desligar 2FA continua bloqueado sem o codigo 2FA + Turnstile
        r_des = asyncio.run(client.post("/api/admin/seguranca/2fa/desativar", body="{}", headers={**hdr_fora, "X-Admin-Pin": "4321", "Content-Type": "application/json"}))
        assert r_des.status_code == 401
    finally:
        run_server.brain.config["turnstile_site_key"] = ant_site
        run_server.brain.config["turnstile_secret_key"] = ant_sec
        run_server.brain.config["totp_ativo"] = ant_2fa
        run_server.brain.config["totp_segredo"] = ant_tsec
        run_server.brain.config["parental_pin"] = ant_pin


def test_app_store_14_itens_prontos():
    import pagina_privacidade

    termos_html = pagina_privacidade.pagina_html("termos")
    assert "Termos de Uso" in termos_html
    assert "ia_nuvem_consentimento" in (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "/termos" in (RAIZ / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert (RAIZ / "docs/APP_STORE_CHECKLIST.md").is_file()

    for rel in ("deploy/ios_kids_app/Sources/LumiKidsApp.swift", "deploy/ios_pais_app/Sources/JarvisPaisApp.swift"):
        swift = (RAIZ / rel).read_text(encoding="utf-8")
        assert ".autocorrectionDisabled()" not in swift  # iOS 15 compatibility
        assert "WKNavigationDelegate" in swift
        assert "WKWebsiteDataStore.default().removeData" in swift
        assert "Modo Demonstração" in swift
        assert "termos-de-uso.md" in swift
        assert "maxWidth:" in swift

    mon = (RAIZ / "deploy/ios_pais_app/Sources/ParentMonitorIOS.swift").read_text(encoding="utf-8")
    assert "import Combine" in mon

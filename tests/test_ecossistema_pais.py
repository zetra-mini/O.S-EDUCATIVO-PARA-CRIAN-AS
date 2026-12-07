"""Testes do ecossistema v5.0.0: 2 Apps (JARVIS Kids + JARVIS Pais), LAN Sync, Eventos Push e Trava de Configuracoes."""

from __future__ import annotations

import importlib.util
import socket
import tempfile
import time
from pathlib import Path

from banco_dados import DatabaseManager
from eventos_pais import (
    EventosPaisManager,
    LanDiscoveryResponder,
    descobrir_dispositivos_lan,
)

RAIZ = Path(__file__).resolve().parent.parent


def _carregar_modulo(caminho: Path, nome: str):
    spec = importlib.util.spec_from_file_location(nome, str(caminho))
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_eventos_pais_manager_ciclo_e_limite(tmp_path):
    db_tmp = DatabaseManager(db_path=str(tmp_path / "eventos_test.db"))
    try:
        mgr = EventosPaisManager(database=db_tmp)

        assert mgr.ultimo_id() == 0
        id1 = mgr.registrar("compra_loja", "🛒 Compra na Loja", "Resgatou Sorvete", "tesouros", {"item": "Sorvete"})
        id2 = mgr.registrar("tentativa_config", "🔐 Configuracoes bloqueadas", "Tentou abrir Ajustes", "midia")
        assert id2 > id1
        assert mgr.ultimo_id() == id2

        todos = mgr.listar_desde(0)
        assert len(todos) == 2
        assert todos[0]["tipo"] == "COMPRA_LOJA"
        assert todos[0]["aba_destino"] == "tesouros"
        assert todos[0]["dados"]["item"] == "Sorvete"
        assert todos[0]["lido"] is False

        novos = mgr.listar_desde(id1)
        assert len(novos) == 1
        assert novos[0]["id"] == id2

        mgr.marcar_lidos(ate_id=id1)
        apos = mgr.listar_desde(0)
        assert apos[0]["lido"] is True
        assert apos[1]["lido"] is False

        mgr.marcar_lidos()
        assert all(ev["lido"] for ev in mgr.listar_desde(0))
    finally:
        conn = getattr(getattr(db_tmp, "_local", None), "conn", None)
        if conn is not None:
            conn.close()


def test_descoberta_lan_udp_loopback_e_pc_client():
    # Reserva porta UDP efemera livre para teste deterministico
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind(("127.0.0.1", 0))
    porta_livre = s.getsockname()[1]
    s.close()

    responder = LanDiscoveryResponder(
        info_provider=lambda: {
            "app": "jarvis-kids-os",
            "service": "jarvis-kids-os",
            "versao": "5.0.0",
            "nome_crianca": "Leo Teste",
            "dispositivo": "android",
            "ip": "127.0.0.1",
            "porta": 8000,
            "url_lan": "http://127.0.0.1:8000",
            "url_remota": "",
        },
        porta=porta_livre,
    )
    assert responder.iniciar() is True
    try:
        time.sleep(0.1)
        achados = descobrir_dispositivos_lan(timeout=0.8, porta=porta_livre)
        assert len(achados) >= 1
        assert achados[0]["nome_crianca"] == "Leo Teste"
        assert achados[0]["url_lan"].endswith(":8000")

        # Tambem valida cliente standalone do controlador PC
        pc_mod = _carregar_modulo(RAIZ / "deploy" / "pais_desktop" / "jarvis_pais_pc.py", "jarvis_pais_pc_test")
        achados_pc = pc_mod.descobrir_dispositivos_lan(timeout=0.8, porta=porta_livre)
        assert len(achados_pc) >= 1
        assert achados_pc[0]["nome_crianca"] == "Leo Teste"
        assert pc_mod.normalizar_base_url("192.168.1.45") == "http://192.168.1.45:8000"
        assert pc_mod.normalizar_base_url("abc.trycloudflare.com/pais") == "https://abc.trycloudflare.com"
    finally:
        responder.parar()


def test_hud_sem_engrenagem_e_rotas_seguras_run_server():
    hud = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    assert 'onclick="openParentsGate()"' not in hud
    assert "⚙️" not in hud.split("</header>")[0] if "</header>" in hud else True

    srv = (RAIZ / "run_server.py").read_text(encoding="utf-8")
    assert '@app.route("/api/sync/info"' in srv
    assert '@app.route("/api/admin/eventos"' in srv
    assert '@app.route("/api/admin/eventos/ler"' in srv
    assert '@app.route("/api/eventos/registrar_local"' in srv
    assert '@app.route("/api/admin/pin/validar_local"' in srv
    assert "_is_loopback_request(request)" in srv
    assert '"COMPRA_LOJA"' in srv
    assert '"LIVRO_LIDO"' in srv
    assert '"DESENHO_SALVO"' in srv

    painel = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "adm-trava-config-card" in painel
    assert "adm-sync-pais-card" in painel
    assert "window.JarvisPaisBridge" in painel
    assert "aplicarAbaPorHashUrl" in painel


def test_estrutura_app_crianca_trava_e_app_pais_separado():
    # App da crianca: trava nativa de Configuracoes + APKPure + Instalador
    child_manifest = (RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "AndroidManifest.xml").read_text(encoding="utf-8")
    assert "PACKAGE_USAGE_STATS" in child_manifest
    assert "AppLockMonitorService" in child_manifest
    assert "PinLockActivity" in child_manifest

    lock_svc = (RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os" / "AppLockMonitorService.java").read_text(encoding="utf-8")
    assert "com.android.settings" in lock_svc
    assert "com.apkpure.aegon" in lock_svc
    assert "TENTATIVA_CONFIG" in lock_svc

    bridge = (RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os" / "AndroidBridge.java").read_text(encoding="utf-8")
    assert "getStatusTravaConfig" in bridge
    assert "definirTravaConfig" in bridge
    assert "pedirPermissaoAcessoUso" in bridge

    # App separado dos pais (JARVIS Pais)
    pais_dir = RAIZ / "deploy" / "android_pais_app"
    pais_gradle = (pais_dir / "app" / "build.gradle").read_text(encoding="utf-8")
    assert 'applicationId "br.com.jarviskids.pais"' in pais_gradle
    assert "chaquo" not in pais_gradle.lower()

    pais_manifest = (pais_dir / "app" / "src" / "main" / "AndroidManifest.xml").read_text(encoding="utf-8")
    assert "ParentMonitorService" in pais_manifest
    assert "POST_NOTIFICATIONS" in pais_manifest
    assert "usesCleartextTraffic" in pais_manifest

    pais_java = pais_dir / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "pais"
    assert (pais_java / "LanDiscoveryClient.java").is_file()
    assert (pais_java / "ParentMonitorService.java").is_file()
    assert (pais_java / "MainActivity.java").is_file()
    assert (pais_java / "BootReceiver.java").is_file()
    assert (pais_dir / "build_pais_apk.sh").is_file()

    # Controlador PC dos pais
    pc_dir = RAIZ / "deploy" / "pais_desktop"
    assert (pc_dir / "jarvis_pais_pc.py").is_file()
    assert (pc_dir / "abrir_jarvis_pais_windows.bat").is_file()
    assert (pc_dir / "abrir_jarvis_pais_linux.sh").is_file()

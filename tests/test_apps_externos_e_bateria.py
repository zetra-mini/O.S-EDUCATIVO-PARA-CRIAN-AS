"""Apps externos liberados (ex.: Logic Like) e economia de bateria do kiosk."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
JAVA = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
MONITOR = (JAVA / "AppLockMonitorService.java").read_text(encoding="utf-8")
ACESS = (JAVA / "LumiKioskAccessibilityService.java").read_text(encoding="utf-8")
HUD = (RAIZ / "static" / "mobile" / "hud_principal.js").read_text(encoding="utf-8")
CAMADAS = (RAIZ / "static" / "mobile" / "camadas.css").read_text(encoding="utf-8")


def test_telas_auxiliares_nao_tiram_a_crianca_do_app_liberado():
    for pkg in ("com.google.android.permissioncontroller", "com.samsung.android.game.gametools",
                "com.google.android.webview", "com.google.android.tts"):
        assert f'"{pkg}"' in MONITOR, pkg
    assert "PACOTES_AUXILIARES_DE_APPS.contains(pkg)" in MONITOR
    # só durante um app/desenho liberado, e loja continua bloqueada (compras)
    assert "(CinemaService.isContando() || !pacoteSessaoLivre.isEmpty()) && PACOTES_AUXILIARES_DE_APPS" in MONITOR
    bloco = MONITOR.split("PACOTES_AUXILIARES_DE_APPS = ")[1].split(")));")[0]
    assert "com.android.vending" not in bloco and "com.android.settings" not in bloco


def test_monitor_confere_menos_com_acessibilidade_e_e_avisado_na_hora():
    assert "POLL_MS_JARVIS_ACESSIBILIDADE = 8000L" in MONITOR
    assert "AppLockMonitorService.verificarEmBreve(120L)" in ACESS


def test_modo_economia_da_tela_da_crianca():
    assert "lumi-economia" in HUD and "90000" in HUD
    assert "html.lumi-economia" in CAMADAS and "animation-play-state: paused" in CAMADAS

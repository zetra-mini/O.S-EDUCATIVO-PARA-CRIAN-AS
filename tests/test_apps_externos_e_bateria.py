"""Apps externos liberados (ex.: Logic Like) e economia de bateria do kiosk."""
from pathlib import Path
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
JAVA = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
MONITOR = (JAVA / "AppLockMonitorService.java").read_text(encoding="utf-8")
ACESS = (JAVA / "LumiKioskAccessibilityService.java").read_text(encoding="utf-8")
HUD = texto_principal()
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


def test_bateria_do_lumi_segue_a_bateria_do_celular():
    """A bateria no topo da tela inicial mostra a bateria real do aparelho (fonte única em
    hud_voz_bateria.js) e só usa a média dos cuidados quando não há bateria conhecida."""
    voz = (RAIZ / "static" / "mobile" / "hud_voz_bateria.js").read_text(encoding="utf-8")
    shell = (RAIZ / "static" / "mobile" / "kid_app_shell.js").read_text(encoding="utf-8")
    css = (RAIZ / "static" / "mobile" / "kid_app_shell.css").read_text(encoding="utf-8")
    # fonte única: lê a ponte nativa, guarda e avisa a tela
    assert "function lerBateriaDoAparelho()" in voz and "window.lerBateriaDoAparelho = lerBateriaDoAparelho" in voz
    assert "getNivelBateria" in voz and "getBatteryPercent" in voz
    assert "!window.AndroidOS.ehNavegadorPc" in voz  # o substituto do PC não é o aparelho
    assert "new CustomEvent('lumi:bateria'" in voz and "window.lumiBateria = bat" in voz
    # no celular atualiza sozinho (sem depender do servidor) e quando a tela volta
    assert "setInterval(() => atualizarMonitorBateria(null), 30000)" in voz
    assert "visibilitychange" in voz
    # a bateria do Nobi escuta o evento e mostra a porcentagem; não lê a ponte nativa por conta própria
    assert "window.addEventListener('lumi:bateria', desenharBateria)" in shell
    assert "window.lerBateriaDoAparelho" in shell and "getNivelBateria" not in shell
    assert 'id="kid-bateria-pct"' in shell and "#kid-bateria-pct" in css
    # raio só quando carregando
    assert "#kid-bateria.do-aparelho .kid-bateria-raio { display: none; }" in css

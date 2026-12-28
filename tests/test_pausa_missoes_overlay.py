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

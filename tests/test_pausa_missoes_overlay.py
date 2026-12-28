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
    srv = (RAIZ / "run_server.py").read_text(encoding="utf-8")
    assert "/api/admin/seguranca/2fa/ativar" in srv
    assert "challenges.cloudflare.com/turnstile/v0/siteverify" in srv

"""O PIN volta a ser pedido sempre que os pais saem da área protegida."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
OS = RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os"
PAIS = RAIZ / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/MainActivity.java"


def test_tela_do_pin_nao_fica_marcada_como_visivel():
    s = (OS / "PinLockActivity.java").read_text(encoding="utf-8")
    assert "visivel = false;" in s.split("protected void onStop()", 1)[1][:80]
    assert "visivel = true;" in s.split("protected void onStart()", 1)[1][:80]


def test_sair_das_configuracoes_por_qualquer_caminho_trava():
    s = (OS / "AppLockMonitorService.java").read_text(encoding="utf-8")
    assert "usouAppProtegidoNaLiberacao && noJarvis" not in s
    assert "CARENCIA_LIBERACAO_MS" in s


def test_backup_funciona_nos_dois_apps():
    assert "public String salvarArquivoDownloads(" in PAIS.read_text(encoding="utf-8")
    assert 'url.contains("/admin")' in (OS / "MainActivity.java").read_text(encoding="utf-8")

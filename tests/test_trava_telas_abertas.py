"""Trava do botão de telas abertas (Recentes) no Android: serviço de acessibilidade ligado de ponta a ponta."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
APP = RAIZ / "deploy" / "android_app" / "app" / "src" / "main"
JAVA = APP / "java" / "br" / "com" / "jarviskids" / "os"


def _ler(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def test_servico_declarado_no_manifesto():
    m = _ler(APP / "AndroidManifest.xml")
    assert "br.com.jarviskids.os.LumiKioskAccessibilityService" in m
    assert "android.permission.BIND_ACCESSIBILITY_SERVICE" in m
    assert "@xml/lumi_kiosk_accessibility" in m
    cfg = _ler(APP / "res" / "xml" / "lumi_kiosk_accessibility.xml")
    assert "typeWindowStateChanged" in cfg
    assert 'canRetrieveWindowContent="false"' in cfg
    strings = _ler(APP / "res" / "values" / "strings.xml")
    assert "acessibilidade_kiosk_nome" in strings and "acessibilidade_kiosk_descricao" in strings


def test_servico_fecha_recentes_sem_atrapalhar_app_liberado():
    s = _ler(JAVA / "LumiKioskAccessibilityService.java")
    assert "GLOBAL_ACTION_BACK" in s  # Recentes fecha e volta ao app que estava aberto
    assert "AppLockMonitorService.pacotePermitidoAgora(pkg)" in s  # app/desenho liberado continua
    assert "AppLockMonitorService.PACOTES_BLOQUEADOS" in s  # Configurações ficam com a tela de PIN
    assert "MainActivity.isKioskPausado()" in s and "isLiberadoTemporariamente()" in s
    assert "CARENCIA_ABERTURA_MS" in s  # cronômetro do desenho começa logo depois de abrir


def test_monitor_usa_a_mesma_regra_e_da_a_vez_ao_servico():
    s = _ler(JAVA / "AppLockMonitorService.java")
    assert "public static boolean pacotePermitidoAgora(String pkg)" in s
    assert "!pacotePermitidoAgora(ultimoPacoteDetectado)" in s
    # com a Acessibilidade ligada o monitor espera a vez dela, mas não se cala: quando ele ficava mudo,
    # o tempo acabava com o vídeo aberto e a criança continuava assistindo (tests/test_trava_simulada.py)
    assert "acess ? CONFIRMA_COM_SERVICO_MS" in s


def test_painel_tem_botao_e_ponte_existe():
    b = _ler(JAVA / "AndroidBridge.java")
    assert "public void pedirPermissaoAcessibilidade()" in b
    assert "public void pedirPermissaoSobrepor()" in b
    assert '"trava_recentes"' in b
    painel = _ler(RAIZ / "templates" / "painel_pais.html")
    assert "btn-trava-recentes" in painel and "pedirPermissaoAcessibilidade" in painel
    copia = APP / "assets" / "painel_pais.html"
    if copia.exists():
        assert painel == _ler(copia)

"""O Lumi volta sozinho quando o celular liga de novo (ex.: depois que a bateria acabou)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
APP = RAIZ / "deploy" / "android_app" / "app" / "src" / "main"
MANIFESTO = (APP / "AndroidManifest.xml").read_text(encoding="utf-8")
JAVA = APP / "java" / "br" / "com" / "jarviskids" / "os"


def test_celular_ligou_sobe_o_servidor_sem_abrir_a_tela():
    boot = (JAVA / "BootReceiver.java").read_text(encoding="utf-8")
    assert "LumiServidorService.iniciar" in boot
    # vale também para o "ligar rápido" da Xiaomi e depois de atualizar o app
    for acao in ("android.intent.action.BOOT_COMPLETED", "android.intent.action.QUICKBOOT_POWERON",
                 "android.intent.action.MY_PACKAGE_REPLACED"):
        assert acao in MANIFESTO, acao
    # o servidor sobe antes de olhar se o modo quiosque abre a tela
    assert boot.index("LumiServidorService.iniciar") < boot.index("KEY_KIOSK_AUTOBOOT, defaultAutoboot")


def test_servico_em_primeiro_plano_mantem_o_lumi_ligado():
    servico = (JAVA / "LumiServidorService.java").read_text(encoding="utf-8")
    assert 'android:name="br.com.jarviskids.os.LumiServidorService"' in MANIFESTO
    assert "START_STICKY" in servico and "EmbeddedPythonServer.ensureStarted" in servico
    assert "startForeground" in servico
    # a tela do Lumi também passa pelo serviço (assim ele continua ligado quando a tela fecha)
    assert "LumiServidorService.iniciar" in (JAVA / "MainActivity.java").read_text(encoding="utf-8")


def test_bateria_fraca_avisa_os_pais_e_chamada_toca():
    servico = (JAVA / "LumiServidorService.java").read_text(encoding="utf-8")
    assert "BATERIA_FRACA" in servico and "/api/eventos/registrar_local" in servico
    assert "CATEGORY_CALL" in servico and "TYPE_RINGTONE" in servico and "ctx.startActivity(abrir)" in servico
    # sem Google Play por enquanto (decisão dos pais): a chamada abre por cima com a tela apagada
    assert "setFullScreenIntent(pi, true)" in servico and "USE_FULL_SCREEN_INTENT" in MANIFESTO
    assert "chamadaChegando" in (RAIZ / "run_server.py").read_text(encoding="utf-8")

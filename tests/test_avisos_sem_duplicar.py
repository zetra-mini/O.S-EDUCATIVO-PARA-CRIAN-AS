"""Avisos não duplicam: com o Nobi aberto só o aviso de dentro do app; o nativo só por cima de outros apps."""
from pathlib import Path
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
JAVA = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
HUD = texto_principal()


def test_nativo_so_fora_do_lumi():
    ponte = (JAVA / "AndroidBridge.java").read_text(encoding="utf-8")
    trecho = ponte.split("public void mostrarAlertaGlobal")[1].split("}")[0]
    assert "if (MainActivity.isEmPrimeiroPlano()) return;" in trecho
    main = (JAVA / "MainActivity.java").read_text(encoding="utf-8")
    assert "emPrimeiroPlano = true;" in main and "emPrimeiroPlano = false;" in main
    assert "OverlayAlertaHelper.fecharAtual();" in main.split("protected void onResume()")[1].split("hideSystemUI")[0]


def test_hora_do_desenho_um_aviso_so():
    assert "titulo: '🎬 Hora do Desenho Liberada!'" not in HUD
    assert "avisoDosPaisAgora" in HUD and "window._ultimoPopUpId === alerta.id" in HUD

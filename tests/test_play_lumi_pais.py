"""App Lumi Pais pronto para a Google Play: nome definitivo, Android 16, assinatura fora do repositório."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
PAIS = RAIZ / "deploy" / "android_pais_app"


def _ler(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def test_identidade_e_nivel_android_exigido_pela_play():
    g = _ler(PAIS / "app" / "build.gradle")
    assert 'applicationId "br.com.lumikids.pais"' in g
    alvo = int(re.search(r"targetSdk (\d+)", g).group(1))
    assert alvo >= 36  # exigência da Play desde 31/08/2026
    assert int(re.search(r"compileSdk (\d+)", g).group(1)) >= alvo
    assert "Lumi Pais" in _ler(PAIS / "app" / "src" / "main" / "res" / "values" / "strings.xml")


def test_chave_de_envio_vem_dos_segredos():
    g = _ler(PAIS / "app" / "build.gradle")
    assert 'System.getenv("LUMI_PAIS_KEYSTORE")' in g and "signingConfig signingConfigs.play" in g
    assert not list(RAIZ.rglob("*.jks")) and not list(RAIZ.rglob("*.keystore"))
    wf = _ler(RAIZ / ".github" / "workflows" / "build_packages.yml")
    assert "secrets.LUMI_PAIS_KEYSTORE_B64" in wf and "*.aab" in wf
    assert "bundleRelease" in _ler(PAIS / "build_pais_apk.sh")


def test_android_15_e_16_tela_e_voltar():
    m = _ler(PAIS / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "pais" / "MainActivity.java")
    assert "aplicarMargensDoSistema(root)" in m and "WindowInsets.Type.systemBars()" in m
    assert "registerOnBackInvokedCallback" in m and "tratarVoltar()" in m
    assert 'enableOnBackInvokedCallback="true"' in _ler(PAIS / "app" / "src" / "main" / "AndroidManifest.xml")


KIDS = RAIZ / "deploy" / "android_app"


def test_lumi_kids_pronto_para_a_play():
    g = _ler(KIDS / "app" / "build.gradle")
    assert 'applicationId "br.com.lumikids.kids"' in g
    assert int(re.search(r"targetSdk (\d+)", g).group(1)) >= 36
    assert "signingConfig signingConfigs.play" in g
    m = _ler(KIDS / "app" / "src" / "main" / "AndroidManifest.xml")
    # USE_FULL_SCREEN_INTENT voltou (chamada da família e fim do desenho): sem Google Play por enquanto.
    # Antes de mandar para a Play, declarar no Console (app com chamadas) ou tirar a permissão.
    assert m.count("USE_FULL_SCREEN_INTENT") == 1
    assert 'enableOnBackInvokedCallback="true"' in m
    act = _ler(KIDS / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os" / "MainActivity.java")
    assert "registerOnBackInvokedCallback" in act
    assert "bundleRelease" in _ler(KIDS / "build_apk.sh")


def test_aviso_em_destaque_antes_da_acessibilidade():
    painel = _ler(RAIZ / "templates" / "painel_pais.html")
    i = painel.index("function pedirTravaRecentesAndroid()")
    trecho = painel[i:i + 4000]
    assert "pp-aviso-acess" in trecho and "Concordo e continuar" in trecho
    assert trecho.index("Concordo e continuar") < trecho.index("pedirPermissaoAcessibilidade();")


def test_build_roda_os_testes_antes_de_publicar():
    wf = _ler(RAIZ / ".github" / "workflows" / "build_packages.yml")
    assert wf.index("python construir.py") < wf.index("4. Compilar Aplicativo Android")

"""Painel dos Pais organizado: guia de cada tela, ℹ️ em cada cartão e sem botão do robô."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PAINEL = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")


def test_sem_botao_robo_no_topo():
    assert "🤖 Robô" not in PAINEL
    assert 'class="btn-top-hub"' not in PAINEL


def test_cada_cartao_marcado_tem_ajuda_e_cada_aba_tem_guia():
    chaves = set(re.findall(r'data-ajuda="([a-z_]+)"', PAINEL))
    bloco = PAINEL[PAINEL.index("var CARTOES = {"):PAINEL.index("var ORDEM_INICIO")]
    # todo cartão tem ajuda, e não sobra ajuda de cartão que não existe mais
    assert chaves == set(re.findall(r"^\s+([a-z_]+): \{ t: '", bloco, re.M))
    abas = set(re.findall(r'id="pane-([a-z]+)"', PAINEL))
    guia = PAINEL[PAINEL.index("var ABAS = {"):PAINEL.index("var CARTOES = {")]
    for a in abas:
        assert re.search(r"\b" + a + r": \{ ico: '", guia), a
    assert "usar:" in guia and "funciona:" in guia
    assert 'id="pp-ajuda"' in PAINEL and "fecharAjudaPais" in PAINEL


def test_menu_em_grupos_e_barra_com_mais():
    assert PAINEL.count('class="drawer-grupo"') == 3
    assert 'id="mobile-nav-mais"' in PAINEL
    for aba in ("status", "missoes", "tesouros", "midia", "arte", "livros", "perfil", "ia", "remoto", "hardware", "diag"):
        assert f'data-tab="{aba}" onclick="selectMobileAdminTab(\'{aba}\')"' in PAINEL
        assert f"switchAdminTab('{aba}')\">" in PAINEL


def test_loja_dos_pais_mais_curta():
    assert 'id="adm-loja-abrir"' in PAINEL and 'id="adm-loja-editor"' in PAINEL
    assert "function abrirEditorLoja" in PAINEL
    assert "pp-entregues" in PAINEL and "Para entregar" in PAINEL
    assert "Esclarecimento Importante sobre Domínio" not in PAINEL


def test_painel_tem_uma_copia_so_e_o_apk_gera_a_dele():
    gradle = (RAIZ / "deploy" / "android_app" / "app" / "build.gradle").read_text(encoding="utf-8")
    sh = (RAIZ / "deploy" / "android_app" / "build_apk.sh").read_text(encoding="utf-8")
    gi = (RAIZ / ".gitignore").read_text(encoding="utf-8")
    assert 'file("../../../templates/painel_pais.html")' in gradle and 'preBuild.dependsOn("copiarPainelDosPais")' in gradle
    assert 'file("../../../static/mobile/painel_secoes.js")' in gradle
    assert "painel_secoes.js" in sh
    assert "deploy/android_app/app/src/main/assets/painel_pais.html" in gi
    assert "deploy/android_app/app/src/main/assets/painel_secoes.js" in gi
    apk = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "assets" / "painel_pais.html"
    if apk.exists():  # cópia local gerada pelo construir.py / Gradle
        assert apk.read_text(encoding="utf-8") == PAINEL
    apk_sec = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "assets" / "painel_secoes.js"
    if apk_sec.exists():
        assert apk_sec.read_text(encoding="utf-8") == (RAIZ / "static" / "mobile" / "painel_secoes.js").read_text(encoding="utf-8")
    assert "window.location.protocol === 'file:' ? 'painel_secoes.js'" in PAINEL
    assert PAINEL.index("painel_secoes.js") < PAINEL.index("carregarRecados();")


def test_apk_leva_o_desenho_da_tela_do_pin():
    """Sem o servidor, o desenho do topo da tela do PIN só aparece se for junto no APK."""
    for arquivo in ("deploy/android_app/app/build.gradle", "deploy/android_app/build_apk.sh"):
        assert "static/icons/pais-icon-192.png" in (RAIZ / arquivo).read_text(encoding="utf-8"), arquivo
    assert 'assets" / "pais-icon-192.png"' in (RAIZ / "construir.py").read_text(encoding="utf-8")
    assert "deploy/android_app/app/src/main/assets/pais-icon-192.png" in (RAIZ / ".gitignore").read_text(encoding="utf-8")
    assert "this.src='pais-icon-192.png'" in PAINEL


def test_tela_do_pin_sem_botao_de_voltar():
    """Os pais dispensaram o botão (sem o servidor ele abria uma página de erro). Volta-se pelo voltar do celular."""
    assert "gate-link-voltar-jarvis" not in PAINEL and "javascript:voltarAoJarvis()" not in PAINEL

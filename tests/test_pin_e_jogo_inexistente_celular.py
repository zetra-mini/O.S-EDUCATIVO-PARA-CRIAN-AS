"""Celular: PIN nas Configurações mesmo sem "Acesso de uso", e jogo que não existe nunca abre a tela do PC."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
OS = RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os"
SHELL = RAIZ / "static/mobile/kid_app_shell.js"
VOZ = RAIZ / "static/mobile/hud_voz_bateria.js"


def ler(p):
    return Path(p).read_text(encoding="utf-8")


# ---------------- PIN ----------------

def test_acessibilidade_pede_o_pin_nas_configuracoes():
    acess = ler(OS / "LumiKioskAccessibilityService.java")
    evento = acess.split("public void onAccessibilityEvent", 1)[1]
    # pede o PIN antes da conferência do modo Kiosk (vale com ou sem Kiosk)
    assert evento.index("acessibilidadeViuTela(") < evento.index("if (!kioskAtivo()) return;")
    monitor = ler(OS / "AppLockMonitorService.java")
    corpo = monitor.split("public static void acessibilidadeViuTela", 1)[1].split("public static boolean protegeDeVerdade", 1)[0]
    assert "PinLockActivity.class" in corpo
    assert "PACOTES_BLOQUEADOS.contains(pkg)" in corpo
    assert "travarAgora()" in corpo  # saiu das Configurações depois do PIN: trava de novo


def test_painel_nao_diz_protecao_ativa_quando_o_pin_nao_aparece():
    bridge = ler(OS / "AndroidBridge.java")
    assert 'obj.put("protege", AppLockMonitorService.protegeDeVerdade(activity));' in bridge
    painel = ler(RAIZ / "templates/painel_pais.html")
    bloco = painel.split("function atualizarCardTravaConfigAndroid()", 1)[1].split("function alternarTravaConfigAndroid", 1)[0]
    assert bloco.index("('protege' in st) && !st.protege") < bloco.index("PROTEÇÃO ATIVA")


def test_cinco_toques_sempre_pedem_o_pin():
    main = ler(OS / "MainActivity.java")
    pedir = main.split("private void solicitarPinEAbriMenuPais()", 1)[1].split("private void validarPinNoServidor", 1)[0]
    assert "exibirMenuModo()" not in pedir
    validar = main.split("private void validarPinNoServidor", 1)[1].split("private void exibirMenuSemServidor", 1)[0]
    # o menu completo só abre com o PIN conferido
    assert validar.count("exibirMenuModo()") == 1
    assert "if (okFinal) {\n                    exibirMenuModo();" in validar
    sem_servidor = main.split("private void exibirMenuSemServidor", 1)[1].split("private void exibirDialogoPrimeiroAcesso", 1)[0]
    for perigoso in ("exibirMenuModo", "encerrarModoEmpresarialTemporariamente", "confirmarRemocaoDeviceOwner", "setItems("):
        assert perigoso not in sem_servidor


# ---------------- Jogo que não existe ----------------

def _ids_do_menu(shell):
    bloco = shell.split("const CATEGORIAS = [", 1)[1].split("const AVANCADOS", 1)[0]
    return set(re.findall(r"\{ id: '([a-z0-9_]+)'", bloco))


def test_funcoes_da_tela_do_pc_passam_pelo_menu_de_4_anos():
    shell = ler(SHELL)
    bloco = shell.split("const TELAS_DO_PC = {", 1)[1].split("};", 1)[0]
    mapa = dict(re.findall(r"(\w+): (null|'[a-z0-9_]+')", bloco))
    assert mapa.get("openGamesMenuModal") == "null"  # menu do PC -> página Jogos do celular
    ids = _ids_do_menu(shell)
    for fn, alvo in mapa.items():
        if alvo != "null":
            assert alvo.strip("'") in ids, f"{fn} aponta para {alvo}, que não está no menu"
    # toda função que a voz abre direto tem destino no celular (substituída de um jeito ou de outro)
    voz = ler(VOZ)
    chamadas = set(re.findall(r"closeModal\(false\); (\w+)\(", voz))
    acoes = voz.split("function executarAcaoFrontendImediata", 1)[1].split("function aplicarBrilhoTela", 1)[0]
    chamadas |= set(re.findall(r"\) (open\w+|abrir\w+)\(", acoes))
    substitutos = set(re.findall(r"^\s+(\w+): '", shell.split("const SUBSTITUTOS = {", 1)[1].split("};", 1)[0], re.M))
    livres = {"openCinemaStark", "openWeatherSeasonsModal", "abrirMeusApps"}  # telas próprias do celular
    faltando = chamadas - set(mapa) - substitutos - livres
    assert not faltando, f"Abrem a tela do PC no celular: {sorted(faltando)}"


def test_voz_diz_a_verdade_quando_o_jogo_nao_existe_ou_e_para_maiores():
    voz = ler(VOZ)
    assert "Esse jogo eu ainda não tenho" in voz
    assert "PALAVRAS_DE_PEDIDO_GERAL" in voz
    # depois de abrir, a voz pergunta ao app do celular se o jogo foi recusado (não fala "abrindo...")
    assert voz.count("jogoRecusadoAgora()") >= 2
    shell = ler(SHELL)
    assert "consumirRecusa" in shell.split("window.KidAppShell = {", 1)[1]
    # o sorteio antigo do "Falar Bem" redesenharia a tela do PC por cima do jogo de 4 anos
    assert "classList.contains('kid-app')" in voz.split("sortear_palavra_diccao", 1)[1][:400]

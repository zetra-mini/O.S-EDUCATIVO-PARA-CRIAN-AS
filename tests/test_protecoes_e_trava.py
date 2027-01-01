"""
App Android da criança (conferido pelo código, o que o navegador não alcança):
- no primeiro uso as proteções vêm depois do PIN e antes dos códigos QR, uma tela por vez;
- com o Nobi na frente não há aviso de missão por cima da própria tela.
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
OS = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"


def _java(nome):
    return (OS / nome).read_text(encoding="utf-8")


def _metodo(fonte, assinatura):
    """O corpo do método, do nome até a chave que o fecha."""
    inicio = fonte.index(assinatura)
    nivel, i = 0, fonte.index("{", inicio)
    while True:
        nivel += {"{": 1, "}": -1}.get(fonte[i], 0)
        if not nivel:
            return fonte[inicio:i + 1]
        i += 1


def test_no_primeiro_uso_o_assistente_espera_as_boas_vindas():
    main = _java("MainActivity.java")
    assert "primeiroUsoPendente || !podeAbrirAssistente()" in _metodo(main, "private boolean abrirAssistenteSeFaltar()")
    assert "deveMostrarNoPrimeiroUso" in _metodo(main, "void primeiroUsoConcluido()")
    assert "boas_vindas_ok" in _metodo(main, "private static boolean primeiroUsoPendenteNoServidor()")
    # a resposta do servidor é lida antes de a tela poder abrir o assistente sozinha
    ligar = _metodo(main, "private void conectarServidorEmbutido(")
    assert ligar.index("primeiroUsoPendente = primeiroUso;") < ligar.index("servidorPronto = true;")
    assert "public void primeiroUsoConcluido()" in _java("AndroidBridge.java")


def test_boas_vindas_abre_as_protecoes_junto_com_os_codigos():
    js = (RAIZ / "static" / "mobile" / "boas_vindas.js").read_text(encoding="utf-8")
    depois_de_salvar = js[js.index("function concluir()"):js.index("function comecar()")]
    assert depois_de_salvar.index("passoCelularDosPais();") < depois_de_salvar.index("abrirProtecoes();")


def test_assistente_mostra_uma_protecao_por_tela():
    fonte = _java("AssistentePermissoesActivity.java")
    assert "telas[i].setVisibility(i == atual ? View.VISIBLE : View.GONE)" in fonte
    assert fonte.count("= criarTela(raiz") == 5  # quatro proteções e o "tudo pronto"
    assert "\U0001FA9F" not in fonte, "emoji da versão 13 vira quadradinho em Android antigo"


def test_missao_nao_ganha_aviso_por_cima_do_proprio_nobi():
    vigia = _metodo(_java("AppLockMonitorService.java"), "private void verificarTarefaSobreApps(")
    assert "if (noJarvis || MainActivity.isEmPrimeiroPlano()) {" in vigia
    na_hora = _metodo(_java("AndroidBridge.java"), "public static void exibirTarefaImediata(")
    assert "if (MainActivity.isEmPrimeiroPlano()) OverlayAlertaHelper.fecharTarefaPersistente();" in na_hora
    voltou = _java("MainActivity.java").split("protected void onResume()")[1].split("hideSystemUI")[0]
    assert "OverlayAlertaHelper.fecharTarefaPersistente();" in voltou


def test_app_dos_pais_fica_em_tela_cheia_so_com_o_painel_aberto():
    app = (RAIZ / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/MainActivity.java").read_text(encoding="utf-8")
    cheia = _metodo(app, "public void telaCheia()")
    assert "barraDeCima.setVisibility(View.GONE)" in cheia and "if (mostrandoSeletor) return;" in cheia
    # na lista de aparelhos e na tela de erro a faixa volta
    for tela in ("private void abrirTelaSeletor()", "private void mostrarErroConexao("):
        assert "barraDeCima.setVisibility(View.VISIBLE)" in _metodo(app, tela), tela
    ios = (RAIZ / "deploy/ios_pais_app/Sources/JarvisPaisApp.swift").read_text(encoding="utf-8")
    assert "window.NobiPaisTelaCheia = true;" in ios and 'tipo == "tela_cheia" || tipo == "aparelhos"' in ios
    assert "if !telaCheia || mostrandoSeletor || modoDemoAtivo || urlAtiva.isEmpty || erroConexao != nil {" in ios


def test_o_aviso_de_nobi_ligado_nao_diz_que_os_recados_funcionam():
    """O aviso fica na tela o tempo todo, e os recados da família vêm desligados."""
    aviso = _metodo(_java("LumiServidorService.java"), "public void onCreate()")
    aviso = aviso[aviso.index("Notification n ="):aviso.index("startForeground(")]
    assert "Acesso dos pais funcionando" in aviso
    assert not any(p in aviso.lower() for p in ("recado", "family", "famil"))


def test_o_botao_baixar_funciona_com_e_sem_modo_empresarial():
    """Com o Modo Empresarial, o "Baixar" só copiava o link; sem ele, a liberação durava 3 minutos e o app
    ficava no Painel depois de instalar. Agora: PIN, trava solta, download e volta na tela da criança."""
    principal = _java("MainActivity.java")
    abrir = principal.split("void abrirForaDoLumi(String url) {", 1)[1].split("private void copiarLinkEAvisar", 1)[0]
    # decide antes de olhar o Modo Empresarial: vale com ele e sem ele
    assert abrir.index("if (ehAtualizacaoDoNobi(destino)) {") < abrir.index("getLockTaskModeState")
    repositorio = re.search(r'^REPOSITORIO = "(.+)"', (RAIZ / "versao_nova.py").read_text(encoding="utf-8"), re.M)
    assert f'"/{repositorio.group(1).lower()}/releases/download/"' in principal
    # só baixa depois do PIN conferido
    assert "if (okFinal && atualizacao != null) {\n                    baixarAtualizacao(atualizacao);" in principal
    assert len(re.findall(r"^(?!\s*private void).*\bbaixarAtualizacao\(", principal, flags=re.M)) == 1
    baixar = principal.split("private void baixarAtualizacao(Uri destino) {", 1)[1].split("\n    }\n", 1)[0]
    antes = baixar[:baixar.index("startActivity(")]
    depois = baixar[baixar.index("startActivity("):]
    assert 'putString(KEY_APP_MODE, "kiosk")' in antes and "soltarTrava();" in antes
    assert "AppLockMonitorService.liberarTemporariamente(" in antes
    # voltar sem instalar não deixa o WebView travado no Painel; e se não abrir navegador, restaura o modo anterior
    assert "webView.loadUrl(urlPrincipalAtual());" in depois
    assert "putString(KEY_APP_MODE, modoAnterior)" in depois


def test_boas_vindas_adia_fala_dos_codigos_quando_android_abre_protecoes():
    js = (RAIZ / "static" / "mobile" / "boas_vindas.js").read_text(encoding="utf-8")
    concluir = js[js.index("function concluir()"):js.index("function abrirProtecoes()")]
    assert "if (abriuProtecoes) aguardarVoltaDasProtecoes();" in concluir
    fechar = js[js.index("function fechar()"):]
    assert "removeEventListener('visibilitychange', _aoVoltarDasProtecoes)" in fechar

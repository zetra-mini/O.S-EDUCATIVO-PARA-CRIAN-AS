"""
Outro aparelho no Wi-Fi de casa, num navegador de verdade.

A tela da criança pede o PIN dos pais uma vez por aparelho e o Painel, toda vez. O "outro aparelho" aqui é o navegador
entrando pelo endereço desta máquina na rede (e não por 127.0.0.1, que é o aparelho da criança).
"""
import socket
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401

PIN = "482913"
SENHA = "CasaDaVovo7"


def _endereco_na_rede():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # não manda nada: só pergunta por qual endereço esta máquina sairia
        return s.getsockname()[0]
    finally:
        s.close()


@pytest.fixture
def casa():
    """(endereço no próprio aparelho, endereço para os outros aparelhos), com o PIN dos pais já criado."""
    with _ligar_servidor() as local:
        _api(local, "/api/boas-vindas", {"nome": "Bia", "idade": 4})
        _api(local, "/api/admin/pin/definir", {"pin": PIN})
        yield local, f"http://{_endereco_na_rede()}:{local.rsplit(':', 1)[1]}"


def _aparelho(navegador, **mais):
    ctx = navegador.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, **mais)
    ctx.set_default_timeout(15000)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    return pg


def _digitar(pg, o_que):
    pg.wait_for_selector("#tela:not([hidden])")
    pg.fill("#pin", o_que)
    pg.click("#abrir")


def _na_tela_da_crianca(pg):
    pg.wait_for_function("() => !!window.KidAppShell && !document.getElementById('pin')")


def test_aparelho_novo_digita_o_pin_uma_vez_e_o_da_crianca_nunca(casa, navegador):
    local, rede = casa
    pg = _aparelho(navegador)
    pg.goto(rede + "/")
    pg.wait_for_selector("#tela:not([hidden])")
    assert "Bia" not in pg.content()
    pg.click("#abrir")
    assert pg.inner_text("#erro") == "Preencha o campo para entrar."
    _digitar(pg, "111111")
    pg.wait_for_function("() => document.getElementById('erro').textContent === 'PIN incorreto!'")
    assert pg.input_value("#pin") == "" and pg.is_enabled("#abrir")
    _digitar(pg, PIN)
    _na_tela_da_crianca(pg)
    # recarregar ou voltar outro dia: abre direto
    pg.reload()
    _na_tela_da_crianca(pg)
    outra = pg.context.new_page()
    outra.goto(rede + "/")
    _na_tela_da_crianca(outra)
    # o Painel, nesse mesmo aparelho, continua pedindo o PIN
    outra.goto(rede + "/pais")
    outra.wait_for_selector("#gate-pin-input", state="visible")
    outra.close()

    # os pais trocam o PIN: a tela que estava aberta volta a pedir sozinha
    _api(local, "/api/admin/pin/definir", {"pin": "771205"})
    pg.wait_for_selector("#pin")
    _digitar(pg, "771205")
    _na_tela_da_crianca(pg)
    assert pg.erros == []

    # no aparelho da criança, nada disso aparece
    dela = _aparelho(navegador)
    dela.goto(local + "/")
    _na_tela_da_crianca(dela)
    assert dela.context.cookies() == []
    dela.context.close()
    pg.context.close()


def test_sem_guardar_cookies_a_tela_explica_em_vez_de_repetir(casa, navegador):
    _local, rede = casa
    pg = _aparelho(navegador)
    pg.route("**/api/admin/pin/verificar", lambda rota: rota.fulfill(json={"ok": True}))  # o PIN confere, mas nada fica guardado
    pg.goto(rede + "/")
    _digitar(pg, PIN)
    pg.wait_for_function("() => /cookies/.test(document.getElementById('erro').textContent)")
    assert pg.is_enabled("#abrir")
    pg.context.close()


@pytest.mark.parametrize("fora", [False, True])
def test_painel_em_outro_aparelho_mostra_tudo_logo_depois_do_pin(casa, navegador, fora):
    """O servidor não conta mais nada antes do PIN: sem buscar de novo, os números demoravam até 12 s e o código QR
    nunca aparecia. De fora de casa já era assim."""
    _local, rede = casa
    # "fora": chega como pelo link https, com o cabeçalho que o túnel põe
    pg = _aparelho(navegador, service_workers="block", **({"extra_http_headers": {"CF-Connecting-IP": "203.0.113.7"}} if fora else {}))
    pg.goto(rede + "/pais")
    pg.wait_for_function("() => /PIN dos pais/.test(document.getElementById('gate-pergunta-texto').textContent)")
    pg.wait_for_timeout(600)  # o que o Painel pergunta ao abrir já voltou (com a porta fechada)
    pg.fill("#gate-pin-input", PIN)
    pg.click("#btn-gate-entrar")
    pg.wait_for_selector("#parental-gate-modal", state="hidden")
    pg.wait_for_function("() => /\\d/.test(document.getElementById('val-fichas').textContent)", timeout=4000)
    pg.wait_for_function("() => document.getElementById('sync-pais-qr-img').naturalWidth > 0", timeout=4000)
    assert pg.erros == []
    pg.context.close()


def test_com_a_opcao_desligada_o_pin_abre_o_painel_em_outro_aparelho(casa, navegador):
    """ "Desligado: o PIN dos pais também entra": o Painel dizia isso, mas recusava o PIN."""
    local, rede = casa
    _api(local, "/api/admin/sync/senha", {"sync_password": SENHA, "require_network_password": False})
    for o_que in (PIN, SENHA):
        pg = _aparelho(navegador)
        pg.goto(rede + "/pais")
        pg.wait_for_function("() => document.getElementById('gate-pin-input').placeholder === 'PIN ou senha'")
        pg.fill("#gate-pin-input", o_que)
        pg.click("#btn-gate-entrar")
        pg.wait_for_selector("#parental-gate-modal", state="hidden")
        pg.context.close()
    # a tela da criança também aceita os dois, e diz isso
    pg = _aparelho(navegador)
    pg.goto(rede + "/")
    pg.wait_for_selector("#tela:not([hidden])")
    assert pg.inner_text("#nome-do-campo") == "PIN ou senha"
    _digitar(pg, PIN)
    _na_tela_da_crianca(pg)
    pg.context.close()


def test_tela_do_pin_cabe_em_qualquer_celular_e_fala_o_idioma_da_casa(casa, navegador):
    local, rede = casa
    _api(local, "/api/config", {"idioma": "en"})
    for largura, altura in ((320, 568), (360, 640), (640, 360), (844, 390)):
        pg = _aparelho(navegador)
        pg.set_viewport_size({"width": largura, "height": altura})
        pg.goto(rede + "/")
        pg.wait_for_selector("#tela:not([hidden])")
        assert pg.inner_text("#titulo") == "Only with the parents' PIN" and pg.inner_text("#abrir") == "Open Nobi"
        medidas = pg.evaluate("""() => ({
            sobra: document.documentElement.scrollWidth - innerWidth,
            fim: innerHeight - document.getElementById('abrir').getBoundingClientRect().bottom,
            toque: Math.min(...['abrir', 'pin'].map(i => document.getElementById(i).getBoundingClientRect().height)) })""")
        assert medidas["sobra"] <= 0 and medidas["fim"] >= 0 and medidas["toque"] >= 44, (largura, altura, medidas)
        assert pg.erros == []
        pg.context.close()

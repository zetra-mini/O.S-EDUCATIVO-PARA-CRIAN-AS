"""
Outro aparelho no Wi-Fi de casa, num navegador de verdade.

A tela da criança só abre no aparelho dela, sem PIN. Em outro, qualquer endereço leva ao Painel dos Pais, que pede o PIN
toda vez. O "outro aparelho" aqui é o navegador entrando pelo endereço desta máquina na rede (e não por 127.0.0.1).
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


def _porta_do_painel(pg, rede):
    """O Painel abriu e está pedindo o PIN."""
    pg.wait_for_url(rede + "/pais")
    pg.wait_for_function("() => /PIN dos pais/.test(document.getElementById('gate-pergunta-texto').textContent)")
    assert pg.is_visible("#gate-pin-input") and not pg.evaluate("!!window.KidAppShell")


def _entrar(pg, o_que):
    pg.fill("#gate-pin-input", o_que)
    pg.click("#btn-gate-entrar")
    pg.wait_for_selector("#parental-gate-modal", state="hidden")


def test_outro_aparelho_so_abre_o_painel_e_o_da_crianca_abre_direto(casa, navegador):
    local, rede = casa
    pg = _aparelho(navegador)
    for pagina in ("/", "/mobile", "/engenharia"):
        pg.goto(rede + pagina)
        _porta_do_painel(pg, rede)
        assert "Bia" not in pg.content(), pagina
    _entrar(pg, PIN)
    # com o PIN digitado, a tela da criança continua sem abrir: volta para o Painel, que pede o PIN de novo
    pg.goto(rede + "/")
    _porta_do_painel(pg, rede)
    assert pg.erros == []
    pg.context.close()

    # no aparelho da criança o Nobi abre direto
    dela = _aparelho(navegador)
    dela.goto(local + "/")
    dela.wait_for_function("() => !!window.KidAppShell")
    assert dela.url == local + "/" and dela.locator("#gate-pin-input").count() == 0
    assert dela.context.cookies() == [] and dela.erros == []
    dela.context.close()


@pytest.mark.parametrize("fora", [False, True])
def test_painel_em_outro_aparelho_mostra_tudo_logo_depois_do_pin(casa, navegador, fora):
    """O servidor não conta mais nada antes do PIN: sem buscar de novo, os números demoravam até 12 s e o código QR
    nunca aparecia. De fora de casa já era assim."""
    _local, rede = casa
    # "fora": chega como pelo link https, com o cabeçalho que o túnel põe
    pg = _aparelho(navegador, service_workers="block", **({"extra_http_headers": {"CF-Connecting-IP": "203.0.113.7"}} if fora else {}))
    pg.goto(rede + "/pais")
    _porta_do_painel(pg, rede)
    pg.wait_for_timeout(600)  # o que o Painel pergunta ao abrir já voltou (com a porta fechada)
    _entrar(pg, PIN)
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
        _entrar(pg, o_que)
        pg.context.close()


def test_porta_do_painel_cabe_em_qualquer_celular_e_fala_o_idioma_da_casa(casa, navegador):
    """Quem abre pelo outro aparelho cai direto nesta tela: ela precisa caber e já estar no idioma escolhido."""
    local, rede = casa
    _api(local, "/api/config", {"idioma": "en"})
    for largura, altura in ((320, 568), (360, 640), (640, 360), (844, 390)):
        pg = _aparelho(navegador)
        pg.set_viewport_size({"width": largura, "height": altura})
        pg.goto(rede + "/")
        pg.wait_for_function("() => /parents' PIN/.test(document.getElementById('gate-pergunta-texto').textContent)")
        assert pg.inner_text("#btn-gate-entrar") == "Enter"
        if largura > altura:  # deitado, os celulares pequenos rolam um dedinho até o botão
            pg.locator("#btn-gate-entrar").scroll_into_view_if_needed()
        medidas = pg.evaluate("""() => {
            const caixa = i => document.getElementById(i).getBoundingClientRect();
            return { sobra: document.documentElement.scrollWidth - innerWidth, fim: innerHeight - caixa('btn-gate-entrar').bottom,
                     toque: Math.min(...['btn-gate-entrar', 'gate-pin-input'].map(i => caixa(i).height)) }; }""")
        assert medidas["sobra"] <= 0 and medidas["fim"] > -1 and medidas["toque"] >= 44, (largura, altura, medidas)
        assert pg.erros == []
        pg.context.close()

"""
Instalar o Painel no celular dos pais. O Chrome do Android só instala endereço com https: no endereço da casa
(http + IP) a guia mandava tocar em "Instalar app" e dava "Não é possível instalar o app".
"""
import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import navegador, servidor  # noqa: F401
from test_painel_toque import _celular, _fim

ANDROID = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
# o endereço da casa não é "seguro" para o navegador; o do teste (127.0.0.1) é, então avisa a página que não
SEM_HTTPS = "Object.defineProperty(window, 'isSecureContext', { get: () => false });"
APK = re.compile(r"^https://github\.com/zetra-mini/[^/]+/releases/download/v(\d+\.\d+\.\d+)/nobi-pais-\1-android\.apk$")


def _abrir_guia(pg):
    pg.click("#mobile-nav-mais")
    pg.wait_for_timeout(500)
    pg.click("#pp-item-instalar")
    pg.wait_for_timeout(900)
    assert pg.is_visible("#modal-guia-ios")


def _visiveis(pg):
    return {nome: pg.is_visible(f"#{nome}") for nome in
            ("guia-ios-bloco", "guia-android-bloco", "guia-android-https", "guia-android-http", "guia-https",
             "guia-ios-passo-avisos", "guia-ios-passo-icone")}


def test_android_sem_https_indica_o_aplicativo_em_vez_de_instalar(servidor, navegador):
    pg = _celular(navegador, servidor, antes=SEM_HTTPS, user_agent=ANDROID, service_workers="block")
    _abrir_guia(pg)
    v = _visiveis(pg)
    assert v["guia-android-http"] and not v["guia-android-https"] and not v["guia-ios-bloco"] and not v["guia-https"]
    assert APK.match(pg.get_attribute("#guia-apk", "href"))
    assert pg.evaluate("() => { atualizarStatusNotifWebUi(); return document.getElementById('notif-web-status').textContent; }").startswith("Neste endereço")
    assert pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth")
    _fim(pg)


def test_android_sem_https_oferece_o_endereco_seguro_quando_existe(servidor, navegador):
    def com_dominio(rota):
        resposta = rota.fetch()
        dados = resposta.json()
        dados["url_remota"] = "https://painel.exemplo.test/"
        rota.fulfill(response=resposta, body=json.dumps(dados))

    pg = _celular(navegador, servidor, entrar=False, antes=SEM_HTTPS, user_agent=ANDROID, service_workers="block")
    pg.route("**/api/sync/info", com_dominio)
    from test_fumaca import _entrar_painel
    _entrar_painel(pg)
    _abrir_guia(pg)
    assert pg.is_visible("#guia-https")
    assert pg.get_attribute("#guia-https-link", "href") == "https://painel.exemplo.test/pais"
    _fim(pg)


def test_android_com_https_continua_com_o_instalar_do_chrome(servidor, navegador):
    pg = _celular(navegador, servidor, user_agent=ANDROID, service_workers="block")
    _abrir_guia(pg)
    v = _visiveis(pg)
    assert v["guia-android-https"] and not v["guia-android-http"] and not v["guia-ios-bloco"]
    _fim(pg)


@pytest.mark.parametrize("antes,avisos", [("", True), (SEM_HTTPS, False)], ids=["https", "sem_https"])
def test_iphone_ve_so_os_passos_do_iphone(servidor, navegador, antes, avisos):
    pg = _celular(navegador, servidor, antes=antes, user_agent=IPHONE, service_workers="block")
    _abrir_guia(pg)
    v = _visiveis(pg)
    assert v["guia-ios-bloco"] and not v["guia-android-bloco"]
    # sem https o iPhone também adiciona à Tela de Início, mas não libera avisos: a guia não promete
    assert v["guia-ios-passo-avisos"] == avisos and v["guia-ios-passo-icone"] == (not avisos)
    _fim(pg)


FALSA = "Object.defineProperty(window, 'Notification', { value: { permission: '%s', requestPermission: async () => '%s' } });"
AVISOS = "() => { atualizarStatusNotifWebUi(); const b = document.getElementById('btn-ativar-notif-web'); return [document.getElementById('notif-web-status').textContent, b.style.display !== 'none']; }"


@pytest.mark.parametrize("antes, agente, comeco, botao", [
    (SEM_HTTPS, IPHONE, "Neste endereço o iPhone", False),
    (FALSA % ("denied", "denied"), IPHONE, "⚠️ As notificações estão desligadas", False),
    (FALSA % ("default", "default"), IPHONE, "Compras na loja", True),
    (FALSA % ("granted", "granted"), ANDROID, "✅ Avisos ligados. Eles chegam enquanto", False),
    ("window.JarvisPaisBridge = {};", ANDROID, "Os avisos chegam como notificação do app", False),
    ("window.webkit = { messageHandlers: { jarvisPais: { postMessage() {} } } };", IPHONE, "Neste app os avisos", False),
], ids=["iphone-sem-https", "iphone-desligado", "iphone-pode-pedir", "android-ligado", "app-android", "app-iphone"])
def test_botao_de_avisos_so_aparece_quando_faz_alguma_coisa(servidor, navegador, antes, agente, comeco, botao):
    """No iPhone, tocar em "Receber avisos" não fazia nada: o aviso já estava negado e o botão continuava lá."""
    pg = _celular(navegador, servidor, antes=antes, user_agent=agente, service_workers="block")
    texto, com_botao = pg.evaluate(AVISOS)
    assert texto.startswith(comeco) and com_botao == botao, (texto, com_botao)
    _fim(pg)

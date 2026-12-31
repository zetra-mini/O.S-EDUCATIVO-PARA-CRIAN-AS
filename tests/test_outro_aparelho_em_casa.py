"""O app da criança só abre no aparelho dela, sem PIN. Em qualquer outro aparelho (Wi-Fi de casa ou internet) só abre o
Painel dos Pais, com o PIN, e os recados gravados nunca saem sem ele."""
import asyncio
import json
import re
import time
from pathlib import Path

import pytest
from microdot.test_client import TestClient

import run_server as rs
import seguranca_aes as sa

RAIZ = Path(__file__).resolve().parent.parent
PIN = "482913"
SENHA = "CasaDaVovo7"
MARCA_DA_TELA_DA_CRIANCA = "/static/mobile/hud_principal.js"
SO_COM_O_PIN = "Digite o PIN dos pais para abrir o Painel neste aparelho."

# Tudo o que outro aparelho alcança sem o PIN. Rota nova nasce fechada: para abrir uma, ela entra aqui de propósito.
ABERTAS = {
    "/pais", "/admin", "/pais/sw.js", "/pais/manifest.json", "/favicon.ico", "/privacidade", "/termos", "/api/nuvem/eco",
    "/familia", "/familia/", "/sw.js", "/manifest.json", "/manifest-kiosk.json", "/indicar",
    "/api/admin/login", "/api/sync/parear", "/api/admin/pin/verificar", "/api/parental/verify-pin", "/api/admin/pin/validar_local",
    "/api/sync/info", "/api/admin/pin/status",
}
ABERTAS_POR_COMECO = ("/privacidade/", "/api/familia/p/", "/familia/midia/", "/static/")  # cada uma confere a sua chave
PAGINAS_DA_CRIANCA = {"/", "/mobile", "/mobile/", "/engenharia"}


def rodar(coro):
    return asyncio.run(coro)


class Aparelho:
    """Um aparelho com o endereço dele na rede; guarda os cookies como um navegador."""

    def __init__(self, ip="192.168.0.40", cabecalhos=None):
        self.ip, self.cabecalhos, self.cliente = ip, cabecalhos or {}, TestClient(self)

    async def dispatch_request(self, pedido):
        pedido.client_addr = (self.ip, 50000)
        return await rs.app.dispatch_request(pedido)

    def ler(self, rota, cabecalhos=None):
        return rodar(self.cliente.get(rota, headers={**self.cabecalhos, **(cabecalhos or {})}))

    def mandar(self, rota, corpo, cabecalhos=None):
        cab = {"Content-Type": "application/json", **self.cabecalhos, **(cabecalhos or {})}
        return rodar(self.cliente.post(rota, body=json.dumps(corpo), headers=cab))

    def digitar(self, o_que, **mais):
        """O mesmo que a tela do PIN do Painel manda: o PIN nunca vai aberto pelo Wi-Fi."""
        return self.mandar("/api/admin/pin/verificar", {"envelope": _envelope(o_que), **mais})

    def so_abre_o_painel(self):
        """Nenhum endereço da tela da criança abre: todos levam ao Painel."""
        respostas = [self.ler(pagina) for pagina in sorted(PAGINAS_DA_CRIANCA)]
        return all(r.status_code == 302 and r.headers["Location"] == "/pais" for r in respostas)


def _envelope(senha):
    return sa.criptografar_envelope_rede_aes256({"acao": "parear", "ts": int(time.time())}, senha, rs._obter_sync_salt(),
                                                aad=rs.SYNC_AAD_PADRAO)


def _esquecer_erros():
    for lista in (rs._ADMIN_AUTH_ATTEMPTS, rs._ERROS_DE_FORA, rs._AVISOS_DE_FORA):
        lista.clear()


@pytest.fixture(autouse=True)
def casa(monkeypatch):
    """Família com o PIN criado e sem senha de outros aparelhos; nada é gravado no disco."""
    antes = dict(rs.brain.config)
    monkeypatch.setattr(rs.brain, "save_config", lambda: None)
    monkeypatch.setattr(rs.eventos_mgr, "registrar", lambda *a, **k: 1)
    monkeypatch.delenv("LUMI_LOCAL_SECRET", raising=False)
    rs.brain.config.update({"parental_pin": PIN, "sync_password": "", "require_network_password": True, "totp_ativo": False,
                            "idioma": "pt"})
    _esquecer_erros()
    yield
    rs.brain.config.clear()
    rs.brain.config.update(antes)
    _esquecer_erros()


# ---------------------------------------------------------------- a tela da criança só no aparelho dela

def test_no_aparelho_da_crianca_abre_direto_sem_pin(monkeypatch):
    for segredo in ("", "segredo-deste-celular"):
        monkeypatch.setenv("LUMI_LOCAL_SECRET", segredo)
        dela = Aparelho("127.0.0.1")
        for pagina in ("/", "/mobile", "/engenharia"):
            r = dela.ler(pagina)
            assert r.status_code == 200 and "Set-Cookie" not in r.headers, (segredo, pagina)
        assert MARCA_DA_TELA_DA_CRIANCA in dela.ler("/").text
        assert dela.ler("/api/state").status_code == 200


@pytest.mark.parametrize("ip,cabecalhos", [("192.168.0.40", {}), ("fe80::1%wlan0", {}), ("200.150.10.20", {}),
                                           ("127.0.0.1", {"CF-Connecting-IP": "200.1.2.3"})])
def test_em_outro_aparelho_a_tela_da_crianca_nunca_abre(ip, cabecalhos):
    """Cada aparelho da criança tem o seu Nobi instalado: o de um nunca abre em outro, nem com o PIN dos pais."""
    outro = Aparelho(ip, cabecalhos)
    assert outro.so_abre_o_painel()
    assert outro.digitar(PIN).status_code == 200 and list(outro.cliente.cookies) == ["admin_token"]
    assert outro.ler("/api/state").status_code == 200  # o PIN vale: é o Painel que lê isto
    assert outro.so_abre_o_painel()


def test_liberacao_antiga_nao_vale_mais():
    """A 6.21.19 deixava um cookie de um ano nos aparelhos em que o PIN tinha sido digitado na tela da criança."""
    passe = sa.criptografar_json_aes256({"p": rs._marca_do_pin_atual(), "exp": int(time.time()) + 86400}, aad="nobi-aparelho-de-casa")
    for cookie in (f"nobi_casa={passe}", f"admin_token={passe}"):
        liberado = Aparelho(cabecalhos={"Cookie": cookie})
        assert liberado.so_abre_o_painel(), cookie[:12]
        for rota in ("/api/state", "/api/admin/logs", "/static/uploads_recados/recado.webm"):
            assert liberado.ler(rota).status_code == 401, (cookie[:12], rota)


def test_app_android_da_crianca_so_usa_o_proprio_celular():
    """Com um endereço de outro aparelho guardado, o app da criança abria a tela de lá."""
    pasta = RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os"
    tela = (pasta / "MainActivity.java").read_text(encoding="utf-8")
    assert re.search(r"boolean rodaNesteCelular\(String url\) \{\s*return isModoKiosk\(\) \|\| usaServidorDesteCelular\(url\);", tela)
    abrir = tela[tela.index("AppLockMonitorService.garantirEstado(getApplicationContext());"):]
    assert re.search(r"if \(rodaNesteCelular\(targetUrl\)\) \{\s*conectarServidorEmbutido\(targetUrl\);", abrir[:600])
    # no menu dos pais, "Conectar via Wi-Fi Local" e "via HTTPS / Nuvem" só existem quando o app mostra o Painel
    menu = tela[tela.index("private void exibirMenuModo()"):tela.index("private void confirmarRemocaoDeviceOwner()")]
    opcoes = re.findall(r'^\s+"([^"]+)"', menu[menu.index("String[] opcoes"):], re.M)
    assert "Wi-Fi Local" in opcoes[1] and "HTTPS / Nuvem" in opcoes[2]
    assert "if (!isModoKiosk() || (i != 1 && i != 2)) mostradas.add(i);" in menu and "int which = mostradas.get(posicao);" in menu
    # e nada leva mais a liberação de um aparelho para o outro
    assert "nobi_casa" not in (pasta / "LumiSegredoLocal.java").read_text(encoding="utf-8")


# ---------------------------------------------------------------- a porta do Painel

def test_sem_o_pin_nenhuma_rota_responde_a_outro_aparelho():
    """Antes, uma visita no Wi-Fi via nome, idade e cidade, dava moedas e desmarcava as missões."""
    visita, vistas = Aparelho(), 0
    for metodos, padrao, _funcao, *_ in rs.app.url_map:
        rota = re.sub(r"<[^>]+>", "1", padrao.url_pattern)
        if rota in ABERTAS or rota.startswith(ABERTAS_POR_COMECO):
            continue
        for metodo in set(metodos) - {"HEAD", "OPTIONS"}:
            r = rodar(visita.cliente.request(metodo, rota))
            vistas += 1
            if rota in PAGINAS_DA_CRIANCA:
                assert r.status_code == 302 and r.headers["Location"] == "/pais", rota
            else:
                assert r.status_code == 401 and r.json["erro"] == SO_COM_O_PIN, (metodo, rota, r.status_code)
    assert vistas > 150  # olhou mesmo o sistema inteiro
    assert not visita.cliente.cookies


def test_o_que_precisa_abrir_antes_do_pin_continua_abrindo():
    visita = Aparelho()
    for rota in ("/pais", "/admin", "/familia", "/api/sync/info", "/api/admin/pin/status", "/static/i18n/en.json",
                 "/static/js/jarvis_aes256_gcm.js", "/sw.js", "/indicar"):
        assert visita.ler(rota).status_code == 200, rota
    # o parente chega na conferência da chave dele, e não na porta do Painel
    assert (visita.ler("/api/familia/p/eu").json or {}).get("erro") != SO_COM_O_PIN


def test_app_dos_pais_continua_recebendo_os_avisos():
    """O app dos pais manda o PIN em cada pedido: não passa pela tela do PIN."""
    app = Aparelho()
    assert app.ler("/api/admin/eventos?desde_id=0", {"X-Sync-Password": PIN}).status_code == 200
    assert app.ler("/api/admin/eventos?desde_id=0", {"X-Sync-Password": "000000"}).status_code == 401
    assert app.ler("/api/state", {"X-Admin-Pin": PIN}).status_code == 200


def test_pin_abre_o_painel_so_naquele_aparelho():
    dos_pais = Aparelho()
    cookie = dos_pais.digitar(PIN).headers["Set-Cookie"][0]
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/" in cookie
    for rota in ("/api/admin/logs", "/api/admin/eventos", "/api/state"):
        assert dos_pais.ler(rota).status_code == 200, rota
    # e o que o Painel baixa por link (sem mandar o PIN no pedido) continua vindo
    assert "aspen-config" in dos_pais.ler("/api/pais/ios-profile").headers["Content-Type"]
    assert "svg" in dos_pais.ler("/api/pais/qrcode.svg").headers["Content-Type"]
    assert Aparelho("192.168.0.41").ler("/api/state").status_code == 401


def test_pin_errado_nao_abre_e_tem_limite():
    visita = Aparelho()
    for n in range(rs._ADMIN_MAX_ATTEMPTS):
        r = visita.digitar(f"9{n:05d}")
        assert r.status_code == 401 and r.json["erro"] == "PIN incorreto!", n
    r = visita.digitar(PIN)
    assert r.status_code == 429 and "Muitas tentativas" in r.json["erro"]
    assert not visita.cliente.cookies and visita.ler("/api/state").status_code == 401


def test_trocar_o_pin_ou_a_senha_tira_quem_estava_dentro():
    for mudanca in ({"parental_pin": "771205"}, {"sync_password": SENHA}):
        rs.brain.config.update({"parental_pin": PIN, "sync_password": ""})
        dos_pais = Aparelho()
        dos_pais.digitar(PIN)
        assert dos_pais.ler("/api/state?leve=1").status_code == 200
        rs.brain.config.update(mudanca)
        assert dos_pais.ler("/api/state?leve=1").status_code == 401, mudanca


def test_codigo_do_autenticador_tambem_e_pedido(monkeypatch):
    rs.brain.config.update({"totp_ativo": True, "totp_segredo": "JBSWY3DPEHPK3PXP"})
    dos_pais = Aparelho()
    assert dos_pais.ler("/api/sync/info").json["totp_ativo"] is True
    r = dos_pais.digitar(PIN)
    assert r.status_code == 401 and r.json["precisa_2fa"] is True and not dos_pais.cliente.cookies
    monkeypatch.setattr(rs, "_verificar_2fa_na_entrada", lambda pedido, dados: None if dados.get("totp_code") == "123456" else r)
    assert dos_pais.digitar(PIN, totp_code="123456").status_code == 200 and dos_pais.ler("/api/state").status_code == 200


# ---------------------------------------------------------------- senha de outros aparelhos

def test_senha_de_outros_aparelhos_no_lugar_do_pin():
    rs.brain.config["sync_password"] = SENHA
    r = Aparelho().digitar(PIN)
    assert r.status_code == 401 and "Use a senha de outros aparelhos" in r.json["erro"]
    dos_pais = Aparelho("192.168.0.42")
    assert dos_pais.digitar(SENHA).status_code == 200 and dos_pais.ler("/api/state").status_code == 200


def test_com_a_opcao_desligada_o_pin_tambem_entra():
    """O Painel dizia "Desligado: o PIN dos pais também entra", mas em outro aparelho o PIN era recusado."""
    rs.brain.config.update({"sync_password": SENHA, "require_network_password": False})
    for n, certo in enumerate((PIN, SENHA)):
        aparelho = Aparelho(f"192.168.0.{60 + n}")
        r = aparelho.digitar(certo)
        assert r.status_code == 200 and list(aparelho.cliente.cookies) == ["admin_token"], certo
        r = aparelho.mandar("/api/sync/parear", {"envelope": _envelope(certo)})
        assert r.status_code == 200 and sa.descriptografar_envelope_rede_aes256(r.json["envelope"], certo, aad_esperado=rs.SYNC_AAD_PADRAO)
    r = Aparelho().digitar("000000")
    assert r.status_code == 401 and r.json["erro"] == "Senha ou PIN incorreto."
    # de fora de casa, o PIN de fábrica continua sem abrir nada
    rs.brain.config["parental_pin"] = "1234"
    r = Aparelho("200.150.10.20").digitar("1234")
    assert r.status_code == 401 and "Set-Cookie" not in r.headers


# ---------------------------------------------------------------- recados gravados e falas com o nome da criança

JEITOS_DE_ESCREVER = (
    "/static/uploads_recados/{0}", "/static/%75ploads_recados/{0}", "/static/./uploads_recados/{0}", "/static/%2e/uploads_recados/{0}",
    "/static/css/../uploads_recados/{0}", "/static/css%2f..%2fuploads_recados/{0}", "/static//uploads_recados/{0}",
    "/static/Uploads_Recados/{0}", "/static/sounds/cache_tts/{0}", "/static/sounds/%63ache_tts/{0}", "/static/sounds/./cache_tts/{0}",
)


@pytest.mark.parametrize("ip", ["192.168.0.40", "200.150.10.20"])
def test_arquivo_da_crianca_nao_sai_sem_o_pin_escrito_de_jeito_nenhum(ip):
    """De fora de casa, quem soubesse o nome do arquivo baixava um recado só escrevendo o endereço de outro jeito."""
    curioso = Aparelho(ip)
    for jeito in JEITOS_DE_ESCREVER:
        r = curioso.ler(jeito.format("recado_1_abcdef.webm"))
        assert r.status_code in (302, 401, 403), (jeito, r.status_code)  # 404 seria "passou da porta e o arquivo não existe"
    # o que não é da criança continua abrindo, também com espaço ou acento no nome
    assert curioso.ler("/static/icons/icon-192.png").status_code == 200
    assert curioso.ler("/static/%69cons/icon-192.png").status_code == 200
    assert curioso.ler("/static/nao%20existe.png").status_code == 404
    assert curioso.ler("/static/%00x").status_code in (302, 400, 401, 404)


def test_com_o_pin_o_recado_abre():
    dos_pais = Aparelho()
    dos_pais.digitar(PIN)
    assert dos_pais.ler("/static/uploads_recados/nao_existe.webm").status_code == 404  # passou da porta


# ---------------------------------------------------------------- a tela do PIN

def test_antes_do_pin_nada_conta_quem_e_a_crianca():
    rs.brain.config.update({"child_name": "Zuleide"})
    visita = Aparelho()
    for rota in ("/pais", "/api/sync/info", "/api/admin/pin/status", "/manifest.json", "/manifest-kiosk.json", "/indicar"):
        assert "Zuleide" not in visita.ler(rota).text, rota


def test_respostas_da_porta_ja_saem_no_idioma_da_casa():
    """Antes do PIN não dá para pedir tradução ao servidor: o texto precisa estar no dicionário da tela."""
    servidor = {"PIN incorreto!", SO_COM_O_PIN, rs.TEXTO_RELOGIO, "Muitas tentativas. Espere 15 minutos e tente de novo.",
                "Senha ou PIN incorreto.", "Senha incorreta! Use a senha de outros aparelhos que vocês criaram em Acesso."}
    for idioma in ("en", "es"):
        rs.brain.config["idioma"] = idioma
        assert Aparelho().ler("/api/sync/info").json["idioma"] == idioma
        dicionario = json.loads((RAIZ / "static" / "i18n" / f"{idioma}.json").read_text(encoding="utf-8"))["textos"]
        for texto in servidor:
            contador = iter(range(9))
            assert re.sub(r"\d+", lambda _: "{n%d}" % next(contador), texto) in dicionario, (idioma, texto)

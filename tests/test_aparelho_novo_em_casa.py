"""Outro aparelho no Wi-Fi de casa: a tela da criança só abre depois do PIN dos pais (uma vez por aparelho), o Painel
continua pedindo o PIN toda vez, no aparelho da criança nada muda e os recados gravados nunca saem sem o PIN."""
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

# Tudo o que um aparelho novo alcança sem o PIN. Rota nova nasce fechada: para abrir uma, ela entra aqui de propósito.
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
        """O mesmo que a tela do PIN manda: o PIN nunca vai aberto pelo Wi-Fi."""
        return self.mandar("/api/admin/pin/verificar", {"envelope": _envelope(o_que), "so_tela_da_crianca": True, **mais})

    def na_tela_da_crianca(self):
        return MARCA_DA_TELA_DA_CRIANCA in self.ler("/").text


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


# ---------------------------------------------------------------- a porta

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
                assert r.status_code == 200 and 'id="pin"' in r.text and MARCA_DA_TELA_DA_CRIANCA not in r.text, rota
            else:
                assert r.status_code == 401 and r.json["aparelho_novo"] is True, (metodo, rota, r.status_code)
    assert vistas > 150  # olhou mesmo o sistema inteiro
    assert not visita.cliente.cookies


def test_no_aparelho_da_crianca_nada_muda(monkeypatch):
    for segredo in ("", "segredo-deste-celular"):
        monkeypatch.setenv("LUMI_LOCAL_SECRET", segredo)
        dela = Aparelho("127.0.0.1")
        for pagina in ("/", "/mobile", "/engenharia"):
            r = dela.ler(pagina)
            assert r.status_code == 200 and 'id="pin"' not in r.text and "Set-Cookie" not in r.headers, (segredo, pagina)
        assert dela.ler("/api/state").status_code == 200


def test_o_que_precisa_abrir_antes_do_pin_continua_abrindo():
    visita = Aparelho()
    for rota in ("/pais", "/admin", "/familia", "/api/sync/info", "/api/admin/pin/status", "/static/i18n/en.json",
                 "/static/js/jarvis_aes256_gcm.js", "/sw.js", "/indicar"):
        assert visita.ler(rota).status_code == 200, rota
    # o parente chega na conferência da chave dele, e não na porta da casa
    assert "aparelho_novo" not in (visita.ler("/api/familia/p/eu").json or {})


def test_app_dos_pais_continua_recebendo_os_avisos():
    """O app dos pais manda o PIN em cada pedido: não passa pela tela do PIN."""
    app = Aparelho()
    assert app.ler("/api/admin/eventos?desde_id=0", {"X-Sync-Password": PIN}).status_code == 200
    assert app.ler("/api/admin/eventos?desde_id=0", {"X-Sync-Password": "000000"}).status_code == 401
    assert app.ler("/api/state", {"X-Admin-Pin": PIN}).status_code == 200


# ---------------------------------------------------------------- o PIN libera a tela, e só ela

def test_pin_certo_abre_a_tela_da_crianca_e_nao_o_painel():
    tablet = Aparelho()
    assert not tablet.na_tela_da_crianca()
    r = tablet.digitar(PIN)
    assert r.status_code == 200 and list(tablet.cliente.cookies) == [rs.COOKIE_APARELHO_DE_CASA]
    cookie = r.headers["Set-Cookie"][0]
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/" in cookie
    assert tablet.na_tela_da_crianca()
    assert tablet.ler("/api/state").status_code == 200 and tablet.ler("/engenharia").status_code == 200
    # o Painel continua com a porta dele: quem liberou a tela não virou pai nem mãe
    for rota in ("/api/admin/logs", "/api/admin/eventos", "/manutencao"):
        assert tablet.ler(rota).status_code in (401, 403), rota
    assert tablet.mandar("/api/admin/pin/definir", {"pin": "777777"}).status_code == 401
    # e outro aparelho continua de fora
    assert not Aparelho("192.168.0.41").na_tela_da_crianca()


def test_uma_liberacao_nunca_vale_pela_outra():
    tablet = Aparelho()
    tablet.digitar(PIN)
    passe = tablet.cliente.cookies[rs.COOKIE_APARELHO_DE_CASA]
    assert Aparelho().ler("/api/admin/logs", {"Cookie": "admin_token=" + passe}).status_code == 401
    sessao = rs._emitir_token_sessao_aes256(PIN)
    assert Aparelho().ler("/api/state", {"Cookie": f"{rs.COOKIE_APARELHO_DE_CASA}={sessao}"}).status_code == 401
    # de fora de casa o passe não abre nada
    assert Aparelho("200.150.10.20").ler("/api/state", {"Cookie": f"{rs.COOKIE_APARELHO_DE_CASA}={passe}"}).status_code == 401


def test_pin_errado_nao_abre_e_tem_limite():
    visita = Aparelho()
    for n in range(rs._ADMIN_MAX_ATTEMPTS):
        r = visita.digitar(f"9{n:05d}")
        assert r.status_code == 401 and r.json["erro"] == "PIN incorreto!", n
    r = visita.digitar(PIN)
    assert r.status_code == 429 and "Muitas tentativas" in r.json["erro"]
    assert not visita.cliente.cookies and not visita.na_tela_da_crianca()


def test_trocar_o_pin_ou_a_senha_tira_quem_estava_liberado():
    for mudanca in ({"parental_pin": "771205"}, {"sync_password": SENHA}):
        rs.brain.config.update({"parental_pin": PIN, "sync_password": ""})
        tablet = Aparelho()
        tablet.digitar(PIN)
        assert tablet.na_tela_da_crianca()
        rs.brain.config.update(mudanca)
        assert not tablet.na_tela_da_crianca(), mudanca
        assert tablet.ler("/api/state?leve=1").json["aparelho_novo"] is True, mudanca


def test_liberacao_dura_um_ano_e_conta_de_novo_ao_abrir():
    tablet = Aparelho()
    assert "Max-Age=31536000" in tablet.digitar(PIN).headers["Set-Cookie"][0]
    assert "Max-Age=31536000" in tablet.ler("/").headers["Set-Cookie"][0]
    assert "Set-Cookie" not in tablet.ler("/api/state").headers
    vencida = sa.criptografar_json_aes256({"p": rs._marca_do_pin_atual(), "exp": int(time.time()) - 1}, aad=rs._SELO_APARELHO_DE_CASA)
    for passe in (vencida, "", "enc:aes256gcm:v1:abc:def", "x" * 1500):
        r = Aparelho().ler("/api/state", {"Cookie": f"{rs.COOKIE_APARELHO_DE_CASA}={passe}"})
        assert r.status_code == 401, passe[:30]


def test_celular_que_ja_entrou_no_painel_tambem_abre_a_tela():
    """O celular dos pais já provou o PIN: a tela da criança abre e o aparelho fica liberado."""
    dos_pais = Aparelho()
    assert dos_pais.mandar("/api/admin/pin/verificar", {"envelope": _envelope(PIN)}).status_code == 200
    assert list(dos_pais.cliente.cookies) == ["admin_token"]
    assert dos_pais.na_tela_da_crianca()
    assert rs.COOKIE_APARELHO_DE_CASA in dos_pais.cliente.cookies
    # e o que o Painel baixa por link (sem mandar o PIN no pedido) continua vindo
    assert "aspen-config" in dos_pais.ler("/api/pais/ios-profile").headers["Content-Type"]
    assert "svg" in dos_pais.ler("/api/pais/qrcode.svg").headers["Content-Type"]


def test_codigo_do_autenticador_tambem_e_pedido(monkeypatch):
    rs.brain.config.update({"totp_ativo": True, "totp_segredo": "JBSWY3DPEHPK3PXP"})
    tablet = Aparelho()
    assert tablet.ler("/api/sync/info").json["totp_ativo"] is True
    r = tablet.digitar(PIN)
    assert r.status_code == 401 and r.json["precisa_2fa"] is True and not tablet.cliente.cookies
    monkeypatch.setattr(rs, "_verificar_2fa_na_entrada", lambda pedido, dados: None if dados.get("totp_code") == "123456" else r)
    assert tablet.digitar(PIN, totp_code="123456").status_code == 200 and tablet.na_tela_da_crianca()


# ---------------------------------------------------------------- senha de outros aparelhos

def test_senha_de_outros_aparelhos_no_lugar_do_pin():
    rs.brain.config["sync_password"] = SENHA
    r = Aparelho().digitar(PIN)
    assert r.status_code == 401 and "Use a senha de outros aparelhos" in r.json["erro"]
    tablet = Aparelho("192.168.0.42")
    assert tablet.digitar(SENHA).status_code == 200 and tablet.na_tela_da_crianca()


def test_com_a_opcao_desligada_o_pin_tambem_entra():
    """O Painel dizia "Desligado: o PIN dos pais também entra", mas em outro aparelho o PIN era recusado."""
    rs.brain.config.update({"sync_password": SENHA, "require_network_password": False})
    for n, certo in enumerate((PIN, SENHA)):
        aparelho = Aparelho(f"192.168.0.{60 + n}")
        r = aparelho.mandar("/api/admin/pin/verificar", {"envelope": _envelope(certo)})
        assert r.status_code == 200 and list(aparelho.cliente.cookies) == ["admin_token"], certo
        r = aparelho.mandar("/api/sync/parear", {"envelope": _envelope(certo)})
        assert r.status_code == 200 and sa.descriptografar_envelope_rede_aes256(r.json["envelope"], certo, aad_esperado=rs.SYNC_AAD_PADRAO)
    r = Aparelho().mandar("/api/admin/pin/verificar", {"envelope": _envelope("000000")})
    assert r.status_code == 401 and r.json["erro"] == "Senha ou PIN incorreto."
    # de fora de casa, o PIN de fábrica continua sem abrir nada
    rs.brain.config["parental_pin"] = "1234"
    r = Aparelho("200.150.10.20").mandar("/api/admin/pin/verificar", {"envelope": _envelope("1234")})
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
    tablet = Aparelho()
    tablet.digitar(PIN)
    assert tablet.ler("/static/uploads_recados/nao_existe.webm").status_code == 404  # passou da porta


# ---------------------------------------------------------------- a tela do PIN

def test_tela_do_pin_nao_conta_nada_da_crianca_nem_qual_e_o_pin_de_fabrica():
    rs.brain.config.update({"child_name": "Zuleide", "parental_pin": "1234"})
    visita = Aparelho()
    r = visita.ler("/")
    assert "no-store" in r.headers["Cache-Control"] and "Zuleide" not in r.text and "1234" not in r.text
    assert "Zuleide" not in visita.ler("/api/sync/info").text
    # o robô é o da abertura (um desenho só no sistema), parado
    assert '<svg class="robo"' in r.text and "<animate" not in r.text and "<!--ROBO-->" not in r.text


def test_tela_do_pin_ja_aparece_no_idioma_da_casa():
    fonte = (RAIZ / "templates" / "aparelho_novo.html").read_text(encoding="utf-8")
    textos = set(re.findall(r"<(?:h1|p|label|button)[^>]*>([^<]+)<", fonte))
    textos |= {t for chamada in re.findall(r"(?:pedir|avisar|esperar)\((.*)\)", fonte) for t in re.findall(r"'([^']{4,})'", chamada)}
    textos |= set(re.findall(r"textContent = sim \? '([^']+)' : '([^']+)'", fonte)[0])
    textos -= {"text", "numeric"}
    assert len(textos) >= 12
    servidor = {"PIN incorreto!", rs.TEXTO_RELOGIO, "Muitas tentativas. Espere 15 minutos e tente de novo.",
                "Senha incorreta! Use a senha de outros aparelhos que vocês criaram em Acesso."}
    for idioma in ("en", "es"):
        rs.brain.config["idioma"] = idioma
        assert Aparelho().ler("/api/sync/info").json["idioma"] == idioma
        dicionario = json.loads((RAIZ / "static" / "i18n" / f"{idioma}.json").read_text(encoding="utf-8"))["textos"]
        for texto in textos | servidor:
            contador = iter(range(9))
            assert re.sub(r"\d+", lambda _: "{n%d}" % next(contador), texto) in dicionario, (idioma, texto)


def test_partes_nativas_do_app_levam_a_mesma_liberacao():
    """Nobi rodando em outro aparelho: sem isto, o celular da criança deixava de contar o tempo de desenho."""
    java = (RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/LumiSegredoLocal.java").read_text(encoding="utf-8")
    assert f'COOKIE_LIBERADO = "{rs.COOKIE_APARELHO_DE_CASA}"' in java
    aplicar = java[java.index("public static void aplicar("):java.index("private static void levarLiberacaoDosPais(")]
    assert "levarLiberacaoDosPais(con);" in aplicar

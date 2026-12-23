"""Família de longe: parentes com chave + perfil mandam recados (texto, áudio, vídeo, foto) e ligam; só eles ligam.
De fábrica fica tudo desligado: só os pais ligam recados e chamadas no Painel."""
import asyncio
import json
import os
import sys
import tempfile
import time

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import run_server as rs  # noqa: E402
from familia_recados import FamiliaDeLonge, detectar_midia, formatar_chave, normalizar_chave  # noqa: E402
from microdot.test_client import TestClient  # noqa: E402

DE_FORA = {"CF-Connecting-IP": "203.0.113.50"}
OFERTA = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n"
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 64
ID_RELE = "2b9c5ee75e3a45f034f2a9d688661035"
SEGREDO_RELE = "k1ASucXudeOkXwNPKp1ohmEDVrMi8f8xduMkUIMT6pODNzoBlPHAZRZZjB3lOu9HkV_Ea-lo3L0aWIGz8EOCkPLSfX1DKDue"
RESPOSTA_CF = {"iceServers": [
    {"urls": ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"]},
    {"urls": ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp",
              "javascript:alert(1)"],
     "username": "g26b1074e1.usuario", "credential": "senha-curta", "extra": "fora"},
]}


def rodar(coro):
    return asyncio.run(coro)


class _CloudflareFalsa:
    """Faz o papel da Cloudflare nos testes: responde 201 só para a chave certa."""

    def __init__(self, status_ok=201):
        self.pedidos = []
        self.status_ok = status_ok

    def __call__(self, metodo, url, corpo=None, headers=None, timeout=20.0):
        self.pedidos.append((metodo, url, corpo, headers))
        if self.status_ok == 0:
            return 0, None
        if f"/keys/{ID_RELE}/" in url and (headers or {}).get("Authorization") == f"Bearer {SEGREDO_RELE}":
            return self.status_ok, RESPOSTA_CF
        return 401, {"success": False}


@pytest.fixture
def fam():
    pasta = tempfile.mkdtemp()
    f = FamiliaDeLonge(config_path=os.path.join(pasta, "familia.json"), midia_dir=os.path.join(pasta, "midia"),
                       http=_CloudflareFalsa())
    criados = []
    f._criados = criados
    yield f
    for p in f.listar_parentes():
        if p["id"] in criados:
            f.apagar_parente(p["id"])


@pytest.fixture
def fam_servidor(monkeypatch):
    """A família do servidor de verdade (rotas), com config e arquivos numa pasta temporária."""
    pasta = tempfile.mkdtemp()
    monkeypatch.setattr(rs.familia, "config_path", os.path.join(pasta, "familia.json"))
    monkeypatch.setattr(rs.familia, "midia_dir", os.path.join(pasta, "midia"))
    monkeypatch.setattr(rs.familia, "_http", _CloudflareFalsa())
    rs.familia._rele_cache.clear()
    return rs.familia


def _entrar(f, nome="Maria", parentesco="vovo_f", ip="1.2.3.4"):
    if not f.recados_ligados():
        f.definir_recados(True)
    if not f.chave_atual():
        f.gerar_chave()
    r = f.entrar(f.chave_atual(), nome, parentesco, ip=ip)
    assert r["ok"], r
    f._criados.append(r["perfil"]["id"])
    return r


def test_de_fabrica_tudo_desligado_ate_os_pais_ligarem(fam):
    assert fam.recados_ligados() is False and fam.chamadas_ligadas() is False
    chave = fam.gerar_chave()
    r = fam.entrar(chave, "Maria", "vovo_f")
    assert r["ok"] is False and r["desligado"] and "Painel" in r["erro"]
    assert fam.definir_chamadas(True)["ok"] is False  # chamadas só com os recados ligados
    assert fam.recados_para_crianca()["ligado"] is False
    p = _entrar(fam)["perfil"]  # os pais ligaram os recados
    assert fam.enviar_recado(p, "texto", texto="oi")["ok"]
    assert fam.ligar(p, "voz", OFERTA)["ok"] is False  # chamadas continuam desligadas
    assert fam.definir_chamadas(True)["ok"] and fam.chamadas_ligadas()
    chamada = fam.ligar(p, "voz", OFERTA)
    assert chamada["ok"]
    # os pais desligam os recados: a chamada cai, nada entra e a criança não vê mais os parentes
    fam.definir_recados(False)
    assert fam.estado_para_parente(p["id"], chamada["id"])["motivo"] == "pais_desligaram"
    assert fam.chamadas_ligadas() is False
    assert fam.enviar_recado(p, "texto", texto="oi")["ok"] is False
    assert fam.resposta_da_crianca(p["id"], WEBM, remetente="Kaleo")["ok"] is False
    tela = fam.recados_para_crianca()
    assert tela["ligado"] is False and all(not x["parente_id"] for x in tela["pessoas"])


def test_chave_formato_e_entrada(fam):
    fam.definir_recados(True)
    assert fam.entrar("QUALQUER", "Maria", "vovo_f")["ok"] is False  # sem chave ativa
    chave = fam.gerar_chave()
    assert len(chave) == 8 and normalizar_chave(formatar_chave(chave).lower()) == chave
    assert fam.entrar("ERRADA12", "Maria", "vovo_f", ip="9.9.9.9")["ok"] is False
    assert fam.entrar(chave, "M", "vovo_f")["ok"] is False          # nome curto
    assert fam.entrar(chave, "Maria", "rainha")["ok"] is False      # parentesco fora da lista
    r = _entrar(fam)
    assert r["perfil"]["nome_exibicao"] == "Vovó Maria" and r["perfil"]["emoji"] == "👵"
    assert fam.parente_pelo_token(r["token"])["id"] == r["perfil"]["id"]
    # chave nova: quem já entrou continua; a antiga não cria perfil
    fam.gerar_chave()
    assert fam.parente_pelo_token(r["token"]) is not None
    assert fam.entrar(chave, "Pedro", "tio")["ok"] is False


def test_chave_errada_tem_limite(fam):
    fam.definir_recados(True)
    fam.gerar_chave()
    for _ in range(8):
        fam.entrar("AAAAAAAA", "Maria", "vovo_f", ip="5.5.5.5")
    r = fam.entrar(fam.chave_atual(), "Maria", "vovo_f", ip="5.5.5.5")
    assert r["ok"] is False and "Muitas tentativas" in r["erro"]


def test_midia_confere_os_bytes():
    assert detectar_midia(JPEG) == ("foto", "jpg")
    assert detectar_midia(WEBM)[1] == "webm"
    assert detectar_midia(b"<script>alert(1)</script>" + b"\x00" * 40) is None
    assert detectar_midia(b"\x00\x00\x00\x18ftypM4A " + b"\x00" * 40) == ("audio", "m4a")


def test_recados_chegam_direto_e_crianca_responde(fam):
    r = _entrar(fam)
    p = r["perfil"]
    assert fam.enviar_recado(p, "texto", texto="Oi meu amor")["ok"]
    assert fam.enviar_recado(p, "foto", dados=JPEG)["ok"]
    assert fam.enviar_recado(p, "audio", dados=WEBM)["ok"]
    assert fam.enviar_recado(p, "foto", dados=b"nao sou foto" * 10)["ok"] is False
    assert fam.enviar_recado(p, "video", dados=b"\x1a\x45\xdf\xa3" + b"\x00" * (29 * 1024 * 1024))["ok"] is False
    tela = fam.recados_para_crianca()
    pessoa = next(x for x in tela["pessoas"] if x["parente_id"] == p["id"])
    assert pessoa["novos"] == 3 and pessoa["nome"] == "Vovó Maria"
    assert [x["tipo"] for x in pessoa["recados"]] == ["texto", "foto", "audio"]
    assert pessoa["recados"][0]["texto"] == "Oi meu amor"
    # resposta da criança (áudio) aparece na conversa do parente e não vira "recado novo" para a criança
    assert fam.resposta_da_crianca(p["id"], WEBM, remetente="Kaleo")["ok"]
    conversa = fam.conversa(p["id"])
    assert conversa[-1]["direcao"] == "da_crianca"
    assert next(x for x in fam.recados_para_crianca()["pessoas"] if x["parente_id"] == p["id"])["novos"] == 3
    # o arquivo da foto só abre para quem mandou
    nome = pessoa["recados"][1]["midia"].rsplit("/", 1)[1]
    assert fam.parente_pode_ver(p["id"], nome)
    outro = _entrar(fam, "Pedro", "tio")["perfil"]
    assert not fam.parente_pode_ver(outro["id"], nome)


def test_bloqueado_some_e_nao_entra_mais(fam):
    r = _entrar(fam)
    fam.enviar_recado(r["perfil"], "texto", texto="oi")
    fam.bloquear(r["perfil"]["id"], True)
    assert fam.parente_pelo_token(r["token"]) is None
    assert all(x["parente_id"] != r["perfil"]["id"] for x in fam.recados_para_crianca()["pessoas"])


def test_so_o_parente_liga_e_a_crianca_atende(fam):
    tocou = []
    fam.ao_tocar = lambda c: tocou.append(c["nome"])
    p = _entrar(fam)["perfil"]
    fam.definir_chamadas(True)
    r = fam.ligar(p, "video", OFERTA)
    assert r["ok"] and tocou == ["Vovó Maria"]
    estado = fam.estado_para_crianca()["chamada"]
    assert estado["estado"] == "tocando" and estado["oferta"] == OFERTA
    outro = _entrar(fam, "Pedro", "tio")["perfil"]
    assert fam.ligar(outro, "voz", OFERTA)["ok"] is False  # ocupado
    # câmera não liberada pelos pais: a criança atende só com a voz e o parente fica sabendo
    assert fam.atender(r["id"], "v=0\r\nresposta", sem_camera=True)["ok"]
    visto = fam.estado_para_parente(p["id"], r["id"])
    assert visto["resposta"].startswith("v=0") and visto["crianca_sem_camera"] and not visto["crianca_sem_microfone"]
    assert fam.estado_para_parente(outro["id"], r["id"])["ok"] is False  # outro parente não vê a chamada
    fam.desligar(r["id"], "crianca")
    assert fam.estado_para_parente(p["id"], r["id"])["motivo"] == "desligou_crianca"


def test_aparelho_da_crianca_conta_o_que_os_pais_liberaram(fam):
    assert fam.resumo_pais()["aparelho"] is None
    fam.informar_aparelho(camera=False, microfone=True)
    ap = fam.resumo_pais()["aparelho"]
    assert ap["camera"] is False and ap["microfone"] is True and ap["em"]


def test_chamada_sem_resposta_e_chamadas_desligadas(fam, monkeypatch):
    p = _entrar(fam)["perfil"]
    fam.definir_chamadas(True)
    r = fam.ligar(p, "voz", OFERTA)
    agora = time.time()
    monkeypatch.setattr("familia_recados.time.time", lambda: agora + 60)
    assert fam.estado_para_parente(p["id"], r["id"])["motivo"] == "sem_resposta"
    monkeypatch.undo()
    fam.definir_chamadas(False)
    assert fam.ligar(p, "voz", OFERTA)["ok"] is False


def test_rotas_dos_parentes_de_fora_de_casa():
    """De fora: a página e as rotas do parente abrem (com o acesso dele); nada da criança abre."""
    for caminho, metodo in (("/familia", "GET"), ("/api/familia/p/eu", "GET"), ("/api/familia/p/entrar", "POST"),
                            ("/api/familia/p/ice", "GET"), ("/familia/midia/abc.jpg", "GET")):
        req = _Req(caminho, metodo)
        assert rs._de_fora_de_casa_so_com_pin(req) is None, caminho
        assert rs._proteger_acesso_pelo_tunel(req) is None, caminho
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(rs, "esta_autenticado_admin", lambda req: False)
        for caminho in ("/api/familia/crianca", "/api/familia/chamada", "/api/familia/ice", "/api/familia/aparelho",
                        "/api/admin/familia", "/api/admin/familia/rele"):
            r = rs._de_fora_de_casa_so_com_pin(_Req(caminho, "GET"))
            assert r is not None and r.status_code == 401, caminho


def test_parente_entra_pelo_link_e_manda_recado(fam_servidor):
    c = TestClient(rs.app)
    h = dict(DE_FORA, **{"X-Lumi-Familia": "1"})
    # de fábrica: nada abre, e o nome da criança não aparece para quem não entrou
    eu = rodar(c.get("/api/familia/p/eu", headers=DE_FORA)).json
    assert eu["liberado"] is False and "crianca" not in eu
    rs.familia.gerar_chave()
    r = rodar(c.post("/api/familia/p/entrar", headers=h,
                     body={"chave": rs.familia.chave_atual(), "nome": "Ana", "parentesco": "tia"}))
    assert r.status_code == 400 and r.json["desligado"]
    # os pais ligam no Painel (no próprio aparelho): já sai uma chave pronta para o convite
    painel = rodar(TestClient(rs.app).post("/api/admin/familia/recados", body={"ligados": True})).json
    assert painel["recados_ligados"] and painel["chave"] and painel["neste_aparelho"] is True
    assert painel["chamadas_ligadas"] is False
    r = rodar(c.post("/api/familia/p/entrar", headers=h,
                     body={"chave": rs.familia.chave_atual(), "nome": "Ana", "parentesco": "tia"}))
    assert r.status_code == 200 and "HttpOnly" in str(r.headers.get("Set-Cookie"))
    token = str(r.headers["Set-Cookie"][0]).split(";")[0].split("=", 1)[1]
    pid = r.json["perfil"]["id"]
    try:
        cookie = dict(h, Cookie=f"lumi_parente={token}")
        assert rodar(c.post("/api/familia/p/recado?tipo=texto", headers=cookie, body={"texto": "Oi!"})).json["ok"]
        # sem o cabeçalho da página (outro site tentando mandar em nome dela): recusado
        sem = {k: v for k, v in cookie.items() if k not in ("X-Lumi-Familia", "Content-Length", "Content-Type")}
        assert rodar(c.post("/api/familia/p/recado?tipo=texto", headers=sem, body={"texto": "x"})).status_code == 403
        # sem o acesso: recusado
        estranho = TestClient(rs.app)
        assert rodar(estranho.post("/api/familia/p/recado?tipo=texto", headers=dict(DE_FORA, **{"X-Lumi-Familia": "1"}),
                                   body={"texto": "x"})).status_code == 401
        conversa = rodar(c.get("/api/familia/p/conversa", headers=cookie)).json["recados"]
        assert conversa[-1]["texto"] == "Oi!"
        # chamadas: só depois que os pais ligam
        assert rodar(c.get("/api/familia/p/ice", headers=cookie)).status_code == 403
        assert rodar(TestClient(rs.app).post("/api/admin/familia/chamadas", body={"ligadas": True})).json["chamadas_ligadas"]
        ice = rodar(c.get("/api/familia/p/ice", headers=cookie)).json
        assert ice["ok"] and ice["rele"] is False and ice["iceServers"][0]["urls"][0].startswith("stun:")
        # os pais desligam os recados: o parente não manda nem vê mais nada
        rodar(TestClient(rs.app).post("/api/admin/familia/recados", body={"ligados": False}))
        bloqueado = rodar(c.get("/api/familia/p/conversa", headers=cookie))
        assert bloqueado.status_code == 403 and bloqueado.json["desligado"]
        assert rodar(c.get("/api/familia/p/eu", headers=cookie)).json["liberado"] is False
    finally:
        rs.familia.apagar_parente(pid)


def test_recado_de_parente_so_aparece_com_a_familia_ligada(fam):
    p = _entrar(fam)["perfil"]
    mid = fam.enviar_recado(p, "texto", texto="Saudade!")["id"]
    try:
        assert rs.messages_mgr.verificar_novas_para_crianca(incluir_parentes=True)["id"] == mid
        so_pais = rs.messages_mgr.verificar_novas_para_crianca(incluir_parentes=False)
        assert so_pais is None or so_pais["id"] != mid
    finally:
        fam.apagar_recado(mid)


def test_rele_le_a_chave_colada_de_varios_jeitos():
    ext = FamiliaDeLonge.extrair_chave_rele
    assert ext(f"ID: {ID_RELE}\nSegredo: {SEGREDO_RELE}") == ([ID_RELE], SEGREDO_RELE)
    curl = (f"curl https://rtc.live.cloudflare.com/v1/turn/keys/{ID_RELE}/credentials/generate-ice-servers "
            f"--header \"Authorization: Bearer {SEGREDO_RELE}\" --data '{{\"ttl\": 86400}}'")
    assert ext(curl) == ([ID_RELE], SEGREDO_RELE)
    assert ext(json.dumps({"uid": ID_RELE, "secret": SEGREDO_RELE})) == ([ID_RELE], SEGREDO_RELE)
    antigo = "ab" * 32
    assert ext(f"{ID_RELE} {antigo}") == ([ID_RELE], antigo)
    assert ext("nada aqui") == ([], "")


def test_rele_so_salva_a_chave_que_a_cloudflare_aceitou(fam):
    assert fam.configurar_rele(f"{ID_RELE}")["ok"] is False                       # faltou o segredo
    assert fam.configurar_rele(f"{'c' * 32} {SEGREDO_RELE}")["ok"] is False      # ID de outra chave
    assert fam.rele_status()["ligado"] is False
    # colou também o ID da conta (32 letras): o Lumi testa e guarda o ID que funcionou
    assert fam.configurar_rele(f"conta {'d' * 32}\nchave {ID_RELE}\n{SEGREDO_RELE}")["ok"]
    st = fam.rele_status()
    assert st["ligado"] and st["fim_id"] == ID_RELE[-4:] and st["testado_em"]
    guardado = open(fam.config_path, encoding="utf-8").read()
    assert SEGREDO_RELE not in guardado and SEGREDO_RELE not in json.dumps(fam.resumo_pais())
    assert fam.testar_rele()["ok"]
    fam.remover_rele()
    assert fam.rele_status()["ligado"] is False


def test_rele_da_senha_curta_para_a_chamada_e_guarda_por_um_tempo(fam):
    sem = fam.ice_servers("crianca")
    assert sem["rele"] is False and sem["iceServers"][0]["urls"][0].startswith("stun:")
    assert fam.configurar_rele(f"{ID_RELE} {SEGREDO_RELE}")["ok"]
    cf = fam._http
    antes = len(cf.pedidos)
    r = fam.ice_servers("crianca")
    assert r["rele"] is True
    relay = next(s for s in r["iceServers"] if "username" in s)
    assert relay["credential"] == "senha-curta" and "extra" not in relay
    assert all(not u.startswith("javascript") for u in relay["urls"])
    assert cf.pedidos[-1][2] == {"ttl": 4 * 3600}
    fam.ice_servers("crianca")
    assert len(cf.pedidos) == antes + 1  # reaproveitou
    fam.ice_servers("p7")
    assert len(cf.pedidos) == antes + 2  # cada parente tem a senha dele
    # Cloudflare fora do ar: liga sem o relé e não fica tentando a cada chamada
    fam._http = _CloudflareFalsa(status_ok=0)
    fam._rele_cache.clear()
    assert fam.ice_servers("crianca")["rele"] is False
    assert fam.ice_servers("p7")["rele"] is False and len(fam._http.pedidos) == 1
    assert "internet" in fam.rele_status()["erro"]


def test_tela_da_crianca_carrega_a_familia_e_camadas():
    hud = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "templates", "hud_jarvis.html"),
               encoding="utf-8").read()
    assert "/static/mobile/kid_familia.js" in hud and "/static/mobile/kid_familia.css" in hud
    camadas = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static", "mobile", "camadas.css"),
                   encoding="utf-8").read()
    assert "#lumi-chamada { z-index:" in camadas and "#kid-familia { z-index:" in camadas
    js = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static", "mobile", "kid_familia.js"),
              encoding="utf-8").read()
    assert "innerHTML = r." not in js and "/api/familia/p/ligar" not in js  # a criança nunca liga


class _Req:
    def __init__(self, caminho, metodo):
        self.client_addr = ("127.0.0.1", 50000)
        self.method = metodo
        self.path = caminho
        self.headers = dict(DE_FORA)
        self.cookies = {}

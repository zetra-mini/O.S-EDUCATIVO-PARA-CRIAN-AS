"""Família de longe: parentes com chave + perfil mandam recados (texto, áudio, vídeo, foto) e ligam; só eles ligam."""
import asyncio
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


def rodar(coro):
    return asyncio.run(coro)


@pytest.fixture
def fam():
    pasta = tempfile.mkdtemp()
    f = FamiliaDeLonge(config_path=os.path.join(pasta, "familia.json"), midia_dir=os.path.join(pasta, "midia"))
    criados = []
    f._criados = criados
    yield f
    for p in f.listar_parentes():
        if p["id"] in criados:
            f.apagar_parente(p["id"])


def _entrar(f, nome="Maria", parentesco="vovo_f", ip="1.2.3.4"):
    if not f.chave_atual():
        f.gerar_chave()
    r = f.entrar(f.chave_atual(), nome, parentesco, ip=ip)
    assert r["ok"], r
    f._criados.append(r["perfil"]["id"])
    return r


def test_chave_formato_e_entrada(fam):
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
    r = fam.ligar(p, "video", OFERTA)
    assert r["ok"] and tocou == ["Vovó Maria"]
    estado = fam.estado_para_crianca()["chamada"]
    assert estado["estado"] == "tocando" and estado["oferta"] == OFERTA
    outro = _entrar(fam, "Pedro", "tio")["perfil"]
    assert fam.ligar(outro, "voz", OFERTA)["ok"] is False  # ocupado
    assert fam.atender(r["id"], "v=0\r\nresposta")["ok"]
    assert fam.estado_para_parente(p["id"], r["id"])["resposta"].startswith("v=0")
    assert fam.estado_para_parente(outro["id"], r["id"])["ok"] is False  # outro parente não vê a chamada
    fam.desligar(r["id"], "crianca")
    assert fam.estado_para_parente(p["id"], r["id"])["motivo"] == "desligou_crianca"


def test_chamada_sem_resposta_e_chamadas_desligadas(fam, monkeypatch):
    p = _entrar(fam)["perfil"]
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
                            ("/familia/midia/abc.jpg", "GET")):
        req = _Req(caminho, metodo)
        assert rs._de_fora_de_casa_so_com_pin(req) is None, caminho
        assert rs._proteger_acesso_pelo_tunel(req) is None, caminho
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(rs, "esta_autenticado_admin", lambda req: False)
        for caminho in ("/api/familia/crianca", "/api/familia/chamada", "/api/admin/familia"):
            r = rs._de_fora_de_casa_so_com_pin(_Req(caminho, "GET"))
            assert r is not None and r.status_code == 401, caminho


def test_parente_entra_pelo_link_e_manda_recado():
    rs.familia.gerar_chave()
    c = TestClient(rs.app)
    h = dict(DE_FORA, **{"X-Lumi-Familia": "1"})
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
    finally:
        rs.familia.apagar_parente(pid)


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

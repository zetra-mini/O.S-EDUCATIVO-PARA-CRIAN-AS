"""Porta aberta no roteador (acesso direto pelo IP público) vale como 'fora de casa': mudar algo exige o PIN."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import run_server as rs  # noqa: E402


class _Req:
    def __init__(self, ip, metodo="POST", caminho="/api/media/bonus", headers=None):
        self.client_addr = (ip, 50000)
        self.method = metodo
        self.path = caminho
        self.headers = headers or {}
        self.cookies = {}


def test_ip_publico_e_de_fora_de_casa_rede_de_casa_nao():
    assert rs._vem_direto_da_internet(_Req("200.150.10.20"))
    assert rs._vem_direto_da_internet(_Req("2804:14c:1:2::5"))
    for ip in ("127.0.0.1", "::1", "192.168.0.15", "10.0.0.8", "172.16.3.4", "fe80::1%wlan0", "testclient", ""):
        assert not rs._vem_direto_da_internet(_Req(ip)), ip


def test_mudanca_pela_porta_aberta_sem_pin_e_bloqueada(monkeypatch):
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: False)
    r = rs._proteger_acesso_pelo_tunel(_Req("200.150.10.20"))
    assert r is not None and r.status_code == 401
    # na rede de casa continua como antes
    assert rs._proteger_acesso_pelo_tunel(_Req("192.168.0.15")) is None
    # ler (GET) e as rotas de entrada dos pais (digitar o PIN) continuam abertas
    assert rs._proteger_acesso_pelo_tunel(_Req("200.150.10.20", metodo="GET")) is None
    assert rs._proteger_acesso_pelo_tunel(_Req("200.150.10.20", caminho="/api/admin/pin/verificar")) is None


def test_ip_publico_nunca_e_o_proprio_aparelho():
    assert not rs._requisicao_local_confiavel(_Req("200.150.10.20"))


def test_de_fora_de_casa_abre_o_painel_dos_pais_e_nao_a_tela_da_crianca():
    for req in (_Req("200.150.10.20", metodo="GET", caminho="/"),
                _Req("127.0.0.1", metodo="GET", caminho="/", headers={"CF-Connecting-IP": "200.1.2.3"})):
        for rota in (rs.index, rs.mobile_home):
            r = rota(req)
            assert r.status_code == 302 and r.headers["Location"] == "/pais"
    # no próprio aparelho e no Wi-Fi de casa continua a tela da criança
    for ip in ("127.0.0.1", "192.168.0.15"):
        r = rs.index(_Req(ip, metodo="GET", caminho="/"))
        assert r.status_code == 200 and "html" in str(r.headers.get("Content-Type"))

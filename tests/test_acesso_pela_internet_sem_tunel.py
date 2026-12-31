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


def test_so_o_aparelho_da_crianca_abre_a_tela_dela_os_outros_abrem_o_painel():
    for req in (_Req("200.150.10.20", metodo="GET", caminho="/"),
                _Req("127.0.0.1", metodo="GET", caminho="/", headers={"CF-Connecting-IP": "200.1.2.3"}),
                _Req("192.168.0.15", metodo="GET", caminho="/")):
        for rota in (rs.index, rs.mobile_home, rs.quarto_engenharia):
            r = rota(req)
            assert r.status_code == 302 and r.headers["Location"] == "/pais"
    # no próprio aparelho continua a tela da criança
    r = rs.index(_Req("127.0.0.1", metodo="GET", caminho="/"))
    assert r.status_code == 200 and "html" in str(r.headers.get("Content-Type"))


def test_de_fora_sem_pin_nao_ve_nem_le_nada_da_crianca(monkeypatch):
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: False)
    tunel = {"CF-Connecting-IP": "200.1.2.3"}
    for caminho in ("/api/state", "/api/estatisticas/fala", "/api/sync/info", "/api/mensagens/historico"):
        r = rs._de_fora_de_casa_so_com_pin(_Req("127.0.0.1", metodo="GET", caminho=caminho, headers=tunel))
        assert r is not None and r.status_code == 401, caminho
    for caminho in ("/engenharia", "/static/uploads_recados/recado.webm", "/static/sounds/cache_tts/oi.mp3"):
        r = rs._de_fora_de_casa_so_com_pin(_Req("200.150.10.20", metodo="GET", caminho=caminho))
        assert r is not None and r.status_code == 302 and r.headers["Location"] == "/pais", caminho
    # só o necessário para a tela do PIN aparecer e funcionar
    for caminho, metodo in (("/pais", "GET"), ("/static/css/mobile_kids_4anos.css", "GET"),
                            ("/api/admin/pin/verificar", "POST"), ("/pais/sw.js", "GET")):
        assert rs._de_fora_de_casa_so_com_pin(_Req("200.150.10.20", metodo=metodo, caminho=caminho)) is None, caminho


def test_de_fora_com_pin_e_em_casa_continua_tudo(monkeypatch):
    assert rs._de_fora_de_casa_so_com_pin(_Req("192.168.0.15", metodo="GET", caminho="/api/state")) is None
    assert rs._de_fora_de_casa_so_com_pin(_Req("127.0.0.1", metodo="GET", caminho="/api/state")) is None
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: True)
    assert rs._de_fora_de_casa_so_com_pin(_Req("200.150.10.20", metodo="GET", caminho="/api/state")) is None

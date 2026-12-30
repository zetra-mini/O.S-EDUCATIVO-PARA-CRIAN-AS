"""Quem entra como pais: PIN de fábrica não abre de fora, adivinhar tem limite, trocar o PIN não derruba quem
trocou, os avisos abrem com a senha usada, o resumo do WhatsApp conta o que aconteceu e o computador não finge."""
import asyncio
import datetime
import json

import pytest
from microdot.test_client import TestClient

import config_hardware
import planos_assinatura as pa
import run_server as rs
import seguranca_aes as sa

DE_FORA = {"CF-Connecting-IP": "203.0.113.200"}


def rodar(coro):
    return asyncio.run(coro)


@pytest.fixture
def casa(monkeypatch):
    """Configuração limpa (PIN de fábrica, sem senha de outros aparelhos), sem gravar nada no disco."""
    antes = dict(rs.brain.config)
    monkeypatch.setattr(rs.brain, "save_config", lambda: None)
    rs.brain.config.update({"parental_pin": "1234", "sync_password": "", "require_network_password": True})
    avisos = []
    monkeypatch.setattr(rs.eventos_mgr, "registrar", lambda *a, **k: avisos.append((a, k)) or 1)
    for lista in (rs._ADMIN_AUTH_ATTEMPTS, rs._ERROS_DE_FORA, rs._AVISOS_DE_FORA):
        lista.clear()
    yield avisos
    rs.brain.config.clear()
    rs.brain.config.update(antes)
    for lista in (rs._ADMIN_AUTH_ATTEMPTS, rs._ERROS_DE_FORA, rs._AVISOS_DE_FORA):
        lista.clear()


def _post(rota, corpo, cabecalhos=None):
    cabecalhos = {"Content-Type": "application/json", **(cabecalhos or {})}
    return rodar(TestClient(rs.app).post(rota, body=json.dumps(corpo), headers=cabecalhos))


def _ler(rota, cabecalhos=None):
    return rodar(TestClient(rs.app).get(rota, headers=cabecalhos or {}))


def _cookie(resposta):
    bruto = resposta.headers.get("Set-Cookie", [])
    bruto = bruto[0] if isinstance(bruto, list) and bruto else str(bruto)
    assert "HttpOnly" in bruto and "SameSite=Lax" in bruto
    return bruto.split(";", 1)[0]


def test_convite_so_abre_em_casa(casa):
    """/indicar aberto pela internet mostrava a qualquer pessoa que ali mora uma família com o Nobi."""
    assert _ler("/indicar").status_code == 200
    de_fora = _ler("/indicar", DE_FORA)
    assert de_fora.status_code == 302 and de_fora.headers["Location"] == "/pais"


def test_pin_de_fabrica_nao_abre_de_fora(casa):
    for tentativa in ("1234", "56"):
        for rota in ("/api/parental/verify-pin", "/api/admin/login"):
            r = _post(rota, {"pin": tentativa}, DE_FORA)
            assert r.status_code == 403, (rota, tentativa)
            assert r.json["criar_pin"] is True and "criem o PIN" in r.json["erro"]
    # nem pelo cabeçalho, nem por uma sessão guardada de antes
    assert _ler("/api/admin/logs", {**DE_FORA, "X-Admin-Pin": "1234"}).status_code == 401
    cookie = "admin_token=" + rs._emitir_token_sessao_aes256("1234")
    r = _ler("/api/admin/logs", {**DE_FORA, "Cookie": cookie})
    assert r.status_code == 401 and r.json["de_fora"] is True
    # no próprio aparelho e no Wi-Fi de casa o PIN de fábrica continua valendo
    assert _post("/api/parental/verify-pin", {"pin": "1234"}).status_code == 200
    assert _ler("/api/admin/logs", {"X-Admin-Pin": "1234"}).status_code == 200


def test_com_pin_criado_de_fora_entra(casa):
    rs.brain.config["parental_pin"] = "4829"
    assert _post("/api/parental/verify-pin", {"pin": "1234"}, DE_FORA).status_code == 401
    r = _post("/api/parental/verify-pin", {"pin": "4829"}, DE_FORA)
    assert r.status_code == 200
    assert _ler("/api/admin/logs", {**DE_FORA, "Cookie": _cookie(r)}).status_code == 200


def test_quem_muda_de_endereco_tambem_tem_limite(casa):
    rs.brain.config["parental_pin"] = "4829"
    sessao = _cookie(_post("/api/parental/verify-pin", {"pin": "4829"}, DE_FORA))
    for n in range(rs._FORA_MAX_HORA):
        r = _post("/api/parental/verify-pin", {"pin": f"{n:04d}"}, {"X-Forwarded-For": f"203.0.113.{n}"})
        assert r.status_code == 401, n
    r = _post("/api/parental/verify-pin", {"pin": "4829"}, {"X-Forwarded-For": "203.0.113.99"})
    assert r.status_code == 429 and "Wi-Fi de casa" in r.json["erro"]
    # os pais são avisados; em casa e em quem já entrou continua funcionando
    assert [a[0][1] for a in casa] == ["🔐 Alguém errou o PIN de fora de casa", "🔐 Entrada de fora fechada por um tempo"]
    assert _ler("/api/admin/logs", {**DE_FORA, "Cookie": sessao}).status_code == 200
    assert _post("/api/parental/verify-pin", {"pin": "4829"}).status_code == 200


def test_app_com_pin_antigo_nao_tranca_os_pais(casa):
    rs.brain.config["parental_pin"] = "4829"
    for _ in range(rs._ADMIN_MAX_ATTEMPTS * 3):
        assert _ler("/api/admin/logs", {**DE_FORA, "X-Admin-Pin": "1111"}).status_code == 401
    assert _post("/api/parental/verify-pin", {"pin": "4829"}, DE_FORA).status_code == 200


def test_entrada_por_outro_aparelho_respeita_a_senha_criada(casa):
    rs.brain.config.update({"parental_pin": "4829", "sync_password": "CasaDaVovo7"})
    rede = {"X-Forwarded-For": "192.168.0.40"}
    assert _post("/api/admin/login", {"pin": "4829"}, rede).status_code == 401
    assert _post("/api/admin/login", {"pin": "CasaDaVovo7"}, rede).status_code == 200


def test_trocar_o_pin_mantem_quem_trocou(casa):
    rs.brain.config["parental_pin"] = "4829"
    antiga = _cookie(_post("/api/parental/verify-pin", {"pin": "4829"}, DE_FORA))
    r = _post("/api/admin/pin/definir", {"pin": "771205"}, {**DE_FORA, "Cookie": antiga})
    assert r.status_code == 200 and r.json["tem_senha_rede_exclusiva"] is False
    assert _ler("/api/admin/logs", {**DE_FORA, "Cookie": _cookie(r)}).status_code == 200
    assert _ler("/api/admin/logs", {**DE_FORA, "Cookie": antiga}).status_code == 401
    for ruim in ("1234", "12", "123456789", "abcd"):
        assert _post("/api/admin/pin/definir", {"pin": ruim}).status_code == 400, ruim


def test_avisos_abrem_com_a_senha_que_o_aparelho_mandou(casa):
    rs.brain.config.update({"parental_pin": "4829", "sync_password": "CasaDaVovo7", "require_network_password": False})
    r = _ler("/api/admin/eventos?desde_id=0&cripto=1", {"X-Forwarded-For": "192.168.0.41", "X-Sync-Password": "4829"})
    assert r.status_code == 200
    assert sa.descriptografar_envelope_rede_aes256(r.json["envelope"], "4829")["ok"] is True


def test_resumo_do_whatsapp_usa_o_que_foi_guardado(casa):
    res = pa.montar_resumo_whatsapp(
        nome_crianca="Bia", estrelas=30, livros_lidos=2, minutos_desenho_restantes=10, periodo="diario",
        missoes=[{"titulo": "Escovar os dentes", "cumprida": 1},
                 {"titulo": "Guardar os brinquedos", "cumprida": 0, "aguardando_aprovacao": 1},
                 {"titulo": "Regar a planta", "cumprida": 0}],
        missoes_feitas=1, moedas_ganhas=7, minutos_assistidos=75, ia_no_aparelho=False,
    )
    texto = res["texto"]
    assert "Missões feitas: *1* de 3" in texto and "1 h 15 min" in texto and "Moedas ganhas: *7*" in texto
    assert "Esperando o seu sim: Guardar os brinquedos" in texto and "Ainda faltam: Regar a planta" in texto
    assert "IA 100% local" not in texto and "Estrelas" not in texto
    assert res["missoes_concluidas"] == 1 and res["missoes_pendentes"] == 2


def test_semana_soma_os_sete_dias(casa):
    mid = rs.adicionar_missao_rotina("Missão do teste")
    ontem = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    antes = rs._numeros_do_periodo(7)["missoes"]
    hoje_antes = rs._numeros_do_periodo(1)["missoes"]
    rs.db.executar_escrita("INSERT INTO missoes_cumpridas (missao_id, data_dia, hora_cumprida) VALUES (?, ?, '08:00')", (mid, ontem))
    try:
        assert rs._numeros_do_periodo(7)["missoes"] == antes + 1
        assert rs._numeros_do_periodo(1)["missoes"] == hoje_antes
    finally:
        rs.db.executar_escrita("DELETE FROM missoes_cumpridas WHERE missao_id = ?", (mid,))
        rs.excluir_missao_rotina(mid)


def test_computador_nao_finge_o_que_nao_faz(monkeypatch):
    monkeypatch.setattr(config_hardware, "SISTEMA", "windows")
    h = config_hardware.HardwareManager()
    volume = h.obter_volume_atual()
    assert volume["volume"] is None and volume["sucesso"] is False
    for resposta in (h.ajustar_volume(50), h.alternar_mute(), h.aplicar_filtro_luz_noturna(True),
                     h.liberar_modo_kiosk(), h.reiniciar_netbook(), h.desligar_netbook()):
        assert resposta["sucesso"] is False and resposta["erro"] and "Simulado" not in json.dumps(resposta)


def test_liberar_area_de_trabalho_responde(casa, monkeypatch):
    chamadas = []
    monkeypatch.setattr(rs.hardware_mgr, "liberar_modo_kiosk", lambda: chamadas.append(1) or {"sucesso": True, "mensagem": "ok"})
    assert _post("/manutencao", {}).status_code == 200
    assert _post("/api/admin/hardware/manutencao", {}).status_code == 200
    assert len(chamadas) == 2

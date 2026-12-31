"""O que os pais ligam no Painel fica ligado.

O caso real: o YouTube foi desmarcado, marcado de volta e não voltou para o celular da criança. A tela dela pergunta o
estado a cada poucos segundos, e cada pergunta trocava a escolha nova, ainda sendo guardada, pela antiga do disco.
"""
import asyncio
import errno
import json
import os
import threading

import pytest
from microdot.test_client import TestClient

import jarvis_brain
import run_server as rs


@pytest.fixture(autouse=True)
def casa(tmp_path, monkeypatch):
    """Configurações numa pasta só deste teste, com o YouTube desligado pelos pais."""
    antes = dict(rs.brain.config)
    monkeypatch.setattr(jarvis_brain, "CONFIG_PATH", str(tmp_path / "config.json"))
    monkeypatch.setattr(jarvis_brain, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda request: True)
    monkeypatch.setattr(rs.weather_mgr, "definir_localizacao", lambda *a, **k: None)
    rs.brain.config.update({"cinema_youtube": False, "cinema_netflix": True, "geo_cidade": "Curitiba"})
    rs.brain.save_config()
    yield tmp_path / "config.json"
    rs.brain.config.clear()
    rs.brain.config.update(antes)


def _salvar(corpo):
    async def pedir():
        return await TestClient(rs.app).post("/api/config", body=json.dumps(corpo), headers={"Content-Type": "application/json"})

    return asyncio.run(pedir())


def _tela_da_crianca():
    async def pedir():
        return (await TestClient(rs.app).get("/api/state?leve=1")).json["config"]

    return asyncio.run(pedir())


def test_a_escolha_nao_se_perde_enquanto_a_cidade_e_procurada(casa, monkeypatch):
    """Procurar a cidade pode ir à internet e demorar; a criança pergunta o estado bem nessa hora."""
    procurando, pode = threading.Event(), threading.Event()

    def devagar(*a, **k):
        procurando.set()
        pode.wait(10)

    monkeypatch.setattr(rs.weather_mgr, "definir_localizacao", devagar)

    async def os_dois_ao_mesmo_tempo():
        cliente = TestClient(rs.app)
        painel = asyncio.create_task(cliente.post(
            "/api/config", body=json.dumps({"cinema_youtube": True, "geo_cidade": "Cidade Nova do Teste"}),
            headers={"Content-Type": "application/json"}))
        assert await asyncio.to_thread(procurando.wait, 10)
        crianca = (await cliente.get("/api/state?leve=1")).json["config"]
        pode.set()
        return crianca, await painel

    crianca, painel = asyncio.run(os_dois_ao_mesmo_tempo())
    assert painel.json["ok"] is True
    assert crianca["cinema_youtube"] is True, "a criança já vê a escolha, mesmo com a cidade ainda sendo procurada"
    assert _tela_da_crianca()["cinema_youtube"] is True
    assert json.loads(casa.read_text(encoding="utf-8"))["cinema_youtube"] is True


def test_perguntar_o_estado_nao_desfaz_o_que_ainda_vai_ser_guardado():
    rs.brain.config["cinema_youtube"] = True  # o Painel mudou e ainda não gravou
    assert _tela_da_crianca()["cinema_youtube"] is True
    assert rs.brain.config["cinema_youtube"] is True


def test_o_que_outro_programa_gravou_continua_sendo_lido(casa):
    guardado = json.loads(casa.read_text(encoding="utf-8"))
    casa.write_text(json.dumps({**guardado, "cinema_youtube": True, "child_name": "Bia"}), encoding="utf-8")
    config = _tela_da_crianca()
    assert (config["cinema_youtube"], config["child_name"]) == (True, "Bia")


def test_ligar_um_app_nao_procura_a_cidade_de_novo(monkeypatch):
    procuradas = []

    def procurar(cidade, estado="", pais="Brasil"):
        procuradas.append(cidade)
        rs.weather_mgr._cidade_pedida = (cidade, estado, pais)

    monkeypatch.setattr(rs.weather_mgr, "definir_localizacao", procurar)
    _salvar({"geo_cidade": "Lapa"})
    assert procuradas == ["Lapa"]
    for ligado in (True, False, True):
        assert _salvar({"cinema_youtube": ligado}).json["ok"] is True
    assert procuradas == ["Lapa"]
    _salvar({"geo_cidade": "Morretes"})
    assert procuradas == ["Lapa", "Morretes"]


def test_cidade_que_nao_foi_achada_e_procurada_de_novo_quando_os_pais_salvam(monkeypatch):
    """Sem internet na primeira vez: salvar a cidade de novo tenta outra vez."""
    procuradas = []

    def procurar(cidade, estado="", pais="Brasil"):
        procuradas.append(cidade)
        rs.weather_mgr._cidade_pedida = (cidade, estado, pais)

    monkeypatch.setattr(rs.weather_mgr, "definir_localizacao", procurar)
    monkeypatch.setattr(rs.weather_mgr, "geo_pendente", True)
    for _ in range(2):
        _salvar({"geo_cidade": "Lapa"})
    assert procuradas == ["Lapa", "Lapa"]
    _salvar({"cinema_youtube": True})
    assert procuradas == ["Lapa", "Lapa"]


def test_memoria_cheia_o_painel_fica_sabendo(casa, monkeypatch):
    """Antes o Painel respondia "Salvo" sem ter guardado."""
    antes = casa.read_text(encoding="utf-8")

    def cheia(*a, **k):
        raise OSError(errno.ENOSPC, "sem espaço")

    with monkeypatch.context() as m:
        m.setattr(os, "replace", cheia)
        r = _salvar({"cinema_youtube": True})
    assert r.status_code == 500 and r.json["ok"] is False and "memória" in r.json["erro"]
    assert casa.read_text(encoding="utf-8") == antes
    assert _tela_da_crianca()["cinema_youtube"] is False, "continua valendo o que estava guardado"


def test_o_endereco_da_ia_volta_ao_guardado_mesmo_sem_reler_o_arquivo(monkeypatch):
    """Testar uma IA no Painel troca o endereço por um instante; a próxima pergunta da tela o devolve."""
    from ai_edge_engine import edge_engine

    monkeypatch.setattr(edge_engine, "llama_endpoint", edge_engine.llama_endpoint)
    rs.brain.config["llama_local_url"] = "http://127.0.0.1:8080/v1"
    rs.brain.save_config()
    edge_engine.llama_endpoint = "http://127.0.0.1:9999/teste"
    _tela_da_crianca()
    assert edge_engine.llama_endpoint == "http://127.0.0.1:8080/v1"

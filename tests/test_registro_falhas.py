"""Falhas ignoradas e avisos do Python vão para o histórico do Painel dos Pais."""
import logging
import pathlib
import re

import registro_falhas


def test_falha_ignorada_registra_lugar_e_erro_uma_vez(monkeypatch):
    gravados = []
    monkeypatch.setattr(registro_falhas, "_gravar", lambda *a: gravados.append(a))
    registro_falhas._ultimo.clear()
    for _ in range(3):
        try:
            {}["chave_que_nao_existe"]
        except Exception:
            registro_falhas.falha_ignorada()
    assert len(gravados) == 1  # repetição no mesmo lugar não enche o banco
    nivel, modulo, msg, detalhes = gravados[0]
    assert nivel == "ALERTA" and modulo == "test_registro_falhas"
    assert "KeyError" in msg and "test_registro_falhas.py:" in msg
    assert "Traceback" in detalhes


def test_sem_excecao_nao_registra(monkeypatch):
    gravados = []
    monkeypatch.setattr(registro_falhas, "_gravar", lambda *a: gravados.append(a))
    registro_falhas.falha_ignorada()
    assert gravados == []


def test_logger_warning_vai_para_o_historico(monkeypatch):
    gravados = []
    monkeypatch.setattr(registro_falhas, "_gravar", lambda *a: gravados.append(a))
    registro_falhas._ultimo.clear()
    h = registro_falhas.HandlerHistorico(level=logging.WARNING)
    log = logging.getLogger("lumi.teste_historico")
    log.addHandler(h)
    try:
        log.error("deu ruim no teste")
        log.info("isso não vai")
    finally:
        log.removeHandler(h)
    assert [g[0] for g in gravados] == ["ERRO"] and gravados[0][2] == "deu ruim no teste"


def test_nao_sobrou_except_silencioso_nos_modulos_principais():
    raiz = pathlib.Path(__file__).resolve().parents[1]
    modulos = (
        "run_server.py", "rotas_admin_sistema.py", "versao_nova.py",
        "gestao_tempo_midia.py", "banco_dados.py", "eventos_pais.py",
        "jarvis_brain.py", "biblioteca_livros.py", "clima_estacoes.py", "config_hardware.py",
        "economia_fichas.py", "escuta_jarvis.py", "familia_recados.py", "mensagens_pais.py",
    )
    for nome in modulos:
        linhas = (raiz / nome).read_text(encoding="utf-8").split("\n")
        for i in range(len(linhas) - 1):
            if re.match(r"\s*except Exception( as \w+)?:\s*$", linhas[i]):
                assert linhas[i + 1].strip() != "pass", f"{nome}:{i + 2}"

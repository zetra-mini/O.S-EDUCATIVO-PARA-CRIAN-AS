"""
O tempo pedido por voz: nunca inventar. Sem internet, a reserva de 20 graus não tem horário
e não pode ser dita como se fosse o tempo de agora.
"""
import datetime

import pytest

import clima_estacoes
from jarvis_brain import SEM_LEITURA_DO_TEMPO, JarvisBrain

AGORA = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
RESERVA = {"temperatura": 20.0, "icone": "⛅", "descricao": "Tempo Tranquilo e Agradável", "cidade": "Teste"}


def test_so_leitura_de_verdade_e_nova_vale_como_o_tempo_de_agora():
    leitura_recente = clima_estacoes.weather_mgr.leitura_recente
    assert leitura_recente({"atualizado_em": AGORA})
    assert not leitura_recente(RESERVA)  # reserva sem internet
    assert not leitura_recente({"atualizado_em": "2000-01-01 00:00:00"})  # guardada há dias
    assert not leitura_recente({"atualizado_em": ""})


# as três respostas do servidor que falam o tempo: pedido direto, "hoje" e "amanhã"
@pytest.mark.parametrize("frase, intencao", [("previsão do tempo", "clima"), ("mostrar o clima", "clima"),
                                             ("mostrar o clima de amanhã", "previsao_amanha")])
def test_sem_internet_o_nobi_diz_que_nao_conseguiu_ver(frase, intencao, monkeypatch):
    mgr = clima_estacoes.weather_mgr
    monkeypatch.setattr(mgr, "definir_localizacao", lambda *a, **k: None)
    monkeypatch.setattr(mgr, "obter_clima_atual", lambda *a, **k: dict(RESERVA))
    monkeypatch.setattr(mgr, "obter_previsao_amanha", lambda: {"temp_max": 20.0, "temp_min": 14.0})
    resposta = JarvisBrain().interpret_command(frase)
    assert (resposta["intencao"], resposta["resposta_voz"]) == (intencao, SEM_LEITURA_DO_TEMPO), resposta


def test_com_leitura_nova_o_nobi_diz_os_graus(monkeypatch):
    mgr = clima_estacoes.weather_mgr
    monkeypatch.setattr(mgr, "definir_localizacao", lambda *a, **k: None)
    monkeypatch.setattr(mgr, "obter_clima_atual", lambda *a, **k: dict(RESERVA, temperatura=27.0, atualizado_em=AGORA))
    resposta = JarvisBrain().interpret_command("previsão do tempo")
    assert resposta["intencao"] == "clima" and "27.0 graus" in resposta["resposta_voz"], resposta

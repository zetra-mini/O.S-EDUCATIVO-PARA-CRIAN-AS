"""A cidade salva no Painel não pode 'voltar' para outra (antes "São" casava com "São Paulo")."""
from clima_estacoes import WeatherSeasonManager, _normalizar_cidade


class _DbFalso:
    def executar_escrita(self, *a, **k):
        return None


def _mgr(monkeypatch):
    import urllib.request

    def sem_internet(*a, **k):
        raise OSError("sem internet no teste")

    monkeypatch.setattr(urllib.request, "urlopen", sem_internet)
    return WeatherSeasonManager(database=_DbFalso())


def test_normaliza_acentos_e_espacos():
    assert _normalizar_cidade("  São José-dos  Pinhais ") == "sao jose dos pinhais"
    assert _normalizar_cidade("FLORIANÓPOLIS") == "florianopolis"


def test_cidade_conhecida_com_acento(monkeypatch):
    m = _mgr(monkeypatch)
    m.definir_localizacao("Maringá", "PR")
    assert (m.cidade, m.estado, m.geo_encontrada) == ("Maringá", "PR", True)


def test_cidade_fora_da_lista_sem_internet_continua_com_o_nome_digitado(monkeypatch):
    m = _mgr(monkeypatch)
    for nome in ("São Mateus", "Pinhais", "Campo Largo", "Paulo Afonso"):
        m.definir_localizacao(nome, "")
        assert m.cidade == nome, nome
        assert m.geo_pendente is True

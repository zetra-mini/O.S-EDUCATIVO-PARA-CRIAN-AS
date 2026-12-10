"""Comando de voz para o brilho da tela ("Lumi, brilho 30 por cento")."""
import pytest

from jarvis_brain import JarvisBrain


@pytest.fixture(scope="module")
def brain():
    return JarvisBrain()


@pytest.mark.parametrize("fala,nivel", [
    ("lumi brilho 10 por cento", 10),
    ("Lumi, baixa o brilho para 30%", 30),
    ("brilho em 40 porcento", 40),
    ("deixa a luminosidade em 50 por cento", 50),
    ("lumi abaixar o brilho para dez por cento", 10),
    ("brilho trinta por cento", 30),
    ("brilho na metade", 50),
    ("diminui o brilho", 30),
    ("aumenta o brilho", 100),
    ("brilho 5 por cento", 10),
])
def test_brilho_por_voz(brain, fala, nivel):
    r = brain.interpret_command(fala)
    assert r["acao_frontend"] == "ajustar_brilho"
    assert r["dados"]["nivel"] == nivel
    assert f"{nivel} por cento" in r["resposta_voz"]


def test_outras_falas_nao_mexem_no_brilho(brain):
    for fala in ["que horas são", "vamos ler uma historinha", "a estrela tem brilho"]:
        r = brain.interpret_command(fala)
        assert r.get("acao_frontend") != "ajustar_brilho"

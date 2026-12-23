"""Brilho da tela: comando de voz ("Lumi, brilho 5 por cento") e o brilho do celular inteiro."""
import json
from pathlib import Path

import pytest

import config_hardware
from config_hardware import hardware_mgr
from jarvis_brain import JarvisBrain

RAIZ = Path(__file__).resolve().parent.parent
JAVA = RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os"


@pytest.fixture(scope="module")
def brain():
    return JarvisBrain()


class CelularFalso:
    """Imita a BrilhoTela do aplicativo: guarda o que foi pedido e responde o estado em JSON."""

    def __init__(self, nivel=80, automatico=False):
        self.nivel, self.automatico = nivel, automatico

    def estado(self):
        return json.dumps({"ok": True, "nivel": self.nivel, "automatico": self.automatico,
                           "celular_inteiro": True, "por_cima": True})

    def definir(self, nivel):
        self.nivel, self.automatico = nivel, False
        return self.estado()

    def usarAutomatico(self):
        self.automatico = True
        return self.estado()


def _com_celular(monkeypatch, celular):
    monkeypatch.setattr(config_hardware.HardwareManager, "_brilho_do_app", staticmethod(lambda: celular))
    return celular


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
    ("brilho 5 por cento", 5),
    ("Lumi, brilho 5%", 5),
    ("brilho em cinco por cento", 5),
    ("brilho trinta e cinco por cento", 35),
    ("brilho 1 por cento", 5),
    ("deixa o brilho no mínimo", 5),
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


@pytest.mark.parametrize("agora,depois", [(100, 30), (30, 20), (20, 10), (10, 5), (5, 5)])
def test_pedir_para_baixar_nunca_clareia(brain, monkeypatch, agora, depois):
    _com_celular(monkeypatch, CelularFalso(agora))
    assert brain.interpret_command("diminui o brilho")["dados"]["nivel"] == depois


def test_painel_muda_o_brilho_do_celular_inteiro(monkeypatch):
    celular = _com_celular(monkeypatch, CelularFalso(80))
    assert hardware_mgr.obter_brilho()["nivel"] == 80
    r = hardware_mgr.definir_brilho_celular(5)
    assert (r["sucesso"], r["nivel"], celular.nivel) == (True, 5, 5)
    assert hardware_mgr.definir_brilho_celular(1)["nivel"] == 5
    assert hardware_mgr.definir_brilho_celular(automatico=True)["automatico"] is True


def test_sem_celular_nao_finge_que_mudou(monkeypatch):
    _com_celular(monkeypatch, None)
    assert hardware_mgr.obter_brilho() == {"ok": True, "sucesso": True, "aparelho": "pc", "nivel": None}
    assert hardware_mgr.definir_brilho_celular(5)["sucesso"] is False
    monkeypatch.setattr(config_hardware.shutil, "which", lambda nome: None)
    assert hardware_mgr.ajustar_brilho(0.5)["sucesso"] is False


def test_brilho_no_app_android():
    """Uma fonte só (BrilhoTela), permissão no manifesto e a Netflix seguindo o brilho do celular."""
    manifesto = (RAIZ / "deploy/android_app/app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
    assert "android.permission.WRITE_SETTINGS" in manifesto
    brilho = (JAVA / "BrilhoTela.java").read_text(encoding="utf-8")
    assert "FLAG_NOT_TOUCHABLE" in brilho and "NIVEL_MIN = 5" in brilho
    cinema = (JAVA / "CinemaService.java").read_text(encoding="utf-8")
    assert "BrilhoTela.seguirNoApp(this)" in cinema and "BrilhoTela.soltarDoApp()" in cinema
    for arquivo in JAVA.glob("*.java"):
        if arquivo.name != "BrilhoTela.java":
            assert "screenBrightness" not in arquivo.read_text(encoding="utf-8"), arquivo.name

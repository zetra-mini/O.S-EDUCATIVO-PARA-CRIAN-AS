"""Segredo local: no Android, só a tela do Lumi e as partes nativas do Lumi agem como os pais pelo 127.0.0.1."""
import asyncio
import os
import unittest

from microdot.test_client import TestClient

import run_server as rs

ROTA = "/api/admin/ia/recentes"


def _rodar(coro):
    return asyncio.run(coro)


class TestSegredoLocal(unittest.TestCase):
    def setUp(self):
        self.c = TestClient(rs.app)
        self._antes = os.environ.pop("LUMI_LOCAL_SECRET", None)

    def tearDown(self):
        os.environ.pop("LUMI_LOCAL_SECRET", None)
        if self._antes is not None:
            os.environ["LUMI_LOCAL_SECRET"] = self._antes

    def test_sem_segredo_netbook_continua_liberado(self):
        r = _rodar(self.c.get(ROTA))
        self.assertEqual(r.status_code, 200)

    def test_com_segredo_outro_app_do_celular_e_barrado(self):
        os.environ["LUMI_LOCAL_SECRET"] = "a" * 64
        r = _rodar(self.c.get(ROTA))
        self.assertEqual(r.status_code, 401)
        r = _rodar(self.c.get(ROTA, headers={"X-Lumi-Local": "b" * 64}))
        self.assertEqual(r.status_code, 401)

    def test_com_segredo_lumi_passa_por_cabecalho_ou_cookie(self):
        os.environ["LUMI_LOCAL_SECRET"] = "a" * 64
        r = _rodar(self.c.get(ROTA, headers={"X-Lumi-Local": "a" * 64}))
        self.assertEqual(r.status_code, 200)
        r = _rodar(self.c.get(ROTA, headers={"Cookie": "outro=1; lumi_local=" + "a" * 64}))
        self.assertEqual(r.status_code, 200)

    def test_chamadas_nativas_mandam_o_segredo(self):
        from pathlib import Path

        java = Path(rs.__file__).resolve().parent / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
        for nome in ("AndroidBridge.java", "AppLockMonitorService.java", "CinemaService.java", "PinLockActivity.java", "MainActivity.java"):
            texto = (java / nome).read_text(encoding="utf-8")
            chamadas = texto.count("127.0.0.1:8000/api/") + texto.count('servidor + "/api/') + texto.count("servidor + endpoint") + texto.count("base + ep") + texto.count('baseUrl + "/api/')
            self.assertGreaterEqual(texto.count("LumiSegredoLocal.aplicar("), min(chamadas, 1), nome)
        self.assertIn("LUMI_LOCAL_SECRET", (java / "EmbeddedPythonServer.java").read_text(encoding="utf-8"))
        self.assertIn("LumiSegredoLocal.instalarCookie(this)", (java / "MainActivity.java").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()


class TestCookieAntigo(unittest.TestCase):
    """O PIN (ou o hash fixo dele) no cookie não vale mais: só sessões AES emitidas pelo servidor."""

    def setUp(self):
        self.c = TestClient(rs.app)
        self._antes = os.environ.get("LUMI_LOCAL_SECRET")
        os.environ["LUMI_LOCAL_SECRET"] = "z" * 64  # a requisição de teste não é tratada como local
        self._pin = rs.brain.config.get("parental_pin")
        rs.brain.config["parental_pin"] = "4321"

    def tearDown(self):
        rs.brain.config["parental_pin"] = self._pin
        if self._antes is None:
            os.environ.pop("LUMI_LOCAL_SECRET", None)
        else:
            os.environ["LUMI_LOCAL_SECRET"] = self._antes

    def test_pin_no_cookie_e_recusado(self):
        r = _rodar(self.c.get(ROTA, headers={"Cookie": "admin_token=4321"}))
        self.assertEqual(r.status_code, 401)
        hash_fixo = rs.derivar_compromisso_credencial("4321", "jarvis-cookie-v3")
        r = _rodar(self.c.get(ROTA, headers={"Cookie": "admin_token=" + hash_fixo}))
        self.assertEqual(r.status_code, 401)

    def test_sessao_aes_emitida_pelo_servidor_continua_valendo(self):
        token = rs._emitir_token_sessao_aes256("4321")
        r = _rodar(self.c.get(ROTA, headers={"Cookie": "admin_token=" + token}))
        self.assertEqual(r.status_code, 200)

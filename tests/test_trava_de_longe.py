"""
App dos pais (longe do celular da criança): vê como está a trava nele e liga ou desliga.
Só com o PIN dos pais; fora do app Android não inventa nada.
"""
import asyncio
import json
import sys
import types
import unittest

from microdot.test_client import TestClient


class TestTravaDeLonge(unittest.TestCase):
    def setUp(self):
        import run_server as rs
        self.rs = rs
        self.cliente = TestClient(rs.app)
        self.java_antes = sys.modules.get("java")

    def tearDown(self):
        if self.java_antes is None:
            sys.modules.pop("java", None)
        else:
            sys.modules["java"] = self.java_antes

    def _celular(self, resposta):
        falso = types.ModuleType("java")
        pedidos = self.pedidos = []

        class Ponte:
            def __init__(self, nome):
                assert nome == "br.com.jarviskids.os.AndroidBridge", nome

            def statusTravaParaOPainel(self):
                return resposta

            def definirTravaPeloPainel(self, ligar):
                pedidos.append(ligar)
                return resposta

        falso.jclass = Ponte
        sys.modules["java"] = falso

    def _status(self, **cabecalhos):
        return asyncio.run(self.cliente.get("/api/admin/trava/status", headers=cabecalhos))

    def test_no_celular_da_crianca_conta_os_passos(self):
        estado = {"ativa": True, "tela_inicial": False, "popup_fundo": None, "marca": "Xiaomi"}
        self._celular(json.dumps(estado))
        self.assertEqual(self._status().json, {"ok": True, "status": estado})

    def test_fora_do_app_android_nao_inventa(self):
        sys.modules["java"] = None  # o import falha, como no computador
        self.assertEqual(self._status().json, {"ok": True, "status": None})
        self._celular("{}")  # o app ainda ligando
        self.assertEqual(self._status().json, {"ok": True, "status": None})

    def _definir(self, corpo, **cabecalhos):
        return asyncio.run(self.cliente.post("/api/admin/trava/definir", body=corpo, headers=cabecalhos))

    def test_liga_e_desliga_no_celular_da_crianca(self):
        for ligar in (False, True):
            self._celular(json.dumps({"ativa": ligar}))
            r = self._definir({"ativo": ligar})
            self.assertEqual((r.status_code, r.json), (200, {"ok": True, "status": {"ativa": ligar}}))
            self.assertEqual(self.pedidos, [ligar])

    def test_nao_diz_que_mudou_se_o_celular_nao_confirmou(self):
        self._celular(json.dumps({"ativa": True}))  # continuou ligada
        self.assertEqual(self._definir({"ativo": False}).status_code, 503)
        sys.modules["java"] = None  # sem o app Android
        r = self._definir({"ativo": True})
        self.assertEqual((r.status_code, r.json["ok"]), (503, False))

    def test_pedido_sem_dizer_ligar_ou_desligar_nao_mexe(self):
        self._celular(json.dumps({"ativa": True}))
        for corpo in ({}, {"ativo": "false"}, {"ativo": 0}):
            self.assertEqual(self._definir(corpo).status_code, 400, corpo)
        self.assertEqual(self.pedidos, [])

    def test_de_fora_de_casa_so_com_o_pin(self):
        self._celular(json.dumps({"ativa": True}))
        de_fora = {"X-Forwarded-For": "203.0.113.9"}
        self.assertEqual(self._status(**de_fora).status_code, 401)
        self.assertEqual(self._definir({"ativo": False}, **de_fora).status_code, 401)
        self.assertEqual(self.pedidos, [])


if __name__ == "__main__":
    unittest.main()

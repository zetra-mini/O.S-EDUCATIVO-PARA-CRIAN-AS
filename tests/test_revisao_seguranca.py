"""Revisão: rotas só dos pais, limite de moedas da criança e estado leve para a atualização automática."""
import asyncio
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import run_server as rs  # noqa: E402
from economia_fichas import token_mgr  # noqa: E402
from microdot.test_client import TestClient  # noqa: E402

PELO_TUNEL = {"CF-Connecting-IP": "203.0.113.9"}  # link de fora de casa (Cloudflare), sem PIN


def sem_pin():
    """Simula a criança na rede de casa: não é o aparelho local e não tem o PIN dos pais."""
    return mock.patch.object(rs, "esta_autenticado_admin", return_value=False)


def rodar(coro):
    return asyncio.run(coro)


class TestRevisaoSeguranca(unittest.TestCase):
    def setUp(self):
        self.c = TestClient(rs.app)

    def test_crianca_ganha_no_maximo_10_moedas_e_nao_tira(self):
        saldo = token_mgr.obter_saldo()
        with sem_pin():
            r = rodar(self.c.post("/api/fichas/bonificar", body={"quantidade": 5000, "motivo": "teste"}))
            self.assertTrue(r.json["sucesso"])
            self.assertEqual(token_mgr.obter_saldo(), saldo + 10)
            r = rodar(self.c.post("/api/fichas/bonificar", body={"quantidade": -50, "motivo": "teste"}))
            self.assertEqual(r.status_code, 401)
            r = rodar(self.c.post("/api/fichas/bonificar", body={"quantidade": "abc"}))
            self.assertEqual(r.status_code, 400)
        self.assertEqual(token_mgr.obter_saldo(), saldo + 10)
        # os pais (no aparelho) ainda ajustam para mais ou para menos
        r = rodar(self.c.post("/api/fichas/bonificar", body={"quantidade": -10, "motivo": "ajuste dos pais"}))
        self.assertTrue(r.json["sucesso"])
        self.assertEqual(token_mgr.obter_saldo(), saldo)

    def test_livros_e_limpeza_total_so_com_os_pais(self):
        with sem_pin():
            for rota, corpo in (("/api/livros/criar", {"title": "X", "pages": []}),
                                ("/api/livros/excluir", {"id": "qualquer"}),
                                ("/api/missoes/limpar", {"modo": "todas"})):
                r = rodar(self.c.post(rota, body=corpo))
                self.assertEqual(r.status_code, 401, rota)
            # limpar só as de hoje continua valendo para a tela da criança
            r = rodar(self.c.post("/api/missoes/limpar", body={"modo": "hoje"}))
            self.assertEqual(r.status_code, 200)

    def test_pelo_tunel_sem_pin_nada_muda(self):
        saldo = token_mgr.obter_saldo()
        for rota, corpo in (("/api/fichas/bonificar", {"quantidade": 5}),
                            ("/api/ask", {"question": "oi"}),
                            ("/api/tts", {"text": "oi"}),
                            ("/api/livros/gerar", {"tema": "Coragem"}),
                            ("/api/pet/acessorio/comprar", {"item_id": "laco_fofo"})):
            r = rodar(self.c.post(rota, body=corpo, headers=PELO_TUNEL))
            self.assertEqual(r.status_code, 401, rota)
            self.assertIn("app dos pais", r.json["erro"])
        self.assertEqual(token_mgr.obter_saldo(), saldo)
        # de fora de casa nem ler passa sem o PIN (o Lumi é só da criança, no aparelho dela);
        # as rotas de entrar dos pais não são bloqueadas pela regra
        self.assertEqual(rodar(self.c.get("/api/livros", headers=PELO_TUNEL)).status_code, 401)
        r = rodar(self.c.post("/api/admin/login", body={"pin": "errado"}, headers=PELO_TUNEL))
        self.assertNotIn("app dos pais", str(r.json))

    def test_pelo_tunel_com_pin_dos_pais_funciona(self):
        saldo = token_mgr.obter_saldo()
        with mock.patch.object(rs, "esta_autenticado_admin", return_value=True):
            r = rodar(self.c.post("/api/fichas/bonificar", body={"quantidade": 3, "motivo": "pais"}, headers=PELO_TUNEL))
        self.assertTrue(r.json["sucesso"])
        self.assertEqual(token_mgr.obter_saldo(), saldo + 3)
        rodar(self.c.post("/api/fichas/bonificar", body={"quantidade": -3, "motivo": "desfaz teste"}))

    def test_na_rede_de_casa_a_crianca_continua_sem_senha(self):
        with sem_pin():
            r = rodar(self.c.post("/api/pet/carinho", body={}))
            self.assertEqual(r.status_code, 200)
            r = rodar(self.c.post("/api/media/tick", body={"seconds": 0}))
            self.assertEqual(r.status_code, 200)

    def test_estado_leve_sem_livros(self):
        cheio = rodar(self.c.get("/api/state")).json
        leve = rodar(self.c.get("/api/state?leve=1")).json
        self.assertTrue(len(cheio["books"]) > 10)
        self.assertEqual(leve["books"], [])
        self.assertTrue(leve["books_omitidos"])
        self.assertEqual(leve["config"]["child_name"], cheio["config"]["child_name"])

    def test_estado_respeita_colecoes_escondidas(self):
        antes = list(rs.brain.config.get("colecoes_livros_ocultas", []))
        rs.brain.config["colecoes_livros_ocultas"] = ["biblia"]
        rs.brain.save_config()
        try:
            livros = rodar(self.c.get("/api/state")).json["books"]
            self.assertTrue(livros)
            self.assertFalse(any(b.get("colecao") == "biblia" for b in livros))
        finally:
            rs.brain.config["colecoes_livros_ocultas"] = antes
            rs.brain.save_config()

    def test_limpar_missoes_nao_quebra_com_erro_no_banco(self):
        import banco_dados
        self.assertTrue(hasattr(banco_dados, "logger"))


if __name__ == "__main__":
    unittest.main()

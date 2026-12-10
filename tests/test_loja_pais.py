"""Loja do Filho: produtos cadastrados pelos pais e compra com as moedas do pote."""
import asyncio
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import run_server as rs
from economia_fichas import token_mgr
from microdot.test_client import TestClient

FOTO_MINUSCULA = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
REMOTO = {"X-Forwarded-For": "203.0.113.9"}  # simula um aparelho de fora, sem PIN


def rodar(coro):
    return asyncio.run(coro)


class TestLojaDosPais(unittest.TestCase):
    def setUp(self):
        self.c = TestClient(rs.app)
        self.criados = []
        self.saldo_antes = token_mgr.obter_status_pote()

    def tearDown(self):
        # Deixa o banco como estava: sem produtos, pedidos nem moedas de teste
        db = token_mgr.db
        for item_id in self.criados:
            db.executar_escrita("DELETE FROM resgates_familia WHERE item_id = ?;", (item_id,))
            token_mgr.remover_produto(item_id)
        db.executar_escrita("DELETE FROM transacoes_fichas WHERE descricao IN ('teste da loja') OR descricao LIKE 'Resgate: Carrinho de controle%' OR descricao LIKE 'Resgate: Bola nova%' OR descricao LIKE 'Resgate: +1%';")
        db.executar_escrita("UPDATE pote_fichas SET saldo = ?, total_acumulado = ? WHERE id = 1;",
                            (self.saldo_antes["saldo"], self.saldo_antes["total_acumulado"]))

    def criar(self, **extra):
        dados = {"titulo": "Carrinho de controle", "custo_fichas": 3, "icone": "🚗"}
        dados.update(extra)
        r = rodar(self.c.post("/api/admin/loja/produto", body=dados))
        self.assertEqual(r.status_code, 200, r.json)
        self.criados.append(r.json["id"])
        return r.json["id"]

    def test_cadastrar_aparece_na_loja_da_crianca(self):
        item_id = self.criar(imagem=FOTO_MINUSCULA, link="https://loja.exemplo/carrinho", surpresa=True)
        loja = rodar(self.c.get("/api/fichas/loja")).json
        item = next(i for i in loja if i["id"] == item_id)
        self.assertEqual(item["custo_fichas"], 3)
        self.assertEqual(item["imagem"], FOTO_MINUSCULA)
        self.assertEqual(item["surpresa"], 1)
        # o link é só para os pais: não vai para a loja da criança
        self.assertNotIn("link", item)
        admin = rodar(self.c.get("/api/admin/loja/produtos")).json["produtos"]
        self.assertEqual(next(i for i in admin if i["id"] == item_id)["link"], "https://loja.exemplo/carrinho")

    def test_validacao(self):
        for ruim in ({"titulo": "", "custo_fichas": 5}, {"titulo": "X", "custo_fichas": 0},
                     {"titulo": "X", "custo_fichas": "abc"}, {"titulo": "X", "custo_fichas": 5, "imagem": "javascript:alert(1)"},
                     {"titulo": "X", "custo_fichas": 5, "link": "javascript:alert(1)"}):
            r = rodar(self.c.post("/api/admin/loja/produto", body=ruim))
            self.assertEqual(r.status_code, 400, ruim)

    def test_editar_esconder_e_apagar(self):
        item_id = self.criar()
        r = rodar(self.c.post("/api/admin/loja/produto", body={"id": item_id, "titulo": "Bola nova", "custo_fichas": 7, "icone": "⚽"}))
        self.assertTrue(r.json["sucesso"])
        rodar(self.c.post("/api/admin/loja/produto/disponivel", body={"id": item_id, "disponivel": False}))
        self.assertFalse(any(i["id"] == item_id for i in rodar(self.c.get("/api/fichas/loja")).json))
        rodar(self.c.post("/api/admin/loja/produto/disponivel", body={"id": item_id, "disponivel": True}))
        item = next(i for i in rodar(self.c.get("/api/fichas/loja")).json if i["id"] == item_id)
        self.assertEqual((item["titulo"], item["custo_fichas"]), ("Bola nova", 7))
        self.assertTrue(rodar(self.c.post("/api/admin/loja/produto/remover", body={"id": item_id})).json["sucesso"])
        self.criados.remove(item_id)
        self.assertFalse(any(i["id"] == item_id for i in rodar(self.c.get("/api/fichas/loja")).json))

    def test_comprar_so_uma_vez_e_pedido_para_os_pais(self):
        token_mgr.creditar_fichas(5, "teste da loja", "CONQUISTA")
        saldo = token_mgr.obter_saldo()
        item_id = self.criar(uma_vez=True, custo_fichas=2)
        r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
        self.assertTrue(r["sucesso"], r)
        self.assertEqual(token_mgr.obter_saldo(), saldo - 2)
        self.assertFalse(any(i["id"] == item_id for i in rodar(self.c.get("/api/fichas/loja")).json))
        self.assertFalse(rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json["sucesso"])
        pend = rodar(self.c.get("/api/familia/resgates?status=PENDENTE")).json
        pedido = next(p for p in pend if p["item_id"] == item_id)
        self.assertIn("imagem", pedido)

    def test_sem_moedas_suficientes(self):
        item_id = self.criar(custo_fichas=9999)
        r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
        self.assertFalse(r["sucesso"])

    def test_aparelho_de_fora_sem_pin_nao_mexe_na_loja(self):
        for rota, corpo in (("/api/admin/loja/produto", {"titulo": "X", "custo_fichas": 1}),
                            ("/api/admin/loja/produto/remover", {"id": "passeio_parque"}),
                            ("/api/admin/loja/produto/disponivel", {"id": "passeio_parque", "disponivel": False}),
                            ("/api/familia/resgates/entregar", {"id": 1})):
            r = rodar(self.c.post(rota, body=corpo, headers=REMOTO))
            self.assertEqual(r.status_code, 401, rota)
        self.assertEqual(rodar(self.c.get("/api/admin/loja/produtos", headers=REMOTO)).status_code, 401)


    def _uso_desenhos(self, **campos):
        """Guarda o uso de Desenhos de hoje e deixa só os campos pedidos (o teste restaura depois)."""
        import run_server as srv
        antes = dict(srv.media_mgr._load_usage())
        uso = dict(antes); uso.update({"bonus_minutes": 0, "cycles_unlocked": 0, "books_read": 1, "seconds_watched": 0, "pais_liberado_ate_seg": 0, "leitura_ate_seg": 0, "livros_desde_liberacao": 0, "sessoes_leitura": 0})
        uso.update(campos)
        srv.media_mgr._save_usage(uso)
        self.addCleanup(srv.media_mgr._save_usage, antes)
        return srv

    def test_tempo_de_tela_desenhos_entra_na_hora_e_respeita_limite(self):
        srv = self._uso_desenhos()
        try:
            token_mgr.creditar_fichas(10, "teste da loja", "CONQUISTA")
            item_id = self.criar(titulo="+15 min de Desenhos", custo_fichas=1, tempo_minutos=15, tempo_alvo="desenhos")
            r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
            self.assertTrue(r["sucesso"], r)
            self.assertEqual(int(srv.media_mgr._load_usage().get("bonus_minutes", 0)), 15)
            pedido = next(p for p in rodar(self.c.get("/api/familia/resgates")).json if p["item_id"] == item_id)
            self.assertEqual(pedido["status"], "ENTREGUE")
            # mais 2 compras = 45 min (teto); a 4ª é recusada SEM cobrar
            rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id}))
            rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id}))
            saldo = token_mgr.obter_saldo()
            r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
            self.assertFalse(r["sucesso"])
            self.assertEqual(r.get("motivo"), "tempo_limite")
            self.assertEqual(token_mgr.obter_saldo(), saldo)
        finally:
            pass

    def test_comprar_tempo_nao_aumenta_a_meta_de_leitura(self):
        # já assistiu um pouco hoje: antes, cada compra subia a meta de livros e travava os Desenhos
        srv = self._uso_desenhos(seconds_watched=300)
        token_mgr.creditar_fichas(5, "teste da loja", "CONQUISTA")
        item_id = self.criar(titulo="+10 min de Desenhos", custo_fichas=1, tempo_minutos=10, tempo_alvo="desenhos")
        meta = srv.media_mgr.get_required_books_now()
        for _ in range(2):
            r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
            self.assertTrue(r["sucesso"], r)
        self.assertEqual(srv.media_mgr.get_required_books_now(), meta)
        perm = srv.media_mgr.check_permission()
        self.assertTrue(perm["allowed"], perm)
        self.assertEqual(perm["total_sec"], (int(srv.brain.config.get("media_daily_minutes", 25)) + 20) * 60)

    def test_comprar_tempo_sem_ler_o_livro_e_recusado_sem_cobrar(self):
        self._uso_desenhos(books_read=0)
        import run_server as srv
        if not srv.brain.config.get("require_book_before_media", True):
            self.skipTest("regra de leitura desligada nesta configuração")
        token_mgr.creditar_fichas(3, "teste da loja", "CONQUISTA")
        item_id = self.criar(titulo="+10 min de Desenhos", custo_fichas=1, tempo_minutos=10, tempo_alvo="desenhos")
        saldo = token_mgr.obter_saldo()
        r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
        self.assertFalse(r["sucesso"])
        self.assertEqual(r.get("motivo"), "tempo_limite")
        self.assertIn("ler", r.get("mensagem", ""))
        self.assertEqual(token_mgr.obter_saldo(), saldo)
        self.assertEqual(int(srv.media_mgr._load_usage().get("bonus_minutes", 0)), 0)

    def test_tempo_de_tela_validacao(self):
        for ruim in ({"titulo": "T", "custo_fichas": 1, "tempo_minutos": 15, "tempo_alvo": ""},
                     {"titulo": "T", "custo_fichas": 1, "tempo_minutos": 500, "tempo_alvo": "desenhos"},
                     {"titulo": "T", "custo_fichas": 1, "tempo_minutos": 15, "tempo_alvo": "rm -rf"}):
            r = rodar(self.c.post("/api/admin/loja/produto", body=ruim))
            self.assertEqual(r.status_code, 400, ruim)

    def test_tempo_de_tela_app_nao_liberado_nao_cobra(self):
        token_mgr.creditar_fichas(3, "teste da loja", "CONQUISTA")
        item_id = self.criar(titulo="+10 min de app", custo_fichas=1, tempo_minutos=10, tempo_alvo="com.exemplo.inexistente")
        saldo = token_mgr.obter_saldo()
        r = rodar(self.c.post("/api/fichas/resgatar", body={"item_id": item_id})).json
        self.assertFalse(r["sucesso"])
        self.assertEqual(token_mgr.obter_saldo(), saldo)


if __name__ == "__main__":
    unittest.main()

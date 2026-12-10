"""Lumi responde "quero assistir / abre a Netflix / quero ver no YouTube" e o +15 dos pais libera na hora."""
import asyncio
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pedidos_desenho as pd  # noqa: E402

PERM_LIVRO = {"allowed": False, "reason": "need_book", "books_read": 1, "books_required": 2}
PERM_HORARIO = {"allowed": False, "reason": "outside_schedule", "schedule": "16:00 às 17:00"}
PERM_ACABOU = {"allowed": False, "reason": "time_up"}
PERM_OK = {"allowed": True, "remaining_sec": 900, "total_sec": 1500}
PRODUTO = {"titulo": "+15 min de Desenhos", "custo_fichas": 20}


class TestReconhecerPedido(unittest.TestCase):
    def test_pedidos_reconhecidos(self):
        for frase in ("Lumi quero assistir", "quero abrir a Netflix", "quero assistir no YouTube",
                      "posso ver desenho?", "abre o iutubi", "Lumi, coloca um filminho", "quero ver netflix"):
            self.assertTrue(pd.eh_pedido_desenho(frase), frase)

    def test_nao_confunde_com_pintura_ou_perguntas(self):
        for frase in ("quero desenhar", "vamos pintar", "qual é a capital do Brasil", "quero fazer um desenho na lousa", "oi Lumi"):
            self.assertFalse(pd.eh_pedido_desenho(frase), frase)

    def test_servico(self):
        self.assertEqual(pd.detectar_servico("abre a net flix"), "netflix")
        self.assertEqual(pd.detectar_servico("quero o you tube"), "youtube")
        self.assertEqual(pd.detectar_servico("quero assistir"), "")


class TestRespostas(unittest.TestCase):
    def _instrucoes(self, perm, **kw):
        vistas = set()
        for semente in range(60):
            r = pd.montar_resposta("Ana", "quero assistir", perm, rng=random.Random(semente), **kw)
            vistas.update(r["dados"]["instrucoes"])
        return vistas

    def test_sao_10_instrucoes_e_todas_aparecem(self):
        self.assertEqual(len(pd.INSTRUCOES), 10)
        vistas = set()
        vistas |= self._instrucoes(PERM_LIVRO, missao_pendente="Escovar os dentes")
        vistas |= self._instrucoes({**PERM_LIVRO, "books_required": 1, "books_read": 0})
        vistas |= self._instrucoes(PERM_HORARIO, moedas=50, produto_tempo=PRODUTO)
        vistas |= self._instrucoes(PERM_ACABOU, moedas=3, produto_tempo=PRODUTO, missao_pendente="Guardar brinquedos")
        self.assertEqual(vistas, set(pd.INSTRUCOES))

    def test_falta_ler_sempre_manda_ler_e_nunca_manda_comprar(self):
        for semente in range(40):
            r = pd.montar_resposta("Ana", "quero assistir", PERM_LIVRO, moedas=99, produto_tempo=PRODUTO, rng=random.Random(semente))
            self.assertEqual(r["acao_frontend"], "cinema_bloqueado")
            self.assertEqual(r["dados"]["instrucoes"][0], "ler_meta")
            self.assertNotIn("loja", r["dados"]["instrucoes"])
            self.assertIn("livrinho", r["resposta_voz"])
            self.assertIn("Ana", r["resposta_voz"])

    def test_respostas_variam(self):
        falas = {pd.montar_resposta("Ana", "quero assistir", PERM_ACABOU, rng=random.Random(s))["resposta_voz"] for s in range(30)}
        self.assertGreaterEqual(len(falas), 5)

    def test_pais_avisados_aparece_na_fala(self):
        r = pd.montar_resposta("Ana", "quero assistir", PERM_HORARIO, pais_avisados=True, rng=random.Random(1))
        self.assertIn("pedir_pais", r["dados"]["instrucoes"])
        self.assertIn("recadinho", r["resposta_voz"])

    def test_liberado_abre_o_servico_pedido(self):
        r = pd.montar_resposta("Ana", "abre a Netflix", PERM_OK, rng=random.Random(2))
        self.assertEqual(r["acao_frontend"], "abrir_cinema")
        self.assertEqual(r["dados"]["servico"], "netflix")
        self.assertIn("Netflix", r["resposta_voz"])
        self.assertIn("15 minutos", r["resposta_voz"])
        r = pd.montar_resposta("Ana", "quero assistir", {**PERM_OK, "liberado_pelos_pais": True}, rng=random.Random(2))
        self.assertIn("YouTube Kids ou a Netflix", r["resposta_voz"])
        self.assertTrue("pais" in r["resposta_voz"] or "papai" in r["resposta_voz"])


class TestMaisQuinzeDosPais(unittest.TestCase):
    def setUp(self):
        import run_server as rs
        self.rs = rs
        self.antes = dict(rs.media_mgr._load_usage())
        self.cfg = {k: rs.brain.config.get(k) for k in ("require_book_before_media", "media_daily_minutes", "leitura_libera_sessao")}
        rs.brain.config["require_book_before_media"] = True
        rs.brain.config["media_daily_minutes"] = 25
        # estes testes são do "+15" dos pais: sem a sessão por leitura (que depende da hora do dia)
        rs.brain.config["leitura_libera_sessao"] = False

    def tearDown(self):
        self.rs.media_mgr._save_usage(self.antes)
        self.rs.brain.config.update(self.cfg)

    def _uso(self, **campos):
        uso = dict(self.antes)
        uso.update({"bonus_minutes": 0, "cycles_unlocked": 0, "books_read": 0, "seconds_watched": 0, "pais_liberado_ate_seg": 0, "leitura_ate_seg": 0, "livros_desde_liberacao": 0, "sessoes_leitura": 0})
        uso.update(campos)
        self.rs.media_mgr._save_usage(uso)

    def test_mais_15_libera_na_hora_mesmo_sem_livro(self):
        mm = self.rs.media_mgr
        self._uso(seconds_watched=600, books_read=0)
        # dentro do horário pede o livro; fora, espera o horário (a leitura está desligada neste teste)
        self.assertIn(mm.check_permission()["reason"], ("need_book", "outside_schedule"))
        mm.grant_bonus_minutes(15, liberar_agora=True, teto=180)
        p = mm.check_permission()
        self.assertTrue(p["allowed"], p)
        self.assertTrue(p["liberado_pelos_pais"])
        self.assertEqual(p["remaining_sec"], 15 * 60)  # sem livro, vale só o tempo dos pais
        mm.add_watched_seconds(15 * 60)
        self.assertFalse(mm.check_permission()["allowed"])  # usou: sem livro, não ganha o resto do dia

    def test_mais_15_funciona_mesmo_com_bonus_alto(self):
        mm = self.rs.media_mgr
        self._uso(bonus_minutes=45, books_read=5, seconds_watched=70 * 60)
        self.assertEqual(mm.check_permission()["reason"], "time_up")
        mm.grant_bonus_minutes(15, liberar_agora=True, teto=180)
        self.assertTrue(mm.check_permission()["allowed"])

    def test_rota_do_painel(self):
        from microdot.test_client import TestClient
        self._uso(seconds_watched=300, books_read=0)
        c = TestClient(self.rs.app)
        r = asyncio.run(c.post("/api/media/bonus", body={"minutes": 15}))
        self.assertTrue(r.json["ok"])
        self.assertTrue(self.rs.media_mgr.check_permission()["allowed"])
        self.assertEqual(self.rs.REMOTE_STATE["alerta_overlay"]["tipo"], "tempo_liberado")

    def test_pedido_por_voz_na_rota(self):
        from microdot.test_client import TestClient
        self._uso(books_read=0)
        self.rs._ULTIMO_AVISO_PEDIDO_DESENHO["ts"] = 0
        c = TestClient(self.rs.app)
        antes = self.rs.eventos_mgr.ultimo_id()
        r = asyncio.run(c.post("/api/comando/interpretar", body={"texto": "Lumi, quero abrir a Netflix"})).json
        self.assertEqual(r["intencao"], "cinema_bloqueado")
        self.assertEqual(r["dados"]["servico"], "netflix")
        self.assertTrue(r["dados"]["pais_avisados"])
        self.assertGreater(self.rs.eventos_mgr.ultimo_id(), antes)
        # pedir de novo logo em seguida não manda outro recado
        r2 = asyncio.run(c.post("/api/comando/interpretar", body={"texto": "quero assistir"})).json
        self.assertFalse(r2["dados"]["pais_avisados"])
        self.assertEqual(self.rs.eventos_mgr.ultimo_id(), antes + 1)


if __name__ == "__main__":
    unittest.main()

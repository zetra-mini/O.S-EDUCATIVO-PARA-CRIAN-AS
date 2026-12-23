"""Regras da Hora do Desenho (YouTube Kids / Netflix) com um banco em memória."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402
import datetime
import os
import sqlite3
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from gestao_tempo_midia import MediaTimeManager, segundos_ate_o_fim_da_janela


class BancoMemoria:
    """Mesma interface usada pelo MediaTimeManager, sem tocar no banco de verdade."""

    def __init__(self):
        self.conn = sqlite3.connect(":memory:", check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute(
            """CREATE TABLE uso_tempo_midia (
                data_iso TEXT PRIMARY KEY,
                segundos_assistidos INTEGER NOT NULL DEFAULT 0,
                livros_lidos INTEGER NOT NULL DEFAULT 0,
                livros_ids_json TEXT NOT NULL DEFAULT '[]',
                minutos_bonus INTEGER NOT NULL DEFAULT 0,
                atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"""
        )

    def consultar_um(self, sql, params=()):
        row = self.conn.execute(sql, params).fetchone()
        return dict(row) if row else None

    def executar_escrita(self, sql, params=()):
        self.conn.execute(sql, params)
        self.conn.commit()


class CerebroFalso:
    def __init__(self, **config):
        self.name = "Teste"
        self.config = {
            "media_start_time": "00:00",
            "media_end_time": "23:59",
            "media_daily_minutes": 25,
            "require_book_before_media": False,
        }
        self.config.update(config)


class TestHoraDoDesenho(unittest.TestCase):
    def novo(self, **config):
        return MediaTimeManager(CerebroFalso(**config), database=BancoMemoria())

    def test_liberado_informa_restante_e_total(self):
        mgr = self.novo()
        perm = mgr.check_permission()
        self.assertTrue(perm["allowed"])
        self.assertEqual(perm["remaining_sec"], 25 * 60)
        self.assertEqual(perm["total_sec"], 25 * 60)

    def test_assistir_desconta_e_bonus_aumenta_total(self):
        mgr = self.novo()
        mgr.add_watched_seconds(90)
        mgr.grant_bonus_minutes(10)
        perm = mgr.check_permission()
        self.assertEqual(perm["total_sec"], 35 * 60)
        self.assertEqual(perm["remaining_sec"], 35 * 60 - 90)

    def test_tempo_do_dia_acabou(self):
        # sem a leitura liberando mais: acabou de vez
        mgr = self.novo(leitura_libera_sessao=False)
        mgr.add_watched_seconds(25 * 60)
        perm = mgr.check_permission()
        self.assertFalse(perm["allowed"])
        self.assertEqual(perm["reason"], "time_up")

    def test_tempo_do_dia_acabou_ler_libera_mais(self):
        mgr = self.novo()
        mgr.add_watched_seconds(25 * 60)
        perm = mgr.check_permission()
        self.assertEqual((perm["allowed"], perm["reason"], perm.get("via_leitura")), (False, "need_book", True))

    def test_precisa_de_livro_antes(self):
        mgr = self.novo(require_book_before_media=True)
        self.assertEqual(mgr.check_permission()["reason"], "need_book")
        mgr.record_book_read("livro_1")
        self.assertTrue(mgr.check_permission()["allowed"])

    def test_fora_do_horario(self):
        agora = datetime.datetime.now()
        inicio = (agora + datetime.timedelta(hours=2)).strftime("%H:%M")
        fim = (agora + datetime.timedelta(hours=3)).strftime("%H:%M")
        # os pais desligaram "vale fora do horário": espera o horário
        perm = self.novo(media_start_time=inicio, media_end_time=fim, leitura_fora_do_horario=False).check_permission()
        self.assertFalse(perm["allowed"])
        self.assertEqual(perm["reason"], "outside_schedule")
        # padrão: fora do horário, ler libera um pouquinho
        perm = self.novo(media_start_time=inicio, media_end_time=fim).check_permission()
        self.assertEqual((perm["reason"], perm.get("via_leitura")), ("need_book", True))

    def test_pais_travam_na_hora(self):
        mgr = self.novo()
        mgr.revoke_all_media_time()
        self.assertFalse(mgr.check_permission()["allowed"])

    def test_perto_do_fim_do_horario_a_conta_mostra_quanto_falta(self):
        # antes: mostrava os 25 min e o desenho era cortado no fim do horário, "com tempo sobrando"
        agora = datetime.datetime.now()
        inicio = (agora - datetime.timedelta(hours=1)).strftime("%H:%M")
        fim = (agora + datetime.timedelta(minutes=5)).strftime("%H:%M")
        perm = self.novo(media_start_time=inicio, media_end_time=fim).check_permission()
        self.assertTrue(perm["allowed"])
        self.assertLessEqual(perm["remaining_sec"], 5 * 60)
        self.assertGreater(perm["remaining_sec"], 3 * 60)
        # com tempo extra dado pelos pais, o horário não corta
        mgr = self.novo(media_start_time=inicio, media_end_time=fim)
        mgr.grant_bonus_minutes(10)
        self.assertEqual(mgr.check_permission()["remaining_sec"], 35 * 60)

    def test_quanto_falta_para_o_horario_fechar(self):
        t = datetime.time
        self.assertEqual(segundos_ate_o_fim_da_janela("16:00", "17:00", t(16, 50)), 600)
        self.assertEqual(segundos_ate_o_fim_da_janela("22:00", "01:00", t(23, 0)), 2 * 3600)  # vira a noite
        self.assertIsNone(segundos_ate_o_fim_da_janela("00:00", "23:59", t(23, 50)))  # dia inteiro
        self.assertIsNone(segundos_ate_o_fim_da_janela("16:00", "cinco", t(16, 50)))


class TestRotaTick(unittest.TestCase):
    """/api/media/tick nunca aceita tempo negativo nem um salto gigante."""

    def test_tick_limita_os_segundos(self):
        import asyncio
        import json
        import run_server
        from microdot.test_client import TestClient

        original = run_server.media_mgr
        run_server.media_mgr = MediaTimeManager(CerebroFalso(), database=BancoMemoria())
        try:
            cliente = TestClient(run_server.app)

            async def tick(segundos):
                res = await cliente.post("/api/media/tick", body=json.dumps({"seconds": segundos}),
                                         headers={"Content-Type": "application/json"})
                return res.json

            async def rodar():
                d0 = await tick(-500)
                self.assertEqual(d0["remaining_sec"], 25 * 60)          # negativo vira 0
                self.assertEqual(d0["total_sec"], 25 * 60)
                d1 = await tick(10 ** 9)
                self.assertEqual(d1["remaining_sec"], 25 * 60 - 120)   # no máximo 2 minutos por vez
                d2 = await tick("abc")
                self.assertEqual(d2["remaining_sec"], 25 * 60 - 120)

            asyncio.run(rodar())
        finally:
            run_server.media_mgr = original


class TestCinemaUniversalMobile(unittest.TestCase):
    """Garante retorno confiável do Cinema, rotação universal e data local em qualquer aparelho."""

    def test_android_suporta_rotacao_usuario_e_retorno_pos_recriacao(self):
        raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        manifest = open(os.path.join(raiz, "deploy", "android_app", "app", "src", "main", "AndroidManifest.xml"), encoding="utf-8").read()
        main_java = open(os.path.join(raiz, "deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java"), encoding="utf-8").read()
        bridge_java = open(os.path.join(raiz, "deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AndroidBridge.java"), encoding="utf-8").read()
        cinema_java = open(os.path.join(raiz, "deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "CinemaService.java"), encoding="utf-8").read()

        self.assertIn('android:screenOrientation="fullUser"', manifest)
        # Sem Google Play por enquanto (decisão dos pais): com USE_FULL_SCREEN_INTENT o aviso de fim do desenho
        # volta a abrir o Lumi por cima (a Play só aceitaria essa permissão declarada no Console).
        self.assertIn("USE_FULL_SCREEN_INTENT", manifest)
        self.assertIn("cinemaEventoPendente", main_java)
        self.assertIn("onPageFinished", main_java)
        self.assertIn("abrirDetalhesAppAndroid", bridge_java)
        self.assertIn("setFullScreenIntent", cinema_java)
        self.assertIn("isServidorLocalValido", cinema_java)

    def test_aviso_diario_cinema_usa_data_local_nao_utc(self):
        raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        hud = texto_hud()
        idx = hud.index("jarvis_aviso_desenho")
        trecho = hud[max(0, idx - 400):idx + 100]
        self.assertNotIn("toISOString()", trecho)
        self.assertIn("getFullYear()", trecho)


if __name__ == "__main__":
    unittest.main()

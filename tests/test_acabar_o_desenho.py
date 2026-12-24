"""
"Acabar o desenho" no Painel dos Pais: encerra de verdade, na hora, e nada reabre sozinho.
E com o vídeo passando nada emenda outra sessão: acabou, o celular volta para o Lumi.
"""
import asyncio
import sys
import types
import unittest

from microdot.test_client import TestClient

from gestao_tempo_midia import MediaTimeManager
from tests.test_hora_do_desenho import BancoMemoria, CerebroFalso


def _manager(**config):
    base = {"require_book_before_media": True, "media_daily_minutes": 25,
            "media_start_time": "00:00", "media_end_time": "23:59"}
    base.update(config)
    return MediaTimeManager(CerebroFalso(**base), database=BancoMemoria())


class TestAcabarNaHora(unittest.TestCase):
    def assertAcabou(self, mgr):
        perm = mgr.check_permission()
        self.assertFalse(perm["allowed"], perm)
        self.assertEqual(perm["reason"], "time_up", perm)
        self.assertTrue(perm["encerrado_pelos_pais"], perm)

    def test_com_o_tempo_do_dia(self):
        mgr = _manager()
        mgr.record_book_read("a")
        mgr.revoke_all_media_time()
        self.assertAcabou(mgr)

    def test_com_tempo_ganho_lendo(self):
        mgr = _manager()
        mgr.record_book_read("a")
        mgr.add_watched_seconds(25 * 60)
        mgr.record_book_read("b")
        self.assertTrue(mgr.check_permission()["allowed"])  # ganhou tempo lendo
        mgr.revoke_all_media_time()
        self.assertAcabou(mgr)

    def test_com_livro_lido_guardado(self):
        mgr = _manager()
        mgr.record_book_read("a")
        mgr.record_book_read("b")  # leu enquanto ainda tinha tempo
        mgr.revoke_all_media_time()
        self.assertAcabou(mgr)

    def test_depois_de_usar_o_bonus_e_lendo_mais(self):
        mgr = _manager()
        mgr.record_book_read("a")
        mgr.grant_bonus_minutes(15, liberar_agora=True, teto=180)
        mgr.add_watched_seconds(30 * 60)
        mgr.revoke_all_media_time()
        for livro in ("b", "c", "d"):
            mgr.record_book_read(livro)
        self.assertAcabou(mgr)

    def test_so_mais_15_dos_pais_reabre_com_15_minutos(self):
        mgr = _manager()
        mgr.record_book_read("a")
        mgr.add_watched_seconds(30 * 60)
        mgr.revoke_all_media_time()
        mgr.grant_bonus_minutes(15, liberar_agora=True, teto=180)
        perm = mgr.check_permission()
        self.assertTrue(perm["allowed"], perm)
        self.assertEqual(perm["remaining_sec"], 15 * 60)


class TestCronometroNaoEmenda(unittest.TestCase):
    def test_livro_guardado_vale_na_proxima_vez_e_nao_no_meio_do_video(self):
        mgr = _manager()
        mgr.record_book_read("a")
        mgr.record_book_read("b")
        mgr.desenho_no_ar(True)
        mgr.add_watched_seconds(mgr.check_permission()["remaining_sec"])
        aviso = mgr.check_permission()  # o cronômetro, o Painel ou a tela da criança perguntando
        self.assertEqual((aviso["allowed"], aviso["reason"]), (False, "time_up"), aviso)
        mgr.desenho_no_ar(False)  # o vídeo fechou
        perm = mgr.check_permission()  # de volta ao Lumi, a leitura vale
        self.assertTrue(perm["allowed"], perm)
        self.assertEqual(perm["remaining_sec"], 10 * 60)


class TestPeloServidor(unittest.TestCase):
    def setUp(self):
        import run_server as rs
        self.rs = rs
        self.antes = dict(rs.media_mgr._load_usage())
        self.cliente = TestClient(rs.app)
        self.chamadas = []
        falso = types.ModuleType("java")
        chamadas = self.chamadas

        class Classe:
            def __init__(self, nome):
                self.nome = nome

            def encerrarPelosPais(self):
                chamadas.append(self.nome)

        falso.jclass = Classe
        self.java_antes = sys.modules.get("java")
        sys.modules["java"] = falso

    def tearDown(self):
        self.rs.media_mgr._save_usage(self.antes)
        if self.java_antes is None:
            sys.modules.pop("java", None)
        else:
            sys.modules["java"] = self.java_antes

    def _pedir(self, metodo, rota, **corpo):
        chamada = getattr(self.cliente, metodo)
        return asyncio.run(chamada(rota, body=corpo) if metodo == "post" else chamada(rota)).json

    def test_botao_do_painel_fecha_no_celular_e_avisa_a_tela_da_crianca(self):
        seq = self.rs.REMOTE_STATE["desenho_encerrado_seq"]
        self.assertTrue(self._pedir("post", "/api/admin/media/zerar")["ok"])
        self.assertEqual(self.chamadas, ["br.com.jarviskids.os.CinemaService"])
        estado = self._pedir("get", "/api/state?leve=1")
        self.assertGreater(estado["desenho_encerrado_seq"], seq)
        aviso = self._pedir("post", "/api/media/tick", seconds=5)
        self.assertEqual((aviso["allowed"], aviso["remaining_sec"], aviso["encerrado_pelos_pais"]), (False, 0, True))

    def test_o_cronometro_avisa_que_o_video_esta_passando(self):
        mm = self.rs.media_mgr
        chaves = ("require_book_before_media", "media_daily_minutes", "media_start_time", "media_end_time",
                  "leitura_libera_sessao")
        cfg = {k: self.rs.brain.config.get(k) for k in chaves}
        self.addCleanup(self.rs.brain.config.update, cfg)
        self.addCleanup(mm.desenho_no_ar, False)
        self.rs.brain.config.update({"require_book_before_media": True, "media_daily_minutes": 25,
                                     "media_start_time": "00:00", "media_end_time": "23:59",
                                     "leitura_libera_sessao": True})
        uso = {**self.antes, "bonus_minutes": 0, "books_read": 2, "seconds_watched": 0, "pais_liberado_ate_seg": 0,
               "leitura_ate_seg": 0, "livros_desde_liberacao": 3, "sessoes_leitura": 0, "encerrado_pelos_pais": 0,
               "cycles_unlocked": 0}  # não herda o que outros testes deixaram hoje
        mm._save_usage(uso)
        self.assertTrue(self._pedir("post", "/api/media/tick", seconds=5)["allowed"])
        mm._save_usage({**uso, "seconds_watched": 25 * 60})
        self.assertFalse(mm.check_permission()["allowed"])  # é a pergunta que a tela e o Painel fazem
        self.assertFalse(self._pedir("post", "/api/media/tick", seconds=5)["allowed"])
        self.assertTrue(mm.check_permission()["allowed"])  # vídeo fechado: o livro lido vale

    def test_moedas_nao_compram_desenho_depois_de_acabar(self):
        self._pedir("post", "/api/admin/media/zerar")
        pode, motivo = self.rs._tempo_tela_pode("desenhos", 5)
        self.assertFalse(pode)
        self.assertIn("já acabou", motivo)


if __name__ == "__main__":
    unittest.main()

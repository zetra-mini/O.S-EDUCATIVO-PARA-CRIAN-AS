"""O livro lido libera a próxima sessão de desenho (antes, ler depois do tempo acabar não liberava nada)."""
import unittest

from gestao_tempo_midia import MediaTimeManager
from tests.test_hora_do_desenho import BancoMemoria, CerebroFalso


class TestLivroLiberaDesenho(unittest.TestCase):
    def novo(self, **config):
        base = {"require_book_before_media": True, "media_daily_minutes": 20}
        base.update(config)
        return MediaTimeManager(CerebroFalso(**base), database=BancoMemoria())

    def _assistir_tudo(self, mgr):
        perm = mgr.check_permission()
        mgr.add_watched_seconds(perm["remaining_sec"])

    def test_fluxo_da_crianca_ler_assistir_ler_assistir(self):
        mgr = self.novo()
        self.assertEqual(mgr.check_permission()["reason"], "need_book")  # 1º livro do dia
        mgr.record_book_read("a")
        self.assertTrue(mgr.check_permission()["allowed"])
        self._assistir_tudo(mgr)

        # acabou o tempo: Lumi pede mais um livro (e não "time_up" sem saída)
        perm = mgr.check_permission()
        self.assertEqual(perm["reason"], "need_book")
        self.assertEqual(perm["books_required"], 2)
        self.assertIn("ganhar mais 15 minutos", perm["message"])

        mgr.record_book_read("b")
        self.assertEqual(mgr.ultima_sessao_ganha_lendo, 15)
        perm = mgr.check_permission()
        self.assertTrue(perm["allowed"])
        self.assertEqual(perm["remaining_sec"], 15 * 60)

    def test_limite_de_sessoes_por_leitura_no_dia(self):
        mgr = self.novo(leitura_sessoes_max_dia=1)
        mgr.record_book_read("a")
        self._assistir_tudo(mgr)
        mgr.record_book_read("b")  # ganha a 1ª (e única) sessão por leitura
        self._assistir_tudo(mgr)
        perm = mgr.check_permission()
        self.assertEqual(perm["reason"], "time_up")
        mgr.record_book_read("c")
        mgr.record_book_read("d")
        self.assertFalse(mgr.check_permission()["allowed"])

    def test_fora_do_horario_ler_nao_libera(self):
        mgr = self.novo()
        mgr.record_book_read("a")
        self._assistir_tudo(mgr)
        mgr.brain.config.update({"media_start_time": "00:00", "media_end_time": "00:01"})
        mgr.record_book_read("b")
        self.assertEqual(mgr.ultima_sessao_ganha_lendo, 0)
        self.assertFalse(mgr.check_permission()["allowed"])

    def test_pais_podem_desligar(self):
        mgr = self.novo(leitura_libera_sessao=False)
        mgr.record_book_read("a")
        self._assistir_tudo(mgr)
        self.assertEqual(mgr.check_permission()["reason"], "time_up")
        mgr.record_book_read("b")
        self.assertFalse(mgr.check_permission()["allowed"])

    def test_livro_lido_com_tempo_sobrando_nao_soma_minutos(self):
        mgr = self.novo()
        mgr.record_book_read("a")
        mgr.record_book_read("b")
        self.assertEqual(mgr.ultima_sessao_ganha_lendo, 0)
        self.assertEqual(mgr.check_permission()["remaining_sec"], 20 * 60)


if __name__ == "__main__":
    unittest.main()

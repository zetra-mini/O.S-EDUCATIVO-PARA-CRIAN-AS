"""
Livro lido libera desenho (em qualquer horário, se os pais deixarem):
1 livro → poucos minutos; acabou e quer mais → mais livros (1, 2, 3...) até o limite; máximo de vezes por dia.
"""
import datetime
import unittest

from gestao_tempo_midia import MediaTimeManager
from tests.test_hora_do_desenho import BancoMemoria, CerebroFalso


def _janela_fora():
    agora = datetime.datetime.now()
    return (agora + datetime.timedelta(hours=2)).strftime("%H:%M"), (agora + datetime.timedelta(hours=3)).strftime("%H:%M")


class TestLivroLiberaDesenho(unittest.TestCase):
    def novo(self, fora=False, **config):
        base = {"require_book_before_media": True, "media_daily_minutes": 20}
        if fora:
            ini, fim = _janela_fora()
            base.update(media_start_time=ini, media_end_time=fim)
        base.update(config)
        return MediaTimeManager(CerebroFalso(**base), database=BancoMemoria())

    def _assistir_tudo(self, mgr):
        perm = mgr.check_permission()
        mgr.add_watched_seconds(perm["remaining_sec"])

    def test_no_horario_ler_assistir_ler_assistir(self):
        mgr = self.novo()
        self.assertEqual(mgr.check_permission()["reason"], "need_book")  # 1º livro abre a sessão do dia
        mgr.record_book_read("a")
        self.assertEqual(mgr.ultima_sessao_ganha_lendo, 0)  # esse livro abriu a sessão normal
        self.assertEqual(mgr.check_permission()["remaining_sec"], 20 * 60)
        self._assistir_tudo(mgr)

        perm = mgr.check_permission()  # acabou: ler 1 livro dá mais 10 min
        self.assertEqual((perm["reason"], perm["via_leitura"]), ("need_book", True))
        self.assertIn("Leia 1 livrinho para ganhar 10 minutos", perm["message"])
        mgr.record_book_read("b")
        self.assertEqual(mgr.ultima_sessao_ganha_lendo, 10)
        self.assertEqual(mgr.check_permission()["remaining_sec"], 10 * 60)

    def test_fora_do_horario_quantidade_de_livros_aumenta(self):
        mgr = self.novo(fora=True)
        perm = mgr.check_permission()
        self.assertEqual((perm["reason"], perm["via_leitura"]), ("need_book", True))
        self.assertIn("não é o horário do desenho", perm["message"])

        mgr.record_book_read("a")                 # 1 livro → 10 min
        self.assertEqual(mgr.check_permission()["remaining_sec"], 10 * 60)
        self._assistir_tudo(mgr)

        self.assertIn("Leia 2 livrinhos", mgr.check_permission()["message"])
        mgr.record_book_read("b")
        self.assertFalse(mgr.check_permission()["allowed"])  # 1 de 2
        mgr.record_book_read("c")
        self.assertEqual(mgr.check_permission()["remaining_sec"], 10 * 60)
        self._assistir_tudo(mgr)

        self.assertIn("Leia 3 livrinhos", mgr.check_permission()["message"])
        for x in "def":
            mgr.record_book_read(x)
        self.assertTrue(mgr.check_permission()["allowed"])
        self._assistir_tudo(mgr)
        # 3 vezes hoje (padrão): acabou, espera o horário
        self.assertEqual(mgr.check_permission()["reason"], "outside_schedule")

    def test_fora_do_horario_nao_usa_o_tempo_do_dia(self):
        mgr = self.novo(fora=True, media_daily_minutes=60)
        mgr.record_book_read("a")
        self.assertEqual(mgr.check_permission()["remaining_sec"], 10 * 60)  # só os 10 da leitura

    def test_limite_de_livros_por_vez_e_passo(self):
        mgr = self.novo(fora=True, book_difficulty_step=2, leitura_livros_max=3, leitura_sessoes_max_dia=5)
        mgr.record_book_read("a")
        self._assistir_tudo(mgr)
        self.assertIn("Leia 3 livrinhos", mgr.check_permission()["message"])  # 1 + 2
        for x in "bcd":
            mgr.record_book_read(x)
        self._assistir_tudo(mgr)
        self.assertIn("Leia 3 livrinhos", mgr.check_permission()["message"])  # não passa do limite (3)

    def test_minutos_configuraveis_e_maximo_de_vezes(self):
        mgr = self.novo(fora=True, leitura_sessao_minutos=5, leitura_sessoes_max_dia=1)
        mgr.record_book_read("a")
        self.assertEqual(mgr.check_permission()["remaining_sec"], 5 * 60)
        self._assistir_tudo(mgr)
        self.assertEqual(mgr.check_permission()["reason"], "outside_schedule")

    def test_pais_desligam_fora_do_horario_ou_tudo(self):
        self.assertEqual(self.novo(fora=True, leitura_fora_do_horario=False).check_permission()["reason"], "outside_schedule")
        mgr = self.novo(leitura_libera_sessao=False)
        mgr.record_book_read("a")
        self._assistir_tudo(mgr)
        self.assertEqual(mgr.check_permission()["reason"], "time_up")

    def test_livro_extra_com_tempo_sobrando_conta_para_a_proxima(self):
        mgr = self.novo()
        mgr.record_book_read("a")
        mgr.record_book_read("b")  # leu mais um enquanto ainda tinha tempo
        self.assertEqual(mgr.ultima_sessao_ganha_lendo, 0)
        self._assistir_tudo(mgr)
        perm = mgr.check_permission()  # o livro "b" já conta: libera sem pedir outro
        self.assertTrue(perm["allowed"], perm)
        self.assertEqual(perm["remaining_sec"], 10 * 60)

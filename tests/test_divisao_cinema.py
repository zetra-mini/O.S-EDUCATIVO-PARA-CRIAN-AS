"""Liberação dividida: os pais escolhem dividir o tempo entre YouTube Kids e Netflix ou alternar um app por vez."""
import unittest

from gestao_tempo_midia import MediaTimeManager
from tests.test_hora_do_desenho import BancoMemoria, CerebroFalso


class TestDivisaoCinema(unittest.TestCase):
    def novo(self, modo, **config):
        base = {"media_daily_minutes": 20, "cinema_divisao": modo}
        base.update(config)
        return MediaTimeManager(CerebroFalso(**base), database=BancoMemoria())

    def assistir(self, mgr, segundos):
        mgr.add_watched_seconds(segundos)
        mgr.registrar_uso_servico(segundos)
        return mgr.aplicar_divisao(mgr.check_permission())

    def test_livre_nao_muda_nada(self):
        mgr = self.novo("livre")
        info = mgr.divisao_cinema()
        self.assertEqual(sorted(info["permitidos"]), ["netflix", "youtube"])
        self.assertEqual(mgr.escolher_servico_cinema("youtube")["remaining_sec"], 20 * 60)
        self.assertEqual(self.assistir(mgr, 15 * 60)["remaining_sec"], 5 * 60)

    def test_dividir_metade_para_cada(self):
        mgr = self.novo("dividir")
        res = mgr.escolher_servico_cinema("youtube")
        self.assertEqual(res["remaining_sec"], 10 * 60)          # metade dos 20 min
        self.assertEqual(self.assistir(mgr, 6 * 60)["remaining_sec"], 4 * 60)
        fim = self.assistir(mgr, 4 * 60)                          # acabou a parte do YouTube
        self.assertFalse(fim["allowed"])
        self.assertEqual(fim["reason"], "servico_esgotado")
        self.assertIn("Netflix", fim["message"])
        self.assertTrue(mgr.check_permission()["allowed"])        # ainda tem tempo no dia
        self.assertEqual(mgr.divisao_cinema()["permitidos"], ["netflix"])
        bloq = mgr.escolher_servico_cinema("youtube")
        self.assertFalse(bloq["ok"])
        self.assertEqual(mgr.escolher_servico_cinema("netflix")["remaining_sec"], 10 * 60)

    def test_alternar_cada_liberacao_um_app(self):
        mgr = self.novo("alternar")
        self.assertEqual(len(mgr.divisao_cinema()["permitidos"]), 2)   # primeira do dia: escolhe
        self.assertEqual(mgr.escolher_servico_cinema("youtube")["remaining_sec"], 20 * 60)
        self.assertEqual(mgr.divisao_cinema()["permitidos"], ["youtube"])
        self.assertFalse(mgr.escolher_servico_cinema("netflix")["ok"])  # nesta liberação é o YouTube
        self.assistir(mgr, 20 * 60)
        self.assertFalse(mgr.check_permission()["allowed"])
        mgr.grant_bonus_minutes(15)                                     # nova liberação: +15 dos pais
        info = mgr.divisao_cinema()
        self.assertEqual(info["permitidos"], ["netflix"])                # agora é a vez da Netflix
        self.assertIn("Netflix", info["mensagem"])
        self.assertFalse(mgr.escolher_servico_cinema("youtube")["ok"])
        self.assertEqual(mgr.escolher_servico_cinema("netflix")["remaining_sec"], 15 * 60)

    def test_sem_o_outro_app_vale_tudo_para_um(self):
        mgr = self.novo("dividir")
        res = mgr.escolher_servico_cinema("youtube", outro_disponivel=False)
        self.assertEqual(res["remaining_sec"], 20 * 60)
        self.assertEqual(self.assistir(mgr, 15 * 60)["remaining_sec"], 5 * 60)

    def test_um_app_desligado_pelos_pais_nao_divide(self):
        mgr = self.novo("dividir", cinema_netflix=False)
        self.assertEqual(mgr.divisao_cinema()["permitidos"], ["youtube"])
        self.assertEqual(mgr.escolher_servico_cinema("youtube")["remaining_sec"], 20 * 60)
        self.assertFalse(mgr.escolher_servico_cinema("netflix")["ok"])

    def test_alternar_limpa_em_uso_na_nova_liberacao(self):
        mgr = self.novo("alternar")
        mgr.escolher_servico_cinema("youtube")
        self.assistir(mgr, 20 * 60)
        mgr.grant_bonus_minutes(15)
        mgr.divisao_cinema()
        self.assertEqual(mgr._divisao_ler()["em_uso"], "")

    def test_alternar_com_o_app_ligado_de_novo_a_crianca_escolhe_outra_vez(self):
        """O YouTube foi desligado e ligado de novo no meio da liberação: antes ele só voltava na próxima."""
        mgr = self.novo("alternar", cinema_youtube=False)
        self.assertTrue(mgr.escolher_servico_cinema("netflix")["ok"])          # só tinha a Netflix
        self.assertEqual(mgr.divisao_cinema()["permitidos"], ["netflix"])
        mgr.brain.config["cinema_youtube"] = True                              # os pais ligaram de novo
        self.assertEqual(sorted(mgr.divisao_cinema()["permitidos"]), ["netflix", "youtube"])
        self.assertTrue(mgr.escolher_servico_cinema("youtube")["ok"])
        # agora escolheu entre os dois: nesta liberação é o YouTube, e desligar e ligar o outro não muda isso
        for netflix in (True, False, True):
            mgr.brain.config["cinema_netflix"] = netflix
            self.assertEqual(mgr.divisao_cinema()["permitidos"], ["youtube"])

    def test_alternar_continua_alternando_depois_de_ligar_o_app_de_novo(self):
        mgr = self.novo("alternar", cinema_youtube=False)
        mgr.escolher_servico_cinema("netflix")
        self.assistir(mgr, 10 * 60)
        mgr.brain.config["cinema_youtube"] = True
        self.assertEqual(len(mgr.divisao_cinema()["permitidos"]), 2)
        self.assistir(mgr, 10 * 60)
        self.assertFalse(mgr.check_permission()["allowed"])
        mgr.grant_bonus_minutes(15)                                             # liberação nova
        self.assertEqual(mgr.divisao_cinema()["permitidos"], ["youtube"])       # a última foi a Netflix


if __name__ == "__main__":
    unittest.main()

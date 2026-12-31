"""Brincar e Números com duas páginas cheias (6 + 6) e as lixeiras explicando quem é quem."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402
import os
import re
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def ler(*p):
    with open(os.path.join(RAIZ, *p), encoding="utf-8") as f:
        return f.read()


MENU = ler("static", "mobile", "jogos_dados.js")
NOVOS = ler("static", "mobile", "kid_brincar.js")


def itens_da_secao(sec):
    bloco = re.search(r"\{ id: '" + sec + r"'.*?itens: \[(.*?)\] \}", MENU, re.S).group(1)
    itens = re.findall(r"\{ id: '([a-z_0-9]+)'([^}]*)\}", bloco)
    # `novo: true` são os jogos por idade (docs/JOGOS_POR_IDADE.md): só aparecem na faixa deles,
    # então não contam nas páginas que já existiam
    return [i for i, resto in itens if "avancado: true" not in resto and "novo: true" not in resto]


class TestPaginasCheias(unittest.TestCase):
    def test_brincar_desenhos_e_apps_na_primeira_pagina(self):
        itens = itens_da_secao("brincar")
        self.assertEqual(len(itens), 12)  # 6 + 6: a segunda página fica completa
        self.assertIn("cinema", itens[:6])
        self.assertIn("meus_apps", itens[:6])

    def test_numeros_com_paginas_cheias(self):
        # 12 de números + 6 de lógica (kid_jogos_logica.js) = 3 páginas cheias
        self.assertEqual(len(itens_da_secao("numeros")), 18)

    def test_os_10_jogos_novos_registrados_e_no_menu(self):
        novos = ["toupeira", "pescaria", "ovo_surpresa", "lava_jato", "orquestra",
                 "trilha_sapo", "lanche_bichos", "trenzinho", "liga_pontos", "memoria_numeros"]
        for j in novos:
            self.assertIn(f"K.registrar('{j}'", NOVOS, j)
            self.assertIn(f"kid: '{j}'", MENU, j)
        hud = texto_hud()
        self.assertLess(hud.index("/static/mobile/kid_games_mais.js"), hud.index("/static/mobile/kid_brincar.js"))
        self.assertIn("/static/mobile/kid_brincar.js", ler("static", "sw.js"))

    def test_emojis_aparecem_em_android_antigo(self):
        # nada da versão 12+ de emoji (ex.: 🪣 balde, 🫧 bolhas, 🪙 moeda)
        self.assertFalse([c for c in NOVOS if ord(c) >= 0x1FA70])


class TestLixeiras(unittest.TestCase):
    def test_lixeiras_dizem_o_material_e_explicam(self):
        g = ler("static", "mobile", "kid_games_mais.js")
        for material in ("Papel", "Plástico", "Metal", "Vidro", "Orgânico"):
            self.assertIn(f"t: '{material}'", g)
        self.assertIn("Vamos conhecer as lixeiras!", g)
        self.assertIn("viram adubo", g)
        self.assertIn("dicaErro:", g)
        self.assertIn("atual.dicaErro", ler("static", "mobile", "kid_games.js"))


if __name__ == "__main__":
    unittest.main()

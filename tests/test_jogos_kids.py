"""Os jogos refeitos para 4 anos (kid_jogos_classicos.js) usam arquivos e rotas que existem."""
import os
import re
import sys
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)


def ler(*partes):
    with open(os.path.join(RAIZ, *partes), encoding="utf-8") as f:
        return f.read()


class TestJogosClassicosKids(unittest.TestCase):
    def setUp(self):
        self.js = ler("static", "mobile", "kid_jogos_classicos.js")

    def test_figuras_dos_dinos_existem(self):
        bloco = self.js[self.js.index("const DINOS = ["):self.js.index("const RODADAS_DINO")]
        ids = re.findall(r"id: '([a-z]+)'", bloco)
        self.assertGreaterEqual(len(ids), 4)
        for dino in ids:
            caminho = os.path.join(RAIZ, "static", "images", "dinossauros", "recorte", f"{dino}.webp")
            self.assertTrue(os.path.isfile(caminho), caminho)

    def test_missoes_do_limpinho_existem_no_servidor(self):
        from higiene_pessoal import hygiene_mgr

        do_servidor = {m["id"] for m in hygiene_mgr.obter_missoes()}
        bloco = self.js[self.js.index("const MISSOES = ["):self.js.index("K.registrar('higiene'")]
        do_jogo = set(re.findall(r"id: '([a-z_]+)', nome:", bloco))
        self.assertEqual(do_jogo, do_servidor)

    def test_rotas_usadas_existem(self):
        servidor = ler("run_server.py")
        for rota in ("/api/livros", "/api/book-finished", "/api/higiene/concluir", "/api/pet/brincar"):
            self.assertIn(f'"{rota}"', servidor, rota)

    def test_ordem_dos_scripts_no_hud(self):
        hud = ler("templates", "hud_jarvis.html")
        posicoes = [hud.index(f"/static/mobile/{nome}.js") for nome in ("kid_games", "kid_jogos_classicos", "kid_app_shell")]
        self.assertEqual(posicoes, sorted(posicoes))

    def test_jogos_ligados_no_app(self):
        shell = ler("static", "mobile", "kid_app_shell.js")
        for kid in ("historias", "higiene", "relogio", "dinos", "corrida"):
            self.assertIn(f"K.registrar('{kid}'", self.js)
            self.assertIn(f"kid: '{kid}'", shell)

    def test_historias_evita_clique_ao_arrastar_e_voltar_fecha_modal(self):
        shell = ler("static", "mobile", "kid_app_shell.js")
        self.assertIn("if (arrastou)", self.js)
        self.assertIn("entradaModal", shell)


if __name__ == "__main__":
    unittest.main()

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

    def test_todos_os_jogos_4anos_registrados_sem_duplicacao_e_de_novo_seguro(self):
        g1 = ler("static", "mobile", "kid_games.js")
        g3 = ler("static", "mobile", "kid_games_mais.js")
        shell = ler("static", "mobile", "kid_app_shell.js")
        reg1 = set(re.findall(r"JOGOS\.([a-z0-9_]+)\s*=", g1))
        reg2 = set(re.findall(r"K\.registrar\('([a-z0-9_]+)'", self.js))
        reg3 = set(re.findall(r"K\.registrar\('([a-z0-9_]+)'", g3))
        reg4 = set(re.findall(r"K\.registrar\('([a-z0-9_]+)'", ler("static", "mobile", "kid_xadrez.js")))
        self.assertEqual((reg1 & reg2) | (reg1 & reg3) | (reg2 & reg3) | (reg4 & (reg1 | reg2 | reg3)), set())
        usados = set(re.findall(r"kid:\s*'([a-z0-9_]+)'", shell))
        self.assertEqual(usados - (reg1 | reg2 | reg3 | reg4), set())
        # deNovo nao deve fechar e reabrir o modal no mesmo tick
        self.assertNotIn("chamar('voltarTelaModal'); K.abrir(", g3)

    def test_css_compativel_com_webview_antigo_sem_inset_solto(self):
        # WebViews Android 9/10 (Chromium <= 86) ignoram a propriedade 'inset:';
        # usar sempre top/right/bottom/left explicitos (exceto em @supports).
        for partes in (
            ("templates", "hud_jarvis.html"),
            ("static", "css", "mobile_kids_4anos.css"),
            ("static", "mobile", "kid_app_shell.css"),
            ("static", "mobile", "kid_games.css"),
            ("static", "mobile", "kid_games_mais.css"),
        ):
            for num, linha in enumerate(ler(*partes).splitlines(), 1):
                if "@supports" in linha:
                    continue
                self.assertIsNone(
                    re.search(r"\binset\s*:", linha),
                    f"Use top/right/bottom/left em vez de inset: em {'/'.join(partes)}:{num}",
                )

    def test_hud_ativa_classe_kid_app_no_head_sem_fouc(self):
        hud = ler("templates", "hud_jarvis.html")
        head = hud[:hud.index("</head>")]
        self.assertIn("classList.add('kid-app')", head)


if __name__ == "__main__":
    unittest.main()


class TestXadrezKids(unittest.TestCase):
    def test_xadrez_registrado_e_carregado_na_ordem(self):
        js = ler("static", "mobile", "kid_xadrez.js")
        for jogo in ("xadrez", "xadrez_pecas", "xadrez_quiz", "xadrez_andar", "xadrez_pegar"):
            self.assertIn(f"K.registrar('{jogo}'", js)
        hud = ler("templates", "hud_jarvis.html")
        ordem = [hud.index(f"/static/mobile/{n}.js") for n in ("kid_games", "kid_games_mais", "kid_xadrez", "kid_app_shell")]
        self.assertEqual(ordem, sorted(ordem))
        self.assertIn("/static/mobile/kid_xadrez.js", ler("static", "sw.js"))

    def test_xadrez_css_sem_has_para_webview_antigo(self):
        self.assertNotIn(":has(", ler("static", "mobile", "kid_xadrez.css"))


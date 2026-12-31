"""Os jogos refeitos para 4 anos (kid_jogos_classicos.js) usam arquivos e rotas que existem."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402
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
        hud = texto_hud()
        posicoes = [hud.index(f"/static/mobile/{nome}.js") for nome in ("kid_games", "kid_jogos_classicos", "kid_app_shell")]
        self.assertEqual(posicoes, sorted(posicoes))

    def test_jogos_ligados_no_app(self):
        menu = ler("static", "mobile", "jogos_dados.js")
        for kid in ("historias", "higiene", "relogio", "dinos", "corrida"):
            self.assertIn(f"K.registrar('{kid}'", self.js)
            self.assertIn(f"kid: '{kid}'", menu)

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
        reg5 = set(re.findall(r"K\.registrar\('([a-z0-9_]+)'", ler("static", "mobile", "kid_apps.js")))
        reg6 = set(re.findall(r"K\.registrar\('([a-z0-9_]+)'", ler("static", "mobile", "kid_brincar.js")))
        reg7 = set(re.findall(r"K\.registrar\('([a-z0-9_]+)'", ler("static", "mobile", "kid_jogos_logica.js")))
        self.assertEqual(
            (reg1 & reg2) | (reg1 & reg3) | (reg2 & reg3)
            | (reg4 & (reg1 | reg2 | reg3))
            | (reg5 & (reg1 | reg2 | reg3 | reg4))
            | (reg6 & (reg1 | reg2 | reg3 | reg4 | reg5))
            | (reg7 & (reg1 | reg2 | reg3 | reg4 | reg5 | reg6)),
            set(),
        )
        usados = set(re.findall(r"kid:\s*'([a-z0-9_]+)'", shell))
        self.assertEqual(usados - (reg1 | reg2 | reg3 | reg4 | reg5 | reg6 | reg7), set())
        # deNovo nao deve fechar e reabrir o modal no mesmo tick
        self.assertNotIn("chamar('voltarTelaModal'); K.abrir(", g3)

    def test_css_compativel_com_webview_antigo_sem_inset_solto(self):
        # WebViews Android 9/10 (Chromium <= 86) ignoram a propriedade 'inset:';
        # usar sempre top/right/bottom/left explicitos (exceto em @supports).
        for partes in (
            ("templates", "hud_jarvis.html"),
            ("static", "mobile", "hud_principal.js"),
            ("static", "mobile", "hud_telas_grandes.js"),
            ("static", "css", "mobile_kids_4anos.css"),
            ("static", "mobile", "kid_app_shell.css"),
            ("static", "mobile", "kid_games.css"),
            ("static", "mobile", "kid_games_mais.css"),
            ("static", "mobile", "kid_xadrez.css"),
            ("static", "mobile", "kid_apps.css"),
        ):
            for num, linha in enumerate(ler(*partes).splitlines(), 1):
                if "@supports" in linha:
                    continue
                self.assertIsNone(
                    re.search(r"\binset\s*:", linha),
                    f"Use top/right/bottom/left em vez de inset: em {'/'.join(partes)}:{num}",
                )

    def test_hud_ativa_classe_kid_app_no_head_sem_fouc(self):
        hud = texto_hud()
        head = hud[:hud.index("</head>")]
        self.assertIn("classList.add('kid-app')", head)


if __name__ == "__main__":
    unittest.main()


class TestXadrezKids(unittest.TestCase):
    def test_xadrez_registrado_e_carregado_na_ordem(self):
        js = ler("static", "mobile", "kid_xadrez.js")
        for jogo in ("xadrez", "xadrez_pecas", "xadrez_quiz", "xadrez_andar", "xadrez_pegar"):
            self.assertIn(f"K.registrar('{jogo}'", js)
        hud = texto_hud()
        ordem = [hud.index(f"/static/mobile/{n}.js") for n in ("kid_games", "kid_games_mais", "kid_xadrez", "kid_app_shell")]
        self.assertEqual(ordem, sorted(ordem))
        self.assertIn("/static/mobile/kid_xadrez.js", ler("static", "sw.js"))

    def test_xadrez_css_sem_has_para_webview_antigo(self):
        self.assertNotIn(":has(", ler("static", "mobile", "kid_xadrez.css"))

    def test_xadrez_sem_settimeout_solto_e_ligado_a_voz(self):
        js = ler("static", "mobile", "kid_xadrez.js")
        self.assertNotIn("setTimeout(", js)
        self.assertIn("openChessAcademyGame: 'xadrez'", ler("static", "mobile", "kid_app_shell.js"))
        # Modo 👑 Peças permite movimentar a peça livremente no tabuleiro
        bloco_pecas = js[js.index("K.registrar('xadrez_pecas'"):js.index("K.registrar('xadrez_quiz'")]
        self.assertIn("querySelector('.kx-tab').addEventListener('click'", bloco_pecas)
        self.assertIn("pecaNoTabuleiro = 'rainha'", bloco_pecas)


class TestVozAndroidUniversal(unittest.TestCase):
    def test_android_manifest_declara_queries_de_reconhecimento_de_voz(self):
        manifest = ler("deploy", "android_app", "app", "src", "main", "AndroidManifest.xml")
        self.assertIn("android.speech.RecognitionService", manifest)
        self.assertIn("android.speech.action.RECOGNIZE_SPEECH", manifest)

    def test_main_activity_solicita_record_audio_antes_do_speech_recognizer(self):
        java = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
        self.assertIn("PERMISSION_SPEECH_CODE", java)
        self.assertIn("EXTRA_CALLING_PACKAGE", java)
        self.assertIn("__onAndroidSpeechPermissionPending", java)
        self.assertIn("__onAndroidSpeechReady", java)
        idx_perm = java.index("checkSelfPermission(Manifest.permission.RECORD_AUDIO)")
        idx_start = java.index("nativeSpeechRecognizer.startListening(")
        self.assertLess(idx_perm, idx_start)

    def test_hud_prioriza_speech_nativo_android_e_evita_conflito_getusermedia(self):
        hud = texto_hud()
        self.assertIn("let startedNativeSpeech = false;", hud)
        self.assertIn("if (!startedNativeSpeech) {", hud)
        idx_native = hud.index("window.JarvisAndroidBridge.startNativeSpeechRecognition()")
        idx_gum = hud.index("if (!startedNativeSpeech) {")
        self.assertLess(idx_native, idx_gum)




class TestInicioRoboEFases(unittest.TestCase):
    def test_inicio_tem_bateria_missoes_e_cuidados_em_segunda_tela(self):
        shell = ler("static", "mobile", "kid_app_shell.js")
        for trecho in ("kid-bateria", "kid-page-cuidar", "abrirCuidar", "carregarRobo", "polirRobo", "'Carregar'", "'Polir'"):
            self.assertIn(trecho, shell)
        # cuidados de robô (não de gente) e a tela inicial sem os círculos
        # O robô carrega e é polido; "Comer" e "Banho" só valem para os bichinhos (gatinho, dino, unicórnio)
        self.assertIn("{ id: 'alimentacao', emoji: '🔋', nome: 'Carregar'", shell)
        self.assertIn("CUIDADO_BICHO = { alimentacao: { emoji: '🍎', nome: 'Comer' }", shell)
        self.assertNotIn("palco.insertBefore(cuidados", shell)

    def test_moeda_sem_emoji_em_android_antigo(self):
        shell = ler("static", "mobile", "kid_app_shell.js")
        self.assertIn("corrigirMoedaSemEmoji", shell)
        loja = ler("static", "mobile", "kid_games_mais.js")
        trecho_loja = loja[loja.index("K.registrar('loja'"):]
        self.assertNotIn("🪙", trecho_loja)

    def test_fases_no_motor_e_nos_jogos(self):
        motor = ler("static", "mobile", "kid_games.js")
        self.assertIn("function lerFase", motor)
        self.assertIn("def.rodada(rodada, nivel)", motor)
        mais = ler("static", "mobile", "kid_games_mais.js")
        for jogo in ("FALA_FASES", "INGLES_FASES", "INICIAIS_FASES", "FAIXA_NUM", "MOLDES", "FASES_MEM"):
            self.assertIn(jogo, mais)
        self.assertGreaterEqual(motor.count("fases: "), 5)

    def test_mais_livros_com_desenho_por_pagina(self):
        import biblioteca_livros as b
        livros = b.DEFAULT_DEVELOPMENT_BOOKS
        self.assertGreaterEqual(len(livros), 16)
        self.assertEqual(len({l["id"] for l in livros}), len(livros))
        for l in livros:
            for pg in l["pages"]:
                self.assertTrue(pg["text"] and pg["word"])

    def test_android_desenha_ate_o_entalhe_da_camera(self):
        java = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
        self.assertIn("LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES", java)
        self.assertIn("--kid-safe-t", java)


class TestMissoesNumerosLoja(unittest.TestCase):
    def test_missoes_de_4_anos_e_aviso_de_missao_nova(self):
        mais = ler("static", "mobile", "kid_games_mais.js")
        self.assertIn("K.registrar('missoes'", mais)
        self.assertIn("/api/missoes/cumprir", mais)
        shell = ler("static", "mobile", "kid_app_shell.js")
        for t in ("abrirModalMissoesHeroi: 'missoes'", "conferirMissoesNovas", "kid-aviso-missao", "jk_missoes_vistas"):
            self.assertIn(t, shell)

    def test_jogos_de_numeros_com_jeitos_diferentes(self):
        mais = ler("static", "mobile", "kid_games_mais.js")
        for jogo in ("balao_num", "cesta", "ordem"):
            self.assertIn(f"K.registrar('{jogo}'", mais)
        menu = ler("static", "mobile", "jogos_dados.js")
        bloco = menu[menu.index("id: 'numeros', nome"):menu.index("id: 'descobrir'")]
        for kid in ("contar", "balao_num", "cesta", "ordem", "xadrez"):
            self.assertIn(f"kid: '{kid}'", bloco)
        self.assertNotIn("kid: 'mais_menos'", bloco)
        self.assertIn("aoMontar", ler("static", "mobile", "kid_games.js"))

    def test_cobrinha_tem_fase_de_um_passo_por_toque(self):
        mais = ler("static", "mobile", "kid_games_mais.js")
        self.assertIn("FASES_COBRA", mais)
        self.assertIn("passo: true", mais)

    def test_tirar_roupa_do_jarvis(self):
        self.assertIn("kg-tirar-tudo", ler("static", "mobile", "kid_games_mais.js"))
        self.assertIn("kid-tirar-roupa", ler("static", "mobile", "kid_app_shell.js"))
        self.assertIn("/api/pet/acessorio/desequipar", ler("static", "mobile", "kid_app_shell.js"))


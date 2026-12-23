"""Testes do controle parental de apps instalados no Android com temporizador por app."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402

import datetime
import os
import sys
import tempfile
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)

from banco_dados import DatabaseManager
from controle_apps_android import AndroidAppsManager


def ler(*partes):
    with open(os.path.join(RAIZ, *partes), encoding="utf-8") as f:
        return f.read()


class _FakeMediaMgr:
    def __init__(self, livros=0):
        self.livros = livros

    def get_books_read_today(self):
        return self.livros


class _FakeBrain:
    name = "Lucas"
    config = {}


class TestControleAppsAndroid(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmpdir.name, "test_apps.db")
        self.db = DatabaseManager(self.db_path)
        self.media = _FakeMediaMgr(livros=0)
        self.mgr = AndroidAppsManager(_FakeBrain(), self.media, database=self.db)

    def tearDown(self):
        self.db._running = False
        try:
            self.db._worker_thread.join(timeout=2)
        except Exception:
            pass
        self.tmpdir.cleanup()

    def test_validacao_pacote_horario_icone_e_limite(self):
        with self.assertRaises(ValueError):
            self.mgr.salvar_app("pacote_invalido", "Teste")
        with self.assertRaises(ValueError):
            self.mgr.salvar_app("br.com.jarviskids.os", "Jarvis")
        with self.assertRaises(ValueError):
            self.mgr.salvar_app("com.duolingo", "Duolingo", horario_inicio="14:00", horario_fim="")
        with self.assertRaises(ValueError):
            self.mgr.salvar_app("com.duolingo", "Duolingo", horario_inicio="25:99", horario_fim="20:00")

        app = self.mgr.salvar_app(
            "com.duolingo",
            "Duolingo",
            icone="javascript:alert(1)",
            limite_minutos=999,
        )
        self.assertEqual(app["icone"], "")
        self.assertEqual(app["limite_minutos"], 240)

    def test_temporizador_individual_por_app_e_bonus_e_trava(self):
        self.mgr.salvar_app("com.jogo.um", "Jogo Um", limite_minutos=10)
        self.mgr.salvar_app("com.jogo.dois", "Jogo Dois", limite_minutos=20)

        # Consome 10 min (600s) do Jogo Um em ticks de 120s
        for _ in range(5):
            perm = self.mgr.registrar_uso("com.jogo.um", 120)
        self.assertFalse(perm["allowed"])
        self.assertEqual(perm["reason"], "time_up")
        self.assertEqual(perm["remaining_sec"], 0)

        # Jogo Dois continua intacto com 20 min (1200s)
        perm2 = self.mgr.verificar_permissao("com.jogo.dois")
        self.assertTrue(perm2["allowed"])
        self.assertEqual(perm2["remaining_sec"], 1200)

        # Bônus de +15m desbloqueia o Jogo Um
        bonus = self.mgr.conceder_bonus("com.jogo.um", 15)
        self.assertTrue(bonus["allowed"])
        self.assertEqual(bonus["remaining_sec"], 15 * 60)

        # Travar hoje bloqueia imediatamente
        travado = self.mgr.travar_app_hoje("com.jogo.um")
        self.assertFalse(travado["allowed"])
        self.assertEqual(travado["reason"], "blocked")

        # Destravar zerando uso libera o limite diário cheio
        destravado = self.mgr.destravar_app_hoje("com.jogo.um", zerar_uso=True)
        self.assertTrue(destravado["allowed"])
        self.assertEqual(destravado["remaining_sec"], 10 * 60)

    def test_janela_de_horario_e_exigencia_de_livro(self):
        self.mgr.salvar_app(
            "com.minecraft.kids",
            "Minecraft",
            limite_minutos=30,
            horario_inicio="14:00",
            horario_fim="18:00",
            exigir_livro=True,
        )
        # Sem livro lido hoje -> need_book
        p1 = self.mgr.verificar_permissao("com.minecraft.kids", agora=datetime.time(15, 0))
        self.assertFalse(p1["allowed"])
        self.assertEqual(p1["reason"], "need_book")

        # Leu 1 livro, mas fora do horário -> outside_schedule
        self.media.livros = 1
        p2 = self.mgr.verificar_permissao("com.minecraft.kids", agora=datetime.time(21, 0))
        self.assertFalse(p2["allowed"])
        self.assertEqual(p2["reason"], "outside_schedule")
        self.assertEqual(p2["schedule"], "14:00 às 18:00")

        # Dentro do horário -> liberado
        p3 = self.mgr.verificar_permissao("com.minecraft.kids", agora=datetime.time(15, 30))
        self.assertTrue(p3["allowed"])
        self.assertEqual(p3["remaining_sec"], 1800)

        # Perto do fim do horário: a conta mostra o que falta para fechar, não os 30 min do app
        p4 = self.mgr.verificar_permissao("com.minecraft.kids", agora=datetime.time(17, 50))
        self.assertEqual(p4["remaining_sec"], 600)

        # Remover retira da lista da criança e dos pacotes liberados
        self.mgr.remover_app("com.minecraft.kids")
        self.assertEqual(self.mgr.listar_apps_crianca(), [])
        self.assertEqual(self.mgr.pacotes_liberados(), [])


class TestIntegracaoAppsAndroid(unittest.TestCase):
    def test_rotas_admin_apps_protegidas_por_autenticacao(self):
        srv = ler("run_server.py")
        rotas_admin = (
            "/api/admin/apps",
            "/api/admin/apps/salvar",
            "/api/admin/apps/remover",
            "/api/admin/apps/bonus",
            "/api/admin/apps/travar",
            "/api/admin/apps/destravar",
        )
        for rota in rotas_admin:
            idx = srv.index(f'"{rota}"')
            bloco = srv[idx:idx + 350]
            self.assertIn("esta_autenticado_admin(request)", bloco, rota)
        self.assertIn('"/api/apps/permitidos"', srv)
        self.assertIn('"/api/apps/tick"', srv)

    def test_manifest_e_camada_nativa_android_suportam_apps_controlados(self):
        manifest = ler("deploy", "android_app", "app", "src", "main", "AndroidManifest.xml")
        self.assertIn("android.intent.action.MAIN", manifest)
        self.assertIn("android.intent.category.LAUNCHER", manifest)

        bridge = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AndroidBridge.java")
        for metodo in (
            "listarAppsInstalados",
            "iniciarAppControlado",
            "pararAppControlado",
            "atualizarAppsLockTask",
            "podeOcultarApps",
            "alterarAppOculto",
            "abrirConfigAppAndroid",
            "getCurrentWebViewPackage",
            "PACOTES_PROTEGIDOS",
        ):
            self.assertIn(metodo, bridge)

        svc = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "CinemaService.java")
        self.assertIn("iniciarApp(", svc)
        self.assertIn("/api/apps/tick", svc)

        main_act = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
        self.assertIn("KEY_ALLOWED_PACKAGES", main_act)
        self.assertIn("KEY_HIDDEN_PACKAGES", main_act)
        self.assertIn("atualizarPacotesPermitidosKiosk", main_act)
        self.assertIn("registrarAppOculto", main_act)
        self.assertIn("onAppExternoVoltou", main_act)

        painel = ler("templates", "painel_pais.html")
        self.assertIn("adm-apps-esconder-sistema", painel)
        self.assertIn("alternarOcultoAppAndroidAdmin", painel)
        self.assertIn("abrirConfigAppAndroidAdmin", painel)
        self.assertIn("adm-adblock-card", painel)
        self.assertIn("family.adguard-dns.com", painel)
        self.assertIn("ativarDnsAdblockPais", painel)

    def test_bloqueador_de_anuncios_android_webview_e_dns_privado(self):
        adblock = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AdBlockEngine.java")
        for termo in ("family.adguard-dns.com", "dns.adguard-dns.com", "doubleclick.net", "unityads.unity3d.com", "applovin.com", "isAdUrl", "emptyBlockedResponse"):
            self.assertIn(termo, adblock)
        # Nunca deve bloquear localhost nem rede local da família
        self.assertIn('"127.0.0.1".equals(host)', adblock)
        self.assertIn('host.startsWith("192.168.")', adblock)

        main_act = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
        self.assertIn("shouldInterceptRequest", main_act)
        self.assertIn("AdBlockEngine.isAdUrl", main_act)
        self.assertIn("setGlobalPrivateDnsModeSpecifiedHost", main_act)
        self.assertIn("limparHistoricoAoCarregar", main_act)
        self.assertIn("view.clearHistory()", main_act)
        self.assertIn("voltarComSegurancaNoWebView", main_act)
        self.assertIn("isUrlSplash", main_act)

        bridge = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "AndroidBridge.java")
        for metodo in ("getStatusBloqueadorAnuncios", "definirBloqueadorWebView", "aplicarDnsBloqueador"):
            self.assertIn(metodo, bridge)

    def test_gemini_baixa_latencia_thinking_zero_e_voz_rapida(self):
        from jarvis_brain import JarvisBrain

        brain = JarvisBrain()
        brain.local_history = [
            {"role": "user", "content": "Por que o ceu e azul?"},
            {"role": "assistant", "content": "Bip bip! A luz do Sol se espalha no ar e pinta o ceu de azul!"},
        ]
        p25 = brain._montar_payload_gemini("gemini-2.5-flash", "E de noite?", max_tokens=150)
        self.assertEqual(p25["generationConfig"]["thinkingConfig"]["thinkingBudget"], 0)
        self.assertEqual(p25["contents"][0]["role"], "user")
        self.assertEqual(p25["contents"][1]["role"], "model")
        self.assertEqual(p25["contents"][2]["parts"][0]["text"], "E de noite?")

        p_lite = brain._montar_payload_gemini("gemini-2.5-flash-lite", "Oi!")
        self.assertEqual(p_lite["generationConfig"]["thinkingConfig"]["thinkingBudget"], 0)

        p20 = brain._montar_payload_gemini("gemini-2.0-flash", "Oi!")
        self.assertNotIn("thinkingConfig", p20["generationConfig"])

        main_act = ler("deploy", "android_app", "app", "src", "main", "java", "br", "com", "jarviskids", "os", "MainActivity.java")
        self.assertIn("UtteranceProgressListener", main_act)
        self.assertIn("__onAndroidTtsDone", main_act)
        self.assertIn("1300L", main_act)

        hud = texto_hud()
        self.assertIn("prefer_neural_voice === false", hud)
        self.assertIn("const ttsTimeoutMs = options.fast ? 5000 : 6500;", hud)
        self.assertIn("fast: true", hud)

        painel = ler("templates", "painel_pais.html")
        self.assertIn("gemini-2.5-flash-lite", painel)
        self.assertIn("adm-voz-instantanea", painel)
        self.assertIn("por('gemini_model', 'adm-prov-model')", painel)  # trocar o modelo grava na hora

    def test_frontend_e_sw_carregam_meus_apps_na_ordem_correta(self):
        hud = texto_hud()
        ordem = [hud.index(f"/static/mobile/{n}.js") for n in ("kid_games", "kid_xadrez", "kid_apps", "kid_app_shell")]
        self.assertEqual(ordem, sorted(ordem))
        self.assertIn("/static/mobile/kid_apps.css", hud)
        self.assertIn("/static/mobile/kid_apps.js", ler("static", "sw.js"))
        self.assertIn("/static/mobile/kid_apps.css", ler("static", "sw.js"))
        css = ler("static", "mobile", "kid_apps.css")
        self.assertNotIn(":has(", css)
        self.assertNotIn("color-mix(", css)


if __name__ == "__main__":
    unittest.main()

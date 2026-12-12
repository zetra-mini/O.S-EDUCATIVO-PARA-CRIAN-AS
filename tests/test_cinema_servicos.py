"""Pais escolhem YouTube Kids / Netflix e o mini reprodutor da Netflix para quando o tempo acaba."""
import pathlib
import unittest

RAIZ = pathlib.Path(__file__).resolve().parent.parent
JAVA = RAIZ / "deploy/android_app/app/src/main/java/br/com/jarviskids/os"


def ler(p):
    return (RAIZ / p).read_text(encoding="utf-8") if not isinstance(p, pathlib.Path) else p.read_text(encoding="utf-8")


class TestCinemaServicos(unittest.TestCase):
    def test_servidor_aceita_e_devolve_as_opcoes(self):
        s = ler("run_server.py")
        for chave in ("cinema_youtube", "cinema_netflix"):
            self.assertIn(f'"{chave}",', s)                       # lista branca do /api/config
            self.assertIn(f'"{chave}": bool(brain.config.get("{chave}", True))', s)   # /api/state

    def test_painel_tem_as_caixas_e_salva(self):
        p = ler("templates/painel_pais.html")
        for trecho in ('id="adm-cine-yt"', 'id="adm-cine-nf"', "cinema_youtube:", "cinema_netflix:",
                       "abrirConfigMiniPlayerNetflix"):
            self.assertIn(trecho, p)

    def test_crianca_so_ve_o_que_foi_liberado(self):
        h = ler("static/mobile/hud_principal.js")
        self.assertIn("function cinemaServicosLiberados", h)
        self.assertIn("const lib = cinemaServicosLiberados();", h)
        self.assertIn("cine-nenhum-servico", h)

    def test_kiosk_nativo_respeita_a_escolha(self):
        mon = ler(JAVA / "AppLockMonitorService.java")
        self.assertIn("return servicoCinemaLiberado(pkg);", mon)
        ponte = ler(JAVA / "AndroidBridge.java")
        self.assertIn("if (!AppLockMonitorService.servicoCinemaLiberado(pacote)) return false;", ponte)
        self.assertIn("public void definirServicosCinema(boolean youtube, boolean netflix)", ponte)

    def test_fim_do_tempo_pausa_o_mini_reprodutor(self):
        cin = ler(JAVA / "CinemaService.java")
        corpo_fim = cin.split("private void terminar() {", 1)[1][:400]
        self.assertIn("GuardaMiniPlayer.pausarAgora(this);", corpo_fim)
        self.assertGreaterEqual(cin.count("GuardaMiniPlayer.liberar(ctx);"), 2)   # nova sessão solta o áudio
        g = ler(JAVA / "GuardaMiniPlayer.java")
        self.assertIn("AUDIOFOCUS_GAIN", g)
        self.assertIn("KEYCODE_MEDIA_PAUSE", g)
        # emoji novo demais não pode (WebView antiga)
        for txt in (g,):
            self.assertFalse(any(ord(c) >= 0x1FA70 for c in txt))


if __name__ == "__main__":
    unittest.main()

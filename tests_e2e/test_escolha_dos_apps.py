"""
O que os pais ligam e desligam no Painel aparece no celular da criança em segundos, sem tocar em Salvar.

Nasceu de um caso real: o YouTube foi desmarcado, marcado de volta e não voltou para a criança. Junto vai a figura da
Netflix na Hora do Desenho, que saía larga e torta.
"""
import json
import sys
import urllib.request
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401
from test_painel_toque import _celular, _fim

# O que o app Android conta para a tela da criança: os dois aplicativos de vídeo instalados
PONTE = """window.AndroidOS = {
  appsDeVideo: () => JSON.stringify({ youtube_kids: true, netflix: true, pode_fechar: true }),
  iniciarCinema: () => true, pararCinema: () => {}, definirServicosCinema: () => {}, definirDivisaoCinema: () => {},
  isAndroidNative: () => true, atualizarAppsLockTask: () => {}, falar: () => {} };"""
SEM_AVISOS = "#media-time-release-modal,#jarvis-alerta-topo,#routine-alarm-modal{display:none!important}"


@pytest.fixture(scope="module")
def casa():
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4})
        _api(base, "/api/config", {"media_start_time": "00:00", "media_end_time": "23:59", "media_daily_minutes": 60,
                                   "require_book_before_media": False, "cinema_youtube": True, "cinema_netflix": True})
        _api(base, "/api/media/bonus", {"minutes": 15})
        yield base


def _crianca(navegador, base, largura=393, altura=851):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=True, has_touch=True)
    ctx.add_init_script(PONTE)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(base + "/")
    pg.wait_for_function("() => window.KidAppShell && typeof openCinemaStark === 'function' && typeof abrirMeusApps === 'function'")
    pg.wait_for_timeout(1500)
    pg.add_style_tag(content=SEM_AVISOS)
    return pg


def _espera_lista(pg, seletor, atributo, esperado):
    """A tela já aberta muda sozinha: até 15 s (ela pergunta a cada poucos segundos)."""
    ler = f"() => [...document.querySelectorAll('{seletor}')].map(e => {atributo}).join(' | ')"
    try:
        pg.wait_for_function(f"esperado => ({ler})() === esperado", arg=" | ".join(esperado), timeout=15000)
    except Exception:
        raise AssertionError(f"esperava {esperado}, está {pg.evaluate(ler)!r}") from None


def _na_hora_do_desenho(pg, *esperado):
    _espera_lista(pg, "#cinema-kid .cine-btn", "e.dataset.servico", esperado)


def _config(base):
    return json.loads(urllib.request.urlopen(base + "/api/state?leve=1", timeout=5).read())["config"]


def test_youtube_marcado_de_volta_volta_para_a_crianca(casa, navegador):
    crianca = _crianca(navegador, casa)
    crianca.evaluate("openCinemaStark()")
    _na_hora_do_desenho(crianca, "youtube", "netflix")
    painel = _celular(navegador, casa)
    painel.evaluate("PainelApp.abrirTela('desenhos')")
    chave = painel.locator("#adm-cine-yt")
    chave.click()
    painel.get_by_text("✅ YouTube Kids não aparece mais para a criança.").wait_for()
    _na_hora_do_desenho(crianca, "netflix")
    chave.click()
    painel.get_by_text("✅ YouTube Kids aparece para a criança.").wait_for()
    _na_hora_do_desenho(crianca, "youtube", "netflix")

    # toques seguidos: vale o último, e a chave mostra o que ficou guardado
    netflix = painel.locator("#adm-cine-nf")
    for _ in range(3):
        netflix.click()
    _na_hora_do_desenho(crianca, "youtube")
    painel.wait_for_function("() => document.getElementById('adm-cine-nf').dataset.modificado === 'false'")
    assert _config(casa)["cinema_netflix"] is False and not netflix.is_checked()
    painel.evaluate("history.back()")
    painel.wait_for_timeout(600)
    painel.evaluate("PainelApp.abrirTela('desenhos')")
    assert painel.locator("#adm-cine-yt").is_checked() and not netflix.is_checked()
    netflix.click()
    _na_hora_do_desenho(crianca, "youtube", "netflix")
    _fim(crianca)
    _fim(painel)


def test_nao_deu_para_guardar_a_chave_volta_e_o_painel_avisa(casa, navegador):
    """Nunca "Salvo" sem ter salvado."""
    painel = _celular(navegador, casa)
    painel.evaluate("PainelApp.abrirTela('desenhos')")
    erro = "Não consegui guardar. Veja se a memória do aparelho da criança está cheia."
    painel.route("**/api/config", lambda rota: rota.fulfill(status=500, json={"ok": False, "erro": erro}))
    painel.locator("#adm-cine-yt").click()
    painel.get_by_text(erro).wait_for()
    painel.wait_for_function("() => document.getElementById('adm-cine-yt').checked")
    assert _config(casa)["cinema_youtube"] is True
    _fim(painel)


def test_app_de_fabrica_desligado_continua_na_lista_para_ligar_de_novo(casa, navegador):
    """O YouTube já vem em muitos celulares: desligado, sumia do Painel e não dava mais para ligar."""
    youtube = {"pacote": "com.google.android.youtube", "nome": "YouTube"}
    _api(casa, "/api/admin/apps/catalogo_local", {"apps": [
        {**youtube, "sistema": True}, {"pacote": "com.exemplo.jogo", "nome": "Joguinho", "sistema": False},
        {"pacote": "com.exemplo.calculadora", "nome": "Calculadora", "sistema": True}]})
    for app in (youtube, {"pacote": "com.exemplo.jogo", "nome": "Joguinho"}):
        _api(casa, "/api/admin/apps/salvar", {**app, "ativo": True, "limite_minutos": 20})
    crianca = _crianca(navegador, casa)
    crianca.evaluate("abrirMeusApps()")
    da_crianca = lambda *nomes: _espera_lista(crianca, ".ka-card .ka-nome", "e.textContent", nomes)
    da_crianca("Joguinho", "YouTube")
    painel = _celular(navegador, casa)
    painel.evaluate("PainelApp.abrirTela('apps')")
    linha = painel.locator("#adm-apps-lista .pp-item", has=painel.locator("b", has_text="YouTube"))
    linha.locator(".pp-liga").click()
    da_crianca("Joguinho")
    painel.click("#adm-apps-tab-todos")
    assert linha.is_visible() and painel.locator("#adm-apps-lista", has_text="Calculadora").count() == 0
    # procurar acha também o que veio de fábrica e nunca teve regra
    painel.fill("#adm-apps-busca", "calcu")
    painel.locator("#adm-apps-lista .pp-item", has_text="Calculadora").wait_for()
    painel.fill("#adm-apps-busca", "")
    linha.locator(".pp-liga").click()
    da_crianca("Joguinho", "YouTube")
    _fim(crianca)
    _fim(painel)


@pytest.mark.parametrize("largura,altura", [(393, 851), (320, 568), (740, 360), (1024, 600)])
def test_figura_da_netflix_proporcional_e_dentro_do_cartao(casa, navegador, largura, altura):
    pg = _crianca(navegador, casa, largura, altura)
    for apps in (["youtube", "netflix"], ["netflix"], ["youtube"]):
        _api(casa, "/api/config", {f"cinema_{a}": a in apps for a in ("youtube", "netflix")})
        pg.evaluate("openCinemaStark({ silencioso: true })")
        _na_hora_do_desenho(pg, *apps)
        pg.wait_for_timeout(400)
        medidas = pg.evaluate("""() => [...document.querySelectorAll('#cinema-kid .cine-btn')].map(b => {
          const cartao = b.getBoundingClientRect(), svg = b.querySelector('svg'), logo = svg.getBoundingClientRect(), nome = b.querySelector('.cine-nome').getBoundingClientRect();
          const faixa = [...svg.querySelectorAll('path')].pop().getBBox(), caixa = svg.viewBox.baseVal;
          return { app: b.dataset.servico, forma: logo.width / logo.height, altura: logo.height, faixa: [faixa.x / caixa.width, (faixa.x + faixa.width) / caixa.width],
                   dentro: logo.top >= cartao.top && nome.bottom <= cartao.bottom && logo.left >= cartao.left && logo.right <= cartao.right && logo.bottom <= nome.top + 1 }; })""")
        for m in medidas:
            assert m["dentro"] and m["altura"] >= 40, (largura, altura, apps, m)
            if m["app"] == "netflix":  # o N é alto e fino, e a faixa vai de uma perna até o pé da outra
                assert 0.5 <= m["forma"] <= 0.6 and m["faixa"][0] < 0.02 and m["faixa"][1] > 0.98, m
    _api(casa, "/api/config", {"cinema_youtube": True, "cinema_netflix": True})
    _fim(pg)

"""
A cor escolhida no Painel vale para o sistema inteiro: Painel, app da criança e versão de PC.

Aqui se olha a tela pronta. Com o rosa escolhido, fundo, borda e sombra de tela não podem continuar azul-escuros; o que é
desenho de jogo (mar, noite, semáforo, tinta) tem a cor dele e fica de fora.
"""
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_escolha_dos_apps import SEM_AVISOS, _crianca, casa  # noqa: F401
from test_fumaca import _api, navegador  # noqa: F401
from test_painel_toque import _celular, _fim

FUNDO = {"azul": "#0b1324", "rosa": "#1f0b1a", "verde": "#071a14"}  # --t-fundo de kid_temas.css
DESENHO = ".kb-vagao, .kb-ponto, .kg-swatch, .kr-ceu, .kg-light, .kb-agua, .pp-cor"
AZUIS = r"""desenho => {
  const azul = c => { const m = c.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/); if (!m || (m[4] !== undefined && +m[4] < 0.12)) return false;
    const [r, g, b] = [m[1], m[2], m[3]].map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 0.03) return false;
    const h = ((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
    return h >= 195 && h <= 250 && l < 0.36 && d / (1 - Math.abs(2 * l - 1)) > 0.2; };
  const cores = s => s.match(/rgba?\([^)]*\)/g) || [];
  return [document.documentElement, document.body, ...document.body.querySelectorAll('*')].filter(e => {
    if ((e.closest('svg') && e.tagName !== 'svg') || e.closest(desenho)) return false;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || s.visibility === 'hidden' || +s.opacity < 0.05) return false;
    return azul(s.backgroundColor) || cores(s.backgroundImage).some(azul) || cores(s.boxShadow).some(azul) ||
      (parseFloat(s.borderTopWidth) > 0 && azul(s.borderTopColor)) || (parseFloat(s.borderBottomWidth) > 0 && azul(s.borderBottomColor));
  }).map(e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).trim().replace(/\s+/g, '.')) + ' "' + (e.textContent || '').trim().slice(0, 20) + '"'); }"""


def _azuis(pg):
    return pg.evaluate(AZUIS, DESENHO)


def _barra(pg):
    """A cor atrás da hora e da bateria do celular."""
    return pg.locator("meta[name=theme-color]").get_attribute("content")


@pytest.fixture
def cor(casa):  # noqa: F811
    trocar = lambda nova: _api(casa, "/api/config", {"tema_cor": nova})
    yield trocar
    trocar("azul")


def test_escolheu_no_painel_muda_o_painel_e_a_crianca(casa, navegador, cor):  # noqa: F811
    crianca = _crianca(navegador, casa)
    painel = _celular(navegador, casa)
    assert _azuis(painel) and _azuis(crianca)  # de fábrica é azul: a conta abaixo enxerga mesmo
    painel.evaluate("PainelApp.abrirTela('aparencia')")
    painel.wait_for_timeout(500)
    painel.click("#adm-tema-opcoes [data-v=rosa]")
    painel.wait_for_timeout(400)
    assert _azuis(painel) == [] and _barra(painel) == FUNDO["rosa"]
    crianca.wait_for_function("document.documentElement.dataset.tema === 'rosa'", timeout=15000)
    crianca.wait_for_timeout(400)
    assert _azuis(crianca) == [] and _barra(crianca) == FUNDO["rosa"]

    # fechou e abriu, e noutro aparelho que nunca viu o Painel: a tela do PIN já nasce na cor
    painel.reload(wait_until="domcontentloaded")
    assert painel.evaluate("CorDoSistema.atual()") == "rosa" and _azuis(painel) == []
    outro = _celular(navegador, casa, entrar=False)
    outro.locator("#gate-pin-input").wait_for()
    assert _azuis(outro) == [] and _barra(outro) == FUNDO["rosa"]
    _fim(painel)
    _fim(outro)

    cor("azul")
    crianca.wait_for_function("document.documentElement.dataset.tema === 'azul'", timeout=15000)
    assert _barra(crianca) == FUNDO["azul"]
    _fim(crianca)


def test_painel_inteiro_na_cor(casa, navegador, cor):  # noqa: F811
    cor("rosa")
    pg = _celular(navegador, casa)
    sobrou = {}
    for tela in pg.evaluate("[...document.querySelectorAll('[data-ajuda]')].map(e => e.getAttribute('data-ajuda'))"):
        pg.evaluate("t => PainelApp.abrirTela(t)", tela)
        pg.wait_for_timeout(250)
        if _azuis(pg):
            sobrou[tela] = _azuis(pg)
        pg.evaluate("PainelApp.voltar()")
        pg.wait_for_timeout(80)
    assert sobrou == {}
    _fim(pg)


@pytest.mark.parametrize("largura, altura, celular", [(393, 851, True), (1280, 720, False)], ids=["celular", "pc"])
def test_tela_da_crianca_na_cor(casa, navegador, cor, largura, altura, celular):  # noqa: F811
    cor("verde")
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=celular, has_touch=celular)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(casa + "/")
    pg.wait_for_function("typeof acionarJogoMenu === 'function' && window.KidFamilia && window.CorDoSistema")
    pg.wait_for_timeout(1500)
    pg.add_style_tag(content=SEM_AVISOS)
    sobrou = {"inicio": _azuis(pg)}
    fechar = "try{closeModal(false)}catch(e){}; try{KidAppShell.voltarAoInicio()}catch(e){}"
    abrir = {j: f"acionarJogoMenu('{j}')" for j in ("letras", "historias", "idiomas", "matematica", "xadrez", "kid_padrao", "dinossauros", "solar",
                                                    "clima", "pintura", "engenharia", "prato", "emocoes", "datas", "cinema", "meus_apps", "detetive")}
    if celular:
        abrir.update({"jogos": "KidAppShell.abrirJogos()", "cuidar": "KidAppShell.abrirCuidar()", "familia": "KidFamilia.abrir()",
                      "categoria": "KidAppShell.abrirCategoria('numeros')"})
    else:
        abrir.update({f"menu {n}": f"openGamesMenuModal({n})" for n in range(1, 9)})
    for nome, passo in abrir.items():
        pg.evaluate(passo)
        pg.wait_for_timeout(300)
        sobrou[nome] = _azuis(pg)
        pg.evaluate(fechar)
        pg.wait_for_timeout(60)
    assert {k: v for k, v in sobrou.items() if v} == {}
    assert _barra(pg) == FUNDO["verde"]
    _fim(pg)

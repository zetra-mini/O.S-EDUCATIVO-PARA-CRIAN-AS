"""
Nobi na tela inicial: o que a criança compra na Loja aparece e continua lá, e o botão de dormir diz a verdade.

Aqui se usa a Loja de verdade, com o dedo, e se compara a foto da tela: item vendido que não muda a tela é defeito.
"""
import base64
import json
import sys
import urllib.request
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_escolha_dos_apps import SEM_AVISOS, _crianca, casa  # noqa: F401
from test_fumaca import _api, navegador  # noqa: F401
from test_painel_toque import _fim

VESTINDO = "() => [...document.querySelectorAll('[id^=robot-acc-]')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.id.slice(10))"
QUARTO = "() => [document.documentElement.dataset.quarto || '', getComputedStyle(document.getElementById('nobi-quarto')).display]"
SEM_BALAO = "#pou-speech-bubble,#toast-banner{display:none!important}"
# para comparar fotos: o topo (bateria do aparelho) e a piscada de olhos mudam sozinhos
PARADO = ".pou-top-bar{visibility:hidden!important}#pou-eyelid-left,#pou-eyelid-right{display:none!important}"
# quantos pontos claramente diferentes há entre duas fotos (o navegador conta: não precisa de biblioteca de imagem)
DIFERENCA = """async fotos => { const [a, b] = await Promise.all(fotos.map(f => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = 'data:image/png;base64,' + f; })));
  const ler = i => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const p = ler(a), q = ler(b); let n = 0;
  for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 90) n++;
  return n; }"""


def _ler(base, caminho):
    with urllib.request.urlopen(base + caminho, timeout=5) as r:
        return json.loads(r.read())


@pytest.fixture
def loja(casa):  # noqa: F811
    """Nobi sem nada e com moedas; no fim, tira tudo de novo."""
    _api(casa, "/api/fichas/bonificar", {"quantidade": 900, "motivo": "teste"})
    _api(casa, "/api/pet/acessorio/desequipar", {})
    _api(casa, "/api/pet/abajur", {"dormir": False})
    yield casa
    _api(casa, "/api/pet/acessorio/desequipar", {})
    _api(casa, "/api/pet/abajur", {"dormir": False})


def _pronta(pg):
    pg.add_style_tag(content=SEM_AVISOS + SEM_BALAO)
    pg.evaluate("() => { window.falas = []; window.speak = t => { window.falas.push(t); }; }")
    return pg


def _reabrir(pg):
    pg.reload()
    pg.wait_for_function("() => window.KidAppShell && window.KidGames && window.KidGames.existe('loja')")
    return _pronta(pg)


def _toque(pg, seletor, espera=500):
    """O botão de comprar pulsa sem parar: o toque vai direto nele, sem esperar que fique parado."""
    alvo = pg.locator(seletor)
    alvo.wait_for()
    alvo.scroll_into_view_if_needed(timeout=2000) if espera < 0 else None
    alvo.tap(force=True)
    pg.wait_for_timeout(abs(espera))


def _abrir_loja(pg, aba):
    _toque(pg, "#kid-tabbar [data-tab=loja]")
    pg.wait_for_selector(".kg-abas")
    pg.wait_for_timeout(400)
    _toque(pg, f".kg-aba[data-aba={aba}]", 700)


# --------------------------------------------------------------------------- roupas e quartos
def test_cada_item_vendido_muda_a_tela_inicial(loja, navegador):  # noqa: F811
    pg = _pronta(_crianca(navegador, loja))
    itens = [i for i in _ler(loja, "/api/pet/acessorios")["acessorios"] if i["categoria"] != "comida"]
    assert len(itens) >= 32
    pg.add_style_tag(content=PARADO)
    # só a tela: o servidor não fica trocando a roupa no meio das fotos
    pg.evaluate("() => { window.mostrar = atualizarAcessorioVisual; atualizarAcessorioVisual = () => {}; }")
    foto = lambda: pg.locator("#pou-app-container").screenshot(animations="disabled")

    def com(*ids):
        pg.evaluate("ids => mostrar(ids)", list(ids))
        pg.wait_for_function("() => { const u = getComputedStyle(document.getElementById('nobi-quarto')).backgroundImage.match(/url\\(\"(.+?)\"\\)/);"
                             " if (!u) return true; const i = window.fotoQuarto = window.fotoQuarto && window.fotoQuarto.src === u[1] ? window.fotoQuarto : Object.assign(new Image(), { src: u[1] });"
                             " return i.complete && i.naturalWidth > 0; }")
        return foto()

    nada = com()
    assert com() == nada, "a tela parada tem que dar sempre a mesma foto, senão a comparação abaixo não prova nada"
    vistas = {}
    for item in itens:
        nova = com(item["id"])
        assert nova != nada, f"'{item['id']}' foi comprado e a tela inicial não mudou"
        assert nova not in vistas, f"'{item['id']}' ficou igual a '{vistas.get(nova)}'"
        vistas[nova] = item["id"]
        # nada de ponta cortada: a foto é a mesma com o desenho podendo passar da beirada
        pg.evaluate("document.getElementById('pou-svg').style.overflow = 'visible'")
        solta = foto()
        pg.evaluate("document.getElementById('pou-svg').style.overflow = ''")
        assert pg.evaluate(DIFERENCA, [base64.b64encode(nova).decode(), base64.b64encode(solta).decode()]) == 0, f"o desenho de '{item['id']}' fica cortado na beirada"
    assert com() == nada, "tirou tudo: a tela volta a ser a de antes"
    _fim(pg)


def test_comprar_vestir_fechar_e_tirar(loja, navegador):  # noqa: F811
    pg = _pronta(_crianca(navegador, loja))
    assert pg.evaluate(QUARTO) == ["", "none"]
    _abrir_loja(pg, "quartos")
    fotos = pg.locator(".kg-so-quartos img.kg-quarto").evaluate_all("e => e.map(i => i.naturalWidth > 0 && i.getAttribute('src'))")
    assert len(fotos) == 4 and all(fotos), "cada quarto à venda aparece com a foto dele"
    _toque(pg, ".kg-produto[aria-label*=Castelo]")
    assert pg.evaluate("falas[falas.length - 1]").startswith("Quarto Castelo custa 50 moedas")
    _toque(pg, ".kg-comprar", 900)
    _toque(pg, ".kg-ver-nobi", 1200)
    assert pg.evaluate(QUARTO) == ["tema_quarto_castelo", "block"], "comprou, tocou em Ver Nobi: o quarto está na tela inicial"
    assert pg.locator("#activity-modal.open").count() == 0

    # uma roupa junto com o quarto: uma não apaga a outra
    _abrir_loja(pg, "jarvis")
    while not pg.locator(".kg-produto[aria-label^='Coroa Real']").count():
        _toque(pg, ".kg-pager-btn[data-d='1']", 350)
    _toque(pg, ".kg-produto[aria-label^='Coroa Real']")
    _toque(pg, ".kg-comprar", 900)
    _toque(pg, ".kg-ver-nobi", 1200)
    assert pg.evaluate(VESTINDO) == ["coroa_ouro"] and pg.evaluate(QUARTO)[0] == "tema_quarto_castelo"

    # fechou e abriu: já nasce vestido, e o servidor confirma
    _reabrir(pg)
    assert pg.evaluate(VESTINDO) == ["coroa_ouro"] and pg.evaluate(QUARTO) == ["tema_quarto_castelo", "block"]
    pg.wait_for_timeout(4500)
    assert pg.evaluate(VESTINDO) == ["coroa_ouro"] and pg.evaluate(QUARTO) == ["tema_quarto_castelo", "block"]

    # "Tirar a roupa", no Cuidar: o quarto comprado continua
    pg.evaluate("KidAppShell.abrirCuidar()")
    # a página entra deslizando: o botão precisa chegar à tela antes do toque
    pg.wait_for_function("() => { const r = document.getElementById('kid-tirar-roupa').getBoundingClientRect();"
                         " return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }")
    _toque(pg, "#kid-tirar-roupa", 1200)
    assert pg.evaluate(VESTINDO) == [] and pg.evaluate(QUARTO)[0] == "tema_quarto_castelo"
    pg.evaluate("KidAppShell.abrirCuidar()")
    pg.wait_for_timeout(700)
    assert not pg.locator("#kid-tirar-roupa").is_visible(), "só com o quarto não há roupa para tirar"
    pg.evaluate("history.back()")
    pg.wait_for_timeout(500)

    # trocar e tirar o quarto, na aba dele
    _abrir_loja(pg, "quartos")
    assert pg.locator(".kg-produto.vestido").get_attribute("aria-label").startswith("Quarto Castelo")
    _toque(pg, ".kg-tirar-tudo", 900)
    assert pg.locator(".kg-tirar-tudo, .kg-produto.vestido").count() == 0
    _toque(pg, ".kg-produto[aria-label*=Castelo]")
    assert pg.locator(".kg-comprar").inner_text().split() == ["🏠", "Usar"], "já é da criança: usar de novo não custa nada"
    saldo = _ler(loja, "/api/fichas/status")["saldo"]
    _toque(pg, ".kg-comprar", 900)
    assert _ler(loja, "/api/fichas/status")["saldo"] == saldo
    assert _ler(loja, "/api/pet/status")["acessorios"] == ["tema_quarto_castelo"]
    _fim(pg)


@pytest.mark.parametrize("largura,altura", [(390, 844), (320, 568), (844, 390), (800, 1280)])
def test_loja_cabe_inteira_em_qualquer_tela(loja, navegador, largura, altura):  # noqa: F811
    pg = _pronta(_crianca(navegador, loja, largura, altura))
    _api(loja, "/api/pet/acessorio/comprar", {"item_id": "tema_quarto_dino"})
    for aba in ("premios", "jarvis", "quartos"):
        _abrir_loja(pg, aba) if aba == "premios" else _toque(pg, f".kg-aba[data-aba={aba}]", 700)
        fora = pg.locator(".kg-aba, .kg-produto, .kg-pager-btn, .kg-tirar-tudo, .kg-loja-top").evaluate_all(
            "e => e.filter(x => { const r = x.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.height < 44; }).map(x => x.className)")
        assert fora == [], (aba, fora)
        cortadas = pg.locator(".kg-aba span").evaluate_all("e => e.filter(x => x.getBoundingClientRect().width > x.parentNode.clientWidth).map(x => x.textContent)")
        assert cortadas == []
    _fim(pg)


def test_armario_do_pc(loja, navegador):  # noqa: F811
    pg = navegador.new_page(viewport={"width": 1366, "height": 768})
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(loja + "/")
    pg.wait_for_function("() => typeof abrirLojaTesouro === 'function'")
    pg.wait_for_timeout(1500)
    _pronta(pg)
    pg.evaluate("abrirLojaTesouro()")
    pg.click("#tab-btn-quartos")
    pg.wait_for_selector("#armario-grid img")
    assert pg.locator("#armario-grid img").count() == 4
    pg.locator("#armario-grid .toy-card", has_text="Garagem").locator("button").click()
    pg.wait_for_function("() => document.documentElement.dataset.quarto === 'tema_quarto_corrida'")
    pg.click("#tab-btn-armario")
    pg.wait_for_function("() => !document.querySelector('#armario-grid img')")
    # na primeira página, "Itens Anteriores" leva à última (antes abria uma página vazia)
    pg.click(".loja-page-prev")
    pg.wait_for_function("() => /Diamante/.test(document.getElementById('armario-grid').innerText)")
    # dar um lanche não tira a roupa nem o quarto
    pg.evaluate("comprarAcessorioArmario('chapeu_mago', 'Chapéu', '', null)")
    pg.wait_for_function("(" + VESTINDO + ")().join() === 'chapeu_mago'")
    pg.evaluate("comprarAcessorioArmario('suco_estelar', 'Suco', '🥤', null)")
    pg.wait_for_timeout(1500)
    assert pg.evaluate(VESTINDO) == ["chapeu_mago"] and pg.evaluate(QUARTO)[0] == "tema_quarto_corrida"
    pg.evaluate("desequiparTodosAcessorios()")
    pg.wait_for_function("(" + VESTINDO + ")().length === 0")
    assert pg.evaluate(QUARTO) == ["tema_quarto_corrida", "block"]
    _fim(pg)


# --------------------------------------------------------------------------- dormir e acordar
SONO = """() => { const b = document.querySelector('.kid-care-btn[data-need=energia]').parentNode, est = id => document.getElementById(id);
  const olhos = est('pou-eyes-sleeping').style.display === 'block', escuro = /0\\.35/.test(est('pou-room-stage').style.filter), touca = est('pou-nightcap').style.display === 'block';
  return [olhos === escuro && escuro === touca ? (olhos ? 'dormindo' : 'acordado') : 'meio a meio', b.querySelector('.kid-care-emoji').textContent, b.querySelector('.kid-care-nome').textContent, b.getAttribute('aria-label')]; }"""
ACORDADO, DORMINDO = ["acordado", "🌙", "Dormir", "Dormir"], ["dormindo", "☀️", "Acordar", "Acordar"]


def test_botao_de_dormir_diz_a_verdade(loja, navegador):  # noqa: F811
    pg = _pronta(_crianca(navegador, loja))

    def confere(esperado, quando):
        assert pg.evaluate(SONO) == esperado, quando
        assert _ler(loja, "/api/pet/status")["modo_dormir"] is (esperado is DORMINDO), quando

    def cuidar():
        pg.evaluate("KidAppShell.abrirCuidar()")
        pg.wait_for_timeout(600)

    def apertar():
        cuidar()
        pg.locator(".kid-care-tile", has=pg.locator("[data-need=energia]")).tap(force=True)
        pg.wait_for_timeout(900)

    confere(ACORDADO, "ao abrir")
    apertar()
    confere(DORMINDO, "apertou Dormir")
    apertar()
    confere(ACORDADO, "apertou Acordar")
    apertar()
    # fechou e abriu com ele dormindo: era aqui que o botão passava a dizer sempre o contrário
    _reabrir(pg)
    assert pg.evaluate(SONO) == DORMINDO, "ao abrir de novo, já aparece dormindo"
    pg.wait_for_timeout(4500)
    confere(DORMINDO, "depois que o servidor respondeu")
    apertar()
    confere(ACORDADO, "apertou Acordar depois de reabrir")
    apertar()
    confere(DORMINDO, "apertou Dormir de novo")
    # tocar em Nobi dormindo acorda de vez: olhos, luz e botão juntos
    pg.evaluate("document.getElementById('pou-mascot').click()")
    pg.wait_for_timeout(2200)
    confere(ACORDADO, "tocou em Nobi")
    # mudou por outro lado (o servidor): a tela acompanha
    _api(loja, "/api/pet/abajur", {"dormir": True})
    pg.wait_for_function("() => document.documentElement.hasAttribute('data-dormindo')", timeout=15000)
    confere(DORMINDO, "o servidor avisou")
    _fim(pg)


def test_dormindo_sem_chapeu_nem_oculos(loja, navegador):  # noqa: F811
    for item in ("coroa_ouro", "oculos_stark", "capa_heroi"):
        _api(loja, "/api/pet/acessorio/comprar", {"item_id": item})
    pg = _pronta(_crianca(navegador, loja))
    assert sorted(pg.evaluate(VESTINDO)) == ["capa_heroi", "coroa_ouro", "oculos_stark"]
    pg.evaluate("alternarAbajurSonoPou()")
    assert pg.evaluate(VESTINDO) == ["capa_heroi"], "a coroa e os óculos saem da frente da touca e dos olhos fechados"
    pg.evaluate("alternarAbajurSonoPou()")
    assert sorted(pg.evaluate(VESTINDO)) == ["capa_heroi", "coroa_ouro", "oculos_stark"]
    pg.wait_for_timeout(600)
    _fim(pg)

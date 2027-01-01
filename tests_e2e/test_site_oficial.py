"""
O site oficial num navegador de verdade. Na 6.15.0 um formulário saiu da página e o script parou logo ao abrir:
os botões de baixar e o menu não faziam nada, e nenhum teste de texto percebeu.
"""
import contextlib
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import RAIZ, _porta_livre, navegador  # noqa: E402,F401

APK = "https://exemplo.invalid/nobi.apk"


@pytest.fixture(scope="module")
def site():
    porta = _porta_livre()
    amb = dict(os.environ, PORT=str(porta), PYTHONDONTWRITEBYTECODE="1")
    p = subprocess.Popen([sys.executable, str(Path(RAIZ) / "deploy/checkout_render/app.py")], env=amb,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{porta}"
    for _ in range(80):
        with contextlib.suppress(Exception):
            urllib.request.urlopen(base + "/healthz", timeout=1)
            break
        time.sleep(0.25)
    yield base
    p.terminate()
    p.wait(timeout=5)


def _abrir(navegador, base, largura=390, altura=844, config=True):
    pg = navegador.new_page(viewport={"width": largura, "height": altura})
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    resposta = {"ok": True, "versao": "9.0.0", "apk_kids_url": APK, "apk_pais_url": APK + "?pais"}
    if config:
        pg.route("**/api/checkout/config", lambda r: r.fulfill(json=resposta))
    else:
        pg.route("**/api/checkout/config", lambda r: r.abort())
    pg.goto(base + "/", wait_until="load")
    pg.wait_for_timeout(400)
    return pg


def test_abre_sem_erro_e_os_botoes_de_baixar_funcionam(site, navegador):
    pg = _abrir(navegador, site)
    assert pg.get_attribute("#btn-apk-kids", "href") == APK
    assert pg.get_attribute("#btn-apk-pais", "href") == APK + "?pais"
    assert "9.0.0" in pg.inner_text("#versao-atual")
    assert pg.erros == [], pg.erros
    pg.close()
    pg = _abrir(navegador, site, config=False)  # servidor sem resposta: vale a página de versões
    for botao in ("#btn-apk-kids", "#btn-apk-pais"):
        assert pg.get_attribute(botao, "href").endswith("/releases/latest")
    assert pg.erros == [], pg.erros
    pg.close()


def test_menu_e_janela_da_escola(site, navegador):
    pg = _abrir(navegador, site)
    aberto = "document.getElementById('menu-hamburguer').open"
    pg.click("#btn-abrir-menu")
    assert pg.evaluate(aberto) and pg.get_attribute("#btn-abrir-menu", "aria-expanded") == "true"
    pg.keyboard.press("Escape")
    pg.wait_for_function("!document.getElementById('menu-hamburguer').open")
    assert pg.get_attribute("#btn-abrir-menu", "aria-expanded") == "false"
    pg.click("#btn-abrir-menu")
    pg.mouse.click(10, 400)  # fora do menu
    assert not pg.evaluate(aberto)
    pg.click("#btn-abrir-menu")
    pg.click("#btn-gaveta-escola")
    assert not pg.evaluate(aberto) and pg.evaluate("document.getElementById('modal-escola').open")
    pg.click("#escola-fechar")
    assert not pg.evaluate("document.getElementById('modal-escola').open")
    assert pg.erros == [], pg.erros
    pg.close()


def test_demonstracao_do_combinado(site, navegador):
    pg = _abrir(navegador, site)
    premio = pg.locator("#demo-premio")
    assert premio.is_disabled()
    for missao in pg.locator("[data-missao]").all():
        missao.click()
    assert pg.inner_text("#demo-moedas") == "0", "sem os pais aprovarem não entra moeda"
    while pg.locator("#demo-avisos button").count():
        pg.locator("#demo-avisos button").first.click()
    assert pg.inner_text("#demo-moedas") == "10" and premio.is_enabled()
    assert "falta ler" in pg.inner_text("#demo-desenho")
    pg.click("#demo-ler")
    assert "liberado" in pg.inner_text("#demo-desenho")
    premio.click()
    assert pg.inner_text("#demo-moedas") == "0" and premio.is_disabled()
    pg.click("#demo-recomecar")
    assert pg.locator("#demo-avisos li").count() == 1 and pg.locator("[data-missao]").first.is_enabled()
    assert pg.erros == [], pg.erros
    pg.close()


def test_monte_o_bichinho_voz_jogos_e_telas(site, navegador):
    pg = _abrir(navegador, site)
    for escolha in ("gato", "rosa", "coroa_ouro", "bone_heroi", "castelo"):
        pg.click(f'label:has(input[value="{escolha}"])')
    assert not pg.is_checked('input[value="coroa_ouro"]'), "uma peça por lugar: o boné tira a coroa"
    display = "id => getComputedStyle(document.querySelector('#vestir-palco #robot-acc-' + id)).display"
    assert pg.evaluate(display, "bone_heroi") != "none" and pg.evaluate(display, "coroa_ouro") == "none"
    assert pg.get_attribute("html", "data-mascote") == "gato" and pg.get_attribute("html", "data-tema") == "rosa"
    assert "tema_quarto_castelo" in pg.evaluate("document.getElementById('vestir-palco').style.backgroundImage")
    pg.click('[data-pedido="abrir histórias"]')
    assert "livros" in pg.inner_text("#voz-resposta")
    for faixa in ("6-8", "9-12", "3-5"):
        pg.click(f'label:has(input[value="{faixa}"])')
        assert pg.inner_text("#jogos-total").startswith("30 jogos"), faixa
        assert pg.locator("#jogos-cantos li").count() == 30
    pg.click('[aria-label="Próxima tela"]')
    pg.wait_for_function("document.getElementById('carrossel-aviso').textContent === 'Tela 2 de 5'")
    assert pg.erros == [], pg.erros
    pg.close()


def test_barra_de_baixar_so_depois_da_capa(site, navegador):
    pg = _abrir(navegador, site)
    escondida = "document.querySelector('.barra-mobile').classList.contains('escondida')"
    pg.wait_for_function(escondida)
    assert not pg.is_visible(".topo-baixar"), "no celular é um botão de baixar só: o da barra"
    pg.evaluate("window.scrollTo(0, 3000)")
    pg.wait_for_function("!" + escondida)
    assert pg.is_visible(".barra-mobile .btn")
    assert pg.erros == [], pg.erros
    pg.close()


@pytest.mark.parametrize("largura", [320, 390, 768, 1280])
def test_nada_sai_da_tela_e_as_imagens_carregam(site, navegador, largura):
    pg = _abrir(navegador, site, largura=largura)
    assert pg.evaluate("document.documentElement.scrollWidth") <= largura
    quebradas = pg.evaluate("""async () => { const fora = [];
      for (const i of document.querySelectorAll('img[src]')) { i.loading = 'eager';
        try { await i.decode(); } catch (e) { fora.push(i.getAttribute('src')); } }
      return fora; }""")
    assert quebradas == []
    assert pg.erros == [], pg.erros
    pg.close()

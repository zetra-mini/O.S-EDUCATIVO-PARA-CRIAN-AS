"""
Painel no celular: a barra de baixo encolhe quando a página desce e volta ao tamanho quando sobe (como no Instagram),
sem mexer na altura da página (nada treme) e continuando fácil de tocar.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import navegador, servidor  # noqa: F401
from test_painel_toque import _celular, _fim

BARRA = """() => { const b = document.querySelector('.mobile-bottom-nav').getBoundingClientRect();
  const botoes = [...document.querySelectorAll('.mobile-nav-btn')].map(e => e.getBoundingClientRect());
  return { altura: b.height, menorBotao: Math.min(...botoes.map(r => Math.min(r.width, r.height))),
           rotulo: getComputedStyle(document.querySelector('.mobile-nav-btn.active > span:not(.pp-nav-ico)')).opacity,
           menor: document.documentElement.classList.contains('pp-barra-menor'),
           pagina: document.documentElement.scrollHeight }; }"""


def _rolar(pg, dy, passos=8):
    for _ in range(passos):
        pg.evaluate("d => window.scrollBy(0, d)", dy / passos)
        pg.wait_for_timeout(30)
    pg.wait_for_timeout(600)


def test_barra_encolhe_descendo_e_volta_subindo(servidor, navegador):
    for largura, altura in ((390, 844), (320, 568)):
        pg = _celular(navegador, servidor, largura, altura, service_workers="block")
        cheia = pg.evaluate(BARRA)
        assert not cheia["menor"] and cheia["rotulo"] == "1"
        _rolar(pg, 300)
        pequena = pg.evaluate(BARRA)
        assert pequena["menor"] and pequena["rotulo"] == "0", (largura, pequena)
        assert pequena["altura"] < cheia["altura"] * 0.85 and pequena["menorBotao"] >= 44, (largura, pequena)
        _rolar(pg, -60, 3)
        assert not pg.evaluate(BARRA)["menor"], "subiu um pouco e a barra não voltou"
        _rolar(pg, 200)
        _rolar(pg, -5000)
        volta = pg.evaluate(BARRA)
        assert not volta["menor"] and volta["altura"] == cheia["altura"]
        _fim(pg)


def test_trocar_de_tela_volta_ao_tamanho_e_menos_movimento_nao_encolhe(servidor, navegador):
    pg = _celular(navegador, servidor, service_workers="block")
    _rolar(pg, 300)
    assert pg.evaluate(BARRA)["menor"]
    pg.click('.mobile-nav-btn[data-tab="midia"]')
    pg.wait_for_timeout(600)
    assert not pg.evaluate(BARRA)["menor"]
    _fim(pg)

    pg = _celular(navegador, servidor, service_workers="block", reduced_motion="reduce")
    cheia = pg.evaluate(BARRA)
    _rolar(pg, 300)
    assert pg.evaluate(BARRA)["altura"] == cheia["altura"] and pg.evaluate(BARRA)["rotulo"] == "1"
    _fim(pg)

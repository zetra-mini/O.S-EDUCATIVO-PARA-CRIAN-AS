"""Tudo o que a Loja vende para Nobi aparece na tela inicial, e o que foi colocado continua lá.

Já houve 15 itens à venda (orelhinhas, botas, martelo, skate, os quatro quartos, armadura dourada…) que eram cobrados,
ficavam marcados como vestidos e não tinham desenho nenhum. Aqui, item sem desenho não passa.
"""
import asyncio
import re
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest
from microdot.test_client import TestClient

import run_server as rs

RAIZ = Path(__file__).resolve().parent.parent
PAGINA = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
CORES = (RAIZ / "static" / "mobile" / "kid_temas.css").read_text(encoding="utf-8")
QUARTOS = RAIZ / "static" / "mobile" / "quartos"
FORMAS = {"path", "rect", "circle", "ellipse", "polygon", "line", "text"}
pet = rs.pet_mgr


def _boneco():
    ini = PAGINA.index('<svg id="pou-svg"')
    return ET.fromstring(PAGINA[ini:PAGINA.index("</svg>", ini) + len("</svg>")])


def _formas(no):
    return [e for e in no.iter() if e.tag.rsplit("}", 1)[-1] in FORMAS]


BONECO = _boneco()
DESENHOS = {}
for g in BONECO.iter("g"):
    item = g.get("data-roupa") or (g.get("id") or "").partition("robot-acc-")[2]
    if item:
        DESENHOS.setdefault(item, []).append(g)
A_VENDA = {i["id"]: i["categoria"] for i in pet.listar_acessorios()["acessorios"] if i["categoria"] != "comida"}


@pytest.mark.parametrize("item,categoria", sorted(A_VENDA.items()))
def test_todo_item_a_venda_tem_desenho(item, categoria):
    if categoria == "tema":
        svg = ET.parse(QUARTOS / f"{item}.svg").getroot()
        assert svg.get("viewBox") == "0 0 1600 1000" and len(_formas(svg)) > 20
        return
    assert item in DESENHOS, f"a Loja vende '{item}', mas Nobi não tem esse desenho"
    assert all(_formas(g) for g in DESENHOS[item]), item
    assert all(g.get("style") == "display:none;" for g in DESENHOS[item]), "a roupa só aparece depois de vestida"
    if categoria == "skin":
        assert f'#pou-svg[data-armadura="{item}"]' in CORES, "a armadura muda a cor do corpo inteiro"


def test_nenhum_desenho_sobrando():
    quartos = {p.stem for p in QUARTOS.glob("*.svg")}
    assert set(DESENHOS) | quartos == set(A_VENDA)


def test_desenho_com_brilho_nunca_e_linha_reta():
    """Filtro em linha reta some no navegador: era por isso que o sabre de luz aparecia sem a lâmina."""
    for e in BONECO.iter("line"):
        reta = e.get("x1") == e.get("x2") or e.get("y1") == e.get("y2")
        assert not (reta and e.get("filter")), e.attrib


# --------------------------------------------------------------------------- vestir e tirar
def _pedir(rota, corpo):
    r = asyncio.run(TestClient(rs.app).post(f"/api/pet/{rota}", body=corpo))
    assert r.status_code == 200
    return r.json


def _usando():
    return set(asyncio.run(TestClient(rs.app).get("/api/pet/status")).json["acessorios"])


@pytest.fixture
def loja():
    guardado = pet.db.consultar_todos("SELECT id, comprado, equipado FROM inventario_acessorios;")
    antes = pet.db.consultar_um("SELECT acessorio_atual FROM bixinho_status WHERE id = 1;")["acessorio_atual"]
    saldo = pet.db.consultar_um("SELECT saldo FROM pote_fichas WHERE id = 1;")["saldo"]
    pet.db.executar_escrita("UPDATE inventario_acessorios SET comprado = 0, equipado = 0;")
    pet.db.executar_escrita("UPDATE pote_fichas SET saldo = 2000 WHERE id = 1;")
    yield lambda item: _pedir("acessorio/comprar", {"item_id": item})
    for i in guardado:
        pet.db.executar_escrita("UPDATE inventario_acessorios SET comprado = ?, equipado = ? WHERE id = ?;", (i["comprado"], i["equipado"], i["id"]))
    pet.db.executar_escrita("UPDATE bixinho_status SET acessorio_atual = ? WHERE id = 1;", (antes,))
    pet.db.executar_escrita("UPDATE pote_fichas SET saldo = ? WHERE id = 1;", (saldo,))


def test_uma_peca_por_lugar_do_corpo(loja):
    for item in ("coroa_ouro", "oculos_coracao", "capa_heroi", "tema_quarto_castelo", "skin_jarvis_dourado"):
        assert loja(item)["sucesso"]
    tudo = {"coroa_ouro", "oculos_coracao", "capa_heroi", "tema_quarto_castelo", "skin_jarvis_dourado"}
    assert _usando() == tudo, "vestir uma peça não pode apagar a outra que a criança comprou"

    # no mesmo lugar, a nova entra e a velha volta para o armário (e continua comprada)
    r = loja("chapeu_safari")
    assert set(r["acessorios"]) == _usando() == tudo - {"coroa_ouro"} | {"chapeu_safari"}
    loja("tema_quarto_dino")
    assert "tema_quarto_dino" in _usando() and "tema_quarto_castelo" not in _usando()
    r = _pedir("acessorio/equipar", {"item_id": "coroa_ouro"})
    assert r["sucesso"] and "coroa_ouro" in r["acessorios"] and "chapeu_safari" not in r["acessorios"]


def test_tirar_uma_peca_so_a_roupa_ou_tudo(loja):
    for item in ("coroa_ouro", "oculos_coracao", "tema_quarto_dino"):
        loja(item)
    r = _pedir("acessorio/desequipar", {"item_id": "oculos_coracao"})
    assert set(r["acessorios"]) == _usando() == {"coroa_ouro", "tema_quarto_dino"}
    # "Tirar a roupa", no Cuidar de Nobi: o quarto comprado continua
    assert _pedir("acessorio/desequipar", {"so_roupa": True})["acessorios"] == ["tema_quarto_dino"]
    assert _pedir("acessorio/desequipar", {})["acessorios"] == [] and _usando() == set()


def test_lanche_e_falta_de_moedas_nao_mexem_na_roupa(loja):
    loja("botas_foguete")
    r = loja("suco_estelar")
    assert r["sucesso"] and r["tipo"] == "comida" and r["acessorios"] == ["botas_foguete"]
    pet.db.executar_escrita("UPDATE pote_fichas SET saldo = 1 WHERE id = 1;")
    assert not loja("skate_hoverboard")["sucesso"] and _usando() == {"botas_foguete"}


def test_quem_ja_estava_usando_continua_e_agora_aparece(loja):
    """Quem comprou um item sem desenho na versão antiga não paga de novo: ele só passa a aparecer."""
    pet.db.executar_escrita("UPDATE inventario_acessorios SET comprado = 1, equipado = 1 WHERE id = 'orelhas_gato';")
    pet.db.executar_escrita("UPDATE bixinho_status SET acessorio_atual = 'orelhas_gato' WHERE id = 1;")
    estado = asyncio.run(TestClient(rs.app).get("/api/state?leve=1")).json["pet"]
    assert estado["acessorios"] == ["orelhas_gato"] and estado["acessorio"] == "orelhas_gato"


# --------------------------------------------------------------------------- dormir e acordar
def test_o_botao_manda_como_nobi_deve_ficar():
    """Antes o pedido era só "troque": se a tela e o sistema se desencontravam, o botão ficava ao contrário para sempre."""
    antes = pet.obter_status()["modo_dormir"]
    for dormir in (True, True, False, False, True):
        assert _pedir("abajur", {"dormir": dormir})["modo_dormir"] is dormir
        assert asyncio.run(TestClient(rs.app).get("/api/state?leve=1")).json["pet"]["modo_dormir"] is dormir
    # quem pede sem dizer nada continua trocando
    assert _pedir("abajur", {})["modo_dormir"] is False and _pedir("abajur", None)["modo_dormir"] is True
    _pedir("abajur", {"dormir": antes})

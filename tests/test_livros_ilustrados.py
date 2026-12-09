"""Livros ilustrados: coleções (lições, contos, escola, Bíblia) e uma cena desenhada em cada página."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402
import json
import os
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import livros_colecoes as lc  # noqa: E402
from biblioteca_livros import library_mgr  # noqa: E402

FUNDOS_JS = (RAIZ / "static" / "mobile" / "kid_ilustracoes.js").read_text(encoding="utf-8")


def _todos():
    return library_mgr.obter_todos_os_livros()


def test_tem_as_quatro_colecoes_com_livros():
    por = {}
    for b in _todos():
        por.setdefault(b.get("colecao"), []).append(b["id"])
    assert set(lc.IDS_COLECOES) <= set(por)
    assert len(por["contos"]) >= 8 and len(por["biblia"]) >= 8 and len(por["escola"]) >= 4
    for ident in ("tres_porquinhos", "chapeuzinho_vermelho", "arca_de_noe", "davi_e_golias", "nascimento_de_jesus", "primeiro_dia_escola"):
        assert any(ident in ids for ids in por.values()), ident


def test_toda_pagina_nativa_tem_cena_valida():
    for b in _todos():
        if b.get("origem") not in (None, "nativo") and b.get("colecao") != "licoes":
            continue
        for n, p in enumerate(b["pages"], 1):
            if b["id"] not in lc.CENAS_LICOES and b.get("colecao") == "licoes" and "cena" not in p:
                continue  # livros criados pelos pais/IA ganham cena automática no celular
            c = p["cena"]
            assert c["fundo"] in lc.FUNDOS, (b["id"], n)
            assert f"{c['fundo']}:" in FUNDOS_JS or f"{c['fundo']}: " in FUNDOS_JS, c["fundo"]
            assert 1 <= len(c["itens"]) <= 8, (b["id"], n)
            for it in c["itens"]:
                assert 0 <= it[1] <= 100 and 0 <= it[2] <= 100, (b["id"], n, it)
                assert all(a in lc.ANIMACOES for a in it[4].split()), (b["id"], n, it)
                # só emojis até a versão 11, que aparecem em Android antigo
                assert all(ord(ch) < 0x1FA70 for ch in it[0]), (b["id"], n, it[0])
            assert p["word"].lower() in p["text"].lower(), (b["id"], n, p["word"])


def test_licoes_antigas_ganharam_ilustracao():
    licoes = [b for b in _todos() if b["id"] in lc.CENAS_LICOES]
    assert len(licoes) == 16
    for b in licoes:
        assert len(lc.CENAS_LICOES[b["id"]]) == len(b["pages"]), b["id"]
        assert all("cena" in p for p in b["pages"])


def test_esconder_colecao_tira_da_crianca():
    sem_biblia = library_mgr.obter_todos_os_livros({"biblia"})
    assert not any(b.get("colecao") == "biblia" for b in sem_biblia)
    assert len(sem_biblia) == len(_todos()) - len([b for b in _todos() if b.get("colecao") == "biblia"])
    # coleção desconhecida é ignorada
    assert len(library_mgr.obter_todos_os_livros({"xyz"})) == len(_todos())


def test_livros_sao_json_e_o_celular_carrega_o_desenhista():
    json.dumps(_todos(), ensure_ascii=False)
    hud = texto_hud()
    assert hud.index("/static/mobile/kid_ilustracoes.js") < hud.index("/static/mobile/kid_jogos_classicos.js")
    assert "/static/mobile/kid_ilustracoes.js" in (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")
    js = (RAIZ / "static" / "mobile" / "kid_jogos_classicos.js").read_text(encoding="utf-8")
    assert "KidIlustracao" in js and "kh-colecao" in js
    srv = (RAIZ / "run_server.py").read_text(encoding="utf-8")
    assert '"/api/admin/livros/colecoes"' in srv and "esta_autenticado_admin(request)" in srv

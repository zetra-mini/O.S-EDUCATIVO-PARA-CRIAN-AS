"""Nobi chama a criança pelo nome do Painel dos Pais, nunca pelo padrão "Estrela"."""
import json
import re
from pathlib import Path
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

from nome_crianca import personalizar_json, personalizar_texto

RAIZ = Path(__file__).resolve().parent.parent


def test_troca_so_o_vocativo():
    assert personalizar_texto("Parabéns, Estrela! Você ganhou +1 Estrela!", "Miguel") == "Parabéns, Miguel! Você ganhou +1 Estrela!"
    assert personalizar_texto("Bip bip! Estrela, você tem 5 moedas", "Ana") == "Bip bip! Ana, você tem 5 moedas"
    assert personalizar_texto("Atenção Estrela! Hora do banho", "Ana") == "Atenção Ana! Hora do banho"
    assert personalizar_texto("Que sorriso lindo, estrela!", "Ana") == "Que sorriso lindo, Ana!"
    assert personalizar_texto("Você é uma superestrela!", "Ana") == "Você é uma superestrela!"
    # palavra, plural e personagem do livro ficam iguais
    for frase in ("E de Estrela!", "Noite das Estrelas", "Estrela encontrou um baú mágico", "a Estrela Azul"):
        assert personalizar_texto(frase, "Ana") == frase


def test_sem_nome_ou_nome_padrao_nao_muda():
    assert personalizar_texto("Oi, Estrela!", "") == "Oi, Estrela!"
    assert personalizar_texto("Oi, Estrela!", "Estrela") == "Oi, Estrela!"


def test_json_continua_valido_com_aspas_no_nome():
    corpo = json.dumps({"fala": "Muito bem, Estrela!"}, ensure_ascii=False)
    novo = personalizar_json(corpo, 'Lu "Lulu"')
    assert json.loads(novo)["fala"] == 'Muito bem, Lu "Lulu"!'


def test_hud_nao_tem_estrela_como_nome_fixo():
    js = texto_principal()
    assert "child_name || 'Estrela'" not in js
    assert "child_name) || 'Estrela'" not in js
    fixos = re.findall(r"(?:, |Atenção,? )Estrela[!?]", js)
    assert not fixos, fixos

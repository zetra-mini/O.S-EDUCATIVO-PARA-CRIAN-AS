"""
NOME DA CRIANÇA — fonte única no servidor.

Muitos módulos antigos têm frases como "Parabéns, Estrela!" escritas no código.
Em vez de depender de cada um, toda resposta JSON do servidor passa por
`personalizar_texto()`, que troca o "Estrela" usado para CHAMAR a criança
(vocativo) pelo nome configurado no Painel dos Pais.

Não troca: "Estrela" como palavra (E de Estrela, +1 Estrela, Estrelas, a
personagem "Estrela encontrou um baú" dos livros).

Código novo: use `brain.name` e não escreva "Estrela" direto.
"""
import json
import re

PADRAO = "Estrela"

# "…, Estrela!"  "Atenção Estrela!"  "Bip bip! Estrela, …"  "Oi Estrela."
_VOCATIVO = re.compile(
    r"(?:(?<=, )|(?<=Atenção )|(?<=Oi )|(?<=Olá )|(?<=! )|(?<=^)|(?<=\"))[Ee]strela(?=[!.,?])"
)


def personalizar_texto(texto: str, nome: str) -> str:
    """Troca o vocativo "Estrela" pelo nome da criança (se houver um nome diferente)."""
    nome = (nome or "").strip()
    if not texto or not nome or nome == PADRAO or PADRAO.lower() not in texto.lower():
        return texto
    return _VOCATIVO.sub(nome, texto)


def personalizar_json(corpo_json: str, nome: str) -> str:
    """Igual a personalizar_texto, para o corpo JSON de uma resposta (o nome é escapado para JSON)."""
    nome = (nome or "").strip()
    if not corpo_json or not nome or nome == PADRAO or PADRAO.lower() not in corpo_json.lower():
        return corpo_json
    return _VOCATIVO.sub(json.dumps(nome, ensure_ascii=False)[1:-1].replace("\\", "\\\\"), corpo_json)

"""
Quando a criança pede para Lumi: "quero assistir", "abrir a Netflix", "quero ver no YouTube"...

Se o desenho está liberado, Lumi comemora e abre o serviço pedido.
Se não está, Lumi explica com carinho e dá instruções do que fazer para poder assistir.
São 10 instruções, escolhidas conforme o motivo do bloqueio e o que a criança tem agora
(livros lidos, horário, moedas, missões do dia, loja com tempo de desenho).

As respostas variam para não ficarem repetidas. A função principal é pura (sem banco ou rede)
para ser fácil de testar; quem chama passa o estado atual.
"""

import random
import re
import unicodedata
from typing import Any, Dict, List, Optional

# ------------------------------------------------------------------------------
# Reconhecer o pedido
# ------------------------------------------------------------------------------


def _normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFD", (texto or "").lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


_SERVICO_NETFLIX = re.compile(r"\bnet\s?flix\b|\bnetiflix\b|\bnetflics\b")
_SERVICO_YOUTUBE = re.compile(r"\byou\s?tube\b|\byoutubi\b|\biutubi\b|\biutube\b|\byoutube kids\b")
_QUER_ASSISTIR = re.compile(
    r"\b(quero|queria|posso|pode|deixa|vamos|bora|abre|abrir|abra|coloca|colocar|bota|botar|liga|ligar|ver|assistir|assisti)\b"
)
_PALAVRA_VIDEO = re.compile(r"\b(assistir|assisti|desenho|desenhos|desenhinho|filme|filminho|filmes|video|videos|cinema|tv|televisao)\b")
# "desenhar" / "fazer um desenho" é pintura, não vídeo
_EH_PINTURA = re.compile(r"\b(desenhar|pintar|colorir|fazer um desenho|fazer desenho|lousa)\b")


def detectar_servico(texto: str) -> str:
    t = _normalizar(texto)
    if _SERVICO_NETFLIX.search(t):
        return "netflix"
    if _SERVICO_YOUTUBE.search(t):
        return "youtube"
    return ""


def eh_pedido_desenho(texto: str) -> bool:
    """True para 'quero assistir', 'abrir a Netflix', 'quero ver no YouTube', 'posso ver desenho?'..."""
    t = _normalizar(texto)
    if not t or _EH_PINTURA.search(t):
        return False
    if detectar_servico(t):
        return True
    if _PALAVRA_VIDEO.search(t) and _QUER_ASSISTIR.search(t):
        return True
    return False


# ------------------------------------------------------------------------------
# As 10 instruções do que fazer para poder assistir
# ------------------------------------------------------------------------------

def _minutos(seg: int) -> str:
    m = max(1, round(max(0, int(seg)) / 60))
    return "1 minuto" if m == 1 else f"{m} minutos"


def _livros(n: int) -> str:
    return "um livrinho" if n == 1 else f"{n} livrinhos"


INSTRUCOES = {
    # 1. ler o livro que falta
    "ler_livro": lambda c: f"Primeiro vamos ler {_livros(c['faltam'])} na Biblioteca. Depois o desenho abre!",
    # 2. meta progressiva de leitura do dia
    "ler_meta": lambda c: f"Hoje a meta é ler {_livros(c['meta'])}, e você já leu {c['lidos']}. {'Falta' if c['faltam'] == 1 else 'Faltam'} só {_livros(c['faltam'])}!",
    # 3. pedir autorização aos pais (com aviso automático para o celular deles)
    "pedir_pais": lambda c: (
        "Já mandei um recadinho para o papai e a mamãe dizendo que você quer assistir. Se eles deixarem, o desenho abre na hora!"
        if c.get("pais_avisados") else
        "Você pode pedir autorização para o papai ou a mamãe. Eles liberam o desenho pelo celular deles."
    ),
    # 4. pedir com educação
    "pedir_educado": lambda c: "Peça com educação e um sorriso: papai, mamãe, posso assistir um pouquinho, por favor?",
    # 5. esperar o horário combinado
    "horario": lambda c: f"O horário do desenho é {c['horario']}. Falta pouquinho! Quando chegar a hora, é só me chamar.",
    # 6. fazer a missão do dia
    "missao": lambda c: f"Que tal fazer a sua missão de hoje: {c['missao']}? Depois mostre para o papai ou a mamãe!",
    # 7. trocar moedas por tempo na Loja
    "loja": lambda c: f"Você tem {c['moedas']} moedas! Na Loja dá para trocar por tempo de desenho: {c['produto']}.",
    # 8. juntar moedas para comprar tempo
    "loja_juntar": lambda c: f"Junte moedas nos joguinhos e nas missões. Com {c['preco']} moedas você compra tempo de desenho na Loja!",
    # 9. amanhã tem mais
    "amanha": lambda c: "O tempo de desenho de hoje já foi todo usado. Amanhã tem mais, e seus olhinhos agradecem o descanso!",
    # 10. brincar de outra coisa enquanto isso
    "alternativa": lambda c: "Enquanto isso, que tal pintar na lousa, tocar piano ou ouvir uma historinha comigo?",
}

ABERTURAS = {
    "need_book": [
        "Ainda não dá, {nome}. O desenho abre depois da leitura!",
        "Quase, {nome}! Antes do desenho vem uma historinha.",
        "Hmm, {nome}, o cinema está esperando um livrinho primeiro.",
        "{nome}, o combinado da família é: primeiro ler, depois assistir!",
    ],
    "outside_schedule": [
        "Ainda não é a hora do desenho, {nome}.",
        "O cinema está fechadinho agora, {nome}.",
        "{nome}, o desenho tem hora certa, e ainda não chegou.",
    ],
    "time_up": [
        "O desenho de hoje já acabou, {nome}.",
        "Hoje já teve bastante desenho, {nome}!",
        "{nome}, a gente já assistiu todo o tempo de hoje.",
    ],
    "outro": [
        "Agora o desenho não está liberado, {nome}.",
        "Ainda não posso abrir o desenho, {nome}.",
    ],
}

LIBERADO = [
    "Oba, {nome}! Você tem {tempo} de desenho. {abrindo}",
    "Pode sim, {nome}! Tem {tempo} para assistir. {abrindo}",
    "Hora do desenho, {nome}! São {tempo}. {abrindo}",
    "Que legal, {nome}! O desenho está liberado: {tempo}. {abrindo}",
]
LIBERADO_PAIS = [
    "Oba, {nome}! O papai ou a mamãe liberou {tempo} de desenho. {abrindo}",
    "Que presente, {nome}! Os seus pais deixaram você assistir {tempo}. {abrindo}",
]


def _abrindo(servico: str) -> str:
    if servico == "netflix":
        return "Abrindo a Netflix!"
    if servico == "youtube":
        return "Abrindo o YouTube Kids!"
    return "Escolha o YouTube Kids ou a Netflix."


def _escolher_instrucoes(motivo: str, ctx: Dict[str, Any], rng: random.Random) -> List[str]:
    """Uma instrução principal (a que resolve o bloqueio) + uma extra, sem repetir."""
    tem_loja = bool(ctx.get("produto"))
    pode_comprar = tem_loja and ctx.get("moedas", 0) >= ctx.get("preco", 10 ** 9)
    loja = ["loja"] if pode_comprar else (["loja_juntar"] if tem_loja else [])
    missao = ["missao"] if ctx.get("missao") else []
    pedir = ["pedir_pais", "pedir_educado"]

    if motivo == "need_book":
        principal = "ler_meta" if ctx.get("meta", 1) > 1 else "ler_livro"
        extras = pedir + missao  # a Loja recusa tempo de desenho enquanto falta ler
    elif motivo == "outside_schedule":
        principal = "horario" if ctx.get("horario") else "pedir_pais"
        extras = pedir + loja + ["alternativa"]
    elif motivo == "time_up":
        principal = "amanha"
        extras = pedir + loja + missao + ["alternativa"]
    else:
        principal = "pedir_pais"
        extras = ["pedir_educado", "alternativa"] + missao
    # o recado automático para os pais sempre aparece quando foi enviado
    if ctx.get("pais_avisados") and principal != "pedir_pais":
        return [principal, "pedir_pais"]
    extras = [e for e in extras if e != principal]
    return [principal, rng.choice(extras)] if extras else [principal]


def montar_resposta(
    nome: str,
    texto: str,
    perm: Dict[str, Any],
    moedas: int = 0,
    produto_tempo: Optional[Dict[str, Any]] = None,
    missao_pendente: str = "",
    pais_avisados: bool = False,
    rng: Optional[random.Random] = None,
) -> Dict[str, Any]:
    """Resposta no formato de /api/comando/interpretar."""
    rng = rng or random.Random()
    nome = (nome or "Estrela").strip() or "Estrela"
    servico = detectar_servico(texto)

    if perm.get("allowed"):
        modelos = LIBERADO_PAIS if perm.get("liberado_pelos_pais") else LIBERADO
        fala = rng.choice(modelos).format(nome=nome, tempo=_minutos(perm.get("remaining_sec", 0)), abrindo=_abrindo(servico))
        return {
            "ok": True,
            "intencao": "abrir_cinema",
            "resposta_voz": fala,
            "acao_frontend": "abrir_cinema",
            "dados": {
                "servico": servico,
                "remaining_sec": int(perm.get("remaining_sec", 0)),
                "total_sec": int(perm.get("total_sec", 0)),
                "instrucoes": [],
            },
        }

    motivo = perm.get("reason") or "outro"
    lidos = int(perm.get("books_read", 0) or 0)
    meta = int(perm.get("books_required", 1) or 1)
    ctx = {
        "nome": nome,
        "lidos": lidos,
        "meta": meta,
        "faltam": max(1, meta - lidos),
        "horario": str(perm.get("schedule") or ""),
        "moedas": int(moedas or 0),
        "produto": (produto_tempo or {}).get("titulo", ""),
        "preco": int((produto_tempo or {}).get("custo_fichas", 0) or 0),
        "missao": missao_pendente,
        "pais_avisados": pais_avisados,
    }
    escolhidas = _escolher_instrucoes(motivo, ctx, rng)
    abertura = rng.choice(ABERTURAS.get(motivo, ABERTURAS["outro"])).format(nome=nome)
    fala = " ".join([abertura] + [INSTRUCOES[i](ctx) for i in escolhidas])
    return {
        "ok": True,
        "intencao": "cinema_bloqueado",
        "resposta_voz": fala,
        "acao_frontend": "cinema_bloqueado",
        "dados": {"servico": servico, "motivo": motivo, "instrucoes": escolhidas, "pais_avisados": pais_avisados},
    }

"""Módulo de busca educativa segura (RAG curado) para potencializar a IA local do JARVIS Kids OS.

Consulta apenas fontes estruturadas e livres de anúncios (Wikipédia PT-BR REST API),
aplica filtragem rigorosa pré e pós-busca para público infantil (4+ anos), mantém
cache limitado em memória e faz fallback instantâneo quando o celular estiver offline.
"""
from __future__ import annotations

from collections import OrderedDict
import json
import re
import threading
import time
import urllib.parse
import urllib.request

_USER_AGENT = "JarvisKidsOS/6.2 (https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS; python-urllib)"
_CACHE_TTL_OK_S = 86400.0
_CACHE_TTL_FALHA_S = 300.0
_CACHE_MAX_ENTRADAS = 64

_LOCK = threading.Lock()
_CACHE: OrderedDict[str, tuple[float, dict]] = OrderedDict()

# Frases introdutórias comuns de crianças ao perguntar por voz
_PREFIXOS_PERGUNTA = (
    r"^(?:ei|oi|ol[áa]|jarvis|rob[ôo]|amigo)\b[\s,!:.-]*",
    r"^(?:me\s+fala|me\s+diga|me\s+conta|me\s+explica|fale\s+sobre|conta\s+sobre)\b[\s,:-]*",
    r"^(?:voc[êe]\s+sabe|sabe\s+me\s+dizer|queria\s+saber)\b[\s,:-]*",
    r"^(?:o\s+que\s+[ée]|o\s+que\s+s[ãa]o|quem\s+[ée]|quem\s+foi|onde\s+fica|como\s+funciona|como\s+[ée]|como\s+s[ãa]o|por\s+que|porque|qual\s+[ée]|quais\s+s[ãa]o|de\s+onde\s+vem|para\s+que\s+serve)\b[\s,:-]*",
)

_STOPWORDS_PT = {
    "a", "o", "as", "os", "um", "uma", "uns", "umas",
    "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
    "e", "ou", "para", "pra", "com", "por", "que", "sobre", "eh", "é", "sao", "são",
    "serve", "vivem", "vive", "comem", "come", "significa",
}

_CONVERSA_PURAMENTE_PESSOAL = {
    "oi", "ola", "olá", "tudo bem", "bom dia", "boa tarde", "boa noite",
    "te amo", "gosto de voce", "gosto de você", "obrigado", "obrigada",
    "valeu", "tchau", "ate logo", "até logo", "brincar", "jogar", "cantar",
}

# Bloqueio rigoroso pré e pós-busca para manter segurança absoluta para crianças pequenas
_PADRAO_PROIBIDO_INFANTIL = re.compile(
    r"\b("
    r"sexo|sexual\w*|porn[oô]\w*|er[oó]t\w*|nudez|nu(?:a|s)?\b|genit\w*|orgasm\w*|prostit\w*|"
    r"suic[ií]d\w*|automutil\w*|enforc\w*|overdose|"
    r"homic[ií]d\w*|assassin\w*|estupr\w*|pedofil\w*|abuso\s+sexual|terroris\w*|massacre|chacina|"
    r"coca[ií]na|hero[ií]na|maconha|crack|metanfetamina|trafico\s+de\s+drogas|tr[áa]fico|"
    r"porra|caralho|puta|fdp|merda|buceta|p[êe]nis|vagina|"
    r"fuzil|metralhadora|pistola|arma\s+de\s+fogo|bomba\s+at[ôo]mica|explosivo"
    r")\b",
    re.IGNORECASE,
)


def eh_conteudo_seguro(texto: str) -> bool:
    """Retorna True somente se o texto não contiver termos adultos, violentos ou inadequados."""
    if not texto or not isinstance(texto, str):
        return False
    return _PADRAO_PROIBIDO_INFANTIL.search(texto) is None


def extrair_termo_busca_ptbr(pergunta: str) -> str:
    """Extrai o assunto principal da pergunta da criança para consulta limpa na enciclopédia."""
    bruto = re.sub(r"</?MENSAGEM_USUARIO>", " ", str(pergunta or ""), flags=re.IGNORECASE)
    bruto = re.sub(r"[?!.,;:()\[\]{}\"'`~*#]", " ", bruto)
    limpo = re.sub(r"\s+", " ", bruto).strip().lower()
    if not limpo or limpo in _CONVERSA_PURAMENTE_PESSOAL:
        return ""

    # Remove prefixos repetidos ("oi jarvis me fala o que é ...")
    alterado = True
    while alterado:
        alterado = False
        for padrao in _PREFIXOS_PERGUNTA:
            novo = re.sub(padrao, "", limpo, flags=re.IGNORECASE).strip()
            if novo != limpo:
                limpo = novo
                alterado = True

    palavras = [p for p in limpo.split() if p not in _STOPWORDS_PT]
    if not palavras:
        return ""
    termo = " ".join(palavras[:4]).strip()
    if len(termo) < 3 or termo in _CONVERSA_PURAMENTE_PESSOAL:
        return ""
    return termo


def _limpar_resumo_ptbr(texto: str, max_chars: int = 320) -> str:
    """Remove notas técnicas/citações da Wikipédia e limita a até 2 frases curtas."""
    limpo = re.sub(r"\[[^\]]{1,45}\]\??", "", str(texto or ""))
    # Remove parênteses longos com pronúncia IPA ou datas enciclopédicas no início
    limpo = re.sub(r"\([^()]{0,90}\)", "", limpo)
    limpo = re.sub(r"\s+([.,!?;:])", r"\1", limpo)
    limpo = re.sub(r"\s+", " ", limpo).strip()
    if not limpo:
        return ""

    partes = re.split(r"(?<=[.!?])\s+", limpo)
    selecionado = ""
    for parte in partes[:2]:
        parte = parte.strip()
        if not parte:
            continue
        candidato = f"{selecionado} {parte}".strip() if selecionado else parte
        if len(candidato) <= max_chars or not selecionado:
            selecionado = candidato
        else:
            break

    if len(selecionado) > max_chars:
        corte = selecionado[: max_chars - 3].rsplit(" ", 1)[0].strip()
        selecionado = (corte or selecionado[: max_chars - 3]).rstrip(".,;:") + "..."
    return selecionado


def _http_get_json(url: str, timeout: float = 2.2):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": _USER_AGENT,
            "Accept": "application/json",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if getattr(resp, "status", 200) != 200:
            raise RuntimeError(f"HTTP {resp.status}")
        return json.loads(resp.read().decode("utf-8", errors="ignore"))


def _consultar_resumo_wikipedia(titulo: str, timeout: float = 2.2) -> dict | None:
    slug = urllib.parse.quote(titulo.strip().replace(" ", "_"), safe="")
    url = f"https://pt.wikipedia.org/api/rest_v1/page/summary/{slug}"
    dados = _http_get_json(url, timeout=timeout)
    if not isinstance(dados, dict):
        return None
    if dados.get("type") == "disambiguation":
        return None
    title_ok = str(dados.get("title") or titulo).strip()
    extract = str(dados.get("extract") or "").strip()
    if not extract:
        return None
    if not eh_conteudo_seguro(f"{title_ok} {extract}"):
        return None
    resumo = _limpar_resumo_ptbr(extract)
    if not resumo or not eh_conteudo_seguro(resumo):
        return None
    return {
        "ok": True,
        "titulo": title_ok,
        "resumo": resumo,
        "fonte": "Wikipédia PT-BR",
    }


def buscar_fato_educativo_seguro(pergunta: str, timeout: float = 2.2) -> dict:
    """
    Busca um resumo educativo curto e seguro em Português do Brasil para apoiar o modelo local.
    Retorna dict com `ok`, `titulo`, `resumo`, `fonte`, `cache_hit` ou `motivo` sem lançar exceções.
    """
    if not eh_conteudo_seguro(pergunta):
        return {"ok": False, "motivo": "pergunta_bloqueada_seguranca"}

    termo = extrair_termo_busca_ptbr(pergunta)
    if not termo:
        return {"ok": False, "motivo": "conversa_curta_ou_sem_topico"}

    agora = time.monotonic()
    with _LOCK:
        cached = _CACHE.get(termo)
        if cached is not None:
            expira_em, valor = cached
            if agora < expira_em:
                _CACHE.move_to_end(termo)
                return {**valor, "cache_hit": True}
            _CACHE.pop(termo, None)

    resultado = {"ok": False, "motivo": "nao_encontrado"}
    try:
        candidatos = [termo.capitalize(), termo]
        for cand in candidatos:
            try:
                res_direto = _consultar_resumo_wikipedia(cand, timeout=timeout)
                if res_direto:
                    resultado = res_direto
                    break
            except Exception:
                pass

        if not resultado.get("ok"):
            os_url = (
                "https://pt.wikipedia.org/w/api.php?action=opensearch"
                f"&search={urllib.parse.quote(termo)}&limit=3&namespace=0&format=json"
            )
            os_dados = _http_get_json(os_url, timeout=timeout)
            titulos = os_dados[1] if isinstance(os_dados, list) and len(os_dados) > 1 else []
            for t in titulos:
                if not isinstance(t, str) or not eh_conteudo_seguro(t):
                    continue
                if "desambiguação" in t.lower():
                    continue
                try:
                    res_cand = _consultar_resumo_wikipedia(t, timeout=timeout)
                    if res_cand:
                        resultado = res_cand
                        break
                except Exception:
                    continue
    except Exception:
        resultado = {"ok": False, "motivo": "offline_ou_timeout"}

    ttl = _CACHE_TTL_OK_S if resultado.get("ok") else _CACHE_TTL_FALHA_S
    with _LOCK:
        _CACHE[termo] = (agora + ttl, dict(resultado))
        _CACHE.move_to_end(termo)
        while len(_CACHE) > _CACHE_MAX_ENTRADAS:
            _CACHE.popitem(last=False)

    return {**resultado, "cache_hit": False}


def formatar_resposta_infantil_com_fato(fato: dict, nome_crianca: str = "Campeão") -> str:
    """Formata um fato verificado para fala infantil quando o llama-server não está ativo."""
    resumo = str((fato or {}).get("resumo") or "").strip()
    if not resumo:
        return ""
    return f"Olha que descoberta legal, {nome_crianca}! {resumo} Que curioso, né?"


def limpar_cache_busca_segura() -> None:
    """Limpa o cache em memória (útil em testes unitários)."""
    with _LOCK:
        _CACHE.clear()

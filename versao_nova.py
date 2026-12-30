"""Aviso de versão nova no Painel dos Pais: pergunta ao GitHub qual é a última publicada.

Nada da família vai no pedido (o GitHub só vê o endereço de internet, como qualquer site). A resposta vale
por algumas horas; sem internet ou com erro, não afirma nada.
"""
import re
import threading
import time
from typing import Optional

from registro_falhas import falha_ignorada

REPOSITORIO = "zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS"
URL_ULTIMA = f"https://api.github.com/repos/{REPOSITORIO}/releases/latest"
PAGINA = f"https://github.com/{REPOSITORIO}/releases/latest"
VALIDADE_OK = 6 * 3600
VALIDADE_ERRO = 30 * 60
_cache = {"quando": 0.0, "dados": None}
_cache_lock = threading.Lock()


def _numeros(versao):
    m = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", str(versao or "").strip())
    return tuple(int(x) for x in m.groups()) if m else None


def mais_nova(publicada, atual) -> bool:
    p, a = _numeros(publicada), _numeros(atual)
    return bool(p and a and p > a)


def ultima_publicada(agora: Optional[float] = None) -> Optional[dict]:
    """{'versao': 'x.y.z', 'apk': endereço do APK da criança ou ''}, ou None quando não dá para saber."""
    agora = time.time() if agora is None else agora
    with _cache_lock:
        validade = VALIDADE_OK if _cache["dados"] else VALIDADE_ERRO
        if _cache["quando"] and 0 <= agora - _cache["quando"] < validade:
            return _cache["dados"]
    dados = None
    try:
        import requests

        r = requests.get(URL_ULTIMA, timeout=6, headers={"Accept": "application/vnd.github+json", "User-Agent": "NobiKids"})
        r.raise_for_status()
        resposta = r.json()
        versao = str(resposta.get("tag_name") or "").lstrip("v")
        if _numeros(versao):
            nomes_apk = (
                f"nobi-kids-os-{versao}-android.apk",
                f"jarvis-kids-os-{versao}-android.apk",
            )
            ativos = resposta.get("assets") or []
            apk = next(
                (a.get("browser_download_url", "") for nome in nomes_apk for a in ativos if a.get("name") == nome),
                "",
            )
            dados = {"versao": versao, "apk": apk if apk.startswith(f"https://github.com/{REPOSITORIO}/") else ""}
    except Exception:
        falha_ignorada()
    with _cache_lock:
        _cache.update(quando=agora, dados=dados)
    return dados

"""
IDIOMAS DO LUMI (Nobi Kids + Nobi Pais) — fonte única no servidor.

Como funciona (veja também docs/ARQUITETURA.md, seção Idiomas):
  1. O idioma fica em config["idioma"] ("pt", "en" ou "es"). Vale para a tela da
     criança, o Painel dos Pais (também dentro do app Nobi Pais), a voz e a IA.
  2. Textos fixos mais usados: dicionários em static/i18n/<idioma>.json (instantâneo, sem internet).
  3. Todo o resto (falas e textos antigos escritos em português no código): traduzido uma vez
     pela IA configurada no Painel e GUARDADO na tabela `traducoes`. Da segunda vez em diante
     sai da memória, sem internet e sem custo.
  4. Sem IA configurada e sem tradução guardada: o texto aparece em português (nunca quebra).

Código novo: escreva o texto em português normalmente. Se for um texto fixo de tela,
acrescente a tradução em static/i18n/en.json e es.json (o teste confere que os 3 têm as mesmas chaves).
"""
import hashlib
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from typing import Dict, List, Optional

from registro_falhas import falha_ignorada

PADRAO = "pt"

IDIOMAS: Dict[str, Dict[str, str]] = {
    "pt": {"nome": "Português", "bandeira": "🇧🇷", "fala": "pt-BR", "nome_ia": "Português do Brasil"},
    "en": {"nome": "English", "bandeira": "🇺🇸", "fala": "en-US", "nome_ia": "English (United States)"},
    "es": {"nome": "Español", "bandeira": "🇪🇸", "fala": "es-ES", "nome_ia": "Español"},
}

# Voz neural (edge-tts) de cada idioma: mantém o "jeito" da voz escolhida no Painel (masculina/feminina)
_VOZ_MASCULINA = {"pt": "pt-BR-AntonioNeural", "en": "en-US-GuyNeural", "es": "es-MX-JorgeNeural"}
_VOZ_FEMININA = {"pt": "pt-BR-FranciscaNeural", "en": "en-US-AnaNeural", "es": "es-MX-DaliaNeural"}
_PERFIS_MASCULINOS = ("antonio", "fabio", "charon", "fenrir", "puck")


def normalizar_idioma(valor) -> str:
    """'en-US', 'EN', 'english' -> 'en'. Desconhecido -> 'pt'."""
    v = str(valor or "").strip().lower()
    if v.startswith("en") or v in ("ingles", "inglês"):
        return "en"
    if v.startswith("es") or v in ("espanhol", "español", "espanol"):
        return "es"
    return "pt"


def voz_edge_para(idioma: str, perfil_voz: str) -> Optional[str]:
    """Voz edge-tts do idioma (None = usar a voz do perfil, que já é pt-BR)."""
    idioma = normalizar_idioma(idioma)
    if idioma == "pt":
        return None
    masc = any(m in str(perfil_voz or "").lower() for m in _PERFIS_MASCULINOS)
    return (_VOZ_MASCULINA if masc else _VOZ_FEMININA)[idioma]


def instrucao_idioma_ia(idioma: str) -> str:
    """Regra de idioma para o prompt da IA da criança."""
    info = IDIOMAS[normalizar_idioma(idioma)]
    return f"Responda sempre em {info['nome_ia']}"


# Comandos de voz em inglês/espanhol: as palavras-chave viram as do português (o resto vai igual para a IA)
_COMANDOS = {
    "en": [("brightness", "brilho"), ("open", "abrir"), ("play", "brincar"), ("games", "jogos"), ("game", "jogo"),
           ("story", "história"), ("stories", "histórias"), ("book", "livro"), ("read", "ler"), ("music", "música"),
           ("paint", "pintar"), ("draw", "desenhar"), ("cartoon", "desenho"), ("cartoons", "desenhos"),
           ("dinosaur", "dinossauro"), ("dinosaurs", "dinossauros"), ("weather", "clima"), ("coins", "moedas"),
           ("what time", "que horas"), ("planets", "planetas"), ("animals", "bichos"), ("numbers", "números"),
           ("letters", "letras"), ("chess", "xadrez"), ("percent", "por cento"), ("lower", "baixar"), ("raise", "aumentar"), ("increase", "aumentar"), ("decrease", "baixar"),
           ("five", "cinco"), ("minimum", "mínimo"), ("ten", "dez"), ("thirty", "trinta"), ("forty", "quarenta"), ("fifty", "cinquenta"), ("twenty", "vinte"), ("half", "metade")],
    "es": [("brillo", "brilho"), ("abrir", "abrir"), ("jugar", "brincar"), ("juegos", "jogos"), ("juego", "jogo"),
           ("cuento", "história"), ("cuentos", "histórias"), ("libro", "livro"), ("leer", "ler"), ("música", "música"),
           ("pintar", "pintar"), ("dibujos", "desenhos"), ("dibujo", "desenho"), ("dinosaurio", "dinossauro"),
           ("dinosaurios", "dinossauros"), ("monedas", "moedas"), ("qué hora", "que horas"), ("planetas", "planetas"),
           ("animales", "bichos"), ("números", "números"), ("letras", "letras"), ("ajedrez", "xadrez"),
           ("por ciento", "por cento"), ("bajar", "baixar"), ("subir", "aumentar"), ("baja", "baixar"), ("sube", "aumentar"), ("diez", "dez"), ("treinta", "trinta"),
           ("cuarenta", "quarenta"), ("cincuenta", "cinquenta"), ("veinte", "vinte"), ("mitad", "metade")],
}


def comando_em_portugues(texto: str, idioma: str) -> str:
    """'Nobi, open the games' -> 'Nobi, abrir the jogos' (só as palavras-chave; serve para achar a intenção)."""
    idioma = normalizar_idioma(idioma)
    if idioma == "pt" or not texto:
        return texto
    t = str(texto)
    for de, para in sorted(_COMANDOS[idioma], key=lambda x: -len(x[0])):
        t = re.sub(r"\b" + re.escape(de) + r"\b", para, t, flags=re.IGNORECASE)
    return t


# ----------------------------------------------------------------------------
# Tradução com memória permanente (tabela `traducoes`)
# ----------------------------------------------------------------------------
_SO_SIMBOLOS = re.compile(r"^[\W\d_]+$", re.UNICODE)
MAX_TEXTOS_POR_PEDIDO = 40
MAX_CARACTERES = 500


def _chave(texto: str) -> str:
    return hashlib.sha1(texto.encode("utf-8")).hexdigest()


class Tradutor:
    """Traduz textos do português para o idioma escolhido, guardando cada tradução para sempre."""

    def __init__(self, db, brain):
        self.db = db
        self.brain = brain
        self._lock = threading.Lock()
        self._memoria: Dict[str, str] = {}
        self._ia_falhou_ate = 0.0
        try:
            self.db.executar_escrita(
                "CREATE TABLE IF NOT EXISTS traducoes ("
                " idioma TEXT NOT NULL, chave TEXT NOT NULL, origem TEXT NOT NULL,"
                " traducao TEXT NOT NULL, criado_em REAL NOT NULL,"
                " PRIMARY KEY (idioma, chave));"
            )
        except Exception:
            falha_ignorada()

    # -- dicionários fixos (static/i18n/<idioma>.json), com {n0} para números e {nome} para o nome --
    _dicionarios: Dict[str, Dict[str, str]] = {}

    def _dicionario(self, idioma: str) -> Dict[str, str]:
        if idioma not in self._dicionarios:
            import os
            caminho = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "i18n", f"{idioma}.json")
            try:
                with open(caminho, "r", encoding="utf-8") as f:
                    self._dicionarios[idioma] = (json.load(f) or {}).get("textos", {}) or {}
            except Exception:
                self._dicionarios[idioma] = {}
        return self._dicionarios[idioma]

    def _pelo_dicionario(self, idioma: str, texto: str) -> Optional[str]:
        dic = self._dicionario(idioma)
        if not dic:
            return None
        limpo = texto.strip()
        nome = ""
        try:
            nome = str(self.brain.name or "")
        except Exception:
            nome = ""
        valores: List[str] = []
        molde = limpo.replace(nome, "{nome}") if len(nome) > 1 else limpo

        def _num(m):
            valores.append(m.group(0))
            return "{n%d}" % (len(valores) - 1)

        molde = re.sub(r"\d+(?:[.,:]\d+)*", _num, molde)
        tr = dic.get(molde)
        if tr is None:
            return None
        tr = re.sub(r"\{n(\d+)\}", lambda m: valores[int(m.group(1))] if int(m.group(1)) < len(valores) else "", tr)
        return texto.replace(limpo, tr.replace("{nome}", nome))

    # -- memória --------------------------------------------------------------
    def _buscar(self, idioma: str, textos: List[str]) -> Dict[str, str]:
        achados: Dict[str, str] = {}
        faltam = []
        for t in textos:
            d = self._pelo_dicionario(idioma, t)
            if d is not None:
                achados[t] = d
                continue
            k = f"{idioma}:{_chave(t)}"
            if k in self._memoria:
                achados[t] = self._memoria[k]
            else:
                faltam.append(t)
        for t in faltam:
            try:
                row = self.db.consultar_um(
                    "SELECT traducao FROM traducoes WHERE idioma = ? AND chave = ?;", (idioma, _chave(t))
                )
            except Exception:
                row = None
                falha_ignorada()
            if row:
                trad = row["traducao"] if isinstance(row, dict) else row[0]
                achados[t] = trad
                self._memoria[f"{idioma}:{_chave(t)}"] = trad
        return achados

    def _guardar(self, idioma: str, pares: Dict[str, str]) -> None:
        for origem, trad in pares.items():
            self._memoria[f"{idioma}:{_chave(origem)}"] = trad
            try:
                self.db.executar_escrita(
                    "INSERT OR REPLACE INTO traducoes (idioma, chave, origem, traducao, criado_em) VALUES (?, ?, ?, ?, ?);",
                    (idioma, _chave(origem), origem, trad, time.time()),
                )
            except Exception:
                falha_ignorada()

    # -- IA ---------------------------------------------------------------------
    def _prompt(self, idioma: str, textos: List[str]) -> str:
        alvo = IDIOMAS[idioma]["nome_ia"]
        return (
            f"Translate each Brazilian Portuguese text in the JSON array to {alvo}. "
            "It is an educational app for children aged 4 to 10: keep it simple, warm and friendly. "
            "Keep emojis, numbers, punctuation and anything inside {curly braces} exactly as they are. "
            "Keep person names unchanged. Answer ONLY with a JSON array of strings, same length and order.\n"
            + json.dumps(textos, ensure_ascii=False)
        )

    def _chamar_ia(self, prompt: str) -> str:
        b = self.brain
        tentativas = []
        # Só envia textos para IA na internet se os pais deram consentimento explícito no painel
        if bool((getattr(b, "config", None) or {}).get("ia_nuvem_consentimento", False)):
            try:
                k = b.get_effective_gemini_key()
                if k:
                    tentativas.append(("gemini", k))
                k = b.get_effective_openai_key()
                if k:
                    tentativas.append(("openai", k))
                k = b.get_effective_groq_key()
                if k:
                    tentativas.append(("groq", k))
            except Exception:
                falha_ignorada()
        for prov, key in tentativas:
            try:
                if prov == "gemini":
                    modelo = str(b.config.get("gemini_model") or "gemini-2.5-flash")
                    url = (
                        "https://generativelanguage.googleapis.com/v1beta/models/"
                        f"{urllib.parse.quote(modelo, safe='')}:generateContent?key={urllib.parse.quote(key, safe='')}"
                    )
                    corpo = {
                        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 4000,
                                             "responseMimeType": "application/json"},
                    }
                    if modelo.startswith("gemini-2.5"):
                        corpo["generationConfig"]["thinkingConfig"] = {"thinkingBudget": 0}
                    req = urllib.request.Request(url, data=json.dumps(corpo).encode("utf-8"),
                                                 headers={"Content-Type": "application/json"}, method="POST")
                    with urllib.request.urlopen(req, timeout=20) as r:
                        d = json.loads(r.read().decode("utf-8"))
                    partes = ((d.get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
                    return "".join(str(p.get("text", "")) for p in partes if not p.get("thought"))
                url = ("https://api.openai.com/v1/chat/completions" if prov == "openai"
                       else "https://api.groq.com/openai/v1/chat/completions")
                modelo = (b.config.get("openai_model", "gpt-4o-mini") if prov == "openai"
                          else b.config.get("groq_model", "llama-3.3-70b-versatile"))
                corpo = {"model": modelo, "temperature": 0.2, "max_tokens": 4000,
                         "messages": [{"role": "user", "content": prompt}]}
                req = urllib.request.Request(url, data=json.dumps(corpo).encode("utf-8"), method="POST",
                                             headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
                with urllib.request.urlopen(req, timeout=20) as r:
                    d = json.loads(r.read().decode("utf-8"))
                return str(d["choices"][0]["message"]["content"])
            except Exception:
                falha_ignorada()
        # Fallback opcional 100% offline: usa llama-server local (8081) se ativo no aparelho
        try:
            ep = str(b.config.get("llama_local_url") or "http://127.0.0.1:8081/v1/chat/completions").strip()
            if ep:
                if not ep.endswith("/chat/completions"):
                    ep = ep.rstrip("/") + "/v1/chat/completions"
                modelo = str(b.config.get("llama_local_model") or "Llama-3.2-1B-Instruct-Q4_K_M.gguf")
                corpo = {
                    "model": modelo,
                    "temperature": 0.2,
                    "max_tokens": 512,
                    "stream": False,
                    "messages": [{"role": "user", "content": prompt}],
                }
                req = urllib.request.Request(
                    ep,
                    data=json.dumps(corpo, ensure_ascii=False).encode("utf-8"),
                    headers={"Content-Type": "application/json", "Accept": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=4.0) as r:
                    d = json.loads(r.read().decode("utf-8", errors="ignore"))
                choices = d.get("choices") or []
                if choices and isinstance(choices[0], dict):
                    msg = (choices[0].get("message") or {}).get("content") or ""
                    if msg.strip():
                        return str(msg)
        except Exception:
            falha_ignorada()
        return ""

    @staticmethod
    def _ler_lista(resposta: str, n: int) -> Optional[List[str]]:
        txt = (resposta or "").strip()
        m = re.search(r"\[.*\]", txt, re.S)
        if not m:
            return None
        try:
            lista = json.loads(m.group(0))
        except Exception:
            return None
        if not isinstance(lista, list) or len(lista) != n:
            return None
        return [str(x) for x in lista]

    # -- público -----------------------------------------------------------------
    def traduzir(self, textos: List[str], idioma: str, usar_ia: bool = True) -> List[str]:
        """Devolve as traduções na mesma ordem. Sem tradução disponível, devolve o original."""
        idioma = normalizar_idioma(idioma)
        textos = [str(t or "")[:MAX_CARACTERES] for t in (textos or [])][:MAX_TEXTOS_POR_PEDIDO]
        if idioma == "pt" or not textos:
            return textos
        uteis = [t for t in dict.fromkeys(textos) if t.strip() and not _SO_SIMBOLOS.match(t.strip())]
        achados = self._buscar(idioma, uteis)
        faltam = [t for t in uteis if t not in achados]
        if faltam and usar_ia and time.time() > self._ia_falhou_ate:
            with self._lock:
                resp = self._chamar_ia(self._prompt(idioma, faltam))
                lista = self._ler_lista(resp, len(faltam))
                if lista:
                    novos = {o: t for o, t in zip(faltam, lista) if t.strip()}
                    self._guardar(idioma, novos)
                    achados.update(novos)
                else:
                    # IA fora do ar / sem chave: não insiste a cada fala (tenta de novo em 2 min)
                    self._ia_falhou_ate = time.time() + 120
        return [achados.get(t, t) for t in textos]

    def traduzir_um(self, texto: str, idioma: str, usar_ia: bool = True) -> str:
        return self.traduzir([texto], idioma, usar_ia=usar_ia)[0]

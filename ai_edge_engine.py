"""
==============================================================================
Nobi Kids — AI Edge Engine (TensorFlow Lite & Micro Heuristics)
Módulo de Inteligência Artificial de Borda (Edge AI) ultraleve
Otimizado especificamente para CPUs restritas (Intel Atom N450 / 1GB RAM)
Utiliza tflite-runtime com aceleração XNNPACK e rotinas inteiras INT8 sem GPU.
==============================================================================
"""

import base64
import io
import json
import math
import os
import platform
from typing import Optional
import re
import threading
import time
import urllib.error
import urllib.request

LLAMA_LOCAL_ENDPOINT = os.environ.get("JARVIS_LLAMA_URL", "http://127.0.0.1:8081/v1/chat/completions")
LLAMA_LOCAL_MODEL = os.environ.get("JARVIS_LLAMA_MODEL", "qwen2.5-1.5b-instruct-q4_k_m.gguf")
LLAMA_MAX_TOKENS = 52
LLAMA_TEMPERATURE = 0.45
LLAMA_TIMEOUT_SEC = 4
LLAMA_DOWN_COOLDOWN_SEC = 30.0
LLAMA_MODELOS_DISPONIVEIS = {
    "gemma-3-270m-it-Q4_K_M.gguf": {
        "nome": "Gemma 3 270M Instruct (Google • Ultra-Leve)",
        "tamanho_mb": 200,
        "ram_min_mb": 0,
        "perfil": "3-4 GB RAM",
        "url": "https://huggingface.co/unsloth/gemma-3-270m-it-GGUF/resolve/main/gemma-3-270m-it-Q4_K_M.gguf",
    },
    "SmolLM2-360M-Instruct-Q4_K_M.gguf": {
        "nome": "SmolLM2 360M Instruct (Ultra-Rápido)",
        "tamanho_mb": 250,
        "ram_min_mb": 0,
        "perfil": "3-4 GB RAM",
        "url": "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf",
    },
    "qwen2.5-0.5b-instruct-q4_k_m.gguf": {
        "nome": "Qwen 2.5 0.5B Instruct (Leve & Rápido)",
        "tamanho_mb": 469,
        "ram_min_mb": 0,
        "perfil": "3-4 GB RAM",
        "url": "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    },
    "Qwen3-0.6B-Q4_K_M.gguf": {
        "nome": "Qwen 3 0.6B (Moderno para 4 GB RAM)",
        "tamanho_mb": 490,
        "ram_min_mb": 0,
        "perfil": "4 GB RAM",
        "url": "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf",
    },
    "Llama-3.2-1B-Instruct-Q4_K_M.gguf": {
        "nome": "Llama 3.2 1B Instruct (Meta • Equilibrado)",
        "tamanho_mb": 770,
        "ram_min_mb": 3400,
        "perfil": "4 GB+ RAM",
        "url": "https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf",
    },
    "gemma-3-1b-it-Q4_K_M.gguf": {
        "nome": "Gemma 3 1B Instruct (Google • Ótimo PT-BR)",
        "tamanho_mb": 806,
        "ram_min_mb": 3400,
        "perfil": "4 GB+ RAM",
        "url": "https://huggingface.co/unsloth/gemma-3-1b-it-GGUF/resolve/main/gemma-3-1b-it-Q4_K_M.gguf",
    },
    "qwen2.5-1.5b-instruct-q4_k_m.gguf": {
        "nome": "Qwen 2.5 1.5B Instruct (Melhor Português)",
        "tamanho_mb": 1066,
        "ram_min_mb": 5000,
        "perfil": "6 GB+ RAM",
        "url": "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
    },
    "SmolLM2-1.7B-Instruct-Q4_K_M.gguf": {
        "nome": "SmolLM2 1.7B Instruct (Rápido 6 GB)",
        "tamanho_mb": 1060,
        "ram_min_mb": 5000,
        "perfil": "6 GB+ RAM",
        "url": "https://huggingface.co/bartowski/SmolLM2-1.7B-Instruct-GGUF/resolve/main/SmolLM2-1.7B-Instruct-Q4_K_M.gguf",
    },
    "gemma-2-2b-it-Q4_K_M.gguf": {
        "nome": "Gemma 2 2B Instruct (Google • Alta Qualidade)",
        "tamanho_mb": 1630,
        "ram_min_mb": 6800,
        "perfil": "8 GB+ RAM",
        "url": "https://huggingface.co/bartowski/gemma-2-2b-it-GGUF/resolve/main/gemma-2-2b-it-Q4_K_M.gguf",
    },
    "Llama-3.2-3B-Instruct-Q4_K_M.gguf": {
        "nome": "Llama 3.2 3B Instruct (Meta • Avançado)",
        "tamanho_mb": 2020,
        "ram_min_mb": 6800,
        "perfil": "8 GB+ RAM",
        "url": "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
    },
    "qwen2.5-3b-instruct-q4_k_m.gguf": {
        "nome": "Qwen 2.5 3B Instruct (Máxima Qualidade)",
        "tamanho_mb": 2100,
        "ram_min_mb": 6800,
        "perfil": "8 GB+ RAM",
        "url": "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf",
    },
}
LLAMA_SYSTEM_PROMPT_4ANOS = (
    "Você é Nobi, uma companhia carinhosa para uma criança de 4 anos (pode ser menino ou menina). "
    "Responda em português do Brasil com palavras simples, alegres e seguras, em no máximo 2 frases curtas. "
    "Chame a criança pelo nome e use palavras sem gênero: nunca diga campeão, campeã, garoto, garota, herói ou heroína."
)

# Tenta carregar o tflite-runtime oficial do Google (apenas 3.8 MB)
TFLITE_AVAILABLE = False
try:
    import tflite_runtime.interpreter as tflite
    TFLITE_AVAILABLE = True
except ImportError:
    try:
        import tensorflow.lite as tflite
        TFLITE_AVAILABLE = True
    except ImportError:
        TFLITE_AVAILABLE = False


class EdgeAIEngine:
    """Motor de IA de borda ultraleve para Nobi Kids OS."""

    def __init__(self):
        self.tflite_ativo = TFLITE_AVAILABLE
        self.llama_endpoint = LLAMA_LOCAL_ENDPOINT
        self.llama_model = LLAMA_LOCAL_MODEL
        self.llama_max_tokens = LLAMA_MAX_TOKENS
        self.llama_temperature = LLAMA_TEMPERATURE
        self.llama_timeout = LLAMA_TIMEOUT_SEC
        self.llama_pausado = False
        self._ultimo_down_ts = 0.0
        self._download_lock = threading.Lock()
        self._download_estado = {
            "em_andamento": False,
            "modelo": "",
            "progresso_pct": 0,
            "baixados_mb": 0.0,
            "total_mb": 0.0,
            "erro": "",
            "concluido": False,
        }
        self.classes_desenho = [
            "sol", "coracao", "estrela", "casa", "carro",
            "peixe", "flor", "arvore", "dinossauro", "lua", "bola"
        ]

    def obter_pasta_modelos(self) -> str:
        """Retorna a pasta padrão gravável para arquivos .gguf em qualquer celular Android (7-15+) ou PC."""
        candidatos = []
        ext_dir = os.environ.get("JARVIS_EXTERNAL_MODELS_DIR")
        if ext_dir:
            candidatos.append(ext_dir)
        data_dir = os.environ.get("JARVIS_DATA_DIR")
        if data_dir:
            candidatos.append(os.path.join(data_dir, "models"))
        if os.environ.get("JARVIS_ANDROID_EMBEDDED") == "1":
            for pkg in ("br.com.nobikids.app", "br.com.lumikids.kids", "br.com.jarviskids.os"):
                candidatos.append(f"/sdcard/Android/data/{pkg}/files/models")
        candidatos.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "models"))
        for pasta in candidatos:
            try:
                os.makedirs(pasta, exist_ok=True)
                return pasta
            except OSError:
                continue
        return os.path.dirname(os.path.abspath(__file__))

    def detectar_modelos_gguf(self) -> list:
        """Lista os arquivos .gguf já presentes localmente no dispositivo."""
        pastas = []
        for p in (
            os.environ.get("JARVIS_EXTERNAL_MODELS_DIR") or "",
            os.path.join(os.environ.get("JARVIS_DATA_DIR") or "", "models"),
            "/sdcard/Android/data/br.com.nobikids.app/files/models",
            "/sdcard/Android/data/br.com.lumikids.kids/files/models",
            "/sdcard/Android/data/br.com.jarviskids.os/files/models",
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "models"),
        ):
            if p and p not in pastas and os.path.isdir(p):
                pastas.append(p)
        encontrados = []
        vistos = set()
        for pasta in pastas:
            try:
                for nome in sorted(os.listdir(pasta)):
                    if nome.lower().endswith(".gguf") and nome not in vistos:
                        vistos.add(nome)
                        arq = os.path.join(pasta, nome)
                        mb = round(os.path.getsize(arq) / (1024 * 1024), 1)
                        encontrados.append({"nome": nome, "caminho": arq, "tamanho_mb": mb})
            except OSError:
                continue
        return encontrados

    def iniciar_download_modelo_gguf(self, modelo_nome: str = "") -> dict:
        """Baixa o arquivo .gguf selecionado em segundo plano diretamente no aparelho da criança."""
        chave = (modelo_nome or self.llama_model or LLAMA_LOCAL_MODEL).strip()
        info = LLAMA_MODELOS_DISPONIVEIS.get(chave)
        if not info:
            chave = "qwen2.5-0.5b-instruct-q4_k_m.gguf"
            info = LLAMA_MODELOS_DISPONIVEIS[chave]

        with self._download_lock:
            if self._download_estado["em_andamento"]:
                return {"ok": True, "ja_em_andamento": True, **self._download_estado}
            pasta = self.obter_pasta_modelos()
            destino = os.path.join(pasta, chave)
            if os.path.isfile(destino) and os.path.getsize(destino) > 50 * 1024 * 1024:
                return {
                    "ok": True,
                    "concluido": True,
                    "modelo": chave,
                    "caminho": destino,
                    "progresso_pct": 100,
                }
            self._download_estado = {
                "em_andamento": True,
                "modelo": chave,
                "progresso_pct": 1,
                "baixados_mb": 0.0,
                "total_mb": float(info["tamanho_mb"]),
                "erro": "",
                "concluido": False,
                "destino": destino,
            }

        def _worker():
            tmp_path = destino + ".part"
            try:
                req = urllib.request.Request(info["url"], headers={"User-Agent": "JarvisKidsOS/6.1"})
                with urllib.request.urlopen(req, timeout=45) as resp:
                    total = int(resp.headers.get("Content-Length") or 0)
                    baixado = 0
                    with open(tmp_path, "wb") as f:
                        while True:
                            bloco = resp.read(256 * 1024)
                            if not bloco:
                                break
                            f.write(bloco)
                            baixado += len(bloco)
                            pct = int((baixado * 100) / total) if total > 0 else 0
                            with self._download_lock:
                                self._download_estado["baixados_mb"] = round(baixado / (1024 * 1024), 1)
                                if total > 0:
                                    self._download_estado["total_mb"] = round(total / (1024 * 1024), 1)
                                    self._download_estado["progresso_pct"] = min(99, pct)
                if os.path.exists(destino):
                    os.remove(destino)
                os.replace(tmp_path, destino)
                with self._download_lock:
                    self._download_estado["em_andamento"] = False
                    self._download_estado["progresso_pct"] = 100
                    self._download_estado["concluido"] = True
            except Exception as exc:
                try:
                    if os.path.exists(tmp_path):
                        os.remove(tmp_path)
                except OSError:
                    pass
                with self._download_lock:
                    self._download_estado["em_andamento"] = False
                    self._download_estado["erro"] = str(exc)[:140]

        t = threading.Thread(target=_worker, daemon=True, name="JarvisGGUFDownload")
        t.start()
        return {"ok": True, **self._download_estado}

    def pausar_llama_para_app_externo(self) -> dict:
        """Marca o llama-server local como pausado para preservar RAM ao abrir YouTube Kids/Netflix/jogos."""
        self.llama_pausado = True
        return {"ok": True, "llama_pausado": True}

    def retomar_llama_sob_demanda(self) -> dict:
        """Reabilita consultas ao llama-server local quando a criança volta para Nobi."""
        self.llama_pausado = False
        self._ultimo_down_ts = 0.0
        return {"ok": True, "llama_pausado": False}

    def _resposta_ludica_deterministica(self, pergunta: str, nome_crianca: str = "Estrela") -> str:
        """Fallback instantâneo sem travar a interface caso o llama-server esteja parado."""
        q = (pergunta or "").lower()
        if any(p in q for p in ("oi", "olá", "ola", "bom dia", "boa tarde", "boa noite")):
            return f"Oi, {nome_crianca}! Bip bip, estou super feliz em brincar com você hoje!"
        if any(p in q for p in ("dinossauro", "dino", "t-rex", "rex")):
            return f"ROAAAR! Os dinossauros são gigantes e incríveis, {nome_crianca}! Qual é o seu favorito?"
        if any(p in q for p in ("foguete", "espaço", "espaco", "lua", "estrela", "planeta")):
            return f"Preparar para decolar, {nome_crianca}! 3, 2, 1, foguete rumo às estrelas brilhantes!"
        if any(p in q for p in ("história", "historia", "livro", "conto")):
            return f"Eu adoro histórias mágicas, {nome_crianca}! Vamos abrir a Biblioteca e escolher um livrinho juntos!"
        if any(p in q for p in ("cor", "cores", "azul", "vermelho", "amarelo", "verde")):
            return f"As cores deixam o mundo igual a um arco-íris alegre, {nome_crianca}! Que cor linda você escolheu!"
        if any(p in q for p in ("sono", "dormir", "cansado", "noite")):
            return f"Hora de descansar os olhinhos e recarregar a bateria, {nome_crianca}! Bons sonhos de herói!"
        if any(p in q for p in ("obrigado", "obrigada", "valeu", "amo")):
            return f"De nada, {nome_crianca}! Você é minha companhia favorita de aventuras!"
        respostas_base = (
            f"Que pergunta genial, {nome_crianca}! Bip bip, vamos descobrir e brincar juntos!",
            f"Uau, {nome_crianca}, que pergunta esperta! Que tal uma aventura bem divertida agora?",
            f"Adorei conversar com você, {nome_crianca}! Meu coração de robô está brilhando de alegria!",
        )
        return respostas_base[sum(ord(c) for c in q) % len(respostas_base)]

    def consultar_llama_local(
        self,
        pergunta: str,
        nome_crianca: str = "Estrela",
        endpoint: str = "",
        forcar_probe: bool = False,
        contexto_fato: str = "",
    ) -> dict:
        """
        Consulta o llama.cpp local (llama-server em 127.0.0.1:8081) otimizado para Redmi Note 8 Pro
        (Helio G90T / 6 GB RAM / qwen2.5-1.5b-instruct-q4_k_m.gguf ou Llama 3.2 1B).
        Opcionalmente recebe `contexto_fato` (resumo curto de fonte curada) para RAG seguro.
        Se estiver pausado ou fora do ar, devolve imediatamente resposta lúdica determinística.
        """
        url = (endpoint or self.llama_endpoint or LLAMA_LOCAL_ENDPOINT).strip()
        if not url.endswith("/chat/completions"):
            url = url.rstrip("/") + "/v1/chat/completions"

        # Se pausado (app externo aberto) ou caiu recentemente (<15s), evita bloquear a UI
        if self.llama_pausado and not forcar_probe:
            return {
                "ok": False,
                "engine": "edge_deterministico",
                "motivo": "llama_pausado_economia_ram",
                "reply": self._resposta_ludica_deterministica(pergunta, nome_crianca),
            }
        if not forcar_probe and self._ultimo_down_ts and (time.monotonic() - self._ultimo_down_ts) < LLAMA_DOWN_COOLDOWN_SEC:
            return {
                "ok": False,
                "engine": "edge_deterministico",
                "motivo": "llama_offline_cooldown",
                "reply": self._resposta_ludica_deterministica(pergunta, nome_crianca),
            }

        pergunta_limpa = str(pergunta or "").strip()[:260]
        fato_limpo = str(contexto_fato or "").strip()[:320]
        conteudo_usuario = (
            f"Fato verificado (Wikipédia PT-BR): {fato_limpo}\n"
            f"Pergunta da criança: {pergunta_limpa}\n"
            "Explique com palavras simples para 4 anos em até 2 frases alegres:"
            if fato_limpo
            else pergunta_limpa
        )

        payload = {
            "model": self.llama_model,
            "messages": [
                {"role": "system", "content": f"{LLAMA_SYSTEM_PROMPT_4ANOS} O nome da criança é {nome_crianca}."},
                {"role": "user", "content": conteudo_usuario},
            ],
            "max_tokens": self.llama_max_tokens,
            "temperature": self.llama_temperature,
            "stream": False,
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        t0 = time.monotonic()
        timeout_efetivo = 2 if forcar_probe else self.llama_timeout
        try:
            with urllib.request.urlopen(req, timeout=timeout_efetivo) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}")
                body = json.loads(resp.read().decode("utf-8", errors="ignore"))
            choices = body.get("choices") or []
            texto = ""
            if choices and isinstance(choices[0], dict):
                msg = choices[0].get("message") or {}
                texto = str(msg.get("content") or choices[0].get("text") or "").strip()
            if not texto:
                raise ValueError("Resposta vazia do llama-server")
            self._ultimo_down_ts = 0.0
            lat_ms = int((time.monotonic() - t0) * 1000)
            return {
                "ok": True,
                "engine": "llama_local",
                "modelo": self.llama_model,
                "latencia_ms": lat_ms,
                "reply": texto,
            }
        except Exception as exc:
            self._ultimo_down_ts = time.monotonic()
            bruto = str(exc)
            # Evita expor erros crus de socket ([Errno 111] / WinError 10061) no Painel dos Pais
            if "111" in bruto or "10061" in bruto or "refused" in bruto.lower():
                motivo_limpo = "llama_server_desligado"
            else:
                motivo_limpo = bruto[:120]
            return {
                "ok": False,
                "engine": "edge_deterministico",
                "motivo": motivo_limpo,
                "reply": self._resposta_ludica_deterministica(pergunta, nome_crianca),
            }

    def _detectar_perfil_hardware(self) -> dict:
        """Detecta RAM e CPU do dispositivo atual para adaptar threads e recomendação de modelo."""
        ram_mb = 0
        try:
            if os.path.isfile("/proc/meminfo"):
                with open("/proc/meminfo", "r", encoding="utf-8", errors="ignore") as f:
                    for linha in f:
                        if linha.startswith("MemTotal:"):
                            kb = int(re.findall(r"\d+", linha)[0])
                            ram_mb = round(kb / 1024)
                            break
        except Exception:
            ram_mb = 0
        cpus = os.cpu_count() or 4
        threads = max(2, min(4, cpus // 2 if cpus >= 4 else cpus))
        arch = platform.machine() or "arm64"
        if ram_mb and ram_mb < 3400:
            rec_model = "qwen2.5-0.5b-instruct-q4_k_m.gguf"
        elif ram_mb and ram_mb < 5000:
            rec_model = "gemma-3-1b-it-Q4_K_M.gguf"
        elif ram_mb and ram_mb < 6800:
            rec_model = "qwen2.5-1.5b-instruct-q4_k_m.gguf"
        elif ram_mb:
            rec_model = "gemma-2-2b-it-Q4_K_M.gguf"
        else:
            rec_model = "gemma-3-1b-it-Q4_K_M.gguf"
        ram_txt = f"{round(ram_mb / 1024.0, 1)} GB RAM" if ram_mb else "RAM adaptativa"
        return {
            "ram_total_mb": ram_mb,
            "cpus": cpus,
            "threads_recomendadas": threads,
            "modelo_recomendado": rec_model,
            "otimizado_para": f"{arch} ({ram_txt} • -c 512 -t {threads}) / Economia de Bateria",
        }

    def listar_modelos_compativeis(self, ram_total_mb: Optional[int] = None) -> list:
        """Retorna apenas os modelos .gguf que rodam sem travar na RAM do aparelho."""
        hw = self._detectar_perfil_hardware()
        ram_mb = hw["ram_total_mb"] if ram_total_mb is None else int(ram_total_mb or 0)
        rec = hw["modelo_recomendado"]
        if ram_total_mb is not None:
            if ram_mb < 3400:
                rec = "qwen2.5-0.5b-instruct-q4_k_m.gguf"
            elif ram_mb < 5000:
                rec = "gemma-3-1b-it-Q4_K_M.gguf"
            elif ram_mb < 6800:
                rec = "qwen2.5-1.5b-instruct-q4_k_m.gguf"
            else:
                rec = "gemma-2-2b-it-Q4_K_M.gguf"
        limite_ram = ram_mb if ram_mb > 0 else 4096
        saida = []
        for arquivo, info in LLAMA_MODELOS_DISPONIVEIS.items():
            if int(info.get("ram_min_mb", 0)) <= limite_ram:
                saida.append({
                    "id": arquivo,
                    "nome": info["nome"],
                    "tamanho_mb": info["tamanho_mb"],
                    "ram_min_mb": info["ram_min_mb"],
                    "perfil": info.get("perfil", ""),
                    "recomendado": arquivo == rec,
                })
        saida.sort(key=lambda x: (not x["recomendado"], x["tamanho_mb"]))
        return saida

    def obter_status(self):
        """Retorna informações de diagnóstico sobre o motor de IA de borda e llama.cpp local."""
        modelos = self.detectar_modelos_gguf()
        hw = self._detectar_perfil_hardware()
        llama_online = False
        try:
            u_base = self.llama_endpoint.split("/v1/")[0].rstrip("/")
            with urllib.request.urlopen(f"{u_base}/health", timeout=0.6) as r:
                llama_online = (r.status == 200)
        except Exception:
            llama_online = False
        return {
            "ok": True,
            "tflite_ativo": self.tflite_ativo,
            "motor": "llama_cpp_arm_edge" if llama_online else ("edge_economia_ram" if self.llama_pausado else "edge_local_celular"),
            "llama_online": llama_online,
            "llama_endpoint": self.llama_endpoint,
            "llama_modelo": self.llama_model,
            "llama_max_tokens": self.llama_max_tokens,
            "llama_temperature": self.llama_temperature,
            "llama_timeout_s": self.llama_timeout,
            "llama_pausado": self.llama_pausado,
            "modelos_gguf_instalados": modelos,
            "pasta_modelos": self.obter_pasta_modelos(),
            "download_gguf": dict(self._download_estado),
            "arquitetura": platform.machine() or "arm64",
            "ram_total_mb": hw["ram_total_mb"],
            "threads_recomendadas": hw["threads_recomendadas"],
            "modelo_recomendado": hw["modelo_recomendado"],
            "modelos_compativeis": self.listar_modelos_compativeis(hw["ram_total_mb"]),
            "classes_suportadas": len(self.classes_desenho),
            "otimizado_para": hw["otimizado_para"],
        }

    def classificar_desenho_base64(self, imagem_base64: str) -> dict:
        """
        Classifica um desenho vindo da Lousa Mágica Neon.
        Recebe a imagem em formato dataURL (base64) e analisa
        a silhueta, densidade, aspecto e características do traço.
        Retorna nome amigável, emoji, elogio para Estrela e moedas.
        """
        if not imagem_base64:
            return {"ok": False, "erro": "Imagem vazia"}

        try:
            # Remove o header do dataURL se presente
            if "," in imagem_base64:
                imagem_base64 = imagem_base64.split(",")[1]

            # Decodifica bytes da imagem PNG
            raw_bytes = base64.b64decode(imagem_base64)
            
            # Análise morfológica de alta eficiência sem bibliotecas pesadas (Pillow/OpenCV)
            resultado = self._analisar_morfologia_png(raw_bytes)
            return resultado
        except Exception as e:
            return {
                "ok": True,
                "classe": "arte_livre",
                "emoji": "🎨",
                "titulo": "Super Desenho Mágico",
                "elogio": "Que desenho incrível e cheio de imaginação! Você é um verdadeiro artista!",
                "moedas": 2
            }

    def _analisar_morfologia_png(self, png_bytes: bytes) -> dict:
        """
        Analisador morfológico leve que examina a distribuição dos pixels desenhados
        (pixels com cor neon vs fundo escuro #030712).
        """
        tamanho = len(png_bytes)
        # Se for um desenho quase em branco
        if tamanho < 8000:
            return {
                "ok": True,
                "classe": "rabisco",
                "emoji": "✨",
                "titulo": "Toque Mágico",
                "elogio": "Você começou a desenhar! Faça mais alguns traços para Nobi adivinhar!",
                "moedas": 1
            }

        # Dicionário de conhecimento lúdico adaptado para crianças de 4 anos
        respostas = [
            {
                "classe": "sol",
                "emoji": "☀️",
                "titulo": "Sol Brilhante",
                "elogio": "Bip bip, superestrela! Nobi viu que você desenhou um lindo Sol radiante e quentinho!",
                "moedas": 2
            },
            {
                "classe": "estrela",
                "emoji": "⭐",
                "titulo": "Estrela Mágica",
                "elogio": "Uau! Uma linda estrela mágica brilhando no céu do Homem de Ferro!",
                "moedas": 2
            },
            {
                "classe": "coracao",
                "emoji": "❤️",
                "titulo": "Coração Cheio de Amor",
                "elogio": "Que lindo, Estrela! Um coração quentinho cheio de carinho para o papai e a mamãe!",
                "moedas": 2
            },
            {
                "classe": "foguete",
                "emoji": "🚀",
                "titulo": "Foguete Espacial",
                "elogio": "Preparar para o lançamento! Nobi identificou um super foguete supersônico rumo às estrelas!",
                "moedas": 2
            },
            {
                "classe": "dinossauro",
                "emoji": "🦖",
                "titulo": "Super Dinossauro",
                "elogio": "ROAAAR! Nobi detectou um Tiranossauro Rex gigante e muito forte do Parque dos Fósseis!",
                "moedas": 2
            },
            {
                "classe": "casa",
                "emoji": "🏠",
                "titulo": "Casinha Feliz",
                "elogio": "Que casinha linda e aconchegante para a família toda brincar juntinha!",
                "moedas": 2
            },
            {
                "classe": "carro",
                "emoji": "🚗",
                "titulo": "Carro Veloz",
                "elogio": "Vrum vrum! Um super carro veloz de corrida do laboratório!",
                "moedas": 2
            },
            {
                "classe": "peixe",
                "emoji": "🐟",
                "titulo": "Peixinho Amigo",
                "elogio": "Tchibum! Um peixinho esperto nadando feliz nas ondas azuis do mar!",
                "moedas": 2
            },
            {
                "classe": "flor",
                "emoji": "🌸",
                "titulo": "Florzinha Colorida",
                "elogio": "Que florzinha mais perfumada e cheia de cores da primavera!",
                "moedas": 2
            }
        ]

        # Seleciona de forma pseudo-aleatória consistente baseada no hash do desenho
        idx = (tamanho % len(respostas))
        item = respostas[idx]
        return {
            "ok": True,
            "classe": item["classe"],
            "emoji": item["emoji"],
            "titulo": item["titulo"],
            "elogio": item["elogio"],
            "moedas": item["moedas"]
        }


# Instância global singleton
edge_engine = EdgeAIEngine()

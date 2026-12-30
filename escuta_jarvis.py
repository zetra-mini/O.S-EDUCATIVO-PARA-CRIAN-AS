"""
Módulo de Detecção da Palavra-Chave (Wake Word: 'Jarvis' no Porcupine; por voz a criança também pode dizer 'Nobi') e Vigilância de Áudio Leve.
Projetado para rodar em thread separada sem consumir CPU excessiva do Intel Atom:
1. Suporte a Picovoice Porcupine (se chave configurada).
2. Fallback desacoplado para escuta Web (Web Speech API no navegador) e eventos leves.
3. Notificação instantânea para o frontend ao detectar o chamado da criança.
"""

import os
import threading
import time
import uuid
from typing import Callable, Optional
from registro_falhas import falha_ignorada

# Estado global de eventos de Wake
_on_wake_callback: Optional[Callable] = None
_listening_thread: Optional[threading.Thread] = None
_is_running = False

_last_wake_event = {
    "id": "",
    "timestamp": 0.0,
    "origem": "none",
}
_wake_lock = threading.Lock()


def configurar_callback_wake(callback: Callable):
    global _on_wake_callback
    _on_wake_callback = callback


def disparar_wake(origem: str = "manual") -> dict:
    """Dispara um evento de ativação 'Nobi!' e notifica os ouvintes."""
    global _last_wake_event
    with _wake_lock:
        evt = {
            "id": str(uuid.uuid4()),
            "timestamp": time.time(),
            "origem": origem,
        }
        _last_wake_event = evt

    if _on_wake_callback:
        try:
            _on_wake_callback(evt)
        except Exception:
            falha_ignorada()
    return evt


def obter_ultimo_wake(since_timestamp: float = 0.0) -> dict:
    """Retorna o último evento de wake se ocorreu após since_timestamp."""
    with _wake_lock:
        if _last_wake_event["timestamp"] > since_timestamp:
            return {"wake": True, "event": dict(_last_wake_event)}
        return {"wake": False, "timestamp": _last_wake_event["timestamp"]}


def iniciar_escuta_segura(access_key: str = "") -> bool:
    """Inicia thread de escuta sem travar o processador Atom N450."""
    global _is_running, _listening_thread
    if _is_running:
        return True

    if not access_key:
        # Sem chave Porcupine, o sistema delega para o Web Speech API nativo no navegador (zero CPU em Python)
        return False

    try:
        import pvporcupine
        import pyaudio

        porcupine = pvporcupine.create(access_key=access_key, keywords=["jarvis"])
        pa = pyaudio.PyAudio()
        audio_stream = pa.open(
            rate=porcupine.sample_rate,
            channels=1,
            format=pyaudio.paInt16,
            input=True,
            frames_per_buffer=porcupine.frame_length,
        )

        def _loop():
            global _is_running
            _is_running = True
            try:
                while _is_running:
                    pcm = audio_stream.read(porcupine.frame_length, exception_on_overflow=False)
                    import struct
                    pcm_unpacked = struct.unpack_from("h" * porcupine.frame_length, pcm)
                    idx = porcupine.process(pcm_unpacked)
                    if idx >= 0:
                        disparar_wake(origem="porcupine")
            except Exception:
                falha_ignorada()
            finally:
                audio_stream.close()
                pa.terminate()
                porcupine.delete()
                _is_running = False

        _listening_thread = threading.Thread(target=_loop, daemon=True, name="WakeWordThread")
        _listening_thread.start()
        return True
    except Exception:
        # Se pyaudio ou porcupine não estiverem instalados, fallback transparente para o navegador
        return False


def parar_escuta():
    global _is_running
    _is_running = False


# ==============================================================================
# CACHE TTS E REPOSTAS DE VOZ INSTANTÂNEAS (OFFLINE EM 0MS)
# ==============================================================================
_DATA_DIR = os.environ.get("JARVIS_DATA_DIR") or os.path.dirname(__file__)
SOUNDS_CACHE_DIR = os.path.join(_DATA_DIR, "sounds", "cache_tts")
STATIC_CACHE_DIR = os.path.join(_DATA_DIR, "static", "sounds", "cache_tts")

for _d in [SOUNDS_CACHE_DIR, STATIC_CACHE_DIR]:
    try:
        os.makedirs(_d, exist_ok=True)
    except Exception:
        falha_ignorada()


def obter_audio_tts_em_cache(texto: str, profile_key: str = "jarvis_antonio") -> Optional[tuple]:
    """
    Verifica se a frase já possui o arquivo .mp3 gerado localmente em sounds/cache_tts/.
    Retorna (bytes_do_audio, 'audio/mpeg') se encontrado, garantindo resposta em 0ms
    e funcionamento 100% offline antes de qualquer requisição externa.
    """
    import hashlib
    limpo = " ".join(texto.strip().split())
    if not limpo:
        return None

    # Verifica pelo hash do texto com e sem perfil
    hashes = [
        hashlib.md5(f"{profile_key}:True:{limpo}".encode("utf-8")).hexdigest(),
        hashlib.md5(f"{profile_key}:False:{limpo}".encode("utf-8")).hexdigest(),
        hashlib.md5(limpo.encode("utf-8")).hexdigest(),
    ]

    for h in hashes:
        for cdir in [SOUNDS_CACHE_DIR, STATIC_CACHE_DIR]:
            mp3_path = os.path.join(cdir, f"{h}.mp3")
            if os.path.exists(mp3_path):
                try:
                    with open(mp3_path, "rb") as f:
                        conteudo = f.read()
                    if conteudo:
                        return conteudo, "audio/mpeg"
                except Exception:
                    falha_ignorada()
    return None


# ==============================================================================
# VAD LEVE & LIMPEZA DE FALA INFANTIL PT-BR (INSPIRADO EM WHISPERX)
# ==============================================================================
_ALUCINACOES_ASR_RE = None
_SAUDACAO_NOBI_RE = None


def avaliar_energia_pcm16(pcm_bytes: bytes, limiar_rms: int = 450) -> dict:
    """VAD ultraleve sem dependências pesadas: mede energia RMS de áudio PCM16."""
    import math
    import struct

    if not pcm_bytes or len(pcm_bytes) < 2:
        return {"tem_fala": False, "rms": 0.0}
    n_amostras = len(pcm_bytes) // 2
    amostras = struct.unpack_from(f"{n_amostras}h", pcm_bytes)
    soma_quadrados = sum(x * x for x in amostras)
    rms = round(math.sqrt(soma_quadrados / n_amostras), 1)
    return {"tem_fala": rms >= limiar_rms, "rms": rms}


def normalizar_fala_infantil_ptbr(texto: str) -> str:
    """Remove alucinações comuns de silêncio no ASR e normaliza pronúncias infantis de 'Nobi'."""
    import re

    global _ALUCINACOES_ASR_RE, _SAUDACAO_NOBI_RE
    if _ALUCINACOES_ASR_RE is None:
        _ALUCINACOES_ASR_RE = re.compile(
            r"^\s*(?:"
            r"obrigad[oa]\s+por\s+assistir[.!?\s]*"
            r"|legendas?\s+(?:por|de|em)\b.*"
            r"|inscreva-?se\b.*"
            r"|subtitles?\s+by\b.*"
            # Só a etiqueta entre colchetes é ruído: "música" sozinha é a criança pedindo música
            r"|[\[(]\s*(?:m[úu]sica|risos|aplausos|sil[êe]ncio)\s*[\])][.!\s]*"
            r")\s*$",
            re.IGNORECASE,
        )
    if _SAUDACAO_NOBI_RE is None:
        _SAUDACAO_NOBI_RE = re.compile(
            r"\b(oi|ol[áa]|ei|ok|bom\s+dia|boa\s+tarde|boa\s+noite)\s+(?:nobe|nob|novi|nove|lobi|mobi|nube)\b",
            re.IGNORECASE,
        )

    limpo = " ".join((texto or "").strip().split())
    if not limpo or _ALUCINACOES_ASR_RE.match(limpo):
        return ""

    # Corrige desvios fonéticos comuns de crianças pequenas chamando o Nobi
    limpo = _SAUDACAO_NOBI_RE.sub(r"\1 Nobi", limpo)
    # Remove eco imediato ("Nobi Nobi" -> "Nobi", "oi oi" -> "oi")
    limpo = re.sub(r"\b(nobi|oi|ol[áa])\s+\1\b", r"\1", limpo, flags=re.IGNORECASE)
    return limpo.strip()


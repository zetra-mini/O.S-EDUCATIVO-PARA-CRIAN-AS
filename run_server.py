"""
Servidor Web Ultraleve ASGI / WSGI em Microdot para Nobi Kids OS v2.6.
Projetado especificamente para rodar com menos de 30 MB de RAM no Intel Atom N450:
1. Micro-framework Microdot com suporte assíncrono nativo (substitui Flask/Django/FastAPI).
2. Streaming de arquivos estáticos direto do disco em chunks (send_file com stream=True).
3. Todas as rotas de API integradas à camada SQLite WAL Single-Writer.
4. Coleta ativa de lixo (gc.collect()) em rotas de transição para gestão defensiva de memória.
5. Porta padrão: 8000 (com fallback e suporte a 5090).
"""
from registro_falhas import falha_ignorada  # noqa: E402

import gc
import hashlib
import collections
import gzip
import hmac
import ipaddress
import json
import os
import platform
import re
import socket
import subprocess
import sys
import time
import urllib.parse
from datetime import datetime, timedelta
import logging
from typing import Any, Dict, Optional, Tuple

from seguranca_aes import (
    SYNC_AAD_PADRAO,
    SYNC_PBKDF2_ITERATIONS,
    criptografar_envelope_rede_aes256,
    criptografar_json_aes256,
    descriptografar_envelope_rede_aes256,
    descriptografar_json_aes256,
    gerar_salt_sync_b64,
    gerar_segredo_totp,
    gerar_uri_totp,
    status_criptografia_aes256,
    verificar_codigo_totp,
)

# Assegura suporte a UTF-8 em terminais Windows/Linux
if sys.platform == "win32" and hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        falha_ignorada()

# Ajuste defensivo de Garbage Collector para hardware com 1 GB RAM (Intel Atom N450)
gc.set_threshold(500, 10, 10)

# Assegura diretório base
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(BASE_DIR)

from microdot import Microdot, Request, Response, send_file

# Configuração de limites de payload do Microdot (Permite áudios e vídeos da família de até 30 MB)
# Por padrão o Microdot limita a apenas 16 KB (16384 bytes), o que causava HTTP 413 ao enviar recados de voz.
Request.max_content_length = 30 * 1024 * 1024  # 30 MB
Request.max_body_length = 30 * 1024 * 1024     # 30 MB

# Importa módulos de negócio de Nobi Kids OS
from banco_dados import (
    adicionar_missao_rotina,
    cumprir_missao_rotina,
    db,
    definir_trava_missao_rotina,
    excluir_desenho_arte,
    excluir_missao_rotina,
    limpar_logs,
    limpar_mensagens_familia,
    limpar_historico_completo,
    listar_galeria_arte,
    listar_linha_tempo,
    listar_missoes_rotina,
    limpar_missoes_cumpridas,
    obter_logs,
    obter_missao_bloqueante_hoje,
    obter_resumo_progresso_idiomas,
    reabrir_missao_rotina,
    registrar_atividade_linha_tempo,
    registrar_log,
    salvar_desenho_arte,
    sinalizar_missao_crianca,
)
from biblioteca_livros import BOOKS, library_mgr
from livros_colecoes import COLECOES as COLECOES_LIVROS, IDS_COLECOES
import pedidos_desenho
import denuncias_ia
import backup_dados
import versao_nova
import planos_assinatura

logger = logging.getLogger("lumi.servidor")
import registro_falhas  # noqa: E402

registro_falhas.instalar_no_logging()

MASCOTES = ("robo", "gato", "dino", "unicornio")
TEMAS_COR = ("azul", "rosa", "roxo", "verde")
from clima_estacoes import weather_mgr
from cognicao_jogos import cognition_mgr
from datas_comemorativas import calendar_mgr
from economia_fichas import token_mgr
from educacao_alimentar import food_mgr
from higiene_pessoal import hygiene_mgr
import estudo_idiomas
import escuta_jarvis
from gestao_tempo_midia import MediaTimeManager
from controle_apps_android import AndroidAppsManager
from eventos_pais import (
    EventosPaisManager,
    LanDiscoveryResponder,
    ler_versao_sistema,
    obter_ip_local_lan,
    tipo_dispositivo_atual,
)
from pais_universal import gerar_mobileconfig_ios, gerar_qr_svg
from jarvis_brain import JarvisBrain
from jarvis_pet_status import pet_mgr
from mensagens_pais import messages_mgr
from rotinas_companheiro import routines_mgr
from voz_jarvis import VOICE_PROFILES, neural_tts
import config_nuvem  # noqa: E402
from config_nuvem import tunnel_mgr
from familia_recados import familia, COOKIE_PARENTE, PARENTESCOS  # noqa: E402
from config_hardware import hardware_mgr
from escuta_jarvis import obter_audio_tts_em_cache

app = Microdot()
brain = JarvisBrain()
from nome_crianca import personalizar_json  # noqa: E402
from idiomas import IDIOMAS, Tradutor, comando_em_portugues, normalizar_idioma  # noqa: E402
tradutor = Tradutor(db, brain)
media_mgr = MediaTimeManager(brain, database=db)
apps_mgr = AndroidAppsManager(brain, media_mgr, database=db)


# Tempo de tela vendido na Loja do Filho: minutos extras nos Desenhos ou num app liberado
def _tempo_tela_pode(alvo: str, minutos: int):
    if alvo == "desenhos":
        # Os pais acabaram o desenho por hoje: moeda não reabre (e não é cobrada)
        if media_mgr._load_usage().get("encerrado_pelos_pais"):
            return False, "O desenho de hoje já acabou. Amanhã tem mais!"
        atual = int(media_mgr._load_usage().get("bonus_minutes", 0) or 0)
        if atual + minutos > 45:
            return False, "Hoje já tem bastante tempo extra de Desenhos. Amanhã tem mais!"
        # A regra dos pais "ler antes dos Desenhos" continua valendo: se ainda falta ler,
        # a compra não acontece (e não cobra), senão a criança pagaria por um tempo que não pode usar.
        # Só trava se o tempo comprado não daria para usar: falta o livro da sessão do dia
        uso = media_mgr._load_usage()
        meta = media_mgr.get_required_books_now()
        if bool(brain.config.get("require_book_before_media", True)) and int(uso.get("books_read", 0)) < meta:
            faltam = max(1, meta - int(uso.get("books_read", 0)))
            livros = "um livrinho" if faltam == 1 else f"{faltam} livrinhos"
            return False, f"Primeiro vamos ler {livros}! Depois você compra o tempo de Desenhos."
        return True, ""
    app_info = apps_mgr._buscar_app(alvo)
    if not app_info or not int(app_info.get("ativo") or 0):
        return False, "Esse app não está liberado agora. Peça para o papai ou a mamãe."
    uso = apps_mgr._carregar_uso(alvo)
    if int(uso.get("minutos_bonus", 0)) + minutos > 60:
        return False, "Hoje já tem bastante tempo extra nesse app. Amanhã tem mais!"
    return True, ""


def _tempo_tela_aplicar(alvo: str, minutos: int):
    if alvo == "desenhos":
        # tempo comprado com moedas não aumenta a meta de leitura (só as liberações dos pais aumentam)
        media_mgr.grant_bonus_minutes(minutos, incrementar_dificuldade=False)
        _disparar_alerta_overlay(
            "🎬 Tempo de Tela Liberado!",
            f"Você ganhou +{minutos} min de desenhos! Aproveite!",
            cor="#00e5ff",
            tipo="tempo_liberado",
        )
    else:
        item = apps_mgr.conceder_bonus(alvo, minutos)
        nome_app = (item or {}).get("nome") or alvo
        _disparar_alerta_overlay(
            "📱 Tempo de App Liberado!",
            f"Você ganhou +{minutos} min em {nome_app}!",
            cor="#22c55e",
            tipo="tempo_liberado",
        )


token_mgr.tempo_tela = {"pode": _tempo_tela_pode, "aplicar": _tempo_tela_aplicar}
eventos_mgr = EventosPaisManager(database=db)


def _obter_sync_salt() -> str:
    salt = str(brain.config.get("sync_salt", "")).strip()
    if len(salt) < 16:
        salt = gerar_salt_sync_b64()
        brain.config["sync_salt"] = salt
        try:
            brain.save_config()
        except Exception:
            falha_ignorada()
    return salt


def _tem_senha_rede_exclusiva() -> bool:
    return bool(str(brain.config.get("sync_password", "")).strip())


def _exige_senha_rede() -> bool:
    return bool(brain.config.get("require_network_password", True))


def _ids_de_jogos(valor) -> list:
    """Jogos guardados pelos pais: só ids no formato do menu, sem repetir."""
    if not isinstance(valor, list):
        return []
    return list(dict.fromkeys(v for v in valor if isinstance(v, str) and re.fullmatch(r"[a-z0-9_]{1,40}", v)))[:100]


def _pin_de_fabrica() -> bool:
    """Os pais ainda não criaram o PIN deles: vale o de fábrica, que qualquer pessoa conhece."""
    return str(brain.config.get("parental_pin", "")).strip() in ("", "1234")


def _fechado_para_fora() -> bool:
    """De fora de casa ninguém entra enquanto valer o PIN de fábrica (a não ser com a senha de outros aparelhos)."""
    return _pin_de_fabrica() and not _tem_senha_rede_exclusiva()


TEXTO_CRIAR_PIN = (
    "Para entrar de fora de casa, primeiro criem o PIN de vocês no aparelho da criança: "
    "Painel dos Pais › Segurança e dados › PIN dos pais."
)


def _obter_senha_sync_efetiva() -> str:
    senha_rede = str(brain.config.get("sync_password", "")).strip()
    if senha_rede:
        return senha_rede
    pin = str(brain.config.get("parental_pin", "")).strip()
    return pin or "1234"


def _validar_senha_rede_segura(tentativa: str, eh_rede: bool = True, de_fora: bool = False) -> Dict[str, Any]:
    """
    Valida credencial de rede/sincronização:
    - Se houver senha de rede exclusiva (`sync_password`), exige ela nos acessos pela rede
      (ou aceita o PIN exclusivo apenas quando o acesso for físico/local).
    - Caso contrário, usa a validação segura do PIN parental (rejeitando perguntas fáceis se
      `require_network_password` estiver ativo e houver PIN customizado).
    - `de_fora` (internet): o PIN de fábrica e a pergunta de adulto nunca valem.
    """
    cand = str(tentativa or "").strip()
    if not cand:
        return {"ok": False, "modo": "vazio"}
    senha_rede = str(brain.config.get("sync_password", "")).strip()
    if senha_rede:
        d_cand = derivar_compromisso_credencial(cand, "jarvis-sync-net-v1")
        d_esp = derivar_compromisso_credencial(senha_rede, "jarvis-sync-net-v1")
        if hmac.compare_digest(d_cand, d_esp):
            return {"ok": True, "modo": "senha_rede_aes256"}
        if (eh_rede and _exige_senha_rede()) or (de_fora and _pin_de_fabrica()):
            return {"ok": False, "modo": "senha_rede_exclusiva"}
    if de_fora and _pin_de_fabrica():
        return {"ok": False, "modo": "criar_pin"}
    pin_salvo = str(brain.config.get("parental_pin", "")).strip()
    veredito = validar_credencial_parental_segura(cand, pin_salvo)
    if eh_rede and _exige_senha_rede() and veredito.get("modo") == "pergunta_resolvida" and pin_salvo and pin_salvo != "1234":
        return {"ok": False, "modo": "pin_exclusivo"}
    return veredito


def _montar_sync_info(incluir_privados: bool = True) -> dict:
    porta_http = int(os.environ.get("JARVIS_PORT", "8000") or 8000)
    ip_lan = obter_ip_local_lan()
    url_remota = ""
    if incluir_privados:
        try:
            st = tunnel_mgr.state or {}
            if st.get("ativo"):
                url_remota = tunnel_mgr.url_publica()
        except Exception:
            url_remota = ""
    pin_atual = str(brain.config.get("parental_pin", "")).strip()
    return {
        "app": "jarvis-kids-os",
        "service": "jarvis-kids-os",
        "versao": ler_versao_sistema(),
        "nome_crianca": brain.name if incluir_privados else "Nobi Kids (Protegido)",
        "dispositivo": tipo_dispositivo_atual(),
        "ip": ip_lan,
        "porta": porta_http,
        "porta_descoberta_udp": 41234,
        "url_lan": f"http://{ip_lan}:{porta_http}",
        "url_remota": url_remota,
        "criptografia": "AES-256-GCM",
        "kdf": "PBKDF2-SHA256",
        "sync_iter": SYNC_PBKDF2_ITERATIONS,
        "sync_salt": _obter_sync_salt(),
        "requer_senha_rede": _exige_senha_rede(),
        "tem_senha_rede_exclusiva": _tem_senha_rede_exclusiva(),
        "tem_pin_padrao": (not _tem_senha_rede_exclusiva()) and (pin_atual in ("", "1234")),
        "totp_ativo": bool(brain.config.get("totp_ativo") and brain.config.get("totp_segredo")),
        "turnstile_site_key": _obter_turnstile_site_key() if _obter_turnstile_secret_key() else "",
    }


def _obter_turnstile_site_key() -> str:
    return str(os.environ.get("LUMI_TURNSTILE_SITE_KEY") or brain.config.get("turnstile_site_key") or "").strip()


def _obter_turnstile_secret_key() -> str:
    return str(os.environ.get("LUMI_TURNSTILE_SECRET_KEY") or brain.config.get("turnstile_secret_key") or "").strip()


def _verificar_turnstile_remoto(token: str, ip_cliente: str = "") -> bool:
    secret = _obter_turnstile_secret_key()
    if not secret or not _obter_turnstile_site_key():
        return True
    tok = str(token or "").strip()
    if not tok:
        return False
    try:
        import urllib.request
        payload = urllib.parse.urlencode({"secret": secret, "response": tok, "remoteip": ip_cliente or ""}).encode("utf-8")
        req = urllib.request.Request(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            data=payload,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            res = json.loads(r.read().decode("utf-8"))
        return bool(res.get("success"))
    except Exception:
        return False


lan_discovery = LanDiscoveryResponder(lambda: _montar_sync_info(incluir_privados=not _tem_senha_rede_exclusiva()))
if not os.environ.get("PYTEST_CURRENT_TEST"):
    lan_discovery.iniciar()

# Inicializa localização meteorológica & geográfica
weather_mgr.definir_localizacao(
    brain.config.get("geo_cidade", "São Paulo"),
    brain.config.get("geo_estado", "Paraná"),
    brain.config.get("geo_pais", "Brasil")
)

STATIC_DIR = os.path.join(BASE_DIR, "static")
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
os.makedirs(STATIC_DIR, exist_ok=True)
os.makedirs(TEMPLATES_DIR, exist_ok=True)

# Estado de controle remoto dos pais
REMOTE_STATE = {
    "paused": False,
    "pause_message": "Hora de recarregar as energias! Vamos fazer uma pausa para comer comidinha gostosa!",
    "night_mode": False,
    "sos_action": None,
    "alarme": None,
    "ultimo_tipo_alarme": None,
    "ultimo_alarme_concluido": None,
    "ultimo_recado_visto": None,
    "alerta_overlay": None,
    "trava_reset_seq": 0,
    "desenho_encerrado_seq": 0,
}


def _disparar_alerta_overlay(titulo: str, mensagem: str, cor: str = "#00e5ff", tipo: str = "alerta") -> Dict[str, Any]:
    """Enfileira pop-up prioritário que sobresai sobre qualquer tela/app aberto na criança."""
    alerta = {
        "id": int(time.time() * 1000),
        "titulo": str(titulo or "Aviso de Nobi")[:90],
        "mensagem": str(mensagem or "")[:220],
        "cor": str(cor or "#00e5ff")[:16],
        "tipo": str(tipo or "alerta")[:32],
        "ts": time.time(),
    }
    REMOTE_STATE["alerta_overlay"] = alerta
    return alerta


def _encerrar_desenho_no_aparelho() -> None:
    """"Acabar o desenho": a tela da criança volta ao início e, no celular, o vídeo fecha na mesma hora."""
    # Pela hora atual (e não 1, 2, 3...): continua subindo mesmo se o servidor reiniciar
    REMOTE_STATE["desenho_encerrado_seq"] = max(int(time.time()), int(REMOTE_STATE.get("desenho_encerrado_seq", 0)) + 1)
    try:
        from java import jclass  # type: ignore  # Chaquopy: só existe dentro do app Android
    except ImportError:
        return
    try:
        jclass("br.com.jarviskids.os.CinemaService").encerrarPelosPais()
    except Exception:
        falha_ignorada()


def _trava_no_aparelho(ligar: Optional[bool] = None) -> Optional[Dict[str, Any]]:
    """No celular da criança: como está a trava do Android (com `ligar`, liga ou desliga antes). Fora do app, None."""
    try:
        from java import jclass  # type: ignore  # Chaquopy
    except ImportError:
        return None
    try:
        ponte = jclass("br.com.jarviskids.os.AndroidBridge")
        texto = ponte.statusTravaParaOPainel() if ligar is None else ponte.definirTravaPeloPainel(ligar)
        dados = json.loads(str(texto))
    except Exception:
        falha_ignorada()
        return None
    return dados if isinstance(dados, dict) and "ativa" in dados else None


def get_local_ip() -> str:
    """Detecta o IP local do netbook na rede Wi-Fi/LAN."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def json_response(data: Any, status_code: int = 200) -> Response:
    """Helper ultraleve para respostas JSON com serialização compacta e permissões de mídia seguras."""
    corpo = json.dumps(data, ensure_ascii=False)
    # Nobi chama a criança pelo nome do Painel, nunca pelo padrão "Estrela" (ver nome_crianca.py)
    try:
        corpo = personalizar_json(corpo, brain.name)
    except Exception:
        falha_ignorada()
    return Response(
        body=corpo,
        status_code=status_code,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "SAMEORIGIN",
            "Permissions-Policy": "microphone=(self), camera=(self)",
        },
    )


def obter_nivel_bateria() -> Dict[str, Any]:
    """Lê status e porcentagem da bateria sem bibliotecas pesadas (Linux e Windows nativos)."""
    sys_name = platform.system().lower()
    if sys_name == "linux":
        try:
            bat_dir = "/sys/class/power_supply/BAT0"
            if not os.path.exists(bat_dir):
                for candidato in ("BAT1", "battery"):
                    cand_dir = f"/sys/class/power_supply/{candidato}"
                    if os.path.exists(cand_dir):
                        bat_dir = cand_dir
                        break

            if os.path.exists(bat_dir):
                with open(os.path.join(bat_dir, "capacity"), "r") as f:
                    cap = int(f.read().strip())
                with open(os.path.join(bat_dir, "status"), "r") as f:
                    st = f.read().strip()
                carregando = st.lower() in ("charging", "full")
                return {"presente": True, "porcentagem": cap, "carregando": carregando, "status": st}
        except Exception:
            falha_ignorada()
    elif sys_name == "windows":
        try:
            import ctypes
            class SYSTEM_POWER_STATUS(ctypes.Structure):
                _fields_ = [
                    ('ACLineStatus', ctypes.c_byte),
                    ('BatteryFlag', ctypes.c_byte),
                    ('BatteryLifePercent', ctypes.c_byte),
                    ('SystemStatusFlag', ctypes.c_byte),
                    ('BatteryLifeTime', ctypes.c_ulong),
                    ('BatteryFullLifeTime', ctypes.c_ulong)
                ]
            status = SYSTEM_POWER_STATUS()
            if ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(status)):
                percent = int(status.BatteryLifePercent)
                if percent != 255:  # 255 = status desconhecido
                    carregando = status.ACLineStatus == 1
                    st = "Carregando" if carregando else "Na Bateria"
                    return {"presente": True, "porcentagem": percent, "carregando": carregando, "status": st}
        except Exception:
            falha_ignorada()

    # Fallback seguro para desktop sem bateria
    return {"presente": False, "porcentagem": 100, "carregando": True, "status": "Plugged"}


# ==============================================================================
# ROTAS DE PÁGINAS HTML (ACELERAÇÃO EM RAM PARA HARDWARE MODESTO ATOM N450)
# ==============================================================================

_TEMPLATE_RAM_CACHE: Dict[str, bytes] = {}

_TEMPLATE_MTIME_CACHE = {}

def obter_template_cache(nome_arquivo: str) -> bytes:
    """Carrega o template HTML em RAM com recarga automática imediata ao modificar o arquivo."""
    caminho = os.path.join(TEMPLATES_DIR, nome_arquivo)
    try:
        mtime = os.path.getmtime(caminho)
    except Exception:
        mtime = 0
    if nome_arquivo not in _TEMPLATE_RAM_CACHE or _TEMPLATE_MTIME_CACHE.get(nome_arquivo) != mtime:
        with open(caminho, "rb") as f:
            _TEMPLATE_RAM_CACHE[nome_arquivo] = f.read()
            _TEMPLATE_MTIME_CACHE[nome_arquivo] = mtime
    return _TEMPLATE_RAM_CACHE[nome_arquivo]


# Estado entrelaçado de sessão e quota (BLA Stage 2 Crown-Jewel Entanglement)
SESSION_LEDGER_STATE: Dict[str, Any] = {
    "epoch": int(time.time()) // 3600,
    "quota_ticks": 0,
    "session_digest": 0x811C9DC5,
}
DESAFIOS_ADULTO_PADRAO = ("56", "72", "42", "48", "63", "54", "64", "32", "35", "1234")


def sincronizar_quota_epoca(evento: str, incremento: int = 1) -> int:
    """Atualiza o acumulador FNV-1a/ARX de sessão compartilhado em rotas reais e de auditoria."""
    epoca_atual = int(time.time()) // 3600
    acc = int(SESSION_LEDGER_STATE.get("session_digest", 0x811C9DC5)) & 0xFFFFFFFF
    for ch in f"{evento}:{epoca_atual}:{incremento}":
        acc = ((acc ^ ord(ch)) * 0x01000193) & 0xFFFFFFFF
    SESSION_LEDGER_STATE["epoch"] = epoca_atual
    SESSION_LEDGER_STATE["quota_ticks"] = int(SESSION_LEDGER_STATE.get("quota_ticks", 0)) + incremento
    SESSION_LEDGER_STATE["session_digest"] = acc
    return acc


def derivar_compromisso_credencial(valor: str, contexto: str = "jarvis-parental-v3") -> str:
    """Deriva compromisso unidirecional SHA-256 evitando igualdade literal isolada."""
    material = f"{contexto}::{valor.strip()}".encode("utf-8")
    return hashlib.sha256(material).hexdigest()


def validar_credencial_parental_segura(tentativa: str, pin_configurado: str) -> Dict[str, Any]:
    """
    Valida acesso parental com separação estrita:
    - Se os pais definiram um PIN exclusivo (diferente de vazio e de '1234'), SOMENTE esse PIN libera acesso.
    - Se nenhum PIN exclusivo foi configurado (vazio ou '1234'), aceita '1234' ou os desafios matemáticos de adulto.
    """
    candidato = str(tentativa or "").strip()
    pin_limpo = str(pin_configurado or "").strip()
    tem_pin_exclusivo = bool(pin_limpo and pin_limpo != "1234")
    digest_candidato = derivar_compromisso_credencial(candidato)

    if tem_pin_exclusivo:
        digest_esperado = derivar_compromisso_credencial(pin_limpo)
        aprovado = hmac.compare_digest(digest_candidato, digest_esperado)
        trilha = sincronizar_quota_epoca("attest_custom_pin", 2 if aprovado else 1)
        return {"ok": aprovado, "modo": "pin_exclusivo", "ledger": trilha}

    alvos_validos = (pin_limpo,) + DESAFIOS_ADULTO_PADRAO if pin_limpo else DESAFIOS_ADULTO_PADRAO
    aprovado = False
    for alvo in alvos_validos:
        if hmac.compare_digest(digest_candidato, derivar_compromisso_credencial(alvo)):
            aprovado = True
    trilha = sincronizar_quota_epoca("attest_default_gate", 2 if aprovado else 1)
    return {"ok": aprovado, "modo": "pergunta_resolvida", "ledger": trilha}


_ADMIN_AUTH_ATTEMPTS: Dict[str, list] = {}  # endereço -> [(quando, marca da senha errada)]
_ADMIN_MAX_ATTEMPTS = 10
_ADMIN_WINDOW_SECS = 300.0
# De fora de casa quem tenta adivinhar pode trocar de endereço a cada tentativa. Por isso vale também um
# limite para todos juntos, contando as senhas erradas diferentes: (quando, marca da senha errada).
_ERROS_DE_FORA: list = []
_FORA_MAX_HORA = 20
_FORA_MAX_DIA = 60
_FORA_AVISAR_COM = 5
_AVISOS_DE_FORA: Dict[str, float] = {}


def _obter_ip_cliente(request: Request) -> str:
    cf_ip = request.headers.get("CF-Connecting-IP")
    xff = request.headers.get("X-Forwarded-For")
    if cf_ip:
        return str(cf_ip).strip()
    if xff:
        return str(xff).split(",")[0].strip()
    client_ip = getattr(request, "client_addr", None)
    if isinstance(client_ip, (list, tuple)) and len(client_ip) > 0:
        return str(client_ip[0])
    return str(client_ip or "unknown")


def _possui_headers_proxy_remoto(request: Request) -> bool:
    return bool(
        request.headers.get("CF-Connecting-IP")
        or request.headers.get("X-Forwarded-For")
        or request.headers.get("Forwarded")
    )


def _vem_direto_da_internet(request: Request) -> bool:
    """Chegou de um IP público sem túnel (porta aberta no roteador). Rede de casa e o próprio aparelho: False."""
    ip = getattr(request, "client_addr", None)
    if isinstance(ip, (list, tuple)):
        ip = ip[0] if ip else ""
    try:
        return ipaddress.ip_address(str(ip or "").split("%")[0]).is_global
    except ValueError:
        return False


def _veio_de_fora_de_casa(request: Request) -> bool:
    """Pelo túnel (cabeçalhos do proxy) ou direto da internet pelo IP: vale a regra de 'fora de casa'."""
    return _possui_headers_proxy_remoto(request) or _vem_direto_da_internet(request)


# ------------------------------------------------------------------------------
# Acesso de fora de casa (túnel/link https): é o caminho do app dos pais.
# Tudo o que muda alguma coisa exige o PIN dos pais. A criança usa o próprio aparelho
# ou a rede de casa (sem cabeçalhos de proxy), e para ela nada muda.
# ------------------------------------------------------------------------------
ROTAS_ENTRADA_PAIS = frozenset({
    "/api/admin/login",
    "/api/sync/parear",
    "/api/admin/pin/verificar",
    "/api/parental/verify-pin",
    "/api/admin/pin/validar_local",
})


# De fora de casa, sem o PIN, só passa o necessário para a tela do PIN aparecer e funcionar.
LIVRE_DE_FORA_SEM_PIN = frozenset({
    "/pais", "/admin", "/pais/sw.js", "/pais/manifest.json", "/favicon.ico",
    "/privacidade", "/termos", "/api/nuvem/eco", "/familia", "/familia/",
}) | ROTAS_ENTRADA_PAIS
# Página dos parentes: cada rota confere o acesso do parente (chave da família) ou o PIN dos pais.
LIVRE_DE_FORA_PREFIXOS = ("/privacidade/", "/api/familia/p/", "/familia/midia/")
# Arquivos com coisas da criança (recados gravados, falas com o nome dela) nunca passam sem o PIN.
STATIC_PRIVADOS = ("/static/uploads_recados/", "/static/sounds/cache_tts/")


@app.before_request
def _de_fora_de_casa_so_com_pin(request: Request):
    """
    O Nobi da criança é só dela, no aparelho dela. Quem chega pela internet (domínio/túnel ou IP público)
    não vê nem lê nada (tela, estado, estatísticas, recados) sem o PIN dos pais.
    """
    if not _veio_de_fora_de_casa(request):
        return None
    caminho = request.path or "/"
    if caminho in LIVRE_DE_FORA_SEM_PIN or caminho.startswith(LIVRE_DE_FORA_PREFIXOS):
        return None
    if caminho.startswith("/static/") and not caminho.startswith(STATIC_PRIVADOS):
        return None
    if esta_autenticado_admin(request):
        return None
    if caminho.startswith("/api/") or request.method != "GET":
        msg = "Pelo link de fora de casa, só os pais com o PIN (no app dos pais ou no Painel) podem ver ou mudar alguma coisa."
        # a tela de entrada só precisa saber se o que se digita é o PIN (números) ou uma senha
        return json_response({
            "ok": False,
            "sucesso": False,
            "de_fora": True,
            "erro": msg,
            "mensagem": msg,
            "pede_senha": bool(str(brain.config.get("sync_password", "")).strip()),
            "totp_ativo": bool(brain.config.get("totp_ativo") and brain.config.get("totp_segredo")),
            "turnstile_site_key": _obter_turnstile_site_key() if _obter_turnstile_secret_key() else "",
        }, status_code=401)
    return Response.redirect("/pais", status_code=302)


@app.before_request
def _proteger_acesso_pelo_tunel(request: Request):
    if request.method not in ("POST", "PUT", "PATCH", "DELETE"):
        return None
    caminho = request.path or ""
    if not (caminho.startswith("/api/") or caminho == "/volume") or caminho in ROTAS_ENTRADA_PAIS:
        return None
    if caminho.startswith("/api/familia/p/"):
        return None  # parentes: cada rota exige o acesso do parente
    # Antes só valia para o túnel: quem abria uma porta no roteador e entrava pelo IP público
    # era tratado como se estivesse no Wi-Fi de casa e mudava tudo sem PIN.
    if not _veio_de_fora_de_casa(request):
        return None
    if esta_autenticado_admin(request):
        return None
    return json_response(
        {"ok": False, "sucesso": False, "erro": "Pelo link de fora de casa, só o app dos pais (com o PIN) pode fazer isso.",
         "mensagem": "Pelo link de fora de casa, só o app dos pais (com o PIN) pode fazer isso."},
        status_code=401,
    )


def _erros_de_fora(agora: float) -> tuple:
    """(senhas erradas na última hora, no último dia) vindas de fora de casa, de todos os endereços juntos."""
    _ERROS_DE_FORA[:] = [e for e in _ERROS_DE_FORA if agora - e[0] < 86400]
    return sum(1 for e in _ERROS_DE_FORA if agora - e[0] < 3600), len(_ERROS_DE_FORA)


def _entrada_de_fora_fechada(agora: float) -> bool:
    na_hora, no_dia = _erros_de_fora(agora)
    return na_hora >= _FORA_MAX_HORA or no_dia >= _FORA_MAX_DIA


def _verificar_rate_limit_admin(request: Request) -> bool:
    ip = _obter_ip_cliente(request)
    agora = time.time()
    recentes = [e for e in _ADMIN_AUTH_ATTEMPTS.get(ip, []) if agora - e[0] < _ADMIN_WINDOW_SECS]
    if recentes:
        _ADMIN_AUTH_ATTEMPTS[ip] = recentes
    else:
        _ADMIN_AUTH_ATTEMPTS.pop(ip, None)
    if len(recentes) >= _ADMIN_MAX_ATTEMPTS:
        return False
    return not (_veio_de_fora_de_casa(request) and _entrada_de_fora_fechada(agora))


def _registrar_falha_admin(request: Request, tentativa: str = "") -> None:
    """
    Conta uma senha errada. A mesma senha errada repetida conta uma vez só: é o app dos pais que ainda
    guarda o PIN antigo, e contar cada consulta dele fecharia a porta para os próprios pais.
    """
    agora = time.time()
    marca = derivar_compromisso_credencial(tentativa, "jarvis-tentativa") if tentativa else ""
    if len(_ADMIN_AUTH_ATTEMPTS) > 500:  # endereços inventados não enchem a memória
        _ADMIN_AUTH_ATTEMPTS.clear()
    recentes = _ADMIN_AUTH_ATTEMPTS.setdefault(_obter_ip_cliente(request), [])
    if not marca or all(e[1] != marca for e in recentes):
        recentes.append((agora, marca))
    if _veio_de_fora_de_casa(request) and (not marca or all(e[1] != marca for e in _ERROS_DE_FORA)):
        _ERROS_DE_FORA.append((agora, marca))
        _avisar_pais_dos_erros_de_fora(agora)


def _avisar_pais_dos_erros_de_fora(agora: float) -> None:
    na_hora, _no_dia = _erros_de_fora(agora)
    fechou = _entrada_de_fora_fechada(agora)
    if not fechou and na_hora < _FORA_AVISAR_COM:
        return
    chave = "fechou" if fechou else "errou"
    if agora - _AVISOS_DE_FORA.get(chave, 0.0) < 3600:
        return
    _AVISOS_DE_FORA[chave] = agora
    if fechou:
        titulo = "🔐 Entrada de fora fechada por um tempo"
        texto = ("Erraram o PIN muitas vezes de fora de casa, então ela fica fechada por um tempo. "
                 "No Wi-Fi de casa e em quem já entrou, continua funcionando.")
    else:
        titulo = "🔐 Alguém errou o PIN de fora de casa"
        texto = f"Foram {na_hora} senhas erradas na última hora. Se não foram vocês, troquem o PIN em Segurança e dados."
    try:
        eventos_mgr.registrar("ACESSO_NEGADO", titulo, texto, aba_destino="hardware")
    except Exception:
        falha_ignorada()


def _resposta_muitas_tentativas(request: Request) -> Response:
    if _veio_de_fora_de_casa(request) and _entrada_de_fora_fechada(time.time()):
        msg = "Muitas senhas erradas. A entrada de fora de casa fica fechada por um tempo. No Wi-Fi de casa continua funcionando."
    else:
        msg = "Muitas tentativas. Espere 5 minutos e tente de novo."
    return json_response({"ok": False, "erro": msg}, status_code=429)


def _segredo_local_configurado() -> str:
    """Segredo por instalação que o app Android passa ao servidor (LumiSegredoLocal.java)."""
    return (os.environ.get("LUMI_LOCAL_SECRET") or "").strip()


def _segredo_local_da_requisicao(request: Request) -> str:
    valor = (request.headers.get("X-Nobi-Local") or "").strip()
    if valor:
        return valor
    for parte in (request.headers.get("Cookie") or "").split(";"):
        chave, _, val = parte.strip().partition("=")
        if chave == "lumi_local":
            return val.strip()
    return ""


def _requisicao_local_confiavel(request: Request) -> bool:
    """
    Requisição do próprio aparelho que pode agir como os pais.

    No Android, qualquer app instalado alcança 127.0.0.1:8000; então, quando o app definiu o segredo
    local, só a tela do Nobi (cookie) e as partes nativas do Nobi (cabeçalho) passam. No netbook/PC,
    onde não há segredo, o acesso físico no próprio aparelho continua liberado como antes.
    """
    try:
        if _veio_de_fora_de_casa(request):
            return False
        ip = request.client_addr
        if isinstance(ip, (list, tuple)):
            ip = ip[0] if ip else ""
        if str(ip or "") not in ("127.0.0.1", "::1", "localhost", "testclient"):
            return False
        segredo = _segredo_local_configurado()
        if not segredo:
            return True
        return hmac.compare_digest(_segredo_local_da_requisicao(request), segredo)
    except Exception:
        return False


def esta_autenticado_admin(request: Request) -> bool:
    """
    Verifica se a requisição tem permissão administrativa:
    1. Acesso físico direto no netbook (127.0.0.1 / ::1 / localhost / testclient) SEM cabeçalhos de proxy remoto
    2. Cabeçalho 'X-Admin-Pin' ou 'Authorization: Bearer <pin>' com proteção anti brute-force
    3. Cookie HttpOnly 'admin_token' assinado
    """
    if _requisicao_local_confiavel(request):
        sincronizar_quota_epoca("local_loopback_session", 1)
        return True

    de_fora = _veio_de_fora_de_casa(request)
    if de_fora and _fechado_para_fora():
        return False  # nem com uma sessão antiga: 1234 e a pergunta de adulto não são segredo

    pin_salvo = str(brain.config.get("parental_pin", "")).strip()
    senha_sync = _obter_senha_sync_efetiva()
    salt_sync = _obter_sync_salt()
    pin_digest = derivar_compromisso_credencial(f"{pin_salvo or '1234'}:{senha_sync}:{salt_sync}", "jarvis-pin-bind")[:16]
    pin_digest_legado = derivar_compromisso_credencial(pin_salvo or "1234", "jarvis-pin-bind")[:16]

    cookie_str = request.headers.get("Cookie", "")
    for parte in cookie_str.split(";"):
        chave_val = parte.strip()
        if chave_val.startswith("admin_token="):
            valor_cookie = chave_val.split("=", 1)[1].strip()
            sess = descriptografar_json_aes256(valor_cookie, aad="jarvis-session-aes256")
            if sess and int(sess.get("exp", 0)) > int(time.time()):
                sp = str(sess.get("p", ""))
                if hmac.compare_digest(sp, pin_digest) or (not _tem_senha_rede_exclusiva() and hmac.compare_digest(sp, pin_digest_legado)):
                    return True
            # Formato antigo (hash fixo do PIN, ou o próprio PIN no cookie) não é mais aceito: dava para
            # testar os 10 mil PINs pelo cookie sem passar pelo limite de tentativas. Só sessões AES valem.

    if not _verificar_rate_limit_admin(request):
        return False

    # Se 2FA (TOTP) está ativo, cabeçalhos diretos na rede (X-Admin-Pin / Bearer) não burlam o 2FA
    # para alterar configurações ou desligar segurança; mas leitura de avisos/eventos dos apps dos pais
    # (Android/iPhone/PC) continua funcionando com o PIN/senha de rede.
    eh_leitura_avisos = (getattr(request, "method", "") == "GET") and (
        (getattr(request, "path", "") or "") in ("/api/admin/eventos", "/api/admin/notificacoes", "/api/admin/status", "/api/sync/info")
    )
    totp_ativo = bool(brain.config.get("totp_ativo") and brain.config.get("totp_segredo"))
    if totp_ativo and not _is_loopback_request(request) and not eh_leitura_avisos:
        cod_h = str(request.headers.get("X-Nobi-2FA") or "").strip()
        if not verificar_codigo_totp(str(brain.config.get("totp_segredo") or ""), cod_h):
            return False
    if de_fora and _obter_turnstile_site_key() and _obter_turnstile_secret_key() and not eh_leitura_avisos:
        return False

    x_pin = (
        request.headers.get("X-Sync-Password")
        or request.headers.get("X-Admin-Pin")
        or request.headers.get("X-Admin-Token")
    )
    if x_pin:
        if _validar_senha_rede_segura(str(x_pin), eh_rede=True, de_fora=de_fora)["ok"]:
            return True
        _registrar_falha_admin(request, str(x_pin))
        return False

    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth.split("Bearer ")[1].strip()
        if token.startswith("jarvis-"):
            token = token[7:]
        if _validar_senha_rede_segura(token, eh_rede=True, de_fora=de_fora)["ok"]:
            return True
        _registrar_falha_admin(request, token)
        return False

    return False


def _ir_para_o_painel_se_de_fora(request: Request):
    """De fora de casa (túnel/domínio ou IP público) quem chega são os pais: abre o Painel, não a tela da criança."""
    if _veio_de_fora_de_casa(request):
        return Response.redirect("/pais", status_code=302)
    return None


@app.route("/")
def index(request: Request):
    """Serve a interface principal de Nobi EXCLUSIVAMENTE em modo Kiosk."""
    desvio = _ir_para_o_painel_se_de_fora(request)
    if desvio:
        return desvio
    conteudo = obter_template_cache("hud_jarvis.html")
    headers = {
        "Content-Type": "text/html; charset=utf-8",
        "Permissions-Policy": "microphone=(self), camera=(self)",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
    }
    return Response(body=conteudo, status_code=200, headers=headers)


@app.route("/mobile")
@app.route("/mobile/")
def mobile_home(request: Request):
    """Serve a interface mobile infantil limpa e modular (100dvh, zero sobreposição)."""
    desvio = _ir_para_o_painel_se_de_fora(request)
    if desvio:
        return desvio
    conteudo = obter_template_cache("mobile/index.html")
    headers = {
        "Content-Type": "text/html; charset=utf-8",
        "Permissions-Policy": "microphone=(self), camera=(self)",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
    }
    return Response(body=conteudo, status_code=200, headers=headers)


@app.route("/admin")
def painel_admin(request: Request):
    """Serve o painel dos pais com autenticação e entrega instantânea em RAM."""
    conteudo = obter_template_cache("painel_pais.html")
    headers = {
        "Content-Type": "text/html; charset=utf-8",
        "Permissions-Policy": "microphone=(self), camera=(self)",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
    }
    return Response(body=conteudo, status_code=200, headers=headers)


# ---- Compressão gzip para quem acessa de outro aparelho (painel dos pais pelo Wi-Fi ou pelo túnel) ----
_GZIP_TIPOS = ("text/html", "application/json", "text/css", "javascript")
_GZIP_CACHE: "collections.OrderedDict[str, bytes]" = collections.OrderedDict()


def _comprimir_gzip(corpo: bytes) -> bytes:
    chave = hashlib.sha1(corpo).hexdigest()
    pronto = _GZIP_CACHE.get(chave)
    if pronto is None:
        pronto = gzip.compress(corpo, compresslevel=6)
        _GZIP_CACHE[chave] = pronto
        while len(_GZIP_CACHE) > 12:
            _GZIP_CACHE.popitem(last=False)
    else:
        _GZIP_CACHE.move_to_end(chave)
    return pronto


@app.after_request
def _gzip_para_outros_aparelhos(request: Request, response: Response):
    """No próprio aparelho não compensa gastar CPU; de outro aparelho, 1 MB vira ~200 KB."""
    try:
        if "gzip" not in (request.headers.get("Accept-Encoding") or ""):
            return response
        ip = request.client_addr[0] if isinstance(request.client_addr, (list, tuple)) and request.client_addr else request.client_addr
        if str(ip or "") in ("127.0.0.1", "::1", "localhost", "testclient") and not _possui_headers_proxy_remoto(request):
            return response
        corpo = response.body
        if isinstance(corpo, str):
            corpo = corpo.encode("utf-8")
        if not isinstance(corpo, (bytes, bytearray)) or len(corpo) < 8192:
            return response
        tipo = str(response.headers.get("Content-Type", ""))
        if not any(t in tipo for t in _GZIP_TIPOS) or response.headers.get("Content-Encoding"):
            return response
        response.body = _comprimir_gzip(bytes(corpo))
        response.headers["Content-Encoding"] = "gzip"
        response.headers["Vary"] = "Accept-Encoding"
        response.headers.pop("Content-Length", None)
    except Exception as e:
        logger.debug("gzip ignorado: %s", e)
    return response


@app.route("/pais")
def redirect_pais(request: Request):
    """Rota de compatibilidade: serve o painel dos pais diretamente sem redirecionamento 302 quebrado."""
    return painel_admin(request)


@app.route("/engenharia")
def quarto_engenharia(request: Request):
    """Serve a bancada de engenharia e programação visual Blockly."""
    conteudo = obter_template_cache("quarto_engenharia.html")
    headers = {
        "Content-Type": "text/html; charset=utf-8",
        "Permissions-Policy": "microphone=(self), camera=(self)",
        "Access-Control-Allow-Origin": "*",
    }
    return Response(body=conteudo, status_code=200, headers=headers)


@app.route("/volume", methods=["GET", "POST"])
def rota_volume(request: Request):
    """Controle rápido de volume do ALSA e botão Mute."""
    if request.method == "POST":
        data = request.json or {}
        if "volume" in data:
            res = hardware_mgr.ajustar_volume(data["volume"])
            return json_response(res)
        elif "mute" in data or "toggle" in data:
            res = hardware_mgr.alternar_mute()
            return json_response(res)
    return json_response(hardware_mgr.obter_volume_atual())


@app.route("/manutencao", methods=["GET", "POST"])
def rota_manutencao(request: Request):
    """Libera o desktop Linux fechando o navegador quiosque (Kiosk Bypass)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(hardware_mgr.liberar_modo_kiosk())



@app.route("/favicon.ico")
def favicon(request: Request):
    return Response(status_code=204)


@app.route("/manifest.json")
def manifest(request: Request):
    caminho = os.path.join(STATIC_DIR, "manifest.json")
    return send_file(caminho, content_type="application/manifest+json; charset=utf-8")


@app.route("/manifest-kiosk.json")
def manifest_kiosk(request: Request):
    caminho = os.path.join(STATIC_DIR, "manifest-kiosk.json")
    return send_file(caminho, content_type="application/manifest+json; charset=utf-8")


@app.route("/sw.js")
def service_worker(request: Request):
    caminho = os.path.join(STATIC_DIR, "sw.js")
    return send_file(caminho, content_type="application/javascript; charset=utf-8")


@app.route("/pais/manifest.json")
def manifest_pais(request: Request):
    caminho = os.path.join(STATIC_DIR, "pais-manifest.json")
    return send_file(caminho, content_type="application/manifest+json; charset=utf-8")


@app.route("/pais/sw.js")
def service_worker_pais(request: Request):
    caminho = os.path.join(STATIC_DIR, "pais-sw.js")
    try:
        with open(caminho, "rb") as f:
            conteudo = f.read()
    except OSError:
        return Response("Service worker indisponivel", status_code=404)
    return Response(
        conteudo,
        status_code=200,
        headers={
            "Content-Type": "application/javascript; charset=utf-8",
            "Service-Worker-Allowed": "/",
            "Cache-Control": "no-cache",
        },
    )


def _resolver_url_painel_pais(request: Request) -> str:
    modo = (request.args.get("modo", "") or "").strip().lower()
    info = _montar_sync_info()
    if modo == "remoto" and info.get("url_remota"):
        return f"{info['url_remota'].rstrip('/')}/pais"
    url_custom = (request.args.get("url", "") or "").strip()
    if url_custom.startswith(("http://", "https://")) and len(url_custom) <= 130:
        return url_custom
    host = (request.headers.get("Host") or "").strip()
    if host and not host.startswith(("127.0.0.1", "localhost")):
        proto = "https" if (request.headers.get("X-Forwarded-Proto") == "https" or host.endswith(".trycloudflare.com")) else "http"
        return f"{proto}://{host}/pais"
    return f"{info['url_lan'].rstrip('/')}/pais"


@app.route("/api/pais/ios-profile", methods=["GET"])
def api_pais_ios_profile(request: Request):
    """Perfil Apple Web Clip (.mobileconfig) para instalar Nobi Pais em tela cheia no iPhone/iPad."""
    url_painel = _resolver_url_painel_pais(request)
    icone_bytes = None
    icone_path = os.path.join(STATIC_DIR, "icons", "pais-icon-180.png")
    if os.path.isfile(icone_path):
        try:
            with open(icone_path, "rb") as f:
                icone_bytes = f.read()
        except OSError:
            icone_bytes = None
    perfil_xml = gerar_mobileconfig_ios(
        url_painel=url_painel,
        nome_crianca=brain.name,
        icone_png_bytes=icone_bytes,
    )
    return Response(
        perfil_xml,
        status_code=200,
        headers={
            "Content-Type": "application/x-apple-aspen-config",
            "Content-Disposition": 'attachment; filename="Nobi-Pais.mobileconfig"',
            "Cache-Control": "no-store",
        },
    )


@app.route("/api/pais/qrcode.svg", methods=["GET"])
def api_pais_qrcode_svg(request: Request):
    """QR Code SVG 100% offline para parear iPhone ou Android apontando a camera."""
    url_painel = _resolver_url_painel_pais(request)
    svg = gerar_qr_svg(url_painel)
    return Response(
        svg,
        status_code=200,
        headers={
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "no-store",
        },
    )


# ==============================================================================
# ROTA DE ARQUIVOS ESTÁTICOS COM STREAMING EM CHUNKS (ZERO PRÉ-CARREGAMENTO)
# ==============================================================================


@app.route("/static/<path:path>")
def static_files(request: Request, path: str):
    """Serve imagens, sons e sprites diretamente do disco com proteção estrita contra Path Traversal."""
    clean_path = urllib.parse.unquote(path)
    base_static = os.path.abspath(STATIC_DIR)
    full_path = os.path.abspath(os.path.join(base_static, clean_path))
    if os.path.commonpath([base_static, full_path]) != base_static:
        return Response("Acesso negado: fora do diretório permitido", status_code=403)

    if not os.path.exists(full_path) or not os.path.isfile(full_path):
        return Response("Arquivo não encontrado", status_code=404)

    # Determina MIME type leve (incluindo application/wasm obrigatório para WebAssembly.instantiateStreaming)
    ext = os.path.splitext(full_path)[1].lower()
    mime_types = {
        ".png": "image/png",
        ".webp": "image/webp",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".svg": "image/svg+xml",
        ".ico": "image/x-icon",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".ogg": "audio/ogg",
        ".m4a": "audio/mp4",
        ".webm": "video/webm",
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".wasm": "application/wasm",
        ".data": "application/octet-stream",
        ".binarypb": "application/octet-stream",
        ".bin": "application/octet-stream",
        ".ttf": "font/ttf",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
    }
    content_type = mime_types.get(ext, "application/octet-stream")
    norm_rel = clean_path.replace("\\", "/").lstrip("/")
    cache_secs = 86400 if norm_rel.startswith(("vendor/", "libs/", "icons/")) else 0
    return send_file(full_path, content_type=content_type, max_age=cache_secs)


# ==============================================================================
# ROTAS DA API REST: ESTADO GLOBAL & SISTEMA
# ==============================================================================


@app.route("/api/state", methods=["GET"])
def api_state(request: Request):
    # ?leve=1: a atualização automática (a cada poucos segundos) não precisa da lista de livros,
    # que é a maior parte da resposta. Economiza bateria e dados no celular.
    leve = request.args.get("leve") == "1"
    brain.load_config()
    perm = media_mgr.check_permission()
    local_ip = get_local_ip()
    port = request.headers.get("Host", "").split(":")[-1] or "8000"
    bat = obter_nivel_bateria()
    pin_cfg = str(brain.config.get("parental_pin", "")).strip()
    tem_pin_exclusivo = bool(pin_cfg and pin_cfg != "1234")
    sincronizar_quota_epoca("state_poll", 1)

    return json_response(
        {
            "config": {
                "child_name": brain.name,
                "active_provider": brain.provider,
                "mode": brain.provider,
                "voice_profile": brain.config.get("voice_profile", "jarvis_antonio"),
                "prefer_neural_voice": bool(brain.config.get("prefer_neural_voice", True)),
                "has_custom_pin": tem_pin_exclusivo,
                "has_sync_password": _tem_senha_rede_exclusiva(),
                "require_network_password": _exige_senha_rede(),
                "has_gemini_key": bool(brain.get_effective_gemini_key()),
                "has_groq_key": bool(brain.get_effective_groq_key()),
                "has_openai_key": bool(brain.get_effective_openai_key()),
                "ollama_url": brain.config.get("ollama_url", "http://127.0.0.1:11434"),
                "ollama_model": brain.config.get("ollama_model", "llama3.2:1b"),
                "llama_local_url": brain.config.get("llama_local_url", "http://127.0.0.1:8081/v1/chat/completions"),
                "llama_local_model": brain.config.get("llama_local_model", "qwen2.5-1.5b-instruct-q4_k_m.gguf"),
                "llama_local_web_rag": bool(brain.config.get("llama_local_web_rag", True)),
                "opencode_model": brain.config.get("opencode_model", "google/gemini-2.0-flash"),
                "opencode_server": brain.config.get("opencode_server", ""),
                "gemini_model": brain.config.get("gemini_model", "gemini-2.5-flash"),
                "media_start_time": brain.config.get("media_start_time", "16:00"),
                "media_end_time": brain.config.get("media_end_time", "17:00"),
                "media_daily_minutes": brain.config.get("media_daily_minutes", 25),
                "require_book_before_media": brain.config.get("require_book_before_media", True),
                "book_difficulty_step": int(brain.config.get("book_difficulty_step", 1) if brain.config.get("book_difficulty_step") is not None else 1),
                "leitura_libera_sessao": bool(brain.config.get("leitura_libera_sessao", True)),
                "leitura_sessao_minutos": int(brain.config.get("leitura_sessao_minutos", 10) or 10),
                "leitura_fora_do_horario": bool(brain.config.get("leitura_fora_do_horario", True)),
                "leitura_livros_max": int(brain.config.get("leitura_livros_max", 3) or 3),
                "leitura_hoje": media_mgr.resumo_leitura(),
                "leitura_sessoes_max_dia": int(brain.config.get("leitura_sessoes_max_dia", 3) if brain.config.get("leitura_sessoes_max_dia") is not None else 3),
                "jogos_avancados": bool(brain.config.get("jogos_avancados", False)),
                "jogos_ocultos": _ids_de_jogos(brain.config.get("jogos_ocultos")),
                "mascote": brain.config.get("mascote", "robo") if brain.config.get("mascote") in MASCOTES else "robo",
                "tema_cor": brain.config.get("tema_cor", "azul") if brain.config.get("tema_cor") in TEMAS_COR else "azul",
                "voice_enabled": brain.config.get("voice_enabled", True),
                "youtube_url": brain.config.get("youtube_url", "https://www.youtubekids.com"),
                "cinema_youtube": bool(brain.config.get("cinema_youtube", True)),
                "cinema_netflix": bool(brain.config.get("cinema_netflix", True)),
                "cinema_divisao": str(brain.config.get("cinema_divisao", "livre") or "livre"),
                "leitura_exigir_ouvir": bool(brain.config.get("leitura_exigir_ouvir", True)),
                "ia_nuvem_consentimento": bool(brain.config.get("ia_nuvem_consentimento", False)),
                "netflix_url": brain.config.get("netflix_url", "https://www.netflix.com/Kids"),
                "geo_cidade": brain.config.get("geo_cidade", "São Paulo"),
                "geo_estado": brain.config.get("geo_estado", "São Paulo"),
                "geo_pais": brain.config.get("geo_pais", "Brasil"),
                "idioma": normalizar_idioma(brain.config.get("idioma", "pt")),
                "child_age": int(brain.config.get("child_age") or 0),
                "boas_vindas_ok": bool(brain.config.get("boas_vindas_ok", True)),
                # Primeiro uso no próprio aparelho com o PIN de fábrica: a tela inicial pede para os adultos criarem um
                "pedir_pin": (not brain.config.get("boas_vindas_ok", True)) and not tem_pin_exclusivo
                             and _requisicao_local_confiavel(request),
            },
            "greeting": f"Olá, {brain.name}! Eu sou Nobi! Seu companheiro de aventuras está pronto para brincar!",
            "local_ip": local_ip,
            "remote_url": f"http://{local_ip}:{port}/pais",
            "remote_paused": REMOTE_STATE["paused"],
            "pause_message": REMOTE_STATE["pause_message"],
            "night_mode": REMOTE_STATE["night_mode"],
            "sos_action": REMOTE_STATE["sos_action"],
            "media_permission": perm,
            "books_read_today": media_mgr.get_books_read_today(),
            "livros_necessarios": media_mgr.get_required_books_now(),
            "ciclos_liberados": media_mgr.get_cycles_unlocked_today(),
            "books": [] if leve else library_mgr.obter_todos_os_livros(_colecoes_ocultas()),
            "books_omitidos": leve,
            "voice_profiles": {k: v["label"] for k, v in VOICE_PROFILES.items()},
            "pet": pet_mgr.obter_status(),
            "pote": token_mgr.obter_status_pote(),
            "clima": weather_mgr.obter_clima_atual(),
            "calendario": calendar_mgr.obter_evento_hoje(),
            "alarme": REMOTE_STATE.get("alarme"),
            "alerta_overlay": REMOTE_STATE.get("alerta_overlay"),
            "trava_reset_seq": int(REMOTE_STATE.get("trava_reset_seq", 0)),
            "desenho_encerrado_seq": int(REMOTE_STATE.get("desenho_encerrado_seq", 0)),
            "ultimo_alarme_concluido": REMOTE_STATE.get("ultimo_alarme_concluido"),
            "ultimo_recado_visto": REMOTE_STATE.get("ultimo_recado_visto"),
            "bateria": bat,
            "missoes": listar_missoes_rotina(),
            "missao_bloqueante": obter_missao_bloqueante_hoje(),
        }
    )


# ==============================================================================
# ROTAS DO BICHINHO VIRTUAL (POU / B-BOT Nobi)
# ==============================================================================


@app.route("/api/pet/status", methods=["GET"])
def api_pet_status(request: Request):
    return json_response(pet_mgr.obter_status())


@app.route("/api/pet/banho", methods=["POST"])
def api_pet_banho(request: Request):
    return json_response(pet_mgr.dar_banho())


@app.route("/api/pet/alimentar", methods=["POST"])
def api_pet_alimentar(request: Request):
    data = request.json or {}
    pontos = int(data.get("pontos", 25))
    nome = data.get("nome", "Fruta Gostosa")
    return json_response(pet_mgr.alimentar(pontos=pontos, nome_alimento=nome))


@app.route("/api/pet/brincar", methods=["POST"])
def api_pet_brincar(request: Request):
    data = request.json or {}
    try:
        pontos = max(0, min(40, int(data.get("pontos", 20))))
    except (TypeError, ValueError):
        pontos = 20
    jogo = str(data.get("jogo", "Bolinha de Nobi")).strip()[:60] or "Bolinha de Nobi"
    return json_response(pet_mgr.brincar(pontos=pontos, jogo_nome=jogo))


@app.route("/api/pet/carinho", methods=["POST"])
def api_pet_carinho(request: Request):
    return json_response(pet_mgr.fazer_carinho())


@app.route("/api/pet/abajur", methods=["POST"])
def api_pet_abajur(request: Request):
    return json_response(pet_mgr.alternar_abajur())


@app.route("/api/pet/acessorios", methods=["GET"])
def api_pet_acessorios(request: Request):
    return json_response(pet_mgr.listar_acessorios())


@app.route("/api/pet/acessorio/comprar", methods=["POST"])
def api_pet_acessorio_comprar(request: Request):
    data = request.json or {}
    item_id = data.get("item_id", "")
    return json_response(pet_mgr.comprar_acessorio(item_id))


@app.route("/api/pet/acessorio/equipar", methods=["POST"])
def api_pet_acessorio_equipar(request: Request):
    data = request.json or {}
    item_id = data.get("item_id", "")
    return json_response(pet_mgr.equipar_acessorio(item_id))


@app.route("/api/pet/acessorio/desequipar", methods=["POST"])
def api_pet_acessorio_desequipar(request: Request):
    data = request.json or {}
    item_id = data.get("item_id")
    return json_response(pet_mgr.desequipar_acessorio(item_id))


# ==============================================================================
# ROTAS DA ECONOMIA DE FICHAS & POTE DO TESOURO REAL
# ==============================================================================


@app.route("/api/fichas/status", methods=["GET"])
@app.route("/api/loja/saldo", methods=["GET"])
def api_fichas_status(request: Request):
    return json_response(token_mgr.obter_status_pote())

@app.route("/api/status", methods=["GET"])
def api_status_geral(request: Request):
    return json_response({
        "ok": True,
        "pet": pet_mgr.obter_status(),
        "fichas": token_mgr.obter_status_pote(),
        "ia": brain.provider
    })


@app.route("/api/fichas/loja", methods=["GET"])
def api_fichas_loja(request: Request):
    return json_response(token_mgr.listar_recompensas_loja())


@app.route("/api/fichas/resgatar", methods=["POST"])
def api_fichas_resgatar(request: Request):
    data = request.json or {}
    item_id = data.get("item_id", "")
    res = token_mgr.resgatar_recompensa(item_id)
    if isinstance(res, dict) and res.get("sucesso"):
        item = res.get("item") or {}
        titulo_item = item.get("titulo") or res.get("titulo") or "Recompensa da Loja"
        custo = item.get("custo_fichas") or res.get("custo") or ""
        try:
            eventos_mgr.registrar(
                "COMPRA_LOJA",
                f"🎁 Novo pedido na Loja: {titulo_item}",
                f"{brain.name} trocou {custo} moedas por {titulo_item} na Loja!",
                aba_destino="tesouros",
                dados={"item_id": item_id, "titulo": titulo_item, "custo": custo},
            )
        except Exception:
            falha_ignorada()
    return json_response(res)


@app.route("/api/fichas/historico", methods=["GET"])
def api_fichas_historico(request: Request):
    limite = int(request.args.get("limite", 10))
    pagina = int(request.args.get("pagina", 0))
    return json_response(token_mgr.listar_historico_paginado(limite=limite, pagina=pagina))


@app.route("/api/familia/resgates", methods=["GET"])
def api_familia_resgates(request: Request):
    status = request.args.get("status")
    return json_response(token_mgr.listar_resgates_familia(status=status))


@app.route("/api/familia/resgates/entregar", methods=["POST"])
def api_familia_resgates_entregar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "mensagem": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    resgate_id = data.get("id") or data.get("resgate_id")
    try:
        resgate_id = int(resgate_id)
    except (TypeError, ValueError):
        return json_response({"sucesso": False, "mensagem": "ID de resgate inválido."}, status_code=400)
    return json_response(token_mgr.marcar_resgate_entregue(resgate_id))


# ---------- Loja do Filho: produtos cadastrados pelos pais ----------
@app.route("/api/admin/loja/produtos", methods=["GET"])
def api_admin_loja_produtos(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "mensagem": "Acesso só para os pais."}, status_code=401)
    return json_response({"sucesso": True, "produtos": token_mgr.listar_produtos_admin()})


@app.route("/api/admin/loja/produto", methods=["POST"])
def api_admin_loja_produto_salvar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "mensagem": "Acesso só para os pais."}, status_code=401)
    r = token_mgr.salvar_produto(request.json or {})
    return json_response(r, status_code=200 if r.get("sucesso") else 400)


@app.route("/api/admin/loja/produto/disponivel", methods=["POST"])
def api_admin_loja_produto_disponivel(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "mensagem": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    return json_response(token_mgr.definir_disponivel(str(data.get("id") or ""), bool(data.get("disponivel"))))


@app.route("/api/admin/loja/produto/remover", methods=["POST"])
def api_admin_loja_produto_remover(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "mensagem": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    return json_response(token_mgr.remover_produto(str(data.get("id") or "")))


@app.route("/api/fichas/bonificar", methods=["POST"])
def api_fichas_bonificar(request: Request):
    data = request.json or {}
    try:
        qtd = int(data.get("quantidade", 1))
    except (TypeError, ValueError):
        return json_response({"sucesso": False, "mensagem": "Quantidade inválida."}, status_code=400)
    motivo = str(data.get("motivo", "Incentivo dos Pais")).strip()[:120] or "Incentivo dos Pais"
    if esta_autenticado_admin(request):
        qtd = max(-1000, min(1000, qtd))
    else:
        # jogos e atividades da criança dão no máximo 10 moedas por vez; tirar moedas é só com os pais
        if qtd <= 0:
            return json_response({"sucesso": False, "mensagem": "Só os pais podem tirar moedas."}, status_code=401)
        qtd = min(10, qtd)

    # Rebalanceamento pedagógico: mini-jogos e atividades dão 1 a 2 moedas
    jogos_motivos = ("quiz", "desafio", "paleontologia", "detetive", "caldeirao", "experimento", "xadrez", "formas", "dino", "relogio", "animais", "solar")
    is_jogo = any(j in motivo.lower() for j in jogos_motivos)
    if is_jogo:
        qtd = min(2, max(1, qtd // 3 or 1))

    if qtd > 0:
        categoria = "JOGO" if is_jogo else "PAIS"
        sucesso = token_mgr.creditar_fichas(qtd, motivo, categoria)
        msg = f"Creditadas {qtd} moedas com sucesso!"
    else:
        sucesso = token_mgr.debitar_fichas(abs(qtd), motivo)
        msg = f"Ajustadas {abs(qtd)} moedas com sucesso!"
    return json_response({"sucesso": sucesso, "mensagem": msg, "saldo": token_mgr.obter_saldo()})


# ==============================================================================
# ROTAS DE ROTINAS & PROTOCOLO ANTI-CONFLITO
# ==============================================================================


@app.route("/api/rotinas/listar", methods=["GET"])
def api_rotinas_listar(request: Request):
    return json_response(routines_mgr.listar_rotinas())


@app.route("/api/rotinas/concluir", methods=["POST"])
def api_rotinas_concluir(request: Request):
    data = request.json or {}
    rotina_id = data.get("rotina_id", "")
    return json_response(routines_mgr.concluir_rotina(rotina_id))


@app.route("/api/rotinas/desafio", methods=["GET"])
def api_rotinas_desafio(request: Request):
    motivo = request.args.get("motivo", "guardar_brinquedos")
    return json_response(routines_mgr.gerar_desafio_anti_conflito(motivo))


# ==============================================================================
# ROTAS DE COGNIÇÃO & FUNÇÕES EXECUTIVAS (SEMÁFORO / LEITNER)
# ==============================================================================


@app.route("/api/cognicao/semaforo", methods=["GET"])
def api_cognicao_semaforo(request: Request):
    return json_response(cognition_mgr.obter_desafio_semaforo())


@app.route("/api/cognicao/semaforo/resultado", methods=["POST"])
def api_cognicao_semaforo_resultado(request: Request):
    data = request.json or {}
    acertou = bool(data.get("acertou", False))
    return json_response(cognition_mgr.registrar_resultado_semaforo(acertou))


@app.route("/api/cognicao/leitner/sortear", methods=["GET"])
@app.route("/api/cognicao/leitner/pergunta", methods=["GET"])
def api_cognicao_leitner_sortear(request: Request):
    card = cognition_mgr.sortear_card_leitner()
    return json_response(card or {})


@app.route("/api/cognicao/leitner/responder", methods=["POST"])
def api_cognicao_leitner_responder(request: Request):
    data = request.json or {}
    card_id = int(data.get("card_id", 0))
    resp = data.get("resposta", "")
    return json_response(cognition_mgr.responder_card_leitner(card_id, resp))


# ==============================================================================
# ROTAS DE EDUCAÇÃO ALIMENTAR
# ==============================================================================


@app.route("/api/alimentos/listar", methods=["GET"])
def api_alimentos_listar(request: Request):
    return json_response(food_mgr.listar_alimentos())


@app.route("/api/alimentos/avaliar_prato", methods=["POST"])
def api_alimentos_avaliar(request: Request):
    data = request.json or {}
    alimentos = data.get("alimentos", [])
    return json_response(food_mgr.avaliar_prato(alimentos))


# ==============================================================================
# ROTAS DE HIGIENE PESSOAL & AUTOCUIDADO INFANTIL
# ==============================================================================


@app.route("/api/higiene/missoes", methods=["GET"])
def api_higiene_missoes(request: Request):
    return json_response(hygiene_mgr.obter_missoes())


@app.route("/api/higiene/concluir", methods=["POST"])
def api_higiene_concluir(request: Request):
    data = request.json or {}
    missao_id = data.get("missao_id", "")
    return json_response(hygiene_mgr.concluir_missao(missao_id))


# ==============================================================================
# ROTAS DE DATAS COMEMORATIVAS & CLIMA
# ==============================================================================


@app.route("/api/calendario/hoje", methods=["GET"])
def api_calendario_hoje(request: Request):
    evento = calendar_mgr.obter_evento_hoje()
    return json_response(evento or {})


@app.route("/api/calendario/listar", methods=["GET"])
def api_calendario_listar(request: Request):
    return json_response(calendar_mgr.listar_todas_datas())


@app.route("/api/calendario/concluir", methods=["POST"])
def api_calendario_concluir(request: Request):
    data = request.json or {}
    evento_id = int(data.get("evento_id", 0))
    return json_response(calendar_mgr.concluir_missao_calendario(evento_id))


@app.route("/api/clima/atual", methods=["GET"])
def api_clima_atual(request: Request):
    forcar = False
    if hasattr(request, "args") and request.args:
        f_val = request.args.get("forcar", "")
        if f_val in ("1", "true", "True", True) or "forcar" in request.args:
            forcar = True
    return json_response(weather_mgr.obter_clima_atual(forcar=forcar))


@app.route("/api/clima/amanha", methods=["GET"])
def api_clima_amanha(request: Request):
    return json_response(weather_mgr.obter_previsao_amanha())


@app.route("/api/clima/estacoes", methods=["GET"])
def api_clima_estacoes(request: Request):
    return json_response(weather_mgr.obter_dados_estacoes())


@app.route("/api/clima/geografia", methods=["GET"])
def api_clima_geografia(request: Request):
    return json_response(weather_mgr.obter_geografia_infantil())


# ==============================================================================
# ROTAS DE APIS PÚBLICAS & CONHECIMENTO GLOBAL (OFFLINE-FIRST)
# ==============================================================================
import integracoes_externas as public_apis

@app.route("/api/public/iss", methods=["GET"])
def api_public_iss(request: Request):
    return json_response(public_apis.obter_posicao_iss())


@app.route("/api/public/paises", methods=["GET"])
def api_public_paises(request: Request):
    return json_response(public_apis.obter_catalogo_paises())


@app.route("/api/public/numero/<num>", methods=["GET"])
def api_public_numero(request: Request, num: str):
    try:
        val = int(num)
    except Exception:
        val = 0
    return json_response(public_apis.obter_fato_numero(val))


@app.route("/api/public/dicionario/<palavra>", methods=["GET"])
def api_public_dicionario(request: Request, palavra: str):
    return json_response(public_apis.consultar_dicionario(palavra))


@app.route("/api/public/lua", methods=["GET"])
def api_public_lua(request: Request):
    return json_response(public_apis.obter_fase_lua())



# ==============================================================================
# ROTAS DE MENSAGENS REMOTAS DA FAMÍLIA (PRESENÇA PATERNA)
# ==============================================================================


@app.route("/api/mensagens/novas", methods=["GET"])
def api_mensagens_novas(request: Request):
    # recados dos parentes só aparecem com a "Família de longe" ligada pelos pais
    msg = messages_mgr.verificar_novas_para_crianca(incluir_parentes=familia.recados_ligados())
    return json_response(msg or {})


@app.route("/api/mensagens/marcar_aberta", methods=["POST"])
def api_mensagens_marcar_aberta(request: Request):
    data = request.json or {}
    msg_id = int(data.get("id", 0))
    res = messages_mgr.marcar_como_aberta(msg_id)
    res["moedas"] = 0
    if res.get("primeira_vez"):
        # Abrir um recado novo vale 1 moeda (até 5 por dia: economia_fichas). O valor mostrado é o que entrou mesmo.
        antes = token_mgr.obter_saldo()
        token_mgr.creditar_fichas(1, "Recado da família aberto", "RECADO")
        res["moedas"] = max(0, token_mgr.obter_saldo() - antes)
        REMOTE_STATE["ultimo_recado_visto"] = {
            "msg_id": msg_id,
            "horario": datetime.now().strftime("%H:%M:%S"),
            "timestamp": time.time(),
            "status": f"Assistido por {brain.name}",
            "recompensa": res["moedas"],
        }
    return json_response(res)


@app.route("/api/mensagens/enviar", methods=["POST"])
@app.route("/api/admin/mensagem/enviar", methods=["POST"])
def api_admin_mensagem_enviar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    remetente = data.get("remetente") or data.get("autor", "Papai")
    tipo = data.get("tipo", "texto")
    texto = data.get("texto") or data.get("conteudo_texto", "")
    midia = data.get("caminho_midia", "")
    midia_base64 = data.get("midia_base64", "")
    if midia_base64 and len(midia_base64) > 25 * 1024 * 1024:
        return json_response(
            {"sucesso": False, "erro": "Arquivo muito grande. O limite de segurança do netbook é de 20MB."},
            status_code=413
        )
    res = messages_mgr.enviar_mensagem(
        remetente=remetente,
        tipo=tipo,
        texto=texto,
        caminho_midia=midia,
        midia_base64=midia_base64,
    )
    return json_response(res)


@app.route("/api/mensagens/historico", methods=["GET"])
@app.route("/api/admin/mensagens/status", methods=["GET"])
def api_admin_mensagens_status(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    msgs = messages_mgr.listar_status_pais()
    formatadas = []
    for m in msgs:
        d = dict(m)
        d["autor"] = d.get("remetente", "Papai")
        d["texto"] = d.get("conteudo_texto", "")
        formatadas.append(d)
    return json_response(formatadas)


# ==============================================================================
# FAMÍLIA DE LONGE: recados e chamadas dos parentes (familia_recados.py)
# Só o parente liga; o celular da criança só toca e atende.
# ==============================================================================


def _registrar_evento_familia(tipo: str, titulo: str, mensagem: str) -> None:
    eventos_mgr.registrar(tipo, titulo, mensagem, aba_destino="status")


def _tocar_chamada_no_aparelho(chamada: Dict[str, Any]) -> None:
    """No celular (Android) a chamada toca e abre a tela mesmo com o Nobi fechado ou a tela apagada."""
    try:
        from java import jclass  # type: ignore  # Chaquopy: só existe dentro do app Android
    except ImportError:
        return
    try:
        jclass("br.com.jarviskids.os.LumiServidorService").chamadaChegando(
            str(chamada.get("nome", "")), str(chamada.get("tipo", "voz")))
    except Exception:
        falha_ignorada()


familia.ao_registrar_evento = _registrar_evento_familia
familia.ao_tocar = _tocar_chamada_no_aparelho


def _parente_da_requisicao(request: Request) -> Optional[Dict[str, Any]]:
    token = ""
    try:
        token = request.cookies.get(COOKIE_PARENTE, "") or ""
    except Exception:
        token = ""
    if not token:
        for parte in (request.headers.get("Cookie") or "").split(";"):
            chave, _, val = parte.strip().partition("=")
            if chave == COOKIE_PARENTE:
                token = val.strip()
    return familia.parente_pelo_token(token) if token else None


def _parente_ou_erro(request: Request):
    parente = _parente_da_requisicao(request)
    if not parente:
        return None, json_response({"ok": False, "sair": True,
                                    "erro": "Entre de novo com a chave da família (ou os pais tiraram este acesso)."}, status_code=401)
    if request.method != "GET" and request.headers.get("X-Nobi-Familia") != "1":
        return None, json_response({"ok": False, "erro": "Pedido recusado."}, status_code=403)
    if not familia.recados_ligados():
        return None, json_response({"ok": False, "desligado": True,
                                    "erro": "Os pais desligaram os recados da família por enquanto."}, status_code=403)
    return parente, None


def _veio_por_https(request: Request) -> bool:
    proto = (request.headers.get("X-Forwarded-Proto") or "").lower()
    return proto == "https" or '"https"' in (request.headers.get("CF-Visitor") or "")


def _link_da_familia() -> str:
    try:
        base = tunnel_mgr.url_publica()
    except Exception:
        base = ""
    return (base.rstrip("/") + "/familia") if base else ""


@app.route("/familia")
@app.route("/familia/")
def pagina_familia(request: Request):
    conteudo = obter_template_cache("familia.html")
    return Response(body=conteudo, status_code=200, headers={
        "Content-Type": "text/html; charset=utf-8",
        "Permissions-Policy": "microphone=(self), camera=(self)",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
    })


@app.route("/api/familia/p/eu", methods=["GET"])
def api_familia_eu(request: Request):
    parentescos = [{"id": k, "rotulo": r, "emoji": e} for k, r, e in PARENTESCOS]
    liberado = familia.recados_ligados()
    parente = _parente_da_requisicao(request)
    if not parente or not liberado:
        # o nome da criança só aparece para quem já entrou e com os recados ligados
        return json_response({"ok": True, "logado": bool(parente), "liberado": liberado, "parentescos": parentescos})
    familia.tocar_acesso(parente["id"])
    return json_response({"ok": True, "logado": True, "liberado": True, "perfil": parente, "crianca": brain.name,
                          "chamadas_ligadas": familia.chamadas_ligadas(), "parentescos": parentescos})


@app.route("/api/familia/p/entrar", methods=["POST"])
def api_familia_entrar(request: Request):
    if request.headers.get("X-Nobi-Familia") != "1":
        return json_response({"ok": False, "erro": "Pedido recusado."}, status_code=403)
    data = request.json or {}
    res = familia.entrar(str(data.get("chave", "")), str(data.get("nome", "")), str(data.get("parentesco", "")),
                         ip=_obter_ip_cliente(request))
    if not res.get("ok"):
        return json_response(res, status_code=400)
    resp = json_response({"ok": True, "perfil": res["perfil"], "crianca": brain.name})
    # Lax: abre normal pelo link do WhatsApp, mas outro site não consegue mandar nada em nome do parente
    resp.headers["Set-Cookie"] = [f"{COOKIE_PARENTE}={res['token']}; Path=/; Max-Age={400 * 24 * 3600}; HttpOnly; SameSite=Lax"
                                  + ("; Secure" if _veio_por_https(request) else "")]
    return resp


@app.route("/api/familia/p/sair", methods=["POST"])
def api_familia_sair(request: Request):
    resp = json_response({"ok": True})
    resp.headers["Set-Cookie"] = [f"{COOKIE_PARENTE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"]
    return resp


@app.route("/api/familia/p/conversa", methods=["GET"])
def api_familia_conversa(request: Request):
    parente, erro = _parente_ou_erro(request)
    if erro:
        return erro
    msgs = familia.conversa(parente["id"])
    familia.marcar_respostas_ouvidas(parente["id"])
    return json_response({"ok": True, "recados": msgs, "crianca": brain.name})


@app.route("/api/familia/p/recado", methods=["POST"])
def api_familia_recado(request: Request):
    parente, erro = _parente_ou_erro(request)
    if erro:
        return erro
    tipo = str(request.args.get("tipo", "texto"))
    if tipo == "texto":
        data = request.json or {}
        res = familia.enviar_recado(parente, "texto", texto=str(data.get("texto", "")))
    else:
        res = familia.enviar_recado(parente, tipo, texto=str(request.args.get("texto", "")), dados=request.body or b"")
    return json_response(res, status_code=200 if res.get("ok") else 400)


@app.route("/api/familia/p/ligar", methods=["POST"])
def api_familia_ligar(request: Request):
    parente, erro = _parente_ou_erro(request)
    if erro:
        return erro
    data = request.json or {}
    res = familia.ligar(parente, str(data.get("tipo", "")), str(data.get("oferta", "")))
    return json_response(res, status_code=200 if res.get("ok") else 409)


@app.route("/api/familia/p/ice", methods=["GET"])
def api_familia_ice_parente(request: Request):
    """Endereços para a chamada do parente (com o relé, uma senha curta só dele)."""
    parente, erro = _parente_ou_erro(request)
    if erro:
        return erro
    if not familia.chamadas_ligadas():
        return json_response({"ok": False, "erro": "Os pais desligaram as chamadas por agora."}, status_code=403)
    return json_response({"ok": True, **familia.ice_servers(f"p{parente['id']}")})


@app.route("/api/familia/p/chamada/<chamada_id>", methods=["GET"])
def api_familia_chamada_estado(request: Request, chamada_id):
    parente, erro = _parente_ou_erro(request)
    if erro:
        return erro
    return json_response(familia.estado_para_parente(parente["id"], str(chamada_id)))


@app.route("/api/familia/p/chamada/<chamada_id>/desligar", methods=["POST"])
def api_familia_chamada_desligar(request: Request, chamada_id):
    parente, erro = _parente_ou_erro(request)
    if erro:
        return erro
    return json_response(familia.desligar(str(chamada_id), "parente", parente_id=parente["id"]))


@app.route("/familia/midia/<nome>")
def familia_midia(request: Request, nome):
    """Fotos, áudios e vídeos da família: a criança (em casa), os pais com PIN ou o parente da conversa."""
    caminho = familia.caminho_arquivo(str(nome))
    if not caminho:
        return Response(body="", status_code=404)
    permitido = not _veio_de_fora_de_casa(request) or esta_autenticado_admin(request)
    if not permitido and familia.recados_ligados():
        parente = _parente_da_requisicao(request)
        permitido = bool(parente and familia.parente_pode_ver(parente["id"], str(nome)))
    if not permitido:
        return Response(body="", status_code=404)
    tipos = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif",
             "webm": "video/webm", "ogg": "audio/ogg", "wav": "audio/wav", "mp3": "audio/mpeg",
             "m4a": "audio/mp4", "mp4": "video/mp4", "mov": "video/mp4"}
    ext = caminho.rsplit(".", 1)[-1].lower()
    resp = Response.send_file(caminho, content_type=tipos.get(ext, "application/octet-stream"))
    resp.headers["Cache-Control"] = "private, max-age=86400"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


# --- tela da criança (no aparelho dela) ---

@app.route("/api/familia/crianca", methods=["GET"])
def api_familia_crianca(request: Request):
    return json_response({"ok": True, **familia.recados_para_crianca()})


@app.route("/api/familia/crianca/responder", methods=["POST"])
def api_familia_crianca_responder(request: Request):
    try:
        parente_id = int(request.args.get("parente_id", "0"))
    except ValueError:
        parente_id = 0
    res = familia.resposta_da_crianca(parente_id, request.body or b"", remetente=brain.name)
    return json_response(res, status_code=200 if res.get("ok") else 400)


@app.route("/api/familia/chamada", methods=["GET"])
def api_familia_chamada_crianca(request: Request):
    return json_response(familia.estado_para_crianca())


@app.route("/api/familia/chamada/atender", methods=["POST"])
def api_familia_chamada_atender(request: Request):
    data = request.json or {}
    res = familia.atender(str(data.get("id", "")), str(data.get("resposta", "")),
                          sem_camera=bool(data.get("sem_camera")), sem_microfone=bool(data.get("sem_microfone")))
    return json_response(res, status_code=200 if res.get("ok") else 409)


@app.route("/api/familia/ice", methods=["GET"])
def api_familia_ice_crianca(request: Request):
    if not familia.chamadas_ligadas():
        return json_response({"ok": False, "erro": "Chamadas desligadas."}, status_code=403)
    return json_response({"ok": True, **familia.ice_servers("crianca")})


@app.route("/api/familia/aparelho", methods=["POST"])
def api_familia_aparelho(request: Request):
    """A tela da criança (ou o Painel no mesmo aparelho) conta o que já está liberado: câmera e microfone."""
    if not _requisicao_local_confiavel(request):
        return json_response({"ok": False, "erro": "Só o próprio aparelho da criança informa isso."}, status_code=403)
    data = request.json or {}
    familia.informar_aparelho(bool(data.get("camera")), bool(data.get("microfone")))
    return json_response({"ok": True})


@app.route("/api/familia/chamada/desligar", methods=["POST"])
def api_familia_chamada_desligar_crianca(request: Request):
    data = request.json or {}
    return json_response(familia.desligar(str(data.get("id", "")), "crianca"))


# --- Painel dos Pais ---

def _familia_para_pais(request: Request):
    """Resumo do cartão "Família de longe". neste_aparelho: o Painel está aberto no próprio aparelho da criança
    (só ali dá para liberar a câmera e o microfone dela)."""
    return json_response({**familia.resumo_pais(), "link": _link_da_familia(),
                          "neste_aparelho": _requisicao_local_confiavel(request)})


@app.route("/api/admin/familia", methods=["GET"])
def api_admin_familia(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return _familia_para_pais(request)


@app.route("/api/admin/familia/recados", methods=["POST"])
def api_admin_familia_recados(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    ligados = bool((request.json or {}).get("ligados"))
    familia.definir_recados(ligados)
    if ligados and not familia.chave_atual():
        familia.gerar_chave()  # ligou: já deixa uma chave pronta para o convite
    return _familia_para_pais(request)


@app.route("/api/admin/familia/rele", methods=["POST"])
def api_admin_familia_rele(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    acao = data.get("acao")
    if acao == "salvar":
        res = familia.configurar_rele(str(data.get("texto", "")))
    elif acao == "testar":
        res = familia.testar_rele()
    elif acao == "remover":
        res = familia.remover_rele()
    else:
        return json_response({"ok": False, "erro": "Ação inválida."}, status_code=400)
    if not res.get("ok"):
        return json_response(res, status_code=400)
    return _familia_para_pais(request)


@app.route("/api/admin/familia/chave", methods=["POST"])
def api_admin_familia_chave(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    acao = (request.json or {}).get("acao", "nova")
    if acao == "desligar":
        familia.desligar_chave()
    else:
        familia.gerar_chave()
    return _familia_para_pais(request)


@app.route("/api/admin/familia/parente", methods=["POST"])
def api_admin_familia_parente(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        pid = int(data.get("id", 0))
    except (TypeError, ValueError):
        return json_response({"ok": False, "erro": "Parente inválido."}, status_code=400)
    acao = data.get("acao")
    if acao == "bloquear":
        familia.bloquear(pid, True)
    elif acao == "desbloquear":
        familia.bloquear(pid, False)
    elif acao == "apagar":
        familia.apagar_parente(pid)
    else:
        return json_response({"ok": False, "erro": "Ação inválida."}, status_code=400)
    return _familia_para_pais(request)


@app.route("/api/admin/familia/chamadas", methods=["POST"])
def api_admin_familia_chamadas(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    res = familia.definir_chamadas(bool((request.json or {}).get("ligadas")))
    if not res.get("ok"):
        return json_response(res, status_code=400)
    return _familia_para_pais(request)


@app.route("/api/admin/familia/recado/apagar", methods=["POST"])
def api_admin_familia_recado_apagar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    try:
        ok = familia.apagar_recado(int((request.json or {}).get("id", 0)))
    except (TypeError, ValueError):
        ok = False
    return json_response({"ok": ok})


@app.route("/api/admin/sos", methods=["POST"])
def api_admin_sos(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    acao = data.get("acao", "ajuda_brinquedos")
    REMOTE_STATE["sos_action"] = acao
    return json_response({"sucesso": True, "acao_ativada": acao})


@app.route("/api/admin/trava/status", methods=["GET"])
def api_admin_trava_status(request: Request):
    """O app dos pais (longe do celular da criança) mostra como está a trava nele."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response({"ok": True, "status": _trava_no_aparelho()})


@app.route("/api/admin/trava/definir", methods=["POST"])
def api_admin_trava_definir(request: Request):
    """Liga ou desliga, pelo app dos pais, a trava de Configurações e lojas no celular da criança."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    ligar = (request.json or {}).get("ativo")
    if not isinstance(ligar, bool):
        return json_response({"ok": False, "erro": "Diga se é para ligar ou desligar."}, status_code=400)
    status = _trava_no_aparelho(ligar)
    if status is None or bool(status.get("ativa")) != ligar:  # nada falso: só confirma o que o celular confirmou
        erro = "Não consegui falar com o celular da criança. Abra o Nobi nele e tente de novo."
        return json_response({"ok": False, "erro": erro}, status_code=503)
    return json_response({"ok": True, "status": status})


@app.route("/api/admin/sistema/atualizar", methods=["POST"])
def api_admin_sistema_atualizar(request: Request):
    """Dispara a atualização desacoplada do GitHub via script sem travar o HTTP."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    script_sh = os.path.join(BASE_DIR, "atualizar_sistema.sh")
    if os.path.exists(script_sh):
        try:
            subprocess.Popen(["bash", script_sh], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception:
            falha_ignorada()
    return json_response(
        {
            "status": "sucesso",
            "mensagem": "Atualização remota iniciada! Puxando código do GitHub e reiniciando Nobi em 5 segundos...",
        }
    )


@app.route("/api/bateria/status", methods=["GET"])
def api_bateria_status(request: Request):
    return json_response(obter_nivel_bateria())


# ==============================================================================
# DIAGNÓSTICO DO SISTEMA & LOGS DO PAINEL ADM
# ==============================================================================


def executar_diagnostico_completo() -> Dict[str, Any]:
    diag = {
        "sqlite": {"status": "OK", "versao": "", "journal_mode": "", "tabelas": 0},
        "memoria": {"ram_mb": 0.0, "status": "Excelente (< 30 MB)"},
        "ia": {"provedor": brain.config.get("active_provider", "offline"), "status": "Disponível"},
        "bateria": obter_nivel_bateria(),
        "clima": weather_mgr.obter_clima_atual(),
        "logs_resumo": {"total_erros_recentes": 0, "total_logs": 0},
        "idiomas": obter_resumo_progresso_idiomas(),
        "criptografia": status_criptografia_aes256(),
    }
    # Checa SQLite
    try:
        row_v = db.consultar_um("SELECT sqlite_version() as v;")
        diag["sqlite"]["versao"] = row_v["v"] if row_v else "3.x"
        row_wal = db.consultar_um("PRAGMA journal_mode;")
        diag["sqlite"]["journal_mode"] = str(list(row_wal.values())[0]).upper() if row_wal else "WAL"
        row_tabs = db.consultar_um("SELECT count(*) as qtd FROM sqlite_master WHERE type='table';")
        diag["sqlite"]["tabelas"] = row_tabs["qtd"] if row_tabs else 0
    except Exception as e:
        diag["sqlite"]["status"] = "ERRO_INTERNO"
        registrar_log("ERRO", "diagnostico", f"Erro no teste SQLite: {e}")

    # Checa Memória RAM
    try:
        import tracemalloc
        if not tracemalloc.is_tracing():
            tracemalloc.start()
        cur, peak = tracemalloc.get_traced_memory()
        ram_mb = round(cur / (1024 * 1024), 2)
        diag["memoria"]["ram_mb"] = ram_mb
        if ram_mb > 35:
            diag["memoria"]["status"] = "Atenção (Acima de 35 MB)"
    except Exception:
        diag["memoria"]["ram_mb"] = 10.2

    # Checa logs recentes
    try:
        logs_recentes = obter_logs(limite=50)
        diag["logs_resumo"]["total_logs"] = len(logs_recentes)
        erros = [l for l in logs_recentes if l.get("nivel") == "ERRO"]
        diag["logs_resumo"]["total_erros_recentes"] = len(erros)
    except Exception as e:
        registrar_log("ERRO", "diagnostico", f"Erro ao resumir logs: {e}")

    return diag


@app.route("/api/logs", methods=["GET"])
@app.route("/api/admin/logs", methods=["GET"])
def api_admin_logs(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"logs": [], "total": 0, "erro": "Acesso não autorizado."}, status_code=401)
    try:
        limite = int(request.args.get("limite", 100))
        nivel = request.args.get("nivel", None)
        busca = request.args.get("busca", None)
        logs = obter_logs(limite=limite, nivel=nivel, busca=busca)
        return json_response({"logs": logs, "total": len(logs)})
    except Exception as e:
        registrar_log("ERRO", "admin_logs", f"Falha ao carregar logs: {e}")
        return json_response({"logs": [], "total": 0, "erro": "Erro interno ao consultar logs."}, status_code=500)


@app.route("/api/admin/logs/limpar", methods=["POST"])
def api_admin_logs_limpar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
    ok = limpar_logs()
    return json_response({"sucesso": ok, "mensagem": "Logs do sistema limpos com sucesso!" if ok else "Falha ao limpar logs."})


@app.route("/api/admin/mensagens/limpar", methods=["POST"])
def api_admin_mensagens_limpar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
    ok = limpar_mensagens_familia()
    return json_response({"sucesso": ok, "mensagem": "Histórico de recados da família limpo com sucesso!" if ok else "Falha ao limpar recados."})


@app.route("/api/admin/historico/limpar_tudo", methods=["POST"])
def api_admin_historico_limpar_tudo(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    resetar_moedas = bool(data.get("resetar_saldo", False))
    ok = limpar_historico_completo(resetar_saldo_moedas=resetar_moedas)
    return json_response({"sucesso": ok, "mensagem": "Todos os históricos, logs e recados foram limpos com sucesso!" if ok else "Falha ao limpar histórico."})


@app.route("/api/admin/diagnostico", methods=["GET"])
def api_admin_diagnostico(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(executar_diagnostico_completo())


# ==============================================================================
# ROTAS DO SISTEMA DE ESTUDO DE IDIOMAS (INGLÊS E ESPANHOL)
# ==============================================================================


@app.route("/api/idiomas/categorias", methods=["GET"])
def api_idiomas_categorias(request: Request):
    return json_response(estudo_idiomas.listar_categorias())


@app.route("/api/idiomas/palavras", methods=["GET"])
def api_idiomas_palavras(request: Request):
    idioma = request.args.get("idioma", "en")
    categoria = request.args.get("categoria", None)
    return json_response(estudo_idiomas.listar_palavras(idioma, categoria))


@app.route("/api/idiomas/quiz", methods=["GET"])
def api_idiomas_quiz(request: Request):
    idioma = request.args.get("idioma", "en")
    categoria = request.args.get("categoria", None)
    return json_response(estudo_idiomas.gerar_quiz(idioma, categoria))


@app.route("/api/idiomas/responder", methods=["POST"])
def api_idiomas_responder(request: Request):
    try:
        data = request.json or {}
        palavra_id = data.get("palavra_id", "")
        opcao_escolhida = data.get("opcao_escolhida", "")
        idioma = data.get("idioma", "en")
        resultado = estudo_idiomas.validar_resposta(palavra_id, opcao_escolhida, idioma)
        return json_response(resultado)
    except Exception as e:
        registrar_log("ERRO", "idiomas", f"Erro ao validar resposta de idiomas: {e}")
        return json_response({"acertou": False, "mensagem": "Erro interno", "fichas_ganhas": 0})


@app.route("/api/idiomas/progresso", methods=["GET"])
def api_idiomas_progresso(request: Request):
    return json_response(obter_resumo_progresso_idiomas())


# ==============================================================================
# ROTAS DO CÉREBRO Nobi & ÁUDIO EXTERNO
# ==============================================================================


@app.route("/api/wake/check", methods=["GET"])
def api_wake_check(request: Request):
    since = 0.0
    try:
        since = float(request.args.get("since", 0.0))
    except Exception:
        falha_ignorada()
    return json_response(escuta_jarvis.obter_ultimo_wake(since))


@app.route("/api/wake/trigger", methods=["POST"])
def api_wake_trigger(request: Request):
    try:
        data = request.json or {}
    except Exception:
        data = {}
    origem = data.get("origem", "frontend")
    evt = escuta_jarvis.disparar_wake(origem)
    return json_response({"ok": True, "event": evt})


_ULTIMO_AVISO_PEDIDO_DESENHO = {"ts": 0.0}


def _responder_pedido_desenho(texto: str) -> Dict[str, Any]:
    """Libera e abre o desenho, ou explica o que fazer (e avisa os pais, no máximo a cada 10 min)."""
    perm = media_mgr.check_permission()
    produto = None
    missao = ""
    pais_avisados = False
    if not perm.get("allowed"):
        try:
            tempos = [p for p in token_mgr.listar_recompensas_loja()
                      if int(p.get("tempo_minutos") or 0) > 0 and p.get("tempo_alvo") == "desenhos"]
            produto = min(tempos, key=lambda p: int(p.get("custo_fichas") or 0)) if tempos else None
        except Exception:
            produto = None
        try:
            pendentes = [m for m in listar_missoes_rotina() if m.get("status_aprovacao") == "PENDENTE"]
            missao = str(pendentes[0].get("titulo", "")) if pendentes else ""
        except Exception:
            missao = ""
        agora = time.time()
        if agora - _ULTIMO_AVISO_PEDIDO_DESENHO["ts"] > 600:
            servico = pedidos_desenho.detectar_servico(texto)
            onde = {"netflix": " na Netflix", "youtube": " no YouTube Kids"}.get(servico, "")
            try:
                eventos_mgr.registrar(
                    tipo="PEDIDO_DESENHO",
                    titulo="📺 Pedido para assistir",
                    mensagem=f"{brain.name} pediu para assistir desenho{onde}. Para liberar agora, toque em +15 min de desenho nas Ações rápidas.",
                    aba_destino="status",
                    dados={"servico": servico, "motivo": perm.get("reason", "")},
                )
                _ULTIMO_AVISO_PEDIDO_DESENHO["ts"] = agora
                pais_avisados = True
            except Exception:
                pais_avisados = False
    return pedidos_desenho.montar_resposta(
        brain.name, texto, perm,
        moedas=token_mgr.obter_saldo(),
        produto_tempo=produto,
        missao_pendente=missao,
        pais_avisados=pais_avisados,
    )


@app.route("/api/comando/interpretar", methods=["POST"])
def api_comando_interpretar(request: Request):
    try:
        data = request.json or {}
    except Exception:
        data = {}
    if not data and getattr(request, "body", None):
        try:
            data = json.loads(request.body.decode("utf-8"))
        except Exception:
            falha_ignorada()

    texto = (data.get("texto") or data.get("command") or data.get("question") or data.get("message") or "").strip()
    if not texto:
        return json_response({
            "ok": True,
            "intencao": "conversa",
            "resposta_voz": f"Sim, {brain.name}! Estou aqui pronto para te ouvir! O que você quer fazer agora?",
            "acao_frontend": "nenhuma",
            "dados": {},
        })

    # "Nobi, quero assistir / abre a Netflix / quero ver no YouTube"
    if pedidos_desenho.eh_pedido_desenho(texto):
        try:
            return json_response(_responder_pedido_desenho(texto))
        except Exception as exc:
            registrar_log("ERRO", "pedido_desenho", f"Erro ao responder pedido de desenho: {exc}", f"Texto: {texto[:100]}")

    try:
        res = brain.interpret_command(comando_em_portugues(texto, brain.config.get("idioma", "pt")))
        return json_response(_resposta_no_idioma(res))
    except Exception as exc:
        registrar_log("ERRO", "comando_interpretar", f"Erro ao interpretar comando: {exc}", f"Texto: {texto[:100]}")
        return json_response({
            "ok": False,
            "intencao": "conversa",
            "resposta_voz": "Bip! Tive um pequeno soluço no circuito, mas já estou ouvindo você de novo!",
            "acao_frontend": "nenhuma",
            "dados": {},
        })


def _resposta_no_idioma(res: dict) -> dict:
    """Respostas fixas do Nobi (escritas em português) saem no idioma escolhido. A IA já responde no idioma."""
    idioma = normalizar_idioma(brain.config.get("idioma", "pt"))
    if not isinstance(res, dict):
        return res
    res["idioma_resposta"] = idioma
    if idioma == "pt" or not res.get("resposta_voz"):
        return res
    engine = str((res.get("dados") or {}).get("engine") or "") if isinstance(res.get("dados"), dict) else ""
    if res.get("intencao") == "conversa_ia" and engine and engine != "offline":
        return res
    try:
        res["resposta_voz"] = personalizar_json(tradutor.traduzir_um(str(res["resposta_voz"]), idioma), brain.name)
    except Exception:
        falha_ignorada()
        res["idioma_resposta"] = "pt"
    return res


@app.route("/api/ask", methods=["POST"])
def api_ask(request: Request):
    try:
        data = request.json or {}
    except Exception:
        data = {}
    if not data and getattr(request, "body", None):
        try:
            data = json.loads(request.body.decode("utf-8"))
        except Exception:
            falha_ignorada()
    topic = (data.get("topic") or "").strip()
    question = (data.get("question") or data.get("message") or "").strip()
    if topic and not question:
        res = brain.ask_topic_detailed(topic)
        return json_response(res)
    if not question:
        return json_response({"reply": "Olá! Estou ouvindo você com atenção!", "engine_used": "offline"})

    try:
        reply, engine = brain.ask(question)
        return json_response({"reply": reply, "engine_used": engine or "offline"})
    except Exception as e:
        registrar_log("ERRO", "jarvis_brain", f"Erro ao processar pergunta: {e}", f"Pergunta: {question[:100]}")
        return json_response({"reply": "Opa! Tive uma pequena oscilação no circuito, mas já estou de volta!", "engine_used": "offline"})


@app.route("/api/tts", methods=["POST"])
def api_tts(request: Request):
    try:
        data = request.json or {}
        text = (data.get("text") or "").strip()
        profile = data.get("voice_profile") or brain.config.get("voice_profile", "jarvis_antonio")
        key = data.get("gemini_api_key") or brain.get_effective_gemini_key()

        # 1. Verifica cache local persistente em 0ms (sounds/cache_tts) antes de qualquer chamada
        cached = obter_audio_tts_em_cache(text, profile) if normalizar_idioma(brain.config.get("idioma")) == "pt" else None
        if cached:
            audio_bytes, mime = cached
        else:
            audio_bytes, mime = neural_tts.synthesize(text, profile_key=profile, gemini_api_key=key,
                                                      idioma=brain.config.get("idioma", "pt"))
        if not audio_bytes:
            registrar_log("ALERTA", "voz_tts", f"Síntese TTS retornou vazia para o perfil '{profile}'", f"Texto: {text[:80]}")
            return Response(status_code=204)

        return Response(
            body=audio_bytes,
            headers={
                "Content-Type": mime or "audio/mpeg",
                "Cache-Control": "public, max-age=604800, immutable",
            },
        )
    except Exception as e:
        registrar_log("ERRO", "voz_tts", f"Exceção na síntese TTS: {e}", str(e))
        return Response(status_code=500)


# ============================================================================
# IDIOMAS (idiomas.py): tradução com memória e tela de boas-vindas
# ============================================================================
_TRADUCAO_IA_JANELA = {"inicio": 0.0, "pedidos": 0}


@app.route("/api/idiomas", methods=["GET"])
def api_idiomas(request: Request):
    return json_response({"ok": True, "atual": normalizar_idioma(brain.config.get("idioma", "pt")),
                          "idiomas": [{"codigo": c, **i} for c, i in IDIOMAS.items()]})


@app.route("/api/traduzir", methods=["POST"])
def api_traduzir(request: Request):
    """Traduz textos (português -> idioma do sistema). Usa a memória; a IA só para o que nunca foi traduzido."""
    try:
        data = request.json or {}
    except Exception:
        data = {}
    textos = data.get("textos") if isinstance(data, dict) else None
    if not isinstance(textos, list):
        return json_response({"ok": False, "erro": "Envie 'textos' como lista."}, status_code=400)
    idioma = normalizar_idioma(data.get("idioma") or brain.config.get("idioma", "pt"))
    # Limite de chamadas à IA (protege a cota/custo da chave dos pais): 30 pedidos por minuto
    agora = time.time()
    if agora - _TRADUCAO_IA_JANELA["inicio"] > 60:
        _TRADUCAO_IA_JANELA["inicio"], _TRADUCAO_IA_JANELA["pedidos"] = agora, 0
    _TRADUCAO_IA_JANELA["pedidos"] += 1
    usar_ia = _TRADUCAO_IA_JANELA["pedidos"] <= 30
    trad = tradutor.traduzir([str(t) for t in textos], idioma, usar_ia=usar_ia)
    # Não passa pelo filtro de nome (a tradução devolve exatamente o que foi pedido)
    return Response(body=json.dumps({"ok": True, "idioma": idioma, "traducoes": trad}, ensure_ascii=False),
                    headers={"Content-Type": "application/json; charset=utf-8"})


@app.route("/api/boas-vindas", methods=["POST"])
def api_boas_vindas(request: Request):
    """Primeiro uso: nome, idade e idioma da criança. Depois disso, só os pais (Painel) mudam."""
    if brain.config.get("boas_vindas_ok", True) and not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Já configurado. Mude pelo Painel dos Pais."}, status_code=403)
    try:
        data = request.json or {}
    except Exception:
        data = {}
    nome = re.sub(r"[<>{}\[\]\\\"`]", "", str(data.get("nome") or "")).strip()[:30]
    if not nome:
        return json_response({"ok": False, "erro": "Digite o nome da criança."}, status_code=400)
    try:
        idade = max(0, min(12, int(data.get("idade") or 0)))
    except (TypeError, ValueError):
        idade = 0
    pin_novo = str(data.get("pin") or "").strip()
    if pin_novo:
        if not re.fullmatch(r"[0-9]{4,8}", pin_novo) or pin_novo == "1234":
            return json_response({"ok": False, "erro": "O PIN precisa ter de 4 a 8 números e não pode ser 1234."}, status_code=400)
        # Só o próprio aparelho cria o PIN por aqui, e só enquanto vale o de fábrica: nunca troca um que já existe.
        # Não entrega sessão de pais: este aparelho é o da criança.
        if not _pin_de_fabrica() or not _requisicao_local_confiavel(request):
            return json_response({"ok": False, "erro": "Crie o PIN pelo Painel dos Pais."}, status_code=403)
        brain.config["parental_pin"] = pin_novo
        sincronizar_quota_epoca("update_parental_pin", 3)
    brain.config["child_name"] = nome
    brain.config["child_age"] = idade
    brain.config["idioma"] = normalizar_idioma(data.get("idioma"))
    if data.get("mascote") in MASCOTES:
        brain.config["mascote"] = data.get("mascote")
    if data.get("tema_cor") in TEMAS_COR:
        brain.config["tema_cor"] = data.get("tema_cor")
    brain.config["boas_vindas_ok"] = True
    brain.save_config()
    try:
        eventos_mgr.registrar("BOAS_VINDAS", "👋 Perfil criado", f"{nome}, {idade} anos, idioma {brain.config['idioma']}")
    except Exception:
        falha_ignorada()
    return json_response({"ok": True, "child_name": nome, "child_age": idade, "idioma": brain.config["idioma"],
                          "mascote": brain.config.get("mascote", "robo"), "tema_cor": brain.config.get("tema_cor", "azul")})


@app.route("/api/provider/test", methods=["POST"])
def api_provider_test(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    try:
        data = request.json or {}
    except Exception:
        data = {}
    if not data and getattr(request, "body", None):
        try:
            data = json.loads(request.body.decode("utf-8"))
        except Exception:
            data = {}
    provider = str(data.get("provider", "gemini") or "gemini").strip()
    key = str(data.get("api_key", "") or "").strip()
    model = str(data.get("model", "") or "").strip()
    url = str(data.get("llama_local_url") or data.get("ollama_url") or data.get("url") or "").strip()

    ok, msg = brain.test_provider(provider, key, model, url)
    if ok:
        p = provider.lower()
        if p == "opencode":
            if model:
                brain.config["opencode_model"] = model
            if key:
                brain.config["opencode_server"] = key
        elif p == "gemini" and key:
            brain.config["gemini_api_key"] = key
        elif p == "openai" and key:
            brain.config["openai_api_key"] = key
        elif p == "groq" and key:
            brain.config["groq_api_key"] = key
        elif p == "ollama":
            if url:
                brain.config["ollama_url"] = url
            if model:
                brain.config["ollama_model"] = model
        elif p == "llama_local":
            if url:
                brain.config["llama_local_url"] = url
            if model:
                brain.config["llama_local_model"] = model
        brain.config["active_provider"] = p
        brain.config["mode"] = p
        brain.save_config()

    return json_response({"ok": ok, "message": msg, "provider": provider})


@app.route("/api/config", methods=["POST"])
def api_config(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    try:
        data = request.json or {}
    except Exception:
        data = {}
    if not data and getattr(request, "body", None):
        try:
            data = json.loads(request.body.decode("utf-8"))
        except Exception:
            data = {}
    if not isinstance(data, dict):
        return json_response({"ok": False, "erro": "JSON inválido enviado ao servidor."}, status_code=400)

    for key in (
        "child_name",
        "active_provider",
        "mode",
        "voice_profile",
        "prefer_neural_voice",
        "opencode_model",
        "opencode_server",
        "opencode_cli_path",
        "ollama_url",
        "ollama_model",
        "llama_local_url",
        "llama_local_model",
        "llama_local_web_rag",
        "gemini_model",
        "openai_model",
        "groq_model",
        "voice_enabled",
        "media_start_time",
        "media_end_time",
        "media_daily_minutes",
        "require_book_before_media",
        "book_difficulty_step",
        "leitura_libera_sessao",
        "leitura_fora_do_horario",
        "leitura_livros_max",
        "idioma",
        "child_age",
        "leitura_sessao_minutos",
        "leitura_sessoes_max_dia",
        "jogos_avancados",
        "jogos_ocultos",
        "mascote",
        "tema_cor",
        "netflix_url",
        "youtube_url",
        "cinema_youtube",
        "cinema_netflix",
        "cinema_divisao",
        "leitura_exigir_ouvir",
        "ia_nuvem_consentimento",
        "picovoice_access_key",
        "geo_cidade",
        "geo_estado",
        "geo_pais",
    ):
        if key in data:
            brain.config[key] = data[key]

    brain.config["jogos_ocultos"] = _ids_de_jogos(brain.config.get("jogos_ocultos"))

    # Mascote e cor só aceitam as opções conhecidas
    if brain.config.get("mascote") not in MASCOTES:
        brain.config["mascote"] = "robo"
    if brain.config.get("tema_cor") not in TEMAS_COR:
        brain.config["tema_cor"] = "azul"

    # Garante sincronismo total entre active_provider e mode
    if "active_provider" in data:
        p_val = str(data["active_provider"]).lower().strip()
        brain.config["active_provider"] = p_val
        brain.config["mode"] = p_val
    elif "mode" in data:
        p_val = str(data["mode"]).lower().strip()
        brain.config["active_provider"] = p_val
        brain.config["mode"] = p_val

    # Atualiza localização geográfica no clima
    weather_mgr.definir_localizacao(
        brain.config.get("geo_cidade", "São Paulo"),
        brain.config.get("geo_estado", "São Paulo"),
        brain.config.get("geo_pais", "Brasil")
    )

    if "prefer_neural_voice" in brain.config:
        val_pn = brain.config["prefer_neural_voice"]
        if isinstance(val_pn, str):
            brain.config["prefer_neural_voice"] = val_pn.strip().lower() not in ("false", "0", "no", "nao")
        else:
            brain.config["prefer_neural_voice"] = bool(val_pn)

    if "llama_local_web_rag" in brain.config:
        val_wr = brain.config["llama_local_web_rag"]
        if isinstance(val_wr, str):
            brain.config["llama_local_web_rag"] = val_wr.strip().lower() not in ("false", "0", "no", "nao")
        else:
            brain.config["llama_local_web_rag"] = bool(val_wr)

    if "book_difficulty_step" in brain.config:
        try:
            brain.config["book_difficulty_step"] = max(0, min(3, int(brain.config["book_difficulty_step"])))
        except (TypeError, ValueError):
            brain.config["book_difficulty_step"] = 1
    # idioma dos dois apps e idade da criança
    if "idioma" in brain.config:
        brain.config["idioma"] = normalizar_idioma(brain.config["idioma"])
    if "child_age" in brain.config:
        try:
            brain.config["child_age"] = max(0, min(12, int(brain.config["child_age"] or 0)))
        except (TypeError, ValueError):
            brain.config["child_age"] = 0
    # livro lido libera nova sessão: minutos (5–60) e máximo por dia (0–10)
    if "cinema_divisao" in brain.config and brain.config["cinema_divisao"] not in media_mgr.MODOS_DIVISAO:
        brain.config["cinema_divisao"] = "livre"
    for chave_bool in ("leitura_libera_sessao", "leitura_fora_do_horario", "cinema_youtube", "cinema_netflix",
                       "leitura_exigir_ouvir", "ia_nuvem_consentimento"):
        if chave_bool in brain.config:
            v = brain.config[chave_bool]
            brain.config[chave_bool] = (str(v).strip().lower() not in ("false", "0", "no", "nao")) if isinstance(v, str) else bool(v)
    for chave, padrao, minimo, maximo in (("leitura_sessao_minutos", 10, 5, 60), ("leitura_sessoes_max_dia", 3, 0, 10),
                                          ("leitura_livros_max", 3, 1, 10)):
        if chave in brain.config:
            try:
                brain.config[chave] = max(minimo, min(maximo, int(brain.config[chave])))
            except (TypeError, ValueError):
                brain.config[chave] = padrao

    if "gemini_api_key" in data and str(data["gemini_api_key"]).strip():
        brain.config["gemini_api_key"] = str(data["gemini_api_key"]).strip()
    if "openai_api_key" in data and str(data["openai_api_key"]).strip():
        brain.config["openai_api_key"] = str(data["openai_api_key"]).strip()
    if "groq_api_key" in data and str(data["groq_api_key"]).strip():
        brain.config["groq_api_key"] = str(data["groq_api_key"]).strip()

    brain.save_config()
    try:
        brain.sync_edge_llama_config()
    except Exception:
        falha_ignorada()
    if brain.provider == "gemini" and brain.get_effective_gemini_key():
        brain.preaquecer_conexao_gemini()
    gc.collect()
    pin_cfg = str(brain.config.get("parental_pin", "")).strip()
    cfg_resp = {
        k: v
        for k, v in brain.config.items()
        if k not in ("gemini_api_key", "openai_api_key", "groq_api_key", "picovoice_access_key", "parental_pin", "sync_password")
    }
    cfg_resp["has_custom_pin"] = bool(pin_cfg and pin_cfg != "1234")
    cfg_resp["has_sync_password"] = _tem_senha_rede_exclusiva()
    cfg_resp["require_network_password"] = _exige_senha_rede()
    cfg_resp["has_gemini_key"] = bool(brain.get_effective_gemini_key())
    cfg_resp["has_openai_key"] = bool(brain.get_effective_openai_key())
    cfg_resp["has_groq_key"] = bool(brain.get_effective_groq_key())
    return json_response({"ok": True, "config": cfg_resp, "geo": {
        "cidade": weather_mgr.cidade, "estado": weather_mgr.estado, "pais": weather_mgr.pais,
        "encontrada": bool(getattr(weather_mgr, "geo_encontrada", True)),
    }})


# ==============================================================================
# ROTAS DO CINEMA & CONTROLE REMOTO DOS PAIS
# ==============================================================================


# Leitura de verdade: o livro só conta se ficou aberto o tempo de ouvir as páginas
_LEITURAS_ABERTAS: Dict[str, Tuple[float, int]] = {}
SEGUNDOS_MINIMOS_POR_PAGINA = 2


@app.route("/api/book-started", methods=["POST"])
def api_book_started(request: Request):
    data = request.json or {}
    b_id = str(data.get("book_id") or "livro_geral")[:120]
    try:
        paginas = max(1, min(60, int(data.get("paginas") or 1)))
    except (TypeError, ValueError):
        paginas = 1
    _LEITURAS_ABERTAS[b_id] = (time.monotonic(), paginas)
    if len(_LEITURAS_ABERTAS) > 50:
        _LEITURAS_ABERTAS.pop(next(iter(_LEITURAS_ABERTAS)))
    return json_response({"ok": True})


def _leitura_foi_de_verdade(b_id: str) -> Tuple[bool, int]:
    """(ok, segundos que faltam). Sem a opção ligada no painel, vale como antes."""
    if not bool(brain.config.get("leitura_exigir_ouvir", True)):
        return True, 0
    aberta = _LEITURAS_ABERTAS.get(b_id)
    if not aberta:
        return False, 0
    inicio, paginas = aberta
    minimo = max(5, paginas * SEGUNDOS_MINIMOS_POR_PAGINA)
    passou = time.monotonic() - inicio
    return passou >= minimo, max(0, int(minimo - passou))


@app.route("/api/book-finished", methods=["POST"])
def api_book_finished(request: Request):
    data = request.json or {}
    b_id = data.get("book_id", "livro_geral")
    ok_leitura, faltam = _leitura_foi_de_verdade(str(b_id)[:120])
    if not ok_leitura:
        return json_response({
            "ok": False,
            "motivo": "leitura_rapida",
            "books_read_today": media_mgr.get_books_read_today(),
            "mensagem": f"{brain.name}, vamos ouvir a história com calma, página por página!",
            "faltam_seg": faltam,
        })
    _LEITURAS_ABERTAS.pop(str(b_id)[:120], None)
    ja_premiado = bool(data.get("ja_premiado", False))
    count = media_mgr.record_book_read(b_id)
    if not ja_premiado:
        token_mgr.creditar_fichas(3, f"Leitura de Livro: {b_id}", "MISSAO")
        token_mgr.creditar_estrela(1)
        pet_mgr.brincar(15, "Leitura de Livro")
    try:
        eventos_mgr.registrar(
            "LIVRO_LIDO",
            "📖 Historinha concluída!",
            f"{brain.name} terminou de ler uma historinha ({count} hoje)!",
            aba_destino="status",
            dados={"book_id": b_id, "books_read_today": count},
        )
    except Exception:
        falha_ignorada()
    ganhos = int(getattr(media_mgr, "ultima_sessao_ganha_lendo", 0) or 0)
    media_mgr.ultima_sessao_ganha_lendo = 0
    if ganhos > 0:
        # o livro lido liberou a próxima sessão de desenho
        _disparar_alerta_overlay(
            "📚 Você ganhou mais desenho!",
            f"Parabéns, {brain.name}! Você leu e ganhou {ganhos} minutos de desenho. Toque em Assistir!",
            cor="#22c55e",
            tipo="tempo_liberado",
        )
        try:
            eventos_mgr.registrar(
                "SESSAO_POR_LEITURA",
                "📚 Desenho liberado pela leitura",
                f"{brain.name} leu a meta de livros e ganhou {ganhos} minutos de desenho.",
                aba_destino="status",
                dados={"minutos": ganhos, "books_read_today": count},
            )
        except Exception:
            falha_ignorada()
    return json_response({"ok": True, "books_read_today": count, "sessao_ganha_minutos": ganhos})


def _colecoes_ocultas() -> list:
    ocultas = brain.config.get("colecoes_livros_ocultas", [])
    return [c for c in ocultas if c in IDS_COLECOES] if isinstance(ocultas, list) else []


@app.route("/api/livros", methods=["GET"])
def api_livros_listar(request: Request):
    # A criança recebe só as coleções liberadas; o painel dos pais pede todas (?todos=1)
    ocultas = _colecoes_ocultas()
    todos = request.args.get("todos") == "1"
    livros = library_mgr.obter_todos_os_livros(None if todos else ocultas)
    contagem = {}
    for b in (livros if todos else library_mgr.obter_todos_os_livros()):
        contagem[b.get("colecao", "licoes")] = contagem.get(b.get("colecao", "licoes"), 0) + 1
    colecoes = [dict(c, total=contagem.get(c["id"], 0), oculta=c["id"] in ocultas) for c in COLECOES_LIVROS]
    return json_response({"ok": True, "livros": livros, "colecoes": colecoes})


@app.route("/api/admin/livros/colecoes", methods=["POST"])
def api_admin_livros_colecoes(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "mensagem": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    ocultas = data.get("ocultas", [])
    if not isinstance(ocultas, list):
        return json_response({"ok": False, "mensagem": "Lista inválida."}, status_code=400)
    ocultas = sorted({str(c) for c in ocultas if str(c) in IDS_COLECOES})
    if len(ocultas) >= len(IDS_COLECOES):
        return json_response({"ok": False, "mensagem": "Deixe pelo menos uma coleção na estante."}, status_code=400)
    brain.config["colecoes_livros_ocultas"] = ocultas
    brain.save_config()
    return json_response({"ok": True, "ocultas": ocultas, "mensagem": "Estante atualizada."})


# ---- Backup: exportar / importar os dados da criança (Painel dos Pais) ----
def _versao_app() -> str:
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "VERSION"), encoding="utf-8") as f:
            return f.read().strip()
    except Exception:
        return ""


@app.route("/api/admin/atualizacao", methods=["GET"])
def api_admin_atualizacao(request: Request):
    """Painel dos Pais: há versão nova publicada? Só afirma quando sabe (com o APK pronto, no celular)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    atual = _versao_app()
    ultima = versao_nova.ultima_publicada()
    if not ultima:
        return json_response({"ok": False, "atual": atual})
    android = os.environ.get("JARVIS_ANDROID_EMBEDDED") == "1"
    nova = versao_nova.mais_nova(ultima["versao"], atual) and bool(ultima["apk"] or not android)
    return json_response({"ok": True, "atual": atual, "android": android, "nova": ultima["versao"] if nova else "",
                          "url": (ultima["apk"] if android else versao_nova.PAGINA) if nova else ""})


@app.route("/api/admin/backup/exportar", methods=["GET"])
def api_admin_backup_exportar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    dados = backup_dados.exportar(db.db_path, dict(brain.config), _versao_app())
    nome = f"lumi-backup-{datetime.now().strftime('%Y-%m-%d-%H%M')}.json"
    return json_response({"ok": True, "nome_arquivo": nome, "resumo": backup_dados.resumo(dados), "backup": dados})


@app.route("/api/admin/backup/importar", methods=["POST"])
def api_admin_backup_importar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    backup = data.get("backup")
    erro = backup_dados.validar(backup)
    if erro:
        return json_response({"ok": False, "erro": erro}, status_code=400)
    # Recados cujo conteúdo ficou no outro aparelho não entram (chegariam vazios na tela da criança)
    tabelas = backup["tabelas"]
    recados = tabelas.get("mensagens_familia") if isinstance(tabelas.get("mensagens_familia"), dict) else {}
    linhas = recados.get("linhas") if isinstance(recados.get("linhas"), list) else []
    abrem = [limpo for linha in linhas for limpo in (familia.preparar_recado_backup(linha),) if limpo is not None]
    if not data.get("confirmar"):
        # 1º passo: mostra aos pais o que tem no arquivo antes de trocar os dados
        resumo = backup_dados.resumo(backup)
        resumo["recados_sem_conteudo"] = len(linhas) - len(abrem)
        return json_response({"ok": True, "precisa_confirmar": True, "resumo": resumo})
    if linhas:
        recados["linhas"] = abrem
    atual = backup_dados.exportar(db.db_path, dict(brain.config), _versao_app())
    copia = backup_dados.salvar_copia_de_seguranca(os.path.dirname(db.db_path), atual)
    res = backup_dados.importar(db.db_path, backup)
    if not res.get("ok"):
        return json_response(res, status_code=400)
    try:
        from jarvis_brain import DEFAULT_CONFIG as _DEF_CFG
        chaves_ok = set(_DEF_CFG.keys()) | set(brain.config.keys())
        for chave, valor in backup_dados.filtrar_config_segura(backup.get("config"), chaves_ok).items():
            brain.config[chave] = valor
        brain.save_config()
    except Exception as e:
        logger.warning("Backup importado, mas a configuração não foi aplicada: %s", e)
    return json_response({
        "ok": True,
        "mensagem": "Dados importados! O Nobi vai recarregar.",
        "copia_anterior": os.path.basename(copia),
        "tabelas": len(res.get("tabelas") or []),
    })


@app.route("/privacidade")
@app.route("/privacidade/<qual>")
def pagina_privacidade_route(request: Request, qual: str = "kids"):
    """Política de privacidade dentro do app (sem precisar de internet)."""
    import pagina_privacidade
    return Response(body=pagina_privacidade.pagina_html(qual), status_code=200,
                    headers={"Content-Type": "text/html; charset=utf-8"})


@app.route("/termos")
def pagina_termos_route(request: Request):
    """Termos de uso dentro do app (sem precisar de internet)."""
    import pagina_privacidade
    return Response(body=pagina_privacidade.pagina_html("termos"), status_code=200,
                    headers={"Content-Type": "text/html; charset=utf-8"})


@app.route("/api/admin/apagar_tudo", methods=["POST"])
def api_admin_apagar_tudo(request: Request):
    """Painel > Privacidade > Apagar todos os dados (exigência da Google Play e da LGPD)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    if str(data.get("confirmar") or "").strip().upper() != "APAGAR":
        return json_response({"ok": False, "erro": "Digite APAGAR para confirmar."}, status_code=400)
    import mensagens_pais
    import gestao_tempo_midia as _gtm
    from jarvis_brain import DEFAULT_CONFIG as _DEF_CFG, CONFIG_PATH as _CFG_PATH
    res = backup_dados.apagar_tudo(
        db.db_path,
        pastas_extras=[mensagens_pais.UPLOADS_DIR, familia.midia_dir],
        arquivos_extras=[_gtm.USAGE_PATH, familia.config_path],
    )
    familia.limpar_estado()
    brain.config.clear()
    brain.config.update(dict(_DEF_CFG))
    try:
        if os.path.isfile(_CFG_PATH):
            os.remove(_CFG_PATH)
    except OSError:
        falha_ignorada()
    brain.save_config()
    try:
        brain.reset_conversation()
    except Exception:
        falha_ignorada()
    _LEITURAS_ABERTAS.clear()
    REMOTE_STATE.update({
        "paused": False,
        "night_mode": False,
        "sos_action": None,
        "alarme": None,
        "ultimo_tipo_alarme": None,
        "ultimo_alarme_concluido": None,
        "ultimo_recado_visto": None,
        "alerta_overlay": None,
    })
    logger.info("Pais apagaram todos os dados do Nobi (%d tabelas).", len(res.get("tabelas") or []))
    return json_response({"ok": True, "mensagem": "Todos os dados foram apagados. O Nobi vai recomeçar do zero."})


# ---- Denúncia de conteúdo da IA (política de IA generativa da Google Play) ----
@app.route("/api/admin/ia/recentes", methods=["GET"])
def api_admin_ia_recentes(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    return json_response({
        "ok": True,
        "itens": denuncias_ia.listar_recentes(),
        "motivos": denuncias_ia.MOTIVOS,
        "resumo": denuncias_ia.resumo(),
    })


@app.route("/api/admin/ia/denunciar", methods=["POST"])
def api_admin_ia_denunciar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    try:
        rid = int(data.get("id"))
    except (TypeError, ValueError):
        return json_response({"ok": False, "erro": "Conteúdo inválido."}, status_code=400)
    res = denuncias_ia.denunciar(rid, str(data.get("motivo") or ""), str(data.get("detalhe") or ""))
    return json_response(res, status_code=200 if res.get("ok") else 400)


@app.route("/api/livros/gerar", methods=["POST"])
def api_livros_gerar(request: Request):
    data = request.json or {}
    tema = data.get("tema", "Resiliência")
    child_name = data.get("child_name") or brain.config.get("child_name", "Estrela")
    novo = library_mgr.gerar_historia_ia(tema=tema, child_name=child_name)
    token_mgr.creditar_fichas(2, f"Criação de Nova História: {novo.get('title')}", "EDUCATIVO")
    return json_response({"ok": True, "livro": novo})


@app.route("/api/livros/criar", methods=["POST"])
def api_livros_criar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    sucesso = library_mgr.salvar_novo_livro(data)
    return json_response({"ok": sucesso})


@app.route("/api/livros/excluir", methods=["POST"])
def api_livros_excluir(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    data = request.json or {}
    book_id = data.get("id", "")
    sucesso = library_mgr.excluir_livro_dinamico(book_id)
    return json_response({"ok": sucesso})


@app.route("/api/media/tick", methods=["POST"])
def api_media_tick(request: Request):
    data = request.json or {}
    try:
        # cada aviso do cronômetro cobre no máximo 2 minutos (nunca negativo)
        secs = max(0, min(120, int(data.get("seconds", 5))))
    except (TypeError, ValueError):
        secs = 0
    media_mgr.desenho_no_ar(True)  # antes de descontar: um pedido ao mesmo tempo não libera nada
    if secs:
        media_mgr.add_watched_seconds(secs)
        media_mgr.registrar_uso_servico(secs)
    # dividir/alternar YouTube e Netflix: o cronômetro vê só o tempo do app em uso
    perm = media_mgr.aplicar_divisao(media_mgr.check_permission())
    is_allowed = perm.get("allowed", False)
    media_mgr.desenho_no_ar(is_allowed)
    rem = perm.get("remaining_sec", 0) if is_allowed else 0
    return json_response({
        "ok": True,
        "allowed": is_allowed,
        "remaining_sec": rem,
        "total_sec": perm.get("total_sec", 0),
        "reason": perm.get("reason", ""),
        "message": perm.get("message", ""),
        "horario_fechado": bool(perm.get("horario_fechado")),
        "encerrado_pelos_pais": bool(perm.get("encerrado_pelos_pais"))
    })


@app.route("/api/cinema/divisao", methods=["GET"])
def api_cinema_divisao(request: Request):
    """Quais apps de desenho a criança pode escolher agora e quanto tempo cada um tem."""
    return json_response({"ok": True, **media_mgr.divisao_cinema()})


@app.route("/api/cinema/escolher", methods=["POST"])
def api_cinema_escolher(request: Request):
    data = request.json or {}
    outro = data.get("outro_disponivel", True)
    outro = outro if isinstance(outro, bool) else str(outro).lower() not in ("false", "0")
    res = media_mgr.escolher_servico_cinema(str(data.get("servico") or ""), outro)
    return json_response(res, status_code=200 if res.get("ok") else 409)


@app.route("/api/media/bonus", methods=["POST"])
@app.route("/api/admin/media/bonus", methods=["POST"])
def api_media_bonus(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        mins = max(1, min(120, int(data.get("minutes", 15))))
    except (TypeError, ValueError):
        return json_response({"ok": False, "erro": "Minutos inválidos."}, status_code=400)
    # Os pais liberaram: vale na hora, mesmo sem livro lido e fora do horário (até 3 h de extra no dia)
    novo_bonus = media_mgr.grant_bonus_minutes(mins, liberar_agora=True, teto=180)
    _disparar_alerta_overlay(
        "🎬 Tempo de Tela Liberado!",
        f"Papai/Mamãe liberou +{mins} minutos de desenhos! Toque em Assistir para abrir o YouTube Kids ou a Netflix.",
        cor="#00e5ff",
        tipo="tempo_liberado",
    )
    return json_response({
        "ok": True,
        "added": mins,
        "total_bonus": novo_bonus,
        "livros_necessarios": media_mgr.get_required_books_now(),
        "ciclos_liberados": media_mgr.get_cycles_unlocked_today(),
    })


@app.route("/api/admin/media/resetar_dificuldade", methods=["POST"])
def api_admin_media_resetar_dificuldade(request: Request):
    """Zera a progressão de dificuldade de livros de hoje (volta para 1 livro)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    media_mgr.reset_difficulty_today()
    return json_response({
        "ok": True,
        "livros_necessarios": media_mgr.get_required_books_now(),
        "ciclos_liberados": media_mgr.get_cycles_unlocked_today(),
        "mensagem": "Meta progressiva de livros resetada para 1 livro hoje!",
    })


@app.route("/api/admin/trava/reset", methods=["POST"])
def api_admin_trava_reset(request: Request):
    """Força o aparelho da criança a exigir o PIN imediatamente ao tentar abrir Configurações."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    REMOTE_STATE["trava_reset_seq"] = int(REMOTE_STATE.get("trava_reset_seq", 0)) + 1
    return json_response({
        "ok": True,
        "trava_reset_seq": REMOTE_STATE["trava_reset_seq"],
        "mensagem": "Trava das Configurações reativada! O PIN será exigido novamente.",
    })


@app.route("/api/media/zerar", methods=["POST"])
@app.route("/api/admin/media/zerar", methods=["POST"])
def api_admin_media_zerar(request: Request):
    """Zera e trava todo o tempo de cinema liberado imediatamente."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    res = media_mgr.revoke_all_media_time()
    _encerrar_desenho_no_aparelho()
    return json_response(res)


@app.route("/api/media/close", methods=["POST"])
def api_media_close(request: Request):
    media_mgr.close_streaming()
    return json_response({"ok": True})


# ==============================================================================
# ROTAS DE APPS INSTALADOS NO CELULAR (WHITELIST + TEMPORIZADOR POR APP)
# ==============================================================================


@app.route("/api/apps/permitidos", methods=["GET"])
def api_apps_permitidos(request: Request):
    apps = apps_mgr.listar_apps_crianca()
    return json_response({"ok": True, "apps": apps, "pacotes": [a["pacote"] for a in apps]})


@app.route("/api/apps/tick", methods=["POST"])
def api_apps_tick(request: Request):
    data = request.json or {}
    pacote = (data.get("pacote") or "").strip()
    if not pacote:
        return json_response({"ok": False, "allowed": False, "remaining_sec": 0, "erro": "Pacote obrigatório."}, status_code=400)
    try:
        perm = apps_mgr.registrar_uso(pacote, data.get("seconds", 0))
    except ValueError as exc:
        return json_response({"ok": False, "allowed": False, "remaining_sec": 0, "erro": str(exc)}, status_code=400)
    return json_response({"ok": True, **perm})


@app.route("/api/admin/apps", methods=["GET"])
def api_admin_apps_listar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    apps = apps_mgr.listar_apps_admin()
    return json_response({
        "ok": True,
        "apps": apps,
        "pacotes_ativos": apps_mgr.pacotes_liberados(),
        "catalogo_dispositivo": apps_mgr.listar_catalogo_dispositivo(),
    })


@app.route("/api/admin/apps/catalogo_local", methods=["POST"])
def api_admin_apps_catalogo_local(request: Request):
    """Recebe do aparelho Android da criança (loopback) a lista de apps instalados para exibir no app remoto dos pais."""
    if not _is_loopback_request(request):
        return json_response({"ok": False, "erro": "Permitido apenas localmente no aparelho da criança."}, status_code=403)
    data = request.json or {}
    lista = data.get("apps") if isinstance(data, dict) else []
    qtd = apps_mgr.sincronizar_catalogo_dispositivo(lista if isinstance(lista, list) else [])
    return json_response({"ok": True, "sincronizados": qtd})


@app.route("/api/admin/apps/salvar", methods=["POST"])
def api_admin_apps_salvar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    sempre_arg = bool(data["sempre_liberado"]) if "sempre_liberado" in data else None
    try:
        item = apps_mgr.salvar_app(
            pacote=data.get("pacote", ""),
            nome=data.get("nome", ""),
            icone=data.get("icone", ""),
            limite_minutos=data.get("limite_minutos", 20),
            horario_inicio=data.get("horario_inicio", ""),
            horario_fim=data.get("horario_fim", ""),
            exigir_livro=bool(data.get("exigir_livro", False)),
            ativo=bool(data.get("ativo", True)),
            sempre_liberado=sempre_arg,
        )
    except ValueError as exc:
        return json_response({"ok": False, "erro": str(exc)}, status_code=400)
    return json_response({"ok": True, "app": item, "pacotes_ativos": apps_mgr.pacotes_liberados()})


@app.route("/api/admin/apps/sempre_liberado", methods=["POST"])
def api_admin_apps_sempre_liberado(request: Request):
    """Alterna o modo 'sempre liberado' para um aplicativo da criança (ignora limite diário/horário/livro)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        item = apps_mgr.definir_sempre_liberado(
            pacote=data.get("pacote", ""),
            sempre_liberado=bool(data.get("sempre_liberado", True)),
            nome=data.get("nome", ""),
            icone=data.get("icone", ""),
        )
    except ValueError as exc:
        return json_response({"ok": False, "erro": str(exc)}, status_code=400)
    return json_response({"ok": True, "app": item, "pacotes_ativos": apps_mgr.pacotes_liberados()})


@app.route("/api/admin/apps/remover", methods=["POST"])
def api_admin_apps_remover(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        apps_mgr.remover_app(data.get("pacote", ""))
    except ValueError as exc:
        return json_response({"ok": False, "erro": str(exc)}, status_code=400)
    return json_response({"ok": True, "pacotes_ativos": apps_mgr.pacotes_liberados()})


@app.route("/api/admin/apps/bonus", methods=["POST"])
def api_admin_apps_bonus(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    mins = int(data.get("minutes", 15))
    try:
        item = apps_mgr.conceder_bonus(data.get("pacote", ""), mins)
    except ValueError as exc:
        return json_response({"ok": False, "erro": str(exc)}, status_code=400)
    nome_app = (item or {}).get("nome") or data.get("pacote", "App")
    _disparar_alerta_overlay(
        "📱 Tempo de App Liberado!",
        f"Papai/Mamãe liberou +{mins} min em {nome_app}!",
        cor="#22c55e",
        tipo="tempo_liberado",
    )
    return json_response({"ok": True, "app": item})


@app.route("/api/admin/apps/travar", methods=["POST"])
def api_admin_apps_travar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        item = apps_mgr.travar_app_hoje(data.get("pacote", ""))
    except ValueError as exc:
        return json_response({"ok": False, "erro": str(exc)}, status_code=400)
    return json_response({"ok": True, "app": item})


@app.route("/api/admin/apps/destravar", methods=["POST"])
def api_admin_apps_destravar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        item = apps_mgr.destravar_app_hoje(data.get("pacote", ""), zerar_uso=bool(data.get("zerar_uso", False)))
    except ValueError as exc:
        return json_response({"ok": False, "erro": str(exc)}, status_code=400)
    return json_response({"ok": True, "app": item})


# ==============================================================================
# SINCRONIZAÇÃO & NOTIFICAÇÕES EM TEMPO REAL PARA O APP SEPARADO DOS PAIS
# ==============================================================================


def _is_loopback_request(request: Request) -> bool:
    return _requisicao_local_confiavel(request)


def _verificar_turnstile_na_entrada(request: Request, data: Dict[str, Any], de_fora: bool) -> Optional[Response]:
    if de_fora and _obter_turnstile_site_key() and _obter_turnstile_secret_key():
        tok_ts = str(data.get("turnstile_token") or request.headers.get("X-Turnstile-Token") or "").strip()
        if not _verificar_turnstile_remoto(tok_ts, _obter_ip_cliente(request)):
            return json_response(
                {"ok": False, "precisa_turnstile": True, "erro": "Confirme a verificação de segurança (Não sou robô)."},
                status_code=403,
            )
    return None


def _verificar_2fa_na_entrada(request: Request, data: Dict[str, Any]) -> Optional[Response]:
    # 2FA aplica-se a acessos de outros aparelhos/rede; no próprio aparelho da criança, o PIN local continua abrindo.
    if _is_loopback_request(request):
        return None
    if not bool(brain.config.get("totp_ativo") and brain.config.get("totp_segredo")):
        return None
    cod_2fa = str(data.get("totp_code") or request.headers.get("X-Nobi-2FA") or "").strip()
    if not cod_2fa:
        return json_response(
            {"ok": False, "precisa_2fa": True, "erro": "Digite o código de 6 dígitos do seu autenticador (2FA)."},
            status_code=401,
        )
    if not verificar_codigo_totp(str(brain.config.get("totp_segredo") or ""), cod_2fa):
        _registrar_falha_admin(request, "2fa:" + cod_2fa)
        return json_response(
            {"ok": False, "precisa_2fa": True, "erro": "Código 2FA inválido ou expirado."},
            status_code=401,
        )
    return None


@app.route("/api/sync/info", methods=["GET"])
def api_sync_info(request: Request):
    """Informações seguras de pareamento (IP LAN, parâmetros AES-256-GCM/PBKDF2; oculta dados privados sem auth na rede)."""
    autorizado = _is_loopback_request(request) or esta_autenticado_admin(request)
    info = _montar_sync_info(incluir_privados=autorizado)
    info["acesso_via_rede"] = not _is_loopback_request(request)
    info["de_fora"] = _veio_de_fora_de_casa(request)
    info["autenticado"] = bool(autorizado)
    return json_response({"ok": True, **info})


@app.route("/api/sync/parear", methods=["POST"])
def api_sync_parear(request: Request):
    """
    Handshake criptografado ponta a ponta em AES-256-GCM + PBKDF2-HMAC-SHA256.
    Valida a senha de sincronização da rede sem trafegá-la em texto aberto no Wi-Fi,
    emite cookie de sessão AES-256-GCM e devolve estado de sincronização cifrado.
    """
    de_fora = _veio_de_fora_de_casa(request)
    if de_fora and _fechado_para_fora():
        return json_response({"ok": False, "criar_pin": True, "erro": TEXTO_CRIAR_PIN}, status_code=403)
    if not _verificar_rate_limit_admin(request):
        return _resposta_muitas_tentativas(request)

    data = request.json or {}
    err_ts = _verificar_turnstile_na_entrada(request, data, de_fora)
    if err_ts is not None:
        return err_ts
    envelope = data.get("envelope")
    senha_efetiva = _obter_senha_sync_efetiva()
    salt_atual = _obter_sync_salt()
    dec = descriptografar_envelope_rede_aes256(envelope, senha_efetiva, aad_esperado=SYNC_AAD_PADRAO)
    if not dec:
        _registrar_falha_admin(request)
        return json_response(
            {"ok": False, "erro": "Senha incorreta."},
            status_code=401,
        )

    # Proteção anti-replay de 5 minutos quando o cliente inclui timestamp
    ts_cli = dec.get("ts")
    if ts_cli is not None:
        try:
            if abs(time.time() - float(ts_cli)) > 300:
                return json_response({"ok": False, "erro": TEXTO_RELOGIO}, status_code=401)
        except (TypeError, ValueError):
            pass

    err_2fa = _verificar_2fa_na_entrada(request, data)
    if err_2fa is not None:
        return err_2fa

    try:
        pendentes = len(token_mgr.listar_resgates_familia(status="PENDENTE") or [])
    except Exception:
        pendentes = 0
    info_privada = _montar_sync_info(incluir_privados=True)
    payload_seguro = {
        "ok": True,
        "nome_crianca": brain.name,
        "versao": info_privada["versao"],
        "url_lan": info_privada["url_lan"],
        "url_remota": info_privada["url_remota"],
        "ultimo_id": eventos_mgr.ultimo_id(),
        "pendentes_loja": pendentes,
        "resgates_pendentes": pendentes,
        "criptografia": "AES-256-GCM",
        "servidor_ts": int(time.time()),
    }
    envelope_resp = criptografar_envelope_rede_aes256(payload_seguro, senha_efetiva, salt_atual, aad=SYNC_AAD_PADRAO)
    resp = Response(
        body=json.dumps({"ok": True, "criptografado": True, "envelope": envelope_resp}, ensure_ascii=False),
        status_code=200,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
    return _dar_sessao_dos_pais(resp)


@app.route("/api/admin/sync/seguranca", methods=["GET"])
def api_admin_sync_seguranca(request: Request):
    """Retorna o status da criptografia AES-256-GCM e da senha de sincronização na rede."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(
        {
            "ok": True,
            "criptografia": status_criptografia_aes256(),
            "requer_senha_rede": _exige_senha_rede(),
            "tem_senha_rede_exclusiva": _tem_senha_rede_exclusiva(),
            "sync_salt": _obter_sync_salt(),
            "sync_iter": SYNC_PBKDF2_ITERATIONS,
        }
    )


@app.route("/api/admin/sync/senha", methods=["POST"])
def api_admin_sync_senha(request: Request):
    """Define ou altera a senha forte de sincronização pela rede (armazenada em AES-256-GCM)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    if "require_network_password" in data:
        brain.config["require_network_password"] = bool(data["require_network_password"])

    if data.get("limpar_senha_exclusiva"):
        brain.config["sync_password"] = ""
    elif "sync_password" in data:
        nova = str(data.get("sync_password") or "").strip()
        if len(nova) < 6:
            return json_response(
                {"ok": False, "erro": "A senha precisa ter pelo menos 6 letras ou números."},
                status_code=400,
            )
        brain.config["sync_password"] = nova

    if data.get("rotacionar_salt") or ("sync_password" in data) or data.get("limpar_senha_exclusiva"):
        brain.config["sync_salt"] = gerar_salt_sync_b64()

    brain.save_config()
    resp = Response(
        body=json.dumps(
            {
                "ok": True,
                "mensagem": "Senha salva. Os outros aparelhos vão pedir a senha de novo.",
                "tem_senha_rede_exclusiva": _tem_senha_rede_exclusiva(),
                "requer_senha_rede": _exige_senha_rede(),
                "sync_salt": _obter_sync_salt(),
            },
            ensure_ascii=False,
        ),
        status_code=200,
        headers={"Content-Type": "application/json; charset=utf-8"},
    )
    return _dar_sessao_dos_pais(resp)


@app.route("/api/eventos/registrar_local", methods=["POST"])
def api_eventos_registrar_local(request: Request):
    """Recebe alertas do próprio aparelho (ex.: bloqueio de Configurações ou fim de tempo)."""
    if not _is_loopback_request(request):
        return json_response({"ok": False, "erro": "Permitido apenas localmente."}, status_code=403)
    data = request.json or {}
    ev_id = eventos_mgr.registrar(
        tipo=data.get("tipo", "ALERTA"),
        titulo=data.get("titulo", "Alerta de Nobi"),
        mensagem=data.get("mensagem", ""),
        aba_destino=data.get("aba_destino", "midia"),
        dados=data.get("dados") if isinstance(data.get("dados"), dict) else {},
    )
    return json_response({"ok": True, "id": ev_id})


@app.route("/api/admin/pin/validar_local", methods=["POST"])
def api_admin_pin_validar_local(request: Request):
    """Valida o PIN dos pais apenas para a tela nativa de bloqueio de Configurações (loopback)."""
    if not _is_loopback_request(request):
        return json_response({"ok": False, "erro": "Permitido apenas localmente."}, status_code=403)
    data = request.json or {}
    tentativa = str(data.get("pin", "")).strip()
    pin_salvo = str(brain.config.get("parental_pin", "")).strip()
    veredito = validar_credencial_parental_segura(tentativa, pin_salvo)
    return json_response({"ok": bool(veredito.get("ok"))})


@app.route("/api/admin/eventos", methods=["GET"])
def api_admin_eventos(request: Request):
    """Feed de notificações em tempo real consumido pelo app Nobi Pais (Android e PC)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    try:
        desde_id = int(request.args.get("desde_id", "0") or 0)
    except (TypeError, ValueError):
        desde_id = 0
    eventos = eventos_mgr.listar_desde(desde_id=desde_id, limite=30)
    try:
        pendentes = len(token_mgr.listar_resgates_familia(status="PENDENTE") or [])
    except Exception:
        pendentes = 0
    payload = {
        "ok": True,
        "eventos": eventos,
        "ultimo_id": eventos_mgr.ultimo_id(),
        "pendentes_loja": pendentes,
        "resgates_pendentes": pendentes,
        "nome_crianca": brain.name,
        "trava_android": _trava_no_aparelho(),
    }
    quer_cripto = (
        str(request.args.get("cripto", "")).strip().lower() in ("1", "true", "aes", "aes256")
        or "aes-256-gcm" in str(request.headers.get("X-Jarvis-Crypto", "")).lower()
    )
    if quer_cripto:
        # Fecha com a senha que o aparelho mandou: quem entrou com o PIN quando também existe a senha de
        # outros aparelhos não conseguia abrir a resposta, e os avisos sumiam sem ninguém perceber.
        chave = _obter_senha_sync_efetiva()
        enviada = str(request.headers.get("X-Sync-Password") or request.headers.get("X-Admin-Pin") or "").strip()
        if enviada and _validar_senha_rede_segura(enviada, eh_rede=True, de_fora=_veio_de_fora_de_casa(request))["ok"]:
            chave = enviada
        envelope = criptografar_envelope_rede_aes256(
            payload,
            chave,
            _obter_sync_salt(),
            aad=SYNC_AAD_PADRAO,
        )
        return json_response({"ok": True, "criptografado": True, "envelope": envelope})
    return json_response(payload)


def _parse_ate_id(valor):
    if valor is None or str(valor).strip() == "":
        return None
    return int(valor)


@app.route("/api/admin/eventos/ler", methods=["POST"])
def api_admin_eventos_ler(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        ate_id = _parse_ate_id(data.get("ate_id"))
    except (TypeError, ValueError):
        return json_response({"ok": False, "erro": "Identificador inválido."}, status_code=400)
    eventos_mgr.marcar_lidos(ate_id=ate_id)
    return json_response({"ok": True})


@app.route("/api/admin/eventos/limpar", methods=["POST"])
def api_admin_eventos_limpar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    try:
        ate_id = _parse_ate_id(data.get("ate_id"))
    except (TypeError, ValueError):
        return json_response({"ok": False, "erro": "Identificador inválido."}, status_code=400)
    eventos_mgr.limpar(ate_id=ate_id)
    return json_response({"ok": True})


@app.route("/api/remote/pause", methods=["POST"])
def api_remote_pause(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado pela rede."}, status_code=401)
    REMOTE_STATE["paused"] = True
    try:
        from java import jclass  # type: ignore
        jclass("br.com.jarviskids.os.AndroidBridge").aplicarPausaTelaRemota(
            True, str(REMOTE_STATE.get("pause_message") or "")
        )
    except Exception:
        falha_ignorada()
    return json_response({"ok": True, "paused": True})


@app.route("/api/remote/resume", methods=["POST"])
def api_remote_resume(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado pela rede."}, status_code=401)
    REMOTE_STATE["paused"] = False
    REMOTE_STATE["sos_action"] = None
    try:
        from java import jclass  # type: ignore
        jclass("br.com.jarviskids.os.AndroidBridge").aplicarPausaTelaRemota(False, "")
    except Exception:
        falha_ignorada()
    return json_response({"ok": True, "paused": False})


@app.route("/api/remote/night", methods=["POST"])
def api_remote_night(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado pela rede."}, status_code=401)
    REMOTE_STATE["night_mode"] = not REMOTE_STATE["night_mode"]
    return json_response({"ok": True, "night_mode": REMOTE_STATE["night_mode"]})


@app.route("/api/remote/alarme", methods=["POST"])
def api_remote_alarme(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado pela rede."}, status_code=401)
    data = request.json or {}
    tipo = data.get("tipo", "dente")
    msg = data.get("mensagem", "")

    mensagens_padrao = {
        "dente": f"Hora de escovar os dentinhos, {brain.name}! Deixe o sorriso de superestrela bem brilhante!",
        "brinquedos": "Operação Quarto Limpo! Hora de guardar todos os brinquedos no baú!",
        "almoco": "Hora do Almoço das Estrelas! Vamos comer comidinha gostosa e saudável para carregar a bateria!",
        "dormir": f"Hora de dormir, {brain.name}! Vamos descansar os olhinhos e sonhar com grandes aventuras!",
        "personalizado": msg or f"Atenção, {brain.name}! O papai e a mamãe têm um recado especial de rotina para você!"
    }
    texto_final = msg if (tipo == "personalizado" and msg) else mensagens_padrao.get(tipo, mensagens_padrao["dente"])

    import time
    # nome curto, para o Painel dizer o que a criança atendeu
    nomes_curtos = {"dente": "Escovar os dentes", "brinquedos": "Guardar os brinquedos", "almoco": "Hora de comer", "dormir": "Hora de dormir"}
    REMOTE_STATE["ultimo_tipo_alarme"] = nomes_curtos.get(tipo) or texto_final
    REMOTE_STATE["alarme"] = {
        "ativo": True,
        "tipo": tipo,
        "mensagem": texto_final,
        "timestamp": time.time(),
        "id": int(time.time() * 1000)
    }
    return json_response({"ok": True, "alarme": REMOTE_STATE["alarme"]})


@app.route("/api/remote/alarme/dispensar", methods=["POST"])
def api_remote_alarme_dispensar(request: Request):
    import time
    tipo_desc = REMOTE_STATE.get("ultimo_tipo_alarme") or "Missão de Rotina"
    # As rotinas têm limite de moedas por dia: o valor mostrado é o que entrou mesmo no pote
    antes = token_mgr.obter_saldo()
    token_mgr.creditar_fichas(2, "Alarme de Rotina Cumprido", "ROTINA")
    saldo = token_mgr.obter_saldo()
    ganhou = max(0, saldo - antes)
    REMOTE_STATE["ultimo_alarme_concluido"] = {
        "tipo": tipo_desc,
        "horario": datetime.now().strftime("%H:%M:%S"),
        "timestamp": time.time(),
        "recompensa": ganhou
    }
    REMOTE_STATE["alarme"] = None
    return json_response({
        "ok": True,
        "recompensa": ganhou,
        "saldo": saldo,
        "ultimo_alarme_concluido": REMOTE_STATE["ultimo_alarme_concluido"]
    })


# ==============================================================================
# SEGURANÇA PARENTAL: TRAVA COM PIN OU PERGUNTA DE ADULTO
# ==============================================================================

@app.route("/api/admin/pin/status", methods=["GET"])
def api_pin_status(request: Request):
    """Informa se há um PIN configurado pelos pais."""
    pin = str(brain.config.get("parental_pin", "")).strip()
    tem_exclusivo = bool(pin and pin != "1234")
    return json_response({"has_pin": bool(pin), "has_custom_pin": tem_exclusivo})


def _emitir_token_sessao_aes256(pin_salvo: str) -> str:
    senha_sync = _obter_senha_sync_efetiva()
    salt_sync = _obter_sync_salt()
    pin_digest = derivar_compromisso_credencial(f"{pin_salvo or '1234'}:{senha_sync}:{salt_sync}", "jarvis-pin-bind")[:16]
    return criptografar_json_aes256(
        {"p": pin_digest, "exp": int(time.time()) + (60 * 60 * 24 * 30)},
        aad="jarvis-session-aes256",
    )


def _dar_sessao_dos_pais(resp: Response) -> Response:
    """
    Guarda no aparelho dos pais a sessão deles (30 dias). Trocar o PIN ou a senha de outros aparelhos encerra
    as sessões antigas; quem trocou recebe a nova aqui e continua dentro.
    """
    pin_salvo = str(brain.config.get("parental_pin", "")).strip()
    resp.set_cookie("admin_token", _emitir_token_sessao_aes256(pin_salvo), path="/", max_age=60 * 60 * 24 * 30, http_only=True)
    if isinstance(resp.headers.get("Set-Cookie"), list) and resp.headers["Set-Cookie"]:
        resp.headers["Set-Cookie"][-1] += "; SameSite=Lax"
    return resp


TEXTO_RELOGIO = "O relógio deste aparelho está diferente do aparelho da criança. Acerte a hora e tente de novo."


@app.route("/api/admin/pin/verificar", methods=["POST"])
@app.route("/api/parental/verify-pin", methods=["POST"])
def api_pin_verificar(request: Request):
    """
    Valida PIN dos pais ou Senha de Rede (aceitando envelope AES-256-GCM quando acessado pela rede)
    com proteção anti brute-force e emissão de cookie de sessão AES-256-GCM.
    """
    de_fora = _veio_de_fora_de_casa(request)
    if de_fora and _fechado_para_fora():
        return json_response({"ok": False, "criar_pin": True, "erro": TEXTO_CRIAR_PIN}, status_code=403)
    if not _verificar_rate_limit_admin(request):
        return _resposta_muitas_tentativas(request)

    data = request.json or {}
    err_ts = _verificar_turnstile_na_entrada(request, data, de_fora)
    if err_ts is not None:
        return err_ts
    eh_rede = not _is_loopback_request(request)
    tentativa = ""
    usou_envelope_aes = False

    if isinstance(data.get("envelope"), dict):
        dec = descriptografar_envelope_rede_aes256(
            data["envelope"],
            _obter_senha_sync_efetiva(),
            aad_esperado=SYNC_AAD_PADRAO,
        )
        if dec:
            ts_cli = dec.get("ts")
            ts_ok = True
            if ts_cli is not None:
                try:
                    ts_ok = abs(time.time() - float(ts_cli)) <= 300
                except (TypeError, ValueError):
                    ts_ok = False
            if ts_ok:
                veredito = {"ok": True, "modo": "senha_rede_aes256"}
                usou_envelope_aes = True
            else:
                veredito = {"ok": False, "modo": "expirado"}
        else:
            veredito = {"ok": False, "modo": "senha_rede_exclusiva" if _tem_senha_rede_exclusiva() else "pin_exclusivo"}
    else:
        tentativa = str(data.get("pin", "")).strip()
        veredito = _validar_senha_rede_segura(tentativa, eh_rede=eh_rede, de_fora=de_fora)

    if veredito["ok"]:
        err_2fa = _verificar_2fa_na_entrada(request, data)
        if err_2fa is not None:
            return err_2fa
        payload_ok: Dict[str, Any] = {
            "ok": True,
            "criptografado": usou_envelope_aes,
            "criptografia": "AES-256-GCM",
            "ledger_epoch": SESSION_LEDGER_STATE["epoch"],
        }
        if veredito["modo"] == "pergunta_resolvida":
            payload_ok["parental_gate"] = "pergunta_resolvida"
        resp = Response(
            body=json.dumps(payload_ok, ensure_ascii=False),
            status_code=200,
            headers={
                "Content-Type": "application/json; charset=utf-8",
                "X-Content-Type-Options": "nosniff",
            },
        )
        return _dar_sessao_dos_pais(resp)

    _registrar_falha_admin(request, tentativa)
    if veredito["modo"] == "senha_rede_exclusiva":
        msg_erro = "Senha incorreta! Use a senha de outros aparelhos que vocês criaram em Acesso."
    elif veredito["modo"] == "expirado":
        msg_erro = TEXTO_RELOGIO
    else:
        msg_erro = "PIN incorreto!" if veredito["modo"] == "pin_exclusivo" else "Resposta incorreta. Tente novamente!"
    return json_response({"ok": False, "erro": msg_erro}, status_code=401)


@app.route("/api/admin/seguranca/2fa", methods=["GET"])
def api_admin_2fa_status(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    ativo = bool(brain.config.get("totp_ativo") and brain.config.get("totp_segredo"))
    segredo_novo = ""
    uri = ""
    qr_svg = ""
    if not ativo and request.args.get("gerar") == "1":
        segredo_novo = gerar_segredo_totp()
        uri = gerar_uri_totp(segredo_novo, conta=brain.name or "Pais", emissor="Nobi Kids")
        try:
            import pais_universal
            qr_svg = pais_universal.gerar_qr_svg(uri)
        except Exception:
            qr_svg = ""
    return json_response({
        "ok": True,
        "totp_ativo": ativo,
        "segredo_temporario": segredo_novo,
        "otpauth_uri": uri,
        "qr_svg": qr_svg,
        "turnstile_site_key": _obter_turnstile_site_key(),
        "turnstile_ativo": bool(_obter_turnstile_site_key() and _obter_turnstile_secret_key()),
    })


@app.route("/api/admin/seguranca/2fa/ativar", methods=["POST"])
def api_admin_2fa_ativar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    segredo = str(data.get("segredo") or "").strip().upper()
    codigo = str(data.get("codigo") or "").strip()
    if not segredo or not verificar_codigo_totp(segredo, codigo):
        return json_response({"ok": False, "erro": "Código de 6 dígitos inválido. Confira o relógio do celular e tente de novo."}, status_code=400)
    brain.config["totp_segredo"] = segredo
    brain.config["totp_ativo"] = True
    brain.save_config()
    return json_response({"ok": True, "totp_ativo": True, "mensagem": "2FA ativado com sucesso!"})


@app.route("/api/admin/seguranca/2fa/desativar", methods=["POST"])
def api_admin_2fa_desativar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    brain.config["totp_ativo"] = False
    brain.config["totp_segredo"] = ""
    brain.save_config()
    return json_response({"ok": True, "totp_ativo": False, "mensagem": "2FA desativado."})


@app.route("/api/admin/seguranca/turnstile", methods=["POST"])
def api_admin_turnstile_salvar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    site_k = str(data.get("site_key") or "").strip()[:120]
    secret_k = str(data.get("secret_key") or "").strip()[:160]
    brain.config["turnstile_site_key"] = site_k
    if secret_k or not site_k:
        brain.config["turnstile_secret_key"] = secret_k
    brain.save_config()
    return json_response({
        "ok": True,
        "turnstile_ativo": bool(_obter_turnstile_site_key() and _obter_turnstile_secret_key()),
        "mensagem": "Cloudflare Turnstile salvo!" if site_k else "Cloudflare Turnstile removido.",
    })


@app.route("/api/admin/pin/definir", methods=["POST"])
@app.route("/api/parental/change-pin", methods=["POST"])
def api_pin_definir(request: Request):
    """Permite aos pais autenticados definir ou trocar o PIN de segurança."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    novo_pin = str(data.get("pin", "")).strip()
    if not re.fullmatch(r"[0-9]{4,8}", novo_pin):  # 8 é o que cabe na tela de PIN do celular
        return json_response({"ok": False, "erro": "O PIN precisa ter de 4 a 8 números."}, status_code=400)
    if novo_pin == "1234":
        return json_response({"ok": False, "erro": "1234 é o PIN de fábrica, todo mundo conhece. Escolha outro."}, status_code=400)
    brain.config["parental_pin"] = novo_pin
    brain.save_config()
    sincronizar_quota_epoca("update_parental_pin", 3)
    return _dar_sessao_dos_pais(json_response({
        "ok": True,
        "mensagem": "PIN salvo. Os outros aparelhos vão pedir o PIN novo.",
        "tem_senha_rede_exclusiva": _tem_senha_rede_exclusiva(),
    }))


@app.route("/api/estatisticas/fala", methods=["GET"])
def api_estatisticas_fala(request: Request):
    """Palavras treinadas nos jogos de falar (cada uma credita "Treino de Dicção: palavra"), hoje e no total."""
    try:
        registro = db.consultar_um(
            """
            SELECT COUNT(*) AS total,
                   COALESCE(SUM(date(data_hora, 'localtime') = date('now', 'localtime')), 0) AS hoje
            FROM transacoes_fichas WHERE tipo = 'GANHO' AND descricao LIKE 'Treino de Dicção:%'
            """
        ) or {}
        total_diccao = int(registro.get("total") or 0)
        hoje = int(registro.get("hoje") or 0)
    except Exception:
        falha_ignorada()
        total_diccao = hoje = 0

    return json_response({
        "ok": True,
        "total_palavras_treinadas": total_diccao,
        "palavras_hoje": hoje,
        "ultimo_alarme": REMOTE_STATE.get("ultimo_alarme_concluido"),
        "timestamp": time.time()
    })


# ==============================================================================
# AUTENTICAÇÃO REMOTA DOS PAIS
# ==============================================================================

@app.route("/api/admin/login", methods=["POST"])
def api_admin_login(request: Request):
    """Entrada dos pais por outro aparelho, com as mesmas regras da tela do PIN (senha de outros aparelhos inclusive)."""
    de_fora = _veio_de_fora_de_casa(request)
    if de_fora and _fechado_para_fora():
        return json_response({"ok": False, "criar_pin": True, "erro": TEXTO_CRIAR_PIN}, status_code=403)
    if not _verificar_rate_limit_admin(request):
        return _resposta_muitas_tentativas(request)

    data = request.json or {}
    err_ts = _verificar_turnstile_na_entrada(request, data, de_fora)
    if err_ts is not None:
        return err_ts
    tentativa = str(data.get("pin", "")).strip()
    veredito = _validar_senha_rede_segura(tentativa, eh_rede=not _is_loopback_request(request), de_fora=de_fora)

    if veredito["ok"]:
        err_2fa = _verificar_2fa_na_entrada(request, data)
        if err_2fa is not None:
            return err_2fa
        resp = Response(
            body=json.dumps({"ok": True, "mensagem": "Autenticado com sucesso!"}, ensure_ascii=False),
            status_code=200,
            headers={
                "Content-Type": "application/json; charset=utf-8",
                "X-Content-Type-Options": "nosniff",
            },
        )
        return _dar_sessao_dos_pais(resp)
    _registrar_falha_admin(request, tentativa)
    return json_response({"ok": False, "erro": "PIN de acesso incorreto."}, status_code=401)


# ==============================================================================
# CONEXÃO REMOTA: CLOUDFLARE TUNNEL
# ==============================================================================

@app.route("/api/admin/nuvem/status", methods=["GET"])
def api_nuvem_status(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(tunnel_mgr.obter_status())


@app.route("/api/admin/nuvem/configurar", methods=["POST"])
def api_nuvem_configurar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    dominio = str(data.get("dominio", "")).strip()
    token_api = str(data.get("token_api", "") or data.get("token", "")).strip()  # usado uma vez; não é salvo
    porta_local = int(os.environ.get("JARVIS_PORT", "8000") or 8000)
    res = tunnel_mgr.configurar_dominio(dominio, token_api, porta_local=porta_local)
    return json_response(res)


@app.route("/api/admin/nuvem/testar", methods=["POST"])
def api_nuvem_testar(request: Request):
    """Abre o endereço público de verdade e confere se quem respondeu foi este aparelho."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(tunnel_mgr.testar_endereco())


@app.route("/api/nuvem/eco", methods=["GET"])
def api_nuvem_eco(request: Request):
    """Responde o código deste aparelho: é assim que o teste do endereço sabe que chegou aqui."""
    return json_response({"eco": config_nuvem.ECO})


@app.route("/interno/cloudflared/tunnel", methods=["POST"])
def interno_cloudflared_link_gratis(request: Request):
    """Ponte só para o cloudflared do próprio aparelho (no Android ele não acha o DNS sozinho)."""
    ip = request.client_addr[0] if isinstance(request.client_addr, (list, tuple)) and request.client_addr else request.client_addr
    if str(ip or "") not in ("127.0.0.1", "::1") or _veio_de_fora_de_casa(request):
        return json_response({"success": False}, status_code=403)
    status, corpo = config_nuvem.repassar_pedido_link_gratis(request.body or b"", request.headers.get("User-Agent", ""))
    return Response(body=corpo, status_code=status, headers={"Content-Type": "application/json"})


@app.route("/api/admin/nuvem/iniciar_rapido", methods=["POST"])
def api_nuvem_iniciar_rapido(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    porta_local = int(os.environ.get("JARVIS_PORT", "8000") or 8000)
    return json_response(tunnel_mgr.iniciar_tunnel_rapido(porta_local=porta_local))


@app.route("/api/admin/nuvem/iniciar", methods=["POST"])
def api_nuvem_iniciar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(tunnel_mgr.iniciar_tunnel_dominio())


@app.route("/api/admin/nuvem/parar", methods=["POST"])
def api_nuvem_parar(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(tunnel_mgr.parar_tunnel())


# ==============================================================================
# CONTROLE DE HARDWARE (antiX Linux / Hardware Real)
# ==============================================================================

@app.route("/api/admin/hardware/wifi/status", methods=["GET"])
def api_hardware_wifi_status(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response({
        "ok": True,
        "rede_conectada": hardware_mgr.obter_rede_wifi_conectada()
    })


@app.route("/api/admin/hardware/wifi/scan", methods=["GET"])
def api_hardware_wifi_scan(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    status_con = hardware_mgr.obter_rede_wifi_conectada()
    lista_redes = hardware_mgr.escanear_wifi()
    return json_response({
        "ok": True,
        "rede_conectada": status_con,
        "redes": lista_redes,
        "total": len(lista_redes)
    })


@app.route("/api/admin/hardware/wifi/connect", methods=["POST"])
def api_hardware_wifi_connect(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    ssid = str(data.get("ssid", "")).strip()
    senha = str(data.get("senha", "")).strip()
    return json_response(hardware_mgr.conectar_wifi(ssid, senha))


@app.route("/api/admin/hardware/volume", methods=["GET", "POST"])
def api_hardware_volume(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    if request.method == "POST":
        data = request.json or {}
        if "volume" in data:
            return json_response(hardware_mgr.ajustar_volume(data["volume"]))
        elif "mute" in data or "toggle" in data:
            return json_response(hardware_mgr.alternar_mute())
    return json_response(hardware_mgr.obter_volume_atual())


@app.route("/api/admin/hardware/brilho", methods=["GET", "POST"])
def api_hardware_brilho(request: Request):
    """Celular: {nivel: 5–100} ou {automatico: true}, vale no aparelho inteiro. Computador: {brilho: 0.2–1.0}."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    if request.method != "POST":
        return json_response(hardware_mgr.obter_brilho())
    data = request.json or {}
    if data.get("automatico") is True:
        return json_response(hardware_mgr.definir_brilho_celular(automatico=True))
    try:
        if "nivel" in data:
            return json_response(hardware_mgr.definir_brilho_celular(int(data["nivel"])))
        return json_response(hardware_mgr.ajustar_brilho(float(data.get("brilho", 1.0))))
    except (TypeError, ValueError):
        return json_response({"ok": False, "sucesso": False, "erro": "Escolha um brilho de 5 a 100."}, status_code=400)


@app.route("/api/admin/hardware/energia", methods=["POST"])
def api_hardware_energia(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    acao = str(data.get("acao", "")).lower()
    if acao == "reboot" or acao == "reiniciar":
        return json_response(hardware_mgr.reiniciar_netbook())
    elif acao == "shutdown" or acao == "desligar":
        return json_response(hardware_mgr.desligar_netbook())
    return json_response({"sucesso": False, "erro": "Ação inválida."})


@app.route("/api/admin/hardware/filtro_luz", methods=["POST"])
def api_hardware_filtro_luz(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    ativar = bool(data.get("ativar", True))
    return json_response(hardware_mgr.aplicar_filtro_luz_noturna(ativar))


@app.route("/api/admin/hardware/manutencao", methods=["POST"])
def api_hardware_manutencao(request: Request):
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response(hardware_mgr.liberar_modo_kiosk())


# ==============================================================================
# PILAR 1: MISSÕES DE ROTINA & HÁBITOS
# ==============================================================================

@app.route("/api/missoes", methods=["GET"])
def api_missoes_kiosk(request: Request):
    """Lista missões ativas e status de hoje para o Kiosk da criança."""
    return json_response({
        "ok": True,
        "missoes": listar_missoes_rotina(),
        "missao_bloqueante": obter_missao_bloqueante_hoje(),
    })


@app.route("/api/missoes/cumprir", methods=["POST"])
def api_missoes_cumprir(request: Request):
    """
    Criança avisa no Kiosk que realizou uma missão -> entra em aguardando aprovação dos pais
    e dispara notificação para o app Nobi Pais.
    Somente pais autenticados (ou via /api/admin/missoes/aprovar) podem concluir e liberar tela/moedas.
    """
    data = request.json or {}
    missao_id = data.get("missao_id") or data.get("id")
    if not missao_id:
        return json_response({"ok": False, "erro": "ID da missão não informado."}, status_code=400)

    if data.get("aprovado_pelos_pais") is True and esta_autenticado_admin(request):
        res = cumprir_missao_rotina(int(missao_id))
        if res.get("ok"):
            _disparar_alerta_overlay(
                "🎉 Missão Aprovada!",
                f"Parabéns! +{res.get('recompensa', 0)} moedas no seu cofre!",
                cor="#22c55e",
                tipo="missao_aprovada",
            )
        return json_response(res)

    resultado = sinalizar_missao_crianca(int(missao_id))
    if resultado.get("ok"):
        titulo = resultado.get("titulo") or "Missão"
        trava_txt = " (🔒 tela travada aguardando liberação)" if resultado.get("trava_tela") else ""
        try:
            eventos_mgr.registrar(
                "MISSAO_AGUARDANDO",
                f"⏳ Missão feita: {titulo}",
                f"{brain.name} avisou que terminou '{titulo}'{trava_txt}. Aprove no Painel dos Pais!",
                aba_destino="missoes",
                dados={"missao_id": int(missao_id), "trava_tela": bool(resultado.get("trava_tela"))},
            )
        except Exception:
            falha_ignorada()
    return json_response(resultado)


@app.route("/api/admin/missoes/aprovar", methods=["POST"])
def api_admin_missoes_aprovar(request: Request):
    """Pais confirmam que a criança cumpriu a missão, creditando moedas e destravando a tela."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    missao_id = data.get("missao_id") or data.get("id")
    if not missao_id:
        return json_response({"ok": False, "erro": "ID da missão obrigatório."}, status_code=400)
    res = cumprir_missao_rotina(int(missao_id))
    if res.get("ok"):
        msg = f"Parabéns! Você ganhou +{res.get('recompensa', 0)} moedas!"
        if res.get("liberou_tela"):
            msg = f"Tela liberada! Você ganhou +{res.get('recompensa', 0)} moedas!"
        _disparar_alerta_overlay(
            "🎉 Missão Confirmada!",
            msg,
            cor="#22c55e",
            tipo="missao_aprovada",
        )
    res["missoes"] = listar_missoes_rotina()
    res["missao_bloqueante"] = obter_missao_bloqueante_hoje()
    return json_response(res)


@app.route("/api/admin/missoes/reabrir", methods=["POST"])
def api_admin_missoes_reabrir(request: Request):
    """Pais devolvem uma missão para 'pendente' caso a criança ainda não tenha cumprido."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    missao_id = data.get("missao_id") or data.get("id")
    if not missao_id:
        return json_response({"ok": False, "erro": "ID da missão obrigatório."}, status_code=400)
    res = reabrir_missao_rotina(int(missao_id))
    return json_response({
        "ok": bool(res.get("ok")) if isinstance(res, dict) else bool(res),
        "missoes": listar_missoes_rotina(),
        "missao_bloqueante": obter_missao_bloqueante_hoje(),
    })


@app.route("/api/admin/missoes/trava", methods=["POST"])
def api_admin_missoes_trava(request: Request):
    """Pais escolhem se uma missão trava a tela do aparelho até ser aprovada."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    missao_id = data.get("missao_id") or data.get("id")
    if not missao_id:
        return json_response({"ok": False, "erro": "ID da missão obrigatório."}, status_code=400)
    trava = bool(data.get("trava_tela", False))
    ok = definir_trava_missao_rotina(int(missao_id), trava)
    return json_response({
        "ok": ok,
        "trava_tela": trava,
        "missoes": listar_missoes_rotina(),
        "missao_bloqueante": obter_missao_bloqueante_hoje(),
    })


@app.route("/api/missoes/limpar", methods=["POST"])
def api_missoes_limpar(request: Request):
    """Limpa as missões cumpridas de hoje (ou todas) para reiniciar o ciclo do Quartel-General."""
    data = request.json or {}
    modo = data.get("modo", "hoje")
    # apagar o histórico de todos os dias é só com os pais
    if modo == "todas" and not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
    qtd = limpar_missoes_cumpridas("todas" if modo == "todas" else None)
    return json_response({
        "ok": True,
        "limpas": qtd,
        "mensagem": "Quartel-general de missões limpo e pronto para novas conquistas!",
        "missoes": listar_missoes_rotina()
    })


@app.route("/api/admin/missoes", methods=["GET", "POST"])
def api_admin_missoes(request: Request):
    """Gerenciamento de missões de rotina pelo painel dos pais."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    if request.method == "POST":
        data = request.json or {}
        titulo = str(data.get("titulo", "")).strip()
        descricao = str(data.get("descricao", "")).strip()
        recompensa = int(data.get("recompensa_moedas", 5))
        icone = str(data.get("icone", "⭐")).strip()
        categoria = str(data.get("categoria", "Geral")).strip()
        trava_tela = bool(data.get("trava_tela", False))
        if not titulo:
            return json_response({"ok": False, "erro": "Título da missão obrigatório."}, status_code=400)
        missoes_atuais = listar_missoes_rotina()
        ok_qtd, msg_qtd = planos_assinatura.plano_permite(
            brain.config, "nova_missao", quantidade_atual=len(missoes_atuais)
        )
        if not ok_qtd:
            return json_response(
                {"ok": False, "upgrade_required": True, "recurso": "missoes_ilimitadas", "erro": msg_qtd},
                status_code=402,
            )
        if trava_tela:
            ok_trava, msg_trava = planos_assinatura.plano_permite(brain.config, "travar_tela_missao")
            if not ok_trava:
                return json_response(
                    {"ok": False, "upgrade_required": True, "recurso": "travar_tela_missao", "erro": msg_trava},
                    status_code=402,
                )
        novo_id = adicionar_missao_rotina(titulo, descricao, recompensa, icone, categoria, trava_tela=trava_tela)
        registrar_atividade_linha_tempo("missao", f"Papai/Mamãe adicionou nova missão: {titulo}", f"Recompensa: +{recompensa} moedas", icone)
        if trava_tela:
            _disparar_alerta_overlay(
                "🔒 Missão Obrigatória dos Pais!",
                f"{icone} {titulo} — faça e peça para papai ou mamãe liberar!",
                cor="#f59e0b",
                tipo="missao_trava",
            )
        else:
            _disparar_alerta_overlay(
                "🎯 Nova Tarefa dos Pais!",
                f"{icone} {titulo} (+{recompensa} moedas)",
                cor="#38bdf8",
                tipo="missao_nova",
            )
        try:
            from java import jclass  # type: ignore
            jclass("br.com.jarviskids.os.AndroidBridge").exibirTarefaImediata(
                str(novo_id), str(titulo), str(descricao or ""), bool(trava_tela)
            )
        except Exception:
            falha_ignorada()
        return json_response({
            "ok": True,
            "id": novo_id,
            "trava_tela": trava_tela,
            "mensagem": "Missão criada com sucesso!",
        })
    return json_response({
        "ok": True,
        "missoes": listar_missoes_rotina(),
        "missao_bloqueante": obter_missao_bloqueante_hoje(),
    })


@app.route("/api/admin/missoes/limpar", methods=["POST"])
def api_admin_missoes_limpar(request: Request):
    """Permite aos pais limpar/reiniciar todas as missões cumpridas."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    modo = data.get("modo", "hoje")
    qtd = limpar_missoes_cumpridas("todas" if modo == "todas" else None)
    return json_response({"ok": True, "limpas": qtd, "missoes": listar_missoes_rotina()})


@app.route("/api/admin/missoes/<id>", methods=["DELETE"])
def api_admin_missoes_delete(request: Request, id: str):
    """Exclui uma missão de rotina."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    sucesso = excluir_missao_rotina(int(id))
    return json_response({"ok": sucesso})


# ==============================================================================
# PLANOS FREEMIUM / PAIS PRO + LICENÇA OFFLINE + RESUMO WHATSAPP
# ==============================================================================

@app.route("/api/admin/plano", methods=["GET"])
def api_admin_plano_status(request: Request):
    """Retorna estado do plano (free/trial/pro), limites, preços e config WhatsApp."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    cfg_atualizado = planos_assinatura.garantir_estado_plano_inicial(brain.config)
    if cfg_atualizado.get("plano_assinatura") != brain.config.get("plano_assinatura"):
        brain.config.update(cfg_atualizado)
        brain.save_config()
    estado = planos_assinatura.resolver_estado_plano(brain.config)
    return json_response({
        "ok": True,
        "plano": estado,
        "whatsapp_pais_numero": str(brain.config.get("whatsapp_pais_numero") or ""),
        "whatsapp_bridge_webhook": str(brain.config.get("whatsapp_bridge_webhook") or ""),
    })


@app.route("/api/admin/plano/iniciar_trial", methods=["POST"])
def api_admin_plano_iniciar_trial(request: Request):
    """Ativa o teste grátis de 7 dias (1 vez por instalação, sem cartão)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    if brain.config.get("plano_trial_usado") and brain.config.get("plano_assinatura") != "trial":
        return json_response(
            {"ok": False, "erro": "O período de 7 dias grátis já foi utilizado neste aparelho."},
            status_code=400,
        )
    agora = planos_assinatura._agora_utc()
    fim = agora + planos_assinatura.datetime.timedelta(days=planos_assinatura.TRIAL_DIAS_PADRAO)
    brain.config["plano_assinatura"] = "trial"
    brain.config["plano_trial_inicio"] = agora.isoformat()
    brain.config["plano_trial_fim"] = fim.isoformat()
    brain.config["plano_trial_usado"] = True
    brain.save_config()
    return json_response({
        "ok": True,
        "mensagem": "Teste grátis de 7 dias do Pais PRO ativado!",
        "plano": planos_assinatura.resolver_estado_plano(brain.config),
    })


@app.route("/api/admin/plano/ativar_licenca", methods=["POST"])
def api_admin_plano_ativar_licenca(request: Request):
    """Ativa uma licença Pais PRO assinada (validável 100% offline)."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    codigo = str(data.get("codigo") or "").strip()
    ok, info = planos_assinatura.validar_codigo_licenca(codigo)
    if not ok:
        return json_response({"ok": False, "erro": info.get("erro", "Licença inválida.")}, status_code=400)
    brain.config["plano_assinatura"] = info.get("plano", "pro")
    brain.config["plano_email"] = info.get("email", "")
    brain.config["plano_pro_expira_em"] = f"{info.get('expira_em')}T23:59:59+00:00"
    brain.config["plano_licenca_token"] = codigo
    brain.save_config()
    if info.get("vitalicia_dev"):
        msg_ok = "Licença Vitalícia Pais PRO (Família do Criador) ativada!"
    elif info.get("plano") == "escola":
        msg_ok = (
            f"🏫 Licença Escolar ativada para {info.get('nome_escola')} "
            f"(até {info.get('max_alunos')} alunos) até {info.get('expira_em')}!"
        )
    elif info.get("vitalicia"):
        msg_ok = "Licença Vitalícia Pais PRO ativada! Pago uma vez, vale para sempre."
    else:
        msg_ok = f"Licença Pais PRO ativada até {info.get('expira_em')}!"
    return json_response({
        "ok": True,
        "mensagem": msg_ok,
        "plano": planos_assinatura.resolver_estado_plano(brain.config),
    })


@app.route("/api/admin/plano/sincronizar_play", methods=["POST"])
def api_admin_plano_sincronizar_play(request: Request):
    """Sincroniza assinatura confirmada pelo Google Play Billing no app Nobi Pais."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    pro_ativo = bool(data.get("pro_ativo", False))
    token = str(data.get("purchase_token") or "").strip()
    produto = str(data.get("produto_ativo") or "").strip()[:80]
    order_id = str(data.get("order_id") or "").strip()[:80]

    if pro_ativo:
        # Só libera com recibo assinado pela Google (antes bastava mandar pro_ativo=true)
        ok_recibo, erro_recibo = planos_assinatura.verificar_recibo_play(
            str(data.get("recibo_json") or ""), str(data.get("recibo_assinatura") or ""),
            produto_esperado=produto, token_esperado=token)
        if not ok_recibo:
            return json_response({
                "ok": False,
                "erro": erro_recibo,
                "plano": planos_assinatura.resolver_estado_plano(brain.config),
            }, status_code=400)

    if pro_ativo and len(token) >= 16:
        agora = planos_assinatura._agora_utc()
        # Janela renovável offline entre conexões do Nobi Pais (o vitalício aceita mais tempo sem conferir;
        # se a compra for reembolsada, a Google Play deixa de confirmar e a janela acaba)
        dias = (planos_assinatura.PLAY_JANELA_DIAS_VITALICIO if produto == planos_assinatura.PRODUTO_PLAY_VITALICIO
                else planos_assinatura.PLAY_JANELA_DIAS_ASSINATURA)
        exp = agora + planos_assinatura.datetime.timedelta(days=dias)
        brain.config["plano_play_billing_ativo"] = True
        brain.config["plano_play_purchase_token"] = token[:256]
        brain.config["plano_play_product_id"] = produto
        brain.config["plano_play_order_id"] = order_id
        brain.config["plano_play_expira_em"] = exp.isoformat()
        brain.save_config()
    elif not pro_ativo and brain.config.get("plano_play_billing_ativo"):
        brain.config["plano_play_billing_ativo"] = False
        brain.config["plano_play_purchase_token"] = ""
        brain.save_config()

    return json_response({
        "ok": True,
        "plano": planos_assinatura.resolver_estado_plano(brain.config),
    })


@app.route("/api/admin/plano/whatsapp_config", methods=["POST"])
def api_admin_plano_whatsapp_config(request: Request):
    """Salva o número do WhatsApp dos pais e webhook opcional da ponte WhatsApp."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    numero = str(data.get("whatsapp_pais_numero") or "").strip()[:30]
    webhook = str(data.get("whatsapp_bridge_webhook") or "").strip()[:300]
    if webhook and not (webhook.startswith("http://") or webhook.startswith("https://")):
        return json_response({"ok": False, "erro": "O endereço de envio precisa começar com http:// ou https://"}, status_code=400)
    brain.config["whatsapp_pais_numero"] = numero
    brain.config["whatsapp_bridge_webhook"] = webhook
    brain.save_config()
    return json_response({"ok": True, "mensagem": "Configuração de WhatsApp salva!"})


def _numeros_do_periodo(dias: int) -> Dict[str, int]:
    """O que a criança fez de verdade hoje (dias=1) ou nos últimos `dias`, contando hoje."""
    desde = (datetime.now().date() - timedelta(days=max(1, dias) - 1)).isoformat()
    missoes = db.consultar_um("SELECT COUNT(*) AS n FROM missoes_cumpridas WHERE data_dia >= ?;", (desde,)) or {}
    midia = db.consultar_um(
        "SELECT COALESCE(SUM(segundos_assistidos), 0) AS seg, COALESCE(SUM(livros_lidos), 0) AS livros "
        "FROM uso_tempo_midia WHERE data_iso >= ?;", (desde,)) or {}
    moedas = db.consultar_um(  # data_hora é guardada na hora de Londres; o dia é o da casa
        "SELECT COALESCE(SUM(quantidade), 0) AS n FROM transacoes_fichas "
        "WHERE tipo = 'GANHO' AND date(data_hora, 'localtime') >= ?;", (desde,)) or {}
    return {
        "missoes": int(missoes.get("n") or 0),
        "livros": int(midia.get("livros") or 0),
        "minutos": int(midia.get("seg") or 0) // 60,
        "moedas": int(moedas.get("n") or 0),
    }


def _montar_resumo_whatsapp_atual(periodo: str = "diario", numero_override: str = "") -> dict:
    semanal = periodo == "semanal"
    feito = _numeros_do_periodo(7 if semanal else 1)
    perm = {} if semanal else (media_mgr.check_permission() or {})
    numero = str(numero_override or brain.config.get("whatsapp_pais_numero") or "").strip()
    return planos_assinatura.montar_resumo_whatsapp(
        nome_crianca=brain.name,
        estrelas=token_mgr.obter_saldo(),
        livros_lidos=feito["livros"],
        missoes=listar_missoes_rotina(),
        minutos_desenho_restantes=int(perm.get("remaining_sec") or 0) // 60 if perm.get("allowed") else 0,
        periodo=periodo,
        numero_whatsapp=numero,
        missoes_feitas=feito["missoes"],
        moedas_ganhas=feito["moedas"],
        minutos_assistidos=feito["minutos"],
        ia_no_aparelho=brain.provider not in brain.PROVEDORES_NUVEM and not brain.config.get("ia_nuvem_consentimento"),
    )


@app.route("/api/admin/resumo_whatsapp", methods=["GET"])
def api_admin_resumo_whatsapp(request: Request):
    """Gera o resumo diário ou semanal formatado para WhatsApp dos pais."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    ok_wpp, msg_wpp = planos_assinatura.plano_permite(brain.config, "resumo_whatsapp")
    if not ok_wpp:
        return json_response(
            {"ok": False, "upgrade_required": True, "recurso": "resumo_whatsapp", "erro": msg_wpp},
            status_code=402,
        )
    periodo = str(request.args.get("periodo", "diario")).strip().lower()
    resumo = _montar_resumo_whatsapp_atual(periodo=periodo)
    return json_response({"ok": True, "resumo": resumo})


@app.route("/api/admin/resumo_whatsapp/enviar", methods=["POST"])
def api_admin_resumo_whatsapp_enviar(request: Request):
    """Dispara o resumo para o webhook da ponte WhatsApp configurada pelos pais."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    ok_wpp, msg_wpp = planos_assinatura.plano_permite(brain.config, "resumo_whatsapp")
    if not ok_wpp:
        return json_response(
            {"ok": False, "upgrade_required": True, "recurso": "resumo_whatsapp", "erro": msg_wpp},
            status_code=402,
        )
    data = request.json or {}
    periodo = str(data.get("periodo", "diario")).strip().lower()
    webhook = str(data.get("webhook") or brain.config.get("whatsapp_bridge_webhook") or "").strip()
    numero = str(data.get("numero") or brain.config.get("whatsapp_pais_numero") or "").strip()
    resumo = _montar_resumo_whatsapp_atual(periodo=periodo, numero_override=numero)
    if not webhook:
        return json_response({
            "ok": True,
            "enviado_webhook": False,
            "resumo": resumo,
            "mensagem": "Resumo pronto. Toque em Abrir no WhatsApp para enviar.",
        })
    try:
        req = urllib.request.Request(
            webhook,
            data=json.dumps({"numero": numero, "mensagem": resumo["texto"], "periodo": resumo["periodo"]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            status_http = getattr(resp, "status", 200)
        return json_response({
            "ok": True,
            "enviado_webhook": 200 <= status_http < 300,
            "status_http": status_http,
            "resumo": resumo,
            "mensagem": "Resumo enviado.",
        })
    except Exception as exc:
        return json_response({
            "ok": False,
            "enviado_webhook": False,
            "resumo": resumo,
            "erro": f"O endereço de envio automático não respondeu ({exc}).",
        }, status_code=502)


# ==============================================================================
# TELEMETRIA DO BLOQUEADOR DE ANÚNCIOS (CELULAR DA CRIANÇA -> PAINEL DOS PAIS)
# ==============================================================================

ADBLOCK_ANDROID_STATUS: Dict[str, Any] = {
    "reportado": False,
    "webview_ativo": True,
    "bloqueados": 0,
    "dns_ativo": False,
    "dns_host": "",
    "suporta_dns_privado": True,
}


@app.route("/api/android/adblock_status", methods=["POST"])
def api_android_adblock_status(request: Request):
    """Recebe do APK Android da criança o estado real do AdBlock WebView + DNS Privado."""
    data = request.json or {}
    ADBLOCK_ANDROID_STATUS.update({
        "reportado": True,
        "webview_ativo": bool(data.get("webview_ativo", True)),
        "bloqueados": int(data.get("bloqueados", 0) or 0),
        "dns_ativo": bool(data.get("dns_ativo", False)),
        "dns_host": str(data.get("dns_host") or "").strip()[:120],
        "suporta_dns_privado": bool(data.get("suporta_dns_privado", True)),
    })
    return json_response({"ok": True})


@app.route("/api/admin/adblock_status", methods=["GET"])
def api_admin_adblock_status(request: Request):
    """Permite ao Painel dos Pais remoto consultar se o bloqueador de anúncios está ativo no celular da criança."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response({"ok": True, "status": dict(ADBLOCK_ANDROID_STATUS)})


@app.route("/api/android/tarefa_ativa", methods=["GET"])
def api_android_tarefa_ativa(request: Request):
    """Endpoint ultraleve consultado pelo serviço Android para exibir tarefas e pausa acima de qualquer app aberto."""
    pausada = bool(REMOTE_STATE.get("paused", False))
    msg_pausa = str(REMOTE_STATE.get("pause_message") or "")
    bloq = obter_missao_bloqueante_hoje()
    if bloq:
        return json_response({
            "ok": True,
            "ativa": True,
            "trava_tela": True,
            "tela_pausada": pausada,
            "mensagem_pausa": msg_pausa,
            "id": str(bloq.get("id", "")),
            "titulo": str(bloq.get("titulo") or "Tarefa Obrigatória"),
            "descricao": str(bloq.get("descricao") or ""),
            "icone": str(bloq.get("icone") or "🔒"),
        })
    pendentes = [m for m in listar_missoes_rotina() if not m.get("cumprida") and not m.get("aguardando_aprovacao")]
    if pendentes:
        m = pendentes[0]
        return json_response({
            "ok": True,
            "ativa": True,
            "trava_tela": False,
            "tela_pausada": pausada,
            "mensagem_pausa": msg_pausa,
            "id": str(m.get("id", "")),
            "titulo": str(m.get("titulo") or "Tarefa dos Pais"),
            "descricao": str(m.get("descricao") or ""),
            "icone": str(m.get("icone") or "🎯"),
        })
    return json_response({
        "ok": True,
        "ativa": False,
        "trava_tela": False,
        "tela_pausada": pausada,
        "mensagem_pausa": msg_pausa,
    })


# ==============================================================================
# PILAR 2: GALERIA DE ARTE DA LOUSA NEON
# ==============================================================================

@app.route("/api/arte/salvar", methods=["POST"])
def api_arte_salvar(request: Request):
    """Salva um desenho feito pelo Estrela na Lousa Neon para os pais verem."""
    data = request.json or {}
    imagem = data.get("imagem") or data.get("imagem_base64")
    titulo = data.get("titulo", "Desenho Lousa Neon")
    if not imagem:
        return json_response({"ok": False, "erro": "Nenhuma imagem recebida."}, status_code=400)
    resultado = salvar_desenho_arte(imagem, titulo)
    if isinstance(resultado, dict) and resultado.get("ok"):
        try:
            eventos_mgr.registrar(
                "DESENHO_SALVO",
                "🎨 Nova obra de arte!",
                f"{brain.name} salvou um novo desenho: {titulo}",
                aba_destino="arte",
                dados={"titulo": titulo},
            )
        except Exception:
            falha_ignorada()
    return json_response(resultado)


@app.route("/api/ia/classificar_desenho", methods=["POST"])
def api_ia_classificar_desenho(request: Request):
    """Classifica o desenho feito na Lousa Neon pelo Estrela com IA de borda ultraleve."""
    try:
        from ai_edge_engine import edge_engine
        data = request.json or {}
        imagem = data.get("imagem") or data.get("imagem_base64")
        resultado = edge_engine.classificar_desenho_base64(imagem)
        return json_response(resultado)
    except Exception as e:
        registrar_log("ERRO", "ia_edge", f"Erro ao classificar desenho: {e}")
        return json_response({"ok": False, "erro": "Não foi possível classificar o desenho agora."}, status_code=500)


@app.route("/api/ia/status", methods=["GET"])
def api_ia_status(request: Request):
    """Retorna o status do motor de inteligência artificial de borda (TFLite/Edge + llama.cpp)."""
    try:
        edge_engine = brain.sync_edge_llama_config()
        return json_response(edge_engine.obter_status())
    except Exception as e:
        registrar_log("ERRO", "ia_edge", f"Erro ao consultar status da IA local: {e}")
        return json_response({"ok": False, "erro": "Erro interno ao consultar motor local."}, status_code=500)


@app.route("/api/edge/pausar_llama", methods=["POST"])
def api_edge_pausar_llama(request: Request):
    """Pausa o llama-server local antes de abrir YouTube Kids/Netflix/apps para preservar RAM na MIUI."""
    if not (_is_loopback_request(request) or esta_autenticado_admin(request)):
        return json_response({"ok": False, "erro": "Permitido apenas localmente ou para pais."}, status_code=403)
    try:
        from ai_edge_engine import edge_engine
        res = edge_engine.pausar_llama_para_app_externo()
        return json_response({"ok": True, **res})
    except Exception as e:
        return json_response({"ok": False, "erro": str(e)}, status_code=500)


@app.route("/api/edge/retomar_llama", methods=["POST"])
def api_edge_retomar_llama(request: Request):
    """Reativa o llama-server sob demanda ao voltar para Nobi."""
    if not (_is_loopback_request(request) or esta_autenticado_admin(request)):
        return json_response({"ok": False, "erro": "Permitido apenas localmente ou para pais."}, status_code=403)
    try:
        from ai_edge_engine import edge_engine
        res = edge_engine.retomar_llama_sob_demanda()
        return json_response({"ok": True, **res})
    except Exception as e:
        return json_response({"ok": False, "erro": str(e)}, status_code=500)


@app.route("/api/edge/llama/status", methods=["GET"])
def api_edge_llama_status(request: Request):
    """Status ao vivo do llama.cpp / modelos .gguf no aparelho da criança."""
    if not (_is_loopback_request(request) or esta_autenticado_admin(request)):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    try:
        edge_engine = brain.sync_edge_llama_config()
        return json_response(edge_engine.obter_status())
    except Exception as e:
        return json_response({"ok": False, "erro": str(e)}, status_code=500)


@app.route("/api/edge/llama/baixar_modelo", methods=["POST"])
def api_edge_llama_baixar_modelo(request: Request):
    """Inicia download do modelo .gguf diretamente no celular da criança."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    data = request.json or {}
    modelo = str(data.get("modelo", "")).strip()
    try:
        if modelo:
            brain.config["llama_local_model"] = modelo
            brain.save_config()
        edge_engine = brain.sync_edge_llama_config()
        res = edge_engine.iniciar_download_modelo_gguf(modelo)
        return json_response(res)
    except Exception as e:
        return json_response({"ok": False, "erro": str(e)}, status_code=500)


@app.route("/api/admin/arte", methods=["GET"])
def api_admin_arte_listar(request: Request):
    """Lista as obras da galeria de arte para os pais."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response({"ok": True, "galeria": listar_galeria_arte()})


@app.route("/api/admin/arte/<id>", methods=["DELETE"])
def api_admin_arte_delete(request: Request, id: str):
    """Exclui uma obra da galeria de arte."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    return json_response({"ok": excluir_desenho_arte(int(id))})


# ==============================================================================
# PILAR 4: LINHA DO TEMPO DIÁRIA DE ATIVIDADES
# ==============================================================================

@app.route("/api/admin/linha_tempo", methods=["GET"])
def api_admin_linha_tempo(request: Request):
    """Retorna os eventos da linha do tempo do dia de hoje para os pais."""
    if not esta_autenticado_admin(request):
        return json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
    dia = request.args.get("data")
    eventos = listar_linha_tempo(dia)
    return json_response({"ok": True, "eventos": eventos})


@app.route("/api/atividades/registrar", methods=["POST"])
def api_atividades_registrar(request: Request):
    """Registra uma atividade do dia para acompanhamento dos pais."""
    data = request.json or {}
    tipo = data.get("tipo", "atividade")
    titulo = data.get("titulo", "Atividade realizada")
    descricao = data.get("descricao", "")
    icone = data.get("icone", "🌟")
    registrar_atividade_linha_tempo(tipo, titulo, descricao, icone)
    return json_response({"ok": True})


# ==============================================================================
# GAMIFICAÇÃO: DESCOBRE O SOM
# ==============================================================================

@app.route("/api/cognicao/descobre_som/novo", methods=["GET"])
def api_descobre_som_novo(request: Request):
    """Gera uma rodada do jogo didático Descobre o Som com áudios reais."""
    return json_response(cognition_mgr.obter_desafio_descobre_som())


@app.route("/api/cognicao/descobre_som/responder", methods=["POST"])
def api_descobre_som_responder(request: Request):
    """Valida a resposta do minijogo gerando confetes e moedas SQLite."""
    data = request.json or {}
    alvo_id = data.get("alvo_id")
    resposta_id = data.get("resposta_id")
    return json_response(cognition_mgr.validar_descobre_som(alvo_id, resposta_id))



# ==============================================================================
# INICIALIZAÇÃO DO SERVIDOR ULTRALEVE
# ==============================================================================

if __name__ == "__main__":
    porta = 8000
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        porta = int(sys.argv[1])
    elif os.environ.get("JARVIS_PORT", "").isdigit():
        porta = int(os.environ["JARVIS_PORT"])

    print("==============================================================================")
    print(f"[*] Nobi Kids v2.6 [Microdot Ultraleve]")
    print(f"[*] Servidor ASGI rodando em http://0.0.0.0:{porta} (Memoria < 30 MB)")
    print(f"[*] Painel dos Pais: http://{get_local_ip()}:{porta}/pais")
    print(f"[*] Banco de dados: banco_educativo.db (Modo WAL + Single-Writer Ativo)")
    print("==============================================================================")

    picokey = brain.config.get("picovoice_access_key", "").strip()
    if picokey:
        if escuta_jarvis.iniciar_escuta_segura(picokey):
            print("[*] Picovoice Porcupine ativo escutando a palavra 'Jarvis' (palavra de ativação do Porcupine)")
        else:
            print("[!] Porcupine não iniciado (usando escuta nativa no navegador)")

    tunnel_mgr.religar_se_estava_ligado()  # domínio próprio que os pais deixaram ligado
    gc.collect()
    app.run(host="0.0.0.0", port=porta, debug=False)

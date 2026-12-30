"""
Sincronização LAN (Descoberta Automática UDP sem decorar IP) e Feed de Eventos/Notificações
para o ecossistema de 2 apps:
  - App da Criança (Nobi Kids — celular/tablet/PC)
  - App dos Pais (Nobi Pais — celular Android dos pais + controlador PC)
"""

from __future__ import annotations
from registro_falhas import falha_ignorada  # noqa: E402

import json
import os
import platform
import socket
import threading
import time
from typing import Any, Callable, Dict, List, Optional

from banco_dados import db

UDP_DISCOVERY_PORT = 41234
UDP_DISCOVERY_MAGIC = b"JARVIS_KIDS_DISCOVER_V1"


def obter_ip_local_lan() -> str:
    """Detecta o IP LAN real do dispositivo na rede Wi-Fi de casa (nunca trava se offline)."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.settimeout(0.6)
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
        finally:
            s.close()
    except Exception:
        falha_ignorada()
    try:
        host_ip = socket.gethostbyname(socket.gethostname())
        if host_ip and not host_ip.startswith("127."):
            return host_ip
    except Exception:
        falha_ignorada()
    return "127.0.0.1"


def ler_versao_sistema() -> str:
    raiz = os.path.dirname(os.path.abspath(__file__))
    arq = os.path.join(raiz, "VERSION")
    try:
        with open(arq, encoding="utf-8") as f:
            return f.read().strip() or "5.0.0"
    except Exception:
        return "5.0.0"


class EventosPaisManager:
    """Persiste e entrega eventos em tempo real para o app Nobi Pais (Android e PC)."""

    def __init__(self, database=db):
        self.db = database

    def registrar(
        self,
        tipo: str,
        titulo: str,
        mensagem: str,
        aba_destino: str = "status",
        dados: Optional[Dict[str, Any]] = None,
    ) -> int:
        t = (tipo or "INFO").strip().upper()[:40]
        tit = (titulo or "Aviso de Nobi").strip()[:120]
        msg = (mensagem or "").strip()[:300]
        aba = (aba_destino or "status").strip()[:32]
        dados_json = json.dumps(dados or {}, ensure_ascii=False)[:1000]
        row_id = self.db.executar_escrita(
            """
            INSERT INTO eventos_pais (tipo, titulo, mensagem, aba_destino, dados_json, lido)
            VALUES (?, ?, ?, ?, ?, 0);
            """,
            (t, tit, msg, aba, dados_json),
        )
        # Mantém no máximo 200 eventos recentes para nunca inflar o SQLite no celular
        try:
            self.db.executar_escrita(
                "DELETE FROM eventos_pais WHERE id NOT IN (SELECT id FROM eventos_pais ORDER BY id DESC LIMIT 200);"
            )
        except Exception:
            falha_ignorada()
        return int(row_id or 0)

    def listar_desde(self, desde_id: int = 0, limite: int = 30) -> List[Dict[str, Any]]:
        lim = max(1, min(100, int(limite or 30)))
        did = max(0, int(desde_id or 0))
        # lido = 2: os pais limparam; não volta para a lista
        if did > 0:
            rows = self.db.consultar_todos(
                """
                SELECT id, tipo, titulo, mensagem, aba_destino, dados_json, lido, criado_em
                FROM eventos_pais
                WHERE id > ? AND lido < 2
                ORDER BY id ASC
                LIMIT ?;
                """,
                (did, lim),
            )
        else:
            rows = list(
                reversed(
                    self.db.consultar_todos(
                        """
                        SELECT id, tipo, titulo, mensagem, aba_destino, dados_json, lido, criado_em
                        FROM eventos_pais
                        WHERE lido < 2
                        ORDER BY id DESC
                        LIMIT ?;
                        """,
                        (lim,),
                    )
                )
            )
        saida = []
        for r in rows:
            try:
                dados = json.loads(r.get("dados_json") or "{}")
            except Exception:
                dados = {}
            saida.append(
                {
                    "id": int(r["id"]),
                    "tipo": r["tipo"],
                    "titulo": r["titulo"],
                    "mensagem": r["mensagem"],
                    "aba_destino": r.get("aba_destino") or "status",
                    "dados": dados,
                    "lido": bool(r.get("lido")),
                    "criado_em": r.get("criado_em") or "",
                }
            )
        return saida

    def ultimo_id(self) -> int:
        row = self.db.consultar_um("SELECT MAX(id) AS mx FROM eventos_pais;")
        return int((row or {}).get("mx") or 0)

    def marcar_lidos(self, ate_id: Optional[int] = None) -> bool:
        if ate_id is not None:
            self.db.executar_escrita("UPDATE eventos_pais SET lido = 1 WHERE id <= ? AND lido = 0;", (int(ate_id),))
        else:
            self.db.executar_escrita("UPDATE eventos_pais SET lido = 1 WHERE lido = 0;")
        return True

    def limpar(self, ate_id: Optional[int] = None) -> bool:
        """Tira os avisos da lista do Painel. Não apaga a linha: a numeração precisa continuar para o app Nobi Pais."""
        if ate_id is not None:
            self.db.executar_escrita("UPDATE eventos_pais SET lido = 2 WHERE id <= ?;", (int(ate_id),))
        else:
            self.db.executar_escrita("UPDATE eventos_pais SET lido = 2;")
        return True


class LanDiscoveryResponder:
    """
    Responde a descobertas UDP na rede Wi-Fi local (porta 41234) para que o app Nobi Pais
    (no celular dos pais ou no PC) encontre o dispositivo da criança automaticamente sem decorar IP.
    """

    def __init__(self, info_provider: Callable[[], Dict[str, Any]], porta: int = UDP_DISCOVERY_PORT):
        self._info_provider = info_provider
        self._porta = int(porta)
        self._ativo = False
        self._sock: Optional[socket.socket] = None
        self._thread: Optional[threading.Thread] = None

    def iniciar(self) -> bool:
        if self._ativo:
            return True
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("0.0.0.0", self._porta))
            sock.settimeout(1.0)
            self._sock = sock
            self._ativo = True
            self._thread = threading.Thread(target=self._loop, daemon=True, name="JarvisLanDiscovery")
            self._thread.start()
            return True
        except Exception:
            self._ativo = False
            return False

    def parar(self) -> None:
        self._ativo = False
        if self._sock:
            try:
                self._sock.close()
            except Exception:
                falha_ignorada()
            self._sock = None

    def _loop(self) -> None:
        while self._ativo and self._sock is not None:
            try:
                data, addr = self._sock.recvfrom(512)
                if not data or not data.startswith(b"JARVIS_KIDS_DISCOVER"):
                    continue
                payload = self._info_provider()
                raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self._sock.sendto(raw, addr)
            except socket.timeout:
                continue
            except OSError:
                break
            except Exception:
                continue


def _sondar_http_sync(ip: str, porta_http: int = 8000) -> Optional[Dict[str, Any]]:
    import urllib.request

    ts = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    ts.settimeout(0.32)
    try:
        if ts.connect_ex((ip, porta_http)) != 0:
            return None
    except OSError:
        return None
    finally:
        ts.close()
    try:
        with urllib.request.urlopen(f"http://{ip}:{porta_http}/api/sync/info", timeout=0.8) as resp:
            if resp.status != 200:
                return None
            info = json.loads(resp.read().decode("utf-8", errors="ignore"))
            if isinstance(info, dict) and (info.get("app") == "jarvis-kids-os" or info.get("service") == "jarvis-kids-os"):
                info["ip"] = ip
                info["porta"] = porta_http
                info["url"] = f"http://{ip}:{porta_http}"
                info["url_lan"] = f"http://{ip}:{porta_http}"
                return info
    except Exception:
        return None
    return None


def descobrir_dispositivos_lan(timeout: float = 2.0, porta: int = UDP_DISCOVERY_PORT) -> List[Dict[str, Any]]:
    """Envia broadcast UDP (direcionado por sub-rede + global) com fallback TCP/HTTP na porta 8000."""
    encontrados: Dict[str, Dict[str, Any]] = {}
    ip_local = obter_ip_local_lan()
    alvos_lan: List[str] = []
    if ip_local and not ip_local.startswith("127."):
        partes = ip_local.split(".")
        if len(partes) == 4:
            alvos_lan.append(f"{partes[0]}.{partes[1]}.{partes[2]}.255")
    alvos_lan.append("255.255.255.255")

    def _sondar_udp(destinos: List[str], espera: float) -> None:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.settimeout(0.25)
            for destino in destinos:
                try:
                    sock.sendto(UDP_DISCOVERY_MAGIC, (destino, int(porta)))
                except Exception:
                    falha_ignorada()
            fim = time.monotonic() + max(0.25, float(espera))
            while time.monotonic() < fim:
                try:
                    data, addr = sock.recvfrom(2048)
                    info = json.loads(data.decode("utf-8", errors="ignore"))
                    if isinstance(info, dict) and (info.get("app") == "jarvis-kids-os" or info.get("service") == "jarvis-kids-os"):
                        ip = info.get("ip") or addr[0]
                        if ip == "127.0.0.1" and addr[0] != "127.0.0.1":
                            ip = addr[0]
                        porta_http = int(info.get("porta") or 8000)
                        chave = f"{ip}:{porta_http}"
                        info["ip"] = ip
                        info["porta"] = porta_http
                        info["url"] = f"http://{ip}:{porta_http}"
                        info["url_lan"] = f"http://{ip}:{porta_http}"
                        encontrados[chave] = info
                except (socket.timeout, ConnectionResetError):
                    continue
                except Exception:
                    continue
        finally:
            sock.close()

    _sondar_udp(alvos_lan, min(0.85, max(0.3, float(timeout))))
    if not encontrados:
        _sondar_udp(["127.0.0.1"], 0.35)

    # Fallback TCP/HTTP na porta 8000 quando o celular Android filtra broadcast UDP em economia de bateria
    if not encontrados and int(porta) == UDP_DISCOVERY_PORT and ip_local and not ip_local.startswith("127."):
        partes = ip_local.split(".")
        if len(partes) == 4:
            from concurrent.futures import ThreadPoolExecutor

            pref = f"{partes[0]}.{partes[1]}.{partes[2]}"
            candidatos = [f"{pref}.{h}" for h in range(1, 255) if f"{pref}.{h}" != ip_local]
            with ThreadPoolExecutor(max_workers=48) as pool:
                for item in pool.map(_sondar_http_sync, candidatos):
                    if item:
                        encontrados[f"{item['ip']}:{item['porta']}"] = item

    return list(encontrados.values())


def tipo_dispositivo_atual() -> str:
    if os.environ.get("JARVIS_ANDROID_EMBEDDED") == "1":
        return "android"
    return platform.system().lower() or "pc"

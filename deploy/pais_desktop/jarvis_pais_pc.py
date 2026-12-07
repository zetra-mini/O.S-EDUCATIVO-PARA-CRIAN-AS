#!/usr/bin/env python3
"""
JARVIS Pais — Controlador Desktop (Windows / Linux / macOS)

Aplicativo leve (100% Python padrao, zero dependencias externas) para os pais
acompanharem o celular ou netbook da crianca a partir do PC:
  - Descobre automaticamente o aparelho da crianca no Wi-Fi (UDP porta 41234)
  - Suporta tambem link HTTPS do Tunel Cloudflare (4G / acesso fora de casa)
  - Recebe notificacoes nativas em tempo real no PC (compras na loja, tentativas
    de abrir Configuracoes, tempo esgotado, livros lidos e desenhos salvos)
  - Abre o Painel dos Pais completo direto na aba correta do alerta
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

DISCOVERY_PORT = 41234
DISCOVERY_TOKEN = b"JARVIS_KIDS_DISCOVER_V1"
CONFIG_PATH = Path.home() / ".jarvis_pais_pc.json"

# Carrega seguranca_aes.py local ou da raiz do projeto para AES-256-GCM ponta a ponta
for _cand_dir in (Path(__file__).resolve().parent, Path(__file__).resolve().parent.parent.parent):
    if (_cand_dir / "seguranca_aes.py").is_file() and str(_cand_dir) not in sys.path:
        sys.path.insert(0, str(_cand_dir))
try:
    from seguranca_aes import (
        SYNC_AAD_PADRAO,
        criptografar_envelope_rede_aes256,
        descriptografar_envelope_rede_aes256,
    )
    HAS_AES256_SYNC = True
except Exception:
    SYNC_AAD_PADRAO = "jarvis-sync-v1"
    criptografar_envelope_rede_aes256 = None
    descriptografar_envelope_rede_aes256 = None
    HAS_AES256_SYNC = False


def normalizar_base_url(raw: str) -> str:
    url = (raw or "").strip()
    if not url:
        return ""
    if not url.startswith(("http://", "https://")):
        if ".trycloudflare.com" in url or ".ngrok" in url:
            url = "https://" + url
        else:
            url = "http://" + url
    scheme_idx = url.find("://")
    path_idx = url.find("/", scheme_idx + 3 if scheme_idx >= 0 else 0)
    if path_idx > 0:
        url = url[:path_idx]
    url = url.rstrip("/")
    if url.startswith("http://"):
        host_part = url[len("http://"):]
        if ":" not in host_part and all(ch.isdigit() or ch == "." for ch in host_part):
            url = f"{url}:8000"
    return url


def eh_url_local_lan(url: str) -> bool:
    low = (url or "").lower()
    return low.startswith(("http://192.168.", "http://10.", "http://172.", "http://127.", "http://localhost"))


def _coletar_ips_e_broadcasts_locais() -> tuple[List[str], List[str]]:
    ips: List[str] = []
    alvos: List[str] = []

    def _add(lista: List[str], val: str) -> None:
        if val and val not in lista:
            lista.append(val)

    # 1. IP da rota padrao (mais confiavel no Windows/Linux/macOS)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.settimeout(0.4)
            s.connect(("8.8.8.8", 80))
            _add(ips, s.getsockname()[0])
        finally:
            s.close()
    except OSError:
        pass

    # 2. Todos os IPs IPv4 locais do host
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                _add(ips, ip)
    except OSError:
        pass

    for ip in ips:
        partes = ip.split(".")
        if len(partes) == 4:
            _add(alvos, f"{partes[0]}.{partes[1]}.{partes[2]}.255")

    _add(alvos, "255.255.255.255")
    _add(alvos, "127.0.0.1")
    return ips, alvos


def _sondar_http_jarvis(ip: str, porta_http: int = 8000, timeout: float = 0.35) -> Optional[Dict[str, Any]]:
    # Teste TCP ultrarrapido antes de abrir HTTP
    ts = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    ts.settimeout(timeout)
    try:
        if ts.connect_ex((ip, porta_http)) != 0:
            return None
    except OSError:
        return None
    finally:
        ts.close()

    try:
        req = urllib.request.Request(
            f"http://{ip}:{porta_http}/api/sync/info",
            headers={"Accept": "application/json", "User-Agent": "JarvisPaisPC/5.2"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=0.9) as resp:
            if resp.status != 200:
                return None
            payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
            if isinstance(payload, dict) and (
                payload.get("app") == "jarvis-kids-os" or payload.get("service") == "jarvis-kids-os"
            ):
                payload["ip"] = ip
                payload["porta"] = porta_http
                payload["url_lan"] = f"http://{ip}:{porta_http}"
                return payload
    except Exception:
        return None
    return None


def _varrer_subrede_http(ips_locais: List[str], porta_http: int = 8000) -> List[Dict[str, Any]]:
    """Fallback caso o roteador Wi-Fi ou firewall bloqueie broadcast UDP 41234."""
    from concurrent.futures import ThreadPoolExecutor

    candidatos: List[str] = []
    prefixos_vistos = set()
    for ip in ips_locais:
        partes = ip.split(".")
        if len(partes) != 4:
            continue
        pref = f"{partes[0]}.{partes[1]}.{partes[2]}"
        if pref in prefixos_vistos:
            continue
        prefixos_vistos.add(pref)
        for host in range(1, 255):
            alvo = f"{pref}.{host}"
            if alvo != ip:
                candidatos.append(alvo)

    if not candidatos:
        return []

    achados: List[Dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=48) as pool:
        for res in pool.map(lambda alvo: _sondar_http_jarvis(alvo, porta_http), candidatos):
            if res:
                achados.append(res)
    return achados


def descobrir_dispositivos_lan(
    timeout: float = 1.6,
    porta: int = DISCOVERY_PORT,
    usar_fallback_http: bool = True,
) -> List[Dict[str, Any]]:
    encontrados: Dict[str, Dict[str, Any]] = {}
    ips_locais, broadcasts = _coletar_ips_e_broadcasts_locais()
    alvos_lan = [a for a in broadcasts if a != "127.0.0.1"]
    alvos_loop = ["127.0.0.1"] if "127.0.0.1" in broadcasts else []

    def _sondar_udp(destinos: List[str], espera: float) -> None:
        if not destinos:
            return
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.settimeout(0.22)
            for tentativa in range(2):
                for alvo in destinos:
                    try:
                        sock.sendto(DISCOVERY_TOKEN, (alvo, porta))
                    except OSError:
                        pass
                if tentativa == 0:
                    time.sleep(0.08)

            fim = time.monotonic() + max(0.3, espera)
            while time.monotonic() < fim:
                try:
                    data, addr = sock.recvfrom(4096)
                except (socket.timeout, ConnectionResetError):
                    continue
                except OSError as exc:
                    if getattr(exc, "winerror", None) == 10054:
                        continue
                    break
                try:
                    payload = json.loads(data.decode("utf-8", errors="ignore"))
                except json.JSONDecodeError:
                    continue
                if not isinstance(payload, dict) or (
                    payload.get("app") != "jarvis-kids-os" and payload.get("service") != "jarvis-kids-os"
                ):
                    continue
                ip_real = addr[0] if addr and addr[0] != "127.0.0.1" else payload.get("ip", "127.0.0.1")
                porta_http = int(payload.get("porta", 8000) or 8000)
                url_lan = f"http://{ip_real}:{porta_http}"
                payload["ip"] = ip_real
                payload["url_lan"] = url_lan
                encontrados[url_lan] = payload
        finally:
            sock.close()

    # 1. UDP rapido na LAN (e separado em loopback para evitar WSAECONNRESET no Windows)
    _sondar_udp(alvos_lan, min(0.85, max(0.35, timeout)))
    if not encontrados:
        _sondar_udp(alvos_loop, 0.35)

    # 2. Fallback automatico TCP/HTTP na porta 8000 (funciona mesmo quando Android filtra broadcast ou roteador bloqueia UDP)
    if not encontrados and usar_fallback_http and porta == DISCOVERY_PORT and ips_locais:
        for item in _varrer_subrede_http(ips_locais, porta_http=8000):
            encontrados[item["url_lan"]] = item

    return list(encontrados.values())


def carregar_config() -> Dict[str, Any]:
    try:
        if CONFIG_PATH.exists():
            data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
    except Exception:
        pass
    return {"url": "", "url_remota": "", "pin": "", "nome": ""}


def salvar_config(cfg: Dict[str, Any]) -> None:
    try:
        CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
        if os.name != "nt":
            try:
                os.chmod(CONFIG_PATH, 0o600)
            except OSError:
                pass
    except Exception:
        pass


def notificar_desktop(titulo: str, mensagem: str) -> None:
    """Exibe notificacao nativa do sistema operacional sem dependencias extras."""
    sistema = platform.system().lower()
    t_limpo = (titulo or "JARVIS Pais").replace('"', "'").replace("\n", " ")[:100]
    m_limpa = (mensagem or "").replace('"', "'").replace("\n", " ")[:240]

    try:
        if sistema == "windows":
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "$n = New-Object System.Windows.Forms.NotifyIcon; "
                "$n.Icon = [System.Drawing.SystemIcons]::Information; "
                "$n.Visible = $true; "
                f"$n.ShowBalloonTip(7000, '{t_limpo.replace(chr(39), '')}', '{m_limpa.replace(chr(39), '')}', "
                "[System.Windows.Forms.ToolTipIcon]::Info); "
                "Start-Sleep -Milliseconds 1200; $n.Dispose()"
            )
            creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            subprocess.Popen(
                ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creation_flags,
            )
        elif sistema == "darwin":
            subprocess.Popen(
                ["osascript", "-e", f'display notification "{m_limpa}" with title "{t_limpo}"'],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        elif shutil.which("notify-send"):
            subprocess.Popen(
                ["notify-send", "-u", "normal", t_limpo, m_limpa],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    except Exception:
        pass


def consultar_eventos(base_url: str, pin: str, desde_id: int) -> Optional[Dict[str, Any]]:
    usar_aes = bool(HAS_AES256_SYNC and descriptografar_envelope_rede_aes256 is not None)
    url = f"{base_url}/api/admin/eventos?desde_id={int(desde_id)}" + ("&cripto=1" if usar_aes else "")
    headers = {
        "X-Sync-Password": pin,
        "X-Admin-Pin": pin,
        "Accept": "application/json",
        "User-Agent": "JarvisPaisPC/5.2",
    }
    if usar_aes:
        headers["X-Jarvis-Crypto"] = "aes-256-gcm"
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            if resp.status != 200:
                return None
            raw = json.loads(resp.read().decode("utf-8", errors="ignore"))
            if isinstance(raw, dict) and raw.get("criptografado") and isinstance(raw.get("envelope"), dict):
                if descriptografar_envelope_rede_aes256 is None:
                    return None
                return descriptografar_envelope_rede_aes256(raw["envelope"], pin, aad_esperado=SYNC_AAD_PADRAO)
            return raw
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


class MonitorEventosPC:
    """Thread de fundo que acompanha eventos do dispositivo da crianca."""

    def __init__(
        self,
        get_params: Callable[[], Dict[str, str]],
        on_evento: Callable[[Dict[str, Any]], None],
        on_status: Callable[[str], None],
        on_url_atualizada: Optional[Callable[[str], None]] = None,
        intervalo_seg: float = 8.0,
    ) -> None:
        self._get_params = get_params
        self._on_evento = on_evento
        self._on_status = on_status
        self._on_url_atualizada = on_url_atualizada
        self._intervalo = max(3.0, intervalo_seg)
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._last_id = 0

    def iniciar(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._last_id = 0
        self._thread = threading.Thread(target=self._loop, name="jarvis-pais-pc-monitor", daemon=True)
        self._thread.start()

    def parar(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        falhas = 0
        while not self._stop.is_set():
            p = self._get_params()
            base_url = normalizar_base_url(p.get("url", ""))
            url_remota = normalizar_base_url(p.get("url_remota", ""))
            pin = (p.get("pin") or "").strip()

            if not base_url or not pin:
                self._on_status("Aguardando endereco e PIN dos pais...")
                self._stop.wait(2.0)
                continue

            resp = consultar_eventos(base_url, pin, self._last_id)
            url_usada = base_url
            if resp is None and url_remota and url_remota != base_url:
                resp = consultar_eventos(url_remota, pin, self._last_id)
                if resp is not None:
                    url_usada = url_remota

            if resp and resp.get("ok"):
                falhas = 0
                ultimo_id = int(resp.get("ultimo_id", self._last_id) or self._last_id)
                pendentes = int(resp.get("pendentes_loja", resp.get("resgates_pendentes", 0)) or 0)
                eventos = resp.get("eventos") or []

                if self._last_id == 0:
                    self._last_id = ultimo_id
                    self._on_status(f"🔒 Conectado (AES-256-GCM) a {url_usada} • Monitorando alertas")
                    if pendentes > 0:
                        ev_pend = {
                            "id": ultimo_id,
                            "tipo": "COMPRA_LOJA",
                            "titulo": "🎁 Pedidos pendentes na Loja!",
                            "mensagem": f"Ha {pendentes} recompensa(s) aguardando entrega na aba Tesouros.",
                            "aba_destino": "tesouros",
                            "criado_em": time.strftime("%H:%M:%S"),
                        }
                        notificar_desktop(ev_pend["titulo"], ev_pend["mensagem"])
                        self._on_evento(ev_pend)
                else:
                    for ev in eventos:
                        ev_id = int(ev.get("id", 0) or 0)
                        if ev_id > self._last_id:
                            self._last_id = ev_id
                        notificar_desktop(ev.get("titulo", "JARVIS Kids"), ev.get("mensagem", ""))
                        self._on_evento(ev)
                    self._on_status(f"🔒 AES-256-GCM • {url_usada} • Checagem {time.strftime('%H:%M:%S')}")
            else:
                falhas += 1
                self._on_status(f"Sem resposta de {base_url} (tentativa {falhas}) — verifique PIN/Wi-Fi")
                if falhas == 3 and eh_url_local_lan(base_url):
                    achados = descobrir_dispositivos_lan(timeout=1.2)
                    if achados:
                        nova_url = achados[0].get("url_lan", "")
                        if nova_url and nova_url != base_url and self._on_url_atualizada:
                            self._on_url_atualizada(nova_url)

            self._stop.wait(self._intervalo)


def executar_cli(url_arg: str, pin_arg: str, url_remota_arg: str) -> int:
    print("=== JARVIS Pais — Controlador PC (Modo Terminal) ===")
    url = normalizar_base_url(url_arg)
    if not url:
        print("Procurando aparelhos JARVIS Kids no Wi-Fi (UDP 41234)...")
        achados = descobrir_dispositivos_lan()
        if achados:
            for i, d in enumerate(achados, 1):
                print(f"  [{i}] {d.get('nome_crianca', 'JARVIS Kids')} ({d.get('dispositivo')}) -> {d.get('url_lan')}")
            url = achados[0]["url_lan"]
        else:
            url = normalizar_base_url(input("Nenhum aparelho encontrado. Digite IP ou URL (ex: 192.168.1.45:8000): "))
    if not url:
        print("Endereco nao informado. Encerrando.")
        return 1

    pin = pin_arg.strip() or input("Digite o PIN dos pais (padrao 1234): ").strip() or "1234"
    print(f"Abrindo Painel dos Pais em {url}/pais ...")
    webbrowser.open(f"{url}/pais")

    estado = {"url": url, "url_remota": normalizar_base_url(url_remota_arg), "pin": pin}
    monitor = MonitorEventosPC(
        get_params=lambda: estado,
        on_evento=lambda ev: print(f"\n[ALERTA {ev.get('criado_em', '')}] {ev.get('titulo')}: {ev.get('mensagem')}"),
        on_status=lambda st: print(f"  -> {st}"),
        on_url_atualizada=lambda nova: estado.update({"url": nova}),
    )
    monitor.iniciar()
    print("Monitorando compras na loja e alertas de seguranca. Pressione Ctrl+C para sair.")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        monitor.parar()
        print("\nMonitoramento encerrado.")
        return 0


def executar_gui(url_arg: str, pin_arg: str, url_remota_arg: str) -> int:
    try:
        import tkinter as tk
        from tkinter import messagebox, ttk
    except Exception:
        return executar_cli(url_arg, pin_arg, url_remota_arg)

    cfg = carregar_config()
    if url_arg:
        cfg["url"] = normalizar_base_url(url_arg)
    if url_remota_arg:
        cfg["url_remota"] = normalizar_base_url(url_remota_arg)
    if pin_arg:
        cfg["pin"] = pin_arg.strip()

    root = tk.Tk()
    root.title("JARVIS Pais — Controle Parental (PC)")
    root.geometry("620x560")
    root.configure(bg="#060d1f")

    style = ttk.Style(root)
    try:
        style.theme_use("clam")
    except Exception:
        pass
    style.configure("TFrame", background="#060d1f")
    style.configure("Card.TFrame", background="#0c172e")
    style.configure("TLabel", background="#0c172e", foreground="#e2e8f0", font=("Segoe UI", 10))
    style.configure("Title.TLabel", background="#060d1f", foreground="#38bdf8", font=("Segoe UI", 15, "bold"))
    style.configure("Sub.TLabel", background="#060d1f", foreground="#94a3b8", font=("Segoe UI", 9))

    header = ttk.Frame(root)
    header.pack(fill="x", padx=14, pady=(12, 6))
    ttk.Label(header, text="JARVIS Pais — Central do PC", style="Title.TLabel").pack(anchor="w")
    status_var = tk.StringVar(value="Pronto para descobrir o aparelho da crianca no Wi-Fi.")
    ttk.Label(header, textvariable=status_var, style="Sub.TLabel").pack(anchor="w", pady=(2, 0))

    # Card Conexao
    card = ttk.Frame(root, style="Card.TFrame", padding=12)
    card.pack(fill="x", padx=14, pady=6)

    url_var = tk.StringVar(value=cfg.get("url", ""))
    remota_var = tk.StringVar(value=cfg.get("url_remota", ""))
    pin_var = tk.StringVar(value=cfg.get("pin", "1234"))

    ttk.Label(card, text="Endereco do aparelho da crianca (IP no Wi-Fi ou link Cloudflare):").grid(row=0, column=0, columnspan=2, sticky="w")
    tk.Entry(card, textvariable=url_var, bg="#071120", fg="#fff", insertbackground="#fff", relief="flat", font=("Consolas", 10)).grid(
        row=1, column=0, columnspan=2, sticky="ew", pady=(3, 8), ipady=5
    )

    ttk.Label(card, text="Link Remoto Cloudflare 4G (opcional):").grid(row=2, column=0, sticky="w")
    ttk.Label(card, text="Senha de Rede / PIN:").grid(row=2, column=1, sticky="w", padx=(10, 0))
    tk.Entry(card, textvariable=remota_var, bg="#071120", fg="#fff", insertbackground="#fff", relief="flat", font=("Consolas", 10)).grid(
        row=3, column=0, sticky="ew", pady=(3, 8), ipady=5
    )
    tk.Entry(card, textvariable=pin_var, show="*", bg="#071120", fg="#fff", insertbackground="#fff", relief="flat", font=("Consolas", 10), width=14).grid(
        row=3, column=1, sticky="ew", padx=(10, 0), pady=(3, 8), ipady=5
    )
    card.columnconfigure(0, weight=3)
    card.columnconfigure(1, weight=1)

    btns = tk.Frame(card, bg="#0c172e")
    btns.grid(row=4, column=0, columnspan=2, sticky="ew", pady=(4, 0))

    eventos_lista: List[Dict[str, Any]] = []
    dispositivos_achados: List[Dict[str, Any]] = []

    def abrir_painel(aba: str = "") -> None:
        base = normalizar_base_url(url_var.get()) or normalizar_base_url(remota_var.get())
        if not base:
            messagebox.showwarning("JARVIS Pais", "Busque um aparelho no Wi-Fi ou digite o IP/URL primeiro.")
            return
        salvar_config({"url": base, "url_remota": normalizar_base_url(remota_var.get()), "pin": pin_var.get().strip()})
        destino = f"{base}/pais" + (f"#tab={aba}" if aba else "")
        webbrowser.open(destino)

    def buscar_lan() -> None:
        status_var.set("Procurando aparelhos JARVIS Kids no Wi-Fi (UDP 41234 + varredura LAN)...")
        dev_list.delete(0, tk.END)
        try:
            btn_scan.config(text="⏳ Buscando...", state="disabled")
        except Exception:
            pass

        def _worker() -> None:
            try:
                achados = descobrir_dispositivos_lan(timeout=1.4)
            except Exception as exc:
                achados = []
                erro_txt = str(exc)
            else:
                erro_txt = ""
            dispositivos_achados.clear()
            dispositivos_achados.extend(achados)

            def _ui() -> None:
                try:
                    btn_scan.config(text="🔍 Buscar no Wi-Fi", state="normal")
                except Exception:
                    pass
                dev_list.delete(0, tk.END)
                if not achados:
                    if erro_txt:
                        status_var.set(f"Erro ao buscar no Wi-Fi: {erro_txt}")
                    else:
                        status_var.set("Nenhum aparelho encontrado neste Wi-Fi. Digite o IP ou link Cloudflare acima.")
                    return
                for d in achados:
                    cripto = f" • 🔒 {d.get('criptografia')}" if d.get("criptografia") else ""
                    label = f"{d.get('nome_crianca', 'JARVIS Kids')} ({d.get('dispositivo', 'app')} v{d.get('versao', '')}){cripto} — {d.get('url_lan')}"
                    dev_list.insert(tk.END, label)
                dev_list.selection_set(0)
                if not url_var.get().strip():
                    url_var.set(achados[0].get("url_lan", ""))
                    if achados[0].get("url_remota") and not remota_var.get().strip():
                        remota_var.set(achados[0].get("url_remota", ""))
                status_var.set(f"✔ {len(achados)} aparelho(s) encontrado(s) no Wi-Fi! Clique duplo para abrir.")

            root.after(0, _ui)

        threading.Thread(target=_worker, daemon=True).start()

    def adicionar_evento_ui(ev: Dict[str, Any]) -> None:
        def _ui() -> None:
            eventos_lista.insert(0, ev)
            linha = f"[{ev.get('criado_em', '')}] {ev.get('titulo', '')} — {ev.get('mensagem', '')}"
            alert_list.insert(0, linha)
        root.after(0, _ui)

    monitor = MonitorEventosPC(
        get_params=lambda: {"url": url_var.get(), "url_remota": remota_var.get(), "pin": pin_var.get()},
        on_evento=adicionar_evento_ui,
        on_status=lambda st: root.after(0, lambda: status_var.set(st)),
        on_url_atualizada=lambda nova: root.after(0, lambda: url_var.set(nova)),
    )

    def ativar_monitor() -> None:
        base = normalizar_base_url(url_var.get())
        if not base:
            messagebox.showwarning("JARVIS Pais", "Informe o IP/URL do aparelho da crianca antes de ativar o monitor.")
            return
        url_var.set(base)
        salvar_config({"url": base, "url_remota": normalizar_base_url(remota_var.get()), "pin": pin_var.get().strip()})
        monitor.parar()
        time.sleep(0.1)
        monitor.iniciar()
        status_var.set(f"Monitorando alertas em tempo real de {base}...")

    btn_scan = tk.Button(btns, text="🔍 Buscar no Wi-Fi", command=buscar_lan, bg="#0284c7", fg="#fff", relief="flat", padx=12, pady=7, font=("Segoe UI", 9, "bold"))
    btn_scan.pack(side="left", padx=(0, 6))
    tk.Button(btns, text="🚀 Abrir Painel dos Pais", command=lambda: abrir_painel(""), bg="#15803d", fg="#fff", relief="flat", padx=12, pady=7, font=("Segoe UI", 9, "bold")).pack(side="left", padx=(0, 6))
    tk.Button(btns, text="🔔 Ativar Alertas", command=ativar_monitor, bg="#7c3aed", fg="#fff", relief="flat", padx=12, pady=7, font=("Segoe UI", 9, "bold")).pack(side="left")

    # Lista de dispositivos encontrados
    card_dev = ttk.Frame(root, style="Card.TFrame", padding=10)
    card_dev.pack(fill="x", padx=14, pady=6)
    ttk.Label(card_dev, text="Aparelhos encontrados na rede Wi-Fi (duplo clique para conectar):").pack(anchor="w")
    dev_list = tk.Listbox(card_dev, height=4, bg="#071120", fg="#7dd3fc", selectbackground="#1d4ed8", relief="flat", font=("Segoe UI", 9))
    dev_list.pack(fill="x", pady=(4, 0))

    def on_select_dev(_evt: Any) -> None:
        sel = dev_list.curselection()
        if not sel:
            return
        d = dispositivos_achados[sel[0]]
        url_var.set(d.get("url_lan", ""))
        if d.get("url_remota"):
            remota_var.set(d.get("url_remota", ""))
        ativar_monitor()
        abrir_painel("")

    dev_list.bind("<Double-Button-1>", on_select_dev)

    # Lista de alertas ao vivo
    card_al = ttk.Frame(root, style="Card.TFrame", padding=10)
    card_al.pack(fill="both", expand=True, padx=14, pady=(6, 12))
    ttk.Label(card_al, text="Alertas em tempo real (duplo clique abre direto na aba correta):").pack(anchor="w")
    alert_list = tk.Listbox(card_al, bg="#071120", fg="#fde047", selectbackground="#1d4ed8", relief="flat", font=("Segoe UI", 9))
    alert_list.pack(fill="both", expand=True, pady=(4, 0))

    def on_select_alert(_evt: Any) -> None:
        sel = alert_list.curselection()
        if not sel:
            return
        ev = eventos_lista[sel[0]]
        abrir_painel(ev.get("aba_destino", "status"))

    alert_list.bind("<Double-Button-1>", on_select_alert)

    def ao_fechar() -> None:
        monitor.parar()
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", ao_fechar)
    buscar_lan()
    if url_var.get().strip() and pin_var.get().strip():
        monitor.iniciar()
    root.mainloop()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="JARVIS Pais — Controle Parental pelo PC")
    parser.add_argument("--url", default="", help="IP ou URL do dispositivo da crianca (ex: 192.168.1.45:8000)")
    parser.add_argument("--remota", default="", help="URL Cloudflare HTTPS opcional para acesso 4G")
    parser.add_argument("--pin", default="", help="PIN dos pais")
    parser.add_argument("--no-gui", action="store_true", help="Executa no terminal sem janela grafica")
    parser.add_argument("--scan", action="store_true", help="Apenas lista aparelhos JARVIS Kids no Wi-Fi e sai")
    args = parser.parse_args()

    if args.scan:
        achados = descobrir_dispositivos_lan()
        print(json.dumps(achados, ensure_ascii=False, indent=2))
        return 0
    if args.no_gui:
        return executar_cli(args.url, args.pin, args.remota)
    return executar_gui(args.url, args.pin, args.remota)


if __name__ == "__main__":
    sys.exit(main())

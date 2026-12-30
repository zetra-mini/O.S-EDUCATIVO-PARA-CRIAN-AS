"""
Módulo de Configuração de Hardware e Energia para antiX Linux & Cross-Platform (config_hardware.py).
Otimizado para o netbook Acer Aspire One 532h / Asus Eee PC (Intel Atom N450 / GMA 3150):
1. Wi-Fi: Escaneamento e conexão em background via nmcli (Linux) e netsh (Windows).
2. Áudio ALSA: Controle de volume mestre (0-100%) e alternância de Mute via amixer.
3. Brilho: no computador via xrandr (0.2 a 1.0); no celular, o do aparelho inteiro (BrilhoTela.java).
4. Energia: Comandos seguros de desligamento e reinicialização.
5. Kiosk Bypass (/manutencao): Finaliza navegadores em modo quiosque para acesso dos pais ao desktop.
6. Filtro Noturno Circadiano: Aplicação de temperatura de cor (3500K noturno / 6500K diurno) via redshift.
"""

import json
import os
import platform
import re
import shutil
import socket
import subprocess
from typing import Any, Dict, List, Optional

from registro_falhas import falha_ignorada

SISTEMA = platform.system().lower()


def _no_celular() -> bool:
    return os.environ.get("JARVIS_ANDROID_EMBEDDED") == "1"


def _nao_da(erro: str) -> Dict[str, Any]:
    """O que o computador não deixa o Nobi fazer é dito como é, sem fingir que deu certo."""
    return {"ok": False, "sucesso": False, "erro": erro}


def obter_ip_local_maquina() -> str:
    """Detecta o IP local do dispositivo na rede doméstica."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class HardwareManager:
    """Gerenciador centralizado de hardware, energia e quiosque Linux."""

    def __init__(self):
        self._display_cache: Optional[str] = None

    # ==========================================================================
    # 1. GESTÃO DE WI-FI (nmcli no Linux, netsh no Windows)
    # ==========================================================================
    def obter_rede_wifi_conectada(self) -> Dict[str, Any]:
        """Obtém com precisão a rede Wi-Fi à qual o netbook está conectado no momento."""
        ip_atual = obter_ip_local_maquina()

        # 1. WINDOWS (netsh wlan show interfaces)
        if "windows" in SISTEMA:
            try:
                out = subprocess.check_output(
                    ["netsh", "wlan", "show", "interfaces"],
                    text=True,
                    errors="ignore",
                    timeout=3
                )
                ssid_m = re.search(r"^\s*SSID\s*:\s*(.+)$", out, re.M)
                estado_m = re.search(r"^\s*Estado\s*:\s*(.+)$", out, re.M)
                sinal_m = re.search(r"^\s*Sinal\s*:\s*(\d+)%", out, re.M)
                sec_m = re.search(r"^\s*Autentica..o\s*:\s*(.+)$", out, re.M)

                if ssid_m and estado_m and "conectado" in estado_m.group(1).lower():
                    ssid = ssid_m.group(1).strip()
                    if ssid:
                        return {
                            "conectado": True,
                            "ssid": ssid,
                            "signal": f"{sinal_m.group(1)}%" if sinal_m else "",
                            "security": sec_m.group(1).strip() if sec_m else "",
                            "ip": ip_atual,
                            "bars": "▂▄▆█",
                        }
            except Exception:
                falha_ignorada()
            return {"conectado": False, "ssid": None, "ip": ip_atual}

        # 2. LINUX (antiX / Debian: iwgetid, nmcli ou /proc/net/wireless)
        conectada_ssid = None
        sinal = ""
        seguranca = ""

        # Tentativa 1: iwgetid (mais leve e rápido no antiX Linux)
        if shutil.which("iwgetid"):
            try:
                out_iw = subprocess.check_output(["iwgetid", "-r"], stderr=subprocess.DEVNULL, timeout=2).decode().strip()
                if out_iw:
                    conectada_ssid = out_iw
            except Exception:
                falha_ignorada()

        # Tentativa 2: nmcli ativo
        if not conectada_ssid and shutil.which("nmcli"):
            try:
                out_active = subprocess.check_output(
                    ["nmcli", "-t", "-f", "TYPE,NAME", "connection", "show", "--active"],
                    stderr=subprocess.DEVNULL, timeout=3
                ).decode("utf-8", errors="ignore")
                for l in out_active.splitlines():
                    if l.startswith("802-11-wireless:") or l.startswith("wifi:"):
                        conectada_ssid = l.split(":", 1)[1].strip()
                        break
            except Exception:
                falha_ignorada()

        # Tentativa 3: nmcli dev wifi list (procura por '*')
        if not conectada_ssid and shutil.which("nmcli"):
            try:
                out_wifi = subprocess.check_output(
                    ["nmcli", "-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list"],
                    stderr=subprocess.DEVNULL, timeout=4
                ).decode("utf-8", errors="ignore")
                for l in out_wifi.splitlines():
                    parts = re.split(r"(?<!\\):", l.strip())
                    if len(parts) >= 4 and parts[0].strip() == "*":
                        conectada_ssid = parts[1].replace(r"\:", ":").strip()
                        sinal = f"{parts[2].strip()}%"
                        seguranca = parts[3].strip() or "Aberta"
                        break
            except Exception:
                falha_ignorada()

        if conectada_ssid:
            return {
                "conectado": True,
                "ssid": conectada_ssid,
                "signal": sinal,
                "security": seguranca,
                "ip": ip_atual,
                "bars": "▂▄▆█",
            }

        return {"conectado": False, "ssid": None, "ip": ip_atual}

    def escanear_wifi(self) -> List[Dict[str, Any]]:
        """Escaneia todas as redes Wi-Fi disponíveis ao redor e destaca a rede conectada."""
        redes: List[Dict[str, Any]] = []
        info_conectada = self.obter_rede_wifi_conectada()
        ssid_conectado = info_conectada.get("ssid") if info_conectada.get("conectado") else None
        ssids_vistos = set()

        # ----------------------------------------------------------------------
        # A. AMBIENTE WINDOWS (netsh wlan show networks mode=bssid)
        # ----------------------------------------------------------------------
        if "windows" in SISTEMA:
            try:
                out_net = subprocess.check_output(
                    ["netsh", "wlan", "show", "networks", "mode=bssid"],
                    text=True,
                    errors="ignore",
                    timeout=5
                )
                curr_ssid = None
                curr_sec = ""
                curr_sig = ""

                for line in out_net.splitlines():
                    line = line.strip()
                    if line.startswith("SSID ") and ":" in line:
                        if curr_ssid and curr_ssid not in ssids_vistos:
                            ssids_vistos.add(curr_ssid)
                            is_con = bool(ssid_conectado and curr_ssid == ssid_conectado)
                            redes.append({
                                "ssid": curr_ssid,
                                "signal": curr_sig,
                                "security": curr_sec,
                                "bars": "▂▄▆█" if int(curr_sig.replace("%", "") or "0") > 70 else "▂▄▆_",
                                "conectado": is_con,
                            })
                        parts = line.split(":", 1)
                        curr_ssid = parts[1].strip()
                        curr_sec = ""
                        curr_sig = ""
                    elif "Autentica" in line and ":" in line:
                        curr_sec = line.split(":", 1)[1].strip()
                    elif "Sinal" in line and ":" in line:
                        s_m = re.search(r"(\d+)%", line)
                        if s_m:
                            curr_sig = f"{s_m.group(1)}%"

                if curr_ssid and curr_ssid not in ssids_vistos:
                    ssids_vistos.add(curr_ssid)
                    is_con = bool(ssid_conectado and curr_ssid == ssid_conectado)
                    redes.append({
                        "ssid": curr_ssid,
                        "signal": curr_sig,
                        "security": curr_sec,
                        "bars": "▂▄▆█" if int(curr_sig.replace("%", "") or "0") > 70 else "▂▄▆_",
                        "conectado": is_con,
                    })
            except Exception:
                falha_ignorada()

            # Garante que a rede conectada esteja sempre incluída e em 1º lugar
            if ssid_conectado:
                if not any(r["ssid"] == ssid_conectado for r in redes):
                    redes.insert(0, {
                        "ssid": ssid_conectado,
                        "signal": info_conectada.get("signal", ""),
                        "security": info_conectada.get("security", ""),
                        "bars": "▂▄▆█",
                        "conectado": True,
                    })
                else:
                    for r in redes:
                        if r["ssid"] == ssid_conectado:
                            r["conectado"] = True
                redes.sort(key=lambda x: (not x.get("conectado", False), x["ssid"].lower()))

            return redes

        # ----------------------------------------------------------------------
        # B. AMBIENTE LINUX (antiX / Debian: nmcli & iwlist)
        # ----------------------------------------------------------------------
        # 1. Varredura com nmcli
        if shutil.which("nmcli"):
            try:
                # Tenta forçar atualização do cache Wi-Fi do NetworkManager
                subprocess.run(
                    ["nmcli", "dev", "wifi", "rescan"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=5
                )
                out = subprocess.check_output(
                    ["nmcli", "-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY,BARS", "dev", "wifi", "list"],
                    stderr=subprocess.DEVNULL,
                    timeout=6,
                ).decode("utf-8", errors="ignore")

                for linha in out.splitlines():
                    partes = re.split(r"(?<!\\):", linha.strip())
                    if len(partes) >= 5:
                        in_use = partes[0].strip() == "*"
                        ssid = partes[1].replace(r"\:", ":").strip()
                        if not ssid or ssid in ssids_vistos:
                            continue
                        ssids_vistos.add(ssid)
                        if ssid_conectado and ssid == ssid_conectado:
                            in_use = True
                        redes.append({
                            "ssid": ssid,
                            "signal": f"{partes[2].strip()}%",
                            "security": partes[3].strip() or "Aberta",
                            "bars": partes[4].strip() or "▂▄▆█",
                            "conectado": in_use,
                        })
            except Exception:
                falha_ignorada()

        # 2. Fallback com iwlist se nmcli não estiver disponível ou falhar
        if not redes and shutil.which("iwlist"):
            try:
                out_iw = subprocess.check_output(["iwlist", "scan"], stderr=subprocess.DEVNULL, timeout=6).decode("utf-8", errors="ignore")
                for bloco in out_iw.split("Cell "):
                    ssid_m = re.search(r'ESSID:"([^"]+)"', bloco)
                    qual_m = re.search(r"Quality=([0-9/]+)", bloco)
                    enc_m = re.search(r"Encryption key:(on|off)", bloco)
                    if ssid_m:
                        ssid = ssid_m.group(1).strip()
                        if ssid and ssid not in ssids_vistos:
                            ssids_vistos.add(ssid)
                            is_con = bool(ssid_conectado and ssid == ssid_conectado)
                            nota, _, maximo = (qual_m.group(1) if qual_m else "").partition("/")
                            sinal_pct = (f"{round(100 * int(nota) / int(maximo))}%"
                                         if nota.isdigit() and maximo.isdigit() and int(maximo) else "")
                            redes.append({
                                "ssid": ssid,
                                "signal": sinal_pct,
                                "security": "Com senha" if (enc_m and enc_m.group(1) == "on") else "Aberta",
                                "bars": "▂▄▆█",
                                "conectado": is_con,
                            })
            except Exception:
                falha_ignorada()

        # Garante que a rede conectada esteja sempre presente e no topo
        if ssid_conectado:
            if not any(r["ssid"] == ssid_conectado for r in redes):
                redes.insert(0, {
                    "ssid": ssid_conectado,
                    "signal": info_conectada.get("signal", ""),
                    "security": info_conectada.get("security", ""),
                    "bars": "▂▄▆█",
                    "conectado": True,
                })
            else:
                for r in redes:
                    if r["ssid"] == ssid_conectado:
                        r["conectado"] = True
            redes.sort(key=lambda x: (not x.get("conectado", False), x["ssid"].lower()))

        return redes

    def conectar_wifi(self, ssid: str, senha: str = "") -> Dict[str, Any]:
        """Conecta o netbook a uma rede Wi-Fi via nmcli (Linux) ou netsh (Windows)."""
        ssid = ssid.strip()
        if not ssid:
            return _nao_da("Escolha uma rede da lista.")

        # 1. WINDOWS
        if "windows" in SISTEMA:
            try:
                # Tenta conectar se o perfil já estiver salvo
                res = subprocess.run(["netsh", "wlan", "connect", f"name={ssid}"], capture_output=True, text=True, timeout=10)
                if res.returncode == 0:
                    return {"sucesso": True, "mensagem": f"O Windows está entrando na rede {ssid}. Confira em alguns segundos."}
                return _nao_da("O Windows ainda não tem a senha dessa rede. Entre nela uma vez pelo próprio Windows.")
            except Exception as e:
                return _nao_da(f"Não deu para trocar de rede ({e}).")

        # 2. LINUX (antiX / nmcli)
        if not shutil.which("nmcli"):
            return _nao_da("Este computador não deixa o Nobi trocar de rede. Troque pelo próprio sistema dele.")

        try:
            cmd = ["nmcli", "dev", "wifi", "connect", ssid]
            if senha:
                cmd.extend(["password", senha])

            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=18)
            if proc.returncode == 0:
                return {"sucesso": True, "mensagem": f"Conectado em {ssid}."}
            detalhe = (proc.stderr.strip() or proc.stdout.strip()).lower()
            if "secrets were required" in detalhe or "password" in detalhe or "802-11-wireless-security" in detalhe:
                return _nao_da("A senha dessa rede não está certa.")
            return _nao_da(f"Não deu para entrar em {ssid}. Chegue mais perto do roteador e tente de novo.")
        except Exception as e:
            return _nao_da(f"Não deu para entrar em {ssid} ({e}).")

    # ==========================================================================
    # 2. GESTÃO DE ÁUDIO ALSA (amixer)
    # ==========================================================================
    SEM_SOM = "Este aparelho não deixa o Nobi mudar o volume. Use os botões de volume dele."

    @staticmethod
    def _muda_o_som() -> bool:
        return "linux" in SISTEMA and not _no_celular() and bool(shutil.which("amixer"))

    def obter_volume_atual(self) -> Dict[str, Any]:
        """Volume e mudo de agora. Quando o aparelho não informa, `volume` vem None (nunca um número inventado)."""
        if not self._muda_o_som():
            return {"volume": None, "mutado": False, **_nao_da(self.SEM_SOM)}
        try:
            out = subprocess.check_output(["amixer", "sget", "Master"], stderr=subprocess.DEVNULL, timeout=2).decode()
        except Exception:
            return {"volume": None, "mutado": False, **_nao_da(self.SEM_SOM)}
        vol = re.search(r"\[(\d+)%\]", out)
        mudo = re.search(r"\[(on|off)\]", out)
        return {"ok": True, "sucesso": True, "volume": int(vol.group(1)) if vol else None,
                "mutado": bool(mudo and mudo.group(1) == "off")}

    def _mandar_som(self, *comando: str) -> Dict[str, Any]:
        if not self._muda_o_som():
            return {"volume": None, "mutado": False, **_nao_da(self.SEM_SOM)}
        try:
            subprocess.run(["amixer", "sset", "Master", *comando], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2, check=True)
        except Exception:
            return {"volume": None, "mutado": False, **_nao_da(self.SEM_SOM)}
        return self.obter_volume_atual()  # o que o computador diz que ficou

    def ajustar_volume(self, volume: int) -> Dict[str, Any]:
        """Muda o volume do computador, no máximo até 90% (cuidado com o ouvido da criança)."""
        return self._mandar_som(f"{max(0, min(90, int(volume)))}%", "unmute")

    def alternar_mute(self) -> Dict[str, Any]:
        """Liga ou desliga o mudo do computador."""
        return self._mandar_som("toggle")

    # ==========================================================================
    # 3. GESTÃO DE BRILHO E FILTRO NOTURNO
    # ==========================================================================
    def _obter_saida_video(self) -> str:
        """Descobre o nome da saída de vídeo primária (ex: LVDS-1 ou eDP-1 no netbook)."""
        if self._display_cache:
            return self._display_cache

        try:
            out = subprocess.check_output(["xrandr"], stderr=subprocess.DEVNULL, timeout=2).decode()
            m = re.search(r"^(\S+)\s+connected", out, re.M)
            if m:
                self._display_cache = m.group(1)
                return self._display_cache
        except Exception:
            falha_ignorada()
        return "LVDS-1"

    # -- Celular (Android): o brilho vale no aparelho inteiro. A regra toda mora em BrilhoTela.java. --
    @staticmethod
    def _brilho_do_app():
        """Classe do aplicativo que cuida do brilho do celular (None fora do app Android)."""
        try:
            from java import jclass  # type: ignore  # Chaquopy: só existe dentro do app Android
        except ImportError:
            return None
        try:
            return jclass("br.com.jarviskids.os.BrilhoTela")
        except Exception:
            falha_ignorada()
            return None

    @staticmethod
    def _ler_estado_brilho(texto: Any) -> Dict[str, Any]:
        try:
            estado = json.loads(str(texto))
        except ValueError:
            estado = {}
        estado["aparelho"] = "android"
        estado["sucesso"] = bool(estado.get("ok"))
        return estado

    def obter_brilho(self) -> Dict[str, Any]:
        """Brilho de agora. No celular: nivel (1–100), automatico, celular_inteiro (os pais já liberaram?) e por_cima."""
        app = self._brilho_do_app()
        if app is None:
            return {"ok": True, "sucesso": True, "aparelho": "pc", "nivel": None}
        return self._ler_estado_brilho(app.estado())

    def definir_brilho_celular(self, nivel: Optional[int] = None, automatico: bool = False) -> Dict[str, Any]:
        """Escolhe o brilho do celular (5–100) ou devolve ao automático do Android. Responde o estado que ficou."""
        app = self._brilho_do_app()
        if app is None:
            return {"ok": False, "sucesso": False, "aparelho": "pc", "erro": "O Nobi não está em um celular."}
        if automatico:
            return self._ler_estado_brilho(app.usarAutomatico())
        return self._ler_estado_brilho(app.definir(max(5, min(100, int(nivel or 0)))))

    def ajustar_brilho(self, brilho: float) -> Dict[str, Any]:
        """Ajusta o brilho do visor do computador via xrandr (valor entre 0.2 e 1.0)."""
        b = max(0.2, min(1.0, float(brilho)))
        if "linux" not in SISTEMA or not shutil.which("xrandr"):
            return {"sucesso": False, "erro": "Este computador não deixa o Nobi mudar o brilho. Use as teclas de brilho dele."}

        try:
            display = self._obter_saida_video()
            env = os.environ.copy()
            if "DISPLAY" not in env:
                env["DISPLAY"] = ":0"
            subprocess.run(["xrandr", "--output", display, "--brightness", str(b)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2)
            return {"brilho": b, "sucesso": True}
        except Exception as e:
            return {"sucesso": False, "erro": str(e)}

    def aplicar_filtro_luz_noturna(self, ativar: bool = True) -> Dict[str, Any]:
        """Deixa a tela do computador amarelada à noite (3500K) ou volta à cor normal."""
        comando = None
        if "linux" in SISTEMA and not _no_celular():
            if shutil.which("redshift"):
                comando = ["redshift", "-P", "-O", "3500"] if ativar else ["redshift", "-x"]
            elif shutil.which("sct"):
                comando = ["sct", "3500"] if ativar else ["sct"]
        if comando is None:
            return _nao_da("Este aparelho não deixa o Nobi mudar a cor da tela. Use a luz noturna dele.")
        try:
            env = dict(os.environ)
            env.setdefault("DISPLAY", ":0")
            subprocess.run(comando, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3, check=True)
            return {"ok": True, "sucesso": True, "ativo": ativar}
        except Exception:
            return _nao_da("Não deu para mudar a cor da tela agora.")

    # ==========================================================================
    # 4. KIOSK BYPASS & MANUTENÇÃO (/manutencao)
    # ==========================================================================
    def liberar_modo_kiosk(self) -> Dict[str, Any]:
        """Fecha o navegador em tela cheia para os pais usarem a área de trabalho do computador (Linux)."""
        if "linux" not in SISTEMA or _no_celular() or not shutil.which("pkill"):
            return _nao_da("Isso só funciona no computador da criança com Linux.")
        fechou = False
        for navegador in ("midori", "falkon", "chromium"):
            try:
                fechou = subprocess.run(["pkill", "-f", navegador], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5).returncode == 0 or fechou
            except Exception:
                falha_ignorada()
        if not fechou:
            return _nao_da("Não achei o Nobi aberto em tela cheia neste computador.")
        return {"ok": True, "sucesso": True, "mensagem": "A área de trabalho está livre. Para voltar, abram o Nobi de novo."}

    # ==========================================================================
    # 5. GESTÃO DE ENERGIA DO NETBOOK
    # ==========================================================================
    @staticmethod
    def _pedir_ao_sistema(comando: List[str], fazendo: str) -> Dict[str, Any]:
        if "linux" not in SISTEMA or _no_celular():
            return _nao_da("Este aparelho não deixa o Nobi fazer isso. Use o botão de ligar dele.")
        try:
            pedido = subprocess.run(["sudo", "-n", *comando], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10)
        except subprocess.TimeoutExpired:
            return {"ok": True, "sucesso": True, "mensagem": fazendo}  # já está desligando
        except Exception:
            pedido = None
        if pedido is None or pedido.returncode != 0:
            return _nao_da("O computador não deu permissão para o Nobi fazer isso. Use o botão de ligar dele.")
        return {"ok": True, "sucesso": True, "mensagem": fazendo}

    def reiniciar_netbook(self) -> Dict[str, Any]:
        """Reinicia o computador da criança."""
        return self._pedir_ao_sistema(["reboot"], "O computador está reiniciando.")

    def desligar_netbook(self) -> Dict[str, Any]:
        """Desliga o computador da criança."""
        return self._pedir_ao_sistema(["shutdown", "-h", "now"], "O computador está desligando.")


hardware_mgr = HardwareManager()

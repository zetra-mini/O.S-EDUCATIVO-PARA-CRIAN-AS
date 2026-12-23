"""
Acesso de fora de casa pelo túnel da Cloudflare (config_nuvem.py).

O aparelho do Lumi faz só uma conexão de SAÍDA até a Cloudflare: nenhuma porta aberta no roteador,
nenhum IP exposto. Quem acessa de fora passa pela Cloudflare, que entrega o HTTPS com certificado.

Dois modos:
1. LINK GRÁTIS (trycloudflare.com): um clique, sem conta. O endereço muda a cada vez.
2. DOMÍNIO PRÓPRIO: os pais digitam o endereço (ex.: lumi.meusite.com.br) e colam um token da API da
   Cloudflare. O Lumi faz o resto sozinho: acha (ou adiciona) o domínio na conta, cria o túnel, aponta o
   endereço para ele (o registro DNS é criado aqui, ninguém digita CNAME), liga e testa se abriu de verdade.
   O certificado SSL é o da própria Cloudflare, automático e renovado por ela.

Funciona no netbook/PC (cloudflared instalado) e no celular da criança (o APK leva o cloudflared como
libcloudflared.so; o Android avisa o caminho em LUMI_CLOUDFLARED).

No Android o cloudflared não acha o DNS do sistema (procura /etc/resolv.conf, que não existe). Por isso
o Python, que usa o DNS do Android, descobre os endereços de entrada da Cloudflare e os passa em --edge;
e o pedido do link grátis passa por uma ponte local (/interno/cloudflared/tunnel no run_server).

Nada falso: só dizemos "no ar" quando o endereço público respondeu com o código deste aparelho.
"""
from registro_falhas import falha_ignorada  # noqa: E402

import json
import os
import platform
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("JARVIS_DATA_DIR") or BASE_DIR
CONFIG_NUVEM_FILE = os.path.join(DATA_DIR, "config_nuvem.json")
LOG_TUNEL = os.path.join(DATA_DIR, "cloudflared.log")

CF_API = "https://api.cloudflare.com/client/v4"
QUICK_API = "https://api.trycloudflare.com"
REGIOES_BORDA = ("region1.v2.argotunnel.com", "region2.v2.argotunnel.com")

# Código deste aparelho: o teste do endereço só passa se a resposta vier DESTE Lumi (não de outro site).
ECO = secrets.token_hex(12)

# Diretório padrão de credenciais do cloudflared (modo antigo, com `cloudflared tunnel login`)
if platform.system() == "Windows":
    CLOUDFLARED_DIR = os.path.join(os.environ.get("USERPROFILE", BASE_DIR), ".cloudflared")
else:
    CLOUDFLARED_DIR = os.path.expanduser("~/.cloudflared")

_tunnel_process: Optional[subprocess.Popen] = None
_tunnel_lock = threading.RLock()

_ROTULO = re.compile(r"^(?!-)[a-z0-9-]{1,63}(?<!-)$")
# Segundo nível comum em domínios de país (meusite.com.br, meusite.co.uk...)
_SEGUNDO_NIVEL = {"com", "net", "org", "gov", "edu", "art", "blog", "eco", "app", "dev", "co", "ac", "ind", "inf", "tv"}

TEXTO_PERMISSOES = (
    "Crie o token em Cloudflare > Meu perfil > Tokens de API > Criar token > Token personalizado, com: "
    "Conta · Cloudflare Tunnel · Editar; Zona · DNS · Editar; Zona · Zona · Editar "
    "(e em Recursos da zona: Todas as zonas da conta)."
)


def no_celular() -> bool:
    return os.environ.get("JARVIS_ANDROID_EMBEDDED") == "1"


def get_local_ip() -> str:
    """Detecta o IP do aparelho na rede Wi-Fi/LAN de casa."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def normalizar_endereco(texto: str) -> Optional[str]:
    """'https://Lumi.MeuSite.com.br/admin' -> 'lumi.meusite.com.br'. None se não for um endereço válido."""
    t = str(texto or "").strip().lower()
    t = re.sub(r"^[a-z]+://", "", t).split("/")[0].split("?")[0].split("#")[0].split(":")[0].strip(".")
    if not t:
        return None
    try:
        t = t.encode("idna").decode("ascii")
    except Exception:
        return None
    partes = t.split(".")
    if len(partes) < 2 or len(t) > 253 or not all(_ROTULO.match(p) for p in partes):
        return None
    if partes[-1].isdigit():  # é um IP, não um domínio
        return None
    return t


def zona_provavel(host: str) -> str:
    """O domínio comprado, a partir do endereço: lumi.meusite.com.br -> meusite.com.br."""
    partes = host.split(".")
    if len(partes) >= 3 and len(partes[-1]) == 2 and partes[-2] in _SEGUNDO_NIVEL:
        return ".".join(partes[-3:])
    return ".".join(partes[-2:])


def ips_da_borda_cloudflare(por_regiao: int = 2) -> List[str]:
    """Endereços de entrada da Cloudflare, achados com o DNS do sistema (no Android o cloudflared não acha)."""
    ips: List[str] = []
    for nome in REGIOES_BORDA:
        try:
            achados: List[str] = []
            for info in socket.getaddrinfo(nome, 7844, socket.AF_INET, socket.SOCK_STREAM):
                ip = info[4][0]
                if ip not in achados:
                    achados.append(ip)
            ips.extend(achados[:por_regiao])
        except Exception:
            falha_ignorada()
    return ips


def _porta_livre() -> int:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("127.0.0.1", 0))
    porta = s.getsockname()[1]
    s.close()
    return porta


def _contexto_ssl() -> ssl.SSLContext:
    try:
        import certifi

        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        return ssl.create_default_context()


def _http_json(metodo: str, url: str, corpo: Optional[dict] = None, headers: Optional[dict] = None,
               timeout: float = 20.0) -> tuple:
    """(status, json_ou_None). Erro de rede vira status 0."""
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else None
    h = {"Accept": "application/json", "User-Agent": "LumiKids"}
    if dados is not None:
        h["Content-Type"] = "application/json"
    h.update(headers or {})
    req = urllib.request.Request(url, data=dados, method=metodo, headers=h)
    try:
        ctx = _contexto_ssl() if url.startswith("https://") else None
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
            bruto = r.read()
            status = r.status
    except urllib.error.HTTPError as e:
        try:
            bruto = e.read()
        except Exception:
            bruto = b""
        status = e.code
    except Exception:
        return 0, None
    try:
        return status, json.loads(bruto.decode("utf-8") or "null")
    except Exception:
        return status, None


class ErroCloudflare(Exception):
    def __init__(self, mensagem: str, status: int = 0, codigos: Optional[List[int]] = None):
        super().__init__(mensagem)
        self.status = status
        self.codigos = codigos or []

    @property
    def sem_permissao(self) -> bool:
        return self.status in (401, 403) or bool({9109, 10000, 10001} & set(self.codigos))


class CloudflareAPI:
    """Cliente mínimo da API v4 da Cloudflare. O token nunca é salvo nem registrado em log."""

    def __init__(self, token: str, http=None):
        self._token = str(token or "").strip()
        self._http = http or _http_json

    def req(self, metodo: str, caminho: str, corpo: Optional[dict] = None, params: Optional[dict] = None):
        url = CF_API + caminho
        if params:
            url += "?" + urllib.parse.urlencode(params)
        status, dados = self._http(metodo, url, corpo, {"Authorization": f"Bearer {self._token}"})
        if status == 0:
            raise ErroCloudflare("sem conexão com a Cloudflare; confira a internet do aparelho")
        if not isinstance(dados, dict) or not dados.get("success"):
            erros = (dados.get("errors") if isinstance(dados, dict) else None) or []
            msg = "; ".join(str(e.get("message", "")) for e in erros if isinstance(e, dict)) or f"HTTP {status}"
            codigos = [int(e.get("code", 0) or 0) for e in erros if isinstance(e, dict)]
            raise ErroCloudflare(msg, status, codigos)
        return dados.get("result")


class CloudflareTunnelManager:
    """Gerencia o túnel da Cloudflare (link grátis ou domínio próprio)."""

    def __init__(self, config_file: str = CONFIG_NUVEM_FILE):
        self.config_file = config_file
        self.state = self._carregar_config()
        self._metrics_porta = 0
        self._vigia: Optional[threading.Thread] = None
        self._ultimo_religar = 0.0
        self._verif_cache: Optional[tuple] = None

    # ------------------------------------------------------------------ estado
    def _carregar_config(self) -> Dict[str, Any]:
        padrao: Dict[str, Any] = {
            "modo": "",
            "dominio": "",
            "zona": "",
            "zona_ativa": None,
            "nameservers": [],
            "tunnel_nome": "",
            "tunnel_uuid": "",
            "tunnel_token": "",
            "cname_destino": "",
            "registros_trocados": [],
            "quick_url": "",
            "porta_local": 8000,
            "desejado": False,
            "ativo": False,
            "endereco_ok": False,
            "endereco_testado_em": 0,
            "ultima_msg": "Nenhum túnel ligado.",
        }
        if os.path.exists(self.config_file):
            try:
                with open(self.config_file, "r", encoding="utf-8") as f:
                    dados = json.load(f)
                if isinstance(dados, dict):
                    padrao.update(dados)
            except Exception:
                falha_ignorada()
        # O UUID inventado das versões antigas nunca existiu na Cloudflare
        if padrao.get("tunnel_uuid") == "12345678-abcd-ef01-2345-6789abcdef01":
            padrao.update({"tunnel_uuid": "", "cname_destino": ""})
        return padrao

    def _salvar_config(self):
        try:
            os.makedirs(os.path.dirname(self.config_file) or ".", exist_ok=True)
            tmp = self.config_file + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.state, f, indent=2, ensure_ascii=False)
            try:
                os.chmod(tmp, 0o600)  # guarda a chave do túnel
            except OSError:
                pass
            os.replace(tmp, self.config_file)
        except Exception:
            falha_ignorada()

    # ------------------------------------------------------------- cloudflared
    def verificar_cloudflared_instalado(self) -> Dict[str, Any]:
        """Acha o cloudflared: o do APK (LUMI_CLOUDFLARED), o do sistema ou um ao lado do Lumi."""
        if self._verif_cache and time.time() - self._verif_cache[0] < 120:
            return dict(self._verif_cache[1])
        r = self._verificar_cloudflared()
        self._verif_cache = (time.time(), r)
        return dict(r)

    def _verificar_cloudflared(self) -> Dict[str, Any]:
        candidatos = [os.environ.get("LUMI_CLOUDFLARED", ""), shutil.which("cloudflared") or "",
                      "/usr/local/bin/cloudflared", "/usr/bin/cloudflared",
                      os.path.join(BASE_DIR, "cloudflared"), os.path.join(BASE_DIR, "cloudflared.exe")]
        caminho = next((p for p in candidatos if p and os.path.isfile(p) and os.access(p, os.X_OK)), None)
        if caminho:
            try:
                out = subprocess.check_output([caminho, "--version"], stderr=subprocess.STDOUT, timeout=10).decode()
                return {"instalado": True, "caminho": caminho, "versao": out.strip()}
            except Exception as e:
                return {"instalado": False, "caminho": caminho, "erro": f"O cloudflared não abriu: {e}"}

        if no_celular():
            return {"instalado": False, "caminho": None,
                    "instrucoes": "Esta versão do app não trouxe o programa do túnel para este celular. "
                                  "Atualize o Lumi Kids (as versões novas para celular de 64 bits já trazem)."}
        if platform.system() == "Windows":
            return {"instalado": False, "caminho": None,
                    "comando_instalacao": "winget install --id Cloudflare.cloudflared",
                    "instrucoes": "Instale o cloudflared neste computador (comando abaixo, no PowerShell) e tente de novo."}
        maquina = platform.machine().lower()
        arq = "arm64" if maquina in ("aarch64", "arm64") else "arm" if maquina.startswith("arm") else (
            "amd64" if maquina in ("x86_64", "amd64") else "386")
        comando = (
            "sudo curl -L --output /usr/local/bin/cloudflared "
            f"https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-{arq} "
            "&& sudo chmod +x /usr/local/bin/cloudflared"
        )
        return {"instalado": False, "caminho": None, "comando_instalacao": comando,
                "instrucoes": "Execute o comando sugerido no terminal do netbook para instalar o cloudflared."}

    def _argumentos_base(self) -> Optional[List[str]]:
        """Opções comuns. No celular, já com os endereços de entrada da Cloudflare (--edge)."""
        self._metrics_porta = _porta_livre()
        args = ["tunnel", "--no-autoupdate", "--metrics", f"127.0.0.1:{self._metrics_porta}"]
        if no_celular():
            ips = ips_da_borda_cloudflare()
            if not ips:
                return None
            for ip in ips:
                args += ["--edge", f"{ip}:7844"]
        return args

    def _abrir_processo(self, bin_cf: str, args: List[str], env_extra: Optional[dict] = None):
        global _tunnel_process
        env = dict(os.environ)
        env.update(env_extra or {})
        env.setdefault("HOME", DATA_DIR)
        log = open(LOG_TUNEL, "w", encoding="utf-8", errors="replace")
        try:
            _tunnel_process = subprocess.Popen([bin_cf] + args, stdout=log, stderr=subprocess.STDOUT,
                                               stdin=subprocess.DEVNULL, env=env, cwd=DATA_DIR)
        finally:
            log.close()  # o processo filho continua com a cópia dele
        return _tunnel_process

    def _rodando(self) -> bool:
        return bool(_tunnel_process and _tunnel_process.poll() is None)

    def _parar_processo(self):
        global _tunnel_process
        if self._rodando():
            try:
                _tunnel_process.terminate()
                _tunnel_process.wait(timeout=5)
            except Exception:
                try:
                    _tunnel_process.kill()
                except Exception:
                    falha_ignorada()
        _tunnel_process = None

    def conexoes_prontas(self) -> int:
        """Quantas conexões o cloudflared tem registradas na Cloudflare (0 = ainda não ligou)."""
        if not self._rodando() or not self._metrics_porta:
            return 0
        status, dados = _http_json("GET", f"http://127.0.0.1:{self._metrics_porta}/ready", timeout=3)
        if status == 200 and isinstance(dados, dict):
            return int(dados.get("readyConnections") or 0)
        return 0

    def _ler_log(self) -> str:
        try:
            with open(LOG_TUNEL, "r", encoding="utf-8", errors="replace") as f:
                return f.read()[-20000:]
        except OSError:
            return ""

    # --------------------------------------------------------- teste de verdade
    def url_publica(self) -> str:
        if self.state.get("modo") == "quick":
            return self.state.get("quick_url", "") if self._rodando() else ""
        if self.state.get("modo") == "dominio" and self.state.get("dominio"):
            return f"https://{self.state['dominio']}"
        return ""

    def testar_endereco(self) -> Dict[str, Any]:
        """Abre o endereço público e confere se quem respondeu foi ESTE aparelho."""
        url = self.url_publica()
        if not url or not self._rodando():
            ok, motivo = False, "O túnel não está ligado."
        else:
            status, dados = _http_json("GET", f"{url}/api/nuvem/eco", timeout=10)
            ok = status == 200 and isinstance(dados, dict) and dados.get("eco") == ECO
            if ok:
                motivo = "O endereço abriu de fora e respondeu por este aparelho."
            elif status == 0:
                motivo = "O endereço ainda não abre de fora (a troca de DNS pode levar algumas horas)."
            else:
                motivo = f"O endereço respondeu, mas não por este aparelho (HTTP {status})."
        self.state["endereco_ok"] = ok
        self.state["endereco_testado_em"] = int(time.time())
        self.state["ultima_msg"] = motivo
        self._salvar_config()
        return {"sucesso": ok, "endereco_ok": ok, "url": url, "mensagem": motivo}

    def _garantir_vigia(self):
        if self._vigia and self._vigia.is_alive():
            return
        self._vigia = threading.Thread(target=self._vigiar, name="LumiTunelVigia", daemon=True)
        self._vigia.start()

    def _vigiar(self):
        """Religa o túnel se ele cair e testa o endereço até ele abrir (depois, de vez em quando)."""
        proximo_teste = 0.0
        while self.state.get("desejado"):
            agora = time.time()
            if not self._rodando() and agora - self._ultimo_religar > 60:
                self._ultimo_religar = agora
                try:
                    if self.state.get("modo") == "dominio":
                        self.iniciar_tunnel_dominio(vigia=True)
                    elif self.state.get("modo") == "quick":
                        self.iniciar_tunnel_rapido(self.state.get("porta_local", 8000), vigia=True)
                except Exception:
                    falha_ignorada()
            if self._rodando() and agora >= proximo_teste and self.conexoes_prontas() > 0:
                r = self.testar_endereco()
                proximo_teste = agora + (600 if r.get("endereco_ok") else 45)
            time.sleep(15)

    def religar_se_estava_ligado(self):
        """Na abertura do servidor: se os pais deixaram o domínio ligado, liga de novo (em segundo plano).
        Ao ligar o celular o Wi-Fi ainda pode não ter conectado, então quem liga é a vigia, que insiste."""
        if self.state.get("desejado") and self.state.get("modo") == "dominio" and self.state.get("tunnel_token"):
            self._garantir_vigia()

    # ======================================================================
    # MODO 1: LINK GRÁTIS (trycloudflare.com)
    # ======================================================================
    def iniciar_tunnel_rapido(self, porta_local: int = 8000, vigia: bool = False) -> Dict[str, Any]:
        with _tunnel_lock:
            if self._rodando() and self.state.get("modo") == "quick" and self.state.get("quick_url"):
                url = self.state["quick_url"]
                return {"sucesso": True, "ativo": True, "modo": "quick", "url": url, "url_admin": f"{url}/admin",
                        "endereco_ok": bool(self.state.get("endereco_ok")), "mensagem": "O link grátis já está ligado."}

            verif = self.verificar_cloudflared_instalado()
            if not verif.get("instalado"):
                # Nunca inventa link: diz a verdade e explica o caminho que funciona.
                self.state.update({"ativo": False, "modo": "", "quick_url": "", "desejado": False,
                                   "ultima_msg": "Túnel indisponível: cloudflared não está instalado."})
                self._salvar_config()
                return {
                    "sucesso": False, "ativo": False, "indisponivel": True, "no_celular": no_celular(),
                    "erro": (
                        "No celular da criança o link de fora de casa ainda não funciona nesta versão do app. "
                        "Use o app Lumi Pais no mesmo Wi-Fi da casa (Painel > Acesso de outro aparelho > Em casa)."
                        if no_celular() else
                        "Para o link de fora de casa, instale o cloudflared neste computador: "
                        + verif.get("comando_instalacao", "")
                    ),
                }

            self._parar_processo()
            args = self._argumentos_base()
            if args is None:
                return {"sucesso": False, "ativo": False, "erro": "Sem internet: não achei a Cloudflare. Confira o Wi-Fi."}
            if no_celular():
                # O pedido do link passa pelo próprio Lumi (o cloudflared não acha o DNS no Android)
                args += ["--quick-service", f"http://127.0.0.1:{int(porta_local)}/interno/cloudflared"]
            args += ["--url", f"http://127.0.0.1:{int(porta_local)}"]
            try:
                self._abrir_processo(verif["caminho"], args)
            except Exception as e:
                return {"sucesso": False, "ativo": False, "erro": f"O túnel não abriu: {e}"}

            self.state.update({"modo": "quick", "porta_local": int(porta_local), "quick_url": "", "desejado": True,
                               "endereco_ok": False, "ultima_msg": "Pedindo o link grátis à Cloudflare..."})
            padrao = re.compile(r"https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com")
            url = ""
            for _ in range(40):
                m = padrao.search(self._ler_log())
                if m:
                    url = m.group(0)
                    break
                if not self._rodando():
                    break
                time.sleep(0.5)

            if not url:
                self._parar_processo()
                self.state.update({"ativo": False, "desejado": False, "quick_url": "",
                                   "ultima_msg": "A Cloudflare não entregou o link grátis."})
                self._salvar_config()
                return {"sucesso": False, "ativo": False,
                        "erro": "A Cloudflare não entregou o link grátis agora. Tente de novo em alguns minutos."}

            self.state.update({"quick_url": url, "ativo": True,
                               "ultima_msg": "Link criado. Testando se ele abre de fora (pode levar alguns minutos)..."})
            self._salvar_config()
        if not vigia:
            self._garantir_vigia()
        return {"sucesso": True, "ativo": True, "modo": "quick", "url": url, "url_admin": f"{url}/admin",
                "endereco_ok": False, "mensagem": "Link grátis criado. Ele aparece como 'no ar' quando abrir de fora."}

    # ======================================================================
    # MODO 2: DOMÍNIO PRÓPRIO, TUDO AUTOMÁTICO PELA API DA CLOUDFLARE
    # ======================================================================
    def configurar_dominio(self, endereco: str, token_api: str, porta_local: int = 8000, api=None) -> Dict[str, Any]:
        host = normalizar_endereco(endereco)
        if not host:
            return {"sucesso": False, "etapa": "endereco",
                    "erro": "Esse endereço não parece um domínio. Exemplo: lumi.meusite.com.br"}
        if not str(token_api or "").strip() and api is None:
            return {"sucesso": False, "etapa": "token", "erro": "Cole o token da API da Cloudflare. " + TEXTO_PERMISSOES}
        cf = api or CloudflareAPI(token_api)
        etapa = "token"
        try:
            verif = cf.req("GET", "/user/tokens/verify")
            if not isinstance(verif, dict) or verif.get("status") != "active":
                return {"sucesso": False, "etapa": etapa, "erro": "Esse token da Cloudflare não está ativo."}

            # 1. O domínio na conta da Cloudflare (acha; se não houver, tenta adicionar)
            etapa = "zona"
            zonas = cf.req("GET", "/zones", params={"per_page": 50}) or []
            candidatas = [z for z in zonas if host == z.get("name") or host.endswith("." + str(z.get("name")))]
            zona = max(candidatas, key=lambda z: len(z.get("name", ""))) if candidatas else None
            conta = (zona.get("account") or {}).get("id", "") if zona else ""
            if not conta:
                contas = cf.req("GET", "/accounts", params={"per_page": 5}) or []
                if not contas:
                    return {"sucesso": False, "etapa": etapa,
                            "erro": "O token não tem acesso a nenhuma conta. " + TEXTO_PERMISSOES}
                conta = contas[0].get("id", "")
            if not zona:
                nome_zona = zona_provavel(host)
                try:
                    zona = cf.req("POST", "/zones", {"name": nome_zona, "account": {"id": conta}, "type": "full",
                                                     "jump_start": True})  # copia os registros que já existem
                except ErroCloudflare as e:
                    if e.sem_permissao:
                        return {"sucesso": False, "etapa": etapa, "erro": (
                            f"Não achei {nome_zona} na sua Cloudflare e o token não pode adicioná-lo. "
                            f"No site da Cloudflare, toque em 'Adicionar um domínio', digite {nome_zona}, "
                            "escolha o plano Free e tente de novo aqui.")}
                    raise
            zona_ativa = zona.get("status") == "active"
            nameservers = list(zona.get("name_servers") or [])

            # 2. O túnel (reaproveita o do mesmo endereço)
            etapa = "tunel"
            nome_tunel = "lumi-kids-" + host.replace(".", "-")[:40]
            existentes = cf.req("GET", f"/accounts/{conta}/cfd_tunnel",
                                params={"name": nome_tunel, "is_deleted": "false"}) or []
            tunel = existentes[0] if existentes else cf.req(
                "POST", f"/accounts/{conta}/cfd_tunnel", {"name": nome_tunel, "config_src": "cloudflare"})
            tunel_id = (tunel or {}).get("id", "")
            if not tunel_id:
                return {"sucesso": False, "etapa": etapa, "erro": "A Cloudflare não devolveu o túnel criado."}
            cf.req("PUT", f"/accounts/{conta}/cfd_tunnel/{tunel_id}/configurations", {"config": {"ingress": [
                {"hostname": host, "service": f"http://127.0.0.1:{int(porta_local)}"},
                {"service": "http_status:404"},
            ]}})
            token_tunel = cf.req("GET", f"/accounts/{conta}/cfd_tunnel/{tunel_id}/token")
            if not isinstance(token_tunel, str) or not token_tunel:
                return {"sucesso": False, "etapa": etapa, "erro": "A Cloudflare não devolveu a chave do túnel."}

            # 3. O endereço aponta para o túnel (criado aqui; troca o apontamento antigo, ex.: o IP de casa)
            etapa = "dns"
            destino = f"{tunel_id}.cfargotunnel.com"
            registros = cf.req("GET", f"/zones/{zona['id']}/dns_records", params={"name": host}) or []
            trocados: List[str] = []
            ja_certo = False
            for r in registros:
                if r.get("type") == "CNAME" and r.get("content") == destino:
                    ja_certo = True
                    if not r.get("proxied"):
                        cf.req("PATCH", f"/zones/{zona['id']}/dns_records/{r['id']}", {"proxied": True})
                elif r.get("type") in ("A", "AAAA", "CNAME"):
                    cf.req("DELETE", f"/zones/{zona['id']}/dns_records/{r['id']}")
                    trocados.append(f"{r.get('type')} {r.get('content')}")
            if not ja_certo:
                cf.req("POST", f"/zones/{zona['id']}/dns_records", {
                    "type": "CNAME", "name": host, "content": destino, "proxied": True, "ttl": 1,
                    "comment": "Lumi Kids: tunel de fora de casa"})
        except ErroCloudflare as e:
            if e.status == 0:
                erro = "Sem conexão com a Cloudflare. Confira a internet do aparelho e tente de novo."
            elif etapa == "token" and (e.status in (400, 401, 403) or {1000, 6003, 6111} & set(e.codigos)):
                erro = ("A Cloudflare não aceitou esse token. Confira se copiou ele inteiro, sem espaço, "
                        "e se ele não foi apagado na Cloudflare.")
            else:
                dica = (" " + TEXTO_PERMISSOES) if e.sem_permissao else ""
                erro = f"A Cloudflare recusou (etapa: {etapa}): {e}.{dica}"
            return {"sucesso": False, "etapa": etapa, "erro": erro}

        with _tunnel_lock:
            self._parar_processo()
            self.state.update({
                "modo": "dominio", "dominio": host, "zona": zona.get("name", ""), "zona_ativa": zona_ativa,
                "nameservers": nameservers, "tunnel_nome": nome_tunel, "tunnel_uuid": tunel_id,
                "tunnel_token": token_tunel, "cname_destino": destino, "registros_trocados": trocados,
                "porta_local": int(porta_local), "quick_url": "", "endereco_ok": False, "desejado": True,
                "ultima_msg": "Domínio configurado na Cloudflare. Ligando o túnel...",
            })
            self._salvar_config()
        ligado = self.iniciar_tunnel_dominio()
        return {
            "sucesso": True,
            "dominio": host,
            "url": f"https://{host}",
            "zona": zona.get("name", ""),
            "zona_ativa": zona_ativa,
            "nameservers": nameservers,
            "registros_trocados": trocados,
            "tunel_ligado": bool(ligado.get("sucesso")),
            "erro_tunel": "" if ligado.get("sucesso") else ligado.get("erro", ""),
            "mensagem": (
                "Pronto na Cloudflare. Agora falta trocar os servidores DNS na Hostinger (veja abaixo)."
                if not zona_ativa else "Pronto. Testando se o endereço abre de fora..."
            ),
        }

    def configurar_tunnel(self, dominio: str, porta_local: int = 8000, token_api: str = "") -> Dict[str, Any]:
        """Nome antigo (rota /api/admin/nuvem/configurar)."""
        return self.configurar_dominio(dominio, token_api, porta_local=porta_local)

    def iniciar_tunnel_dominio(self, vigia: bool = False) -> Dict[str, Any]:
        with _tunnel_lock:
            if self._rodando() and self.state.get("modo") == "dominio":
                return {"sucesso": True, "ativo": True, "mensagem": "O túnel do domínio já está ligado."}
            token = self.state.get("tunnel_token", "")
            if not token or not self.state.get("dominio"):
                return {"sucesso": False, "ativo": False,
                        "erro": "Primeiro digite o endereço e cole o token da Cloudflare em 'Ligar domínio próprio'."}
            verif = self.verificar_cloudflared_instalado()
            if not verif.get("instalado"):
                return {"sucesso": False, "ativo": False, "indisponivel": True,
                        "erro": verif.get("instrucoes") or verif.get("erro") or "cloudflared não instalado."}
            self._parar_processo()
            args = self._argumentos_base()
            if args is None:
                return {"sucesso": False, "ativo": False, "erro": "Sem internet: não achei a Cloudflare. Confira o Wi-Fi."}
            try:
                # A chave vai pelo ambiente (não aparece na lista de processos)
                self._abrir_processo(verif["caminho"], args + ["run"], {"TUNNEL_TOKEN": token})
            except Exception as e:
                return {"sucesso": False, "ativo": False, "erro": f"O túnel não abriu: {e}"}
            self.state.update({"modo": "dominio", "ativo": True, "desejado": True, "endereco_ok": False,
                               "ultima_msg": "Túnel ligando. O endereço aparece como 'no ar' quando abrir de fora."})
            self._salvar_config()
            pid = _tunnel_process.pid if _tunnel_process else None
        if not vigia:
            self._garantir_vigia()
        return {"sucesso": True, "ativo": True, "pid": pid}

    def parar_tunnel(self) -> Dict[str, Any]:
        with _tunnel_lock:
            self.state["desejado"] = False
            self._parar_processo()
            self.state.update({"ativo": False, "endereco_ok": False, "ultima_msg": "Túnel desligado pelos pais."})
            self._salvar_config()
            return {"sucesso": True, "ativo": False}

    # ------------------------------------------------------------------ status
    def obter_status(self) -> Dict[str, Any]:
        esta_rodando = self._rodando()
        self.state["ativo"] = esta_rodando
        verif = self.verificar_cloudflared_instalado()
        ip_local = get_local_ip()
        porta = self.state.get("porta_local", 8000)
        url_publica = self.url_publica()
        endereco_ok = bool(esta_rodando and self.state.get("endereco_ok"))
        publico = {k: v for k, v in self.state.items() if k != "tunnel_token"}  # a chave não sai daqui
        publico["endereco_ok"] = endereco_ok
        return {
            "cloudflared": {k: v for k, v in verif.items() if k != "caminho"},
            "status": publico,
            "esta_rodando": esta_rodando,
            "conexoes": self.conexoes_prontas() if esta_rodando else 0,
            "modo": self.state.get("modo", ""),
            "disponivel": bool(verif.get("instalado")),
            "no_celular": no_celular(),
            "url_publica": url_publica,
            "url_admin_publica": f"{url_publica}/admin" if url_publica else "",
            "endereco_ok": endereco_ok,
            "dominio": {
                "endereco": self.state.get("dominio", ""),
                "zona": self.state.get("zona", ""),
                "zona_ativa": self.state.get("zona_ativa"),
                "nameservers": self.state.get("nameservers", []),
                "registros_trocados": self.state.get("registros_trocados", []),
                "configurado": bool(self.state.get("tunnel_token")),
            },
            "rede_local": {
                "ip_local": ip_local,
                "porta": porta,
                "url_local": f"http://{ip_local}:{porta}",
                "url_admin_local": f"http://{ip_local}:{porta}/admin",
            },
        }


def repassar_pedido_link_gratis(corpo: bytes, user_agent: str) -> tuple:
    """Ponte do celular: o cloudflared pede o link grátis ao Lumi, que repassa à Cloudflare."""
    req = urllib.request.Request(QUICK_API + "/tunnel", data=corpo or b"", method="POST",
                                 headers={"Content-Type": "application/json",
                                          "User-Agent": (user_agent or "cloudflared")[:80]})
    try:
        with urllib.request.urlopen(req, timeout=20, context=_contexto_ssl()) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        try:
            return e.code, e.read()
        except Exception:
            return e.code, b""
    except Exception:
        return 502, b'{"success":false,"errors":[{"message":"sem internet"}]}'


tunnel_mgr = CloudflareTunnelManager()

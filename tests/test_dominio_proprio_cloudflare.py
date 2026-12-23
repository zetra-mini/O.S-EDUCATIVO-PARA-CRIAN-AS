"""Domínio próprio com HTTPS automático pelo túnel da Cloudflare (sem porta aberta, também no celular)."""
import json
import os
import sys
import types

import pytest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)

import config_nuvem as cn  # noqa: E402

TUNEL_ID = "6ff42ae2-765d-4adf-8112-31c55c1551ef"
TOKEN_TUNEL = "eyJhIjoiYWJjIiwidCI6IjZmZjQyYWUyIiwicyI6Inh5eiJ9"


class CloudflareDeMentira:
    """Responde como a API v4 e guarda cada pedido para o teste conferir."""

    def __init__(self, zonas=None, registros=None, pode_criar_zona=True):
        self.pedidos = []
        self.zonas = zonas if zonas is not None else []
        self.registros = registros or []
        self.pode_criar_zona = pode_criar_zona

    def req(self, metodo, caminho, corpo=None, params=None):
        self.pedidos.append((metodo, caminho, corpo, params))
        if caminho == "/user/tokens/verify":
            return {"status": "active"}
        if caminho == "/zones" and metodo == "GET":
            return self.zonas
        if caminho == "/accounts":
            return [{"id": "conta1"}]
        if caminho == "/zones" and metodo == "POST":
            if not self.pode_criar_zona:
                raise cn.ErroCloudflare("Authentication error", 403, [10000])
            return {"id": "zona-nova", "name": corpo["name"], "status": "pending",
                    "name_servers": ["ada.ns.cloudflare.com", "bob.ns.cloudflare.com"]}
        if caminho.endswith("/cfd_tunnel") and metodo == "GET":
            return []
        if caminho.endswith("/cfd_tunnel") and metodo == "POST":
            return {"id": TUNEL_ID}
        if caminho.endswith("/configurations"):
            return {}
        if caminho.endswith("/token"):
            return TOKEN_TUNEL
        if caminho.endswith("/dns_records") and metodo == "GET":
            return self.registros
        return {}


class ProcessoDeMentira:
    pid = 4242

    def poll(self):
        return None

    def terminate(self):
        pass

    def wait(self, timeout=None):
        return 0


@pytest.fixture
def mgr(tmp_path, monkeypatch):
    m = cn.CloudflareTunnelManager(config_file=str(tmp_path / "config_nuvem.json"))
    abertos = []

    def abrir(bin_cf, args, env_extra=None):
        abertos.append((bin_cf, list(args), dict(env_extra or {})))
        monkeypatch.setattr(cn, "_tunnel_process", ProcessoDeMentira())
        return cn._tunnel_process

    monkeypatch.setattr(cn, "_tunnel_process", None)
    monkeypatch.setattr(m, "_abrir_processo", abrir)
    monkeypatch.setattr(m, "_garantir_vigia", lambda: None)
    monkeypatch.setattr(m, "verificar_cloudflared_instalado",
                        lambda: {"instalado": True, "caminho": "/x/libcloudflared.so", "versao": "t"})
    monkeypatch.setattr(m, "conexoes_prontas", lambda: 0)
    monkeypatch.delenv("JARVIS_ANDROID_EMBEDDED", raising=False)
    m.abertos = abertos
    return m


def test_endereco_e_dominio_comprado():
    assert cn.normalizar_endereco(" https://Lumi.MeuSite.com.br/admin ") == "lumi.meusite.com.br"
    assert cn.normalizar_endereco("meusite.com") == "meusite.com"
    for ruim in ("", "lumi", "189.10.20.30", "lumi..com", "-a.com", "a b.com"):
        assert cn.normalizar_endereco(ruim) is None, ruim
    assert cn.zona_provavel("lumi.meusite.com.br") == "meusite.com.br"
    assert cn.zona_provavel("lumi.meusite.com") == "meusite.com"
    assert cn.zona_provavel("meusite.com.br") == "meusite.com.br"


def test_faz_tudo_sozinho_e_troca_o_ip_de_casa(mgr):
    api = CloudflareDeMentira(
        zonas=[{"id": "z1", "name": "meusite.com.br", "status": "active", "account": {"id": "conta1"},
                "name_servers": ["ada.ns.cloudflare.com", "bob.ns.cloudflare.com"]}],
        registros=[{"id": "r1", "type": "A", "content": "189.10.20.30", "proxied": False}],
    )
    r = mgr.configurar_dominio("lumi.meusite.com.br", "", api=api)
    assert r["sucesso"] and r["zona_ativa"] and r["tunel_ligado"], r
    metodos = [(m, c) for m, c, _, _ in api.pedidos]
    # o IP de casa sai e entra o apontamento para o túnel, com o cadeado da Cloudflare (proxied)
    assert ("DELETE", "/zones/z1/dns_records/r1") in metodos
    criado = next(c for m, cam, c, _ in api.pedidos if m == "POST" and cam == "/zones/z1/dns_records")
    assert criado["type"] == "CNAME" and criado["content"] == f"{TUNEL_ID}.cfargotunnel.com" and criado["proxied"] is True
    assert r["registros_trocados"] == ["A 189.10.20.30"]
    # o túnel manda o endereço para o servidor do próprio aparelho
    conf = next(c for m, cam, c, _ in api.pedidos if cam.endswith("/configurations"))
    assert conf["config"]["ingress"][0] == {"hostname": "lumi.meusite.com.br", "service": "http://127.0.0.1:8000"}
    assert conf["config"]["ingress"][-1] == {"service": "http_status:404"}


def test_chave_do_tunel_nunca_sai_e_vai_pelo_ambiente(mgr):
    api = CloudflareDeMentira(zonas=[{"id": "z1", "name": "meusite.com", "status": "active", "account": {"id": "c"}}])
    assert mgr.configurar_dominio("lumi.meusite.com", "", api=api)["sucesso"]
    _, args, env = mgr.abertos[-1]
    assert env == {"TUNNEL_TOKEN": TOKEN_TUNEL}
    assert TOKEN_TUNEL not in " ".join(args) and args[-1] == "run" and "--no-autoupdate" in args
    st = mgr.obter_status()
    assert TOKEN_TUNEL not in json.dumps(st)
    assert st["dominio"]["configurado"] is True and st["url_publica"] == "https://lumi.meusite.com"
    # sem teste de fora, não diz que está no ar
    assert st["endereco_ok"] is False


def test_dominio_novo_mostra_os_servidores_dns_para_a_hostinger(mgr):
    api = CloudflareDeMentira(zonas=[])
    r = mgr.configurar_dominio("lumi.meusite.com.br", "", api=api)
    assert r["sucesso"] and r["zona_ativa"] is False
    assert r["nameservers"] == ["ada.ns.cloudflare.com", "bob.ns.cloudflare.com"]
    criada = next(c for m, cam, c, _ in api.pedidos if m == "POST" and cam == "/zones")
    assert criada["name"] == "meusite.com.br" and criada["jump_start"] is True
    assert "Hostinger" in r["mensagem"]


def test_token_sem_permissao_para_adicionar_explica_o_caminho(mgr):
    r = mgr.configurar_dominio("lumi.meusite.com.br", "", api=CloudflareDeMentira(zonas=[], pode_criar_zona=False))
    assert r["sucesso"] is False and "Adicionar um domínio" in r["erro"] and "meusite.com.br" in r["erro"]
    assert mgr.abertos == []


def test_sem_token_nao_tenta(mgr):
    r = mgr.configurar_dominio("lumi.meusite.com.br", "   ")
    assert r["sucesso"] is False and "token" in r["erro"].lower()


def test_no_celular_passa_os_enderecos_da_cloudflare(mgr, monkeypatch):
    monkeypatch.setenv("JARVIS_ANDROID_EMBEDDED", "1")
    monkeypatch.setattr(cn, "ips_da_borda_cloudflare", lambda: ["198.41.192.27", "198.41.200.73"])
    mgr.state.update({"dominio": "lumi.meusite.com", "tunnel_token": TOKEN_TUNEL, "modo": "dominio"})
    assert mgr.iniciar_tunnel_dominio()["sucesso"]
    _, args, _ = mgr.abertos[-1]
    assert args[args.index("--edge") + 1] == "198.41.192.27:7844" and "198.41.200.73:7844" in args

    # sem internet para achar a Cloudflare: diz a verdade, não abre nada
    monkeypatch.setattr(cn, "_tunnel_process", None)
    monkeypatch.setattr(cn, "ips_da_borda_cloudflare", lambda: [])
    r = mgr.iniciar_tunnel_dominio()
    assert r["sucesso"] is False and "internet" in r["erro"].lower()


def test_celular_ligado_antes_do_wifi_o_dominio_liga_quando_a_internet_chega(mgr, monkeypatch):
    # antes: uma tentativa só na abertura; sem Wi-Fi naquela hora, o domínio ficava fora até reabrir o app
    mgr.state.update({"dominio": "lumi.meusite.com", "tunnel_token": TOKEN_TUNEL, "modo": "dominio", "desejado": True})
    vigias = []
    monkeypatch.setattr(mgr, "_garantir_vigia", lambda: vigias.append(1))
    mgr.religar_se_estava_ligado()
    assert vigias == [1]

    monkeypatch.setenv("JARVIS_ANDROID_EMBEDDED", "1")
    redes = [[], [], ["198.41.192.27"]]  # as duas primeiras tentativas ainda sem internet
    monkeypatch.setattr(cn, "ips_da_borda_cloudflare", lambda: redes.pop(0) if len(redes) > 1 else redes[0])
    relogio = {"agora": 1000.0, "voltas": 0}

    def dormir(_segundos):
        relogio["agora"] += 61
        relogio["voltas"] += 1
        if mgr.abertos or relogio["voltas"] > 6:
            mgr.state["desejado"] = False

    monkeypatch.setattr(cn, "time", types.SimpleNamespace(time=lambda: relogio["agora"], sleep=dormir))
    mgr._vigiar()
    assert len(mgr.abertos) == 1 and relogio["voltas"] == 3


def test_link_gratis_no_celular_pede_pela_ponte_local(mgr, monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_ANDROID_EMBEDDED", "1")
    monkeypatch.setattr(cn, "ips_da_borda_cloudflare", lambda: ["198.41.192.27"])
    log = tmp_path / "cloudflared.log"
    log.write_text("INF |  https://ana-bia-cai.trycloudflare.com  |\n", encoding="utf-8")
    monkeypatch.setattr(cn, "LOG_TUNEL", str(log))
    r = mgr.iniciar_tunnel_rapido(8000)
    assert r["sucesso"] and r["url"] == "https://ana-bia-cai.trycloudflare.com" and r["endereco_ok"] is False
    _, args, _ = mgr.abertos[-1]
    assert args[args.index("--quick-service") + 1] == "http://127.0.0.1:8000/interno/cloudflared"


def test_so_fica_no_ar_quando_o_endereco_responde_por_este_aparelho(mgr, monkeypatch):
    mgr.state.update({"dominio": "lumi.meusite.com", "tunnel_token": TOKEN_TUNEL, "modo": "dominio"})
    mgr.iniciar_tunnel_dominio()
    monkeypatch.setattr(cn, "_http_json", lambda *a, **k: (200, {"eco": "de-outro-site"}))
    assert mgr.testar_endereco()["endereco_ok"] is False
    monkeypatch.setattr(cn, "_http_json", lambda *a, **k: (0, None))
    r = mgr.testar_endereco()
    assert r["endereco_ok"] is False and "DNS" in r["mensagem"]
    monkeypatch.setattr(cn, "_http_json", lambda *a, **k: (200, {"eco": cn.ECO}))
    assert mgr.testar_endereco()["endereco_ok"] is True
    assert mgr.obter_status()["endereco_ok"] is True


def test_uuid_inventado_das_versoes_antigas_some(tmp_path):
    arq = tmp_path / "config_nuvem.json"
    arq.write_text(json.dumps({"tunnel_uuid": "12345678-abcd-ef01-2345-6789abcdef01", "cname_destino": "x"}))
    m = cn.CloudflareTunnelManager(config_file=str(arq))
    assert m.state["tunnel_uuid"] == "" and m.state["cname_destino"] == ""
    fonte = open(os.path.join(RAIZ, "config_nuvem.py"), encoding="utf-8").read()
    assert fonte.count("12345678-abcd-ef01-2345-6789abcdef01") == 1  # só a limpeza


def test_rotas_eco_e_ponte_local():
    import run_server as rs

    class Req:
        def __init__(self, ip, headers=None):
            self.client_addr = (ip, 1)
            self.headers = headers or {}
            self.body = b"{}"
            self.method = "POST"
            self.path = "/interno/cloudflared/tunnel"

    assert json.loads(rs.api_nuvem_eco(Req("200.1.2.3")).body)["eco"] == cn.ECO
    assert rs.interno_cloudflared_link_gratis(Req("200.1.2.3")).status_code == 403
    assert rs.interno_cloudflared_link_gratis(Req("127.0.0.1", {"CF-Connecting-IP": "1.2.3.4"})).status_code == 403


def test_apk_leva_o_cloudflared_conferido():
    script = open(os.path.join(RAIZ, "deploy/android_app/build_apk.sh"), encoding="utf-8").read()
    assert "CLOUDFLARED_SHA256=" in script and "jniLibs/arm64-v8a/libcloudflared.so" in script
    assert "LUMI_EXIGIR_CLOUDFLARED" in script
    gradle = open(os.path.join(RAIZ, "deploy/android_app/app/build.gradle"), encoding="utf-8").read()
    assert "useLegacyPackaging true" in gradle
    java = open(os.path.join(RAIZ, "deploy/android_app/app/src/main/java/br/com/jarviskids/os/EmbeddedPythonServer.java"),
                encoding="utf-8").read()
    assert '"LUMI_CLOUDFLARED"' in java and "nativeLibraryDir" in java
    ci = open(os.path.join(RAIZ, ".github/workflows/build_packages.yml"), encoding="utf-8").read()
    assert 'LUMI_EXIGIR_CLOUDFLARED: "1"' in ci


def test_painel_nao_diz_online_sem_testar_nem_pede_cname_manual():
    html = open(os.path.join(RAIZ, "templates/painel_pais.html"), encoding="utf-8").read()
    assert "Online e Criptografado" not in html
    assert "Copiar Entrada CNAME" not in html and "dns-cname-destino" not in html
    assert 'id="nuvem-token-input"' in html and 'type="password" id="nuvem-token-input"' in html
    assert "Hostinger" in html and "renderDominioAdmin" in html


def test_mensagens_claras_para_token_errado_e_sem_internet(mgr):
    class Recusa(CloudflareDeMentira):
        def __init__(self, erro):
            super().__init__()
            self.erro = erro

        def req(self, metodo, caminho, corpo=None, params=None):
            raise self.erro

    # respostas reais da Cloudflare (conferidas): token no formato certo mas falso, e token mal colado
    r = mgr.configurar_dominio("lumi.meusite.com", "", api=Recusa(cn.ErroCloudflare("Invalid API Token", 401, [1000])))
    assert "não aceitou esse token" in r["erro"]
    r = mgr.configurar_dominio("lumi.meusite.com", "", api=Recusa(cn.ErroCloudflare("Invalid request headers", 400, [6003])))
    assert "não aceitou esse token" in r["erro"]
    r = mgr.configurar_dominio("lumi.meusite.com", "", api=Recusa(cn.ErroCloudflare("sem conexão", 0)))
    assert r["erro"].startswith("Sem conexão com a Cloudflare") and "recusou" not in r["erro"]

"""Nobi — site oficial + checkout PIX (Mercado Pago) com entrega automática da licença Pais PRO.

Roda na Render (render.yaml na raiz do repositório). Assina as licenças com o PRÓPRIO
planos_assinatura.py do app, então o código LUMI2-... é exatamente o que o Nobi valida.

Variáveis de ambiente (painel da Render → Environment; NUNCA no repositório):
  MERCADO_PAGO_ACCESS_TOKEN  token de produção do Mercado Pago (obrigatório para vender)
  MERCADO_PAGO_PUBLIC_KEY    chave pública do Mercado Pago (reservada para cartão no futuro)
  LUMI_RSA_N_HEX             módulo da chave RSA-2048 em hex (o mesmo PUBLIC_KEY_N_HEX do app)
  LUMI_RSA_D_HEX             expoente privado da chave RSA-2048 em hex
  MP_WEBHOOK_SECRET          (opcional) assinatura secreta dos webhooks do Mercado Pago
  APK_KIDS_URL / APK_PAIS_URL / WHATSAPP_ESCOLA  (opcionais) links mostrados no site
"""
import asyncio
import datetime
import functools
import hashlib
import hmac
import http.client
import json
import logging
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
SITE_DIR = os.path.join(RAIZ, "deploy", "site_oficial")
if RAIZ not in sys.path:
    sys.path.insert(0, RAIZ)

import apps_dos_pais  # noqa: E402  (endereço do Nobi Pais publicado)
import planos_assinatura  # noqa: E402  (fonte única da assinatura das licenças)
import versao_nova  # noqa: E402  (fonte única da última versão publicada)
from microdot import Microdot, Response, send_file  # noqa: E402

logger = logging.getLogger("lumi_checkout")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

MP_API = "https://api.mercadopago.com"
PLANOS = {
    "mensal": {"titulo": "Nobi Pais PRO Mensal", "valor": 24.90, "dias": 35},
    "anual": {"titulo": "Nobi Pais PRO Anual", "valor": 179.00, "dias": 370},
    "vitalicio": {"titulo": "Nobi Pais PRO Vitalício", "valor": 299.90, "dias": 0},
}
TOLERANCIA_VALOR = 0.05
_RE_EMAIL = re.compile(r"^[\x21-\x7e]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$")

app = Microdot()


# --------------------------------------------------------------------------- utilidades

def email_valido(email) -> str:
    e = str(email or "").strip().lower()
    return e if _RE_EMAIL.match(e) and '"' not in e and "\\" not in e else ""


def _json(dados, status=200):
    return Response(body=json.dumps(dados, ensure_ascii=False), status_code=status,
                    headers={"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"})


class ErroMercadoPago(Exception):
    pass


def _extrair_env_colado(chave: str) -> str:
    """Lê variável de ambiente tolerando colagens com 'CHAVE=', aspas ou bloco .env multilinha."""
    val = os.environ.get(chave, "")
    if not val or not val.strip():
        bloco = os.environ.get("MERCADO_PAGO_ACCESS_TOKEN", "")
        if "\n" in bloco or "\r" in bloco:
            for linha in bloco.splitlines():
                m = re.match(rf"^\s*{re.escape(chave)}\s*=\s*(.+?)\s*$", linha)
                if m:
                    val = m.group(1)
                    break
    val = str(val or "").strip()
    val = re.sub(rf"^\s*{re.escape(chave)}\s*=\s*", "", val)
    return val.strip().strip("\"'").strip()


def _obter_mp_token() -> str:
    """Extrai token ASCII puro do Mercado Pago, mesmo se colado com quebras de linha ou comentários."""
    bruto = _extrair_env_colado("MERCADO_PAGO_ACCESS_TOKEN")
    if not bruto:
        return ""
    m = re.search(r"((?:APP_USR|TEST)-[A-Za-z0-9_-]{10,})", bruto)
    if m:
        return m.group(1)
    primeira = bruto.splitlines()[0].split("#", 1)[0].strip().strip("\"'")
    limpo = re.sub(r"[^\x21-\x7e]", "", primeira)
    return limpo


def _obter_rsa_par():
    """Retorna (n, d) inteiros validados ou levanta ErroMercadoPago amigável."""
    n_raw = _extrair_env_colado("LUMI_RSA_N_HEX")
    d_raw = _extrair_env_colado("LUMI_RSA_D_HEX")
    n_m = re.search(r"[0-9a-fA-F]{64,}", n_raw)
    d_m = re.search(r"[0-9a-fA-F]{64,}", d_raw)
    n_hex = n_m.group(0) if n_m else re.sub(r"\s+", "", n_raw)
    d_hex = d_m.group(0) if d_m else re.sub(r"\s+", "", d_raw)
    if not n_hex or not d_hex:
        raise ErroMercadoPago("Chave da licença não configurada no servidor (LUMI_RSA_N_HEX/LUMI_RSA_D_HEX).")
    try:
        return int(n_hex, 16), int(d_hex, 16)
    except ValueError as e:
        raise ErroMercadoPago("Chave RSA mal formatada na Render (cole apenas o valor hexadecimal em LUMI_RSA_N_HEX e LUMI_RSA_D_HEX).") from e


def _licenca_pronta() -> bool:
    try:
        _obter_rsa_par()
        return True
    except ErroMercadoPago:
        return False


def _traduzir_erro_mp(msg: str) -> str:
    low = (msg or "").lower()
    if "invalid access token" in low or "unauthorized" in low or "invalid_token" in low:
        return "Token do Mercado Pago inválido ou expirado (verifique MERCADO_PAGO_ACCESS_TOKEN na Render)."
    if "without key enabled" in low or "qr render" in low:
        return "Sua conta do Mercado Pago precisa ter uma Chave PIX cadastrada para gerar QR Code."
    return f"Mercado Pago: {msg}"


def chamar_mercado_pago(metodo: str, caminho: str, corpo=None, idempotencia: str = ""):
    """Chamada HTTP à API oficial do Mercado Pago (os testes trocam esta função por uma falsa)."""
    token = _obter_mp_token()
    if not token:
        raise ErroMercadoPago("Pagamento ainda não configurado (MERCADO_PAGO_ACCESS_TOKEN).")
    cab = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if idempotencia:
        cab["X-Idempotency-Key"] = idempotencia
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else None
    try:
        req = urllib.request.Request(MP_API + caminho, data=dados, headers=cab, method=metodo)
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            err_json = json.loads(e.read().decode("utf-8", "replace"))
            msg = err_json.get("message") or err_json.get("error") or str(e)
        except Exception:
            msg = str(e)
        raise ErroMercadoPago(_traduzir_erro_mp(msg)) from e
    except urllib.error.URLError as e:
        raise ErroMercadoPago("Mercado Pago fora do ar no momento. Tente de novo em instantes.") from e
    except (http.client.HTTPException, ValueError, UnicodeError, TimeoutError, OSError) as e:
        logger.warning("Falha HTTP/formato ao chamar Mercado Pago: %s", type(e).__name__)
        raise ErroMercadoPago("Falha ao conectar com o Mercado Pago (verifique o formato de MERCADO_PAGO_ACCESS_TOKEN na Render).") from e


def conferir_pagamento(pag: dict, email: str):
    """(ok, plano ou motivo). Confere status, e-mail e valor no pagamento que VEIO do Mercado Pago."""
    if not isinstance(pag, dict) or pag.get("status") != "approved":
        return False, str((pag or {}).get("status") or "desconhecido")
    meta = pag.get("metadata") or {}
    plano = str(meta.get("plano") or "")
    if plano not in PLANOS:
        return False, "plano_invalido"
    if str(meta.get("email") or "").strip().lower() != email:
        return False, "email_diferente"
    if pag.get("currency_id") not in (None, "BRL"):
        return False, "moeda_invalida"
    try:
        valor = float(pag.get("transaction_amount") or 0)
    except (TypeError, ValueError):
        valor = 0.0
    if valor < PLANOS[plano]["valor"] - TOLERANCIA_VALOR:
        return False, "valor_menor"
    return True, plano


def _data_aprovacao(pag: dict) -> datetime.date:
    txt = str(pag.get("date_approved") or "")
    try:
        return datetime.datetime.fromisoformat(txt.replace("Z", "+00:00")).astimezone(datetime.timezone.utc).date()
    except ValueError:
        return datetime.datetime.now(datetime.timezone.utc).date()


def emitir_licenca(email: str, plano: str, aprovado_em: datetime.date) -> str:
    """Assina com planos_assinatura.assinar_codigo_licenca_rsa usando a chave das variáveis de ambiente.

    A validade conta do dia da aprovação: consultar de novo dias depois devolve a mesma data final.
    """
    n, d = _obter_rsa_par()
    if plano == "vitalicio":
        return planos_assinatura.assinar_codigo_licenca_rsa(email, n, d, vitalicia_cliente=True)
    hoje = datetime.datetime.now(datetime.timezone.utc).date()
    dias = max(1, PLANOS[plano]["dias"] - (hoje - aprovado_em).days)
    return planos_assinatura.assinar_codigo_licenca_rsa(email, n, d, dias_validade=dias)


# Limite simples por IP: 30 pedidos por minuto
_VISITAS = {}


def limite_excedido(request, maximo: int = 30, rota: str = "") -> bool:
    ip = request.headers.get("X-Forwarded-For") or ""
    if not ip and request.client_addr:
        ip = request.client_addr[0]
    ip = str(ip or "?").split(",")[0].strip() + "|" + rota
    agora = time.monotonic()
    lista = [t for t in _VISITAS.get(ip, []) if agora - t < 60]
    lista.append(agora)
    _VISITAS[ip] = lista
    if len(_VISITAS) > 5000:
        _VISITAS.clear()
    return len(lista) > maximo


# --------------------------------------------------------------------------- site

@app.route("/healthz")
def healthz(request):
    return Response(body="ok", status_code=200, headers={"Content-Type": "text/plain"})


# O site mostra o robô, as cores, os quartos e a lista de jogos do próprio app: mudou no app, muda no site.
ROBO_MARCA = "<!-- nobi:robo -->"
ROBO_RESERVA = '<img src="img/bicho-robo.webp" width="480" height="480" alt="">'


@functools.lru_cache(maxsize=1)
def robo_do_app() -> str:
    """O desenho do robô (com roupas e bichinhos) tirado da tela da criança. '' se não achar."""
    try:
        with open(os.path.join(RAIZ, "templates", "hud_jarvis.html"), encoding="utf-8") as f:
            html = f.read()
        inicio = html.rfind("<svg", 0, html.index('id="pou-svg"'))
        nivel = 0
        for marca in re.finditer(r"<svg\b|</svg>", html[inicio:]):
            nivel += -1 if marca.group() == "</svg>" else 1
            if nivel == 0:
                return html[inicio:inicio + marca.end()]
    except (OSError, ValueError):
        pass
    logger.warning("robô do app não encontrado: o site usa a figura")
    return ""


@app.route("/")
def index(request):
    with open(os.path.join(SITE_DIR, "index.html"), encoding="utf-8") as f:
        pagina = f.read().replace(ROBO_MARCA, robo_do_app() or ROBO_RESERVA)
    return Response(body=pagina, status_code=200,
                    headers={"Content-Type": "text/html; charset=utf-8", "Cache-Control": "max-age=120"})


@app.route("/nobi/<arquivo>")
def do_app(request, arquivo):
    origem = {"jogos_dados.js": ("jogos_dados.js", "application/javascript; charset=utf-8"),
              "temas.css": ("kid_temas.css", "text/css; charset=utf-8")}.get(arquivo)
    if not origem:
        return _json({"ok": False}, 404)
    return send_file(os.path.join(RAIZ, "static", "mobile", origem[0]), content_type=origem[1], max_age=300)


@app.route("/nobi/quartos/<nome>")
def quarto_do_app(request, nome):
    arquivo = os.path.join(RAIZ, "static", "mobile", "quartos", nome)
    if re.fullmatch(r"tema_quarto_[a-z]+\.svg", nome or "") and os.path.isfile(arquivo):
        return send_file(arquivo, content_type="image/svg+xml", max_age=3600)
    return _json({"ok": False}, 404)


@app.route("/fonts/<nome>")
def fonte_do_site(request, nome):
    arquivo = os.path.join(SITE_DIR, "fonts", nome)
    if re.fullmatch(r"[a-z]+\.woff2", nome or "") and os.path.isfile(arquivo):
        return send_file(arquivo, content_type="font/woff2", max_age=31536000)
    return _json({"ok": False}, 404)


@app.route("/privacidade")
@app.route("/privacidade/<qual>")
def privacidade_site(request, qual="kids"):
    import pagina_privacidade
    return Response(
        body=pagina_privacidade.pagina_html(qual),
        status_code=200,
        headers={"Content-Type": "text/html; charset=utf-8"},
    )


@app.route("/termos")
def termos_site(request):
    import pagina_privacidade
    return Response(
        body=pagina_privacidade.pagina_html("termos"),
        status_code=200,
        headers={"Content-Type": "text/html; charset=utf-8"},
    )


@app.route("/pais")
@app.route("/app-pais")
def painel_pais_web_pwa(request):
    """Painel Web / PWA instalável na Tela de Início do iPhone (iOS Safari), Android e Desktop."""
    return send_file(os.path.join(SITE_DIR, "pais_pwa.html"), max_age=120)


@app.route("/pais/manifest.json")
def manifest_pais_pwa(request):
    return send_file(
        os.path.join(RAIZ, "static", "pais-manifest.json"),
        content_type="application/manifest+json; charset=utf-8",
        max_age=3600,
    )


@app.route("/pais/sw.js")
def sw_pais_pwa(request):
    caminho = os.path.join(RAIZ, "static", "pais-sw.js")
    with open(caminho, "rb") as f:
        corpo = f.read()
    return Response(
        body=corpo,
        status_code=200,
        headers={
            "Content-Type": "application/javascript; charset=utf-8",
            "Service-Worker-Allowed": "/",
            "Cache-Control": "no-cache",
        },
    )


@app.route("/static/icons/<nome>")
def icone_estatico_pwa(request, nome):
    if re.fullmatch(r"pais-icon-(180|192|512)\.png", nome or ""):
        arq = os.path.join(RAIZ, "static", "icons", nome)
        if os.path.isfile(arq):
            return send_file(arq, max_age=86400)
    return _json({"ok": False}, 404)


@app.route("/static/js/jarvis_aes256_gcm.js")
def js_aes_pwa(request):
    return send_file(os.path.join(RAIZ, "static", "js", "jarvis_aes256_gcm.js"), max_age=86400)


@app.route("/<arquivo>")
def arquivo_site(request, arquivo):
    if arquivo in ("estilos.css", "checkout.js", "site.js", "robots.txt", "sitemap.xml", "llms.txt"):
        return send_file(os.path.join(SITE_DIR, arquivo), max_age=300)
    return _json({"ok": False, "erro": "Não encontrado."}, 404)


@app.route("/img/<nome>")
def imagem(request, nome):
    if re.fullmatch(r"[a-z0-9_-]+\.(png|jpg|webp)", nome or "") and os.path.isfile(os.path.join(SITE_DIR, "img", nome)):
        tipo = "image/webp" if nome.endswith(".webp") else None  # o microdot não conhece .webp
        return send_file(os.path.join(SITE_DIR, "img", nome), content_type=tipo, max_age=86400)
    return _json({"ok": False}, 404)


@app.route("/api/checkout/config")
async def config_site(request):
    """Links públicos do site, download dos apps e IDs opcionais de Pixel/GA4 para Ads."""
    # última versão publicada no GitHub (guardada por algumas horas); sem resposta, o site usa a página de versões
    ultima = await asyncio.to_thread(versao_nova.ultima_publicada)
    apk = (ultima or {}).get("apk", "")
    versao = ultima["versao"] if apk else ""
    return _json({
        "ok": True,
        "versao": versao,
        "apk_kids_url": _extrair_env_colado("APK_KIDS_URL") or apk,
        "apk_pais_url": _extrair_env_colado("APK_PAIS_URL") or (apps_dos_pais.apk_android(versao) if versao else ""),
        "whatsapp_escola": re.sub(r"\D", "", _extrair_env_colado("WHATSAPP_ESCOLA")),
        "meta_pixel_id": re.sub(r"\D", "", _extrair_env_colado("META_PIXEL_ID")),
        "ga4_measurement_id": re.sub(r"[^A-Za-z0-9_-]", "", _extrair_env_colado("GA4_MEASUREMENT_ID")),
        "tiktok_pixel_id": re.sub(r"[^A-Za-z0-9_-]", "", _extrair_env_colado("TIKTOK_PIXEL_ID")),
        "pagamento_configurado": bool(_obter_mp_token()),
        "licenca_configurada": _licenca_pronta(),
        "precos": {k: v["valor"] for k, v in PLANOS.items()},
    })


# --------------------------------------------------------------------------- checkout

@app.route("/api/checkout/criar", methods=["POST"])
def criar(request):
    if limite_excedido(request, 30, "criar"):
        return _json({"ok": False, "erro": "Muitas tentativas. Espere um minuto."}, 429)
    if planos_assinatura.MODO_CODIGO_ABERTO_GRATUITO:
        # O Nobi é gratuito: nunca cobrar por algo que já está liberado para todos
        return _json({"ok": False, "gratuito": True,
                      "erro": "O Nobi agora é 100% gratuito. Não precisa pagar nada!"}, 410)
    dados = request.json or {}
    email = email_valido(dados.get("email"))
    plano = str(dados.get("plano") or "")
    whatsapp = re.sub(r"\D", "", str(dados.get("whatsapp") or ""))[:15]
    utm_raw = dados.get("utm") if isinstance(dados.get("utm"), dict) else {}
    utm_limpo = {
        str(k)[:32]: str(v)[:120]
        for k, v in utm_raw.items()
        if k in ("utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "ttclid") and v
    }
    if not email:
        return _json({"ok": False, "erro": "Digite um e-mail válido."}, 400)
    if plano not in PLANOS:
        return _json({"ok": False, "erro": "Plano inválido."}, 400)
    p = PLANOS[plano]
    expira = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=30))
    meta_mp = {"email": email, "plano": plano, "whatsapp": whatsapp}
    meta_mp.update(utm_limpo)
    try:
        if _obter_mp_token():
            # Garante que a chave RSA consegue emitir a licença ANTES de cobrar o PIX do cliente
            emitir_licenca(email, plano, datetime.date.today())
        pag = chamar_mercado_pago("POST", "/v1/payments", {
            "transaction_amount": p["valor"],
            "description": p["titulo"],
            "payment_method_id": "pix",
            "external_reference": f"lumi:{email}",
            "payer": {"email": email},
            "metadata": meta_mp,
            "date_of_expiration": expira.strftime("%Y-%m-%dT%H:%M:%S.000+00:00"),
        }, idempotencia=str(uuid.uuid4()))
    except ErroMercadoPago as e:
        return _json({"ok": False, "erro": str(e)}, 502)
    except Exception as e:
        logger.exception("Erro inesperado ao criar PIX")
        return _json({"ok": False, "erro": f"Erro interno ao gerar PIX ({type(e).__name__})."}, 502)
    tx = ((pag.get("point_of_interaction") or {}).get("transaction_data") or {})
    logger.info("PIX criado %s (%s)", pag.get("id"), plano)
    return _json({
        "ok": True,
        "payment_id": str(pag.get("id") or ""),
        "qr_code": tx.get("qr_code", ""),
        "qr_code_base64": tx.get("qr_code_base64", ""),
        "ticket_url": tx.get("ticket_url", ""),
        "valor": p["valor"],
    })


def _licenca_do_pagamento(payment_id: str, email: str):
    pag = chamar_mercado_pago("GET", f"/v1/payments/{payment_id}")
    ok, info = conferir_pagamento(pag, email)
    if not ok:
        return {"ok": info in ("pending", "in_process", "authorized"), "status": info}
    codigo = emitir_licenca(email, info, _data_aprovacao(pag))
    return {"ok": True, "status": "approved", "plano": info, "codigo_licenca": codigo}


@app.route("/api/checkout/status")
def status(request):
    if limite_excedido(request, 60, "status"):  # a tela consulta a cada 4 s
        return _json({"ok": False, "erro": "Muitas tentativas. Espere um minuto."}, 429)
    email = email_valido(request.args.get("email"))
    pid = re.sub(r"\D", "", str(request.args.get("id") or ""))
    if not email or not pid:
        return _json({"ok": False, "erro": "Informe o pagamento e o e-mail."}, 400)
    try:
        return _json(_licenca_do_pagamento(pid, email))
    except ErroMercadoPago as e:
        return _json({"ok": False, "erro": str(e)}, 502)
    except Exception as e:
        logger.exception("Erro inesperado ao consultar status PIX")
        return _json({"ok": False, "erro": f"Erro interno ao consultar pagamento ({type(e).__name__})."}, 502)


def _buscar_licenca_por_email(email: str):
    """Localiza automaticamente no Mercado Pago a compra aprovada mais vantajosa deste e-mail."""
    candidatos = []
    consultas = [
        {"external_reference": f"lumi:{email}", "status": "approved", "sort": "date_created", "criteria": "desc", "limit": 15},
        {"status": "approved", "sort": "date_created", "criteria": "desc", "limit": 50},
    ]
    vistos = set()
    for params in consultas:
        q = urllib.parse.urlencode(params)
        busca = chamar_mercado_pago("GET", f"/v1/payments/search?{q}")
        for pag in (busca.get("results") or []):
            pid = str((pag or {}).get("id") or "")
            if pid in vistos:
                continue
            vistos.add(pid)
            ok, plano = conferir_pagamento(pag, email)
            if ok:
                aprov = _data_aprovacao(pag)
                peso = 99_999_999 if plano == "vitalicio" else (aprov + datetime.timedelta(days=PLANOS[plano]["dias"])).toordinal()
                candidatos.append((peso, plano, aprov))
        if candidatos:
            break
    if not candidatos:
        return {"ok": False, "status": "nao_encontrado"}
    candidatos.sort(key=lambda x: x[0], reverse=True)
    _, melhor_plano, melhor_data = candidatos[0]
    codigo = emitir_licenca(email, melhor_plano, melhor_data)
    return {"ok": True, "status": "approved", "plano": melhor_plano, "codigo_licenca": codigo}


@app.route("/api/checkout/reenviar", methods=["POST"])
def reenviar(request):
    """Recuperação automática apenas pelo e-mail da compra (ou com payment_id opcional)."""
    if limite_excedido(request, 8, "reenviar"):
        return _json({"ok": False, "erro": "Muitas tentativas. Espere um minuto."}, 429)
    dados = request.json or {}
    email = email_valido(dados.get("email"))
    pid = re.sub(r"\D", "", str(dados.get("payment_id") or ""))
    if not email:
        return _json({"ok": False, "erro": "Digite o e-mail usado na compra."}, 400)
    try:
        res = _licenca_do_pagamento(pid, email) if pid else _buscar_licenca_por_email(email)
    except ErroMercadoPago as e:
        return _json({"ok": False, "erro": str(e)}, 502)
    except Exception as e:
        logger.exception("Erro inesperado ao reenviar licença")
        return _json({"ok": False, "erro": f"Erro interno ao recuperar licença ({type(e).__name__})."}, 502)
    if res.get("status") != "approved":
        return _json({"ok": False, "erro": "Nenhuma compra aprovada encontrada para este e-mail."}, 404)
    return _json(res)


def assinatura_webhook_ok(headers, data_id: str) -> bool:
    segredo = os.environ.get("MP_WEBHOOK_SECRET", "").strip()
    if not segredo:
        return True
    partes = dict(p.strip().split("=", 1) for p in str(headers.get("x-signature") or "").split(",") if "=" in p)
    manifesto = f"id:{data_id};request-id:{headers.get('x-request-id') or ''};ts:{partes.get('ts', '')};"
    esperado = hmac.new(segredo.encode(), manifesto.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado, partes.get("v1", ""))


@app.route("/api/checkout/webhook", methods=["POST"])
def webhook(request):
    """Aviso do Mercado Pago. Não guarda nada: a licença sai em /status conferindo direto no Mercado Pago."""
    corpo = request.json or {}
    data_id = re.sub(r"\D", "", str((corpo.get("data") or {}).get("id") or request.args.get("data.id") or ""))
    if not data_id:
        return _json({"ok": True})
    if not assinatura_webhook_ok(request.headers, data_id):
        return _json({"ok": False, "erro": "assinatura inválida"}, 401)
    try:
        pag = chamar_mercado_pago("GET", f"/v1/payments/{data_id}")
        logger.info("Webhook: pagamento %s está %s", data_id, pag.get("status"))
    except ErroMercadoPago as e:
        logger.warning("Webhook: %s", e)
    return _json({"ok": True})


if __name__ == "__main__":
    porta = int(os.environ.get("PORT", "10000"))
    logger.info("Nobi checkout na porta %d", porta)
    app.run(host="0.0.0.0", port=porta)

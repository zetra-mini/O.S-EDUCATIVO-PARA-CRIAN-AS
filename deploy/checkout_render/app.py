"""Lumi — site oficial + checkout PIX (Mercado Pago) com entrega automática da licença Pais PRO.

Roda na Render (render.yaml na raiz do repositório). Assina as licenças com o PRÓPRIO
planos_assinatura.py do app, então o código LUMI2-... é exatamente o que o Lumi valida.

Variáveis de ambiente (painel da Render → Environment; NUNCA no repositório):
  MERCADO_PAGO_ACCESS_TOKEN  token de produção do Mercado Pago (obrigatório para vender)
  MERCADO_PAGO_PUBLIC_KEY    chave pública do Mercado Pago (reservada para cartão no futuro)
  LUMI_RSA_N_HEX             módulo da chave RSA-2048 em hex (o mesmo PUBLIC_KEY_N_HEX do app)
  LUMI_RSA_D_HEX             expoente privado da chave RSA-2048 em hex
  MP_WEBHOOK_SECRET          (opcional) assinatura secreta dos webhooks do Mercado Pago
  APK_KIDS_URL / APK_PAIS_URL / WHATSAPP_ESCOLA  (opcionais) links mostrados no site
"""
import datetime
import hashlib
import hmac
import json
import logging
import os
import re
import sys
import time
import urllib.error
import urllib.request
import uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
SITE_DIR = os.path.join(RAIZ, "deploy", "site_oficial")
if RAIZ not in sys.path:
    sys.path.insert(0, RAIZ)

import planos_assinatura  # noqa: E402  (fonte única da assinatura das licenças)
from microdot import Microdot, Response, send_file  # noqa: E402

logger = logging.getLogger("lumi_checkout")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

MP_API = "https://api.mercadopago.com"
PLANOS = {
    "mensal": {"titulo": "Lumi Pais PRO Mensal", "valor": 24.90, "dias": 35},
    "anual": {"titulo": "Lumi Pais PRO Anual", "valor": 179.00, "dias": 370},
    "vitalicio": {"titulo": "Lumi Pais PRO Vitalício", "valor": 299.90, "dias": 0},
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


def chamar_mercado_pago(metodo: str, caminho: str, corpo=None, idempotencia: str = ""):
    """Chamada HTTP à API oficial do Mercado Pago (os testes trocam esta função por uma falsa)."""
    token = os.environ.get("MERCADO_PAGO_ACCESS_TOKEN", "").strip()
    if not token:
        raise ErroMercadoPago("Pagamento ainda não configurado (MERCADO_PAGO_ACCESS_TOKEN).")
    cab = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if idempotencia:
        cab["X-Idempotency-Key"] = idempotencia
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else None
    req = urllib.request.Request(MP_API + caminho, data=dados, headers=cab, method=metodo)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("message") or str(e)
        except Exception:
            msg = str(e)
        raise ErroMercadoPago(f"Mercado Pago: {msg}") from e
    except urllib.error.URLError as e:
        raise ErroMercadoPago("Mercado Pago fora do ar. Tente de novo em instantes.") from e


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
    n_hex = os.environ.get("LUMI_RSA_N_HEX", "").strip()
    d_hex = os.environ.get("LUMI_RSA_D_HEX", "").strip()
    if not n_hex or not d_hex:
        raise ErroMercadoPago("Chave da licença não configurada no servidor (LUMI_RSA_N_HEX/LUMI_RSA_D_HEX).")
    n, d = int(n_hex, 16), int(d_hex, 16)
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


@app.route("/")
def index(request):
    return send_file(os.path.join(SITE_DIR, "index.html"), max_age=300)


@app.route("/<arquivo>")
def arquivo_site(request, arquivo):
    if arquivo in ("estilos.css", "checkout.js", "robots.txt", "sitemap.xml", "llms.txt"):
        return send_file(os.path.join(SITE_DIR, arquivo), max_age=300)
    return _json({"ok": False, "erro": "Não encontrado."}, 404)


@app.route("/img/<nome>")
def imagem(request, nome):
    if re.fullmatch(r"[a-z0-9_-]+\.(png|jpg)", nome or "") and os.path.isfile(os.path.join(SITE_DIR, "img", nome)):
        return send_file(os.path.join(SITE_DIR, "img", nome), max_age=86400)
    return _json({"ok": False}, 404)


@app.route("/api/checkout/config")
def config_site(request):
    """Links públicos do site, download dos apps e IDs opcionais de Pixel/GA4 para Ads."""
    return _json({
        "ok": True,
        "apk_kids_url": os.environ.get("APK_KIDS_URL", ""),
        "apk_pais_url": os.environ.get("APK_PAIS_URL", ""),
        "whatsapp_escola": re.sub(r"\D", "", os.environ.get("WHATSAPP_ESCOLA", "")),
        "meta_pixel_id": re.sub(r"\D", "", os.environ.get("META_PIXEL_ID", "")),
        "ga4_measurement_id": re.sub(r"[^A-Za-z0-9_-]", "", os.environ.get("GA4_MEASUREMENT_ID", "")),
        "tiktok_pixel_id": re.sub(r"[^A-Za-z0-9_-]", "", os.environ.get("TIKTOK_PIXEL_ID", "")),
        "pagamento_configurado": bool(os.environ.get("MERCADO_PAGO_ACCESS_TOKEN", "").strip()),
        "precos": {k: v["valor"] for k, v in PLANOS.items()},
    })


# --------------------------------------------------------------------------- checkout

@app.route("/api/checkout/criar", methods=["POST"])
def criar(request):
    if limite_excedido(request, 30, "criar"):
        return _json({"ok": False, "erro": "Muitas tentativas. Espere um minuto."}, 429)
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
        pag = chamar_mercado_pago("POST", "/v1/payments", {
            "transaction_amount": p["valor"],
            "description": p["titulo"],
            "payment_method_id": "pix",
            "payer": {"email": email},
            "metadata": meta_mp,
            "date_of_expiration": expira.strftime("%Y-%m-%dT%H:%M:%S.000+00:00"),
        }, idempotencia=str(uuid.uuid4()))
    except ErroMercadoPago as e:
        return _json({"ok": False, "erro": str(e)}, 502)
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


@app.route("/api/checkout/reenviar", methods=["POST"])
def reenviar(request):
    """O pai perdeu o código: número do pagamento (está no comprovante PIX) + e-mail → mesmo código."""
    if limite_excedido(request, 10, "reenviar"):
        return _json({"ok": False, "erro": "Muitas tentativas. Espere um minuto."}, 429)
    dados = request.json or {}
    email = email_valido(dados.get("email"))
    pid = re.sub(r"\D", "", str(dados.get("payment_id") or ""))
    if not email or not pid:
        return _json({"ok": False, "erro": "Informe o número do pagamento e o e-mail."}, 400)
    try:
        res = _licenca_do_pagamento(pid, email)
    except ErroMercadoPago as e:
        return _json({"ok": False, "erro": str(e)}, 502)
    if res.get("status") != "approved":
        return _json({"ok": False, "erro": "Pagamento não aprovado ou de outro e-mail."}, 404)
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
    logger.info("Lumi checkout na porta %d", porta)
    app.run(host="0.0.0.0", port=porta)

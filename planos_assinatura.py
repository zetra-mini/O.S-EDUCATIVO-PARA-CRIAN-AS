# -*- coding: utf-8 -*-
"""
Nobi Kids OS — Gestão de Planos (Freemium + Pais PRO), Trial de 7 dias,
Licenciamento Assimétrico RSA-2048 Offline (anti-keygen / anti-tamper)
e Resumo para WhatsApp dos Pais.

Segurança contra engenharia reversa:
- O app carrega SOMENTE a Chave Pública RSA-2048 (n, e).
- A Chave Privada fica 100% fora do aplicativo e fora do repositório Git.
- Mesmo descompilando todo o APK, é matematicamente impossível gerar uma licença válida.
- Toda leitura do plano PRO revalida a assinatura criptográfica do token salvo:
  editar config.json manualmente para "plano_assinatura": "pro" NÃO funciona.
- A IA 100% Local (on-device) é sempre o padrão gratuito em todos os planos.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import json
import re
import urllib.parse
from typing import Any, Dict, Optional, Tuple

TRIAL_DIAS_PADRAO = 7

# Projeto 100% Gratuito e de Código Aberto (MIT): todos os recursos liberados sem assinatura.
MODO_CODIGO_ABERTO_GRATUITO = True

# Chave PÚBLICA RSA-2048 oficial do Nobi Kids (segura para ir no APK; somente verifica)
PUBLIC_KEY_N_HEX = (
    "0xaca78c7038e016aea2de1ece5345c228e7f5dfffaead5aeb7c17910cc3e159130d25a8b23d1aa210"
    "31cbb549326fa144c1a9b7e93d4dfca11526f537421e82fcd1751af354a14ff994fb0f61f8f70635"
    "1ea41703a6fce8f49ea7d70a1bd5ad1a0aecf3f9d4a1502434d73234c9d5bcc7c8da516f8b5bb8d8"
    "d4e85bd71dbcdf4e0799fdb6759afa8d34eb76057027cf5a88f5c10c0a46a1995d8544ca52cf0dbd"
    "62e24ffe1f93e32e0ce41166f0904582751fb885af864df650c9ab53a47b682dbd5303e3ddcf8523"
    "dd656fc2f3f6d67a5581941d079eeb7f381ae84f7bc3ca6b8fe57f60bf06ba4466f3b04889c40dd7"
    "2ba9fa0e438177c5f1c20ed52e76769f"
)
PUBLIC_KEY_E = 65537
_RSA_MODULUS_BYTES = 256  # 2048 bits
# Prefixo DigestInfo ASN.1 DER para SHA-256 (PKCS#1 v1.5)
_SHA256_DER_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")

PRECOS_OFICIAIS = {
    "moeda": "BRL",
    "mensal": 24.90,
    "mensal_formatado": "R$ 24,90/mês",
    "anual": 179.00,
    "anual_formatado": "R$ 179,00/ano",
    "economia_anual_pct": 40,
    # Compra única (pague uma vez, use para sempre). O preço real vem da Google Play.
    "vitalicio": 299.90,
    "vitalicio_formatado": "R$ 299,90 (pagamento único)",
    "trial_dias": TRIAL_DIAS_PADRAO,
}

# IDs dos produtos no Google Play Console (iguais aos do PlayBillingManager.java)
PRODUTO_PLAY_MENSAL = "lumi_pais_pro_mensal"
PRODUTO_PLAY_ANUAL = "lumi_pais_pro_anual"
PRODUTO_PLAY_VITALICIO = "lumi_pais_pro_vitalicio"   # produto de compra única (não é assinatura)
# Quantos dias o Nobi da criança aceita sem o app dos pais reconfirmar com a Google Play
PLAY_JANELA_DIAS_ASSINATURA = 14
PLAY_JANELA_DIAS_VITALICIO = 90

# ------------------------------------------------------------------------------
# Recibo da Google Play (anti-fraude)
# Cada compra vem com um recibo (JSON) assinado pela Google com RSA/SHA1. O Nobi da criança
# só libera o PRO se a assinatura bater com a CHAVE DE LICENÇA do app no Play Console
# (Play Console > o app > Monetização > Configuração da monetização > Licenciamento).
# Essa chave é pública (pode ir no APK e no GitHub). Cole aqui o texto base64 inteiro:
PLAY_CHAVE_LICENCA_B64 = ""
PACOTE_APP_PAIS = "br.com.nobikids.pais"
_SHA1_DER_PREFIX = bytes.fromhex("3021300906052b0e03021a05000414")


def _der_ler(dados: bytes, pos: int) -> Tuple[int, int, int]:
    """Lê um item DER: devolve (tag, início do conteúdo, fim do conteúdo)."""
    tag = dados[pos]
    tam = dados[pos + 1]
    pos += 2
    if tam & 0x80:
        n = tam & 0x7F
        tam = int.from_bytes(dados[pos:pos + n], "big")
        pos += n
    return tag, pos, pos + tam


def chave_publica_de_spki_b64(chave_b64: str) -> Tuple[int, int]:
    """Extrai (n, e) de uma chave pública RSA X.509 (SubjectPublicKeyInfo) em base64."""
    der = base64.b64decode("".join((chave_b64 or "").split()))
    _, ini, _ = _der_ler(der, 0)                 # SEQUENCE SubjectPublicKeyInfo
    _, ini_alg, fim_alg = _der_ler(der, ini)     # SEQUENCE AlgorithmIdentifier
    tag, ini_bits, _ = _der_ler(der, fim_alg)    # BIT STRING
    if tag != 0x03:
        raise ValueError("chave sem BIT STRING")
    rsa = der[ini_bits + 1:]                     # pula o byte de "bits não usados"
    _, ini_seq, _ = _der_ler(rsa, 0)             # SEQUENCE RSAPublicKey
    _, ini_n, fim_n = _der_ler(rsa, ini_seq)
    _, ini_e, fim_e = _der_ler(rsa, fim_n)
    return int.from_bytes(rsa[ini_n:fim_n], "big"), int.from_bytes(rsa[ini_e:fim_e], "big")


def verificar_recibo_play(
    recibo_json: str,
    assinatura_b64: str,
    produto_esperado: str = "",
    token_esperado: str = "",
    chave_b64: Optional[str] = None,
) -> Tuple[bool, str]:
    """Confere o recibo assinado pela Google Play (RSA PKCS#1 v1.5 com SHA1), 100% offline."""
    chave = PLAY_CHAVE_LICENCA_B64 if chave_b64 is None else chave_b64
    if not chave.strip():
        return False, ("A chave de licença da Google Play ainda não foi configurada no Nobi "
                       "(PLAY_CHAVE_LICENCA_B64). Compra não confirmada.")
    if not recibo_json or not assinatura_b64:
        return False, "Recibo da Google Play ausente. Atualize o app Nobi Pais e toque em Restaurar compra."
    try:
        n, e = chave_publica_de_spki_b64(chave)
        tam = (n.bit_length() + 7) // 8
        sig = base64.b64decode(assinatura_b64)
        if len(sig) != tam:
            return False, "Assinatura do recibo com tamanho inválido."
        em = pow(int.from_bytes(sig, "big"), e, n).to_bytes(tam, "big")
        t = _SHA1_DER_PREFIX + hashlib.sha1(recibo_json.encode("utf-8")).digest()
        esperado = b"\x00\x01" + b"\xff" * (tam - len(t) - 3) + b"\x00" + t
        if em != esperado:
            return False, "Recibo da Google Play com assinatura inválida."
        dados = json.loads(recibo_json)
    except Exception:
        return False, "Não foi possível conferir o recibo da Google Play."
    if dados.get("packageName") != PACOTE_APP_PAIS:
        return False, "Recibo de outro aplicativo."
    if int(dados.get("purchaseState", 0) or 0) != 0:
        return False, "A compra ainda não foi paga."
    if produto_esperado and dados.get("productId") != produto_esperado:
        return False, "O recibo é de outro produto."
    if token_esperado and dados.get("purchaseToken") != token_esperado:
        return False, "O recibo não corresponde a esta compra."
    return True, ""


LIMITES_POR_PLANO: Dict[str, Dict[str, Any]] = {
    "free": {
        "nome": "Plano Grátis",
        "ia_local": True,
        "ia_nuvem_propria_pais": True,
        "max_missoes_ativas": 3,
        "max_apps_sempre_liberados": 1,
        "max_perfis_crianca": 1,
        "travar_tela_missao": False,
        "progressao_automatica": False,
        "resumo_whatsapp": False,
        "relatorio_avancado": False,
        "multiplos_filhos": False,
    },
    "trial": {
        "nome": "Pais PRO (Teste Grátis 7 dias)",
        "ia_local": True,
        "ia_nuvem_propria_pais": True,
        "max_missoes_ativas": 999,
        "max_apps_sempre_liberados": 999,
        "max_perfis_crianca": 10,
        "travar_tela_missao": True,
        "progressao_automatica": True,
        "resumo_whatsapp": True,
        "relatorio_avancado": True,
        "multiplos_filhos": True,
    },
    "pro": {
        "nome": "Pais PRO",
        "ia_local": True,
        "ia_nuvem_propria_pais": True,
        "max_missoes_ativas": 999,
        "max_apps_sempre_liberados": 999,
        "max_perfis_crianca": 10,
        "travar_tela_missao": True,
        "progressao_automatica": True,
        "resumo_whatsapp": True,
        "relatorio_avancado": True,
        "multiplos_filhos": True,
        "modo_escola": False,
    },
    "escola": {
        "nome": "Licença Escolar",
        "ia_local": True,
        "ia_nuvem_propria_pais": True,
        "max_missoes_ativas": 999,
        "max_apps_sempre_liberados": 999,
        "max_perfis_crianca": 500,
        "travar_tela_missao": True,
        "progressao_automatica": True,
        "resumo_whatsapp": True,
        "relatorio_avancado": True,
        "multiplos_filhos": True,
        "modo_escola": True,
    },
}


def _agora_utc() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def _parse_iso(valor: Optional[str]) -> Optional[datetime.datetime]:
    if not valor or not isinstance(valor, str):
        return None
    try:
        dt = datetime.datetime.fromisoformat(valor.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt
    except ValueError:
        return None


def _pkcs1_v15_em(mensagem: bytes, tamanho_bytes: int = _RSA_MODULUS_BYTES) -> bytes:
    """Monta o bloco EM PKCS#1 v1.5 SHA-256 padrão (RFC 8017 §9.2)."""
    digest = hashlib.sha256(mensagem).digest()
    t = _SHA256_DER_PREFIX + digest
    ps_len = tamanho_bytes - len(t) - 3
    if ps_len < 8:
        raise ValueError("Tamanho de módulo RSA insuficiente.")
    return b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t


def assinar_codigo_licenca_rsa(
    email: str,
    private_n: int,
    private_d: int,
    plano: str = "pro",
    dias_validade: int = 35,
    vitalicia_dev: bool = False,
    vitalicia_cliente: bool = False,
    nome_escola: str = "",
    max_alunos: int = 0,
) -> str:
    """
    Assina uma licença LUMI2-<payload>.<assinatura> usando a chave privada RSA-2048.
    Usado SOMENTE fora do app (no PC do desenvolvedor ou servidor de checkout).
    Suporta planos 'pro' (família), 'escola' (institucional) e vitalicia_dev.
    """
    email_limpo = (email or "").strip().lower()
    if not email_limpo or "@" not in email_limpo:
        raise ValueError("Informe um e-mail válido para gerar a licença.")
    escola_limpa = (nome_escola or "").strip()[:80]
    if escola_limpa:
        plano_limpo = "escola"
    else:
        plano_limpo = plano if plano in ("pro", "trial", "escola") else "pro"
    if vitalicia_dev or vitalicia_cliente:
        expira = "2099-12-31"
    else:
        expira = (_agora_utc() + datetime.timedelta(days=max(1, int(dias_validade)))).date().isoformat()

    dados: Dict[str, Any] = {"e": email_limpo, "p": plano_limpo, "x": expira}
    if vitalicia_dev:
        dados["dev"] = True
    if plano_limpo == "escola":
        dados["esc"] = escola_limpa or "Escola Parceira"
        dados["alu"] = max(1, int(max_alunos or 50))
    if not vitalicia_dev and vitalicia_cliente:
        dados["v"] = True  # família que comprou o vitalício (ex.: pagou por Pix)

    payload = json.dumps(dados, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")

    em = _pkcs1_v15_em(b64_payload.encode("ascii"))
    sig_int = pow(int.from_bytes(em, "big"), private_d, private_n)
    sig_bytes = sig_int.to_bytes(_RSA_MODULUS_BYTES, "big")
    b64_sig = base64.urlsafe_b64encode(sig_bytes).decode("ascii").rstrip("=")
    return f"LUMI2-{b64_payload}.{b64_sig}"


def validar_codigo_licenca(
    codigo: str,
    agora: Optional[datetime.datetime] = None,
    public_n: Optional[int] = None,
    public_e: int = PUBLIC_KEY_E,
) -> Tuple[bool, Dict[str, Any]]:
    """
    Valida uma licença assinada RSA-2048 (LUMI2-...) 100% offline usando apenas a chave pública.
    Qualquer código adulterado ou forjado sem a chave privada é rejeitado.
    """
    if not codigo or not isinstance(codigo, str):
        return False, {"erro": "Código de licença vazio."}
    limpo = codigo.strip()
    if not limpo.startswith("LUMI2-") or "." not in limpo:
        return False, {"erro": "Formato de código inválido. Use o padrão oficial LUMI2-..."}

    corpo, sig_b64 = limpo[6:].rsplit(".", 1)
    try:
        sig_pad = "=" * (-len(sig_b64) % 4)
        sig_bytes = base64.urlsafe_b64decode(sig_b64 + sig_pad)
        if len(sig_bytes) != _RSA_MODULUS_BYTES:
            return False, {"erro": "Assinatura criptográfica com tamanho inválido."}
        n = public_n if public_n is not None else int(PUBLIC_KEY_N_HEX, 16)
        em_verificado = pow(int.from_bytes(sig_bytes, "big"), public_e, n).to_bytes(_RSA_MODULUS_BYTES, "big")
        em_esperado = _pkcs1_v15_em(corpo.encode("ascii"))
        if em_verificado != em_esperado:
            return False, {"erro": "Assinatura criptográfica da licença inválida."}
    except Exception:
        return False, {"erro": "Falha ao verificar assinatura da licença."}

    pad = "=" * (-len(corpo) % 4)
    try:
        dados = json.loads(base64.urlsafe_b64decode(corpo + pad).decode("utf-8"))
    except Exception:
        return False, {"erro": "Conteúdo da licença corrompido."}

    expira_str = str(dados.get("x") or "")
    try:
        expira_dt = datetime.datetime.fromisoformat(expira_str + "T23:59:59+00:00")
    except ValueError:
        return False, {"erro": "Data de validade inválida na licença."}

    ref = agora or _agora_utc()
    if ref > expira_dt:
        return False, {"erro": f"Licença expirada em {expira_str}.", "expira_em": expira_str}

    return True, {
        "email": str(dados.get("e") or ""),
        "plano": str(dados.get("p") or "pro"),
        "expira_em": expira_str,
        "vitalicia_dev": bool(dados.get("dev", False)),
        "vitalicia": bool(dados.get("dev", False) or dados.get("v", False)),
        "nome_escola": str(dados.get("esc") or ""),
        "max_alunos": int(dados.get("alu") or 0),
    }


def garantir_estado_plano_inicial(config: Dict[str, Any]) -> Dict[str, Any]:
    """
    Retorna uma cópia atualizada da configuração garantindo que novos usuários
    comecem automaticamente no teste grátis de 7 dias (barreira zero na entrada).
    Não muta o dicionário recebido.
    """
    novo = dict(config or {})
    if not novo.get("plano_assinatura"):
        agora = _agora_utc()
        fim_trial = agora + datetime.timedelta(days=TRIAL_DIAS_PADRAO)
        novo["plano_assinatura"] = "trial"
        novo["plano_trial_inicio"] = agora.isoformat()
        novo["plano_trial_fim"] = fim_trial.isoformat()
        novo["plano_trial_usado"] = True
    return novo


def resolver_estado_plano(
    config: Dict[str, Any],
    agora: Optional[datetime.datetime] = None,
    public_n: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Calcula o plano efetivo atual (free / trial / pro), revalidando criptograficamente
    o token RSA-2048 sempre que o plano salvo for 'pro' (impede edição manual do config.json).
    """
    cfg = garantir_estado_plano_inicial(config)
    ref = agora or _agora_utc()

    token_licenca = str(cfg.get("plano_licenca_token") or "").strip()
    if MODO_CODIGO_ABERTO_GRATUITO:
        # Mantém suporte opcional a crachá institucional caso uma escola configure identificação,
        # mas por padrão libera 100% dos recursos gratuitamente para todas as famílias e escolas.
        if token_licenca:
            ok_tok, info_tok = validar_codigo_licenca(token_licenca, agora=ref, public_n=public_n)
            if ok_tok and info_tok.get("plano") == "escola":
                esc = str(info_tok.get("nome_escola") or "Escola Parceira")
                alu = max(1, int(info_tok.get("max_alunos") or 500))
                lim_esc = dict(LIMITES_POR_PLANO["escola"])
                lim_esc["max_perfis_crianca"] = alu
                return {
                    "plano_salvo": "escola",
                    "plano_efetivo": "escola",
                    "origem_pro": "open_source_escola",
                    "nome_plano": f"Edição Escolar Gratuita — {esc}",
                    "is_pro": True,
                    "is_escola": True,
                    "nome_escola": esc,
                    "max_alunos": alu,
                    "em_trial": False,
                    "vitalicia_dev": False,
                    "vitalicio": True,
                    "trial_usado": False,
                    "dias_restantes": 99999,
                    "expira_em": "",
                    "email_assinante": str(info_tok.get("email") or ""),
                    "ia_padrao": "local",
                    "open_source": True,
                    "limites": lim_esc,
                    "precos": dict(PRECOS_OFICIAIS),
                }
        lim_livre = dict(LIMITES_POR_PLANO["pro"])
        lim_livre["nome"] = "100% Gratuito & Código Aberto"
        lim_livre["max_perfis_crianca"] = 500
        return {
            "plano_salvo": "pro",
            "plano_efetivo": "pro",
            "origem_pro": "open_source",
            "nome_plano": "100% Gratuito & Código Aberto (MIT)",
            "is_pro": True,
            "is_escola": False,
            "nome_escola": "",
            "max_alunos": 500,
            "em_trial": False,
            "vitalicia_dev": False,
            "vitalicio": True,
            "trial_usado": False,
            "dias_restantes": 99999,
            "expira_em": "",
            "email_assinante": "",
            "ia_padrao": "local",
            "open_source": True,
            "limites": lim_livre,
            "precos": dict(PRECOS_OFICIAIS),
        }

    plano_salvo = str(cfg.get("plano_assinatura") or "free").strip().lower()
    plano_efetivo = "free"
    dias_restantes = 0
    expira_em = ""
    vitalicia_dev = False
    vitalicio = False
    is_escola = False
    nome_escola = ""
    max_alunos = 0
    email_assinante = str(cfg.get("plano_email") or "")

    token_licenca = str(cfg.get("plano_licenca_token") or "").strip()
    play_ativo = bool(cfg.get("plano_play_billing_ativo", False))
    play_token = str(cfg.get("plano_play_purchase_token") or "").strip()
    play_exp_dt = _parse_iso(cfg.get("plano_play_expira_em"))
    origem_pro = ""

    if token_licenca:
        ok_tok, info_tok = validar_codigo_licenca(token_licenca, agora=ref, public_n=public_n)
        if ok_tok and info_tok.get("plano") in ("pro", "escola"):
            plano_efetivo = str(info_tok.get("plano"))
            origem_pro = "licenca_escola" if plano_efetivo == "escola" else "licenca_rsa"
            expira_em = str(info_tok.get("expira_em") or "")
            email_assinante = str(info_tok.get("email") or email_assinante)
            vitalicia_dev = bool(info_tok.get("vitalicia_dev", False))
            if plano_efetivo == "escola":
                is_escola = True
                nome_escola = str(info_tok.get("nome_escola") or "Escola Parceira")
                max_alunos = max(1, int(info_tok.get("max_alunos") or 50))
            vitalicio = bool(info_tok.get("vitalicia", vitalicia_dev))
            if vitalicio:
                dias_restantes = 99999
            else:
                exp_dt = _parse_iso(f"{expira_em}T23:59:59+00:00")
                if exp_dt is not None:
                    dias_restantes = max(1, (exp_dt - ref).days + 1)
    elif play_ativo and len(play_token) >= 16 and play_exp_dt is not None and ref <= play_exp_dt:
        plano_efetivo = "pro"
        origem_pro = "google_play"
        vitalicio = str(cfg.get("plano_play_product_id") or "") == PRODUTO_PLAY_VITALICIO
        if vitalicio:
            dias_restantes = 99999
            expira_em = ""
        else:
            expira_em = play_exp_dt.date().isoformat()
            dias_restantes = max(1, (play_exp_dt - ref).days + 1)
    elif plano_salvo == "trial":
        fim_dt = _parse_iso(cfg.get("plano_trial_fim"))
        if fim_dt is not None and ref <= fim_dt:
            plano_efetivo = "trial"
            delta_segundos = max(0.0, (fim_dt - ref).total_seconds())
            dias_restantes = max(1, int((delta_segundos + 86399) // 86400))
            expira_em = fim_dt.date().isoformat()
        else:
            plano_efetivo = "free"

    limites = dict(LIMITES_POR_PLANO.get(plano_efetivo, LIMITES_POR_PLANO["free"]))
    if is_escola and max_alunos > 0:
        limites["max_perfis_crianca"] = max_alunos
    if vitalicia_dev:
        nome_plano = "Pais PRO Vitalício (Família do Criador)"
    elif is_escola:
        nome_plano = f"Licença Escolar — {nome_escola} (até {max_alunos} alunos)"
    elif vitalicio:
        nome_plano = "Pais PRO Vitalício"
    elif origem_pro == "google_play":
        nome_plano = "Pais PRO (Google Play)"
    else:
        nome_plano = limites["nome"]
    return {
        "plano_salvo": plano_salvo,
        "plano_efetivo": plano_efetivo,
        "origem_pro": origem_pro,
        "nome_plano": nome_plano,
        "is_pro": plano_efetivo in ("pro", "trial", "escola"),
        "is_escola": is_escola,
        "nome_escola": nome_escola,
        "max_alunos": max_alunos,
        "em_trial": plano_efetivo == "trial",
        "vitalicia_dev": vitalicia_dev,
        "vitalicio": vitalicio,
        "trial_usado": bool(cfg.get("plano_trial_usado", False)),
        "dias_restantes": dias_restantes,
        "expira_em": expira_em,
        "email_assinante": email_assinante,
        "ia_padrao": "local",
        "limites": limites,
        "precos": dict(PRECOS_OFICIAIS),
    }


def plano_permite(
    config: Dict[str, Any],
    recurso: str,
    quantidade_atual: int = 0,
    agora: Optional[datetime.datetime] = None,
    public_n: Optional[int] = None,
) -> Tuple[bool, str]:
    """Verifica se o plano efetivo permite um recurso ou limite específico."""
    estado = resolver_estado_plano(config, agora=agora, public_n=public_n)
    limites = estado["limites"]

    if recurso == "nova_missao":
        max_m = int(limites.get("max_missoes_ativas", 3))
        if quantidade_atual >= max_m:
            return (
                False,
                f"O Plano Grátis permite até {max_m} missões ativas ao mesmo tempo. "
                "Ative o Pais PRO para missões ilimitadas!",
            )
        return True, ""

    if recurso == "app_sempre_liberado":
        max_a = int(limites.get("max_apps_sempre_liberados", 1))
        if quantidade_atual >= max_a:
            return (
                False,
                f"O Plano Grátis permite {max_a} app sempre liberado. "
                "Ative o Pais PRO para liberar quantos apps quiser!",
            )
        return True, ""

    permitido = bool(limites.get(recurso, False))
    if not permitido:
        return (
            False,
            "Este recurso faz parte do Pais PRO (7 dias grátis). "
            "Ative o teste gratuito ou sua assinatura na aba Plano PRO.",
        )
    return True, ""


def numero_para_whatsapp(texto: str) -> str:
    """O número do jeito que a família escreve: (11) 99999-8888, 011 99999-8888, +55 11... Sem o país, vale o Brasil (55)."""
    digitos = "".join(ch for ch in str(texto or "") if ch.isdigit()).lstrip("0")
    return "55" + digitos if re.fullmatch(r"[1-9][1-9](9\d{8}|[2-5]\d{7})", digitos) else digitos


def montar_resumo_whatsapp(
    nome_crianca: str,
    estrelas: int,
    livros_lidos: int,
    missoes: list,
    minutos_desenho_restantes: int = 0,
    periodo: str = "diario",
    numero_whatsapp: str = "",
    missoes_feitas: Optional[int] = None,
    moedas_ganhas: Optional[int] = None,
    minutos_assistidos: Optional[int] = None,
    ia_no_aparelho: bool = True,
) -> Dict[str, Any]:
    """
    Texto do resumo do dia ou dos últimos 7 dias, pronto para o WhatsApp dos pais, e o link que abre a conversa.
    `missoes` são as de hoje; o que passou do dia (7 dias, moedas, minutos) vem contado em números. O que não
    foi medido (None) não aparece.
    """
    crianca = (nome_crianca or "Pequeno Herói").strip()
    semanal = periodo == "semanal"
    lista = [m for m in (missoes if isinstance(missoes, list) else []) if isinstance(m, dict)]
    concluidas = [m for m in lista if m.get("cumprida") or m.get("concluida")]
    esperando = [m for m in lista if m not in concluidas and m.get("aguardando_aprovacao")]
    pendentes = [m for m in lista if m not in concluidas and m not in esperando]
    feitas = len(concluidas) if missoes_feitas is None else int(missoes_feitas)

    def nomes(itens: list) -> str:
        return ", ".join(str(m.get("titulo") or "Missão") for m in itens[:4]) + (" e outras" if len(itens) > 4 else "")

    def tempo(minutos: int) -> str:
        horas, resto = divmod(max(0, int(minutos)), 60)
        return f"{horas} h {resto} min" if horas else f"{resto} min"

    linhas = [
        f"🤖 *Nobi Kids: {'os últimos 7 dias' if semanal else 'o dia'} de {crianca}*",
        "",
        f"✅ Missões feitas: *{feitas}*" + ("" if semanal or not lista else f" de {max(feitas, len(lista))}"),
        f"📚 Histórias lidas: *{int(livros_lidos or 0)}*",
    ]
    if minutos_assistidos is not None:
        resta = f" (ainda pode ver {tempo(minutos_desenho_restantes)})" if minutos_desenho_restantes > 0 else ""
        linhas.append(f"📺 Desenhos: *{tempo(minutos_assistidos)}*{resta}")
    elif minutos_desenho_restantes > 0:
        linhas.append(f"📺 Desenhos: ainda pode ver *{tempo(minutos_desenho_restantes)}*")
    if moedas_ganhas is not None:
        linhas.append(f"💰 Moedas ganhas: *{int(moedas_ganhas)}*")
    linhas.append(f"💰 Moedas guardadas: *{int(estrelas or 0)}*")
    if esperando and not semanal:
        linhas.append(f"📨 Esperando o seu sim: {nomes(esperando)}")
    if pendentes and not semanal:
        linhas.append(f"📌 Ainda faltam: {nomes(pendentes)}")
    if ia_no_aparelho:
        linhas += ["", "🔒 IA 100% local: as conversas não saem do aparelho."]

    texto = "\n".join(linhas)
    digitos = numero_para_whatsapp(numero_whatsapp)
    wa_base = f"https://wa.me/{digitos}" if digitos else "https://wa.me/"
    wa_url = f"{wa_base}?text={urllib.parse.quote(texto)}"

    return {
        "periodo": "semanal" if semanal else "diario",
        "texto": texto,
        "whatsapp_url": wa_url,
        "missoes_concluidas": feitas,
        "missoes_pendentes": len(pendentes) + len(esperando),
    }

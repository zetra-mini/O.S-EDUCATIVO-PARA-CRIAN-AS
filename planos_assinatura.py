# -*- coding: utf-8 -*-
"""
Lumi Kids OS — Gestão de Planos (Freemium + Pais PRO), Trial de 7 dias,
Licenciamento Offline (HMAC-SHA256) e Resumo para WhatsApp dos Pais.

Filosofia de custo zero em IA:
- A IA 100% Local (on-device) é sempre o padrão gratuito para todas as famílias.
- Chaves de API em nuvem são estritamente opcionais (BYOK — trazidas pelos próprios pais).
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import json
import os
import urllib.parse
from typing import Any, Dict, Optional, Tuple

TRIAL_DIAS_PADRAO = 7

PRECOS_OFICIAIS = {
    "moeda": "BRL",
    "mensal": 24.90,
    "mensal_formatado": "R$ 24,90/mês",
    "anual": 179.00,
    "anual_formatado": "R$ 179,00/ano",
    "economia_anual_pct": 40,
    "trial_dias": TRIAL_DIAS_PADRAO,
}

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


def _segredo_licenca(segredo_custom: Optional[str] = None) -> bytes:
    raw = segredo_custom or os.environ.get("LUMI_LICENSE_SECRET") or "lumi-kids-pro-v1-offline-hmac"
    return raw.encode("utf-8")


def gerar_codigo_licenca(
    email: str,
    plano: str = "pro",
    dias_validade: int = 35,
    segredo: Optional[str] = None,
) -> str:
    """Gera um código de licença assinado (HMAC-SHA256) validável 100% offline."""
    email_limpo = (email or "").strip().lower()
    if not email_limpo or "@" not in email_limpo:
        raise ValueError("Informe um e-mail válido para gerar a licença.")
    plano_limpo = "pro" if plano not in ("pro", "trial") else plano
    expira = (_agora_utc() + datetime.timedelta(days=max(1, int(dias_validade)))).date().isoformat()
    payload = json.dumps(
        {"e": email_limpo, "p": plano_limpo, "x": expira},
        separators=(",", ":"),
        sort_keys=True,
    ).encode("utf-8")
    b64 = base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")
    sig = hmac.new(_segredo_licenca(segredo), b64.encode("ascii"), hashlib.sha256).hexdigest()[:16].upper()
    return f"LUMI-{b64}.{sig}"


def validar_codigo_licenca(
    codigo: str,
    segredo: Optional[str] = None,
    agora: Optional[datetime.datetime] = None,
) -> Tuple[bool, Dict[str, Any]]:
    """Valida um código de licença assinado sem precisar de internet."""
    if not codigo or not isinstance(codigo, str):
        return False, {"erro": "Código de licença vazio."}
    limpo = codigo.strip()
    if not limpo.startswith("LUMI-") or "." not in limpo:
        return False, {"erro": "Formato de código inválido. Use o padrão LUMI-xxxx.YYYY."}

    corpo, sig_informada = limpo[5:].rsplit(".", 1)
    sig_esperada = hmac.new(
        _segredo_licenca(segredo), corpo.encode("ascii"), hashlib.sha256
    ).hexdigest()[:16].upper()

    if not hmac.compare_digest(sig_informada.strip().upper(), sig_esperada):
        return False, {"erro": "Assinatura da licença inválida."}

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
) -> Dict[str, Any]:
    """
    Calcula o plano efetivo atual (free / trial / pro), dias restantes e limites.
    """
    cfg = garantir_estado_plano_inicial(config)
    ref = agora or _agora_utc()
    plano_salvo = str(cfg.get("plano_assinatura") or "free").strip().lower()
    plano_efetivo = "free"
    dias_restantes = 0
    expira_em = ""

    if plano_salvo == "pro":
        exp_dt = _parse_iso(cfg.get("plano_pro_expira_em"))
        if exp_dt is None or ref <= exp_dt:
            plano_efetivo = "pro"
            if exp_dt is not None:
                dias_restantes = max(0, (exp_dt - ref).days + 1)
                expira_em = exp_dt.date().isoformat()
        else:
            plano_efetivo = "free"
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
    return {
        "plano_salvo": plano_salvo,
        "plano_efetivo": plano_efetivo,
        "nome_plano": limites["nome"],
        "is_pro": plano_efetivo in ("pro", "trial"),
        "em_trial": plano_efetivo == "trial",
        "trial_usado": bool(cfg.get("plano_trial_usado", False)),
        "dias_restantes": dias_restantes,
        "expira_em": expira_em,
        "email_assinante": str(cfg.get("plano_email") or ""),
        "ia_padrao": "local",
        "limites": limites,
        "precos": dict(PRECOS_OFICIAIS),
    }


def plano_permite(
    config: Dict[str, Any],
    recurso: str,
    quantidade_atual: int = 0,
    agora: Optional[datetime.datetime] = None,
) -> Tuple[bool, str]:
    """Verifica se o plano efetivo permite um recurso ou limite específico."""
    estado = resolver_estado_plano(config, agora=agora)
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


def montar_resumo_whatsapp(
    nome_crianca: str,
    estrelas: int,
    livros_lidos: int,
    missoes: list,
    minutos_desenho_restantes: int = 0,
    periodo: str = "diario",
    numero_whatsapp: str = "",
) -> Dict[str, Any]:
    """
    Gera o texto do resumo diário/semanal pronto para enviar no WhatsApp dos pais,
    além do link direto https://wa.me/... para disparo em 1 toque.
    """
    crianca = (nome_crianca or "Pequeno Herói").strip()
    lista = missoes if isinstance(missoes, list) else []
    concluidas = [m for m in lista if isinstance(m, dict) and m.get("concluida")]
    pendentes = [m for m in lista if isinstance(m, dict) and not m.get("concluida")]

    titulo = "Resumo Diário" if periodo != "semanal" else "Resumo Semanal"
    linhas = [
        f"🤖 *Lumi Kids — {titulo} ({crianca})*",
        "",
        f"⭐ Estrelas acumuladas: *{int(estrelas or 0)}*",
        f"📚 Histórias lidas: *{int(livros_lidos or 0)}*",
        f"✅ Missões concluídas: *{len(concluidas)}*",
        f"🎯 Missões em andamento: *{len(pendentes)}*",
    ]
    if minutos_desenho_restantes > 0:
        linhas.append(f"📺 Tempo de desenho restante: *{int(minutos_desenho_restantes)} min*")
    if pendentes:
        titulos_pend = ", ".join(str(m.get("titulo") or "Missão") for m in pendentes[:3])
        linhas.append(f"📌 Próximas missões: {titulos_pend}")
    linhas.append("")
    linhas.append("🔒 IA 100% local no aparelho • Controle Parental Lumi Kids")

    texto = "\n".join(linhas)
    digitos = "".join(ch for ch in str(numero_whatsapp or "") if ch.isdigit())
    wa_base = f"https://wa.me/{digitos}" if digitos else "https://wa.me/"
    wa_url = f"{wa_base}?text={urllib.parse.quote(texto)}"

    return {
        "periodo": "semanal" if periodo == "semanal" else "diario",
        "texto": texto,
        "whatsapp_url": wa_url,
        "missoes_concluidas": len(concluidas),
        "missoes_pendentes": len(pendentes),
    }

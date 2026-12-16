# -*- coding: utf-8 -*-
"""
Gerador Oficial de Licenças Lumi Kids Pais PRO (RSA-2048).

USO EXCLUSIVO DO DESENVOLVEDOR (roda apenas na sua máquina com sua chave privada
em %USERPROFILE%\\.lumi_keys\\lumi_master_private.json — NUNCA envie a chave privada ao GitHub!).

Exemplos:
  # Licença vitalícia gratuita para o celular do seu filho:
  python scripts/gerar_licenca_pro.py --email criador@familia.local --vitalicia

  # Licença VITALÍCIA para um cliente que pagou o pagamento único via PIX:
  python scripts/gerar_licenca_pro.py --email cliente@gmail.com --vitalicio-cliente

  # Licença mensal (35 dias) para um cliente que pagou via PIX:
  python scripts/gerar_licenca_pro.py --email cliente@gmail.com --dias 35

  # Licença anual (370 dias):
  python scripts/gerar_licenca_pro.py --email cliente@gmail.com --dias 370
"""

from __future__ import annotations

import argparse
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

import planos_assinatura as pa  # noqa: E402

DEFAULT_KEY_PATH = os.path.join(os.path.expanduser("~"), ".lumi_keys", "lumi_master_private.json")


def main() -> int:
    parser = argparse.ArgumentParser(description="Gera licença Pais PRO ou Escolar assinada com RSA-2048.")
    parser.add_argument("--email", required=True, help="E-mail da família/assinante ou diretoria da escola")
    parser.add_argument("--dias", type=int, default=35, help="Validade em dias (padrão: 35; escolas ex.: 365)")
    parser.add_argument("--vitalicia", action="store_true", help="Emite licença vitalícia (Família do Criador)")
    parser.add_argument("--vitalicio-cliente", action="store_true",
                        help="Emite licença vitalícia para família que comprou o pagamento único")
    parser.add_argument("--escola", default="", help="Nome da escola/instituição (ativa licença escolar)")
    parser.add_argument("--alunos", type=int, default=50, help="Limite de alunos/dispositivos da escola (padrão: 50)")
    parser.add_argument("--chave", default=DEFAULT_KEY_PATH, help="Caminho do arquivo JSON da chave privada RSA")
    args = parser.parse_args()

    if not os.path.isfile(args.chave):
        print(f"ERRO: Chave privada não encontrada em {args.chave}", file=sys.stderr)
        return 1

    with open(args.chave, "r", encoding="utf-8") as f:
        key_data = json.load(f)

    n = int(key_data["n"], 16)
    d = int(key_data["d"], 16)

    plano_alvo = "escola" if args.escola.strip() else "pro"
    codigo = pa.assinar_codigo_licenca_rsa(
        email=args.email,
        private_n=n,
        private_d=d,
        plano=plano_alvo,
        dias_validade=args.dias,
        vitalicia_dev=args.vitalicia,
        vitalicia_cliente=args.vitalicio_cliente and not args.vitalicia,
        nome_escola=args.escola.strip(),
        max_alunos=args.alunos if plano_alvo == "escola" else 0,
    )
    ok, info = pa.validar_codigo_licenca(codigo)
    if not ok:
        print(f"ERRO interno na validação: {info}", file=sys.stderr)
        return 2

    if info.get("vitalicia_dev"):
        tipo = "VITALÍCIA (Família do Criador)"
    elif info.get("plano") == "escola":
        tipo = f"ESCOLA — {info.get('nome_escola')} (até {info.get('max_alunos')} alunos) até {info.get('expira_em')}"
    elif info.get("vitalicia"):
        tipo = "VITALÍCIA (cliente · pagamento único)"
    else:
        tipo = f"PRO até {info.get('expira_em')}"
    print(f"Tipo:   {tipo}")
    print(f"E-mail: {info.get('email')}")
    print("Código (cole no Painel dos Pais -> Plano Pais PRO -> Ativar Licença):")
    print(codigo)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

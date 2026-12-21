"""Mostra os valores para colar na Render (LUMI_RSA_N_HEX e LUMI_RSA_D_HEX) e confere a chave.

USO SÓ NO SEU PC:  python scripts/chave_para_render.py
Lê %USERPROFILE%\\.lumi_keys\\lumi_master_private.json (nunca vai para o GitHub), confere se a
chave é a mesma que o app usa (PUBLIC_KEY_N_HEX) e se uma licença de teste valida.
Não deixe o que aparecer na tela em prints, conversas ou arquivos.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import planos_assinatura as pa  # noqa: E402

CAMINHO = os.path.join(os.path.expanduser("~"), ".lumi_keys", "lumi_master_private.json")


def main() -> int:
    caminho = sys.argv[1] if len(sys.argv) > 1 else CAMINHO
    if not os.path.isfile(caminho):
        print(f"Chave não encontrada em {caminho}")
        return 1
    with open(caminho, encoding="utf-8") as f:
        k = json.load(f)
    n, d = int(k["n"], 16), int(k["d"], 16)
    if n != int(pa.PUBLIC_KEY_N_HEX, 16):
        print("ATENÇÃO: esta chave NÃO é a mesma do app (PUBLIC_KEY_N_HEX). Não use na Render.")
        return 2
    cod = pa.assinar_codigo_licenca_rsa("teste@exemplo.com", n, d, dias_validade=1)
    ok, _ = pa.validar_codigo_licenca(cod)
    if not ok:
        print("ATENÇÃO: a licença de teste não validou. Não use na Render.")
        return 3
    print("Chave conferida: as licenças da Render vão funcionar no app.\n")
    print("LUMI_RSA_N_HEX =")
    print(format(n, "x"))
    print("\nLUMI_RSA_D_HEX =  (SEGREDO: cole só no painel da Render)")
    print(format(d, "x"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""
O app de iPhone compilado leva os ajustes do Info.plist do projeto?

Uso: python3 conferir_app_ios.py <Info.plist de dentro do .app> <Info.plist do projeto>

Nos arquivos publicados 6.22.1 e 6.22.2 não levava: com "info:" no project.yml, o XcodeGen reescrevia o
Info.plist e o app saía como "versão 1.0", sem os pedidos de câmera, microfone e rede e sem tela de abertura.
"""
import plistlib
import sys


def _contem(tem, quer) -> bool:
    if isinstance(quer, dict):  # o Xcode pode acrescentar chaves dentro; as nossas têm que estar lá
        return isinstance(tem, dict) and all(k in tem and _contem(tem[k], v) for k, v in quer.items())
    return tem == quer


def faltas(compilado: dict, projeto: dict) -> list:
    erros = [f"falta {chave}" for chave in projeto if chave not in compilado]
    erros += [f"{chave} está {compilado[chave]!r} em vez de {valor!r}"
              for chave, valor in projeto.items() if chave in compilado and not _contem(compilado[chave], valor)]
    if not compilado.get("CFBundleExecutable"):
        erros.append("falta CFBundleExecutable (sem ele o app não abre)")
    return erros


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    with open(sys.argv[1], "rb") as a, open(sys.argv[2], "rb") as b:
        compilado, projeto = plistlib.load(a), plistlib.load(b)
    erros = faltas(compilado, projeto)
    if erros:
        print("❌ O app saiu sem os ajustes do projeto:")
        for erro in erros:
            print("   -", erro)
        return 1
    print(f"✅ Ajustes do app conferidos: versão {compilado.get('CFBundleShortVersionString')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

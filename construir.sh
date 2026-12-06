#!/usr/bin/env bash
# Atalho para o script de construção (Linux e macOS). Exemplos:
#   ./construir.sh              -> verifica tudo
#   ./construir.sh apk          -> gera o APK
#   ./construir.sh versao 4.3.1 -> muda a versão
cd "$(dirname "$0")" || exit 1
PY="$(command -v python3 || command -v python)"
if [ -z "$PY" ]; then
  echo "Python 3 não encontrado. Instale o Python 3.10 ou mais novo." >&2
  exit 1
fi
exec "$PY" construir.py "$@"

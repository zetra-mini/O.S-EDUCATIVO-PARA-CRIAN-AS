#!/usr/bin/env bash
# Compila e empacota o Lumi Pais (iOS) sem precisar de Mac ou Xcode usando xtool-org/xtool.
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

if ! command -v xtool >/dev/null 2>&1; then
  echo "❌ 'xtool' não encontrado no PATH."
  echo "Instale seguindo: https://xtool.sh/documentation/xtooldocs/installation-linux"
  exit 1
fi

echo "🍎 Compilando Lumi Pais (iOS) via xtool..."
xtool dev build
echo "✅ Build concluído em $DIR/xtool/"

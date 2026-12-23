#!/bin/bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
ROOT_DIR="$( cd "$DIR/../.." && pwd )"
cd "$DIR"

if [ -f "$ROOT_DIR/VERSION" ]; then
    DEFAULT_VER="$(cat "$ROOT_DIR/VERSION" | tr -d '[:space:]')"
else
    DEFAULT_VER="5.0.0"
fi
VERSION="${VERSION:-$DEFAULT_VER}"
OUTPUT_APK="jarvis-pais-${VERSION}-android.apk"

echo "=== Compilador Nativo de APK - JARVIS Pais (Controle Parental) ==="

SDK_DIR="${ANDROID_HOME:-$ANDROID_SDK_ROOT}"
if [ -z "$SDK_DIR" ] && [ -d "/usr/local/lib/android/sdk" ]; then
    SDK_DIR="/usr/local/lib/android/sdk"
fi

if command -v gradle >/dev/null 2>&1 && [ -n "$SDK_DIR" ] && [ -d "$SDK_DIR" ]; then
    export ANDROID_HOME="$SDK_DIR"
    export ANDROID_SDK_ROOT="$SDK_DIR"
    if [ -n "$LUMI_PAIS_KEYSTORE" ] && [ -f "$LUMI_PAIS_KEYSTORE" ]; then
        echo "🔑 Assinando APK Lumi Pais com chave permanente oficial (permite atualizar por cima)..."
        gradle --no-daemon assembleRelease
        BUILT_APK="$DIR/app/build/outputs/apk/release/app-release.apk"
    else
        gradle --no-daemon assembleDebug
        BUILT_APK="$DIR/app/build/outputs/apk/debug/app-debug.apk"
    fi
    if [ -f "$BUILT_APK" ]; then
        cp "$BUILT_APK" "$ROOT_DIR/$OUTPUT_APK"
        echo "✅ APK Lumi Pais gerado com sucesso: $ROOT_DIR/$OUTPUT_APK"
        # Google Play: o build de release roda sempre (valida o .aab); só é publicado quando assinado
        gradle --no-daemon bundleRelease
        BUILT_AAB="$DIR/app/build/outputs/bundle/release/app-release.aab"
        if [ ! -f "$BUILT_AAB" ]; then
            echo "❌ .aab da Google Play nao foi gerado."
            exit 1
        fi
        if [ -n "$LUMI_PAIS_KEYSTORE" ] && [ -f "$LUMI_PAIS_KEYSTORE" ]; then
            cp "$BUILT_AAB" "$ROOT_DIR/lumi-pais-${VERSION}-play.aab"
            echo "✅ AAB da Google Play gerado e assinado: $ROOT_DIR/lumi-pais-${VERSION}-play.aab"
        else
            echo "ℹ️  .aab compilado, mas sem chave de envio (segredos LUMI_PAIS_*): nao sera publicado."
        fi
        exit 0
    fi
fi

echo "❌ Gradle ou Android SDK nao encontrados para compilar JARVIS Pais."
exit 1

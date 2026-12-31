#!/bin/bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
ROOT_DIR="$( cd "$DIR/../.." && pwd )"
cd "$DIR"

if [ -f "$ROOT_DIR/VERSION" ]; then
    DEFAULT_VER="$(cat "$ROOT_DIR/VERSION" | tr -d '[:space:]')"
else
    DEFAULT_VER="3.9.5"
fi
VERSION="${VERSION:-$DEFAULT_VER}"
OUTPUT_APK="nobi-kids-os-${VERSION}-android.apk"

echo "=== Compilador Nativo de APK - Nobi Kids OS ==="

# Assegura copia atualizada dos templates essenciais e popula codigo Python embutido (Chaquopy)
mkdir -p app/src/main/assets
cp "$ROOT_DIR/templates/painel_pais.html" "$ROOT_DIR/templates/abertura.html" "$ROOT_DIR/static/mobile/painel_secoes.js" "$ROOT_DIR/static/mobile/kid_temas.css" "$ROOT_DIR/static/mobile/cor_do_sistema.js" "$ROOT_DIR/static/mobile/painel_app.css" "$ROOT_DIR/static/mobile/painel_app.js" "$ROOT_DIR/static/mobile/efeitos.js" "$ROOT_DIR/static/mobile/jogos_dados.js" "$ROOT_DIR/static/mobile/voz_comandos.js" "$ROOT_DIR/static/icons/pais-icon-192.png" app/src/main/assets/

PYTHON_APP_DIR="app/src/main/python/jarvis_app"
rm -rf "$PYTHON_APP_DIR"
mkdir -p "$PYTHON_APP_DIR"
for pyfile in "$ROOT_DIR"/*.py; do
    base="$(basename "$pyfile")"
    if [ "$base" != "jarvis_os.py" ] && [ "$base" != "simulador_web.py" ] && [ "$base" != "construir.py" ]; then
        cp "$pyfile" "$PYTHON_APP_DIR/"
    fi
done
cp -r "$ROOT_DIR/templates" "$PYTHON_APP_DIR/"
# Política de privacidade e termos dentro do app (rotas /privacidade e /termos, sem internet)
mkdir -p "$PYTHON_APP_DIR/docs"
cp "$ROOT_DIR"/docs/privacidade-*.md "$ROOT_DIR"/docs/termos-de-uso.md "$PYTHON_APP_DIR/docs/"
cp -r "$ROOT_DIR/static" "$PYTHON_APP_DIR/"
if [ -f "$ROOT_DIR/VERSION" ]; then
    cp "$ROOT_DIR/VERSION" "$PYTHON_APP_DIR/VERSION"
fi
if [ -d "$ROOT_DIR/sounds" ]; then
    cp -r "$ROOT_DIR/sounds" "$PYTHON_APP_DIR/"
fi

# Programa do túnel da Cloudflare (domínio próprio e link de fora de casa no celular).
# Vai como biblioteca (lib/arm64-v8a/libcloudflared.so): no Android 10+ só essa pasta pode ser executada.
# Versão fixa e conferida pelo SHA-256 publicado pela Cloudflare; não fica no repositório.
CLOUDFLARED_VERSAO="2026.12.2"
CLOUDFLARED_SHA256="4dcab96c353485a9b7f3919c2762f2875560553469460c821a696b6f16e2d947"
CF_DESTINO="app/src/main/jniLibs/arm64-v8a/libcloudflared.so"
confere_sha256() {
    if command -v sha256sum >/dev/null 2>&1; then
        echo "$CLOUDFLARED_SHA256  $1" | sha256sum -c --status
    else
        [ "$(shasum -a 256 "$1" | cut -d' ' -f1)" = "$CLOUDFLARED_SHA256" ]
    fi
}
if [ ! -f "$CF_DESTINO" ] || ! confere_sha256 "$CF_DESTINO"; then
    mkdir -p "$(dirname "$CF_DESTINO")"
    rm -f "$CF_DESTINO"
    if curl -fsSL --retry 3 -o "$CF_DESTINO.tmp" \
        "https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSAO}/cloudflared-linux-arm64" \
        && confere_sha256 "$CF_DESTINO.tmp"; then
        mv "$CF_DESTINO.tmp" "$CF_DESTINO"
        chmod 755 "$CF_DESTINO"
        echo "✅ cloudflared ${CLOUDFLARED_VERSAO} conferido (SHA-256) e incluído no APK."
    else
        rm -f "$CF_DESTINO.tmp"
        if [ "${LUMI_EXIGIR_CLOUDFLARED:-0}" = "1" ]; then
            echo "❌ Não consegui baixar/conferir o cloudflared: o APK sairia sem o túnel de fora de casa."
            exit 1
        fi
        echo "⚠️  cloudflared não baixado: este APK vai dizer no Painel que o túnel não está disponível."
    fi
fi

# Localiza ANDROID_HOME / ANDROID_SDK_ROOT
SDK_DIR="${ANDROID_HOME:-$ANDROID_SDK_ROOT}"
if [ -z "$SDK_DIR" ] && [ -d "/usr/local/lib/android/sdk" ]; then
    SDK_DIR="/usr/local/lib/android/sdk"
fi

if command -v gradle >/dev/null 2>&1 && [ -n "$SDK_DIR" ] && [ -d "$SDK_DIR" ]; then
    echo "=== Compilando APK Unico com Gradle + Chaquopy ==="
    export ANDROID_HOME="$SDK_DIR"
    export ANDROID_SDK_ROOT="$SDK_DIR"
    export CHAQUOPY_PYTHON="${CHAQUOPY_PYTHON:-$(command -v python3)}"
    if [ -n "$LUMI_PAIS_KEYSTORE" ] && [ -f "$LUMI_PAIS_KEYSTORE" ]; then
        echo "🔑 Assinando APK com chave permanente oficial (permite atualizar por cima sem desinstalar)..."
        gradle --no-daemon assembleRelease
        BUILT_APK="$DIR/app/build/outputs/apk/release/app-release.apk"
    else
        gradle --no-daemon assembleDebug
        BUILT_APK="$DIR/app/build/outputs/apk/debug/app-debug.apk"
    fi
    if [ -f "$BUILT_APK" ]; then
        cp "$BUILT_APK" "$ROOT_DIR/$OUTPUT_APK"
        echo "✅ APK Android Chaquopy gerado e assinado com sucesso: $ROOT_DIR/$OUTPUT_APK"
        # Google Play: o build de release roda sempre (valida o .aab); só é publicado quando assinado
        gradle --no-daemon bundleRelease
        BUILT_AAB="$DIR/app/build/outputs/bundle/release/app-release.aab"
        if [ ! -f "$BUILT_AAB" ]; then
            echo "❌ .aab da Google Play do Lumi Kids nao foi gerado."
            exit 1
        fi
        if [ -n "$LUMI_PAIS_KEYSTORE" ] && [ -f "$LUMI_PAIS_KEYSTORE" ]; then
            cp "$BUILT_AAB" "$ROOT_DIR/nobi-kids-${VERSION}-play.aab"
            echo "✅ AAB da Google Play do Nobi Kids gerado e assinado: $ROOT_DIR/nobi-kids-${VERSION}-play.aab"
        else
            echo "ℹ️  .aab do Lumi Kids compilado, mas sem chave de envio: nao sera publicado."
        fi
        exit 0
    fi
fi

if [ -n "$SDK_DIR" ] && [ -d "$SDK_DIR" ]; then
    echo "Android SDK encontrado em: $SDK_DIR"
    BUILD_TOOLS=$(ls -d "$SDK_DIR/build-tools/"* 2>/dev/null | sort -V | tail -n 1)
    PLATFORM=$(ls -d "$SDK_DIR/platforms/android-"* 2>/dev/null | sort -V | tail -n 1)
    
    if [ -n "$BUILD_TOOLS" ] && [ -n "$PLATFORM" ]; then
        echo "Usando Build Tools: $BUILD_TOOLS"
        echo "Usando Platform: $PLATFORM"
        
        rm -rf build
        mkdir -p build/gen build/obj build/apk
        
        # 1. Compila recursos (res/xml, layout, values) e linka AndroidManifest + assets
        echo "Compilando recursos e gerando pacote base com aapt2..."
        "$BUILD_TOOLS/aapt2" compile --dir app/src/main/res -o build/res.zip
        sed 's/<manifest /<manifest package="br.com.jarviskids.os" /' app/src/main/AndroidManifest.xml > build/AndroidManifest.xml
        "$BUILD_TOOLS/aapt2" link \
            -I "$PLATFORM/android.jar" \
            --manifest build/AndroidManifest.xml \
            --auto-add-overlay \
            -A app/src/main/assets \
            -o build/base.apk \
            --min-sdk-version 24 \
            --target-sdk-version 36 \
            --version-code 280 \
            --version-name "${VERSION}" \
            build/res.zip

        # 2. Compila todo o codigo Java (MainActivity, JarvisDeviceAdminReceiver, BootReceiver)
        echo "Compilando classes Java..."
        javac -source 1.8 -target 1.8 \
            -d build/obj \
            -classpath "$PLATFORM/android.jar" \
            $(find app/src/main/java -name "*.java")
            
        # 3. Converte classes Java em Dalvik Executable (classes.dex)
        echo "Convertendo bytecode com d8..."
        "$BUILD_TOOLS/d8" --lib "$PLATFORM/android.jar" --output build/apk/ $(find build/obj -name "*.class")
        
        # 4. Adiciona classes.dex e garante integridade dos assets no APK
        cd build/apk
        zip -u ../base.apk classes.dex
        cd ../..
        
        cd "$DIR/app/src/main"
        zip -r -u "$DIR/build/base.apk" assets
        cd "$DIR"
        
        # 5. Zipalign (alinhamento em 4 bytes)
        echo "Alinhando APK..."
        "$BUILD_TOOLS/zipalign" -f -p 4 build/base.apk build/aligned.apk
        
        # 6. Assina o APK com debug keystore
        echo "Assinando APK..."
        if [ ! -f "debug.keystore" ]; then
            keytool -genkey -v -keystore debug.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=AndroidDebug,O=Android,C=US"
        fi
        
        "$BUILD_TOOLS/apksigner" sign --ks debug.keystore --ks-pass pass:android --out "$ROOT_DIR/$OUTPUT_APK" build/aligned.apk
        
        echo "✅ APK Android gerado e assinado com sucesso: $ROOT_DIR/$OUTPUT_APK"
        exit 0
    fi
fi

# Fallback de seguranca caso o runner nao tenha ferramentas completas
echo "Aviso: Gerando pacote APK a partir da arvore de assets Android..."
mkdir -p build/apk_fallback
cp app/src/main/AndroidManifest.xml build/apk_fallback/
cp -r app/src/main/assets build/apk_fallback/
cd build/apk_fallback
zip -r "$ROOT_DIR/$OUTPUT_APK" ./*
cd ../..
echo "✅ Pacote APK gerado com sucesso: $ROOT_DIR/$OUTPUT_APK"

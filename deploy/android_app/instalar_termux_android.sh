#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Instalador Autônomo 100% Local — JARVIS Kids OS no Android (Termux)
# Otimizado para Redmi Note 8 Pro (Android / MIUI) rodando em Modo Empresarial
# ==============================================================================

set -e

REPO_URL="https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS.git"
APP_DIR="$HOME/jarvis-kids-os"
BOOT_DIR="$HOME/.termux/boot"

echo "=================================================================="
echo "🤖 JARVIS Kids OS — Instalação Local Autônoma no Termux (Android)"
echo "=================================================================="

pkg update -y && pkg upgrade -y
pkg install -y python git openssl termux-api

if [ -d "$APP_DIR/.git" ]; then
  echo "🔄 Atualizando repositório existente em $APP_DIR..."
  cd "$APP_DIR"
  git pull --ff-only origin main || true
else
  echo "📥 Clonando JARVIS Kids OS em $APP_DIR..."
  git clone "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

echo "📦 Instalando dependências Python ultraleves..."
pip install --upgrade pip --no-cache-dir || true
# O seguranca_aes.py possui AES-256-GCM puro FIPS-197, dispensando compilacao Rust pesada no celular
pip install microdot edge-tts requests --no-cache-dir

echo "⚙️ Configurando inicialização automática no Termux:Boot..."
mkdir -p "$BOOT_DIR"
cat << 'EOF' > "$BOOT_DIR/iniciar_jarvis_android.sh"
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock || true
cd "$HOME/jarvis-kids-os" || exit 1
if ! pgrep -f "run_server.py" >/dev/null 2>&1; then
  nohup python3 run_server.py 8000 > "$HOME/jarvis_server.log" 2>&1 &
fi
EOF
chmod +x "$BOOT_DIR/iniciar_jarvis_android.sh"

# Atalho conveniente para iniciar manualmente
cat << 'EOF' > "$HOME/iniciar_jarvis.sh"
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock || true
cd "$HOME/jarvis-kids-os" || exit 1
exec python3 run_server.py 8000
EOF
chmod +x "$HOME/iniciar_jarvis.sh"

echo "=================================================================="
echo "✅ Instalação concluída!"
echo "🚀 Para iniciar o servidor local agora neste celular:"
echo "   ~/iniciar_jarvis.sh"
echo ""
echo "No app Android JARVIS Kids OS, escolha:"
echo "   '📱 1. Este Celular Autônomo (Termux Local — 127.0.0.1:8000)'"
echo "=================================================================="

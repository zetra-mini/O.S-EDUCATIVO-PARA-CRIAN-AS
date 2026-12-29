# JARVIS Pais — Versão Universal para iPhone / iPad (iOS)

O **JARVIS Pais** funciona em qualquer iPhone ou iPad de **três formas oficiais**:

## 1. Instalação Instantânea via Safari (Sem Mac, Sem App Store e Sem Expirar — Recomendado)
1. No aparelho da criança (ou em `/pais` → aba **🌐 Conexão Remota**), aponte a câmera do iPhone para o **QR Code** (ou abra `https://lumi-jwrr.onrender.com/pais` / `http://<IP-DA-CRIANCA>:8000/pais` no **Safari**).
2. Escolha uma das duas opções:
   - **PWA com Notificações Nativas (iOS 16.4+):** no Safari toque em **Compartilhar ⬆️ → Adicionar à Tela de Início → Adicionar**. Abra pelo ícone **Lumi Pais**, entre com o PIN e toque no sino **🔔 → Ativar Notificações**.
   - **Apple Web Clip (`.mobileconfig` em 1 toque):** toque em **Baixar Web Clip iOS** (`/api/pais/ios-profile`) → vá em **Ajustes → Perfil Baixado → Instalar**.

## 2. Compilação e Instalação Nativa no Linux / Windows / macOS sem Xcode (`xtool-org/xtool`)
Este projeto já vem configurado com `Package.swift`, `xtool.yml` e `Info.plist` para compilar e assinar o app iOS diretamente pelo terminal usando o **[xtool](https://github.com/xtool-org/xtool)** (sem precisar de Mac):

```bash
cd deploy/ios_pais_app
xtool setup      # apenas na primeira vez (autenticação Apple gratuita + Darwin Swift SDK)
xtool dev        # compila, assina e instala direto no iPhone conectado via USB
```

Ou execute `./build_ios_xtool.sh` para apenas compilar o bundle `.app` em `deploy/ios_pais_app/xtool/`.

## 3. Compilação Nativa `.ipa` no Xcode (TestFlight / App Store)
Caso prefira abrir no Xcode (macOS):
```bash
cd deploy/ios_pais_app
brew install xcodegen
xcodegen generate
open JarvisPais.xcodeproj
```
Selecione seu Time de Desenvolvimento no Xcode e clique em **Run** ou **Archive**.

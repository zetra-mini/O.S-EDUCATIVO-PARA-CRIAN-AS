# JARVIS Pais — Versão Universal para iPhone / iPad (iOS)

O **JARVIS Pais** funciona em qualquer iPhone ou iPad de **duas formas oficiais**:

## 1. Instalação Instantânea (Sem Mac, Sem App Store e Sem Expirar — Recomendado)
1. No aparelho da criança (ou em `/pais` → aba **🌐 Conexão Remota**), aponte a câmera do iPhone para o **QR Code** (ou abra `http://<IP-DA-CRIANCA>:8000/pais` / link Cloudflare no **Safari**).
2. Escolha uma das duas opções:
   - **PWA com Notificações Nativas (iOS 16.4+):** no Safari toque em **Compartilhar ⬆️ → Adicionar à Tela de Início → Adicionar**. Abra pelo ícone **JARVIS Pais**, entre com o PIN e toque no sino **🔔 → Ativar Notificações**.
   - **Apple Web Clip (`.mobileconfig` em 1 toque):** toque em **Baixar Web Clip iOS** (`/api/pais/ios-profile`) → vá em **Ajustes → Perfil Baixado → Instalar**.

## 2. Compilação Nativa `.ipa` no Xcode (TestFlight / App Store)
Caso deseje gerar o binário nativo iOS com descoberta LAN UDP `41234` e `UNUserNotificationCenter`:
```bash
cd deploy/ios_pais_app
brew install xcodegen
xcodegen generate
open JarvisPais.xcodeproj
```
Selecione seu Time de Desenvolvimento no Xcode e clique em **Run** ou **Archive**.

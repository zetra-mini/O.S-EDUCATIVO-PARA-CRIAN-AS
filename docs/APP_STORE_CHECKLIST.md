# Checklist App Store (14 Itens de Aprovação — Nobi Kids & Nobi Pais)

Este documento resume as adequações técnicas já aplicadas no código para manter os dois aplicativos iOS (`deploy/ios_kids_app` e `deploy/ios_pais_app`) e o servidor prontos para revisão da Apple (**App Review Guidelines**), **sem publicar na App Store agora**.

| # | Motivo comum de rejeição | Como foi resolvido no projeto |
|---|---|---|
| 1 | **Não é responsivo no iPad** | `TARGETED_DEVICE_FAMILY: "1,2"` nos `project.yml`, `navigationViewStyle(.stack)` nas modais e containers SwiftUI limitados a `maxWidth: 560–600` centralizados para iPad. |
| 2 | **Sem conta de teste** | Ambos os apps iOS têm **Modo Demonstração / Offline** direto na tela inicial para o revisor testar sem precisar de hardware físico na mesma rede. (PIN padrão local de teste: `1234` quando conectado ao servidor). |
| 3 | **Crasha do nada** | Adicionado `WKNavigationDelegate` em `LumiKidsWebView` e `ParentWebView` tratando falhas de rede com tela amigável e fallback para Modo Offline/Demonstração; zero force-unwrap nas rotas críticas. |
| 4 | **Sem botão de apagar conta** | Botão nativo **Apagar Dados e Redefinir App** (limpa `UserDefaults` e `WKWebsiteDataStore`) nos dois apps iOS + botão **Apagar todos os dados** (`/api/admin/apagar_tudo`) no Painel dos Pais. |
| 5 | **Só login com Google** | Os apps **não usam login com Google** nem login social obrigatório; funcionam localmente na rede da família com PIN. |
| 6 | **Câmera sem motivo** | `NSCameraUsageDescription` e `NSMicrophoneUsageDescription` explicam exatamente o uso (chamada de vídeo familiar e conversa por voz); `Nobi Pais` não solicita câmera nem microfone. |
| 7 | **Sem restaurar compra** | A versão atual é gratuita e open-source (sem In-App Purchase). Caso adicione StoreKit no futuro, incluir botão "Restaurar Compras" na tela de assinatura. |
| 8 | **Site empacotado (4.2)** | `Nobi Pais` traz descoberta UDP LAN nativa, descriptografia AES-256-GCM e notificações locais (`UserNotifications`); `Nobi Kids` traz atividades educativas offline nativas com síntese de voz (`AVSpeechSynthesizer`). |
| 9 | **Igual a outros 100 (4.3)** | Ecossistema único de leitura obrigatória antes do desenho + controle parental local offline com IA embarcada. |
| 10 | **Avaliação antes de usar** | Nenhum prompt `SKStoreReviewController.requestReview` no código. |
| 11 | **Dados pra IA sem pedir** | IA local por padrão; envio a provedores externos só ocorre com `ia_nuvem_consentimento = true` ativado explicitamente pelos pais e documentado na UI nativa. |
| 12 | **Sem preço nem duração** | Versão atual gratuita (sem cobrança na App Store). Se ativar assinatura via StoreKit no futuro, exibir valor, periodicidade e renovação automática antes do botão de compra. |
| 13 | **Termos de uso sem link** | Criado `docs/termos-de-uso.md`, rota `/termos` no servidor e links nativos de **Termos de Uso** dentro de `LumiKidsApp`, `JarvisPaisApp` e `painel_pais.html`. |
| 14 | **Link da política errado** | Links oficiais unificados diretamente para os arquivos ativos (HTTP 200) em `https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/` (`privacidade-lumi-kids.md`, `privacidade-lumi-pais.md` e `termos-de-uso.md`), além de `/privacidade` e `/termos` dentro do servidor. |

## Texto pronto para colar em *App Review Information -> Notes* (quando for publicar)
> Este aplicativo funciona na rede local da família sem exigir criação de conta ou login social. Para testar imediatamente sem outro dispositivo na rede Wi-Fi, toque em **"Modo Demonstração / Offline"** na tela inicial. Caso conecte a um servidor local Nobi, o PIN padrão de avaliação é `1234`. Câmera e microfone (apenas no Nobi Kids) são usados exclusivamente para voz com o assistente e chamada de vídeo familiar.

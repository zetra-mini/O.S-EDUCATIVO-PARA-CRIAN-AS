# Checklist Técnico — Google Play Console & Assinatura (Lumi Kids + Lumi Pais)

Este guia documenta a auditoria real dos manifests atuais (`v6.9.0`) e o passo a passo exato para aprovar os dois aplicativos na Google Play sem suspensão nem rejeição.

---

## 1. Arquitetura de Dois Apps (Regra de Ouro da Play Store)

| App | Package (`applicationId`) | Categoria / Público | Monetização |
|---|---|---|---|
| **Lumi Kids (Criança)** | `br.com.lumikids.kids` | **Famílias (Designed for Families)** — 4+ anos | **100% Grátis**, sem anúncios, sem compras in-app |
| **Lumi Pais (Responsáveis)** | `br.com.lumikids.pais` | **Pais / Produtividade** — 18+ (Adultos) | **Assinatura Pais PRO** (`R$ 24,90/mês` ou `R$ 179,00/ano`, 7 dias grátis) |

> **Por que separar?** A política de Famílias do Google Play proíbe cobranças agressivas, anúncios comportamentais e coleta de dados no app infantil. Deixar o **Lumi Kids** 100% gratuito e sem tela de pagamento reduz drasticamente o risco de rejeição, enquanto o **Lumi Pais** gerencia a assinatura com total liberdade.

---

## 2. Auditoria Real dos Manifests Atuais

### A. `br.com.lumikids.pais` (`deploy/android_pais_app/app/src/main/AndroidManifest.xml`)
- **Status:** **Pronto para Play Store** (sem permissões restritas).
- Permissões usadas: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `FOREGROUND_SERVICE_SPECIAL_USE` (já justificado com `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`), `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`.
- Assinatura `.aab` já configurada em `build.gradle` via `LUMI_PAIS_KEYSTORE`.

### B. `br.com.lumikids.kids` (`deploy/android_app/app/src/main/AndroidManifest.xml`)
- **Status:** Funcional, mas contém **4 permissões sensíveis** que exigem declaração no formulário do Google Play Console antes da publicação:
  1. **`BIND_ACCESSIBILITY_SERVICE` (`LumiKioskAccessibilityService`)**
     - *Exigência do Google:* preencher a Declaração de API de Acessibilidade e enviar link de vídeo curto (YouTube não listado, 30–60s) mostrando os pais ativando a permissão conscientemente para controle parental (evitar saída acidental da criança pelo botão Recentes).
     - *Na Política de Privacidade:* deixar explícito que o serviço **nunca lê texto digitado, senhas nem conteúdo de tela** — apenas identifica trocas de aplicativo para controle parental.
  2. **`BIND_DEVICE_ADMIN` (`JarvisDeviceAdminReceiver`)**
     - *Exigência do Google:* justificar uso exclusivo para modo Kiosk/controle parental ativado manualmente pelo responsável.
  3. **`PACKAGE_USAGE_STATS` e `SYSTEM_ALERT_WINDOW`**
     - *Exigência do Google:* declarar como parte do controle de tempo de tela (YouTube Kids / Netflix) e proteção com PIN das Configurações do aparelho.
     - `WRITE_SETTINGS` ("Modificar configurações do sistema"): usada só para o brilho da tela (`BrilhoTela`); quem libera são os pais, no Painel.
  4. **`FOREGROUND_SERVICE_SPECIAL_USE`** (`CinemaService`, `AppLockMonitorService`)
     - *Já atendido:* ambos possuem `android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE` preenchido corretamente.

---

## 3. Como Ativar a Cobrança (Google Play Billing + PIX/Web)

1. **Dentro do App `Lumi Pais` (Play Store):**
   - Integrar **Google Play Billing** (ou **RevenueCat SDK**, gratuito até US\$ 2.500/mês de receita) com dois produtos de assinatura:
     - `lumi_pais_pro_mensal` — `R$ 24,90/mês` (oferta base com **7 dias grátis**).
     - `lumi_pais_pro_anual` — `R$ 179,00/ano` (oferta base com **7 dias grátis**).
   - E um **produto de compra única** (Monetização → *Produtos no app*, NÃO é assinatura):
     - `lumi_pais_pro_vitalicio` — `R$ 299,90` uma vez só (não consumível). Muitas famílias no Brasil preferem não ter mensalidade.
     - O app reconhece a compra (acknowledge) e nunca a consome; "Restaurar compra" encontra o vitalício em qualquer celular da mesma conta Google.
     - Reembolso: a Google Play deixa de confirmar a compra e o Lumi da criança volta ao plano grátis em até 90 dias sem reconfirmação.
   - **Obrigatório antes de vender — chave de licença (anti-fraude):** no Play Console, abra o app *Lumi Pais* →
     *Monetização* → *Configuração da monetização* → *Licenciamento* e copie a **chave pública RSA (base64)**.
     Cole em `planos_assinatura.py` na linha `PLAY_CHAVE_LICENCA_B64 = "..."` e publique uma versão nova.
     Essa chave é pública (pode ir no GitHub). Sem ela o Lumi **recusa** toda compra da Play, porque não consegue
     conferir que o recibo foi assinado pela Google (`python3 construir.py` avisa enquanto estiver vazia).
   - Taxa da Google Play para pequenos desenvolvedores (Programa de 15%): **15%** nos primeiros US\$ 1 milhão/ano.
2. **Vendas Diretas na Web / PWA (PIX e Cartão vindos de Reels/TikTok):**
   - Depois do pagamento (Pix, Mercado Pago, Asaas...), gere a licença no seu PC com a chave privada RSA-2048 (fica fora do repositório):
     - mensal: `python scripts/gerar_licenca_pro.py --email cliente@gmail.com --dias 35`
     - anual: `python scripts/gerar_licenca_pro.py --email cliente@gmail.com --dias 370`
     - **vitalícia (pagamento único):** `python scripts/gerar_licenca_pro.py --email cliente@gmail.com --vitalicio-cliente`
   - O pai cola o código `LUMI2-...` no Painel dos Pais em **Plano Pais PRO → Ativar Licença**, funcionando **mesmo offline** no celular da criança.
   - Por fora da Google Play não há taxa de 15%, mas o app publicado na Play não pode levar o usuário para pagar fora (regra de pagamentos da Google). Divulgue o Pix só fora do app (site, Instagram, WhatsApp).

---

## 4. Filosofia de Custo Zero em IA (Diferencial Competitivo)

- **IA 100% Local (on-device) é sempre padrão e gratuita** em todos os planos (`free`, `trial` e `pro`).
- **Sem custo variável de tokens de API por usuário:** mesmo com 10.000 crianças no Plano Grátis, sua conta de API em nuvem continua em **R\$ 0,00**.
- Chaves de nuvem (Gemini, OpenAI, Groq) permanecem **100% opcionais** (BYOK — caso os próprios pais queiram conectar sua chave pessoal).

---

## 5. Passo a Passo para Subir na Google Play Console

1. Criar conta de desenvolvedor na Google Play Console (taxa única de US\$ 25).
2. Publicar as políticas de privacidade em URL pública HTTPS (os textos já estão em `docs/privacidade-lumi-kids.md` e `docs/privacidade-lumi-pais.md`).
3. Criar os 2 aplicativos (`Lumi Kids` e `Lumi Pais`) e subir os `.aab` gerados automaticamente pelo GitHub Actions.
4. Preencher **Segurança dos Dados (Data Safety)** marcando que os dados ficam armazenados localmente no dispositivo e não são vendidos nem compartilhados com terceiros.
5. Rodar o **Teste Fechado obrigatório** (12 testadores por 14 dias consecutivos, exigido para contas pessoais novas) — aproveite para recrutar os primeiros 15 pais interessados pelos vídeos curtos orgânicos!
6. Liberar para Produção e acompanhar a taxa de conversão `Download → Trial 7 dias → Assinante PRO`.

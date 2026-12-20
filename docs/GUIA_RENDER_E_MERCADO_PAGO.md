# Colocar o site do Lumi e o PIX no ar (Render + Mercado Pago)

O site (`deploy/site_oficial`) e o checkout (`deploy/checkout_render/app.py`) rodam juntos em **um serviço grátis da Render**. Quando o PIX é aprovado, o servidor confere o pagamento direto no Mercado Pago e assina o código `LUMI2-...` com o **mesmo** `planos_assinatura.py` do app. O código aparece na tela na hora.

Tempo: uns 15 minutos.

---

## 1. Mercado Pago: pegar o token

1. Entre em **mercadopago.com.br** com a conta que vai receber o dinheiro.
2. Cadastre uma **chave PIX** na conta (Seu negócio → PIX), se ainda não tiver. Sem chave PIX, o Mercado Pago não gera o QR Code.
3. Abra **mercadopago.com.br/developers** → **Suas integrações** → **Criar aplicação**:
   - Nome: `Lumi Kids`
   - Tipo de pagamento: **Pagamentos on-line** → **Checkout Transparente** (pagamento pela API).
4. Na aplicação, abra **Credenciais de produção** e copie:
   - **Access Token** (começa com `APP_USR-`) → é o `MERCADO_PAGO_ACCESS_TOKEN`
   - **Public Key** → é o `MERCADO_PAGO_PUBLIC_KEY`

> O Access Token é como a senha da sua conta para receber pagamentos. **Nunca** cole em conversa, print ou arquivo do GitHub. Só no painel da Render.

## 2. Pegar a chave das licenças (no seu PC)

No PC onde está a chave privada (`%USERPROFILE%\.lumi_keys\lumi_master_private.json`), dentro da pasta do projeto:

```
python scripts/chave_para_render.py
```

O script confere se a chave é a mesma do app e mostra dois valores:
- `LUMI_RSA_N_HEX` (pode ser público)
- `LUMI_RSA_D_HEX` (**segredo**: só no painel da Render)

Se aparecer "ATENÇÃO", pare: as licenças não funcionariam no app.

## 3. Render: criar o serviço

1. Entre em **render.com** com a sua conta do GitHub.
2. **New → Blueprint** → escolha o repositório `O.S-EDUCATIVO-PARA-CRIAN-AS`. A Render lê o `render.yaml` e cria o serviço **lumi-kids-site** (plano Free).
3. Ela vai pedir as variáveis marcadas como secretas. Cole:

| Variável | O que colar |
|---|---|
| `MERCADO_PAGO_ACCESS_TOKEN` | Access Token de produção (passo 1) |
| `MERCADO_PAGO_PUBLIC_KEY` | Public Key de produção (passo 1) |
| `LUMI_RSA_N_HEX` | valor N do passo 2 |
| `LUMI_RSA_D_HEX` | valor D do passo 2 |
| `MP_WEBHOOK_SECRET` | deixe vazio por enquanto (passo 5) |
| `APK_KIDS_URL` / `APK_PAIS_URL` | link público dos APKs (passo 4); pode deixar vazio no começo |
| `WHATSAPP_ESCOLA` | seu WhatsApp com DDI e DDD, só números (ex.: `5511999999999`), ou vazio |

Depois: **Apply**. Para mudar depois: serviço **lumi-kids-site → Environment → Edit**.

4. Quando terminar, abra o endereço que a Render mostra (ex.: `https://lumi-kids-site.onrender.com`). Teste `.../healthz`: deve aparecer `ok`.

> No plano Free a Render "dorme" depois de 15 minutos sem visitas; a primeira visita depois disso demora uns 30–50 segundos. Para vender de verdade, vale o plano pago mais barato (sem dormir).

## 4. Links de download dos APKs

O repositório do Lumi é **privado**, então os APKs das releases dele **não abrem** para os pais. Escolha um lugar público:

- **Mais simples:** crie um repositório **público** só para downloads (ex.: `lumi-downloads`), crie uma release e envie os dois APKs com nomes fixos `lumi-kids.apk` e `lumi-pais.apk`. Os links ficam:
  - `https://github.com/zetra-mini/lumi-downloads/releases/latest/download/lumi-kids.apk`
  - `https://github.com/zetra-mini/lumi-downloads/releases/latest/download/lumi-pais.apk`
- Cole esses links em `APK_KIDS_URL` e `APK_PAIS_URL` na Render. A cada versão nova, publique uma release nova com os mesmos nomes: o link continua o mesmo.

Enquanto os links estiverem vazios, o botão de download avisa "ainda não foi publicado" (não leva para página quebrada).

## 5. Webhook (opcional, recomendado)

1. No Mercado Pago Developers → sua aplicação → **Webhooks → Configurar notificações**.
2. URL de produção: `https://SEU-SITE.onrender.com/api/checkout/webhook`, evento **Pagamentos**.
3. Copie a **assinatura secreta** que aparece e cole em `MP_WEBHOOK_SECRET` na Render.

O site já entrega o código sozinho consultando o pagamento a cada 4 segundos; o webhook só registra a confirmação no log.

## 6. Testar uma compra real de ponta a ponta

1. Abra o site no celular, toque em **Pais PRO Mensal → Assinar com PIX**, digite seu e-mail e toque em **Gerar PIX**.
2. Pague pelo app do seu banco (pode ser com outra conta sua). Em poucos segundos aparece **🎉 Pagamento aprovado!** com o código `LUMI2-...`.
3. No celular com o **Lumi Pais** instalado, toque em **🚀 Ativar em 1 Toque no Lumi Pais**. O app avisa "Código Pais PRO recebido!". Conecte ao Lumi Kids e digite o PIN: o painel ativa sozinho e mostra **🎉 Licença Pais PRO ativada automaticamente!**
4. Sem o Lumi Pais: copie o código e cole no Lumi Kids em **Painel dos Pais → Plano Pais PRO → Ativar**.
5. Se quiser o dinheiro de volta do teste: Mercado Pago → Atividade → o pagamento → **Devolver**.

Perdeu o código? No site, **Perdeu o código?** → e-mail + número do pagamento (está no comprovante): o servidor confere no Mercado Pago e mostra o mesmo código de novo.

---

### Importante sobre a Google Play
O site com PIX é para quem instala o APK direto. **Não coloque** link para este site, nem o texto "pague por PIX", dentro do app que for publicado na Google Play: a regra de pagamentos da Google proíbe levar o usuário para pagar fora da loja.

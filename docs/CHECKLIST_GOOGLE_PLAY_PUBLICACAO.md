# Checklist para publicar o Nobi na Google Play sem reprovação

São 14 motivos comuns de reprovação ou de conta encerrada. Para cada um: o que já está resolvido no Nobi e o que só você pode fazer no Play Console.

Legenda: ✅ resolvido no código · 👤 você faz no Play Console · ⚠️ risco que continua

---

## Teste fechado (contas pessoais novas)

### 1. 12 pessoas por 14 dias 👤
Conta pessoal criada depois de nov/2023 só libera "Produção" depois de um **teste fechado com pelo menos 12 testadores inscritos por 14 dias seguidos**.
- Chame **15 a 20 pessoas** (sobra margem se alguém sair).
- Use uma **lista de e-mails** (Testes → Teste fechado → Testadores) e mande o link de inscrição.
- Cada pessoa precisa **aceitar o convite pelo link** e **instalar pela Play Store**. Ser só convidado não conta.
- Os 14 dias contam a partir do dia em que o 12º testador entrou.

### 2. Teste interno não conta 👤
O "Teste interno" é ótimo para você testar rápido, mas **não conta** para os 14 dias. Os 12 testadores têm que estar no **Teste fechado**.

### 3. Um testador saiu no meio 👤
Se alguém sair do teste (ou desinstalar e sair da lista), o número pode cair abaixo de 12 e a contagem recomeça. Com 15–20 pessoas você fica protegido. Peça para ninguém sair até você avisar.

### 4. Testadores não abriram 👤
A Google pergunta e verifica se o app foi **usado de verdade**. Peça para cada testador:
- abrir o Nobi Kids **várias vezes** nos 14 dias (ler uma história, jogar, abrir o painel);
- mandar pelo menos um comentário (o formulário pergunta como foi o teste).
Guarde as respostas: no pedido de acesso à Produção a Google pergunta o que você aprendeu e mudou no teste.

---

## Revisão do app

### 5. Login com código no e-mail ✅ 👤
O Nobi **não tem login, conta nem código por e-mail**. Em *Conteúdo do app → Acesso ao app*, marque que **há partes restritas** e escreva:

> **Nobi Kids:** abra o app, siga a tela de boas-vindas (nome, idade, idioma). O Painel dos Pais fica no ícone de cadeado e usa o PIN **1234** (padrão de fábrica, a família troca depois).
> **Nobi Pais:** é o controle remoto do Nobi Kids. Para testar imediatamente sem um segundo celular, toque em **"🧪 Ver Painel de Demonstração"** na tela inicial. Para controle real, instale o Nobi Kids em outro celular na mesma rede Wi-Fi, toque em "Buscar Aparelhos no Wi-Fi" e use o PIN **1234**.

✅ O **Nobi Pais** agora já traz **Modo Demonstração interativo offline** e **Política de Privacidade offline** direto na tela inicial — funciona na revisão da Google Play mesmo sem um segundo celular na rede.

### 6. Fecha no celular barato 👤 ⚠️
- O Nobi Kids roda em **Android 7 ou mais novo** (minSdk 24) e só em celulares **64 bits** (arm64). Celulares 32 bits (Android Go) nem conseguem instalar. Isso não é reprovação, só menos celulares.
- No teste fechado, abra **Teste e lançamento → Relatório de pré-lançamento**: a Google roda o app em vários celulares de verdade e mostra travamentos. Corrija tudo que aparecer lá antes de pedir Produção.
- Teste você mesmo em um celular simples com 2–3 GB de RAM (o Nobi Kids é grande: ~60 MB).

### 7. Sem link para apagar conta ✅ 👤
O Nobi **não tem conta**. No Play Console (*Segurança dos dados → Exclusão de dados*), responda que o app **não permite criar conta**.
Mesmo assim, o Nobi já tem:
- botão **Painel dos Pais → 🔒 Privacidade e seus dados → Apagar todos os dados** (pede para digitar APAGAR);
- seção "Como apagar os dados" nas duas políticas de privacidade.

### 8. Acesso a todas as fotos ✅
Os dois apps **não pedem** permissão de fotos (`READ_MEDIA_IMAGES`/`READ_EXTERNAL_STORAGE`). A foto do prêmio na loja usa o **seletor de arquivos do próprio Android** (o mesmo das fotos), que não precisa de permissão.

### 9. Site empacotado ⚠️
A Google reprova apps que são só um site dentro de uma "janela" (WebView) sem nada de app de verdade. O Nobi Kids tem funções nativas reais (modo quiosque, bloqueio de apps, cronômetro do desenho, mini reprodutor, notificações, servidor local sem internet). O Nobi Pais tem notificações, compras da Google Play e busca do aparelho na rede.
Na descrição da loja e na *Declaração de acessibilidade/permissões*, **deixe claro o que é nativo** (controle de apps, quiosque, alertas). Evite frases como "acesse nosso site".

### 10. Dados para IA escondidos ✅ 👤
- A conversa com IA na internet (Gemini, OpenAI, Groq, OpenCode) **só funciona depois que os pais aceitam um aviso** dizendo que as perguntas saem do aparelho. Sem aceitar, o Nobi usa a IA do próprio aparelho.
- O **nome da criança não é enviado** para a IA na internet.
- Tudo isso está na política de privacidade (tabela "Recursos que usam serviços externos").
- 👤 Em *Segurança dos dados*, declare para o **Nobi Kids**:
  - **Mensagens no app / Outro conteúdo gerado pelo usuário**: coletado, compartilhado com terceiros (provedor de IA escolhido pelos pais), opcional, não é vendido.
  - **Áudio (voz)**: processado pelo reconhecimento de fala do Android; não é guardado pelo Nobi.
  - **Localização aproximada**: não (a cidade é digitada pelos pais e vai só para o Open-Meteo para o clima — declare como "Informações do app" se a Google perguntar).
  - Criptografia em trânsito: sim. Pedido de exclusão: sim (botão no app).
- 👤 Em *Conteúdo do app → Apps com IA generativa*: marque que o app usa IA generativa e que há **botão de denúncia** (Painel dos Pais → respostas da IA → Denunciar).

### 11. Link da política e termos ✅
- Dentro do app: **Painel dos Pais → 🔒 Privacidade e seus dados → Política de privacidade / Termos de uso** (funciona sem internet e com fallback HTTPS no Painel Offline).
- Links públicos oficiais (HTTP 200) para colar no Play Console / App Store Connect:
  - Nobi Kids (`br.com.nobikids.app`): `https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-kids.md`
  - Nobi Pais (`br.com.nobikids.pais`): `https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-pais.md`
  - Termos de Uso: `https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/termos-de-uso.md`
- Também disponíveis diretamente no site oficial em `/privacidade` e `/termos`.
- Cada app tem **a sua** política (não use a do Kids no Pais).

### 12. Anual escrito por mês ✅
O preço mostrado vem da Google Play e agora sempre vem com o período certo: **"R$ 179,00/ano"** e **"R$ 24,90/mês"**. O vitalício aparece como "pague uma vez". Não use "equivale a R$ 14,92/mês" em destaque em lugar nenhum (nem nas imagens da loja).

### 13. "Nº 1" nas capturas 👤
Nas **capturas de tela, ícone, nome e descrição**, não use:
- "Nº 1", "o melhor", "o mais baixado", "top", "grátis" no ícone, emojis ou CAIXA ALTA em excesso no nome;
- prêmios ou números de downloads que não dá para provar;
- logos de YouTube, Netflix, Google, personagens famosos.
Use **telas reais do app** (as de `docs/screenshots/` servem de base) com frases simples: "Histórias que ensinam", "Tempo de tela com leitura".

### 14. Conta encerrada 👤
É a consequência de repetir os erros acima ou de tentar burlar a revisão. Para não perder a conta:
- **Uma conta só**, com seus dados reais e verificados (documento e endereço).
- Nunca envie de novo um app reprovado sem corrigir o motivo; responda à Google pelo formulário de apelação quando discordar.
- O Nobi Kids é para crianças: inscreva no programa **Famílias** (*Público-alvo e conteúdo*: idade 3–5 e 6–8 anos), sem anúncios e sem SDKs fora da lista aprovada.
- **Permissões especiais do Nobi Kids** precisam de declaração com vídeo: *Serviço de acessibilidade* (controle parental), *Acesso ao uso de apps*, *Sobrepor a outros apps* e *Administrador do dispositivo*. Grave um vídeo curto mostrando os pais ativando cada uma e o motivo (a política de privacidade já explica). ⚠️ O uso de Acessibilidade fora de apps de acessibilidade é o ponto mais sensível da revisão: explique que é **controle parental com consentimento dos pais**.

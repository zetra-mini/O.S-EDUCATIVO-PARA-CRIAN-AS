# Política de Privacidade — Nobi Kids

Última atualização: 30 de dezembro de 2026

O **Nobi Kids** (pacote `br.com.nobikids.app`) é um ambiente educativo para crianças, configurado e controlado pelos pais ou responsáveis. A criança lê histórias, brinca, cumpre missões e conversa com a mascote Nobi. Os pais configuram tudo pelo Painel dos Pais, protegido por PIN.

## Resumo

- Os dados da criança ficam **guardados no próprio aparelho**. O Nobi Kids não tem cadastro, não tem anúncios e não usa ferramentas de rastreamento ou análise de uso.
- O desenvolvedor **não recebe** os dados da criança. A única coisa que chega ao desenvolvedor é uma denúncia de resposta da IA, quando os pais decidem enviar (veja abaixo).
- Alguns recursos usam serviços externos que os pais podem ligar ou desligar, descritos abaixo.

## O que fica guardado no aparelho

- Nome da criança, mascote, voz e tema escolhidos pelos pais.
- Missões, moedas, compras na loja, livros lidos, desenhos feitos na lousa e progresso nos jogos.
- Configurações de tempo de tela e lista de apps liberados.
- PIN dos pais (protegido).

## Como apagar os dados

O Nobi Kids **não tem conta nem cadastro**, então não existe conta para excluir. Para apagar tudo o que ele guardou:

- **No próprio app:** Painel dos Pais → aba de configurações → **🔒 Privacidade e seus dados → Apagar todos os dados** (pede para digitar APAGAR). No iPhone/iPad, também em **🔒 Privacidade e Termos → Apagar Dados e Redefinir App**. Apaga moedas, missões, loja, histórias, desenhos, recados, configurações, chaves de IA, cópias de segurança e o PIN.
- **No celular/tablet (Android ou iOS):** desinstalar o app ou limpar os dados dele nas configurações do aparelho.

Como nada é enviado ao desenvolvedor, não há dados guardados com ele para apagar. Dúvidas: e-mail no fim desta página.

## Recursos que usam serviços externos

| Recurso | O que é enviado | Para quem | Quando |
| --- | --- | --- | --- |
| Conversa com Nobi por IA na internet | O texto da pergunta da criança (o nome dela **não** é enviado) | Google (Gemini), OpenAI, Groq ou OpenCode, o que os pais escolherem | Só se os pais colocarem uma chave de IA no painel **e aceitarem o aviso** de que as perguntas saem do aparelho. Sem isso, Nobi responde com a IA do próprio aparelho |
| Busca de curiosidades | Palavras da pergunta da criança | Wikipédia (e Free Dictionary API quando ela pergunta o que uma palavra significa) | Quando Nobi usa a IA do próprio aparelho, para responder curiosidades com fatos verdadeiros. Vem ligada; os pais podem desligar em "Busca Educativa Segura" no painel da IA |
| Clima | O nome da cidade configurada pelos pais | Open-Meteo | Para mostrar o tempo e a temperatura |
| Aviso de versão nova | Nada da família: só o pedido da lista de versões (como qualquer site, o GitHub vê o endereço de internet) | GitHub (Microsoft) | Quando os pais abrem o Painel, no máximo a cada poucas horas |
| Leitor de dedos (jogo de contas) | Nada da criança: só baixa os arquivos do reconhecedor de mãos | jsDelivr (MediaPipe) | Na primeira vez que o jogo abre, se os arquivos não estiverem no aparelho |
| Voz de Nobi | O texto que Nobi vai falar | Serviço de voz da Microsoft (Edge) | Quando a voz neural está ativa; sem internet, usa a voz do próprio Android |
| Reconhecimento de fala | O áudio do que a criança fala para Nobi | Serviço de reconhecimento de fala do Android (Google) | Só enquanto o microfone de Nobi está ouvindo |
| Acesso pelo celular dos pais fora de casa | Os dados do Painel dos Pais, criptografados | Túnel Cloudflare configurado pelos pais | Só se os pais ativarem o acesso remoto |
| Recados e chamadas da família | Recados: o texto, a foto, o áudio ou o vídeo que o parente manda e a resposta em áudio da criança. Eles ficam guardados só no aparelho da criança. Chamadas: voz e imagem vão direto de um aparelho para o outro e não são gravadas | Os parentes que receberam a chave dos pais, pelo link deles (Cloudflare). Nas chamadas, o Google e a Cloudflare ajudam os dois aparelhos a se encontrarem (veem o endereço de internet) e, se os pais colarem a chave do relé, a Cloudflare repassa a chamada cifrada | Vem desligado: só se os pais ligarem no Painel. Quem liga é sempre o parente |
| Denúncia de resposta da IA | O texto da resposta da IA, o motivo e a versão do app (nunca o nome da criança nem o que ela falou) | E-mail do desenvolvedor, pelo serviço FormSubmit | Só quando os pais tocam em "Denunciar" |

## Câmera e microfone

- **Câmera:** usada no jogo de contar com os dedos (as mãos são reconhecidas no próprio aparelho; nenhuma imagem é salva) e nas chamadas de vídeo familiares. Quem começa a chamada é sempre um parente autorizado pelos pais; a criança só atende, e só com a câmera se os pais tiverem liberado no Painel.
- **Microfone:** usado para a criança conversar com Nobi, nos jogos de falar e, se os pais ligarem, para responder recados e atender as chamadas da família, como descrito na tabela acima.

## Controle dos pais (permissões especiais)

O Nobi Kids é um app de controle parental. Com autorização dos pais, ele usa:

- **Serviço de Acessibilidade:** só para saber qual app ou tela abriu, no momento em que abre, e assim fechar a tela de telas abertas (Recentes), voltar para o Nobi quando a criança abre a tela inicial ou um app não liberado, e manter abertos os apps liberados. Não lê textos, mensagens nem senhas e não guarda o histórico do que foi aberto.
- **Acesso ao uso de apps:** para pedir o PIN quando a criança tenta abrir as Configurações ou lojas de apps.
- **Sobrepor a outros apps e notificações:** para mostrar a tela de PIN e o aviso de fim do tempo de desenho, e para o brilho da Netflix ficar igual ao do celular.
- **Modificar configurações do sistema:** só para mudar o brilho da tela quando vocês pedem, por voz ou no Painel.
- **Administrador do dispositivo:** para impedir que a criança desinstale o Nobi sem os pais.

## Crianças

O Nobi Kids é feito para crianças, sempre com a supervisão dos pais. Não exibe anúncios, não tem compras com dinheiro (a loja usa moedas do próprio app) e não tem bate-papo com desconhecidos: recados e chamadas só existem se os pais ligarem, e só com os parentes que eles autorizaram. Os pais podem rever e apagar os dados a qualquer momento.

## Termos de Uso e Contato

Consulte também os [Termos de Uso](https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/termos-de-uso.md).  
Dúvidas sobre esta política: **giulersoncaldeiragomes@gmail.com**

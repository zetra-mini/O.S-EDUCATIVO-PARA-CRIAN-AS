# Combinado de UX do Nobi

Vale para o app da criança (4 anos, não lê) e para o Painel dos Pais. Tela nova ou mudada? Confira aqui antes.

**Onde fica cada coisa**

| Assunto | Fonte única |
|---|---|
| Movimentos (pulo, crescer, máscara, página no dedo) | `static/mobile/efeitos.js` (`window.NobiEfeitos`) |
| Visual do Painel no celular | `static/mobile/painel_app.css` |
| Conferência na tela de verdade | `tests_e2e/test_dicas_ux.py` e `tests_e2e/test_painel_toque.py` |

**Sempre**

- O aparelho é fraco: só `transform`, `opacity` e máscara; desfoque só em coisa pequena; nada passa de meio segundo.
- Trocar de tela é rápido: até 0,15 s, um movimento só. A tela que cresce do toque já começa grande e quase sem
  transparência; pequena e apagada, num celular simples, parece lenta.
- A barra de baixo do Painel encolhe ao descer e volta ao subir; o botão encolhido continua com 44 px ou mais.
- Quem pediu "menos movimento" no celular não vê efeito nenhum, e tudo continua funcionando igual.
- O Painel guardado no APK não acha `/static`: sempre `if (window.NobiEfeitos)` antes de usar.
- Efeito confirma o que aconteceu. Se não deu certo, não comemora.
- O celular, o tablet ou o PC onde o Nobi roda é sempre **"aparelho"** nos textos. "Computador" só quando for um computador de verdade
  (a IA que roda num computador da casa). O que só funciona no PC leva `pp-so-pc` e não aparece no celular.

**Cores (a paleta do sistema)**

**A cor é uma só para o sistema inteiro.** O que os pais escolhem no Painel (azul, rosa, roxo ou verde) pinta o app da criança,
a versão de PC, o Painel dos Pais e as telas nativas. Por isso tela nova nunca leva azul sozinho: escreva
`var(--t-cartao, #1e293b)`. No azul vale o segundo valor; nas outras cores, o de `static/mobile/kid_temas.css`.
Não muda o que ensina ou avisa: o jogo Cores, mar e céu, a cor de cada seção, verde de "pronto", vermelho de "cuidado".

Tela nova usa só cores que já existem. A que abre sem o CSS do app (`abertura.html`)
repete os valores daqui, e `tests/test_paleta_das_telas.py` confere. A tabela mostra os valores do azul.

| Onde | Cor |
|---|---|
| Fundo da criança | `#0b1324` com luz `#1e3a6b` (`--t-fundo`, `--t-fundo2`) |
| Botão principal | `#0284c7`, sombra `#075985` (`--t-cor`, `--t-sombra`) |
| Detalhe e brilho do robô | `#38bdf8` e `#00f0ff` (`--t-destaque`, `--t-neon`) |
| Fundo e cartão do Painel no celular | `#0b1220`, `#162136`, linha `#26354f` (`--t-noite`, `--t-cartao`, `--t-linha`) |
| Texto e texto de apoio | `#f1f5f9` e `#a3b3c9` |
| Escolhido, foco e estrelas | `#facc15` |
| "Pode", "certo", "começar" | `#16a34a`, sombra `#166534` |

---

## 1. Dicas de design

| Dica | No Nobi |
|---|---|
| Pulo para confirmar | Moedas e missões do topo pulam quando o número muda. O botão do Painel pula só quando o servidor responde que deu certo |
| Crescer do mesmo lugar | A tela cresce de onde o dedo tocou; o prêmio da Loja e a capa do livro viram a figura grande |
| Trocar ícone com desfoque | 🎙️ do FALAR e os botões de pausar/dormir do Painel: o velho sai e o novo entra, sem piscar |
| Elástico na borda | A página acompanha o dedo; na última ela estica e volta (menu, jogos, Loja, livros e abas do Painel) |
| Revelar com máscara | A estrela enche de baixo para cima; o troféu e a surpresa da Loja se abrem em círculo |
| Luz em uma coisa só | Acertou: só a resposta certa fica acesa. Pergunta no Painel: o resto escurece |
| Lei de Fitts | Tabela abaixo, 2 e 8 |
| Lei de Hick | Tabela abaixo, 1 |
| Limiar de Doherty | Tabela abaixo, 6 |

A lista de onde saíram estas dicas diz "10", mas a décima estava em branco. São nove.

## 2. Leis de UX

| # | Lei | O que ela diz | No Nobi |
|---|---|---|---|
| 1 | Hick | Muita opção demora para escolher | 6 categorias, páginas de 6, até 4 respostas por pergunta. A busca do Painel começa pelas telas mais usadas |
| 2 | Fitts (tamanho) | Alvo grande é mais fácil | Criança: 56 px ou mais de área que o dedo acerta. Pais: 44 px |
| 3 | Jakob | A pessoa espera o que já conhece | Voltar em cima à esquerda, barra embaixo, deslizar para trocar de aba |
| 4 | Proximidade | O que está perto parece junto | O preço fica com a figura; entre dois prêmios há espaço |
| 5 | Miller | Cabem poucas coisas na cabeça | Nunca mais de 6 itens por página para a criança |
| 6 | Doherty | Resposta rápida prende a atenção | O toque responde na hora. Passou de 0,4 s, o botão e a linha de cima mostram que está trabalhando |
| 7 | Von Restorff | O diferente é lembrado | Um botão colorido por cartão, o da ação principal |
| 8 | Fitts (distância) | Alvo perto é mais fácil | O que se usa toda hora fica embaixo, no polegar. Segurar a barra abre os atalhos |
| 9 | Posição serial | Lembramos do primeiro e do último | Início e Mais nas pontas da barra; Ler é a primeira categoria |
| 10 | Pico-fim | O final marca | Jogo acaba com troféu e estrelas. Desenho acaba com elogio, não com bloqueio |
| 11 | Zeigarnik | O que ficou pela metade chama de volta | Livro parado hoje ganha 🔖 e barrinha, e abre na página certa. No dia seguinte começa do início, porque ler libera o desenho do dia |
| 12 | Navalha de Occam | O mais simples que resolve | Um caminho para cada coisa. Antes de criar tela nova, veja se cabe numa que existe |
| 13 | Tesler | Alguém carrega a parte difícil | O sistema carrega: põe o 55 no WhatsApp, o `https://` no link e lembra a página do livro |
| 14 | Postel | Aceite o que vier, entregue certo | Busca com ou sem acento, código "123 456", telefone de qualquer jeito |
| 15 | Murphy | O que pode dar errado, vai dar | Apagar sempre pergunta. Dois toques valem um pedido. Dois toques na ⬅ só voltam: por meio segundo nada mais responde. Gesto não troca a tela por baixo de uma pergunta |
| 16 | Semelhança | O que é igual parece fazer igual | As setas ⬅️ ➡️ têm o mesmo tamanho em todas as listas. Verde é "pode" ou "certo" |
| 17 | Conectividade uniforme | O que está ligado é um grupo | O ▶️ fica na figura da missão, a barrinha fica dentro do livro |
| 18 | Parkinson | A tarefa ocupa o tempo que tiver | O desenho tem minutos marcados e aviso dois minutos antes do fim |
| 19 | Carga cognitiva | Pensar cansa | Uma coisa por tela, tudo falado em voz alta, figura antes de texto |
| 20 | Gradiente de meta | Perto do fim, a vontade aumenta | "Falta só uma!": a última estrela chama, e o prêmio quase comprado também |

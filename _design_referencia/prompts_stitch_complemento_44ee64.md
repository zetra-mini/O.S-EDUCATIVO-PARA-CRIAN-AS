# PROMPTS COMPLEMENTARES PARA GOOGLE STITCH (100% DO REPOSITÓRIO)

> **Como usar:** Cole primeiro o **Design System Base** na mesma conversa do Stitch onde você já tem o projeto `Jarvis Kids OS` (ou anexe `_design_referencia/jarvis_kids_os_design_system.md`) e depois envie **1 prompt de tela por vez** (Telas 17 a 42).

## DESIGN SYSTEM BASE (COLE PRIMEIRO SE ABRIR NOVA CONVERSA)
```text
App mobile retrato (390x844px) chamado 'Jarvis Kids OS' para criança de 4 anos (não sabe ler).
Estilo: Tactile Toy Skeuomorphism sobre fundo claro suave (#F9F9FF) e cards brancos (#FFFFFF),
cantos arredondados 24px, botões gigantes (>=72px) com borda inferior 3D pressionável, espaçamento 16px,
zero sobreposição, zero overflow horizontal, ícones grandes e no máximo 1-2 palavras curtas por botão.
Cores dos mundos: Cobalt Blue (#0057B9), Sunny Amber (#FEA619), Mint Green (#00835A), Berry Pink (#C2185B), Grape Purple (#6D28D9).
Topo fixo (72px) com botão Voltar gigante nas telas internas.
```

---

## 1. ESSENCIAIS DO SISTEMA

### Tela 17 — Falar com o Jarvis (`openTalkModal`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Falar com o Jarvis'.
Topo fixo (72px) com botão Voltar gigante à esquerda e título curto 'Jarvis'.
No centro, card grande com o robô simpático animado e onda sonora colorida suave.
Abaixo do robô, balão visual limpo com ícone de fala e texto curto (máximo 1 frase grande).
Na base, botão circular gigante (>=96px) azul cobalto com ícone de microfone para tocar/segurar e falar, além de 3 chips grandes com ícones (História, Música, Piada) para crianças que preferem tocar.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, zero texto pequeno.
```

### Tela 18 — Trava Parental / PIN (`openParentsGate`)
```text
Mantendo exatamente o mesmo Design System do Jarvis Kids OS, crie a tela modal 'Trava Parental (Acesso dos Pais)'.
Topo fixo (72px) com botão Voltar gigante à esquerda.
No centro, card branco com ícone de escudo/cadeado amigável, pergunta simples de adulto em destaque (ex: '7 × 8 = ?') e visor grande de 4 dígitos para o PIN.
Abaixo, teclado numérico grande estilo calculadora (botões 0 a 9, Apagar e Confirmar, cada tecla >=64x64px com espaçamento 12px) para digitar facilmente no celular sem abrir o teclado pequeno do sistema.
Regras: sem elementos sobrepostos, botões grandes e espaçados.
```

---

## 2. EDUCAÇÃO, FALA & ROTINA

### Tela 19 — Fonoaudiologia & Dicção do Herói (`openSpeechTrainingGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Treino da Fala'.
Topo fixo (72px) com botão Voltar gigante e contador visual de estrelas.
No centro, card gigante com ilustração do som/palavra do dia (ex: boca/leão 'R', 'BA-BE-BI-BO-BU') e botão gigante de alto-falante (Ouvir).
Na base, botão gigante verde-menta de microfone (Repetir) com barra visual de estrelas de incentivo (1 a 3 estrelas) quando a criança fala.
Regras: botões >=72px, sem excesso de texto, ícones enormes.
```

### Tela 20 — Ler & Escrever (Método Fônico & Lousa) (`openLiteracyAcademy` + `trace-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Letras Mágicas'.
Topo fixo (72px) com botão Voltar gigante e abas simples por ícone (Vogais / Lousa).
Grade superior com 5 botões grandes coloridos para as vogais (A, E, I, O, U) com ícone ilustrativo (Abelha, Elefante, Igreja, Ovo, Uva) que falam o som ao toque.
No centro, área branca de lousa limpa (`trace-canvas`) com a letra gigante pontilhada para traçar com o dedo e 2 botões grandes abaixo: Limpar e Próxima.
Regras: zero overflow horizontal, área de traçado confortável com dedo.
```

### Tela 21 — Mãos & Contar de 1 a 10 (`openFingerCounting` + `fc-canvas-overlay`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Contar nos Dedos'.
Topo fixo (72px) com botão Voltar gigante e seletor simples Câmera / Toque.
No centro, moldura arredondada grande (cantos 24px) para visualização da câmera frontal com guia pontilhada de mãozinha aberta.
Ao lado ou logo abaixo, número gigante colorido (1 a 10) acompanhado da mesma quantidade de estrelinhas grandes e botão de áudio para ouvir a contagem.
Na base, botão grande Ligar/Pausar Câmera (>=72px).
Regras: lazy-loading visual (botão claro antes de ativar câmera), zero sobreposição.
```

### Tela 22 — Pintura & Lousa Mágica (`openStarkPaint` + `paint-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Pintura Mágica'.
Topo fixo (72px) com botão Voltar gigante, botão Limpar (lixeira) e botão Salvar (câmera/galeria) grandes.
No centro, folha branca ampla ocupando a maior parte da tela para desenhar com o dedo.
Na base, barra horizontal limpa com 6-7 círculos grandes de cores (>=56px) + 2 botões grandes: Pincel e Borracha.
Regras: sem menus complexos, foco máximo na área de pintura.
```

### Tela 23 — Música & Teclado (`openMusicComposer`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Teclado Musical'.
Topo fixo (72px) com botão Voltar gigante e 3 botões grandes de músicas prontas (Estrelinha, Parabéns, Dó-Ré-Mi).
No centro/base, 7 teclas gigantes verticais ou em 2 fileiras coloridas (arco-íris: Dó, Ré, Mi, Fá, Sol, Lá, Si), cada tecla >=72px de largura/altura com ícone de nota musical e efeito visual pressionável ao toque.
Regras: teclas confortáveis para dedos pequenos no modo retrato 390x844.
```

### Tela 24 — Desafio do Semáforo & Treino Mental (`abrirModalSemaforo`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Jogo do Semáforo'.
Topo fixo (72px) com botão Voltar gigante e placar visual de estrelas.
No centro, um semáforo gigante estilizado com 3 luzes grandes (Vermelho = Pare, Amarelo = Atenção, Verde = Vai!) que acende uma por vez.
Abaixo, 2 botões gigantes (>=80px): um botão verde 'ANDAR' e um botão vermelho 'PARAR' com ícones grandes (correndo / mão aberta).
Regras: contraste alto, zero leitura necessária, feedback visual alegre.
```

### Tela 25 — Clima, Estações & Meu Lugar no Mundo (`openWeatherSeasonsModal` + `abrirModalEstacoes`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Clima e Meu Mundo'.
Topo fixo (72px) com botão Voltar gigante.
No topo do conteúdo, cartão grande com o clima de hoje (ícone gigante de Sol/Nuvem/Chuva + temperatura grande) e chip visual 'Minha Cidade / Brasil'.
Abaixo, grade 2x2 de cards gigantes para as 4 Estações (Verão/Sol, Outono/Folhas, Inverno/Frio, Primavera/Flores) com botão de áudio em cada card para contar o que vestir e brincar em cada estação.
Regras: grade 2x2 limpa com espaçamento 16px e cantos 24px.
```

### Tela 26 — Matemática Divertida (`openMathMasterGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Contar e Somar'.
Topo fixo (72px) com botão Voltar gigante e barra visual de progresso (5 estrelas).
No centro, card branco com desafio visual usando ilustrações grandes (ex: 2 maçãs + 1 maçã = ?) sem precisar ler texto.
Abaixo, 3 botões gigantes coloridos (>=76px) com os números grandes de resposta e feedback alegre ao acertar.
Regras: apenas números grandes e frutas/objetos visuais.
```

### Tela 27 — Missão das Cores (`openColorsMission`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Achar a Cor'.
Topo fixo (72px) com botão Voltar gigante e botão Ouvir Cor novamente.
No topo do conteúdo, balão grande com ícone de pincel/estrela pedindo uma cor (ex: bola colorida + áudio 'Toque no Azul!').
Abaixo, grade 2x2 ou 2x3 de blocos gigantes de cores puras e vibrantes (Vermelho, Azul, Amarelo, Verde, Roxo, Laranja), cada bloco >=88px com carinha sorridente sutil.
Regras: zero texto obrigatório dentro dos blocos de cor.
```

### Tela 28 — Relógio Mágico (`openMagicClockGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Relógio Mágico'.
Topo fixo (72px) com botão Voltar gigante.
No centro, relógio analógico lúdico grande com ponteiros coloridos e ícones nas horas (Sol no 12, Lua na noite) + indicação visual Manhã/Tarde/Noite.
Abaixo, 4 botões grandes com ícones (Acordar, Almoçar, Brincar, Dormir) que giram o relógio e falam o momento do dia ao toque.
Regras: visual amigável, sem números minúsculos.
```

---

## 3. CIÊNCIA, MUNDO & RACIOCÍNIO

### Tela 29 — Sistema Solar & Radar Espacial (`openSolarSystemGame` + `iss-radar-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Espaço e Planetas'.
Topo fixo (72px) com botão Voltar gigante e mini-radar espacial no card superior (foguete/estação espacial).
Abaixo, grade 2 colunas com cards grandes dos planetas (Sol, Terra, Lua, Marte, Saturno, Júpiter), cada um com ilustração colorida gigante e botão de áudio que fala uma curiosidade curta ao tocar.
Regras: fundo do card espacial azul escuro suave contrastando com o layout claro geral, cantos 24px.
```

### Tela 30 — Laboratório de Ciências (`openScienceLabGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Laboratório Mágico'.
Topo fixo (72px) com botão Voltar gigante.
No centro, bancada lúdica com 2 frascos grandes e botão gigante 'Misturar!' que mostra reações coloridas (arco-íris, bolhas, vulcão de espuma) com áudio explicativo simples.
Abaixo, 3 botões grandes de experimentos (Cores, Água, Ímã) com ícones grandes.
Regras: feedback visual divertido, botões >=72px.
```

### Tela 31 — Planeta Reciclagem (`openPlanetRecyclingGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Reciclagem Divertida'.
Topo fixo (72px) com botão Voltar gigante e contador de estrelas/planeta feliz.
No centro, cartão grande mostrando o item atual para reciclar (ex: garrafa, caixa de papel, casca de banana, latinha) com ícone gigante.
Na base, 4 lixeiras coloridas grandes em grade 2x2 (Azul Papel, Vermelho Plástico, Verde Vidro, Amarelo Metal/Orgânico) como botões grandes >=72px para a criança tocar na lixeira certa.
Regras: cores das lixeiras bem distintas e ícones claros em cada uma.
```

### Tela 32 — Detetive dos 7 Erros (`openDetectiveErrorsGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Detetive dos Erros'.
Topo fixo (72px) com botão Voltar gigante e indicador visual de erros encontrados (ex: 3/5 lupas brilhando).
No centro, 2 quadros ilustrativos empilhados verticalmente (um em cima, um embaixo — ideal para tela retrato 390px) para a criança tocar direto nas diferenças e ganhar estrelas.
Na base, botão grande 'Dica (Lupa)' e 'Próxima Fase'.
Regras: empilhamento vertical (nunca lado a lado em 390px) para as figuras ficarem grandes.
```

### Tela 33 — Academia de Xadrez & Tangram (`openChessAcademyGame` + `tangram-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Formas e Tabuleiro'.
Topo fixo (72px) com botão Voltar gigante e abas simples por ícone (Tangram / Xadrez).
No centro, área ampla de encaixe (`tangram-canvas`) com silhueta colorida (casa, foguete, gato) ou mini-tabuleiro 4x4 simplificado com peças grandes (Rei, Cavalo, Torre).
Na base, bandeja com peças geométricas/peças grandes (>=72px) para tocar e encaixar.
Regras: botões e peças fáceis de tocar sem precisão milimétrica.
```

### Tela 34 — Datas Comemorativas (`openDatasComemorativasModal`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Datas Especiais'.
Topo fixo (72px) com botão Voltar gigante.
No topo, cartão comemorativo em destaque com ícone festivo grande (Natal, Páscoa, Dia das Crianças, Aniversário, Meio Ambiente) e botão de áudio para contar a história da data.
Abaixo, lista/grade 2 colunas com cartões grandes das datas do ano com ícones alegres.
Regras: visual festivo, máximo 2 palavras por cartão.
```

### Tela 35 — Academia Tech & Treino de Toque (`openTechAcademy` + `openMouseTraining`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Treino de Toque Tech'.
Topo fixo (72px) com botão Voltar gigante e placar de estrelas.
No centro, arena limpa onde aparecem alvos grandes e coloridos (estrelas, bolhas, robozinhos >=72px) para a criança tocar e estourar, desenvolvendo coordenação motora no celular.
Na base, 3 botões grandes de modo (Tocar, Segurar, Arrastar) com ícones claros.
Regras: adaptado 100% para dedo no celular (sem mencionar mouse).
```

### Tela 36 — Revisão Mágica Leitner (`abrirModalLeitner`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Cartões Mágicos'.
Topo fixo (72px) com botão Voltar gigante e indicador de caixinhas/estrelas (3 níveis).
No centro, cartão grande ilustrado mostrando um desenho (animal, fruta, objeto) com botão gigante de Alto-Falante para ouvir a pergunta.
Abaixo, 2 ou 3 botões grandes com figuras para a criança tocar na resposta certa e subir o cartão de nível.
Regras: visual de flashcard infantil limpo, zero leitura necessária.
```

---

## 4. MINI-JOGOS ARCADE TOUCH (`<canvas>`)

### Tela 37 — Turbo Racing Stark (`openTurboRacingGame` + `turbo-track-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Corrida Turbo'.
Topo fixo (72px) com botão Voltar gigante, placar de moedas e botão Pausar.
No centro, área vertical do jogo (`turbo-track-canvas`) ocupando ~60% da altura da tela com pista colorida e carrinho visto de cima.
Na base, apenas 2 botões gigantes lado a lado (>=88px de altura): Esquerda (⬅️) e Direita (➡️) bem fáceis de apertar com os polegares.
Regras: zero overflow, controles exclusivamente na parte inferior sem cobrir a pista.
```

### Tela 38 — Defensor Galáctico & Voo Espacial (`openGalacticDefenderGame` + `openSpaceFlightGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Nave Espacial'.
Topo fixo (72px) com botão Voltar gigante, corações/escudo visual e placar de estrelas.
No centro, tela do jogo espacial (`galactic-canvas`) com nave amigável desviando de meteoros e pegando estrelas.
Na base, controles touch grandes: Esquerda (⬅️), Direita (➡️) e botão gigante central 'Raio/Turbo' (⚡).
Regras: botões >=76px espaçados, sem poluição visual.
```

### Tela 39 — Arkanoid Stark (`openArkanoidStarkGame` + `arkanoid-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Quebra-Blocos'.
Topo fixo (72px) com botão Voltar gigante e placar de pontos.
No centro, arena vertical (`arkanoid-canvas`) com blocos coloridos estilo brinquedo no topo e barra rebatedora na base.
Abaixo da arena, barra deslizante larga ou 2 botões grandes (⬅️ ➡️) para mover a barra confortavelmente sem o dedo tampar a bolinha.
Regras: área de toque separada da área do jogo.
```

### Tela 40 — Jetpack Stark (`openJetpackStarkGame` + `jetpack-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Voo Jetpack'.
Topo fixo (72px) com botão Voltar gigante e contador de moedas coletadas.
No centro, cena horizontal/vertical (`jetpack-canvas`) com o personagem voando com mochila a jato e pegando estrelas.
Na base, 1 botão gigante central (>=96px) escrito 'VOAR 🚀' para segurar/tocar e subir o personagem.
Regras: super simples para 4 anos (um único botão principal).
```

### Tela 41 — Aventuras de Toque: Helicóptero, Submarino & Hoverboard (`openCopterRescueGame`, `openSubmarineGame`, `openHoverboardGame`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Aventura de Resgate' (modelo único reutilizável para Helicóptero, Submarino e Hoverboard).
Topo fixo (72px) com botão Voltar gigante, seletor rápido de veículo por 3 ícones grandes (🚁 / 🌊 / 🛹) e placar.
No centro, área do jogo (`canvas`) limpa com obstáculos amigáveis e estrelas.
Na base, controles simples com 2 botões gigantes: 'SUBIR ⬆️' e 'TURBO ⚡'.
Regras: layout modular para alternar facilmente o tema visual.
```

### Tela 42 — Neon Snake Stark (`openNeonSnakeStarkGame` + `neon-snake-canvas`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Cobrinha Colorida'.
Topo fixo (72px) com botão Voltar gigante e contador de maçãs/estrelas.
No centro, tabuleiro quadriculado limpo (`neon-snake-canvas`) com a cobrinha amigável e frutinhas grandes.
Na base, controle direcional D-pad gigante em cruz (⬆️ ⬇️ ⬅️ ➡️), com cada seta >=68x68px e espaçamento claro para a criança não errar a direção.
Regras: D-pad grande e confortável na parte inferior, zero sobreposição com o tabuleiro.
```

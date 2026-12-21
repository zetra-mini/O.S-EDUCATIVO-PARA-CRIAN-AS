# PROMPTS GOOGLE STITCH — VERSÃO DESKTOP / PC / NETBOOK (CONVERSA SEPARADA)

> **Importante:** Abra uma **NOVA conversa separada** no Google Stitch para não misturar com o projeto Mobile.

## DESIGN SYSTEM BASE DESKTOP (COLE PRIMEIRO NA NOVA CONVERSA)
```text
Aplicação Desktop/Netbook Widescreen (1280x800px) chamada 'J.A.R.V.I.S. Kids OS — Edição PC'.
Identidade visual: Futurista Espacial Infantil (mesmo universo atual do projeto): fundo azul-espacial profundo (#030712 e #0A1628),
cards com bordas neon arredondadas (20px) em Ciano (#00F0FF), Azul Stark (#0284C7), Dourado (#FACC15) e Verde Esmeralda (#10B981).
PERSONAGEM OBRIGATÓRIO (NÃO MUDAR O DESIGN DO ROBÔ): manter exatamente o robozinho atual do sistema — cabeça branca arredondada com fones azuis laterais, antena com esfera ciano brilhante no topo, visor preto com dois olhos redondos neon ciano + sorriso curvo ciano, corpo oval branco com reator Arc triangular ciano e aro dourado no peito, e dois bracinhos brancos flutuantes com pontas ciano.
Tipografia clara, hierarquia limpa, zero poluição visual, layout fluido widescreen (Grid 3-4 colunas no desktop) sem barras quebradas.
```

## BLOCO 1 — TELAS PRINCIPAIS DO SISTEMA DESKTOP
### Tela PC 01 — HUD Principal Desktop (Sala do Robozinho JARVIS) (`templates/hud_jarvis.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'HUD Principal Desktop (Sala do Robozinho JARVIS)'.
Estrutura visual: Tela widescreen 1280x800 mantendo EXATAMENTE o robozinho JARVIS atual no centro (cabeça branca arredondada, visor preto com olhos e sorriso ciano neon, antena luminosa, fones azuis, corpo oval branco com reator Arc triangular ciano+dourado no peito e bracinhos flutuantes), barra superior com pílulas (Moedas, Clima, Bateria, Missões, Olho/Câmera, Configurações) e dock inferior espaçosa (Jogos, Falar com Jarvis, Loja/Armário) com barras verticais do Pet nas laterais.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

### Tela PC 02 — Falar com Jarvis (Desktop Overlay) (`templates/hud_jarvis.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'Falar com Jarvis (Desktop Overlay)'.
Estrutura visual: Modal widescreen futurista com o mesmo robozinho JARVIS no centro reagindo à voz, onda sonora neon ciano/dourada, transcrição grande legível e botões rápidos de história, música, curiosidade e piada.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

### Tela PC 03 — Loja do Tesouro & Armário (Desktop 2 Abas) (`templates/hud_jarvis.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'Loja do Tesouro & Armário (Desktop 2 Abas)'.
Estrutura visual: Modal widescreen com 2 abas (Armário do Robô e Tesouro Real), saldo de moedas em destaque, botão 'Tirar Acessórios do Jarvis' e grade 4 colunas de cards futuristas com prévia visual.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

### Tela PC 04 — Central de Jogos Stark (Desktop Widescreen) (`templates/hud_jarvis.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'Central de Jogos Stark (Desktop Widescreen)'.
Estrutura visual: Menu widescreen em grade 4 colunas com paginação limpa, abas por categoria (Educar, Mundo, Ciências, Arcade) e cards grandes com ícone neon e descrição curta.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

### Tela PC 05 — Trava Parental (Adultos — Desktop) (`templates/hud_jarvis.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'Trava Parental (Adultos — Desktop)'.
Estrutura visual: Modal central limpo sobre fundo espacial escuro com conta matemática + campo de PIN grande e teclado numérico clicável opcional.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

### Tela PC 06 — Painel dos Pais (Desktop Completo) (`templates/painel_pais.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'Painel dos Pais (Desktop Completo)'.
Estrutura visual: Dashboard widescreen para pais com barra lateral ou abas limpas cobrindo todas as 11 seções: 📊 Visão Geral & Presença, 📋 Missões & Rotina, 🎨 Galeria de Arte, 🎁 Tesouros & Recompensas, 🤖 Motores de IA & Provedores, 👦 Filho & Voz Neural, 🎬 Cinema & Horários, 📚 Histórias & Desenvolvimento, 🌐 Conexão Remota, 💻 Hardware & Energia, 🛠️ Diagnóstico & Logs.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

### Tela PC 07 — Quarto de Engenharia & Robótica (Blockly Desktop) (`templates/quarto_engenharia.html`)
```text
Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela 'Quarto de Engenharia & Robótica (Blockly Desktop)'.
Estrutura visual: Tela dividida widescreen: paleta de blocos coloridos à esquerda, área de montagem ao centro e simulação do robozinho JARVIS executando os comandos à direita.
Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.
```

## BLOCO 2 — OS 32 JOGOS & ATIVIDADES EM VERSÃO DESKTOP WIDESCREEN
### Tela PC 08 — 📚 Histórias Mágicas (`historias`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Histórias Mágicas'.
Descrição funcional: Livros ilustrados e lições de vida.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 09 — 🔤 Ler & Escrever (Método Fônico) (`letras`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Ler & Escrever (Método Fônico)'.
Descrição funcional: Sons das letrinhas e lousa neon.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 10 — 🖐️ Mãos & Contar de 1 a 10 (`contar`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Mãos & Contar de 1 a 10'.
Descrição funcional: Aprenda a contar com os dedinhos.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 11 — 🌍 Idiomas Mágicos (English & Español) (`idiomas`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Idiomas Mágicos (English & Español)'.
Descrição funcional: Cards falantes e mini-quiz com moedas.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 12 — 🍎 Prato dos Super Campeões (`prato`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Prato dos Super Campeões'.
Descrição funcional: Nutrição, alimentos coloridos e superpoderes.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 13 — 🧼 Super Herói Limpinho (Higiene) (`higiene`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Super Herói Limpinho (Higiene)'.
Descrição funcional: Dentes brilhando, banho e mãos limpas.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 14 — 🎨 Pintura & Lousa Mágica Neon (`pintura`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Pintura & Lousa Mágica Neon'.
Descrição funcional: Desenhe e pinte com cores vibrantes.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 15 — 🎵 Laboratório Musical & Piano (`musica`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Laboratório Musical & Piano'.
Descrição funcional: Notas musicais, teclado e canções infantis.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 16 — 💻 Academia Tech: Mouse, Teclado & Scroll (`tech`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Academia Tech: Mouse, Teclado & Scroll'.
Descrição funcional: Treino de teclado, cliques e rodinha do mouse.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 17 — 🇧🇷 Festas & Datas Comemorativas (`datas`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Festas & Datas Comemorativas'.
Descrição funcional: Carnaval, Páscoa, São João, Natal e Brasil.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 18 — 🎬 Cinema & Desenhos Stark (`cinema`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Cinema & Desenhos Stark'.
Descrição funcional: Tempo educativo no YouTube e Netflix.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 19 — 🌤️ Clima, Geografia & Meu Lugar no Mundo (`clima`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Clima, Geografia & Meu Lugar no Mundo'.
Descrição funcional: Minha cidade, estado, Brasil e 4 estações.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 20 — 🚦 Desafio do Semáforo Stark (`semaforo`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Desafio do Semáforo Stark'.
Descrição funcional: Treino de atenção rápida e controle mental.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 21 — 💚 Flor da Calma & Emoções (`emocoes`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Flor da Calma & Emoções'.
Descrição funcional: Respiração mágica e inteligência emocional.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 22 — 📦 Baú Leitner da Memória (`leitner`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Baú Leitner da Memória'.
Descrição funcional: Flashcards de repetição e curiosidades.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 23 — 🔷 Cores, Formas & Lógica Espacial (`formas`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Cores, Formas & Lógica Espacial'.
Descrição funcional: Encaixar formas geométricas e padrões.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 24 — 🗣️ Fonoaudiologia & Dicção do Herói (`diccao`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Fonoaudiologia & Dicção do Herói'.
Descrição funcional: Treino de pronúncia, sílabas e trava-línguas do herói.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 25 — 🪐 Sistema Solar & Planetas do Universo (`solar`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Sistema Solar & Planetas do Universo'.
Descrição funcional: Pilote a nave espacial, visite planetas e estrelas.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 26 — 🦁 Reino Animal & Sons da Natureza (`animais`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Reino Animal & Sons da Natureza'.
Descrição funcional: Descubra os animais, habitats e adivinhe o som.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 27 — ⏰ O Relógio Mágico do Tempo & Horas (`relogio`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'O Relógio Mágico do Tempo & Horas'.
Descrição funcional: Aprenda horas, minutos, dia, noite e rotina.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 28 — 🕵️ Detetive Stark: Jogo dos 7 Erros (`detetive`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Detetive Stark: Jogo dos 7 Erros'.
Descrição funcional: Olhos de águia para encontrar detalhes secretos.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 29 — 🔬 Laboratório de Misturas & Ciências (`ciencias`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Laboratório de Misturas & Ciências'.
Descrição funcional: Cores mágicas, estados da água e super ímã.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 30 — ♟️ Academia de Xadrez do Pequeno Mestre (`xadrez`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Academia de Xadrez do Pequeno Mestre'.
Descrição funcional: Peão, Cavalo em L, Torre e grandes jogadas.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 31 — 🦖 Parque dos Dinossauros & Fósseis Stark (`dinossauros`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Parque dos Dinossauros & Fósseis Stark'.
Descrição funcional: Escave fósseis de T-Rex e monte o esqueleto gigante.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 32 — ⚙️ Quarto de Engenharia & Robótica (`engenharia`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Quarto de Engenharia & Robótica'.
Descrição funcional: Bancada de programação visual com blocos Blockly.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 33 — 🧮 Mestre da Matemática (+, -, ×, ÷) (`matematica`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Mestre da Matemática (+, -, ×, ÷)'.
Descrição funcional: Aprenda a somar, diminuir, multiplicar e dividir com frutas e heróis.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 34 — ♻️ Guardiões da Terra & Reciclagem (`reciclagem`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Guardiões da Terra & Reciclagem'.
Descrição funcional: Separe o lixo nas lixeiras coloridas e salve o planeta.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 35 — 🏎️ Corrida Turbo Stark (`corrida_turbo`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Corrida Turbo Stark'.
Descrição funcional: Pilote o super carro neon na pista interestelar, colete moedas e ative o nitro.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 36 — 🚀 Defensor Galáctico Stark (`defensor_galactico`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Defensor Galáctico Stark'.
Descrição funcional: Nave de combate espacial com disparos de plasma, ondas de drones alienígenas e Turbo Laser.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 37 — ⚡ Reator Arkanoid Stark (`reator_arkanoid`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Reator Arkanoid Stark'.
Descrição funcional: Rebata a esfera quântica na base magnética, destrua os blocos de energia e pegue power-ups.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 38 — 🦸‍♂️ Jetpack Repulsor Stark (`jetpack_repulsor`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Jetpack Repulsor Stark'.
Descrição funcional: Voe contra a gravidade com os jatos do Homem de Ferro, atravesse portais e ative o turbo.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

### Tela PC 39 — 💠 Circuito Neon Stark (`circuito_neon`)
```text
Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo 'Circuito Neon Stark'.
Descrição funcional: Cobrinha cibernética em alta velocidade na grade de luz com turbo sprint e bônus.
Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.
Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.
```

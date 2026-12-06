# PROMPTS AUTOMÁTICOS PARA GOOGLE STITCH (BASEADOS NO REPOSITÓRIO)

Cole primeiro o **Design System Base** no Stitch e depois cole cada tela na mesma conversa.

## DESIGN SYSTEM BASE (COLE PRIMEIRO)
```text
App mobile retrato (390x844px) chamado 'Jarvis Kids OS' para criança de 4 anos (não sabe ler).
Estilo: brinquedo educativo moderno, fundo claro suave, cantos 24px, botões gigantes (>=72px),
espaçamento 16px, zero sobreposição, ícones grandes e no máximo 1 palavra curta por botão.
Topo fixo (72px) com botão Voltar gigante nas telas internas.
```

## Tela 01 — Tela Inicial (Sala de Brincar) (`templates/hud_jarvis.html`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Tela Inicial (Sala de Brincar)'.
Objetivo visual: Grade 2x3 gigante com acesso visual a todos os mundos + botão de voz do Jarvis.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 02 — Loja de Prêmios e Estrelas (`economia_fichas.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Loja de Prêmios e Estrelas'.
Objetivo visual: Troca de estrelas/fichas por recompensas lúdicas com cartões grandes e saldo visual.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 03 — Central de Jogos Cognitivos (`cognicao_jogos.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Central de Jogos Cognitivos'.
Objetivo visual: Menu visual dos mini-jogos (memória, 7 erros, lousa mágica, música, contar dedos).
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 04 — Parque dos Dinossauros (`static/images/dinossauros`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Parque dos Dinossauros'.
Objetivo visual: Carrossel gigante de dinossauros com botão de som e curiosidade falada.
Itens reais encontrados no projeto (8): ankylosaurus.webp, apatosaurus.webp, carnotaurus.webp, pteranodon.webp, spinosaurus.webp, stegosaurus.webp, trex.webp, triceratops.webp.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 05 — Sons dos Animais (`static/sounds/animais`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Sons dos Animais'.
Objetivo visual: Grade 2 colunas com animais grandes que tocam som ao toque.
Itens reais encontrados no projeto (18): arara.mp3, baleia.mp3, cachorro.mp3, cavalo.mp3, coruja.mp3, elefante.mp3, gato.mp3, golfinho.mp3.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 06 — Biblioteca de Histórias (`biblioteca_livros.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Biblioteca de Histórias'.
Objetivo visual: Estante visual com capas grandes e leitor narrado página por página.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 07 — Meu Pet (Poupy) (`jarvis_pet_status.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Meu Pet (Poupy)'.
Objetivo visual: Mascote interativo no centro com 3 botões gigantes: comer, banho e carinho.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 08 — Hora do Desenho (Modo Kiosk) (`gestao_tempo_midia.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Hora do Desenho (Modo Kiosk)'.
Objetivo visual: Barra visual de tempo + 2 botões gigantes (YouTube Kids e Netflix) presos no Kiosk.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 09 — Missões e Rotinas do Herói (`rotinas_companheiro.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Missões e Rotinas do Herói'.
Objetivo visual: Checklist visual com ícones grandes (acordar, guardar brinquedos, dormir).
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 10 — Missão Higiene (`higiene_pessoal.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Missão Higiene'.
Objetivo visual: Passos ilustrados e divertidos (escovar dentes, lavar mãos, banho).
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 11 — Comida de Super-Herói (`educacao_alimentar.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Comida de Super-Herói'.
Objetivo visual: Escolha lúdica de frutas e alimentos saudáveis com feedback sonoro.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 12 — Academia das Emoções (`academia_emocoes_tech.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Academia das Emoções'.
Objetivo visual: Carinhas gigantes (feliz, triste, bravo, calmo) para a criança expressar como está.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 13 — Brincando com Idiomas (`estudo_idiomas.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Brincando com Idiomas'.
Objetivo visual: Cartões visuais simples com pronúncia divertida de palavras básicas.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 14 — Recados dos Pais (`mensagens_pais.py`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Recados dos Pais'.
Objetivo visual: Cartão grande com foto/áudio carinhoso enviado pelos pais.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 15 — Quarto de Engenharia (`templates/quarto_engenharia.html`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Quarto de Engenharia'.
Objetivo visual: Atividades lúdicas de montar e criar adaptadas para toque.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

## Tela 16 — Painel dos Pais (Protegido) (`templates/painel_pais.html`)
```text
Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela 'Painel dos Pais (Protegido)'.
Objetivo visual: Acesso por PIN/segurar 3s para configurar tempo, loja, rotinas e relatórios.
Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.
```

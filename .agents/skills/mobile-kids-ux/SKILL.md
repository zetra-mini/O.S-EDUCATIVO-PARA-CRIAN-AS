---
name: mobile-kids-ux
description: Regras obrigatórias de UX infantil mobile (criança de 4 anos) para o JARVIS Kids OS Android e Web.
---

# Skill Permanente — UX Infantil Mobile (Criança de 4 Anos)

Sempre que criar, revisar ou alterar qualquer tela, jogo, modal, botão ou fluxo mobile no **JARVIS Kids OS**, aplique obrigatoriamente estas 5 regras:

1. **Zero dependência de leitura (Público: 4 anos):**
   - Toda ação principal deve ter ícone grande e claro, cores com alto contraste e feedback visual/sonoro/tátil imediato.
   - Textos devem ser curtos, positivos e acompanhados de fala em PT-BR (`window.AndroidOS?.falar(...)` ou `speak(...)`).

2. **Alvos de toque generosos:**
   - Área mínima de toque: **`64x64px`** (ideal **`72px` a `88px`** nos botões principais e opções de jogos).
   - Espaçamento mínimo entre botões clicáveis: **`12px`** para evitar toques acidentais de dedinhos pequenos.

3. **Zero overflow horizontal e altura real de viewport:**
   - Garantir `scrollWidth <= innerWidth` em retrato (`360x800`) e paisagem (`800x360`).
   - Usar **`100dvh`** (em vez de `100vh` fixo) para respeitar barras e entalhes da tela.

4. **Bloqueio de zoom acidental, seleção e pull-to-refresh:**
   - Aplicar `touch-action: manipulation` (ou `touch-action: none` em `<canvas>` interativos), `user-select: none` e `overscroll-behavior: none`.
   - WebView Android configurado com `setSupportZoom(false)` e `setBuiltInZoomControls(false)`.

5. **Performance e Lazy-Loading obrigatório:**
   - **Nunca** carregar câmera (`getUserMedia`) nem modelos pesados (`static/libs/human/` e `static/vendor/mediapipe/`) no boot inicial do app.
   - Carregar esses recursos sob demanda somente quando a criança abrir um jogo que realmente utilize visão computacional / mãos.

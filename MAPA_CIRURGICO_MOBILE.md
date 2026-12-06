# MAPA CIRÚRGICO MOBILE (Gerado sem IA)

## 1. Raio-X do `templates/hud_jarvis.html`
- **Tamanho:** 1035.9 KB (21495 linhas)
- **Larguras fixas >= 500px (quebram celular):** 44 ocorrências
  - L12: `@media (max-width: 680px) {`
  - L164: `max-width: 1320px;`
  - L606: `max-width: 980px;`
  - L770: `max-width: 580px;`
  - L922: `@media (max-width: 900px) {`
  - L1119: `max-width: 580px;`
  - L2053: `@media (max-width: 820px), (orientation: portrait) and (max-width: 950px), (pointer: coars`
  - L2217: `@media (max-width: 820px) and (orientation: portrait), (max-width: 680px) {`
  - L2830: `<div style="background:linear-gradient(145deg, #0c2044 0%, #061126 100%); border:3px solid`
  - L2886: `<p style="color: #ffffff; font-size: 1.45rem; max-width: 720px; line-height: 1.5; margin-b`
  - L6034: `<div style="display:flex; gap:6px; overflow-x:auto; max-width:640px; padding-bottom:4px; s`
  - L6037: `<div style="position:relative; width:100%; max-width:520px; height:260px; background:#040a`
  - L6422: `<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:18px; width:100%; max-`
  - L6894: `<div style="max-width:760px; margin:0 auto; padding:12px; display:flex; flex-direction:col`
  - L7117: `<div style="background:#09192f; border:2px solid #38bdf8; border-radius:18px; padding:12px`
- **Uso de `position: fixed/absolute`:** 63 linhas (amostra: [323, 333, 564, 695, 738, 810, 1016, 1060, 1361, 1416, 1430, 1602, 1807, 1955, 1967])
- **Carregamento de libs pesadas (Human/MediaPipe):** 45 ocorrências
  - L7246: `await carregarScriptVisionAsync('/static/libs/human/human.js');`
  - L7334: `// MOTOR DE LEITURA UNIVERSAL E ROBUSTO (OPENCV / MEDIAPIPE CANÔNICO)`
  - L7697: `<option value="mediapipe" selected>🌟 Google MediaPipe (Oficial & Padrão)</option>`
  - L8009: `// (Inspirado nas arquiteturas MediaPipe Hands / OpenCV com Histerese Temporal)`
  - L8014: `let fcMediaPipeHandsInstance = null;`
  - L8015: `let fcMediaPipeCameraInstance = null;`
  - L8046: `if (fcMediaPipeCameraInstance) {`
  - L8047: `try { fcMediaPipeCameraInstance.stop(); } catch (e) {}`
  - L8048: `fcMediaPipeCameraInstance = null;`
  - L8050: `if (fcMediaPipeHandsInstance) {`
- **Elementos `<canvas>` encontrados:** 11
  - L5660: `<canvas id="emo-mirror-overlay" style="position:absolute; top:0; left:0; width:100%; heigh`
  - L6038: `<canvas id="trace-canvas" width="520" height="260" style="width:100%; height:100%; cursor:`
  - L7706: `<canvas id="fc-canvas-overlay" width="320" height="240" style="position:absolute; inset:0;`
  - L11261: `<canvas id="paint-canvas" width="940" height="400" style="width:100%; max-width:940px; hei`
  - L13568: `<canvas id="iss-radar-canvas" width="600" height="220" style="width:100%; height:100%; obj`
  - L16569: `<canvas id="turbo-track-canvas" width="370" height="280" style="background:#0a0f1d; border`
  - L17170: `<canvas id="galactic-canvas" width="370" height="280" style="background:#050b18; border-ra`
  - L17690: `<canvas id="arkanoid-canvas" width="370" height="280" style="background:#060d1e; border-ra`
  - L18249: `<canvas id="jetpack-canvas" width="370" height="280" style="background:#080718; border-rad`
  - L18700: `<canvas id="neon-snake-canvas" width="370" height="280" style="background:#040e1b; border-`

## 2. Raio-X do Android (`deploy/android_app`)
### `MainActivity.java`
- `setUseWideViewPort(true)`: **OK**
- `setLoadWithOverviewMode(true)`: **OK**
- `setSupportZoom(false)`: **OK**
- `setMediaPlaybackRequiresUserGesture(false)`: **OK**
- `addJavascriptInterface`: **OK**
- `startLockTask`: **OK**
### `AndroidManifest.xml`
- `screenOrientation` definido: **OK**
- `<queries>` (Android 11+ p/ Netflix/YT Kids): **OK**

## 3. Regra de Ouro para o Antigravity
- Passe APENAS este arquivo + os números de linha acima para o agente editar um bloco por vez.
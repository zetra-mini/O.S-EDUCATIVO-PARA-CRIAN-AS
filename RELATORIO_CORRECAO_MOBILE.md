# Relatório de Reestruturação Mobile & UX Infantil (Criança de 4 Anos)

## 1. Orientação de Tela Escolhida
- **Orientação travada no AndroidManifest:** `portrait` (`android:screenOrientation="portrait"`).
- **Motivo:** Após a análise dos jogos e do HUD em `templates/hud_jarvis.html`, o fluxo principal (mascote interativo, barras superior/inferior, lista de jogos em coluna única, loja/armário paginados, livros ilustrados e câmera frontal de contagem com as mãos) opera com ergonomia natural em **modo retrato (`portrait`)** para uma criança de 4 anos segurando o smartphone com as duas mãos, evitando giros acidentais de tela durante as brincadeiras.

---

## 2. Arquivos Criados e Alterados

### Novos Arquivos
- `.agents/skills/mobile-kids-ux/SKILL.md` — Skill permanente com as 5 regras obrigatórias de UX infantil mobile (alvos >= 64px, zero overflow, `100dvh`, bloqueio de zoom/overscroll e lazy-loading).
- `deploy/android_app/app/src/main/java/br/com/jarviskids/os/AndroidBridge.java` — Ponte nativa exposta em `window.AndroidOS` (`falar`, `ouvir`, `vibrar`, acelerômetro/shake `onAndroidShake`, `getNivelBateria`, `limitarVolumeSeguro`, `ajustarBrilho`, permissões sob demanda).
- `static/js/android_bridge_fallback.js` — Fallback seguro de `window.AndroidOS` para execução em navegadores desktop/PC.
- `static/js/game_router_ribs.js` — Roteador modular de jogos no padrão `uber/RIBs` (`mount()`, `unmountCurrent()`, limpeza automática de timers, listeners e áudio).
- `static/css/mobile_kids_4anos.css` — Camada CSS mobile final (`100dvh`, `overflow-x: hidden`, `overscroll-behavior: none`, `min-width/min-height: 64px`, `.game-stage` responsivo).
- `static/js/mobile_canvas_adapter.js` — Adaptador `ResizeObserver` + mapeamento proporcional de toque (`mapCanvasTouch`), feedback tátil (`vibrar(30)`) e handler lúdico de shake.
- `scripts/audit_mobile_4anos.py` — Script de auditoria automatizada de rotas, CSS mobile, lazy-loading, sintaxe JS e viewports `360x800` / `800x360`.
- `_backup_mobile_master/` — Backup automático dos arquivos originais antes das modificações.

### Arquivos Atualizados
- `deploy/android_app/app/src/main/AndroidManifest.xml` — Orientação `portrait`, permissão `VIBRATE`, `usesCleartextTraffic="true"` e `lockTaskMode="if_whitelisted"`.
- `deploy/android_app/app/src/main/java/br/com/jarviskids/os/MainActivity.java` — WebView blindado (`setSupportZoom(false)`, `setBuiltInZoomControls(false)`, `OVER_SCROLL_NEVER`), exposição de `window.AndroidOS` + `JarvisAndroidBridge`, ciclo de vida do acelerômetro/TTS/STT e servidor Python embutido via Chaquopy.
- `templates/hud_jarvis.html` — Carregamento final de `mobile_kids_4anos.css`, `android_bridge_fallback.js` e `mobile_canvas_adapter.js`; lazy-loading de `/static/libs/human/human.js` dentro de `obterJarvisHuman()`; leitura nativa de bateria via `AndroidOS.getNivelBateria()`.
- `templates/quarto_engenharia.html` — Integração de `mobile_kids_4anos.css`, `android_bridge_fallback.js` e `mobile_canvas_adapter.js`.
- `jarvis_brain.py` — Prioridade determinística offline + fallback Gemini Flash com system prompt travado para criança de 4 anos (máximo 2 frases curtas, bloqueio rigoroso de temas adultos) e timeout de 4 segundos.
- `VERSION` & `deploy/android_app/app/build.gradle` — Atualizado para `4.0.6` (`versionCode 406`).
- `ARQUITETURA_MIGRACAO_V2.md` — Roadmap comparativo V2 (`flutter/flutter` vs `facebook/react-native` + `galio-org/galio` + `aws-amplify/amplify-cli`).

---

## 3. Como Compilar o Novo APK Único (Chaquopy)

### Via GitHub Actions (Automático)
Qualquer push na branch `main` dispara `.github/workflows/build_packages.yml`, que executa `deploy/android_app/build_apk.sh` com Gradle 8.9 + Chaquopy 17.2.0 e publica o APK assinado na Release (`jarvis-kids-os-4.0.5-android.apk`).

### Localmente (Linux / WSL / macOS com Android SDK + Gradle 8.9 + Python 3.12)
```bash
cd deploy/android_app
chmod +x build_apk.sh
./build_apk.sh
```
O APK final será gerado na raiz do projeto como `jarvis-kids-os-4.0.5-android.apk`.

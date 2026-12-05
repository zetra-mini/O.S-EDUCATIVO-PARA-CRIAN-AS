# Arquitetura de Migração V2 — JARVIS Kids OS Mobile

Este documento avalia a evolução futura do shell mobile do **JARVIS Kids OS** com base nos repositórios de referência analisados (`flutter/flutter`, `facebook/react-native`, `galio-org/galio`, `uber/RIBs`, `yogeshpaliyal/awesome-mobile-system-design`, `public-apis/public-apis` e `aws-amplify/amplify-cli`), sem quebrar o APK atual (Java + WebView + Chaquopy Python 3.12).

---

## 1. Comparativo Técnico para V2: Flutter vs. React Native + Galio

| Critério | **Flutter (`flutter/flutter`)** | **React Native + Galio (`facebook/react-native` + `galio-org/galio`)** |
| :--- | :--- | :--- |
| **Desempenho em hardware modesto (Redmi Note 8 Pro)** | Renderização direta via Impeller/Skia a 60fps constantes, ótimo para animações de mascote e jogos 2D. | Ponte JS / JSI rápida, porém exige mais cuidado em listas e animações pesadas. |
| **Reaproveitamento do código atual (`hud_jarvis.html`)** | Baixo: exige reescrever telas e mini-jogos em Dart. | Médio/Alto: lógica JS dos jogos e roteamento RIBs pode ser portada diretamente para JS/TS. |
| **Design System Infantil** | Material/Cupertino customizado em Widgets próprios. | `galio-org/galio` acelera cards, botões e tema infantil com tokens consistentes. |
| **Integração com Python embutido (`run_server.py`)** | Possível via FFI/Chaquopy em camada Android nativa ou `dart:ffi`. | Possível via Native Modules Android mantendo o serviço Python local. |
| **Recomendação para V2** | **Recomendado se o objetivo for substituir o WebView por jogos 100% nativos (Flame/Flutter).** | **Recomendado se o objetivo for portar rápido o frontend JS mantendo equipe Web.** |

---

## 2. Padrões Aplicados na V1 Atual (Sem Quebrar o Build)
- **`yogeshpaliyal/awesome-mobile-system-design`:** Offline-first no SQLite WAL + `config.json` offline por padrão no Android, lazy-loading de `static/libs/human/` e `static/vendor/mediapipe/`, monitoramento nativo de bateria (`AndroidOS.getNivelBateria()`).
- **`uber/RIBs`:** Isolamento de ciclo de vida dos jogos via `static/js/game_router_ribs.js` (`mount()`, `unmountCurrent()`, limpeza automática de timers, event listeners e fala/áudio).
- **`galio-org/galio`:** Tokens de cores, bordas arredondadas (`18px`), botões `>= 64px` e espaçamento `>= 12px` em `static/css/mobile_kids_4anos.css`.
- **`public-apis/public-apis`:** Mapeamento de APIs gratuitas sem chave obrigatória para `clima_estacoes.py` (Open-Meteo) e curiosidades educativas com fallback 100% offline.

---

## 3. Arquitetura Futura de Sincronização Parental (`aws-amplify/amplify-cli`)
Para sincronizar o `painel_pais.html` entre o celular da criança e o celular dos pais fora da rede Wi-Fi local (sem adicionar SDKs pesados no APK infantil agora):
1. **Camada Nuvem (Amplify Auth + AppSync/DataStore ou API REST):** apenas o `painel_pais.html` (ou app separado dos pais) autentica via Cognito e publica regras de horário, mensagens de áudio criptografadas em AES-256-GCM e missões.
2. **Camada Celular Infantil:** o backend local Python faz sync leve em background apenas quando conectado ao Wi-Fi, mantendo 100% das funções operacionais mesmo offline.

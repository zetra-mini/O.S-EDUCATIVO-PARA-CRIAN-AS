# Arquitetura do Lumi (Lumi Kids + Lumi Pais)

Este documento é o **mapa do sistema** e as **regras para mexer nele sem quebrar outra parte**.
Vale para pessoas e para IAs (Claude, Antigravity etc.). Leia antes de mudar qualquer coisa.

---

## 1. Como as peças se encaixam

```
┌──────────────────────── Celular da criança (app Lumi Kids) ────────────────────────┐
│  Java (deploy/android_app)                                                          │
│   MainActivity ── WebView ──► http://127.0.0.1:8000/  (tela da criança)             │
│   AndroidBridge (window.AndroidOS)  ◄── voz, brilho, idioma, bateria, apps         │
│   AppLockMonitorService + LumiKioskAccessibilityService  (kiosk, PIN, apps)        │
│   CinemaService (cronômetro de desenho/app)   OverlayAlertaHelper (avisos)          │
│   EmbeddedPythonServer ──► Chaquopy ──► run_server.py                              │
│                                                                                     │
│  Python (raiz do repositório)                                                       │
│   run_server.py (rotas /api/...)  ── jarvis_brain.py (IA, comandos de voz)         │
│   gestao_tempo_midia.py (regras de desenho)  banco_dados.py (SQLite)               │
│   idiomas.py  nome_crianca.py  clima_estacoes.py  config_nuvem.py (túnel)  ...     │
│                                                                                     │
│  Tela (templates/ + static/)                                                        │
│   templates/hud_jarvis.html ── static/mobile/*.js  (criança)                        │
│   templates/painel_pais.html (Painel dos Pais, também dentro do Lumi Pais)         │
└─────────────────────────────────────────────────────────────────────────────────────┘
┌──────── Celular dos pais (app Lumi Pais, deploy/android_pais_app) ────────┐
│  Acha o Lumi Kids no Wi-Fi (LanDiscoveryClient) e abre o Painel dele.     │
│  window.JarvisPaisBridge: idioma, notificações, voz.                       │
└────────────────────────────────────────────────────────────────────────────┘
```

O **mesmo servidor Python** atende a criança e os pais. Existe **uma cópia só** do Painel
(`templates/painel_pais.html`); o APK gera a cópia dele no build.

---

## 2. Fontes únicas (mude SÓ aqui)

A maior causa de "arrumei aqui e quebrou ali" era a mesma regra escrita em vários lugares.
Hoje cada assunto tem **um** dono:

| Assunto | Fonte única | Nunca faça |
|---|---|---|
| Qual tela fica por cima (z-index) | `static/mobile/camadas.css` | `z-index` grande direto no HTML/JS |
| Nome da criança | JS: `nomeDaCrianca()` · Python: `brain.name` (+ filtro `nome_crianca.py`) | escrever "Estrela" na fala |
| Idioma (os dois apps, voz, IA) | `idiomas.py` + `static/i18n/lumi_idioma.js` + `static/i18n/*.json` | traduzir texto "na mão" em um lugar só |
| Textos traduzidos fixos | `scripts/gerar_dicionarios_i18n.py` + `scripts/dicionario_extra.txt` | editar `en.json`/`es.json` à mão |
| Regras de tempo de desenho / livros | `gestao_tempo_midia.py` (`check_permission`) | repetir a regra no JS |
| Dinossauros | `static/mobile/dinos_dados.js` | criar outra lista de dinos |
| Jogos da criança | `KidGames.registrar(id, fn)` + item no menu `kid_app_shell.js` | abrir jogo por outro caminho |
| Configurações dos pais | whitelist em `run_server.py` (`/api/config`) + validação logo abaixo | aceitar campo sem validar |
| Versão | `python3 construir.py versao X.Y.Z` | trocar `?v=` à mão |
| Textos nativos Android | `Idioma.t(ctx, pt, en, es)` (`Idioma.java` nos dois apps) | texto fixo só em português |
| Família de longe (parentes, recados, chamadas) | `familia_recados.py` (`PARENTESCOS`, `FamiliaDeLonge`); recados na tabela `mensagens_familia` | outra lista de parentescos ou outra tabela de recados; a criança nunca liga (só os parentes) |
| Lumi ligado sem abrir a tela | `LumiServidorService.java` (chamado pelo `BootReceiver` e pela `MainActivity`) | subir o servidor por outro caminho |

---

## 3. Regras para mudar sem quebrar

1. **Procure antes de criar.** Já existe função/lista para isso? (`grep -rn` pelo assunto.) Use a existente.
2. **Uma regra, um lugar.** Se precisar da regra no JS, peça ao servidor (ex.: `media_permission`), não copie.
3. **Tela nova que cobre outra?** Acrescente uma linha em `camadas.css` na ordem certa.
4. **Texto novo para a criança/pais?** Escreva em português; se for fixo e visível, acrescente em `scripts/dicionario_extra.txt` e rode o gerador.
5. **Android antigo:** sem `gap` em flex sem o polyfill, sem `inset:`, **emoji até a versão 11** (os mais novos viram quadradinho).
6. **Menu da criança:** cada categoria tem páginas de 6 itens **cheias** (6, 12, 18…). A tela inicial tem exatamente 6 categorias.
7. **Nada falso.** Se algo não funciona (ex.: túnel no celular), diga a verdade na tela; nunca simule sucesso.
8. **`except` que segue em frente** chama `falha_ignorada()` (fica registrado em "Problemas e registros").
9. **Teste junto.** Toda mudança vem com teste em `tests/` (regra) e, se mexer em tela, confira `tests_e2e/`.

---

## 4. Testes (o que o CI roda antes de publicar)

| Onde | O que pega | Como rodar |
|---|---|---|
| `tests/` (≈230 testes) | regras, rotas, contratos entre arquivos, Java (texto) | `PYTHONPATH=<microdot>/src python3 -m pytest -q tests` (o `construir.py` já roda) |
| `tests_e2e/test_fumaca.py` | navegador de verdade: primeiro uso, **todos** os jogos abrem sem erro, aviso dos pais por cima de qualquer módulo, Painel (todas as abas + idioma), Música, seta do "desenho acabou" | `pip install playwright && python -m playwright install chromium && python -m pytest -q tests_e2e` |

Falhou qualquer um → o CI **não publica** a versão.

---

## 5. Idiomas (resumo)

1. `config["idioma"]` = `pt` / `en` / `es` — escolhido na tela de boas-vindas ou no Painel.
2. Texto fixo → dicionário (`static/i18n/<idioma>.json`), instantâneo e offline.
3. Resto → `/api/traduzir`: IA configurada no Painel traduz **uma vez** e guarda na tabela `traducoes`.
4. Números viram `{n0}`, o nome vira `{nome}` (uma tradução serve para todos os valores).
5. Em português nada disso roda (custo zero).
6. Voz: edge-tts escolhe a voz do idioma (`idiomas.voz_edge_para`); Android usa `Idioma.locale()`.
7. IA da criança: regra 1 do prompt usa `instrucao_idioma_ia()`.

---

## 6. Primeiro uso

`config["boas_vindas_ok"] = False` em instalação nova → `static/mobile/boas_vindas.js` pergunta
idioma → personagem → cor → nome → idade e salva em `/api/boas-vindas`. Depois, só os pais mudam (Painel).

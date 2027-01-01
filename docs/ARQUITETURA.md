# Arquitetura do Nobi (Nobi Kids + Nobi Pais)

Este documento é o **mapa do sistema** e as **regras para mexer nele sem quebrar outra parte**.
Vale para pessoas e para IAs (Claude, Antigravity etc.). Leia antes de mudar qualquer coisa.

---

## 1. Como as peças se encaixam

```
┌──────────────────────── Celular da criança (app Nobi Kids) ────────────────────────┐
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
│   templates/painel_pais.html (Painel dos Pais, também dentro do Nobi Pais)         │
└─────────────────────────────────────────────────────────────────────────────────────┘
┌──────── Celular dos pais (app Nobi Pais, deploy/android_pais_app) ────────┐
│  Acha o Nobi Kids no Wi-Fi (LanDiscoveryClient) e abre o Painel dele.     │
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
| Missões (aprovar e refazer) | `banco_dados.py` (`cumprir_missao_rotina`, `reabrir_missao_rotina`): sem `data_dia` vale para **hoje**; o aviso de outro dia vai com o dia dele | adivinhar o dia pelo aviso mais antigo |
| Tempo de desenho visto de verdade (resumo) | `uso_tempo_midia.segundos_vistos`; vazio = dia antigo, vale `segundos_assistidos` | somar `segundos_assistidos` (o "Acabar o desenho" enche esse número) |
| Dinossauros | `static/mobile/dinos_dados.js` | criar outra lista de dinos |
| Jogos da criança | `KidGames.registrar(id, fn)` + item no menu `kid_app_shell.js` | abrir jogo por outro caminho |
| Pedidos por voz (ajuda da criança e "Instruções de uso" no Painel) | `static/mobile/voz_comandos.js` (`NOBI_COMANDOS`, `NobiVoz`) | anunciar pedido que não passa em `tests_e2e/test_voz_comandos.py` ou escrever a lista de frases de novo |
| Lista dos jogos e a idade indicada | `static/mobile/jogos_dados.js` (`serve`, `NOBI_FAIXAS`), como em `docs/JOGOS_POR_IDADE.md` | outra lista de jogos |
| Quais jogos aparecem para a criança | `nobiPorQueNao()` em `jogos_dados.js`: a idade escolhe (quem é menor continua vendo o que já via) e os pais mandam por cima (`jogos_ocultos`, `jogos_extras`) | esconder ou mostrar jogo por outro caminho |
| Nível pela idade dentro do jogo | `KidIdade.faixa()` e `KidIdade.maior()` em `kid_jogos_base.js`; regras sem tela em `kid_motores.js` | perguntar a idade de outro jeito |
| Configurações dos pais | whitelist em `run_server.py` (`/api/config`) + validação logo abaixo | aceitar campo sem validar |
| Configurações na memória e no disco | `jarvis_brain.py`: `recarregar_se_mudou()` nas rotas que só leem (relê quando **outro** programa gravou) e `save_config()` (devolve `False` quando não deu para guardar) | `load_config()` numa rota que a tela pergunta a cada poucos segundos: desfaz a escolha dos pais que ainda está sendo guardada |
| Chaves de ligar e desligar do Painel | `ligarNosDesenhos()` → `salvarSoIsto()`: valem **na hora**, na ordem dos toques. "Salvar" é só para horários e números | chave que só vale depois de tocar em Salvar |
| Versão | `python3 construir.py versao X.Y.Z` | trocar `?v=` à mão |
| Textos nativos Android | `Idioma.t(ctx, pt, en, es)` (`Idioma.java` nos dois apps) | texto fixo só em português |
| Família de longe (parentes, recados, chamadas) | `familia_recados.py` (`PARENTESCOS`, `FamiliaDeLonge`); recados na tabela `mensagens_familia`. Liga/desliga: `recados_ligados()` / `chamadas_ligadas()` (tudo **desligado de fábrica**, só os pais ligam no Painel). Relé das chamadas: `FamiliaDeLonge.ice_servers()` | outra lista de parentescos ou outra tabela de recados; a criança nunca liga (só os parentes); ligar algo da família sem passar pelos dois botões do Painel |
| Câmera e microfone das chamadas | `static/mobile/permissoes_chamada.js` (`LumiPermissoes`: só **lê** o que está liberado; quem libera são os pais, no Painel aberto no aparelho da criança) | `getUserMedia` na tela da criança sem antes conferir `LumiPermissoes` (a criança nunca vê pergunta de câmera/microfone) |
| Canto esquerdo do topo (celular) | moedas **ou** 💌: classe `kf-recados-no-topo` no `<html>`, posta por `kid_familia.js`; regra em `kid_familia.css` | mostrar os dois juntos ou esconder as moedas por outro caminho |
| Olhar da Nobi (olhos do bichinho) | `atualizarOlharPou()` em `static/mobile/hud_principal.js`: vira para o toque e **fica** até o próximo toque | mexer nos olhos com mouse/arrasto ou por outro caminho |
| Loja de Nobi: roupas, armaduras e quartos | O que se vende: `inventario_acessorios` (`banco_dados.py`). Uma peça **por lugar do corpo** (`jarvis_pet_status.py`: `vestindo()`, `_vestir`). Na tela: `atualizarAcessorioVisual(lista)` em `hud_principal.js`; desenhos em `hud_jarvis.html` (`#robot-acc-<id>` ou `data-roupa`), cores das armaduras em `kid_temas.css`, quartos em `static/mobile/quartos/<id>.svg`. Lojas: aba **Quartos** no celular (`kid_games_mais.js`) e no PC | vender item sem desenho (não passa em `tests/test_loja_bichinho.py`); desenhar um item só na Loja e não na tela inicial |
| Dormir e acordar | O servidor (`bixinho_status.modo_dormir`). A tela só mostra (`mostrarSono` em `hud_principal.js`) e o botão do Cuidar acompanha (`nobi:sono`). O pedido diz como ficar: `/api/pet/abajur` com `{"dormir": true}` | guardar "está dormindo" só na tela, ou mandar "troque": os dois lados ficam ao contrário |
| Atividades antigas de tela grande | `static/mobile/hud_telas_grandes.js`, carregado pelo `hud_principal.js`: em tela grande logo depois dele, no celular só quando uma for pedida (o celular usa as telas `kid_*.js`). Função de lá chamada por outro arquivo entra na lista `NOBI_TELAS_GRANDES` (`tests/test_telas_grandes.py` confere) | pôr um `<script>` dele na página (o celular voltaria a carregar tudo na abertura) |
| Brilho da tela | Android: `BrilhoTela.java` (celular inteiro, 5–100%, Netflix segue o celular). Voz: `_comando_brilho` em `jarvis_brain.py`. Painel: `/api/admin/hardware/brilho` (`config_hardware.py`) | mexer em `screenBrightness` em outra classe; pedir a permissão à criança (só os pais, no Painel) |
| Painel dos Pais no celular (cara de aplicativo) | `templates/painel_pais.html` (conteúdo, sempre um só) + `static/mobile/painel_app.css` (visual, só com `html.pp-app`) + `static/mobile/painel_app.js` (`PLANO`: telas de cada aba, voltar, barra de baixo) | outra cópia do Painel para celular; regra de visual do celular fora de `painel_app.css` |
| PIN do Painel dos Pais | `templates/painel_pais.html` (`prepararGateRedeAes256`, `retravarPainel`, `conferirLiberacaoAoAbrir`): pedido **toda vez** que o Painel abre ou volta, em **qualquer** aparelho (celular da criança, celular dos pais em casa, de fora) | atalho de "aparelho conhecido" ou "já entrou hoje": o cookie de 30 dias só prova ao servidor quem digitou o PIN, não abre a tela |
| Perguntas e confirmações no Painel | `perguntarPais()` e `menuPais()` | `prompt()`, `confirm()`, `alert()` |
| Movimentos e combinado de UX | `static/mobile/efeitos.js` (`NobiEfeitos`) + `docs/UX.md` | animação nova direto na tela, sem respeitar "menos movimento" |
| Links que saem do Nobi (WhatsApp, sites) | `abrirLink()` no Painel → `abrirForaDoLumi()` em `MainActivity.java`; no Nobi Pais, `shouldOverrideUrlLoading` | `window.open` direto (troca a tela do Nobi pelo site) |
| Entrada de fora de casa | `run_server.py`: `_veio_de_fora_de_casa`, `_de_fora_de_casa_so_com_pin` e `_fechado_para_fora` (PIN de fábrica não entra; erros avisam os pais) | rota nova respondendo a quem vem de fora sem passar por essas regras |
| Tela da criança: **só no aparelho dela** | Cada aparelho da criança tem o seu Nobi instalado; o de um nunca abre em outro, nem com o PIN. `run_server.py`: `_painel_em_outro_aparelho` manda qualquer outro aparelho (Wi-Fi de casa ou internet) para o Painel, e `_na_rede_de_casa_so_os_pais` fecha os dados dela sem o PIN (o que abre antes do PIN está em `LIVRE_EM_CASA_SEM_PIN`). No app Android, `rodaNesteCelular` | tela, cookie ou opção para abrir o Nobi da criança em outro aparelho; pedir PIN no aparelho dela |
| Celular dos pais (códigos QR do primeiro uso e do Painel) | `apps_dos_pais.py` + `/api/pais/convite`: o Android baixa o Nobi Pais da última versão publicada, o iPhone abre o Painel. Quando houver loja, basta preencher `LOJA_ANDROID` e `LOJA_IPHONE`: código e instruções mudam sozinhos | endereço de download escrito numa tela; dois códigos ao mesmo tempo (a câmera lê o errado) |
| Cor do sistema (azul, rosa, roxo, verde): **uma só** para criança, PC, Painel e telas nativas | Valores: `static/mobile/kid_temas.css`. Aplica: `static/mobile/cor_do_sistema.js`. O servidor já entrega a tela pintada (`_tela_na_cor`, `_na_cor_do_sistema` em `run_server.py`). Cópias conferidas por `tests/test_cor_do_sistema.py`: `CorDoSistema.java` (os dois apps Android), `JarvisPaisApp.swift` (iPhone), `abertura.html` e `styles.xml` | azul escrito direto no fundo de uma tela: use `var(--t-nome, #azul)` |
| Cores da tela que abre sem o CSS do app (`abertura.html`) | paleta de `docs/UX.md` (conferida por `tests/test_paleta_das_telas.py`) | cor nova só para uma tela |
| Recados gravados e falas com o nome da criança | `STATIC_PRIVADOS` + `_static_livre` em `run_server.py`: confere o **arquivo** que o endereço abre | comparar o texto do endereço (`%75ploads` e `./` passavam) |
| Nobi ligado sem abrir a tela | `LumiServidorService.java` (chamado pelo `BootReceiver` e pela `MainActivity`) | subir o servidor por outro caminho |
| Primeiro uso no celular da criança | `AssistentePermissoesActivity.java` (uma permissão por tela) **antes** dos códigos QR; o app da tela avisa que acabou (`primeiroUsoConcluido`) | empilhar uma configuração em cima da outra; mostrar o código QR antes das permissões |
| Tela travada por missão obrigatória | `AppLockMonitorService.java` + `AndroidBridge.java`: com a tela travada não há aviso no topo | notificação repetindo o que a tela já mostra |
| Nobi Pais conectado | Painel em tela cheia (`telaCheia()` no Android, mensagem `tela_cheia` no iPhone); trocar de aparelho fica no PIN e no "Mais" | barra fixa com endereço por cima do Painel |
| Instalar o Painel e receber avisos | `prepararGuiaInstalacao()` e `atualizarStatusNotifWebUi()` em `painel_pais.html`: cada caso diz a verdade (sem https o Chrome não instala e o iPhone não avisa); o botão "Receber avisos" só aparece quando abre o pedido | botão que não faz nada; prometer aviso com o app fechado onde não chega |
| Ajustes do app de iPhone (versão, permissões, tela cheia) | `deploy/ios_*/Info.plist`; o `project.yml` só aponta para ele. No GitHub, `scripts/conferir_app_ios.py` compara o app compilado antes de fechar o `.ipa` | `info:` no `project.yml` (o XcodeGen reescreve o arquivo e o app sai como versão 1.0) |
| Baixar a atualização no celular da criança | Botão "Baixar" do Painel → `abrirForaDoLumi()` e `baixarAtualizacao()` em `MainActivity.java`, com e sem Modo Empresarial: PIN, trava solta até voltarem para o Nobi, e o app volta na tela da criança. Endereço do arquivo: `versao_nova.py` | soltar a trava sem PIN ou para outro link |
| Conta do PIN no endereço da casa (http) | `static/js/jarvis_aes256_gcm.js`: sem WebCrypto usa a conta própria, sem criar memória a cada volta (`tests/test_criptografia_rede_aes256.py` cobra o tempo) | SHA-256 que aloca a cada volta (levava 3 s no celular) |
| Trocas de tela | `efeitos.js` (`crescerDe`: tela inteira em 140 ms) e `.kid-page` em `kid_app_shell.css` (um movimento só: `kid-cresce`) | animação de tela acima de 0,15 s, ou começando pequena e apagada |
| Barra de baixo do Painel | `painel_app.js` (`barraDeBaixo`) + `painel_app.css` (`pp-barra-menor`): encolhe ao descer, cresce ao subir; só `transform`/`opacity` | mudar a altura da página ao rolar (o topo já tremeu por isso) |
| Arquivos guardados no celular (`sw.js`, `pais-sw.js`) | primeiro o arquivo com o mesmo `?v=`; ignorar o número só sem rede; arquivo novo em `templates` leva `?v=` | `ignoreSearch` na primeira busca (a versão antiga rodava depois de atualizar) |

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
| `tests/test_outro_aparelho_em_casa.py` e `tests_e2e/test_outro_aparelho.py` | outro aparelho no Wi-Fi: sem o PIN nenhuma rota responde, com o PIN abre só o Painel, nunca a tela da criança; no aparelho dela nada muda | igual aos outros |
| `tests/test_escolha_dos_pais_fica.py` e `tests_e2e/test_escolha_dos_apps.py` | o que os pais ligam no Painel não se perde e aparece na tela da criança já aberta; figura da Netflix proporcional | igual aos outros |
| `tests/test_celular_dos_pais.py` e `tests_e2e/test_celular_dos_pais.py` | os códigos QR abrem o endereço certo, cabem em qualquer tela e, sem Wi-Fi, a tela explica | igual aos outros |
| `tests/test_telas_grandes.py` e `tests_e2e/test_abertura_leve.py` | no celular o arquivo das telas grandes não roda na abertura; o que é chamado dele está na lista; em tela grande as telas antigas continuam abrindo | igual aos outros |
| `tests/test_tempo_por_voz.py` e `test_tempo_por_voz_abre_a_tela_simples` (`tests_e2e/test_voz_comandos.py`) | "como está o tempo?" no celular abre a tela simples (não o painel grande); sem leitura de verdade o Nobi diz que não conseguiu ver, nunca os 20 graus da reserva | igual aos outros |
| `tests/test_xml_dos_apps.py` | os XML e plist dos apps abrem sem erro (um `--` em comentário derrubou a montagem do APK) | igual aos outros |
| `tests_e2e/test_painel_toque.py` e `test_dicas_ux.py` | toque, gestos, busca e lista de apps do Painel; o combinado de `docs/UX.md` na tela da criança | igual ao de baixo |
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
idioma → personagem → cor → nome → idade → PIN dos adultos (só no próprio aparelho e enquanto vale o de fábrica) e
salva em `/api/boas-vindas`. Já com tudo salvo, a última tela mostra aos adultos o código QR do celular deles
(Android ou iPhone, um por vez); fechar o app ali não repete o cadastro. Depois, só os pais mudam (Painel).

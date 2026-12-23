# 🤖 Lumi Kids OS & Lumi Pais (JARVIS Kids OS) — v6.15.0

> 🌍 **100% GRATUITO & CÓDIGO ABERTO (LICENÇA MIT)**  
> Todos os recursos do **Lumi Kids** (ambiente educativo da criança) e do **Lumi Pais** (controle parental remoto para Android, iPhone/iOS PWA e PC) são **100% gratuitos, sem assinaturas, sem anúncios e com código-fonte totalmente aberto** para famílias, escolas, creches e desenvolvedores!

[![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-10b981.svg)](LICENSE)
[![Versão](https://img.shields.io/badge/Vers%C3%A3o-6.15.0-38bdf8.svg)](VERSION)
[![Plataformas](https://img.shields.io/badge/Plataformas-Android%20%7C%20iOS%20PWA%20%7C%20Linux%20%7C%20Windows%20%7C%20macOS-0284c7.svg)](#downloads-e-instalação-rápida)

---

## ✨ O que é o Lumi Kids OS?

Criado por um pai e validado todos os dias na rotina real em casa, o **Lumi Kids OS** transforma celulares Android, tablets, netbooks modestos e PCs em um **ambiente educativo seguro, acolhedor e livre de anúncios** para crianças de 3 a 10 anos:

- 📖 **Leitura de Verdade Antes do Desenho (Trava Anti-Pulo):** Quando o tempo de vídeo termina, a criança só destrava uma nova sessão de **YouTube Kids** ou **Netflix** após ouvir e concluir uma historinha ilustrada — o botão de virar a página só libera quando a narração acaba, impedindo pular páginas ou contar releitura repetida no mesmo dia.
- 🎯 **Missões da Rotina com Aprovação dos Pais:** Tarefas reais de casa (*escovar os dentes, guardar os brinquedos, comer frutas, ler um livro*) rendem estrelas/moedas para a Loja da Família e podem exibir **alerta persistente sobre qualquer app aberto** até o pai ou a mãe aprovar.
- 🤖 **IA 100% Local e Segura por Padrão (`llama.cpp` / Offline):** Conversa por voz em português do Brasil rodando direto no aparelho (`Qwen 2.5` / `Llama 3.2` GGUF ou motor determinístico lúdico offline), sem custo de API, otimizada para economizar bateria e sem enviar o nome real da criança para servidores externos (LGPD). Chaves em nuvem (Gemini, OpenAI, Groq) são 100% opcionais dos pais e exigem consentimento explícito.
- 🛡️ **Modo Quiosque / Empresarial + Bloqueador de Anúncios:** Protege Configurações, lojas de apps e botões de saída com PIN parental, fecha automaticamente apps externos quando o tempo zera para economizar RAM/bateria e bloqueia propagandas invasivas via filtro WebView, lista open-source **HaGeZi** e **DNS Privado Família** (`AdGuard Family` / `Mullvad Family`).
- 🎮 **Mais de 40 Jogos e Atividades Educativas Sem Anúncios:** Alfabetização fônica, números, contagem com visão computacional das mãozinhas, inglês/espanhol, xadrez infantil, dinossauros, sistema solar, laboratório musical, pintura neon e programação em blocos (Blockly).

---

## 📲 Downloads e Instalação Rápida

- 🌐 **Site Oficial:** https://lumi-jwrr.onrender.com/
- 🍎 **Painel Lumi Pais Web / PWA para iPhone (iOS), iPad e PC:** https://lumi-jwrr.onrender.com/pais
- 📦 **Download Direto Android — Lumi Kids (Aparelho da Criança):**  
  https://github.com/zetra-mini/lumi-privacidade/releases/latest/download/lumi-kids.apk
- 👨‍👩‍👧 **Download Direto Android — Lumi Pais (Controle Remoto dos Pais):**  
  https://github.com/zetra-mini/lumi-privacidade/releases/latest/download/lumi-pais.apk
- 💻 **Todos os Pacotes Multiplataforma (`.apk`, `.deb`, `.tar.gz`, `.zip`, `.app.zip`):**  
  [GitHub Releases Oficiais](https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/releases/latest)

### 🍎 Como instalar o Lumi Pais no iPhone / iPad (iOS PWA)
1. Abra **https://lumi-jwrr.onrender.com/pais** no **Safari** do seu iPhone (ou acesse `http://<IP-DO-CELULAR-DA-CRIANCA>:8000/pais` na mesma rede Wi-Fi).
2. Toque no botão **Compartilhar (`⬆️`)** na barra inferior do Safari.
3. Escolha **Adicionar à Tela de Início (`➕`)** e toque em **Adicionar**.
4. O aplicativo **Lumi Pais** ficará instalado na tela inicial do iPhone em modo tela cheia (`standalone`), permitindo salvar o IP Wi-Fi ou o link remoto HTTPS do aparelho da criança!

### 🔄 Atualização Android "Por Cima" (Sem Perder Dados)
A partir da **v6.15.0**, todos os APKs oficiais publicados nas Releases são assinados com **chave criptográfica permanente unificada** e os instaladores de pacotes do Android/MIUI/Samsung estão liberados mediante PIN no Modo Quiosque — permitindo instalar novas versões diretamente **por cima da versão anterior** sem desinstalar nem perder moedas, missões ou permissões.

---

## 🛠️ Como Executar e Desenvolver Localmente

### Pré-requisitos
- **Python 3.10+** (recomendado Python 3.12)
- **Node.js 18+** *(opcional, usado pelo verificador de sintaxe JavaScript)*
- **Java 17 + Android SDK + Gradle 8.9** *(apenas se desejar compilar os APKs localmente)*

### 1. Clonar e Instalar Dependências
```bash
git clone https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS.git
cd O.S-EDUCATIVO-PARA-CRIAN-AS
pip install -r requirements.txt
```

### 2. Iniciar o Servidor Localmente
```bash
python run_server.py 8000
```
- **Interface Infantil (Desktop / Netbook):** `http://localhost:8000`
- **Interface Infantil Mobile (4+ anos):** `http://localhost:8000/?app=1`
- **Painel dos Pais (Web / PWA):** `http://localhost:8000/pais` *(PIN inicial padrão: `1234`)*
- **Quarto de Engenharia (Blockly):** `http://localhost:8000/engenharia`

### 3. Verificar Testes, Sintaxe e Versões
```bash
python construir.py verificar
```
Executa a sincronização de assets do APK, validação de sintaxe de todos os módulos Python e JavaScript e toda a suíte automatizada `pytest` (`tests/`).

### 4. Executar no Windows, Linux ou macOS
- **Windows:** clique duas vezes em `iniciar_web_windows.bat` (modo quiosque) ou `testar_no_windows.bat`.
- **Linux / Netbooks Educativos (`.deb` ou `./pkg`):**
  ```bash
  chmod +x pkg pkg.sh
  ./pkg install
  ./pkg start
  ```
- **macOS:** baixe `jarvis-kids-os-6.15.0-macos.app.zip` nas Releases e abra `JARVIS-Kids-OS.app`.

---

## 🗂️ Estrutura Principal do Repositório

| Caminho | Descrição |
| :--- | :--- |
| `run_server.py` | Servidor HTTP/WebSocket assíncrono ultraleve (Microdot), APIs infantis, controle parental, missões e cinema. |
| `jarvis_brain.py` / `ai_edge_engine.py` | Cérebro de IA híbrido com prioridade 100% local (`llama.cpp` / Ollama / offline seguro) e proteção LGPD infantil. |
| `planos_assinatura.py` | Modo 100% Gratuito & Código Aberto habilitado por padrão + utilitário de resumo diário/semanal para WhatsApp. |
| `templates/` & `static/` | Interface infantil mobile (`static/mobile/`), HUD Desktop (`hud_jarvis.html`) e Painel dos Pais PWA (`painel_pais.html`). |
| `deploy/android_app/` | Projeto Android nativo **Lumi Kids** (`br.com.lumikids.kids`) com Python 3.12 embutido via Chaquopy, Kiosk e AdBlock. |
| `deploy/android_pais_app/` | Aplicativo Android **Lumi Pais** (`br.com.lumikids.pais`) com descoberta automática na rede Wi-Fi e alertas em segundo plano. |
| `deploy/ios_pais_app/` | Projeto complementar SwiftUI/Xcode para iOS. |
| `deploy/site_oficial/` & `deploy/checkout_render/` | Landing page oficial mobile-first + servidor Web do **Lumi Pais PWA (`/pais`)** hospedado na Render. |
| `tests/` & `tests_e2e/` | Suíte completa de testes unitários, segurança, privacidade e testes E2E Playwright. |

---

## 🔒 Privacidade, Segurança e Código Aberto

- **Política de Privacidade Transparente:** incluída offline dentro dos aplicativos (`/privacidade` e `/privacidade/pais`) e publicada em `docs/privacidade-lumi-kids.md` e `docs/privacidade-lumi-pais.md`.
- **Exclusão Total em 1 Comando:** os pais podem apagar 100% do histórico, banco SQLite, recados e configurações a qualquer momento direto no Painel dos Pais.
- **Como Contribuir:** leia [CONTRIBUTING.md](CONTRIBUTING.md) e [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Pull Requests com novas histórias infantis, jogos educativos, traduções e melhorias de desempenho são muito bem-vindos!

---

## 📄 Licença

Distribuído sob a **Licença MIT** — veja o arquivo [LICENSE](LICENSE) para detalhes completos.  
Criado com dedicação paterna para transformar a tecnologia em aliada real da leitura, da autonomia e da paz dentro de casa.

# 📱 JARVIS Kids OS — Modo Empresarial (Kiosk) no Redmi Note 8 Pro

Este guia explica como transformar o seu **Xiaomi Redmi Note 8 Pro (MIUI / Android)** em uma estação infantil dedicada com **Android Enterprise (Device Owner / Lock Task Mode)**, bloqueando saída para outros aplicativos, notificações, barra de status e botões do sistema.

---

## 1. Como funciona a arquitetura no Celular

O aplicativo Android oficial (`deploy/android_app/`) funciona em dois modos de operação:

1. **Autônomo 100% no Próprio Celular (via Termux):** O backend Python leve (`run_server.py` + `seguranca_aes.py` com AES-256-GCM puro) roda diretamente no Redmi Note 8 Pro em `http://127.0.0.1:8000`, e o app WebView abre o sistema em tela cheia com câmera frontal MediaPipe e microfone.
2. **Conectado ao Netbook / Servidor / Cloudflare Tunnel:** O celular apenas exibe a interface e se conecta pela rede Wi-Fi de casa (`http://192.168.X.X:8000`) ou pelo túnel HTTPS seguro (`https://...trycloudflare.com`).

---

## 2. Baixar ou Compilar o APK Atualizado

### Opção A — GitHub Releases (Automático)
Sempre que alterações são enviadas para a branch `main`, o workflow `.github/workflows/build_packages.yml` compila automaticamente o arquivo `jarvis-kids-os-<versao>-android.apk` na aba **Releases** do repositório.

### Opção B — Compilação Local (Linux / macOS / WSL com Android SDK)
```bash
cd deploy/android_app
./build_apk.sh
```

Instale o APK no Redmi Note 8 Pro via Cabo USB (`adb install -r jarvis-kids-os-*-android.apk`) ou abrindo o `.apk` diretamente no aparelho.

---

## 3. Como Ativar o Modo Empresarial (Device Owner) na MIUI (Redmi Note 8 Pro)

O **Device Owner** é o modo corporativo oficial do Android que permite travar a tela no app sem precisar de root e sem deixar a criança fechar ou alternar de aplicativo.

### Passo 3.1 — Preparar a MIUI antes do comando ADB (OBRIGATÓRIO na Xiaomi)
1. Vá em **Configurações → Sobre o telefone** e toque **7 vezes em "Versão do MIUI"** até ativar o modo desenvolvedor.
2. Vá em **Configurações → Configurações adicionais → Opções do desenvolvedor**:
   - Ative **Depuração USB**.
   - Ative **Instalar via USB**.
   - Ative **Depuração USB (Configurações de segurança)** *(exclusivo da MIUI; sem isso o comando `dpm` dá erro de permissão!)*.
3. Vá em **Configurações → Contas e sincronização** e **Contas Mi / Google** e remova **temporariamente** todas as contas (Google, Xiaomi/Mi Account, WhatsApp/Work Profile). *O Android exige 0 contas cadastradas para promover um app a Device Owner; após concluir, você pode adicionar as contas de volta se desejar.*
4. Conceda manualmente ao app **JARVIS Kids OS** em *Configurações → Apps → Permissões*: **Câmera**, **Microfone** e **Iniciar em segundo plano / Início automático**.
5. Em *Economia de bateria* da MIUI para o app JARVIS Kids OS (e para o Termux, se usar local), marque **Sem restrições**.

### Passo 3.2 — Promover o app a Device Owner via computador (ADB)
Conecte o Redmi Note 8 Pro ao computador via cabo USB, aceite a janela *"Permitir depuração USB"* na tela do celular e execute no terminal:

```bash
adb shell dpm set-device-owner br.com.jarviskids.os/.JarvisDeviceAdminReceiver
```

Se tudo estiver correto, o terminal exibirá:
> `Success: Device owner set to package br.com.jarviskids.os`

*(Caso a variante instalada seja de debug, o pacote terá sufixo `.debug`: `br.com.jarviskids.os.debug/br.com.jarviskids.os.JarvisDeviceAdminReceiver`.)*

### Passo 3.3 — Definir como Launcher (Tela Inicial)
Ao pressionar o botão **Home**, selecione **JARVIS Kids OS** → **Sempre**. Sempre que o celular reiniciar (`BootReceiver`), ele voltará direto para o JARVIS travado em **Lock Task Mode**.

---

## 4. Instalação do Servidor Local no Próprio Celular (Termux — Opcional)

Se quiser que o Redmi Note 8 Pro funcione totalmente sozinho na rua/viagem sem depender do netbook ligado:

1. Instale o **Termux** (via F-Droid ou GitHub oficial, evite a versão antiga da Play Store) e opcionalmente o **Termux:Boot**.
2. Abra o Termux e execute:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/main/deploy/android_app/instalar_termux_android.sh | bash
   ```
3. Inicie o servidor:
   ```bash
   ~/iniciar_jarvis.sh
   ```
4. No app **JARVIS Kids OS**, escolha **"📱 1. Este Celular Autônomo (Termux Local — 127.0.0.1:8000)"**.

---

## 5. Acesso Secreto dos Pais & Como Sair / Desativar o Modo Empresarial

- **Abrir Menu Secreto dos Pais no App:** Dê **5 toques rápidos no canto superior esquerdo da tela** (dentro de 2,5 segundos). O app pedirá o **PIN dos pais** e validará no servidor.
- **Pausar o Lock Task temporariamente para manutenção:** No menu dos pais autenticado, toque em **"🛠️ Pausar Modo Empresarial (Manutenção Android)"**.
- **Trocar entre Tela da Criança (`/`) e Painel dos Pais (`/pais`):** Use **"🔄 Alternar Tela"** dentro do mesmo menu secreto.
- **Remover o Modo Empresarial definitivamente (via ADB, se precisar desinstalar o app):**
  ```bash
  adb shell dpm remove-active-admin br.com.jarviskids.os/.JarvisDeviceAdminReceiver
  ```

---

## 6. IA Local Offline no Redmi Note 8 Pro (`llama.cpp` + `qwen2.5-1.5b-instruct-q4_k_m.gguf`)

No **Redmi Note 8 Pro** (MediaTek Helio G90T, 6 GB RAM, GPU Mali-G76), o modo mais estável e rápido para rodar IA 100% offline **sem a MIUI matar o app por falta de RAM** é o **`llama-server` na CPU ARM64** (núcleos Cortex-A76 com `dotprod`), consumindo ~1 GB de RAM.

### 6.1 Pasta oficial dos modelos no aparelho
Salve o arquivo `.gguf` **fora do APK**, na pasta de dados do app no armazenamento interno:

```text
/sdcard/Android/data/br.com.jarviskids.os/files/models/qwen2.5-1.5b-instruct-q4_k_m.gguf
```

### 6.2 Passo a passo para colocar o `llama-server` (ARM64) e o modelo no Redmi Note 8 Pro
1. **No Termux** (instalado via F-Droid ou GitHub oficial), compile o `llama.cpp` nativo para ARM64 (leva ~3 minutos uma única vez):
   ```bash
   pkg update -y && pkg install -y git cmake clang make wget
   git clone --depth 1 https://github.com/ggml-org/llama.cpp.git ~/llama.cpp
   cd ~/llama.cpp
   cmake -B build -DLLAMA_CURL=OFF -DBUILD_SHARED_LIBS=OFF
   cmake --build build --target llama-server -j4
   ```
   O binário final ficará em `~/llama.cpp/build/bin/llama-server`.

2. **Baixe o modelo `qwen2.5-1.5b-instruct-q4_k_m.gguf` (~1,0 GB)** no PC (ou direto no Termux) e copie via cabo USB (`adb`) para a pasta oficial do JARVIS:
   ```bash
   # No PC com o Redmi conectado via USB:
   adb shell mkdir -p /sdcard/Android/data/br.com.jarviskids.os/files/models
   adb push qwen2.5-1.5b-instruct-q4_k_m.gguf /sdcard/Android/data/br.com.jarviskids.os/files/models/
   ```
   *(Alternativa mais leve, ~0,8 GB: `Llama-3.2-1B-Instruct-Q4_K_M.gguf` — evite modelos 3B/7B em 6 GB RAM com MIUI.)*

3. **Comando exato para iniciar o `llama-server` no Redmi Note 8 Pro:**
   ```bash
   ~/llama.cpp/build/bin/llama-server \
     -m /sdcard/Android/data/br.com.jarviskids.os/files/models/qwen2.5-1.5b-instruct-q4_k_m.gguf \
     -c 512 -t 4 --host 127.0.0.1 --port 8081
   ```
   - `-c 512`: contexto curto ideal para criança de 4 anos (economiza RAM e acelera a 1ª palavra).
   - `-t 4`: usa 2 núcleos Cortex-A76 + 2 intermediários sem esquentar nem travar o WebView.
   - `ai_edge_engine.py` conecta automaticamente em `http://127.0.0.1:8081/v1/chat/completions` com `max_tokens=60`, `temperature=0.45` e `timeout=6s`.

4. **Regra de ouro para economia de RAM e bateria na MIUI:**
   - No Painel dos Pais → aba **🤖 Motores de IA**, escolha **📱 IA Local no Celular (`llama.cpp 127.0.0.1:8081`)** e toque em **Testar**.
   - Antes de abrir **YouTube Kids**, **Netflix** ou qualquer jogo instalado, o JARVIS chama automaticamente `/api/edge/pausar_llama` para liberar memória e volta a consultar o `llama-server` sob demanda quando a criança retorna (se o `llama-server` estiver parado, responde instantaneamente com o fallback lúdico sem travar a tela).
   - Em *Configurações → Apps → JARVIS Kids OS → Economia de bateria*, marque **Sem restrições**.


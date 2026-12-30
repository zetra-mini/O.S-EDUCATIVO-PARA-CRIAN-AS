# Testes Autônomos em Emulador Mobile (`mobile-agent-testers`)

As personas oficiais do **Nobi Kids (`br.com.nobikids.app`)** e **Nobi Pais (`br.com.nobikids.pais`)** estão prontas em [MOBILE_AGENT_TESTERS_PERSONAS.json](MOBILE_AGENT_TESTERS_PERSONAS.json).

## Personas cobertas
1. **`pai_leigo_android`**: testa o assistente inicial de permissões (`AssistentePermissoesActivity`) e o Painel dos Pais no Android.
2. **`crianca_4anos_android`**: valida usabilidade sem leitura, trava anti-pulo na historinha, voz e tentativa de saída pelo botão Recentes.
3. **`pais_mobile_web_pwa`**: valida o Painel dos Pais no navegador mobile (`390x844`), troca de modelo de IA local por RAM, pausa de tela e links legais (`/privacidade`, `/termos`).
4. **`revisor_ios_appstore`**: valida os **14 critérios da App Store** (iPad responsivo, Modo Demonstração, Privacidade, Termos e botão nativo Apagar Dados).

## Como rodar com `mobile-agent-testers`
1. Crie seu repositório de testers seguindo o `Quick start` do template `pierridotite/mobile-agent-testers` (ele configura a chave de criptografia dos relatórios no seu ambiente local).
2. Copie `docs/MOBILE_AGENT_TESTERS_PERSONAS.json` como `personas.json` do seu repositório de testers.
3. Aponte o workflow para os artefatos compilados da Release oficial (`nobi-kids-os-*-android.apk`, `nobi-kids-*-ios.ipa`, `nobi-pais-*-ios.ipa`).
4. Dispare manualmente pelo GitHub Actions; os relatórios e prints voltam criptografados sem expor logs ou telas em repositório público.

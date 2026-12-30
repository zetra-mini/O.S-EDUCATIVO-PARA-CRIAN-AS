# Instruções para agentes de IA (Claude, Antigravity, Gemini, etc.)

Antes de mudar qualquer coisa neste repositório, leia **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

Resumo obrigatório:

1. **Fontes únicas** — não duplique regras. Camadas: `static/mobile/camadas.css`. Nome da criança: `nomeDaCrianca()` / `brain.name`.
   Idioma: `idiomas.py` + `static/i18n/`. Tempo de desenho: `gestao_tempo_midia.py`. Dinossauros: `static/mobile/dinos_dados.js`.
2. **Nunca** escreva "Estrela" como nome da criança, `z-index` grande fora de `camadas.css`, emoji acima da versão 11, ou `inset:` em CSS.
3. **Nada falso**: não simule sucesso (link, pagamento, conexão) quando a coisa não funciona.
4. **Rode os testes** antes de propor a mudança:
   - `python3 construir.py` (roda `tests/`)
   - `python -m pytest -q tests_e2e` (navegador; precisa de `playwright`)
5. **Versão**: `python3 construir.py versao X.Y.Z` (nunca edite `?v=` à mão). Versão publicada não é sobrescrita:
   toda mudança que precisa chegar aos celulares vai para o `main` com número novo. Com um número já publicado,
   o GitHub compila, avisa e **não publica** (`scripts/pode_publicar.py`).
6. Responda e escreva textos para a família em **português do Brasil**.

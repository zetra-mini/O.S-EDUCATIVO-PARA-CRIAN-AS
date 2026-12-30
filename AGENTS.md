# Instruções para agentes de IA (Claude, Antigravity, Gemini, etc.)

Antes de mudar qualquer coisa neste repositório, leia **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

## Regra nº 1: não quebrar o que já funciona

Cada mudança é um ajuste pontual. Tudo o que já funcionava continua funcionando.

1. Mude só o que foi pedido. Reorganizar ou apagar outra coisa, só se pedirem, e em separado.
2. Rode os testes antes e depois. Nunca apague nem afrouxe um teste para ele passar.
3. Todo defeito corrigido ganha um teste, para não voltar.
4. Mudou um arquivo? Confira quem usa: app da criança, versão de PC, Painel dos Pais, Painel Offline do APK e app dos pais.
5. Compare as telas antes e depois.
6. O que só se testa no celular (trava, tempo de tela, brilho, Netflix) fica anotado como "não testado no celular" até alguém testar.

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
7. **Tela nova ou mudada**: siga o combinado de **[docs/UX.md](docs/UX.md)**. Movimentos só em `static/mobile/efeitos.js`.

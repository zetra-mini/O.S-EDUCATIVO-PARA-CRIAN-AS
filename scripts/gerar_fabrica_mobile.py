import json
from pathlib import Path
import re

ROOT = Path(".").resolve()

# Mapeamento dos módulos reais do repositório para telas mobile (4 anos)
CATALOGO_MODULOS = [
    ("home", "Tela Inicial (Sala de Brincar)", "templates/hud_jarvis.html", "Grade 2x3 gigante com acesso visual a todos os mundos + botão de voz do Jarvis."),
    ("loja", "Loja de Prêmios e Estrelas", "economia_fichas.py", "Troca de estrelas/fichas por recompensas lúdicas com cartões grandes e saldo visual."),
    ("jogos", "Central de Jogos Cognitivos", "cognicao_jogos.py", "Menu visual dos mini-jogos (memória, 7 erros, lousa mágica, música, contar dedos)."),
    ("dinossauros", "Parque dos Dinossauros", "static/images/dinossauros", "Carrossel gigante de dinossauros com botão de som e curiosidade falada."),
    ("animais", "Sons dos Animais", "static/sounds/animais", "Grade 2 colunas com animais grandes que tocam som ao toque."),
    ("biblioteca", "Biblioteca de Histórias", "biblioteca_livros.py", "Estante visual com capas grandes e leitor narrado página por página."),
    ("pet", "Meu Pet (Poupy)", "jarvis_pet_status.py", "Mascote interativo no centro com 3 botões gigantes: comer, banho e carinho."),
    ("desenhos", "Hora do Desenho (Modo Kiosk)", "gestao_tempo_midia.py", "Barra visual de tempo + 2 botões gigantes (YouTube Kids e Netflix) presos no Kiosk."),
    ("rotinas", "Missões e Rotinas do Herói", "rotinas_companheiro.py", "Checklist visual com ícones grandes (acordar, guardar brinquedos, dormir)."),
    ("higiene", "Missão Higiene", "higiene_pessoal.py", "Passos ilustrados e divertidos (escovar dentes, lavar mãos, banho)."),
    ("alimentacao", "Comida de Super-Herói", "educacao_alimentar.py", "Escolha lúdica de frutas e alimentos saudáveis com feedback sonoro."),
    ("emocoes", "Academia das Emoções", "academia_emocoes_tech.py", "Carinhas gigantes (feliz, triste, bravo, calmo) para a criança expressar como está."),
    ("idiomas", "Brincando com Idiomas", "estudo_idiomas.py", "Cartões visuais simples com pronúncia divertida de palavras básicas."),
    ("recados", "Recados dos Pais", "mensagens_pais.py", "Cartão grande com foto/áudio carinhoso enviado pelos pais."),
    ("engenharia", "Quarto de Engenharia", "templates/quarto_engenharia.html", "Atividades lúdicas de montar e criar adaptadas para toque."),
    ("pais", "Painel dos Pais (Protegido)", "templates/painel_pais.html", "Acesso por PIN/segurar 3s para configurar tempo, loja, rotinas e relatórios."),
]


def contar_assets(rel_path: str) -> list[str]:
    p = ROOT / rel_path
    if not p.exists():
        return []
    if p.is_dir():
        return sorted([f.name for f in p.iterdir() if f.is_file() and not f.name.startswith(".")])
    return [p.name]


def extrair_rotas_server() -> list[str]:
    server = ROOT / "run_server.py"
    if not server.exists():
        return []
    txt = server.read_text(encoding="utf-8", errors="replace")
    return sorted(set(re.findall(r'@app\.route\(["\']([^"\']+)["\']', txt)))


def main() -> None:
    telas_encontradas = []
    for tela_id, titulo, origem, resumo in CATALOGO_MODULOS:
        p = ROOT / origem
        if p.exists():
            assets = contar_assets(origem)
            telas_encontradas.append({
                "id": tela_id,
                "titulo": titulo,
                "origem_repo": origem,
                "resumo_ux_4anos": resumo,
                "qtd_itens_detectados": len(assets),
                "amostra_itens": assets[:8],
                "arquivo_destino_js": f"static/mobile/games/{tela_id}.js",
            })

    rotas = extrair_rotas_server()

    # 1. Salva inventário estruturado
    inventario = {
        "publico_alvo": "Criança de 4 anos (não leitora, alvos >= 72px, zero overflow)",
        "total_telas_detectadas": len(telas_encontradas),
        "rotas_backend_detectadas": rotas,
        "telas": telas_encontradas,
    }
    (ROOT / "INVENTARIO_COMPLETO_TELAS.json").write_text(
        json.dumps(inventario, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # 2. Gera prompts prontos para o Google Stitch
    stitch_lines = [
        "# PROMPTS AUTOMÁTICOS PARA GOOGLE STITCH (BASEADOS NO REPOSITÓRIO)\n",
        "Cole primeiro o **Design System Base** no Stitch e depois cole cada tela na mesma conversa.\n",
        "## DESIGN SYSTEM BASE (COLE PRIMEIRO)",
        "```text",
        "App mobile retrato (390x844px) chamado 'Jarvis Kids OS' para criança de 4 anos (não sabe ler).",
        "Estilo: brinquedo educativo moderno, fundo claro suave, cantos 24px, botões gigantes (>=72px),",
        "espaçamento 16px, zero sobreposição, ícones grandes e no máximo 1 palavra curta por botão.",
        "Topo fixo (72px) com botão Voltar gigante nas telas internas.",
        "```\n",
    ]
    for idx, t in enumerate(telas_encontradas, 1):
        stitch_lines.append(f"## Tela {idx:02d} — {t['titulo']} (`{t['origem_repo']}`)")
        stitch_lines.append("```text")
        stitch_lines.append(f"Mantendo exatamente o mesmo Design System infantil (4 anos), crie a tela '{t['titulo']}'.")
        stitch_lines.append(f"Objetivo visual: {t['resumo_ux_4anos']}")
        if t["qtd_itens_detectados"] > 1:
            stitch_lines.append(f"Itens reais encontrados no projeto ({t['qtd_itens_detectados']}): {', '.join(t['amostra_itens'])}.")
        stitch_lines.append("Regras: Flexbox/Grid limpo, sem elementos sobrepostos, botões >= 72px, feedback visual alegre.")
        stitch_lines.append("```\n")

    (ROOT / "PROMPTS_STITCH_AUTO.md").write_text("\n".join(stitch_lines), encoding="utf-8")

    # 3. Gera checklist para Antigravity + OpenCode (Llama/Qwen)
    opencode_lines = [
        "# FÁBRICA MOBILE — CHECKLIST PARA ANTIGRAVITY + OPENCODE\n",
        "Regra: implementar **1 tela por vez** em `static/mobile/games/` seguindo os layouts exportados do Stitch em `_design_referencia/`.\n",
    ]
    for idx, t in enumerate(telas_encontradas, 1):
        opencode_lines.append(f"- [ ] **Tela {idx:02d} ({t['titulo']})** → criar `{t['arquivo_destino_js']}` conectado a `{t['origem_repo']}`")

    (ROOT / "TAREFAS_OPENCODE_LLAMA.md").write_text("\n".join(opencode_lines), encoding="utf-8")

    print(f"Pronto! {len(telas_encontradas)} telas mapeadas a partir do repositório.")
    print("Arquivos gerados: INVENTARIO_COMPLETO_TELAS.json, PROMPTS_STITCH_AUTO.md, TAREFAS_OPENCODE_LLAMA.md")


if __name__ == "__main__":
    main()

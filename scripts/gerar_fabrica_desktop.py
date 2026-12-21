"""
Gerador da Fábrica Desktop / PC / Netbook — JARVIS Kids OS.
Extrai automaticamente os jogos reais de templates/hud_jarvis.html e as abas de templates/painel_pais.html
e gera prompts prontos para uma NOVA CONVERSA SEPARADA no Google Stitch (Desktop 1280x800),
preservando exatamente o robozinho JARVIS atual e o visual futurista neon espacial.
"""

import json
from pathlib import Path
import re

ROOT = Path(".").resolve()


def extrair_jogos_catalogo() -> list[dict]:
    hud = (ROOT / "templates/hud_jarvis.html").read_text(encoding="utf-8", errors="replace")
    m = re.search(r"const JOGOS_KATALOGO\s*=\s*\[(.*?)\];", hud, re.S)
    if not m:
        return []
    blocos = re.findall(
        r"id:\s*['\"]([^'\"]+)['\"].*?nome:\s*['\"]([^'\"]+)['\"].*?desc:\s*['\"]([^'\"]+)['\"].*?icone:\s*['\"]([^'\"]+)['\"]",
        m.group(1),
        re.S,
    )
    return [{"id": jid, "nome": nome, "desc": desc, "icone": icone} for jid, nome, desc, icone in blocos]


def extrair_abas_pais() -> list[str]:
    pais = (ROOT / "templates/painel_pais.html").read_text(encoding="utf-8", errors="replace")
    abas = re.findall(r'class="tab-btn[^"]*"[^>]*>(.*?)</button>', pais, re.S)
    return [re.sub(r"\s+", " ", a).strip() for a in abas if a.strip()]


def main() -> None:
    jogos = extrair_jogos_catalogo()
    abas_pais = extrair_abas_pais()

    telas_core = [
        ("pc_home", "HUD Principal Desktop (Sala do Robozinho JARVIS)", "templates/hud_jarvis.html",
         "Tela widescreen 1280x800 mantendo EXATAMENTE o robozinho JARVIS atual no centro (cabeça branca arredondada, visor preto com olhos e sorriso ciano neon, antena luminosa, fones azuis, corpo oval branco com reator Arc triangular ciano+dourado no peito e bracinhos flutuantes), barra superior com pílulas (Moedas, Clima, Bateria, Missões, Olho/Câmera, Configurações) e dock inferior espaçosa (Jogos, Falar com Jarvis, Loja/Armário) com barras verticais do Pet nas laterais."),
        ("pc_falar", "Falar com Jarvis (Desktop Overlay)", "templates/hud_jarvis.html",
         "Modal widescreen futurista com o mesmo robozinho JARVIS no centro reagindo à voz, onda sonora neon ciano/dourada, transcrição grande legível e botões rápidos de história, música, curiosidade e piada."),
        ("pc_loja", "Loja do Tesouro & Armário (Desktop 2 Abas)", "templates/hud_jarvis.html",
         "Modal widescreen com 2 abas (Armário do Robô e Tesouro Real), saldo de moedas em destaque, botão 'Tirar Acessórios do Jarvis' e grade 4 colunas de cards futuristas com prévia visual."),
        ("pc_jogos_hub", "Central de Jogos Stark (Desktop Widescreen)", "templates/hud_jarvis.html",
         "Menu widescreen em grade 4 colunas com paginação limpa, abas por categoria (Educar, Mundo, Ciências, Arcade) e cards grandes com ícone neon e descrição curta."),
        ("pc_trava_parental", "Trava Parental (Adultos — Desktop)", "templates/hud_jarvis.html",
         "Modal central limpo sobre fundo espacial escuro com conta matemática + campo de PIN grande e teclado numérico clicável opcional."),
        ("pc_painel_pais", "Painel dos Pais (Desktop Completo)", "templates/painel_pais.html",
         f"Dashboard widescreen para pais com barra lateral ou abas limpas cobrindo todas as {len(abas_pais)} seções: {', '.join(abas_pais)}."),
        ("pc_engenharia", "Quarto de Engenharia & Robótica (Blockly Desktop)", "templates/quarto_engenharia.html",
         "Tela dividida widescreen: paleta de blocos coloridos à esquerda, área de montagem ao centro e simulação do robozinho JARVIS executando os comandos à direita."),
    ]

    prompts = [
        "# PROMPTS GOOGLE STITCH — VERSÃO DESKTOP / PC / NETBOOK (CONVERSA SEPARADA)\n",
        "> **Importante:** Abra uma **NOVA conversa separada** no Google Stitch para não misturar com o projeto Mobile.\n",
        "## DESIGN SYSTEM BASE DESKTOP (COLE PRIMEIRO NA NOVA CONVERSA)",
        "```text",
        "Aplicação Desktop/Netbook Widescreen (1280x800px) chamada 'J.A.R.V.I.S. Kids OS — Edição PC'.",
        "Identidade visual: Futurista Espacial Infantil (mesmo universo atual do projeto): fundo azul-espacial profundo (#030712 e #0A1628),",
        "cards com bordas neon arredondadas (20px) em Ciano (#00F0FF), Azul Stark (#0284C7), Dourado (#FACC15) e Verde Esmeralda (#10B981).",
        "PERSONAGEM OBRIGATÓRIO (NÃO MUDAR O DESIGN DO ROBÔ): manter exatamente o robozinho atual do sistema — cabeça branca arredondada com fones azuis laterais, antena com esfera ciano brilhante no topo, visor preto com dois olhos redondos neon ciano + sorriso curvo ciano, corpo oval branco com reator Arc triangular ciano e aro dourado no peito, e dois bracinhos brancos flutuantes com pontas ciano.",
        "Tipografia clara, hierarquia limpa, zero poluição visual, layout fluido widescreen (Grid 3-4 colunas no desktop) sem barras quebradas.",
        "```\n",
        "## BLOCO 1 — TELAS PRINCIPAIS DO SISTEMA DESKTOP",
    ]

    for idx, (tid, titulo, origem, desc) in enumerate(telas_core, 1):
        prompts.append(f"### Tela PC {idx:02d} — {titulo} (`{origem}`)")
        prompts.append("```text")
        prompts.append(f"Mantendo exatamente o mesmo Design System Desktop e o robozinho JARVIS atual, crie a tela '{titulo}'.")
        prompts.append(f"Estrutura visual: {desc}")
        prompts.append("Regras: layout widescreen 1280x800 equilibrado, espaçamento 16-20px, zero sobreposição, botões grandes e legíveis.")
        prompts.append("```\n")

    prompts.append("## BLOCO 2 — OS 32 JOGOS & ATIVIDADES EM VERSÃO DESKTOP WIDESCREEN")
    for idx, j in enumerate(jogos, len(telas_core) + 1):
        prompts.append(f"### Tela PC {idx:02d} — {j['icone']} {j['nome']} (`{j['id']}`)")
        prompts.append("```text")
        prompts.append(f"Mantendo exatamente o Design System Desktop (1280x800) do JARVIS Kids OS, crie a tela/modal do jogo '{j['nome']}'.")
        prompts.append(f"Descrição funcional: {j['desc']}.")
        prompts.append("Topo do modal com botão '⬅ Voltar' à esquerda, título com ícone no centro e placar de moedas/estrelas à direita.")
        prompts.append("Aproveite a largura widescreen (ex: área interativa/canvas à esquerda ou centro e botões grandes/painel de controles à direita ou embaixo, com suporte a mouse, teclado e toque). Zero sobreposição.")
        prompts.append("```\n")

    out_md = ROOT / "PROMPTS_STITCH_DESKTOP_PC.md"
    out_md.write_text("\n".join(prompts), encoding="utf-8")

    inv = {
        "alvo": "Desktop / PC / Netbook (1280x800) — Identidade visual futurista + Robozinho JARVIS atual",
        "total_telas_core": len(telas_core),
        "total_jogos_catalogo": len(jogos),
        "total_geral": len(telas_core) + len(jogos),
        "telas_core": [{"id": t[0], "titulo": t[1], "origem": t[2]} for t in telas_core],
        "jogos": jogos,
        "abas_painel_pais": abas_pais,
    }
    (ROOT / "INVENTARIO_TELAS_DESKTOP.json").write_text(
        json.dumps(inv, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"Gerado com sucesso: {out_md.name} ({len(telas_core)} telas core + {len(jogos)} jogos = {len(telas_core) + len(jogos)} telas Desktop)")


if __name__ == "__main__":
    main()

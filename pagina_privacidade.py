"""Política de privacidade dentro do app (Google Play pede o link também no app, e funciona sem internet).

Fonte única do texto: docs/privacidade-lumi-kids.md e docs/privacidade-lumi-pais.md
(as mesmas que vão para o repositório público zetra-mini/lumi-privacidade).
"""
import html
import os
import re

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ARQUIVOS = {
    "kids": os.path.join(BASE_DIR, "docs", "privacidade-lumi-kids.md"),
    "pais": os.path.join(BASE_DIR, "docs", "privacidade-lumi-pais.md"),
    "termos": os.path.join(BASE_DIR, "docs", "termos-de-uso.md"),
}
LINK_PUBLICO = {
    "kids": "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-kids.md",
    "pais": "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/privacidade-lumi-pais.md",
    "termos": "https://github.com/zetra-mini/O.S-EDUCATIVO-PARA-CRIAN-AS/blob/main/docs/termos-de-uso.md",
}


def _inline(txt: str) -> str:
    t = html.escape(txt)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"`(.+?)`", r"<code>\1</code>", t)
    return t


def markdown_simples(md: str) -> str:
    """Títulos, listas, tabelas e negrito (o suficiente para as políticas)."""
    saida, lista, tabela = [], None, []

    def fecha_lista():
        nonlocal lista
        if lista:
            saida.append(f"</{lista}>")
            lista = None

    def fecha_tabela():
        if tabela:
            linhas = [[c.strip() for c in l.strip().strip("|").split("|")] for l in tabela
                      if not re.match(r"^\|?\s*-{3}", l.strip())]
            cab, corpo = linhas[0], linhas[1:]
            saida.append("<div class='tab'><table><tr>" + "".join(f"<th>{_inline(c)}</th>" for c in cab) + "</tr>"
                         + "".join("<tr>" + "".join(f"<td>{_inline(c)}</td>" for c in l) + "</tr>" for l in corpo)
                         + "</table></div>")
            tabela.clear()

    for linha in md.splitlines():
        s = linha.rstrip()
        if s.startswith("|"):
            fecha_lista()
            tabela.append(s)
            continue
        fecha_tabela()
        m = re.match(r"^(#{1,3})\s+(.*)", s)
        if m:
            fecha_lista()
            n = len(m.group(1))
            saida.append(f"<h{n}>{_inline(m.group(2))}</h{n}>")
        elif re.match(r"^\s*[-*]\s+", s):
            if lista != "ul":
                fecha_lista()
                saida.append("<ul>")
                lista = "ul"
            saida.append("<li>" + _inline(re.sub(r"^\s*[-*]\s+", "", s)) + "</li>")
        elif re.match(r"^\s*\d+\.\s+", s):
            if lista != "ol":
                fecha_lista()
                saida.append("<ol>")
                lista = "ol"
            saida.append("<li>" + _inline(re.sub(r"^\s*\d+\.\s+", "", s)) + "</li>")
        elif s.strip():
            fecha_lista()
            saida.append(f"<p>{_inline(s)}</p>")
        else:
            fecha_lista()
    fecha_lista()
    fecha_tabela()
    return "\n".join(saida)


def pagina_html(qual: str = "kids") -> str:
    qual = qual if qual in ARQUIVOS else "kids"
    titulo_pag = "Termos de Uso" if qual == "termos" else "Política de Privacidade"
    try:
        with open(ARQUIVOS[qual], encoding="utf-8") as f:
            corpo = markdown_simples(f.read())
    except OSError:
        corpo = (f"<h1>{titulo_pag}</h1><p>Leia o documento completo em "
                 f"<a href='{LINK_PUBLICO[qual]}'>{LINK_PUBLICO[qual]}</a>.</p>")
    outro = "kids" if qual == "pais" else "pais"
    nome_outro = "Nobi Kids" if outro == "kids" else "Nobi Pais"
    return f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{titulo_pag}</title>
<style>
body {{ font-family: system-ui, sans-serif; background: var(--t-noite, #0f172a); color: #e2e8f0; margin: 0; padding: 18px; line-height: 1.55; }}
main {{ max-width: 820px; margin: 0 auto; }}
h1 {{ color: var(--t-claro, #7dd3fc); font-size: 1.5rem; }} h2 {{ color: #fde68a; font-size: 1.15rem; margin-top: 1.6em; }}
a {{ color: var(--t-claro, #7dd3fc); }} code {{ background: var(--t-cartao2, #1e293b); padding: 1px 5px; border-radius: 4px; }}
.tab {{ overflow-x: auto; }} table {{ border-collapse: collapse; width: 100%; font-size: 0.9rem; }}
th, td {{ border: 1px solid var(--t-linha, #334155); padding: 6px 8px; vertical-align: top; text-align: left; }} th {{ background: var(--t-cartao2, #1e293b); }}
.rodape {{ margin-top: 2em; font-size: 0.85rem; color: var(--t-apoio, #94a3b8); }}
.voltar {{ display: inline-block; padding: 12px 18px; border: 0; border-radius: 12px; background: var(--t-cartao2, #1e293b); color: #e2e8f0; font: inherit; font-weight: 700; }}
.voltar[hidden] {{ display: none; }}
</style></head><body><main>
<button type="button" class="voltar" id="voltar" onclick="history.back()" hidden>⬅️ Voltar</button>
<script>if (history.length > 1) document.getElementById('voltar').hidden = false; // no app do iPhone não há outro jeito de voltar</script>
{corpo}
<p class="rodape">Versão pública desta página: <a href="{LINK_PUBLICO[qual]}" target="_blank" rel="noopener">{LINK_PUBLICO[qual]}</a><br>
Veja também a política do <a href="/privacidade/{outro}">{nome_outro}</a> e os <a href="/termos">Termos de Uso</a>.</p>
</main></body></html>"""

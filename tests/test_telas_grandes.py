"""Abertura leve: as atividades antigas de tela grande ficam em hud_telas_grandes.js, carregado pelo hud_principal.js.

No celular esse arquivo não roda na abertura. Por isso, tudo dele que é chamado de fora precisa estar na lista
NOBI_TELAS_GRANDES (hud_principal.js), que carrega o arquivo na hora do pedido, ou ser chamado só se existir.
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
MOBILE = RAIZ / "static" / "mobile"
PRINCIPAL = (MOBILE / "hud_principal.js").read_text(encoding="utf-8")
GRANDES = (MOBILE / "hud_telas_grandes.js").read_text(encoding="utf-8")
BLOCO_DA_LISTA = PRINCIPAL.split("const NOBI_TELAS_GRANDES = [", 1)[1].split("];", 1)[0]
LISTA = set(re.findall(r"'(\w+)'", BLOCO_DA_LISTA))
FUNCOES = set(re.findall(r"^    (?:async )?function (\w+)\(", GRANDES, re.M))


def _de_fora():
    """Todo o código da tela da criança que não é o arquivo das telas grandes."""
    yield "hud_principal.js", PRINCIPAL.replace(BLOCO_DA_LISTA, "")
    pastas = [*MOBILE.glob("*.js"), *(RAIZ / "static" / "js").glob("*.js"), RAIZ / "templates" / "hud_jarvis.html"]
    for arquivo in pastas:
        if arquivo.name not in ("hud_principal.js", "hud_telas_grandes.js"):
            yield arquivo.name, arquivo.read_text(encoding="utf-8")


def test_a_lista_so_tem_o_que_existe_no_arquivo_grande():
    assert LISTA and not LISTA - FUNCOES, LISTA - FUNCOES


def test_o_que_e_chamado_de_fora_esta_na_lista_ou_so_se_existir():
    soltas = []
    for arquivo, texto in _de_fora():
        linhas = texto.splitlines()
        for nome in FUNCOES - LISTA:
            chamada = re.compile(rf"(?<![\w$.]){nome}\s*\(|window\.{nome}\b|['\"]{nome}['\"]")
            for i, linha in enumerate(linhas):
                if linha.lstrip().startswith(("//", "*")) or not chamada.search(linha):
                    continue
                if f"typeof {nome}" not in "\n".join(linhas[max(0, i - 2):i + 1]):
                    soltas.append(f"{arquivo}:{i + 1} {nome}")
    assert not soltas, "quebraria no celular: " + ", ".join(sorted(soltas))


def test_quem_carrega_o_arquivo_grande_e_o_principal():
    assert "/static/mobile/hud_telas_grandes.js" in (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")
    pagina = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    assert "hud_telas_grandes.js?" not in pagina, "um <script> na página faria o celular carregar na abertura"
    assert "classList.contains('kid-app')" in PRINCIPAL and "document.write(" in PRINCIPAL

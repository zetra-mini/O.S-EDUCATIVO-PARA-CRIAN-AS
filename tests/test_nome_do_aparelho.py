"""O Nobi roda em celular, tablet ou PC: nos textos ele é "o aparelho". No celular, "computador" não faz sentido."""
import ast
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PALAVRA = re.compile(r"computador(?!a)|netbook|notebook", re.I)

# Só estas falam de um computador de verdade, que não é o aparelho do Nobi (a IA que roda num computador da casa)
DE_VERDADE = (
    "Um computador da casa", "Endereço do computador", "aberto nesse computador", "em outro computador",
    "usa este programa no computador", "(o celular de vocês, um computador)", "Nobi respondeu com o computador da casa",
    # apelidos da busca: ninguém vê, mas quem procurar "computador" acha a tela
    "wifi: 'computador', volume: 'computador', energia: 'computador'",
    # nomes de dentro do código
    "pp-so-computador", "toggleModoNitidezNetbook",
)


def _sobras(texto):
    for frase in DE_VERDADE:
        texto = texto.replace(frase, "")
    return [linha.strip()[:160] for linha in texto.splitlines() if PALAVRA.search(linha)]


def _sem_comentarios(codigo):
    codigo = re.sub(r"<!--.*?-->|/\*.*?\*/", "", codigo, flags=re.S)
    return re.sub(r"(^|\s)//[^\n]*", r"\1", codigo)


def test_telas_chamam_de_aparelho():
    telas = [RAIZ / "templates/painel_pais.html", RAIZ / "templates/hud_jarvis.html"]
    telas += sorted((RAIZ / "static/mobile").glob("*.js"))
    telas += sorted((RAIZ / "deploy/android_app/app/src/main/java").rglob("*.java"))
    for tela in telas:
        assert _sobras(_sem_comentarios(tela.read_text(encoding="utf-8"))) == [], tela.name


def test_respostas_do_servidor_chamam_de_aparelho():
    for nome in ("config_hardware.py", "jarvis_brain.py", "mensagens_pais.py", "rotas_admin_sistema.py", "run_server.py"):
        arvore = ast.parse((RAIZ / nome).read_text(encoding="utf-8"))
        explicacoes = {id(no.body[0].value) for no in ast.walk(arvore)
                       if isinstance(no, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef))
                       and no.body and isinstance(no.body[0], ast.Expr)}
        for no in ast.walk(arvore):
            if isinstance(no, ast.Constant) and isinstance(no.value, str) and id(no) not in explicacoes:
                assert _sobras(no.value) == [], nome

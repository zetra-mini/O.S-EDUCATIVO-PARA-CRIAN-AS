"""
Pedidos por voz (static/mobile/voz_comandos.js) e idade dos jogos (static/mobile/jogos_dados.js).

O que a família lê precisa bater com o resto: cada frase tem inglês e espanhol, os dois arquivos vão para dentro do
aplicativo e para o Painel reserva, e as idades são as da lista (docs/JOGOS_POR_IDADE.md). O que cada frase FAZ está
em tests_e2e/test_voz_comandos.py.
"""
import json
import re
import subprocess
from pathlib import Path

from idiomas import comando_em_portugues

RAIZ = Path(__file__).resolve().parents[1]
ARQUIVOS = ("jogos_dados.js", "voz_comandos.js")


def ler(*partes):
    return RAIZ.joinpath(*partes).read_text(encoding="utf-8")


def _dados():
    """As listas como o navegador as vê."""
    js = ("const fs = require('fs'); const w = {};"
          "for (const a of process.argv.slice(1)) new Function('window', fs.readFileSync(a, 'utf8'))(w);"
          "process.stdout.write(JSON.stringify({ comandos: w.NOBI_COMANDOS, faixas: w.NOBI_FAIXAS,"
          " jogos: w.NOBI_CATEGORIAS.flatMap(c => c.itens) }));")
    caminhos = [str(RAIZ / "static" / "mobile" / a) for a in ARQUIVOS]
    saida = subprocess.run(["node", "-e", js, *caminhos], capture_output=True, text=True, check=True).stdout
    return json.loads(saida)


def test_todo_texto_dos_pedidos_tem_ingles_e_espanhol():
    comandos = _dados()["comandos"]
    for idioma in ("en", "es"):
        dicionario = json.loads(ler("static", "i18n", f"{idioma}.json"))["textos"]
        for c in comandos:
            if c.get("so") == ["pt"]:
                continue
            for texto in [c["frase"], *c.get("tambem", []), c["pais"]]:
                numeros = iter(range(9))
                molde = re.sub(r"\d+", lambda _: "{n%d}" % next(numeros), texto)
                assert molde in dicionario, (idioma, texto)


def test_cada_pedido_explica_o_que_faz():
    comandos = _dados()["comandos"]
    assert len({c["id"] for c in comandos}) == len(comandos)
    for c in comandos:
        assert c["emoji"] and c["frase"] and c["pais"], c["id"]


def test_idades_sao_as_da_lista_aprovada():
    dados = _dados()
    faixas = {f["id"]: f for f in dados["faixas"]}
    jogos = [j for j in dados["jogos"] if not j.get("fixo")]
    for j in jogos:
        serve, falta = j.get("serve", "").split(), j.get("falta", "").split()
        assert set(serve + falta) <= set(faixas), j["id"]
        assert not set(serve) & set(falta), j["id"]
    tabela = re.findall(r"^\| (\d+) a (\d+) anos \| (\d+) \| (\d+) \|", ler("docs", "JOGOS_POR_IDADE.md"), re.M)
    assert len(tabela) == 3
    for de, ate, serve, falta in tabela:
        faixa = f"{de}-{ate}"
        assert faixa in faixas
        assert sum(faixa in j.get("serve", "").split() for j in jogos) == int(serve), faixa
        assert sum(faixa in j.get("falta", "").split() for j in jogos) == int(falta), faixa


def test_arquivos_vao_para_o_app_e_para_o_painel_reserva():
    gradle = ler("deploy", "android_app", "app", "build.gradle")
    sh = ler("deploy", "android_app", "build_apk.sh")
    ignorados = ler(".gitignore")
    painel = ler("templates", "painel_pais.html")
    crianca = ler("templates", "hud_jarvis.html")
    for nome in ARQUIVOS:
        assert f'file("../../../static/mobile/{nome}")' in gradle
        assert f"static/mobile/{nome}" in sh
        assert f"deploy/android_app/app/src/main/assets/{nome}" in ignorados
        assert f'"static" / "mobile" / "{nome}"' in ler("construir.py")
        assert f"window.location.protocol === 'file:' ? '{nome}'" in painel
        assert f"'/static/mobile/{nome}'" in ler("static", "sw.js")
        assert f"/static/mobile/{nome}?v=" in crianca
    # a voz usa a lista dos jogos: ela precisa já estar carregada
    assert crianca.index("jogos_dados.js") < crianca.index("voz_comandos.js")


def test_brilho_em_ingles_e_espanhol_chega_ao_sentido_certo():
    assert "aumentar" in comando_em_portugues("increase the brightness", "en")
    assert "baixar" in comando_em_portugues("decrease the brightness", "en")
    assert "aumentar" in comando_em_portugues("sube el brillo", "es")
    assert "baixar" in comando_em_portugues("baja el brillo", "es")

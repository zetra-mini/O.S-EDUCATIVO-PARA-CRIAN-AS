"""
A cor escolhida no Painel é uma só para o sistema inteiro.

Os valores moram em static/mobile/kid_temas.css. Android, iPhone e a tela de abertura não leem esse arquivo, então têm uma
cópia: aqui se confere que é igual. Também se confere que nenhuma tela nova volta a trazer azul-escuro por conta própria.
"""
import asyncio
import colorsys
import re
from pathlib import Path

import pytest
from microdot.test_client import TestClient

import construir

RAIZ = Path(__file__).resolve().parent.parent
CSS = (RAIZ / "static" / "mobile" / "kid_temas.css").read_text(encoding="utf-8")
CORES = ("rosa", "roxo", "verde")
ANDROID = RAIZ / "deploy" / "android_app" / "app" / "src" / "main"
JAVA_KIDS = ANDROID / "java" / "br" / "com" / "jarviskids" / "os"
JAVA_PAIS = RAIZ / "deploy" / "android_pais_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "pais"


def _ler(*partes):
    return RAIZ.joinpath(*partes).read_text(encoding="utf-8")


def _tema(cor):
    """{'t-fundo': '#1f0b1a', 't-breu-rgb': '19, 4, 13', ...} do tema em kid_temas.css."""
    seletor = "html" if cor == "azul" else f'html[data-tema="{cor}"]'
    bloco = re.search(r"^" + re.escape(seletor) + r" \{\n(.*?)\n\}", CSS, re.S | re.M).group(1)
    return dict(re.findall(r"--([a-z0-9-]+): ([^;]+);", bloco))


def _rgb(hexa):
    return tuple(int(hexa[i:i + 2], 16) for i in (1, 3, 5))


def _contraste(a, b):
    def luz(cor):
        canais = [(c / 255 / 12.92) if c / 255 <= 0.03928 else ((c / 255 + 0.055) / 1.055) ** 2.4 for c in _rgb(cor)]
        return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2]
    claro, escuro = sorted((luz(a), luz(b)), reverse=True)
    return (claro + 0.05) / (escuro + 0.05)


def test_as_tres_cores_tem_os_mesmos_nomes():
    nomes = {cor: set(_tema(cor)) for cor in CORES}
    assert nomes["rosa"] == nomes["roxo"] == nomes["verde"] and len(nomes["rosa"]) > 35
    # No azul os nomes de tela ficam sem valor de propósito: vale o segundo valor de var(--t-nome, #azul), o de sempre
    assert set(_tema("azul")) < nomes["rosa"] and "t-cartao" not in _tema("azul")


@pytest.mark.parametrize("cor", CORES)
def test_versao_com_transparencia_e_a_mesma_cor(cor):
    tema = _tema(cor)
    triplas = [n for n in tema if n.endswith("-rgb")]
    assert len(triplas) == 9
    for nome in triplas:
        assert ", ".join(map(str, _rgb(tema[nome[:-4]]))) == tema[nome], nome
    assert tema["t-noite"] == tema["t-fundo"]


@pytest.mark.parametrize("cor", CORES)
def test_da_para_ler_em_todas_as_cores(cor):
    tema = _tema(cor)
    for fundo in ("t-breu", "t-noite", "t-poco", "t-cartao", "t-cartao2", "t-toque"):
        assert _contraste("#f8fafc", tema[fundo]) >= 7, fundo
    for fundo in ("t-noite", "t-cartao"):
        assert _contraste(tema["t-apoio"], tema[fundo]) >= 4.5, fundo
        assert _contraste(tema["t-destaque"], tema[fundo]) >= 4.5, fundo
    assert _contraste("#ffffff", tema["t-cor"]) >= 3  # botão: letra grande e grossa


@pytest.mark.parametrize("arquivo", [JAVA_KIDS / "CorDoSistema.java", JAVA_PAIS / "CorDoSistema.java"], ids=["kids", "pais"])
def test_android_tem_as_mesmas_cores(arquivo):
    java = arquivo.read_text(encoding="utf-8")
    lista = lambda nome: re.findall(r'"([^"]+)"', re.search(nome + r" = \{(.*?)\};", java, re.S).group(1))
    nomes = lista("NOMES")
    assert len(nomes) == 18
    for cor in CORES:
        tema = _tema(cor)
        assert [c.lower() for c in lista(cor.upper())] == [tema["t-" + n] for n in nomes], cor


def test_iphone_tem_as_mesmas_cores():
    swift = _ler("deploy", "ios_pais_app", "Sources", "JarvisPaisApp.swift")
    for cor in CORES:
        pares = re.findall(r'"(\w+)": 0x([0-9A-F]{6})', re.search(rf'"{cor}": \[(.*?)\]', swift).group(1))
        assert len(pares) == 5
        for nome, valor in pares:
            assert "#" + valor.lower() == _tema(cor)["t-" + nome], (cor, nome)
    assert '(body["type"] as? String) == "cor"' in swift
    assert "messageHandlers.jarvisPais.postMessage({ type: 'cor'" in _ler("static", "mobile", "cor_do_sistema.js")


def test_abertura_e_primeira_imagem_do_android_na_cor():
    abertura = _ler("templates", "abertura.html")
    for cor in ("azul",) + CORES:
        seletor = "html" if cor == "azul" else f'html[data-tema="{cor}"]'
        valores = dict(re.findall(r"--([a-z0-9-]+): ([^;]+);", re.search(r"^  " + re.escape(seletor) + r" \{(.*?)\}", abertura, re.M).group(1)))
        assert len(valores) == 6
        assert valores == {n: _tema(cor)[n] for n in valores}, cor
    estilos = (ANDROID / "res" / "values" / "styles.xml").read_text(encoding="utf-8")
    novos = (ANDROID / "res" / "values-v31" / "styles.xml").read_text(encoding="utf-8")
    for cor in CORES:
        assert re.search(rf'name="abertura_fundo_{cor}">(#\w+)<', estilos).group(1).lower() == _tema(cor)["t-fundo"]
        for xml in (estilos, novos):
            assert f'<style name="Theme.Nobi.Abertura.{cor.capitalize()}">' in xml
    # Trocou a cor: a próxima abertura já nasce nela (imagem do Android e tela do robô)
    assert "if (CorDoSistema.definir(activity, cor)) CorDoSistema.pintarProximaAbertura(activity);" in (JAVA_KIDS / "AndroidBridge.java").read_text(encoding="utf-8")
    assert 'data-tema=\\"" + CorDoSistema.atual(this)' in (JAVA_KIDS / "MainActivity.java").read_text(encoding="utf-8")


# O que é desenho ou conteúdo de jogo tem a cor dele e não muda com o tema
CONTEUDO = ("<rect", "<circle", "<ellipse", "<path", "<polygon", "<line", "<text", "<stop", ".kr-", ".kg-light", ".kb-", ".robo [",
            ".kg-opt.kr-", ".block-fala", "#pou-svg", "repeating-conic-gradient", "-webkit-appearance", "box-shadow: 0 10px 0 #111827",
            "arena.style.background", "spdEl.style.background", "aplicarFeiticoRapido(")
TELAS = ("templates/painel_pais.html", "templates/hud_jarvis.html", "templates/quarto_engenharia.html", "templates/familia.html",
         "static/mobile/painel_app.css", "static/mobile/kid_app_shell.css", "static/mobile/kid_apps.css", "static/mobile/kid_games.css",
         "static/mobile/kid_games_mais.css", "static/mobile/kid_familia.css", "static/mobile/kid_xadrez.css", "static/mobile/continhas.css",
         "static/mobile/boas_vindas.css", "static/css/mobile_kids_4anos.css", "static/mobile/hud_principal.js", "static/mobile/hud_telas_grandes.js",
         "static/mobile/hud_jogos_arcade.js", "static/mobile/hud_voz_bateria.js", "static/mobile/kid_app_shell.js",
         "static/mobile/painel_app.js", "static/mobile/painel_secoes.js", "static/mobile/boas_vindas.js", "run_server.py", "pagina_privacidade.py",
         "static/mobile/kid_idade.css", "static/mobile/kid_jogos_base.js", "static/mobile/kid_jogos_pequenos.js",
         "static/mobile/kid_motores.js", "static/mobile/kid_jogos_numeros.js", "static/mobile/kid_jogos_palavras.js",
         "static/mobile/kid_jogos_espaco.js", "static/mobile/kid_jogos_mundo.js", "static/mobile/kid_jogos_tabuleiro.js",
         "static/mobile/kid_jogos_maiores.js")


def _azuis_soltos(texto):
    propriedade = re.compile(r"(?:background(?:-color)?|border(?:-[a-z]+)*|box-shadow|fill|stroke)\s*[:=]\s*\\?[\"']?([^;}\"'`]*)", re.I)
    for n, linha in enumerate(texto.splitlines(), 1):
        if any(c in linha for c in CONTEUDO):
            continue
        for valor in propriedade.findall(linha):
            valor = re.sub(r"var\(\s*--[a-z0-9-]+\s*,\s*#[0-9a-fA-F]{3,8}\s*\)", "", valor)
            for r, g, b in [_rgb("#" + c) for c in re.findall(r"#([0-9a-fA-F]{6})\b", valor)]:
                matiz, luz, vivo = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
                if 0.53 <= matiz <= 0.70 and luz < 0.36 and vivo > 0.2:
                    yield n, "#%02x%02x%02x" % (r, g, b), linha.strip()[:120]


@pytest.mark.parametrize("tela", TELAS)
def test_nenhuma_tela_traz_azul_escuro_por_conta_propria(tela):
    """Fundo, borda e sombra da tela: var(--t-nome, #azul). Assim a cor escolhida chega a todos os lugares."""
    assert list(_azuis_soltos(_ler(*tela.split("/")))) == []


def test_o_teste_acima_enxerga_o_azul():
    assert len(list(_azuis_soltos(".x { background: #0f172a; }\n.y { background: var(--t-cartao, #0f172a); }"))) == 1


def test_paginas_e_copias_do_painel_levam_a_cor():
    assert set(construir.PAGINAS_COM_VERSAO) == {"hud_jarvis.html", "painel_pais.html", "familia.html", "quarto_engenharia.html"}
    for pagina in construir.PAGINAS_COM_VERSAO:
        assert "kid_temas.css" in _ler("templates", pagina), pagina
    for pagina in ("hud_jarvis.html", "painel_pais.html", "quarto_engenharia.html"):
        assert "cor_do_sistema.js" in _ler("templates", pagina), pagina
    # O Painel que mora dentro do APK precisa dos dois arquivos ao lado dele
    copias = {origem.name for origem, _ in construir.COPIAS}
    assert {"kid_temas.css", "cor_do_sistema.js"} <= copias
    for receita in (("deploy", "android_app", "app", "build.gradle"), ("deploy", "android_app", "build_apk.sh"), (".gitignore",)):
        assert "kid_temas.css" in _ler(*receita) and "cor_do_sistema.js" in _ler(*receita), receita


class TestServidor:
    @pytest.fixture(autouse=True)
    def _cor(self):
        import run_server as rs

        self.rs = rs
        antes = rs.brain.config.get("tema_cor")
        yield
        rs.brain.config["tema_cor"] = antes

    def _abrir(self, rota):
        async def ir():
            return await TestClient(self.rs.app).get(rota, headers={"Host": "127.0.0.1:8000"})
        return asyncio.run(ir())

    @pytest.mark.parametrize("rota", ["/familia", "/privacidade", "/termos", "/indicar", "/pagina-que-nao-existe"])
    def test_paginas_soltas_ja_chegam_na_cor(self, rota):
        for cor in ("azul", "verde"):
            self.rs.brain.config["tema_cor"] = cor
            pagina = self._abrir(rota).text
            assert f'<html lang="pt-BR" data-tema="{cor}">' in pagina, rota
            assert pagina.index("/static/mobile/kid_temas.css?v=") < pagina.index("<style>"), rota

    @pytest.mark.parametrize("rota", ["/", "/pais", "/admin", "/engenharia"])
    def test_telas_do_sistema_nao_piscam_em_azul(self, rota):
        """Num aparelho que nunca abriu o Nobi não há cor guardada: o servidor é que diz."""
        self.rs.brain.config["tema_cor"] = "rosa"
        assert self._abrir(rota).text.startswith('<!DOCTYPE html>\n<html lang="pt-BR" data-tema="rosa">')

    def test_tela_do_pin_sabe_a_cor_antes_de_entrar(self):
        """O aparelho dos pais que nunca abriu o Painel pergunta a cor antes do PIN."""
        self.rs.brain.config["tema_cor"] = "roxo"
        assert self._abrir("/api/sync/info").json["tema_cor"] == "roxo"
        self.rs.brain.config["tema_cor"] = "cor-inventada"
        assert self._abrir("/api/sync/info").json["tema_cor"] == "azul"

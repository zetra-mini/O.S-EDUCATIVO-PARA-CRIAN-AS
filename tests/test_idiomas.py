"""Sistema de idiomas (pt/en/es) dos dois apps: dicionários, tradução com memória, voz e Android."""
import json
import re
from pathlib import Path

import idiomas
from idiomas import Tradutor, comando_em_portugues, instrucao_idioma_ia, normalizar_idioma, voz_edge_para

RAIZ = Path(__file__).resolve().parent.parent
I18N = RAIZ / "static" / "i18n"


def _dic(cod):
    return json.loads((I18N / f"{cod}.json").read_text(encoding="utf-8"))["textos"]


def test_dicionarios_tem_as_mesmas_chaves_e_mantem_marcadores():
    en, es = _dic("en"), _dic("es")
    assert set(en) == set(es) and len(en) > 300
    for pt in en:
        marcas = sorted(re.findall(r"\{\w+\}", pt))
        assert sorted(re.findall(r"\{\w+\}", en[pt])) == marcas, pt
        assert sorted(re.findall(r"\{\w+\}", es[pt])) == marcas, pt
        assert en[pt].strip() and es[pt].strip(), pt


def test_jogos_tem_nome_nos_outros_idiomas():
    nomes = re.findall(r"nome: '([^']+)'", (RAIZ / "static" / "mobile" / "jogos_dados.js").read_text(encoding="utf-8"))
    assert len(nomes) > 80
    for cod in ("en", "es"):
        # o app procura o texto com os números trocados por marcas: "Vistas 3D" -> "Vistas {n0}D"
        assert not [n for n in nomes if re.sub(r"\d+", "{n0}", n) not in _dic(cod)], cod


def test_o_jogo_de_ingles_continua_em_ingles():
    # o que o jogo mostra em inglês não pode ir para o tradutor (no app em espanhol, "Dog" virava "Perro")
    src = (RAIZ / "static" / "mobile" / "kid_games_mais.js").read_text(encoding="utf-8")
    ingles = re.findall(r"\b(?:en|r): '([^'\\]+)'", src)
    assert "Dog" in ingles and "Brush your teeth" in ingles
    for cod in ("en", "es"):
        assert not [w for w in ingles if _dic(cod).get(w) != w], cod


def test_normaliza_idioma_e_voz():
    assert normalizar_idioma("en-US") == "en" and normalizar_idioma("Español") == "es" and normalizar_idioma("xx") == "pt"
    assert voz_edge_para("pt", "jarvis_antonio") is None
    assert voz_edge_para("en", "jarvis_antonio") == "en-US-GuyNeural"
    assert voz_edge_para("es", "amiga_francisca") == "es-MX-DaliaNeural"
    assert "English" in instrucao_idioma_ia("en")


def test_comandos_de_voz_em_ingles_e_espanhol():
    assert "brilho" in comando_em_portugues("brightness fifty percent", "en")
    assert "jogos" in comando_em_portugues("abrir los juegos", "es")
    assert comando_em_portugues("abrir jogos", "pt") == "abrir jogos"


class _Db:
    def __init__(self):
        self.linhas = {}

    def executar_escrita(self, sql, params=()):
        if sql.startswith("INSERT"):
            self.linhas[(params[0], params[1])] = params[3]

    def consultar_um(self, sql, params=()):
        v = self.linhas.get((params[0], params[1]))
        return {"traducao": v} if v is not None else None


class _Brain:
    name = "Miguel"
    config = {}


def test_traducao_usa_dicionario_memoria_e_ia_so_uma_vez(monkeypatch):
    t = Tradutor(_Db(), _Brain())
    chamadas = []

    def ia_falsa(prompt):
        chamadas.append(prompt)
        return json.dumps(["Hello friend!"])

    monkeypatch.setattr(t, "_chamar_ia", ia_falsa)
    # dicionário fixo (com número e nome)
    assert t.traduzir(["Carregando! Bateria em 18%"], "en") == ["Charging! Battery at 18%"]
    assert t.traduzir(["Pronto, Miguel! Deixei o brilho da tela em 40 por cento."], "en")[0].startswith("Done, Miguel!")
    assert not chamadas
    # IA na primeira vez, memória depois
    assert t.traduzir(["Olá amigo!"], "en") == ["Hello friend!"]
    t._memoria.clear()  # simula reiniciar: vem do banco
    assert t.traduzir(["Olá amigo!"], "en") == ["Hello friend!"]
    assert len(chamadas) == 1
    # português não traduz nada
    assert t.traduzir(["Olá amigo!"], "pt") == ["Olá amigo!"]


def test_sem_ia_devolve_o_original_e_nao_insiste(monkeypatch):
    t = Tradutor(_Db(), _Brain())
    n = []
    monkeypatch.setattr(t, "_chamar_ia", lambda p: n.append(1) or "")
    assert t.traduzir(["Frase nova"], "es") == ["Frase nova"]
    assert t.traduzir(["Outra frase"], "es") == ["Outra frase"]
    assert len(n) == 1  # depois de falhar, espera 2 min antes de tentar de novo


def test_os_dois_apps_usam_o_idioma():
    hud = (RAIZ / "templates" / "hud_jarvis.html").read_text(encoding="utf-8")
    painel = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "/static/i18n/lumi_idioma.js" in hud and "/static/i18n/lumi_idioma.js" in painel
    assert 'id="adm-idioma"' in painel and 'id="adm-child-age"' in painel
    js = (I18N / "lumi_idioma.js").read_text(encoding="utf-8")
    assert "AndroidOS.definirIdioma" in js and "JarvisPaisBridge.definirIdioma" in js
    kids = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
    pais = RAIZ / "deploy" / "android_pais_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "pais"
    assert (kids / "Idioma.java").exists() and (pais / "Idioma.java").exists()
    assert "public void definirIdioma" in (kids / "AndroidBridge.java").read_text(encoding="utf-8")
    assert "public void definirIdioma" in (pais / "MainActivity.java").read_text(encoding="utf-8")
    for f in ("AndroidBridge.java", "MainActivity.java", "CinemaService.java"):
        assert 'new Locale("pt", "BR")' not in (kids / f).read_text(encoding="utf-8"), f


def test_boas_vindas_pergunta_tudo():
    js = (RAIZ / "static" / "mobile" / "boas_vindas.js").read_text(encoding="utf-8")
    for parte in ("passoIdioma", "passoMascote", "passoCor", "passoNome", "passoIdade", "/api/boas-vindas"):
        assert parte in js
    srv = (RAIZ / "run_server.py").read_text(encoding="utf-8")
    assert '@app.route("/api/boas-vindas"' in srv and '@app.route("/api/traduzir"' in srv

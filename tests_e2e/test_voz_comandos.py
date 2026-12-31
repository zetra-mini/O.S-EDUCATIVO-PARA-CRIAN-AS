"""
Pedidos por voz no navegador: cada frase que a ajuda mostra é "dita" de verdade, nos três idiomas, e o efeito conferido.

Nasceu do pedido da família ("noob abrir tal jogo"): mais da metade dos jogos não abria pelo nome e quase nada
funcionava em inglês e espanhol. Aqui também: a ajuda na tela da criança e a aba "Instruções de uso" do Painel.
"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import _api, _ligar_servidor, navegador  # noqa: F401
from test_painel_toque import _celular, _fim

SEM_AVISOS = "#media-time-release-modal,#jarvis-alerta-topo,#routine-alarm-modal{display:none!important}"

# A fala de verdade conta cada frase nova (currentSpeechId); a de teste também, e só anota
ESPIAR_FALA = """() => { window.__falas = []; window.playTone = () => {};
  window.speak = (t, o) => { currentSpeechId++; window.__falas.push(t); if (o && o.onEnd) setTimeout(o.onEnd, 5); }; }"""

# Faz o mesmo caminho do botão Falar: volta ao início, ouve a frase e age
DIZER = """async frase => {
  try { closeModal(false); } catch (e) {}
  KidAppShell.voltarAoInicio();
  await new Promise(r => setTimeout(r, 120));
  window.__falas = [];
  voiceState = 'listening'; pushTranscript = frase;
  await finishVoiceListeningAndProcess();
  await new Promise(r => setTimeout(r, 260));
  const janela = document.getElementById('activity-modal');
  const pagina = [...document.querySelectorAll('.kid-page.open')].map(p => p.id).join(',');
  return { abriu: janela.classList.contains('open') ? document.getElementById('modal-title').textContent.trim() : pagina,
           falas: window.__falas.join(' | '), brilho: Number(localStorage.getItem('lumi_brilho_tela') || 0) };
}"""


@pytest.fixture(scope="module", params=["pt", "en", "es"])
def casa(request):
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4, "idioma": request.param})
        _api(base, "/api/config", {"media_start_time": "00:00", "media_end_time": "23:59", "media_daily_minutes": 60,
                                   "require_book_before_media": False})
        _api(base, "/api/media/bonus", {"minutes": 15})
        yield base, request.param


@pytest.fixture(scope="module")
def casa_pt():
    with _ligar_servidor() as base:
        _api(base, "/api/boas-vindas", {"nome": "Teste", "idade": 4, "idioma": "pt"})
        yield base


def _crianca(navegador, base, largura=393, altura=851):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=True, has_touch=True,
                                reduced_motion="reduce")
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(base + "/")
    pg.wait_for_function("() => window.KidAppShell && window.NobiVoz && typeof finishVoiceListeningAndProcess === 'function'")
    pg.wait_for_timeout(1500)
    pg.add_style_tag(content=SEM_AVISOS)
    pg.evaluate(ESPIAR_FALA)
    return pg


def _dizer(pg, frase):
    return pg.evaluate(DIZER, frase)


# Onde cada pedido da lista tem de chegar
ABRE = {"jogo": "Pescaria", "jogos": "kid-page-jogos", "historias": "Hist", "pintar": "Pint", "loja": "🎁",
        "missoes": "📋", "apps": "📱", "desenho": "📺", "ajuda": "kid-page-ajuda", "tempo": "🌦️"}


def test_todo_pedido_da_ajuda_funciona(casa, navegador):
    base, idioma = casa
    pg = _crianca(navegador, base)
    assert pg.evaluate("NobiVoz.idioma()") == idioma
    pedidos = pg.evaluate("""NobiVoz.doIdioma().map(c => ({ id: c.id,
        frases: [c.frase, ...(c.tambem || [])].map(f => NobiVoz.frase(f, 'Pescaria')) }))""")
    ids = [p["id"] for p in pedidos]
    assert set(ids) >= set(ABRE) | {"horas", "brilho"}, ids
    falhas = []
    for p in pedidos:
        for i, frase in enumerate(p["frases"]):
            r = _dizer(pg, frase)
            if p["id"] in ABRE:
                ok = ABRE[p["id"]] in r["abriu"]
            elif p["id"] == "horas":
                ok = "relógio" in r["falas"]
            elif p["id"] == "brilho":
                ok = r["brilho"] == 100 if i == 0 else (r["brilho"] == 5 if i == 2 else 5 < r["brilho"] < 100)
            else:  # boa noite
                ok = r["falas"].startswith("Boa noite")
            if not ok:
                falhas.append((p["id"], frase, r))
    assert not falhas, falhas
    _fim(pg)


def test_nobi_escrito_de_outro_jeito(casa_pt, navegador):
    pg = _crianca(navegador, casa_pt)
    for frase, onde in [("noob abrir pescaria", "Pescaria"), ("Nobe, abre o xadrez", "Xadrez"),
                        ("no bi abrir jogos", "kid-page-jogos"), ("ei nobi abra a memória", "Memória"),
                        ("jogo das formas", "Formas"), ("quero jogar balão", "Balões"), ("Nobi, ajuda", "kid-page-ajuda")]:
        r = _dizer(pg, frase)
        assert onde in r["abriu"], (frase, r)
    assert _dizer(pg, "noobi brilho 5%")["brilho"] == 5
    _fim(pg)


def test_pergunta_nao_vira_ajuda_nem_jogo(casa_pt, navegador):
    pg = _crianca(navegador, casa_pt)
    for frase in ("me ajuda a amarrar o tênis", "por que o céu é azul?"):
        r = _dizer(pg, frase)
        assert r["abriu"] == "", (frase, r)
    _fim(pg)


# leitura do tempo de mentira: o teste não depende da internet de quem roda
TEMPO = """dados => { const real = window.__fetchReal || (window.__fetchReal = window.fetch);
  window.fetch = (u, o) => String(u).startsWith('/api/clima/atual')
    ? Promise.resolve(new Response(JSON.stringify(dados), { headers: { 'Content-Type': 'application/json' } }))
    : real(u, o); }"""
NA_TELA = """() => [...document.querySelectorAll('.kg-root .kg-big-emoji, .kg-root .kg-word-text, .kg-root .kg-label')]
  .map(e => e.textContent)"""


def test_tempo_por_voz_abre_a_tela_simples(casa_pt, navegador):
    # "como está o clima" virava conversa solta e "temperatura hoje" abria o painel grande do PC
    pg = _crianca(navegador, casa_pt, 360, 740)
    pg.evaluate(TEMPO, {"temperatura": 29.4, "icone": "☀️", "recente": True})
    for frase in ("como está o clima", "Nobi, como está o tempo?", "temperatura hoje", "previsão do tempo",
                  "vai chover?", "tá calor", "clima"):
        r = _dizer(pg, frase)
        assert "O Tempo Hoje" in r["abriu"] and "29 graus" in r["falas"], (frase, r)
        assert "Abrindo" not in r["falas"], (frase, r)  # a tela fala sozinha, sem ninguém por cima
    assert pg.evaluate(NA_TELA)[1:] == ["29°", "Camiseta", "Água"]
    assert pg.evaluate("() => typeof BANCO_DINOSSAUROS === 'undefined'")  # o arquivo das telas grandes nem carrega
    # sem leitura de verdade ele diz isso, e não os 20 graus da reserva
    pg.evaluate(TEMPO, {"temperatura": 20.0, "icone": "⛅", "recente": False})
    r = _dizer(pg, "como está o tempo?")
    assert "Não consegui ver o tempo" in r["falas"] and "20" not in r["falas"], r
    assert pg.evaluate(NA_TELA) == ["🤔", "", "Olhe pela janela"]
    # "tempo de desenho" não é o tempo lá fora, e o jogo Clima continua abrindo pelo nome
    assert "O Tempo Hoje" not in _dizer(pg, "como está o tempo de desenho")["abriu"]
    assert _dizer(pg, "abrir clima")["abriu"] == "⛅ Clima"
    _fim(pg)


def test_todo_jogo_abre_pelo_nome(casa_pt, navegador):
    # os jogos novos de 6 a 12 anos não abrem aos 4: os pais ligam todos aqui para conferir os nomes
    pg = _crianca(navegador, casa_pt)
    novos = pg.evaluate("NOBI_CATEGORIAS.flatMap(c => c.itens).filter(i => i.novo && !/3-5/.test(i.serve)).map(i => i.id)")
    pg.context.close()
    _api(casa_pt, "/api/config", {"jogos_extras": novos})
    pg = _crianca(navegador, casa_pt)
    jogos = pg.evaluate("NOBI_CATEGORIAS.flatMap(c => c.itens).filter(i => !i.fixo).map(i => [i.nome, !!i.avancado])")
    assert len(jogos) >= 56
    falhas = []
    for nome, maiores in jogos:
        r = _dizer(pg, f"abrir {nome}")
        ok = (r["abriu"] == "" and "maiores" in r["falas"]) if maiores else nome in r["abriu"]
        if not ok or "não tenho" in r["falas"]:
            falhas.append((nome, r))
    _api(casa_pt, "/api/config", {"jogos_extras": []})
    assert not falhas, falhas
    _fim(pg)


def test_jogo_guardado_nao_abre_e_o_motivo_e_dito_uma_vez(casa_pt, navegador):
    _api(casa_pt, "/api/config", {"jogos_ocultos": ["kid_pescaria"]})
    try:
        pg = _crianca(navegador, casa_pt)
        for frase, motivo in (("abrir pescaria", "guardado"), ("abrir continhas", "maiores"), ("abrir tabuada", "maiores")):
            r = _dizer(pg, frase)
            assert r["abriu"] == "", (frase, r)
            assert r["falas"].count(motivo) == 1 and "Abrindo" not in r["falas"], (frase, r)
        _fim(pg)
    finally:
        _api(casa_pt, "/api/config", {"jogos_ocultos": []})


def test_ajuda_na_tela_da_crianca(casa_pt, navegador):
    pg = _crianca(navegador, casa_pt, 360, 740)
    # pelo ❓ da tela de Jogos, e o ⬅ volta para ela
    pg.evaluate("KidAppShell.abrirJogos()")
    pg.click(".kid-page-ajuda-btn")
    pg.wait_for_selector("#kid-page-ajuda.open .kid-ajuda-card")
    esperado = pg.evaluate("NobiVoz.doIdioma().filter(c => c.crianca).length")
    cartoes = pg.locator("#kid-page-ajuda .kid-ajuda-card")
    assert cartoes.count() == esperado >= 10
    assert all(cartoes.nth(i).bounding_box()["height"] >= 56 for i in range(esperado))
    pg.evaluate("window.__falas = []")
    cartoes.first.click()
    assert "Toque em Falar e diga: Nobi, abrir " in pg.evaluate("window.__falas.join()")
    # o botão Falar continua à vista, por cima da página
    assert pg.evaluate("""(() => { const b = [...document.querySelectorAll('#kid-tabbar button')].find(x => /Falar/.test(x.textContent));
        const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()""")
    pg.click("#kid-page-ajuda .kid-page-back")
    pg.wait_for_timeout(500)
    assert pg.locator("#kid-page-ajuda.open").count() == 0 and pg.locator("#kid-page-jogos.open").count() == 1
    _fim(pg)


def test_painel_mostra_os_pedidos_e_as_idades(casa_pt, navegador):
    pg = _celular(navegador, casa_pt)
    pg.evaluate("selectMobileAdminTab('instrucoes')")
    pg.wait_for_selector("#pp-voz-lista .pp-pedido", state="visible")
    pedidos = pg.locator("#pp-voz-lista").inner_text()
    assert "“abrir Pescaria”" in pedidos and "“brilho 5%”" in pedidos
    assert pg.locator("#pp-voz-lista .pp-pedido").count() == pg.evaluate("NobiVoz.doIdioma().length")
    assert pg.locator("#pp-idades .pp-faixa.pp-da-crianca").get_attribute("data-faixa") == "3-5"
    faixas = pg.locator("#pp-idades").inner_text()
    assert "3 a 5 anos · idade da criança" in faixas and "Só diversão" in faixas
    nove = pg.locator('#pp-idades .pp-faixa[data-faixa="9-12"]').inner_text()
    assert "Tabuada" in nove and "Ainda não há jogo" not in nove
    assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    # a idade embaixo de cada jogo, no cartão que liga e desliga
    idade = lambda jogo: pg.locator(f'#adm-jogos-lista [data-jogo="{jogo}"] .pp-jogo-idade').text_content()
    assert idade("kid_contar") == "3 a 5 anos"
    assert idade("historias") == "3 a 8 anos"
    assert idade("kid_baloes") == "diversão"
    _fim(pg)

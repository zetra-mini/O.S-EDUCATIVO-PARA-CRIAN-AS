"""
As dicas de design e as leis de UX na tela de verdade (o combinado está em docs/UX.md).

Boa parte nasceu de um defeito visto nas fotos da 6.21.12: setas da Loja espremidas, prêmios sumidos com o celular
deitado, missão "esperando" com o nome escuro no fundo escuro, "1 moedas", código do 2FA cortado no espaço.
"""
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import ESCONDER, _api, _entrar_painel, navegador, servidor  # noqa: F401
from test_painel_toque import _celular, _fim

# Nobi "fala" na hora: guarda o que disse e avisa que terminou
VOZ = "window.__ditas = []; window.speak = (t, o) => { __ditas.push(t); if (o && o.onEnd) setTimeout(o.onEnd, 20); };"
# Quanto o dedo acerta de verdade: do meio para fora, até outro elemento responder
AREA = """(sel) => { const e = [...document.querySelectorAll(sel)].find(x => x.getBoundingClientRect().width > 2); if (!e) return null;
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const bate = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && e.contains(t); };
  const anda = (dx, dy) => { let n = 0; while (n < 200 && bate(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
  return [anda(-1, 0) + anda(1, 0) + 1, anda(0, -1) + anda(0, 1) + 1]; }"""
SE_MEXENDO = "(sel) => document.getAnimations().filter(a => a.effect && a.effect.target === document.querySelector(sel) && !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)).length"


def _crianca(navegador, base, largura=393, altura=851, **mais):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=True, has_touch=True, **mais)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(base + "/")
    pg.wait_for_timeout(2300)
    pg.add_style_tag(content=ESCONDER + "#routine-alarm-modal{display:none!important}")
    # dados novos: sem isto, as boas-vindas voltam a cobrir a tela quando um jogo fecha
    pg.evaluate("if (window.LumiBoasVindas) { LumiBoasVindas.fechar(); LumiBoasVindas.abrir = () => {}; }" + VOZ)
    return pg


@pytest.fixture(scope="module")
def pagina(servidor, navegador):
    """Um celular só para os testes que não mudam nada: abrir o app de novo em cada um demora."""
    pg = _crianca(navegador, servidor)
    yield pg
    pg.context.close()


@pytest.fixture
def crianca(pagina):
    pagina.evaluate("try { closeModal(false); } catch (e) {} KidAppShell.voltarAoInicio(); __ditas.length = 0;")
    pagina.wait_for_timeout(350)
    yield pagina
    assert pagina.erros == [], pagina.erros[:3]


def _abrir(pg, jogo, esperar):
    pg.evaluate(f"acionarJogoMenu('{jogo}')" if jogo.startswith("kid_") else f"KidGames.abrir('{jogo}')")
    pg.wait_for_selector(esperar, timeout=10000)
    pg.wait_for_timeout(450)


def _arrastar(pg, de, dx, no_meio=None):
    """Um dedo de verdade para o lado; `no_meio` olha a tela antes de soltar."""
    c = pg.context.new_cdp_session(pg)
    x, y = de
    c.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
    for k in range(1, 7):
        c.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx * k / 6, "y": y}]})
    pg.wait_for_timeout(60)  # o navegador junta os movimentos do dedo por quadro
    visto = pg.evaluate(no_meio) if no_meio else None
    c.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(420)
    return visto


# --------------------------------------------------------------------------- semelhança, proximidade, carga cognitiva
def test_setas_da_loja_sao_iguais_as_das_outras_telas(crianca):
    pg = crianca
    pg.evaluate("KidAppShell.abrirJogos(); KidAppShell.abrirCategoria('numeros')")
    pg.wait_for_timeout(450)
    tam = "(s) => [...document.querySelectorAll(s)].map(b => Math.round(b.getBoundingClientRect().width))"
    das_categorias = pg.evaluate(tam, ".kid-pager-btn")
    _abrir(pg, "loja", ".kg-produto")
    da_loja = pg.evaluate(tam, ".kg-pager-btn")
    assert len(da_loja) == 2 and da_loja[0] == da_loja[1], da_loja
    assert abs(da_loja[0] - das_categorias[0]) <= 20, (da_loja, das_categorias)
    # o contorno verde de um prêmio não encosta no do lado
    vao = pg.evaluate("(() => { const [a, b] = [...document.querySelectorAll('.kg-produto')].map(p => p.getBoundingClientRect()); return b.left - a.right; })()")
    assert vao >= 10, vao


def test_missoes_cabem_na_tela_e_a_figura_abre_a_brincadeira(crianca):
    pg = crianca
    _abrir(pg, "missoes", ".kg-miss")
    v = pg.evaluate("""(() => { const l = document.querySelector('.kg-miss-lista');
      return { alturas: [...l.querySelectorAll('.kg-miss')].map(m => Math.round(m.getBoundingClientRect().height)), rola: l.scrollHeight - l.clientHeight }; })()""")
    assert len(v["alturas"]) == 5 and max(v["alturas"]) - min(v["alturas"]) <= 4, v
    assert v["rola"] <= 1, "as cinco missões cabem sem rolar"
    figura = pg.locator(".kg-miss-jogo").first
    assert figura.inner_text().replace("\ufe0f", "").endswith("▶")
    pg.locator(".kg-miss-info").first.tap()
    assert pg.evaluate("__ditas.length") >= 2, "tocar no nome lê a missão em voz alta"
    figura.tap()
    pg.wait_for_function("!/Missões/.test(document.getElementById('modal-title').textContent)", timeout=5000)


@pytest.mark.parametrize("largura,altura", [(851, 393), (640, 360)])
def test_loja_com_o_celular_deitado_mostra_os_premios(servidor, navegador, largura, altura):
    pg = _crianca(navegador, servidor, largura, altura)
    _abrir(pg, "loja", ".kg-produto")
    dentro = """([fora, peca]) => [...document.querySelectorAll(fora)].map(c => { const a = c.getBoundingClientRect(), b = c.querySelector(peca).getBoundingClientRect();
      return b.top >= a.top - 1 && b.bottom <= a.bottom + 1 && a.height >= 70; })"""
    assert pg.evaluate(dentro, [".kg-produto", ".kg-produto-fig"]) == [True] * 6
    pedidos = pg.locator(".kg-pedidos-btn").bounding_box()
    assert abs(pedidos["width"] - pedidos["height"]) <= 2, "o botão dos pedidos continua redondo"
    pg.locator(".kg-produto").first.tap()
    pg.wait_for_timeout(450)
    assert pg.evaluate(dentro, [".kg-detalhe", ".kg-detalhe-fig"]) == [True]
    assert pg.evaluate("document.querySelector('.kg-detalhe').getBoundingClientRect().bottom <= document.querySelector('.kg-voltar').getBoundingClientRect().top")
    _fim(pg)


def test_missao_que_espera_os_pais_tem_nome_legivel_e_falta_so_uma(servidor, navegador):
    # sem o service worker: o pg.route não enxerga os pedidos que passam por ele (um escapava na CI)
    pg = _crianca(navegador, servidor, service_workers="block")
    pedidas = []
    # as três primeiras esperam os pais; a quarta já vale
    pg.route("**/api/missoes/cumprir", lambda r: (pedidas.append(1), r.fulfill(status=200, content_type="application/json", body=(
        '{"ok": true, "aguardando_aprovacao": true}' if len(pedidas) < 4 else '{"ok": true, "recompensa": 1}'))))
    _abrir(pg, "missoes", ".kg-miss")
    for _ in range(4):
        pg.locator(".kg-miss-fiz").first.tap()
        pg.wait_for_timeout(1150)
    claro = """(() => { const c = document.querySelector('.kg-miss.esperando'); const n = s => s.match(/[\\d.]+/g).map(Number);
      const l = ([r, g, b]) => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const fundo = n(getComputedStyle(c).backgroundColor), letra = n(getComputedStyle(c.querySelector('b')).color); const [a, b] = [l(fundo), l(letra)].sort((x, y) => y - x);
      return { cheio: fundo.length < 4 || fundo[3] === 1, contraste: (a + 0.05) / (b + 0.05) }; })()"""
    v = pg.evaluate(claro)
    assert v["cheio"] and v["contraste"] >= 4.5, v
    falas = " | ".join(pg.evaluate("__ditas.filter(Boolean)"))
    assert "Falta só uma!" in falas and "Faltam 1" not in falas, falas
    assert "1 moeda!" in falas and "1 moedas" not in falas, falas
    assert pg.locator(".kg-miss-prog .ultima").count() == 1, "a estrela que falta chama a atenção"
    _fim(pg)


# --------------------------------------------------------------------------- Fitts
def test_dedo_de_quatro_anos_acerta_os_botoes(crianca):
    pg = crianca
    area = lambda sel: (sel, pg.evaluate(AREA, sel))
    medidas = [area("#top-coins-badge"), area("#kid-stars-pill"), area("#kid-bateria")]
    pg.evaluate("KidAppShell.abrirJogos(); KidAppShell.abrirCategoria('ler')")
    pg.wait_for_timeout(450)
    medidas.append(area("#kid-cat-screen .kid-page-back"))
    _abrir(pg, "kid_cores", ".kg-opt")
    medidas += [area("#btn-modal-back"), area(".kg-repeat")]
    _abrir(pg, "liga_pontos", ".kb-ponto")
    medidas.append(area(".kb-ponto"))
    pequenos = [m for m in medidas if not m[1] or min(m[1]) < 56]
    assert not pequenos, pequenos


# --------------------------------------------------------------------------- página que acompanha o dedo
def test_dedo_troca_a_pagina_e_na_ultima_ela_estica_e_volta(crianca):
    pg = crianca
    pg.evaluate("KidAppShell.abrirJogos(); KidAppShell.abrirCategoria('numeros')")
    pg.wait_for_timeout(450)
    onde = "[...document.querySelectorAll('#kid-cat-pager .kid-pager-dots span')].findIndex(s => s.classList.contains('on'))"
    andou = "new DOMMatrix(getComputedStyle(document.getElementById('kid-cat-list')).transform).e"
    paginas = pg.evaluate("document.querySelectorAll('#kid-cat-pager .kid-pager-dots span').length")
    assert paginas >= 2 and pg.evaluate(onde) == 0
    assert abs(_arrastar(pg, (300, 420), -150, andou) + 150) <= 2, "a página vai junto com o dedo"
    assert pg.evaluate(onde) == 1
    for _ in range(paginas - 2):
        _arrastar(pg, (300, 420), -150)
    esticou = _arrastar(pg, (300, 420), -150, andou)
    assert -110 < esticou < -20, f"na última página ela resiste ({esticou})"
    assert pg.evaluate(onde) == paginas - 1 and pg.evaluate(andou) == 0, "e volta para o lugar"
    # toque curto continua abrindo o jogo
    pg.locator("#kid-cat-list .kid-act-card").first.tap()
    pg.wait_for_function("getComputedStyle(document.getElementById('activity-modal')).display !== 'none'", timeout=5000)


def test_dedo_troca_a_pagina_na_loja_e_nos_livros(crianca):
    pg = crianca
    _abrir(pg, "loja", ".kg-produto")
    primeiro = pg.evaluate("document.querySelector('.kg-produto').getAttribute('aria-label')")
    _arrastar(pg, (300, 420), -160)
    assert pg.evaluate("document.querySelector('.kg-produto').getAttribute('aria-label')") != primeiro
    _arrastar(pg, (90, 420), 160)
    assert pg.evaluate("document.querySelector('.kg-produto').getAttribute('aria-label')") == primeiro
    _abrir(pg, "historias", ".kh-livro")
    capa = pg.evaluate("document.querySelector('.kh-livro').getAttribute('aria-label')")
    _arrastar(pg, (300, 420), -160)
    assert pg.evaluate("document.querySelector('.kh-livro').getAttribute('aria-label')") != capa
    _arrastar(pg, (90, 420), 160)
    assert pg.evaluate("document.querySelector('.kh-livro').getAttribute('aria-label')") == capa


# --------------------------------------------------------------------------- Zeigarnik: o que ficou pela metade chama de volta
def test_historia_pela_metade_volta_na_pagina_certa(servidor, navegador):
    pg = _crianca(navegador, servidor)
    comecos = []
    pg.on("request", lambda r: comecos.append(r.post_data_json) if r.url.endswith("/api/book-started") else None)
    _abrir(pg, "historias", ".kh-livro")
    assert pg.locator(".kh-marca").count() == 0
    pg.locator(".kh-livro").first.tap()
    pronta = "!document.querySelector('.kh-prox').classList.contains('kh-travado')"
    pg.wait_for_selector(".kh-prox")
    pg.wait_for_function(pronta, timeout=30000)
    pg.locator(".kh-prox").tap()
    pg.wait_for_timeout(500)
    pg.locator("#btn-modal-back").tap()
    pg.wait_for_selector(".kh-marca", timeout=8000)
    assert pg.locator(".kh-marca").count() == 1
    total = comecos[0]["paginas"]
    largura = pg.evaluate("parseInt(document.querySelector('.kh-andou i').style.width, 10)")
    assert largura == round(100 / total)
    assert "fitinha" in pg.evaluate("__ditas[__ditas.length - 1]")
    # marcador de ontem não vale: a história que libera o desenho de hoje é ouvida inteira hoje
    guardado = pg.evaluate("localStorage.getItem('jk_marcador_livros')")
    pg.evaluate("t => localStorage.setItem('jk_marcador_livros', t.replace(/\"dia\":\"[^\"]+\"/, '\"dia\":\"2020-01-01\"'))", guardado)
    _abrir(pg, "historias", ".kh-livro")
    assert pg.locator(".kh-marca").count() == 0
    pg.evaluate("t => localStorage.setItem('jk_marcador_livros', t)", guardado)
    _abrir(pg, "historias", ".kh-marca")
    # a barrinha não cobre o nome do livro
    assert pg.evaluate("document.querySelector('.kh-andou').getBoundingClientRect().bottom <= document.querySelector('.kh-livro .kh-nome').getBoundingClientRect().top")
    pg.locator(".kh-livro", has=pg.locator(".kh-marca")).tap()
    pg.wait_for_selector(".kh-progresso", timeout=8000)
    assert pg.get_attribute(".kh-progresso", "aria-label").startswith("Página 2 de")
    pg.wait_for_timeout(400)
    assert "Vamos continuar de onde paramos!" in pg.evaluate("__ditas")
    assert comecos[-1] == {"book_id": comecos[0]["book_id"], "paginas": total - 1}, "o servidor espera só o que falta ouvir"
    # a página nova continua travada até ouvir, e o fim da história tira a fitinha
    assert pg.evaluate("document.querySelector('.kh-prox').classList.contains('kh-travado')")
    for _ in range(total - 1):
        pg.wait_for_function(pronta, timeout=30000)
        pg.locator(".kh-prox").tap()
        pg.wait_for_timeout(350)
    pg.wait_for_selector(".kg-end", timeout=8000)
    assert pg.evaluate("localStorage.getItem('jk_marcador_livros')") == "{}"
    _fim(pg)


# --------------------------------------------------------------------------- pulo, troca de ícone, foco
def test_selo_pula_quando_o_numero_muda_e_o_icone_troca_sem_deixar_resto(crianca):
    pg = crianca
    pg.wait_for_function("performance.now() > 7000", timeout=9000)
    pg.evaluate("window.__sincronizar = sincronizarEstadoTempoRealHud; sincronizarEstadoTempoRealHud = () => {}")
    pg.wait_for_timeout(500)
    assert pg.evaluate(SE_MEXENDO, "#top-coins-badge") == 0
    pg.evaluate("document.getElementById('pote-fichas-val').textContent = '99'")
    pg.wait_for_timeout(60)
    assert pg.evaluate(SE_MEXENDO, "#top-coins-badge") == 1
    pg.evaluate("document.getElementById('pote-fichas-val').textContent = '99'")  # o mesmo número não pula de novo
    pg.wait_for_timeout(500)
    assert pg.evaluate(SE_MEXENDO, "#top-coins-badge") == 0
    filhos = "document.getElementById('hero-talk-icon').parentNode.childElementCount"
    antes = pg.evaluate(filhos)
    pg.evaluate("document.getElementById('hero-talk-icon').textContent = '🛑'")
    pg.wait_for_timeout(50)
    assert pg.evaluate(filhos) == antes + 1, "o ícone velho ainda está saindo"
    pg.evaluate("for (const e of ['🧠', '🔊', '🛑', '🎙️']) document.getElementById('hero-talk-icon').textContent = e")
    pg.wait_for_timeout(500)
    assert pg.evaluate(filhos) == antes and pg.evaluate("document.getElementById('hero-talk-icon').textContent") == "🎙️"
    pg.evaluate("sincronizarEstadoTempoRealHud = window.__sincronizar")


def test_acertou_so_a_resposta_certa_fica_acesa(crianca):
    pg = crianca
    _abrir(pg, "kid_cores", ".kg-opt")
    acesas = "[...document.querySelectorAll('.kg-opt')].filter(o => +getComputedStyle(o).opacity > 0.9).length"
    n = pg.locator(".kg-opt").count()
    assert pg.evaluate(acesas) == n
    for i in range(n):
        pg.locator(".kg-opt").nth(i).tap(force=True)
        pg.wait_for_timeout(520)
        if pg.locator(".kg-ok").count():
            break
    assert pg.evaluate(acesas) == 1 and pg.locator(".kg-ok").count() == 1
    pg.wait_for_function("!document.querySelector('.kg-ok')", timeout=8000)
    assert pg.evaluate(acesas) == n, "na pergunta seguinte todas voltam"


def test_quem_pediu_menos_movimento_nao_ve_efeito_nenhum(servidor, navegador):
    pg = _crianca(navegador, servidor, reduced_motion="reduce")
    pg.wait_for_function("performance.now() > 7000", timeout=9000)
    pg.evaluate("document.getElementById('pote-fichas-val').textContent = '77'; document.getElementById('hero-talk-icon').textContent = '🛑'")
    pg.wait_for_timeout(60)
    assert pg.evaluate("document.getAnimations().filter(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)).length") == 0
    pg.evaluate("KidAppShell.abrirJogos(); KidAppShell.abrirCategoria('numeros')")
    pg.wait_for_timeout(450)
    onde = "[...document.querySelectorAll('#kid-cat-pager .kid-pager-dots span')].findIndex(s => s.classList.contains('on'))"
    parada = _arrastar(pg, (300, 420), -150, "document.getElementById('kid-cat-list').style.transform")
    assert parada == "" and pg.evaluate(onde) == 1, "a página troca do mesmo jeito, só que sem correr"
    _fim(pg)


# --------------------------------------------------------------------------- voltar e Loja
@pytest.mark.parametrize("tela", ["jogos", "loja"])
def test_dois_toques_na_seta_so_voltam(crianca, tela):
    """O 2º toque caía nas moedas, que aparecem no lugar da seta, e a Loja abria sozinha."""
    pg = crianca
    loja_aberta = "/Loja/.test((document.getElementById('modal-title') || {}).textContent || '') && document.getElementById('modal-title').offsetParent !== null"
    centro = lambda c: (c["x"] + c["width"] / 2, c["y"] + c["height"] / 2)  # noqa: E731
    moedas = centro(pg.locator("#top-coins-badge").bounding_box())
    for intervalo in (100, 250):
        if tela == "jogos":
            pg.evaluate("KidAppShell.abrirJogos()")
            pg.wait_for_timeout(600)
        else:
            _abrir(pg, "loja", ".kg-produto")
        x, y = centro(pg.locator("#kid-page-jogos .kid-page-back" if tela == "jogos" else "#btn-modal-back").bounding_box())
        pg.touchscreen.tap(x, y)
        pg.wait_for_timeout(intervalo)
        pg.touchscreen.tap(x, y)
        pg.wait_for_timeout(900)
        assert not pg.evaluate(loja_aberta), (tela, intervalo)
    # passou meio segundo: as moedas respondem na hora
    pg.touchscreen.tap(*moedas)
    pg.wait_for_function(loja_aberta, timeout=4000)


def test_dois_toques_na_seta_dos_recados_so_voltam(servidor, navegador):
    """Com os recados ligados, é o 💌 que fica no lugar da seta."""
    _api(servidor, "/api/admin/familia/recados", {"ligados": True})
    try:
        pg = _crianca(navegador, servidor)
        carta = pg.locator("#kid-familia-btn")
        carta.wait_for(state="visible", timeout=9000)
        carta.tap()
        pg.wait_for_timeout(500)
        c = pg.locator("#kid-familia .kf-voltar").bounding_box()
        for _ in range(2):
            pg.touchscreen.tap(c["x"] + c["width"] / 2, c["y"] + c["height"] / 2)
            pg.wait_for_timeout(200)
        pg.wait_for_timeout(700)
        assert pg.locator("#kid-familia.aberta").count() == 0, "os recados abriram de novo sozinhos"
        carta.tap()
        pg.wait_for_selector("#kid-familia.aberta", timeout=3000)
        _fim(pg)
    finally:
        _api(servidor, "/api/admin/familia/recados", {"ligados": False})


def test_loja_sem_conexao_mostra_as_mesmas_moedas_do_topo(servidor, navegador):
    pg = _crianca(navegador, servidor, service_workers="block")
    pg.evaluate("window.sincronizarEstadoTempoRealHud = () => {}")  # a atualização de 6 s não troca o número no meio
    pg.wait_for_timeout(500)
    pg.evaluate("document.getElementById('pote-fichas-val').textContent = '37'")
    pg.route(re.compile(r"/api/(fichas|pet|familia)/"), lambda r: r.abort())
    _abrir(pg, "loja", ".kg-acordando")
    assert pg.inner_text(".kg-moedas b") == "37", "a criança não pode achar que perdeu as moedas"
    _fim(pg)


# --------------------------------------------------------------------------- Painel dos Pais
def test_painel_aceita_do_jeito_que_a_pessoa_escreve(servidor, navegador):
    pg = _celular(navegador, servidor)
    # o autenticador mostra "123 456": colado com o espaço, o último número não pode sumir
    assert pg.evaluate("[...document.querySelectorAll('#gate-2fa-input, #adm-2fa-codigo')].map(c => c.maxLength >= 7)") == [True, True]
    ficou = """(t) => { const c = document.getElementById('adm-loja-link'); c.value = t; c.dispatchEvent(new Event('change', { bubbles: true })); return [c.value, c.checkValidity()]; }"""
    assert pg.evaluate(ficou, " www.lojadebrinquedos.com.br/carrinho ") == ["https://www.lojadebrinquedos.com.br/carrinho", True]
    assert pg.evaluate(ficou, "192.168.0.10:3000/enviar") == ["http://192.168.0.10:3000/enviar", True]
    assert pg.evaluate(ficou, "http://loja.com/a") == ["http://loja.com/a", True]
    assert pg.evaluate(ficou, "") == ["", True]
    # Von Restorff: um botão em destaque só
    assert pg.evaluate("[...document.querySelectorAll('#adm-whatsapp-resumo-card .btn-primary')].map(b => b.textContent.trim())") == ["📋 Resumo de hoje"]
    _fim(pg)


def test_botao_do_painel_pula_so_quando_deu_certo(servidor, navegador):
    pg = _celular(navegador, servidor)
    resposta = {"corpo": '{"ok": false, "erro": "Não deu"}'}
    pg.route("**/api/remote/pause", lambda r: r.fulfill(status=200, content_type="application/json", body=resposta["corpo"]))
    botao = pg.locator("#btn-pause-toggle")
    botao.tap()
    pg.wait_for_timeout(150)
    assert pg.evaluate(SE_MEXENDO, "#btn-pause-toggle") == 0, "não deu certo: nada de comemorar"
    resposta["corpo"] = '{"ok": true, "paused": false}'
    pg.wait_for_timeout(400)
    botao.tap()
    pg.wait_for_function("(" + SE_MEXENDO + ")('#btn-pause-toggle') === 1", timeout=2000)
    _fim(pg)


def test_politica_e_termos_abrem_e_tem_como_voltar(servidor, navegador):
    pg = _celular(navegador, servidor)
    for nome, caminho in (("Política de privacidade", "/privacidade"), ("Termos de uso", "/termos")):
        pg.evaluate("PainelApp.abrirTela('privacidade')")
        pg.wait_for_timeout(500)
        pg.locator("[data-ajuda=privacidade] a", has_text=nome).tap()
        pg.wait_for_url("**" + caminho, timeout=5000)
        pg.locator("#voltar").tap()
        pg.wait_for_url("**/pais*", timeout=5000)
        pg.wait_for_timeout(900)
        _entrar_painel(pg)
    # quem abriu a política direto pelo endereço não vê um botão que não leva a lugar nenhum
    direto = pg.context.new_page()
    direto.goto(servidor + "/privacidade")
    assert direto.locator("#voltar").is_visible() == (direto.evaluate("history.length") > 1)
    _fim(pg)


def test_telas_abrem_rapido_e_com_um_movimento_so(crianca):
    """O vídeo do celular da criança: abrir Jogos levava mais de meio segundo, com a tela meio apagada."""
    pg = crianca
    abrir = """(sel) => { document.querySelector(sel.gatilho).click();
      return document.getElementById(sel.pagina).getAnimations()
        .map(a => ({ css: a instanceof CSSTransition, ms: a.effect.getTiming().duration, opacidade: +a.effect.getKeyframes()[0].opacity })); }"""
    for gatilho, pagina in (('#kid-tabbar [data-tab="jogos"]', "kid-page-jogos"), ("#kid-cat-grid [data-cat]", "kid-cat-screen")):
        anim = pg.evaluate(abrir, {"gatilho": gatilho, "pagina": pagina})
        assert [a["css"] for a in anim] == [False], (pagina, "sem o deslize escondido por baixo", anim)
        assert anim[0]["ms"] <= 150 and anim[0]["opacidade"] >= 0.8, (pagina, anim)
        pg.wait_for_timeout(300)
    for pagina in ("kid-page-jogos", "kid-cat-screen"):
        duracao = pg.evaluate("p => getComputedStyle(document.getElementById(p)).transitionDuration", pagina)
        assert all(float(d.strip(" s")) <= 0.15 for d in duracao.split(",")), (pagina, duracao)

"""
Painel dos Pais no celular: toque, gestos, busca e lista de apps.

Cada teste nasceu de um defeito visto com o Painel aberto (versões 6.21.8 a 6.21.12): toque perdido no "+",
topo tremendo, gesto trocando a tela por baixo de uma pergunta, busca que não achava, convite com o endereço da casa.
"""
import re
import shutil
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_fumaca import RAIZ, _api, _entrar_painel, navegador, servidor  # noqa: F401


def _celular(navegador, base, largura=390, altura=844, entrar=True, antes="", **mais):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, is_mobile=True, has_touch=True, **mais)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    if antes:
        pg.add_init_script(antes)
    pg.goto(base + "/pais")
    pg.wait_for_timeout(900)
    if entrar:
        _entrar_painel(pg)
    return pg


def _deslizar(pg, de, ate):
    """Um dedo de verdade: encosta, anda em passos e solta."""
    c = pg.context.new_cdp_session(pg)
    ponto = lambda x, y: [{"x": x, "y": y}]
    c.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": ponto(*de)})
    for k in range(1, 6):
        c.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": ponto(
            de[0] + (ate[0] - de[0]) * k / 5, de[1] + (ate[1] - de[1]) * k / 5)})
    c.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(450)


def _segurar(pg, x, y, ms):
    c = pg.context.new_cdp_session(pg)
    c.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
    pg.wait_for_timeout(ms)
    c.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(500)


def _estado(pg):
    return pg.evaluate("PainelApp.estado()")


def _fim(pg):
    assert pg.erros == [], pg.erros[:3]
    pg.context.close()


# --------------------------------------------------------------------------- toque
def test_toques_rapidos_no_mais_contam_todos(servidor, navegador):
    pg = _celular(navegador, servidor)
    pg.evaluate("PainelApp.irParaAba('midia')")
    pg.wait_for_timeout(300)
    pg.evaluate("PainelApp.abrirTela('desenhos')")
    pg.wait_for_timeout(600)
    mais = pg.locator("[onclick=\"mudarNumero('adm-daily-mins', 5, 5, 240)\"]")
    mais.scroll_into_view_if_needed()
    antes = int(pg.input_value("#adm-daily-mins"))
    c = mais.bounding_box()
    for _ in range(4):
        pg.touchscreen.tap(c["x"] + c["width"] / 2, c["y"] + c["height"] / 2)
        pg.wait_for_timeout(90)
    assert int(pg.input_value("#adm-daily-mins")) == antes + 20
    _fim(pg)


def test_botao_que_pediu_espera_a_resposta_e_mostra_que_esta_trabalhando(servidor, navegador):
    pg = _celular(navegador, servidor)
    pedidos = []

    def demorar(rota):
        pedidos.append(rota.request.url)
        pg.wait_for_timeout(1200)
        rota.fulfill(status=200, content_type="application/json", body='{"ok": true}')

    pg.route("**/api/remote/alarme", demorar)
    pg.evaluate("PainelApp.abrirTela('chamar')")
    pg.wait_for_timeout(400)
    pg.fill("#txt-alarme-custom", "Vem lanchar!")
    # dois toques seguidos: um pedido só; passando de 400 ms o botão e a linha de cima mostram que está trabalhando
    pg.evaluate("""() => {
      const b = [...document.querySelectorAll('[data-ajuda="chamar"] .btn')].find(x => /Chamar agora/.test(x.textContent));
      window.__b = b; window.__visto = [];
      const olhar = () => window.__visto.push([b.classList.contains('pp-ocupado'), document.getElementById('pp-carregando-global').classList.contains('ativo')]);
      setTimeout(olhar, 150); setTimeout(olhar, 700);
      b.click(); setTimeout(() => b.click(), 60);
    }""")
    pg.wait_for_timeout(2200)
    assert len(pedidos) == 1, pedidos
    assert pg.evaluate("window.__visto") == [[False, False], [True, True]]
    assert not pg.evaluate("window.__b.classList.contains('pp-ocupado')")
    assert not pg.evaluate("document.getElementById('pp-carregando-global').classList.contains('ativo')")
    _fim(pg)


def test_pergunta_diz_o_que_o_botao_faz(servidor, navegador):
    """O leitor de tela tem que ler "Apagar", não "Confirmar"."""
    pg = _celular(navegador, servidor)
    pg.evaluate("void perguntarPais({ titulo: 'Apagar o desenho?', sim: 'Apagar', nao: 'Voltar', perigo: true })")
    pg.wait_for_selector(".pp-folha")
    assert pg.get_by_role("button", name="Apagar", exact=True).count() == 1
    assert pg.locator(".pp-folha .btn[aria-label]").count() == 0
    _fim(pg)


# --------------------------------------------------------------------------- gestos
def test_deslizar_troca_de_aba_so_na_pagina(servidor, navegador):
    pg = _celular(navegador, servidor, entrar=False)
    if pg.locator("#gate-pin-input").is_visible():  # na tela do PIN o gesto não faz nada
        _deslizar(pg, (320, 300), (90, 305))
        assert _estado(pg)["aba"] == "status"
    _entrar_painel(pg)
    _deslizar(pg, (320, 420), (90, 425))
    assert _estado(pg)["aba"] == "missoes"
    _deslizar(pg, (90, 420), (320, 425))
    assert _estado(pg)["aba"] == "status"
    # passou da primeira: a página só estica e volta
    pg.evaluate("window.__esticou = 0; document.addEventListener('animationstart', e => { if (e.animationName === 'ppEstica') window.__esticou++; })")
    _deslizar(pg, (90, 420), (320, 425))
    assert _estado(pg)["aba"] == "status" and pg.evaluate("window.__esticou") == 1
    # por cima de uma pergunta, nada muda embaixo
    pg.evaluate("window.__resp = 'esperando'; void perguntarPais({ titulo: 'Acabar o desenho?' }).then(r => { window.__resp = r; })")
    pg.wait_for_selector(".pp-folha")
    _deslizar(pg, (320, 420), (90, 425))
    assert _estado(pg)["aba"] == "status" and pg.locator(".pp-folha").count() == 1
    assert pg.evaluate("window.__resp") == "esperando"
    pg.locator(".pp-folha .btn").last.click()
    pg.wait_for_timeout(500)
    # lista que rola de lado (ideias de produto) continua rolando, sem trocar de tela
    pg.evaluate("PainelApp.irParaAba('tesouros')")
    pg.wait_for_timeout(500)
    pg.evaluate("novoProdutoLoja()")
    pg.wait_for_timeout(600)
    c = pg.locator("#adm-loja-ideias").bounding_box()
    _deslizar(pg, (20, c["y"] + c["height"] / 2), (250, c["y"] + c["height"] / 2))
    assert _estado(pg)["tela"] == "novo_produto"
    # da borda, fora da lista, é o mesmo que a seta
    _deslizar(pg, (12, 60), (200, 64))
    assert _estado(pg)["tela"] == "" and _estado(pg)["aba"] == "tesouros"
    _fim(pg)


def test_segurar_a_barra_abre_atalhos_que_funcionam(servidor, navegador):
    pg = _celular(navegador, servidor)
    c = pg.locator(".mobile-nav-btn").nth(1).bounding_box()
    x, y = c["x"] + c["width"] / 2, c["y"] + c["height"] / 2
    for ms in (480, 900):
        _segurar(pg, x, y, ms)
        textos = pg.locator(".pp-menu-op").all_inner_texts()
        assert len(textos) == 4, f"segurando {ms} ms: {textos}"
        assert _estado(pg)["aba"] == "status"  # soltar o dedo não trocou de aba nem fechou o menu
        pg.locator(".pp-folha .btn").last.click()
        pg.wait_for_timeout(500)
        assert pg.locator(".pp-folha").count() == 0
    _segurar(pg, x, y, 600)
    with pg.expect_request("**/api/media/bonus"):
        pg.locator(".pp-menu-op", has_text="+15 min").click()
    pg.wait_for_timeout(500)
    # um toque normal continua só trocando de aba
    pg.touchscreen.tap(x, y)
    pg.wait_for_timeout(500)
    assert _estado(pg)["aba"] == "missoes" and pg.locator(".pp-folha").count() == 0
    _fim(pg)


def test_topo_encolhe_sem_tremer(servidor, navegador):
    pg = _celular(navegador, servidor)
    serie = pg.evaluate("""async () => {
      const esperar = ms => new Promise(f => setTimeout(f, ms));
      const alvo = document.querySelector('#pane-status > .card'), H = document.documentElement, r = [];
      const medir = () => r.push([Math.round(alvo.getBoundingClientRect().top + scrollY), H.classList.contains('pp-rolou')]);
      for (const passo of [3, -3]) for (let i = 0; i < 16; i++) { scrollBy(0, passo); await esperar(70); medir(); }
      return r; }""")
    lugares = {s[0] for s in serie}
    assert max(lugares) - min(lugares) <= 1, serie  # o que está embaixo não sai do lugar
    trocas = sum(1 for a, b in zip(serie, serie[1:]) if a[1] != b[1])
    assert trocas == 2, serie  # encolhe uma vez descendo e volta uma vez subindo
    _fim(pg)


def test_deitado_a_barra_cabe_na_tela(servidor, navegador):
    for largura, altura in ((844, 390), (640, 320)):
        pg = _celular(navegador, servidor, largura, altura)
        m = pg.evaluate("""() => { const n = document.querySelector('.mobile-bottom-nav').getBoundingClientRect();
          const bts = [...document.querySelectorAll('.mobile-nav-btn')].map(b => b.getBoundingClientRect());
          return { l: n.left, t: n.top, r: n.right, b: n.bottom, alto: innerHeight, dentro: bts.every(b => b.top >= n.top && b.bottom <= n.bottom),
                   conteudo: Math.min(...[...document.querySelectorAll('#pane-status > *')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect().left)) }; }""")
        assert m["l"] >= 0 and m["t"] >= 6 and m["b"] <= m["alto"] - 6 and m["dentro"], m
        assert m["r"] <= m["conteudo"], m
        _fim(pg)


def test_quem_pediu_menos_movimento_nao_ve_animacao(servidor, navegador):
    pg = _celular(navegador, servidor, reduced_motion="reduce")
    demora = pg.evaluate("""() => [...document.querySelectorAll('.mobile-nav-btn.active .pp-nav-ico, .pp-skeleton, .btn, header')].map(e => {
      const c = getComputedStyle(e); return Math.max(...(c.animationDuration + ',' + c.transitionDuration).split(',').map(parseFloat)); })""")
    assert demora and max(demora) < 0.001, demora
    _fim(pg)


# --------------------------------------------------------------------------- busca
def test_busca_acha_do_jeito_que_a_pessoa_escreve_e_abre_a_tela(servidor, navegador):
    pg = _celular(navegador, servidor, entrar=False)
    if pg.locator("#gate-pin-input").is_visible():
        pg.evaluate("abrirBuscaGlobalPais()")
        assert pg.locator("#pp-busca-global-folha").count() == 0  # antes do PIN, nada
    _entrar_painel(pg)
    pg.click("#pp-btn-busca-global")
    pg.wait_for_selector("#pp-busca-global-inp")
    assert pg.locator(".pp-busca-item").count() == 5  # as mais usadas (no celular são 6: tem o brilho da tela)

    def achar(texto):
        pg.fill("#pp-busca-global-inp", texto)
        pg.wait_for_timeout(260)
        return pg.locator(".pp-busca-item b").all_inner_texts()

    assert "Missões" in achar("missao")
    assert achar("familia")[0] == "Família de longe"
    assert "Em casa (mesmo Wi-Fi)" in achar("wifi") and "Em casa (mesmo Wi-Fi)" in achar("wi-fi")
    assert "Desenhos" in achar("youtube")
    assert "Bichinho e cores" in achar("cores bichinho")
    assert achar("xyzxyz") == [] and pg.locator("#pp-busca-global-res .pp-vazio-box").is_visible()
    assert achar("pin")[0] == "PIN dos pais" and achar("senha")
    # o Voltar do celular fecha só a busca
    pg.go_back()
    pg.wait_for_timeout(400)
    assert pg.locator("#pp-busca-global-folha").count() == 0 and _estado(pg)["aba"] == "status"
    # tocar no resultado abre a tela certa, e o Voltar volta para onde estava
    pg.click("#pp-btn-busca-global")
    achar("pin")
    pg.locator(".pp-busca-item").first.click()
    pg.wait_for_timeout(700)
    assert _estado(pg)["tela"] == "pin" and pg.locator("#adm-pin-novo, [data-ajuda='pin'] input").first.is_visible()
    pg.go_back()
    pg.wait_for_timeout(500)
    assert _estado(pg)["tela"] == "" and _estado(pg)["aba"] == "status"
    _fim(pg)


def test_busca_so_mostra_o_que_existe_no_aparelho_e_acha_apps(servidor, navegador):
    _api(servidor, "/api/admin/apps/catalogo_local", {"apps": [
        {"pacote": "com.exemplo.pintar", "nome": "Pintar Bichos", "sistema": False},
        {"pacote": "com.exemplo.musica", "nome": "Música Fácil", "sistema": False}]})
    pg = _celular(navegador, servidor)

    def achar(texto):
        if pg.locator("#pp-busca-global-inp").count() == 0:
            pg.click("#pp-btn-busca-global")
        pg.fill("#pp-busca-global-inp", texto)
        pg.wait_for_timeout(260)
        return pg.locator(".pp-busca-item b").all_inner_texts()

    so_pc, so_celular = (pg.evaluate("""c => [...document.querySelectorAll('.tab-pane .card.' + c + '[data-ajuda] .card-title')]
        .map(t => t.textContent.trim().replace(/^\\S+\\s/, ''))""", c) for c in ("pp-so-pc", "pp-so-android"))
    assert so_pc and so_celular
    for android, tem, nao_tem in ((False, so_pc, so_celular), (True, so_celular, so_pc)):
        pg.evaluate("a => document.body.classList.toggle('modo-dispositivo-android', a)", android)
        for nome in tem:
            assert nome in achar(nome), (android, nome)
        for nome in nao_tem:
            assert nome not in achar(nome), (android, nome)
        pg.locator("#pp-busca-global-folha .pp-fechar").click()
        pg.wait_for_timeout(300)
    pg.click("#pp-btn-busca-global")
    pg.wait_for_timeout(700)
    pg.fill("#pp-busca-global-inp", "musica facil")
    pg.wait_for_timeout(400)
    pg.locator(".pp-busca-item", has_text="Música Fácil").click()
    pg.wait_for_timeout(600)
    assert "Música Fácil" in pg.inner_text(".pp-folha") and pg.locator(".pp-menu-op").count() >= 2
    _fim(pg)


# --------------------------------------------------------------------------- cada aparelho vê só o que é dele
SO_DO_PC = ("Este aparelho", "Wi-Fi do aparelho", "Volume do aparelho", "Manutenção e desligar")


def _texto_da_aba(pg, aba):
    pg.evaluate("a => PainelApp.irParaAba(a)", aba)
    pg.wait_for_timeout(350)
    return pg.inner_text("#pane-" + aba)


def test_no_celular_nao_aparece_o_que_e_do_computador(servidor, navegador, tmp_path):
    """Sem conexão, o Painel do celular mostrava Wi-Fi, volume e desligar "do computador" e escondia o brilho do celular."""
    gradle = (RAIZ / "deploy" / "android_app" / "app" / "build.gradle").read_text(encoding="utf-8")
    tarefa = gradle.split('tasks.register("copiarPainelDosPais", Copy) {')[1].split("}")[0]
    for origem in re.findall(r'from file\("\.\./\.\./\.\./([^"]+)"\)', tarefa):
        shutil.copy2(RAIZ / origem, tmp_path / Path(origem).name)
    ctx = navegador.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    sem_conexao = ctx.new_page()
    sem_conexao.add_init_script("window.AndroidOS = { temPinDosPais: () => true, conferirPinDosPais: p => p === '4826' };")
    sem_conexao.goto((tmp_path / "painel_pais.html").as_uri())
    sem_conexao.wait_for_timeout(900)
    sem_conexao.fill("#gate-pin-input", "4826")
    sem_conexao.click("#btn-gate-entrar")
    sem_conexao.wait_for_timeout(900)

    def como_android(rota):
        rota.fulfill(json={**rota.fetch().json(), "dispositivo": "android"})

    no_celular = _celular(navegador, servidor, entrar=False)
    no_celular.route("**/api/sync/info", como_android)
    no_celular.reload()
    no_celular.wait_for_timeout(900)
    _entrar_painel(no_celular)

    for quando, pg in (("sem conexão", sem_conexao), ("com o Nobi", no_celular)):
        seguranca = _texto_da_aba(pg, "hardware")
        assert "PIN dos pais" in seguranca and not [t for t in SO_DO_PC if t in seguranca], (quando, seguranca)
        assert "Brilho da tela" in _texto_da_aba(pg, "midia"), quando
        assert pg.evaluate("getComputedStyle(document.getElementById('adm-yt-url').closest('.pp-bloco')).display") == "none", quando
    ctx.close()
    _fim(no_celular)

    no_pc = _celular(navegador, servidor)
    seguranca = _texto_da_aba(no_pc, "hardware")
    assert all(t in seguranca for t in SO_DO_PC), seguranca
    assert "Brilho da tela" not in _texto_da_aba(no_pc, "midia")
    _fim(no_pc)


# --------------------------------------------------------------------------- convite
def test_indicar_nunca_leva_o_endereco_da_casa(servidor, navegador):
    pg = _celular(navegador, servidor, antes="""
      window.__mandou = []; window.__desistir = false;
      navigator.share = d => { window.__mandou.push(d); return window.__desistir ? Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })) : Promise.resolve(); };""")
    pg.evaluate("abrirIndicacaoPais()")
    convite = pg.evaluate("JSON.stringify(window.__mandou)")
    assert "github.com/zetra-mini" in convite
    assert pg.evaluate("location.host") not in convite and "/indicar" not in convite
    pg.evaluate("window.__desistir = true; abrirIndicacaoPais()")
    pg.wait_for_timeout(400)
    assert pg.locator(".pp-folha").count() == 0 and pg.url.endswith("/pais")  # desistiu: nada abre
    # aparelho sem "compartilhar": WhatsApp ou copiar
    pg.evaluate("navigator.share = undefined; window.__link = ''; window.open = u => { window.__link = u; }; abrirIndicacaoPais()")
    pg.wait_for_selector(".pp-menu-op")
    pg.locator(".pp-menu-op", has_text="WhatsApp").click()
    pg.wait_for_timeout(500)
    link = pg.evaluate("decodeURIComponent(window.__link)")
    assert link.startswith("https://wa.me/") and "github.com/zetra-mini" in link and pg.evaluate("location.host") not in link
    _fim(pg)


# --------------------------------------------------------------------------- apps
def test_apps_filtro_nao_esvazia_os_liberados_e_escolher_varios(servidor, navegador):
    _api(servidor, "/api/admin/apps/catalogo_local", {"apps": [
        {"pacote": f"com.exemplo.app{k}", "nome": f"App {k}", "sistema": False} for k in range(1, 6)]})
    for k in (1, 2):
        _api(servidor, "/api/admin/apps/salvar", {"pacote": f"com.exemplo.app{k}", "nome": f"App {k}", "ativo": True, "limite_minutos": 20})
    pg = _celular(navegador, servidor)
    pg.evaluate("PainelApp.irParaAba('midia')")
    pg.wait_for_timeout(400)
    pg.evaluate("PainelApp.abrirTela('apps')")
    pg.wait_for_timeout(700)
    pg.click("#adm-apps-tab-todos")
    pg.wait_for_timeout(300)
    assert not pg.locator("#adm-apps-lote-barra").is_visible() and pg.locator(".pp-app-sel").count() == 0
    pg.select_option("#adm-apps-filtro-regra", "travados")
    assert pg.locator("#adm-apps-lista .pp-item").count() == 0
    pg.click("#adm-apps-tab-lib")
    pg.wait_for_timeout(200)
    assert pg.locator("#adm-apps-lista .pp-item").count() == 2  # o filtro escondido não vale aqui
    # escolher vários: a linha inteira marca
    pg.click("#adm-apps-tab-todos")
    pg.select_option("#adm-apps-filtro-regra", "todos")
    pg.get_by_role("button", name="Escolher vários").click()
    barra = pg.locator("#adm-apps-lote-barra")
    assert barra.is_visible() and barra.get_by_role("button", name="Liberar", exact=True).is_disabled()
    for nome in ("App 4", "App 5"):
        pg.locator(".pp-marcavel", has_text=nome).click()
    assert pg.inner_text("#adm-apps-lote-qtd") == "2 apps marcados"
    caixa = barra.bounding_box()
    assert caixa["y"] + caixa["height"] <= 844  # sempre na tela, perto do dedo
    barra.get_by_role("button", name="Liberar", exact=True).click()
    pg.wait_for_timeout(1200)
    assert not barra.is_visible() and pg.locator(".pp-app-sel").count() == 0
    assert pg.inner_text("#adm-apps-count-lib") == "4"
    _fim(pg)


# --------------------------------------------------------------------------- aviso que não sumia
@pytest.mark.parametrize("instalados,aparece", [({"youtube_kids": True, "netflix": False}, False), ({"youtube_kids": False, "netflix": False}, True)])
def test_aviso_de_app_que_falta_so_quando_nada_abre_e_da_para_fechar(servidor, navegador, instalados, aparece):
    _api(servidor, "/api/config", {"cinema_youtube": True, "cinema_netflix": True})
    _api(servidor, "/api/cinema/apps_instalados", instalados)
    try:
        pg = _celular(navegador, servidor)
        pg.evaluate("carregarEstadoGeral(true)")
        pg.wait_for_timeout(500)
        aviso = pg.locator("#inicio-cine-app-aviso")
        assert aviso.is_visible() == aparece
        if aparece:
            aviso.get_by_role("button", name="Fechar aviso").click()
            pg.evaluate("carregarEstadoGeral(true)")
            pg.wait_for_timeout(400)
            assert not aviso.is_visible()
            pg.reload()
            pg.wait_for_timeout(900)
            _entrar_painel(pg)
            assert not pg.locator("#inicio-cine-app-aviso").is_visible()  # continua fechado
        _fim(pg)
    finally:
        _api(servidor, "/api/cinema/apps_instalados", {"youtube_kids": True, "netflix": True})


# --------------------------------------------------------------------------- missões
def test_cada_aviso_de_missao_responde_pelo_seu_dia(servidor, navegador):
    """A mesma missão avisada anteontem e hoje: o toque na de hoje não pode pagar a antiga (6.21.17)."""
    pg = _celular(navegador, servidor, service_workers="block")
    pg.evaluate("window.carregarEstadoGeral = () => {}; PainelApp.irParaAba('missoes')")  # a lista do teste não é trocada no meio
    pg.wait_for_timeout(700)
    pedidos = []
    listas = """[{ id: 3, titulo: 'Tomar banho', data_dia: '2026-03-12' }, { id: 4, titulo: 'Comer a fruta', data_dia: '2026-03-12', cumprida: 1 },
        { id: 7, titulo: 'Escovar os dentes', recompensa_moedas: 5, icone: '🦷', data_dia: '2026-03-12', aguardando_aprovacao: 1, hora_sinalizada: '19:05', trava_tela: 1 }],
      [{ id: 7, titulo: 'Escovar os dentes', recompensa_moedas: 5, icone: '🦷', data_dia: '2026-03-10', etiqueta_quando: 'Feita anteontem', hora_sinalizada: '20:10', trava_tela: 1 }]"""
    pg.route(re.compile(r"/api/admin/missoes/(aprovar|reabrir)$"), lambda r: (
        pedidos.append((r.request.url.rsplit("/", 1)[1], r.request.post_data_json)),
        r.fulfill(json={"ok": True, "recompensa": 5, "missoes": [], "missoes_aguardando_anteriores": []})))
    cartoes = pg.locator("#missoes-admin-lista .pp-item")
    de_hoje, antigo = 0, 1  # a de hoje vem primeiro: é ela que libera a tela
    for cartao, botao, rota, dia in ((de_hoje, "Aprovar", "aprovar", "2026-03-12"), (antigo, "✅ Aprovar", "aprovar", "2026-03-10"),
                                     (antigo, "Não aprovar", "reabrir", "2026-03-10"), (de_hoje, "Refazer", "reabrir", None)):
        pg.evaluate(f"desenharMissoesAdmin({listas})")
        textos = cartoes.all_inner_texts()
        assert len(textos) == 4 and "Tomar banho" in textos[2] and "Comer a fruta" in textos[3], textos
        assert "Já fiz" in textos[de_hoje] and "Trava a tela" in textos[de_hoje]
        assert "Feita anteontem às 20:10" in textos[antigo] and "Trava a tela" not in textos[antigo]
        cartoes.nth(cartao).locator("button", has_text=botao).tap()
        pg.wait_for_function("document.querySelectorAll('#missoes-admin-lista .pp-item').length === 0", timeout=4000)
        assert pedidos.pop() == (rota, {"missao_id": 7, "data_dia": dia} if dia else {"missao_id": 7}), botao
    _fim(pg)


# --------------------------------------------------------------------------- janelas
@pytest.mark.parametrize("rotulo", ["Buscar no painel", "Como usar esta tela"])
def test_rolar_numa_janela_nao_arrasta_a_pagina_de_tras(servidor, navegador, rotulo):
    pg = _celular(navegador, servidor, altura=700)
    assert pg.evaluate("document.documentElement.scrollHeight > innerHeight"), "sem página para arrastar o teste não vale"
    pg.get_by_label(rotulo, exact=True).first.click()
    pg.wait_for_timeout(500)
    for y in (520, 30):  # dentro do cartão e no fundo escuro, acima dele
        pg.mouse.move(195, y)
        for _ in range(8):
            pg.mouse.wheel(0, 500)
            pg.wait_for_timeout(60)
        pg.wait_for_timeout(250)
        assert pg.evaluate("window.scrollY") == 0, f"a página de trás andou (y={y})"
    _fim(pg)

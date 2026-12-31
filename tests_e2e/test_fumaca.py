"""
TESTES DE TELA (fumaça) — rodam no CI a cada mudança, num navegador de verdade (Playwright).

Objetivo: pegar o "arrumei aqui e quebrou ali". Cada teste abre o sistema como a criança
ou os pais usam e confere que nada quebrou:
  - primeiro uso: tela de boas-vindas completa (idioma, personagem, cor, nome, idade)
  - TODOS os jogos do menu abrem sem erro de JavaScript
  - aviso dos pais aparece POR CIMA de qualquer módulo aberto (camadas.css)
  - Painel dos Pais: todas as abas abrem sem erro; idioma troca as abas
  - Música: modo Aprender acende a tecla certa
  - em português nenhuma tradução é pedida (custo zero)

Rodar local:  pip install playwright && python -m playwright install chromium
              python -m pytest -q tests_e2e
"""
import contextlib
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import pytest

playwright = pytest.importorskip("playwright.sync_api")

RAIZ = Path(__file__).resolve().parent.parent
ESCONDER = "#media-time-release-modal,#jarvis-alerta-topo{display:none!important}"


def _porta_livre():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


@contextlib.contextmanager
def _ligar_servidor(**ambiente):
    """Um servidor com dados novos, desligado e apagado no fim."""
    dados = tempfile.mkdtemp(prefix="lumi_e2e_")
    porta = _porta_livre()
    env = dict(os.environ, JARVIS_DATA_DIR=dados, PYTHONUNBUFFERED="1", **ambiente)
    proc = subprocess.Popen([sys.executable, "run_server.py", str(porta)], cwd=str(RAIZ), env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{porta}"
    for _ in range(80):
        try:
            urllib.request.urlopen(base + "/api/state", timeout=1)
            break
        except Exception:
            time.sleep(0.25)
    else:
        proc.kill()
        pytest.fail("servidor não subiu")
    try:
        yield base
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(dados, ignore_errors=True)


@pytest.fixture(scope="module")
def servidor():
    with _ligar_servidor() as base:
        yield base


@pytest.fixture(scope="module")
def navegador():
    with playwright.sync_playwright() as p:
        try:
            b = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        except Exception as e:  # navegador não instalado nesta máquina
            pytest.skip(f"chromium indisponível: {e}")
        yield b
        b.close()


def _pagina(navegador, url, largura=412, altura=860, boas_vindas=False):
    pg = navegador.new_page(viewport={"width": largura, "height": altura})
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(url)
    pg.wait_for_timeout(2500)
    pg.add_style_tag(content=ESCONDER)
    if not boas_vindas:
        pg.evaluate("window.LumiBoasVindas && LumiBoasVindas.fechar()")
    return pg


def _api(base, caminho, corpo):
    req = urllib.request.Request(base + caminho, data=json.dumps(corpo).encode("utf-8"),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode("utf-8") or "{}")


PIN_DOS_PAIS = "4827"  # criado no primeiro uso (test_01); sozinho, um teste ainda encontra o de fábrica


def _entrar_painel(pg):
    if pg.locator("#gate-pin-input").is_visible():
        criado = pg.evaluate("fetch('/api/admin/pin/status').then(r => r.json()).then(d => d.has_custom_pin)")
        pg.fill("#gate-pin-input", PIN_DOS_PAIS if criado else "1234")
        pg.click("#btn-gate-entrar")
        pg.wait_for_timeout(1800)


# 1º: precisa rodar primeiro (dados novos = primeiro uso)
def test_01_primeiro_uso_boas_vindas(servidor, navegador):
    pg = _pagina(navegador, servidor + "/", boas_vindas=True)
    assert pg.is_visible("#lumi-boas-vindas"), "tela de boas-vindas não abriu no primeiro uso"
    pg.click('.bv-op[data-v="pt"]')
    pg.wait_for_timeout(500)
    pg.click('.bv-op[data-v="gato"]')
    pg.click(".bv-seguir")
    pg.click('.bv-op[data-v="rosa"]')
    pg.click(".bv-seguir")
    pg.fill(".bv-nome", "Teste")
    pg.click(".bv-seguir")
    pg.click(".bv-seguir")  # sem idade não segue: é ela que escolhe os jogos que já vêm liberados
    assert pg.is_visible('.bv-op[data-v="5"]')
    pg.click('.bv-op[data-v="5"]')
    pg.click(".bv-seguir")

    # os adultos criam o PIN: 1234 não serve e os dois precisam ser iguais
    def digitar(numeros):
        for d in numeros:
            pg.click(f'.bv-tecla[data-t="{d}"]')
        pg.wait_for_timeout(500)

    digitar("1234")
    assert "1234" in pg.inner_text(".bv-pin-aviso")
    digitar(PIN_DOS_PAIS)
    digitar("9999")
    assert pg.inner_text(".bv-pin-aviso").strip(), "PINs diferentes precisam avisar"
    digitar(PIN_DOS_PAIS)
    digitar(PIN_DOS_PAIS)
    pg.wait_for_timeout(1500)
    # por último, os adultos recebem o código para abrir o Painel no celular deles
    assert pg.is_visible(".bv-dos-pais .bv-qr img")
    pg.click(".bv-seguir")
    pg.wait_for_timeout(500)
    assert not pg.is_visible("#lumi-boas-vindas")
    status = json.loads(urllib.request.urlopen(servidor + "/api/admin/pin/status").read())
    assert status["has_custom_pin"] is True
    assert not any(c["name"] == "admin_token" for c in pg.context.cookies()), "o aparelho da criança não vira dos pais"
    cfg = json.loads(urllib.request.urlopen(servidor + "/api/state").read())["config"]
    assert (cfg["child_name"], cfg["child_age"], cfg["mascote"], cfg["tema_cor"], cfg["boas_vindas_ok"]) == ("Teste", 5, "gato", "rosa", True)
    assert pg.erros == []
    pg.close()


def test_02_todos_os_jogos_abrem_sem_erro(servidor, navegador):
    pg = _pagina(navegador, servidor + "/")
    jogos = pg.evaluate("KidGames.lista()")
    assert len(jogos) >= 60
    for j in jogos:
        pg.evaluate(f"KidGames.abrir('{j}')")
        pg.wait_for_timeout(350)
        pg.evaluate("try{closeModal(false)}catch(e){}")
    assert pg.erros == [], pg.erros[:5]
    pg.close()


def test_03_aviso_dos_pais_por_cima_de_qualquer_modulo(servidor, navegador):
    pg = _pagina(navegador, servidor + "/")
    for abrir in ["KidGames.abrir('musica')", "KidGames.abrir('dinos')", "openBooksLibrary()", "KidAppShell.abrirJogos()"]:
        pg.evaluate(abrir)
        pg.wait_for_timeout(500)
        _api(servidor, "/api/remote/alarme", {"tipo": "dente"})
        pg.evaluate("sincronizarEstadoTempoRealHud()")
        pg.wait_for_timeout(800)
        visivel = pg.evaluate("""(() => { const m = document.getElementById('routine-alarm-modal');
            if (!m || getComputedStyle(m).display === 'none') return false;
            const r = m.getBoundingClientRect(); const topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return m.contains(topo); })()""")
        assert visivel, f"aviso dos pais escondido com {abrir}"
        pg.evaluate("dispensarAlarmeHeroico(); try{closeModal(false)}catch(e){}; try{KidAppShell.voltarAoInicio()}catch(e){}")
        pg.wait_for_timeout(400)
    assert pg.erros == []
    pg.close()


def test_04_portugues_nao_pede_traducao(servidor, navegador):
    pg = navegador.new_page(viewport={"width": 412, "height": 860})
    pedidos = []
    pg.on("request", lambda r: pedidos.append(r.url) if "/api/traduzir" in r.url else None)
    pg.goto(servidor + "/")
    pg.wait_for_timeout(3000)
    pg.evaluate("KidAppShell.abrirJogos()")
    pg.wait_for_timeout(800)
    assert pg.evaluate("LumiIdioma.atual()") == "pt"
    assert pedidos == []
    pg.close()


def test_05_painel_todas_as_abas_e_idioma(servidor, navegador):
    pg = _pagina(navegador, servidor + "/pais", largura=1280, altura=900)
    _entrar_painel(pg)
    n = pg.evaluate("document.querySelectorAll('.tab-btn').length")
    assert n >= 8
    for i in range(n):
        pg.evaluate(f"document.querySelectorAll('.tab-btn')[{i}].click()")
        pg.wait_for_timeout(500)
    assert pg.erros == [], pg.erros[:5]
    pg.evaluate("document.querySelectorAll('.tab-btn')[0].click()")
    # idioma: inglês troca as abas; volta para português
    pg.evaluate("document.getElementById('adm-idioma').value='en'")
    pg.evaluate("salvarConfiguracoesAdmin()")
    # espera a tradução (não um tempo fixo: o servidor pode estar ocupado no CI)
    pg.wait_for_function("[...document.querySelectorAll('.tab-btn')].some(b => b.textContent.trim() === '🏠 Home')", timeout=10000)
    pg.evaluate("document.getElementById('adm-idioma').value='pt'")
    pg.evaluate("salvarConfiguracoesAdmin()")
    pg.wait_for_function("LumiIdioma.atual() === 'pt'", timeout=10000)
    pg.close()


def test_06_musica_ensina_com_a_tecla_brilhando(servidor, navegador):
    pg = _pagina(navegador, servidor + "/")
    pg.evaluate("KidGames.abrir('musica')")
    pg.wait_for_timeout(500)
    pg.click('.kg-mus-card[data-id="escadinha"]')
    pg.click(".kg-mus-aprender")
    pg.wait_for_timeout(200)
    guia = "[...document.querySelectorAll('.kg-key')].findIndex(k => k.classList.contains('guia'))"
    assert pg.evaluate(guia) == 0
    pg.dispatch_event('.kg-key[data-k="0"]', "pointerdown")
    pg.wait_for_timeout(100)
    assert pg.evaluate(guia) == 1
    assert pg.erros == []
    pg.close()


def test_07_desenho_acabou_tem_seta_de_voltar(servidor, navegador):
    pg = _pagina(navegador, servidor + "/")
    pg.evaluate("triggerCinemaLockdown()")
    pg.wait_for_timeout(400)
    assert pg.is_visible("#cinema-shield-voltar")
    pg.click("#cinema-shield-voltar")
    assert pg.evaluate("shieldCinemaAberto()") is False
    pg.close()


def test_08_cada_aviso_aparece_uma_vez_so(servidor, navegador):
    """Notificação duplicada (ex.: 'Missão Confirmada' duas vezes) não pode voltar."""
    visiveis = """(() => { const ids = ['jarvis-alerta-topo', 'media-time-release-modal', 'routine-alarm-modal'];
        return ids.filter(i => { const e = document.getElementById(i); return e && getComputedStyle(e).display !== 'none' && e.offsetHeight > 0; }); })()"""
    ctx = navegador.new_context(viewport={"width": 412, "height": 860})

    def evento(acao):
        pg = ctx.new_page()
        pg.goto(servidor + "/")
        pg.wait_for_timeout(2500)
        pg.evaluate("document.querySelectorAll('#jarvis-alerta-topo').forEach(e => e.remove());"
                    "try { document.getElementById('media-time-release-modal').style.display = 'none' } catch (e) {}")
        acao()
        for _ in range(2):
            pg.evaluate("sincronizarEstadoTempoRealHud()")
            pg.wait_for_timeout(1200)
        v = pg.evaluate(visiveis)
        pg.close()
        return v

    assert len(evento(lambda: _api(servidor, "/api/media/bonus", {"minutes": 15}))) == 1
    mid = _api(servidor, "/api/admin/missoes", {"titulo": "Teste", "descricao": "x", "recompensa": 1, "icone": "⭐"}).get("id")
    assert len(evento(lambda: _api(servidor, "/api/admin/missoes/aprovar", {"missao_id": mid}))) == 1
    assert len(evento(lambda: _api(servidor, "/api/remote/alarme", {"tipo": "dente"}))) == 1
    ctx.close()


MAO_FALSA = """(levantados) => { const lm = []; const P = (x, y) => lm.push({x, y, z: 0}); P(0.5, 0.9);
  if (levantados.includes(0)) { P(0.40,0.84); P(0.32,0.78); P(0.25,0.72); P(0.18,0.66); } else { P(0.43,0.84); P(0.40,0.77); P(0.44,0.72); P(0.49,0.71); }
  [0.42, 0.50, 0.58, 0.65].forEach((x, d) => { P(x, 0.62); if (levantados.includes(d + 1)) { P(x,0.50); P(x,0.42); P(x,0.34); } else { P(x,0.55); P(x+0.01,0.60); P(x+0.01,0.64); } });
  return { multiHandLandmarks: [lm] }; }"""


def test_09_continhas_toque_e_dedos_na_camera(servidor, navegador):
    # Continhas é "para crianças maiores": no celular só abre com os pais liberando (nem pela voz fura)
    _api(servidor, "/api/config", {"jogos_avancados": True})
    pg = _pagina(navegador, servidor + "/")
    # o alarme do teste 08 ainda pode estar valendo no servidor: aqui só interessa a Continhas
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
    pg.evaluate("openMathMasterGame()")
    pg.wait_for_timeout(600)
    # tudo cabe na tela do celular (antes as respostas ficavam lá embaixo)
    assert pg.evaluate("document.querySelector('.ct-resp').getBoundingClientRect().bottom <= innerHeight")
    certa = pg.evaluate("LumiContinhas._estado.conta.ans")
    pg.click(f'.ct-resp[data-v="{certa}"]')
    pg.wait_for_timeout(200)
    assert pg.inner_text("#ct-acertos") == "1"
    # câmera: mão falsa com 3 dedos responde "3"
    pg.wait_for_timeout(2600)
    pg.click("#ct-btn-cam")
    pg.wait_for_timeout(2500)
    pg.evaluate("Object.assign(LumiContinhas._estado.conta, {a: 1, b: 2, ans: 3, simb: '+'}); LumiContinhas._estado.travado = false")
    for _ in range(10):
        pg.evaluate(f"LumiLeitorDedos._simular(({MAO_FALSA})([1, 2, 3]))")
        pg.wait_for_timeout(100)
    assert pg.inner_text("#ct-cam-num") == "3"
    assert pg.inner_text("#ct-acertos") == "2"
    pg.evaluate("closeModal(false)")
    pg.wait_for_timeout(300)
    assert pg.evaluate("!LumiLeitorDedos.ativo()"), "a câmera tem que desligar ao sair"
    assert pg.erros == []
    pg.close()
    _api(servidor, "/api/config", {"jogos_avancados": False})


def test_09b_celular_jogo_que_nao_existe_nunca_abre_tela_do_pc(servidor, navegador):
    """Pedir por voz um jogo que não existe (ou um 'para maiores') não abre a tela de jogos do PC."""
    pg = _pagina(navegador, servidor + "/")
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
    pg.evaluate("window.__falas = []; window.speak = (t, o) => { window.__falas.push(t); if (o && o.onEnd) setTimeout(o.onEnd, 5); }")
    for frase, espera in (("abre o jogo do mario", "ainda não tenho"),
                          ("jogar arkanoid", "crianças maiores"),
                          ("abrir jogos", "")):
        pg.evaluate("window.__falas = []; try { closeModal(false); } catch (e) {}")
        pg.evaluate(f"(async () => {{ voiceState = 'listening'; pushTranscript = {json.dumps(frase)}; await finishVoiceListeningAndProcess(); }})()")
        pg.wait_for_timeout(700)
        titulo = pg.evaluate("document.getElementById('activity-modal').classList.contains('open') ? document.getElementById('modal-title').textContent : ''")
        assert "JOGOS, ESTUDOS" not in titulo, f"{frase}: abriu a tela do PC"
        falas = pg.evaluate("window.__falas.join(' | ')")
        assert "Abrindo o Reator" not in falas, falas
        if espera:
            assert espera in falas, f"{frase}: {falas}"
    # o menu antigo de jogos chamado direto também vira a página Jogos do celular
    pg.evaluate("try { closeModal(false); } catch (e) {} openGamesMenuModal(1)")
    pg.wait_for_timeout(500)
    assert pg.evaluate("document.getElementById('kid-page-jogos').getAttribute('aria-hidden') === 'false'")
    assert pg.erros == []
    pg.close()


def test_10_pais_escolhem_youtube_ou_netflix(servidor, navegador):
    """Painel dos Pais decide se a hora do desenho tem YouTube Kids, Netflix ou os dois."""
    _api(servidor, "/api/media/bonus", {"minutes": 15})
    # painel: desmarca a Netflix e salva
    pp = _pagina(navegador, servidor + "/pais", largura=1280, altura=900)
    _entrar_painel(pp)
    assert pp.evaluate("document.getElementById('adm-cine-yt').checked && document.getElementById('adm-cine-nf').checked")
    pp.evaluate("document.getElementById('adm-cine-nf').checked = false; salvarConfiguracoesAdmin()")
    pp.wait_for_timeout(1500)
    estado = json.loads(urllib.request.urlopen(servidor + "/api/state", timeout=5).read().decode("utf-8"))
    assert estado["config"]["cinema_netflix"] is False and estado["config"]["cinema_youtube"] is True

    def botoes():
        pg = _pagina(navegador, servidor + "/")
        pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
        pg.evaluate("openCinemaStark()")
        pg.wait_for_function("document.querySelector('#cinema-kid .cine-btn, #cine-nenhum-servico')", timeout=10000)
        r = pg.evaluate("[...document.querySelectorAll('#cinema-kid .cine-btn')].map(b => b.dataset.servico)")
        nenhum = pg.is_visible("#cine-nenhum-servico")
        assert pg.erros == [], pg.erros[:5]
        pg.close()
        return r, nenhum

    assert botoes() == (["youtube"], False)
    # os dois desligados: a criança vê o aviso, não um botão
    pp.evaluate("document.getElementById('adm-cine-yt').checked = false; avisoCinemaServicos(); salvarConfiguracoesAdmin()")
    pp.wait_for_timeout(1500)
    assert pp.evaluate("document.getElementById('adm-cine-aviso').style.display") == "block"
    assert botoes() == ([], True)
    # volta ao padrão
    pp.evaluate("document.getElementById('adm-cine-yt').checked = true; document.getElementById('adm-cine-nf').checked = true; salvarConfiguracoesAdmin()")
    pp.wait_for_timeout(1500)
    assert botoes() == (["youtube", "netflix"], False)
    pp.close()


def test_11_historia_so_passa_a_pagina_depois_de_ouvir(servidor, navegador):
    """A criança não consegue pular a história: o ▶ só funciona depois que a Nobi lê a página."""
    pg = _pagina(navegador, servidor + "/")
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
    pg.evaluate("KidGames.abrir('historias')")
    pg.wait_for_selector(".kh-livro", timeout=10000)
    pg.click(".kh-livro")
    pg.wait_for_selector(".kh-prox", timeout=10000)
    assert pg.evaluate("document.querySelector('.kh-prox').classList.contains('kh-travado')")
    pg.click(".kh-prox")          # tentou pular
    pg.click(".kh-prox")
    pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelector('.kh-progresso span.agora') === document.querySelector('.kh-progresso span')"), "pulou a página"
    assert pg.evaluate("document.querySelector('.kh-dica-ouvir').classList.contains('kh-dica-mostra')")
    # a Nobi terminou de ler (ou passou o tempo de ouvir): agora vai
    pg.wait_for_function("!document.querySelector('.kh-prox').classList.contains('kh-travado')", timeout=30000)
    pg.click(".kh-prox")
    pg.wait_for_timeout(300)
    assert pg.evaluate("[...document.querySelectorAll('.kh-progresso span')].indexOf(document.querySelector('.kh-progresso span.agora'))") == 1
    # a página nova começa travada de novo
    assert pg.evaluate("document.querySelector('.kh-prox').classList.contains('kh-travado')")
    assert pg.erros == [], pg.erros[:5]
    pg.close()


def test_12_desenho_dividido_entre_youtube_e_netflix(servidor, navegador):
    """Painel > Cinema > Dividir: cada app fica com metade do tempo da liberação."""
    pp = _pagina(navegador, servidor + "/pais", largura=1280, altura=900)
    _entrar_painel(pp)
    pp.evaluate("document.getElementById('adm-cine-divisao').value = 'dividir'; salvarConfiguracoesAdmin()")
    pp.wait_for_timeout(1500)
    pp.close()
    estado = json.loads(urllib.request.urlopen(servidor + "/api/state", timeout=5).read().decode("utf-8"))
    assert estado["config"]["cinema_divisao"] == "dividir"
    _api(servidor, "/api/media/bonus", {"minutes": 20})
    div = json.loads(urllib.request.urlopen(servidor + "/api/cinema/divisao", timeout=5).read().decode("utf-8"))
    assert div["modo"] == "dividir" and sorted(div["permitidos"]) == ["netflix", "youtube"]
    metade = div["restante_por_servico"]["youtube"]
    assert metade == div["restante_por_servico"]["netflix"] > 0

    pg = _pagina(navegador, servidor + "/")
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
    pg.evaluate("openCinemaStark()")
    pg.wait_for_selector("#cinema-kid .cine-btn", timeout=10000)
    assert pg.evaluate("document.querySelectorAll('#cinema-kid .cine-parte').length") == 2
    res = pg.evaluate("""fetch('/api/cinema/escolher', {method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({servico:'youtube', outro_disponivel:true})}).then(r => r.json())""")
    assert res["ok"] and res["remaining_sec"] == metade
    tick = pg.evaluate("""fetch('/api/media/tick', {method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({seconds: 60})}).then(r => r.json())""")
    assert tick["remaining_sec"] == metade - 60
    assert pg.erros == [], pg.erros[:5]
    pg.close()
    # volta ao padrão
    pp = _pagina(navegador, servidor + "/pais", largura=1280, altura=900)
    _entrar_painel(pp)
    pp.evaluate("document.getElementById('adm-cine-divisao').value = 'livre'; salvarConfiguracoesAdmin()")
    pp.wait_for_timeout(1500)
    pp.close()


def test_13_raio_de_carregamento_fica_dentro_da_bateria(servidor, navegador):
    """Celular na tomada: o raio não pode sair do desenho da bateria, nem o aviso sair da tela."""
    pg = _pagina(navegador, servidor + "/")
    for pct in (100, 15, 5):
        r = pg.evaluate("""(n) => {
          window.lumiBateria = { presente: true, porcentagem: n, carregando: true };
          window.dispatchEvent(new Event('lumi:bateria'));
          const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
          return { corpo: q('.kid-bateria-corpo'), raio: q('.kid-bateria-raio') };
        }""", pct)
        c, a = r["corpo"], r["raio"]
        assert a[2] > a[0], "raio não apareceu"
        assert a[0] >= c[0] and a[1] >= c[1] and a[2] <= c[2] and a[3] <= c[3], (pct, r)
    b = pg.evaluate("""() => { mostrarAvisoBateria('Carregador conectado!', 'carregando', 60000);
      const r = document.getElementById('battery-alert-banner').getBoundingClientRect(); return [r.left, r.right, innerWidth]; }""")
    assert b[0] >= 0 and b[1] <= b[2], b
    pg.close()


TRAVADO = "getComputedStyle(document.getElementById('parental-gate-modal')).display !== 'none'"
# sai do Painel (outro app, tela apagada) por `ms` e volta
SAIR = """(ms) => { const d = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden'); let h = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
      return new Promise(r => setTimeout(() => { h = false; document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden; r(true); }, ms)); }"""


def test_14_painel_pede_pin_toda_vez_que_volta(servidor, navegador):
    """O PIN não pode ficar liberado depois que os pais saem do painel."""
    pg = _pagina(navegador, servidor + "/pais")
    travado, sair = TRAVADO, SAIR
    assert pg.evaluate(travado)
    _entrar_painel(pg)
    assert not pg.evaluate(travado)
    # recarregar não incomoda
    pg.reload()
    pg.wait_for_timeout(800)
    assert not pg.evaluate(travado)
    # foi para a tela da criança e voltou
    pg.goto(servidor + "/")
    pg.wait_for_timeout(800)
    pg.goto(servidor + "/pais")
    pg.wait_for_timeout(800)
    assert pg.evaluate(travado), "voltou ao painel sem PIN"
    _entrar_painel(pg)
    assert not pg.evaluate(travado)
    pg.evaluate(sair, 300)          # piscada rápida (ex.: aviso do Android)
    assert not pg.evaluate(travado)
    pg.evaluate("_escolhendoArquivo = true")
    pg.evaluate(sair, 3500)         # escolhendo foto/backup
    assert not pg.evaluate(travado)
    pg.evaluate(sair, 3500)         # foi para outro app
    assert pg.evaluate(travado), "voltou de outro app sem PIN"
    assert pg.erros == [], pg.erros[:5]
    pg.close()


def test_14b_celular_dos_pais_em_casa_tambem_pede_o_pin_toda_vez(navegador):
    """No Wi-Fi de casa o servidor lembra do aparelho por 30 dias, mas isso não abre o Painel (a 6.21.17 abria)."""
    with _ligar_servidor(LUMI_LOCAL_SECRET="s" * 64) as base:  # sem o segredo do app, o navegador é outro aparelho da casa
        ctx = navegador.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.goto(base + "/pais")
        pg.wait_for_timeout(1500)
        aparelho = "fetch('/api/sync/info').then(r => r.json()).then(d => [d.acesso_via_rede, d.de_fora, d.autenticado])"
        assert pg.evaluate(aparelho) == [True, False, False]
        assert pg.evaluate(TRAVADO), "primeira vez"
        _entrar_painel(pg)
        assert not pg.evaluate(TRAVADO) and pg.evaluate(aparelho) == [True, False, True], "o servidor já conhece o aparelho"
        pg.evaluate(SAIR, 300)
        assert not pg.evaluate(TRAVADO), "piscada rápida não incomoda"
        pg.evaluate(SAIR, 3600)
        pg.wait_for_timeout(700)
        assert pg.evaluate(TRAVADO), "saiu do Painel e voltou sem PIN"
        _entrar_painel(pg)
        assert not pg.evaluate(TRAVADO)
        pg.close()
        pg = ctx.new_page()  # fechou o Painel e abriu de novo
        pg.goto(base + "/pais")
        pg.wait_for_timeout(1500)
        assert pg.evaluate(aparelho) == [True, False, True]
        assert pg.evaluate(TRAVADO), "abriu o Painel de novo sem PIN"
        ctx.close()


def test_15_backup_no_lumi_pais_grava_ou_avisa(servidor, navegador):
    pg = _pagina(navegador, servidor + "/pais")
    _entrar_painel(pg)
    pg.evaluate("window.JarvisPaisBridge = {}; exportarBackupLumi()")
    pg.wait_for_timeout(1200)
    assert "✅" not in pg.evaluate("document.getElementById('adm-backup-status').textContent")
    pg.evaluate("""window.JarvisPaisBridge = { salvarArquivoDownloads: (n, c) => { window._bk = [n, c.length]; return 'Downloads/' + n; } };
      exportarBackupLumi()""")
    pg.wait_for_timeout(1200)
    assert "✅ Backup salvo em Downloads/" in pg.evaluate("document.getElementById('adm-backup-status').textContent")
    assert pg.evaluate("window._bk[1]") > 500
    pg.close()


_TOPO = """() => {
  const ver = s => { const e = document.querySelector(s); if (!e) return false;
    const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0; };
  const b = document.getElementById('kid-bateria').getBoundingClientRect();
  return { moedas: ver('#top-coins-badge'), recados: ver('#kid-familia-btn'),
           bateriaNoMeio: Math.abs((b.left + b.right) / 2 - innerWidth / 2) <= 3 };
}"""
_CABECALHO = """() => {
  const h = document.querySelector('#kid-familia .kf-topo').getBoundingClientRect();
  const s = document.querySelector('#kid-familia .kf-voltar').getBoundingClientRect();
  return { inteira: s.top >= h.top && s.bottom <= h.bottom && s.left >= 0, redonda: Math.abs(s.width - s.height) <= 1,
           x: document.querySelectorAll('#kid-familia .kf-fechar').length };
}"""


def test_16_familia_desligada_de_fabrica_e_so_os_pais_ligam(servidor, navegador):
    """De fábrica: moedas no topo, nada de 💌, parente vê "desligado". Ligou no Painel: 💌 no lugar das moedas.
    A criança atende a chamada sem nunca ver pergunta de câmera/microfone."""
    # sem o service worker: ele responderia /api/familia/chamada antes da chamada simulada abaixo
    ctx = navegador.new_context(viewport={"width": 393, "height": 851}, service_workers="block")
    ctx.add_init_script("""window.__pedidos = []; if (navigator.mediaDevices) {
      const o = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = c => { window.__pedidos.push(JSON.stringify(c)); return o(c); }; }""")
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto(servidor + "/")
    pg.wait_for_function("window.KidFamilia && document.getElementById('kid-familia-btn')", timeout=15000)
    pg.add_style_tag(content=ESCONDER + "#routine-alarm-modal{display:none!important}")
    pg.evaluate("window.LumiBoasVindas && LumiBoasVindas.fechar()")
    atualizar = "KidFamilia.atualizar()"
    pg.evaluate(atualizar)
    assert pg.evaluate(_TOPO) == {"moedas": True, "recados": False, "bateriaNoMeio": True}

    parente = navegador.new_page(viewport={"width": 390, "height": 844})
    parente.goto(servidor + "/familia")
    parente.wait_for_selector("#tela-desligado:not(.escondido)", timeout=8000)
    parente.close()

    assert _api(servidor, "/api/admin/familia/recados", {"ligados": True})["chave"]
    pg.evaluate(atualizar)
    assert pg.evaluate(_TOPO) == {"moedas": False, "recados": True, "bateriaNoMeio": True}
    pg.click("#kid-familia-btn")
    assert pg.evaluate(_CABECALHO) == {"inteira": True, "redonda": True, "x": 0}
    pg.click("#kid-familia .kf-voltar")
    assert pg.locator("#kid-familia.aberta").count() == 0

    # mesma página no netbook (o topo antigo do HUD cortava a seta)
    netbook = navegador.new_page(viewport={"width": 1024, "height": 600})
    netbook.goto(servidor + "/")
    netbook.wait_for_function("window.KidFamilia", timeout=15000)
    netbook.evaluate("KidFamilia.abrir()")
    netbook.wait_for_timeout(400)
    assert netbook.evaluate(_CABECALHO) == {"inteira": True, "redonda": True, "x": 0}
    netbook.close()

    # chamada de vídeo chegando num aparelho em que os pais ainda não liberaram câmera e microfone
    assert _api(servidor, "/api/admin/familia/chamadas", {"ligadas": True})["chamadas_ligadas"] is True
    oferta = pg.evaluate("""async () => { const c = new RTCPeerConnection(); c.addTransceiver('audio'); c.addTransceiver('video');
      const o = await c.createOffer(); await c.setLocalDescription(o); return o.sdp; }""")
    atendida = []
    pg.route("**/api/familia/chamada", lambda r: r.fulfill(json={"ok": True, "chamada": {"id": "t1", "nome": "Vovó Maria",
             "emoji": "👵", "tipo": "video", "oferta": oferta, "estado": "em_andamento" if atendida else "tocando"}}))
    pg.route("**/api/familia/chamada/atender", lambda r: (atendida.append(r.request.post_data_json), r.fulfill(json={"ok": True})))
    pg.evaluate("KidFamilia.verificarChamada()")
    pg.wait_for_selector("#lumi-chamada.tocando", timeout=8000)
    pg.click("#lumi-chamada .lc-sim", force=True)
    for _ in range(60):
        if atendida:
            break
        pg.wait_for_timeout(200)
    assert atendida and atendida[0]["sem_camera"] is True and atendida[0]["sem_microfone"] is True
    assert pg.evaluate("window.__pedidos") == [], "a tela da criança pediu câmera/microfone"
    pg.click("#lumi-chamada .lc-nao", force=True)
    pg.unroute("**/api/familia/chamada")
    pg.unroute("**/api/familia/chamada/atender")

    # desligou: as moedas voltam; recado dos próprios pais aparece no 💌 até a criança abrir
    _api(servidor, "/api/admin/familia/recados", {"ligados": False})
    pg.evaluate(atualizar)
    assert pg.evaluate(_TOPO) == {"moedas": True, "recados": False, "bateriaNoMeio": True}
    _api(servidor, "/api/admin/mensagem/enviar", {"remetente": "Papai", "tipo": "texto", "texto": "Te amo!"})
    pg.evaluate(atualizar)
    assert pg.evaluate(_TOPO)["recados"] is True
    pg.click("#kid-familia-btn")
    pg.click("#kid-familia .kf-pessoa")
    pg.wait_for_timeout(800)
    pg.evaluate(atualizar)
    assert pg.evaluate(_TOPO) == {"moedas": True, "recados": False, "bateriaNoMeio": True}
    assert pg.erros == [], pg.erros[:5]
    ctx.close()


def test_17_olhos_da_lumi_viram_para_o_toque(servidor, navegador):
    """Tocou em qualquer lugar da tela: os olhos viram para lá e ficam assim até o próximo toque."""
    pg = _pagina(navegador, servidor + "/")
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important} .pou-pupil{transition:none!important}")
    olhar = """() => ['left', 'right'].map(l => {
      const m = new DOMMatrix(getComputedStyle(document.getElementById('pou-pupil-' + l)).transform);
      return [Math.sign(Math.round(m.e)), Math.sign(Math.round(m.f))]; })"""
    tocar = """([x, y]) => { (document.elementFromPoint(x, y) || document.body).dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, isPrimary: true })); }"""
    olho = pg.evaluate("(() => { const r = document.getElementById('robot-eye-left').getBoundingClientRect(); return r.top + r.height / 2; })()")
    for ponto, espera in [((2, 5), [-1, -1]), ((410, 5), [1, -1]), ((2, olho), [-1, 0]), ((410, olho), [1, 0]), ((410, 850), [1, 1])]:
        pg.evaluate(tocar, list(ponto))
        assert pg.evaluate(olhar) == [espera, espera], ponto
    # passar o dedo/mouse sem tocar não mexe; o olhar fica onde estava
    pg.mouse.move(5, 5)
    pg.mouse.move(60, 300)
    assert pg.evaluate(olhar) == [[1, 1], [1, 1]]
    # toque de verdade na própria Nobi: olhos de carinho no lugar dos abertos e, depois, olhando para o dedo
    pg.evaluate("document.getElementById('pou-mascot').click()")
    assert pg.evaluate("getComputedStyle(document.getElementById('robot-eye-left')).visibility") == "hidden"
    pg.wait_for_function("getComputedStyle(document.getElementById('robot-eye-left')).visibility === 'visible'", timeout=8000)
    assert pg.evaluate(olhar) == [[1, 1], [1, 1]]
    assert pg.erros == [], pg.erros[:5]
    pg.close()


def test_18_acabar_o_desenho_fecha_a_tela_e_volta_ao_inicio(servidor, navegador):
    """Os pais tocam em "Acabar o desenho": a tela do desenho fecha sozinha e a criança volta ao início."""
    _api(servidor, "/api/media/bonus", {"minutes": 15})
    pg = _pagina(navegador, servidor + "/")
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
    pg.evaluate("openCinemaStark()")
    pg.wait_for_selector("#cinema-kid", timeout=10000)
    _api(servidor, "/api/admin/media/zerar", {})
    pg.wait_for_function("!document.getElementById('activity-modal').classList.contains('open')", timeout=16000)
    assert pg.evaluate("shieldCinemaAberto()") is False
    assert pg.evaluate("!document.querySelector('.kid-page.open')")
    assert pg.erros == [], pg.erros[:5]
    pg.close()
    _api(servidor, "/api/media/bonus", {"minutes": 15})  # não deixa o desenho encerrado para outros testes


@pytest.mark.parametrize("app_android_dos_pais", [False, True], ids=["iphone", "app_dos_pais_android"])
def test_19_painel_de_longe_mostra_os_passos_da_crianca(servidor, navegador, app_android_dos_pais):
    """No app dos pais (Android ou iPhone): vê como está a trava no celular da criança e liga ou desliga."""
    estado = {"ativa": True, "permissao_uso": True, "permissao_sobrepor": True, "trava_recentes": True,
              "trava_recentes_conectada": True, "protege": True, "sdk": 30, "marca": "Xiaomi",
              "tela_inicial": False, "popup_fundo": False, "manutencao_restante_seg": 0}
    pg = navegador.new_page(viewport={"width": 390, "height": 844})
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    if app_android_dos_pais:  # o app Nobi Pais do Android se apresenta assim, e não tem o AndroidOS da criança
        pg.add_init_script("window.JarvisPaisBridge = { onLoginSucesso() {}, falarTexto() {} };")
    pedidos = []

    def definir(rota):
        estado["ativa"] = rota.request.post_data_json["ativo"]
        pedidos.append(estado["ativa"])
        rota.fulfill(json={"ok": True, "status": estado})

    pg.route("**/api/admin/trava/status", lambda rota: rota.fulfill(json={"ok": True, "status": estado}))
    pg.route("**/api/admin/trava/definir", definir)
    pg.goto(servidor + "/pais")
    pg.wait_for_timeout(2000)
    _entrar_painel(pg)
    pg.evaluate("selectMobileAdminTab('midia')")
    pg.click("text=Travar Configurações e lojas >> visible=true")
    pg.wait_for_selector("#btn-trava-tela-inicial", state="visible", timeout=8000)
    assert pg.evaluate("[...document.querySelectorAll('#adm-trava-config-card .pp-selo')].map(e => e.textContent)") == [
        "Liberado", "Liberado", "Liberado", "Falta", "Falta"]
    assert pg.is_visible("#adm-trava-de-longe")
    assert pg.is_visible("#adm-trava-config-chk") and pg.is_checked("#adm-trava-config-chk")
    assert not pg.is_visible("#btn-trava-manutencao")
    assert not pg.is_visible("#adm-volta-lumi-dica")
    pg.click("#btn-trava-tela-inicial")
    pg.wait_for_selector("text=Faça este passo no celular da criança. >> visible=true", timeout=4000)
    # desligar pergunta antes; quem desiste não muda nada
    pg.click("#adm-trava-config-chk")
    pg.click(".pp-folha button:has-text('Cancelar')")
    pg.wait_for_timeout(400)
    assert pedidos == [] and pg.is_checked("#adm-trava-config-chk")
    pg.click("#adm-trava-config-chk")
    pg.click(".pp-folha button:has-text('Desligar')")
    pg.wait_for_selector("text=Desligada: a criança consegue abrir >> visible=true", timeout=4000)
    assert pedidos == [False] and not pg.is_checked("#adm-trava-config-chk")
    estado["rodando"] = False  # o vigia leva um instante para subir depois de ligado
    pg.click("#adm-trava-config-chk")  # ligar de novo não pergunta nada
    pg.wait_for_selector("text=O PIN está ativo >> visible=true", timeout=4000)
    assert pedidos == [False, True] and pg.is_checked("#adm-trava-config-chk")
    assert not pg.is_visible("text=parou no celular da criança")  # sem alarme falso
    pg.wait_for_selector("text=parou no celular da criança >> visible=true", timeout=8000)  # não subiu: aí avisa
    assert erros == [], erros[:5]
    pg.close()


def test_20_ux_mobile_4_anos_sem_overflow_e_alvos_grandes(servidor, navegador):
    """Em 360x800 (retrato) e 800x360 (paisagem), sem rolagem lateral e botões principais >= 60px."""
    for w, h in ((360, 800), (800, 360)):
        pg = _pagina(navegador, servidor + "/", largura=w, altura=h)
        medidas = pg.evaluate("""() => {
            const overflow = document.documentElement.scrollWidth > window.innerWidth;
            const alvos = [...document.querySelectorAll('.kid-cat, .pou-bottom-btn, #pou-mascot')].filter(el => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && (r.width < 60 || r.height < 60);
            }).map(el => el.id || el.className);
            return { overflow, alvos, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
        }""")
        assert not medidas["overflow"], f"overflow em {w}x{h}: {medidas}"
        assert medidas["alvos"] == [], f"botões pequenos em {w}x{h}: {medidas['alvos']}"
        assert pg.erros == [], pg.erros[:5]
        pg.close()


def test_21_familia_pagina_parente_entra_e_manda_recado(servidor, navegador):
    """Fluxo real da página /familia: parente entra com a chave, envia recado e aparece para a criança."""
    _api(servidor, "/api/admin/familia/recados", {"ligados": True})
    chave = _api(servidor, "/api/admin/familia/chave", {})["chave"]
    ctx = navegador.new_context(viewport={"width": 412, "height": 860})
    pg = ctx.new_page()
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.goto(servidor + "/familia")
    pg.wait_for_selector("#tela-entrar:not(.escondido)", timeout=8000)
    pg.fill("#chave", chave)
    pg.fill("#nome", "Maria")
    pg.click("#parentescos button:has-text('Vovó')")
    pg.click("#btn-entrar")
    pg.wait_for_selector("#tela-principal:not(.escondido)", timeout=8000)
    pg.fill("#texto", "Oi querido, beijo da vovó!")
    pg.click("#btn-enviar-texto")
    pg.wait_for_selector("text=Oi querido, beijo da vovó!", timeout=8000)
    assert erros == [], erros[:5]
    ctx.close()
    _api(servidor, "/api/admin/familia/recados", {"ligados": False})


def test_22_backup_exportar_e_importar_pelo_painel(servidor, navegador):
    """No Painel dos Pais: exportar backup gera JSON válido e importar pede confirmação e conclui sem erro."""
    pg = _pagina(navegador, servidor + "/pais", largura=1280, altura=900)
    _entrar_painel(pg)
    pg.evaluate("switchAdminTab('hardware')")
    pg.wait_for_selector("#adm-backup-card", state="visible", timeout=8000)
    if not pg.is_visible("#adm-backup-card button:has-text('Exportar dados')"):
        pg.click("#adm-backup-card .pp-cab")
        pg.wait_for_selector("#adm-backup-card button:has-text('Exportar dados')", state="visible", timeout=8000)
    with pg.expect_download() as dl_info:
        pg.click("#adm-backup-card button:has-text('Exportar dados')")
    dl = dl_info.value
    caminho_json = dl.path()
    dados = json.loads(Path(caminho_json).read_text(encoding="utf-8"))
    assert dados.get("formato") == "lumi-backup"
    pg.set_input_files("#adm-backup-arquivo", str(caminho_json))
    pg.wait_for_selector(".pp-folha button:has-text('Trazer')", timeout=8000)
    pg.click(".pp-folha button:has-text('Trazer')")
    pg.wait_for_selector("#adm-backup-status:has-text('Dados importados')", timeout=8000)
    assert pg.erros == [], pg.erros[:5]
    pg.close()


JOGOS_DA_SECAO = """() => { const nomes = []; for (;;) {
    nomes.push(...[...document.querySelectorAll('#kid-cat-list .kid-act-card')].map(b => b.getAttribute('aria-label')));
    const mais = document.querySelector('.kid-pager-btn[aria-label="Mais jogos"]');
    if (!mais || mais.disabled) return nomes; mais.click(); } }"""


def test_23_pais_guardam_jogos_e_a_crianca_nao_ve(servidor, navegador):
    _api(servidor, "/api/config", {"jogos_ocultos": []})
    pp = _pagina(navegador, servidor + "/pais", largura=390, altura=844)
    _entrar_painel(pp)
    pp.evaluate("PainelApp.irParaAba('midia'); PainelApp.abrirTela('jogos')")
    chip = '.pp-jogo[data-jogo="kid_trenzinho"]'
    pp.wait_for_selector(chip, state="visible")
    assert pp.get_attribute(chip, "aria-pressed") == "true"
    pp.click(chip)
    pp.wait_for_timeout(800)
    assert pp.get_attribute(chip, "aria-pressed") == "false"
    estado = json.loads(urllib.request.urlopen(servidor + "/api/state").read())["config"]
    assert estado["jogos_ocultos"] == ["kid_trenzinho"]
    assert pp.erros == [], pp.erros[:3]
    pp.close()

    # guarda uma seção inteira também: ela some do menu
    descobrir = ["kid_bichos", "kid_bicho_som", "dinossauros", "solar", "clima", "reciclagem"]
    _api(servidor, "/api/config", {"jogos_ocultos": ["kid_trenzinho"] + descobrir})
    pg = _pagina(navegador, servidor + "/")
    pg.add_style_tag(content="#routine-alarm-modal{display:none!important}")
    pg.evaluate("window.__falas = []; window.speak = t => window.__falas.push(t)")
    pg.click('.kid-tab[data-tab="jogos"]')
    pg.wait_for_timeout(500)
    assert not pg.is_visible('.kid-cat-tile[data-cat="descobrir"]')
    pg.click('.kid-cat-tile[data-cat="numeros"]')
    pg.wait_for_timeout(500)
    nomes = pg.evaluate(JOGOS_DA_SECAO)
    assert "Contar" in nomes and "Trenzinho" not in nomes, nomes
    pg.evaluate("window.__falas = []; acionarJogoMenu('kid_trenzinho')")
    pg.wait_for_timeout(500)
    assert not pg.is_visible("#activity-modal.open")
    assert any("guardado" in f for f in pg.evaluate("window.__falas")), pg.evaluate("window.__falas")
    assert pg.erros == [], pg.erros[:3]
    pg.close()
    _api(servidor, "/api/config", {"jogos_ocultos": []})


def test_24_avisos_do_painel_somem(servidor, navegador):
    """Recado aberto: o aviso tem ✕ e não volta. Abrir os Alertas tira a bolinha; "Limpar avisos" esvazia."""
    pp = _pagina(navegador, servidor + "/pais", largura=390, altura=844)
    _entrar_painel(pp)
    mid = _api(servidor, "/api/admin/mensagem/enviar", {"remetente": "Vovó", "tipo": "texto", "texto": "Oi!"})["id"]
    _api(servidor, "/api/mensagens/marcar_aberta", {"id": mid})
    pp.evaluate("carregarEstadoGeral(true)")
    pp.wait_for_selector("#status-recado-assistido", state="visible")
    pp.click("#status-recado-assistido .pp-fechar")
    pp.evaluate("carregarEstadoGeral(true)")
    pp.wait_for_timeout(800)
    assert not pp.is_visible("#status-recado-assistido")

    _api(servidor, "/api/eventos/registrar_local", {"tipo": "TESTE", "titulo": "Aviso de teste", "mensagem": "Só um teste"})
    pp.evaluate("consultarEventosUniversalPais(true)")
    pp.wait_for_selector("#alert-bell-badge", state="visible")
    pp.click("#btn-central-alertas")
    pp.wait_for_selector("#central-alertas-lista .pp-alerta", state="visible")
    pp.wait_for_selector("#alert-bell-badge", state="hidden")
    pp.click("#btn-limpar-alertas")
    pp.wait_for_selector("#central-alertas-lista .pp-vazio", state="visible")
    assert not pp.is_visible("#btn-limpar-alertas")
    pp.evaluate("consultarEventosUniversalPais(true)")
    pp.wait_for_timeout(800)
    assert pp.locator("#central-alertas-lista .pp-alerta").count() == 0
    assert pp.erros == [], pp.erros[:3]
    pp.close()


def test_25_painel_offline_carrega_secoes(navegador, tmp_path):
    """Painel Offline do APK (file://) deve carregar painel_secoes.js sem ReferenceError."""
    shutil.copy2(RAIZ / "templates" / "painel_pais.html", tmp_path / "painel_pais.html")
    shutil.copy2(RAIZ / "static" / "mobile" / "painel_secoes.js", tmp_path / "painel_secoes.js")
    pg = navegador.new_page(viewport={"width": 390, "height": 844})
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.goto((tmp_path / "painel_pais.html").as_uri())
    pg.wait_for_timeout(1200)
    funcoes = pg.evaluate(
        "['carregarRecados','carregarFamiliaAdmin','carregarLinhaTempoAdmin','aprovarMissaoAdmin','carregarLogsAdmin'].every(n => typeof window[n] === 'function')"
    )
    assert funcoes is True
    assert not any("ReferenceError" in e for e in pg.erros), pg.erros[:3]
    pg.close()


def test_26_painel_offline_exige_o_pin_dos_pais(navegador, tmp_path):
    """Sem o servidor: com PIN criado pelos pais só ele abre o Painel; erro limpa o campo e respeita pausa."""
    shutil.copy2(RAIZ / "templates" / "painel_pais.html", tmp_path / "painel_pais.html")
    shutil.copy2(RAIZ / "static" / "mobile" / "painel_secoes.js", tmp_path / "painel_secoes.js")
    android = (
        "window.__erros = 0; window.AndroidOS = {{"
        " temPinDosPais: () => {},"
        " conferirPinDosPais: p => {{ if (p === '4826' && window.__erros < 5) {{ window.__erros = 0; return true; }} window.__erros++; return false; }},"
        " segundosBloqueioPinOffline: () => (window.__erros >= 5 ? 45 : 0)"
        " }};"
    )
    for tem_pin, tentativas in ((True, (("1234", False), ("56", False), ("4826", True))), (False, (("1234", True),))):
        pg = navegador.new_page(viewport={"width": 390, "height": 844})
        pg.add_init_script(android.format("true" if tem_pin else "false"))
        pg.goto((tmp_path / "painel_pais.html").as_uri())
        pg.wait_for_timeout(1200)
        assert pg.locator("#gate-pergunta-matematica").is_visible() is (not tem_pin)
        for pin, abre in tentativas:
            pg.fill("#gate-pin-input", pin)
            pg.click("#btn-gate-entrar")
            pg.wait_for_timeout(700)
            assert pg.locator("#parental-gate-modal").is_visible() is (not abre), (tem_pin, pin)
            if tem_pin and not abre:
                assert pg.input_value("#gate-pin-input") == ""
        if tem_pin:
            pg.evaluate("document.getElementById('parental-gate-modal').style.display='flex'; window.__erros = 5;")
            pg.fill("#gate-pin-input", "4826")
            pg.click("#btn-gate-entrar")
            pg.wait_for_timeout(700)
            assert "45 segundos" in pg.inner_text("#gate-erro")
        pg.close()


def test_27_painel_offline_mostra_o_desenho_do_topo(navegador, tmp_path):
    """Só com os arquivos que o APK leva (lista do build.gradle), a tela do PIN mostra o desenho."""
    gradle = (RAIZ / "deploy" / "android_app" / "app" / "build.gradle").read_text(encoding="utf-8")
    tarefa = gradle.split('tasks.register("copiarPainelDosPais", Copy) {')[1].split("}")[0]
    for origem in re.findall(r'from file\("\.\./\.\./\.\./([^"]+)"\)', tarefa):
        shutil.copy2(RAIZ / origem, tmp_path / Path(origem).name)
    pg = navegador.new_page(viewport={"width": 390, "height": 844})
    pg.goto((tmp_path / "painel_pais.html").as_uri())
    pg.wait_for_timeout(1200)
    assert pg.evaluate("document.querySelector('.gate-logo').naturalWidth") > 0
    pg.close()


def test_28_cinema_sem_app_instalado_avisa_pais_e_crianca(servidor, navegador):
    """No celular: sem YouTube Kids/Netflix instalados, a criança vê o aviso claro e o Painel avisa os pais."""
    _api(servidor, "/api/config", {"cinema_youtube": True, "cinema_netflix": True})
    _api(servidor, "/api/media/bonus", {"minutes": 15})
    pg = navegador.new_page(viewport={"width": 412, "height": 860})
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.add_init_script(
        "window.AndroidOS = { iniciarCinema: () => false,"
        " appsDeVideo: () => JSON.stringify({ youtube_kids: false, netflix: false, pode_fechar: true }) };"
    )
    pg.goto(servidor + "/")
    pg.wait_for_timeout(2200)
    pg.evaluate("window.LumiBoasVindas && LumiBoasVindas.fechar()")
    pg.evaluate("openCinemaStark()")
    pg.wait_for_selector("#cine-falta-instalar", state="visible")
    txt_kid = pg.inner_text("#cine-falta-instalar")
    assert "Falta instalar o aplicativo" in txt_kid and "YouTube Kids" in txt_kid
    assert pg.erros == [], pg.erros[:3]
    pg.close()

    pp = _pagina(navegador, servidor + "/pais", largura=390, altura=844)
    _entrar_painel(pp)
    pp.evaluate("carregarEstadoGeral(true)")
    pp.wait_for_selector("#inicio-cine-app-aviso", state="visible")
    assert "YouTube Kids" in pp.inner_text("#inicio-cine-app-aviso")
    pp.evaluate("PainelApp.irParaAba('midia'); PainelApp.abrirTela('desenhos');")
    pp.wait_for_selector("#adm-cine-faltando-app", state="visible")
    assert "YouTube Kids e Netflix" in pp.inner_text("#adm-cine-faltando-app")
    assert pp.erros == [], pp.erros[:3]
    pp.close()
    _api(servidor, "/api/cinema/apps_instalados", {"youtube_kids": True, "netflix": True})



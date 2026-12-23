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
import json
import os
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


@pytest.fixture(scope="module")
def servidor():
    dados = tempfile.mkdtemp(prefix="lumi_e2e_")
    porta = _porta_livre()
    env = dict(os.environ, JARVIS_DATA_DIR=dados, PYTHONUNBUFFERED="1")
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
    yield base
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()
    shutil.rmtree(dados, ignore_errors=True)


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


def _entrar_painel(pg):
    if pg.locator("#gate-pin-input").is_visible():
        pg.fill("#gate-pin-input", "1234")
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
    pg.click('.bv-op[data-v="5"]')
    pg.click(".bv-seguir")
    pg.wait_for_timeout(1500)
    assert not pg.is_visible("#lumi-boas-vindas")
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
    """A criança não consegue pular a história: o ▶ só funciona depois que a Lumi lê a página."""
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
    # a Lumi terminou de ler (ou passou o tempo de ouvir): agora vai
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


def test_14_painel_pede_pin_toda_vez_que_volta(servidor, navegador):
    """O PIN não pode ficar liberado depois que os pais saem do painel."""
    pg = _pagina(navegador, servidor + "/pais")
    travado = "getComputedStyle(document.getElementById('parental-gate-modal')).display !== 'none'"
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
    sair = """(ms) => { const d = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden'); let h = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
      return new Promise(r => setTimeout(() => { h = false; document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden; r(true); }, ms)); }"""
    pg.evaluate(sair, 300)          # piscada rápida (ex.: aviso do Android)
    assert not pg.evaluate(travado)
    pg.evaluate("_escolhendoArquivo = true")
    pg.evaluate(sair, 3500)         # escolhendo foto/backup
    assert not pg.evaluate(travado)
    pg.evaluate(sair, 3500)         # foi para outro app
    assert pg.evaluate(travado), "voltou de outro app sem PIN"
    assert pg.erros == [], pg.erros[:5]
    pg.close()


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

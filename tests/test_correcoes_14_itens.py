"""Testes TDD das correções solicitadas sobre a base 6.21.17."""
from pathlib import Path
import datetime
import sqlite3
import tempfile
import threading
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]


def test_item14_workflow_copia_so_arquivos_git_nas_etapas_1_2_3_5():
    wf = (RAIZ / ".github" / "workflows" / "build_packages.yml").read_text(encoding="utf-8")
    etapas = [
        ("1. Compilar Pacote Debian Kiosk (.deb)", "2. Empacotar Versão Desktop Linux"),
        ("2. Empacotar Versão Desktop Linux (.tar.gz)", "3. Empacotar Versão Desktop Windows"),
        ("3. Empacotar Versão Desktop Windows (.zip)", "Configurar Gradle"),
        ("5. Empacotar Bundle macOS / Desktop (.app e .app.zip)", "6. Empacotar Instalador Standalone"),
    ]
    for ini, fim in etapas:
        bloco = wf.split(ini)[1].split(fim)[0]
        assert "cp -r ./*" not in bloco, f"Etapa {ini} ainda usa cp -r ./*"
        assert "git ls-files" in bloco, f"Etapa {ini} deve usar git ls-files"


def test_item2_tempo_visto_real_separado_e_nao_alterado_por_revoke(tmp_path):
    from banco_dados import DatabaseManager
    from gestao_tempo_midia import MediaTimeManager
    from jarvis_brain import JarvisBrain
    import run_server as rs

    db = DatabaseManager(str(tmp_path / "nobi.db"))
    try:
        hoje_mgr = MediaTimeManager(JarvisBrain(), database=db)
        cols = [r["name"] for r in db.consultar_todos("PRAGMA table_info(uso_tempo_midia);")]
        assert "segundos_vistos" in cols

        hoje_mgr.brain.config["media_daily_minutes"] = 25
        hoje_mgr.brain.config["require_book_before_media"] = False
        hoje_mgr.grant_bonus_minutes(5)  # libera fora do horário se necessário
        hoje_mgr.add_watched_seconds(120)

        uso_antes = hoje_mgr._load_usage()
        assert uso_antes["seconds_watched"] == 120
        assert uso_antes["real_seconds_watched"] == 120

        hoje_mgr.revoke_all_media_time()
        uso_depois = hoje_mgr._load_usage()
        # Revogar altera seconds_watched para cortar o tempo restante, mas preserva real_seconds_watched
        assert uso_depois["seconds_watched"] >= 25 * 60
        assert uso_depois["real_seconds_watched"] == 120
        assert hoje_mgr.check_permission()["allowed"] is False

        # Verifica _numeros_do_periodo usando a coluna real (2 min, não >= 25 min)
        db_orig = rs.db
        try:
            rs.db = db
            res = rs._numeros_do_periodo(1)
            assert res["minutos"] == 2
        finally:
            rs.db = db_orig
    finally:
        if hasattr(db, "_local") and getattr(db._local, "conn", None):
            db._local.conn.close()


def test_item7_gestao_tempo_midia_usa_rlock_nos_metodos_de_escrita(tmp_path):
    from banco_dados import DatabaseManager
    from gestao_tempo_midia import MediaTimeManager
    from jarvis_brain import JarvisBrain

    db = DatabaseManager(str(tmp_path / "lock.db"))
    try:
        brain = JarvisBrain()
        brain.config["media_daily_minutes"] = 60
        brain.config["require_book_before_media"] = False
        mgr = MediaTimeManager(brain, database=db)

        rlock_type = type(threading.RLock())
        assert hasattr(mgr, "_lock") and isinstance(mgr._lock, rlock_type)

        # Espiona aquisições da trava em cada método que grava
        acquires = []

        class SpyLock:
            def __init__(self, inner):
                self._inner = inner

            def __enter__(self):
                acquires.append("enter")
                return self._inner.__enter__()

            def __exit__(self, exc_type, exc_val, exc_tb):
                return self._inner.__exit__(exc_type, exc_val, exc_tb)

        mgr._lock = SpyLock(mgr._lock)
        mgr.record_book_read("l1")
        mgr.grant_bonus_minutes(5)
        mgr.add_watched_seconds(10)
        mgr.escolher_servico_cinema("youtube")
        mgr.registrar_uso_servico(5)
        mgr.reset_difficulty_today()
        mgr.revoke_all_media_time()
        assert len(acquires) >= 7

        # Teste de concorrência real sem perda de incremento
        mgr._lock = threading.RLock()
        erros = []

        def worker():
            try:
                for _ in range(15):
                    mgr.add_watched_seconds(2)
            except Exception as exc:
                erros.append(exc)

        threads = [threading.Thread(target=worker) for _ in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        assert not erros
        # 10s anteriores + 4*15*2 = 130s reais
        assert mgr._load_usage()["real_seconds_watched"] == 130
    finally:
        if hasattr(db, "_local") and getattr(db._local, "conn", None):
            db._local.conn.close()


def test_item3_missoes_aguardando_anteriores_feita_ontem_e_paga_uma_vez(tmp_path):
    import banco_dados as bd
    from economia_fichas import TokenEconomyManager

    db_tmp = bd.DatabaseManager(str(tmp_path / "missoes.db"))
    db_orig = bd.db
    bd.db = db_tmp
    try:
        mid = bd.adicionar_missao_rotina("Guardar brinquedos", recompensa_moedas=7, icone="🧸")
        ontem = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        hoje = datetime.date.today().isoformat()
        bd.sinalizar_missao_crianca(mid, data_dia=ontem)

        anteriores = bd.listar_missoes_aguardando_anteriores()
        assert len(anteriores) == 1
        assert anteriores[0]["id"] == mid
        assert anteriores[0]["data_dia"] == ontem
        assert "feita ontem" in (anteriores[0].get("etiqueta_quando") or "").lower()

        econ = TokenEconomyManager(db_tmp)
        saldo_ini = econ.obter_saldo()

        res1 = bd.cumprir_missao_rotina(mid, data_dia=ontem)  # é assim que o Painel manda o aviso de outro dia
        assert res1["ok"] is True
        assert res1["data_dia"] == ontem
        assert econ.obter_saldo() == saldo_ini + 7

        # Cumprida registrada no dia do pedido (ontem), não hoje
        assert db_tmp.consultar_um(
            "SELECT id FROM missoes_cumpridas WHERE missao_id = ? AND data_dia = ?;", (mid, ontem)
        ) is not None
        assert db_tmp.consultar_um(
            "SELECT id FROM missoes_cumpridas WHERE missao_id = ? AND data_dia = ?;", (mid, hoje)
        ) is None

        # Aprovar de novo no mesmo dia não paga duas vezes
        res2 = bd.cumprir_missao_rotina(mid, data_dia=ontem)
        assert res2["ok"] is False and res2.get("ja_cumprida") is True
        assert econ.obter_saldo() == saldo_ini + 7
        assert bd.listar_missoes_aguardando_anteriores() == []
    finally:
        bd.db = db_orig
        if hasattr(db_tmp, "_local") and getattr(db_tmp._local, "conn", None):
            db_tmp._local.conn.close()


def test_item8_debitar_fichas_com_trava_e_condicao_saldo(tmp_path):
    import inspect
    import economia_fichas
    from banco_dados import DatabaseManager
    from economia_fichas import TokenEconomyManager

    src = inspect.getsource(TokenEconomyManager.debitar_fichas)
    assert "saldo >= ?" in src

    db = DatabaseManager(str(tmp_path / "fichas.db"))
    try:
        econ = TokenEconomyManager(db)
        assert hasattr(econ, "_lock") and isinstance(econ._lock, type(threading.RLock()))
        # Banco novo começa com 20 moedas; soma 80 para fechar 100 exatas
        econ.creditar_fichas(80, "Carga inicial", categoria="MISSAO")
        assert econ.obter_saldo() == 100

        # Concorrência: 5 tentativas de 30 moedas com saldo 100 -> exatamente 3 passam
        barreira = threading.Barrier(5)
        resultados = []
        r_lock = threading.Lock()

        def tentar():
            barreira.wait()
            ok = econ.debitar_fichas(30, "Item concorrente")
            with r_lock:
                resultados.append(ok)

        threads = [threading.Thread(target=tentar) for _ in range(5)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        assert resultados.count(True) == 3
        assert resultados.count(False) == 2
        assert econ.obter_saldo() == 10
        resgates = db.consultar_um("SELECT COUNT(*) AS n FROM transacoes_fichas WHERE tipo = 'RESGATE';")
        assert resgates["n"] == 3
    finally:
        if hasattr(db, "_local") and getattr(db._local, "conn", None):
            db._local.conn.close()


def test_item8_hud_desliga_botao_resgatar_e_comprar():
    import subprocess
    js = texto_principal()
    assert "botao.disabled = true" in js or ".disabled = true" in js
    # Extrai as duas funções e executa em Node para garantir que desliga até a resposta chegar
    i_comp = js.index("async function comprarAcessorioArmario")
    i_equip = js.index("async function equiparAcessorioArmario")
    i_resg = js.index("async function resgatarItemLoja")
    i_fim = js.index("\n    // ======", i_resg)  # até o próximo título de seção
    fn_comp = js[i_comp:i_equip]
    fn_resg = js[i_resg:i_fim]
    runner = f"""
const assert = require('assert');
let resolveFetch;
let fetchCount = 0;
global.fetch = () => {{
  fetchCount++;
  return new Promise(r => {{ resolveFetch = r; }});
}};
global.playTone = () => {{}};
global.showToast = () => {{}};
global.speak = () => {{}};
global.atualizarAcessorioVisual = () => {{}};
global.atualizarPoteVisual = () => {{}};
global.carregarConteudoAbaLoja = async () => {{}};
global.animarJarvisComendoConsumivel = async () => {{}};
global.nomeDaCrianca = () => 'Bia';
global.document = {{ getElementById: () => null, querySelector: () => null }};
{fn_comp}
{fn_resg}
(async () => {{
  const btn1 = {{ disabled: false }};
  const p1 = resgatarItemLoja('item1', btn1);
  assert.strictEqual(btn1.disabled, true, 'resgatarItemLoja deve desabilitar botão');
  await resgatarItemLoja('item1', btn1);
  assert.strictEqual(fetchCount, 1, 'segundo clique enquanto desabilitado não deve disparar fetch');
  resolveFetch({{ json: async () => ({{ sucesso: true, mensagem: 'ok', saldo_restante: 5 }}) }});
  await p1;
  assert.strictEqual(btn1.disabled, false, 'resgatarItemLoja deve reabilitar botão ao terminar');

  fetchCount = 0;
  const btn2 = {{ disabled: false }};
  const p2 = comprarAcessorioArmario('ac1', 'Chapéu', '🎩', btn2);
  assert.strictEqual(btn2.disabled, true, 'comprarAcessorioArmario deve desabilitar botão');
  await comprarAcessorioArmario('ac1', 'Chapéu', '🎩', btn2);
  assert.strictEqual(fetchCount, 1, 'segundo clique em comprarAcessorioArmario não deve disparar fetch');
  resolveFetch({{ json: async () => ({{ sucesso: false, mensagem: 'sem saldo' }}) }});
  await p2;
  assert.strictEqual(btn2.disabled, false, 'comprarAcessorioArmario deve reabilitar botão ao terminar');
}})().catch(e => {{ console.error(e); process.exit(1); }});
"""
    proc = subprocess.run(["node", "-e", runner], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_item4a_painel_resumo_sem_conexao():
    import subprocess
    html = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "Sem conexão com o Nobi" in html
    ini = html.index("async function carregarEstadoGeral(")
    fim = html.index("function resumoDesenho(", ini)
    fn = html[ini:fim]
    runner = f"""
const assert = require('assert');
const els = {{}};
['val-cinema', 'lbl-cinema', 'val-fichas', 'val-books', 'val-diccao', 'val-bateria'].forEach(id => {{
  els[id] = {{ textContent: '0', style: {{}}, dataset: {{}} }};
}});
global.document = {{
  hidden: false,
  activeElement: null,
  getElementById: id => els[id] || null,
  querySelector: () => null,
  querySelectorAll: () => [],
}};
global.window = {{}};
global.adminConfig = {{}};
global.fetch = async () => {{ throw new Error('offline'); }};
{fn}
(async () => {{
  await carregarEstadoGeral(true);
  assert.strictEqual(els['val-cinema'].textContent, '—');
  assert.strictEqual(els['val-fichas'].textContent, '—');
  assert.strictEqual(els['val-books'].textContent, '—');
  assert.strictEqual(els['val-diccao'].textContent, '—');
  assert.strictEqual(els['val-bateria'].textContent, '—');
  assert.strictEqual(els['lbl-cinema'].textContent, 'Sem conexão com o Nobi');
}})().catch(e => {{ console.error(e); process.exit(1); }});
"""
    proc = subprocess.run(["node", "-e", runner], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_item4b_sw_api_falha_devolve_response_error():
    import subprocess
    sw = (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")
    assert "Response.error()" in sw
    assert "JSON.stringify({ ok: false" not in sw
    runner = f"""
const assert = require('assert');
const handlers = {{}};
global.self = {{
  addEventListener: (ev, cb) => {{ handlers[ev] = cb; }},
  skipWaiting: () => {{}},
  clients: {{ claim: () => {{}} }}
}};
global.fetch = async () => {{ throw new Error('net down'); }};
global.Response = Object.assign(function() {{ throw new Error('nao deveria criar json fake'); }}, {{
  error: () => ({{ __respError: true }})
}});
{sw}
(async () => {{
  let respPromise;
  handlers.fetch({{
    request: {{ method: 'GET', url: 'http://localhost/api/state', mode: 'cors' }},
    respondWith: p => {{ respPromise = p; }}
  }});
  const r = await respPromise;
  assert.deepStrictEqual(r, {{ __respError: true }});
}})().catch(e => {{ console.error(e); process.exit(1); }});
"""
    proc = subprocess.run(["node", "-e", runner], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_item4c_loja_e_missoes_sem_conexao_mantem_ultimo_numero_e_tem_tentar_de_novo():
    js = (RAIZ / "static" / "mobile" / "kid_games_mais.js").read_text(encoding="utf-8")
    assert "Espera um pouquinho, estou acordando!" in js
    assert "Tentar de novo" in js or "tentar de novo" in js.lower()
    # Não pode zerar saldo/missões silenciosamente no catch
    loja_bloco = js.split("K.registrar('loja'")[1].split("K.registrar('missoes'")[0]
    assert "catch(() => ({}))" not in loja_bloco and "catch(() => [])" not in loja_bloco
    missoes_bloco = js.split("K.registrar('missoes'")[1]
    assert ".catch(() => { missoes = []; })" not in missoes_bloco


def test_item5_kid_app_shell_ignora_voltar_por_500ms():
    import subprocess
    js = (RAIZ / "static" / "mobile" / "kid_app_shell.js").read_text(encoding="utf-8")
    assert "instalarTravaVoltar" in js
    ini = js.index("function instalarTravaVoltar()") - 32
    ini = js.index("let ultimoToqueVoltarMs")
    fim = js.index("function iniciar()")
    trava_src = js[ini:fim]
    runner = f"""
const assert = require('assert');
let now = 1000;
Date.now = () => now;
const listeners = [];
global.document = {{ addEventListener: (ev, cb, cap) => listeners.push({{ ev, cb, cap }}) }};
{trava_src}
instalarTravaVoltar();
assert.strictEqual(listeners.length, 1);
assert.strictEqual(listeners[0].cap, true);
function disparar(sel) {{
  let stopped = false;
  const ev = {{
    target: {{ closest: s => (s.includes(sel) ? {{}} : null) }},
    preventDefault: () => {{}},
    stopImmediatePropagation: () => {{ stopped = true; }},
    stopPropagation: () => {{}}
  }};
  listeners[0].cb(ev);
  return stopped;
}}
assert.strictEqual(disparar('.kid-page-back'), false, '1o toque deve passar');
now = 1200;
assert.strictEqual(disparar('.kid-page-back'), true, 'toque com 200ms deve ser ignorado');
now = 1499;
assert.strictEqual(disparar('#btn-modal-back'), true, 'toque com 499ms em #btn-modal-back deve ser ignorado');
now = 1500;
assert.strictEqual(disparar('#btn-modal-back'), false, 'toque após 500ms deve passar');
"""
    proc = subprocess.run(["node", "-e", runner], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_item6_main_activity_nao_salva_file_e_usa_servidor_local():
    java = (RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os" / "MainActivity.java").read_text(encoding="utf-8")
    usa_bloco = java.split("private static boolean usaServidorDesteCelular(String url)")[1].split("}")[0]
    assert 'startsWith("file:")' in usa_bloco or 'contains("file:")' in usa_bloco

    conectar_bloco = java.split("private void conectar(String url)")[1].split("private void lidarComErroConexao")[0]
    assert 'if (!url.trim().startsWith("file:"))' in conectar_bloco and "KEY_SERVER_URL" in conectar_bloco
    # A gravação de KEY_SERVER_URL precisa estar protegida para não salvar file:
    apos_else = conectar_bloco.split("webView.loadUrl(url);")[0]
    assert 'prefs.edit().putString(KEY_SERVER_URL' in apos_else
    idx_guarda = apos_else.rfind('if (!url.trim().startsWith("file:"))')
    idx_prefs = apos_else.rfind('prefs.edit().putString(KEY_SERVER_URL')
    assert idx_guarda != -1 and idx_prefs > idx_guarda


def test_item11_boot_receiver_garante_estado_na_atualizacao():
    java = (RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os" / "BootReceiver.java").read_text(encoding="utf-8")
    bloco_atualizou = java.split("if (atualizou)")[1].split("}")[0]
    assert "AppLockMonitorService.garantirEstado(" in bloco_atualizou


def test_item9_api_media_bonus_devolve_ganho_real_e_nao_avisa_se_zero(monkeypatch):
    import json
    import run_server as rs

    antes = rs.media_mgr._load_usage()
    alerta_antes = rs.REMOTE_STATE.get("alerta_overlay")
    try:
        u = dict(antes)
        u["bonus_minutes"] = 175
        rs.media_mgr._save_usage(u)
        rs.REMOTE_STATE["alerta_overlay"] = None
        monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: True)

        req = type("Req", (), {"json": {"minutes": 15}})()
        resp1 = rs.api_media_bonus(req)
        d1 = json.loads(resp1.body)
        assert d1["ok"] is True
        assert d1["added"] == 5
        assert d1["total_bonus"] == 180
        assert rs.REMOTE_STATE["alerta_overlay"] is not None
        assert "+5 minutos" in rs.REMOTE_STATE["alerta_overlay"]["mensagem"]

        # Agora já está no máximo (180): não entra nada e não dispara alerta para a criança
        rs.REMOTE_STATE["alerta_overlay"] = None
        resp2 = rs.api_media_bonus(req)
        d2 = json.loads(resp2.body)
        assert d2["added"] == 0
        assert "máximo" in (d2.get("mensagem") or "").lower()
        assert rs.REMOTE_STATE["alerta_overlay"] is None
    finally:
        rs.media_mgr._save_usage(antes)
        rs.REMOTE_STATE["alerta_overlay"] = alerta_antes


def test_item10_apagar_tudo_desliga_tunel_limpa_nuvem_memoria_e_wal(monkeypatch, tmp_path):
    import json
    import run_server as rs
    import config_nuvem
    import gestao_tempo_midia as _gtm
    import mensagens_pais
    from banco_dados import DatabaseManager

    db_tmp = DatabaseManager(str(tmp_path / "reset.db"))
    cfg_nuvem = tmp_path / "config_nuvem.json"
    log_tunel = tmp_path / "cloudflared.log"
    cfg_nuvem.write_text('{"ativo": true}', encoding="utf-8")
    log_tunel.write_text("log linha", encoding="utf-8")

    parou_calls = []

    class DummyTunnel:
        def __init__(self):
            self.state = {"ativo": True, "modo": "quick"}

        def parar_tunnel(self):
            parou_calls.append(True)

        def _carregar_config(self):
            return {"ativo": False, "modo": ""}

    orig_db = rs.db
    orig_tunnel = rs.tunnel_mgr
    orig_cfg_file = config_nuvem.CONFIG_NUVEM_FILE
    orig_log_file = config_nuvem.LOG_TUNEL
    orig_cfg_save = rs.brain.save_config
    orig_usage = _gtm.USAGE_PATH
    orig_uploads = mensagens_pais.UPLOADS_DIR
    orig_midia_dir = rs.familia.midia_dir
    orig_fam_cfg = rs.familia.config_path
    try:
        rs.db = db_tmp
        rs.tunnel_mgr = DummyTunnel()
        config_nuvem.CONFIG_NUVEM_FILE = str(cfg_nuvem)
        config_nuvem.LOG_TUNEL = str(log_tunel)
        _gtm.USAGE_PATH = str(tmp_path / "uso.json")
        mensagens_pais.UPLOADS_DIR = str(tmp_path / "uploads")
        rs.familia.midia_dir = str(tmp_path / "fam_midia")
        rs.familia.config_path = str(tmp_path / "fam_cfg.json")
        rs.brain.save_config = lambda: None
        rs.REMOTE_STATE["trava_reset_seq"] = 9
        rs.REMOTE_STATE["desenho_encerrado_seq"] = 12
        rs.REMOTE_STATE["cinema_apps_instalados"] = {"youtube": True}
        rs._LEITURAS_ABERTAS["x"] = (1.0, 2)
        rs._ULTIMO_AVISO_PEDIDO_DESENHO["ts"] = 999.0
        monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: True)

        # Cria conteúdo no WAL antes de apagar
        db_tmp.executar_escrita("UPDATE pote_fichas SET saldo = 55 WHERE id = 1;")

        req = type("Req", (), {"json": {"confirmar": "APAGAR"}})()
        resp = rs.api_admin_apagar_tudo(req)
        d = json.loads(resp.body)
        assert d["ok"] is True
        assert parou_calls == [True]
        assert not cfg_nuvem.exists()
        assert not log_tunel.exists()
        assert rs.REMOTE_STATE["trava_reset_seq"] == 0
        assert rs.REMOTE_STATE["desenho_encerrado_seq"] == 0
        assert rs.REMOTE_STATE["cinema_apps_instalados"] is None
        assert len(rs._LEITURAS_ABERTAS) == 0
        assert rs._ULTIMO_AVISO_PEDIDO_DESENHO["ts"] == 0.0
        assert rs.tunnel_mgr.state.get("ativo") is False
        wal = tmp_path / "reset.db-wal"
        assert (not wal.exists()) or wal.stat().st_size == 0
    finally:
        rs.db = orig_db
        rs.tunnel_mgr = orig_tunnel
        config_nuvem.CONFIG_NUVEM_FILE = orig_cfg_file
        config_nuvem.LOG_TUNEL = orig_log_file
        _gtm.USAGE_PATH = orig_usage
        mensagens_pais.UPLOADS_DIR = orig_uploads
        rs.familia.midia_dir = orig_midia_dir
        rs.familia.config_path = orig_fam_cfg
        rs.brain.save_config = orig_cfg_save
        if hasattr(db_tmp, "_local") and getattr(db_tmp._local, "conn", None):
            db_tmp._local.conn.close()


def test_item13_painel_sem_conexao_trava_e_copiar_link_local():
    import subprocess
    html = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")

    # Extrai funções alvo e testa comportamento real em Node
    fn_2fa_ini = html.index("async function carregarStatus2FAAdmin()")
    fn_2fa_fim = html.index("function checkParentalGate()", fn_2fa_ini)
    fn_apagar_ini = html.index("async function apagarTodosOsDadosLumi()")
    fn_apagar_fim = html.index("function _statusBackup(", fn_apagar_ini) if "function _statusBackup(" in html[fn_apagar_ini:] else html.index("// ---- Plano Pais PRO", fn_apagar_ini)
    fn_plano_ini = html.index("function _setPlanoStatus(")
    fn_plano_fim = html.index("// ---- Google Play Billing", fn_plano_ini)
    fn_trava_ini = html.index("async function resetarTravaConfigRemoto()")
    fn_trava_fim = html.index("async function resetarDificuldadeLivrosAdmin()", fn_trava_ini)
    fn_link_ini = html.index("function copiarLinkLocal()")
    fn_link_fim = html.index("function copiarLinkNuvem()", fn_link_ini)

    bloco = "\n".join([
        html[fn_2fa_ini:fn_2fa_fim],
        html[fn_apagar_ini:fn_apagar_fim],
        html[fn_plano_ini:fn_plano_fim],
        html[fn_trava_ini:fn_trava_fim],
        html[fn_link_ini:fn_link_fim],
    ])
    runner = f"""
const assert = require('assert');
const els = {{}};
const ids = ['adm-2fa-status', 'adm-privacidade-status', 'adm-plano-status', 'adm-wpp-status',
             'adm-licenca-codigo', 'adm-wpp-numero', 'adm-wpp-webhook', 'adm-ts-site', 'adm-ts-secret',
             'adm-2fa-codigo', 'wifi-local-link', 'adm-backup-status'];
ids.forEach(id => {{ els[id] = {{ textContent: '', value: 'x', style: {{}}, dataset: {{}} }}; }});
els['adm-licenca-codigo'].value = 'LUMI-TESTE';
els['wifi-local-link'].textContent = 'http://localhost:8000/admin';
let toasts = [];
let copiados = [];
global.document = {{ getElementById: id => els[id] || null }};
global.window = {{}};
global.showToast = t => toasts.push(t);
global.copiarTexto = (t, m) => copiados.push({{ t, m }});
global.perguntarPais = async () => 'APAGAR';
global.atualizarCardTravaConfigAndroid = () => {{}};
global.Blob = function() {{}};
global.URL = {{ createObjectURL: () => '', revokeObjectURL: () => {{}} }};
global.fetch = async () => {{ throw new Error('Failed to fetch'); }};
function _statusBackup(m) {{ els['adm-backup-status'].textContent = m; }}
let _segredo2faTemp = 'ABC';
let _ultimoPeriodoWpp = 'diario';
{bloco}
(async () => {{
  await apagarTodosOsDadosLumi();
  assert.strictEqual(els['adm-privacidade-status'].textContent, 'Sem conexão com o Nobi.', 'apagar tudo');

  await exportarBackupLumi();
  assert.strictEqual(els['adm-backup-status'].textContent, 'Sem conexão com o Nobi.', 'backup');

  await salvarConfigWhatsappAdmin();
  assert.strictEqual(els['adm-wpp-status'].textContent, 'Sem conexão com o Nobi.', 'whatsapp salvar');
  await gerarResumoWhatsappAdmin('diario');
  assert.strictEqual(els['adm-wpp-status'].textContent, 'Sem conexão com o Nobi.', 'whatsapp gerar');
  await enviarResumoWhatsappAdmin();
  assert.strictEqual(els['adm-wpp-status'].textContent, 'Sem conexão com o Nobi.', 'whatsapp enviar');

  await iniciarTrialProAdmin();
  assert.strictEqual(els['adm-plano-status'].textContent, 'Sem conexão com o Nobi.', 'plano trial');
  await ativarLicencaProAdmin();
  assert.strictEqual(els['adm-plano-status'].textContent, 'Sem conexão com o Nobi.', 'plano licenca');

  await confirmarAtivar2FA();
  assert.strictEqual(els['adm-2fa-status'].textContent, 'Sem conexão com o Nobi.', '2fa ativar');
  await desativar2FA();
  assert.strictEqual(els['adm-2fa-status'].textContent, 'Sem conexão com o Nobi.', '2fa desativar');
  await salvarTurnstileAdmin();
  assert.strictEqual(els['adm-2fa-status'].textContent, 'Sem conexão com o Nobi.', 'turnstile');

  // copiarLinkLocal sem endereço real não deve copiar
  copiarLinkLocal();
  assert.strictEqual(copiados.length, 0, 'nao pode copiar localhost fake');

  // resetarTravaConfigRemoto quando Android já travou localmente deve dizer que deu certo mesmo offline
  global.window.AndroidOS = {{ liberarManutencaoPais: () => {{}} }};
  toasts = [];
  await resetarTravaConfigRemoto();
  assert.ok(toasts.some(t => !t.startsWith('⚠️') && !t.includes('Sem conexão') && t.includes('PIN')), 'Android já travou -> sucesso: ' + toasts.join('|'));
}})().catch(e => {{ console.error(e); process.exit(1); }});
"""
    proc = subprocess.run(["node", "-e", runner], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_item12_painel_pede_o_pin_toda_vez_em_qualquer_aparelho(monkeypatch):
    import json
    import subprocess
    import run_server as rs

    # 1. Backend: aparelho novo da casa -> autenticado=False; após 1 PIN -> cookie libera autenticado=True
    cfg_bak = dict(rs.brain.config)
    rs._ADMIN_AUTH_ATTEMPTS.clear()
    try:
        rs.brain.config["parental_pin"] = "4829"
        rs.brain.config["sync_password"] = ""
        rs.brain.config["totp_ativo"] = False
        rs.brain.config["turnstile_secret_key"] = ""
        monkeypatch.setattr(rs.brain, "save_config", lambda: None)

        req_novo = type("Req", (), {"client_addr": "192.168.1.50", "headers": {}, "args": {}, "method": "GET", "path": "/api/sync/info"})()
        d_novo = json.loads(rs.api_sync_info(req_novo).body)
        assert d_novo["acesso_via_rede"] is True
        assert d_novo["de_fora"] is False
        assert d_novo["autenticado"] is False

        req_login = type("Req", (), {"client_addr": "192.168.1.50", "headers": {}, "json": {"pin": "4829"}, "method": "POST", "path": "/api/admin/pin/verificar"})()
        resp_login = rs.api_pin_verificar(req_login)
        assert resp_login.status_code == 200
        cookie = resp_login.headers["Set-Cookie"][0].split(";", 1)[0]

        req_reabriu = type("Req", (), {"client_addr": "192.168.1.50", "headers": {"Cookie": cookie}, "args": {}, "method": "GET", "path": "/api/sync/info"})()
        d_reabriu = json.loads(rs.api_sync_info(req_reabriu).body)
        assert d_reabriu["acesso_via_rede"] is True
        assert d_reabriu["de_fora"] is False
        assert d_reabriu["autenticado"] is True
    finally:
        rs.brain.config.clear()
        rs.brain.config.update(cfg_bak)
        rs._ADMIN_AUTH_ATTEMPTS.clear()

    # 2. Frontend: ter entrado antes não abre o Painel. O PIN é pedido toda vez, também no aparelho conhecido da casa,
    #    e a tela volta a travar (a 6.21.17 tinha criado um atalho de 30 dias aqui).
    html = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    ini_gate = html.index("async function prepararGateRedeAes256()")
    fim_gate = html.index("function erroNoPortao(", ini_gate)
    bloco = html[ini_gate:fim_gate]
    runner = f"""
const assert = require('assert');
function makeEnv(syncInfo) {{
  const store = {{}};
  const modal = {{ style: {{ display: 'flex' }} }};
  const els = {{
    'parental-gate-modal': modal,
    'gate-pin-input': {{ value: '', style: {{}}, focus: () => {{}} }},
    'gate-texto': {{ textContent: '' }},
    'gate-titulo': {{ textContent: '' }},
    'gate-sub': {{ textContent: '' }},
    'gate-2fa-wrap': {{ style: {{ display: 'none' }} }},
    'gate-turnstile-wrap': {{ style: {{ display: 'none' }}, dataset: {{}} }},
    'gate-aes-badge': {{ style: {{ display: 'none' }} }},
  }};
  global.sessionStorage = {{
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => {{ store[k] = String(v); }},
    removeItem: k => {{ delete store[k]; }},
  }};
  global.document = {{
    hidden: false,
    getElementById: id => els[id] || null,
    addEventListener: () => {{}},
  }};
  global.window = {{ addEventListener: () => {{}} }};
  global.performance = {{ getEntriesByType: () => [{{ type: 'navigate' }}] }};
  global.location = {{ search: '', pathname: '/pais', hash: '', hostname: '192.168.1.50' }};
  global.navigator = {{ userAgent: 'Mozilla/5.0' }};
  global.fetch = async () => ({{ json: async () => syncInfo }});
  global.sincronizarQuotaSessaoPainel = () => {{}};
  global.aplicarAdaptacaoDispositivo = () => {{}};
  global.mostrarEl = () => {{}};
  global.textosDoPortao = () => {{}};
  global.pinDosPaisNoAndroid = () => false;
  global.iniciarMonitorAlertasUniversalPais = () => {{}};
  global.recarregarEstatisticasFala = () => {{}};
  global.carregarInfoSyncPais = () => {{}};
  global.carregarStatus2FAAdmin = () => {{}};
  global.conferirVersaoNova = () => {{}};
  global.setTimeout = () => 0;
  global.setInterval = () => 0;
  return {{
    modal, store,
    run: (extra) => eval('let _syncMetaRede = null, _ultimoSyncInfo = null, _painelSeparado = false;\\n' + {json.dumps(bloco)} + '\\n' + extra)
  }};
}}
(async () => {{
  // Caso A: aparelho novo da casa (autenticado: false) -> pede PIN
  {{
    const env = makeEnv({{ ok: true, acesso_via_rede: true, de_fora: false, autenticado: false }});
    env.run('checkParentalGate();');
    await new Promise(r => setImmediate(r));
    assert.strictEqual(env.modal.style.display, 'flex', 'aparelho novo deve pedir PIN');
  }}
  // Caso B: aparelho da casa já autenticado (autenticado: true) -> pede o PIN do mesmo jeito e retrava
  {{
    const env = makeEnv({{ ok: true, acesso_via_rede: true, de_fora: false, autenticado: true }});
    let retravarFn;
    global.__capturarRetravar = fn => {{ retravarFn = fn; }};
    env.run('__capturarRetravar(retravarPainel); checkParentalGate();');
    await new Promise(r => setImmediate(r));
    assert.strictEqual(env.modal.style.display, 'flex', 'aparelho da casa já autenticado também pede o PIN');
    assert.notStrictEqual(env.store['jarvis_parental_unlocked'], 'true');
    env.modal.style.display = 'none';                  // digitou o PIN e entrou
    env.store['jarvis_parental_unlocked'] = 'true';
    retravarFn();                                      // saiu e voltou, ou ficou parado
    await new Promise(r => setImmediate(r));
    assert.strictEqual(env.modal.style.display, 'flex', 'aparelho da casa volta a pedir o PIN');
    assert.notStrictEqual(env.store['jarvis_parental_unlocked'], 'true');
  }}
  // Caso C: próprio celular da criança (acesso_via_rede: false) -> CONTINUA pedindo PIN
  {{
    const env = makeEnv({{ ok: true, acesso_via_rede: false, de_fora: false, autenticado: true }});
    env.run('checkParentalGate();');
    await new Promise(r => setImmediate(r));
    assert.strictEqual(env.modal.style.display, 'flex', 'celular da criança sempre pede PIN');
  }}
  // Caso D: acesso de fora (de_fora: true) -> não usa atalho de aparelho de casa
  {{
    const env = makeEnv({{ ok: true, acesso_via_rede: true, de_fora: true, autenticado: true }});
    env.run('checkParentalGate();');
    await new Promise(r => setImmediate(r));
    assert.strictEqual(env.modal.style.display, 'flex', 'acesso de fora mantém regra estrita');
  }}
}})().catch(e => {{ console.error(e); process.exit(1); }});
"""
    proc = subprocess.run(["node", "-e", runner], capture_output=True, text=True, check=False)
    assert proc.returncode == 0, proc.stderr or proc.stdout

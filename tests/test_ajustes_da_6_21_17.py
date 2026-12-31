"""O que a 6.21.17 mudou sem querer: missão paga no dia errado, resumo do WhatsApp zerado e trava que não obedecia."""
import datetime
import json
import sqlite3
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[1]
MOEDAS = 7


def _dia(atras=0):
    return (datetime.date.today() - datetime.timedelta(days=atras)).isoformat()


def _fechar(banco):
    if getattr(getattr(banco, "_local", None), "conn", None):
        banco._local.conn.close()


# --------------------------------------------------------------------------- missões
@pytest.fixture
def missoes(tmp_path, monkeypatch):
    import banco_dados as bd
    banco = bd.DatabaseManager(str(tmp_path / "missoes.db"))
    monkeypatch.setattr(bd, "db", banco)
    yield bd
    _fechar(banco)


def _saldo(bd):
    from economia_fichas import TokenEconomyManager
    return TokenEconomyManager(bd.db).obter_saldo()


def _situacao(bd, mid):
    return next(m for m in bd.listar_missoes_rotina() if m["id"] == mid)["status_aprovacao"]


def test_aprovar_a_missao_de_hoje_vale_para_hoje_mesmo_com_avisos_antigos(missoes):
    bd = missoes
    mid = bd.adicionar_missao_rotina("Escovar os dentes", recompensa_moedas=MOEDAS, icone="🦷", trava_tela=True)
    for atras in (5, 1, 0):
        bd.sinalizar_missao_crianca(mid, data_dia=_dia(atras))
    antes = _saldo(bd)
    assert bd.obter_missao_bloqueante_hoje()["id"] == mid

    r = bd.cumprir_missao_rotina(mid)
    assert r["ok"] and r["data_dia"] == _dia() and r["liberou_tela"] is True
    assert _situacao(bd, mid) == "CONCLUIDA" and bd.obter_missao_bloqueante_hoje() is None, "um toque só libera a tela"
    assert _saldo(bd) == antes + MOEDAS

    # o aviso de ontem continua esperando; aprovado, paga o dia dele e não diz que liberou a tela
    assert [a["data_dia"] for a in bd.listar_missoes_aguardando_anteriores()] == [_dia(1)]
    r = bd.cumprir_missao_rotina(mid, data_dia=_dia(1))
    assert r["ok"] and r["data_dia"] == _dia(1) and r["liberou_tela"] is False
    assert _saldo(bd) == antes + 2 * MOEDAS and bd.listar_missoes_aguardando_anteriores() == []


def test_marcar_como_feita_vale_para_hoje_e_nao_mexe_no_aviso_de_ontem(missoes):
    bd = missoes
    mid = bd.adicionar_missao_rotina("Arrumar a cama", recompensa_moedas=MOEDAS)
    bd.sinalizar_missao_crianca(mid, data_dia=_dia(1))
    assert bd.cumprir_missao_rotina(mid)["data_dia"] == _dia()
    assert _situacao(bd, mid) == "CONCLUIDA" and len(bd.listar_missoes_aguardando_anteriores()) == 1


def test_pedir_para_fazer_de_novo_devolve_a_de_hoje_mesmo_com_aviso_antigo(missoes):
    bd = missoes
    mid = bd.adicionar_missao_rotina("Guardar os brinquedos", recompensa_moedas=MOEDAS)
    bd.sinalizar_missao_crianca(mid, data_dia=_dia(1))
    bd.sinalizar_missao_crianca(mid)
    bd.cumprir_missao_rotina(mid)
    assert bd.reabrir_missao_rotina(mid)["ok"]
    assert _situacao(bd, mid) == "PENDENTE" and len(bd.listar_missoes_aguardando_anteriores()) == 1
    # "Não aprovar" no aviso de ontem tira só ele, sem moedas
    antes = _saldo(bd)
    assert bd.reabrir_missao_rotina(mid, data_dia=_dia(1))["ok"]
    assert bd.listar_missoes_aguardando_anteriores() == [] and _saldo(bd) == antes


def test_aviso_antigo_diz_o_dia_certo_e_sai_da_lista_sozinho(missoes):
    bd = missoes
    mid = bd.adicionar_missao_rotina("Ler um livro", recompensa_moedas=MOEDAS)
    for atras in (1, 2, 3, 4, 30):
        bd.sinalizar_missao_crianca(mid, data_dia=_dia(atras))
    lista = bd.listar_missoes_aguardando_anteriores()
    tres = _dia(3)
    assert [a["etiqueta_quando"] for a in lista] == ["Feita ontem", "Feita anteontem", f"Feita no dia {tres[8:10]}/{tres[5:7]}"]
    assert [a["feita_ontem"] for a in lista] == [True, False, False]


def test_aviso_ja_respondido_em_outra_tela_nao_paga_de_novo(missoes):
    bd = missoes
    mid = bd.adicionar_missao_rotina("Comer a fruta", recompensa_moedas=MOEDAS)
    bd.sinalizar_missao_crianca(mid, data_dia=_dia(1))
    bd.reabrir_missao_rotina(mid, data_dia=_dia(1))
    antes = _saldo(bd)
    r = bd.cumprir_missao_rotina(mid, data_dia=_dia(1))
    assert r["ok"] is False and _saldo(bd) == antes


def test_so_diz_que_liberou_a_tela_quando_nao_sobrou_outra_travando(missoes):
    bd = missoes
    a = bd.adicionar_missao_rotina("Tomar banho", trava_tela=True)
    b = bd.adicionar_missao_rotina("Fazer a lição", trava_tela=True)
    assert bd.cumprir_missao_rotina(a)["liberou_tela"] is False and bd.obter_missao_bloqueante_hoje()["id"] == b
    assert bd.cumprir_missao_rotina(b)["liberou_tela"] is True and bd.obter_missao_bloqueante_hoje() is None


# --------------------------------------------------------------------------- resumo do WhatsApp
TABELA_ANTIGA = """CREATE TABLE uso_tempo_midia (
    data_iso TEXT PRIMARY KEY, segundos_assistidos INTEGER NOT NULL DEFAULT 0, livros_lidos INTEGER NOT NULL DEFAULT 0,
    livros_ids_json TEXT NOT NULL DEFAULT '[]', minutos_bonus INTEGER NOT NULL DEFAULT 0,
    ciclos_liberados INTEGER NOT NULL DEFAULT 0, atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    pais_liberado_ate_seg INTEGER NOT NULL DEFAULT 0, sessoes_leitura INTEGER NOT NULL DEFAULT 0,
    leitura_ate_seg INTEGER NOT NULL DEFAULT 0, livros_desde_liberacao INTEGER NOT NULL DEFAULT 0,
    encerrado_pelos_pais INTEGER NOT NULL DEFAULT 0{mais});"""
DA_6_21_16 = ""
DA_6_21_17 = ", segundos_assistidos_reais INTEGER NOT NULL DEFAULT 0"  # os dias guardados ficaram com zero


def _banco_ja_usado(caminho, mais):
    """Um celular que já vinha sendo usado: 20 minutos por dia, hoje e nos 5 dias anteriores."""
    from banco_dados import DatabaseManager
    _fechar(DatabaseManager(caminho))
    con = sqlite3.connect(caminho)
    con.execute("DROP TABLE uso_tempo_midia;")
    con.execute(TABELA_ANTIGA.format(mais=mais))
    con.executemany("INSERT INTO uso_tempo_midia (data_iso, segundos_assistidos) VALUES (?, 1200);", [(_dia(k),) for k in range(6)])
    con.commit()
    con.close()
    return DatabaseManager(caminho)  # atualizou o app: abre de novo


def _minutos(rs, dias):
    return rs._numeros_do_periodo(dias)["minutos"]


@pytest.mark.parametrize("mais", [DA_6_21_16, DA_6_21_17], ids=["vindo da 6.21.16", "vindo da 6.21.17"])
def test_resumo_nao_perde_o_tempo_ja_guardado_ao_atualizar(tmp_path, monkeypatch, mais):
    import run_server as rs
    from gestao_tempo_midia import MediaTimeManager
    from jarvis_brain import JarvisBrain
    banco = _banco_ja_usado(str(tmp_path / "nobi.db"), mais)
    monkeypatch.setattr(rs, "db", banco)
    try:
        assert (_minutos(rs, 1), _minutos(rs, 7)) == (20, 120)
        # hoje continua de onde estava, e "Acabar o desenho" não aumenta o número
        tempo = MediaTimeManager(JarvisBrain(), database=banco)
        tempo.brain.config["media_daily_minutes"] = 60
        tempo.brain.config["require_book_before_media"] = False
        tempo.add_watched_seconds(120)
        assert (_minutos(rs, 1), _minutos(rs, 7)) == (22, 122)
        tempo.revoke_all_media_time()
        assert tempo.check_permission()["allowed"] is False
        assert (_minutos(rs, 1), _minutos(rs, 7)) == (22, 122)
    finally:
        _fechar(banco)


def test_resumo_conta_os_dias_de_um_backup_antigo(tmp_path, monkeypatch):
    import backup_dados
    import run_server as rs
    from banco_dados import DatabaseManager
    antigo = str(tmp_path / "antigo.db")
    _fechar(_banco_ja_usado(antigo, DA_6_21_16))
    copia = backup_dados.exportar(antigo, {})
    uso = copia["tabelas"]["uso_tempo_midia"]
    for linha in uso["linhas"]:
        linha.pop("segundos_vistos", None)  # o arquivo guardado pela versão antiga não tem essa medida
    uso["colunas"] = [c for c in uso["colunas"] if c != "segundos_vistos"]
    novo = DatabaseManager(str(tmp_path / "novo.db"))
    monkeypatch.setattr(rs, "db", novo)
    try:
        assert backup_dados.importar(novo.db_path, copia)["ok"]
        assert (_minutos(rs, 1), _minutos(rs, 7)) == (20, 120)
    finally:
        _fechar(novo)


# --------------------------------------------------------------------------- "Voltar a pedir o PIN agora"
def test_voltar_a_pedir_o_pin_funciona_depois_de_apagar_tudo_ou_reiniciar(monkeypatch):
    """O celular da criança só obedece a um número maior que o último que viu."""
    import run_server as rs
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: True)
    monkeypatch.setitem(rs.REMOTE_STATE, "trava_reset_seq", 0)
    apertar = lambda: json.loads(rs.api_admin_trava_reset(None).body)["trava_reset_seq"]  # noqa: E731
    visto = [apertar(), apertar(), apertar()]
    assert visto == sorted(set(visto)), "cada toque é um número maior"
    rs.REMOTE_STATE["trava_reset_seq"] = 0  # é o que "Apagar todos os dados" e reiniciar o servidor fazem
    monkeypatch.setattr(rs.time, "time", lambda agora=rs.time.time() + 60: agora)
    assert apertar() > visto[-1]

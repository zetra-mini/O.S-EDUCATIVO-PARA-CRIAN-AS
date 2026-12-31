"""Ler de verdade: pular as páginas não libera o desenho (só passa a página depois de ouvir)."""
import asyncio
import time
from pathlib import Path
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent


def test_servidor_recusa_livro_pulado_e_aceita_lido():
    from microdot.test_client import TestClient
    import run_server

    async def fluxo():
        c = TestClient(run_server.app)
        await c.post("/api/book-started", body={"book_id": "teste_pulo", "paginas": 5})
        r = await c.post("/api/book-finished", body={"book_id": "teste_pulo"})
        assert r.json["ok"] is False and r.json["motivo"] == "leitura_rapida"
        assert r.json["faltam_seg"] > 0
        # nem abriu o livro: também não conta
        r = await c.post("/api/book-finished", body={"book_id": "nunca_abriu"})
        assert r.json["ok"] is False
        # ficou o tempo de ouvir as 5 páginas
        run_server._LEITURAS_ABERTAS["teste_pulo"] = (time.monotonic() - 5 * run_server.SEGUNDOS_MINIMOS_POR_PAGINA - 1, 5)
        antes = run_server.media_mgr.get_books_read_today()
        r = await c.post("/api/book-finished", body={"book_id": "teste_pulo"})
        assert r.json["ok"] is True and r.json["books_read_today"] == antes + 1
        # pais desligaram a exigência: vale como antes
        run_server.brain.config["leitura_exigir_ouvir"] = False
        r = await c.post("/api/book-finished", body={"book_id": "sem_exigir"})
        assert r.json["ok"] is True

    cfg = dict(run_server.brain.config)
    try:
        asyncio.run(fluxo())
    finally:
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg)
        run_server.brain.save_config()


def test_leitores_travam_a_proxima_pagina_ate_ouvir():
    kid = (RAIZ / "static/mobile/kid_jogos_classicos.js").read_text(encoding="utf-8")
    assert "if (paginaTravada()) { avisarTravado(); return; }" in kid
    assert "if (paginaTravada()) avisarTravado(); else irPara(pag + 1);" in kid   # arrastar também respeita
    assert "/api/book-started" in kid
    hud = texto_principal()
    assert "if (travada()) { avisoTravado(e.currentTarget); return; }" in hud
    assert "/api/book-started" in hud
    # o tempo mínimo do servidor por página nunca é maior que o do leitor (3 s por página)
    import run_server
    assert run_server.SEGUNDOS_MINIMOS_POR_PAGINA <= 3


def test_releitura_ja_premiada_conta_para_desenho_e_config_preservada_no_backup():
    from microdot.test_client import TestClient
    import backup_dados
    import jarvis_brain
    import run_server

    # 1. Novas chaves existem em DEFAULT_CONFIG e sobrevivem ao filtro de backup
    for k in ("cinema_divisao", "leitura_exigir_ouvir", "cinema_youtube", "cinema_netflix"):
        assert k in jarvis_brain.DEFAULT_CONFIG
    filtrado = backup_dados.filtrar_config_segura(
        {"cinema_divisao": "dividir", "leitura_exigir_ouvir": True},
        chaves_permitidas=set(jarvis_brain.DEFAULT_CONFIG.keys()),
    )
    assert filtrado == {"cinema_divisao": "dividir", "leitura_exigir_ouvir": True}
    assert "divisao_cinema" in backup_dados.TABELAS_FORA

    # 2. Releitura no mesmo dia com ja_premiado=True incrementa books_read_today sem duplicar fichas
    async def fluxo():
        c = TestClient(run_server.app)
        run_server._LEITURAS_ABERTAS["relido"] = (time.monotonic() - 20, 4)
        antes_livros = run_server.media_mgr.get_books_read_today()
        antes_pote = run_server.token_mgr.obter_status_pote()["saldo"]
        r = await c.post("/api/book-finished", body={"book_id": "relido", "ja_premiado": True})
        assert r.json["ok"] is True
        assert r.json["books_read_today"] == antes_livros + 1
        assert run_server.token_mgr.obter_status_pote()["saldo"] == antes_pote

    asyncio.run(fluxo())

    # 3. Ouvir de novo reinicia sessão e b.animate tem guard para WebView antigo
    hud = texto_principal()
    assert "reiniciarSessaoLeituraHud(" in hud
    assert "typeof b.animate === 'function'" in hud

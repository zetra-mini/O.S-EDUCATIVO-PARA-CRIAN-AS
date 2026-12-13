# -*- coding: utf-8 -*-
import datetime
import planos_assinatura as pa


def test_novo_usuario_comeca_em_trial_7_dias():
    estado = pa.resolver_estado_plano({})
    assert estado["plano_efetivo"] == "trial"
    assert estado["em_trial"] is True
    assert estado["is_pro"] is True
    assert estado["dias_restantes"] >= 6
    assert estado["ia_padrao"] == "local"
    assert estado["limites"]["ia_local"] is True
    assert estado["limites"]["travar_tela_missao"] is True


def test_trial_expirado_volta_para_free_com_limites():
    inicio = datetime.datetime(2026, 1, 1, 12, 0, tzinfo=datetime.timezone.utc)
    fim = inicio + datetime.timedelta(days=7)
    cfg = {
        "plano_assinatura": "trial",
        "plano_trial_inicio": inicio.isoformat(),
        "plano_trial_fim": fim.isoformat(),
        "plano_trial_usado": True,
    }
    depois = inicio + datetime.timedelta(days=9)
    estado = pa.resolver_estado_plano(cfg, agora=depois)
    assert estado["plano_efetivo"] == "free"
    assert estado["is_pro"] is False
    assert estado["limites"]["ia_local"] is True
    assert estado["limites"]["max_missoes_ativas"] == 3

    ok_3, _ = pa.plano_permite(cfg, "nova_missao", quantidade_atual=2, agora=depois)
    assert ok_3 is True
    ok_4, msg_4 = pa.plano_permite(cfg, "nova_missao", quantidade_atual=3, agora=depois)
    assert ok_4 is False
    assert "3 missões" in msg_4

    ok_travar, _ = pa.plano_permite(cfg, "travar_tela_missao", agora=depois)
    assert ok_travar is False

    ok_wpp, _ = pa.plano_permite(cfg, "resumo_whatsapp", agora=depois)
    assert ok_wpp is False


def test_licenca_offline_valida_invalida_e_expirada():
    codigo = pa.gerar_codigo_licenca("pai@exemplo.com", plano="pro", dias_validade=30, segredo="segredo-teste")
    assert codigo.startswith("LUMI-")

    ok, dados = pa.validar_codigo_licenca(codigo, segredo="segredo-teste")
    assert ok is True
    assert dados["email"] == "pai@exemplo.com"
    assert dados["plano"] == "pro"

    # Assinatura adulterada
    ok_bad, _ = pa.validar_codigo_licenca(codigo[:-4] + "0000", segredo="segredo-teste")
    assert ok_bad is False

    # Expirada no futuro
    futuro = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=45)
    ok_exp, dados_exp = pa.validar_codigo_licenca(codigo, segredo="segredo-teste", agora=futuro)
    assert ok_exp is False
    assert "expirada" in dados_exp["erro"].lower()


def test_resumo_whatsapp_formatado_e_link():
    res = pa.montar_resumo_whatsapp(
        nome_crianca="Léo",
        estrelas=42,
        livros_lidos=3,
        missoes=[
            {"titulo": "Guardar brinquedos", "concluida": True},
            {"titulo": "Ler 1 historinha", "concluida": False},
        ],
        minutos_desenho_restantes=15,
        periodo="diario",
        numero_whatsapp="+55 (11) 99999-8888",
    )
    assert res["periodo"] == "diario"
    assert "Léo" in res["texto"]
    assert "IA 100% local" in res["texto"]
    assert res["missoes_concluidas"] == 1
    assert res["missoes_pendentes"] == 1
    assert res["whatsapp_url"].startswith("https://wa.me/5511999998888?text=")


def test_backup_nao_exporta_nem_injeta_campos_de_plano():
    import backup_dados

    for chave in ("plano_assinatura", "plano_pro_expira_em", "plano_trial_fim", "whatsapp_bridge_webhook"):
        assert chave in backup_dados.CONFIG_FORA
    filtrado = backup_dados.filtrar_config_segura(
        {"child_name": "Léo", "plano_assinatura": "pro", "whatsapp_bridge_webhook": "http://x"}
    )
    assert filtrado == {"child_name": "Léo"}


def test_endpoints_plano_e_resumo_whatsapp():
    import asyncio
    from microdot.test_client import TestClient
    import run_server

    async def _fluxo():
        client = TestClient(run_server.app)
        r_plano = await client.get("/api/admin/plano")
        assert r_plano.status_code == 200
        dados = r_plano.json
        assert dados["ok"] is True
        assert dados["plano"]["ia_padrao"] == "local"

        # Ativa licença PRO offline válida
        codigo = pa.gerar_codigo_licenca("familia@lumikids.com.br", plano="pro", dias_validade=30)
        r_lic = await client.post("/api/admin/plano/ativar_licenca", body={"codigo": codigo})
        assert r_lic.status_code == 200
        assert r_lic.json["plano"]["plano_efetivo"] == "pro"

        # Gera resumo WhatsApp
        r_wpp = await client.get("/api/admin/resumo_whatsapp?periodo=diario")
        assert r_wpp.status_code == 200
        assert "Lumi Kids" in r_wpp.json["resumo"]["texto"]

    cfg_orig = dict(run_server.brain.config)
    try:
        asyncio.run(_fluxo())
    finally:
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg_orig)
        run_server.brain.save_config()

# -*- coding: utf-8 -*-
import asyncio
import datetime
from pathlib import Path
import planos_assinatura as pa

# Par RSA-2048 descartável exclusivamente para testes unitários (não é a chave de produção)
_TEST_N1 = int(
    "0x9dcadd0f0a4d64272b153574f550e430a1fb4c2d5b039935ff9c6d19a906d7439ededc166fc6fb8a59b5775610814399944d18b726fac2c4e6674bcf69d43d2d6cf2c6f7065ea89045889675551b63cd2d2101611d4bc1e8e3e08cfbcf81043b73cbad0e15e7edf0ba4614d7b0b5e4dacecd24be2535aad7c800d448cb21963de6fcf327c1784ccb05f58798748ab313edbaf563ec8a713150b1a21d98ca60042194d90a73545ae34cd0523f848f2547530adb30015f304e472dd112f524f3598e3969af3d3788214dd4ea7a61bd86f3a0d99e36494f7adc07aae4951c064a40c54741645a6cc88312b130133c10d2d06408ae6c9904fed045f710b776473b3d",
    16,
)
_TEST_D1 = int(
    "0x17a0d2bcb77de29b1c3ac9cd76154ddb9bcb3b45fe14aa32f425780f83f30ff5ad403bfebec5877c83cb1ba5449ac6afa463186a0753e77f2a97ef39e38eb23684d3a49d9afe3e5ee98ff6cfcd15be8fc6768f1ea6ba1068650486b807ae39c9aea0f78cb36a63d94cb0c530388d9449264c8123040411a2cc429631ec51098e8676dca7fd57649b935752a7f4819cdb30eff28bb0a7969e47ac38f45e81816a1ed6b5fcaab61fa2c2572160329ecab841f120044d8b5009b1b07e386f6f24a33db76393e53eecb811fa6f7ed87722e7b6cb181778a7bca1e2cefb8402b5637b4019ba4e2569652aa254ebf89f89808c92909ed25b9485c69af67122fcd0e7d5",
    16,
)
_TEST_N2 = int(
    "0xad95ffa0b1fae2020d24fdcddf8d01c1ad2c8c84a42ace4b86fe0353a9b5b98e422552eea4ac21fc1400543437a5faec9cc7ff62d0dd8cf760f33a940952c0bb7ef02ab0b904b0342e84066699c98e2e1f2a41644603a2d73ba76003695399c9015d77a14356e2c3daea1f3d4006f73eb33e3769787f955c4c51529b70557ee980374156410271848d0eca0036cba285c3bda4b0959c3200cb8bea19d694d907f8adb4b8d53944cbf21145426b85e36513b17ab7c5c16331cb506d9bf6c53aef925ef6c889bcbe32780c7785f5f9d92ec89b407cd8b8296180b321e141decb4018170851e06f42c4f941e40833dbfb45f6b29ce61319bb6a42608431b7ac473b",
    16,
)


def _der(tag, conteudo):
    n = len(conteudo)
    tam = bytes([n]) if n < 128 else bytes([0x80 | ((n.bit_length() + 7) // 8)]) + n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([tag]) + tam + conteudo


def _int_der(v):
    b = v.to_bytes((v.bit_length() + 7) // 8 + 1, "big").lstrip(b"\x00")
    if b[0] & 0x80:
        b = b"\x00" + b
    return _der(0x02, b)


def _spki_b64(n, e=65537):
    """Chave pública no formato da Play Console (X.509 SubjectPublicKeyInfo, base64)."""
    import base64
    alg = _der(0x30, bytes.fromhex("06092a864886f70d0101010500"))
    rsa = _der(0x30, _int_der(n) + _int_der(e))
    return base64.b64encode(_der(0x30, alg + _der(0x03, b"\x00" + rsa))).decode()


def _recibo_play(produto, token, n=_TEST_N1, d=_TEST_D1, pacote="br.com.nobikids.pais", estado=0):
    """Recibo como a Google Play gera, assinado (RSA PKCS#1 v1.5 + SHA1) com a chave de teste."""
    import base64, hashlib, json as _json
    recibo = _json.dumps({"orderId": "GPA.1", "packageName": pacote, "productId": produto,
                          "purchaseTime": 1, "purchaseState": estado, "purchaseToken": token})
    t = bytes.fromhex("3021300906052b0e03021a05000414") + hashlib.sha1(recibo.encode()).digest()
    em = b"\x00\x01" + b"\xff" * (256 - len(t) - 3) + b"\x00" + t
    sig = pow(int.from_bytes(em, "big"), d, n).to_bytes(256, "big")
    return recibo, base64.b64encode(sig).decode()


def test_modo_padrao_codigo_aberto_100_gratuito():
    assert pa.MODO_CODIGO_ABERTO_GRATUITO is True
    estado = pa.resolver_estado_plano({})
    assert estado["open_source"] is True
    assert estado["is_pro"] is True
    assert estado["vitalicio"] is True
    assert estado["ia_padrao"] == "local"
    assert pa.plano_permite({}, "nova_missao", quantidade_atual=50) == (True, "")
    assert pa.plano_permite({}, "app_sempre_liberado", quantidade_atual=20) == (True, "")
    assert pa.plano_permite({}, "travar_tela_missao") == (True, "")
    assert pa.plano_permite({}, "resumo_whatsapp") == (True, "")


def test_novo_usuario_comeca_em_trial_7_dias(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    estado = pa.resolver_estado_plano({})
    assert estado["plano_efetivo"] == "trial"
    assert estado["em_trial"] is True
    assert estado["is_pro"] is True
    assert estado["dias_restantes"] >= 6
    assert estado["ia_padrao"] == "local"
    assert estado["limites"]["ia_local"] is True
    assert estado["limites"]["travar_tela_missao"] is True


def test_trial_expirado_volta_para_free_com_limites(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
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


def test_anti_tamper_editar_config_json_sem_token_rsa_nao_libera_pro(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    # Mesmo se alguém com root editar config.json para "plano_assinatura": "pro",
    # sem um token RSA-2048 assinado pela chave privada o app volta para "free".
    cfg_adulterada = {
        "plano_assinatura": "pro",
        "plano_pro_expira_em": "2099-12-31T23:59:59+00:00",
        "plano_licenca_token": "",
    }
    estado = pa.resolver_estado_plano(cfg_adulterada)
    assert estado["plano_efetivo"] == "free"
    assert estado["is_pro"] is False


def test_licenca_rsa2048_valida_vitalicia_adulterada_e_expirada(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    n, d = _TEST_N1, _TEST_D1

    # Licença mensal válida
    codigo = pa.assinar_codigo_licenca_rsa("pai@exemplo.com", n, d, plano="pro", dias_validade=30)
    assert codigo.startswith("LUMI2-")
    ok, dados = pa.validar_codigo_licenca(codigo, public_n=n)
    assert ok is True
    assert dados["email"] == "pai@exemplo.com"
    assert dados["plano"] == "pro"
    assert dados["vitalicia_dev"] is False

    # Licença vitalícia da família do criador
    cod_dev = pa.assinar_codigo_licenca_rsa("criador@familia.local", n, d, vitalicia_dev=True)
    ok_dev, dados_dev = pa.validar_codigo_licenca(cod_dev, public_n=n)
    assert ok_dev is True
    assert dados_dev["vitalicia_dev"] is True
    assert dados_dev["expira_em"] == "2099-12-31"
    est_dev = pa.resolver_estado_plano({"plano_assinatura": "pro", "plano_licenca_token": cod_dev}, public_n=n)
    assert est_dev["plano_efetivo"] == "pro"
    assert est_dev["vitalicia_dev"] is True
    assert "Vitalício" in est_dev["nome_plano"]

    # Assinatura adulterada
    ok_bad, _ = pa.validar_codigo_licenca(codigo[:-4] + "AAAA", public_n=n)
    assert ok_bad is False

    # Tentativa com outra chave pública (simula keygen com chave falsa)
    ok_fake, _ = pa.validar_codigo_licenca(codigo, public_n=_TEST_N2)
    assert ok_fake is False

    # Expirada no futuro
    futuro = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=45)
    ok_exp, dados_exp = pa.validar_codigo_licenca(codigo, agora=futuro, public_n=n)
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

    for chave in (
        "plano_assinatura",
        "plano_pro_expira_em",
        "plano_trial_fim",
        "plano_licenca_token",
        "whatsapp_bridge_webhook",
    ):
        assert chave in backup_dados.CONFIG_FORA
    filtrado = backup_dados.filtrar_config_segura(
        {"child_name": "Léo", "plano_assinatura": "pro", "plano_licenca_token": "LUMI2-x.y"}
    )
    assert filtrado == {"child_name": "Léo"}


def test_endpoints_plano_e_resumo_whatsapp():
    from microdot.test_client import TestClient
    import run_server

    async def _fluxo():
        client = TestClient(run_server.app)
        r_plano = await client.get("/api/admin/plano")
        assert r_plano.status_code == 200
        dados = r_plano.json
        assert dados["ok"] is True
        assert dados["plano"]["ia_padrao"] == "local"

        # Código forjado deve ser rejeitado com HTTP 400
        r_bad = await client.post("/api/admin/plano/ativar_licenca", body={"codigo": "LUMI2-ZmFrZQ.ZmFrZQ"})
        assert r_bad.status_code == 400

        # Gera resumo WhatsApp (trial inicial ativo permite)
        r_wpp = await client.get("/api/admin/resumo_whatsapp?periodo=diario")
        assert r_wpp.status_code == 200
        assert "Nobi Kids" in r_wpp.json["resumo"]["texto"]

    cfg_orig = dict(run_server.brain.config)
    chave_orig = pa.PLAY_CHAVE_LICENCA_B64
    pa.PLAY_CHAVE_LICENCA_B64 = _spki_b64(_TEST_N1)
    try:
        asyncio.run(_fluxo())
    finally:
        pa.PLAY_CHAVE_LICENCA_B64 = chave_orig
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg_orig)
        run_server.brain.save_config()


def test_adblock_status_remoto_e_regras_android():
    from microdot.test_client import TestClient
    import run_server

    async def _fluxo():
        client = TestClient(run_server.app)
        r_post = await client.post(
            "/api/android/adblock_status",
            body={
                "webview_ativo": True,
                "bloqueados": 17,
                "dns_ativo": True,
                "dns_host": "family.adguard-dns.com",
                "suporta_dns_privado": True,
            },
        )
        assert r_post.status_code == 200
        r_get = await client.get("/api/admin/adblock_status")
        assert r_get.status_code == 200
        st = r_get.json["status"]
        assert st["reportado"] is True
        assert st["dns_ativo"] is True
        assert st["dns_host"] == "family.adguard-dns.com"
        assert st["bloqueados"] == 17

    asyncio.run(_fluxo())

    base = Path(__file__).resolve().parent.parent
    adblock_java = (base / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/AdBlockEngine.java").read_text(encoding="utf-8")
    for dom in ("imasdk.googleapis.com", "2mdn.net", "pangle.io", "samsungads.com", "/api/stats/ads"):
        assert dom in adblock_java

    main_java = (base / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/MainActivity.java").read_text(encoding="utf-8")
    assert "AdBlockEngine.FAMILY_DNS_HOST" in main_java


def test_play_billing_sincronizacao_e_integracao_pais(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    from microdot.test_client import TestClient
    import run_server

    async def _fluxo():
        client = TestClient(run_server.app)
        recibo, assinatura = _recibo_play("lumi_pais_pro_mensal", "tok_google_play_billing_valido_123456")
        r_sync = await client.post(
            "/api/admin/plano/sincronizar_play",
            body={
                "pro_ativo": True,
                "produto_ativo": "lumi_pais_pro_mensal",
                "order_id": "GPA.1234-5678-9012-34567",
                "purchase_token": "tok_google_play_billing_valido_123456",
                "recibo_json": recibo,
                "recibo_assinatura": assinatura,
            },
        )
        assert r_sync.status_code == 200
        plano = r_sync.json["plano"]
        assert plano["plano_efetivo"] == "pro"
        assert plano["origem_pro"] == "google_play"

    cfg_orig = dict(run_server.brain.config)
    chave_orig = pa.PLAY_CHAVE_LICENCA_B64
    pa.PLAY_CHAVE_LICENCA_B64 = _spki_b64(_TEST_N1)
    try:
        asyncio.run(_fluxo())
    finally:
        pa.PLAY_CHAVE_LICENCA_B64 = chave_orig
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg_orig)
        run_server.brain.save_config()

    base = Path(__file__).resolve().parent.parent
    gradle_pais = (base / "deploy/android_pais_app/app/build.gradle").read_text(encoding="utf-8")
    assert "com.android.billingclient:billing:7.1.1" in gradle_pais
    billing_java = (base / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/PlayBillingManager.java").read_text(encoding="utf-8")
    assert "lumi_pais_pro_mensal" in billing_java
    assert "lumi_pais_pro_anual" in billing_java
    assert "acknowledgePurchase" in billing_java


def test_licenca_escolar_rsa2048_e_overlay_tarefas_e_hagezi():
    from microdot.test_client import TestClient
    import run_server

    # 1. Licença escolar RSA-2048
    cod_esc = pa.assinar_codigo_licenca_rsa(
        "diretoria@monteiro.edu.br",
        _TEST_N1,
        _TEST_D1,
        plano="escola",
        dias_validade=365,
        nome_escola="Escola Monteiro Lobato",
        max_alunos=80,
    )
    ok, info = pa.validar_codigo_licenca(cod_esc, public_n=_TEST_N1)
    assert ok is True
    assert info["plano"] == "escola"
    assert info["nome_escola"] == "Escola Monteiro Lobato"
    assert info["max_alunos"] == 80

    est = pa.resolver_estado_plano({"plano_assinatura": "escola", "plano_licenca_token": cod_esc}, public_n=_TEST_N1)
    assert est["plano_efetivo"] == "escola"
    assert est["is_escola"] is True
    assert est["is_pro"] is True
    assert est["limites"]["modo_escola"] is True
    assert est["limites"]["max_perfis_crianca"] == 80

    # 2. Endpoint ultraleve /api/android/tarefa_ativa
    async def _check_tarefa():
        client = TestClient(run_server.app)
        r = await client.get("/api/android/tarefa_ativa")
        assert r.status_code == 200
        assert r.json["ok"] is True
        assert "ativa" in r.json

    asyncio.run(_check_tarefa())

    # 3. Overlay persistente de tarefas acima de qualquer app + HaGeZi/Mullvad
    base = Path(__file__).resolve().parent.parent
    overlay_java = (base / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/OverlayAlertaHelper.java").read_text(encoding="utf-8")
    assert "mostrarTarefaPersistente" in overlay_java
    assert "fecharTarefaPersistente" in overlay_java

    monitor_java = (base / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/AppLockMonitorService.java").read_text(encoding="utf-8")
    assert "verificarTarefaSobreApps" in monitor_java
    assert "/api/android/tarefa_ativa" in monitor_java

    adblock_java = (base / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/AdBlockEngine.java").read_text(encoding="utf-8")
    assert "family.dns.mullvad.net" in adblock_java
    assert "hagezi/dns-blocklists" in adblock_java


def test_vitalicio_licenca_cliente_e_google_play(monkeypatch):
    """Compra vitalícia (pagamento único): por licença Pix e pela Google Play."""
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    n, d = _TEST_N1, _TEST_D1
    cod = pa.assinar_codigo_licenca_rsa("familia@exemplo.com", n, d, vitalicia_cliente=True)
    ok, dados = pa.validar_codigo_licenca(cod, public_n=n)
    assert ok and dados["vitalicia"] is True and dados["vitalicia_dev"] is False
    assert dados["expira_em"] == "2099-12-31"
    est = pa.resolver_estado_plano({"plano_assinatura": "pro", "plano_licenca_token": cod}, public_n=n)
    assert est["plano_efetivo"] == "pro" and est["vitalicio"] is True
    assert est["nome_plano"] == "Pais PRO Vitalício"
    assert est["precos"]["vitalicio_formatado"].startswith("R$")

    # Google Play: produto vitalício
    agora = datetime.datetime.now(datetime.timezone.utc)
    cfg = {"plano_assinatura": "trial", "plano_play_billing_ativo": True,
           "plano_play_purchase_token": "tok_google_play_vitalicio_123456",
           "plano_play_product_id": pa.PRODUTO_PLAY_VITALICIO,
           "plano_play_expira_em": (agora + datetime.timedelta(days=90)).isoformat()}
    est_play = pa.resolver_estado_plano(cfg)
    assert est_play["plano_efetivo"] == "pro" and est_play["vitalicio"] is True
    # assinatura mensal não vira vitalício
    cfg["plano_play_product_id"] = pa.PRODUTO_PLAY_MENSAL
    assert pa.resolver_estado_plano(cfg)["vitalicio"] is False


def test_vitalicio_sincroniza_com_janela_maior_e_app_pais(monkeypatch):
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    from microdot.test_client import TestClient
    import run_server

    async def _fluxo():
        client = TestClient(run_server.app)
        recibo, assinatura = _recibo_play("lumi_pais_pro_vitalicio", "tok_google_play_vitalicio_123456")
        r = await client.post("/api/admin/plano/sincronizar_play", body={
            "pro_ativo": True, "produto_ativo": "lumi_pais_pro_vitalicio",
            "order_id": "GPA.9999", "purchase_token": "tok_google_play_vitalicio_123456",
            "recibo_json": recibo, "recibo_assinatura": assinatura})
        assert r.status_code == 200
        assert r.json["plano"]["vitalicio"] is True
        exp = datetime.datetime.fromisoformat(run_server.brain.config["plano_play_expira_em"])
        assert (exp - datetime.datetime.now(datetime.timezone.utc)).days >= 89

    cfg_orig = dict(run_server.brain.config)
    chave_orig = pa.PLAY_CHAVE_LICENCA_B64
    pa.PLAY_CHAVE_LICENCA_B64 = _spki_b64(_TEST_N1)
    try:
        asyncio.run(_fluxo())
    finally:
        pa.PLAY_CHAVE_LICENCA_B64 = chave_orig
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg_orig)
        run_server.brain.save_config()

    base = Path(__file__).resolve().parent.parent
    java = (base / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/PlayBillingManager.java").read_text(encoding="utf-8")
    assert 'SKU_VITALICIO = "lumi_pais_pro_vitalicio"' in java
    assert "BillingClient.ProductType.INAPP" in java
    assert "getOneTimePurchaseOfferDetails" in java
    assert "ITEM_ALREADY_OWNED" in java
    assert "consume" not in java.lower().replace("consultar", "")  # vitalício nunca é consumido
    painel = (base / "templates/painel_pais.html").read_text(encoding="utf-8")
    assert "assinarPlayBillingPais('lumi_pais_pro_vitalicio')" in painel
    assert "adm-play-vitalicio-ok" in painel


def test_recibo_play_falso_nao_libera_pro(monkeypatch):
    """A brecha antiga: mandar pro_ativo=true sem pagar liberava o PRO."""
    monkeypatch.setattr(pa, "MODO_CODIGO_ABERTO_GRATUITO", False)
    chave = _spki_b64(_TEST_N1)
    tok = "tok_google_play_vitalicio_123456"
    recibo, sig = _recibo_play("lumi_pais_pro_vitalicio", tok)
    assert pa.chave_publica_de_spki_b64(chave) == (_TEST_N1, 65537)
    assert pa.verificar_recibo_play(recibo, sig, "lumi_pais_pro_vitalicio", tok, chave_b64=chave)[0] is True
    ok, msg = pa.verificar_recibo_play(recibo, sig, chave_b64="")
    assert ok is False and "chave" in msg
    assert pa.verificar_recibo_play(recibo.replace("vitalicio", "mensal"), sig, chave_b64=chave)[0] is False
    r_outro, s_outro = _recibo_play("lumi_pais_pro_vitalicio", tok, n=_TEST_N2, d=_TEST_D1)
    assert pa.verificar_recibo_play(r_outro, s_outro, chave_b64=chave)[0] is False
    r_app, s_app = _recibo_play("lumi_pais_pro_vitalicio", tok, pacote="com.outro.app")
    assert pa.verificar_recibo_play(r_app, s_app, chave_b64=chave)[0] is False
    r_pend, s_pend = _recibo_play("lumi_pais_pro_vitalicio", tok, estado=2)
    assert pa.verificar_recibo_play(r_pend, s_pend, chave_b64=chave)[0] is False
    assert pa.verificar_recibo_play(recibo, sig, "lumi_pais_pro_mensal", tok, chave_b64=chave)[0] is False
    assert pa.verificar_recibo_play(recibo, sig, "lumi_pais_pro_vitalicio", "outro_token_123456789", chave_b64=chave)[0] is False
    assert pa.verificar_recibo_play(recibo, "lixo", chave_b64=chave)[0] is False

    from microdot.test_client import TestClient
    import run_server

    async def _fluxo():
        client = TestClient(run_server.app)
        r = await client.post("/api/admin/plano/sincronizar_play", body={
            "pro_ativo": True, "produto_ativo": "lumi_pais_pro_vitalicio", "purchase_token": tok})
        assert r.status_code == 400
        assert r.json["plano"]["origem_pro"] != "google_play"

    cfg_orig = dict(run_server.brain.config)
    chave_orig = pa.PLAY_CHAVE_LICENCA_B64
    pa.PLAY_CHAVE_LICENCA_B64 = chave
    try:
        run_server.brain.config["plano_play_billing_ativo"] = False
        asyncio.run(_fluxo())
    finally:
        pa.PLAY_CHAVE_LICENCA_B64 = chave_orig
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg_orig)
        run_server.brain.save_config()
    java = (Path(__file__).resolve().parent.parent / "deploy/android_pais_app/app/src/main/java/br/com/jarviskids/pais/PlayBillingManager.java").read_text(encoding="utf-8")
    assert "getOriginalJson()" in java and "getSignature()" in java


def test_numero_do_whatsapp_do_jeito_que_a_familia_escreve():
    """Sem o 55, o link abria a conversa com um número de outro país."""
    n = pa.numero_para_whatsapp
    for escrito in ("(11) 99999-8888", "11999998888", "011 99999-8888", "+55 (11) 99999-8888", "55 11 99999 8888"):
        assert n(escrito) == "5511999998888", escrito
    assert n("(11) 3333-4444") == "551133334444"  # fixo com WhatsApp
    assert n("+351 912 345 678") == "351912345678"  # de outro país continua como foi escrito
    assert n("+1 202 555 0147") == "12025550147"
    assert n("") == "" and n(None) == ""

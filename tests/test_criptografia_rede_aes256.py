"""Testes da v5.2.0: Criptografia AES-256-GCM ponta a ponta e sincronizacao com senha pela rede."""

from __future__ import annotations

import base64
import json
import shutil
import subprocess
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

import run_server
import seguranca_aes as sa

RAIZ = Path(__file__).resolve().parent.parent


def _fake_request(
    ip: str = "192.168.1.77",
    headers: dict | None = None,
    args: dict | None = None,
    body_json: dict | None = None,
):
    return SimpleNamespace(
        client_addr=(ip, 54321),
        headers=headers or {},
        args=args or {},
        json=body_json,
    )


def test_envelope_aes256_gcm_roundtrip_e_deteccao_adulteracao():
    salt = sa.gerar_salt_sync_b64()
    payload = {"acao": "parear", "crianca": "Campeão", "itens": [1, 2, 3]}
    env = sa.criptografar_envelope_rede_aes256(payload, "SenhaSuperForte#99", salt, iteracoes=20_000)

    assert env["enc"] == "AES-256-GCM"
    assert env["v"] == 1
    assert env["kdf"] == "PBKDF2-SHA256"
    assert len(base64.b64decode(env["iv"])) == 12

    dec = sa.descriptografar_envelope_rede_aes256(env, "SenhaSuperForte#99")
    assert dec == payload

    # Senha errada falha autenticacao GCM
    assert sa.descriptografar_envelope_rede_aes256(env, "SenhaErrada#00") is None

    # AAD divergente falha
    assert sa.descriptografar_envelope_rede_aes256(env, "SenhaSuperForte#99", aad_esperado="outro-aad") is None

    # 1 bit adulterado no ciphertext invalida tag GCM
    ct_bytes = bytearray(base64.b64decode(env["ct"]))
    ct_bytes[0] ^= 0x01
    env_tampered = dict(env, ct=base64.b64encode(bytes(ct_bytes)).decode("ascii"))
    assert sa.descriptografar_envelope_rede_aes256(env_tampered, "SenhaSuperForte#99") is None


def test_interoperabilidade_python_js_webcrypto_e_http_lan():
    if not shutil.which("node"):
        pytest.skip("Node.js nao disponivel neste host")

    salt = sa.gerar_salt_sync_b64()
    env_py = sa.criptografar_envelope_rede_aes256(
        {"ok": True, "alerta": "Compra na Loja 🎁", "id": 7},
        "Familia#2026",
        salt,
        iteracoes=20_000,
    )
    js_script = """
    const envPy = JSON.parse(process.argv[1]);
    const mod = require('./static/js/jarvis_aes256_gcm.js');
    (async () => {
      const d1 = await mod.descriptografarEnvelope(envPy, 'Familia#2026', 'jarvis-sync-v1');
      if (!d1 || d1.id !== 7) throw new Error('Falha WebCrypto');
      const dErr = await mod.descriptografarEnvelope(envPy, 'Errada', 'jarvis-sync-v1');
      if (dErr !== null) throw new Error('Aceitou senha errada');
      const orig = globalThis.crypto;
      Object.defineProperty(globalThis, 'crypto', {
        value: { getRandomValues: orig.getRandomValues.bind(orig) },
        configurable: true,
      });
      const d2 = await mod.descriptografarEnvelope(envPy, 'Familia#2026', 'jarvis-sync-v1');
      if (!d2 || d2.alerta !== 'Compra na Loja 🎁') throw new Error('Falha fallback HTTP LAN puro');
      const envJs = await mod.criptografarEnvelope({ origem: 'safari-lan', ok: true }, 'Familia#2026', envPy.salt, 'jarvis-sync-v1', 20000);
      console.log(JSON.stringify(envJs));
    })().catch(e => { console.error(e); process.exit(1); });
    """
    out = subprocess.check_output(
        ["node", "-e", js_script, json.dumps(env_py)],
        cwd=str(RAIZ),
        text=True,
    )
    env_js = json.loads(out.strip())
    dec_py = sa.descriptografar_envelope_rede_aes256(env_js, "Familia#2026")
    assert dec_py == {"origem": "safari-lan", "ok": True}


def test_rotas_rede_exigem_senha_e_trafegam_aes256_gcm():
    cfg_backup = dict(run_server.brain.config)
    save_orig = run_server.brain.save_config
    run_server.brain.save_config = lambda: None
    run_server._ADMIN_AUTH_ATTEMPTS.clear()

    try:
        # 1. Configura senha exclusiva de rede (via loopback fisico)
        req_set = _fake_request(
            ip="127.0.0.1",
            body_json={"sync_password": "RedeSegura#2026", "require_network_password": True, "rotacionar_salt": True},
        )
        r_set = run_server.api_admin_sync_senha(req_set)
        assert r_set.status_code == 200
        d_set = json.loads(r_set.body)
        assert d_set["ok"] is True
        assert d_set["tem_senha_rede_exclusiva"] is True
        salt = d_set["sync_salt"]

        # 2. Rotas de controle remoto pela rede SEM senha -> 401
        req_net_unauth = _fake_request(ip="192.168.1.90", body_json={})
        assert run_server.api_remote_pause(req_net_unauth).status_code == 401
        assert run_server.api_remote_resume(req_net_unauth).status_code == 401
        assert run_server.api_remote_night(req_net_unauth).status_code == 401
        assert run_server.api_remote_alarme(req_net_unauth).status_code == 401

        # 3. Proxy Cloudflare (127.0.0.1 + CF-Connecting-IP) NAO pode passar como loopback
        req_cf = _fake_request(ip="127.0.0.1", headers={"CF-Connecting-IP": "203.0.113.10"})
        assert run_server._is_loopback_request(req_cf) is False
        assert run_server.api_remote_pause(req_cf).status_code == 401

        # 4. /api/sync/info pela rede sem auth oculta nome real e retorna parametros AES-256-GCM
        r_info = run_server.api_sync_info(req_net_unauth)
        d_info = json.loads(r_info.body)
        assert d_info["criptografia"] == "AES-256-GCM"
        assert d_info["acesso_via_rede"] is True
        assert d_info["autenticado"] is False
        assert d_info["nome_crianca"] == "Nobi Kids (Protegido)"
        assert d_info["url_remota"] == ""

        # 5. Login pela rede com PIN padrao 1234 ou resposta 56 deve FALHAR quando ha senha exclusiva
        r_bad_pin = run_server.api_pin_verificar(_fake_request(ip="192.168.1.90", body_json={"pin": "1234"}))
        assert r_bad_pin.status_code == 401
        r_bad_math = run_server.api_pin_verificar(_fake_request(ip="192.168.1.90", body_json={"pin": "56"}))
        assert r_bad_math.status_code == 401

        # 6. Handshake cifrado em /api/sync/parear com AES-256-GCM
        env_req = sa.criptografar_envelope_rede_aes256(
            {"acao": "parear", "ts": int(time.time()), "dispositivo": "iphone-pais"},
            "RedeSegura#2026",
            salt,
            iteracoes=20_000,
        )
        r_pair = run_server.api_sync_parear(_fake_request(ip="192.168.1.90", body_json={"envelope": env_req}))
        assert r_pair.status_code == 200
        d_pair = json.loads(r_pair.body)
        assert d_pair["criptografado"] is True
        dec_pair = sa.descriptografar_envelope_rede_aes256(d_pair["envelope"], "RedeSegura#2026")
        assert dec_pair is not None and dec_pair["ok"] is True
        assert dec_pair["criptografia"] == "AES-256-GCM"

        # 7. Feed /api/admin/eventos?cripto=1 retorna envelope AES-256-GCM decifravel apenas com a senha
        r_ev = run_server.api_admin_eventos(
            _fake_request(
                ip="192.168.1.90",
                headers={"X-Sync-Password": "RedeSegura#2026", "X-Jarvis-Crypto": "aes-256-gcm"},
                args={"desde_id": "0", "cripto": "1"},
            )
        )
        assert r_ev.status_code == 200
        d_ev = json.loads(r_ev.body)
        assert d_ev["criptografado"] is True
        dec_ev = sa.descriptografar_envelope_rede_aes256(d_ev["envelope"], "RedeSegura#2026")
        assert dec_ev is not None and dec_ev["ok"] is True
        assert "eventos" in dec_ev

        # 8. Cookie emitido antes de trocar senha e revogado apos rotacionar senha/salt
        cookie_antigo = r_pair.headers["Set-Cookie"][0].split(";", 1)[0]
        assert run_server.esta_autenticado_admin(_fake_request(ip="192.168.1.90", headers={"Cookie": cookie_antigo})) is True
        run_server.api_admin_sync_senha(
            _fake_request(ip="127.0.0.1", body_json={"sync_password": "NovaSenha#7777", "rotacionar_salt": True})
        )
        assert run_server.esta_autenticado_admin(_fake_request(ip="192.168.1.90", headers={"Cookie": cookie_antigo})) is False
    finally:
        run_server.brain.config.clear()
        run_server.brain.config.update(cfg_backup)
        run_server.brain.save_config = save_orig
        run_server._ADMIN_AUTH_ATTEMPTS.clear()


def test_clientes_android_ios_pc_pwa_suportam_aes256_gcm():
    java_aes = (RAIZ / "deploy" / "android_pais_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "pais" / "Aes256SyncCrypto.java").read_text(encoding="utf-8")
    assert "AES/GCM/NoPadding" in java_aes
    assert "PBKDF2WithHmacSHA256" in java_aes

    swift_aes = (RAIZ / "deploy" / "ios_pais_app" / "Sources" / "Aes256SyncCryptoIOS.swift").read_text(encoding="utf-8")
    assert "AES.GCM" in swift_aes
    assert "kCCPRFHmacAlgSHA256" in swift_aes

    pc_py = (RAIZ / "deploy" / "pais_desktop" / "jarvis_pais_pc.py").read_text(encoding="utf-8")
    assert "X-Jarvis-Crypto" in pc_py
    assert "descriptografar_envelope_rede_aes256" in pc_py

    painel = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "/static/js/jarvis_aes256_gcm.js" in painel
    assert "adm-sync-aes-card" in painel
    assert "JarvisAES256" in painel


def test_a_conta_do_pin_sem_webcrypto_e_rapida_e_igual_a_do_servidor():
    """No endereço da casa (http) o celular faz a conta do PIN sozinho: demorava segundos no iPhone e no Android."""
    if not shutil.which("node"):
        pytest.skip("Node.js nao disponivel neste host")
    salt = sa.gerar_salt_sync_b64()
    senhas = ["4829", "Coração da Família 2026", "x" * 70]  # a última é maior que o bloco do SHA-256
    js_script = """
    const mod = require('./static/js/jarvis_aes256_gcm.js');
    const [salt, senhas] = JSON.parse(process.argv[1]);
    Object.defineProperty(globalThis, 'crypto', {
      value: { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) }, configurable: true });
    (async () => {
      const envelopes = [], tempos = [];
      for (const s of senhas) {
        const t = Date.now();
        envelopes.push(await mod.criptografarEnvelope({ senha: s }, s, salt, 'jarvis-sync-v1', 100000));
        tempos.push(Date.now() - t);
      }
      console.log(JSON.stringify({ envelopes, tempos }));
    })().catch(e => { console.error(e); process.exit(1); });
    """
    out = subprocess.check_output(["node", "-e", js_script, json.dumps([salt, senhas])], cwd=str(RAIZ), text=True)
    d = json.loads(out.strip())
    for senha, envelope in zip(senhas, d["envelopes"]):
        assert sa.descriptografar_envelope_rede_aes256(envelope, senha) == {"senha": senha}
    assert min(d["tempos"]) < 900, f"conta do PIN lenta: {d['tempos']} ms"


def test_entrada_no_wifi_sem_webcrypto_usa_10k_voltas_e_servidor_reaproveita_chave():
    painel = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "Math.min(iterPadrao, 10000)" in painel
    assert "hasWebCrypto()" in painel

    salt = sa.gerar_salt_sync_b64()
    sa._derivar_chave_sync_cached.cache_clear()
    env = sa.criptografar_envelope_rede_aes256({"acao": "parear"}, "4829", salt, iteracoes=10_000)
    assert env["iter"] == 10_000
    assert sa.descriptografar_envelope_rede_aes256(env, "4829") == {"acao": "parear"}
    info = sa._derivar_chave_sync_cached.cache_info()
    assert info.hits >= 1, f"servidor deve reaproveitar a chave derivada em memória: {info}"

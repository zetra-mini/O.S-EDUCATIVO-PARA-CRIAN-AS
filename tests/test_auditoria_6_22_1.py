"""Testes de regressão da auditoria 6.22.1 (Service Workers, segurança /static e iOS profile, loja atômica, motores e CSS dvh)."""
import asyncio
import re
import subprocess
from pathlib import Path
from urllib.parse import quote

from microdot.test_client import TestClient

import jarvis_pet_status
import run_server as rs

RAIZ = Path(__file__).resolve().parent.parent


def test_pais_sw_cobre_todos_assets_do_painel_e_ignora_versao_no_cache():
    painel = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    pais_sw = (RAIZ / "static" / "pais-sw.js").read_text(encoding="utf-8")

    refs_painel = set(re.findall(r'["\'](/static/[^"\'\?]+)', painel))
    refs_sw = set(re.findall(r"'(/[^']+)'", pais_sw))

    faltando = sorted(refs_painel - refs_sw)
    assert faltando == [], f"Assets do Painel faltando em static/pais-sw.js: {faltando}"
    assert "'/pais'" in pais_sw
    assert "ignoreSearch: true" in pais_sw
    assert "cache.put(req, clone)" in pais_sw

    for asset in refs_sw:
        if asset.startswith("/static/"):
            assert (RAIZ / asset.lstrip("/")).is_file(), f"Asset inexistente em pais-sw.js: {asset}"


def test_sw_principal_cobre_novos_assets_e_quartos_e_ignora_versao_no_cache():
    sw = (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")
    refs_sw = set(re.findall(r"'(/[^']+)'", sw))

    obrigatorios = {
        "/static/mobile/kid_familia.css",
        "/static/mobile/kid_familia.js",
        "/static/mobile/permissoes_chamada.js",
        "/static/mobile/painel_app.css",
        "/static/mobile/painel_app.js",
        "/static/ui/star_coin.svg",
    }
    for quarto in sorted((RAIZ / "static" / "mobile" / "quartos").glob("*.svg")):
        obrigatorios.add("/" + quarto.relative_to(RAIZ).as_posix())

    faltando = sorted(obrigatorios - refs_sw)
    assert faltando == [], f"Assets faltando em static/sw.js: {faltando}"
    assert "ignoreSearch: true" in sw

    for asset in refs_sw:
        if asset.startswith("/static/"):
            assert (RAIZ / asset.lstrip("/")).is_file(), f"Asset inexistente em sw.js: {asset}"


def test_static_livre_bloqueia_caminhos_absolutos_traversal_e_pastas_privadas():
    assert rs._static_livre("/static/mobile/cor_do_sistema.js") is True
    assert rs._static_livre("/static/icons/pais-icon-192.png") is True

    bloqueados = [
        "/static//etc/passwd",
        "/static/%2fetc/passwd",
        "/static//uploads_recados/voz.ogg",
        "/static/%2fuploads_recados/voz.ogg",
        "/static/../run_server.py",
        "/static/%2e%2e/run_server.py",
        "/static/uploads_recados",
        "/static/uploads_recados/recado.ogg",
        "/static/Uploads_Recados/recado.ogg",
        "/static/sounds/cache_tts",
        "/static/sounds/cache_tts/fala.mp3",
        "/static/mobile/ok.js\x00.png",
    ]
    for caminho in bloqueados:
        assert rs._static_livre(caminho) is False, f"Deveria bloquear sem PIN: {caminho}"


def test_ios_profile_ignora_url_externa_e_convite_nao_aceita_injecao(monkeypatch):
    monkeypatch.setattr(
        rs,
        "_montar_sync_info",
        lambda *a, **k: {"url_lan": "http://192.168.0.50:8000", "url_remota": ""},
    )

    async def pedir():
        cli = TestClient(rs.app)
        url_maliciosa = quote("https://evil.example/phish", safe="")
        r_ios = await cli.get(
            f"/api/pais/ios-profile?url={url_maliciosa}",
            headers={"Host": "127.0.0.1:8000"},
        )
        r_convite = await cli.get(
            f"/api/pais/convite?url={url_maliciosa}",
            headers={"Host": "127.0.0.1:8000"},
        )
        return r_ios, r_convite

    r_ios, r_convite = asyncio.run(pedir())
    assert r_ios.status_code == 200
    assert "evil.example" not in r_ios.text
    assert "http://192.168.0.50:8000/pais" in r_ios.text

    assert r_convite.status_code == 200
    assert "evil.example" not in r_convite.text
    assert r_convite.json["iphone"]["url"] == "http://192.168.0.50:8000/pais"


def test_vestir_executa_escrita_atomica_em_lote():
    class FakeDB:
        def __init__(self):
            self.lotes = []
            self.avulsas = []

        def executar_escrita_lote(self, comandos, timeout=15.0):
            self.lotes.append(list(comandos))
            return True

        def executar_escrita(self, sql, params=()):
            self.avulsas.append((sql, params))
            return True

    fake = FakeDB()
    mgr = object.__new__(jarvis_pet_status.JarvisPetManager)
    mgr.db = fake

    mgr._vestir("coroa_rei", "chapeu")

    assert fake.avulsas == [], "_vestir deve usar transação atômica em lote, não 3 escritas soltas"
    assert len(fake.lotes) == 1
    assert len(fake.lotes[0]) == 3
    assert fake.lotes[0][0][1] == ("chapeu",)
    assert fake.lotes[0][1][1] == ("coroa_rei",)
    assert fake.lotes[0][2][1] == ("coroa_rei",)


def test_quadrado_magico_nao_trava_com_niveis_fora_da_faixa():
    script = """
const M = require('./static/mobile/kid_motores.js');
for (const niv of [-2, -1, 0, 1, 2, 3, 5, 99, null, undefined, 'x']) {
  const q = M.quadradoMagico(niv);
  if (!q || !Array.isArray(q.grade) || q.grade.length !== 9) {
    throw new Error('grade invalida para nivel ' + niv);
  }
  const resolvido = M.completaPorLinhas(q.grade, q.soma);
  if (!resolvido.every(Boolean)) {
    throw new Error('grade insoluvel para nivel ' + niv);
  }
}
console.log('OK');
"""
    proc = subprocess.run(["node", "-e", script], cwd=str(RAIZ), capture_output=True, text=True, timeout=10)
    assert proc.returncode == 0, proc.stderr
    assert proc.stdout.strip() == "OK"


def test_css_mobile_usa_100dvh_progressivo_junto_com_100vh():
    idade_css = (RAIZ / "static" / "mobile" / "kid_idade.css").read_text(encoding="utf-8")
    painel_css = (RAIZ / "static" / "mobile" / "painel_app.css").read_text(encoding="utf-8")

    assert "100dvh" in idade_css
    assert idade_css.count("100dvh") >= 6
    assert "min-height: 100vh;" in painel_css
    assert "min-height: 100dvh;" in painel_css

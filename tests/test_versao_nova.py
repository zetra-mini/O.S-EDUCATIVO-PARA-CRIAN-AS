"""Aviso de versão nova no Painel: só afirma quando sabe, com cache, e só aceita o APK deste projeto."""
import asyncio
import sys
import types

from microdot.test_client import TestClient

import run_server as rs
import versao_nova as vn

APK = f"https://github.com/{vn.REPOSITORIO}/releases/download/v9.0.0/nobi-kids-os-9.0.0-android.apk"
APK_LEGADO = f"https://github.com/{vn.REPOSITORIO}/releases/download/v9.0.0/jarvis-kids-os-9.0.0-android.apk"


def _github(monkeypatch, apk=APK, nome_asset="nobi-kids-os-9.0.0-android.apk", erro=False):
    chamadas = []

    class Resposta:
        def raise_for_status(self):
            pass

        def json(self):
            return {"tag_name": "v9.0.0", "assets": [{"name": nome_asset, "browser_download_url": apk}]}

    def get(url, **kw):
        chamadas.append((url, kw))
        if erro:
            raise OSError("sem internet")
        return Resposta()

    monkeypatch.setitem(sys.modules, "requests", types.SimpleNamespace(get=get))
    vn._cache.update(quando=0.0, dados=None)
    return chamadas


def test_compara_versoes_por_numero():
    assert vn.mais_nova("v6.100.0", "6.99.9") and vn.mais_nova("6.21.1", "6.21.0")
    assert not vn.mais_nova("6.21.1", "6.21.1") and not vn.mais_nova("6.9.0", "6.21.0")
    assert not vn.mais_nova("lixo", "6.21.0") and not vn.mais_nova("6.22.0", "")


def test_pergunta_uma_vez_e_guarda(monkeypatch):
    chamadas = _github(monkeypatch)
    assert vn.ultima_publicada(agora=1000) == {"versao": "9.0.0", "apk": APK}
    assert vn.ultima_publicada(agora=1000 + 3600)["versao"] == "9.0.0" and len(chamadas) == 1
    assert chamadas[0][1]["headers"]["User-Agent"] == "NobiKids"  # nada da família no pedido
    _github(monkeypatch, apk=APK_LEGADO, nome_asset="jarvis-kids-os-9.0.0-android.apk")
    assert vn.ultima_publicada(agora=3000) == {"versao": "9.0.0", "apk": APK_LEGADO}


def test_sem_internet_nao_afirma_nada_e_apk_de_fora_nao_serve(monkeypatch):
    _github(monkeypatch, erro=True)
    assert vn.ultima_publicada(agora=1000) is None
    _github(monkeypatch, apk="https://exemplo.com/outro.apk")
    assert vn.ultima_publicada(agora=1000) == {"versao": "9.0.0", "apk": ""}


def test_rota_do_painel(monkeypatch):
    async def pedir():
        return (await TestClient(rs.app).get("/api/admin/atualizacao")).json

    monkeypatch.setattr(rs, "_versao_app", lambda: "6.21.1")
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda request: True)
    monkeypatch.setenv("JARVIS_ANDROID_EMBEDDED", "1")
    _github(monkeypatch)
    assert asyncio.run(pedir()) == {"ok": True, "atual": "6.21.1", "android": True, "nova": "9.0.0", "url": APK}
    monkeypatch.setattr(rs, "_versao_app", lambda: "9.0.0")
    assert asyncio.run(pedir())["nova"] == ""
    monkeypatch.setattr(rs, "_versao_app", lambda: "6.21.1")
    _github(monkeypatch, apk="")  # release ainda sem o APK: no celular, não oferece
    assert asyncio.run(pedir())["nova"] == ""
    _github(monkeypatch, erro=True)
    assert asyncio.run(pedir()) == {"ok": False, "atual": "6.21.1"}


def test_relogio_voltando_nao_usa_cache_velho(monkeypatch):
    from pathlib import Path
    chamadas = _github(monkeypatch)
    assert vn.ultima_publicada(agora=2000)["versao"] == "9.0.0"
    assert vn.ultima_publicada(agora=1000)["versao"] == "9.0.0" and len(chamadas) == 2
    painel = (Path(__file__).resolve().parent.parent / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    dom = painel[painel.index("DOMContentLoaded"):painel.index("let currentAdminProvider")]
    assert "conferirVersaoNova()" not in dom

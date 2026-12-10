"""Túnel de fora de casa: sem cloudflared não pode inventar link (antes dizia 'ativo' com link falso)."""
import config_nuvem


def test_sem_cloudflared_nao_inventa_link(monkeypatch):
    mgr = config_nuvem.tunnel_mgr
    monkeypatch.setattr(mgr, "verificar_cloudflared_instalado", lambda: {"instalado": False, "comando_instalacao": "x"})
    monkeypatch.setattr(mgr, "_salvar_config", lambda: None)
    monkeypatch.setenv("JARVIS_ANDROID_EMBEDDED", "1")
    r = mgr.iniciar_tunnel_rapido()
    assert r["sucesso"] is False and r["indisponivel"] is True and "url" not in r
    assert "mesmo Wi-Fi" in r["erro"]
    st = mgr.obter_status()
    assert st["url_publica"] == "" and st["no_celular"] is True and st["disponivel"] is False

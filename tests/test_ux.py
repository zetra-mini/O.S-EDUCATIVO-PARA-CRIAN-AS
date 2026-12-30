"""O combinado de docs/UX.md que dá para conferir sem navegador (o resto está em tests_e2e/test_dicas_ux.py)."""
import asyncio
import re
from pathlib import Path

import pytest

import run_server as rs
from microdot.test_client import TestClient

RAIZ = Path(__file__).resolve().parent.parent


def _ler(caminho):
    return (RAIZ / caminho).read_text(encoding="utf-8")


@pytest.mark.parametrize("moedas,certo", [(1, "+1 moeda"), (2, "+2 moedas")])
def test_aviso_de_missao_fala_1_moeda_e_2_moedas(monkeypatch, moedas, certo):
    """'Beber Água' vale 1 moeda: a criança ouvia 'você ganhou 1 moedas' todo dia."""
    avisos = []
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda request: True)
    monkeypatch.setattr(rs, "cumprir_missao_rotina", lambda missao_id: {"ok": True, "recompensa": moedas})
    monkeypatch.setattr(rs, "adicionar_missao_rotina", lambda *a, **k: 999)
    monkeypatch.setattr(rs, "registrar_atividade_linha_tempo", lambda *a, **k: None)
    monkeypatch.setattr(rs, "_disparar_alerta_overlay", lambda titulo, mensagem, **k: avisos.append(mensagem))
    c = TestClient(rs.app)
    asyncio.run(c.post("/api/admin/missoes/aprovar", body={"missao_id": 1}))
    asyncio.run(c.post("/api/missoes/cumprir", body={"missao_id": 1, "aprovado_pelos_pais": True}))
    assert len(avisos) == 2
    for aviso in avisos:
        assert re.search(re.escape(certo) + r"\b", aviso), aviso


def test_efeitos_sao_uma_fonte_so_e_chegam_nos_dois_apps():
    efeitos = "/static/mobile/efeitos.js"
    hud = _ler("templates/hud_jarvis.html")
    assert hud.index(efeitos) < hud.index("/static/mobile/kid_games.js"), "os jogos usam os efeitos: carrega antes"
    assert efeitos in _ler("templates/painel_pais.html")
    assert efeitos in _ler("static/sw.js"), "sem internet também"
    js = _ler("static/mobile/efeitos.js")
    assert "prefers-reduced-motion" in js and "document.hidden" in js
    assert not re.search(r"\binset\s*:", js), "WebView antigo não entende `inset:`"


def test_painel_offline_do_apk_funciona_sem_os_efeitos():
    """O Painel guardado no APK não acha /static: chamar NobiEfeitos sem conferir quebraria a tela."""
    linhas = _ler("templates/painel_pais.html").splitlines()
    usos = [i for i, linha in enumerate(linhas) if "NobiEfeitos." in linha]
    assert usos
    for i in usos:  # confere na mesma linha ou na de cima
        assert re.search(r"window\.NobiEfeitos\s*(&&|\))", "\n".join(linhas[i - 1:i + 1])), linhas[i].strip()[:160]


def test_ninguem_fica_preso_na_politica_nem_nos_termos():
    """No app do iPhone não há botão nem gesto de voltar: a página precisa ter o dela."""
    import pagina_privacidade
    for qual in ("kids", "pais", "termos"):
        html = pagina_privacidade.pagina_html(qual)
        assert re.search(r'id="voltar" onclick="history\.back\(\)" hidden>', html), "escondido até saber que há para onde voltar"


def test_app_do_iphone_abre_os_links_que_saem_do_painel():
    """A tela do iPhone ignora window.open e target=_blank se ninguém disser o que fazer: o WhatsApp não abria."""
    app = _ler("deploy/ios_pais_app/Sources/JarvisPaisApp.swift")
    assert "webView.uiDelegate = context.coordinator" in app
    assert "createWebViewWith configuration" in app and "UIApplication.shared.open(" in app

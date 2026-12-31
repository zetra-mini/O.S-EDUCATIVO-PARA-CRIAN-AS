"""Os códigos QR que abrem o Painel no celular dos pais: no fim do primeiro uso e em Painel > Acesso de outro aparelho."""
import asyncio
import json
import re
from pathlib import Path
from urllib.parse import quote

import pytest
from microdot.test_client import TestClient

import apps_dos_pais
import pais_universal
import run_server as rs
import versao_nova

RAIZ = Path(__file__).resolve().parent.parent
BOAS_VINDAS = (RAIZ / "static" / "mobile" / "boas_vindas.js").read_text(encoding="utf-8")
PAINEL = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
APK = "https://github.com/" + versao_nova.REPOSITORIO + "/releases/download/v{0}/nobi-pais-{0}-android.apk"


@pytest.fixture(autouse=True)
def publicada(monkeypatch):
    """A última versão no GitHub é a 9.0.0 (nada de internet no teste)."""
    monkeypatch.setattr(versao_nova, "ultima_publicada", lambda: {"versao": "9.0.0", "apk": ""})


def _ler(rota):
    async def pedir():
        return await TestClient(rs.app).get(rota, headers={"Host": "127.0.0.1:8000"})

    return asyncio.run(pedir())


def _convite(monkeypatch, ip):
    monkeypatch.setattr(rs, "_montar_sync_info", lambda *a, **k: {"url_lan": f"http://{ip}:8000", "url_remota": ""})
    return _ler("/api/pais/convite").json


def test_android_baixa_o_nobi_pais_da_ultima_versao(monkeypatch):
    assert _convite(monkeypatch, "192.168.0.23")["android"] == {"tipo": "baixar", "url": APK.format("9.0.0")}
    # sem internet para perguntar, vale a versão que está no aparelho
    monkeypatch.setattr(versao_nova, "ultima_publicada", lambda: None)
    assert _convite(monkeypatch, "192.168.0.23")["android"]["url"] == APK.format(rs._versao_app())


def test_iphone_abre_o_painel_deste_aparelho_e_sem_wifi_nao_inventa_endereco(monkeypatch):
    assert _convite(monkeypatch, "192.168.0.23")["iphone"] == {"tipo": "painel", "url": "http://192.168.0.23:8000/pais"}
    # 127.0.0.1 no celular dos pais é o próprio celular dos pais: o código não abriria nada
    assert _convite(monkeypatch, "127.0.0.1")["iphone"]["url"] == ""


def test_o_arquivo_do_codigo_e_o_que_o_github_publica():
    """O nome é montado aqui e no script que compila: se um mudar sozinho, o código leva a uma página que não existe."""
    script = (RAIZ / "deploy" / "android_pais_app" / "build_pais_apk.sh").read_text(encoding="utf-8")
    nome = re.search(r'^OUTPUT_APK="([^"]+)"', script, flags=re.M).group(1).replace("${VERSION}", "9.0.0")
    assert apps_dos_pais.apk_android("6.0.0").endswith("/v9.0.0/" + nome)
    fluxo = (RAIZ / ".github" / "workflows" / "build_packages.yml").read_text(encoding="utf-8")
    assert "deploy/android_pais_app/build_pais_apk.sh" in fluxo
    publicados = fluxo[fluxo.index("Publicar GitHub Release Oficial"):fluxo.index("build-ios-ipa:")]
    assert re.search(r"^\s+\*\.apk$", publicados, flags=re.M)


def test_o_endereco_inteiro_cabe_no_codigo(monkeypatch):
    """Comprido demais, o servidor troca o endereço pelo do Painel sem avisar e o código abriria outra coisa."""
    monkeypatch.setattr(versao_nova, "ultima_publicada", lambda: {"versao": "100.100.100", "apk": ""})
    url = apps_dos_pais.apk_android("6.0.0")
    assert len(url) <= 130
    r = _ler("/api/pais/qrcode.svg?url=" + quote(url, safe=""))
    assert r.status_code == 200 and r.text == pais_universal.gerar_qr_svg(url)


def test_quando_os_apps_forem_para_as_lojas_basta_preencher_o_endereco(monkeypatch):
    antes = apps_dos_pais.convite("http://192.168.0.23:8000/pais", "6.0.0")
    assert "loja" not in (antes["android"]["tipo"], antes["iphone"]["tipo"])
    monkeypatch.setattr(apps_dos_pais, "LOJA_ANDROID", "https://play.google.com/store/apps/details?id=br.com.nobikids.pais")
    monkeypatch.setattr(apps_dos_pais, "LOJA_IPHONE", "https://apps.apple.com/br/app/nobi-pais/id1")
    depois = apps_dos_pais.convite("", "6.0.0")
    assert depois["android"] == {"tipo": "loja", "url": apps_dos_pais.LOJA_ANDROID}
    assert depois["iphone"] == {"tipo": "loja", "url": apps_dos_pais.LOJA_IPHONE}


def test_a_ultima_etapa_tem_instrucao_para_cada_tipo_e_fala_os_tres_idiomas():
    trecho = BOAS_VINDAS[BOAS_VINDAS.index("var ENTRAR_PELO_APP"):BOAS_VINDAS.index("var escolha =")]
    for tipo in ("baixar", "loja", "painel"):
        assert re.search(rf"^    {tipo}: \['", trecho, flags=re.M), tipo
    passo = BOAS_VINDAS[BOAS_VINDAS.index("function passoCelularDosPais"):BOAS_VINDAS.index("function acompanharConvite")]
    assert "PIN" not in trecho + passo, "os passos não falam do PIN: o app dos pais já pede ao abrir"
    assert "bv-dica" not in passo.split("bv-fim")[1], "nada de frase embaixo do botão Começar"
    textos = set(re.findall(r"'([A-ZÀ-Ú][^'<>\n]* [^'<>\n]*)'", trecho + passo)) | {"Quase lá! Falta só o celular dos adultos."}
    assert len(textos) >= 11 and all(t in BOAS_VINDAS for t in textos)
    painel = PAINEL[PAINEL.index('id="adm-qr-dica-android"'):PAINEL.index("</div>", PAINEL.index('id="adm-qr-dica-android"'))]
    textos |= {painel.split(">", 1)[1], "⬇️ Baixar neste celular"}
    for lingua in ("en", "es"):
        dicionario = json.loads((RAIZ / "static" / "i18n" / f"{lingua}.json").read_text(encoding="utf-8"))["textos"]
        assert [t for t in sorted(textos) if t not in dicionario] == [], lingua


def test_o_primeiro_uso_termina_nos_codigos_e_ja_com_tudo_salvo():
    """Fechar o app nessa tela não pode fazer a família repetir o cadastro."""
    salvou = BOAS_VINDAS.index("fetch('/api/boas-vindas', {")
    assert BOAS_VINDAS.index("passoCelularDosPais();\n      acompanharConvite();") > salvou
    assert "return lista.concat(passoCelularDosPais);" in BOAS_VINDAS

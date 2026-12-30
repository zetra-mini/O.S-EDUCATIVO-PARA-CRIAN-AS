"""Abertura do app: tela infantil que funciona sozinha, sem menu dos pais solto e sem esperar a internet."""
import os
import re
import shutil
import subprocess
import time
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
ANDROID = RAIZ / "deploy" / "android_app" / "app" / "src" / "main"
JAVA = ANDROID / "java" / "br" / "com" / "jarviskids" / "os"
ABERTURA = (RAIZ / "templates" / "abertura.html").read_text(encoding="utf-8")


def _java(nome):
    return (JAVA / nome).read_text(encoding="utf-8")


def test_tela_de_abertura_funciona_sem_servidor():
    """Ela aparece antes de o servidor subir: não pode pedir nenhum arquivo, fonte, script ou endereço."""
    assert not re.search(r"<script|<link|\bsrc=|\bhref=|url\(|https?://", ABERTURA)
    assert "inset:" not in ABERTURA


def test_tela_de_abertura_vai_para_dentro_do_apk():
    assert 'templates/abertura.html' in (RAIZ / "deploy" / "android_app" / "app" / "build.gradle").read_text(encoding="utf-8")
    assert 'templates/abertura.html' in (RAIZ / "deploy" / "android_app" / "build_apk.sh").read_text(encoding="utf-8")
    assert "assets/abertura.html" in (RAIZ / ".gitignore").read_text(encoding="utf-8")
    assert 'getAssets().open("abertura.html")' in _java("MainActivity.java")


def test_a_cor_e_a_mesma_do_primeiro_instante_ate_a_tela():
    cor = re.search(r'name="abertura_fundo">#([0-9A-Fa-f]{6})<', (ANDROID / "res" / "values" / "styles.xml").read_text(encoding="utf-8")).group(1)
    assert f"0xFF{cor.upper()}" in _java("MainActivity.java")
    assert f"#{cor.lower()}" in ABERTURA
    manifesto = (ANDROID / "AndroidManifest.xml").read_text(encoding="utf-8")
    assert "@style/Theme.Nobi.Abertura" in manifesto


def test_menu_dos_pais_so_abre_depois_do_pin():
    """Os avisos de erro da abertura tinham um botão que abria o menu (voltar ao Android) sem PIN."""
    principal = _java("MainActivity.java")
    chamadas = re.findall(r"^(?!\s*private void).*\bexibirMenuModo\(\)", principal, flags=re.M)
    assert len(chamadas) == 1, chamadas  # só depois de o servidor conferir o PIN
    trecho = principal[principal.index("void validarPinNoServidor"):principal.index("private void exibirMenuSemServidor")]
    assert "if (okFinal) {\n                    exibirMenuModo();" in trecho


def test_pin_de_fabrica_nao_abre_com_o_servidor_fora_do_ar(tmp_path, monkeypatch):
    """O servidor grava um resumo do PIN e o Java confere com a mesma conta."""
    import jarvis_brain

    monkeypatch.setattr(jarvis_brain, "DATA_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_ANDROID_EMBEDDED", "1")
    falso = type("Falso", (), {})()
    falso.config = {"parental_pin": "4826"}
    jarvis_brain.JarvisBrain.gravar_resumo_pin(falso)
    arquivo = tmp_path / "pin_local.dat"
    assert arquivo.is_file() and "4826" not in arquivo.read_text(encoding="utf-8")

    if shutil.which("javac") and shutil.which("java"):
        fonte = tmp_path / "br" / "com" / "jarviskids" / "os"
        fonte.mkdir(parents=True)
        shutil.copy(JAVA / "PinLocal.java", fonte)
        (fonte / "Prova.java").write_text(
            "package br.com.jarviskids.os; import java.io.File;"
            "public class Prova { public static void main(String[] a) { File f = new File(a[0]);"
            "System.out.print(PinLocal.confere(f, \"4826\") + \" \" + PinLocal.confere(f, \"1234\") + \" \""
            "+ PinLocal.confere(new File(a[0] + \"x\"), \"1234\")); } }", encoding="utf-8")
        saida = tmp_path / "classes"
        subprocess.run(["javac", "-d", str(saida), str(fonte / "PinLocal.java"), str(fonte / "Prova.java")], check=True)
        r = subprocess.run(["java", "-cp", str(saida), "br.com.jarviskids.os.Prova", str(arquivo)],
                           capture_output=True, text=True, check=True)
        assert r.stdout.strip() == "true false true"

    falso.config = {"parental_pin": "1234"}
    jarvis_brain.JarvisBrain.gravar_resumo_pin(falso)
    assert not arquivo.exists()
    assert "PinLocal.confere(" in _java("PinLockActivity.java")


def test_clima_vencido_nao_segura_a_abertura(tmp_path, monkeypatch):
    """Com o clima guardado, a resposta sai na hora e a internet é consultada por trás."""
    import clima_estacoes

    class Banco:
        def consultar_um(self, *a, **k):
            return {"temperatura": 25.0, "icone": "x", "atualizado_em": "2000-01-01 00:00:00"}

        def executar_escrita(self, *a, **k):
            return 0

    def internet_lenta(*a, **k):
        time.sleep(3)
        raise OSError("sem internet")

    monkeypatch.setattr(clima_estacoes.urllib.request, "urlopen", internet_lenta)
    clima = clima_estacoes.WeatherSeasonManager(database=Banco())
    inicio = time.time()
    assert clima.obter_clima_atual()["temperatura"] == 25.0
    assert time.time() - inicio < 1.0
    assert clima._vencido({"atualizado_em": ""}) is True


def test_menu_dos_pais_confere_pin_local_e_salva_modo_celular():
    principal = _java("MainActivity.java")
    trecho_pin = principal[principal.index("void validarPinNoServidor"):principal.index("private void exibirMenuSemServidor")]
    assert "PinLocal.confere(" in trecho_pin
    trecho_sem = principal[principal.index("private void exibirMenuSemServidor"):principal.index("private void exibirDialogoPrimeiroAcesso")]
    assert "putString(KEY_SERVER_URL, DEFAULT_LOCAL_URL)" in trecho_sem


def test_painel_offline_confere_o_pin_no_android():
    """Sem o servidor, o Painel confere o PIN dos pais pelo Android, com o mesmo PinLocal da tela de bloqueio."""
    ponte = _java("AndroidBridge.java")
    for metodo in (
        "public boolean temPinDosPais()",
        "public boolean conferirPinDosPais(String pin)",
        "public int segundosBloqueioPinOffline()",
    ):
        assert "@JavascriptInterface" in ponte.split(metodo)[0][-60:], metodo
    assert "PinLocal.confere(" in ponte.split("conferirPinDosPais(String pin)")[1][:300]
    assert "MAX_ERROS_PIN_OFFLINE" in ponte and "BLOQUEIO_PIN_OFFLINE_MS" in ponte
    painel = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "typeof os.temPinDosPais === 'function'" in painel
    assert "window.AndroidOS.conferirPinDosPais(val)" in painel
    assert "segundosBloqueioPinOffline" in painel
    assert "if (pinNoAndroid && input) { input.value = ''; input.focus(); }" in painel

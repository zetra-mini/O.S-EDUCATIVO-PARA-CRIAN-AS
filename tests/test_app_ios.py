"""
App de iPhone: o que sai compilado precisa levar os ajustes do Info.plist (versão, câmera, microfone, rede).
Nos arquivos publicados 6.22.1 e 6.22.2 os dois apps saíram como "versão 1.0" e sem nada disso, porque o
XcodeGen reescrevia o arquivo. O .ipa só é montado no GitHub (macOS): lá scripts/conferir_app_ios.py barra
o arquivo errado. Aqui conferimos o projeto, o passo do GitHub e o próprio conferidor.
"""
import os
import plistlib
import re
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
APPS = ("ios_kids_app", "ios_pais_app")


def test_o_projeto_nao_deixa_o_xcodegen_reescrever_o_info_plist():
    for app in APPS:
        yml = (RAIZ / "deploy" / app / "project.yml").read_text(encoding="utf-8")
        assert not re.search(r"^\s*info:", yml, re.M), f"{app}: 'info:' faz o XcodeGen reescrever o Info.plist"
        assert re.search(r"^\s*INFOPLIST_FILE:\s*Info\.plist\s*$", yml, re.M), app
        assert re.search(r"^\s*GENERATE_INFOPLIST_FILE:\s*YES\s*$", yml, re.M), app


def test_o_github_confere_o_app_antes_de_empacotar():
    fluxo = (RAIZ / ".github" / "workflows" / "build_packages.yml").read_text(encoding="utf-8")
    montar = fluxo[fluxo.index("compilar_ipa() {"):fluxo.index('compilar_ipa "deploy/ios_pais_app"')]
    # a cópia do original vem antes do XcodeGen; a conferência, antes de fechar o .ipa
    passos = [montar.index(p) for p in ('cp Info.plist "${RUNNER_TEMP}', "xcodegen generate", "conferir_app_ios.py", "zip -qr")]
    assert passos == sorted(passos)


def _conferir(tmp_path, compilado, projeto):
    a, b = tmp_path / "app.plist", tmp_path / "projeto.plist"
    a.write_bytes(plistlib.dumps(compilado, fmt=plistlib.FMT_BINARY))
    b.write_bytes(plistlib.dumps(projeto))
    return subprocess.run([sys.executable, str(RAIZ / "scripts" / "conferir_app_ios.py"), str(a), str(b)],
                          capture_output=True, text=True, encoding="utf-8", env=dict(os.environ, PYTHONIOENCODING="utf-8"))


def test_o_conferidor_barra_o_app_como_saiu_publicado_e_aceita_o_certo(tmp_path):
    for app in APPS:
        projeto = plistlib.loads((RAIZ / "deploy" / app / "Info.plist").read_bytes())
        so_o_padrao = {"CFBundleExecutable": "Nobi", "CFBundleIdentifier": projeto["CFBundleIdentifier"],
                       "CFBundleName": projeto["CFBundleName"], "CFBundleShortVersionString": "1.0", "CFBundleVersion": "1"}
        r = _conferir(tmp_path, so_o_padrao, projeto)
        assert r.returncode == 1 and "NSLocalNetworkUsageDescription" in r.stdout, r.stdout + r.stderr
        assert "CFBundleShortVersionString está '1.0'" in r.stdout, r.stdout
        certo = dict(projeto, CFBundleExecutable="Nobi", MinimumOSVersion="15.0")
        r = _conferir(tmp_path, certo, projeto)
        assert r.returncode == 0, r.stdout + r.stderr

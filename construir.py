#!/usr/bin/env python3
"""
Script de construção de Nobi Kids OS — funciona em Linux, macOS e Windows.

Uso (na pasta do projeto):
    python3 construir.py                  # verifica tudo (mesmo que "verificar")
    python3 construir.py verificar        # sintaxe Python/JS, cópias sincronizadas, versões e testes
    python3 construir.py versao 4.3.1     # muda a versão em todos os lugares de uma vez
    python3 construir.py apk              # gera o APK Android (precisa de Java 17+ e Android SDK)
    python3 construir.py deb              # gera o pacote .deb do netbook (só Linux)
    python3 construir.py servidor [porta] # liga o servidor para testar no navegador
    python3 construir.py tudo             # verificar + apk + deb

No Windows também dá para usar construir.bat; no Linux/macOS, ./construir.sh.
Os arquivos gerados vão para a pasta dist/ (fora do Git).
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
ANDROID = RAIZ / "deploy" / "android_app"
ANDROID_PAIS = RAIZ / "deploy" / "android_pais_app"
DIST = RAIZ / "dist"
NO_WINDOWS = os.name == "nt"

# Cópias que precisam ficar idênticas ao original (o APK leva a sua própria cópia)
COPIAS = [
    (RAIZ / "templates" / "painel_pais.html", ANDROID / "app" / "src" / "main" / "assets" / "painel_pais.html"),
    (RAIZ / "templates" / "abertura.html", ANDROID / "app" / "src" / "main" / "assets" / "abertura.html"),
    (RAIZ / "static" / "mobile" / "painel_secoes.js", ANDROID / "app" / "src" / "main" / "assets" / "painel_secoes.js"),
    (RAIZ / "static" / "mobile" / "kid_temas.css", ANDROID / "app" / "src" / "main" / "assets" / "kid_temas.css"),
    (RAIZ / "static" / "mobile" / "cor_do_sistema.js", ANDROID / "app" / "src" / "main" / "assets" / "cor_do_sistema.js"),
    (RAIZ / "static" / "mobile" / "painel_app.css", ANDROID / "app" / "src" / "main" / "assets" / "painel_app.css"),
    (RAIZ / "static" / "mobile" / "painel_app.js", ANDROID / "app" / "src" / "main" / "assets" / "painel_app.js"),
    (RAIZ / "static" / "mobile" / "efeitos.js", ANDROID / "app" / "src" / "main" / "assets" / "efeitos.js"),
    (RAIZ / "static" / "mobile" / "jogos_dados.js", ANDROID / "app" / "src" / "main" / "assets" / "jogos_dados.js"),
    (RAIZ / "static" / "mobile" / "voz_comandos.js", ANDROID / "app" / "src" / "main" / "assets" / "voz_comandos.js"),
    (RAIZ / "static" / "icons" / "pais-icon-192.png", ANDROID / "app" / "src" / "main" / "assets" / "pais-icon-192.png"),
]
# Páginas com links ?v=X.Y.Z (o celular só baixa de novo quando o número muda)
PAGINAS_COM_VERSAO = ("hud_jarvis.html", "painel_pais.html", "familia.html", "quarto_engenharia.html")
# Arquivos .py da raiz que não vão para dentro do APK
FORA_DO_APK = {"jarvis_os.py", "simulador_web.py", "construir.py"}


# ----------------------------------------------------------------- utilidades
def _cor(codigo: str, texto: str) -> str:
    if NO_WINDOWS and not os.environ.get("WT_SESSION"):
        return texto
    return f"\033[{codigo}m{texto}\033[0m" if sys.stdout.isatty() else texto


def titulo(texto: str) -> None:
    print("\n" + _cor("1;36", f"== {texto} =="))


def ok(texto: str) -> None:
    print(_cor("32", "  ✔ ") + texto)


def aviso(texto: str) -> None:
    print(_cor("33", "  ! ") + texto)


def erro(texto: str) -> None:
    print(_cor("31", "  ✘ ") + texto)


def ler_versao() -> str:
    arq = RAIZ / "VERSION"
    return arq.read_text(encoding="utf-8").strip() if arq.exists() else "0.0.0"


def codigo_da_versao(versao: str) -> int:
    """4.3.0 -> 40300. Sempre cresce, como o Android exige para atualizar o app."""
    partes = (versao.split(".") + ["0", "0", "0"])[:3]
    try:
        maior, menor, correcao = (int(re.sub(r"\D", "", p) or 0) for p in partes)
    except ValueError:
        return 1
    return maior * 10000 + menor * 100 + correcao


def rodar(cmd: list[str], cwd: Path | None = None, env: dict | None = None) -> int:
    print(_cor("90", "  $ " + " ".join(cmd)))
    try:
        return subprocess.call(cmd, cwd=str(cwd or RAIZ), env=env, shell=False)
    except FileNotFoundError:
        erro(f"comando não encontrado: {cmd[0]}")
        return 127


# ----------------------------------------------------------------- verificar
def sincronizar_copias() -> bool:
    titulo("Cópias para o APK")
    tudo_ok = True
    for origem, destino in COPIAS:
        if not origem.exists():
            erro(f"falta {origem.relative_to(RAIZ)}")
            tudo_ok = False
            continue
        destino.parent.mkdir(parents=True, exist_ok=True)
        if destino.exists() and destino.read_bytes() == origem.read_bytes():
            ok(f"{destino.relative_to(RAIZ)} igual ao original")
        else:
            shutil.copy2(origem, destino)
            aviso(f"{destino.relative_to(RAIZ)} estava diferente e foi atualizado")
    return tudo_ok


def verificar_python() -> bool:
    titulo("Sintaxe Python")
    arquivos = [p for p in RAIZ.glob("*.py")] + list((RAIZ / "deploy").rglob("*.py")) + list((RAIZ / "tests").glob("*.py"))
    arquivos = [p for p in arquivos if "jarvis_app" not in p.parts and "build" not in p.parts]
    falhas = 0
    for arq in sorted(arquivos):
        try:
            # compila só na memória: não deixa arquivos .pyc espalhados
            compile(arq.read_bytes(), str(arq), "exec", dont_inherit=True)
        except (SyntaxError, ValueError) as e:
            falhas += 1
            erro(f"{arq.relative_to(RAIZ)}: linha {getattr(e, 'lineno', '?')}: {getattr(e, 'msg', e)}")
    if falhas:
        return False
    ok(f"{len(arquivos)} arquivos sem erro")
    return True


def verificar_js() -> bool:
    titulo("Sintaxe JavaScript")
    node = shutil.which("node")
    if not node:
        aviso("Node.js não instalado: pulando (instale para conferir os .js)")
        return True
    arquivos = (
        sorted((RAIZ / "static" / "mobile").rglob("*.js"))
        + sorted((RAIZ / "static" / "js").rglob("*.js"))
        + [RAIZ / "static" / "sw.js"]
    )
    if (RAIZ / "static" / "pais-sw.js").exists():
        arquivos.append(RAIZ / "static" / "pais-sw.js")
    falhas = 0
    for arq in arquivos:
        r = subprocess.run([node, "--check", str(arq)], capture_output=True, text=True)
        if r.returncode != 0:
            falhas += 1
            linha = next((l for l in r.stderr.splitlines() if "Error" in l), r.stderr.strip()[:200])
            erro(f"{arq.relative_to(RAIZ)}: {linha}")
    import tempfile
    templates_js = ("hud_jarvis.html", "painel_pais.html", "familia.html", "quarto_engenharia.html", "abertura.html")
    for nome in templates_js:
        arq_tpl = RAIZ / "templates" / nome
        if not arq_tpl.exists():
            continue
        conteudo = arq_tpl.read_text(encoding="utf-8")
        blocos = [
            m.group(1)
            for m in re.finditer(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", conteudo, re.S)
            if m.group(1).strip()
        ]
        if not blocos:
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
            tmp.write("\n;\n".join(blocos))
            tmp_path = tmp.name
        try:
            r = subprocess.run([node, "--check", tmp_path], capture_output=True, text=True)
            if r.returncode != 0:
                falhas += 1
                linha = next((l for l in r.stderr.splitlines() if "Error" in l), r.stderr.strip()[:200])
                erro(f"templates/{nome} (<script> inline): {linha}")
        finally:
            try:
                os.remove(tmp_path)
            except OSError:
                pass
    if falhas:
        return False
    ok(f"{len(arquivos)} arquivos .js e {len(templates_js)} templates sem erro")
    return True


def verificar_regras_css() -> bool:
    """Confere regras obrigatórias de compatibilidade WebView (ex.: proibido `inset:` fora de @supports)."""
    titulo("Regras CSS mobile")
    alvos = (
        sorted((RAIZ / "static").rglob("*.css"))
        + sorted((RAIZ / "static").rglob("*.js"))
        + sorted((RAIZ / "templates").glob("*.html"))
    )
    encontrados = []
    for arq in alvos:
        texto = arq.read_text(encoding="utf-8", errors="ignore")
        for idx, linha in enumerate(texto.splitlines(), 1):
            if re.search(r"(?<![a-zA-Z0-9_-])inset\s*:", linha) and "@supports" not in linha:
                encontrados.append(f"{arq.relative_to(RAIZ)}:{idx}")
    if encontrados:
        for item in encontrados:
            erro(f"uso proibido de inset: em {item} (troque por top/right/bottom/left)")
        return False
    ok("nenhum inset: proibido encontrado")
    return True


def verificar_versoes() -> bool:
    titulo("Versão")
    versao = ler_versao()
    problemas = []
    sw = (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")
    if f"jarvis-kids-os-v{versao}'" not in sw:
        problemas.append("static/sw.js (CACHE_NAME)")
    pais_sw_arq = RAIZ / "static" / "pais-sw.js"
    if pais_sw_arq.exists() and f"jarvis-pais-pwa-v{versao}'" not in pais_sw_arq.read_text(encoding="utf-8"):
        problemas.append("static/pais-sw.js (PAIS_CACHE)")
    for nome in PAGINAS_COM_VERSAO:
        pagina = (RAIZ / "templates" / nome).read_text(encoding="utf-8")
        velhos = sorted({v for v in re.findall(r'/static/(?:mobile|css|i18n|js)/[\w.-]+\.(?:css|js)\?v=([\d.]+)"', pagina) if v != versao})
        if velhos:
            problemas.append(f"templates/{nome} (?v={', '.join(velhos)})")
    gradle = (ANDROID / "app" / "build.gradle").read_text(encoding="utf-8")
    m = re.search(r"versionCode\s+(\d+)", gradle)
    if not m or int(m.group(1)) != codigo_da_versao(versao):
        problemas.append("deploy/android_app/app/build.gradle (versionCode)")
    gradle_pais_arq = ANDROID_PAIS / "app" / "build.gradle"
    if gradle_pais_arq.exists():
        gp = gradle_pais_arq.read_text(encoding="utf-8")
        mp = re.search(r"versionCode\s+(\d+)", gp)
        if not mp or int(mp.group(1)) != codigo_da_versao(versao):
            problemas.append("deploy/android_pais_app/app/build.gradle (versionCode)")
    if problemas:
        for p in problemas:
            erro(f"fora da versão {versao}: {p}")
        aviso(f"rode: python3 construir.py versao {versao}")
        return False
    ok(f"tudo na versão {versao}")
    return True


def rodar_testes() -> bool:
    titulo("Testes automáticos")
    if not (RAIZ / "tests").is_dir():
        aviso("sem pasta tests/")
        return True
    try:
        import pytest  # noqa: F401
        cmd = [sys.executable, "-m", "pytest", "-q", "tests"]
    except ImportError:
        aviso("pytest não instalado (pip install pytest): usando unittest")
        cmd = [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-q"]
    if rodar(cmd) != 0:
        erro("algum teste falhou")
        return False
    ok("testes passaram")
    return True


def cmd_verificar(_args: list[str]) -> int:
    etapas = [sincronizar_copias(), verificar_python(), verificar_js(), verificar_regras_css(), verificar_versoes(), rodar_testes()]
    titulo("Resultado")
    try:
        import planos_assinatura
        if not getattr(planos_assinatura, "MODO_CODIGO_ABERTO_GRATUITO", False) and not planos_assinatura.PLAY_CHAVE_LICENCA_B64.strip():
            aviso("chave de licença da Google Play vazia (planos_assinatura.PLAY_CHAVE_LICENCA_B64): "
                  "compras pela Play não liberam o PRO até ela ser colada")
    except Exception:
        pass
    if all(etapas):
        ok("tudo certo para construir")
        return 0
    erro("corrija os itens marcados com ✘")
    return 1


# ----------------------------------------------------------------- versão
def cmd_versao(args: list[str]) -> int:
    if not args or not re.fullmatch(r"\d+\.\d+\.\d+", args[0]):
        erro("informe a versão no formato 4.3.1")
        return 2
    nova = args[0]
    titulo(f"Mudando a versão para {nova}")
    (RAIZ / "VERSION").write_text(nova + "\n", encoding="utf-8")
    ok("VERSION")

    sw_arq = RAIZ / "static" / "sw.js"
    sw = re.sub(r"jarvis-kids-os-v[\d.]+'", f"jarvis-kids-os-v{nova}'", sw_arq.read_text(encoding="utf-8"), count=1)
    sw_arq.write_text(sw, encoding="utf-8")
    ok("static/sw.js (o celular baixa os arquivos novos)")

    pais_sw_arq = RAIZ / "static" / "pais-sw.js"
    if pais_sw_arq.exists():
        psw = re.sub(r"jarvis-pais-pwa-v[\d.]+'", f"jarvis-pais-pwa-v{nova}'", pais_sw_arq.read_text(encoding="utf-8"), count=1)
        pais_sw_arq.write_text(psw, encoding="utf-8")
        ok("static/pais-sw.js (PWA universal dos pais)")

    for nome in PAGINAS_COM_VERSAO:
        arq = RAIZ / "templates" / nome
        pagina, n = re.subn(r'(/static/(?:mobile|css|i18n|js)/[\w.-]+\.(?:css|js))\?v=[\d.]+"', rf'\1?v={nova}"', arq.read_text(encoding="utf-8"))
        arq.write_text(pagina, encoding="utf-8")
        ok(f"templates/{nome} ({n} links)")

    gradle_arq = ANDROID / "app" / "build.gradle"
    gradle = re.sub(r"versionCode\s+\d+", f"versionCode {codigo_da_versao(nova)}", gradle_arq.read_text(encoding="utf-8"), count=1)
    gradle_arq.write_text(gradle, encoding="utf-8")
    ok(f"deploy/android_app/app/build.gradle (versionCode {codigo_da_versao(nova)})")

    gradle_pais_arq = ANDROID_PAIS / "app" / "build.gradle"
    if gradle_pais_arq.exists():
        gp = re.sub(r"versionCode\s+\d+", f"versionCode {codigo_da_versao(nova)}", gradle_pais_arq.read_text(encoding="utf-8"), count=1)
        gradle_pais_arq.write_text(gp, encoding="utf-8")
        ok(f"deploy/android_pais_app/app/build.gradle (versionCode {codigo_da_versao(nova)})")

    for pasta_ios in ("ios_pais_app", "ios_kids_app"):
        ios_yml = RAIZ / "deploy" / pasta_ios / "project.yml"
        if ios_yml.exists():
            txt = ios_yml.read_text(encoding="utf-8")
            txt = re.sub(r'MARKETING_VERSION:\s*"[\d.]+"', f'MARKETING_VERSION: "{nova}"', txt, count=1)
            txt = re.sub(r'CURRENT_PROJECT_VERSION:\s*"\d+"', f'CURRENT_PROJECT_VERSION: "{codigo_da_versao(nova)}"', txt, count=1)
            ios_yml.write_text(txt, encoding="utf-8")
            ok(f"deploy/{pasta_ios}/project.yml ({nova})")

        ios_plist = RAIZ / "deploy" / pasta_ios / "Info.plist"
        if ios_plist.exists():
            txt = ios_plist.read_text(encoding="utf-8")
            txt = re.sub(r"(<key>CFBundleShortVersionString</key>\s*<string>)[\d.]+(</string>)", rf"\g<1>{nova}\g<2>", txt, count=1)
            txt = re.sub(r"(<key>CFBundleVersion</key>\s*<string>)\d+(</string>)", rf"\g<1>{codigo_da_versao(nova)}\g<2>", txt, count=1)
            ios_plist.write_text(txt, encoding="utf-8")
            ok(f"deploy/{pasta_ios}/Info.plist ({nova})")
    return 0


# ----------------------------------------------------------------- APK
def preparar_python_do_apk() -> None:
    """Copia o servidor Python, templates, static e sons para dentro do app (Chaquopy)."""
    destino = ANDROID / "app" / "src" / "main" / "python" / "jarvis_app"
    if destino.exists():
        shutil.rmtree(destino)
    destino.mkdir(parents=True)
    for arq in RAIZ.glob("*.py"):
        if arq.name not in FORA_DO_APK:
            shutil.copy2(arq, destino / arq.name)
    if (RAIZ / "VERSION").is_file():
        shutil.copy2(RAIZ / "VERSION", destino / "VERSION")
    ignorar = shutil.ignore_patterns("__pycache__", "*.pyc", "cache_tts", "uploads_recados")
    for pasta in ("templates", "static", "sounds"):
        if (RAIZ / pasta).is_dir():
            shutil.copytree(RAIZ / pasta, destino / pasta, ignore=ignorar)
    # Política de privacidade e termos abrem sem internet (rotas /privacidade e /termos)
    (destino / "docs").mkdir()
    for doc in [*(RAIZ / "docs").glob("privacidade-*.md"), RAIZ / "docs" / "termos-de-uso.md"]:
        shutil.copy2(doc, destino / "docs" / doc.name)
    ok("código Python, telas, sons, privacidade e termos copiados para o app")


def achar_sdk() -> Path | None:
    candidatos = [os.environ.get("ANDROID_HOME"), os.environ.get("ANDROID_SDK_ROOT")]
    local_props = ANDROID / "local.properties"
    if local_props.exists():
        m = re.search(r"^sdk\.dir=(.+)$", local_props.read_text(encoding="utf-8"), re.M)
        if m:
            candidatos.append(m.group(1).replace("\\:", ":").replace("\\\\", "\\").strip())
    casa = Path.home()
    candidatos += [
        str(casa / "Android" / "Sdk"),                                    # Linux (Android Studio)
        str(casa / "Library" / "Android" / "sdk"),                         # macOS
        str(Path(os.environ.get("LOCALAPPDATA", "")) / "Android" / "Sdk"),  # Windows
        "/usr/local/lib/android/sdk",                                      # GitHub Actions
    ]
    for c in candidatos:
        if c and Path(c).is_dir():
            return Path(c)
    return None


def cmd_apk(_args: list[str]) -> int:
    titulo("Gerando o APK Android")
    sincronizar_copias()
    sdk = achar_sdk()
    if not sdk:
        erro("Android SDK não encontrado.")
        print("    Instale o Android Studio (ele baixa o SDK) ou defina ANDROID_HOME com a pasta do SDK.")
        print("    Sem o SDK, o APK é gerado pelo GitHub Actions quando o código entra na main.")
        return 1
    ok(f"Android SDK: {sdk}")
    if not shutil.which("java") and not os.environ.get("JAVA_HOME"):
        erro("Java não encontrado: instale o JDK 17 (o Android Studio já traz um).")
        return 1
    (ANDROID / "local.properties").write_text("sdk.dir=" + str(sdk).replace("\\", "\\\\").replace(":", "\\:") + "\n", encoding="utf-8")
    preparar_python_do_apk()

    gradlew = ANDROID / ("gradlew.bat" if NO_WINDOWS else "gradlew")
    if gradlew.exists():
        if not NO_WINDOWS:
            gradlew.chmod(gradlew.stat().st_mode | 0o111)
        gradle = [str(gradlew)]
    elif shutil.which("gradle"):
        gradle = [shutil.which("gradle")]
    else:
        erro("Gradle não encontrado (nem gradlew).")
        return 1
    env = dict(os.environ, ANDROID_HOME=str(sdk), ANDROID_SDK_ROOT=str(sdk))
    env.setdefault("CHAQUOPY_PYTHON", sys.executable)
    if rodar(gradle + ["--no-daemon", "assembleDebug"], cwd=ANDROID, env=env) != 0:
        erro("o Gradle falhou (veja as mensagens acima)")
        return 1
    apk = ANDROID / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
    if not apk.exists():
        erro("o Gradle terminou, mas o APK não apareceu")
        return 1
    DIST.mkdir(exist_ok=True)
    saida = DIST / f"nobi-kids-os-{ler_versao()}-android.apk"
    shutil.copy2(apk, saida)
    ok(f"APK pronto: {saida.relative_to(RAIZ)}")
    print("    Para instalar no celular ligado no USB: adb install -r " + str(saida.relative_to(RAIZ)))
    return 0


# ----------------------------------------------------------------- .deb
def cmd_deb(_args: list[str]) -> int:
    titulo("Gerando o pacote .deb do netbook")
    if NO_WINDOWS or not shutil.which("dpkg-deb"):
        erro("o .deb só pode ser gerado no Linux (precisa do dpkg-deb)")
        return 1
    if rodar(["bash", str(RAIZ / "gerar_deb.sh"), ler_versao()]) != 0:
        return 1
    DIST.mkdir(exist_ok=True)
    for deb in RAIZ.glob(f"nobi-kids-os_{ler_versao()}*.deb"):
        shutil.move(str(deb), DIST / deb.name)
        ok(f"pacote pronto: dist/{deb.name}")
    return 0


# ----------------------------------------------------------------- servidor
def cmd_servidor(args: list[str]) -> int:
    porta = args[0] if args else "8000"
    titulo(f"Servidor em http://localhost:{porta}  (celular: http://localhost:{porta}/?app=1)")
    print("    Ctrl+C para parar.")
    try:
        return rodar([sys.executable, str(RAIZ / "run_server.py"), porta])
    except KeyboardInterrupt:
        return 0


def cmd_tudo(args: list[str]) -> int:
    if cmd_verificar(args) != 0:
        return 1
    resultado = cmd_apk(args)
    if not NO_WINDOWS:
        resultado = cmd_deb(args) or resultado
    return resultado


COMANDOS = {
    "verificar": cmd_verificar,
    "versao": cmd_versao,
    "versão": cmd_versao,
    "apk": cmd_apk,
    "deb": cmd_deb,
    "servidor": cmd_servidor,
    "tudo": cmd_tudo,
}


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass
    args = sys.argv[1:]
    nome = args[0] if args else "verificar"
    if nome in ("-h", "--help", "ajuda"):
        print(__doc__)
        return 0
    if nome not in COMANDOS:
        erro(f"comando desconhecido: {nome}")
        print(__doc__)
        return 2
    print(_cor("1", f"Nobi Kids {ler_versao()} — {nome}"))
    return COMANDOS[nome](args[1:])


if __name__ == "__main__":
    sys.exit(main())

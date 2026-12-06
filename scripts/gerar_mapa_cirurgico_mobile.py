from pathlib import Path
import re

ROOT = Path(".").resolve()
OUT = ROOT / "MAPA_CIRURGICO_MOBILE.md"


def scan_html(path: Path) -> list[str]:
    if not path.exists():
        return [f"- Arquivo não encontrado: `{path}`"]
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    issues = [f"- **Tamanho:** {path.stat().st_size / 1024:.1f} KB ({len(lines)} linhas)"]

    fixed_px = []
    pos_abs = []
    heavy_refs = []
    canvases = []

    for i, line in enumerate(lines, 1):
        if re.search(r"(width|min-width)\s*:\s*([5-9]\d{2}|\d{4,})px", line, re.I):
            fixed_px.append(f"L{i}: `{line.strip()[:90]}`")
        if re.search(r"position\s*:\s*(fixed|absolute)", line, re.I):
            pos_abs.append(i)
        if re.search(r"(human\.js|mediapipe|hands\.js)", line, re.I):
            heavy_refs.append(f"L{i}: `{line.strip()[:90]}`")
        if "<canvas" in line.lower():
            canvases.append(f"L{i}: `{line.strip()[:90]}`")

    issues.append(f"- **Larguras fixas >= 500px (quebram celular):** {len(fixed_px)} ocorrências")
    for item in fixed_px[:15]:
        issues.append(f"  - {item}")
    issues.append(f"- **Uso de `position: fixed/absolute`:** {len(pos_abs)} linhas (amostra: {pos_abs[:15]})")
    issues.append(f"- **Carregamento de libs pesadas (Human/MediaPipe):** {len(heavy_refs)} ocorrências")
    for item in heavy_refs[:10]:
        issues.append(f"  - {item}")
    issues.append(f"- **Elementos `<canvas>` encontrados:** {len(canvases)}")
    for item in canvases[:10]:
        issues.append(f"  - {item}")
    return issues


def scan_android() -> list[str]:
    res = []
    main_java = ROOT / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/MainActivity.java"
    manifest = ROOT / "deploy/android_app/app/src/main/AndroidManifest.xml"

    if main_java.exists():
        txt = main_java.read_text(encoding="utf-8", errors="replace")
        checks = [
            "setUseWideViewPort(true)",
            "setLoadWithOverviewMode(true)",
            "setSupportZoom(false)",
            "setMediaPlaybackRequiresUserGesture(false)",
            "addJavascriptInterface",
            "startLockTask",
        ]
        res.append("### `MainActivity.java`")
        for c in checks:
            status = "OK" if c in txt else "FALTANDO"
            res.append(f"- `{c}`: **{status}**")

    if manifest.exists():
        txt = manifest.read_text(encoding="utf-8", errors="replace")
        res.append("### `AndroidManifest.xml`")
        res.append(f"- `screenOrientation` definido: **{'OK' if 'screenOrientation' in txt else 'FALTANDO'}**")
        res.append(f"- `<queries>` (Android 11+ p/ Netflix/YT Kids): **{'OK' if '<queries>' in txt else 'FALTANDO'}**")
    return res


def main() -> None:
    report = ["# MAPA CIRÚRGICO MOBILE (Gerado sem IA)\n"]
    report.append("## 1. Raio-X do `templates/hud_jarvis.html`")
    report.extend(scan_html(ROOT / "templates/hud_jarvis.html"))
    report.append("\n## 2. Raio-X do Android (`deploy/android_app`)")
    report.extend(scan_android())
    report.append("\n## 3. Regra de Ouro para o Antigravity")
    report.append("- Passe APENAS este arquivo + os números de linha acima para o agente editar um bloco por vez.")

    OUT.write_text("\n".join(report), encoding="utf-8")
    print(f"Mapa gerado com sucesso em: {OUT}")


if __name__ == "__main__":
    main()

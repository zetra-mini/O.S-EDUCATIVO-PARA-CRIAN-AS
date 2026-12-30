"""Valida integração dos apps iOS Nobi Pais e Nobi Kids com xtool-org/xtool e build .ipa."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def test_xtool_config_e_package_swift_validos():
    for pasta, target, bundle in (
        ("ios_pais_app", "JarvisPais", "br.com.nobikids.pais"),
        ("ios_kids_app", "LumiKids", "br.com.nobikids.app"),
    ):
        d = RAIZ / "deploy" / pasta
        pkg = (d / "Package.swift").read_text(encoding="utf-8")
        assert ".library(" in pkg
        assert f'name: "{target}"' in pkg
        assert 'path: "Sources"' in pkg

        xtool = (d / "xtool.yml").read_text(encoding="utf-8")
        assert "version: 1" in xtool
        assert f"bundleID: {bundle}" in xtool
        assert "infoPath: Info.plist" in xtool

        assert (d / "Info.plist").is_file()
        assert (d / "project.yml").is_file()
        assert (d / "build_ios_xtool.sh").is_file()
        assert len(list((d / "Sources").glob("*.swift"))) >= 1


def test_workflow_compila_ipa_dos_dois_apps():
    wf = (RAIZ / ".github/workflows/build_packages.yml").read_text(encoding="utf-8")
    assert "build-ios-ipa:" in wf
    assert "nobi-pais-${VERSION}-ios.ipa" in wf
    assert "nobi-kids-${VERSION}-ios.ipa" in wf
    for esperado in (
        "nobi-kids-os_${VERSION}.deb",
        "nobi-kids-os-${VERSION}-linux-desktop.tar.gz",
        "nobi-kids-os-${VERSION}-windows-desktop.zip",
        "nobi-pais-pc-${VERSION}.zip",
        "nobi-pais-ios-xcode-${VERSION}.zip",
        "nobi-kids-os-${VERSION}-macos.app.zip",
        "nobi-kids-pkg-installer-${VERSION}.tar.gz",
    ):
        assert esperado in wf, esperado

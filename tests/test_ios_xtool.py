"""Valida integração dos apps iOS Nobi Pais e Nobi Kids com xtool-org/xtool e build .ipa."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def test_xtool_config_e_package_swift_validos():
    for pasta, target, bundle in (
        ("ios_pais_app", "JarvisPais", "br.com.jarviskids.pais"),
        ("ios_kids_app", "LumiKids", "br.com.jarviskids.os"),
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
    assert "lumi-pais-${VERSION}-ios.ipa" in wf
    assert "lumi-kids-${VERSION}-ios.ipa" in wf

"""Valida integração do app iOS Lumi Pais com xtool-org/xtool (SwiftPM sem Xcode)."""
from pathlib import Path

IOS_DIR = Path(__file__).resolve().parent.parent / "deploy" / "ios_pais_app"


def test_xtool_config_e_package_swift_validos():
    pkg = (IOS_DIR / "Package.swift").read_text(encoding="utf-8")
    assert '.library(' in pkg
    assert 'name: "JarvisPais"' in pkg
    assert 'path: "Sources"' in pkg

    xtool = (IOS_DIR / "xtool.yml").read_text(encoding="utf-8")
    assert "version: 1" in xtool
    assert "bundleID: br.com.jarviskids.pais" in xtool
    assert "infoPath: Info.plist" in xtool

    assert (IOS_DIR / "Info.plist").is_file()
    assert (IOS_DIR / "build_ios_xtool.sh").is_file()
    assert len(list((IOS_DIR / "Sources").glob("*.swift"))) >= 4

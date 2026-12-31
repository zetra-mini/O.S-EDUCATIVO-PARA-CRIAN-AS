"""
Os arquivos XML dos apps (Android e iOS) precisam abrir sem erro. Um "--" dentro de um comentário
derruba a montagem do APK no GitHub, e nenhum outro teste daqui monta o APK.
"""
from pathlib import Path
from xml.parsers import expat

RAIZ = Path(__file__).resolve().parent.parent
GERADOS = {"build", "assets", ".gradle"}


def test_xml_e_plist_dos_apps_abrem_sem_erro():
    arquivos = [p for p in (RAIZ / "deploy").rglob("*")
                if p.suffix in (".xml", ".plist") and not GERADOS & set(p.relative_to(RAIZ).parts)]
    assert any(p.name == "styles.xml" for p in arquivos) and any(p.suffix == ".plist" for p in arquivos)
    quebrados = []
    for p in arquivos:
        try:
            expat.ParserCreate().Parse(p.read_bytes(), True)
        except expat.ExpatError as erro:
            quebrados.append(f"{p.relative_to(RAIZ).as_posix()}: {erro}")
    assert quebrados == []

"""Versão publicada nunca é sobrescrita: só o mesmo commit pode reenviar os arquivos."""
import sys
import urllib.error
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import pode_publicar as pp  # noqa: E402


def _github(respostas):
    def pedir(caminho, token):
        r = respostas.get(caminho)
        if r is None:
            raise urllib.error.HTTPError(caminho, 404, "Not Found", None, None)
        if isinstance(r, Exception):
            raise r
        return r
    return pedir


def test_tag_que_nao_existe_ou_e_deste_commit_pode():
    assert pp.commit_da_tag("o/r", "v1.0.0", pedir=_github({})) is None
    assert pp.pode_publicar(None, "abc")
    leve = {"/repos/o/r/git/ref/tags/v1.0.0": {"object": {"type": "commit", "sha": "abc"}}}
    assert pp.pode_publicar(pp.commit_da_tag("o/r", "v1.0.0", pedir=_github(leve)), "abc")


def test_versao_ja_publicada_por_outro_commit_nao_pode():
    anotada = {"/repos/o/r/git/ref/tags/v1.0.0": {"object": {"type": "tag", "sha": "t1"}},
               "/repos/o/r/git/tags/t1": {"object": {"type": "commit", "sha": "velho"}}}
    assert pp.commit_da_tag("o/r", "v1.0.0", pedir=_github(anotada)) == "velho"
    assert not pp.pode_publicar("velho", "novo")


def test_sem_resposta_do_github_nao_publica_as_cegas():
    erro = urllib.error.HTTPError("x", 500, "erro", None, None)
    try:
        pp.commit_da_tag("o/r", "v1.0.0", pedir=_github({"/repos/o/r/git/ref/tags/v1.0.0": erro}))
    except urllib.error.HTTPError:
        return
    raise AssertionError("um erro do GitHub não pode virar permissão para publicar")


def test_workflow_confere_antes_de_publicar_nas_duas_etapas():
    yml = (RAIZ / ".github" / "workflows" / "build_packages.yml").read_text(encoding="utf-8")
    assert "python3 scripts/pode_publicar.py" in yml
    assert "if: steps.publicar.outputs.publicar == 'true'" in yml
    assert "needs.build-packages.outputs.publicar == 'true'" in yml
    assert yml.count("target_commitish: ${{ github.sha }}") == 2
    assert yml.index("pode_publicar.py") < yml.index("Publicar GitHub Release Oficial")


def test_celular_antigo_continua_achando_o_apk():
    """Até a 6.21.6 o Painel procura "jarvis-kids-os-X-android.apk": sem essa cópia ele nunca mais avisa versão nova."""
    yml = (RAIZ / ".github" / "workflows" / "build_packages.yml").read_text(encoding="utf-8")
    copia = 'cp "nobi-kids-os-${VERSION}-android.apk" "jarvis-kids-os-${VERSION}-android.apk"'
    assert yml.index("pode_publicar.py") < yml.index(copia) < yml.index("Publicar GitHub Release Oficial")
    assert "\n            *.apk" in yml[yml.index("Publicar GitHub Release Oficial"):]

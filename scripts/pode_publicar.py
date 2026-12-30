#!/usr/bin/env python3
"""Nunca sobrescrever uma versão já publicada.

No GitHub Actions: publica só se a tag vX.Y.Z ainda não existe, ou se ela já aponta para este mesmo commit
(rodar de novo o mesmo build). Lê GITHUB_REPOSITORY, TAG_NAME, GITHUB_SHA e GITHUB_TOKEN e escreve
publicar=true|false em GITHUB_OUTPUT. Se não conseguir consultar o GitHub, falha: não publica às cegas.
"""
import json
import os
import sys
import urllib.error
import urllib.request

API = "https://api.github.com"


def _pedir(caminho: str, token: str) -> dict:
    pedido = urllib.request.Request(f"{API}{caminho}", headers={
        "Accept": "application/vnd.github+json", "User-Agent": "nobi-publicacao",
        **({"Authorization": f"Bearer {token}"} if token else {}),
    })
    with urllib.request.urlopen(pedido, timeout=30) as resposta:
        return json.load(resposta)


def commit_da_tag(repo: str, tag: str, token: str = "", pedir=_pedir):
    """O commit para onde a tag aponta, ou None se ela não existe."""
    try:
        objeto = pedir(f"/repos/{repo}/git/ref/tags/{tag}", token)["object"]
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            return None
        raise
    if objeto["type"] == "tag":  # tag anotada: o commit está um nível abaixo
        objeto = pedir(f"/repos/{repo}/git/tags/{objeto['sha']}", token)["object"]
    return objeto["sha"]


def pode_publicar(commit_publicado, commit_atual: str) -> bool:
    return commit_publicado is None or commit_publicado == commit_atual


def main() -> int:
    repo, tag, atual = os.environ["GITHUB_REPOSITORY"], os.environ["TAG_NAME"], os.environ["GITHUB_SHA"]
    publicado = commit_da_tag(repo, tag, os.environ.get("GITHUB_TOKEN", ""))
    publicar = pode_publicar(publicado, atual)
    if publicar:
        print(f"{tag}: pode publicar o commit {atual[:12]}.")
    else:
        aviso = (f"A {tag} já foi publicada pelo commit {publicado[:12]}: nada foi sobrescrito e este build NÃO "
                 "foi publicado. Para publicar, suba o número com: python3 construir.py versao X.Y.Z")
        print(f"::warning title=Versão já publicada::{aviso}")
        resumo = os.environ.get("GITHUB_STEP_SUMMARY")
        if resumo:
            with open(resumo, "a", encoding="utf-8") as f:
                f.write(f"⚠️ {aviso}\n")
    saida = os.environ.get("GITHUB_OUTPUT")
    if saida:
        with open(saida, "a", encoding="utf-8") as f:
            f.write(f"publicar={'true' if publicar else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())

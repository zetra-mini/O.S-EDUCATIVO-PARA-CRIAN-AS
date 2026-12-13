"""Backup dos dados da criança: exportar, importar e cópia de segurança."""
import json
import os
import sqlite3
import tempfile

import backup_dados


def _banco(caminho, moedas=10, missao="Escovar os dentes"):
    c = sqlite3.connect(caminho)
    c.execute("CREATE TABLE IF NOT EXISTS pote_fichas (id INTEGER PRIMARY KEY, saldo INTEGER)")
    c.execute("CREATE TABLE IF NOT EXISTS missoes_rotina (id INTEGER PRIMARY KEY, titulo TEXT, moedas INTEGER)")
    c.execute("CREATE TABLE IF NOT EXISTS cache_clima (id INTEGER PRIMARY KEY, dado TEXT)")
    c.execute("DELETE FROM pote_fichas"); c.execute("DELETE FROM missoes_rotina")
    c.execute("INSERT INTO pote_fichas (id, saldo) VALUES (1, ?)", (moedas,))
    c.execute("INSERT INTO missoes_rotina (titulo, moedas) VALUES (?, 2)", (missao,))
    c.execute("INSERT INTO cache_clima (dado) VALUES ('sol')")
    c.commit(); c.close()


def test_exporta_sem_segredos_nem_cache():
    with tempfile.TemporaryDirectory() as d:
        db = os.path.join(d, "b.db"); _banco(db)
        cfg = {
            "child_name": "Ana",
            "parental_pin": "4321",
            "gemini_api_key": "SEGREDO",
            "sync_password": "x",
            "sync_salt": "sal123",
            "opencode_cli_path": "/bin/sh",
        }
        b = backup_dados.exportar(db, cfg, "6.5.0")
        texto = json.dumps(b)
        assert "SEGREDO" not in texto and "sync_password" not in texto
        assert "4321" not in texto and "parental_pin" not in texto
        assert "sync_salt" not in texto and "opencode_cli_path" not in texto
        assert b["config"]["child_name"] == "Ana"
        assert "cache_clima" not in b["tabelas"]
        assert backup_dados.resumo(b)["missoes"] == 1
        filtrada = backup_dados.filtrar_config_segura(
            {"child_name": "Ana", "parental_pin": "0000", "chave_injetada": "mal"},
            {"child_name", "mascote"},
        )
        assert filtrada == {"child_name": "Ana"}


def test_importa_e_troca_os_dados():
    with tempfile.TemporaryDirectory() as d:
        origem = os.path.join(d, "a.db"); _banco(origem, moedas=42, missao="Ler um livro")
        b = backup_dados.exportar(origem, {}, "6.5.0")
        destino = os.path.join(d, "novo.db"); _banco(destino, moedas=0, missao="Outra")
        res = backup_dados.importar(destino, json.loads(json.dumps(b)))
        assert res["ok"]
        c = sqlite3.connect(destino)
        assert c.execute("SELECT saldo FROM pote_fichas").fetchone()[0] == 42
        assert [r[0] for r in c.execute("SELECT titulo FROM missoes_rotina")] == ["Ler um livro"]
        c.close()


def test_coluna_nova_ou_tabela_desconhecida_nao_quebra():
    with tempfile.TemporaryDirectory() as d:
        db = os.path.join(d, "a.db"); _banco(db)
        b = backup_dados.exportar(db, {}, "")
        b["tabelas"]["tabela_do_futuro"] = {"colunas": ["x"], "linhas": [{"x": 1}]}
        b["tabelas"]["missoes_rotina"]["linhas"][0]["coluna_do_futuro"] = "?"
        assert backup_dados.importar(db, b)["ok"]


def test_arquivo_invalido_e_copia_de_seguranca():
    assert backup_dados.validar({"x": 1})
    assert backup_dados.validar({"formato": "lumi-backup", "versao_formato": 99, "tabelas": {}})
    with tempfile.TemporaryDirectory() as d:
        for i in range(7):
            backup_dados.salvar_copia_de_seguranca(d, {"formato": "lumi-backup", "i": i}, prefixo=f"teste{i}")
        assert len(os.listdir(os.path.join(d, "backups"))) == 5


def test_painel_e_android():
    from pathlib import Path

    raiz = Path(__file__).resolve().parents[1]
    painel = (raiz / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "adm-backup-card" in painel and "salvarArquivoDownloads" in painel
    bridge = (raiz / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/AndroidBridge.java").read_text(encoding="utf-8")
    assert "public String salvarArquivoDownloads(" in bridge
    act = (raiz / "deploy/android_app/app/src/main/java/br/com/jarviskids/os/MainActivity.java").read_text(encoding="utf-8")
    assert "onShowFileChooser" in act and 'url.contains("/pais")' in act
    manifest = (raiz / "deploy/android_app/app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
    assert "@xml/lumi_backup_regras" in manifest and "@xml/lumi_extracao_dados" in manifest

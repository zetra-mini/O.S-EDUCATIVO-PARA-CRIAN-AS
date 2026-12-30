"""
Backup dos dados da criança: exportar para um arquivo e importar de volta.

Usado pelo Painel dos Pais (Exportar / Importar dados). Leva moedas, missões, loja, livros,
progresso e configurações. Não leva o PIN, as chaves de IA nem a senha de sincronização
(esses os pais colocam de novo no aparelho novo), os arquivos dos recados, nem caches e registros técnicos.
Antes de importar, o estado atual é salvo em DATA_DIR/backups/ para dar para voltar.
"""
from __future__ import annotations

import datetime
import json
import os
import sqlite3
from typing import Any, Dict, List, Optional

FORMATO = "lumi-backup"
VERSAO_FORMATO = 1

# Caches, registros técnicos e dados que dependem do aparelho ficam de fora
TABELAS_FORA = {"cache_clima", "sistema_logs", "catalogo_apps_android", "divisao_cinema", "sqlite_sequence"}
# Segredos e caminhos locais sensíveis que não vão para o arquivo de backup
CONFIG_FORA = {
    "gemini_api_key",
    "openai_api_key",
    "groq_api_key",
    "picovoice_access_key",
    "sync_password",
    "sync_salt",
    "parental_pin",
    "totp_segredo",
    "totp_ativo",
    "turnstile_secret_key",
    "opencode_cli_path",
    "plano_assinatura",
    "plano_pro_expira_em",
    "plano_trial_fim",
    "plano_licenca_token",
    "plano_play_billing_ativo",
    "plano_play_purchase_token",
    "plano_play_expira_em",
    "whatsapp_bridge_webhook",
}


def filtrar_config_segura(cfg: Any, chaves_permitidas: Optional[set] = None) -> Dict[str, Any]:
    """Retorna apenas chaves de configuração seguras e conhecidas (sem segredos nem injeção)."""
    if not isinstance(cfg, dict):
        return {}
    saida: Dict[str, Any] = {}
    for k, v in cfg.items():
        if k in CONFIG_FORA:
            continue
        if chaves_permitidas is not None and k not in chaves_permitidas:
            continue
        saida[k] = v
    return saida


def _tabelas(conn: sqlite3.Connection) -> List[str]:
    linhas = conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()
    return sorted(n for (n,) in linhas if n not in TABELAS_FORA)


def _colunas(conn: sqlite3.Connection, tabela: str) -> List[str]:
    return [r[1] for r in conn.execute(f'PRAGMA table_info("{tabela}")').fetchall()]


def exportar(db_path: str, config: Dict[str, Any], versao_app: str = "") -> Dict[str, Any]:
    conn = sqlite3.connect(db_path, timeout=15.0)
    conn.row_factory = sqlite3.Row
    try:
        tabelas: Dict[str, Any] = {}
        for t in _tabelas(conn):
            linhas = [dict(r) for r in conn.execute(f'SELECT * FROM "{t}"').fetchall()]
            tabelas[t] = {"colunas": _colunas(conn, t), "linhas": linhas}
    finally:
        conn.close()
    cfg = {k: v for k, v in (config or {}).items() if k not in CONFIG_FORA}
    return {
        "formato": FORMATO,
        "versao_formato": VERSAO_FORMATO,
        "versao_app": versao_app,
        "criado_em": datetime.datetime.now().isoformat(timespec="seconds"),
        "config": cfg,
        "tabelas": tabelas,
    }


def resumo(backup: Dict[str, Any]) -> Dict[str, Any]:
    tab = backup.get("tabelas") or {}
    conta = lambda nome: len((tab.get(nome) or {}).get("linhas") or [])  # noqa: E731
    nome = (backup.get("config") or {}).get("child_name") or (backup.get("config") or {}).get("nome_crianca") or ""
    return {
        "criado_em": backup.get("criado_em"),
        "versao_app": backup.get("versao_app"),
        "nome_crianca": nome,
        "missoes": conta("missoes_rotina"),
        "premios_loja": conta("recompensas_loja"),
        "livros_criados": conta("livros_dinamicos"),
        "tabelas": len(tab),
    }


def validar(backup: Any) -> Optional[str]:
    """Retorna a mensagem de erro, ou None se o arquivo é um backup do Nobi."""
    if not isinstance(backup, dict) or backup.get("formato") != FORMATO:
        return "Esse arquivo não é um backup do Nobi."
    if int(backup.get("versao_formato") or 0) > VERSAO_FORMATO:
        return "Esse backup foi feito por uma versão mais nova do Nobi. Atualize o app e tente de novo."
    if not isinstance(backup.get("tabelas"), dict):
        return "O backup está incompleto."
    return None


def importar(db_path: str, backup: Dict[str, Any]) -> Dict[str, Any]:
    """Troca os dados atuais pelos do backup, numa transação só (ou tudo, ou nada)."""
    erro = validar(backup)
    if erro:
        return {"ok": False, "erro": erro}
    conn = sqlite3.connect(db_path, timeout=15.0)
    restauradas: List[str] = []
    try:
        locais = set(_tabelas(conn))
        conn.execute("BEGIN")
        for tabela, conteudo in backup["tabelas"].items():
            if tabela not in locais or tabela in TABELAS_FORA:
                continue  # tabela que esta versão não tem
            cols_locais = _colunas(conn, tabela)
            conn.execute(f'DELETE FROM "{tabela}"')
            for linha in (conteudo or {}).get("linhas") or []:
                cols = [c for c in linha.keys() if c in cols_locais]
                if not cols:
                    continue
                marcas = ",".join("?" for _ in cols)
                nomes = ",".join(f'"{c}"' for c in cols)
                conn.execute(f'INSERT INTO "{tabela}" ({nomes}) VALUES ({marcas})', [linha[c] for c in cols])
            restauradas.append(tabela)
        conn.commit()
    except Exception as e:
        conn.rollback()
        return {"ok": False, "erro": f"Não foi possível importar: {e}"}
    finally:
        conn.close()
    return {"ok": True, "tabelas": restauradas}


def salvar_copia_de_seguranca(data_dir: str, backup: Dict[str, Any], prefixo: str = "antes-de-importar") -> str:
    pasta = os.path.join(data_dir, "backups")
    os.makedirs(pasta, exist_ok=True)
    nome = f"{prefixo}-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}.json"
    caminho = os.path.join(pasta, nome)
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(backup, f, ensure_ascii=False)
    # guarda só as 5 cópias mais recentes
    copias = sorted(p for p in os.listdir(pasta) if p.endswith(".json"))
    for velho in copias[:-5]:
        try:
            os.remove(os.path.join(pasta, velho))
        except OSError:
            pass
    return caminho


def apagar_tudo(db_path: str, pastas_extras: Optional[List[str]] = None,
                arquivos_extras: Optional[List[str]] = None) -> Dict[str, Any]:
    """Apaga TODOS os dados da família guardados neste aparelho (Painel > Apagar todos os dados).

    Esvazia todas as tabelas do banco (sem apagar o arquivo, que está aberto), apaga as cópias de
    segurança, os recados com áudio/foto e o arquivo de uso diário. A configuração é zerada por quem chama.
    """
    import shutil

    apagadas: List[str] = []
    with sqlite3.connect(db_path) as conn:
        conn.execute("PRAGMA foreign_keys = OFF")
        for (nome,) in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall():
            conn.execute(f'DELETE FROM "{nome}"')
            apagadas.append(nome)
        try:
            conn.execute("DELETE FROM sqlite_sequence")
        except sqlite3.Error:
            pass
        conn.commit()
        conn.execute("PRAGMA foreign_keys = ON")
    try:
        with sqlite3.connect(db_path) as conn:
            conn.execute("VACUUM")  # não deixa os dados apagados sobrando dentro do arquivo
    except sqlite3.Error:
        pass
    pastas = [os.path.join(os.path.dirname(db_path), "backups")] + list(pastas_extras or [])
    for pasta in pastas:
        if pasta and os.path.isdir(pasta):
            shutil.rmtree(pasta, ignore_errors=True)
    for arq in arquivos_extras or []:
        try:
            if arq and os.path.isfile(arq):
                os.remove(arq)
        except OSError:
            pass
    return {"ok": True, "tabelas": apagadas}

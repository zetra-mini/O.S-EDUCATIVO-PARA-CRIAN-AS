"""
Denúncia de conteúdo gerado pela IA (exigência da Google Play para apps com IA generativa).

- Guarda na memória as últimas respostas da IA (conversa com Lumi e histórias geradas).
- Os pais denunciam uma delas pelo Painel dos Pais, sem sair do app.
- A denúncia fica salva no aparelho e é enviada ao e-mail do desenvolvedor pelo FormSubmit
  (sem servidor próprio). Vai só o texto da IA, o motivo e a versão: nunca o nome da criança
  nem o que ela falou.
"""
from __future__ import annotations

import collections
import datetime
import json
import ssl
import threading
import time
import urllib.request
from typing import Any, Deque, Dict, List, Optional

from banco_dados import db

EMAIL_DESENVOLVEDOR = "giulersoncaldeiragomes@gmail.com"
URL_ENVIO = f"https://formsubmit.co/ajax/{EMAIL_DESENVOLVEDOR}"

MOTIVOS = {
    "ofensivo": "Ofensivo ou desrespeitoso",
    "assustador": "Assustador ou violento",
    "inadequado": "Inadequado para crianças",
    "errado": "Informação errada",
    "outro": "Outro motivo",
}
ORIGENS = {"conversa": "Conversa com Lumi", "historia": "História gerada"}
_MAX_RECENTES = 30
_MAX_TEXTO = 4000
_MAX_DETALHE = 500

_recentes: Deque[Dict[str, Any]] = collections.deque(maxlen=_MAX_RECENTES)
_lock = threading.Lock()
_proximo_id = [1]
_tabela_pronta = [False]


def _garantir_tabela(database=db) -> None:
    if _tabela_pronta[0]:
        return
    database.executar_escrita(
        """
        CREATE TABLE IF NOT EXISTS denuncias_ia (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            origem TEXT NOT NULL,
            conteudo TEXT NOT NULL,
            motivo TEXT NOT NULL,
            detalhe TEXT NOT NULL DEFAULT '',
            criado_em TEXT NOT NULL,
            enviado INTEGER NOT NULL DEFAULT 0,
            tentativas INTEGER NOT NULL DEFAULT 0
        );
        """
    )
    _tabela_pronta[0] = True


def registrar_resposta(origem: str, texto: str, motor: str = "") -> Optional[int]:
    """Guarda (só na memória) uma resposta gerada pela IA para os pais poderem denunciar."""
    texto = (texto or "").strip()
    if not texto or origem not in ORIGENS:
        return None
    if (motor or "").lower() in ("offline", "local", "regras"):
        return None
    with _lock:
        rid = _proximo_id[0]
        _proximo_id[0] += 1
        _recentes.appendleft(
            {
                "id": rid,
                "origem": origem,
                "origem_nome": ORIGENS[origem],
                "texto": texto[:_MAX_TEXTO],
                "motor": motor or "",
                "quando": datetime.datetime.now().strftime("%d/%m %H:%M"),
            }
        )
    return rid


def listar_recentes() -> List[Dict[str, Any]]:
    with _lock:
        return [dict(r) for r in _recentes]


def _buscar(rid: int) -> Optional[Dict[str, Any]]:
    with _lock:
        for r in _recentes:
            if r["id"] == rid:
                return dict(r)
    return None


def _versao() -> str:
    try:
        from pathlib import Path

        return (Path(__file__).resolve().parent / "VERSION").read_text(encoding="utf-8").strip()
    except Exception:
        return "?"


def _enviar(den: Dict[str, Any], timeout: float = 12.0) -> bool:
    corpo = {
        "_subject": f"[Lumi Kids] Denúncia de conteúdo da IA: {MOTIVOS.get(den['motivo'], den['motivo'])}",
        "_template": "table",
        "_captcha": "false",
        "Motivo": MOTIVOS.get(den["motivo"], den["motivo"]),
        "Onde": ORIGENS.get(den["origem"], den["origem"]),
        "Conteudo da IA": den["conteudo"],
        "Detalhe dos pais": den.get("detalhe") or "-",
        "Versao do Lumi": _versao(),
        "Data": den["criado_em"],
    }
    dados = json.dumps(corpo).encode("utf-8")
    req = urllib.request.Request(
        URL_ENVIO,
        data=dados,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        try:
            import certifi

            ctx = ssl.create_default_context(cafile=certifi.where())
        except Exception:
            ctx = ssl.create_default_context()
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return 200 <= resp.status < 300
    except Exception:
        return False


def enviar_pendentes(database=db, enviar=_enviar) -> int:
    """Tenta enviar as denúncias que ainda não chegaram (sem internet na hora, por exemplo)."""
    _garantir_tabela(database)
    pend = database.consultar_todos(
        "SELECT * FROM denuncias_ia WHERE enviado = 0 AND tentativas < 20 ORDER BY id LIMIT 10"
    )
    ok = 0
    for den in pend:
        sucesso = enviar(den)
        if sucesso:
            ok += 1
            database.executar_escrita("UPDATE denuncias_ia SET enviado = 1 WHERE id = ?", (den["id"],))
        else:
            database.executar_escrita(
                "UPDATE denuncias_ia SET tentativas = tentativas + 1 WHERE id = ?", (den["id"],)
            )
    return ok


def denunciar(rid: int, motivo: str, detalhe: str = "", database=db, em_segundo_plano: bool = True,
              enviar=_enviar) -> Dict[str, Any]:
    """Salva a denúncia e envia ao desenvolvedor sem travar o painel."""
    if motivo not in MOTIVOS:
        return {"ok": False, "erro": "Escolha um motivo."}
    item = _buscar(int(rid))
    if not item:
        return {"ok": False, "erro": "Esse conteúdo não está mais na lista recente."}
    _garantir_tabela(database)
    criado = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    database.executar_escrita(
        "INSERT INTO denuncias_ia (origem, conteudo, motivo, detalhe, criado_em) VALUES (?, ?, ?, ?, ?)",
        (item["origem"], item["texto"], motivo, (detalhe or "").strip()[:_MAX_DETALHE], criado),
    )

    def _tarefa():
        time.sleep(0.05)
        enviar_pendentes(database, enviar)

    if em_segundo_plano:
        threading.Thread(target=_tarefa, daemon=True).start()
    else:
        _tarefa()
    return {
        "ok": True,
        "mensagem": "Denúncia registrada e enviada ao desenvolvedor. Obrigado por ajudar a deixar o Lumi mais seguro!",
    }


def resumo(database=db) -> Dict[str, Any]:
    _garantir_tabela(database)
    linha = database.consultar_um(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN enviado = 1 THEN 1 ELSE 0 END) AS enviadas FROM denuncias_ia"
    ) or {}
    return {"total": int(linha.get("total") or 0), "enviadas": int(linha.get("enviadas") or 0)}

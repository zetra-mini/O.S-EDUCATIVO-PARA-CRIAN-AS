"""
Registro das falhas que o Lumi ignora para não travar (os antigos `except Exception: pass`).

Antes essas falhas sumiam sem rastro; agora vão para o histórico do Painel dos Pais
(aba Problemas e registros) com o lugar exato e o erro, no máximo uma vez a cada 30 min
por lugar, para não encher o banco. Também leva os logger.warning/error do Python.
"""
from __future__ import annotations

import logging
import os
import sys
import threading
import time
import traceback
from typing import Dict

INTERVALO_REPETICAO_SEG = 1800.0
_ultimo: Dict[str, float] = {}
_trava = threading.Lock()
_local = threading.local()


def _pode_registrar(chave: str) -> bool:
    agora = time.monotonic()
    with _trava:
        if agora - _ultimo.get(chave, -1e12) < INTERVALO_REPETICAO_SEG:
            return False
        _ultimo[chave] = agora
        if len(_ultimo) > 500:
            for k in list(_ultimo)[:250]:
                _ultimo.pop(k, None)
    return True


def _gravar(nivel: str, modulo: str, mensagem: str, detalhes: str) -> None:
    if getattr(_local, "ativo", False):
        return  # a própria gravação falhou: não entra em laço
    _local.ativo = True
    try:
        from banco_dados import registrar_log

        registrar_log(nivel, modulo, mensagem[:500], detalhes[-3000:])
    except Exception:
        pass
    finally:
        _local.ativo = False


def falha_ignorada() -> None:
    """Chame dentro de um `except` que segue em frente: registra onde e qual foi a falha."""
    try:
        tipo, exc, tb = sys.exc_info()
        if exc is None:
            return
        if "duplicate column name" in str(exc):
            return  # migração que já tinha rodado: esperado a cada início
        quem = sys._getframe(1)
        arquivo = os.path.basename(quem.f_code.co_filename)
        onde = f"{arquivo}:{quem.f_lineno} ({quem.f_code.co_name})"
        if not _pode_registrar(onde + tipo.__name__):
            return
        detalhes = "".join(traceback.format_exception(tipo, exc, tb))
        _gravar("ALERTA", arquivo.rsplit(".", 1)[0], f"Falha ignorada em {onde}: {tipo.__name__}: {exc}", detalhes)
    except Exception:
        pass


class HandlerHistorico(logging.Handler):
    """Leva logger.warning / logger.error do Python para o histórico do painel."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            chave = f"{record.name}:{record.pathname}:{record.lineno}"
            if not _pode_registrar(chave):
                return
            nivel = "ERRO" if record.levelno >= logging.ERROR else "ALERTA"
            detalhes = ""
            if record.exc_info:
                detalhes = "".join(traceback.format_exception(*record.exc_info))
            _gravar(nivel, record.name.split(".")[-1], record.getMessage(), detalhes)
        except Exception:
            pass


def instalar_no_logging() -> None:
    raiz = logging.getLogger()
    if not any(isinstance(h, HandlerHistorico) for h in raiz.handlers):
        h = HandlerHistorico(level=logging.WARNING)
        raiz.addHandler(h)
        if raiz.level > logging.WARNING or raiz.level == logging.NOTSET:
            raiz.setLevel(logging.WARNING)

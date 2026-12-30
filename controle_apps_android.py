"""
Controle parental de aplicativos instalados no celular Android (Whitelist + Temporizador por App).

Regras principais:
- Somente apps explicitamente liberados pelos pais (whitelist em `apps_permitidos`) aparecem para a criança.
- Cada app possui limite diário próprio em minutos (1..240), janela opcional de horário (HH:MM..HH:MM)
  e opção de exigir pelo menos 1 historinha lida no dia antes de jogar/acessar.
- O consumo diário fica salvo em `uso_apps_diario` (SQLite WAL), renovando automaticamente a cada dia.
- Os pais podem dar bônus imediato (+15 min, teto +60 min/dia), travar hoje ou destravar/zerar o uso.
"""

from __future__ import annotations
from registro_falhas import falha_ignorada  # noqa: E402

import datetime
import re
from typing import Any, Dict, List, Optional

from banco_dados import db
from gestao_tempo_midia import segundos_ate_o_fim_da_janela

_PACOTE_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$")
_HORA_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
_ICONE_RE = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")
# O próprio Nobi (id antigo do GitHub e id da Google Play) nunca entra na lista de apps
_PACOTES_PROPRIOS = {"br.com.nobikids.app", "br.com.jarviskids.os", "br.com.lumikids.kids"}
_MAX_ICONE_CHARS = 140_000
_MAX_BONUS_DIA = 60


def validar_pacote(pacote: str) -> str:
    p = (pacote or "").strip()
    if not p or len(p) > 160 or not _PACOTE_RE.match(p):
        raise ValueError("Nome de pacote Android inválido.")
    if p in _PACOTES_PROPRIOS:
        raise ValueError("O próprio Nobi Kids não precisa ser adicionado na lista.")
    return p


def validar_horario(hhmm: str) -> str:
    h = (hhmm or "").strip()
    if not h:
        return ""
    if not _HORA_RE.match(h):
        raise ValueError("Horário deve estar no formato HH:MM (ex.: 14:00).")
    return h


def validar_icone(icone: str) -> str:
    ic = (icone or "").strip()
    if not ic:
        return ""
    if len(ic) <= _MAX_ICONE_CHARS and _ICONE_RE.match(ic):
        return ic
    return ""


def normalizar_limite(valor: Any, padrao: int = 20) -> int:
    try:
        n = int(valor)
    except (TypeError, ValueError):
        n = padrao
    return max(1, min(240, n))


class AndroidAppsManager:
    """Gerencia a lista branca de apps Android instalados e o temporizador diário individual."""

    def __init__(self, brain, media_mgr, database=db):
        self.brain = brain
        self.media_mgr = media_mgr
        self.db = database
        try:
            self.db.executar_escrita(
                "ALTER TABLE apps_permitidos ADD COLUMN sempre_liberado INTEGER NOT NULL DEFAULT 0;"
            )
        except Exception:
            falha_ignorada()

    def _hoje(self) -> str:
        return datetime.date.today().isoformat()

    def _carregar_uso(self, pacote: str, data_iso: Optional[str] = None) -> Dict[str, Any]:
        dia = data_iso or self._hoje()
        row = self.db.consultar_um(
            """
            SELECT data_iso, pacote, segundos_usados, minutos_bonus, bloqueado_hoje
            FROM uso_apps_diario
            WHERE data_iso = ? AND pacote = ?;
            """,
            (dia, pacote),
        )
        if row:
            return {
                "data_iso": row["data_iso"],
                "pacote": row["pacote"],
                "segundos_usados": int(row["segundos_usados"] or 0),
                "minutos_bonus": int(row["minutos_bonus"] or 0),
                "bloqueado_hoje": bool(row["bloqueado_hoje"]),
            }
        return {
            "data_iso": dia,
            "pacote": pacote,
            "segundos_usados": 0,
            "minutos_bonus": 0,
            "bloqueado_hoje": False,
        }

    def _salvar_uso(self, uso: Dict[str, Any]) -> None:
        self.db.executar_escrita(
            """
            INSERT INTO uso_apps_diario (data_iso, pacote, segundos_usados, minutos_bonus, bloqueado_hoje, atualizado_em)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(data_iso, pacote) DO UPDATE SET
                segundos_usados = excluded.segundos_usados,
                minutos_bonus = excluded.minutos_bonus,
                bloqueado_hoje = excluded.bloqueado_hoje,
                atualizado_em = CURRENT_TIMESTAMP;
            """,
            (
                uso["data_iso"],
                uso["pacote"],
                max(0, int(uso.get("segundos_usados", 0))),
                max(0, min(_MAX_BONUS_DIA, int(uso.get("minutos_bonus", 0)))),
                1 if uso.get("bloqueado_hoje") else 0,
            ),
        )

    def _buscar_app(self, pacote: str) -> Optional[Dict[str, Any]]:
        return self.db.consultar_um(
            """
            SELECT pacote, nome, icone, ativo, limite_minutos, horario_inicio, horario_fim, exigir_livro,
                   COALESCE(sempre_liberado, 0) AS sempre_liberado
            FROM apps_permitidos
            WHERE pacote = ?;
            """,
            (pacote,),
        )

    def salvar_app(
        self,
        pacote: str,
        nome: str,
        icone: str = "",
        limite_minutos: Any = 20,
        horario_inicio: str = "",
        horario_fim: str = "",
        exigir_livro: bool = False,
        ativo: bool = True,
        sempre_liberado: Optional[bool] = None,
    ) -> Dict[str, Any]:
        pkg = validar_pacote(pacote)
        titulo = (nome or "").strip()[:60]
        if not titulo:
            titulo = pkg.split(".")[-1].replace("_", " ").title()
        h_ini = validar_horario(horario_inicio)
        h_fim = validar_horario(horario_fim)
        if bool(h_ini) != bool(h_fim):
            raise ValueError("Preencha início e fim da janela de horário (ou deixe ambos vazios).")
        lim = normalizar_limite(limite_minutos, 20)
        ic_limpo = validar_icone(icone)

        existente = self._buscar_app(pkg)
        if not ic_limpo and existente:
            ic_limpo = existente.get("icone") or ""
        if sempre_liberado is None:
            sempre_val = int(existente.get("sempre_liberado", 0)) if existente else 0
        else:
            sempre_val = 1 if sempre_liberado else 0

        self.db.executar_escrita(
            """
            INSERT INTO apps_permitidos
                (pacote, nome, icone, ativo, limite_minutos, horario_inicio, horario_fim, exigir_livro, sempre_liberado, atualizado_em)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(pacote) DO UPDATE SET
                nome = excluded.nome,
                icone = excluded.icone,
                ativo = excluded.ativo,
                limite_minutos = excluded.limite_minutos,
                horario_inicio = excluded.horario_inicio,
                horario_fim = excluded.horario_fim,
                exigir_livro = excluded.exigir_livro,
                sempre_liberado = excluded.sempre_liberado,
                atualizado_em = CURRENT_TIMESTAMP;
            """,
            (pkg, titulo, ic_limpo, 1 if ativo else 0, lim, h_ini, h_fim, 1 if exigir_livro else 0, sempre_val),
        )
        return self._formatar_item(self._buscar_app(pkg))

    def definir_sempre_liberado(
        self,
        pacote: str,
        sempre_liberado: bool = True,
        nome: str = "",
        icone: str = "",
    ) -> Dict[str, Any]:
        """Mantém o aplicativo sempre liberado para a criança (ignora limite de tempo, horário e livro)."""
        pkg = validar_pacote(pacote)
        existente = self._buscar_app(pkg)
        if not existente:
            return self.salvar_app(
                pacote=pkg,
                nome=nome,
                icone=icone,
                limite_minutos=60,
                exigir_livro=False,
                ativo=True,
                sempre_liberado=bool(sempre_liberado),
            )
        self.db.executar_escrita(
            """
            UPDATE apps_permitidos
            SET sempre_liberado = ?, ativo = 1, atualizado_em = CURRENT_TIMESTAMP
            WHERE pacote = ?;
            """,
            (1 if sempre_liberado else 0, pkg),
        )
        if sempre_liberado:
            uso = self._carregar_uso(pkg)
            if uso.get("bloqueado_hoje"):
                uso["bloqueado_hoje"] = False
                self._salvar_uso(uso)
        return self._formatar_item(self._buscar_app(pkg))

    def remover_app(self, pacote: str) -> Dict[str, Any]:
        pkg = validar_pacote(pacote)
        self.db.executar_escrita("DELETE FROM apps_permitidos WHERE pacote = ?;", (pkg,))
        return {"ok": True, "pacote": pkg}

    def verificar_permissao(
        self,
        pacote: str,
        agora: Optional[datetime.time] = None,
        data_iso: Optional[str] = None,
    ) -> Dict[str, Any]:
        try:
            pkg = validar_pacote(pacote)
        except ValueError:
            return {"allowed": False, "reason": "invalid_package", "remaining_sec": 0, "total_sec": 0}

        app = self._buscar_app(pkg)
        if not app or not int(app.get("ativo", 0)):
            return {"allowed": False, "reason": "not_allowed", "remaining_sec": 0, "total_sec": 0}

        uso = self._carregar_uso(pkg, data_iso=data_iso)
        limite_min = normalizar_limite(app.get("limite_minutos"), 20)
        bonus_min = int(uso.get("minutos_bonus", 0))
        usados_seg = int(uso.get("segundos_usados", 0))
        total_seg = (limite_min + bonus_min) * 60
        restante_seg = max(0, total_seg - usados_seg)
        h_ini = (app.get("horario_inicio") or "").strip()
        h_fim = (app.get("horario_fim") or "").strip()
        schedule = f"{h_ini} às {h_fim}" if (h_ini and h_fim) else ""

        if uso.get("bloqueado_hoje"):
            return {
                "allowed": False,
                "reason": "blocked",
                "sempre_liberado": bool(app.get("sempre_liberado")),
                "remaining_sec": 0,
                "total_sec": total_seg,
                "used_sec": usados_seg,
                "bonus_min": bonus_min,
                "schedule": schedule,
            }

        if int(app.get("sempre_liberado") or 0):
            return {
                "allowed": True,
                "reason": "ok",
                "sempre_liberado": True,
                "remaining_sec": 86400,
                "total_sec": 86400,
                "used_sec": usados_seg,
                "bonus_min": bonus_min,
                "schedule": "",
            }

        if int(app.get("exigir_livro") or 0):
            livros = 0
            meta_livros = 1
            try:
                livros = int(self.media_mgr.get_books_read_today())
                if hasattr(self.media_mgr, "get_required_books_now"):
                    meta_livros = max(1, int(self.media_mgr.get_required_books_now()))
            except Exception:
                livros = 0
                meta_livros = 1
            if livros < meta_livros:
                return {
                    "allowed": False,
                    "reason": "need_book",
                    "books_read": livros,
                    "books_required": meta_livros,
                    "remaining_sec": restante_seg,
                    "total_sec": total_seg,
                    "used_sec": usados_seg,
                    "bonus_min": bonus_min,
                    "schedule": schedule,
                }

        if restante_seg <= 0:
            return {
                "allowed": False,
                "reason": "time_up",
                "remaining_sec": 0,
                "total_sec": total_seg,
                "used_sec": usados_seg,
                "bonus_min": bonus_min,
                "schedule": schedule,
            }

        if h_ini and h_fim and bonus_min == 0:
            now_t = agora or datetime.datetime.now().time()
            try:
                sh, sm = [int(x) for x in h_ini.split(":")]
                eh, em = [int(x) for x in h_fim.split(":")]
                t_start = datetime.time(sh, sm)
                t_end = datetime.time(eh, em)
                in_window = (t_start <= now_t <= t_end) if t_start <= t_end else (now_t >= t_start or now_t <= t_end)
            except Exception:
                in_window = True
            if not in_window:
                return {
                    "allowed": False,
                    "reason": "outside_schedule",
                    "remaining_sec": restante_seg,
                    "total_sec": total_seg,
                    "used_sec": usados_seg,
                    "bonus_min": bonus_min,
                    "schedule": schedule,
                }
            # o app fecha junto com o horário: a conta regressiva mostra isso e o aviso de 2 minutos toca
            ate_fim = segundos_ate_o_fim_da_janela(h_ini, h_fim, now_t)
            if ate_fim is not None:
                restante_seg = min(restante_seg, max(1, ate_fim))

        return {
            "allowed": True,
            "reason": "ok",
            "remaining_sec": restante_seg,
            "total_sec": total_seg,
            "used_sec": usados_seg,
            "bonus_min": bonus_min,
            "schedule": schedule,
        }

    def registrar_uso(self, pacote: str, seconds: Any) -> Dict[str, Any]:
        pkg = validar_pacote(pacote)
        app = self._buscar_app(pkg)
        if app and int(app.get("sempre_liberado") or 0):
            return self.verificar_permissao(pkg)
        try:
            secs = max(0, min(120, int(seconds)))
        except (TypeError, ValueError):
            secs = 0
        if secs > 0:
            uso = self._carregar_uso(pkg)
            uso["segundos_usados"] = int(uso.get("segundos_usados", 0)) + secs
            self._salvar_uso(uso)
        return self.verificar_permissao(pkg)

    def conceder_bonus(self, pacote: str, minutes: Any = 15) -> Dict[str, Any]:
        pkg = validar_pacote(pacote)
        app = self._buscar_app(pkg)
        if not app:
            raise ValueError("App não encontrado na lista liberada.")
        try:
            add_min = max(1, min(60, int(minutes)))
        except (TypeError, ValueError):
            add_min = 15

        uso = self._carregar_uso(pkg)
        limite_min = normalizar_limite(app.get("limite_minutos"), 20)
        novo_bonus = min(_MAX_BONUS_DIA, int(uso.get("minutos_bonus", 0)) + add_min)
        uso["minutos_bonus"] = novo_bonus
        uso["bloqueado_hoje"] = False
        # Se o uso anterior já ultrapassou o novo total, garante ao menos add_min livres agora
        total_seg = (limite_min + novo_bonus) * 60
        if int(uso.get("segundos_usados", 0)) >= total_seg:
            uso["segundos_usados"] = max(0, total_seg - add_min * 60)
        self._salvar_uso(uso)
        return self._formatar_item(app)

    def travar_app_hoje(self, pacote: str) -> Dict[str, Any]:
        pkg = validar_pacote(pacote)
        app = self._buscar_app(pkg)
        if not app:
            raise ValueError("App não encontrado na lista liberada.")
        uso = self._carregar_uso(pkg)
        uso["bloqueado_hoje"] = True
        uso["minutos_bonus"] = 0
        self._salvar_uso(uso)
        return self._formatar_item(app)

    def destravar_app_hoje(self, pacote: str, zerar_uso: bool = False) -> Dict[str, Any]:
        pkg = validar_pacote(pacote)
        app = self._buscar_app(pkg)
        if not app:
            raise ValueError("App não encontrado na lista liberada.")
        uso = self._carregar_uso(pkg)
        uso["bloqueado_hoje"] = False
        if zerar_uso:
            uso["segundos_usados"] = 0
            uso["minutos_bonus"] = 0
        self._salvar_uso(uso)
        return self._formatar_item(app)

    def _formatar_item(self, row: Optional[Dict[str, Any]], agora: Optional[datetime.time] = None) -> Dict[str, Any]:
        if not row:
            return {}
        pkg = row["pacote"]
        perm = self.verificar_permissao(pkg, agora=agora)
        uso = self._carregar_uso(pkg)
        return {
            "pacote": pkg,
            "nome": row["nome"],
            "icone": row.get("icone") or "",
            "ativo": bool(row.get("ativo")),
            "limite_minutos": normalizar_limite(row.get("limite_minutos"), 20),
            "horario_inicio": row.get("horario_inicio") or "",
            "horario_fim": row.get("horario_fim") or "",
            "exigir_livro": bool(row.get("exigir_livro")),
            "sempre_liberado": bool(row.get("sempre_liberado")),
            "segundos_usados": int(uso.get("segundos_usados", 0)),
            "minutos_bonus": int(uso.get("minutos_bonus", 0)),
            "bloqueado_hoje": bool(uso.get("bloqueado_hoje")),
            "allowed": bool(perm.get("allowed")),
            "reason": perm.get("reason", "ok"),
            "remaining_sec": int(perm.get("remaining_sec", 0)),
            "total_sec": int(perm.get("total_sec", 0)),
            "schedule": perm.get("schedule", ""),
        }

    def listar_apps_admin(self, agora: Optional[datetime.time] = None) -> List[Dict[str, Any]]:
        rows = self.db.consultar_todos(
            """
            SELECT pacote, nome, icone, ativo, limite_minutos, horario_inicio, horario_fim, exigir_livro,
                   COALESCE(sempre_liberado, 0) AS sempre_liberado
            FROM apps_permitidos
            ORDER BY ativo DESC, sempre_liberado DESC, LOWER(nome) ASC;
            """
        )
        return [self._formatar_item(r, agora=agora) for r in rows]

    def listar_apps_crianca(self, agora: Optional[datetime.time] = None) -> List[Dict[str, Any]]:
        rows = self.db.consultar_todos(
            """
            SELECT pacote, nome, icone, ativo, limite_minutos, horario_inicio, horario_fim, exigir_livro,
                   COALESCE(sempre_liberado, 0) AS sempre_liberado
            FROM apps_permitidos
            WHERE ativo = 1
            ORDER BY sempre_liberado DESC, LOWER(nome) ASC;
            """
        )
        return [self._formatar_item(r, agora=agora) for r in rows]

    def pacotes_liberados(self) -> List[str]:
        rows = self.db.consultar_todos(
            "SELECT pacote FROM apps_permitidos WHERE ativo = 1 ORDER BY LOWER(nome) ASC;"
        )
        return [r["pacote"] for r in rows]

    def sincronizar_catalogo_dispositivo(self, apps_instalados: List[Dict[str, Any]]) -> int:
        """Persiste o catálogo de apps instalados no celular da criança para aparecer no App dos Pais."""
        if not isinstance(apps_instalados, list):
            return 0
        validos = []
        for item in apps_instalados[:250]:
            if not isinstance(item, dict):
                continue
            try:
                pkg = validar_pacote(str(item.get("pacote") or ""))
            except ValueError:
                continue
            nome = (str(item.get("nome") or pkg)).strip()[:80]
            icone = validar_icone(str(item.get("icone") or ""))
            sistema = 1 if item.get("sistema") else 0
            oculto = 1 if item.get("oculto") else 0
            validos.append((pkg, nome, icone, sistema, oculto))
        if not validos:
            return 0
        self.db.executar_escrita("DELETE FROM catalogo_apps_android;")
        for pkg, nome, icone, sistema, oculto in validos:
            self.db.executar_escrita(
                """
                INSERT INTO catalogo_apps_android (pacote, nome, icone, sistema, oculto, atualizado_em)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(pacote) DO UPDATE SET
                    nome = excluded.nome,
                    icone = CASE WHEN excluded.icone != '' THEN excluded.icone ELSE catalogo_apps_android.icone END,
                    sistema = excluded.sistema,
                    oculto = excluded.oculto,
                    atualizado_em = CURRENT_TIMESTAMP;
                """,
                (pkg, nome, icone, sistema, oculto),
            )
        return len(validos)

    def listar_catalogo_dispositivo(self) -> List[Dict[str, Any]]:
        """Retorna os apps instalados no celular da criança para o Painel dos Pais remoto (Android/iOS/PC)."""
        rows = self.db.consultar_todos(
            """
            SELECT pacote, nome, icone, sistema, oculto, atualizado_em
            FROM catalogo_apps_android
            ORDER BY sistema ASC, LOWER(nome) ASC;
            """
        )
        return [
            {
                "pacote": r["pacote"],
                "nome": r["nome"],
                "icone": r.get("icone") or "",
                "sistema": bool(r.get("sistema")),
                "oculto": bool(r.get("oculto")),
                "atualizado_em": r.get("atualizado_em") or "",
            }
            for r in rows
        ]

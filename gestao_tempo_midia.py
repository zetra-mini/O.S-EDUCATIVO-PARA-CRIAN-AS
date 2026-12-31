from registro_falhas import falha_ignorada  # noqa: E402
import datetime
import json
import os
import platform
import shutil
import subprocess
import tempfile
import threading
import time
try:
    import tkinter as tk
except Exception:
    tk = None
import webbrowser
from typing import Optional

from banco_dados import db

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("JARVIS_DATA_DIR") or BASE_DIR
os.makedirs(DATA_DIR, exist_ok=True)
USAGE_PATH = os.path.join(DATA_DIR, "uso_diario.json")

# Perfil separado só para o vídeo (YouTube Kids / Netflix). Assim o navegador do vídeo
# roda num processo próprio, que pode ser fechado sem derrubar o Chromium do kiosk,
# onde o próprio Nobi está aberto.
CINEMA_PERFIL = os.path.join(tempfile.gettempdir(), "jarvis-cinema-perfil")


def segundos_ate_o_fim_da_janela(inicio_hhmm: str, fim_hhmm: str,
                                 agora: Optional[datetime.time] = None) -> Optional[int]:
    """Quanto falta, em segundos, para a janela HH:MM–HH:MM fechar.
    None quando não há fim para avisar: dia inteiro (00:00–23:59) ou horário ilegível."""
    try:
        sh, sm = (int(x) for x in inicio_hhmm.split(":"))
        eh, em = (int(x) for x in fim_hhmm.split(":"))
    except (AttributeError, ValueError):
        return None
    if (sh, sm) == (0, 0) and (eh, em) == (23, 59):
        return None
    t = agora or datetime.datetime.now().time()
    return (eh * 3600 + em * 60 - (t.hour * 3600 + t.minute * 60 + t.second)) % 86400


class MediaTimeManager:
    """
    Controlador pedagógico de tempo para Netflix & YouTube Kids ('Tudo tem o seu tempo'):
    - Persiste dados no SQLite WAL com Single-Writer para zero conflito em disco.
    - Só libera dentro da janela de horário definida pelos pais (ex: 16:00 às 17:00) ou se houver bônus ativo.
    - Pode exigir 1 livro lido no dia antes de liberar o vídeo (hábito de leitura em 1º lugar!).
    - Monitora os minutos restantes, faz aviso gentil faltando 2 minutos e, ao terminar,
      fecha o vídeo e direciona a criança para uma nova atividade educativa!
    """

    ultima_sessao_ganha_lendo = 0  # minutos ganhos pelo último livro lido (0 = nenhum)

    def __init__(self, brain, database=db):
        self.brain = brain
        self.db = database
        self._lock = threading.RLock()
        self.browser_proc = None
        self.session_active = False
        self.warned_two_min = False
        self._no_ar_ate = 0.0  # ver desenho_no_ar()
        try:
            self.db.executar_escrita(
                "ALTER TABLE uso_tempo_midia ADD COLUMN ciclos_liberados INTEGER NOT NULL DEFAULT 0;"
            )
        except Exception:
            falha_ignorada()
        try:
            self.db.executar_escrita(
                "CREATE TABLE IF NOT EXISTS divisao_cinema (data_iso TEXT PRIMARY KEY, estado_json TEXT NOT NULL DEFAULT '{}');")
        except Exception:
            falha_ignorada()
        for coluna in ("pais_liberado_ate_seg", "sessoes_leitura", "leitura_ate_seg", "livros_desde_liberacao",
                       "encerrado_pelos_pais", "segundos_vistos"):
            regra = "" if coluna == "segundos_vistos" else " NOT NULL DEFAULT 0"  # vazio tem sentido: ver banco_dados.py
            try:
                self.db.executar_escrita(f"ALTER TABLE uso_tempo_midia ADD COLUMN {coluna} INTEGER{regra};")
            except Exception:
                falha_ignorada()

    def _today_key(self) -> str:
        return datetime.date.today().isoformat()

    def _load_usage(self) -> dict:
        today = self._today_key()
        try:
            row = self.db.consultar_um(
                "SELECT data_iso, segundos_assistidos, livros_lidos, livros_ids_json, minutos_bonus, COALESCE(ciclos_liberados, 0) AS ciclos_liberados, "
                "COALESCE(pais_liberado_ate_seg, 0) AS pais_liberado_ate_seg, COALESCE(sessoes_leitura, 0) AS sessoes_leitura, "
                "COALESCE(leitura_ate_seg, 0) AS leitura_ate_seg, COALESCE(livros_desde_liberacao, 0) AS livros_desde_liberacao, "
                "COALESCE(encerrado_pelos_pais, 0) AS encerrado_pelos_pais, "
                "COALESCE(segundos_vistos, segundos_assistidos) AS segundos_vistos "
                "FROM uso_tempo_midia WHERE data_iso = ?;",
                (today,),
            )
        except Exception:
            # banco sem a coluna nova (migração ainda não rodou): lê do jeito antigo
            row = self.db.consultar_um(
                "SELECT data_iso, segundos_assistidos, livros_lidos, livros_ids_json, minutos_bonus, COALESCE(ciclos_liberados, 0) AS ciclos_liberados "
                "FROM uso_tempo_midia WHERE data_iso = ?;",
                (today,),
            )
        if row:
            try:
                b_ids = json.loads(row["livros_ids_json"])
            except Exception:
                b_ids = []
            return {
                "date": today,
                "seconds_watched": int(row["segundos_assistidos"]),
                "real_seconds_watched": int(row["segundos_vistos"] if "segundos_vistos" in row else row["segundos_assistidos"]),
                "books_read": int(row["livros_lidos"]),
                "book_ids": b_ids,
                "bonus_minutes": int(row["minutos_bonus"]),
                "cycles_unlocked": int(row.get("ciclos_liberados", 0) or 0),
                "pais_liberado_ate_seg": int((row.get("pais_liberado_ate_seg") if hasattr(row, "get") else 0) or 0),
                "sessoes_leitura": int((row.get("sessoes_leitura") if hasattr(row, "get") else 0) or 0),
                "leitura_ate_seg": int((row.get("leitura_ate_seg") if hasattr(row, "get") else 0) or 0),
                "livros_desde_liberacao": int((row.get("livros_desde_liberacao") if hasattr(row, "get") else 0) or 0),
                "encerrado_pelos_pais": int((row.get("encerrado_pelos_pais") if hasattr(row, "get") else 0) or 0),
            }

        # Inicializa o dia no SQLite
        self.db.executar_escrita(
            """
            INSERT OR IGNORE INTO uso_tempo_midia (data_iso, segundos_assistidos, livros_lidos, livros_ids_json, minutos_bonus, ciclos_liberados)
            VALUES (?, 0, 0, '[]', 0, 0);
            """,
            (today,),
        )
        return {"date": today, "seconds_watched": 0, "real_seconds_watched": 0, "books_read": 0, "book_ids": [], "bonus_minutes": 0, "cycles_unlocked": 0,
                "pais_liberado_ate_seg": 0, "sessoes_leitura": 0, "leitura_ate_seg": 0, "livros_desde_liberacao": 0,
                "encerrado_pelos_pais": 0}

    def _save_usage(self, data: dict):
        today = self._today_key()
        b_json = json.dumps(data.get("book_ids", []), ensure_ascii=False)
        base = (
            today,
            int(data.get("seconds_watched", 0)),
            int(data.get("books_read", 0)),
            b_json,
            int(data.get("bonus_minutes", 0)),
            max(0, int(data.get("cycles_unlocked", 0))),
        )
        try:
            self.db.executar_escrita(
                """
                INSERT INTO uso_tempo_midia (data_iso, segundos_assistidos, livros_lidos, livros_ids_json, minutos_bonus, ciclos_liberados,
                                             pais_liberado_ate_seg, sessoes_leitura, leitura_ate_seg, livros_desde_liberacao,
                                             encerrado_pelos_pais, segundos_vistos, atualizado_em)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(data_iso) DO UPDATE SET
                    segundos_assistidos = excluded.segundos_assistidos,
                    livros_lidos = excluded.livros_lidos,
                    livros_ids_json = excluded.livros_ids_json,
                    minutos_bonus = excluded.minutos_bonus,
                    ciclos_liberados = excluded.ciclos_liberados,
                    pais_liberado_ate_seg = excluded.pais_liberado_ate_seg,
                    sessoes_leitura = excluded.sessoes_leitura,
                    leitura_ate_seg = excluded.leitura_ate_seg,
                    livros_desde_liberacao = excluded.livros_desde_liberacao,
                    encerrado_pelos_pais = excluded.encerrado_pelos_pais,
                    segundos_vistos = excluded.segundos_vistos,
                    atualizado_em = CURRENT_TIMESTAMP;
                """,
                base + (max(0, int(data.get("pais_liberado_ate_seg", 0))), max(0, int(data.get("sessoes_leitura", 0))),
                        max(0, int(data.get("leitura_ate_seg", 0))), max(0, int(data.get("livros_desde_liberacao", 0))),
                        1 if data.get("encerrado_pelos_pais") else 0,
                        max(0, int(data.get("real_seconds_watched", 0)))),
            )
            return
        except Exception:
            falha_ignorada()
        try:
            # banco sem a coluna nova: grava o resto do jeito antigo (não perde o uso do dia)
            self.db.executar_escrita(
                """
                INSERT INTO uso_tempo_midia (data_iso, segundos_assistidos, livros_lidos, livros_ids_json, minutos_bonus, ciclos_liberados, atualizado_em)
                VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(data_iso) DO UPDATE SET
                    segundos_assistidos = excluded.segundos_assistidos,
                    livros_lidos = excluded.livros_lidos,
                    livros_ids_json = excluded.livros_ids_json,
                    minutos_bonus = excluded.minutos_bonus,
                    ciclos_liberados = excluded.ciclos_liberados,
                    atualizado_em = CURRENT_TIMESTAMP;
                """,
                base,
            )
        except Exception:
            falha_ignorada()

    def record_book_read(self, book_id: str) -> int:
        with self._lock:
            # Este livro é o que libera a sessão normal do dia (dentro do horário)? Então ele "gasta" aqui.
            antes = self.check_permission()
            data = self._load_usage()
            data["books_read"] = int(data.get("books_read", 0)) + 1
            if book_id not in data.get("book_ids", []):
                data.setdefault("book_ids", []).append(book_id)
            abriu_sessao_normal = antes.get("reason") == "need_book" and not antes.get("via_leitura")
            if not abriu_sessao_normal:
                data["livros_desde_liberacao"] = int(data.get("livros_desde_liberacao", 0)) + 1
            self._save_usage(data)
            self.ultima_sessao_ganha_lendo = 0 if abriu_sessao_normal else self._liberar_sessao_por_leitura()
            return data["books_read"]

    # ---- LIVRO LIDO LIBERA DESENHO (em qualquer horário, se os pais deixarem) ----
    # 1ª vez: 1 livro → poucos minutos. Acabou e quer mais: 1 + passo livros → mais minutos. E assim por diante,
    # até o limite de livros por vez e o máximo de vezes por dia (tudo no Painel dos Pais > Tempo).
    def _config_leitura(self) -> dict:
        cfg = self.brain.config

        def num(chave, padrao, minimo, maximo):
            v = cfg.get(chave)
            try:
                return max(minimo, min(maximo, int(padrao if v is None else v)))
            except (TypeError, ValueError):
                return padrao

        return {
            "ligado": bool(cfg.get("leitura_libera_sessao", True)),
            "fora_do_horario": bool(cfg.get("leitura_fora_do_horario", True)),
            "minutos": num("leitura_sessao_minutos", 10, 5, 60),
            "max_vezes": num("leitura_sessoes_max_dia", 3, 0, 10),
            "passo": num("book_difficulty_step", 1, 0, 5),
            "max_livros": num("leitura_livros_max", 3, 1, 10),
        }

    def _dentro_do_horario(self) -> bool:
        cfg = self.brain.config
        start_str = cfg.get("media_start_time", "16:00")
        end_str = cfg.get("media_end_time", "17:00")
        now = datetime.datetime.now().time()
        try:
            sh, sm = [int(x) for x in start_str.split(":")]
            eh, em = [int(x) for x in end_str.split(":")]
            t_start = datetime.time(sh, sm)
            t_end = datetime.time(eh, em)
            return (t_start <= now <= t_end) if t_start <= t_end else (now >= t_start or now <= t_end)
        except Exception:
            return True

    def _livros_para_proxima(self, usage: dict) -> int:
        """Quantos livros a próxima liberação por leitura pede (1, depois 1+passo, ... até o limite)."""
        c = self._config_leitura()
        vezes = max(0, int(usage.get("sessoes_leitura", 0)))
        return max(1, min(c["max_livros"], 1 + vezes * c["passo"]))

    def _pode_ganhar_por_leitura(self, usage: dict, dentro: bool) -> bool:
        c = self._config_leitura()
        if not c["ligado"] or int(usage.get("sessoes_leitura", 0)) >= c["max_vezes"]:
            return False
        return dentro or c["fora_do_horario"]

    def _leitura_restante_seg(self, usage: dict) -> int:
        return max(0, int(usage.get("leitura_ate_seg", 0)) - int(usage.get("seconds_watched", 0)))

    def _conceder_leitura(self, usage: dict) -> int:
        with self._lock:
            c = self._config_leitura()
            assistido = int(usage.get("seconds_watched", 0))
            usage["leitura_ate_seg"] = max(assistido, int(usage.get("leitura_ate_seg", 0))) + c["minutos"] * 60
            usage["sessoes_leitura"] = int(usage.get("sessoes_leitura", 0)) + 1
            usage["livros_desde_liberacao"] = 0
            self._save_usage(usage)
            return c["minutos"]

    def _liberar_sessao_por_leitura(self) -> int:
        """Depois de um livro: se isso liberou tempo de leitura, devolve os minutos (0 = nada)."""
        antes = int(self._load_usage().get("sessoes_leitura", 0))
        self.check_permission()  # libera sozinho quando já leu o que precisava e está sem tempo
        depois = self._load_usage()
        return self._config_leitura()["minutos"] if int(depois.get("sessoes_leitura", 0)) > antes else 0

    def resumo_leitura(self) -> dict:
        """Para o Painel: como está a leitura que libera desenho hoje."""
        usage = self._load_usage()
        c = self._config_leitura()
        return dict(c, vezes_hoje=int(usage.get("sessoes_leitura", 0)),
                    livros_desde_liberacao=int(usage.get("livros_desde_liberacao", 0)),
                    livros_proxima=self._livros_para_proxima(usage),
                    restante_seg=self._leitura_restante_seg(usage))

    # ---- DIVISÃO DO DESENHO ENTRE YOUTUBE KIDS E NETFLIX (Painel > Cinema) ----
    # "livre": a criança usa o que quiser · "dividir": metade do tempo de cada liberação para cada app
    # "alternar": cada liberação vale um app só, revezando (ex.: YouTube, depois Netflix, depois YouTube)
    # Uma "liberação" nova é percebida quando o ponto final do tempo (assistido + restante) cresce:
    # tempo do dia, +15 dos pais ou tempo ganho lendo. Enquanto ela assiste esse ponto não muda.
    SERVICOS_CINEMA = ("youtube", "netflix")
    MODOS_DIVISAO = ("livre", "dividir", "alternar")

    def _divisao_cfg(self) -> dict:
        cfg = self.brain.config
        modo = str(cfg.get("cinema_divisao", "livre") or "livre")
        if modo not in self.MODOS_DIVISAO:
            modo = "livre"
        liberados = [s for s in self.SERVICOS_CINEMA if cfg.get(f"cinema_{s}", True) is not False]
        return {"modo": modo, "liberados": liberados}

    def _divisao_ler(self) -> dict:
        hoje = self._today_key()
        try:
            row = self.db.consultar_um("SELECT estado_json FROM divisao_cinema WHERE data_iso = ?;", (hoje,))
            st = json.loads(row["estado_json"]) if row else {}
        except Exception:
            st = {}
        if not isinstance(st, dict):
            st = {}
        st.setdefault("fim", 0)
        st.setdefault("quota", 0)
        st.setdefault("uso", {})
        st.setdefault("servico", "")       # app escolhido nesta liberação
        st.setdefault("em_uso", "")        # app da sessão que está rodando (passa de uma liberação para outra)
        st.setdefault("ultimo_servico", "")
        st.setdefault("sem_escolha", False)   # escolhido quando os pais tinham deixado um app só
        st.setdefault("outro_disponivel", True)
        return st

    def _divisao_gravar(self, st: dict) -> None:
        try:
            self.db.executar_escrita(
                "INSERT INTO divisao_cinema (data_iso, estado_json) VALUES (?, ?) "
                "ON CONFLICT(data_iso) DO UPDATE SET estado_json = excluded.estado_json;",
                (self._today_key(), json.dumps(st)),
            )
        except Exception:
            falha_ignorada()

    def _divisao_atualizar(self, perm: dict) -> dict:
        """Percebe liberação nova e devolve o estado da divisão já atualizado (e gravado)."""
        with self._lock:
            st = self._divisao_ler()
            if not perm.get("allowed"):
                return st
            assistido = int(self._load_usage().get("seconds_watched", 0))
            restante = max(0, int(perm.get("remaining_sec", 0) or 0))
            fim = assistido + restante
            # Só tinha um app para escolher e agora são dois (os pais ligaram o outro de novo): a criança escolhe outra vez
            if st["sem_escolha"] and len(self._divisao_cfg()["liberados"]) == 2:
                st.update({"servico": "", "sem_escolha": False})
                self._divisao_gravar(st)
            if fim >= int(st["fim"]) + 60 or not st["quota"]:
                # liberação nova: zera a divisão e lembra qual app foi o último
                alternar = self._divisao_cfg()["modo"] == "alternar"
                usado = st.get("servico") or (st.get("em_uso") if alternar else "")
                if usado:
                    st["ultimo_servico"] = usado
                novo_em_uso = "" if alternar else st.get("em_uso", "")
                st.update({"fim": fim, "quota": restante, "uso": {}, "servico": "", "em_uso": novo_em_uso})
                self._divisao_gravar(st)
            elif fim < int(st["fim"]):
                st["fim"] = fim
                self._divisao_gravar(st)
            return st

    def divisao_cinema(self, perm: Optional[dict] = None) -> dict:
        """Quais apps a criança pode escolher agora e quanto tempo cada um tem."""
        perm = perm if perm is not None else self.check_permission()
        cfgd = self._divisao_cfg()
        modo, liberados = cfgd["modo"], cfgd["liberados"]
        restante = max(0, int(perm.get("remaining_sec", 0) or 0)) if perm.get("allowed") else 0
        st = self._divisao_atualizar(perm)
        por_servico = {s: restante for s in liberados}
        permitidos = list(liberados)
        mensagem = ""
        if modo != "livre" and len(liberados) == 2 and restante > 0:
            if modo == "dividir":
                metade = int(st["quota"]) // 2
                for s in liberados:
                    por_servico[s] = max(0, min(restante, metade - int(st["uso"].get(s, 0))))
                permitidos = [s for s in liberados if por_servico[s] > 0]
                if st.get("servico") and st["servico"] in permitidos and len(permitidos) == 2:
                    mensagem = "O tempo é dividido: metade no YouTube Kids e metade na Netflix."
            else:  # alternar
                vez = st.get("servico") or ""
                if not vez:
                    ultimo = st.get("ultimo_servico") or ""
                    vez = ("netflix" if ultimo == "youtube" else "youtube") if ultimo else ""
                if vez:
                    permitidos = [vez]
                    mensagem = ("Desta vez é o YouTube Kids!" if vez == "youtube" else "Desta vez é a Netflix!")
                    por_servico = {s: (restante if s == vez else 0) for s in liberados}
        return {"modo": modo, "liberados": liberados, "permitidos": permitidos,
                "restante_por_servico": por_servico, "servico_atual": st.get("servico") or "",
                "mensagem": mensagem}

    def escolher_servico_cinema(self, servico: str, outro_disponivel: bool = True) -> dict:
        """A criança escolheu um app: confere se pode e devolve o tempo dele."""
        with self._lock:
            servico = "netflix" if "netflix" in str(servico or "").lower() else "youtube"
            perm = self.check_permission()
            if not perm.get("allowed"):
                return {"ok": False, "motivo": perm.get("reason", ""), "mensagem": perm.get("message", "")}
            st = self._divisao_atualizar(perm)
            st["outro_disponivel"] = bool(outro_disponivel)
            cfgd = self._divisao_cfg()
            sem_escolha = len(cfgd["liberados"]) < 2
            # Sem o outro app no celular, dividir ou alternar não tem sentido: vale como livre
            if not outro_disponivel and cfgd["modo"] != "livre":
                st["servico"] = st["em_uso"] = servico
                st["sem_escolha"] = sem_escolha
                self._divisao_gravar(st)
                return {"ok": True, "servico": servico, "remaining_sec": int(perm.get("remaining_sec", 0))}
            info = self.divisao_cinema(perm)
            if servico not in info["permitidos"]:
                nome = "a Netflix" if servico == "netflix" else "o YouTube Kids"
                if servico not in info["liberados"]:
                    msg = f"O papai e a mamãe não liberaram {nome}."
                elif info["modo"] == "alternar":
                    msg = info["mensagem"] or f"Agora não é a vez de {nome}."
                else:
                    msg = f"A parte de {nome} já acabou nesta vez."
                return {"ok": False, "motivo": "servico_bloqueado", "mensagem": msg, "divisao": info}
            st = self._divisao_ler()
            st["servico"] = st["em_uso"] = servico
            st["sem_escolha"] = sem_escolha
            self._divisao_gravar(st)
            return {"ok": True, "servico": servico, "remaining_sec": int(info["restante_por_servico"].get(servico, 0))}

    def registrar_uso_servico(self, segundos: int) -> None:
        """Conta os segundos assistidos no app escolhido (para a divisão)."""
        if segundos <= 0:
            return
        with self._lock:
            st = self._divisao_ler()
            serv = st.get("em_uso") or ""
            if serv:
                if not st.get("servico") and self._divisao_cfg()["modo"] != "alternar":
                    st["servico"] = serv   # continuou assistindo depois de uma liberação nova
                st["uso"][serv] = int(st["uso"].get(serv, 0)) + int(segundos)
                self._divisao_gravar(st)

    def aplicar_divisao(self, perm: dict) -> dict:
        """Limita o tempo restante ao do app em uso (usado pelo cronômetro do cinema)."""
        if not perm.get("allowed"):
            return perm
        cfgd = self._divisao_cfg()
        if cfgd["modo"] == "livre" or len(cfgd["liberados"]) < 2:
            return perm
        st = self._divisao_atualizar(perm)
        serv = st.get("em_uso") or ""
        if not serv or not st.get("outro_disponivel", True):
            return perm
        info = self.divisao_cinema(perm)
        rest = int(info["restante_por_servico"].get(serv, 0))
        novo = dict(perm)
        novo["remaining_sec"] = rest
        if rest <= 0:
            outro = "netflix" if serv == "youtube" else "youtube"
            nome_outro = "na Netflix" if outro == "netflix" else "no YouTube Kids"
            novo.update({"allowed": False, "reason": "servico_esgotado",
                         "message": (f"{self.brain.name}, a parte deste desenho acabou! "
                                     + (f"Agora dá para assistir {nome_outro}." if outro in info["permitidos"] else ""))})
        return novo

    def get_books_read_today(self) -> int:
        return int(self._load_usage().get("books_read", 0))

    def get_required_books_now(self) -> int:
        """
        Escada progressiva de dificuldade de leitura para tempo de tela:
        1ª liberação do dia exige 1 livro; 2ª liberação exige 2 livros; 3ª exige 3 livros...
        """
        cfg = self.brain.config
        if not bool(cfg.get("require_book_before_media", True)):
            return 0
        # 0 = fixo (sempre 1 livro por dia); 1 ou 2 = livros a mais a cada nova liberação
        passo = max(0, min(5, int(cfg.get("book_difficulty_step", 1) if cfg.get("book_difficulty_step") is not None else 1)))
        ciclos = max(0, int(self._load_usage().get("cycles_unlocked", 0)))
        return 1 + ciclos * passo

    def get_cycles_unlocked_today(self) -> int:
        return max(0, int(self._load_usage().get("cycles_unlocked", 0)))

    def reset_difficulty_today(self) -> dict:
        with self._lock:
            data = self._load_usage()
            data["cycles_unlocked"] = 0
            self._save_usage(data)
            return {"ok": True, "cycles_unlocked": 0, "books_required": self.get_required_books_now()}

    def grant_bonus_minutes(self, minutes: int = 15, incrementar_dificuldade: bool = True,
                            liberar_agora: bool = False, teto: int = 45):
        """
        Libera tempo extra temporário com teto seguro e aplica dificuldade progressiva:
        - Se já houve sessão/liberação anterior hoje, aumenta a meta de livros (+1 por ciclo)
          para que cada nova liberação de tempo de tela exija mais leitura cumprida.
        - liberar_agora (botão "+15 min" dos pais): esses minutos valem na hora, sem pedir livro.
          Quando a criança usa esses minutos, a meta de leitura volta a valer para o resto do dia.
        """
        with self._lock:
            data = self._load_usage()
            atual = max(0, int(data.get("bonus_minutes", 0)))
            assistido = int(data.get("seconds_watched", 0))
            ja_teve_liberacao = (atual > 0) or (assistido > 0)
            novo_bonus = min(max(teto, atual), atual + max(0, int(minutes)))
            ganho = novo_bonus - atual
            data["bonus_minutes"] = novo_bonus
            if incrementar_dificuldade and ja_teve_liberacao:
                data["cycles_unlocked"] = max(0, int(data.get("cycles_unlocked", 0))) + 1
            if liberar_agora and ganho > 0:
                # marca até quantos segundos assistidos o tempo dos pais vale sem exigir livro
                inicio = max(int(data.get("pais_liberado_ate_seg", 0)), assistido)
                data["pais_liberado_ate_seg"] = inicio + ganho * 60
            if liberar_agora:
                data["encerrado_pelos_pais"] = 0
            self._save_usage(data)
            return novo_bonus

    def revoke_all_media_time(self) -> dict:
        """
        "Acabar o desenho" dos pais: encerra por hoje. Nem o tempo do dia, nem o "+15 min" de antes, nem
        o que a criança ganhou lendo (ou um livro já lido) reabrem o desenho. Só um novo "+15 min" dos pais.
        """
        with self._lock:
            data = self._load_usage()
            data["bonus_minutes"] = 0
            cfg = self.brain.config
            daily_limit_min = int(cfg.get("media_daily_minutes", 25))
            # Nunca diminui o que já foi assistido (o tempo visto de verdade continua em real_seconds_watched)
            data["seconds_watched"] = max(int(data.get("seconds_watched", 0)), daily_limit_min * 60)
            data["pais_liberado_ate_seg"] = 0
            data["leitura_ate_seg"] = 0
            data["livros_desde_liberacao"] = 0
            data["encerrado_pelos_pais"] = 1
            self._save_usage(data)

            # Encerra processo do navegador de mídia se estiver aberto
            if self.browser_proc:
                try:
                    self.browser_proc.terminate()
                except Exception:
                    falha_ignorada()
                self.browser_proc = None
            self.session_active = False

            return {
                "ok": True,
                "allowed": False,
                "remaining_seconds": 0,
                "message": "Cinema travado com sucesso! Todo o tempo liberado foi removido pelos pais."
            }

    def check_permission(self) -> dict:
        """
        Retorna se o Cinema está liberado agora, quantos segundos restam ou o motivo pedagógico.
        """
        cfg = self.brain.config
        start_str = cfg.get("media_start_time", "16:00")
        end_str = cfg.get("media_end_time", "17:00")
        daily_limit_min = int(cfg.get("media_daily_minutes", 25))
        require_book = bool(cfg.get("require_book_before_media", True))

        usage = self._load_usage()
        bonus_min = int(usage.get("bonus_minutes", 0))
        books_read = int(usage.get("books_read", 0))
        watched_sec = int(usage.get("seconds_watched", 0))

        if usage.get("encerrado_pelos_pais"):
            return {
                "allowed": False,
                "reason": "time_up",
                "encerrado_pelos_pais": True,
                "message": f"{self.brain.name}, o desenho de hoje já acabou! Vamos fazer outra coisa?",
            }

        # Tempo dado agora pelos pais ("+15 min"): vale na hora, mesmo sem ler o livro
        pais_ate = int(usage.get("pais_liberado_ate_seg", 0))
        liberado_pelos_pais = watched_sec < pais_ate

        # 1. Regra de Hábito de Leitura Principal (Dificuldade progressiva a cada liberação)
        #    Vale para a sessão normal do dia, dentro do horário. Fora dele quem decide é a leitura (passo 2).
        meta_livros = self.get_required_books_now() if require_book else 0
        falta_ler = require_book and books_read < meta_livros
        if falta_ler and not liberado_pelos_pais and (self._dentro_do_horario() or bonus_min > 0) and self._leitura_restante_seg(usage) <= 0:
            faltam = max(1, meta_livros - books_read)
            suf = "livrinho" if faltam == 1 else "livrinhos"
            return {
                "allowed": False,
                "reason": "need_book",
                "books_read": books_read,
                "books_required": meta_livros,
                "cycles_unlocked": int(usage.get("cycles_unlocked", 0)),
                "message": (
                    f"{self.brain.name}, para liberar esta sessão do Cinema precisamos cumprir nossa meta de leitura: "
                    f"ler {meta_livros} {'livrinho' if meta_livros == 1 else 'livrinhos'} hoje! "
                    f"Você já leu {books_read}, falta só {faltam} {suf}!"
                ),
            }

        # 2. Saldo do dia (dentro do horário) e tempo ganho lendo (em qualquer horário)
        in_window = self._dentro_do_horario()
        total_allowed_sec = (daily_limit_min + bonus_min) * 60
        remaining_sec = total_allowed_sec - watched_sec
        leitura_seg = self._leitura_restante_seg(usage)
        # Sem tempo extra dos pais, o vídeo fecha junto com o horário. A conta regressiva precisa mostrar isso
        # (e tocar o aviso de 2 minutos) em vez de cortar o desenho quando ainda parecia sobrar tempo.
        ate_fim = None
        if in_window and bonus_min == 0 and not liberado_pelos_pais:
            ate_fim = segundos_ate_o_fim_da_janela(start_str, end_str)

        fora_vale = self._config_leitura()["fora_do_horario"]
        if leitura_seg > 0 and (in_window or fora_vale):
            # tempo ganho lendo: vale agora (fora do horário só ele; dentro soma ao que restar do dia)
            saldo = max(remaining_sec, 0) if in_window else 0
            if ate_fim is not None:
                saldo = min(saldo, ate_fim)
            total = saldo + leitura_seg
            if ate_fim is not None and not fora_vale:
                total = min(total, max(1, ate_fim))
            return {"allowed": True, "remaining_sec": total, "total_sec": total,
                    "schedule": f"{start_str} às {end_str}", "liberado_pelos_pais": liberado_pelos_pais,
                    "via_leitura": True}

        sem_tempo_hoje = remaining_sec <= 0
        fora = not in_window and bonus_min == 0 and not liberado_pelos_pais
        if (sem_tempo_hoje or fora) and self._pode_ganhar_por_leitura(usage, in_window):
            pedidos = self._livros_para_proxima(usage)
            ja = int(usage.get("livros_desde_liberacao", 0))
            if ja >= pedidos:
                if time.monotonic() < self._no_ar_ate:  # vídeo passando: a leitura vale na próxima vez
                    return {
                        "allowed": False,
                        "reason": "time_up",
                        "leitura_guardada": True,
                        "horario_fechado": not in_window,
                        "message": f"{self.brain.name}, o tempo do desenho acabou!",
                    }
                # já leu o que precisava (ex.: leu enquanto ainda tinha tempo): libera agora
                self._conceder_leitura(usage)
                return self.check_permission()
            faltam = max(1, pedidos - ja)
            suf = "livrinho" if faltam == 1 else "livrinhos"
            minutos = self._config_leitura()["minutos"]
            inicio = (f"{self.brain.name}, o tempo do desenho acabou!" if sem_tempo_hoje and in_window
                      else f"{self.brain.name}, agora não é o horário do desenho, mas a leitura libera um pouquinho!")
            return {
                "allowed": False,
                "reason": "need_book",
                "via_leitura": True,
                "horario_fechado": not in_window,  # quem cortou foi o relógio, não os minutos
                "books_read": books_read,
                "books_required": books_read + faltam,
                "cycles_unlocked": int(usage.get("cycles_unlocked", 0)),
                "proxima_sessao_minutos": minutos,
                "message": f"{inicio} Leia {faltam} {suf} para ganhar {minutos} minutos de desenho.",
            }

        if sem_tempo_hoje and not liberado_pelos_pais and not fora:
            return {
                "allowed": False,
                "reason": "time_up",
                "message": (
                    f"{self.brain.name}, o nosso tempo de vídeos de hoje já terminou! "
                    f"Tudo tem a sua hora. Agora é hora de criar um desenho, fazer música ou ler um livro!"
                ),
            }

        # 3. Fora da janela de relógio (sem bônus dos pais e sem leitura): espera o horário
        if fora:
            return {
                "allowed": False,
                "reason": "outside_schedule",
                "schedule": f"{start_str} às {end_str}",
                "message": (
                    f"{self.brain.name}, cada coisa tem o seu tempo especial! "
                    f"O horário do Cinema é das {start_str} até as {end_str}. "
                    f"Enquanto não chega a hora, vamos brincar na Biblioteca de Livros ou na Academia!"
                ),
            }

        if liberado_pelos_pais:
            # "+15 min" são 15 minutos a partir de agora, mesmo se a criança já tinha passado do tempo do dia
            remaining_sec = max(remaining_sec, pais_ate - watched_sec)
        if falta_ler and liberado_pelos_pais:
            # sem o livro lido, só vale o tempo que os pais acabaram de dar
            remaining_sec = min(remaining_sec, pais_ate - watched_sec)
        if ate_fim is not None:
            remaining_sec = min(remaining_sec, max(1, ate_fim))

        return {
            "allowed": True,
            "remaining_sec": remaining_sec,
            "total_sec": total_allowed_sec,
            "schedule": f"{start_str} às {end_str}",
            "liberado_pelos_pais": liberado_pelos_pais,
        }

    def desenho_no_ar(self, no_ar: bool) -> None:
        """
        O cronômetro diz se o vídeo continua. Enquanto continua, o livro já lido não emenda outra sessão sozinho,
        nem pela tela da criança nem pelo Painel (que perguntam o tempo a cada poucos segundos). O desenho acaba,
        a criança volta para o Nobi e a leitura vale na próxima vez.
        """
        self._no_ar_ate = time.monotonic() + 20 if no_ar else 0.0

    def add_watched_seconds(self, seconds: int) -> int:
        with self._lock:
            usage = self._load_usage()
            usage["seconds_watched"] = int(usage.get("seconds_watched", 0)) + seconds
            if seconds > 0:
                usage["real_seconds_watched"] = int(usage.get("real_seconds_watched", 0)) + seconds
            self._save_usage(usage)
            cfg = self.brain.config
            total_allowed = (int(cfg.get("media_daily_minutes", 25)) + int(usage.get("bonus_minutes", 0))) * 60
            return max(0, total_allowed - usage["seconds_watched"])

    def launch_streaming(self, url: str):
        """Abre Netflix Kids ou YouTube Kids em janela controlada e leve para RAM."""
        self.close_streaming()
        sys_name = platform.system().lower()

        if sys_name == "linux":
            os.makedirs(CINEMA_PERFIL, exist_ok=True)
            browsers = [
                ["chromium", f"--app={url}", "--start-fullscreen", "--process-per-site", f"--user-data-dir={CINEMA_PERFIL}"],
                ["chromium-browser", f"--app={url}", "--start-fullscreen", "--process-per-site", f"--user-data-dir={CINEMA_PERFIL}"],
                ["firefox-esr", "--new-instance", "--profile", CINEMA_PERFIL, "--kiosk", url],
                ["firefox", "--new-instance", "--profile", CINEMA_PERFIL, "--kiosk", url],
            ]
            for cmd in browsers:
                if shutil.which(cmd[0]):
                    self.browser_proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    self.session_active = True
                    return
        elif sys_name == "windows":
            edge_paths = [
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            ]
            for ep in edge_paths:
                if os.path.exists(ep):
                    self.browser_proc = subprocess.Popen([ep, f"--app={url}"])
                    self.session_active = True
                    return

        webbrowser.open(url)
        self.session_active = True

    def close_streaming(self):
        self.session_active = False
        if self.browser_proc and self.browser_proc.poll() is None:
            try:
                self.browser_proc.terminate()
                self.browser_proc.wait(timeout=2)
            except Exception:
                try:
                    self.browser_proc.kill()
                except Exception:
                    falha_ignorada()
        self.browser_proc = None
        if platform.system().lower() == "linux" and shutil.which("pkill"):
            # Fecha só os processos do navegador do vídeo (perfil próprio).
            # Antes era "pkill -f firefox|chromium|falkon", que derrubava também o
            # Chromium do kiosk e fechava Nobi sempre que uma atividade era fechada.
            try:
                subprocess.run(
                    ["pkill", "-f", CINEMA_PERFIL],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=3,
                )
            except Exception:
                falha_ignorada()


class CinemaStarkModal:
    """Tela pedagógica do Cinema (YouTube Kids & Netflix Kids com Relógio Educativo)."""

    def __init__(self, os_app):
        self.os_app = os_app
        self.mgr = os_app.media_mgr
        self.win = os_app._create_activity_window("🎬 CINEMA STARK — TUDO TEM O SEU TEMPO")
        self.timer_job = None

        self.win.protocol("WM_DELETE_WINDOW", self._on_close)
        self.body = tk.Frame(self.win, bg=os_app.BG_DARK)
        self.body.pack(fill="both", expand=True, padx=24, pady=16)

        self._render_state()

    def _on_close(self):
        if self.timer_job:
            self.win.after_cancel(self.timer_job)
        self.mgr.close_streaming()
        self.win.destroy()

    def _render_state(self):
        for w in self.body.winfo_children():
            w.destroy()

        perm = self.mgr.check_permission()

        if not perm["allowed"]:
            # Mostra tela pedagógica gentil e botão grande para a atividade sugerida!
            box = tk.Frame(
                self.body, bg="#0f172a", highlightthickness=3, highlightbackground="#f59e0b", padx=28, pady=28
            )
            box.pack(expand=True, fill="both", pady=12)

            icon = "📚" if perm["reason"] == "need_book" else "⏰"
            tk.Label(box, text=icon, font=("Arial", 54), bg="#0f172a", fg="#facc15").pack(pady=6)

            tk.Label(
                box,
                text=perm["message"],
                fg="#ffffff",
                bg="#0f172a",
                font=("Arial", 18, "bold"),
                wraplength=820,
                justify="center",
            ).pack(pady=14)

            btn_row = tk.Frame(box, bg="#0f172a")
            btn_row.pack(pady=14)

            tk.Button(
                btn_row,
                text="📚 IR PARA A BIBLIOTECA DE LIVROS!",
                bg="#10b981",
                fg="#ffffff",
                font=("Arial", 16, "bold"),
                padx=22,
                pady=12,
                cursor="hand2",
                command=lambda: (self._on_close(), self.os_app._open_book_library()),
            ).pack(side="left", padx=10)

            tk.Button(
                btn_row,
                text="🎨 IR PARA PINTURA MÁGICA",
                bg="#f97316",
                fg="#ffffff",
                font=("Arial", 15, "bold"),
                padx=20,
                pady=12,
                cursor="hand2",
                command=lambda: (self._on_close(), self.os_app._launch_tuxpaint_or_draw()),
            ).pack(side="left", padx=10)

            self.os_app.say(perm["message"])
            return

        # Horário liberado! Mostra contador e botões do YouTube Kids e Netflix Kids
        rem_min = max(1, perm["remaining_sec"] // 60)
        msg = (
            f"Horário do Cinema liberado, {self.os_app.brain.name}! "
            f"Você tem {rem_min} minutos hoje. Quando o relógio terminar, faremos outra atividade divertida!"
        )
        self.os_app.say(msg)

        self.timer_lbl = tk.Label(
            self.body,
            text=f"⏱ Tempo disponível hoje: {perm['remaining_sec'] // 60:02d}:{perm['remaining_sec'] % 60:02d}",
            fg="#34d399",
            bg=self.os_app.BG_DARK,
            font=("Arial", 24, "bold"),
        )
        self.timer_lbl.pack(pady=(8, 16))

        cards = tk.Frame(self.body, bg=self.os_app.BG_DARK)
        cards.pack(expand=True, fill="both", pady=10)
        cards.columnconfigure(0, weight=1)
        cards.columnconfigure(1, weight=1)
        cards.rowconfigure(0, weight=1)

        yt_btn = tk.Button(
            cards,
            text="▶ YOUTUBE KIDS\n\n(Desenhos Educativos)",
            bg="#dc2626",
            fg="#ffffff",
            font=("Arial", 22, "bold"),
            relief="raised",
            bd=6,
            cursor="hand2",
            command=lambda: self._start_watching("https://www.youtubekids.com", "YouTube Kids"),
        )
        yt_btn.grid(row=0, column=0, sticky="nsew", padx=14, pady=12)

        nf_btn = tk.Button(
            cards,
            text="🎬 NETFLIX KIDS\n\n(Filmes e Séries Infantis)",
            bg="#991b1b",
            fg="#ffffff",
            font=("Arial", 22, "bold"),
            relief="raised",
            bd=6,
            cursor="hand2",
            command=lambda: self._start_watching("https://www.netflix.com/Kids", "Netflix Infantil"),
        )
        nf_btn.grid(row=0, column=1, sticky="nsew", padx=14, pady=12)

        tk.Button(
            self.body,
            text="⏹ Parar Vídeo e Guardar Meu Tempo para Depois",
            bg="#334155",
            fg="#ffffff",
            font=("Arial", 13, "bold"),
            padx=18,
            pady=10,
            command=self._stop_watching_voluntarily,
        ).pack(pady=8)

    def _start_watching(self, url: str, service_name: str):
        self.mgr.warned_two_min = False
        self.os_app.say(f"Abrindo {service_name}! Eu aviso você dois minutinhos antes de acabar o tempo!")
        self.mgr.launch_streaming(url)
        if self.timer_job:
            self.win.after_cancel(self.timer_job)
        self._tick_timer()

    def _tick_timer(self):
        if not self.mgr.session_active:
            return

        remaining = self.mgr.add_watched_seconds(5)
        mins, secs = divmod(remaining, 60)
        if self.timer_lbl.winfo_exists():
            self.timer_lbl.configure(text=f"⏱ Tempo restante hoje: {mins:02d}:{secs:02d}")

        # Aviso amigo faltando 2 minutos (120s) para preparar emocionalmente a criança!
        if 115 <= remaining <= 120 and not self.mgr.warned_two_min:
            self.mgr.warned_two_min = True
            self.os_app.say(
                f"Atenção, {self.os_app.brain.name}! Faltam dois minutinhos para terminar o vídeo. Já vamos nos despedir do desenho!"
            )

        if remaining <= 0:
            self._finish_time_and_redirect()
            return

        self.timer_job = self.win.after(5000, self._tick_timer)

    def _stop_watching_voluntarily(self):
        if self.mgr.session_active:
            self.mgr.close_streaming()
            self.os_app._add_star()
            self.os_app.say(
                f"Uau, {self.os_app.brain.name}! Você guardou seu tempo antes mesmo do relógio apitar! Ganhou uma estrela de autocontrole!"
            )

    def _finish_time_and_redirect(self):
        self.mgr.close_streaming()
        if self.win.winfo_exists():
            self.win.destroy()
        self.os_app.root.lift()
        self.os_app._add_star()
        self.os_app.say(
            f"O tempo de vídeo terminou, {self.os_app.brain.name}! Parabéns por respeitar o combinado! "
            f"Agora Nobi preparou uma nova missão especial para você na Biblioteca de Livros!"
        )
        self.os_app.root.after(2500, self.os_app._open_book_library)

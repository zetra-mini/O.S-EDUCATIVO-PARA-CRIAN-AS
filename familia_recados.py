"""
Família de longe: recados (texto, áudio, vídeo, foto) e chamadas de voz/vídeo dos parentes.

Como funciona:
- Os pais criam no Painel uma CHAVE DE ACESSO e mandam o link do domínio (/familia) para os parentes.
- Cada parente entra com a chave e cria o próprio perfil: nome + parentesco (vovó, tio, prima...).
  O aparelho dele recebe um acesso próprio (cookie com token aleatório, guardado aqui só como hash).
- Os recados vão direto para a criança (mesma tabela mensagens_familia dos recados dos pais).
  A criança pode responder com um áudio.
- Chamadas: SEMPRE o parente liga; o celular da criança só toca e atende. A conversa vai direto entre
  os aparelhos (WebRTC); o Lumi só faz a ponte do "alô" (oferta/resposta).
- Os pais podem bloquear um parente, apagar recados, trocar a chave e desligar as chamadas.
"""

import hashlib
import hmac
import json
import os
import secrets
import threading
import time
from typing import Any, Callable, Dict, List, Optional, Tuple

from banco_dados import db
from seguranca_aes import criptografar_texto_aes256, descriptografar_texto_aes256

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("JARVIS_DATA_DIR") or BASE_DIR
CONFIG_FAMILIA = os.path.join(DATA_DIR, "familia.json")
MIDIA_DIR = os.path.join(DATA_DIR, "familia_midia")
URL_MIDIA = "/familia/midia/"

COOKIE_PARENTE = "lumi_parente"
AAD_TEXTO = "msg:familia"
AAD_CHAVE = "familia:chave"
ALFABETO_CHAVE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sem 0/O e 1/I, para ditar por telefone

LIMITE_MIDIA = 28 * 1024 * 1024        # o Lumi aceita até 30 MB por pedido
LIMITE_TEXTO = 1000
LIMITE_SDP = 30000
RECADOS_POR_HORA = 30
TEMPO_TOCANDO = 45                     # segundos tocando antes de "não atendeu"
SEM_SINAL_EM_CHAMADA = 25              # sem notícia de um dos lados por isso, a chamada acabou
GUARDAR_CHAMADA_ENCERRADA = 90

# Fonte única dos parentescos (página dos parentes, Painel e tela da criança usam esta lista).
PARENTESCOS: List[Tuple[str, str, str]] = [
    ("vovo_f", "Vovó", "👵"), ("vovo_m", "Vovô", "👴"),
    ("bisavo_f", "Bisavó", "👵"), ("bisavo_m", "Bisavô", "👴"),
    ("tia", "Tia", "👩"), ("tio", "Tio", "👨"),
    ("prima", "Prima", "👧"), ("primo", "Primo", "👦"),
    ("madrinha", "Madrinha", "👩"), ("padrinho", "Padrinho", "👨"),
    ("irma", "Irmã", "👧"), ("irmao", "Irmão", "👦"),
    ("mamae", "Mamãe", "👩"), ("papai", "Papai", "👨"),
    ("outro", "Outra pessoa da família", "🙂"),
]
_PARENTESCO = {k: (rotulo, emoji) for k, rotulo, emoji in PARENTESCOS}


def rotulo_parentesco(chave: str) -> Tuple[str, str]:
    return _PARENTESCO.get(chave or "outro", _PARENTESCO["outro"])


def nome_exibicao(nome: str, parentesco: str) -> str:
    """'Vovó Maria', 'Tio Pedro'; 'Outra pessoa' fica só com o nome."""
    rotulo, _ = rotulo_parentesco(parentesco)
    if parentesco == "outro" or not rotulo:
        return nome
    if nome.lower().startswith(rotulo.lower()):
        return nome
    return f"{rotulo} {nome}"


def _hash_token(token: str) -> str:
    return hashlib.sha256(("lumi-familia:" + (token or "")).encode("utf-8")).hexdigest()


def normalizar_chave(chave: str) -> str:
    return "".join(c for c in (chave or "").upper() if c in ALFABETO_CHAVE)


def formatar_chave(chave: str) -> str:
    c = normalizar_chave(chave)
    return f"{c[:4]}-{c[4:]}" if len(c) == 8 else c


def detectar_midia(dados: bytes) -> Optional[Tuple[str, str]]:
    """Confere pelos primeiros bytes (não pelo nome) se é mesmo foto, áudio ou vídeo. Devolve (tipo, extensão)."""
    h = dados[:32]
    if h.startswith(b"\xff\xd8\xff"):
        return ("foto", "jpg")
    if h.startswith(b"\x89PNG\r\n\x1a\n"):
        return ("foto", "png")
    if h[:4] == b"RIFF" and h[8:12] == b"WEBP":
        return ("foto", "webp")
    if h.startswith(b"GIF87a") or h.startswith(b"GIF89a"):
        return ("foto", "gif")
    if h.startswith(b"\x1a\x45\xdf\xa3"):
        return ("video", "webm")  # WebM: áudio ou vídeo; quem enviou diz qual
    if h.startswith(b"OggS"):
        return ("audio", "ogg")
    if h[:4] == b"RIFF" and h[8:12] == b"WAVE":
        return ("audio", "wav")
    if h.startswith(b"ID3") or (len(h) >= 2 and h[0] == 0xFF and (h[1] & 0xE0) == 0xE0):
        return ("audio", "mp3")
    if len(h) >= 12 and h[4:8] == b"ftyp":
        marca = h[8:12]
        if marca in (b"M4A ", b"M4B "):
            return ("audio", "m4a")
        if marca.startswith(b"qt"):
            return ("video", "mov")
        return ("video", "mp4")
    return None


class FamiliaDeLonge:
    def __init__(self, database=db, config_path: str = CONFIG_FAMILIA, midia_dir: str = MIDIA_DIR):
        self.db = database
        self.config_path = config_path
        self.midia_dir = midia_dir
        self._lock = threading.RLock()
        self._tentativas: Dict[str, List[float]] = {}
        self._tentativas_total: List[float] = []
        self._chamada: Optional[Dict[str, Any]] = None
        # ganchos: avisar os pais (linha do tempo) e fazer o celular tocar (Android)
        self.ao_registrar_evento: Optional[Callable[[str, str, str], None]] = None
        self.ao_tocar: Optional[Callable[[Dict[str, Any]], None]] = None

    # ------------------------------------------------------------------ config
    def _ler_config(self) -> Dict[str, Any]:
        try:
            with open(self.config_path, "r", encoding="utf-8") as f:
                dados = json.load(f)
                return dados if isinstance(dados, dict) else {}
        except Exception:
            return {}

    def _salvar_config(self, dados: Dict[str, Any]) -> None:
        os.makedirs(os.path.dirname(self.config_path) or ".", exist_ok=True)
        tmp = self.config_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(dados, f, ensure_ascii=False)
        try:
            os.chmod(tmp, 0o600)
        except Exception:
            pass
        os.replace(tmp, self.config_path)

    def chave_atual(self) -> str:
        cifrada = self._ler_config().get("chave_cript", "")
        return normalizar_chave(descriptografar_texto_aes256(cifrada, aad=AAD_CHAVE)) if cifrada else ""

    def gerar_chave(self) -> str:
        """Nova chave de acesso. Quem já tem perfil continua entrando; a chave antiga para de criar perfis."""
        chave = "".join(secrets.choice(ALFABETO_CHAVE) for _ in range(8))
        with self._lock:
            cfg = self._ler_config()
            cfg["chave_cript"] = criptografar_texto_aes256(chave, aad=AAD_CHAVE)
            cfg["chave_criada_em"] = int(time.time())
            self._salvar_config(cfg)
        return chave

    def desligar_chave(self) -> None:
        with self._lock:
            cfg = self._ler_config()
            cfg.pop("chave_cript", None)
            cfg.pop("chave_criada_em", None)
            self._salvar_config(cfg)

    def chamadas_ligadas(self) -> bool:
        return bool(self._ler_config().get("chamadas_ligadas", True))

    def definir_chamadas(self, ligadas: bool) -> None:
        with self._lock:
            cfg = self._ler_config()
            cfg["chamadas_ligadas"] = bool(ligadas)
            self._salvar_config(cfg)
            if not ligadas and self._chamada and self._chamada["estado"] in ("tocando", "em_andamento"):
                self._encerrar(self._chamada, "pais_desligaram")

    # ------------------------------------------------------------------ parentes
    def _limite_tentativas(self, ip: str) -> bool:
        agora = time.time()
        with self._lock:
            self._tentativas_total = [t for t in self._tentativas_total if agora - t < 900]
            lista = [t for t in self._tentativas.get(ip, []) if agora - t < 900]
            self._tentativas[ip] = lista
            return len(lista) < 8 and len(self._tentativas_total) < 60

    def _anotar_tentativa(self, ip: str) -> None:
        agora = time.time()
        with self._lock:
            self._tentativas.setdefault(ip, []).append(agora)
            self._tentativas_total.append(agora)

    def entrar(self, chave: str, nome: str, parentesco: str, ip: str = "") -> Dict[str, Any]:
        """Parente entra com a chave e cria o perfil. Devolve o token (vai num cookie só dele)."""
        if not self._limite_tentativas(ip):
            return {"ok": False, "erro": "Muitas tentativas. Espere 15 minutos e confira a chave com os pais."}
        certa = self.chave_atual()
        if not certa:
            return {"ok": False, "erro": "Os pais ainda não liberaram a entrada da família (sem chave ativa)."}
        if not hmac.compare_digest(normalizar_chave(chave), certa):
            self._anotar_tentativa(ip)
            return {"ok": False, "erro": "Chave errada. Confira com os pais (são 8 letras e números)."}
        nome = " ".join((nome or "").split())[:40]
        if len(nome) < 2:
            return {"ok": False, "erro": "Escreva o seu nome."}
        if parentesco not in _PARENTESCO:
            return {"ok": False, "erro": "Escolha quem você é da criança (vovó, tio, prima...)."}
        token = secrets.token_urlsafe(32)
        pid = self.db.executar_escrita(
            "INSERT INTO familia_parentes (nome, parentesco, token_hash, ultimo_acesso) VALUES (?, ?, ?, CURRENT_TIMESTAMP);",
            (nome, parentesco, _hash_token(token)),
        )
        perfil = self.perfil(int(pid or 0))
        self._evento("FAMILIA", "👪 Parente novo entrou", f"{perfil['nome_exibicao'] if perfil else nome} criou um perfil para mandar recados.")
        return {"ok": True, "token": token, "perfil": perfil}

    def parente_pelo_token(self, token: str) -> Optional[Dict[str, Any]]:
        if not token or len(token) > 100:
            return None
        linha = self.db.consultar_um(
            "SELECT id, nome, parentesco, bloqueado FROM familia_parentes WHERE token_hash = ?;", (_hash_token(token),)
        )
        if not linha or int(linha.get("bloqueado") or 0):
            return None
        return self._montar_perfil(linha)

    def tocar_acesso(self, parente_id: int) -> None:
        try:
            self.db.executar_escrita("UPDATE familia_parentes SET ultimo_acesso = CURRENT_TIMESTAMP WHERE id = ?;", (parente_id,))
        except Exception:
            pass

    def _montar_perfil(self, linha: Dict[str, Any]) -> Dict[str, Any]:
        rotulo, emoji = rotulo_parentesco(linha.get("parentesco"))
        return {
            "id": int(linha["id"]),
            "nome": linha["nome"],
            "parentesco": linha.get("parentesco") or "outro",
            "parentesco_rotulo": rotulo,
            "emoji": emoji,
            "nome_exibicao": nome_exibicao(linha["nome"], linha.get("parentesco") or "outro"),
            "bloqueado": bool(int(linha.get("bloqueado") or 0)),
        }

    def perfil(self, parente_id: int) -> Optional[Dict[str, Any]]:
        linha = self.db.consultar_um("SELECT id, nome, parentesco, bloqueado FROM familia_parentes WHERE id = ?;", (parente_id,))
        return self._montar_perfil(linha) if linha else None

    def listar_parentes(self) -> List[Dict[str, Any]]:
        linhas = self.db.consultar_todos(
            "SELECT id, nome, parentesco, bloqueado, criado_em, ultimo_acesso FROM familia_parentes ORDER BY id;"
        )
        saida = []
        for linha in linhas:
            p = self._montar_perfil(linha)
            p["criado_em"] = linha.get("criado_em")
            p["ultimo_acesso"] = linha.get("ultimo_acesso")
            saida.append(p)
        return saida

    def bloquear(self, parente_id: int, bloqueado: bool) -> bool:
        self.db.executar_escrita("UPDATE familia_parentes SET bloqueado = ? WHERE id = ?;", (1 if bloqueado else 0, parente_id))
        with self._lock:
            c = self._chamada
            if bloqueado and c and c["parente_id"] == parente_id and c["estado"] in ("tocando", "em_andamento"):
                self._encerrar(c, "pais_desligaram")
        return True

    def apagar_parente(self, parente_id: int) -> bool:
        for m in self.db.consultar_todos("SELECT id FROM mensagens_familia WHERE parente_id = ?;", (parente_id,)):
            self.apagar_recado(int(m["id"]))
        self.db.executar_escrita("DELETE FROM familia_parentes WHERE id = ?;", (parente_id,))
        return True

    # ------------------------------------------------------------------ recados
    def _salvar_arquivo(self, dados: bytes, tipo_pedido: str) -> Tuple[str, str]:
        if not dados or len(dados) < 16:
            raise ValueError("O arquivo chegou vazio. Tente gravar de novo.")
        if len(dados) > LIMITE_MIDIA:
            raise ValueError("Arquivo grande demais (máximo 28 MB). Grave um vídeo mais curto, de até 1 minuto.")
        achado = detectar_midia(dados)
        if not achado:
            raise ValueError("Esse arquivo não parece foto, áudio ou vídeo. Tente outro.")
        tipo, ext = achado
        if ext == "webm" and tipo_pedido == "audio":
            tipo = "audio"
        if tipo_pedido == "audio" and tipo == "video" and ext in ("mp4", "mov"):
            tipo, ext = "audio", "m4a"  # áudio gravado no iPhone chega como MP4
        if tipo_pedido in ("foto", "audio", "video") and tipo_pedido != tipo:
            raise ValueError(f"O arquivo não é {tipo_pedido}.")
        os.makedirs(self.midia_dir, exist_ok=True)
        nome = f"{secrets.token_hex(12)}.{ext}"
        caminho = os.path.join(self.midia_dir, nome)
        with open(caminho, "wb") as f:
            f.write(dados)
        return tipo, URL_MIDIA + nome

    def caminho_arquivo(self, nome: str) -> Optional[str]:
        nome = os.path.basename(nome or "")
        if not nome or nome.startswith(".") or len(nome) > 40:
            return None
        caminho = os.path.join(self.midia_dir, nome)
        return caminho if os.path.isfile(caminho) else None

    def parente_pode_ver(self, parente_id: int, nome: str) -> bool:
        return bool(self.db.consultar_um(
            "SELECT id FROM mensagens_familia WHERE parente_id = ? AND caminho_midia = ?;",
            (parente_id, URL_MIDIA + os.path.basename(nome or "")),
        ))

    def _recados_na_ultima_hora(self, parente_id: int, direcao: str) -> int:
        linha = self.db.consultar_um(
            "SELECT COUNT(*) AS n FROM mensagens_familia WHERE parente_id = ? AND direcao = ? "
            "AND data_envio >= datetime('now', '-1 hour');",
            (parente_id, direcao),
        )
        return int((linha or {}).get("n") or 0)

    def enviar_recado(self, parente: Dict[str, Any], tipo: str, texto: str = "", dados: bytes = b"") -> Dict[str, Any]:
        """Recado do parente para a criança: chega direto, sem esperar os pais."""
        if self._recados_na_ultima_hora(parente["id"], "para_crianca") >= RECADOS_POR_HORA:
            return {"ok": False, "erro": "Muitos recados em pouco tempo. Espere um pouquinho."}
        texto = (texto or "").strip()[:LIMITE_TEXTO]
        caminho = ""
        if tipo == "texto":
            if not texto:
                return {"ok": False, "erro": "Escreva o recado."}
        elif tipo in ("audio", "video", "foto"):
            try:
                tipo, caminho = self._salvar_arquivo(dados, tipo)
            except ValueError as e:
                return {"ok": False, "erro": str(e)}
        else:
            return {"ok": False, "erro": "Tipo de recado desconhecido."}
        mid = self.db.executar_escrita(
            "INSERT INTO mensagens_familia (remetente, tipo, conteudo_texto, caminho_midia, status, data_envio, parente_id, direcao) "
            "VALUES (?, ?, ?, ?, 'ENVIADA', CURRENT_TIMESTAMP, ?, 'para_crianca');",
            (parente["nome_exibicao"], tipo, criptografar_texto_aes256(texto, aad=AAD_TEXTO) if texto else "",
             caminho, parente["id"]),
        )
        nomes = {"texto": "um recado escrito", "audio": "um áudio", "video": "um vídeo", "foto": "uma foto"}
        self._evento("FAMILIA", f"{parente['emoji']} Recado de {parente['nome_exibicao']}",
                     f"{parente['nome_exibicao']} mandou {nomes.get(tipo, 'um recado')} para a criança.")
        self._limpar_antigos()
        return {"ok": True, "id": int(mid or 0), "tipo": tipo}

    def resposta_da_crianca(self, parente_id: int, dados: bytes, remetente: str) -> Dict[str, Any]:
        perfil = self.perfil(parente_id)
        if not perfil or perfil["bloqueado"]:
            return {"ok": False, "erro": "Essa pessoa não está mais na lista da família."}
        if self._recados_na_ultima_hora(parente_id, "da_crianca") >= RECADOS_POR_HORA:
            return {"ok": False, "erro": "Muitas respostas em pouco tempo."}
        try:
            tipo, caminho = self._salvar_arquivo(dados, "audio")
        except ValueError as e:
            return {"ok": False, "erro": str(e)}
        mid = self.db.executar_escrita(
            "INSERT INTO mensagens_familia (remetente, tipo, conteudo_texto, caminho_midia, status, data_envio, parente_id, direcao) "
            "VALUES (?, ?, '', ?, 'ENVIADA', CURRENT_TIMESTAMP, ?, 'da_crianca');",
            (remetente, tipo, caminho, parente_id),
        )
        return {"ok": True, "id": int(mid or 0)}

    def _formatar(self, m: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "id": int(m["id"]),
            "parente_id": m.get("parente_id"),
            "remetente": m.get("remetente") or "",
            "direcao": m.get("direcao") or "para_crianca",
            "tipo": m.get("tipo") or "texto",
            "texto": descriptografar_texto_aes256(m.get("conteudo_texto") or "", aad=AAD_TEXTO),
            "midia": m.get("caminho_midia") or "",
            "status": m.get("status") or "ENVIADA",
            "visto": (m.get("status") or "") == "ABERTA",
            "enviado_em": m.get("data_envio"),
            "visto_em": m.get("data_abertura"),
        }

    def conversa(self, parente_id: int, limite: int = 60) -> List[Dict[str, Any]]:
        linhas = self.db.consultar_todos(
            "SELECT * FROM mensagens_familia WHERE parente_id = ? ORDER BY id DESC LIMIT ?;",
            (parente_id, max(1, min(int(limite), 200))),
        )
        return [self._formatar(m) for m in reversed(linhas)]

    def recados_para_crianca(self) -> Dict[str, Any]:
        """Tela da criança: cada pessoa da família com os recados dela (e quantos ainda não viu)."""
        pessoas: Dict[str, Dict[str, Any]] = {}
        for p in self.listar_parentes():
            if not p["bloqueado"]:
                pessoas[f"p{p['id']}"] = {"chave": f"p{p['id']}", "parente_id": p["id"], "nome": p["nome_exibicao"],
                                          "emoji": p["emoji"], "recados": [], "novos": 0}
        linhas = self.db.consultar_todos("SELECT * FROM mensagens_familia ORDER BY id DESC LIMIT 300;")
        for m in reversed(linhas):
            r = self._formatar(m)
            pid = r["parente_id"]
            if pid:
                chave = f"p{pid}"
                if chave not in pessoas:
                    continue  # parente bloqueado ou apagado: some da tela da criança
            else:
                if r["direcao"] != "para_crianca":
                    continue
                chave = "pais:" + (r["remetente"] or "Papai")
                pessoas.setdefault(chave, {"chave": chave, "parente_id": None, "nome": r["remetente"] or "Papai",
                                           "emoji": "💌", "recados": [], "novos": 0})
            pessoas[chave]["recados"].append(r)
            if r["direcao"] == "para_crianca" and not r["visto"]:
                pessoas[chave]["novos"] += 1
        lista = [p for p in pessoas.values() if p["recados"] or p["parente_id"]]
        lista.sort(key=lambda p: (-(p["novos"] > 0), -(p["recados"][-1]["id"] if p["recados"] else 0)))
        return {"pessoas": lista, "novos": sum(p["novos"] for p in lista)}

    def marcar_respostas_ouvidas(self, parente_id: int) -> None:
        self.db.executar_escrita(
            "UPDATE mensagens_familia SET status = 'ABERTA', data_abertura = COALESCE(data_abertura, CURRENT_TIMESTAMP) "
            "WHERE parente_id = ? AND direcao = 'da_crianca' AND status != 'ABERTA';",
            (parente_id,),
        )

    def apagar_recado(self, msg_id: int) -> bool:
        m = self.db.consultar_um("SELECT caminho_midia FROM mensagens_familia WHERE id = ?;", (msg_id,))
        if not m:
            return False
        self._apagar_arquivo(m.get("caminho_midia") or "")
        self.db.executar_escrita("DELETE FROM mensagens_familia WHERE id = ?;", (msg_id,))
        return True

    def _apagar_arquivo(self, url: str) -> None:
        if url.startswith(URL_MIDIA):
            caminho = self.caminho_arquivo(url[len(URL_MIDIA):])
            if caminho:
                try:
                    os.remove(caminho)
                except OSError:
                    pass

    def _limpar_antigos(self, manter: int = 400) -> None:
        """Guarda os 400 recados mais novos dos parentes; os mais velhos (e os arquivos deles) saem."""
        try:
            velhos = self.db.consultar_todos(
                "SELECT id, caminho_midia FROM mensagens_familia WHERE parente_id IS NOT NULL "
                "ORDER BY id DESC LIMIT -1 OFFSET ?;", (manter,)
            )
            for m in velhos:
                self._apagar_arquivo(m.get("caminho_midia") or "")
                self.db.executar_escrita("DELETE FROM mensagens_familia WHERE id = ?;", (m["id"],))
        except Exception:
            pass

    # ------------------------------------------------------------------ chamadas
    def _evento(self, tipo: str, titulo: str, mensagem: str) -> None:
        if self.ao_registrar_evento:
            try:
                self.ao_registrar_evento(tipo, titulo, mensagem)
            except Exception:
                pass

    def _encerrar(self, c: Dict[str, Any], motivo: str) -> None:
        if c["estado"] == "encerrada":
            return
        atendida = c.get("atendida_em")
        c["estado"] = "encerrada"
        c["motivo"] = motivo
        c["fim"] = time.time()
        tipo = "vídeo" if c["tipo"] == "video" else "voz"
        if atendida:
            minutos = max(1, round((c["fim"] - atendida) / 60))
            texto = f"Chamada de {tipo} com {c['nome']}: {minutos} min."
        else:
            textos = {"sem_resposta": "ninguém atendeu", "recusada": "a criança não atendeu agora",
                      "desligou_parente": "desistiu antes de atender", "pais_desligaram": "chamadas desligadas pelos pais"}
            texto = f"{c['nome']} ligou ({tipo}): {textos.get(motivo, motivo)}."
        self._evento("CHAMADA", f"{c['emoji']} Chamada da família", texto)

    def _atualizar_relogio(self) -> Optional[Dict[str, Any]]:
        c = self._chamada
        if not c:
            return None
        agora = time.time()
        if c["estado"] == "tocando" and agora - c["criado"] > TEMPO_TOCANDO:
            self._encerrar(c, "sem_resposta")
        elif c["estado"] == "em_andamento":
            if agora - c["visto_crianca"] > SEM_SINAL_EM_CHAMADA:
                self._encerrar(c, "caiu_crianca")
            elif agora - c["visto_parente"] > SEM_SINAL_EM_CHAMADA:
                self._encerrar(c, "caiu_parente")
        if c["estado"] == "encerrada" and agora - c["fim"] > GUARDAR_CHAMADA_ENCERRADA:
            self._chamada = None
            return None
        return c

    def ligar(self, parente: Dict[str, Any], tipo: str, oferta: str) -> Dict[str, Any]:
        """O parente liga (só o parente liga; a criança nunca liga para ninguém)."""
        if not self.chamadas_ligadas():
            return {"ok": False, "erro": "Os pais desligaram as chamadas por agora. Mande um recado!"}
        if tipo not in ("voz", "video"):
            return {"ok": False, "erro": "Tipo de chamada inválido."}
        if not oferta or len(oferta) > LIMITE_SDP or "v=0" not in oferta:
            return {"ok": False, "erro": "Seu aparelho não conseguiu preparar a chamada. Tente de novo."}
        with self._lock:
            c = self._atualizar_relogio()
            if c and c["estado"] in ("tocando", "em_andamento"):
                return {"ok": False, "erro": "A criança já está numa chamada. Tente daqui a pouco."}
            agora = time.time()
            self._chamada = {
                "id": secrets.token_hex(8), "parente_id": parente["id"], "nome": parente["nome_exibicao"],
                "emoji": parente["emoji"], "tipo": tipo, "oferta": oferta, "resposta": "", "estado": "tocando",
                "criado": agora, "atendida_em": None, "fim": None, "motivo": "",
                "visto_crianca": agora, "visto_parente": agora,
            }
            c = dict(self._chamada)
        if self.ao_tocar:
            try:
                self.ao_tocar(c)
            except Exception:
                pass
        return {"ok": True, "id": c["id"]}

    def estado_para_parente(self, parente_id: int, chamada_id: str) -> Dict[str, Any]:
        with self._lock:
            c = self._atualizar_relogio()
            if not c or c["id"] != chamada_id or c["parente_id"] != parente_id:
                return {"ok": False, "estado": "encerrada", "motivo": "nao_encontrada"}
            c["visto_parente"] = time.time()
            return {"ok": True, "estado": c["estado"], "motivo": c["motivo"], "resposta": c["resposta"]}

    def estado_para_crianca(self) -> Dict[str, Any]:
        with self._lock:
            c = self._atualizar_relogio()
            if not c:
                return {"ok": True, "chamada": None}
            c["visto_crianca"] = time.time()
            publico = {k: c[k] for k in ("id", "nome", "emoji", "tipo", "estado", "motivo")}
            if c["estado"] == "tocando":
                publico["oferta"] = c["oferta"]
            return {"ok": True, "chamada": publico}

    def atender(self, chamada_id: str, resposta: str) -> Dict[str, Any]:
        if not resposta or len(resposta) > LIMITE_SDP or "v=0" not in resposta:
            return {"ok": False, "erro": "Não deu para atender (resposta inválida)."}
        with self._lock:
            c = self._atualizar_relogio()
            if not c or c["id"] != chamada_id or c["estado"] != "tocando":
                return {"ok": False, "erro": "Essa chamada já acabou."}
            c["resposta"] = resposta
            c["estado"] = "em_andamento"
            c["atendida_em"] = time.time()
            c["visto_crianca"] = c["visto_parente"] = time.time()
            return {"ok": True}

    def desligar(self, chamada_id: str, quem: str, parente_id: Optional[int] = None) -> Dict[str, Any]:
        with self._lock:
            c = self._atualizar_relogio()
            if not c or c["id"] != chamada_id or (parente_id is not None and c["parente_id"] != parente_id):
                return {"ok": True}
            if quem == "crianca":
                self._encerrar(c, "recusada" if c["estado"] == "tocando" else "desligou_crianca")
            else:
                self._encerrar(c, "desligou_parente")
            return {"ok": True}

    # ------------------------------------------------------------------ painel
    def resumo_pais(self) -> Dict[str, Any]:
        cfg = self._ler_config()
        chave = self.chave_atual()
        with self._lock:
            c = self._atualizar_relogio()
            chamada = {k: c[k] for k in ("nome", "tipo", "estado")} if c and c["estado"] != "encerrada" else None
        return {
            "ok": True,
            "chave": formatar_chave(chave) if chave else "",
            "chave_criada_em": cfg.get("chave_criada_em"),
            "chamadas_ligadas": self.chamadas_ligadas(),
            "parentes": self.listar_parentes(),
            "chamada_agora": chamada,
            "parentescos": [{"id": k, "rotulo": r, "emoji": e} for k, r, e in PARENTESCOS],
        }


familia = FamiliaDeLonge()

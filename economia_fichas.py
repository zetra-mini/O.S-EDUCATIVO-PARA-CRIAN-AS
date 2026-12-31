"""
Módulo de Economia de Fichas (Token Economy) & Pote do Tesouro Real para a criança.
Gerencia moedas, estrelas, histórico paginado (com gerador yield) e resgate de privilégios reais.
"""

import re
import secrets
import threading
from typing import Any, Dict, Generator, List, Optional
from banco_dados import db
from registro_falhas import falha_ignorada

_FICHAS_LOCK = threading.RLock()


class TokenEconomyManager:
    """Gerencia a economia de fichas e recompensas do mundo real e virtual."""

    def __init__(self, database=db):
        # Ganchos do tempo de tela (definidos pelo servidor): {'pode': f(alvo, min) -> (bool, msg), 'aplicar': f(alvo, min)}
        self.tempo_tela = None
        self.db = database
        self._lock = _FICHAS_LOCK

    def obter_status_pote(self) -> Dict[str, Any]:
        """Retorna saldo de fichas, total acumulado e estrelas."""
        res = self.db.consultar_um("SELECT saldo, total_acumulado, estrelas FROM pote_fichas WHERE id = 1;")
        if res:
            return {
                "saldo": int(res["saldo"]),
                "total_acumulado": int(res["total_acumulado"]),
                "estrelas": int(res["estrelas"]),
            }
        return {"saldo": 0, "total_acumulado": 0, "estrelas": 0}

    def obter_saldo(self) -> int:
        """Retorna diretamente o saldo numérico atual de moedas."""
        return int(self.obter_status_pote().get("saldo", 0))

    def pode_creditar_categoria(self, categoria: str, limite_diario: int = 4) -> bool:
        """Verifica se a categoria atingiu o limite diário de recompensas para valorizar as conquistas."""
        cat_norm = categoria.upper()
        if cat_norm in ("MISSAO", "LEITURA", "LOJA", "CONQUISTA"):
            return True
        try:
            sql = """
                SELECT COUNT(*) as total FROM transacoes_fichas
                WHERE tipo = 'GANHO' AND categoria = ? AND date(data_hora) = date('now', 'localtime');
            """
            row = self.db.consultar_um(sql, (cat_norm,))
            if row and int(row.get("total", 0)) >= limite_diario:
                return False
        except Exception:
            falha_ignorada()
        return True

    def creditar_fichas(self, quantidade: int, motivo: str, categoria: str = "ROTINA") -> Dict[str, Any]:
        """Credita fichas na conta da criança com limite pedagógico para controle de dopamina."""
        if quantidade <= 0:
            return self.obter_status_pote()

        cat = categoria.upper()
        # Limites diários pedagógicos: previne spam de cliques e estimula esforço real
        limites = {
            "ALIMENTO": 3,
            "ROTINA": 4,
            "PET": 3,
            "JOGO": 8,
            "RECADO": 5,
        }
        with self._lock:
            if cat in limites and not self.pode_creditar_categoria(cat, limites[cat]):
                return self.obter_status_pote()

            # Atualiza saldo e total acumulado
            self.db.executar_escrita(
                """
                UPDATE pote_fichas
                SET saldo = saldo + ?, total_acumulado = total_acumulado + ?, atualizado_em = CURRENT_TIMESTAMP
                WHERE id = 1;
                """,
                (quantidade, quantidade),
            )

            # Registra transação no histórico
            self.db.executar_escrita(
                """
                INSERT INTO transacoes_fichas (quantidade, tipo, categoria, descricao)
                VALUES (?, 'GANHO', ?, ?);
                """,
                (quantidade, cat, motivo),
            )

            return self.obter_status_pote()

    def creditar_estrela(self, quantidade: int = 1) -> int:
        """Adiciona estrelas por conquistas cognitivas/leitura."""
        self.db.executar_escrita(
            "UPDATE pote_fichas SET estrelas = estrelas + ? WHERE id = 1;",
            (quantidade,),
        )
        status = self.obter_status_pote()
        return status["estrelas"]

    def debitar_fichas(self, quantidade: int, motivo: str) -> bool:
        """Debita fichas caso o saldo seja suficiente, protegido contra corrida."""
        if quantidade <= 0:
            return False
        with self._lock:
            status = self.obter_status_pote()
            antes = int(status.get("saldo", 0))
            if antes < quantidade:
                return False

            self.db.executar_escrita(
                """
                UPDATE pote_fichas
                SET saldo = saldo - ?, atualizado_em = CURRENT_TIMESTAMP
                WHERE id = 1 AND saldo >= ?;
                """,
                (quantidade, quantidade),
            )

            depois = int(self.obter_status_pote().get("saldo", 0))
            if depois > antes - quantidade:
                return False

            self.db.executar_escrita(
                """
                INSERT INTO transacoes_fichas (quantidade, tipo, categoria, descricao)
                VALUES (?, 'RESGATE', 'LOJA', ?);
                """,
                (quantidade, motivo),
            )
            return True

    def listar_recompensas_loja(self) -> List[Dict[str, Any]]:
        """Retorna todos os itens disponíveis na Loja do Tesouro Real."""
        return self.db.consultar_todos(
            "SELECT id, titulo, descricao, custo_fichas, tipo, icone, vezes_resgatado, imagem, surpresa, uma_vez, tempo_minutos, tempo_alvo "
            "FROM recompensas_loja WHERE disponivel = 1 ORDER BY custo_fichas ASC;"
        )

    # ------------------------------------------------------------------
    # Produtos cadastrados pelos pais (Painel dos Pais → Loja do Filho)
    # ------------------------------------------------------------------
    LIMITE_IMAGEM = 400_000  # data URL de foto já reduzida no celular dos pais (~300 KB)

    def listar_produtos_admin(self) -> List[Dict[str, Any]]:
        """Todos os produtos (inclusive escondidos) para os pais gerenciarem."""
        return self.db.consultar_todos(
            "SELECT id, titulo, descricao, custo_fichas, tipo, icone, disponivel, vezes_resgatado, imagem, link, surpresa, uma_vez, dos_pais, tempo_minutos, tempo_alvo "
            "FROM recompensas_loja ORDER BY disponivel DESC, custo_fichas ASC;"
        )

    @staticmethod
    def _validar_produto(dados: Dict[str, Any]) -> Dict[str, Any]:
        titulo = str(dados.get("titulo") or "").strip()
        if not 1 <= len(titulo) <= 60:
            raise ValueError("O nome do produto precisa ter de 1 a 60 letras.")
        try:
            custo = int(dados.get("custo_fichas"))
        except (TypeError, ValueError):
            raise ValueError("O preço precisa ser um número de moedas.")
        if not 1 <= custo <= 9999:
            raise ValueError("O preço precisa ficar entre 1 e 9999 moedas.")
        icone = str(dados.get("icone") or "🎁").strip()[:8] or "🎁"
        descricao = str(dados.get("descricao") or "").strip()[:200]
        imagem = str(dados.get("imagem") or "").strip()
        if imagem and (not re.match(r"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$", imagem) or len(imagem) > TokenEconomyManager.LIMITE_IMAGEM):
            raise ValueError("A foto precisa ser JPG, PNG ou WEBP e não pode ser muito grande.")
        link = str(dados.get("link") or "").strip()[:300]
        if link and not re.match(r"^https?://", link, re.I):
            raise ValueError("O link precisa começar com http:// ou https://")
        try:
            tempo_minutos = int(dados.get("tempo_minutos") or 0)
        except (TypeError, ValueError):
            raise ValueError("Os minutos de tela precisam ser um número.")
        tempo_alvo = str(dados.get("tempo_alvo") or "").strip()
        if tempo_minutos:
            if not 5 <= tempo_minutos <= 60:
                raise ValueError("O tempo de tela precisa ficar entre 5 e 60 minutos.")
            if tempo_alvo != "desenhos" and not re.match(r"^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$", tempo_alvo):
                raise ValueError("Escolha onde o tempo vale: Desenhos ou um app liberado.")
        else:
            tempo_alvo = ""
        return {
            "tempo_minutos": tempo_minutos, "tempo_alvo": tempo_alvo,
            "titulo": titulo, "custo_fichas": custo, "icone": icone, "descricao": descricao,
            "imagem": imagem, "link": link,
            "surpresa": 1 if dados.get("surpresa") else 0,
            "uma_vez": 1 if dados.get("uma_vez") else 0,
            "disponivel": 0 if dados.get("disponivel") in (0, False, "0") else 1,
        }

    def salvar_produto(self, dados: Dict[str, Any]) -> Dict[str, Any]:
        """Cria (sem id) ou atualiza (com id) um produto da loja."""
        try:
            p = self._validar_produto(dados or {})
        except ValueError as e:
            return {"sucesso": False, "mensagem": str(e)}
        item_id = str((dados or {}).get("id") or "").strip()
        if item_id:
            if not self.db.consultar_um("SELECT id FROM recompensas_loja WHERE id = ?;", (item_id,)):
                return {"sucesso": False, "mensagem": "Produto não encontrado."}
            self.db.executar_escrita(
                "UPDATE recompensas_loja SET titulo = ?, descricao = ?, custo_fichas = ?, icone = ?, imagem = ?, link = ?, "
                "surpresa = ?, uma_vez = ?, disponivel = ?, tempo_minutos = ?, tempo_alvo = ? WHERE id = ?;",
                (p["titulo"], p["descricao"], p["custo_fichas"], p["icone"], p["imagem"], p["link"],
                 p["surpresa"], p["uma_vez"], p["disponivel"], p["tempo_minutos"], p["tempo_alvo"], item_id),
            )
            return {"sucesso": True, "mensagem": f"Produto '{p['titulo']}' atualizado!", "id": item_id}
        item_id = "pais_" + secrets.token_hex(6)
        self.db.executar_escrita(
            "INSERT INTO recompensas_loja (id, titulo, descricao, custo_fichas, tipo, icone, disponivel, imagem, link, surpresa, uma_vez, dos_pais, criado_em, tempo_minutos, tempo_alvo) "
            "VALUES (?, ?, ?, ?, 'REAL', ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, ?, ?);",
            (item_id, p["titulo"], p["descricao"], p["custo_fichas"], p["icone"], p["disponivel"],
             p["imagem"], p["link"], p["surpresa"], p["uma_vez"], p["tempo_minutos"], p["tempo_alvo"]),
        )
        return {"sucesso": True, "mensagem": f"Produto '{p['titulo']}' cadastrado na loja!", "id": item_id}

    def definir_disponivel(self, item_id: str, disponivel: bool) -> Dict[str, Any]:
        if not self.db.consultar_um("SELECT id FROM recompensas_loja WHERE id = ?;", (item_id,)):
            return {"sucesso": False, "mensagem": "Produto não encontrado."}
        self.db.executar_escrita("UPDATE recompensas_loja SET disponivel = ? WHERE id = ?;", (1 if disponivel else 0, item_id))
        return {"sucesso": True, "mensagem": "Produto aparecendo na loja!" if disponivel else "Produto escondido da loja."}

    def remover_produto(self, item_id: str) -> Dict[str, Any]:
        """Apaga o produto. Os pedidos antigos continuam no histórico (guardam nome e ícone)."""
        item = self.db.consultar_um("SELECT id, titulo FROM recompensas_loja WHERE id = ?;", (item_id,))
        if not item:
            return {"sucesso": False, "mensagem": "Produto não encontrado."}
        self.db.executar_escrita("DELETE FROM recompensas_loja WHERE id = ?;", (item_id,))
        return {"sucesso": True, "mensagem": f"Produto '{item['titulo']}' apagado."}

    def resgatar_recompensa(self, item_id: str) -> Dict[str, Any]:
        """Resgata uma recompensa real ou virtual gastando fichas do pote."""
        with self._lock:
            item = self.db.consultar_um(
                "SELECT id, titulo, custo_fichas, tipo, icone, uma_vez, surpresa, imagem, tempo_minutos, tempo_alvo FROM recompensas_loja WHERE id = ? AND disponivel = 1;",
                (item_id,),
            )
            if not item:
                return {"sucesso": False, "mensagem": "Item de recompensa não encontrado."}

            # Tempo de tela: confere ANTES de cobrar se ainda cabe tempo extra hoje
            tempo_min = int(item.get("tempo_minutos") or 0)
            if tempo_min:
                if not self.tempo_tela:
                    return {"sucesso": False, "mensagem": "O tempo de tela não está disponível agora."}
                pode, motivo = self.tempo_tela["pode"](item["tempo_alvo"], tempo_min)
                if not pode:
                    return {"sucesso": False, "mensagem": motivo, "motivo": "tempo_limite"}

            custo = int(item["custo_fichas"])
            if not self.debitar_fichas(custo, f"Resgate: {item['titulo']}"):
                return {
                    "sucesso": False,
                    "mensagem": f"Fichas insuficientes! Você precisa de {custo} moedas no Pote do Tesouro.",
                }

            # "Só uma vez": depois de comprado, o produto sai da loja
            self.db.executar_escrita(
                "UPDATE recompensas_loja SET vezes_resgatado = vezes_resgatado + 1, "
                "disponivel = CASE WHEN uma_vez = 1 THEN 0 ELSE disponivel END WHERE id = ?;",
                (item_id,),
            )

            # Tempo de tela entra na hora (não precisa os pais entregarem)
            if tempo_min:
                self.tempo_tela["aplicar"](item["tempo_alvo"], tempo_min)
            # Registra resgate na tabela para acompanhamento dos pais
            self.db.executar_escrita(
                """
                INSERT INTO resgates_familia (item_id, titulo, icone, custo_fichas, status, solicitado_em, entregue_em)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CASE WHEN ? THEN CURRENT_TIMESTAMP ELSE NULL END);
                """,
                (item["id"], item["titulo"], item["icone"], custo, "ENTREGUE" if tempo_min else "PENDENTE", 1 if tempo_min else 0),
            )

            novo_status = self.obter_status_pote()
        return {
            "sucesso": True,
            "mensagem": f"Parabéns, Estrela! Você resgatou '{item['titulo']}'!",
            "item": dict(item),
            "saldo_restante": novo_status["saldo"],
        }

    def listar_resgates_familia(self, status: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retorna histórico de resgates de privilégios reais para os pais acompanharem."""
        # A foto vem do produto (se ele ainda existir); o pedido guarda nome e ícone para sempre
        base = (
            "SELECT r.id, r.item_id, r.titulo, r.icone, r.custo_fichas, r.status, r.solicitado_em, r.entregue_em, "
            "COALESCE(l.imagem, '') AS imagem FROM resgates_familia r LEFT JOIN recompensas_loja l ON l.id = r.item_id"
        )
        if status:
            return self.db.consultar_todos(base + " WHERE r.status = ? ORDER BY r.id DESC;", (status,))
        return self.db.consultar_todos(base + " ORDER BY r.id DESC;")

    def marcar_resgate_entregue(self, resgate_id: int) -> Dict[str, Any]:
        """Permite aos pais confirmarem no painel que o privilégio real foi concedido à criança."""
        res = self.db.consultar_um("SELECT id, titulo FROM resgates_familia WHERE id = ?;", (resgate_id,))
        if not res:
            return {"sucesso": False, "mensagem": "Resgate não encontrado."}

        self.db.executar_escrita(
            "UPDATE resgates_familia SET status = 'ENTREGUE', entregue_em = CURRENT_TIMESTAMP WHERE id = ?;",
            (resgate_id,),
        )
        return {"sucesso": True, "mensagem": f"Recompensa '{res['titulo']}' marcada como entregue!"}

    def listar_historico_paginado(self, limite: int = 10, pagina: int = 0) -> List[Dict[str, Any]]:
        """
        Retorna transações com paginação estrita.
        Consome via gerador para evitar qualquer acúmulo desnecessário de objetos na memória RAM.
        """
        offset = pagina * limite
        sql = "SELECT id, quantidade, tipo, categoria, descricao, data_hora FROM transacoes_fichas ORDER BY id DESC"
        gerador = self.db.consultar_gerador(sql, limit=limite, offset=offset)
        return list(gerador)


# Instância singleton da Economia de Fichas
token_mgr = TokenEconomyManager()

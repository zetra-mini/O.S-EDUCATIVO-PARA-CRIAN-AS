"""
Módulo do Mascote Virtual (Pou / B-bot Nobi) para a criança.
Porta a lógica matemática de necessidades do repositório POUPY para a API assíncrona Web:
- 4 Barras de estado (0 a 100%): Higiene, Alimentação, Diversão e Energia.
- Decaimento suave com o tempo.
- Expressões visuais baseadas no estado das barras.
- Mecânica do Abajur (Hora de Dormir) para controle carinhoso de sono e transição sem atrito.
- Carinho ao clicar/segurar.
- Persistência no SQLite em modo WAL.
"""

import time
from typing import Any, Dict, List, Optional
from banco_dados import db
from economia_fichas import token_mgr


class JarvisPetManager:
    """Gerenciador do estado do bichinho virtual de Nobi."""

    # Taxa de decaimento por minuto para cada necessidade
    DECAY_RATE_PER_MINUTE = 0.45  # ~5 pontos a cada ~11 minutos

    def __init__(self, database=db):
        self.db = database

    def obter_status(self) -> Dict[str, Any]:
        """Calcula decaimento de necessidades pelo tempo decorrido e retorna o estado atual."""
        row = self.db.consultar_um(
            "SELECT higiene, alimentacao, diversao, energia, felicidade, estado_animacao, acessorio_atual, modo_dormir, ultimo_decaimento FROM bixinho_status WHERE id = 1;"
        )
        if not row:
            return {
                "higiene": 100.0,
                "alimentacao": 100.0,
                "diversao": 100.0,
                "energia": 100.0,
                "felicidade": 100.0,
                "humor": "FELIZ",
                "modo_dormir": False,
                "acessorio": None,
                "acessorios": [],
            }

        now = time.time()
        ultimo = float(row["ultimo_decaimento"] or 0)
        higiene = float(row["higiene"])
        alimentacao = float(row["alimentacao"])
        diversao = float(row["diversao"])
        energia = float(row["energia"])
        modo_dormir = bool(row["modo_dormir"])

        # Se passou tempo significativo desde o último decaimento (mínimo 10 segundos)
        if ultimo > 0 and (now - ultimo) >= 10:
            minutos = (now - ultimo) / 60.0
            decaimento = minutos * self.DECAY_RATE_PER_MINUTE

            # Se não estiver dormindo, decai normalmente
            if not modo_dormir:
                higiene = max(10.0, higiene - decaimento)
                alimentacao = max(10.0, alimentacao - decaimento)
                diversao = max(10.0, diversao - decaimento)
                energia = max(10.0, energia - (decaimento * 0.8))
            else:
                # Quando dorme, regenera energia e decaimento de fome é bem menor
                energia = min(100.0, energia + (minutos * 2.0))
                alimentacao = max(10.0, alimentacao - (decaimento * 0.2))

            felicidade = (higiene + alimentacao + diversao + energia) / 4.0

            # Salva atualização suave no SQLite Single-Writer
            self.db.executar_escrita(
                """
                UPDATE bixinho_status
                SET higiene = ?, alimentacao = ?, diversao = ?, energia = ?, felicidade = ?, ultimo_decaimento = ?, atualizado_em = CURRENT_TIMESTAMP
                WHERE id = 1;
                """,
                (round(higiene, 1), round(alimentacao, 1), round(diversao, 1), round(energia, 1), round(felicidade, 1), now),
            )
        elif ultimo == 0:
            # Inicializa timestamp de decaimento
            self.db.executar_escrita(
                "UPDATE bixinho_status SET ultimo_decaimento = ? WHERE id = 1;",
                (now,),
            )

        felicidade = (higiene + alimentacao + diversao + energia) / 4.0

        # Determina o humor e carência do mascote
        humor = "FELIZ"
        if modo_dormir or energia < 30.0:
            humor = "SONOLENTO"
        elif higiene < 35.0:
            humor = "SUJINHO"
        elif alimentacao < 35.0:
            humor = "COM_FOME"
        elif diversao < 35.0:
            humor = "ENTEDIADO"
        elif felicidade < 60.0:
            humor = "CARENTE"

        return {
            "higiene": round(higiene, 1),
            "alimentacao": round(alimentacao, 1),
            "diversao": round(diversao, 1),
            "energia": round(energia, 1),
            "felicidade": round(felicidade, 1),
            "humor": humor,
            "modo_dormir": modo_dormir,
            "acessorio": row["acessorio_atual"],
            "acessorios": self.vestindo(),
        }

    def vestindo(self) -> List[str]:
        """Tudo o que Nobi está usando agora: roupas, armadura e quarto (uma peça por lugar do corpo)."""
        linhas = self.db.consultar_todos(
            "SELECT id FROM inventario_acessorios WHERE equipado = 1 AND categoria <> 'comida' ORDER BY custo_fichas ASC, id ASC;"
        )
        return [linha["id"] for linha in linhas]

    def _vestir(self, item_id: str, categoria: str) -> None:
        """Veste o item e guarda só o que estava no mesmo lugar: chapéu novo não tira óculos, capa nem quarto."""
        self.db.executar_escrita(
            "UPDATE inventario_acessorios SET equipado = 0 WHERE categoria = ?;",
            (categoria,),
        )
        self.db.executar_escrita(
            "UPDATE inventario_acessorios SET comprado = 1, equipado = 1 WHERE id = ?;",
            (item_id,),
        )
        self.db.executar_escrita(
            "UPDATE bixinho_status SET acessorio_atual = ? WHERE id = 1;",
            (item_id,),
        )

    def dar_banho(self) -> Dict[str, Any]:
        """Restaura higiene para 100%, dá 1 moeda justa e comemora."""
        current = self.obter_status()
        self.db.executar_escrita(
            """
            UPDATE bixinho_status
            SET higiene = 100.0, ultimo_decaimento = ?
            WHERE id = 1;
            """,
            (time.time(),),
        )
        if current.get("higiene", 100.0) < 90.0:
            token_mgr.creditar_fichas(1, "Banho Limpinho em Nobi", "ROTINA")
        return {
            "sucesso": True,
            "mensagem": "🧼 Circuito limpo e reluzente! A armadura de Nobi está brilhando como nova!",
            "status": self.obter_status(),
        }

    def limpar(self, pontos: int = 35) -> Dict[str, Any]:
        """Aumenta o nível de higiene do mascote pelas missões da rotina."""
        current = self.obter_status()
        nova_hig = min(100.0, current.get("higiene", 80.0) + pontos)
        self.db.executar_escrita(
            """
            UPDATE bixinho_status
            SET higiene = ?, ultimo_decaimento = ?
            WHERE id = 1;
            """,
            (nova_hig, time.time()),
        )
        return {
            "sucesso": True,
            "status": self.obter_status(),
        }

    def alimentar(self, pontos: int = 25, nome_alimento: str = "Fruta Saudável", moedas: int = 0) -> Dict[str, Any]:
        """Alimenta o pet recarregando a bateria (com limite pedagógico de moedas)."""
        current = self.obter_status()
        nova_alim = min(100.0, current["alimentacao"] + pontos)

        self.db.executar_escrita(
            """
            UPDATE bixinho_status
            SET alimentacao = ?, ultimo_decaimento = ?
            WHERE id = 1;
            """,
            (nova_alim, time.time()),
        )
        # Só credita se o mascote realmente precisava de recarga (educação sobre saciedade)
        if moedas > 0 and current["alimentacao"] < 90.0:
            token_mgr.creditar_fichas(min(moedas, 2), f"Alimentou Nobi com {nome_alimento}", "ALIMENTO")

        return {
            "sucesso": True,
            "mensagem": f"🍎 Nhac! Uma delícia de {nome_alimento}! Bateria recarregada e reator brilhando!",
            "status": self.obter_status(),
        }

    def brincar(self, pontos: int = 20, jogo_nome: str = "Desafio Educativo") -> Dict[str, Any]:
        """Aumenta diversão concedendo moeda somente em atividade real."""
        current = self.obter_status()
        nova_div = min(100.0, current["diversao"] + pontos)

        self.db.executar_escrita(
            """
            UPDATE bixinho_status
            SET diversao = ?, ultimo_decaimento = ?
            WHERE id = 1;
            """,
            (nova_div, time.time()),
        )
        if current["diversao"] < 90.0:
            token_mgr.creditar_fichas(1, f"Brincou no jogo: {jogo_nome}", "JOGO")
        return {
            "sucesso": True,
            "mensagem": f"🎮 Bip-bip! Que divertido brincar de {jogo_nome} com você, Estrela!",
            "status": self.obter_status(),
        }

    def fazer_carinho(self) -> Dict[str, Any]:
        """Dispara reação de afeto e coração no mascote."""
        current = self.obter_status()
        nova_div = min(100.0, current["diversao"] + 6.0)
        self.db.executar_escrita(
            "UPDATE bixinho_status SET diversao = ? WHERE id = 1;",
            (nova_div,),
        )
        return {
            "sucesso": True,
            "mensagem": "💙 Nobi adora o seu carinho, Estrela! Reator Arc brilhando forte e feliz!",
            "status": self.obter_status(),
        }

    def alternar_abajur(self, dormir: Optional[bool] = None) -> Dict[str, Any]:
        """Mecânica do Abajur do Sono (Hora de Dormir). `dormir` diz como Nobi fica; sem ele, troca (jeito antigo)."""
        current = self.obter_status()
        novo_dormir = (not current["modo_dormir"]) if dormir is None else bool(dormir)

        self.db.executar_escrita(
            """
            UPDATE bixinho_status
            SET modo_dormir = ?, ultimo_decaimento = ?
            WHERE id = 1;
            """,
            (1 if novo_dormir else 0, time.time()),
        )

        msg = (
            "🌙 *Click!* Luzes apagadas. Nobi entrou em modo de recarga e descanso... Bons sonhos, Estrela!"
            if novo_dormir
            else "☀️ *Click!* Sistemas online! Bom dia, Estrela! Nobi acordou pronto para aprender e brincar!"
        )
        return {
            "sucesso": True,
            "modo_dormir": novo_dormir,
            "mensagem": msg,
            "status": self.obter_status(),
        }

    # ==========================================================================
    # GESTÃO DE ACESSÓRIOS VESTÍVEIS (ARMÁRIO DO Nobi)
    # ==========================================================================

    def listar_acessorios(self) -> Dict[str, Any]:
        """Lista todos os itens vestíveis com status de compra e equipamento."""
        itens = self.db.consultar_todos(
            "SELECT id, nome, descricao, custo_fichas, icone, categoria, comprado, equipado FROM inventario_acessorios ORDER BY custo_fichas ASC;"
        )
        status_pet = self.obter_status()
        return {
            "acessorios": itens,
            "acessorio_atual": status_pet.get("acessorio"),
        }

    def comprar_acessorio(self, item_id: str) -> Dict[str, Any]:
        """Compra um item do armário com moedas do pote e equipa no robô ou alimenta o pet."""
        item = self.db.consultar_um(
            "SELECT id, nome, custo_fichas, categoria, comprado, equipado FROM inventario_acessorios WHERE id = ?;",
            (item_id,),
        )
        if not item:
            return {"sucesso": False, "mensagem": "Item não encontrado."}

        cat = item.get("categoria", "acessorio")

        # Se for comidinha mágica consumível (pode comprar várias vezes para alimentar Nobi)
        if cat == "comida":
            custo = int(item["custo_fichas"])
            if not token_mgr.debitar_fichas(custo, f"Lanche de Nobi: {item['nome']}"):
                saldo = token_mgr.obter_status_pote()["saldo"]
                return {
                    "sucesso": False,
                    "mensagem": f"Você precisa de {custo} moedas para este lanchinho, mas tem {saldo} moedas!",
                }
            self.alimentar(pontos=35, nome_alimento=item["nome"])
            return {
                "sucesso": True,
                "mensagem": f"😋 Humm! Nobi adorou comer o '{item['nome']}'! Bateria e energia recarregadas!",
                "item_id": item_id,
                "tipo": "comida",
                "acessorios": self.vestindo(),
                "saldo": token_mgr.obter_status_pote()["saldo"],
            }

        if item["comprado"]:
            # Já comprado, apenas equipa
            return self.equipar_acessorio(item_id)

        custo = int(item["custo_fichas"])
        if not token_mgr.debitar_fichas(custo, f"Compra Acessório: {item['nome']}"):
            saldo = token_mgr.obter_status_pote()["saldo"]
            return {
                "sucesso": False,
                "mensagem": f"Você precisa de {custo} moedas, mas tem {saldo} moedas no Pote do Tesouro!",
            }

        self._vestir(item_id, cat)

        return {
            "sucesso": True,
            "mensagem": f"🎉 Uau! Você comprou '{item['nome']}' e Nobi já está usando!",
            "item_id": item_id,
            "acessorio_atual": item_id,
            "acessorios": self.vestindo(),
            "saldo": token_mgr.obter_status_pote()["saldo"],
        }

    def equipar_acessorio(self, item_id: str) -> Dict[str, Any]:
        """Equipa um acessório já comprado."""
        item = self.db.consultar_um(
            "SELECT id, nome, categoria, comprado FROM inventario_acessorios WHERE id = ?;",
            (item_id,),
        )
        if not item:
            return {"sucesso": False, "mensagem": "Acessório não encontrado."}
        if not item["comprado"]:
            return {"sucesso": False, "mensagem": f"Você precisa comprar '{item['nome']}' primeiro na loja!"}

        self._vestir(item_id, item["categoria"])

        return {
            "sucesso": True,
            "mensagem": f"✨ Estilo ativado! Nobi agora está usando '{item['nome']}'!",
            "item_id": item_id,
            "acessorio_atual": item_id,
            "acessorios": self.vestindo(),
        }

    def desequipar_acessorio(self, item_id: Optional[str] = None, so_roupa: bool = False) -> Dict[str, Any]:
        """Guarda no armário uma peça (item_id), só as roupas (o quarto continua) ou tudo."""
        if item_id:
            self.db.executar_escrita(
                "UPDATE inventario_acessorios SET equipado = 0 WHERE id = ?;",
                (item_id,),
            )
        elif so_roupa:
            self.db.executar_escrita("UPDATE inventario_acessorios SET equipado = 0 WHERE categoria <> 'tema';")
        else:
            self.db.executar_escrita("UPDATE inventario_acessorios SET equipado = 0;")

        restou = self.vestindo()
        self.db.executar_escrita(
            "UPDATE bixinho_status SET acessorio_atual = ? WHERE id = 1;",
            (restou[-1] if restou else None,),
        )

        return {
            "sucesso": True,
            "mensagem": "👕 Acessório guardado no armário!",
            "acessorio_atual": restou[-1] if restou else None,
            "acessorios": restou,
        }


# Instância global do Mascote
pet_mgr = JarvisPetManager()

"""Denúncia de respostas da IA (política de IA generativa da Google Play)."""
import sqlite3

import denuncias_ia


class BancoMemoria:
    def __init__(self):
        self.c = sqlite3.connect(":memory:", check_same_thread=False)
        self.c.row_factory = sqlite3.Row

    def executar_escrita(self, sql, params=()):
        self.c.execute(sql, params)
        self.c.commit()

    def consultar_todos(self, sql, params=()):
        return [dict(r) for r in self.c.execute(sql, params).fetchall()]

    def consultar_um(self, sql, params=()):
        r = self.c.execute(sql, params).fetchone()
        return dict(r) if r else None


def _novo_banco():
    denuncias_ia._tabela_pronta[0] = False
    return BancoMemoria()


def test_so_guarda_respostas_da_ia_de_verdade():
    rid = denuncias_ia.registrar_resposta("conversa", "O sol é uma estrela!", "gemini")
    assert rid and denuncias_ia.listar_recentes()[0]["texto"] == "O sol é uma estrela!"
    assert denuncias_ia.registrar_resposta("conversa", "Oi!", "offline") is None
    assert denuncias_ia.registrar_resposta("desconhecido", "x", "gemini") is None


def test_denuncia_envia_so_o_texto_da_ia_e_o_motivo():
    banco = _novo_banco()
    rid = denuncias_ia.registrar_resposta("conversa", "Resposta estranha da IA", "gemini")
    enviados = []

    def enviar(den):
        enviados.append(den)
        return True

    res = denuncias_ia.denunciar(rid, "assustador", "  ficou com medo  ", database=banco,
                                 em_segundo_plano=False, enviar=enviar)
    assert res["ok"]
    assert len(enviados) == 1
    assert enviados[0]["conteudo"] == "Resposta estranha da IA"
    assert enviados[0]["motivo"] == "assustador" and enviados[0]["detalhe"] == "ficou com medo"
    assert set(enviados[0]) <= {"id", "origem", "conteudo", "motivo", "detalhe", "criado_em", "enviado", "tentativas"}
    assert denuncias_ia.resumo(banco) == {"total": 1, "enviadas": 1}


def test_sem_internet_fica_pendente_e_reenvia_depois():
    banco = _novo_banco()
    rid = denuncias_ia.registrar_resposta("conversa", "Outra resposta", "gemini")
    denuncias_ia.denunciar(rid, "ofensivo", database=banco, em_segundo_plano=False, enviar=lambda d: False)
    assert denuncias_ia.resumo(banco)["enviadas"] == 0
    assert denuncias_ia.enviar_pendentes(banco, enviar=lambda d: True) == 1
    assert denuncias_ia.resumo(banco)["enviadas"] == 1


def test_motivo_e_item_invalidos():
    banco = _novo_banco()
    rid = denuncias_ia.registrar_resposta("conversa", "Texto", "gemini")
    assert not denuncias_ia.denunciar(rid, "nao_existe", database=banco, em_segundo_plano=False)["ok"]
    assert not denuncias_ia.denunciar(999999, "ofensivo", database=banco, em_segundo_plano=False)["ok"]


def test_e_mail_do_desenvolvedor_e_painel():
    assert denuncias_ia.URL_ENVIO.endswith("/giulersoncaldeiragomes@gmail.com")
    from pathlib import Path

    painel = (Path(__file__).resolve().parents[1] / "templates" / "painel_pais.html").read_text(encoding="utf-8")
    assert "adm-ia-denuncia-card" in painel and "/api/admin/ia/denunciar" in painel

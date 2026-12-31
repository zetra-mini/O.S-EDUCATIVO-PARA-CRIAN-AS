"""Nobi para menino e menina: mascote e cor escolhidos pelos pais, nome neutro e tratamento sem gênero."""
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_hud  # noqa: E402
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
HUD = texto_hud()
PAINEL = (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")
TEMAS = (RAIZ / "static" / "mobile" / "kid_temas.css").read_text(encoding="utf-8")
SHELL = (RAIZ / "static" / "mobile" / "kid_app_shell.js").read_text(encoding="utf-8")


def test_mascotes_no_desenho_e_sem_homem_de_ferro():
    for classe in ("m-gato", "m-dino", "m-unicornio", "m-animal", "m-so-robo"):
        assert f'class="{classe} m-parte"' in HUD or f'class="{classe}"' in HUD or classe in HUD, classe
    # o triângulo do reator do Homem de Ferro saiu do peito
    assert 'points="120,154 127,167 113,167"' not in HUD
    for m in ("gato", "dino", "unicornio"):
        assert f'html[data-mascote="{m}"] #pou-svg .m-so-robo' in TEMAS


def test_quatro_temas_de_cor():
    for t in ("rosa", "roxo", "verde"):
        assert f'html[data-tema="{t}"]' in TEMAS
    assert "--kid-cor: var(--t-cor" in (RAIZ / "static" / "mobile" / "kid_app_shell.css").read_text(encoding="utf-8")
    assert "kid_temas.css" in HUD and "kid_temas.css" in (RAIZ / "static" / "sw.js").read_text(encoding="utf-8")


def test_config_e_painel():
    import jarvis_brain
    assert jarvis_brain.DEFAULT_CONFIG["mascote"] == "robo" and jarvis_brain.DEFAULT_CONFIG["tema_cor"] == "azul"
    srv = (RAIZ / "run_server.py").read_text(encoding="utf-8")
    assert '"mascote",' in srv and '"tema_cor",' in srv and "MASCOTES = (" in srv
    assert 'id="adm-mascote-opcoes"' in PAINEL and 'id="adm-tema-opcoes"' in PAINEL
    assert "mascote: document.getElementById('adm-mascote')" in PAINEL
    assert "function aplicarAparencia" in HUD and "aplicarAparencia(data.config)" in HUD


def test_nome_neutro_e_tratamento_sem_genero():
    import jarvis_brain
    b = jarvis_brain.JarvisBrain.__new__(jarvis_brain.JarvisBrain)
    b.config = dict(jarvis_brain.DEFAULT_CONFIG)
    assert b.name == "Estrela"
    b.config["child_name"] = "Campeão"   # nome-padrão antigo
    assert b.name == "Estrela"
    b.config["child_name"] = "Ana"
    assert b.name == "Ana"
    instr = b._child_system_instruction()
    assert "Nobi" in instr and "sem gênero" in instr and "Mulher-Maravilha" in instr and "Tony" not in instr
    # textos que a criança vê ou ouve
    for arq in [HUD, SHELL, (RAIZ / "static" / "mobile" / "kid_games_mais.js").read_text(encoding="utf-8")]:
        sem_codigo = re.sub(r"[\w.-]*[Jj]arvis[\w.-]*", "", arq)  # ids, funções e arquivos continuam
        assert not re.search(r"(?<![\w-])(JARVIS|Jarvis)(?![\w-])", sem_codigo)
        assert "Campeão" not in arq and "Cinema Stark" not in arq and "Homem de Ferro" not in arq


def test_chamar_por_lumi_ou_jarvis():
    import busca_conhecimento_seguro as bcs
    assert bcs.extrair_termo_busca_ptbr("Oi Nobi, o que é uma girafa?") == "girafa"
    assert bcs.extrair_termo_busca_ptbr("Oi Jarvis, o que é uma girafa?") == "girafa"
    assert bcs.extrair_termo_busca_ptbr("Oi Lumi, o que é uma girafa?") == "girafa"
    assert "(nobi|jarvis|lumi)" in HUD


def test_cuidados_e_acessorios_para_todos():
    assert "CUIDADO_BICHO = { alimentacao: { emoji: '🍎', nome: 'Comer' }, higiene: { emoji: '🛁', nome: 'Banho' } }" in SHELL
    banco = (RAIZ / "banco_dados.py").read_text(encoding="utf-8")
    for item in ("laco_fofo", "tiara_flores", "oculos_coracao"):
        assert f'("{item}",' in banco and f'id="robot-acc-{item}"' in HUD
    # A tela mostra qualquer desenho do que Nobi está usando; não há mais uma segunda lista de itens no JS (era ela que
    # deixava 15 itens à venda sem aparecer). Item por item: tests/test_loja_bichinho.py e tests_e2e/test_loja_bichinho.py.
    assert """querySelectorAll('[id^="robot-acc-"], [data-roupa]')""" in HUD
    assert "UPDATE inventario_acessorios SET nome = ?, descricao = ?" in banco

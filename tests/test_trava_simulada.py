"""A trava do Android rodando de verdade num celular de mentira (tests/simulador_trava.txt).

Os serviços de Acessibilidade e de vigilância são compilados como estão no app; o resto do Android é
simulado. Assim "a criança consegue usar um app sem tempo?" é testado pelo comportamento, sem aparelho.
"""
import shutil
import subprocess
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[1]
JAVA = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
SIMULADOR = Path(__file__).with_name("simulador_trava.txt")
DO_APP = ["LumiKioskAccessibilityService.java", "AppLockMonitorService.java", "VoltaAoLumi.java"]

pytestmark = pytest.mark.skipif(not (shutil.which("javac") and shutil.which("java")),
                                reason="precisa do Java (javac) instalado")


@pytest.fixture(scope="module")
def celular(tmp_path_factory):
    base = tmp_path_factory.mktemp("trava")
    fontes = []
    arquivo, linhas = None, []

    def gravar():
        if arquivo:
            destino = base / "src" / arquivo
            destino.parent.mkdir(parents=True, exist_ok=True)
            destino.write_text("\n".join(linhas), encoding="utf-8")
            fontes.append(str(destino))

    for linha in SIMULADOR.read_text(encoding="utf-8").splitlines():
        if linha.startswith("//== "):
            gravar()
            arquivo, linhas = linha[5:].strip(), []
        else:
            linhas.append(linha)
    gravar()
    fontes += [str(JAVA / nome) for nome in DO_APP]
    saida = base / "classes"
    r = subprocess.run(["javac", "-nowarn", "-encoding", "UTF-8", "-d", str(saida), *fontes],
                       capture_output=True, text=True, timeout=180)
    assert r.returncode == 0, "a simulação não compilou:\n" + r.stderr
    return saida


def _rodar(classes, cenario):
    return subprocess.run(["java", "-cp", str(classes), "sim.Cenarios", cenario],
                          capture_output=True, text=True, timeout=60)


# Com a Acessibilidade e o "Acesso ao uso" ligados (os três passos do Painel)
COMPLETO = ["tempo_acaba_dentro_do_app", "sem_tempo_volta_pelos_apps_abertos", "app_nao_liberado",
            "apps_abertos_nao_cortam_o_desenho", "janela_por_cima_nao_corta_o_desenho",
            "pin_toda_vez", "pin_nao_repete_dentro_das_configuracoes", "pin_fechado_pede_de_novo",
            "balao_de_app_com_icone_nao_corta_o_desenho", "pausa_acaba_ao_voltar",
            # celular que não deixa o Lumi abrir telas quando está em segundo plano (MIUI)
            "tempo_acaba_dentro_do_app_celular_barra", "sem_tempo_volta_pelos_apps_abertos_celular_barra",
            "app_nao_liberado_celular_barra", "tela_do_pin_barrada_celular_barra"]
# Só o passo 3 (Acessibilidade)
SO_ACESSIBILIDADE = ["tempo_acaba_dentro_do_app_celular_barra", "sem_tempo_volta_pelos_apps_abertos",
                     "app_nao_liberado", "apps_abertos_nao_cortam_o_desenho",
                     "janela_por_cima_nao_corta_o_desenho", "pin_toda_vez",
                     "pin_nao_repete_dentro_das_configuracoes", "pin_fechado_pede_de_novo", "pausa_acaba_ao_voltar"]
# Só os passos 1 e 2 (sem travar o botão de apps abertos): o celular deixa o Lumi voltar
SO_ACESSO_AO_USO = ["tempo_acaba_dentro_do_app", "sem_tempo_volta_pelos_apps_abertos", "app_nao_liberado",
                    "pin_toda_vez", "pin_nao_repete_dentro_das_configuracoes", "pausa_acaba_ao_voltar"]

# Botão minimizar, apps abertos e fim do tempo: a criança tem que parar no Lumi (não só sair do app)
COMPLETO += ["minimizar_volta_para_o_lumi", "tempo_acaba_volta_para_o_lumi", "apps_abertos_a_partir_do_lumi",
             "apps_abertos_a_partir_do_lumi_celular_barra", "o_que_o_lumi_abre_fica_aberto",
             "configuracoes_pela_barra_de_avisos", "desenho_nao_e_cortado",
             # Lumi como tela inicial do celular: volta mesmo em celular que barra o resto
             "minimizar_volta_para_o_lumi_celular_barra_lumi_inicio",
             "tempo_acaba_volta_para_o_lumi_celular_barra_lumi_inicio"]
SO_ACESSIBILIDADE += ["minimizar_volta_para_o_lumi", "tempo_acaba_volta_para_o_lumi",
                      "apps_abertos_a_partir_do_lumi_celular_barra", "configuracoes_pela_barra_de_avisos",
                      "tempo_acaba_volta_para_o_lumi_celular_barra_lumi_inicio"]
SO_ACESSO_AO_USO += ["minimizar_volta_para_o_lumi", "tempo_acaba_volta_para_o_lumi", "o_que_o_lumi_abre_fica_aberto",
                     "desenho_nao_e_cortado"]
# Nenhum passo ligado: o próprio Lumi ainda volta no botão minimizar e no fim do tempo (celular que deixa)
SEM_VIGIAS = ["minimizar_volta_para_o_lumi", "tempo_acaba_volta_para_o_lumi", "desenho_nao_e_cortado",
              "ligacao_nao_e_coberta"]
COMPLETO += ["ligacao_nao_e_coberta"]

CENARIOS = (["completo:" + c for c in COMPLETO]
            + ["sem_vigias:" + c for c in SEM_VIGIAS]
            + ["so_acessibilidade:" + c for c in SO_ACESSIBILIDADE]
            + ["so_acesso_ao_uso:" + c for c in SO_ACESSO_AO_USO])


@pytest.mark.parametrize("cenario", CENARIOS)
def test_trava_no_celular_simulado(celular, cenario):
    r = _rodar(celular, cenario)
    assert r.returncode == 0, cenario + ": " + (r.stdout.strip() or r.stderr[-2000:])

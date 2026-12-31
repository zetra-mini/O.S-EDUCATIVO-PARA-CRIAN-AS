"""
O app Android e o servidor Python são escritos em linguagens diferentes e combinam nomes entre si.
Uma troca de marca mudou o nome do cabeçalho só no servidor: a tela de PIN do celular passou a recusar o
PIN certo, e os avisos aos pais pararam. Estes testes leem o nome no código Java e chamam o servidor com ele.
"""
import asyncio
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
import sys as _sys, pathlib as _pl; _sys.path.insert(0, str(_pl.Path(__file__).resolve().parent))
from fontes_hud import texto_principal  # noqa: E402

import pytest
from microdot.test_client import TestClient

import run_server as rs

RAIZ = Path(__file__).resolve().parent.parent
JAVA = RAIZ / "deploy" / "android_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "os"
SEGREDO = "a1" * 32


def _cabecalho_do_app() -> str:
    fonte = (JAVA / "LumiSegredoLocal.java").read_text(encoding="utf-8")
    return re.search(r'CABECALHO = "([^"]+)"', fonte).group(1)


@pytest.fixture
def app_android(monkeypatch):
    """Servidor como dentro do celular: com o segredo que o app entrega ao Python."""
    monkeypatch.setenv("LUMI_LOCAL_SECRET", SEGREDO)
    monkeypatch.setitem(rs.brain.config, "parental_pin", "482913")
    return {_cabecalho_do_app(): SEGREDO}


def _post(rota, corpo, cabecalhos):
    return asyncio.run(TestClient(rs.app).post(rota, body=corpo, headers=dict(cabecalhos)))


def test_tela_de_pin_do_celular_aceita_o_pin_certo(app_android):
    r = _post("/api/admin/pin/validar_local", {"pin": "482913"}, app_android)
    assert r.status_code == 200 and r.json["ok"] is True


def test_partes_nativas_do_app_sao_reconhecidas(app_android):
    aviso = {"tipo": "tentativa", "titulo": "t", "mensagem": "m"}
    for rota, corpo in (("/api/eventos/registrar_local", aviso), ("/api/admin/apps/catalogo_local", {"apps": []})):
        assert _post(rota, corpo, app_android).status_code == 200, rota


def test_outro_aplicativo_do_celular_continua_barrado(app_android):
    assert _post("/api/admin/apps/catalogo_local", {"apps": []}, {}).status_code == 403


def test_traducoes_saem_todas_da_tabela(tmp_path):
    """en.json e es.json são gerados: o que for escrito só neles some na próxima geração."""
    (tmp_path / "scripts").mkdir()
    for nome in ("gerar_dicionarios_i18n.py", "dicionario_extra.txt"):
        shutil.copy2(RAIZ / "scripts" / nome, tmp_path / "scripts" / nome)
    subprocess.run([sys.executable, str(tmp_path / "scripts" / "gerar_dicionarios_i18n.py")], check=True,
                   capture_output=True)
    for idioma in ("en", "es"):
        gerado = json.loads((tmp_path / "static" / "i18n" / f"{idioma}.json").read_text(encoding="utf-8"))
        no_app = json.loads((RAIZ / "static" / "i18n" / f"{idioma}.json").read_text(encoding="utf-8"))
        assert gerado == no_app, f"rode: python3 scripts/gerar_dicionarios_i18n.py ({idioma})"


def _textos_do_java(arquivo: Path):
    """Só o que está entre aspas no código (comentários e nomes de classes ficam de fora)."""
    pedacos = re.findall(r'//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\\n])*"', arquivo.read_text(encoding="utf-8"), re.S)
    return [p for p in pedacos if p.startswith('"') and not p.startswith('"X-')]


def test_apps_android_nao_falam_o_nome_antigo():
    antigo = re.compile(r"(?<![\w\-])(Lumi|JARVIS|Jarvis)(?![\w\-])")
    achados = [f"{f.name}: {t}" for f in RAIZ.glob("deploy/*/app/src/main/java/**/*.java")
               for t in _textos_do_java(f) if antigo.search(t)]
    assert not achados, "\n".join(achados)


def test_assistente_de_permissoes_so_abre_o_android_com_o_pin():
    fonte = (JAVA / "AssistentePermissoesActivity.java").read_text(encoding="utf-8")
    assert "liberarTemporariamente(" not in fonte, "liberar sem PIN deixa a criança nas Configurações"
    assert "onSaveInstanceState(" in fonte and "KEY_ACAO_PENDENTE" in fonte
    acoes = re.findall(r"v -> [^\n;)]+", fonte)
    com_pin = [a for a in acoes if a.startswith("v -> comPin(")]
    outros = [a for a in acoes if not a.startswith("v -> comPin(")]
    assert len(com_pin) == 5 and outros == ["v -> concluir("], acoes
    pin_fonte = (JAVA / "PinLockActivity.java").read_text(encoding="utf-8")
    assert "EXTRA_SO_FECHAR_AO_VOLTAR" in pin_fonte and "onNewIntent(" in pin_fonte


def test_jogo_das_letras_acompanha_o_nome():
    import cognicao_jogos
    fonte = Path(cognicao_jogos.__file__).read_text(encoding="utf-8")
    nome, certa = re.search(r'nome do assistente (\w+)\?", "🤖 Letra (\w)"', fonte).groups()
    assert certa == nome[0].upper()
    palavras = re.search(r"TECH_WORDS_POOL = \[([^\]]+)\]",
                         texto_principal()).group(1)
    for palavra in re.findall(r"'([^']+)'", palavras):
        assert palavra == palavra.upper(), f"{palavra}: o teclado do jogo só tem maiúsculas"


def test_privacidade_e_termos_vao_dentro_do_app_android():
    import pagina_privacidade
    empacota = (RAIZ / "deploy" / "android_app" / "build_apk.sh").read_text(encoding="utf-8")
    copiados = [p for p in re.findall(r'"\$ROOT_DIR"/docs/(\S+)', empacota)]
    for arquivo in pagina_privacidade.ARQUIVOS.values():
        nome = Path(arquivo).name
        assert any(Path(nome).match(padrao) for padrao in copiados), f"{nome} fica de fora do APK"


def test_documentos_citam_o_identificador_atual():
    """O comando do modo dono do aparelho e a política de privacidade precisam citar o pacote que o app usa."""
    atuais = {re.search(r"applicationId [\"']([^\"']+)", (RAIZ / "deploy" / app / "app" / "build.gradle")
                        .read_text(encoding="utf-8")).group(1) for app in ("android_app", "android_pais_app")}
    for doc in (RAIZ / "docs" / "privacidade-lumi-kids.md", RAIZ / "docs" / "privacidade-lumi-pais.md",
                RAIZ / "docs" / "MODO_EMPRESARIAL_REDMI_NOTE_8_PRO.md", RAIZ / "README.md"):
        texto = doc.read_text(encoding="utf-8")
        citados = set(re.findall(r"br\.com\.(?:lumikids|nobikids)\.\w+", texto))
        assert citados <= atuais, f"{doc.name}: {citados - atuais}"


def test_backup_de_outro_aparelho_nao_cria_recados_vazios(tmp_path):
    """O texto é cifrado por aparelho e os arquivos não vão no backup: o que não abre fica de fora."""
    import familia_recados
    from seguranca_aes import criptografar_texto_aes256

    familia = familia_recados.FamiliaDeLonge(config_path=str(tmp_path / "f.json"), midia_dir=str(tmp_path))
    (tmp_path / "tem.m4a").write_bytes(b"x" * 20)
    daqui = criptografar_texto_aes256("oi", aad=familia_recados.AAD_TEXTO)
    de_outro = criptografar_texto_aes256("oi", aad=familia_recados.AAD_TEXTO, key=b"k" * 32)
    abre = familia.recado_ainda_abre
    assert abre({"conteudo_texto": daqui, "caminho_midia": ""})
    assert not abre({"conteudo_texto": de_outro, "caminho_midia": ""})
    assert not abre({"conteudo_texto": "", "caminho_midia": "/familia/midia/sumiu.m4a"})
    assert abre({"conteudo_texto": "", "caminho_midia": "/familia/midia/tem.m4a"})
    assert abre({"conteudo_texto": "", "caminho_midia": ""})
    limpo = familia.preparar_recado_backup({"tipo": "audio", "conteudo_texto": daqui, "caminho_midia": "/familia/midia/sumiu.m4a"})
    assert limpo == {"tipo": "texto", "conteudo_texto": daqui, "caminho_midia": ""}
    assert "e o PIN num arquivo" not in (RAIZ / "templates" / "painel_pais.html").read_text(encoding="utf-8")


def test_rota_importar_backup_filtra_recados_sem_conteudo(tmp_path, monkeypatch, app_android):
    import backup_dados
    import banco_dados
    import familia_recados
    from seguranca_aes import criptografar_texto_aes256

    db_temp = banco_dados.DatabaseManager(str(tmp_path / "teste.db"))
    fam_temp = familia_recados.FamiliaDeLonge(database=db_temp, config_path=str(tmp_path / "f.json"), midia_dir=str(tmp_path))
    monkeypatch.setattr(rs, "db", db_temp)
    monkeypatch.setattr(rs, "familia", fam_temp)
    monkeypatch.setattr(rs.brain, "save_config", lambda: None)

    daqui = criptografar_texto_aes256("oi", aad=familia_recados.AAD_TEXTO)
    de_outro = criptografar_texto_aes256("segredo", aad=familia_recados.AAD_TEXTO, key=b"k" * 32)
    backup = backup_dados.exportar(db_temp.db_path, dict(rs.brain.config), "6.20.0")
    backup["tabelas"]["mensagens_familia"]["linhas"] = [
        {"id": 1, "remetente": "Vovó", "tipo": "texto", "conteudo_texto": de_outro, "caminho_midia": "", "status": "ENVIADA"},
        {"id": 2, "remetente": "Papai", "tipo": "audio", "conteudo_texto": daqui, "caminho_midia": "/familia/midia/sumiu.m4a", "status": "ENVIADA"},
    ]

    r1 = _post("/api/admin/backup/importar", {"backup": backup}, app_android)
    assert r1.status_code == 200 and r1.json["resumo"]["recados_sem_conteudo"] == 1

    r2 = _post("/api/admin/backup/importar", {"backup": backup, "confirmar": True}, app_android)
    assert r2.status_code == 200 and r2.json["ok"] is True
    linhas = db_temp.consultar_todos("SELECT id, tipo, caminho_midia FROM mensagens_familia")
    assert linhas == [{"id": 2, "tipo": "texto", "caminho_midia": ""}]


def test_apagar_tudo_remove_midia_e_config_da_familia(tmp_path, monkeypatch, app_android):
    import banco_dados
    import familia_recados

    db_temp = banco_dados.DatabaseManager(str(tmp_path / "teste.db"))
    midia_dir = tmp_path / "familia_midia"
    midia_dir.mkdir()
    (midia_dir / "foto.jpg").write_bytes(b"jpg")
    cfg_fam = tmp_path / "familia.json"
    cfg_fam.write_text('{"recados_liberados": true}', encoding="utf-8")

    fam_temp = familia_recados.FamiliaDeLonge(database=db_temp, config_path=str(cfg_fam), midia_dir=str(midia_dir))
    monkeypatch.setattr(rs, "db", db_temp)
    monkeypatch.setattr(rs, "familia", fam_temp)
    monkeypatch.setattr(rs.brain, "save_config", lambda: None)

    r = _post("/api/admin/apagar_tudo", {"confirmar": "APAGAR"}, app_android)
    assert r.status_code == 200 and r.json["ok"] is True
    assert not midia_dir.exists() and not cfg_fam.exists()


def test_webview_desabilita_universal_file_access_e_valida_urls():
    main_java = (JAVA / "MainActivity.java").read_text(encoding="utf-8")
    assert "setAllowUniversalAccessFromFileURLs(false)" in main_java
    assert "setAllowFileAccessFromFileURLs(false)" in main_java
    assert "ehUrlInternaPermitida(" in main_java
    pais_java = (RAIZ / "deploy" / "android_pais_app" / "app" / "src" / "main" / "java" / "br" / "com" / "jarviskids" / "pais" / "MainActivity.java").read_text(encoding="utf-8")
    assert "setAllowFileAccess(false)" in pais_java
    assert "setAllowUniversalAccessFromFileURLs(false)" in pais_java
    assert "request.isRedirect()" not in pais_java
    cinema_java = (JAVA / "CinemaService.java").read_text(encoding="utf-8")
    assert 'Idioma.t(this, "Falta 1 minutinho"' in cinema_java


def test_rotas_locais_nao_abrem_para_rede_e_atualizar_nao_finge_sucesso(monkeypatch, tmp_path):
    monkeypatch.setattr(rs, "_requisicao_local_confiavel", lambda req: False)
    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: False)
    for rota, body in (
        ("/volume", {"volume": 50}),
        ("/api/remote/alarme/dispensar", {}),
        ("/api/arte/salvar", {"imagem": "data:image/png;base64,a"}),
    ):
        r = _post(rota, body, {})
        assert r.status_code == 403, rota

    monkeypatch.setattr(rs, "esta_autenticado_admin", lambda req: True)
    monkeypatch.setattr(rs, "BASE_DIR", str(tmp_path))
    r_upd = _post("/api/admin/sistema/atualizar", {}, {})
    assert r_upd.status_code == 501 and r_upd.json["ok"] is False

    import asyncio
    from microdot.test_client import TestClient
    c = TestClient(rs.app)
    r_pais = asyncio.run(c.get("/pais"))
    r_pin = asyncio.run(c.get("/api/admin/pin/status"))
    assert "Access-Control-Allow-Origin" not in r_pais.headers
    assert "Access-Control-Allow-Origin" not in r_pin.headers


def test_executar_escrita_lote_atomico_e_camadas_unicas(tmp_path):
    import sqlite3
    import banco_dados

    db_temp = banco_dados.DatabaseManager(str(tmp_path / "lote.db"))
    db_temp.executar_escrita("CREATE TABLE t_lote (id INTEGER PRIMARY KEY, val TEXT NOT NULL);")
    try:
        db_temp.executar_escrita_lote([
            ("INSERT INTO t_lote (val) VALUES (?);", ("ok",)),
            ("INSERT INTO t_lote (val) VALUES (?);", (None,)),  # viola NOT NULL
        ])
        raise AssertionError("era esperado IntegrityError")
    except sqlite3.IntegrityError:
        pass
    assert db_temp.consultar_todos("SELECT * FROM t_lote;") == []

    camadas = (RAIZ / "static" / "mobile" / "camadas.css").read_text(encoding="utf-8")
    assert "#filtro-noturno-circadiano" in camadas and "#lumi-veu-brilho" in camadas

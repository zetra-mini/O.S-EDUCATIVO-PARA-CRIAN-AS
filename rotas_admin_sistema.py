"""Rotas administrativas de diagnóstico, hardware, missões, planos, galeria e IA de borda (extraído de run_server.py)."""
from datetime import datetime, timedelta
import json
import urllib.request
from typing import Any, Dict

from microdot import Request
from registro_falhas import falha_ignorada


def moedas_txt(n: Any) -> str:
    """'+1 moeda', '+2 moedas'."""
    n = int(n or 0)
    return f"+{n} moeda{'' if n == 1 else 's'}"


def registrar_rotas(rs):
    app = rs.app

    # ==============================================================================
    # DIAGNÓSTICO DO SISTEMA & LOGS DO PAINEL ADM
    # ==============================================================================


    def executar_diagnostico_completo() -> Dict[str, Any]:
        diag = {
            "sqlite": {"status": "OK", "versao": "", "journal_mode": "", "tabelas": 0},
            "memoria": {"ram_mb": 0.0, "status": "Excelente (< 30 MB)"},
            "ia": {"provedor": rs.brain.config.get("active_provider", "offline"), "status": "Disponível"},
            "bateria": rs.obter_nivel_bateria(),
            "clima": rs.weather_mgr.obter_clima_atual(),
            "logs_resumo": {"total_erros_recentes": 0, "total_logs": 0},
            "idiomas": rs.obter_resumo_progresso_idiomas(),
            "criptografia": rs.status_criptografia_aes256(),
        }
        # Checa SQLite
        try:
            row_v = rs.db.consultar_um("SELECT sqlite_version() as v;")
            diag["sqlite"]["versao"] = row_v["v"] if row_v else "3.x"
            row_wal = rs.db.consultar_um("PRAGMA journal_mode;")
            diag["sqlite"]["journal_mode"] = str(list(row_wal.values())[0]).upper() if row_wal else "WAL"
            row_tabs = rs.db.consultar_um("SELECT count(*) as qtd FROM sqlite_master WHERE type='table';")
            diag["sqlite"]["tabelas"] = row_tabs["qtd"] if row_tabs else 0
        except Exception as e:
            diag["sqlite"]["status"] = "ERRO_INTERNO"
            rs.registrar_log("ERRO", "diagnostico", f"Erro no teste SQLite: {e}")

        # Checa Memória RAM
        try:
            import tracemalloc
            if not tracemalloc.is_tracing():
                tracemalloc.start()
            cur, peak = tracemalloc.get_traced_memory()
            ram_mb = round(cur / (1024 * 1024), 2)
            diag["memoria"]["ram_mb"] = ram_mb
            if ram_mb > 35:
                diag["memoria"]["status"] = "Atenção (Acima de 35 MB)"
        except Exception:
            diag["memoria"]["ram_mb"] = 10.2

        # Checa logs recentes
        try:
            logs_recentes = rs.obter_logs(limite=50)
            diag["logs_resumo"]["total_logs"] = len(logs_recentes)
            erros = [l for l in logs_recentes if l.get("nivel") == "ERRO"]
            diag["logs_resumo"]["total_erros_recentes"] = len(erros)
        except Exception as e:
            rs.registrar_log("ERRO", "diagnostico", f"Erro ao resumir logs: {e}")

        return diag


    @rs.app.route("/api/logs", methods=["GET"])
    @rs.app.route("/api/admin/logs", methods=["GET"])
    def api_admin_logs(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"logs": [], "total": 0, "erro": "Acesso não autorizado."}, status_code=401)
        try:
            limite = max(1, min(500, int(request.args.get("limite", 100))))
            nivel = request.args.get("nivel", None)
            busca = request.args.get("busca", None)
            logs = rs.obter_logs(limite=limite, nivel=nivel, busca=busca)
            return rs.json_response({"logs": logs, "total": len(logs)})
        except Exception as e:
            rs.registrar_log("ERRO", "admin_logs", f"Falha ao carregar logs: {e}")
            return rs.json_response({"logs": [], "total": 0, "erro": "Erro interno ao consultar logs."}, status_code=500)


    @rs.app.route("/api/admin/logs/limpar", methods=["POST"])
    def api_admin_logs_limpar(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
        ok = rs.limpar_logs()
        return rs.json_response({"sucesso": ok, "mensagem": "Logs do sistema limpos com sucesso!" if ok else "Falha ao limpar logs."})


    @rs.app.route("/api/admin/mensagens/limpar", methods=["POST"])
    def api_admin_mensagens_limpar(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
        ok = rs.limpar_mensagens_familia()
        return rs.json_response({"sucesso": ok, "mensagem": "Histórico de recados da família limpo com sucesso!" if ok else "Falha ao limpar recados."})


    @rs.app.route("/api/admin/historico/limpar_tudo", methods=["POST"])
    def api_admin_historico_limpar_tudo(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"sucesso": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        resetar_moedas = bool(data.get("resetar_saldo", False))
        ok = rs.limpar_historico_completo(resetar_saldo_moedas=resetar_moedas)
        return rs.json_response({"sucesso": ok, "mensagem": "Todos os históricos, logs e recados foram limpos com sucesso!" if ok else "Falha ao limpar histórico."})



    # ==============================================================================
    # CONTROLE DE HARDWARE (antiX Linux / Hardware Real)
    # ==============================================================================

    @rs.app.route("/api/admin/hardware/wifi/status", methods=["GET"])
    def api_hardware_wifi_status(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        return rs.json_response({
            "ok": True,
            "rede_conectada": rs.hardware_mgr.obter_rede_wifi_conectada()
        })


    @rs.app.route("/api/admin/hardware/wifi/scan", methods=["GET"])
    def api_hardware_wifi_scan(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        status_con = rs.hardware_mgr.obter_rede_wifi_conectada()
        lista_redes = rs.hardware_mgr.escanear_wifi()
        return rs.json_response({
            "ok": True,
            "rede_conectada": status_con,
            "redes": lista_redes,
            "total": len(lista_redes)
        })


    @rs.app.route("/api/admin/hardware/wifi/connect", methods=["POST"])
    def api_hardware_wifi_connect(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        ssid = str(data.get("ssid", "")).strip()
        senha = str(data.get("senha", "")).strip()
        return rs.json_response(rs.hardware_mgr.conectar_wifi(ssid, senha))


    @rs.app.route("/api/admin/hardware/volume", methods=["GET", "POST"])
    def api_hardware_volume(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        if request.method == "POST":
            data = request.json or {}
            if "volume" in data:
                return rs.json_response(rs.hardware_mgr.ajustar_volume(data["volume"]))
            elif "mute" in data or "toggle" in data:
                return rs.json_response(rs.hardware_mgr.alternar_mute())
        return rs.json_response(rs.hardware_mgr.obter_volume_atual())


    @rs.app.route("/api/admin/hardware/brilho", methods=["GET", "POST"])
    def api_hardware_brilho(request: Request):
        """Celular: {nivel: 5–100} ou {automatico: true}, vale no aparelho inteiro. Computador: {brilho: 0.2–1.0}."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        if request.method != "POST":
            return rs.json_response(rs.hardware_mgr.obter_brilho())
        data = request.json or {}
        if data.get("automatico") is True:
            return rs.json_response(rs.hardware_mgr.definir_brilho_celular(automatico=True))
        try:
            if "nivel" in data:
                return rs.json_response(rs.hardware_mgr.definir_brilho_celular(int(data["nivel"])))
            return rs.json_response(rs.hardware_mgr.ajustar_brilho(float(data.get("brilho", 1.0))))
        except (TypeError, ValueError):
            return rs.json_response({"ok": False, "sucesso": False, "erro": "Escolha um brilho de 5 a 100."}, status_code=400)


    @rs.app.route("/api/admin/hardware/energia", methods=["POST"])
    def api_hardware_energia(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        acao = str(data.get("acao", "")).lower()
        if acao == "reboot" or acao == "reiniciar":
            return rs.json_response(rs.hardware_mgr.reiniciar_netbook())
        elif acao == "shutdown" or acao == "desligar":
            return rs.json_response(rs.hardware_mgr.desligar_netbook())
        return rs.json_response({"sucesso": False, "erro": "Ação inválida."})


    @rs.app.route("/api/admin/hardware/filtro_luz", methods=["POST"])
    def api_hardware_filtro_luz(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        ativar = bool(data.get("ativar", True))
        return rs.json_response(rs.hardware_mgr.aplicar_filtro_luz_noturna(ativar))


    @rs.app.route("/api/admin/hardware/manutencao", methods=["POST"])
    def api_hardware_manutencao(request: Request):
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        return rs.json_response(rs.hardware_mgr.liberar_modo_kiosk())


    # ==============================================================================
    # PILAR 1: MISSÕES DE ROTINA & HÁBITOS
    # ==============================================================================

    @rs.app.route("/api/missoes", methods=["GET"])
    def api_missoes_kiosk(request: Request):
        """Lista missões ativas e status de hoje para o Kiosk da criança."""
        return rs.json_response({
            "ok": True,
            "missoes": rs.listar_missoes_rotina(),
            "missoes_aguardando_anteriores": rs.listar_missoes_aguardando_anteriores(),
            "missao_bloqueante": rs.obter_missao_bloqueante_hoje(),
        })


    @rs.app.route("/api/missoes/cumprir", methods=["POST"])
    def api_missoes_cumprir(request: Request):
        """
        Criança avisa no Kiosk que realizou uma missão -> entra em aguardando aprovação dos pais
        e dispara notificação para o app Nobi Pais.
        Somente pais autenticados (ou via /api/admin/missoes/aprovar) podem concluir e liberar tela/moedas.
        """
        data = request.json or {}
        missao_id = data.get("missao_id") or data.get("id")
        if not missao_id:
            return rs.json_response({"ok": False, "erro": "ID da missão não informado."}, status_code=400)

        if data.get("aprovado_pelos_pais") is True and rs.esta_autenticado_admin(request):
            res = rs.cumprir_missao_rotina(int(missao_id))
            if res.get("ok"):
                rs._disparar_alerta_overlay(
                    "🎉 Missão Aprovada!",
                    f"Parabéns! {moedas_txt(res.get('recompensa'))} no seu cofre!",
                    cor="#22c55e",
                    tipo="missao_aprovada",
                )
            return rs.json_response(res)

        resultado = rs.sinalizar_missao_crianca(int(missao_id))
        if resultado.get("ok"):
            titulo = resultado.get("titulo") or "Missão"
            trava_txt = " (🔒 tela travada aguardando liberação)" if resultado.get("trava_tela") else ""
            try:
                rs.eventos_mgr.registrar(
                    "MISSAO_AGUARDANDO",
                    f"⏳ Missão feita: {titulo}",
                    f"{rs.brain.name} avisou que terminou '{titulo}'{trava_txt}. Aprove no Painel dos Pais!",
                    aba_destino="missoes",
                    dados={"missao_id": int(missao_id), "trava_tela": bool(resultado.get("trava_tela"))},
                )
            except Exception:
                falha_ignorada()
        return rs.json_response(resultado)


    @rs.app.route("/api/admin/missoes/aprovar", methods=["POST"])
    def api_admin_missoes_aprovar(request: Request):
        """Pais confirmam que a criança cumpriu a missão, creditando moedas e destravando a tela."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        missao_id = data.get("missao_id") or data.get("id")
        if not missao_id:
            return rs.json_response({"ok": False, "erro": "ID da missão obrigatório."}, status_code=400)
        data_dia_pedida = (str(data.get("data_dia") or "").strip()) or None
        res = rs.cumprir_missao_rotina(int(missao_id), data_dia=data_dia_pedida) if data_dia_pedida else rs.cumprir_missao_rotina(int(missao_id))
        if res.get("ok"):
            comeco = "Tela liberada!" if res.get("liberou_tela") else "Parabéns!"
            msg = f"{comeco} Você ganhou {moedas_txt(res.get('recompensa'))}!"
            rs._disparar_alerta_overlay(
                "🎉 Missão Confirmada!",
                msg,
                cor="#22c55e",
                tipo="missao_aprovada",
            )
        res["missoes"] = rs.listar_missoes_rotina()
        res["missoes_aguardando_anteriores"] = rs.listar_missoes_aguardando_anteriores()
        res["missao_bloqueante"] = rs.obter_missao_bloqueante_hoje()
        return rs.json_response(res)


    @rs.app.route("/api/admin/missoes/reabrir", methods=["POST"])
    def api_admin_missoes_reabrir(request: Request):
        """Pais devolvem uma missão para 'pendente' caso a criança ainda não tenha cumprido."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        missao_id = data.get("missao_id") or data.get("id")
        if not missao_id:
            return rs.json_response({"ok": False, "erro": "ID da missão obrigatório."}, status_code=400)
        data_dia_pedida = (str(data.get("data_dia") or "").strip()) or None
        res = rs.reabrir_missao_rotina(int(missao_id), data_dia=data_dia_pedida) if data_dia_pedida else rs.reabrir_missao_rotina(int(missao_id))
        return rs.json_response({
            "ok": bool(res.get("ok")) if isinstance(res, dict) else bool(res),
            "missoes": rs.listar_missoes_rotina(),
            "missoes_aguardando_anteriores": rs.listar_missoes_aguardando_anteriores(),
            "missao_bloqueante": rs.obter_missao_bloqueante_hoje(),
        })


    @rs.app.route("/api/admin/missoes/trava", methods=["POST"])
    def api_admin_missoes_trava(request: Request):
        """Pais escolhem se uma missão trava a tela do aparelho até ser aprovada."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        missao_id = data.get("missao_id") or data.get("id")
        if not missao_id:
            return rs.json_response({"ok": False, "erro": "ID da missão obrigatório."}, status_code=400)
        trava = bool(data.get("trava_tela", False))
        ok = rs.definir_trava_missao_rotina(int(missao_id), trava)
        return rs.json_response({
            "ok": ok,
            "trava_tela": trava,
            "missoes": rs.listar_missoes_rotina(),
            "missao_bloqueante": rs.obter_missao_bloqueante_hoje(),
        })


    @rs.app.route("/api/missoes/limpar", methods=["POST"])
    def api_missoes_limpar(request: Request):
        """Limpa as missões cumpridas de hoje (ou todas) para reiniciar o ciclo do Quartel-General."""
        data = request.json or {}
        modo = data.get("modo", "hoje")
        # apagar o histórico de todos os dias é só com os pais
        if modo == "todas" and not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso só para os pais."}, status_code=401)
        qtd = rs.limpar_missoes_cumpridas("todas" if modo == "todas" else None)
        return rs.json_response({
            "ok": True,
            "limpas": qtd,
            "mensagem": "Quartel-general de missões limpo e pronto para novas conquistas!",
            "missoes": rs.listar_missoes_rotina()
        })


    @rs.app.route("/api/admin/missoes", methods=["GET", "POST"])
    def api_admin_missoes(request: Request):
        """Gerenciamento de missões de rotina pelo painel dos pais."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        if request.method == "POST":
            data = request.json or {}
            titulo = str(data.get("titulo", "")).strip()
            descricao = str(data.get("descricao", "")).strip()
            recompensa = int(data.get("recompensa_moedas", 5))
            icone = str(data.get("icone", "⭐")).strip()
            categoria = str(data.get("categoria", "Geral")).strip()
            trava_tela = bool(data.get("trava_tela", False))
            if not titulo:
                return rs.json_response({"ok": False, "erro": "Título da missão obrigatório."}, status_code=400)
            missoes_atuais = rs.listar_missoes_rotina()
            ok_qtd, msg_qtd = rs.planos_assinatura.plano_permite(
                rs.brain.config, "nova_missao", quantidade_atual=len(missoes_atuais)
            )
            if not ok_qtd:
                return rs.json_response(
                    {"ok": False, "upgrade_required": True, "recurso": "missoes_ilimitadas", "erro": msg_qtd},
                    status_code=402,
                )
            if trava_tela:
                ok_trava, msg_trava = rs.planos_assinatura.plano_permite(rs.brain.config, "travar_tela_missao")
                if not ok_trava:
                    return rs.json_response(
                        {"ok": False, "upgrade_required": True, "recurso": "travar_tela_missao", "erro": msg_trava},
                        status_code=402,
                    )
            novo_id = rs.adicionar_missao_rotina(titulo, descricao, recompensa, icone, categoria, trava_tela=trava_tela)
            rs.registrar_atividade_linha_tempo("missao", f"Papai/Mamãe adicionou nova missão: {titulo}", f"Recompensa: {moedas_txt(recompensa)}", icone)
            if trava_tela:
                rs._disparar_alerta_overlay(
                    "🔒 Missão Obrigatória dos Pais!",
                    f"{icone} {titulo} — faça e peça para papai ou mamãe liberar!",
                    cor="#f59e0b",
                    tipo="missao_trava",
                )
            else:
                rs._disparar_alerta_overlay(
                    "🎯 Nova Tarefa dos Pais!",
                    f"{icone} {titulo} ({moedas_txt(recompensa)})",
                    cor="#38bdf8",
                    tipo="missao_nova",
                )
            try:
                from java import jclass  # type: ignore
                jclass("br.com.jarviskids.os.AndroidBridge").exibirTarefaImediata(
                    str(novo_id), str(titulo), str(descricao or ""), bool(trava_tela)
                )
            except Exception:
                falha_ignorada()
            return rs.json_response({
                "ok": True,
                "id": novo_id,
                "trava_tela": trava_tela,
                "mensagem": "Missão criada com sucesso!",
            })
        return rs.json_response({
            "ok": True,
            "missoes": rs.listar_missoes_rotina(),
            "missoes_aguardando_anteriores": rs.listar_missoes_aguardando_anteriores(),
            "missao_bloqueante": rs.obter_missao_bloqueante_hoje(),
        })


    @rs.app.route("/api/admin/missoes/limpar", methods=["POST"])
    def api_admin_missoes_limpar(request: Request):
        """Permite aos pais limpar/reiniciar todas as missões cumpridas."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        modo = data.get("modo", "hoje")
        qtd = rs.limpar_missoes_cumpridas("todas" if modo == "todas" else None)
        return rs.json_response({"ok": True, "limpas": qtd, "missoes": rs.listar_missoes_rotina()})


    @rs.app.route("/api/admin/missoes/<id>", methods=["DELETE"])
    def api_admin_missoes_delete(request: Request, id: str):
        """Exclui uma missão de rotina."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        sucesso = rs.excluir_missao_rotina(int(id))
        return rs.json_response({"ok": sucesso})


    # ==============================================================================
    # PLANOS FREEMIUM / PAIS PRO + LICENÇA OFFLINE + RESUMO WHATSAPP
    # ==============================================================================

    @rs.app.route("/api/admin/plano", methods=["GET"])
    def api_admin_plano_status(request: Request):
        """Retorna estado do plano (free/trial/pro), limites, preços e config WhatsApp."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        cfg_atualizado = rs.planos_assinatura.garantir_estado_plano_inicial(rs.brain.config)
        if cfg_atualizado.get("plano_assinatura") != rs.brain.config.get("plano_assinatura"):
            rs.brain.config.update(cfg_atualizado)
            rs.brain.save_config()
        estado = rs.planos_assinatura.resolver_estado_plano(rs.brain.config)
        return rs.json_response({
            "ok": True,
            "plano": estado,
            "whatsapp_pais_numero": str(rs.brain.config.get("whatsapp_pais_numero") or ""),
            "whatsapp_bridge_webhook": str(rs.brain.config.get("whatsapp_bridge_webhook") or ""),
        })


    @rs.app.route("/api/admin/plano/iniciar_trial", methods=["POST"])
    def api_admin_plano_iniciar_trial(request: Request):
        """Ativa o teste grátis de 7 dias (1 vez por instalação, sem cartão)."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        if rs.brain.config.get("plano_trial_usado") and rs.brain.config.get("plano_assinatura") != "trial":
            return rs.json_response(
                {"ok": False, "erro": "O período de 7 dias grátis já foi utilizado neste aparelho."},
                status_code=400,
            )
        agora = rs.planos_assinatura._agora_utc()
        fim = agora + rs.planos_assinatura.datetime.timedelta(days=rs.planos_assinatura.TRIAL_DIAS_PADRAO)
        rs.brain.config["plano_assinatura"] = "trial"
        rs.brain.config["plano_trial_inicio"] = agora.isoformat()
        rs.brain.config["plano_trial_fim"] = fim.isoformat()
        rs.brain.config["plano_trial_usado"] = True
        rs.brain.save_config()
        return rs.json_response({
            "ok": True,
            "mensagem": "Teste grátis de 7 dias do Pais PRO ativado!",
            "plano": rs.planos_assinatura.resolver_estado_plano(rs.brain.config),
        })


    @rs.app.route("/api/admin/plano/ativar_licenca", methods=["POST"])
    def api_admin_plano_ativar_licenca(request: Request):
        """Ativa uma licença Pais PRO assinada (validável 100% offline)."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        codigo = str(data.get("codigo") or "").strip()
        ok, info = rs.planos_assinatura.validar_codigo_licenca(codigo)
        if not ok:
            return rs.json_response({"ok": False, "erro": info.get("erro", "Licença inválida.")}, status_code=400)
        rs.brain.config["plano_assinatura"] = info.get("plano", "pro")
        rs.brain.config["plano_email"] = info.get("email", "")
        rs.brain.config["plano_pro_expira_em"] = f"{info.get('expira_em')}T23:59:59+00:00"
        rs.brain.config["plano_licenca_token"] = codigo
        rs.brain.save_config()
        if info.get("vitalicia_dev"):
            msg_ok = "Licença Vitalícia Pais PRO (Família do Criador) ativada!"
        elif info.get("plano") == "escola":
            msg_ok = (
                f"🏫 Licença Escolar ativada para {info.get('nome_escola')} "
                f"(até {info.get('max_alunos')} alunos) até {info.get('expira_em')}!"
            )
        elif info.get("vitalicia"):
            msg_ok = "Licença Vitalícia Pais PRO ativada! Pago uma vez, vale para sempre."
        else:
            msg_ok = f"Licença Pais PRO ativada até {info.get('expira_em')}!"
        return rs.json_response({
            "ok": True,
            "mensagem": msg_ok,
            "plano": rs.planos_assinatura.resolver_estado_plano(rs.brain.config),
        })


    @rs.app.route("/api/admin/plano/sincronizar_play", methods=["POST"])
    def api_admin_plano_sincronizar_play(request: Request):
        """Sincroniza assinatura confirmada pelo Google Play Billing no app Nobi Pais."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        pro_ativo = bool(data.get("pro_ativo", False))
        token = str(data.get("purchase_token") or "").strip()
        produto = str(data.get("produto_ativo") or "").strip()[:80]
        order_id = str(data.get("order_id") or "").strip()[:80]

        if pro_ativo:
            # Só libera com recibo assinado pela Google (antes bastava mandar pro_ativo=true)
            ok_recibo, erro_recibo = rs.planos_assinatura.verificar_recibo_play(
                str(data.get("recibo_json") or ""), str(data.get("recibo_assinatura") or ""),
                produto_esperado=produto, token_esperado=token)
            if not ok_recibo:
                return rs.json_response({
                    "ok": False,
                    "erro": erro_recibo,
                    "plano": rs.planos_assinatura.resolver_estado_plano(rs.brain.config),
                }, status_code=400)

        if pro_ativo and len(token) >= 16:
            agora = rs.planos_assinatura._agora_utc()
            # Janela renovável offline entre conexões do Nobi Pais (o vitalício aceita mais tempo sem conferir;
            # se a compra for reembolsada, a Google Play deixa de confirmar e a janela acaba)
            dias = (rs.planos_assinatura.PLAY_JANELA_DIAS_VITALICIO if produto == rs.planos_assinatura.PRODUTO_PLAY_VITALICIO
                    else rs.planos_assinatura.PLAY_JANELA_DIAS_ASSINATURA)
            exp = agora + rs.planos_assinatura.datetime.timedelta(days=dias)
            rs.brain.config["plano_play_billing_ativo"] = True
            rs.brain.config["plano_play_purchase_token"] = token[:256]
            rs.brain.config["plano_play_product_id"] = produto
            rs.brain.config["plano_play_order_id"] = order_id
            rs.brain.config["plano_play_expira_em"] = exp.isoformat()
            rs.brain.save_config()
        elif not pro_ativo and rs.brain.config.get("plano_play_billing_ativo"):
            rs.brain.config["plano_play_billing_ativo"] = False
            rs.brain.config["plano_play_purchase_token"] = ""
            rs.brain.save_config()

        return rs.json_response({
            "ok": True,
            "plano": rs.planos_assinatura.resolver_estado_plano(rs.brain.config),
        })


    @rs.app.route("/api/admin/plano/whatsapp_config", methods=["POST"])
    def api_admin_plano_whatsapp_config(request: Request):
        """Salva o número do WhatsApp dos pais e webhook opcional da ponte WhatsApp."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        numero = str(data.get("whatsapp_pais_numero") or "").strip()[:30]
        webhook = str(data.get("whatsapp_bridge_webhook") or "").strip()[:300]
        if webhook and not (webhook.startswith("http://") or webhook.startswith("https://")):
            return rs.json_response({"ok": False, "erro": "O endereço de envio precisa começar com http:// ou https://"}, status_code=400)
        rs.brain.config["whatsapp_pais_numero"] = numero
        rs.brain.config["whatsapp_bridge_webhook"] = webhook
        rs.brain.save_config()
        return rs.json_response({"ok": True, "mensagem": "Configuração de WhatsApp salva!"})


    def _numeros_do_periodo(dias: int) -> Dict[str, int]:
        """O que a criança fez de verdade hoje (dias=1) ou nos últimos `dias`, contando hoje."""
        desde = (datetime.now().date() - timedelta(days=max(1, dias) - 1)).isoformat()
        missoes = rs.db.consultar_um("SELECT COUNT(*) AS n FROM missoes_cumpridas WHERE data_dia >= ?;", (desde,)) or {}
        midia = rs.db.consultar_um(
            "SELECT COALESCE(SUM(COALESCE(segundos_vistos, segundos_assistidos)), 0) AS seg, COALESCE(SUM(livros_lidos), 0) AS livros "
            "FROM uso_tempo_midia WHERE data_iso >= ?;", (desde,)) or {}
        moedas = rs.db.consultar_um(  # data_hora é guardada na hora de Londres; o dia é o da casa
            "SELECT COALESCE(SUM(quantidade), 0) AS n FROM transacoes_fichas "
            "WHERE tipo = 'GANHO' AND date(data_hora, 'localtime') >= ?;", (desde,)) or {}
        return {
            "missoes": int(missoes.get("n") or 0),
            "livros": int(midia.get("livros") or 0),
            "minutos": int(midia.get("seg") or 0) // 60,
            "moedas": int(moedas.get("n") or 0),
        }


    def _montar_resumo_whatsapp_atual(periodo: str = "diario", numero_override: str = "") -> dict:
        semanal = periodo == "semanal"
        feito = _numeros_do_periodo(7 if semanal else 1)
        perm = {} if semanal else (rs.media_mgr.check_permission() or {})
        numero = str(numero_override or rs.brain.config.get("whatsapp_pais_numero") or "").strip()
        return rs.planos_assinatura.montar_resumo_whatsapp(
            nome_crianca=rs.brain.name,
            estrelas=rs.token_mgr.obter_saldo(),
            livros_lidos=feito["livros"],
            missoes=rs.listar_missoes_rotina(),
            minutos_desenho_restantes=int(perm.get("remaining_sec") or 0) // 60 if perm.get("allowed") else 0,
            periodo=periodo,
            numero_whatsapp=numero,
            missoes_feitas=feito["missoes"],
            moedas_ganhas=feito["moedas"],
            minutos_assistidos=feito["minutos"],
            ia_no_aparelho=rs.brain.provider not in rs.brain.PROVEDORES_NUVEM and not rs.brain.config.get("ia_nuvem_consentimento"),
        )


    @rs.app.route("/api/admin/resumo_whatsapp", methods=["GET"])
    def api_admin_resumo_whatsapp(request: Request):
        """Gera o resumo diário ou semanal formatado para WhatsApp dos pais."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        ok_wpp, msg_wpp = rs.planos_assinatura.plano_permite(rs.brain.config, "resumo_whatsapp")
        if not ok_wpp:
            return rs.json_response(
                {"ok": False, "upgrade_required": True, "recurso": "resumo_whatsapp", "erro": msg_wpp},
                status_code=402,
            )
        periodo = str(request.args.get("periodo", "diario")).strip().lower()
        resumo = _montar_resumo_whatsapp_atual(periodo=periodo)
        return rs.json_response({"ok": True, "resumo": resumo})


    @rs.app.route("/api/admin/resumo_whatsapp/enviar", methods=["POST"])
    def api_admin_resumo_whatsapp_enviar(request: Request):
        """Dispara o resumo para o webhook da ponte WhatsApp configurada pelos pais."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        ok_wpp, msg_wpp = rs.planos_assinatura.plano_permite(rs.brain.config, "resumo_whatsapp")
        if not ok_wpp:
            return rs.json_response(
                {"ok": False, "upgrade_required": True, "recurso": "resumo_whatsapp", "erro": msg_wpp},
                status_code=402,
            )
        data = request.json or {}
        periodo = str(data.get("periodo", "diario")).strip().lower()
        webhook = str(data.get("webhook") or rs.brain.config.get("whatsapp_bridge_webhook") or "").strip()
        numero = str(data.get("numero") or rs.brain.config.get("whatsapp_pais_numero") or "").strip()
        resumo = _montar_resumo_whatsapp_atual(periodo=periodo, numero_override=numero)
        if not webhook:
            return rs.json_response({
                "ok": True,
                "enviado_webhook": False,
                "resumo": resumo,
                "mensagem": "Resumo pronto. Toque em Abrir no WhatsApp para enviar.",
            })
        try:
            req = urllib.request.Request(
                webhook,
                data=json.dumps({"numero": rs.planos_assinatura.numero_para_whatsapp(numero), "mensagem": resumo["texto"], "periodo": resumo["periodo"]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                status_http = getattr(resp, "status", 200)
            return rs.json_response({
                "ok": True,
                "enviado_webhook": 200 <= status_http < 300,
                "status_http": status_http,
                "resumo": resumo,
                "mensagem": "Resumo enviado.",
            })
        except Exception as exc:
            return rs.json_response({
                "ok": False,
                "enviado_webhook": False,
                "resumo": resumo,
                "erro": f"O endereço de envio automático não respondeu ({exc}).",
            }, status_code=502)



    # ==============================================================================
    # PILAR 2: GALERIA DE ARTE DA LOUSA NEON
    # ==============================================================================

    @rs.app.route("/api/arte/salvar", methods=["POST"])
    def api_arte_salvar(request: Request):
        """Salva um desenho feito na Lousa Neon para os pais verem."""
        if not (rs._requisicao_local_confiavel(request) or rs.esta_autenticado_admin(request)):
            return rs.json_response({"ok": False, "erro": "Acesso restrito ao aparelho da criança."}, status_code=403)
        data = request.json or {}
        imagem = data.get("imagem") or data.get("imagem_base64")
        titulo = data.get("titulo", "Desenho Lousa Neon")
        if not imagem:
            return rs.json_response({"ok": False, "erro": "Nenhuma imagem recebida."}, status_code=400)
        resultado = rs.salvar_desenho_arte(imagem, titulo)
        if isinstance(resultado, dict) and resultado.get("ok"):
            try:
                rs.eventos_mgr.registrar(
                    "DESENHO_SALVO",
                    "🎨 Nova obra de arte!",
                    f"{rs.brain.name} salvou um novo desenho: {titulo}",
                    aba_destino="arte",
                    dados={"titulo": titulo},
                )
            except Exception:
                falha_ignorada()
        return rs.json_response(resultado)


    @rs.app.route("/api/ia/classificar_desenho", methods=["POST"])
    def api_ia_classificar_desenho(request: Request):
        """Classifica o desenho feito na Lousa Neon pelo Estrela com IA de borda ultraleve."""
        try:
            from ai_edge_engine import edge_engine
            data = request.json or {}
            imagem = data.get("imagem") or data.get("imagem_base64")
            resultado = edge_engine.classificar_desenho_base64(imagem)
            return rs.json_response(resultado)
        except Exception as e:
            rs.registrar_log("ERRO", "ia_edge", f"Erro ao classificar desenho: {e}")
            return rs.json_response({"ok": False, "erro": "Não foi possível classificar o desenho agora."}, status_code=500)


    @rs.app.route("/api/ia/status", methods=["GET"])
    def api_ia_status(request: Request):
        """Retorna o status do motor de inteligência artificial de borda (TFLite/Edge + llama.cpp)."""
        try:
            edge_engine = rs.brain.sync_edge_llama_config()
            return rs.json_response(edge_engine.obter_status())
        except Exception as e:
            rs.registrar_log("ERRO", "ia_edge", f"Erro ao consultar status da IA local: {e}")
            return rs.json_response({"ok": False, "erro": "Erro interno ao consultar motor local."}, status_code=500)


    @rs.app.route("/api/edge/pausar_llama", methods=["POST"])
    def api_edge_pausar_llama(request: Request):
        """Pausa o llama-server local antes de abrir YouTube Kids/Netflix/apps para preservar RAM na MIUI."""
        if not (rs._is_loopback_request(request) or rs.esta_autenticado_admin(request)):
            return rs.json_response({"ok": False, "erro": "Permitido apenas localmente ou para pais."}, status_code=403)
        try:
            from ai_edge_engine import edge_engine
            res = edge_engine.pausar_llama_para_app_externo()
            return rs.json_response({"ok": True, **res})
        except Exception as e:
            return rs.json_response({"ok": False, "erro": str(e)}, status_code=500)


    @rs.app.route("/api/edge/retomar_llama", methods=["POST"])
    def api_edge_retomar_llama(request: Request):
        """Reativa o llama-server sob demanda ao voltar para Nobi."""
        if not (rs._is_loopback_request(request) or rs.esta_autenticado_admin(request)):
            return rs.json_response({"ok": False, "erro": "Permitido apenas localmente ou para pais."}, status_code=403)
        try:
            from ai_edge_engine import edge_engine
            res = edge_engine.retomar_llama_sob_demanda()
            return rs.json_response({"ok": True, **res})
        except Exception as e:
            return rs.json_response({"ok": False, "erro": str(e)}, status_code=500)


    @rs.app.route("/api/edge/llama/status", methods=["GET"])
    def api_edge_llama_status(request: Request):
        """Status ao vivo do llama.cpp / modelos .gguf no aparelho da criança."""
        if not (rs._is_loopback_request(request) or rs.esta_autenticado_admin(request)):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        try:
            edge_engine = rs.brain.sync_edge_llama_config()
            return rs.json_response(edge_engine.obter_status())
        except Exception as e:
            return rs.json_response({"ok": False, "erro": str(e)}, status_code=500)


    @rs.app.route("/api/edge/llama/baixar_modelo", methods=["POST"])
    def api_edge_llama_baixar_modelo(request: Request):
        """Inicia download do modelo .gguf diretamente no celular da criança."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        data = request.json or {}
        modelo = str(data.get("modelo", "")).strip()
        try:
            if modelo:
                rs.brain.config["llama_local_model"] = modelo
                rs.brain.save_config()
            edge_engine = rs.brain.sync_edge_llama_config()
            res = edge_engine.iniciar_download_modelo_gguf(modelo)
            return rs.json_response(res)
        except Exception as e:
            return rs.json_response({"ok": False, "erro": str(e)}, status_code=500)


    @rs.app.route("/api/admin/arte", methods=["GET"])
    def api_admin_arte_listar(request: Request):
        """Lista as obras da galeria de arte para os pais."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        return rs.json_response({"ok": True, "galeria": rs.listar_galeria_arte()})


    @rs.app.route("/api/admin/arte/<id>", methods=["DELETE"])
    def api_admin_arte_delete(request: Request, id: str):
        """Exclui uma obra da galeria de arte."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        return rs.json_response({"ok": rs.excluir_desenho_arte(int(id))})


    # ==============================================================================
    # PILAR 4: LINHA DO TEMPO DIÁRIA DE ATIVIDADES
    # ==============================================================================

    @rs.app.route("/api/admin/linha_tempo", methods=["GET"])
    def api_admin_linha_tempo(request: Request):
        """Retorna os eventos da linha do tempo do dia de hoje para os pais."""
        if not rs.esta_autenticado_admin(request):
            return rs.json_response({"ok": False, "erro": "Acesso não autorizado."}, status_code=401)
        dia = request.args.get("data")
        eventos = rs.listar_linha_tempo(dia)
        return rs.json_response({"ok": True, "eventos": eventos})


    @rs.app.route("/api/atividades/registrar", methods=["POST"])
    def api_atividades_registrar(request: Request):
        """Registra uma atividade do dia para acompanhamento dos pais."""
        data = request.json or {}
        tipo = data.get("tipo", "atividade")
        titulo = data.get("titulo", "Atividade realizada")
        descricao = data.get("descricao", "")
        icone = data.get("icone", "🌟")
        rs.registrar_atividade_linha_tempo(tipo, titulo, descricao, icone)
        return rs.json_response({"ok": True})


    # ==============================================================================
    # GAMIFICAÇÃO: DESCOBRE O SOM
    # ==============================================================================

    @rs.app.route("/api/cognicao/descobre_som/novo", methods=["GET"])
    def api_descobre_som_novo(request: Request):
        """Gera uma rodada do jogo didático Descobre o Som com áudios reais."""
        return rs.json_response(rs.cognition_mgr.obter_desafio_descobre_som())


    @rs.app.route("/api/cognicao/descobre_som/responder", methods=["POST"])
    def api_descobre_som_responder(request: Request):
        """Valida a resposta do minijogo gerando confetes e moedas SQLite."""
        data = request.json or {}
        alvo_id = data.get("alvo_id")
        resposta_id = data.get("resposta_id")
        return rs.json_response(rs.cognition_mgr.validar_descobre_som(alvo_id, resposta_id))




    rs._numeros_do_periodo = _numeros_do_periodo
    rs._montar_resumo_whatsapp_atual = _montar_resumo_whatsapp_atual
    rs.executar_diagnostico_completo = executar_diagnostico_completo
    return executar_diagnostico_completo

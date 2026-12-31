package br.com.jarviskids.os;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Pop-up prioritário global (TYPE_APPLICATION_OVERLAY) que aparece acima de
 * qualquer aplicativo, jogo, vídeo ou notificação (ex.: ao liberar tempo de tela,
 * avisar faltando 2 minutos ou encerrar tempo).
 */
public final class OverlayAlertaHelper {

    private static final String CANAL_OVERLAY = "jarvis_alertas_prioritarios";
    private static final int NOTIF_OVERLAY_ID = 4401;
    /** O aviso some sozinho junto com o pop-up do Lumi (antes ficava na barra de notificações para sempre). */
    private static final long DURACAO_AVISO_MS = 20000L;
    private static Context ctxNotificacao = null;
    private static final Runnable CANCELAR_NOTIFICACAO = OverlayAlertaHelper::cancelarNotificacao;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static View viewAtiva = null;
    private static WindowManager wmAtivo = null;
    private static Runnable removerAgendado = null;

    // Overlay dedicado para tarefas/missões que permanecem acima de qualquer app aberto
    private static View viewTarefaAtiva = null;
    private static WindowManager wmTarefaAtivo = null;
    private static String tarefaChaveAtiva = "";
    private static String tarefaChaveDispensada = "";

    // Cortina em tela cheia acima de tudo quando os pais pausam a tela ou bloqueiam app sem tempo
    private static View viewPausaAtiva = null;
    private static WindowManager wmPausaAtivo = null;
    private static View viewBloqueioAtiva = null;
    private static WindowManager wmBloqueioAtivo = null;

    private OverlayAlertaHelper() {
    }

    public static void mostrar(Context ctx, String titulo, String mensagem, String corHex) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        final String tit = (titulo != null && !titulo.trim().isEmpty()) ? titulo.trim() : "Aviso do Nobi";
        final String msg = (mensagem != null) ? mensagem.trim() : "";
        final int corBorda = parseCorSegura(appCtx, corHex);

        MAIN.post(() -> {
            if (!podeDesenharOverlay(appCtx)) {
                mostrarFallbackNotificacao(appCtx, tit, msg);
                return;
            }
            try {
                fecharAtualSincrono();
                WindowManager wm = (WindowManager) appCtx.getSystemService(Context.WINDOW_SERVICE);
                if (wm == null) {
                    mostrarFallbackNotificacao(appCtx, tit, msg);
                    return;
                }

                float d = appCtx.getResources().getDisplayMetrics().density;
                int pad = Math.round(16 * d);
                int margem = Math.round(14 * d);

                LinearLayout card = new LinearLayout(appCtx);
                card.setOrientation(LinearLayout.HORIZONTAL);
                card.setGravity(Gravity.CENTER_VERTICAL);
                card.setPadding(pad, pad, pad, pad);

                GradientDrawable bg = new GradientDrawable();
                bg.setColor(CorDoSistema.cor(appCtx, "noite", "#F207172B"));
                bg.setCornerRadius(22 * d);
                bg.setStroke(Math.round(3 * d), corBorda);
                card.setBackground(bg);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    card.setElevation(18 * d);
                }

                LinearLayout col = new LinearLayout(appCtx);
                col.setOrientation(LinearLayout.VERTICAL);
                LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(
                        0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.0f);
                colLp.rightMargin = Math.round(10 * d);
                col.setLayoutParams(colLp);

                TextView tvTit = new TextView(appCtx);
                tvTit.setText(tit);
                tvTit.setTextColor(Color.WHITE);
                tvTit.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
                tvTit.setTypeface(Typeface.DEFAULT_BOLD);
                col.addView(tvTit);

                if (!msg.isEmpty()) {
                    TextView tvMsg = new TextView(appCtx);
                    tvMsg.setText(msg);
                    tvMsg.setTextColor(Color.parseColor("#E2E8F0"));
                    tvMsg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
                    LinearLayout.LayoutParams msgLp = new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    msgLp.topMargin = Math.round(4 * d);
                    tvMsg.setLayoutParams(msgLp);
                    col.addView(tvMsg);
                }

                Button btnOk = new Button(appCtx);
                btnOk.setText("OK");
                btnOk.setTextColor(Color.WHITE);
                btnOk.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
                btnOk.setTypeface(Typeface.DEFAULT_BOLD);
                GradientDrawable btnBg = new GradientDrawable();
                btnBg.setColor(corBorda);
                btnBg.setCornerRadius(14 * d);
                btnOk.setBackground(btnBg);
                int btnPadH = Math.round(14 * d);
                int btnPadV = Math.round(8 * d);
                btnOk.setPadding(btnPadH, btnPadV, btnPadH, btnPadV);
                btnOk.setMinWidth(0);
                btnOk.setMinHeight(0);

                card.addView(col);
                card.addView(btnOk);

                int tipoJanela = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;

                @SuppressWarnings("deprecation")
                int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON;

                WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        tipoJanela,
                        flags,
                        PixelFormat.TRANSLUCENT
                );
                lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                lp.y = margem * 2;

                LinearLayout wrapper = new LinearLayout(appCtx);
                wrapper.setPadding(margem, 0, margem, 0);
                wrapper.addView(card, new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT));

                final Runnable fecharEste = () -> {
                    if (removerAgendado != null) {
                        MAIN.removeCallbacks(removerAgendado);
                        removerAgendado = null;
                    }
                    try {
                        wm.removeViewImmediate(wrapper);
                    } catch (Exception e1) {
                        try {
                            wm.removeView(wrapper);
                        } catch (Exception ignored) {
                        }
                    }
                    if (viewAtiva == wrapper) {
                        viewAtiva = null;
                        wmAtivo = null;
                    }
                    cancelarNotificacao();
                };
                btnOk.setOnClickListener(v -> fecharEste.run());
                card.setOnClickListener(v -> fecharEste.run());

                wm.addView(wrapper, lp);
                wmAtivo = wm;
                viewAtiva = wrapper;
                removerAgendado = fecharEste;
                MAIN.postDelayed(fecharEste, 7500L);
            } catch (Exception e) {
                mostrarFallbackNotificacao(appCtx, tit, msg);
            }
        });
    }

    private static void fecharAtualSincrono() {
        if (removerAgendado != null) {
            MAIN.removeCallbacks(removerAgendado);
            removerAgendado = null;
        }
        if (wmAtivo != null && viewAtiva != null) {
            try {
                wmAtivo.removeViewImmediate(viewAtiva);
            } catch (Exception e1) {
                try {
                    wmAtivo.removeView(viewAtiva);
                } catch (Exception ignored) {
                }
            }
        }
        viewAtiva = null;
        wmAtivo = null;
        cancelarNotificacao();
    }

    public static void fecharAtual() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            fecharAtualSincrono();
        } else {
            MAIN.post(OverlayAlertaHelper::fecharAtualSincrono);
        }
    }

    /**
     * Exibe um card de tarefa/missão ACIMA DE QUALQUER APP ABERTO (YouTube Kids, Netflix, jogos, etc.).
     * Se bloqueante == true (missão obrigatória dos pais), permanece fixo no topo até os pais liberarem.
     */
    public static void mostrarTarefaPersistente(
            Context ctx,
            String chaveUnica,
            String titulo,
            String mensagem,
            boolean bloqueante) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        final String chave = chaveUnica != null ? chaveUnica.trim() : "";
        final String tit = (titulo != null && !titulo.trim().isEmpty()) ? titulo.trim() : "Tarefa dos Pais";
        final String msg = (mensagem != null) ? mensagem.trim() : "";

        MAIN.post(() -> {
            if (!bloqueante && !chave.isEmpty() && chave.equals(tarefaChaveDispensada)) {
                return;
            }
            if (viewTarefaAtiva != null && chave.equals(tarefaChaveAtiva)) {
                return;
            }
            if (!podeDesenharOverlay(appCtx)) {
                return;
            }
            try {
                fecharTarefaSincrono();
                WindowManager wm = (WindowManager) appCtx.getSystemService(Context.WINDOW_SERVICE);
                if (wm == null) return;

                float d = appCtx.getResources().getDisplayMetrics().density;
                int pad = Math.round(14 * d);
                int margem = Math.round(12 * d);
                int corBorda = bloqueante ? Color.parseColor("#F59E0B") : CorDoSistema.cor(appCtx, "destaque", "#38BDF8");

                LinearLayout card = new LinearLayout(appCtx);
                card.setOrientation(LinearLayout.HORIZONTAL);
                card.setGravity(Gravity.CENTER_VERTICAL);
                card.setPadding(pad, pad, pad, pad);

                GradientDrawable bg = new GradientDrawable();
                bg.setColor(bloqueante ? Color.parseColor("#FA1A0E04") : CorDoSistema.cor(appCtx, "noite", "#F207172B"));
                bg.setCornerRadius(20 * d);
                bg.setStroke(Math.round(3 * d), corBorda);
                card.setBackground(bg);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    card.setElevation(22 * d);
                }

                LinearLayout col = new LinearLayout(appCtx);
                col.setOrientation(LinearLayout.VERTICAL);
                LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(
                        0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.0f);
                colLp.rightMargin = Math.round(8 * d);
                col.setLayoutParams(colLp);

                TextView tvTit = new TextView(appCtx);
                tvTit.setText((bloqueante ? "🔒 " : "🎯 ") + tit);
                tvTit.setTextColor(bloqueante ? Color.parseColor("#FDE68A") : Color.WHITE);
                tvTit.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
                tvTit.setTypeface(Typeface.DEFAULT_BOLD);
                col.addView(tvTit);

                if (!msg.isEmpty()) {
                    TextView tvMsg = new TextView(appCtx);
                    tvMsg.setText(msg);
                    tvMsg.setTextColor(Color.parseColor("#E2E8F0"));
                    tvMsg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
                    LinearLayout.LayoutParams msgLp = new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    msgLp.topMargin = Math.round(3 * d);
                    tvMsg.setLayoutParams(msgLp);
                    col.addView(tvMsg);
                }

                Button btnLumi = new Button(appCtx);
                btnLumi.setText("🤖 Nobi");
                btnLumi.setTextColor(Color.WHITE);
                btnLumi.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
                btnLumi.setTypeface(Typeface.DEFAULT_BOLD);
                GradientDrawable btnBg = new GradientDrawable();
                btnBg.setColor(corBorda);
                btnBg.setCornerRadius(12 * d);
                btnLumi.setBackground(btnBg);
                btnLumi.setPadding(Math.round(12 * d), Math.round(7 * d), Math.round(12 * d), Math.round(7 * d));
                btnLumi.setMinWidth(0);
                btnLumi.setMinHeight(0);
                btnLumi.setOnClickListener(v -> {
                    try {
                        Intent abrir = new Intent(appCtx, MainActivity.class);
                        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                                | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                        appCtx.startActivity(abrir);
                    } catch (Exception ignored) {
                    }
                });

                card.addView(col);
                card.addView(btnLumi);

                if (!bloqueante) {
                    Button btnX = new Button(appCtx);
                    btnX.setText("✕");
                    btnX.setTextColor(Color.parseColor("#CBD5E1"));
                    btnX.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
                    GradientDrawable xBg = new GradientDrawable();
                    xBg.setColor(CorDoSistema.cor(appCtx, "toque", "#334155"));
                    xBg.setCornerRadius(12 * d);
                    btnX.setBackground(xBg);
                    LinearLayout.LayoutParams xLp = new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    xLp.leftMargin = Math.round(6 * d);
                    btnX.setLayoutParams(xLp);
                    btnX.setPadding(Math.round(10 * d), Math.round(7 * d), Math.round(10 * d), Math.round(7 * d));
                    btnX.setMinWidth(0);
                    btnX.setMinHeight(0);
                    btnX.setOnClickListener(v -> {
                        tarefaChaveDispensada = chave;
                        fecharTarefaSincrono();
                    });
                    card.addView(btnX);
                }

                int tipoJanela = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;

                @SuppressWarnings("deprecation")
                int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED;

                WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        tipoJanela,
                        flags,
                        PixelFormat.TRANSLUCENT
                );
                lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                lp.y = Math.round(28 * d);

                LinearLayout wrapper = new LinearLayout(appCtx);
                wrapper.setPadding(margem, 0, margem, 0);
                wrapper.addView(card, new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT));

                wm.addView(wrapper, lp);
                wmTarefaAtivo = wm;
                viewTarefaAtiva = wrapper;
                tarefaChaveAtiva = chave;
            } catch (Exception ignored) {
            }
        });
    }

    private static void fecharTarefaSincrono() {
        if (wmTarefaAtivo != null && viewTarefaAtiva != null) {
            try {
                wmTarefaAtivo.removeViewImmediate(viewTarefaAtiva);
            } catch (Exception e1) {
                try {
                    wmTarefaAtivo.removeView(viewTarefaAtiva);
                } catch (Exception ignored) {
                }
            }
        }
        viewTarefaAtiva = null;
        wmTarefaAtivo = null;
        tarefaChaveAtiva = "";
    }

    public static void fecharTarefaPersistente() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            fecharTarefaSincrono();
        } else {
            MAIN.post(OverlayAlertaHelper::fecharTarefaSincrono);
        }
    }

    /**
     * Cortina em tela cheia acima de qualquer app (YouTube Kids, Netflix, Recentes)
     * quando os pais pausam a tela remotamente.
     */
    public static void mostrarPausaTelaAcimaDeTudo(Context ctx, String mensagem) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        final String msg = (mensagem != null && !mensagem.trim().isEmpty())
                ? mensagem.trim()
                : "Hora de descansar um pouquinho! Papai ou Mamãe pausou a tela agora.";
        MAIN.post(() -> {
            if (viewPausaAtiva != null || !podeDesenharOverlay(appCtx)) return;
            View v = criarCortinaTelaCheia(appCtx, "⏸️", "Tela Pausada pelos Pais", msg, "#F59E0B", false);
            if (v != null) {
                viewPausaAtiva = v;
                wmPausaAtivo = (WindowManager) appCtx.getSystemService(Context.WINDOW_SERVICE);
            }
        });
    }

    public static void fecharPausaTela() {
        MAIN.post(() -> {
            removerViewSegura(wmPausaAtivo, viewPausaAtiva);
            viewPausaAtiva = null;
            wmPausaAtivo = null;
        });
    }

    /**
     * Cortina em tela cheia quando a criança abre um app não autorizado ou tenta usar
     * Recentes após o tempo de tela acabar. Garante bloqueio imediato mesmo se a MIUI atrasar o Lumi.
     */
    public static void mostrarBloqueioAppAcimaDeTudo(Context ctx, String nomeApp) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        final String msg = (nomeApp != null && !nomeApp.isEmpty())
                ? (nomeApp + " não está liberado agora. Volte para o Nobi!")
                : "Este aplicativo não está liberado agora. Volte para o Nobi!";
        MAIN.post(() -> {
            if (viewBloqueioAtiva != null || !podeDesenharOverlay(appCtx)) return;
            View v = criarCortinaTelaCheia(appCtx, "🔒", "App Bloqueado", msg, CorDoSistema.texto(appCtx, "destaque", "#38BDF8"), true);
            if (v != null) {
                viewBloqueioAtiva = v;
                wmBloqueioAtivo = (WindowManager) appCtx.getSystemService(Context.WINDOW_SERVICE);
            }
        });
    }

    public static void fecharBloqueioApp() {
        MAIN.post(() -> {
            removerViewSegura(wmBloqueioAtivo, viewBloqueioAtiva);
            viewBloqueioAtiva = null;
            wmBloqueioAtivo = null;
        });
    }

    private static View criarCortinaTelaCheia(
            Context appCtx, String emoji, String titulo, String msg, String corHex, boolean fecharAoClicar) {
        try {
            WindowManager wm = (WindowManager) appCtx.getSystemService(Context.WINDOW_SERVICE);
            if (wm == null) return null;
            float d = appCtx.getResources().getDisplayMetrics().density;
            int cor = parseCorSegura(appCtx, corHex);

            LinearLayout raiz = new LinearLayout(appCtx);
            raiz.setOrientation(LinearLayout.VERTICAL);
            raiz.setGravity(Gravity.CENTER);
            raiz.setBackgroundColor(CorDoSistema.cor(appCtx, "breu", "#F5050B18"));
            int pad = Math.round(28 * d);
            raiz.setPadding(pad, pad, pad, pad);

            TextView tvEmoji = new TextView(appCtx);
            tvEmoji.setText(emoji);
            tvEmoji.setTextSize(TypedValue.COMPLEX_UNIT_SP, 54f);
            tvEmoji.setGravity(Gravity.CENTER);
            raiz.addView(tvEmoji);

            TextView tvTit = new TextView(appCtx);
            tvTit.setText(titulo);
            tvTit.setTextColor(Color.WHITE);
            tvTit.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f);
            tvTit.setTypeface(Typeface.DEFAULT_BOLD);
            tvTit.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams lpTit = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lpTit.topMargin = Math.round(12 * d);
            tvTit.setLayoutParams(lpTit);
            raiz.addView(tvTit);

            TextView tvMsg = new TextView(appCtx);
            tvMsg.setText(msg);
            tvMsg.setTextColor(Color.parseColor("#CBD5E1"));
            tvMsg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
            tvMsg.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams lpMsg = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lpMsg.topMargin = Math.round(10 * d);
            lpMsg.bottomMargin = Math.round(22 * d);
            tvMsg.setLayoutParams(lpMsg);
            raiz.addView(tvMsg);

            Button btn = new Button(appCtx);
            btn.setText("🤖 Voltar para o Nobi");
            btn.setTextColor(Color.WHITE);
            btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
            btn.setTypeface(Typeface.DEFAULT_BOLD);
            GradientDrawable bgBtn = new GradientDrawable();
            bgBtn.setColor(cor);
            bgBtn.setCornerRadius(16 * d);
            btn.setBackground(bgBtn);
            btn.setPadding(Math.round(24 * d), Math.round(14 * d), Math.round(24 * d), Math.round(14 * d));
            btn.setOnClickListener(v -> {
                if (fecharAoClicar) {
                    fecharBloqueioApp();
                } else {
                    fecharPausaTela();
                }
                try {
                    Intent abrir = new Intent(appCtx, MainActivity.class);
                    abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    appCtx.startActivity(abrir);
                } catch (Exception ignored) {
                }
            });
            raiz.addView(btn);

            int tipoJanela = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
            @SuppressWarnings("deprecation")
            int flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON;

            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.MATCH_PARENT,
                    tipoJanela,
                    flags,
                    PixelFormat.TRANSLUCENT
            );
            wm.addView(raiz, lp);
            return raiz;
        } catch (Exception e) {
            return null;
        }
    }

    private static void removerViewSegura(WindowManager wm, View v) {
        if (wm == null || v == null) return;
        try {
            wm.removeViewImmediate(v);
        } catch (Exception e1) {
            try {
                wm.removeView(v);
            } catch (Exception ignored) {
            }
        }
    }

    /** Tira da barra de notificações o aviso de reserva (usado quando o Lumi não pode aparecer por cima). */
    public static void cancelarNotificacao() {
        MAIN.removeCallbacks(CANCELAR_NOTIFICACAO);
        Context c = ctxNotificacao;
        if (c == null) return;
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_OVERLAY_ID);
        } catch (Exception ignored) {
        }
    }

    private static boolean podeDesenharOverlay(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            return Settings.canDrawOverlays(ctx);
        } catch (Exception e) {
            return false;
        }
    }

    /** Aviso sem cor própria (#00E5FF, a neutra) usa a do sistema; verde, amarelo e vermelho têm significado e ficam. */
    private static int parseCorSegura(Context ctx, String corHex) {
        try {
            if (corHex != null && corHex.trim().startsWith("#") && !"#00E5FF".equalsIgnoreCase(corHex.trim())) {
                return Color.parseColor(corHex.trim());
            }
        } catch (Exception ignored) {
        }
        return CorDoSistema.cor(ctx, "neon", "#00E5FF");
    }

    @SuppressWarnings("deprecation")
    private static void mostrarFallbackNotificacao(Context ctx, String titulo, String msg) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CANAL_OVERLAY) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CANAL_OVERLAY, "Alertas Prioritários Nobi", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Avisos imediatos de tempo liberado e missões");
                nm.createNotificationChannel(ch);
            }
            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(ctx, CANAL_OVERLAY)
                    : new Notification.Builder(ctx);
            // Tocar abre o Lumi (e o aviso some); sem toque, some sozinho junto com o pop-up do app
            Intent abrir = new Intent(ctx, MainActivity.class);
            abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int flagsPi = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flagsPi |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(ctx, NOTIF_OVERLAY_ID, abrir, flagsPi);
            b.setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(titulo)
                    .setContentText(msg)
                    .setContentIntent(pi)
                    .setPriority(Notification.PRIORITY_HIGH)
                    .setAutoCancel(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                b.setTimeoutAfter(DURACAO_AVISO_MS);
            }
            ctxNotificacao = ctx.getApplicationContext();
            nm.notify(NOTIF_OVERLAY_ID, b.build());
            MAIN.removeCallbacks(CANCELAR_NOTIFICACAO);
            MAIN.postDelayed(CANCELAR_NOTIFICACAO, DURACAO_AVISO_MS);
        } catch (Exception ignored) {
        }
    }
}

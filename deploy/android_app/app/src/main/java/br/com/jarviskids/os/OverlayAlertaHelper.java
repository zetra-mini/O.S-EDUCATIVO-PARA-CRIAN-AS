package br.com.jarviskids.os;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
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
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static View viewAtiva = null;
    private static WindowManager wmAtivo = null;
    private static Runnable removerAgendado = null;

    private OverlayAlertaHelper() {
    }

    public static void mostrar(Context ctx, String titulo, String mensagem, String corHex) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        final String tit = (titulo != null && !titulo.trim().isEmpty()) ? titulo.trim() : "Aviso do JARVIS";
        final String msg = (mensagem != null) ? mensagem.trim() : "";
        final int corBorda = parseCorSegura(corHex);

        MAIN.post(() -> {
            if (!podeDesenharOverlay(appCtx)) {
                mostrarFallbackNotificacao(appCtx, tit, msg);
                return;
            }
            try {
                fecharAtual();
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
                bg.setColor(Color.parseColor("#F207172B"));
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
                btnOk.setOnClickListener(v -> fecharAtual());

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

                wm.addView(wrapper, lp);
                wmAtivo = wm;
                viewAtiva = wrapper;
                removerAgendado = OverlayAlertaHelper::fecharAtual;
                MAIN.postDelayed(removerAgendado, 7500L);
            } catch (Exception e) {
                mostrarFallbackNotificacao(appCtx, tit, msg);
            }
        });
    }

    public static void fecharAtual() {
        MAIN.post(() -> {
            if (removerAgendado != null) {
                MAIN.removeCallbacks(removerAgendado);
                removerAgendado = null;
            }
            if (wmAtivo != null && viewAtiva != null) {
                try {
                    wmAtivo.removeViewImmediate(viewAtiva);
                } catch (Exception ignored) {
                }
            }
            viewAtiva = null;
            wmAtivo = null;
        });
    }

    private static boolean podeDesenharOverlay(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            return Settings.canDrawOverlays(ctx);
        } catch (Exception e) {
            return false;
        }
    }

    private static int parseCorSegura(String corHex) {
        try {
            if (corHex != null && corHex.trim().startsWith("#")) {
                return Color.parseColor(corHex.trim());
            }
        } catch (Exception ignored) {
        }
        return Color.parseColor("#00E5FF");
    }

    @SuppressWarnings("deprecation")
    private static void mostrarFallbackNotificacao(Context ctx, String titulo, String msg) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CANAL_OVERLAY) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CANAL_OVERLAY, "Alertas Prioritários JARVIS", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Avisos imediatos de tempo liberado e missões");
                nm.createNotificationChannel(ch);
            }
            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(ctx, CANAL_OVERLAY)
                    : new Notification.Builder(ctx);
            b.setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(titulo)
                    .setContentText(msg)
                    .setPriority(Notification.PRIORITY_HIGH)
                    .setAutoCancel(true);
            nm.notify(NOTIF_OVERLAY_ID, b.build());
        } catch (Exception ignored) {
        }
    }
}

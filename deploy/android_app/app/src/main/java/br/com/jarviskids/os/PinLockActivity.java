package br.com.jarviskids.os;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Tela nativa de bloqueio com PIN dos pais exibida por cima de Configurações,
 * APKPure, Play Store e Instalador de Pacotes.
 */
public class PinLockActivity extends Activity {

    public static final String EXTRA_PACOTE = "pacote_bloqueado";
    public static final String EXTRA_SO_FECHAR_AO_VOLTAR = "so_fechar_ao_voltar";
    private static volatile boolean visivel = false;

    private final StringBuilder pinDigitado = new StringBuilder();
    private TextView subView;
    private TextView dotsView;
    private TextView statusView;
    private boolean validando = false;
    private boolean soFecharAoVoltar = false;

    public static boolean isVisivel() {
        return visivel;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(CorDoSistema.cor(this, "breu", "#050C1A"));
        int pad = dp(22);
        root.setPadding(pad, pad, pad, pad);

        TextView icon = new TextView(this);
        icon.setText("🔒");
        icon.setTextSize(46);
        icon.setGravity(Gravity.CENTER);
        root.addView(icon);

        TextView titulo = new TextView(this);
        titulo.setText("Área Protegida pelos Pais");
        titulo.setTextColor(Color.WHITE);
        titulo.setTextSize(22);
        titulo.setTypeface(null, Typeface.BOLD);
        titulo.setGravity(Gravity.CENTER);
        root.addView(titulo);

        subView = new TextView(this);
        subView.setTextColor(CorDoSistema.cor(this, "apoio", "#94A3B8"));
        subView.setTextSize(14);
        subView.setGravity(Gravity.CENTER);
        subView.setPadding(0, dp(6), 0, dp(16));
        root.addView(subView);

        dotsView = new TextView(this);
        dotsView.setText("— — — —");
        dotsView.setTextColor(CorDoSistema.cor(this, "destaque", "#38BDF8"));
        dotsView.setTextSize(28);
        dotsView.setTypeface(null, Typeface.BOLD);
        dotsView.setGravity(Gravity.CENTER);
        dotsView.setPadding(0, dp(4), 0, dp(8));
        root.addView(dotsView);

        statusView = new TextView(this);
        statusView.setText("");
        statusView.setTextColor(Color.parseColor("#F87171"));
        statusView.setTextSize(14);
        statusView.setGravity(Gravity.CENTER);
        statusView.setMinHeight(dp(24));
        root.addView(statusView);

        aplicarIntent(getIntent());

        GridLayout grid = new GridLayout(this);
        grid.setColumnCount(3);
        grid.setRowCount(4);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        glp.topMargin = dp(8);
        grid.setLayoutParams(glp);

        String[] teclas = {"1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"};
        for (final String t : teclas) {
            Button b = new Button(this);
            b.setText(t);
            b.setTextSize(20);
            b.setTypeface(null, Typeface.BOLD);
            b.setTextColor(Color.WHITE);
            GradientDrawable bg = new GradientDrawable();
            bg.setCornerRadius(dp(16));
            if ("OK".equals(t)) {
                bg.setColor(CorDoSistema.cor(this, "cor", "#0284C7"));
            } else if ("⌫".equals(t)) {
                bg.setColor(CorDoSistema.cor(this, "toque", "#334155"));
            } else {
                bg.setColor(CorDoSistema.cor(this, "poco", "#0F172A"));
                bg.setStroke(dp(1), CorDoSistema.cor(this, "borda", "#1E3A5F"));
            }
            b.setBackground(bg);

            GridLayout.LayoutParams lp = new GridLayout.LayoutParams();
            lp.width = dp(82);
            lp.height = dp(62);
            lp.setMargins(dp(7), dp(7), dp(7), dp(7));
            b.setLayoutParams(lp);
            b.setOnClickListener(v -> aoTocarTecla(t));
            grid.addView(b);
        }
        root.addView(grid);

        Button btnVoltar = new Button(this);
        btnVoltar.setText(Idioma.t(this, "⬅ Voltar para o Nobi", "⬅ Back to Nobi", "⬅ Volver a Nobi"));
        btnVoltar.setTextColor(Color.WHITE);
        btnVoltar.setTextSize(15);
        btnVoltar.setTypeface(null, Typeface.BOLD);
        GradientDrawable bgVoltar = new GradientDrawable();
        bgVoltar.setCornerRadius(dp(14));
        bgVoltar.setColor(CorDoSistema.cor(this, "cartao2", "#1E293B"));
        btnVoltar.setBackground(bgVoltar);
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(50));
        vlp.topMargin = dp(18);
        btnVoltar.setLayoutParams(vlp);
        btnVoltar.setOnClickListener(v -> voltarParaJarvis());
        root.addView(btnVoltar);

        setContentView(root);

        // Android 13+: o botão voltar não chama mais onBackPressed. Sem isto, "voltar" só fechava a tela do
        // PIN e as Configurações apareciam atrás, sem senha
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::voltarParaJarvis);
        }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void atualizarPontos() {
        if (pinDigitado.length() == 0) {
            dotsView.setText("— — — —");
            return;
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < pinDigitado.length(); i++) {
            if (i > 0) sb.append(" ");
            sb.append("●");
        }
        dotsView.setText(sb.toString());
    }

    private void aoTocarTecla(String t) {
        if (validando) return;
        statusView.setText("");
        if ("⌫".equals(t)) {
            if (pinDigitado.length() > 0) {
                pinDigitado.deleteCharAt(pinDigitado.length() - 1);
                atualizarPontos();
            }
            return;
        }
        if ("OK".equals(t)) {
            validarPinAtual(true);
            return;
        }
        if (pinDigitado.length() < 8) {
            pinDigitado.append(t);
            atualizarPontos();
            if (pinDigitado.length() >= 4) {
                // O PIN pode ter de 4 a 8 números: confere sozinho a cada um, sem acusar erro no meio
                validarPinAtual(pinDigitado.length() == 8);
            }
        }
    }

    private void validarPinAtual(final boolean acusarErro) {
        final String tentativa = pinDigitado.toString().trim();
        if (tentativa.isEmpty()) return;
        if (acusarErro) {
            validando = true;
            statusView.setTextColor(CorDoSistema.cor(this, "destaque", "#38BDF8"));
            statusView.setText("Verificando...");
        }

        new Thread(() -> {
            boolean ok = checarPinServidorLocal(tentativa);
            runOnUiThread(() -> {
                if (isFinishing()) return;
                if (acusarErro) validando = false;
                if (ok) {
                    AppLockMonitorService.liberarComPin(5 * 60 * 1000L);
                    Toast.makeText(PinLockActivity.this, Idioma.t(PinLockActivity.this, "🔓 Liberado. Ao sair daqui, o PIN é pedido de novo.",
                            "🔓 Unlocked. Leave this screen and the PIN is asked again.", "🔓 Desbloqueado. Al salir, se pide el PIN otra vez."), Toast.LENGTH_SHORT).show();
                    finish();
                } else if (acusarErro) {
                    vibrarErro();
                    pinDigitado.setLength(0);
                    atualizarPontos();
                    statusView.setTextColor(Color.parseColor("#F87171"));
                    statusView.setText("❌ PIN incorreto! Tente novamente.");
                }
            });
        }, "PinValidate").start();
    }

    private boolean checarPinServidorLocal(String pin) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL("http://127.0.0.1:8000/api/admin/pin/validar_local").openConnection();
            LumiSegredoLocal.aplicar(con, getApplicationContext());
            con.setRequestMethod("POST");
            con.setConnectTimeout(2500);
            con.setReadTimeout(2500);
            con.setDoOutput(true);
            con.setRequestProperty("Content-Type", "application/json");
            JSONObject body = new JSONObject();
            body.put("pin", pin);
            try (OutputStream os = con.getOutputStream()) {
                os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            if (con.getResponseCode() == 200) {
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(con.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                }
                JSONObject res = new JSONObject(sb.toString());
                return res.optBoolean("ok", false);
            }
        } catch (Exception ignored) {
            // Servidor fora do ar (ainda subindo no boot, ou caiu): confere com o resumo que ele grava
            return PinLocal.confere(new java.io.File(getFilesDir(), "jarvis_data/pin_local.dat"), pin);
        } finally {
            if (con != null) con.disconnect();
        }
        return false;
    }

    private void vibrarErro() {
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(140, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(140);
                }
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        aplicarIntent(intent);
    }

    private void aplicarIntent(Intent intent) {
        String pkg = intent != null ? intent.getStringExtra(EXTRA_PACOTE) : "";
        soFecharAoVoltar = intent != null && intent.getBooleanExtra(EXTRA_SO_FECHAR_AO_VOLTAR, false);
        String nomeApp = AppLockMonitorService.nomeAmigavelPacote(pkg);
        if (subView != null) {
            subView.setText(nomeApp + "\n" + Idioma.t(this, "Digite o PIN dos pais. Saiu daqui, pede de novo.",
                    "Enter the parents' PIN. Leave and it asks again.", "Escribe el PIN de los padres. Al salir, lo pide otra vez."));
        }
        validando = false;
        pinDigitado.setLength(0);
        if (dotsView != null) atualizarPontos();
        if (statusView != null) statusView.setText("");
    }

    private void voltarParaJarvis() {
        if (soFecharAoVoltar) {
            finish();
            return;
        }
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        } catch (Exception ignored) {
        }
        finish();
    }

    @Override
    public void onBackPressed() {
        voltarParaJarvis();
    }

    // "Visível" acompanha a tela de verdade. Antes só voltava a falso no onDestroy: quem saía do PIN
    // pelo botão Início deixava a trava achando que o PIN ainda estava aberto, e ela parava de pedir.
    @Override
    protected void onStart() {
        super.onStart();
        visivel = true;
    }

    @Override
    protected void onStop() {
        visivel = false;
        if (!validando) {
            pinDigitado.setLength(0);
            atualizarPontos();
        }
        AppLockMonitorService.pinSaiuDaTela();
        AppLockMonitorService.verificarEmBreve(400L);
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        visivel = false;
        super.onDestroy();
    }
}

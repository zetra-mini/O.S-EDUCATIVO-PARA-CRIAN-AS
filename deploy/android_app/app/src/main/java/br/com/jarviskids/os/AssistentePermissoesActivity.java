package br.com.jarviskids.os;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Assistente obrigatório de configuração inicial para pais.
 * Garante que Acesso ao Uso, Sobrepor a Outros Apps e Acessibilidade estejam
 * ligados antes de liberar o aparelho para a criança (evitando fuga pelas abas abertas).
 */
public class AssistentePermissoesActivity extends Activity {

    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final String KEY_PULADO = "assistente_permissoes_pulado";
    private static final int REQ_MIDIA = 9401;

    private TextView tvResumo;
    private PassoUI uiUso;
    private PassoUI uiSobrepor;
    private PassoUI uiAcess;
    private PassoUI uiMidia;
    private Button btnConcluir;

    private static class PassoUI {
        LinearLayout card;
        TextView badge;
        Button botao;
    }

    public static boolean todasObrigatoriasAtivas(Context ctx) {
        if (ctx == null) return true;
        boolean uso = AppLockMonitorService.temPermissaoUso(ctx);
        boolean sobrepor = AppLockMonitorService.temPermissaoSobrepor(ctx);
        boolean acess = LumiKioskAccessibilityService.isHabilitado(ctx)
                || LumiKioskAccessibilityService.isConectado();
        return uso && sobrepor && acess;
    }

    public static boolean deveMostrarNaInicializacao(Context ctx) {
        if (ctx == null || todasObrigatoriasAtivas(ctx)) return false;
        try {
            return !ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getBoolean(KEY_PULADO, false);
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean temMicrofoneECamera(Context ctx) {
        if (Build.VERSION.SDK_INT < 23) return true;
        return ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                && ctx.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        montarInterface();
    }

    @Override
    protected void onResume() {
        super.onResume();
        atualizarStatus();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        atualizarStatus();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (todasObrigatoriasAtivas(this)) {
            concluir();
        } else {
            pularConfiguracao();
        }
    }

    private void montarInterface() {
        float d = getResources().getDisplayMetrics().density;
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#050B18"));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(18 * d);
        root.setPadding(pad, Math.round(28 * d), pad, Math.round(32 * d));
        scroll.addView(root);

        TextView titulo = new TextView(this);
        titulo.setText("🛡️ Configuração Inicial dos Pais");
        titulo.setTextColor(Color.WHITE);
        titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21f);
        titulo.setTypeface(Typeface.DEFAULT_BOLD);
        titulo.setGravity(Gravity.CENTER);
        root.addView(titulo);

        tvResumo = new TextView(this);
        tvResumo.setText("Antes de entregar o celular para a criança, ative estas 3 proteções. Leva menos de 1 minuto e você só faz isso uma vez:");
        tvResumo.setTextColor(Color.parseColor("#CBD5E1"));
        tvResumo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        tvResumo.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lpRes = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpRes.topMargin = Math.round(8 * d);
        lpRes.bottomMargin = Math.round(16 * d);
        tvResumo.setLayoutParams(lpRes);
        root.addView(tvResumo);

        uiUso = criarCardPasso(
                root,
                "1. Acesso ao Uso (Obrigatório)",
                "Permite saber quando outro app foi aberto para bloquear Configurações e controlar o tempo de tela.",
                "Toque abaixo → procure 'Lumi Kids' na lista → ligue a chave → volte para cá.",
                "⚙️ Abrir Acesso ao Uso",
                v -> abrirConfiguracao(Settings.ACTION_USAGE_ACCESS_SETTINGS, false)
        );

        uiSobrepor = criarCardPasso(
                root,
                "2. Aparecer por Cima (Obrigatório)",
                "Permite mostrar a senha dos pais, as tarefas e a pausa de tela por cima de vídeos e jogos.",
                "Toque abaixo → ligue 'Permitir sobreposição a outros apps' → volte para cá.",
                "🪟 Abrir Sobrepor Apps",
                v -> abrirConfiguracao(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true)
        );

        uiAcess = criarCardPasso(
                root,
                "3. Acessibilidade (Obrigatório)",
                "Bloqueia os botões de baixo (abas abertas / sair) para a criança não fugir do Lumi.",
                "Toque abaixo → toque em 'Apps transferidos' (ou 'Lumi Kids') → ligue 'Usar Lumi Kids' → toque em OK/Permitir.",
                "🔒 Abrir Acessibilidade",
                v -> abrirConfiguracao(Settings.ACTION_ACCESSIBILITY_SETTINGS, false)
        );

        uiMidia = criarCardPasso(
                root,
                "4. Microfone e Câmera (Opcional)",
                "Para a criança conversar por voz com o Lumi e atender chamadas da família.",
                "Toque abaixo e escolha 'Durante o uso do app'.",
                "🎤 Liberar Microfone e Câmera",
                v -> solicitarMidia()
        );

        btnConcluir = new Button(this);
        btnConcluir.setText("🚀 Tudo Pronto! Entrar no Lumi");
        btnConcluir.setTextColor(Color.WHITE);
        btnConcluir.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
        btnConcluir.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams lpBtn = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpBtn.topMargin = Math.round(10 * d);
        btnConcluir.setLayoutParams(lpBtn);
        btnConcluir.setPadding(pad, Math.round(14 * d), pad, Math.round(14 * d));
        btnConcluir.setOnClickListener(v -> concluir());
        root.addView(btnConcluir);

        Button btnPular = new Button(this);
        btnPular.setText("⏭️ Pular e configurar depois");
        btnPular.setTextColor(Color.parseColor("#CBD5E1"));
        btnPular.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        btnPular.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bgPular = new GradientDrawable();
        bgPular.setCornerRadius(12 * d);
        bgPular.setColor(Color.parseColor("#0F172A"));
        bgPular.setStroke(Math.round(1.5f * d), Color.parseColor("#334155"));
        btnPular.setBackground(bgPular);
        LinearLayout.LayoutParams lpPular = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpPular.topMargin = Math.round(10 * d);
        btnPular.setLayoutParams(lpPular);
        btnPular.setPadding(pad, Math.round(12 * d), pad, Math.round(12 * d));
        btnPular.setOnClickListener(v -> pularConfiguracao());
        root.addView(btnPular);

        setContentView(scroll);
    }

    private PassoUI criarCardPasso(
            LinearLayout parent,
            String titulo,
            String porque,
            String comoFazer,
            String textoBotao,
            View.OnClickListener acao) {
        float d = getResources().getDisplayMetrics().density;
        int pad = Math.round(14 * d);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(pad, pad, pad, pad);
        LinearLayout.LayoutParams lpCard = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpCard.bottomMargin = Math.round(12 * d);
        card.setLayoutParams(lpCard);

        LinearLayout topo = new LinearLayout(this);
        topo.setOrientation(LinearLayout.HORIZONTAL);
        topo.setGravity(Gravity.CENTER_VERTICAL);

        TextView tvTit = new TextView(this);
        tvTit.setText(titulo);
        tvTit.setTextColor(Color.WHITE);
        tvTit.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
        tvTit.setTypeface(Typeface.DEFAULT_BOLD);
        tvTit.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.0f));
        topo.addView(tvTit);

        TextView badge = new TextView(this);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setPadding(Math.round(9 * d), Math.round(4 * d), Math.round(9 * d), Math.round(4 * d));
        topo.addView(badge);
        card.addView(topo);

        TextView tvPq = new TextView(this);
        tvPq.setText(porque);
        tvPq.setTextColor(Color.parseColor("#E2E8F0"));
        tvPq.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        LinearLayout.LayoutParams lpPq = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpPq.topMargin = Math.round(6 * d);
        tvPq.setLayoutParams(lpPq);
        card.addView(tvPq);

        TextView tvComo = new TextView(this);
        tvComo.setText("👉 " + comoFazer);
        tvComo.setTextColor(Color.parseColor("#7DD3FC"));
        tvComo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        LinearLayout.LayoutParams lpComo = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpComo.topMargin = Math.round(5 * d);
        lpComo.bottomMargin = Math.round(10 * d);
        tvComo.setLayoutParams(lpComo);
        card.addView(tvComo);

        Button btn = new Button(this);
        btn.setText(textoBotao);
        btn.setTextColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bgBtn = new GradientDrawable();
        bgBtn.setColor(Color.parseColor("#0284C7"));
        bgBtn.setCornerRadius(12 * d);
        btn.setBackground(bgBtn);
        btn.setPadding(pad, Math.round(10 * d), pad, Math.round(10 * d));
        btn.setOnClickListener(acao);
        card.addView(btn);

        parent.addView(card);
        PassoUI ui = new PassoUI();
        ui.card = card;
        ui.badge = badge;
        ui.botao = btn;
        return ui;
    }

    private void atualizarCard(PassoUI ui, boolean ativo, boolean opcional) {
        float d = getResources().getDisplayMetrics().density;
        GradientDrawable bgCard = new GradientDrawable();
        bgCard.setColor(Color.parseColor(ativo ? "#071E19" : "#0D182D"));
        bgCard.setCornerRadius(16 * d);
        bgCard.setStroke(Math.round(2 * d), Color.parseColor(ativo ? "#10B981" : (opcional ? "#475569" : "#38BDF8")));
        ui.card.setBackground(bgCard);

        GradientDrawable bgBadge = new GradientDrawable();
        bgBadge.setCornerRadius(99 * d);
        bgBadge.setColor(Color.parseColor(ativo ? "#065F46" : (opcional ? "#334155" : "#78350F")));
        ui.badge.setBackground(bgBadge);
        ui.badge.setTextColor(Color.parseColor(ativo ? "#6EE7B7" : (opcional ? "#CBD5E1" : "#FDE68A")));
        ui.badge.setText(ativo ? "✅ Ativo" : (opcional ? "Opcional" : "⏳ Falta ativar"));
        ui.botao.setVisibility(ativo ? View.GONE : View.VISIBLE);
    }

    private void atualizarStatus() {
        boolean uso = AppLockMonitorService.temPermissaoUso(this);
        boolean sobrepor = AppLockMonitorService.temPermissaoSobrepor(this);
        boolean acess = LumiKioskAccessibilityService.isHabilitado(this)
                || LumiKioskAccessibilityService.isConectado();
        boolean midia = temMicrofoneECamera(this);

        atualizarCard(uiUso, uso, false);
        atualizarCard(uiSobrepor, sobrepor, false);
        atualizarCard(uiAcess, acess, false);
        atualizarCard(uiMidia, midia, true);

        boolean pronto = uso && sobrepor && acess;
        float d = getResources().getDisplayMetrics().density;
        GradientDrawable bgConcluir = new GradientDrawable();
        bgConcluir.setCornerRadius(14 * d);
        bgConcluir.setColor(Color.parseColor(pronto ? "#10B981" : "#1E293B"));
        btnConcluir.setBackground(bgConcluir);
        btnConcluir.setEnabled(pronto);
        btnConcluir.setAlpha(pronto ? 1.0f : 0.6f);
        btnConcluir.setText(pronto
                ? "🚀 Tudo Pronto! Entrar no Lumi"
                : "Ative os 3 passos obrigatórios acima para continuar");
    }

    private void abrirConfiguracao(String acao, boolean comPacote) {
        // Libera temporariamente o monitor enquanto os pais configuram as permissões do aparelho
        AppLockMonitorService.liberarTemporariamente(120000L);
        try {
            Intent i = comPacote
                    ? new Intent(acao, Uri.parse("package:" + getPackageName()))
                    : new Intent(acao);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(fallback);
            } catch (Exception ignored) {
            }
        }
    }

    private void solicitarMidia() {
        if (Build.VERSION.SDK_INT >= 23) {
            VoltaAoLumi.abriuDeProposito();
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA}, REQ_MIDIA);
        }
    }

    private void pularConfiguracao() {
        try {
            getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_PULADO, true)
                    .apply();
        } catch (Exception ignored) {
        }
        Toast.makeText(this, "Você pode ativar a proteção depois no Painel dos Pais.", Toast.LENGTH_SHORT).show();
        finish();
    }

    private void concluir() {
        if (!todasObrigatoriasAtivas(this)) return;
        try {
            getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_PULADO, false)
                    .apply();
        } catch (Exception ignored) {
        }
        AppLockMonitorService.travarAgora();
        AppLockMonitorService.garantirEstado(getApplicationContext());
        finish();
    }
}

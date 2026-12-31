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
 *
 * Esta tela aparece no celular que fica com a criança, então todo botão que abre algo do Android
 * pede o PIN dos pais antes. Sem isso, um toque liberava as Configurações sem senha.
 */
public class AssistentePermissoesActivity extends Activity {

    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final String KEY_PULADO = "assistente_permissoes_pulado";
    private static final int REQ_MIDIA = 9401;
    /** "Voltar" só adia: vale até o app ser fechado (um toque sem querer não esconde o aviso para sempre). */
    private static volatile boolean adiado = false;

    private static final String KEY_ACAO_PENDENTE = "acao_apos_pin";
    private static final int ACAO_NENHUMA = 0;
    private static final int ACAO_USO = 1;
    private static final int ACAO_SOBREPOR = 2;
    private static final int ACAO_ACESSIBILIDADE = 3;
    private static final int ACAO_MIDIA = 4;
    private static final int ACAO_PULAR = 5;

    /** O que o botão tocado vai fazer depois que os pais acertarem o PIN (salvo no Bundle se o Android recriar a tela). */
    private int acaoPendente = ACAO_NENHUMA;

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
        if (ctx == null || adiado || todasObrigatoriasAtivas(ctx)) return false;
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
        if (savedInstanceState != null) {
            acaoPendente = savedInstanceState.getInt(KEY_ACAO_PENDENTE, ACAO_NENHUMA);
        }
        montarInterface();
        // Android 13+: o botão voltar não chama mais onBackPressed
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::voltar);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putInt(KEY_ACAO_PENDENTE, acaoPendente);
    }

    @Override
    protected void onResume() {
        super.onResume();
        atualizarStatus();
        int acao = acaoPendente;
        acaoPendente = ACAO_NENHUMA;
        if (acao != ACAO_NENHUMA && AppLockMonitorService.isLiberadoPorPin()) {
            executarAcao(acao);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_MIDIA) {
            AppLockMonitorService.travarAgora();
        }
        atualizarStatus();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        voltar();
    }

    private void voltar() {
        if (todasObrigatoriasAtivas(this)) {
            concluir();
        } else {
            adiado = true;
            finish();
        }
    }

    private String t(String pt, String en, String es) {
        return Idioma.t(this, pt, en, es);
    }

    private void montarInterface() {
        float d = getResources().getDisplayMetrics().density;
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(CorDoSistema.cor(this, "breu", "#050B18"));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(18 * d);
        root.setPadding(pad, Math.round(28 * d), pad, Math.round(32 * d));
        scroll.addView(root);

        TextView titulo = new TextView(this);
        titulo.setText(t("🛡️ Configuração Inicial dos Pais", "🛡️ Parents' first setup", "🛡️ Configuración inicial de los padres"));
        titulo.setTextColor(Color.WHITE);
        titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21f);
        titulo.setTypeface(Typeface.DEFAULT_BOLD);
        titulo.setGravity(Gravity.CENTER);
        root.addView(titulo);

        tvResumo = new TextView(this);
        tvResumo.setText(t(
                "Antes de entregar o celular para a criança, ligue estas 3 proteções. Cada botão pede o PIN dos pais (se ainda não criaram o de vocês, é 1234).",
                "Before handing the phone to your child, turn on these 3 protections. Each button asks for the parents' PIN (if you have not created yours yet, it is 1234).",
                "Antes de entregar el teléfono al niño, active estas 3 protecciones. Cada botón pide el PIN de los padres (si aún no crearon el suyo, es 1234)."));
        tvResumo.setTextColor(Color.parseColor("#CBD5E1"));
        tvResumo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        tvResumo.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lpRes = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpRes.topMargin = Math.round(8 * d);
        lpRes.bottomMargin = Math.round(16 * d);
        tvResumo.setLayoutParams(lpRes);
        root.addView(tvResumo);

        String app = getString(R.string.app_name);
        String servicoTrava = getString(R.string.acessibilidade_kiosk_nome);

        uiUso = criarCardPasso(
                root,
                t("1. Acesso ao Uso (Obrigatório)", "1. Usage access (Required)", "1. Acceso de uso (Obligatorio)"),
                t("Permite saber quando outro app foi aberto para bloquear Configurações e controlar o tempo de tela.",
                        "Lets the app know when another app is opened, to lock Settings and control screen time.",
                        "Permite saber cuándo se abre otra app para bloquear Ajustes y controlar el tiempo de pantalla."),
                t("Toque abaixo → procure '" + app + "' na lista → ligue a chave → volte para cá.",
                        "Tap below → find '" + app + "' in the list → turn it on → come back here.",
                        "Toque abajo → busque '" + app + "' en la lista → actívelo → vuelva aquí."),
                t("⚙️ Abrir Acesso ao Uso", "⚙️ Open Usage access", "⚙️ Abrir Acceso de uso"),
                v -> comPin(ACAO_USO)
        );

        uiSobrepor = criarCardPasso(
                root,
                t("2. Aparecer por Cima (Obrigatório)", "2. Display over other apps (Required)", "2. Mostrar encima (Obligatorio)"),
                t("Permite mostrar a senha dos pais, as tarefas e a pausa de tela por cima de vídeos e jogos.",
                        "Shows the parents' PIN, tasks and the screen pause on top of videos and games.",
                        "Permite mostrar el PIN, las tareas y la pausa de pantalla encima de videos y juegos."),
                t("Toque abaixo → ligue 'Permitir sobreposição a outros apps' → volte para cá.",
                        "Tap below → turn on 'Allow display over other apps' → come back here.",
                        "Toque abajo → active 'Mostrar sobre otras apps' → vuelva aquí."),
                t("🪟 Abrir Sobrepor Apps", "🪟 Open display over apps", "🪟 Abrir mostrar encima"),
                v -> comPin(ACAO_SOBREPOR)
        );

        uiAcess = criarCardPasso(
                root,
                t("3. Acessibilidade (Obrigatório)", "3. Accessibility (Required)", "3. Accesibilidad (Obligatorio)"),
                t("Bloqueia os botões de baixo (abas abertas / sair) para a criança não sair do " + app + ".",
                        "Blocks the bottom buttons (recent apps / leave) so the child stays in " + app + ".",
                        "Bloquea los botones de abajo (apps recientes / salir) para que el niño no salga de " + app + "."),
                t("Toque abaixo → abra 'Apps transferidos' ou 'Apps instalados' → '" + servicoTrava + "' → ligue a chave → toque em Permitir.",
                        "Tap below → open 'Downloaded apps' or 'Installed apps' → '" + servicoTrava + "' → turn it on → tap Allow.",
                        "Toque abajo → abra 'Apps descargadas' o 'Apps instaladas' → '" + servicoTrava + "' → actívelo → toque Permitir."),
                t("🔒 Abrir Acessibilidade", "🔒 Open Accessibility", "🔒 Abrir Accesibilidad"),
                v -> comPin(ACAO_ACESSIBILIDADE)
        );

        uiMidia = criarCardPasso(
                root,
                t("4. Microfone e Câmera (Opcional)", "4. Microphone and camera (Optional)", "4. Micrófono y cámara (Opcional)"),
                t("Para a criança conversar por voz com o " + app + " e atender chamadas da família.",
                        "So the child can talk to " + app + " and answer family calls.",
                        "Para que el niño hable con " + app + " y atienda llamadas de la familia."),
                t("Toque abaixo e escolha 'Durante o uso do app'.", "Tap below and choose 'While using the app'.",
                        "Toque abajo y elija 'Mientras se usa la app'."),
                t("🎤 Liberar Microfone e Câmera", "🎤 Allow microphone and camera", "🎤 Permitir micrófono y cámara"),
                v -> comPin(ACAO_MIDIA)
        );

        btnConcluir = new Button(this);
        btnConcluir.setText(textoConcluir(false));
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
        btnPular.setText(t("⏭️ Pular e configurar depois", "⏭️ Skip and set up later", "⏭️ Omitir y configurar después"));
        btnPular.setTextColor(Color.parseColor("#CBD5E1"));
        btnPular.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        btnPular.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bgPular = new GradientDrawable();
        bgPular.setCornerRadius(12 * d);
        bgPular.setColor(CorDoSistema.cor(this, "poco", "#0F172A"));
        bgPular.setStroke(Math.round(1.5f * d), CorDoSistema.cor(this, "linha", "#334155"));
        btnPular.setBackground(bgPular);
        LinearLayout.LayoutParams lpPular = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lpPular.topMargin = Math.round(10 * d);
        btnPular.setLayoutParams(lpPular);
        btnPular.setPadding(pad, Math.round(12 * d), pad, Math.round(12 * d));
        btnPular.setOnClickListener(v -> comPin(ACAO_PULAR));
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
        tvComo.setTextColor(CorDoSistema.cor(this, "claro", "#7DD3FC"));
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
        bgBtn.setColor(CorDoSistema.cor(this, "cor", "#0284C7"));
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
        bgCard.setColor(ativo ? Color.parseColor("#071E19") : CorDoSistema.cor(this, "cartao", "#0D182D"));
        bgCard.setCornerRadius(16 * d);
        bgCard.setStroke(Math.round(2 * d), ativo ? Color.parseColor("#10B981")
                : (opcional ? CorDoSistema.cor(this, "borda", "#475569") : CorDoSistema.cor(this, "destaque", "#38BDF8")));
        ui.card.setBackground(bgCard);

        GradientDrawable bgBadge = new GradientDrawable();
        bgBadge.setCornerRadius(99 * d);
        bgBadge.setColor(opcional && !ativo ? CorDoSistema.cor(this, "toque", "#334155") : Color.parseColor(ativo ? "#065F46" : "#78350F"));
        ui.badge.setBackground(bgBadge);
        ui.badge.setTextColor(Color.parseColor(ativo ? "#6EE7B7" : (opcional ? "#CBD5E1" : "#FDE68A")));
        ui.badge.setText(ativo ? t("✅ Ativo", "✅ On", "✅ Activo")
                : (opcional ? t("Opcional", "Optional", "Opcional") : t("⏳ Falta ativar", "⏳ Still off", "⏳ Falta activar")));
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
        bgConcluir.setColor(pronto ? Color.parseColor("#10B981") : CorDoSistema.cor(this, "cartao2", "#1E293B"));
        btnConcluir.setBackground(bgConcluir);
        btnConcluir.setEnabled(pronto);
        btnConcluir.setAlpha(pronto ? 1.0f : 0.6f);
        btnConcluir.setText(textoConcluir(pronto));
    }

    private String textoConcluir(boolean pronto) {
        String app = getString(R.string.app_name);
        return pronto
                ? t("🚀 Tudo Pronto! Entrar no " + app, "🚀 All set! Open " + app, "🚀 ¡Todo listo! Entrar en " + app)
                : t("Ative os 3 passos obrigatórios acima para continuar",
                        "Turn on the 3 required steps above to continue", "Active los 3 pasos obligatorios para continuar");
    }

    /** Pede o PIN e só depois faz o que o botão pede. Cada toque pede de novo. */
    private void comPin(int acao) {
        acaoPendente = acao;
        AppLockMonitorService.travarAgora();
        Intent i = new Intent(this, PinLockActivity.class);
        String pacote = acao == ACAO_MIDIA ? "nobi:midia"
                : (acao == ACAO_PULAR ? "nobi:assistente" : "com.android.settings");
        i.putExtra(PinLockActivity.EXTRA_PACOTE, pacote);
        i.putExtra(PinLockActivity.EXTRA_SO_FECHAR_AO_VOLTAR, true);
        startActivity(i);
    }

    private void executarAcao(int acao) {
        if (acao == ACAO_USO) {
            abrirConfiguracao(Settings.ACTION_USAGE_ACCESS_SETTINGS, false);
        } else if (acao == ACAO_SOBREPOR) {
            abrirConfiguracao(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true);
        } else if (acao == ACAO_ACESSIBILIDADE) {
            abrirConfiguracao(Settings.ACTION_ACCESSIBILITY_SETTINGS, false);
        } else if (acao == ACAO_MIDIA) {
            solicitarMidia();
        } else if (acao == ACAO_PULAR) {
            pularConfiguracao();
        }
    }

    private void abrirConfiguracao(String acao, boolean comPacote) {
        // A liberação é a do PIN (comPin): vale só enquanto os pais estiverem nas Configurações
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
        } else {
            AppLockMonitorService.travarAgora();
        }
    }

    private void pularConfiguracao() {
        AppLockMonitorService.travarAgora();
        try {
            getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_PULADO, true)
                    .apply();
        } catch (Exception ignored) {
        }
        Toast.makeText(this, t("Você pode ativar a proteção depois no Painel dos Pais.",
                "You can turn the protection on later in the Parent Panel.",
                "Puede activar la protección después en el Panel de Padres."), Toast.LENGTH_SHORT).show();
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

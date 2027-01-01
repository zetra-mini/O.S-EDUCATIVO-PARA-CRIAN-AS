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
import android.widget.Space;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;

/**
 * Assistente obrigatório de configuração inicial para pais: uma tela por permissão, uma depois da outra.
 * Garante que Acesso ao Uso, Sobrepor a Outros Apps e Acessibilidade estejam
 * ligados antes de liberar o aparelho para a criança (evitando fuga pelas abas abertas).
 * Microfone e câmera são opcionais. No primeiro uso ele entra depois do PIN e antes dos códigos QR
 * do Painel (quem abre é a tela de boas-vindas).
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

    /** Acesso ao Uso, Aparecer por Cima, Acessibilidade e Microfone/Câmera, nesta ordem. */
    private static final int PASSOS = 4;

    /** O que o botão tocado vai fazer depois que os pais acertarem o PIN (salvo no Bundle se o Android recriar a tela). */
    private int acaoPendente = ACAO_NENHUMA;

    private ScrollView rolagem;
    private TextView tvPasso;
    private final View[] pontos = new View[PASSOS];
    private final LinearLayout[] telas = new LinearLayout[PASSOS + 1]; // a última é o "tudo pronto"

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
        return !foiPulado(ctx);
    }

    /** No primeiro uso o microfone e a câmera entram junto: a criança nunca vê o pedido do Android. */
    public static boolean deveMostrarNoPrimeiroUso(Context ctx) {
        if (ctx == null || adiado || foiPulado(ctx)) return false;
        return !todasObrigatoriasAtivas(ctx) || !temMicrofoneECamera(ctx);
    }

    private static boolean foiPulado(Context ctx) {
        try {
            return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getBoolean(KEY_PULADO, false);
        } catch (Exception e) {
            return true;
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
        rolagem = new ScrollView(this);
        rolagem.setFillViewport(true);
        rolagem.setBackgroundColor(CorDoSistema.cor(this, "breu", "#050B18"));

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setPadding(dp(22), dp(20), dp(22), dp(18));
        rolagem.addView(raiz);

        // Onde os pais estão: um ponto por proteção (verde = já ligada)
        LinearLayout linha = new LinearLayout(this);
        linha.setGravity(Gravity.CENTER);
        for (int i = 0; i < PASSOS; i++) {
            pontos[i] = new View(this);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(10), dp(10));
            lp.setMargins(dp(4), 0, dp(4), 0);
            linha.addView(pontos[i], lp);
        }
        raiz.addView(linha, largo(0));
        tvPasso = texto("", 13f, Color.parseColor("#94A3B8"), false);
        raiz.addView(tvPasso, largo(8));

        String app = getString(R.string.app_name);
        String servicoTrava = getString(R.string.acessibilidade_kiosk_nome);
        String pular = t("⏭️ Pular e configurar depois", "⏭️ Skip and set up later", "⏭️ Omitir y configurar después");
        String pedePin = t("Pede o PIN dos pais.", "Asks for the parents' PIN.", "Pide el PIN de los padres.");
        if (!new File(getFilesDir(), "jarvis_data/pin_local.dat").isFile()) {
            pedePin += t(" Se vocês ainda não criaram, é 1234.", " If you have not created one yet, it is 1234.",
                    " Si aún no lo crearon, es 1234.");
        }
        View.OnClickListener depois = v -> comPin(ACAO_PULAR);
        View.OnClickListener seguir = v -> concluir();

        telas[0] = criarTela(raiz, "📊", t("Acesso ao Uso", "Usage access", "Acceso de uso"), true,
                t("Assim o " + app + " percebe quando outro app é aberto, para trancar as Configurações e contar o tempo de tela.",
                        "This lets " + app + " know when another app is opened, to lock Settings and count screen time.",
                        "Así " + app + " sabe cuándo se abre otra app, para cerrar Ajustes y contar el tiempo de pantalla."),
                t("1. Toquem no botão abaixo.\n2. Achem '" + app + "' na lista e liguem a chave.\n3. Voltem para cá.",
                        "1. Tap the button below.\n2. Find '" + app + "' in the list and turn it on.\n3. Come back here.",
                        "1. Toquen el botón de abajo.\n2. Busquen '" + app + "' en la lista y actívenlo.\n3. Vuelvan aquí."),
                t("⚙️ Abrir Acesso ao Uso", "⚙️ Open Usage access", "⚙️ Abrir Acceso de uso"), v -> comPin(ACAO_USO),
                pedePin, pular, depois);

        telas[1] = criarTela(raiz, "📱", t("Aparecer por cima", "Display over other apps", "Mostrar encima"), true,
                t("Para o PIN, as missões e a pausa aparecerem por cima de vídeos e jogos.",
                        "So the PIN, tasks and the pause can show on top of videos and games.",
                        "Para que el PIN, las tareas y la pausa aparezcan encima de videos y juegos."),
                t("1. Toquem no botão abaixo.\n2. Liguem 'Permitir sobreposição a outros apps'.\n3. Voltem para cá.",
                        "1. Tap the button below.\n2. Turn on 'Allow display over other apps'.\n3. Come back here.",
                        "1. Toquen el botón de abajo.\n2. Activen 'Mostrar sobre otras apps'.\n3. Vuelvan aquí."),
                t("🔲 Abrir sobrepor apps", "🔲 Open display over apps", "🔲 Abrir mostrar encima"), v -> comPin(ACAO_SOBREPOR),
                pedePin, pular, depois);

        telas[2] = criarTela(raiz, "🔒", t("Acessibilidade", "Accessibility", "Accesibilidad"), true,
                t("Trava os botões de baixo (abas abertas e sair) para a criança não sair do " + app + ".",
                        "Locks the bottom buttons (recent apps and leave) so the child stays in " + app + ".",
                        "Bloquea los botones de abajo (recientes y salir) para que el niño no salga de " + app + "."),
                t("1. Toquem no botão abaixo.\n2. Abram 'Apps transferidos' ou 'Apps instalados'.\n3. Toquem em '"
                                + servicoTrava + "', liguem a chave e toquem em Permitir.",
                        "1. Tap the button below.\n2. Open 'Downloaded apps' or 'Installed apps'.\n3. Tap '"
                                + servicoTrava + "', turn it on and tap Allow.",
                        "1. Toquen el botón de abajo.\n2. Abran 'Apps descargadas' o 'Apps instaladas'.\n3. Toquen '"
                                + servicoTrava + "', actívenlo y toquen Permitir."),
                t("🔒 Abrir Acessibilidade", "🔒 Open Accessibility", "🔒 Abrir Accesibilidad"), v -> comPin(ACAO_ACESSIBILIDADE),
                pedePin, pular, depois);

        telas[3] = criarTela(raiz, "🎤", t("Microfone e câmera", "Microphone and camera", "Micrófono y cámara"), false,
                t("Para a criança falar com o " + app + " e atender chamadas da família.",
                        "So the child can talk to " + app + " and answer family calls.",
                        "Para que el niño hable con " + app + " y atienda llamadas de la familia."),
                t("Toquem no botão abaixo e escolham 'Durante o uso do app'.",
                        "Tap the button below and choose 'While using the app'.",
                        "Toquen el botón de abajo y elijan 'Mientras se usa la app'."),
                t("🎤 Liberar microfone e câmera", "🎤 Allow microphone and camera", "🎤 Permitir micrófono y cámara"), v -> comPin(ACAO_MIDIA),
                pedePin, t("Agora não", "Not now", "Ahora no"), seguir);

        telas[PASSOS] = criarTela(raiz, "✅", t("Tudo pronto!", "All set!", "¡Todo listo!"), null,
                t("As proteções estão ligadas.", "The protections are on.", "Las protecciones están activadas."),
                null, t("Continuar ➜", "Continue ➜", "Continuar ➜"), seguir, null, null, null);

        setContentView(rolagem);
    }

    /** Uma tela: figura, nome, para que serve, como fazer e, embaixo (perto do polegar), o botão. */
    private LinearLayout criarTela(LinearLayout raiz, String figura, String titulo, Boolean obrigatorio,
                                   String porque, String comoFazer, String textoBotao, View.OnClickListener acao,
                                   String dica, String textoDepois, View.OnClickListener depois) {
        LinearLayout tela = new LinearLayout(this);
        tela.setOrientation(LinearLayout.VERTICAL);
        tela.setGravity(Gravity.CENTER_HORIZONTAL);
        tela.setVisibility(View.GONE);

        // Celular baixo (até 640 de altura): figura e espaços menores para o botão não sair da tela
        boolean baixo = getResources().getConfiguration().screenHeightDp < 680;

        espaco(tela, 1f);
        tela.addView(texto(figura, baixo ? 36f : 56f, Color.WHITE, false), largo(0));
        tela.addView(texto(titulo, baixo ? 20f : 23f, Color.WHITE, true), largo(baixo ? 4 : 8));
        if (obrigatorio != null) {
            TextView selo = texto(obrigatorio ? t("Obrigatório", "Required", "Obligatorio") : t("Opcional", "Optional", "Opcional"),
                    12f, Color.parseColor(obrigatorio ? "#FDE68A" : "#CBD5E1"), true);
            selo.setPadding(dp(10), dp(4), dp(10), dp(4));
            GradientDrawable fundoSelo = new GradientDrawable();
            fundoSelo.setCornerRadius(dp(99));
            fundoSelo.setColor(obrigatorio ? Color.parseColor("#78350F") : CorDoSistema.cor(this, "toque", "#334155"));
            selo.setBackground(fundoSelo);
            LinearLayout.LayoutParams lpSelo = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lpSelo.topMargin = dp(baixo ? 4 : 8);
            tela.addView(selo, lpSelo);
        }
        tela.addView(texto(porque, baixo ? 14f : 15.5f, Color.parseColor("#E2E8F0"), false), largo(baixo ? 8 : 14));
        if (comoFazer != null) {
            TextView como = texto(comoFazer, baixo ? 13.5f : 14.5f, CorDoSistema.cor(this, "claro", "#7DD3FC"), false);
            como.setGravity(Gravity.START);
            como.setLineSpacing(dp(baixo ? 1 : 4), 1f);
            como.setPadding(dp(14), dp(baixo ? 8 : 12), dp(14), dp(baixo ? 8 : 12));
            GradientDrawable caixa = new GradientDrawable();
            caixa.setCornerRadius(dp(14));
            caixa.setColor(CorDoSistema.cor(this, "cartao", "#0D182D"));
            como.setBackground(caixa);
            tela.addView(como, largo(baixo ? 10 : 16));
        }
        espaco(tela, 1.3f);

        Button principal = botao(textoBotao, true);
        principal.setOnClickListener(acao);
        tela.addView(principal, largo(baixo ? 10 : 18));
        if (dica != null) tela.addView(texto(dica, 12f, Color.parseColor("#94A3B8"), false), largo(baixo ? 4 : 6));
        if (textoDepois != null) {
            Button segundo = botao(textoDepois, false);
            segundo.setOnClickListener(depois);
            tela.addView(segundo, largo(baixo ? 8 : 12));
        }

        raiz.addView(tela, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        return tela;
    }

    private Button botao(String textoBotao, boolean principal) {
        Button b = new Button(this);
        b.setText(textoBotao);
        b.setAllCaps(false);
        b.setTextColor(principal ? Color.WHITE : Color.parseColor("#CBD5E1"));
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, principal ? 17f : 14f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable fundo = new GradientDrawable();
        fundo.setCornerRadius(dp(14));
        if (principal) {
            fundo.setColor(CorDoSistema.cor(this, "cor", "#0284C7"));
        } else {
            fundo.setColor(Color.TRANSPARENT);
            fundo.setStroke(dp(1.5f), CorDoSistema.cor(this, "linha", "#334155"));
        }
        b.setBackground(fundo);
        b.setMinimumHeight(dp(principal ? 56 : 48));
        b.setMinHeight(dp(principal ? 56 : 48));
        b.setPadding(dp(14), dp(10), dp(14), dp(10));
        return b;
    }

    private TextView texto(String conteudo, float sp, int cor, boolean negrito) {
        TextView tv = new TextView(this);
        tv.setText(conteudo);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        tv.setTextColor(cor);
        if (negrito) tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setGravity(Gravity.CENTER);
        return tv;
    }

    private LinearLayout.LayoutParams largo(int topo) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(topo);
        return lp;
    }

    private void espaco(LinearLayout pai, float peso) {
        pai.addView(new Space(this), new LinearLayout.LayoutParams(1, 0, peso));
    }

    private int dp(float valor) {
        return Math.round(valor * getResources().getDisplayMetrics().density);
    }

    /** Mostra a primeira proteção que ainda falta: ligou e voltou, a próxima entra sozinha. */
    private void atualizarStatus() {
        boolean[] ligado = {
                AppLockMonitorService.temPermissaoUso(this),
                AppLockMonitorService.temPermissaoSobrepor(this),
                LumiKioskAccessibilityService.isHabilitado(this) || LumiKioskAccessibilityService.isConectado(),
                temMicrofoneECamera(this)};
        int atual = 0;
        while (atual < PASSOS && ligado[atual]) atual++;

        if (telas[atual].getVisibility() != View.VISIBLE) rolagem.scrollTo(0, 0);
        for (int i = 0; i <= PASSOS; i++) telas[i].setVisibility(i == atual ? View.VISIBLE : View.GONE);
        for (int i = 0; i < PASSOS; i++) {
            GradientDrawable ponto = new GradientDrawable();
            ponto.setCornerRadius(dp(5));
            ponto.setColor(ligado[i] ? Color.parseColor("#10B981")
                    : (i == atual ? CorDoSistema.cor(this, "destaque", "#38BDF8") : CorDoSistema.cor(this, "toque", "#334155")));
            pontos[i].setBackground(ponto);
            pontos[i].getLayoutParams().width = dp(i == atual ? 26 : 10);
            pontos[i].requestLayout();
        }
        tvPasso.setText(atual < PASSOS
                ? t("Passo " + (atual + 1) + " de " + PASSOS, "Step " + (atual + 1) + " of " + PASSOS,
                        "Paso " + (atual + 1) + " de " + PASSOS)
                : "");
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

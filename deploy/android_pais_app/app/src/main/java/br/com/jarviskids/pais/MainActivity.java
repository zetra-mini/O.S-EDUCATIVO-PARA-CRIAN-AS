package br.com.jarviskids.pais;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Aplicativo separado JARVIS Pais (controle remoto para o celular dos pais).
 * - Descobre automaticamente dispositivos JARVIS Kids OS na rede Wi-Fi (UDP 41234).
 * - Suporta tambem link Cloudflare HTTPS para acesso via 4G fora de casa.
 * - Abre o Painel dos Pais completo (/pais) e ativa notificacoes em segundo plano ao autenticar.
 */
public class MainActivity extends Activity {

    private static final int REQ_POST_NOTIF = 5101;
    private static final int REQ_FILE_CHOOSER = 5102;

    private WebView webView;
    private LinearLayout telaInteira;
    private LinearLayout barraDeCima;
    private TextView lblTitulo;
    private TextView lblSubtitulo;
    private Button btnDispositivos;
    private Button btnReload;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private ValueCallback<Uri[]> fileUploadCallback;
    private int pedidoDoPainel = 0;
    private boolean mostrandoSeletor = true;
    private TextToSpeech nativeTts;
    private boolean nativeTtsReady = false;
    private String pendingTtsText = null;
    private float pendingTtsPitch = 1.0f;
    private PlayBillingManager playBilling;

    /**
     * Android 15+ (targetSdk 35+) desenha o app por baixo da barra de status e da barra de navegação.
     * Aplica essas margens (e a do teclado) no layout para nada ficar escondido.
     */
    private void aplicarMargensDoSistema(final View root) {
        if (Build.VERSION.SDK_INT < 35) return;
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsets.CONSUMED;
        });
        root.requestApplyInsets();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Barra superior compacta dos pais
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        int padH = dp(12);
        int padV = dp(8);
        topBar.setPadding(padH, padV, padH, padV);

        LinearLayout titleWrap = new LinearLayout(this);
        titleWrap.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams twLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        titleWrap.setLayoutParams(twLp);

        lblTitulo = new TextView(this);
        lblTitulo.setText("Nobi Pais");
        lblTitulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        lblTitulo.setTypeface(Typeface.DEFAULT_BOLD);
        titleWrap.addView(lblTitulo);

        lblSubtitulo = new TextView(this);
        lblSubtitulo.setText(Idioma.t(this, "Selecione o aparelho da crianca", "Choose your child's device", "Elige el dispositivo del niño"));
        lblSubtitulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        titleWrap.addView(lblSubtitulo);

        topBar.addView(titleWrap);

        btnDispositivos = criarBotaoBarra("Aparelhos");
        btnDispositivos.setOnClickListener(v -> abrirTelaSeletor());
        topBar.addView(btnDispositivos);

        btnReload = criarBotaoBarra("Atualizar");
        LinearLayout.LayoutParams rlLp = (LinearLayout.LayoutParams) btnReload.getLayoutParams();
        rlLp.leftMargin = dp(6);
        btnReload.setOnClickListener(v -> {
            if (mostrandoSeletor) {
                abrirTelaSeletor();
            } else if (webView != null) {
                webView.reload();
            }
        });
        topBar.addView(btnReload);

        root.addView(topBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        telaInteira = root;
        barraDeCima = topBar;
        pintarComACorDoSistema();

        webView = new WebView(this);
        configurarWebView();
        root.addView(webView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
        aplicarMargensDoSistema(root);
        registrarVoltarAndroidNovo();

        ParentMonitorService.iniciarSeConfigurado(this);
        guardarLicencaDoLink(getIntent());

        String tabExtra = getIntent() != null ? getIntent().getStringExtra("extra_tab") : null;
        SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
        String activeUrl = prefs.getString(ParentMonitorService.KEY_ACTIVE_URL, "");
        if (activeUrl != null && !activeUrl.trim().isEmpty()) {
            abrirPainelUrl(activeUrl, tabExtra);
        } else {
            abrirTelaSeletor();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        guardarLicencaDoLink(intent);
        String tabExtra = intent != null ? intent.getStringExtra("extra_tab") : null;
        SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
        String activeUrl = prefs.getString(ParentMonitorService.KEY_ACTIVE_URL, "");
        if (activeUrl != null && !activeUrl.trim().isEmpty()) {
            abrirPainelUrl(activeUrl, tabExtra);
        }
    }

    /** A cor escolhida no Painel vale também na barra de cima do app e nas barras do celular. */
    private void pintarComACorDoSistema() {
        int fundo = CorDoSistema.cor(this, "noite", "#0b1326");
        telaInteira.setBackgroundColor(fundo);
        barraDeCima.setBackgroundColor(fundo);
        lblTitulo.setTextColor(CorDoSistema.cor(this, "destaque", "#38bdf8"));
        lblSubtitulo.setTextColor(CorDoSistema.cor(this, "apoio", "#94a3b8"));
        ((GradientDrawable) btnDispositivos.getBackground()).setColor(CorDoSistema.cor(this, "cor", "#1d4ed8"));
        ((GradientDrawable) btnReload.getBackground()).setColor(CorDoSistema.cor(this, "cartao2", "#1e293b"));
        getWindow().setStatusBarColor(fundo);
        getWindow().setNavigationBarColor(CorDoSistema.cor(this, "breu", "#060d1f"));
    }

    private Button criarBotaoBarra(String texto) {
        Button b = new Button(this);
        b.setText(texto);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setPadding(dp(10), dp(4), dp(10), dp(4));
        b.setMinHeight(0);
        b.setMinimumHeight(dp(34));
        b.setMinWidth(0);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(10));
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        b.setLayoutParams(lp);
        return b;
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private void configurarWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setAllowFileAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new PaisJsBridge(), "JarvisPaisBridge");

        playBilling = new PlayBillingManager(this, (statusJson, evento, mensagem) -> {
            if (mensagem != null && !mensagem.isEmpty()
                    && ("compra_concluida".equals(evento) || "erro_compra".equals(evento)
                    || "sem_assinatura".equals(evento) || "produto_indisponivel".equals(evento))) {
                Toast.makeText(MainActivity.this, mensagem, Toast.LENGTH_LONG).show();
            }
            if (webView != null) {
                String js = "if (typeof window.onLumiPlayBillingUpdate === 'function') { window.onLumiPlayBillingUpdate("
                        + JSONObject.quote(statusJson != null ? statusJson : "{}") + ", "
                        + JSONObject.quote(evento != null ? evento : "") + ", "
                        + JSONObject.quote(mensagem != null ? mensagem : "") + "); }";
                webView.evaluateJavascript(js, null);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame() && !mostrandoSeletor) {
                    mostrarErroConexao(request.getUrl() != null ? request.getUrl().toString() : "");
                }
            }

            /** O Painel fica aqui; um link para fora (WhatsApp, chave da IA, loja) abre no app certo. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return false;
                Uri destino = request.getUrl();
                String scheme = destino.getScheme();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    String atual = view.getUrl();
                    String hostAtual = atual == null ? null : Uri.parse(atual).getHost();
                    if (hostAtual != null && destino.getHost() != null
                            && hostAtual.equalsIgnoreCase(destino.getHost())) {
                        return false;
                    }
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, destino));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, Idioma.t(MainActivity.this,
                            "Não achei um app neste celular para abrir esse link.",
                            "No app on this phone can open that link.",
                            "No hay una app en este teléfono para abrir ese enlace."), Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Nobi Pais")
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle(Idioma.t(MainActivity.this, "Confirmar", "Confirm", "Confirmar"))
                        .setMessage(message)
                        .setPositiveButton(Idioma.t(MainActivity.this, "Sim", "Yes", "Sí"), (d, w) -> result.confirm())
                        .setNegativeButton(Idioma.t(MainActivity.this, "Não", "No", "No"), (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, JsPromptResult result) {
                EditText input = new EditText(MainActivity.this);
                input.setInputType(InputType.TYPE_CLASS_TEXT);
                if (defaultValue != null) input.setText(defaultValue);
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Nobi Pais")
                        .setMessage(message)
                        .setView(input)
                        .setPositiveButton(Idioma.t(MainActivity.this, "Salvar", "Save", "Guardar"), (d, w) -> result.confirm(input.getText().toString()))
                        .setNegativeButton(Idioma.t(MainActivity.this, "Cancelar", "Cancel", "Cancelar"), (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (fileUploadCallback != null) {
                    fileUploadCallback.onReceiveValue(null);
                }
                fileUploadCallback = filePathCallback;
                try {
                    Intent chooser = fileChooserParams.createIntent();
                    startActivityForResult(chooser, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    fileUploadCallback = null;
                    return false;
                }
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            if (fileUploadCallback != null) {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                fileUploadCallback.onReceiveValue(results);
                fileUploadCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void abrirPainelUrl(String baseUrl, String tabExtra) {
        String normalizada = LanDiscoveryClient.normalizarBaseUrl(baseUrl);
        if (normalizada.isEmpty()) {
            abrirTelaSeletor();
            return;
        }
        mostrandoSeletor = false;
        final int pedido = ++pedidoDoPainel;
        SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
        String fora = LanDiscoveryClient.normalizarBaseUrl(prefs.getString(ParentMonitorService.KEY_ACTIVE_REMOTE_URL, ""));
        if (!LanDiscoveryClient.ehUrlLocalLan(normalizada) || fora.isEmpty() || fora.equalsIgnoreCase(normalizada)) {
            carregarPainel(normalizada, tabExtra);
            return;
        }
        // Noutro Wi-Fi o IP de casa não responde (e demora a desistir): testa rápido e vai pelo endereço de fora
        lblSubtitulo.setText(Idioma.t(this, "Procurando o aparelho…", "Looking for the device…", "Buscando el dispositivo…"));
        new Thread(() -> {
            boolean emCasa = LanDiscoveryClient.responde(normalizada, 2500);
            mainHandler.post(() -> {
                if (pedido == pedidoDoPainel && !mostrandoSeletor) carregarPainel(emCasa ? normalizada : fora, tabExtra);
            });
        }, "lumi-pais-em-casa").start();
    }

    private void carregarPainel(String endereco, String tabExtra) {
        SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
        String nome = prefs.getString(ParentMonitorService.KEY_ACTIVE_NAME, "");
        lblSubtitulo.setText((nome != null && !nome.isEmpty() ? nome + " • " : "") + endereco);

        String destino = endereco + "/pais";
        if (tabExtra != null && !tabExtra.trim().isEmpty()) {
            destino += "#tab=" + tabExtra.trim();
        }
        webView.loadUrl(destino);
    }

    private void abrirTelaSeletor() {
        pedidoDoPainel++;
        mostrandoSeletor = true;
        barraDeCima.setVisibility(View.VISIBLE);
        lblSubtitulo.setText(Idioma.t(this, "Descobrir ou escolher aparelho da crianca", "Find or choose your child's device", "Buscar o elegir el dispositivo del niño"));
        webView.loadDataWithBaseURL("https://jarvispais.local/", construirHtmlSeletor(), "text/html", "UTF-8", null);
    }

    private void mostrarErroConexao(String urlFalha) {
        mostrandoSeletor = true;
        barraDeCima.setVisibility(View.VISIBLE);
        SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
        String remoteUrl = prefs.getString(ParentMonitorService.KEY_ACTIVE_REMOTE_URL, "");
        String safeUrl = urlFalha.replace("<", "").replace(">", "").replace("\"", "");
        String btnRemoto = (remoteUrl != null && !remoteUrl.isEmpty())
                ? "<button class='btn btn-sec' onclick=\"JarvisPaisBridge.conectarDispositivo('" + remoteUrl.replace("'", "") + "','','')\">🌐 Tentar Link Remoto (4G)</button>"
                : "";
        String dica = urlFalha.startsWith("https://")
                ? "Confira se o celular da crianca esta ligado e com internet. Por este endereco nao precisa ser o mesmo Wi-Fi."
                : "Verifique se o aparelho da crianca esta ligado no mesmo Wi-Fi (ou se mudou de IP) e toque abaixo para redescobrir automaticamente.";
        String html = "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>" + CorDoSistema.css(this) + "body{background:var(--t-breu, #060d1f);color:#e2e8f0;font-family:sans-serif;padding:24px;margin:0;}"
                + ".card{background:var(--t-poco, #0f172a);border:1.5px solid var(--t-linha, #1e3a5f);border-radius:16px;padding:20px;}"
                + "h2{color:#fbbf24;margin-top:0;}p{color:var(--t-apoio, #94a3b8);line-height:1.5;font-size:14px;}"
                + ".btn{width:100%;padding:14px;border:none;border-radius:12px;font-weight:800;font-size:15px;color:#fff;margin-top:10px;cursor:pointer;}"
                + ".btn-pri{background:var(--t-cor, #0284c7);}.btn-sec{background:#7c3aed;}</style></head><body>"
                + "<div class='card'><h2>📡 Nao foi possivel conectar</h2>"
                + "<p>Endereco tentado: <code>" + safeUrl + "</code></p>"
                + "<p>" + dica + "</p>"
                + "<button class='btn btn-pri' onclick='JarvisPaisBridge.abrirSeletorDispositivos()'>🔍 Buscar Aparelhos no Wi-Fi</button>"
                + btnRemoto + "</div>"
                + "<script>var L=" + mapaTraducaoSeletor().toString() + ";var w=document.createTreeWalker(document.body,4,null,false),n;"
                + "while((n=w.nextNode())){var t=n.nodeValue;Object.keys(L).forEach(function(k){if(t.indexOf(k)>=0)t=t.split(k).join(L[k]);});n.nodeValue=t;}</script>"
                + "</body></html>";
        webView.loadDataWithBaseURL("https://jarvispais.local/", html, "text/html", "UTF-8", null);
    }

    private void salvarDispositivoNaLista(SharedPreferences prefs, String url, String nome, String urlRemota) {
        try {
            JSONArray atuais = new JSONArray(prefs.getString(ParentMonitorService.KEY_SAVED_DEVICES, "[]"));
            JSONArray nova = new JSONArray();
            JSONObject novo = new JSONObject();
            novo.put("url", url);
            novo.put("nome", nome != null && !nome.isEmpty() ? nome : "Nobi Kids");
            novo.put("url_remota", urlRemota != null ? urlRemota : "");
            nova.put(novo);
            for (int i = 0; i < atuais.length(); i++) {
                JSONObject it = atuais.optJSONObject(i);
                if (it != null && !url.equalsIgnoreCase(it.optString("url", ""))) {
                    nova.put(it);
                }
            }
            prefs.edit().putString(ParentMonitorService.KEY_SAVED_DEVICES, nova.toString()).apply();
        } catch (Exception ignored) {}
    }

    private void pedirPermissaoNotificacaoSeNecessario() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_POST_NOTIF);
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (tratarVoltar()) return;
        super.onBackPressed();
    }

    /** Volta uma página do painel; depois volta para a lista de aparelhos. Retorna false quando deve sair. */
    private boolean tratarVoltar() {
        if (!mostrandoSeletor && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        if (!mostrandoSeletor) {
            abrirTelaSeletor();
            return true;
        }
        return false;
    }

    /** Android 13+ (obrigatório no Android 16 com targetSdk 36): o botão voltar chega por este callback. */
    private void registrarVoltarAndroidNovo() {
        if (Build.VERSION.SDK_INT < 33) return;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                () -> {
                    if (!tratarVoltar()) finish();
                });
    }

    @Override
    protected void onDestroy() {
        if (playBilling != null) {
            playBilling.encerrar();
            playBilling = null;
        }
        if (nativeTts != null) {
            try {
                nativeTts.stop();
                nativeTts.shutdown();
            } catch (Exception ignored) {}
            nativeTts = null;
            nativeTtsReady = false;
        }
        super.onDestroy();
    }

    private void falarTextoNativo(String texto, String perfil) {
        if (texto == null || texto.trim().isEmpty()) return;
        final String limpo = texto.trim();
        final String prof = perfil != null ? perfil.toLowerCase(Locale.ROOT) : "";
        final float pitch = (prof.contains("thalita") || prof.contains("francisca") || prof.contains("leticia")
                || prof.contains("aoede") || prof.contains("kore") || prof.contains("sulafat")) ? 1.12f : 1.0f;

        mainHandler.post(() -> {
            if (nativeTts == null) {
                pendingTtsText = limpo;
                pendingTtsPitch = pitch;
                nativeTts = new TextToSpeech(MainActivity.this, status -> {
                    if (status == TextToSpeech.SUCCESS && nativeTts != null) {
                        nativeTtsReady = true;
                        try {
                            nativeTts.setLanguage(Idioma.locale(MainActivity.this));
                        } catch (Exception ignored) {}
                        if (pendingTtsText != null) {
                            String tx = pendingTtsText;
                            float p = pendingTtsPitch;
                            pendingTtsText = null;
                            nativeTts.setPitch(p);
                            nativeTts.speak(tx, TextToSpeech.QUEUE_FLUSH, null, "jarvis_pais_tts");
                        }
                    }
                });
                return;
            }
            if (nativeTtsReady) {
                nativeTts.setPitch(pitch);
                nativeTts.speak(limpo, TextToSpeech.QUEUE_FLUSH, null, "jarvis_pais_tts");
            } else {
                pendingTtsText = limpo;
                pendingTtsPitch = pitch;
            }
        });
    }

    // ---- Ativação em 1 toque: o site de compra abre lumipais://licenca?codigo=LUMI2-... ----
    static final String KEY_LICENCA_PENDENTE = "licenca_pendente";

    /** Guarda o código vindo do site; o Painel dos Pais ativa sozinho quando conectar ao Lumi Kids. */
    private void guardarLicencaDoLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri dados = intent.getData();
        if (dados == null || !"lumipais".equals(dados.getScheme()) || !"licenca".equals(dados.getHost())) return;
        String codigo = dados.getQueryParameter("codigo");
        if (codigo == null) return;
        codigo = codigo.trim();
        // Só o formato oficial; o Lumi Kids confere a assinatura RSA antes de ativar
        if (!codigo.matches("LUMI2-[A-Za-z0-9_-]{10,600}\\.[A-Za-z0-9_-]{300,400}")) {
            Toast.makeText(this, "Código Pais PRO inválido.", Toast.LENGTH_LONG).show();
            return;
        }
        getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE)
                .edit().putString(KEY_LICENCA_PENDENTE, codigo).apply();
        Toast.makeText(this, "Código Pais PRO recebido! Conecte-se ao aparelho da criança para ativar automaticamente.",
                Toast.LENGTH_LONG).show();
    }

    private class PaisJsBridge {
        /**
         * Salva um arquivo de texto do Painel dos Pais (ex.: backup) na pasta Downloads do celular.
         * Retorna onde ficou, ou começa com "erro:".
         */
        @JavascriptInterface
        public String salvarArquivoDownloads(String nome, String conteudo) {
            byte[] bytes = (conteudo == null ? "" : conteudo).getBytes(java.nio.charset.StandardCharsets.UTF_8);
            return gravarEmDownloads(nome == null ? "lumi-backup.json" : nome, "application/json", bytes);
        }

        /** Guarda um desenho da criança (data:image/...;base64,...) na pasta Downloads. Mesma resposta de cima. */
        @JavascriptInterface
        public String salvarImagemDownloads(String nome, String dataUrl) {
            int corte = dataUrl == null ? -1 : dataUrl.indexOf(";base64,");
            if (corte < 0 || !dataUrl.startsWith("data:image/")) return "erro: figura inválida";
            try {
                byte[] bytes = android.util.Base64.decode(dataUrl.substring(corte + 8), android.util.Base64.DEFAULT);
                return gravarEmDownloads(nome == null ? "desenho.png" : nome, dataUrl.substring(5, corte), bytes);
            } catch (IllegalArgumentException e) {
                return "erro: figura inválida";
            }
        }

        private String gravarEmDownloads(String nome, String tipo, byte[] bytes) {
            String seguro = nome.replaceAll("[^A-Za-z0-9._-]", "_");
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues v = new android.content.ContentValues();
                    v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, seguro);
                    v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, tipo);
                    v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return "erro: não foi possível criar o arquivo";
                    try (java.io.OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os == null) return "erro: não foi possível gravar";
                        os.write(bytes);
                    }
                    return "Downloads/" + seguro;
                }
                java.io.File dir = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return "erro: armazenamento indisponível";
                java.io.File f = new java.io.File(dir, seguro);
                try (java.io.FileOutputStream os = new java.io.FileOutputStream(f)) {
                    os.write(bytes);
                }
                return f.getAbsolutePath();
            } catch (Exception e) {
                return "erro: " + e.getMessage();
            }
        }

        /** Código Pais PRO vindo do site (lumipais://licenca). Devolve uma vez e apaga. */
        @JavascriptInterface
        public String consumirLicencaPendente() {
            SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
            String codigo = prefs.getString(KEY_LICENCA_PENDENTE, "");
            if (codigo != null && !codigo.isEmpty()) {
                prefs.edit().remove(KEY_LICENCA_PENDENTE).apply();
            }
            return codigo == null ? "" : codigo;
        }

        /** Idioma escolhido no Painel dos Pais (mesmo do Lumi Kids) ou nas bandeiras da tela inicial. */
        @JavascriptInterface
        public void definirIdioma(String idioma) {
            Idioma.definir(MainActivity.this, idioma);
            try {
                if (nativeTts != null) nativeTts.setLanguage(Idioma.locale(MainActivity.this));
            } catch (Exception ignored) {
            }
        }

        /** Cor escolhida no Painel (cor_do_sistema.js): a barra deste app muda junto. */
        @JavascriptInterface
        public void definirCorDoSistema(String cor) {
            if (CorDoSistema.definir(MainActivity.this, cor)) mainHandler.post(MainActivity.this::pintarComACorDoSistema);
        }

        @JavascriptInterface
        public String obterEstadoInicial() {
            JSONObject obj = new JSONObject();
            try {
                SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
                obj.put("active_url", prefs.getString(ParentMonitorService.KEY_ACTIVE_URL, ""));
                obj.put("active_name", prefs.getString(ParentMonitorService.KEY_ACTIVE_NAME, ""));
                obj.put("active_remote_url", prefs.getString(ParentMonitorService.KEY_ACTIVE_REMOTE_URL, ""));
                obj.put("monitor_ativo", prefs.getBoolean(ParentMonitorService.KEY_MONITOR_ENABLED, false));
                obj.put("saved_devices", new JSONArray(prefs.getString(ParentMonitorService.KEY_SAVED_DEVICES, "[]")));
            } catch (Exception ignored) {}
            return obj.toString();
        }

        @JavascriptInterface
        public void buscarDispositivosLan() {
            new Thread(() -> {
                JSONArray achados = LanDiscoveryClient.descobrir(MainActivity.this, 1600);
                String json = achados.toString();
                mainHandler.post(() -> {
                    if (webView != null) {
                        webView.evaluateJavascript("window.__onDispositivosLan && window.__onDispositivosLan(" + json + ");", null);
                    }
                });
            }, "jarvis-pais-discover").start();
        }

        @JavascriptInterface
        public void conectarDispositivo(String url, String nome, String urlRemota) {
            String norm = LanDiscoveryClient.normalizarBaseUrl(url);
            String normRem = LanDiscoveryClient.normalizarBaseUrl(urlRemota);
            if (norm.isEmpty()) {
                mainHandler.post(() -> Toast.makeText(MainActivity.this, Idioma.t(MainActivity.this, "Informe um IP ou URL válido.", "Enter a valid IP or URL.", "Escribe una IP o URL válida."), Toast.LENGTH_SHORT).show());
                return;
            }
            SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
            String antiga = prefs.getString(ParentMonitorService.KEY_ACTIVE_URL, "");
            SharedPreferences.Editor ed = prefs.edit();
            ed.putString(ParentMonitorService.KEY_ACTIVE_URL, norm);
            if (nome != null && !nome.trim().isEmpty()) {
                ed.putString(ParentMonitorService.KEY_ACTIVE_NAME, nome.trim());
            }
            if (normRem != null && !normRem.isEmpty()) {
                ed.putString(ParentMonitorService.KEY_ACTIVE_REMOTE_URL, normRem);
            } else {
                String nomeAntigo = prefs.getString(ParentMonitorService.KEY_ACTIVE_NAME, "");
                if (nome != null && !nome.trim().isEmpty() && !nomeAntigo.isEmpty() && !nome.trim().equalsIgnoreCase(nomeAntigo)) {
                    ed.remove(ParentMonitorService.KEY_ACTIVE_REMOTE_URL); // outra criança: o endereço de fora era da anterior
                }
            }
            if (!norm.equalsIgnoreCase(antiga)) {
                ed.putInt(ParentMonitorService.KEY_LAST_EVENT_ID, 0);
            }
            ed.apply();
            salvarDispositivoNaLista(prefs, norm, nome != null && !nome.isEmpty() ? nome : prefs.getString(ParentMonitorService.KEY_ACTIVE_NAME, "Nobi Kids"), normRem);
            mainHandler.post(() -> abrirPainelUrl(norm, null));
        }

        @JavascriptInterface
        public void removerDispositivoSalvo(String url) {
            try {
                SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
                JSONArray atuais = new JSONArray(prefs.getString(ParentMonitorService.KEY_SAVED_DEVICES, "[]"));
                JSONArray nova = new JSONArray();
                for (int i = 0; i < atuais.length(); i++) {
                    JSONObject it = atuais.optJSONObject(i);
                    if (it != null && !url.equalsIgnoreCase(it.optString("url", ""))) {
                        nova.put(it);
                    }
                }
                prefs.edit().putString(ParentMonitorService.KEY_SAVED_DEVICES, nova.toString()).apply();
            } catch (Exception ignored) {}
            mainHandler.post(MainActivity.this::abrirTelaSeletor);
        }

        @JavascriptInterface
        public void abrirSeletorDispositivos() {
            mainHandler.post(MainActivity.this::abrirTelaSeletor);
        }

        /** O Painel tem o próprio "Trocar de aparelho": a faixa de cima do app sai e sobra a tela inteira. */
        @JavascriptInterface
        public void telaCheia() {
            mainHandler.post(() -> {
                if (mostrandoSeletor) return;
                barraDeCima.setVisibility(View.GONE);
                webView.clearHistory(); // o "voltar" na primeira tela do Painel leva à lista de aparelhos
            });
        }

        /** O Painel da criança contou o endereço de fora (domínio ou link): guarda para usar noutra rede. */
        @JavascriptInterface
        public void guardarEnderecoDeFora(String url) {
            String norm = LanDiscoveryClient.normalizarBaseUrl(url);
            if (!norm.startsWith("https://")) return;
            getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE)
                    .edit().putString(ParentMonitorService.KEY_ACTIVE_REMOTE_URL, norm).apply();
        }

        @JavascriptInterface
        public void onLoginSucesso(String pin) {
            if (pin == null || pin.trim().isEmpty()) return;
            SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
            prefs.edit()
                    .putString(ParentMonitorService.KEY_MONITOR_PIN, pin.trim())
                    .putBoolean(ParentMonitorService.KEY_MONITOR_ENABLED, true)
                    .apply();
            mainHandler.post(() -> {
                pedirPermissaoNotificacaoSeNecessario();
                ParentMonitorService.iniciarSeConfigurado(MainActivity.this);
                Toast.makeText(MainActivity.this, Idioma.t(MainActivity.this, "Notificações em tempo real ativadas!", "Live notifications on!", "¡Notificaciones en tiempo real activadas!"), Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface
        public void pararMonitoramento() {
            SharedPreferences prefs = getSharedPreferences(ParentMonitorService.PREFS_NAME, MODE_PRIVATE);
            prefs.edit().putBoolean(ParentMonitorService.KEY_MONITOR_ENABLED, false).apply();
            ParentMonitorService.parar(MainActivity.this);
            mainHandler.post(() -> {
                Toast.makeText(MainActivity.this, Idioma.t(MainActivity.this, "Notificações pausadas.", "Notifications paused.", "Notificaciones pausadas."), Toast.LENGTH_SHORT).show();
                abrirTelaSeletor();
            });
        }

        @JavascriptInterface
        public void falarTexto(String texto, String perfil) {
            falarTextoNativo(texto, perfil);
        }

        @JavascriptInterface
        public String getStatusAssinaturaPlay() {
            return playBilling != null ? playBilling.getStatusJson() : "{\"disponivel\":false}";
        }

        @JavascriptInterface
        public void assinarPlanoPlay(String productId) {
            if (playBilling == null) return;
            mainHandler.post(() -> playBilling.iniciarAssinatura(MainActivity.this, productId));
        }

        @JavascriptInterface
        public void restaurarAssinaturaPlay() {
            if (playBilling == null) return;
            mainHandler.post(() -> playBilling.restaurarCompras(true));
        }

        @JavascriptInterface
        public void gerenciarAssinaturaPlay() {
            if (playBilling == null) return;
            mainHandler.post(() -> playBilling.abrirGerenciamentoPlayStore(MainActivity.this));
        }

        @JavascriptInterface
        public void abrirModoDemonstracao() {
            mainHandler.post(() -> {
                mostrandoSeletor = true;
                lblSubtitulo.setText(Idioma.t(MainActivity.this, "Modo Demonstracao", "Demo Mode", "Modo Demostración"));
                webView.loadDataWithBaseURL("https://lumi.demo.local/",
                        DemoEPrivacidadePais.construirHtmlDemonstracao(MainActivity.this),
                        "text/html", "UTF-8", null);
            });
        }

        @JavascriptInterface
        public void abrirPoliticaPrivacidade() {
            mainHandler.post(() -> {
                mostrandoSeletor = true;
                lblSubtitulo.setText(Idioma.t(MainActivity.this, "Politica de Privacidade", "Privacy Policy", "Política de Privacidad"));
                webView.loadDataWithBaseURL("https://lumi.demo.local/",
                        DemoEPrivacidadePais.construirHtmlPrivacidade(MainActivity.this),
                        "text/html", "UTF-8", null);
            });
        }
    }

    /** Textos da tela de escolher o aparelho (pt -> idioma escolhido). Em português: vazio. */
    private JSONObject mapaTraducaoSeletor() {
        JSONObject m = new JSONObject();
        String i = Idioma.atual(this);
        if ("pt".equals(i)) return m;
        boolean en = "en".equals(i);
        String[][] linhas = {
                {"📡 Descoberta Automatica no Wi-Fi", "📡 Find on Wi-Fi", "📡 Buscar en el Wi-Fi"},
                {"Toque abaixo com o aparelho da crianca no mesmo Wi-Fi. O app encontra o IP automaticamente!",
                        "Tap below with the child's device on the same Wi-Fi. The app finds it automatically!",
                        "Toca abajo con el dispositivo del niño en el mismo Wi-Fi. ¡La app lo encuentra sola!"},
                {"🔍 Buscar Aparelhos no Wi-Fi", "🔍 Search Devices on Wi-Fi", "🔍 Buscar Dispositivos en el Wi-Fi"},
                {"⭐ Aparelhos Salvos", "⭐ Saved Devices", "⭐ Dispositivos Guardados"},
                {"🌐 Conexao Manual (Wi-Fi ou 4G Cloudflare)", "🌐 Manual Connection (Wi-Fi or 4G Cloudflare)", "🌐 Conexión Manual (Wi-Fi o 4G Cloudflare)"},
                {"Digite o IP do aparelho da crianca (ex.: 192.168.1.45:8000) ou cole o link HTTPS do Tunel Cloudflare para controlar pelo 4G.",
                        "Type the child's device IP (e.g. 192.168.1.45:8000) or paste the Cloudflare Tunnel HTTPS link to control over 4G.",
                        "Escribe la IP del dispositivo del niño (ej.: 192.168.1.45:8000) o pega el enlace HTTPS del Túnel Cloudflare para controlar por 4G."},
                {"IP no Wi-Fi ou link https://...trycloudflare.com", "Wi-Fi IP or https://...trycloudflare.com link", "IP en el Wi-Fi o enlace https://...trycloudflare.com"},
                {"(Opcional) Link Cloudflare 4G de backup", "(Optional) Backup Cloudflare 4G link", "(Opcional) Enlace Cloudflare 4G de respaldo"},
                {"🚀 Conectar ao Painel dos Pais", "🚀 Connect to Parents' Panel", "🚀 Conectar al Panel de Padres"},
                {"🔔 Notificacoes em Tempo Real", "🔔 Live Notifications", "🔔 Notificaciones en Tiempo Real"},
                {"⏳ Procurando no Wi-Fi...", "⏳ Searching Wi-Fi...", "⏳ Buscando en el Wi-Fi..."},
                {"Enviando sinal de descoberta na porta UDP 41234...", "Sending discovery signal on UDP port 41234...", "Enviando señal de búsqueda en el puerto UDP 41234..."},
                {"Nenhum aparelho encontrado neste Wi-Fi. Confira se o Nobi Kids esta aberto na crianca ou use a conexao manual abaixo.",
                        "No device found on this Wi-Fi. Check that Nobi Kids is open on the child's device or use the manual connection below.",
                        "No se encontró ningún dispositivo en este Wi-Fi. Revisa que Nobi Kids esté abierto o usa la conexión manual abajo."},
                {"Encontrado(s) ", "Found ", "Encontrado(s) "},
                {" aparelho(s)! Toque para conectar:", " device(s)! Tap to connect:", " dispositivo(s)! Toca para conectar:"},
                {"Abrir", "Open", "Abrir"},
                {"Digite o IP ou URL do aparelho da crianca.", "Type the IP or URL of the child's device.", "Escribe la IP o URL del dispositivo del niño."},
                {"⚪ Aguardando login com PIN", "⚪ Waiting for PIN login", "⚪ Esperando inicio con PIN"},
                {"Conecte-se ao aparelho e digite o PIN dos pais uma vez para ativar as notificacoes automaticas.",
                        "Connect to the device and enter the parents' PIN once to turn on automatic notifications.",
                        "Conéctate al dispositivo y escribe el PIN de los padres una vez para activar las notificaciones."},
                {"🟢 Alertas ativos em segundo plano", "🟢 Alerts active in the background", "🟢 Alertas activas en segundo plano"},
                {"Voce sera notificado quando a crianca comprar na loja, tentar abrir Configuracoes ou terminar o tempo de app.",
                        "You'll be notified when your child buys in the shop, tries to open Settings or runs out of app time.",
                        "Recibirás un aviso cuando el niño compre en la tienda, intente abrir Ajustes o se acabe el tiempo de app."},
                {"Pausar alertas", "Pause alerts", "Pausar alertas"},
                {"📡 Nao foi possivel conectar", "📡 Could not connect", "📡 No se pudo conectar"},
                {"Endereco tentado:", "Address tried:", "Dirección intentada:"},
                {"Verifique se o aparelho da crianca esta ligado no mesmo Wi-Fi (ou se mudou de IP) e toque abaixo para redescobrir automaticamente.",
                        "Check that the child's device is on the same Wi-Fi (or if its IP changed) and tap below to search again.",
                        "Revisa que el dispositivo del niño esté en el mismo Wi-Fi (o si cambió de IP) y toca abajo para buscar de nuevo."},
                {"Confira se o celular da crianca esta ligado e com internet. Por este endereco nao precisa ser o mesmo Wi-Fi.",
                        "Check that the child's phone is on and has internet. With this address it does not need to be the same Wi-Fi.",
                        "Revisa que el teléfono del niño esté encendido y con internet. Con esta dirección no hace falta el mismo Wi-Fi."},
                {"🌐 Tentar Link Remoto (4G)", "🌐 Try Remote Link (4G)", "🌐 Probar Enlace Remoto (4G)"},
                {"🧪 Demonstracao & Privacidade", "🧪 Demo & Privacy", "🧪 Demostración y Privacidad"},
                {"Quer conhecer o painel antes de instalar no celular da crianca?",
                        "Want to explore the panel before installing on your child's phone?",
                        "¿Quieres explorar el panel antes de instalarlo en el teléfono del niño?"},
                {"🧪 Ver Painel de Demonstracao", "🧪 Open Demo Panel", "🧪 Ver Panel de Demostración"},
                {"📄 Politica de Privacidade", "📄 Privacy Policy", "📄 Política de Privacidad"},
        };
        for (String[] l : linhas) {
            try {
                m.put(l[0], en ? l[1] : l[2]);
            } catch (Exception ignored) {
            }
        }
        return m;
    }

    private String construirHtmlSeletor() {
        return "<!DOCTYPE html><html lang='" + Idioma.tag(this) + "'><head><meta charset='utf-8'>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>" + CorDoSistema.css(this)
                + "*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}"
                + "body{margin:0;background:var(--t-breu, #060d1f);color:#e2e8f0;padding:14px;}"
                + ".card{background:var(--t-poco, #0c172e);border:1.5px solid var(--t-linha, #1e3a5f);border-radius:16px;padding:16px;margin-bottom:14px;}"
                + ".title{font-size:16px;font-weight:800;color:var(--t-destaque, #38bdf8);margin:0 0 8px 0;}"
                + ".muted{font-size:13px;color:var(--t-apoio, #94a3b8);line-height:1.45;margin:0 0 12px 0;}"
                + ".btn{width:100%;padding:13px 16px;border:none;border-radius:12px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;}"
                + ".btn-pri{background:linear-gradient(135deg,var(--t-cor, #0284c7),var(--t-cor2, #2563eb));}"
                + ".btn-ok{background:#15803d;margin-top:8px;}"
                + ".btn-red{background:#991b1b;padding:8px 12px;font-size:12px;width:auto;}"
                + "input{width:100%;padding:12px;border-radius:10px;border:1.5px solid var(--t-linha, #334155);background:var(--t-noite, #071120);color:#fff;font-size:14px;margin-bottom:10px;}"
                + ".dev{background:var(--t-noite, #071120);border:1.5px solid var(--t-cor, #1d4ed8);border-radius:12px;padding:12px;margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;}"
                + ".dev-name{font-weight:800;color:#fff;font-size:14px;}"
                + ".dev-sub{font-size:12px;color:var(--t-claro, #7dd3fc);margin-top:2px;word-break:break-all;}"
                + ".pill{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:800;}"
                + ".pill-on{background:#14532d;color:#86efac;}.pill-off{background:var(--t-cartao2, #1e293b);color:#cbd5e1;}"
                + "</style></head><body>"
                + "<div style='text-align:center;margin-bottom:12px;font-size:28px;'>"
                + "<a onclick=\"JarvisPaisBridge.definirIdioma('pt');JarvisPaisBridge.abrirSeletorDispositivos()\" style='margin:0 10px'>🇧🇷</a>"
                + "<a onclick=\"JarvisPaisBridge.definirIdioma('en');JarvisPaisBridge.abrirSeletorDispositivos()\" style='margin:0 10px'>🇺🇸</a>"
                + "<a onclick=\"JarvisPaisBridge.definirIdioma('es');JarvisPaisBridge.abrirSeletorDispositivos()\" style='margin:0 10px'>🇪🇸</a>"
                + "</div>"
                + "<div class='card'>"
                + "  <div class='title'>📡 Descoberta Automatica no Wi-Fi</div>"
                + "  <p class='muted'>Toque abaixo com o aparelho da crianca no mesmo Wi-Fi. O app encontra o IP automaticamente!</p>"
                + "  <button id='btn-scan' class='btn btn-pri' onclick='buscarLan()'>🔍 Buscar Aparelhos no Wi-Fi</button>"
                + "  <div id='lan-status' class='muted' style='margin-top:10px;margin-bottom:0;'></div>"
                + "  <div id='lan-list'></div>"
                + "</div>"
                + "<div class='card' id='card-salvos' style='display:none;'>"
                + "  <div class='title'>⭐ Aparelhos Salvos</div>"
                + "  <div id='salvos-list'></div>"
                + "</div>"
                + "<div class='card'>"
                + "  <div class='title'>🌐 Conexao Manual (Wi-Fi ou 4G Cloudflare)</div>"
                + "  <p class='muted'>Digite o IP do aparelho da crianca (ex.: 192.168.1.45:8000) ou cole o link HTTPS do Tunel Cloudflare para controlar pelo 4G.</p>"
                + "  <input id='inp-url' placeholder='IP no Wi-Fi ou link https://...trycloudflare.com' />"
                + "  <input id='inp-remoto' placeholder='(Opcional) Link Cloudflare 4G de backup' />"
                + "  <button class='btn btn-ok' onclick='conectarManual()'>🚀 Conectar ao Painel dos Pais</button>"
                + "</div>"
                + "<div class='card'>"
                + "  <div class='title'>🔔 Notificacoes em Tempo Real</div>"
                + "  <div id='notif-status'></div>"
                + "</div>"
                + "<div class='card'>"
                + "  <div class='title'>🧪 Demonstracao & Privacidade</div>"
                + "  <p class='muted'>Quer conhecer o painel antes de instalar no celular da crianca?</p>"
                + "  <button class='btn btn-pri' style='margin-bottom:8px;' onclick='JarvisPaisBridge.abrirModoDemonstracao()'>🧪 Ver Painel de Demonstracao</button>"
                + "  <button class='btn' style='background:var(--t-toque, #334155);' onclick='JarvisPaisBridge.abrirPoliticaPrivacidade()'>📄 Politica de Privacidade</button>"
                + "</div>"
                + "<script>"
                + "var L=" + mapaTraducaoSeletor().toString() + ";"
                + "var LK=Object.keys(L).sort(function(a,b){return b.length-a.length;});"
                + "function trTudo(){if(!LK.length)return;var w=document.createTreeWalker(document.body,4,null,false),n;"
                + "while((n=w.nextNode())){var t=n.nodeValue;for(var i=0;i<LK.length;i++){if(t.indexOf(LK[i])>=0)t=t.split(LK[i]).join(L[LK[i]]);}if(t!==n.nodeValue)n.nodeValue=t;}"
                + "document.querySelectorAll('input[placeholder]').forEach(function(e){var p=e.getAttribute('placeholder');if(L[p])e.setAttribute('placeholder',L[p]);});}"
                + "setInterval(trTudo,400);"
                + "window.__lanDevs=[];window.__savedDevs=[];"
                + "function esc(s){return String(s||'').replace(/[&<>\"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c];});}"
                + "function buscarLan(){"
                + "  document.getElementById('btn-scan').textContent='⏳ Procurando no Wi-Fi...';"
                + "  document.getElementById('lan-status').textContent='Enviando sinal de descoberta na porta UDP 41234...';"
                + "  JarvisPaisBridge.buscarDispositivosLan();"
                + "}"
                + "window.__onDispositivosLan=function(lista){"
                + "  document.getElementById('btn-scan').textContent='🔍 Buscar Aparelhos no Wi-Fi';"
                + "  var box=document.getElementById('lan-list');"
                + "  window.__lanDevs=Array.isArray(lista)?lista:[];"
                + "  if(!window.__lanDevs.length){"
                + "    document.getElementById('lan-status').textContent='Nenhum aparelho encontrado neste Wi-Fi. Confira se o Nobi Kids esta aberto na crianca ou use a conexao manual abaixo.';"
                + "    box.innerHTML='';return;"
                + "  }"
                + "  document.getElementById('lan-status').textContent='Encontrado(s) '+window.__lanDevs.length+' aparelho(s)! Toque para conectar:';"
                + "  box.innerHTML=window.__lanDevs.map(function(d,i){"
                + "    var nm=d.nome_crianca||'Nobi Kids';"
                + "    var sub=(d.dispositivo||'aparelho')+' • v'+(d.versao||'')+' • '+d.url_lan;"
                + "    return '<div class=\"dev\"><div><div class=\"dev-name\">📱 '+esc(nm)+'</div><div class=\"dev-sub\">'+esc(sub)+'</div></div>'"
                + "      +'<button class=\"btn btn-pri\" style=\"width:auto;padding:10px 14px;font-size:13px;\" onclick=\"conectarLan('+i+')\">Abrir</button></div>';"
                + "  }).join('');"
                + "};"
                + "function conectarLan(i){var d=window.__lanDevs[i];if(d) JarvisPaisBridge.conectarDispositivo(d.url_lan||'',d.nome_crianca||'',d.url_remota||'');}"
                + "function conectarSalvo(i){var d=window.__savedDevs[i];if(d) JarvisPaisBridge.conectarDispositivo(d.url||'',d.nome||'',d.url_remota||'');}"
                + "function removerSalvo(i){var d=window.__savedDevs[i];if(d) JarvisPaisBridge.removerDispositivoSalvo(d.url||'');}"
                + "function conectarManual(){"
                + "  var u=document.getElementById('inp-url').value.trim();"
                + "  var r=document.getElementById('inp-remoto').value.trim();"
                + "  if(!u){alert('Digite o IP ou URL do aparelho da crianca.');return;}"
                + "  JarvisPaisBridge.conectarDispositivo(u,'',r);"
                + "}"
                + "function init(){"
                + "  try{"
                + "    var st=JSON.parse(JarvisPaisBridge.obterEstadoInicial()||'{}');"
                + "    if(st.active_url) document.getElementById('inp-url').value=st.active_url;"
                + "    if(st.active_remote_url) document.getElementById('inp-remoto').value=st.active_remote_url;"
                + "    var ns=document.getElementById('notif-status');"
                + "    if(st.monitor_ativo){"
                + "      ns.innerHTML='<span class=\"pill pill-on\">🟢 Alertas ativos em segundo plano</span><p class=\"muted\" style=\"margin-top:8px;\">Voce sera notificado quando a crianca comprar na loja, tentar abrir Configuracoes ou terminar o tempo de app.</p><button class=\"btn btn-red\" onclick=\"JarvisPaisBridge.pararMonitoramento()\">Pausar alertas</button>';"
                + "    }else{"
                + "      ns.innerHTML='<span class=\"pill pill-off\">⚪ Aguardando login com PIN</span><p class=\"muted\" style=\"margin-top:8px;margin-bottom:0;\">Conecte-se ao aparelho e digite o PIN dos pais uma vez para ativar as notificacoes automaticas.</p>';"
                + "    }"
                + "    window.__savedDevs=st.saved_devices||[];"
                + "    if(window.__savedDevs.length){"
                + "      document.getElementById('card-salvos').style.display='block';"
                + "      document.getElementById('salvos-list').innerHTML=window.__savedDevs.map(function(d,i){"
                + "        return '<div class=\"dev\"><div><div class=\"dev-name\">'+esc(d.nome||'Nobi Kids')+'</div><div class=\"dev-sub\">'+esc(d.url)+'</div></div>'"
                + "          +'<div style=\"display:flex;gap:6px;\"><button class=\"btn btn-pri\" style=\"width:auto;padding:8px 12px;font-size:12px;\" onclick=\"conectarSalvo('+i+')\">Abrir</button>'"
                + "          +'<button class=\"btn btn-red\" onclick=\"removerSalvo('+i+')\">X</button></div></div>';"
                + "      }).join('');"
                + "    }"
                + "  }catch(e){}"
                + "  buscarLan();"
                + "}"
                + "init();"
                + "</script></body></html>";
    }
}

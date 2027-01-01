package br.com.jarviskids.os;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.BatteryManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.text.InputType;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebBackForwardList;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.WebHistoryItem;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends Activity {

    private static final int PERMISSION_REQUEST_CODE = 1001;
    private static final int PERMISSION_SPEECH_CODE = 1002;
    private static final int REQUEST_SPEECH_ACTIVITY = 1003;
    private static final int REQUEST_ESCOLHER_ARQUIVO = 1004;
    /** Escolha de arquivo do Painel dos Pais (foto de prêmio, importar backup). */
    private ValueCallback<Uri[]> callbackArquivo = null;
    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String KEY_APP_MODE = "app_mode";
    private static final String KEY_KIOSK_AUTOBOOT = "kiosk_autoboot";
    private static final String KEY_ALLOWED_PACKAGES = "allowed_kiosk_packages";
    private static final String KEY_HIDDEN_PACKAGES = "hidden_system_packages";
    private static final String FALLBACK_LOCAL_URL = "file:///android_asset/painel_pais.html";
    /** Mesma cor do topo de templates/abertura.html e de res/values/styles.xml. */
    private static final int COR_ABERTURA = 0xFF0B1324;
    private static final String DEFAULT_LOCAL_URL = "http://127.0.0.1:8000/";

    private WebView webView;
    private AndroidBridge androidBridge;
    private PermissionRequest pendingPermissionRequest;
    private SharedPreferences prefs;
    private volatile boolean servidorPronto = false;
    /** Primeiro uso em andamento: quem abre o assistente de proteções é a tela de boas-vindas, depois do PIN. */
    private volatile boolean primeiroUsoPendente = false;
    private volatile boolean limparHistoricoAoCarregar = false;
    private volatile String cinemaEventoPendente = null;

    /** Troca o idioma da voz nativa (chamado pela ponte quando os pais mudam o idioma). */
    public void aplicarIdiomaVozNativa() {
        try {
            if (nativeTts != null) nativeTts.setLanguage(Idioma.locale(this));
        } catch (Exception ignored) {
        }
    }

    public static boolean isKioskPausado() {
        return AppLockMonitorService.pausadoPelosPais();
    }
    private TextToSpeech nativeTts;
    private volatile boolean nativeTtsReady = false;
    private SpeechRecognizer nativeSpeechRecognizer;
    private boolean pendingNativeSpeechAfterPermission = false;
    private boolean usedSpeechActivityFallback = false;
    private int speechSessionId = 0;

    // Controle do gesto secreto dos pais (5 toques no canto superior esquerdo em < 2.5s)
    private int secretTapCount = 0;
    private long firstSecretTapMs = 0L;

    /** A tela principal viva (para o Lumi voltar e para os pais encerrarem o desenho na hora). */
    private static volatile MainActivity atual;
    private static volatile int idDaTarefa = -1;

    static int idDaTarefa() {
        return idDaTarefa;
    }

    /** "Acabar o desenho" sem cronômetro rodando: a tela aberta fecha na hora o que for de desenho. */
    static void avisarDesenhoEncerrado() {
        final MainActivity tela = atual;
        if (tela == null) return;
        tela.runOnUiThread(() -> {
            if (tela.webView != null) tela.webView.evaluateJavascript(
                    "window.desenhoEncerradoPelosPais && window.desenhoEncerradoPelosPais(false)", null);
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        atual = this;
        idDaTarefa = getTaskId();

        // Economia extrema de bateria: NÃO manter a tela acesa indefinidamente (FLAG_KEEP_SCREEN_ON removida)
        // Celulares com câmera no topo (entalhe): por padrão o Android deixa uma faixa preta
        // em tela cheia. SHORT_EDGES desenha o app até o topo; a altura do entalhe vai para a
        // página em --kid-safe-t (enviarMargemSegura) para nada ficar embaixo da câmera.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        hideSystemUI();
        aplicarChamadaChegando(getIntent());

        prefs = getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        if (!prefs.contains(KEY_APP_MODE)) {
            prefs.edit().putString(KEY_APP_MODE, "kiosk").putBoolean(KEY_KIOSK_AUTOBOOT, true).apply();
        }

        if (rodaNesteCelular(prefs.getString(KEY_SERVER_URL, ""))) {
            EmbeddedPythonServer.ensureStarted(getApplicationContext());
        }

        webView = new WebView(this);
        webView.setBackgroundColor(CorDoSistema.cor(this, "noite", COR_ABERTURA)); // sem piscar escuro antes de a abertura aparecer
        setContentView(webView);
        registrarVoltarAndroidNovo();

        configurarWebView();
        inicializarVozNativaAndroid();
        LumiServidorService.iniciar(getApplicationContext());
        AppLockMonitorService.garantirEstado(getApplicationContext());

        String targetUrl = prefs.getString(KEY_SERVER_URL, "");
        if (rodaNesteCelular(targetUrl)) {
            conectarServidorEmbutido(targetUrl);
        } else {
            servidorPronto = true;
            ativarModoEmpresarialSeAutorizado();
            conectar(targetUrl);
        }
    }

    /**
     * Cada aparelho da criança tem o seu Nobi: a tela dela vem sempre do servidor deste celular.
     * O endereço de outro aparelho só abre o Painel dos Pais (modo "pais").
     */
    private boolean rodaNesteCelular(String url) {
        return isModoKiosk() || usaServidorDesteCelular(url);
    }

    private static boolean usaServidorDesteCelular(String url) {
        return url == null || url.trim().isEmpty()
                || url.trim().startsWith("file:")
                || url.contains("novaflix.app.br")
                || url.contains("127.0.0.1");
    }

    private void hideSystemUI() {
        View decorView = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN;
        decorView.setSystemUiVisibility(flags);
    }

    private boolean isTelaLigada() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null) return true;
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH
                    ? pm.isInteractive()
                    : pm.isScreenOn();
        } catch (Exception e) {
            return true;
        }
    }

    private boolean isKioskRestritoAtivo() {
        return isModoKiosk()
                && !isKioskPausado()
                && !CinemaService.isContando()
                && !AppLockMonitorService.isLiberadoTemporariamente()
                && !AppLockMonitorService.temSessaoLivreAtiva()
                && !PinLockActivity.isVisivel();
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (isKioskRestritoAtivo() && isTelaLigada()) {
            // Botão Início/minimizar: o Lumi volta. A conferência espera um instante e deixa em paz as
            // Configurações (a tela do PIN cuida delas) e o que o próprio Lumi abriu de propósito
            VoltaAoLumi.criancaSaiu(this);
            AppLockMonitorService.verificarEmBreve(250L);
        }
    }

    /** Tudo o que o Lumi abre de propósito passa por aqui: sair para isso não é a criança fugindo. */
    @Override
    public void startActivityForResult(Intent intent, int requestCode, Bundle options) {
        ComponentName alvo = intent == null ? null : intent.getComponent();
        if (alvo == null || !MainActivity.class.getName().equals(alvo.getClassName())) VoltaAoLumi.abriuDeProposito();
        super.startActivityForResult(intent, requestCode, options);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUI();
            enviarMargemSegura();
        }
        // Não fechar o painel ao perder foco sozinho para permitir deslizar a barra superior (Wi-Fi/Notificações)
    }

    /** Envia para a página a altura do entalhe da câmera (em px CSS) como --kid-safe-t. */
    private void enviarMargemSegura() {
        if (webView == null) return;
        webView.postDelayed(() -> {
            try {
                int topoPx = 0;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    android.view.WindowInsets insets = getWindow().getDecorView().getRootWindowInsets();
                    if (insets != null && insets.getDisplayCutout() != null) {
                        topoPx = insets.getDisplayCutout().getSafeInsetTop();
                    }
                }
                float densidade = getResources().getDisplayMetrics().density;
                int topoCss = Math.round(topoPx / (densidade > 0 ? densidade : 1f));
                webView.evaluateJavascript(
                        "document.documentElement.style.setProperty('--kid-safe-t','" + topoCss + "px');", null);
            } catch (Exception e) {
                Log.w("JarvisKids", "margem segura: " + e.getMessage());
            }
        }, 250);
    }

    // Lumi está na tela agora? (avisos: com o Lumi aberto, só o aviso de dentro do app; sem ele, o aviso nativo)
    private static volatile boolean emPrimeiroPlano = false;

    public static boolean isEmPrimeiroPlano() {
        return emPrimeiroPlano;
    }

    @Override
    protected void onResume() {
        super.onResume();
        emPrimeiroPlano = true;
        // voltou para o Lumi: o aviso nativo (mostrado por cima de outro app) sai; o de dentro do app assume
        try {
            OverlayAlertaHelper.fecharAtual();
            OverlayAlertaHelper.fecharBloqueioApp();
            OverlayAlertaHelper.fecharPausaTela();
            // a missão que trava aparece em tela cheia aqui dentro: o aviso de cima sobrava
            OverlayAlertaHelper.fecharTarefaPersistente();
        } catch (Exception ignored) {
        }
        hideSystemUI();
        if (webView != null) {
            try {
                webView.onResume();
                webView.resumeTimers();
            } catch (Exception ignored) {
            }
        }
        if (androidBridge != null) {
            androidBridge.onResume();
        }
        BrilhoTela.telaAbriu(this);
        AppLockMonitorService.resetarSeRetornouDeManutencao(); // voltou ao Lumi: o PIN volta a valer
        AppLockMonitorService.aoVoltarAoLumi(); // antes de reativar a trava: a pausa dos pais acaba aqui
        AppLockMonitorService.voltouAoLumi(); // o app "sempre liberado" acabou: a trava volta a valer
        ativarModoEmpresarialSeAutorizado();
        AppLockMonitorService.garantirEstado(getApplicationContext());
        if (abrirAssistenteSeFaltar()) return;
        tratarRetornoDoCinema();
        if (servidorPronto && androidBridge != null) {
            androidBridge.sincronizarCatalogoAppsComServidor(false);
        }
    }

    /**
     * A criança voltou do YouTube Kids/Netflix ou app liberado (sozinha ou porque o tempo acabou):
     * para o cronômetro nativo, encerra o app externo em segundo plano para liberar RAM/bateria,
     * reativa o llama-server sob demanda e avisa a tela do Jarvis ("voltou" ou "fim").
     */
    private void tratarRetornoDoCinema() {
        String pkgParaEncerrar = CinemaService.getPacoteAtual();
        if ((pkgParaEncerrar == null || pkgParaEncerrar.isEmpty()) && androidBridge != null) {
            pkgParaEncerrar = androidBridge.consumirUltimoPacoteExterno();
        } else if (androidBridge != null) {
            androidBridge.consumirUltimoPacoteExterno();
        }

        String evento = CinemaService.consumirEvento();
        if (evento == null && getIntent() != null) {
            String fromIntent = getIntent().getStringExtra(CinemaService.EXTRA_EVENTO);
            if (fromIntent != null && !fromIntent.isEmpty()) {
                evento = fromIntent;
                getIntent().removeExtra(CinemaService.EXTRA_EVENTO);
            }
        }
        if (CinemaService.isContando()) {
            boolean eraApp = CinemaService.MODO_APP.equals(CinemaService.getModoAtual());
            String pkg = CinemaService.getPacoteAtual();
            if (pkg != null && !pkg.isEmpty()) pkgParaEncerrar = pkg;
            CinemaService.registrarSaidaAntesDoFim(this);
            CinemaService.parar(this);
            if (evento == null) {
                evento = eraApp ? ("app_voltou:" + (pkg != null ? pkg : "")) : "voltou";
            }
        }
        if (pkgParaEncerrar != null && !pkgParaEncerrar.isEmpty()) {
            final String pkgFinal = pkgParaEncerrar;
            CinemaService.encerrarAppEmSegundoPlano(getApplicationContext(), pkgFinal);
            if (androidBridge != null) {
                androidBridge.notificarLlamaEdge("http://127.0.0.1:8000", false);
            }
        }
        if (evento != null) {
            cinemaEventoPendente = evento;
            CinemaService.limparAvisos(this);
        }
        if (cinemaEventoPendente == null || webView == null) return;
        entregarEventoCinemaNoWebView(600L);
    }

    private void entregarEventoCinemaNoWebView(long atrasoMs) {
        final String ev = cinemaEventoPendente;
        if (ev == null || webView == null) return;
        final String quoted = JSONObject.quote(ev);
        final String js = ev.startsWith("app_")
                ? "(function(){if(typeof window.onAppExternoVoltou==='function'){window.onAppExternoVoltou(" + quoted + ");return 'ok';}return 'wait';})();"
                : "(function(){if(typeof window.onCinemaVoltou==='function'){window.onCinemaVoltou(" + quoted + ");return 'ok';}return 'wait';})();";
        webView.postDelayed(() -> {
            if (webView == null || cinemaEventoPendente == null) return;
            webView.evaluateJavascript(js, res -> {
                if (res != null && res.contains("ok") && ev.equals(cinemaEventoPendente)) {
                    cinemaEventoPendente = null;
                }
            });
        }, atrasoMs);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        aplicarChamadaChegando(intent);
    }

    /** Um parente está ligando: o Lumi aparece mesmo com a tela apagada/bloqueada, só durante a chamada. */
    private void aplicarChamadaChegando(Intent intent) {
        boolean chamada = intent != null && intent.getBooleanExtra(LumiServidorService.EXTRA_CHAMADA, false);
        if (!chamada) return;
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        chamadaSobreBloqueio = true;
        // tela já aberta: confere a chamada agora, sem esperar a próxima consulta da página
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(
                    "window.KidFamilia && window.KidFamilia.verificarChamada && window.KidFamilia.verificarChamada()", null));
        }
    }

    private boolean chamadaSobreBloqueio = false;

    private void tirarDeSobreOBloqueio() {
        if (!chamadaSobreBloqueio) return;
        chamadaSobreBloqueio = false;
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(false);
            setTurnScreenOn(false);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
    }

    @Override
    protected void onStop() {
        // Só quando o Lumi sai da tela (não no onPause: a caixinha do Android pedindo câmera/microfone
        // na primeira chamada pausa a tela, e a chamada sumiria atrás do bloqueio).
        tirarDeSobreOBloqueio();
        AppLockMonitorService.aoSairDoLumi();
        super.onStop();
    }

    @Override
    protected void onPause() {
        emPrimeiroPlano = false;
        if (androidBridge != null) {
            androidBridge.onPause();
        }
        if (webView != null) {
            try {
                webView.onPause();
                webView.pauseTimers();
            } catch (Exception ignored) {
            }
        }
        super.onPause();
    }

    private boolean isModoKiosk() {
        return "kiosk".equals(prefs.getString(KEY_APP_MODE, "kiosk"));
    }

    private boolean isDeviceOwner() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            return dpm != null && dpm.isDeviceOwnerApp(getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    private String[] montarPacotesLockTask() {
        Set<String> pkgs = new LinkedHashSet<String>();
        pkgs.add(getPackageName());
        pkgs.add(AndroidBridge.PKG_YOUTUBE_KIDS);
        pkgs.add(AndroidBridge.PKG_NETFLIX);
        // Instaladores oficiais do Android/MIUI/Samsung (protegidos por PIN no AppLockMonitorService)
        // para permitir instalar atualizações do Lumi por cima mesmo com Modo Quiosque/Empresarial ativo
        pkgs.add("com.android.packageinstaller");
        pkgs.add("com.google.android.packageinstaller");
        pkgs.add("com.miui.packageinstaller");
        pkgs.add("com.miui.global.packageinstaller");
        pkgs.add("com.samsung.android.packageinstaller");
        pkgs.add("com.android.permissioncontroller");
        pkgs.add("com.google.android.permissioncontroller");
        try {
            String raw = prefs.getString(KEY_ALLOWED_PACKAGES, "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                String p = arr.optString(i, "").trim();
                if (!p.isEmpty()) pkgs.add(p);
            }
        } catch (Exception ignored) {
        }
        return pkgs.toArray(new String[0]);
    }

    public void atualizarPacotesPermitidosKiosk(List<String> pacotes) {
        try {
            JSONArray arr = new JSONArray();
            if (pacotes != null) {
                for (String p : pacotes) {
                    if (p != null && !p.trim().isEmpty()) arr.put(p.trim());
                }
            }
            prefs.edit().putString(KEY_ALLOWED_PACKAGES, arr.toString()).apply();
            aplicarLockTaskPackagesSeDeviceOwner();
        } catch (Exception ignored) {
        }
    }

    public List<String> obterAppsOcultos() {
        List<String> lista = new ArrayList<String>();
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_HIDDEN_PACKAGES, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                String p = arr.optString(i, "").trim();
                if (!p.isEmpty() && !lista.contains(p)) lista.add(p);
            }
        } catch (Exception ignored) {
        }
        return lista;
    }

    public void registrarAppOculto(String pacote, boolean ocultar) {
        if (pacote == null || pacote.trim().isEmpty()) return;
        try {
            String pkg = pacote.trim();
            Set<String> atual = new LinkedHashSet<String>(obterAppsOcultos());
            if (ocultar) {
                atual.add(pkg);
            } else {
                atual.remove(pkg);
            }
            JSONArray arr = new JSONArray();
            for (String p : atual) arr.put(p);
            prefs.edit().putString(KEY_HIDDEN_PACKAGES, arr.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public void garantirPacoteNoKiosk(String pacote) {
        if (pacote == null || pacote.trim().isEmpty()) return;
        try {
            String pkg = pacote.trim();
            JSONArray arr = new JSONArray(prefs.getString(KEY_ALLOWED_PACKAGES, "[]"));
            boolean existe = false;
            for (int i = 0; i < arr.length(); i++) {
                if (pkg.equals(arr.optString(i, ""))) {
                    existe = true;
                    break;
                }
            }
            if (!existe) {
                arr.put(pkg);
                prefs.edit().putString(KEY_ALLOWED_PACKAGES, arr.toString()).apply();
            }
            aplicarLockTaskPackagesSeDeviceOwner();
        } catch (Exception ignored) {
        }
    }

    private void aplicarLockTaskPackagesSeDeviceOwner() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && dpm.isDeviceOwnerApp(getPackageName())) {
                ComponentName admin = JarvisDeviceAdminReceiver.getComponentName(this);
                dpm.setLockTaskPackages(admin, montarPacotesLockTask());
            }
        } catch (Exception ignored) {
        }
    }

    private void ativarModoEmpresarialSeAutorizado() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm == null) return;
            ComponentName admin = JarvisDeviceAdminReceiver.getComponentName(this);
            boolean ativarKiosk = isModoKiosk() && servidorPronto && !isKioskPausado();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && dpm.isDeviceOwnerApp(getPackageName())) {
                // YouTube Kids, Netflix e todos os apps liberados pelos pais podem abrir no Modo Empresarial
                dpm.setLockTaskPackages(admin, montarPacotesLockTask());
                if (Build.VERSION.SDK_INT >= 29) {
                    String savedDns = AdBlockEngine.getSavedDnsHost(this);
                    if (savedDns == null || savedDns.isEmpty()) {
                        // Proteção de fábrica no Modo Empresarial: ativa AdGuard Família automaticamente
                        savedDns = AdBlockEngine.FAMILY_DNS_HOST;
                        AdBlockEngine.setSavedDnsHost(this, savedDns);
                    }
                    try {
                        dpm.setGlobalPrivateDnsModeSpecifiedHost(admin, savedDns);
                    } catch (Exception ignored) {
                    }
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    dpm.setStatusBarDisabled(admin, ativarKiosk);
                }
                if (ativarKiosk) {
                    startLockTask();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void encerrarModoEmpresarialTemporariamente() {
        soltarTrava();
        try {
            Toast.makeText(this, "Pausado até voltarem para o Nobi ou apagarem a tela.", Toast.LENGTH_LONG).show();
            // Com o Lumi como tela inicial, "minimizar" não leva a lugar nenhum: abre a tela de sempre do celular
            if (!VoltaAoLumi.lumiEhTelaInicial(this) || !VoltaAoLumi.abrirTelaInicialDoCelular(this)) moveTaskToBack(true);
        } catch (Exception ignored) {
        }
    }

    /** Solta a trava até os pais voltarem para o Nobi ou apagarem a tela (com ou sem Modo Empresarial). */
    private void soltarTrava() {
        AppLockMonitorService.pausarPelosPais();
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            ComponentName admin = JarvisDeviceAdminReceiver.getComponentName(this);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
                dpm.setStatusBarDisabled(admin, false);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                stopLockTask();
            }
        } catch (Exception ignored) {
        }
    }

    private void exibirSplashLocal() {
        limparHistoricoAoCarregar = true;
        webView.loadDataWithBaseURL(null, lerTelaDeAbertura(), "text/html", "UTF-8", null);
    }

    private String lerTelaDeAbertura() {
        try (java.io.InputStream in = getAssets().open("abertura.html")) {
            java.io.ByteArrayOutputStream saida = new java.io.ByteArrayOutputStream();
            byte[] pedaco = new byte[4096];
            for (int n = in.read(pedaco); n > 0; n = in.read(pedaco)) saida.write(pedaco, 0, n);
            return saida.toString("UTF-8")
                    .replace("<html lang=\"pt-BR\">", "<html lang=\"pt-BR\" data-tema=\"" + CorDoSistema.atual(this) + "\">");
        } catch (Exception e) {
            return "<html><body style='margin:0;background:" + CorDoSistema.texto(this, "noite", "#0b1324") + "'></body></html>";
        }
    }

    /** Falta alguma proteção? Abre o assistente, já com o servidor de pé (é ele que confere o PIN). */
    private boolean abrirAssistenteSeFaltar() {
        if (primeiroUsoPendente || !podeAbrirAssistente()
                || !AssistentePermissoesActivity.deveMostrarNaInicializacao(this)) return false;
        startActivity(new Intent(this, AssistentePermissoesActivity.class));
        return true;
    }

    /** As boas-vindas salvaram o perfil e o PIN: as proteções vêm agora, antes dos códigos QR dos pais. */
    void primeiroUsoConcluido() {
        primeiroUsoPendente = false;
        if (podeAbrirAssistente() && AssistentePermissoesActivity.deveMostrarNoPrimeiroUso(this)) {
            startActivity(new Intent(this, AssistentePermissoesActivity.class));
        }
    }

    private boolean podeAbrirAssistente() {
        return servidorPronto && isModoKiosk() && !isKioskPausado() && !AppLockMonitorService.isLiberadoTemporariamente();
    }

    /** O servidor do aparelho ainda espera as boas-vindas? Sem resposta, vale como já feitas. */
    private static boolean primeiroUsoPendenteNoServidor() {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(DEFAULT_LOCAL_URL + "api/state").openConnection();
            conn.setConnectTimeout(1500);
            conn.setReadTimeout(4000);
            if (conn.getResponseCode() != 200) return false;
            StringBuilder corpo = new StringBuilder();
            try (BufferedReader leitor = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                for (String linha = leitor.readLine(); linha != null; linha = leitor.readLine()) corpo.append(linha);
            }
            JSONObject config = new JSONObject(corpo.toString()).optJSONObject("config");
            return config != null && !config.optBoolean("boas_vindas_ok", true);
        } catch (Exception e) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void conectarServidorEmbutido(final String urlPreferida) {
        runOnUiThread(this::exibirSplashLocal);
        EmbeddedPythonServer.ensureStarted(getApplicationContext());
        new Thread(() -> {
            boolean ok = EmbeddedPythonServer.aguardarServidorPronto(30000);
            boolean primeiroUso = ok && primeiroUsoPendenteNoServidor();
            runOnUiThread(() -> {
                if (ok) {
                    primeiroUsoPendente = primeiroUso;
                    servidorPronto = true;
                    String destino = (urlPreferida != null && urlPreferida.contains("127.0.0.1")
                            && !urlPreferida.endsWith("/mobile")
                            && !urlPreferida.endsWith("/mobile/"))
                            ? urlPreferida : DEFAULT_LOCAL_URL;
                    conectar(destino);
                    ativarModoEmpresarialSeAutorizado();
                    if (androidBridge != null) {
                        androidBridge.sincronizarCatalogoAppsComServidor(true);
                    }
                    if (emPrimeiroPlano) abrirAssistenteSeFaltar();
                } else {
                    servidorPronto = false;
                    exibirErroInicializacaoLocal();
                }
            });
        }, "JarvisWaitBoot").start();
    }

    private void exibirErroInicializacaoLocal() {
        String err = EmbeddedPythonServer.obterUltimoErro(this);
        String[] linhas = err == null ? new String[0] : err.trim().split("\n");
        String detalhe = linhas.length == 0 ? "" : linhas[linhas.length - 1].trim();
        String msg = Idioma.t(this,
                "Chame um adulto. Toquem em Tentar de novo; se continuar, fechem o app e abram outra vez.",
                "Call a grown-up. Tap Try again; if it keeps happening, close the app and open it again.",
                "Llama a un adulto. Toquen Intentar de nuevo; si sigue, cierren la app y ábranla otra vez.")
                + (detalhe.isEmpty() ? "" : "\n\n" + detalhe);
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle(Idioma.t(this, "😴 O Nobi não acordou", "😴 Nobi did not wake up", "😴 Nobi no despertó"));
        builder.setMessage(msg);
        builder.setCancelable(false);
        builder.setPositiveButton(Idioma.t(this, "🔄 Tentar de novo", "🔄 Try again", "🔄 Intentar de nuevo"),
                (d, w) -> conectarServidorEmbutido(DEFAULT_LOCAL_URL));
        builder.setNegativeButton("⚙️ Configurações", (d, w) -> solicitarPinEAbriMenuPais());
        builder.show();
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev != null && ev.getAction() == MotionEvent.ACTION_DOWN) {
            if (ev.getX() <= 120f && ev.getY() <= 120f) {
                long agora = System.currentTimeMillis();
                if (agora - firstSecretTapMs > 2500L) {
                    secretTapCount = 1;
                    firstSecretTapMs = agora;
                } else {
                    secretTapCount++;
                }
                if (secretTapCount >= 5) {
                    secretTapCount = 0;
                    firstSecretTapMs = 0L;
                    solicitarPinEAbriMenuPais();
                    return true;
                }
            } else {
                secretTapCount = 0;
            }
        }
        return super.dispatchTouchEvent(ev);
    }

    /**
     * Um link do Painel dos Pais para fora (WhatsApp, página da chave da IA, loja) abre no app certo
     * do celular. Antes o site tomava o lugar do Lumi e o WhatsApp nem abria.
     * Só vale enquanto a tela principal é uma página do próprio Lumi.
     */
    void abrirForaDoLumi(String url) {
        String atual = webView == null ? null : webView.getUrl();
        if (atual == null || url == null) return;
        Uri pagina = Uri.parse(atual);
        String host = pagina.getHost();
        if (!("127.0.0.1".equals(host) || "localhost".equals(host) || atual.startsWith("file:///android_asset/"))) return;
        Uri destino = Uri.parse(url);
        String esquema = destino.getScheme() == null ? "" : destino.getScheme().toLowerCase(Locale.ROOT);
        if (!(esquema.equals("http") || esquema.equals("https") || esquema.equals("whatsapp")
                || esquema.equals("mailto") || esquema.equals("tel") || esquema.equals("market"))) return;

        // A atualização do Nobi baixa com ou sem o Modo Empresarial: os pais confirmam com o PIN e a trava solta
        if (ehAtualizacaoDoNobi(destino)) {
            pedirPinDosPais(Idioma.t(this,
                    "Para baixar a atualização, digite o PIN. A trava fica solta até vocês voltarem para o Nobi ou apagarem a tela.",
                    "To download the update, type the PIN. The lock stays open until you come back to Nobi or turn the screen off.",
                    "Para descargar la actualización, escriban el PIN. El bloqueo queda abierto hasta que vuelvan a Nobi o apaguen la pantalla."),
                    destino);
            return;
        }

        // No Modo Empresarial o Android não deixa abrir outros apps (e não avisa): aí o link é copiado
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        boolean presa = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && am != null
                && am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
        if (!presa) {
            try {
                // o outro app fica liberado só até os pais voltarem para o Lumi (no máximo 3 minutos)
                AppLockMonitorService.liberarTemporariamente(3L * 60L * 1000L);
                AppLockMonitorService.marcarUsoEmManutencao();
                startActivity(new Intent(Intent.ACTION_VIEW, destino).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (Exception e) {
                AppLockMonitorService.travarAgora();
            }
        }
        copiarLinkEAvisar(url);
    }

    private void copiarLinkEAvisar(String url) {
        try {
            android.content.ClipboardManager area =
                    (android.content.ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            area.setPrimaryClip(android.content.ClipData.newPlainText("Nobi", url));
        } catch (Exception ignored) {
        }
        Toast.makeText(this, Idioma.t(this,
                "Não deu para abrir outro app por aqui. O link foi copiado.",
                "Another app can't be opened from here. The link was copied.",
                "No se puede abrir otra app desde aquí. El enlace se copió."), Toast.LENGTH_LONG).show();
    }

    /** O APK que o próprio Nobi publica no GitHub: é o endereço do botão "Baixar" do Painel. */
    private static boolean ehAtualizacaoDoNobi(Uri u) {
        String caminho = u.getPath() == null ? "" : u.getPath().toLowerCase(Locale.ROOT);
        return "https".equalsIgnoreCase(u.getScheme()) && "github.com".equalsIgnoreCase(u.getHost())
                && caminho.startsWith("/zetra-mini/o.s-educativo-para-crian-as/releases/download/")
                && caminho.endsWith(".apk");
    }

    /** Depois do PIN: solta a trava, abre o download e, instalado ou ao voltar, o Nobi fica na tela da criança. */
    private void baixarAtualizacao(Uri destino) {
        String modoAnterior = prefs.getString(KEY_APP_MODE, "kiosk");
        // Para chegar ao "Baixar" os pais passam o app para o Painel: sem isto ele reabria no Painel, sem trava
        prefs.edit().putString(KEY_APP_MODE, "kiosk").apply();
        soltarTrava();
        AppLockMonitorService.liberarTemporariamente(10L * 60L * 1000L); // instalar sem pedir o PIN de novo
        AppLockMonitorService.marcarUsoEmManutencao(); // voltou para o Nobi ou para a tela inicial: trava de novo
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, destino).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            // Se os pais voltarem sem instalar, o WebView já está na tela da criança (nunca travado no /pais)
            if (webView != null) {
                limparHistoricoAoCarregar = true;
                webView.loadUrl(urlPrincipalAtual());
            }
        } catch (Exception e) {
            // sem navegador: volta o modo anterior e a trava na hora, e o link fica copiado
            prefs.edit().putString(KEY_APP_MODE, modoAnterior).apply();
            AppLockMonitorService.encerrarPausa();
            AppLockMonitorService.travarAgora();
            ativarModoEmpresarialSeAutorizado();
            copiarLinkEAvisar(destino.toString());
        }
    }

    private void configurarWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }
        LumiSegredoLocal.instalarCookie(this);

        androidBridge = new AndroidBridge(this, webView);
        webView.addJavascriptInterface(androidBridge, "AndroidOS");
        webView.addJavascriptInterface(new JarvisAndroidBridge(), "JarvisAndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            private boolean ehUrlInternaPermitida(String url) {
                if (url.startsWith("file:///android_asset/")) return true;
                try {
                    Uri u = Uri.parse(url);
                    String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
                    if (!"http".equals(sch) && !"https".equals(sch)) return false;
                    String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
                    if ("127.0.0.1".equals(host) || "localhost".equals(host)) return true;
                    String base = extrairBaseUrl(prefs != null ? prefs.getString(KEY_SERVER_URL, "") : "");
                    if (!base.isEmpty()) {
                        String baseHost = Uri.parse(base).getHost();
                        if (baseHost != null && baseHost.equalsIgnoreCase(host)) return true;
                    }
                } catch (Exception ignored) {
                }
                return false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null || url.trim().isEmpty()) {
                    view.loadUrl(FALLBACK_LOCAL_URL);
                    return true;
                }
                if (url.startsWith("file:///pais")) {
                    view.loadUrl(FALLBACK_LOCAL_URL);
                    return true;
                }
                if (ehUrlInternaPermitida(url)) {
                    view.loadUrl(url);
                    return true;
                }
                String atual = view.getUrl();
                if (atual != null && (atual.contains("/pais") || atual.contains("/admin"))) {
                    abrirForaDoLumi(url);
                }
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    return shouldOverrideUrlLoading(view, request.getUrl().toString());
                }
                return false;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && request != null && request.getUrl() != null) {
                    String url = request.getUrl().toString();
                    if (AdBlockEngine.isEnabled(MainActivity.this) && AdBlockEngine.isAdUrl(url)) {
                        AdBlockEngine.incrementBlocked(MainActivity.this);
                        return AdBlockEngine.emptyBlockedResponse();
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (limparHistoricoAoCarregar && url != null && url.startsWith("http")) {
                    limparHistoricoAoCarregar = false;
                    view.clearHistory();
                }
                if (cinemaEventoPendente != null && url != null && url.startsWith("http")) {
                    entregarEventoCinemaNoWebView(400L);
                }
                enviarMargemSegura();
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                lidarComErroConexao(failingUrl);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && request.isForMainFrame()) {
                    lidarComErroConexao(request.getUrl().toString());
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            /** Só o Painel dos Pais (protegido por PIN) escolhe arquivos; as telas da criança não têm esse campo. */
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams params) {
                String url = view != null ? view.getUrl() : null;
                if (url == null || !(url.contains("/pais") || url.contains("/admin"))) {
                    return false;
                }
                if (callbackArquivo != null) callbackArquivo.onReceiveValue(null);
                callbackArquivo = filePathCallback;
                try {
                    // o seletor de arquivos do Android é outro app: libera o kiosk só enquanto ele está aberto
                    AppLockMonitorService.liberarTemporariamente(3L * 60L * 1000L);
                    startActivityForResult(params.createIntent(), REQUEST_ESCOLHER_ARQUIVO);
                    return true;
                } catch (Exception e) {
                    callbackArquivo = null;
                    AppLockMonitorService.travarAgora();
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        List<String> needed = new ArrayList<String>();
                        for (String res : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)
                                    && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                                needed.add(Manifest.permission.RECORD_AUDIO);
                            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)
                                    && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                                needed.add(Manifest.permission.CAMERA);
                            }
                        }
                        if (!needed.isEmpty()) {
                            pendingPermissionRequest = request;
                            VoltaAoLumi.abriuDeProposito();
                            requestPermissions(needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
                            return;
                        }
                    }
                    request.grant(request.getResources());
                });
            }
        });
    }

    public class JarvisAndroidBridge {
        @JavascriptInterface
        public boolean isAndroidApp() {
            return true;
        }

        @JavascriptInterface
        public boolean isEnterpriseDeviceOwner() {
            return isDeviceOwner();
        }

        @JavascriptInterface
        public int getBatteryPercent() {
            try {
                IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
                Intent batteryStatus = registerReceiver(null, ifilter);
                if (batteryStatus != null) {
                    int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                    int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                    if (level >= 0 && scale > 0) {
                        return (int) Math.round((level * 100.0) / scale);
                    }
                }
            } catch (Exception ignored) {
            }
            return -1;
        }

        @JavascriptInterface
        public boolean isCharging() {
            try {
                IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
                Intent batteryStatus = registerReceiver(null, ifilter);
                if (batteryStatus != null) {
                    int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                    return status == BatteryManager.BATTERY_STATUS_CHARGING
                            || status == BatteryManager.BATTERY_STATUS_FULL;
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public void openParentSettings() {
            runOnUiThread(() -> solicitarPinEAbriMenuPais());
        }

        @JavascriptInterface
        public boolean speakNative(String text) {
            return speakNativeWithProfile(text, "jarvis_antonio");
        }

        @JavascriptInterface
        public boolean speakNativeWithProfile(String text, String profile) {
            if (!nativeTtsReady || nativeTts == null || text == null || text.trim().isEmpty()) {
                return false;
            }
            try {
                aplicarPerfilVozNativaAndroid(profile);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    nativeTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "jarvis_" + System.currentTimeMillis());
                } else {
                    nativeTts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void stopSpeakNative() {
            try {
                if (nativeTts != null) {
                    nativeTts.stop();
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean hasNativeSpeechRecognition() {
            try {
                if (SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                    return true;
                }
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                return intent.resolveActivity(getPackageManager()) != null;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void startNativeSpeechRecognition() {
            runOnUiThread(() -> {
                usedSpeechActivityFallback = false;
                iniciarEscutaNativaAndroid();
            });
        }

        @JavascriptInterface
        public void stopNativeSpeechRecognition() {
            runOnUiThread(MainActivity.this::pararEscutaNativaAndroid);
        }
    }

    private void aplicarPerfilVozNativaAndroid(String profile) {
        if (nativeTts == null) return;
        String p = (profile == null ? "" : profile).toLowerCase(Locale.ROOT);
        boolean querFeminina = p.contains("thalita") || p.contains("francisca")
                || p.contains("leticia") || p.contains("sulafat")
                || p.contains("aoede") || p.contains("kore");
        boolean encontrouVozCorrespondente = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            try {
                java.util.Set<Voice> voices = nativeTts.getVoices();
                if (voices != null) {
                    Voice escolhida = null;
                    for (Voice v : voices) {
                        if (v == null || v.getLocale() == null) continue;
                        if (!"pt".equalsIgnoreCase(v.getLocale().getLanguage())) continue;
                        String nome = (v.getName() == null ? "" : v.getName()).toLowerCase(Locale.ROOT);
                        boolean vozMasc = nome.contains("pte") || nome.contains("ptd")
                                || nome.contains("male") || nome.contains("mascul")
                                || nome.contains("antonio") || nome.contains("felipe")
                                || nome.contains("daniel") || nome.contains("ricardo");
                        boolean vozFem = nome.contains("afs") || nome.contains("ptf")
                                || nome.contains("female") || nome.contains("femin")
                                || nome.contains("francisca") || nome.contains("thalita")
                                || nome.contains("leticia") || nome.contains("maria");
                        if (!querFeminina && vozMasc) {
                            escolhida = v;
                            if (!v.isNetworkConnectionRequired()) break;
                        } else if (querFeminina && vozFem) {
                            escolhida = v;
                            if (!v.isNetworkConnectionRequired()) break;
                        }
                    }
                    if (escolhida != null) {
                        nativeTts.setVoice(escolhida);
                        encontrouVozCorrespondente = true;
                    }
                }
            } catch (Exception ignored) {
            }
        }
        if (querFeminina) {
            nativeTts.setPitch(1.06f);
        } else {
            nativeTts.setPitch(encontrouVozCorrespondente ? 1.0f : 0.88f);
        }
    }

    private void inicializarVozNativaAndroid() {
        try {
            nativeTts = new TextToSpeech(getApplicationContext(), status -> {
                if (status == TextToSpeech.SUCCESS && nativeTts != null) {
                    int langRes = nativeTts.setLanguage(Idioma.locale(MainActivity.this));
                    if (langRes != TextToSpeech.LANG_MISSING_DATA && langRes != TextToSpeech.LANG_NOT_SUPPORTED) {
                        nativeTts.setSpeechRate(1.0f);
                        nativeTts.setPitch(1.05f);
                        nativeTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                            @Override
                            public void onStart(String utteranceId) {}

                            @Override
                            public void onDone(String utteranceId) {
                                enviarEventoFalaWebView("if(window.__onAndroidTtsDone)window.__onAndroidTtsDone();");
                            }

                            @Override
                            public void onError(String utteranceId) {
                                enviarEventoFalaWebView("if(window.__onAndroidTtsDone)window.__onAndroidTtsDone();");
                            }
                        });
                        nativeTtsReady = true;
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void enviarEventoFalaWebView(final String jsCall) {
        if (webView == null) return;
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
                webView.evaluateJavascript(jsCall, null);
            }
        });
    }

    private void pararEscutaNativaAndroid() {
        speechSessionId++;
        pendingNativeSpeechAfterPermission = false;
        if (nativeSpeechRecognizer != null) {
            try { nativeSpeechRecognizer.cancel(); } catch (Exception ignored) {}
            try { nativeSpeechRecognizer.destroy(); } catch (Exception ignored) {}
            nativeSpeechRecognizer = null;
        }
    }

    private Intent criarIntentReconhecimentoVoz() {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Idioma.tag(this));
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, Idioma.tag(this));
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1300L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1100L);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale com o Nobi!");
        return intent;
    }

    private boolean iniciarEscutaViaActivityAndroid() {
        if (isDeviceOwner()) {
            return false;
        }
        try {
            Intent intent = criarIntentReconhecimentoVoz();
            if (intent.resolveActivity(getPackageManager()) == null) {
                return false;
            }
            usedSpeechActivityFallback = true;
            enviarEventoFalaWebView("if(window.__onAndroidSpeechPermissionPending)window.__onAndroidSpeechPermissionPending();");
            startActivityForResult(intent, REQUEST_SPEECH_ACTIVITY);
            return true;
        } catch (Exception e) {
            Log.w("JarvisSpeech", "Falha no fallback ACTION_RECOGNIZE_SPEECH", e);
            return false;
        }
    }

    private void iniciarEscutaNativaAndroid() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                pendingNativeSpeechAfterPermission = true;
                enviarEventoFalaWebView("if(window.__onAndroidSpeechPermissionPending)window.__onAndroidSpeechPermissionPending();");
                VoltaAoLumi.abriuDeProposito();
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, PERMISSION_SPEECH_CODE);
                return;
            }
            pendingNativeSpeechAfterPermission = false;

            if (nativeTts != null) {
                try { nativeTts.stop(); } catch (Exception ignored) {}
            }

            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                if (!usedSpeechActivityFallback && iniciarEscutaViaActivityAndroid()) {
                    return;
                }
                enviarEventoFalaWebView("if(window.__onAndroidSpeechError)window.__onAndroidSpeechError(-1);");
                return;
            }

            final int mySession = ++speechSessionId;
            if (nativeSpeechRecognizer != null) {
                try { nativeSpeechRecognizer.cancel(); } catch (Exception ignored) {}
                try { nativeSpeechRecognizer.destroy(); } catch (Exception ignored) {}
                nativeSpeechRecognizer = null;
            }
            nativeSpeechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
            nativeSpeechRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onReadyForSpeech(Bundle params) {
                    if (mySession != speechSessionId) return;
                    enviarEventoFalaWebView("if(window.__onAndroidSpeechReady)window.__onAndroidSpeechReady();");
                }

                @Override
                public void onBeginningOfSpeech() {}

                @Override
                public void onRmsChanged(float rmsdB) {}

                @Override
                public void onBufferReceived(byte[] buffer) {}

                @Override
                public void onEndOfSpeech() {}

                @Override
                public void onError(int error) {
                    if (mySession != speechSessionId) return;
                    Log.w("JarvisSpeech", "SpeechRecognizer onError=" + error);
                    if (!usedSpeechActivityFallback
                            && (error == SpeechRecognizer.ERROR_CLIENT
                                || error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS)
                            && iniciarEscutaViaActivityAndroid()) {
                        return;
                    }
                    enviarEventoFalaWebView("if(window.__onAndroidSpeechError)window.__onAndroidSpeechError(" + error + ");");
                }

                @Override
                public void onResults(Bundle results) {
                    if (mySession != speechSessionId) return;
                    ArrayList<String> matches = results != null
                            ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                    String txt = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                    enviarEventoFalaWebView("if(window.__onAndroidSpeechResult)window.__onAndroidSpeechResult("
                            + JSONObject.quote(txt) + ",true);");
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    if (mySession != speechSessionId) return;
                    ArrayList<String> matches = partialResults != null
                            ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                    String txt = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                    if (!txt.isEmpty()) {
                        enviarEventoFalaWebView("if(window.__onAndroidSpeechResult)window.__onAndroidSpeechResult("
                                + JSONObject.quote(txt) + ",false);");
                    }
                }

                @Override
                public void onEvent(int eventType, Bundle params) {}
            });

            nativeSpeechRecognizer.startListening(criarIntentReconhecimentoVoz());
        } catch (Exception e) {
            Log.w("JarvisSpeech", "Erro iniciando SpeechRecognizer", e);
            if (!usedSpeechActivityFallback && iniciarEscutaViaActivityAndroid()) {
                return;
            }
            enviarEventoFalaWebView("if(window.__onAndroidSpeechError)window.__onAndroidSpeechError(-2);");
        }
    }

    private String extrairBaseUrl(String rawUrl) {
        if (rawUrl == null) return "";
        String u = rawUrl.trim();
        if (u.isEmpty() || u.startsWith("file:")) return "";
        if (!u.startsWith("http://") && !u.startsWith("https://")) {
            u = "http://" + u;
        }
        u = u.replaceAll("/+$", "");
        if (u.endsWith("/admin")) {
            u = u.substring(0, u.length() - 6);
        } else if (u.endsWith("/pais")) {
            u = u.substring(0, u.length() - 5);
        } else if (u.endsWith("/mobile")) {
            u = u.substring(0, u.length() - 7);
        }
        return u.replaceAll("/+$", "");
    }

    private void conectar(String url) {
        if (url == null || url.trim().isEmpty()) {
            url = FALLBACK_LOCAL_URL;
        } else if (!url.trim().startsWith("file:")) {
            String base = extrairBaseUrl(url);
            if (isModoKiosk()) {
                url = base + "/";
            } else {
                url = base + "/pais";
            }
        }
        if (!url.trim().startsWith("file:")) {
            prefs.edit().putString(KEY_SERVER_URL, url).apply();
        }
        webView.loadUrl(url);
    }

    private void lidarComErroConexao(final String url) {
        if (url != null && url.startsWith("file:")) {
            return;
        }

        runOnUiThread(() -> {
            AlertDialog.Builder builder = new AlertDialog.Builder(MainActivity.this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
            builder.setTitle("📡 Servidor Nobi Offline");
            builder.setMessage("Não foi possível conectar em:\n" + url
                    + "\n\nVocê pode tentar reiniciar o servidor interno embutido neste celular ou trocar a conexão.");
            builder.setCancelable(false);

            builder.setPositiveButton("🔄 Tentar Novamente", (d, w) -> {
                if (url != null && url.contains("127.0.0.1")) {
                    conectarServidorEmbutido(url);
                } else {
                    conectar(url);
                }
            });
            builder.setNeutralButton("⚙️ Configurações", (d, w) -> solicitarPinEAbriMenuPais());
            builder.setNegativeButton("📱 Painel Offline", (d, w) -> {
                webView.loadUrl(FALLBACK_LOCAL_URL);
                Toast.makeText(MainActivity.this, "Painel Offline carregado!", Toast.LENGTH_SHORT).show();
            });
            builder.show();
        });
    }

    private void solicitarPinEAbriMenuPais() {
        pedirPinDosPais("Digite o PIN de segurança para acessar as configurações do Modo Empresarial:", null);
    }

    /** Com {@code atualizacao}, o PIN certo baixa a atualização; sem ela, abre o menu dos pais. */
    private void pedirPinDosPais(String mensagem, final Uri atualizacao) {
        // O PIN é pedido SEMPRE. Antes, sem endereço de servidor (ou no painel offline) o menu dos pais
        // abria direto, com "Pausar/Remover Modo Empresarial" ao alcance da criança.
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle("🔐 Área Restrita dos Pais");
        builder.setMessage(mensagem);

        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        input.setHint("PIN dos pais");
        builder.setView(input);

        builder.setPositiveButton("Validar", (dialog, which) -> {
            String pin = input.getText().toString().trim();
            if (!pin.isEmpty()) {
                validarPinNoServidor(pin, atualizacao);
            }
        });
        builder.setNegativeButton("Cancelar", null);
        builder.show();
    }

    private void validarPinNoServidor(final String pin, final Uri atualizacao) {
        String salvo = extrairBaseUrl(prefs.getString(KEY_SERVER_URL, DEFAULT_LOCAL_URL));
        // Painel offline / sem endereço: confere no servidor embutido deste celular
        final String baseUrl = salvo.isEmpty() ? extrairBaseUrl(DEFAULT_LOCAL_URL) : salvo;
        new Thread(() -> {
            boolean autorizado = false;
            boolean semServidor = false;
            String erroMsg = "PIN incorreto!";
            try {
                URL endpoint = new URL(baseUrl + "/api/admin/pin/verificar");
                HttpURLConnection conn = (HttpURLConnection) endpoint.openConnection();
                LumiSegredoLocal.aplicar(conn, getApplicationContext());
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(4000);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                conn.setDoOutput(true);

                JSONObject payload = new JSONObject();
                payload.put("pin", pin);
                OutputStream os = conn.getOutputStream();
                os.write(payload.toString().getBytes("UTF-8"));
                os.flush();
                os.close();

                int code = conn.getResponseCode();
                if (code == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();
                    JSONObject respJson = new JSONObject(sb.toString());
                    autorizado = respJson.optBoolean("ok", false);
                } else if (code == 429) {
                    erroMsg = "Muitas tentativas. Aguarde alguns minutos.";
                }
                conn.disconnect();
            } catch (Exception e) {
                if (usaServidorDesteCelular(baseUrl) || baseUrl.contains("localhost")) {
                    autorizado = PinLocal.confere(new java.io.File(getFilesDir(), "jarvis_data/pin_local.dat"), pin);
                    erroMsg = Idioma.t(MainActivity.this, "PIN incorreto!", "Wrong PIN!", "PIN incorrecto.");
                } else {
                    semServidor = true;
                    erroMsg = "Servidor inacessível para validar o PIN.";
                }
            }

            final boolean okFinal = autorizado;
            final boolean semServidorFinal = semServidor;
            final String msgFinal = erroMsg;
            runOnUiThread(() -> {
                if (okFinal && atualizacao != null) {
                    baixarAtualizacao(atualizacao);
                } else if (okFinal) {
                    exibirMenuModo();
                } else if (semServidorFinal) {
                    // Sem servidor não dá para conferir o PIN: só as opções que não tiram a proteção
                    exibirMenuSemServidor(usaServidorDesteCelular(baseUrl) || baseUrl.contains("localhost"));
                } else {
                    Toast.makeText(MainActivity.this, "❌ " + msgFinal, Toast.LENGTH_SHORT).show();
                }
            });
        }).start();
    }

    /** O PIN não pôde ser conferido (servidor fora do ar): só religar o servidor ou recarregar. */
    private void exibirMenuSemServidor(boolean servidorDesteCelular) {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle(Idioma.t(this, "⚠️ Não deu para conferir o PIN", "⚠️ Could not check the PIN", "⚠️ No se pudo verificar el PIN"));
        builder.setMessage(Idioma.t(this,
                "O servidor do Nobi não respondeu. Religue o servidor e tente de novo para abrir o menu dos pais.",
                "Nobi's server did not answer. Restart it and try again to open the parents' menu.",
                "El servidor de Nobi no respondió. Reinícialo e inténtalo de nuevo para abrir el menú de los padres."));
        String rotulo = servidorDesteCelular
                ? Idioma.t(this, "📱 Religar servidor", "📱 Restart server", "📱 Reiniciar servidor")
                : Idioma.t(this, "📱 Usar este celular", "📱 Use this phone", "📱 Usar este teléfono");
        builder.setPositiveButton(rotulo, (d, w) -> {
            if (!servidorDesteCelular && prefs != null) {
                prefs.edit().putString(KEY_SERVER_URL, DEFAULT_LOCAL_URL).apply();
            }
            AppLockMonitorService.encerrarPausa();
            conectarServidorEmbutido(DEFAULT_LOCAL_URL);
        });
        builder.setNeutralButton(Idioma.t(this, "↻ Recarregar", "↻ Reload", "↻ Recargar"), (d, w) -> {
            if (webView != null) webView.reload();
        });
        builder.setNegativeButton(Idioma.t(this, "Fechar", "Close", "Cerrar"), null);
        builder.show();
    }

    private void exibirDialogoPrimeiroAcesso() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle("🚀 Conexão Nobi Kids Mobile");
        builder.setCancelable(false);

        String[] opcoes = {
            "📱 1. Este Celular Autônomo (Termux Local — 127.0.0.1:8000)",
            "🏠 2. Rede Wi-Fi de Casa (IP do outro aparelho)",
            "⚡ 3. Túnel Remoto Cloudflare ou VPS (HTTPS)",
            "📦 4. Painel dos Pais Offline"
        };

        builder.setItems(opcoes, (dialog, which) -> {
            if (which == 0) {
                prefs.edit().putString(KEY_APP_MODE, "kiosk").putBoolean(KEY_KIOSK_AUTOBOOT, true).apply();
                conectarServidorEmbutido(DEFAULT_LOCAL_URL);
            } else if (which == 1) {
                solicitarIpLocal();
            } else if (which == 2) {
                solicitarUrlNuvem();
            } else {
                conectar(FALLBACK_LOCAL_URL);
            }
        });
        builder.show();
    }

    private void exibirMenuModo() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        String modoAtual = isModoKiosk() ? "Modo Criança (Kiosk /)" : "Painel dos Pais (/pais)";
        String empresaAtual = isDeviceOwner() ? "Device Owner Ativo" : "Modo Padrão";
        builder.setTitle("⚙️ Gestão Parental (" + empresaAtual + ")");

        String[] opcoes = {
            "📱 Servidor Embutido (100% neste Celular)",
            "🏠 Conectar via Wi-Fi Local",
            "⚡ Conectar via HTTPS / Nuvem",
            "🔄 Alternar Tela (" + modoAtual + ")",
            "🛠️ Pausar Modo Empresarial (Voltar ao Android)",
            "🔒 Reativar Modo Empresarial",
            "🔓 Remover Modo Empresarial (Device Owner)",
            "📲 Abrir Painel Offline",
            "↻ Recarregar"
        };

        // Com a tela da criança, as opções 1 e 2 (endereço de outro aparelho) não aparecem: lá só abre o Painel
        final List<Integer> mostradas = new ArrayList<Integer>();
        for (int i = 0; i < opcoes.length; i++) {
            if (!isModoKiosk() || (i != 1 && i != 2)) mostradas.add(i);
        }
        String[] rotulos = new String[mostradas.size()];
        for (int i = 0; i < rotulos.length; i++) rotulos[i] = opcoes[mostradas.get(i)];

        builder.setItems(rotulos, (dialog, posicao) -> {
            int which = mostradas.get(posicao);
            String curUrl = prefs.getString(KEY_SERVER_URL, DEFAULT_LOCAL_URL);
            if (which == 0) {
                AppLockMonitorService.encerrarPausa();
                conectarServidorEmbutido(DEFAULT_LOCAL_URL);
            } else if (which == 1) {
                solicitarIpLocal();
            } else if (which == 2) {
                solicitarUrlNuvem();
            } else if (which == 3) {
                String novoModo = isModoKiosk() ? "pais" : "kiosk";
                prefs.edit().putString(KEY_APP_MODE, novoModo).apply();
                if (isModoKiosk() && !usaServidorDesteCelular(curUrl)) conectarServidorEmbutido(DEFAULT_LOCAL_URL);
                else conectar(curUrl);
            } else if (which == 4) {
                encerrarModoEmpresarialTemporariamente();
            } else if (which == 5) {
                AppLockMonitorService.encerrarPausa();
                ativarModoEmpresarialSeAutorizado();
                Toast.makeText(MainActivity.this, "🔒 Modo Empresarial reativado.", Toast.LENGTH_SHORT).show();
            } else if (which == 6) {
                confirmarRemocaoDeviceOwner();
            } else if (which == 7) {
                conectar(FALLBACK_LOCAL_URL);
            } else if (which == 8) {
                webView.reload();
            }
        });
        builder.setNegativeButton("Fechar", null);
        builder.show();
    }

    private void confirmarRemocaoDeviceOwner() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle("🔓 Remover Modo Empresarial");
        builder.setMessage("Deseja remover a trava Device Owner deste celular? Será possível desinstalar ou usar outros apps normalmente.");
        builder.setPositiveButton("Remover", (d, w) -> {
            try {
                encerrarModoEmpresarialTemporariamente();
                DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
                if (dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
                    dpm.clearDeviceOwnerApp(getPackageName());
                    Toast.makeText(MainActivity.this, "✅ Modo Empresarial (Device Owner) removido.", Toast.LENGTH_LONG).show();
                } else {
                    Toast.makeText(MainActivity.this, "App não está como Device Owner.", Toast.LENGTH_SHORT).show();
                }
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "Erro ao remover Device Owner: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        });
        builder.setNegativeButton("Cancelar", null);
        builder.show();
    }

    private void solicitarIpLocal() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle("🏠 Conexão Wi-Fi Local (Casa)");
        builder.setMessage("Digite o IP:Porta do servidor Nobi (ex: 192.168.1.105:8000):");

        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("192.168.1.105:8000");
        String saved = prefs.getString(KEY_SERVER_URL, "");
        if (saved != null && saved.contains("192.168.")) {
            input.setText(extrairBaseUrl(saved).replace("http://", ""));
        }
        builder.setView(input);

        builder.setPositiveButton("Conectar", (dialog, which) -> {
            String valor = input.getText().toString().trim();
            if (!valor.isEmpty()) {
                conectar(valor);
            }
        });
        builder.setNegativeButton("Cancelar", null);
        builder.show();
    }

    private void solicitarUrlNuvem() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        builder.setTitle("⚡ Conexão Remota Cloudflare / VPS");
        builder.setMessage("Cole o link HTTPS do túnel ou servidor (ex: https://xxx.trycloudflare.com):");

        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("https://seu-tunel.trycloudflare.com");
        String saved = prefs.getString(KEY_SERVER_URL, "");
        if (saved != null && (saved.contains("trycloudflare.com") || saved.startsWith("https://"))) {
            input.setText(extrairBaseUrl(saved));
        }
        builder.setView(input);

        builder.setPositiveButton("Conectar", (dialog, which) -> {
            String valor = input.getText().toString().trim();
            if (!valor.isEmpty()) {
                conectar(valor);
            }
        });
        builder.setNegativeButton("Cancelar", null);
        builder.show();
    }

    private void solicitarPermissoesNativas() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            List<String> reqs = new ArrayList<String>();
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                reqs.add(Manifest.permission.CAMERA);
            }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                reqs.add(Manifest.permission.RECORD_AUDIO);
            }
            if (!reqs.isEmpty()) {
                VoltaAoLumi.abriuDeProposito();
                requestPermissions(reqs.toArray(new String[0]), PERMISSION_REQUEST_CODE);
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_ESCOLHER_ARQUIVO) {
            AppLockMonitorService.travarAgora();
            if (callbackArquivo != null) {
                callbackArquivo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
                callbackArquivo = null;
            }
            return;
        }
        if (requestCode == REQUEST_SPEECH_ACTIVITY) {
            if (resultCode == RESULT_OK && data != null) {
                ArrayList<String> matches = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                String txt = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                if (!txt.isEmpty()) {
                    enviarEventoFalaWebView("if(window.__onAndroidSpeechResult)window.__onAndroidSpeechResult("
                            + JSONObject.quote(txt) + ",true);");
                    return;
                }
            }
            enviarEventoFalaWebView("if(window.__onAndroidSpeechError)window.__onAndroidSpeechError(7);");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == PERMISSION_REQUEST_CODE) {
            if (pendingPermissionRequest != null) {
                boolean anyGranted = false;
                for (int r : grantResults) {
                    if (r == PackageManager.PERMISSION_GRANTED) {
                        anyGranted = true;
                        break;
                    }
                }
                if (anyGranted) {
                    pendingPermissionRequest.grant(pendingPermissionRequest.getResources());
                } else {
                    pendingPermissionRequest.deny();
                }
                pendingPermissionRequest = null;
            }
        } else if (requestCode == PERMISSION_SPEECH_CODE) {
            boolean granted = grantResults != null && grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted && pendingNativeSpeechAfterPermission) {
                pendingNativeSpeechAfterPermission = false;
                iniciarEscutaNativaAndroid();
            } else {
                pendingNativeSpeechAfterPermission = false;
                enviarEventoFalaWebView("if(window.__onAndroidSpeechError)window.__onAndroidSpeechError(-3);");
            }
        }
    }

    private boolean isUrlSplash(String url) {
        if (url == null) return true;
        String u = url.trim().toLowerCase(Locale.ROOT);
        return u.isEmpty() || u.startsWith("about:") || u.startsWith("data:");
    }

    private String urlPrincipalAtual() {
        String cur = webView != null ? webView.getUrl() : "";
        String base = extrairBaseUrl(cur);
        if (!base.isEmpty()) return base + "/";
        String saved = extrairBaseUrl(prefs != null ? prefs.getString(KEY_SERVER_URL, "") : "");
        if (!saved.isEmpty()) return saved + "/";
        return DEFAULT_LOCAL_URL;
    }

    private void voltarComSegurancaNoWebView() {
        if (webView == null) return;
        String curUrl = webView.getUrl();
        if (isUrlSplash(curUrl)) {
            limparHistoricoAoCarregar = true;
            webView.loadUrl(urlPrincipalAtual());
            return;
        }

        WebBackForwardList hist = webView.copyBackForwardList();
        if (hist != null && hist.getCurrentIndex() > 0) {
            WebHistoryItem anterior = hist.getItemAtIndex(hist.getCurrentIndex() - 1);
            String prevUrl = anterior != null ? anterior.getUrl() : null;
            if (!isUrlSplash(prevUrl)) {
                webView.goBack();
                return;
            }
            webView.clearHistory();
        }

        String curLower = curUrl != null ? curUrl.toLowerCase(Locale.ROOT) : "";
        if (curLower.startsWith("file:")
                || curLower.contains("/pais")
                || curLower.contains("/admin")
                || curLower.contains("/engenharia")) {
            limparHistoricoAoCarregar = true;
            webView.loadUrl(urlPrincipalAtual());
        }
    }

    /**
     * Android 13+ (obrigatório no Android 16 com targetSdk 36): o botão voltar chega por este callback.
     * Sem ele, no Android 16 o voltar fecharia o Lumi em vez de voltar uma tela.
     */
    private void registrarVoltarAndroidNovo() {
        if (Build.VERSION.SDK_INT < 33) return;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                this::onBackPressed);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            webView.evaluateJavascript(
                "(function(){"
                + "var m=document.getElementById('activity-modal');"
                + "if(m&&m.classList.contains('open')&&typeof voltarTelaModal==='function'){voltarTelaModal();return 'HANDLED';}"
                + "var p=document.querySelector('.kid-page.open');"
                + "if(p){history.back();return 'HANDLED';}"
                + "return 'NONE';"
                + "})()",
                value -> {
                    if (value != null && value.contains("HANDLED")) {
                        return;
                    }
                    voltarComSegurancaNoWebView();
                }
            );
            return;
        }
        voltarComSegurancaNoWebView();
    }

    @Override
    protected void onDestroy() {
        if (atual == this) atual = null;
        try {
            if (nativeTts != null) {
                nativeTts.stop();
                nativeTts.shutdown();
                nativeTts = null;
            }
        } catch (Exception ignored) {
        }
        try {
            if (nativeSpeechRecognizer != null) {
                nativeSpeechRecognizer.destroy();
                nativeSpeechRecognizer = null;
            }
        } catch (Exception ignored) {
        }
        try {
            if (androidBridge != null) {
                androidBridge.destroy();
                androidBridge = null;
            }
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }
}

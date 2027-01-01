package br.com.jarviskids.os;

import android.Manifest;
import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Ponte nativa entre o WebView e os recursos de hardware/SO do Android (window.AndroidOS).
 */
public class AndroidBridge implements SensorEventListener {

    private final Activity activity;
    private final WebView webView;
    private TextToSpeech tts;
    private volatile boolean ttsPronto = false;
    private SpeechRecognizer speechRecognizer;
    private SensorManager sensorManager;
    private Sensor accelerometer;
    private long ultimoShakeMs = 0L;
    private volatile String ultimoPacoteExterno = "";
    private volatile long ultimaSincronizacaoCatalogoMs = 0L;

    public AndroidBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        inicializarTts();
        inicializarAcelerometro();
    }

    private void inicializarTts() {
        try {
            tts = new TextToSpeech(activity.getApplicationContext(), status -> {
                if (status == TextToSpeech.SUCCESS && tts != null) {
                    int res = tts.setLanguage(Idioma.locale(activity));
                    if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                        tts.setSpeechRate(0.92f);
                        tts.setPitch(1.06f);
                        ttsPronto = true;
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void inicializarAcelerometro() {
        try {
            sensorManager = (SensorManager) activity.getSystemService(Context.SENSOR_SERVICE);
            if (sensorManager != null) {
                accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            }
        } catch (Exception ignored) {
        }
    }

    public void onResume() {
        try {
            if (sensorManager != null && accelerometer != null) {
                // SENSOR_DELAY_NORMAL (~5 Hz) economiza muita bateria mantendo detecção de chacoalhar
                sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_NORMAL);
            }
        } catch (Exception ignored) {
        }
    }

    public String consumirUltimoPacoteExterno() {
        String p = ultimoPacoteExterno;
        ultimoPacoteExterno = "";
        return p;
    }

    public void notificarLlamaEdge(final String servidorBase, final boolean pausar) {
        new Thread(() -> {
            HttpURLConnection con = null;
            try {
                String base = (servidorBase != null && servidorBase.startsWith("http"))
                        ? (servidorBase.endsWith("/") ? servidorBase.substring(0, servidorBase.length() - 1) : servidorBase)
                        : "http://127.0.0.1:8000";
                String ep = pausar ? "/api/edge/pausar_llama" : "/api/edge/retomar_llama";
                con = (HttpURLConnection) new URL(base + ep).openConnection();
                LumiSegredoLocal.aplicar(con, activity);
                con.setRequestMethod("POST");
                con.setConnectTimeout(1500);
                con.setReadTimeout(1500);
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                try (OutputStream os = con.getOutputStream()) {
                    os.write("{}".getBytes(StandardCharsets.UTF_8));
                }
                con.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (con != null) con.disconnect();
            }
        }, "JarvisLlamaEdgeSync").start();
    }

    public void sincronizarCatalogoAppsComServidor(final boolean forcar) {
        long agora = System.currentTimeMillis();
        if (!forcar && (agora - ultimaSincronizacaoCatalogoMs) < 300000L) {
            return;
        }
        ultimaSincronizacaoCatalogoMs = agora;
        new Thread(() -> {
            HttpURLConnection con = null;
            try {
                String appsJson = listarAppsInstalados();
                JSONObject payload = new JSONObject();
                payload.put("apps", new JSONArray(appsJson));
                con = (HttpURLConnection) new URL("http://127.0.0.1:8000/api/admin/apps/catalogo_local").openConnection();
                LumiSegredoLocal.aplicar(con, activity);
                con.setRequestMethod("POST");
                con.setConnectTimeout(4000);
                con.setReadTimeout(6000);
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                try (OutputStream os = con.getOutputStream()) {
                    os.write(payload.toString().getBytes(StandardCharsets.UTF_8));
                }
                con.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (con != null) con.disconnect();
            }
        }, "JarvisSyncCatalogoApps").start();
    }

    @JavascriptInterface
    public void sincronizarCatalogoAppsAgora() {
        sincronizarCatalogoAppsComServidor(true);
    }

    /** A tela da chamada da família abriu (atendeu) ou a chamada acabou: o toque da notificação para. */
    @JavascriptInterface
    public void chamadaDaFamiliaAtendidaOuAcabou() {
        LumiServidorService.chamadaAtendidaOuAcabou(activity.getApplicationContext());
    }

    /**
     * O que os pais já liberaram para as chamadas da família, SEM abrir pergunta nenhuma.
     * A tela da criança usa isto para nunca pedir câmera ou microfone (quem libera é o Painel dos Pais).
     */
    @JavascriptInterface
    public String permissoesDaChamada() {
        boolean camera = true;
        boolean microfone = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            camera = activity.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
            microfone = activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        }
        return "{\"camera\":" + camera + ",\"microfone\":" + microfone + "}";
    }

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
                android.net.Uri uri = activity.getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return "erro: não foi possível criar o arquivo";
                try (java.io.OutputStream os = activity.getContentResolver().openOutputStream(uri)) {
                    if (os == null) return "erro: não foi possível gravar";
                    os.write(bytes);
                }
                return "Downloads/" + seguro;
            }
            java.io.File dir = activity.getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) return "erro: armazenamento indisponível";
            if (!dir.exists()) dir.mkdirs();
            java.io.File f = new java.io.File(dir, seguro);
            try (java.io.FileOutputStream os = new java.io.FileOutputStream(f)) {
                os.write(bytes);
            }
            return f.getAbsolutePath();
        } catch (Exception e) {
            return "erro: " + e.getMessage();
        }
    }

    @JavascriptInterface
    public void mostrarAlertaGlobal(String titulo, String mensagem, String corHex) {
        // Lumi aberto na tela: o aviso de dentro do app já aparece. Mostrar o nativo também
        // deixava o aviso DUPLICADO (ex.: "Missão Confirmada" duas vezes).
        if (MainActivity.isEmPrimeiroPlano()) return;
        OverlayAlertaHelper.mostrar(activity, titulo, mensagem, corHex);
    }

    /** Fecha o aviso por cima dos apps e o aviso da barra de notificações (a criança tocou em OK/Assistir). */
    @JavascriptInterface
    public void fecharAlertaGlobal() {
        OverlayAlertaHelper.fecharAtual();
    }

    public void onPause() {
        try {
            if (sensorManager != null) {
                sensorManager.unregisterListener(this);
            }
        } catch (Exception ignored) {
        }
    }

    public void destroy() {
        onPause();
        try {
            if (tts != null) {
                tts.stop();
                tts.shutdown();
                tts = null;
            }
        } catch (Exception ignored) {
        }
        try {
            if (speechRecognizer != null) {
                speechRecognizer.destroy();
                speechRecognizer = null;
            }
        } catch (Exception ignored) {
        }
    }

    private void dispatchJs(final String script) {
        if (activity == null || webView == null) return;
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    @JavascriptInterface
    public boolean falar(String texto) {
        if (!ttsPronto || tts == null || texto == null || texto.trim().isEmpty()) {
            return false;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                tts.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "androidos_" + System.currentTimeMillis());
            } else {
                tts.speak(texto, TextToSpeech.QUEUE_FLUSH, null);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void pararFala() {
        try {
            if (tts != null) {
                tts.stop();
            }
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public void ouvir() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                pedir(new String[]{Manifest.permission.RECORD_AUDIO}, 2001);
                return;
            }
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
                    dispatchJs("if(window.onAndroidVoiceResult)window.onAndroidVoiceResult('');");
                    return;
                }
                if (speechRecognizer != null) {
                    try { speechRecognizer.destroy(); } catch (Exception ignored) {}
                    speechRecognizer = null;
                }
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(activity);
                speechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {}
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {}
                    @Override
                    public void onError(int error) {
                        dispatchJs("if(window.onAndroidVoiceResult)window.onAndroidVoiceResult('');");
                    }
                    @Override
                    public void onResults(Bundle results) {
                        ArrayList<String> matches = results != null
                                ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                        String texto = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                        dispatchJs("if(window.onAndroidVoiceResult)window.onAndroidVoiceResult("
                                + JSONObject.quote(texto) + ");");
                    }
                    @Override public void onPartialResults(Bundle partialResults) {}
                    @Override public void onEvent(int eventType, Bundle params) {}
                });
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Idioma.tag(activity));
                speechRecognizer.startListening(intent);
            } catch (Exception e) {
                dispatchJs("if(window.onAndroidVoiceResult)window.onAndroidVoiceResult('');");
            }
        });
    }

    @JavascriptInterface
    public void pararOuvir() {
        activity.runOnUiThread(() -> {
            try {
                if (speechRecognizer != null) {
                    speechRecognizer.stopListening();
                }
            } catch (Exception ignored) {
            }
        });
    }

    @JavascriptInterface
    public void vibrar(int ms) {
        try {
            int duracao = Math.max(10, Math.min(500, ms));
            Vibrator vibrator = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(duracao, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(duracao);
                }
            }
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public String getNivelBateria() {
        int nivel = 100;
        boolean carregando = false;
        try {
            IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = activity.registerReceiver(null, ifilter);
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (level >= 0 && scale > 0) {
                    nivel = (int) Math.round((level * 100.0) / scale);
                }
                int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                carregando = (status == BatteryManager.BATTERY_STATUS_CHARGING
                        || status == BatteryManager.BATTERY_STATUS_FULL);
            }
        } catch (Exception ignored) {
        }
        return "{\"nivel\":" + nivel + ",\"carregando\":" + carregando + "}";
    }

    @JavascriptInterface
    public void limitarVolumeSeguro(int maxPercent) {
        try {
            int pct = Math.max(10, Math.min(100, maxPercent));
            AudioManager am = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                int maxIdx = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                int safeLimit = Math.max(1, Math.round((maxIdx * pct) / 100.0f));
                int current = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                if (current > safeLimit) {
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, safeLimit, 0);
                }
            }
        } catch (Exception ignored) {
        }
    }

    /** Idioma escolhido no Painel / boas-vindas: voz e textos nativos passam a usar este idioma. */
    @JavascriptInterface
    public void definirIdioma(final String idioma) {
        Idioma.definir(activity, idioma);
        try {
            if (tts != null) tts.setLanguage(Idioma.locale(activity));
        } catch (Exception ignored) {
        }
        try {
            if (activity instanceof MainActivity) ((MainActivity) activity).aplicarIdiomaVozNativa();
        } catch (Exception ignored) {
        }
    }

    /** Cor escolhida no Painel (cor_do_sistema.js): abertura, PIN, permissões e avisos do Android usam a mesma. */
    @JavascriptInterface
    public void definirCorDoSistema(final String cor) {
        if (CorDoSistema.definir(activity, cor)) CorDoSistema.pintarProximaAbertura(activity);
    }

    /** A última cor escolhida, para a página já nascer nela. */
    @JavascriptInterface
    public String corDoSistema() {
        return CorDoSistema.atual(activity);
    }

    /** Brilho pedido pela voz (0.05 a 1.0). Vale no celular inteiro quando os pais liberaram (ver BrilhoTela). */
    @JavascriptInterface
    public void ajustarBrilho(final float nivel) {
        BrilhoTela.definir(Math.round(nivel * 100f));
    }

    /** Nível do brilho e o que falta liberar (JSON), para o Painel dos Pais aberto neste celular. */
    @JavascriptInterface
    public String getBrilhoDoCelular() {
        return BrilhoTela.estado();
    }

    /** Abre a tela do Android onde os pais deixam o Lumi mudar o brilho do celular inteiro. */
    @JavascriptInterface
    public void pedirPermissaoBrilho() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS,
                        Uri.parse("package:" + activity.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                abrirTelaConfig(Settings.ACTION_SETTINGS);
            }
        });
    }

    @JavascriptInterface
    public boolean solicitarPermissaoAudio() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> pedir(new String[]{Manifest.permission.RECORD_AUDIO}, 2001));
            return false;
        }
        return true;
    }

    @JavascriptInterface
    public boolean solicitarPermissaoCamera() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && activity.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> pedir(new String[]{Manifest.permission.CAMERA}, 2002));
            return false;
        }
        return true;
    }

    /**
     * Abre um app que os pais marcaram como "sempre liberado" (sem cronômetro).
     * No modo quiosque ele fica permitido até a criança voltar para Lumi;
     * sem isso o bloqueio de apps fechava o app logo depois de abrir.
     */
    @JavascriptInterface
    public boolean abrirAppSempreLiberado(final String pacote) {
        if (pacote == null || pacote.trim().isEmpty()) return false;
        final String pkg = pacote.trim();
        if (pkg.equals(activity.getPackageName())) return false;
        AppLockMonitorService.liberarSessaoApp(pkg);
        boolean ok = abrirApp(pkg);
        if (ok) BrilhoTela.seguirNoApp(activity);
        if (!ok) AppLockMonitorService.liberarSessaoApp("");
        return ok;
    }

    /** Painel dos Pais: abre um link de fora (WhatsApp, chave da IA, loja) no app certo do celular. */
    @JavascriptInterface
    public void abrirForaDoLumi(final String url) {
        if (!(activity instanceof MainActivity)) return;
        activity.runOnUiThread(() -> ((MainActivity) activity).abrirForaDoLumi(url));
    }

    @JavascriptInterface
    public boolean abrirApp(final String appOuPacote) {
        if (appOuPacote == null || appOuPacote.trim().isEmpty()) {
            return false;
        }
        final String key = appOuPacote.trim().toLowerCase(Locale.ROOT);
        final String[] candidatos;
        final String fallbackUrl;
        if (key.contains("youtube")) {
            candidatos = new String[]{"com.google.android.apps.youtube.kids", "com.google.android.youtube"};
            fallbackUrl = "https://www.youtubekids.com";
        } else if (key.contains("netflix")) {
            candidatos = new String[]{"com.netflix.mediaclient"};
            fallbackUrl = "https://www.netflix.com/Kids";
        } else {
            candidatos = new String[]{appOuPacote.trim()};
            fallbackUrl = "";
        }

        try {
            PackageManager pm = activity.getPackageManager();
            for (String pkg : candidatos) {
                Intent launch = pm.getLaunchIntentForPackage(pkg);
                if (launch != null) {
                    if (activity instanceof MainActivity && !pkg.equals(activity.getPackageName())) {
                        ((MainActivity) activity).garantirPacoteNoKiosk(pkg);
                    }
                    notificarLlamaEdge("http://127.0.0.1:8000", true);
                    ultimoPacoteExterno = pkg;
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(launch);
                    return true;
                }
            }
            if (!fallbackUrl.isEmpty()) {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(webIntent);
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    // ------------------------------------------------------------------
    // HORA DO DESENHO: YouTube Kids e Netflix pelos apps de verdade
    // ------------------------------------------------------------------
    static final String PKG_YOUTUBE_KIDS = "com.google.android.apps.youtube.kids";
    static final String PKG_NETFLIX = "com.netflix.mediaclient";

    private boolean appInstalado(String pacote) {
        try {
            return activity.getPackageManager().getLaunchIntentForPackage(pacote) != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** Quais apps de vídeo existem no celular e se o Jarvis consegue voltar sozinho no fim do tempo. */
    @JavascriptInterface
    public String appsDeVideo() {
        return "{\"youtube_kids\":" + appInstalado(PKG_YOUTUBE_KIDS)
                + ",\"netflix\":" + appInstalado(PKG_NETFLIX)
                + ",\"pode_fechar\":" + podeFecharVideo() + "}";
    }

    /**
     * Abre o YouTube Kids ou a Netflix e liga o cronômetro nativo (CinemaService).
     * Nunca cai no YouTube comum: sem o app do YouTube Kids, abre o site youtubekids.com.
     */
    @JavascriptInterface
    public boolean iniciarCinema(String servico, int segundos, String servidor) {
        if (segundos <= 0) return false;
        final boolean netflix = servico != null && servico.toLowerCase(Locale.ROOT).contains("netflix");
        final String pacote = netflix ? PKG_NETFLIX : PKG_YOUTUBE_KIDS;
        if (!AppLockMonitorService.servicoCinemaLiberado(pacote)) return false; // os pais não liberaram este
        final String nome = netflix ? "Netflix" : "YouTube Kids";
        Intent abrir = null;
        try {
            abrir = activity.getPackageManager().getLaunchIntentForPackage(pacote);
        } catch (Exception ignored) {
        }
        if (abrir == null) {
            abrir = new Intent(Intent.ACTION_VIEW,
                    Uri.parse(netflix ? "https://www.netflix.com/Kids" : "https://www.youtubekids.com"));
        }
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        final Intent intentFinal = abrir;
        notificarLlamaEdge(servidor, true);
        ultimoPacoteExterno = pacote;
        try {
            CinemaService.iniciar(activity, pacote, nome, segundos, servidor);
        } catch (Exception e) {
            return false;
        }
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(intentFinal);
            } catch (Exception e) {
                CinemaService.parar(activity);
                dispatchJs("if(window.onCinemaVoltou)window.onCinemaVoltou('erro');");
                return;
            }
            // Se depois de 4 s o Jarvis ainda está em foco, o app não abriu
            // (ex.: Modo Empresarial bloqueou): para de contar o tempo.
            webView.postDelayed(() -> {
                if (activity.hasWindowFocus() && CinemaService.isContando()) {
                    CinemaService.parar(activity);
                    dispatchJs("if(window.onCinemaVoltou)window.onCinemaVoltou('erro');");
                }
            }, 4000L);
        });
        return true;
    }

    /** Painel dos Pais > Desenhos: quais apps de vídeo a criança pode usar na hora do desenho. */
    @JavascriptInterface
    public void definirServicosCinema(boolean youtube, boolean netflix) {
        AppLockMonitorService.definirServicosCinema(youtube, netflix);
    }

    /** Painel > Cinema "Dividir" ou "Alternar": na sessão só vale o app escolhido. */
    @JavascriptInterface
    public void definirDivisaoCinema(boolean soAppDaSessao) {
        AppLockMonitorService.definirSoAppDaSessaoCinema(soAppDaSessao);
    }

    /**
     * Abre a configuração da Netflix no Android, onde os pais desligam o "Picture-in-picture"
     * (o mini reprodutor que continua tocando por cima de tudo).
     */
    @JavascriptInterface
    public boolean abrirConfigMiniPlayerNetflix() {
        final String[] acoes = {"android.settings.PICTURE_IN_PICTURE_SETTINGS", Settings.ACTION_APPLICATION_DETAILS_SETTINGS};
        for (String acao : acoes) {
            try {
                Intent i = new Intent(acao);
                if (Settings.ACTION_APPLICATION_DETAILS_SETTINGS.equals(acao)) {
                    i.setData(Uri.parse("package:" + PKG_NETFLIX));
                }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (i.resolveActivity(activity.getPackageManager()) == null) continue;
                activity.startActivity(i);
                return true;
            } catch (Exception ignored) {
            }
        }
        return false;
    }

    @JavascriptInterface
    public boolean cinemaContando() {
        return CinemaService.isContando();
    }

    @JavascriptInterface
    public void pararCinema() {
        CinemaService.parar(activity);
    }

    // ------------------------------------------------------------------
    // APPS INSTALADOS NO CELULAR COM TEMPORIZADOR (WHITELIST DOS PAIS)
    // ------------------------------------------------------------------
    private String drawableParaDataUrl(Drawable drawable) {
        if (drawable == null) return "";
        Bitmap bmp = null;
        try {
            final int size = 36;
            bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            drawable.setBounds(0, 0, size, size);
            drawable.draw(canvas);
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.PNG, 90, baos);
            byte[] bytes = baos.toByteArray();
            if (bytes.length > 90000) return "";
            return "data:image/png;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP);
        } catch (Exception ignored) {
            return "";
        } finally {
            if (bmp != null && !bmp.isRecycled()) {
                bmp.recycle();
            }
        }
    }

    // Pacotes essenciais do Android e do JARVIS (nunca podem ser ocultados/desativados pelo painel)
    private static final Set<String> PACOTES_PROTEGIDOS = new HashSet<String>(Arrays.asList(
            "com.google.android.webview",
            "com.google.android.googlequicksearchbox",
            "com.google.android.tts",
            "com.google.android.gms",
            "com.google.android.gsf",
            "com.android.settings",
            "com.android.systemui",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.miui.packageinstaller",
            "com.miui.global.packageinstaller",
            "com.samsung.android.packageinstaller",
            "com.google.android.permissioncontroller",
            "com.android.permissioncontroller",
            "com.google.android.inputmethod.latin",
            "com.android.phone",
            "com.android.providers.telephony"
    ));

    private boolean isPacoteProtegido(String pacote) {
        if (pacote == null || pacote.trim().isEmpty()) return true;
        String pkg = pacote.trim();
        if (pkg.equals(activity.getPackageName()) || PACOTES_PROTEGIDOS.contains(pkg)) {
            return true;
        }
        // Protege dinamicamente o provedor real do WebView neste aparelho (ex.: Chrome em alguns Androids)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                PackageInfo wv = WebView.getCurrentWebViewPackage();
                if (wv != null && pkg.equals(wv.packageName)) {
                    return true;
                }
            } catch (Exception ignored) {
            }
        }
        return false;
    }

    /** Lista todos os apps com ícone no launcher instalados neste aparelho Android (Android 7–15). */
    @JavascriptInterface
    public String listarAppsInstalados() {
        JSONArray arr = new JSONArray();
        try {
            PackageManager pm = activity.getPackageManager();
            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> lista = pm.queryIntentActivities(mainIntent, 0);
            if (lista == null) lista = new ArrayList<ResolveInfo>();

            String meuPacote = activity.getPackageName();
            Set<String> vistos = new HashSet<String>();
            List<ResolveInfo> unicos = new ArrayList<ResolveInfo>();
            for (ResolveInfo ri : lista) {
                if (ri == null || ri.activityInfo == null) continue;
                String pkg = ri.activityInfo.packageName;
                if (pkg == null || pkg.isEmpty() || pkg.equals(meuPacote) || vistos.contains(pkg)) {
                    continue;
                }
                vistos.add(pkg);
                unicos.add(ri);
            }

            Collections.sort(unicos, (a, b) -> {
                String na = String.valueOf(a.loadLabel(pm));
                String nb = String.valueOf(b.loadLabel(pm));
                return na.compareToIgnoreCase(nb);
            });

            for (ResolveInfo ri : unicos) {
                try {
                    String pkg = ri.activityInfo.packageName;
                    CharSequence lbl = ri.loadLabel(pm);
                    String nome = (lbl != null && lbl.length() > 0) ? lbl.toString().trim() : pkg;
                    String icone = drawableParaDataUrl(ri.loadIcon(pm));
                    boolean isSistema = ri.activityInfo.applicationInfo != null
                            && (ri.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                    JSONObject obj = new JSONObject();
                    obj.put("pacote", pkg);
                    obj.put("nome", nome);
                    obj.put("icone", icone);
                    obj.put("sistema", isSistema);
                    obj.put("protegido", isPacoteProtegido(pkg));
                    obj.put("oculto", false);
                    arr.put(obj);
                } catch (Exception ignored) {
                }
            }

            // Inclui apps ocultados pelo próprio JARVIS (Modo Empresarial) para os pais poderem reativar
            if (podeOcultarApps() && activity instanceof MainActivity) {
                DevicePolicyManager dpm = (DevicePolicyManager) activity.getSystemService(Context.DEVICE_POLICY_SERVICE);
                ComponentName admin = JarvisDeviceAdminReceiver.getComponentName(activity);
                List<String> ocultos = ((MainActivity) activity).obterAppsOcultos();
                for (String pkg : ocultos) {
                    if (pkg == null || pkg.isEmpty() || vistos.contains(pkg)) continue;
                    try {
                        boolean aindaOculto = dpm != null
                                && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP
                                && dpm.isApplicationHidden(admin, pkg);
                        if (!aindaOculto) {
                            ((MainActivity) activity).registrarAppOculto(pkg, false);
                            continue;
                        }
                        String nome = pkg;
                        String icone = "";
                        boolean isSistema = true;
                        try {
                            ApplicationInfo ai = pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES);
                            CharSequence lbl = pm.getApplicationLabel(ai);
                            if (lbl != null && lbl.length() > 0) nome = lbl.toString().trim();
                            icone = drawableParaDataUrl(pm.getApplicationIcon(ai));
                            isSistema = (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                        } catch (Exception ignored) {
                        }
                        JSONObject obj = new JSONObject();
                        obj.put("pacote", pkg);
                        obj.put("nome", nome);
                        obj.put("icone", icone);
                        obj.put("sistema", isSistema);
                        obj.put("protegido", false);
                        obj.put("oculto", true);
                        arr.put(obj);
                    } catch (Exception ignored) {
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return arr.toString();
    }

    /** Indica se o JARVIS pode ocultar/reativar apps diretamente (requer Modo Empresarial / Device Owner). */
    @JavascriptInterface
    public boolean podeOcultarApps() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) activity.getSystemService(Context.DEVICE_POLICY_SERVICE);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP
                    && dpm != null
                    && dpm.isDeviceOwnerApp(activity.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    /** Oculta ou reativa um app no aparelho (Modo Empresarial), bloqueando sempre pacotes essenciais. */
    @JavascriptInterface
    public String alterarAppOculto(String pacote, boolean ocultar) {
        JSONObject resp = new JSONObject();
        try {
            if (pacote == null || pacote.trim().isEmpty()) {
                resp.put("ok", false);
                resp.put("erro", "Pacote inválido.");
                return resp.toString();
            }
            String pkg = pacote.trim();
            if (ocultar && isPacoteProtegido(pkg)) {
                resp.put("ok", false);
                resp.put("erro", "Este app é essencial para o Nobi/Android (WebView, voz ou sistema) e não pode ser ocultado.");
                return resp.toString();
            }
            if (!podeOcultarApps()) {
                resp.put("ok", false);
                resp.put("precisa_device_owner", true);
                resp.put("erro", "Ative o Modo Empresarial ou use o botão Desativar no Android.");
                return resp.toString();
            }
            DevicePolicyManager dpm = (DevicePolicyManager) activity.getSystemService(Context.DEVICE_POLICY_SERVICE);
            ComponentName admin = JarvisDeviceAdminReceiver.getComponentName(activity);
            boolean feito = dpm.setApplicationHidden(admin, pkg, ocultar);
            if (feito && activity instanceof MainActivity) {
                ((MainActivity) activity).registrarAppOculto(pkg, ocultar);
            }
            resp.put("ok", feito);
            resp.put("oculto", ocultar);
            if (!feito) {
                resp.put("erro", "O Android não permitiu alterar o estado deste aplicativo.");
            }
        } catch (Exception e) {
            try {
                resp.put("ok", false);
                resp.put("erro", "Erro ao alterar app: " + e.getMessage());
            } catch (Exception ignored) {
            }
        }
        return resp.toString();
    }

    /** Abre a tela nativa de Informações do App no Android para desativar/reativar manualmente (universal). */
    @JavascriptInterface
    public boolean abrirConfigAppAndroid(String pacote) {
        if (pacote == null || pacote.trim().isEmpty()) return false;
        final String pkg = pacote.trim();
        if (isPacoteProtegido(pkg)) return false;
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + pkg));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception ignored) {
            }
        });
        return true;
    }

    // ------------------------------------------------------------------
    // BLOQUEADOR DE ANÚNCIOS (WEBVIEW EMBUTIDO + DNS PRIVADO DO SISTEMA)
    // ------------------------------------------------------------------

    @JavascriptInterface
    public String getStatusBloqueadorAnuncios() {
        JSONObject obj = new JSONObject();
        try {
            String dnsModo = "";
            String dnsHost = "";
            try {
                String m = Settings.Global.getString(activity.getContentResolver(), "private_dns_mode");
                String h = Settings.Global.getString(activity.getContentResolver(), "private_dns_specifier");
                if (m != null) dnsModo = m.trim();
                if (h != null) dnsHost = h.trim();
            } catch (Exception ignored) {
            }
            boolean dnsAtivo = "hostname".equalsIgnoreCase(dnsModo) && !dnsHost.isEmpty();
            obj.put("webview_ativo", AdBlockEngine.isEnabled(activity));
            obj.put("bloqueados", AdBlockEngine.getBlockedCount(activity));
            obj.put("dns_modo", dnsModo);
            obj.put("dns_host", dnsHost);
            obj.put("dns_ativo", dnsAtivo);
            obj.put("pode_forcar_dns", podeOcultarApps() && Build.VERSION.SDK_INT >= 29);
            obj.put("suporta_dns_privado", Build.VERSION.SDK_INT >= 28);
            obj.put("host_familia", AdBlockEngine.FAMILY_DNS_HOST);
            obj.put("host_padrao", AdBlockEngine.STANDARD_DNS_HOST);
        } catch (Exception ignored) {
        }
        return obj.toString();
    }

    @JavascriptInterface
    public boolean definirBloqueadorWebView(boolean ativo) {
        AdBlockEngine.setEnabled(activity, ativo);
        return AdBlockEngine.isEnabled(activity);
    }

    /**
     * Ativa AdGuard Family DNS / AdGuard DNS no aparelho:
     * - No Modo Empresarial (Android 10+): aplica direto via DevicePolicyManager.
     * - Em qualquer outro Android: copia o host para a área de transferência e abre a tela de DNS/Rede.
     */
    @JavascriptInterface
    public String aplicarDnsBloqueador(String host) {
        JSONObject resp = new JSONObject();
        try {
            String h = host != null ? host.trim().toLowerCase(Locale.ROOT) : "";
            if (!AdBlockEngine.isSupportedDnsHost(h)) {
                resp.put("ok", false);
                resp.put("erro", "Host DNS não suportado.");
                return resp.toString();
            }

            if (podeOcultarApps() && Build.VERSION.SDK_INT >= 29) {
                DevicePolicyManager dpm = (DevicePolicyManager) activity.getSystemService(Context.DEVICE_POLICY_SERVICE);
                ComponentName admin = JarvisDeviceAdminReceiver.getComponentName(activity);
                if (dpm != null) {
                    int ret = h.isEmpty()
                            ? dpm.setGlobalPrivateDnsModeOpportunistic(admin)
                            : dpm.setGlobalPrivateDnsModeSpecifiedHost(admin, h);
                    if (ret == DevicePolicyManager.PRIVATE_DNS_SET_NO_ERROR) {
                        AdBlockEngine.setSavedDnsHost(activity, h);
                        resp.put("ok", true);
                        resp.put("aplicado_direto", true);
                        resp.put("host", h);
                        return resp.toString();
                    }
                }
            }

            // Universal em qualquer Android 9–15: copia o endereço e abre as Configurações de Rede / DNS
            final String copiarHost = h.isEmpty() ? AdBlockEngine.FAMILY_DNS_HOST : h;
            activity.runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("AdGuard DNS", copiarHost));
                    }
                } catch (Exception ignored) {
                }
                try {
                    Intent i = new Intent(Settings.ACTION_WIRELESS_SETTINGS);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(i);
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        activity.startActivity(fallback);
                    } catch (Exception ignored) {
                    }
                }
            });

            resp.put("ok", true);
            resp.put("aplicado_direto", false);
            resp.put("copiado", true);
            resp.put("host", copiarHost);
        } catch (Exception e) {
            try {
                resp.put("ok", false);
                resp.put("erro", "Erro ao configurar DNS: " + e.getMessage());
            } catch (Exception ignored) {
            }
        }
        return resp.toString();
    }

    // ------------------------------------------------------------------
    // TRAVA COM SENHA (PIN) NAS CONFIGURAÇÕES, APKPURE E INSTALADOR
    // ------------------------------------------------------------------

    @JavascriptInterface
    public String getStatusTravaConfig() {
        return statusDaTrava(activity);
    }

    /** O mesmo estado para o Painel aberto de longe: o servidor, que roda dentro do app, pergunta aqui. */
    public static String statusTravaParaOPainel() {
        Context ctx = LumiServidorService.contexto();
        return ctx == null ? "{}" : statusDaTrava(ctx);
    }

    /** Liga ou desliga a trava a pedido do Painel aberto de longe e devolve como ficou. Ligar sobe o vigia de novo. */
    public static String definirTravaPeloPainel(boolean ativo) {
        Context ctx = LumiServidorService.contexto();
        if (ctx == null) return "{}";
        AppLockMonitorService.setAtivo(ctx, ativo);
        return statusDaTrava(ctx);
    }

    private static String statusDaTrava(Context ctx) {
        JSONObject obj = new JSONObject();
        try {
            boolean ativa = AppLockMonitorService.isAtivo(ctx);
            int manutSeg = AppLockMonitorService.tempoRestanteLiberacaoSeg();
            obj.put("ativo", ativa);
            obj.put("ativa", ativa);
            obj.put("rodando", AppLockMonitorService.isRodando());
            obj.put("permissao_uso", AppLockMonitorService.temPermissaoUso(ctx));
            obj.put("permissao_sobrepor", AppLockMonitorService.temPermissaoSobrepor(ctx));
            obj.put("trava_recentes", LumiKioskAccessibilityService.isHabilitado(ctx));
            obj.put("trava_recentes_conectada", LumiKioskAccessibilityService.isConectado());
            obj.put("protege", AppLockMonitorService.protegeDeVerdade(ctx));
            obj.put("sdk", android.os.Build.VERSION.SDK_INT);
            obj.put("marca", android.os.Build.MANUFACTURER);
            obj.put("tela_inicial", VoltaAoLumi.lumiEhTelaInicial(ctx));
            Boolean popup = miuiAbreEmSegundoPlano(ctx);
            obj.put("popup_fundo", popup == null ? JSONObject.NULL : popup);
            obj.put("manutencao_seg", manutSeg);
            obj.put("manutencao_restante_seg", manutSeg);
        } catch (Exception ignored) {
        }
        return obj.toString();
    }

    /** Celulares Xiaomi/Redmi/POCO têm uma permissão própria para abrir telas em segundo plano. */
    private static Boolean miuiAbreEmSegundoPlano(Context ctx) {
        try {
            Object ops = ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (ops == null) return null;
            java.lang.reflect.Method m = ops.getClass().getMethod("checkOpNoThrow", int.class, int.class, String.class);
            Object r = m.invoke(ops, 10021, android.os.Process.myUid(), ctx.getPackageName());
            return r instanceof Integer && (Integer) r == android.app.AppOpsManager.MODE_ALLOWED;
        } catch (Exception semEssaPermissao) {
            return null; // não é MIUI (ou o Android não deixa conferir)
        }
    }

    /** Abre onde se escolhe qual app é a tela inicial do celular. */
    @JavascriptInterface
    public void pedirTelaInicial() {
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(new Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception e) {
                abrirTelaConfig(Build.VERSION.SDK_INT >= 24 ? Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS : Settings.ACTION_SETTINGS);
            }
        });
    }

    /** MIUI: a tela "Outras permissões" do Lumi, onde fica "Abrir janelas pop-up em segundo plano". */
    @JavascriptInterface
    public void pedirPermissaoPopupFundo() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent("miui.intent.action.APP_PERM_EDITOR");
                i.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity");
                i.putExtra("extra_pkgname", activity.getPackageName());
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:" + activity.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }
        });
    }

    @JavascriptInterface
    public boolean definirTravaConfig(boolean ativo) {
        AppLockMonitorService.setAtivo(activity, ativo);
        return AppLockMonitorService.isAtivo(activity);
    }

    /** Chamado pelo servidor Python quando os pais pausam ou despausam a tela remotamente. */
    public static void aplicarPausaTelaRemota(boolean pausar, String msg) {
        Context ctx = LumiServidorService.contexto();
        if (ctx == null) return;
        if (pausar) {
            if (!MainActivity.isEmPrimeiroPlano()) {
                OverlayAlertaHelper.mostrarPausaTelaAcimaDeTudo(ctx, msg);
            }
            VoltaAoLumi.garantir(ctx);
        } else {
            OverlayAlertaHelper.fecharPausaTela();
        }
    }

    /** Chamado pelo servidor Python na hora em que os pais emitem uma missão, para aparecer acima de qualquer app. */
    public static void exibirTarefaImediata(String id, String titulo, String desc, boolean travaTela) {
        Context ctx = LumiServidorService.contexto();
        if (ctx == null) return;
        String chave = (id != null ? id : "") + ":" + (travaTela ? "1" : "0");
        String tit = (titulo != null && !titulo.trim().isEmpty()) ? titulo.trim() : "Tarefa dos Pais";
        String msg = (desc != null && !desc.trim().isEmpty())
                ? desc.trim()
                : (travaTela ? "Conclua esta tarefa e peça para papai ou mamãe liberar!" : "Você tem uma tarefa esperando no Nobi!");
        // Com o Nobi na frente a própria tela mostra a missão (em tela cheia quando trava): sem aviso por cima
        if (MainActivity.isEmPrimeiroPlano()) OverlayAlertaHelper.fecharTarefaPersistente();
        else OverlayAlertaHelper.mostrarTarefaPersistente(ctx, chave, tit, msg, travaTela);
    }

    /** As boas-vindas salvaram o perfil: abre as proteções (uma por tela) antes dos códigos QR dos pais. */
    @JavascriptInterface
    public void primeiroUsoConcluido() {
        activity.runOnUiThread(() -> {
            if (activity instanceof MainActivity) ((MainActivity) activity).primeiroUsoConcluido();
        });
    }

    /** Abre a tela do Android para permitir que o Lumi apareça por cima de outros apps. */
    @JavascriptInterface
    public void pedirPermissaoSobrepor() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        android.net.Uri.parse("package:" + activity.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                abrirTelaConfig(Settings.ACTION_SETTINGS);
            }
        });
    }

    /** Abre Acessibilidade para ligar a trava das telas abertas (Recentes) e da tela inicial. */
    @JavascriptInterface
    public void pedirPermissaoAcessibilidade() {
        activity.runOnUiThread(() -> abrirTelaConfig(Settings.ACTION_ACCESSIBILITY_SETTINGS));
    }

    /** Pede permissão sem a trava achar que a criança saiu do Lumi. */
    private void pedir(String[] permissoes, int codigo) {
        if (Build.VERSION.SDK_INT < 23) return;
        VoltaAoLumi.abriuDeProposito();
        activity.requestPermissions(permissoes, codigo);
    }

    private void abrirTelaConfig(String acao) {
        try {
            Intent i = new Intent(acao);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(i);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(fallback);
            } catch (Exception ignored) {
            }
        }
    }

    @JavascriptInterface
    public void pedirPermissaoAcessoUso() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                try {
                    Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(fallback);
                } catch (Exception ignored) {
                }
            }
        });
    }

    private static final int MAX_ERROS_PIN_OFFLINE = 5;
    private static final long BLOQUEIO_PIN_OFFLINE_MS = 60_000L;
    private static final Object PIN_OFFLINE_LOCK = new Object();
    private static int errosPinOffline = 0;
    private static long bloqueioPinOfflineAteMs = 0L;

    /** Painel sem o servidor: os pais criaram um PIN? (o servidor grava o resumo dele em pin_local.dat) */
    @JavascriptInterface
    public boolean temPinDosPais() {
        return new java.io.File(activity.getFilesDir(), "jarvis_data/pin_local.dat").isFile();
    }

    /** Painel sem o servidor: confere o PIN dos pais com a mesma conta da tela de bloqueio. */
    @JavascriptInterface
    public boolean conferirPinDosPais(String pin) {
        long agora = android.os.SystemClock.elapsedRealtime();
        synchronized (PIN_OFFLINE_LOCK) {
            if (agora < bloqueioPinOfflineAteMs) return false;
        }
        boolean ok = PinLocal.confere(new java.io.File(activity.getFilesDir(), "jarvis_data/pin_local.dat"), pin == null ? "" : pin.trim());
        synchronized (PIN_OFFLINE_LOCK) {
            if (ok) {
                errosPinOffline = 0;
                bloqueioPinOfflineAteMs = 0L;
            } else if (++errosPinOffline >= MAX_ERROS_PIN_OFFLINE) {
                bloqueioPinOfflineAteMs = android.os.SystemClock.elapsedRealtime() + BLOQUEIO_PIN_OFFLINE_MS;
                errosPinOffline = 0;
            }
        }
        return ok;
    }

    /** Quantos segundos faltam se o PIN sem servidor bloqueou por excesso de erros (0 = livre). */
    @JavascriptInterface
    public int segundosBloqueioPinOffline() {
        long agora = android.os.SystemClock.elapsedRealtime();
        synchronized (PIN_OFFLINE_LOCK) {
            if (agora >= bloqueioPinOfflineAteMs) return 0;
            return (int) Math.ceil((bloqueioPinOfflineAteMs - agora) / 1000.0);
        }
    }

    @JavascriptInterface
    public void liberarManutencaoPais(int minutos) {
        int m = Math.max(0, Math.min(60, minutos));
        if (m <= 0) {
            AppLockMonitorService.travarAgora();
        } else {
            AppLockMonitorService.liberarTemporariamente(m * 60L * 1000L);
            // Com o Lumi como tela inicial, o botão Início não sai dele: abre a tela de sempre do celular
            if (VoltaAoLumi.lumiEhTelaInicial(activity)) {
                activity.runOnUiThread(() -> VoltaAoLumi.abrirTelaInicialDoCelular(activity));
            }
        }
    }

    /** Abre um app instalado aprovado pelos pais e liga o cronômetro nativo por app (CinemaService). */
    @JavascriptInterface
    public boolean iniciarAppControlado(String pacote, String nome, int segundos, String servidor) {
        if (pacote == null || pacote.trim().isEmpty() || segundos <= 0) return false;
        final String pkg = pacote.trim();
        if (pkg.equals(activity.getPackageName())) return false;
        final String titulo = (nome != null && !nome.trim().isEmpty()) ? nome.trim() : pkg;

        if (activity instanceof MainActivity) {
            ((MainActivity) activity).garantirPacoteNoKiosk(pkg);
        }

        Intent launch = null;
        try {
            launch = activity.getPackageManager().getLaunchIntentForPackage(pkg);
        } catch (Exception ignored) {
        }
        if (launch == null) return false;
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        final Intent intentFinal = launch;
        notificarLlamaEdge(servidor, true);
        ultimoPacoteExterno = pkg;

        try {
            CinemaService.iniciarApp(activity, pkg, titulo, segundos, servidor);
        } catch (Exception e) {
            return false;
        }
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(intentFinal);
            } catch (Exception e) {
                CinemaService.parar(activity);
                dispatchJs("if(window.onAppExternoVoltou)window.onAppExternoVoltou(" + JSONObject.quote("app_erro:" + pkg) + ");");
                return;
            }
            webView.postDelayed(() -> {
                if (activity.hasWindowFocus() && CinemaService.isContando()) {
                    CinemaService.parar(activity);
                    dispatchJs("if(window.onAppExternoVoltou)window.onAppExternoVoltou(" + JSONObject.quote("app_erro:" + pkg) + ");");
                }
            }, 4000L);
        });
        return true;
    }

    @JavascriptInterface
    public void pararAppControlado() {
        CinemaService.parar(activity);
    }

    @JavascriptInterface
    public boolean appControladoContando() {
        return CinemaService.isContando() && CinemaService.MODO_APP.equals(CinemaService.getModoAtual());
    }

    /** Sincroniza os pacotes liberados pelos pais na whitelist do Modo Empresarial (LockTask). */
    @JavascriptInterface
    public void atualizarAppsLockTask(String pacotesJson) {
        if (!(activity instanceof MainActivity)) return;
        try {
            JSONArray arr = new JSONArray(pacotesJson != null ? pacotesJson : "[]");
            List<String> lista = new ArrayList<String>();
            for (int i = 0; i < arr.length(); i++) {
                String p = arr.optString(i, "").trim();
                if (!p.isEmpty()) lista.add(p);
            }
            activity.runOnUiThread(() -> ((MainActivity) activity).atualizarPacotesPermitidosKiosk(lista));
        } catch (Exception ignored) {
        }
    }

    /** O Jarvis consegue se colocar na frente do vídeo quando o tempo acaba? */
    @JavascriptInterface
    public boolean podeFecharVideo() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            if (Settings.canDrawOverlays(activity)) return true;
            DevicePolicyManager dpm = (DevicePolicyManager) activity.getSystemService(Context.DEVICE_POLICY_SERVICE);
            return dpm != null && dpm.isDeviceOwnerApp(activity.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    /** Android 13+: pede para mostrar a notificação com o tempo que falta (só na Área dos Pais). */
    @JavascriptInterface
    public void pedirPermissaoNotificacoes() {
        if (Build.VERSION.SDK_INT >= 33
                && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> pedir(
                    new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2003));
        }
    }

    /** Abre a tela do Android onde os pais permitem "Sobrepor a outros apps". */
    @JavascriptInterface
    public void pedirPermissaoFecharVideo() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + activity.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception ignored) {
            }
        });
    }

    /** Abre as configurações do aplicativo no Android (útil para permissões extras de segundo plano em qualquer fabricante). */
    @JavascriptInterface
    public void abrirDetalhesAppAndroid() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + activity.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception ignored) {
            }
        });
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];
        double gForce = Math.sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH;
        if (gForce > 2.35) {
            long agora = System.currentTimeMillis();
            if (agora - ultimoShakeMs > 1200L) {
                ultimoShakeMs = agora;
                vibrar(40);
                dispatchJs("if(window.onAndroidShake)window.onAndroidShake();");
            }
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }
}

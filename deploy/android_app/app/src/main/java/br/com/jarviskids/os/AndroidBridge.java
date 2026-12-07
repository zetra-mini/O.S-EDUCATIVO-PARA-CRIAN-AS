package br.com.jarviskids.os;

import android.Manifest;
import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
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
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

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
                    int res = tts.setLanguage(new Locale("pt", "BR"));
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
                sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI);
            }
        } catch (Exception ignored) {
        }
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
                activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 2001);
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
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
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

    @JavascriptInterface
    public void ajustarBrilho(final float nivel) {
        activity.runOnUiThread(() -> {
            try {
                float clamped = Math.max(0.05f, Math.min(1.0f, nivel));
                WindowManager.LayoutParams lp = activity.getWindow().getAttributes();
                lp.screenBrightness = clamped;
                activity.getWindow().setAttributes(lp);
            } catch (Exception ignored) {
            }
        });
    }

    @JavascriptInterface
    public boolean solicitarPermissaoAudio() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 2001));
            return false;
        }
        return true;
    }

    @JavascriptInterface
    public boolean solicitarPermissaoCamera() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && activity.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> activity.requestPermissions(new String[]{Manifest.permission.CAMERA}, 2002));
            return false;
        }
        return true;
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
        try {
            CinemaService.iniciar(activity, nome, segundos, servidor);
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

    @JavascriptInterface
    public boolean cinemaContando() {
        return CinemaService.isContando();
    }

    @JavascriptInterface
    public void pararCinema() {
        CinemaService.parar(activity);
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
            activity.runOnUiThread(() -> activity.requestPermissions(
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

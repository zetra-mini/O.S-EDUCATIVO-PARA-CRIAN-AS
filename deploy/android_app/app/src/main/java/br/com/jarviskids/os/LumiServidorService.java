package br.com.jarviskids.os;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.BatteryManager;
import android.os.PowerManager;
import android.os.Build;
import android.os.IBinder;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Mantém o Lumi ligado no celular da criança, mesmo sem ninguém abrir a tela:
 * o servidor local (recados da família, Painel dos Pais) e o túnel do domínio próprio.
 *
 * Sobe sozinho quando o celular liga (depois que a bateria acabou e os pais ligaram de novo),
 * depois de uma atualização do app e sempre que a tela do Lumi abre.
 * Também avisa os pais no Painel quando a bateria está acabando (20% e 10%).
 */
public class LumiServidorService extends Service {

    private static final String CANAL = "lumi_ligado";
    private static final String CANAL_CHAMADA = "lumi_chamada_familia";
    private static final int NOTIF_ID = 4710;
    private static final int NOTIF_CHAMADA = 4711;
    public static final String EXTRA_CHAMADA = "lumi_chamada";

    private static volatile Context contextoApp;

    /** Para o servidor (que roda dentro do app) falar com as outras partes do Android. */
    static Context contexto() {
        return contextoApp;
    }

    private final ExecutorService rede = Executors.newSingleThreadExecutor();
    private BroadcastReceiver bateria;
    private boolean avisou20 = false;
    private boolean avisou10 = false;

    /**
     * Chamado pelo Python (familia_recados.py) quando um parente liga: o celular toca e abre a tela
     * da chamada, mesmo com o Lumi fechado ou a tela apagada. Só o parente liga; a criança só atende.
     */
    public static void chamadaChegando(String nome, String tipo) {
        Context ctx = contextoApp;
        if (ctx == null) return;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LumiKids::Chamada");
                wl.acquire(50000L);
            }
        } catch (Exception ignored) {
        }
        criarCanalChamada(ctx);
        Intent abrir = new Intent(ctx, MainActivity.class);
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        abrir.putExtra(EXTRA_CHAMADA, true);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(ctx, 1, abrir, flags);
        String quem = (nome == null || nome.isEmpty()) ? "Alguém da família" : nome;
        String texto = "video".equals(tipo) ? "Chamada de vídeo" : "Chamada de voz";
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, CANAL_CHAMADA) : new Notification.Builder(ctx);
        b.setContentTitle(quem + " está ligando!")
                .setContentText(texto)
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setCategory(Notification.CATEGORY_CALL)
                .setPriority(Notification.PRIORITY_MAX)
                .setAutoCancel(true)
                .setContentIntent(pi)
                // tela apagada/bloqueada: abre a tela da chamada por cima (USE_FULL_SCREEN_INTENT no manifesto)
                .setFullScreenIntent(pi, true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            b.setTimeoutAfter(45000L);
        }
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_CHAMADA, b.build());
        } catch (Exception ignored) {
        }
        // Com o Lumi já aberto na frente, a própria tela mostra a chamada; se não, tenta abrir direto.
        CinemaService.anotarMotivoDaVolta(CinemaService.MOTIVO_CHAMADA);
        try {
            ctx.startActivity(abrir);
        } catch (Exception ignored) {
        }
    }

    public static void chamadaAtendidaOuAcabou(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_CHAMADA);
        } catch (Exception ignored) {
        }
    }

    private static void criarCanalChamada(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CANAL_CHAMADA) == null) {
                NotificationChannel c = new NotificationChannel(CANAL_CHAMADA, "Chamadas da família", NotificationManager.IMPORTANCE_HIGH);
                c.setDescription("Toca quando um parente liga para a criança");
                c.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                c.enableVibration(true);
                c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(c);
            }
        }
    }

    public static void iniciar(Context ctx) {
        if (ctx == null) return;
        contextoApp = ctx.getApplicationContext();
        Intent i = new Intent(ctx.getApplicationContext(), LumiServidorService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.getApplicationContext().startForegroundService(i);
            } else {
                ctx.getApplicationContext().startService(i);
            }
        } catch (Exception ignored) {
            // Sem o serviço, o servidor ainda sobe quando a tela do Lumi abrir.
            EmbeddedPythonServer.ensureStarted(ctx.getApplicationContext());
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        contextoApp = getApplicationContext();
        BrilhoTela.preparar(contextoApp); // o Painel dos Pais muda o brilho mesmo com o Lumi fora da tela
        criarCanal();
        Intent abrir = new Intent(this, MainActivity.class);
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(this, 0, abrir, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
        // O aviso fica ali com os recados da família ligados ou não (vêm desligados): só diz o que vale sempre
        Notification n = b.setContentTitle(Idioma.t(this, "Nobi ligado", "Nobi is on", "Nobi encendido"))
                .setContentText(Idioma.t(this, "Acesso dos pais funcionando", "Parents' access is working",
                        "El acceso de los padres está funcionando"))
                .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, n);
        }
        bateria = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent it) {
                verBateria(it);
            }
        };
        registerReceiver(bateria, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        EmbeddedPythonServer.ensureStarted(getApplicationContext());
        return START_STICKY;
    }

    private void verBateria(Intent it) {
        if (it == null) return;
        int nivel = it.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int escala = it.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        int ligado = it.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
        if (nivel < 0 || escala <= 0) return;
        int pct = Math.round(nivel * 100f / escala);
        if (ligado != 0) {
            avisou20 = false;
            avisou10 = false;
            return;
        }
        if (pct <= 10 && !avisou10) {
            avisou10 = true;
            avisou20 = true;
            avisarPais(pct, "O celular da criança vai desligar em pouco tempo. Coloque para carregar.");
        } else if (pct <= 20 && !avisou20) {
            avisou20 = true;
            avisarPais(pct, "Coloque o celular da criança para carregar logo.");
        }
    }

    private void avisarPais(final int pct, final String msg) {
        rede.execute(() -> {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL("http://127.0.0.1:8000/api/eventos/registrar_local").openConnection();
                LumiSegredoLocal.aplicar(con, getApplicationContext());
                con.setRequestMethod("POST");
                con.setConnectTimeout(2500);
                con.setReadTimeout(2500);
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                JSONObject body = new JSONObject();
                body.put("tipo", "BATERIA_FRACA");
                body.put("titulo", "🔋 Bateria em " + pct + "%");
                body.put("mensagem", msg);
                body.put("aba_destino", "status");
                try (OutputStream os = con.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
                con.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (con != null) con.disconnect();
            }
        });
    }

    private void criarCanal() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) { // criar de novo só atualiza nome e descrição de quem já tem o canal
                NotificationChannel c = new NotificationChannel(CANAL, "Nobi ligado", NotificationManager.IMPORTANCE_MIN);
                c.setDescription("Mantém o acesso dos pais funcionando e, se estiverem ligados, os recados da família");
                c.setShowBadge(false);
                nm.createNotificationChannel(c);
            }
        }
    }

    @Override
    public void onDestroy() {
        try {
            if (bateria != null) unregisterReceiver(bateria);
        } catch (Exception ignored) {
        }
        rede.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

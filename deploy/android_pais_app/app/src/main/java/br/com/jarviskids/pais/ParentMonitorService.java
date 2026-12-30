package br.com.jarviskids.pais;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Servico em segundo plano do app JARVIS Pais.
 * Consulta periodicamente /api/admin/eventos no dispositivo da crianca e dispara
 * notificacoes nativas com som e vibracao (compras na loja, tentativa de abrir
 * Configuracoes, tempo esgotado, livros lidos e desenhos salvos).
 */
public class ParentMonitorService extends Service {

    public static final String PREFS_NAME = "jarvis_pais_prefs";
    public static final String KEY_ACTIVE_URL = "active_url";
    public static final String KEY_ACTIVE_REMOTE_URL = "active_remote_url";
    public static final String KEY_ACTIVE_NAME = "active_name";
    public static final String KEY_MONITOR_PIN = "monitor_pin";
    public static final String KEY_LAST_EVENT_ID = "last_event_id";
    public static final String KEY_MONITOR_ENABLED = "monitor_enabled";
    public static final String KEY_SAVED_DEVICES = "saved_devices";

    private static final String CHANNEL_MONITOR = "jarvis_pais_monitor";
    private static final String CHANNEL_ALERTAS = "jarvis_pais_alertas";
    private static final int NOTIF_SERVICE_ID = 5001;
    private static final int POLL_INTERVAL_TELA_LIGADA_MS = 15000;
    private static final int POLL_INTERVAL_TELA_APAGADA_MS = 45000;

    private final AtomicBoolean rodando = new AtomicBoolean(false);
    private Thread worker;

    public static void iniciarSeConfigurado(Context ctx) {
        if (ctx == null) return;
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String url = prefs.getString(KEY_ACTIVE_URL, "");
        String pin = prefs.getString(KEY_MONITOR_PIN, "");
        boolean enabled = prefs.getBoolean(KEY_MONITOR_ENABLED, false);
        if (!enabled || url == null || url.trim().isEmpty() || pin == null || pin.trim().isEmpty()) {
            return;
        }
        Intent it = new Intent(ctx, ParentMonitorService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(it);
            } else {
                ctx.startService(it);
            }
        } catch (Exception ignored) {}
    }

    public static void parar(Context ctx) {
        if (ctx == null) return;
        try {
            ctx.stopService(new Intent(ctx, ParentMonitorService.class));
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        garantirCanaisNotificacao();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification notif = criarNotificacaoServico();
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIF_SERVICE_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIF_SERVICE_ID, notif);
            }
        } catch (Exception e) {
            try { startForeground(NOTIF_SERVICE_ID, notif); } catch (Exception ignored) {}
        }

        if (rodando.compareAndSet(false, true)) {
            worker = new Thread(this::loopMonitoramento, "jarvis-pais-monitor");
            worker.setDaemon(true);
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        rodando.set(false);
        if (worker != null) {
            worker.interrupt();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void garantirCanaisNotificacao() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel chMonitor = new NotificationChannel(
                CHANNEL_MONITOR,
                "Conexao com o Nobi Kids",
                NotificationManager.IMPORTANCE_LOW
        );
        chMonitor.setDescription("Mantem o alerta em tempo real conectado ao aparelho da crianca.");
        nm.createNotificationChannel(chMonitor);

        NotificationChannel chAlertas = new NotificationChannel(
                CHANNEL_ALERTAS,
                "Alertas da Crianca (Loja e Seguranca)",
                NotificationManager.IMPORTANCE_HIGH
        );
        chAlertas.setDescription("Notificacoes de compras na loja, tentativas de abrir Configuracoes e tempo esgotado.");
        chAlertas.enableVibration(true);
        chAlertas.setVibrationPattern(new long[]{0, 260, 140, 260});
        nm.createNotificationChannel(chAlertas);
    }

    private Notification criarNotificacaoServico() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String nome = prefs.getString(KEY_ACTIVE_NAME, "Nobi Kids");
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, piFlags);

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_MONITOR)
                : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_launcher_pais)
                .setContentTitle(Idioma.t(this, "Nobi Pais ativo", "Nobi Pais on", "Nobi Pais activo"))
                .setContentText(Idioma.t(this, "Monitorando ", "Watching ", "Monitoreando ")
                        + (nome != null && !nome.isEmpty() ? nome : Idioma.t(this, "aparelho da criança", "child's device", "dispositivo del niño")))
                .setOngoing(true)
                .setContentIntent(pi);
        return b.build();
    }

    private void loopMonitoramento() {
        int falhasSeguidas = 0;
        while (rodando.get()) {
            try {
                SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                boolean enabled = prefs.getBoolean(KEY_MONITOR_ENABLED, false);
                String baseUrl = prefs.getString(KEY_ACTIVE_URL, "");
                String remoteUrl = prefs.getString(KEY_ACTIVE_REMOTE_URL, "");
                String pin = prefs.getString(KEY_MONITOR_PIN, "");
                int lastId = prefs.getInt(KEY_LAST_EVENT_ID, 0);

                if (!enabled || baseUrl == null || baseUrl.isEmpty() || pin == null || pin.isEmpty()) {
                    stopSelf();
                    return;
                }

                JSONObject resp = buscarEventos(baseUrl, pin, lastId);
                if (resp == null && remoteUrl != null && !remoteUrl.isEmpty() && !remoteUrl.equals(baseUrl)) {
                    resp = buscarEventos(remoteUrl, pin, lastId);
                }

                if (resp != null && resp.optBoolean("ok", false)) {
                    falhasSeguidas = 0;
                    int ultimoId = resp.optInt("ultimo_id", lastId);
                    int pendentes = resp.optInt("pendentes_loja", resp.optInt("resgates_pendentes", 0));
                    JSONArray eventos = resp.optJSONArray("eventos");

                    if (lastId == 0) {
                        // Primeira sincronizacao: evita disparar dezenas de eventos antigos
                        if (ultimoId > 0) {
                            prefs.edit().putInt(KEY_LAST_EVENT_ID, ultimoId).apply();
                        }
                        if (pendentes > 0) {
                            dispararNotificacao(
                                    5200,
                                    "🎁 Pedido pendente na Loja!",
                                    "Ha " + pendentes + " recompensa(s) aguardando entrega na aba Tesouros.",
                                    "tesouros"
                            );
                        }
                    } else if (eventos != null && eventos.length() > 0) {
                        int maxId = lastId;
                        for (int i = 0; i < eventos.length(); i++) {
                            JSONObject ev = eventos.optJSONObject(i);
                            if (ev == null) continue;
                            int evId = ev.optInt("id", 0);
                            if (evId > maxId) maxId = evId;
                            String titulo = ev.optString("titulo", "Alerta Nobi Kids");
                            String msg = ev.optString("mensagem", "");
                            String aba = ev.optString("aba_destino", "status");
                            dispararNotificacao(6000 + (evId % 3000), titulo, msg, aba);
                        }
                        prefs.edit().putInt(KEY_LAST_EVENT_ID, maxId).apply();
                    }
                } else {
                    falhasSeguidas++;
                    // Se o roteador Wi-Fi mudou o IP da crianca, redescobre automaticamente
                    if (falhasSeguidas == 3 && LanDiscoveryClient.ehUrlLocalLan(baseUrl)) {
                        tentarAtualizarIpLan(prefs);
                    }
                }
            } catch (Exception ignored) {}

            // Espera adaptativa para economizar bateria no celular dos pais (15s tela acesa / 45s apagada)
            boolean telaAtiva = true;
            try {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null) {
                    telaAtiva = Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH
                            ? pm.isInteractive()
                            : pm.isScreenOn();
                }
            } catch (Exception ignored) {}
            int restante = telaAtiva ? POLL_INTERVAL_TELA_LIGADA_MS : POLL_INTERVAL_TELA_APAGADA_MS;
            while (rodando.get() && restante > 0) {
                try {
                    Thread.sleep(Math.min(1000, restante));
                } catch (InterruptedException e) {
                    return;
                }
                restante -= 1000;
            }
        }
    }

    private void tentarAtualizarIpLan(SharedPreferences prefs) {
        try {
            String nomeAtual = prefs.getString(KEY_ACTIVE_NAME, "");
            JSONArray achados = LanDiscoveryClient.descobrir(this, 1200);
            if (achados.length() == 0) return;
            JSONObject escolhido = achados.optJSONObject(0);
            if (nomeAtual != null && !nomeAtual.isEmpty()) {
                for (int i = 0; i < achados.length(); i++) {
                    JSONObject item = achados.optJSONObject(i);
                    if (item != null && nomeAtual.equalsIgnoreCase(item.optString("nome_crianca", ""))) {
                        escolhido = item;
                        break;
                    }
                }
            }
            if (escolhido != null) {
                String novaUrl = LanDiscoveryClient.normalizarBaseUrl(escolhido.optString("url_lan", ""));
                if (!novaUrl.isEmpty()) {
                    prefs.edit().putString(KEY_ACTIVE_URL, novaUrl).apply();
                }
            }
        } catch (Exception ignored) {}
    }

    private JSONObject buscarEventos(String baseUrl, String pin, int desdeId) {
        HttpURLConnection conn = null;
        try {
            URL u = new URL(baseUrl + "/api/admin/eventos?desde_id=" + desdeId + "&cripto=1");
            conn = (HttpURLConnection) u.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(6000);
            conn.setRequestProperty("X-Sync-Password", pin);
            conn.setRequestProperty("X-Admin-Pin", pin);
            conn.setRequestProperty("X-Jarvis-Crypto", "aes-256-gcm");
            conn.setRequestProperty("Accept", "application/json");

            int code = conn.getResponseCode();
            if (code != 200) return null;

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
            br.close();
            JSONObject raw = new JSONObject(sb.toString());
            if (raw.optBoolean("criptografado", false) && raw.has("envelope")) {
                return Aes256SyncCrypto.descriptografarEnvelope(
                        raw.optJSONObject("envelope"),
                        pin,
                        Aes256SyncCrypto.AAD_PADRAO
                );
            }
            return raw;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void dispararNotificacao(int notifId, String titulo, String mensagem, String abaDestino) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent open = new Intent(this, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            open.putExtra("extra_tab", abaDestino != null ? abaDestino : "status");
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pi = PendingIntent.getActivity(this, notifId, open, piFlags);

            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(this, CHANNEL_ALERTAS)
                    : new Notification.Builder(this);
            b.setSmallIcon(R.drawable.ic_launcher_pais)
                    .setContentTitle(titulo)
                    .setContentText(mensagem)
                    .setStyle(new Notification.BigTextStyle().bigText(mensagem))
                    .setAutoCancel(true)
                    .setContentIntent(pi);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                b.setPriority(Notification.PRIORITY_HIGH);
                b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
                b.setVibrate(new long[]{0, 260, 140, 260});
            }
            nm.notify(notifId, b.build());
        } catch (Exception ignored) {}
    }
}

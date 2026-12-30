package br.com.jarviskids.os;

import android.app.ActivityManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Cronômetro da "Hora do Desenho" enquanto a criança assiste no app do YouTube Kids ou da Netflix.
 *
 * Quando outro app está na frente, o WebView do Jarvis pode ser congelado pelo Android e o
 * cronômetro em JavaScript para. Este serviço em primeiro plano (com notificação) continua contando:
 * - a cada 15 s desconta o tempo no servidor (/api/media/tick), que é quem sabe o saldo do dia
 *   e também se os pais travaram o cinema pelo celular deles;
 * - faltando 2 minutos, avisa em voz alta por cima do vídeo;
 * - quando acaba, fala que o desenho terminou e traz o Jarvis de volta para a frente.
 *   (Trazer de volta exige que os pais tenham permitido "Sobrepor a outros apps" ou que o
 *   Jarvis seja o dono do aparelho no Modo Empresarial; sem isso fica a notificação e a voz.)
 * Se a criança voltar sozinha para o Jarvis, a MainActivity para o serviço e o tempo restante
 * fica guardado.
 */
public class CinemaService extends Service {

    public static final String EXTRA_NOME = "nome";
    public static final String EXTRA_SEGUNDOS = "segundos";
    public static final String EXTRA_SERVIDOR = "servidor";
    public static final String EXTRA_EVENTO = "cinema_evento";
    public static final String EXTRA_MODO = "modo";
    public static final String EXTRA_PACOTE = "pacote";
    public static final String MODO_CINEMA = "cinema";
    public static final String MODO_APP = "app";

    private static final String CANAL = "jarvis_hora_do_desenho";
    private static final String CANAL_FIM = "jarvis_hora_do_desenho_fim";
    private static final int NOTIF_CONTANDO = 4201;
    private static final int NOTIF_ACABOU = 4202;
    // Confere o tempo de 5 em 5 s (é o próprio celular que responde): o desenho não passa muito do combinado
    private static final long INTERVALO_MS = 5000L;
    /** Os pais tocaram em "Acabar o desenho" no Painel. */
    private static final String MOTIVO_PAIS = "encerrado_pelos_pais";
    private static volatile CinemaService instancia;

    private static volatile boolean contando = false;
    private static volatile String eventoPendente = null;
    private static volatile String modoAtual = MODO_CINEMA;
    private static volatile String pacoteAtual = "";
    // Para a Linha do tempo dos pais: o que estava tocando e por que o Lumi voltou para a frente
    private static volatile String nomeAtual = "";
    private static volatile String servidorAtual = "http://127.0.0.1:8000";
    private static volatile int restanteAtual = 0;
    private static volatile boolean saidaAnotada = false;
    private static volatile String motivoVolta = "";
    private static volatile long motivoVoltaMs = 0L;
    private static final long MOTIVO_VALE_MS = 60000L;
    public static final String MOTIVO_CHAMADA = "lumi:chamada";
    private boolean soAcabouEsteApp = false;
    private String motivoFim = "";
    private boolean horarioFechado = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService rede = Executors.newSingleThreadExecutor();
    private String nome = "Desenho";
    private String modo = MODO_CINEMA;
    private String pacote = "";
    private String servidor = "http://127.0.0.1:8000";
    private int restante = 0;
    private long ultimoTickMs = 0L;
    private boolean avisouDoisMinutos = false;
    private boolean acabou = false;
    private TextToSpeech tts;
    private volatile boolean ttsPronto = false;
    private String falaPendente = null;

    /** O serviço está contando o tempo (a criança saiu do Jarvis para assistir ou jogar um app). */
    public static boolean isContando() {
        return contando;
    }

    public static String getModoAtual() {
        return modoAtual;
    }

    public static String getPacoteAtual() {
        return pacoteAtual;
    }

    /** A trava vai puxar o Lumi para a frente: guarda o que apareceu na tela. */
    public static void anotarMotivoDaVolta(String pacoteQueApareceu) {
        motivoVolta = pacoteQueApareceu == null ? "" : pacoteQueApareceu;
        motivoVoltaMs = SystemClock.elapsedRealtime();
    }

    /**
     * A criança voltou para o Lumi com tempo sobrando: escreve na Linha do tempo do Painel o que aconteceu.
     * Sem isso os pais só veem "o app fechou sozinho" e ninguém sabe por quê.
     */
    public static void registrarSaidaAntesDoFim(Context ctx) {
        if (ctx == null || !contando || saidaAnotada) return;
        saidaAnotada = true;
        String pkg = (SystemClock.elapsedRealtime() - motivoVoltaMs) < MOTIVO_VALE_MS ? motivoVolta : "";
        motivoVolta = "";
        String porque;
        if (pkg.isEmpty()) {
            porque = Idioma.t(ctx, "Voltaram para o Nobi (botão voltar ou um aviso do Nobi).",
                    "Back to Nobi (back button or a Nobi notice).",
                    "Volvieron a Nobi (botón atrás o un aviso de Nobi).");
        } else if (MOTIVO_CHAMADA.equals(pkg)) {
            porque = Idioma.t(ctx, "Chegou uma chamada da família.", "A family call came in.",
                    "Llegó una llamada de la familia.");
        } else if (AppLockMonitorService.ehTelaInicial(ctx, pkg)) {
            porque = Idioma.t(ctx, "Apareceu a tela inicial do celular (botão ou gesto de início).",
                    "The phone home screen showed up (home button or gesture).",
                    "Apareció la pantalla de inicio del teléfono (botón o gesto).");
        } else if (AppLockMonitorService.PACOTES_BLOQUEADOS.contains(pkg)) {
            String app = nomeDoApp(ctx, pkg);
            porque = Idioma.t(ctx, "O celular tentou abrir " + app + ", que pede o PIN.",
                    "The phone tried to open " + app + ", which asks for the PIN.",
                    "El teléfono intentó abrir " + app + ", que pide el PIN.");
        } else {
            String app = nomeDoApp(ctx, pkg);
            porque = Idioma.t(ctx, app + " apareceu por cima e o Nobi voltou.",
                    app + " showed up on top and Nobi came back.",
                    app + " apareció encima y Nobi volvió.");
        }
        int min = (restanteAtual + 59) / 60;
        String titulo = Idioma.t(ctx, nomeAtual + " fechou com " + min + " min sobrando",
                nomeAtual + " closed with " + min + " min left", nomeAtual + " se cerró con " + min + " min");
        enviarParaLinhaDoTempo(ctx.getApplicationContext(), servidorAtual, titulo, porque);
    }

    private static String nomeDoApp(Context ctx, String pkg) {
        try {
            PackageManager pm = ctx.getPackageManager();
            return String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return pkg;
        }
    }

    private static void enviarParaLinhaDoTempo(Context ctx, String servidor, String titulo, String descricao) {
        new Thread(() -> {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL(servidor + "/api/atividades/registrar").openConnection();
                LumiSegredoLocal.aplicar(con, ctx);
                con.setRequestMethod("POST");
                con.setConnectTimeout(2500);
                con.setReadTimeout(2500);
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                JSONObject p = new JSONObject();
                p.put("tipo", "desenho");
                p.put("titulo", titulo);
                p.put("descricao", descricao);
                p.put("icone", "🎬");
                try (OutputStream os = con.getOutputStream()) {
                    os.write(p.toString().getBytes(StandardCharsets.UTF_8));
                }
                con.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (con != null) con.disconnect();
            }
        }).start();
    }

    /**
     * "Acabar o desenho" no Painel dos Pais (chamado pelo servidor que roda dentro do app): fecha o que estiver
     * tocando e volta para o Lumi na hora, sem esperar o próximo aviso do cronômetro.
     */
    public static void encerrarPelosPais() {
        final Context ctx = LumiServidorService.contexto();
        if (ctx == null) return;
        new Handler(Looper.getMainLooper()).post(() -> {
            boolean appLivre = AppLockMonitorService.temSessaoLivre();
            AppLockMonitorService.encerrarSessoesPelosPais();
            CinemaService s = instancia;
            if (s != null && contando) {
                s.motivoFim = MOTIVO_PAIS;
                s.soAcabouEsteApp = false;
                s.restante = 0;
                restanteAtual = 0;
                s.terminar();
            } else {
                if (appLivre) GuardaMiniPlayer.pausarAgora(ctx);
                MainActivity.avisarDesenhoEncerrado();
                VoltaAoLumi.garantir(ctx);
            }
        });
    }

    /** Devolve o evento pendente uma única vez quando o tempo acabou enquanto a criança estava fora. */
    public static String consumirEvento() {
        String e = eventoPendente;
        eventoPendente = null;
        return e;
    }

    public static void iniciar(Context ctx, String nome, int segundos, String servidor) {
        iniciar(ctx, "", nome, segundos, servidor);
    }

    public static void iniciar(Context ctx, String pacote, String nome, int segundos, String servidor) {
        AppLockMonitorService.marcarAberturaAutorizada();
        GuardaMiniPlayer.liberar(ctx); // nova sessão: o vídeo pode tocar
        Intent i = new Intent(ctx, CinemaService.class);
        i.putExtra(EXTRA_MODO, MODO_CINEMA);
        i.putExtra(EXTRA_PACOTE, pacote != null ? pacote.trim() : "");
        i.putExtra(EXTRA_NOME, nome);
        i.putExtra(EXTRA_SEGUNDOS, segundos);
        i.putExtra(EXTRA_SERVIDOR, servidor);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(i);
        } else {
            ctx.startService(i);
        }
    }

    /** Encerra processos em segundo plano de um app liberado para preservar RAM e bateria na MIUI/Android. */
    public static void encerrarAppEmSegundoPlano(Context ctx, String pacote) {
        if (ctx == null || pacote == null) return;
        String pkg = pacote.trim();
        if (pkg.isEmpty() || pkg.equals(ctx.getPackageName())) return;
        if (pkg.startsWith("com.android.systemui") || pkg.equals("android")) return;
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                am.killBackgroundProcesses(pkg);
            }
        } catch (Exception ignored) {
        }
    }

    public static void iniciarApp(Context ctx, String pacote, String nome, int segundos, String servidor) {
        AppLockMonitorService.marcarAberturaAutorizada();
        GuardaMiniPlayer.liberar(ctx);
        Intent i = new Intent(ctx, CinemaService.class);
        i.putExtra(EXTRA_MODO, MODO_APP);
        i.putExtra(EXTRA_PACOTE, pacote != null ? pacote.trim() : "");
        i.putExtra(EXTRA_NOME, nome);
        i.putExtra(EXTRA_SEGUNDOS, segundos);
        i.putExtra(EXTRA_SERVIDOR, servidor);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(i);
        } else {
            ctx.startService(i);
        }
    }

    public static void parar(Context ctx) {
        ctx.stopService(new Intent(ctx, CinemaService.class));
    }

    /** Some com o aviso "o desenho acabou" quando a criança já está de volta no Jarvis. */
    public static void limparAvisos(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF_ACABOU);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instancia = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        modo = MODO_CINEMA;
        pacote = "";
        if (intent != null) {
            String m = intent.getStringExtra(EXTRA_MODO);
            if (MODO_APP.equals(m)) modo = MODO_APP;
            String p = intent.getStringExtra(EXTRA_PACOTE);
            if (p != null) pacote = p.trim();
            String n = intent.getStringExtra(EXTRA_NOME);
            if (n != null && !n.trim().isEmpty()) nome = n.trim();
            else nome = MODO_APP.equals(modo) ? "App" : "Desenho";
            restante = Math.max(0, intent.getIntExtra(EXTRA_SEGUNDOS, 0));
            String s = intent.getStringExtra(EXTRA_SERVIDOR);
            if (isServidorLocalValido(s)) {
                servidor = s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
            }
        }
        modoAtual = modo;
        pacoteAtual = pacote;
        criarCanal();
        String titulo = MODO_APP.equals(modo) ? ("🎮 " + nome) : ("🎬 Hora do desenho: " + nome);
        Notification n = montarNotificacao(titulo, textoRestante(), true, null);
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_CONTANDO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_CONTANDO, n);
        }

        if (restante <= 0) {
            acabou = true;
            stopSelf();
            return START_NOT_STICKY;
        }
        contando = true;
        nomeAtual = nome;
        servidorAtual = servidor;
        restanteAtual = restante;
        saidaAnotada = false;
        motivoVolta = "";
        motivoFim = "";
        horarioFechado = false;
        BrilhoTela.seguirNoApp(this); // a Netflix usa um brilho só dela: aqui ele passa a seguir o do celular
        acabou = false;
        soAcabouEsteApp = false;
        avisouDoisMinutos = restante <= 120;
        eventoPendente = null;
        ultimoTickMs = SystemClock.elapsedRealtime();
        iniciarVoz();
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(this::passo, Math.min(INTERVALO_MS, restante * 1000L + 300L));
        return START_NOT_STICKY;
    }

    /** Segundos que passaram desde o último desconto (guarda o resto para não perder tempo). */
    private int segundosPassados() {
        long agora = SystemClock.elapsedRealtime();
        int s = (int) ((agora - ultimoTickMs) / 1000L);
        ultimoTickMs += s * 1000L;
        return Math.max(0, s);
    }

    private void passo() {
        if (!contando) return;
        final int passou = segundosPassados();
        rede.execute(() -> {
            final JSONObject r = enviarTick(passou);
            handler.post(() -> aplicar(r, passou));
        });
    }

    private void aplicar(JSONObject r, int passou) {
        if (!contando) return;
        if (r != null) {
            restante = r.optBoolean("allowed", true) ? Math.max(0, r.optInt("remaining_sec", restante - passou)) : 0;
            // "servico_esgotado": acabou só a parte deste app (Painel > Cinema > Dividir/Alternar)
            soAcabouEsteApp = "servico_esgotado".equals(r.optString("reason", ""));
            motivoFim = r.optBoolean("encerrado_pelos_pais", false) ? MOTIVO_PAIS : r.optString("reason", "");
            horarioFechado = "outside_schedule".equals(motivoFim) || r.optBoolean("horario_fechado", false);
        } else {
            soAcabouEsteApp = false;
            motivoFim = "";
            horarioFechado = false;
            restante = Math.max(0, restante - passou);   // sem servidor: conta aqui mesmo
        }
        restanteAtual = restante;
        if (restante <= 0) {
            terminar();
            return;
        }
        if (!avisouDoisMinutos && restante <= 120) {
            avisouDoisMinutos = true;
            String avisoTxt = MODO_APP.equals(modo)
                    ? Idioma.t(this, "Faltam dois minutinhos para acabar o tempo no " + nome + "!",
                            "Two more minutes of " + nome + "!", "¡Quedan dos minutitos de " + nome + "!")
                    : Idioma.t(this, "Faltam dois minutinhos para acabar o desenho!",
                            "Two more minutes of cartoons!", "¡Quedan dos minutitos de dibujos!");
            falar(avisoTxt);
            OverlayAlertaHelper.mostrar(this, Idioma.t(this, "⏰ Faltam 2 minutos!", "⏰ 2 minutes left!", "⏰ ¡Quedan 2 minutos!"), avisoTxt, "#F59E0B");
        }
        atualizarNotificacao();
        handler.postDelayed(this::passo, Math.min(INTERVALO_MS, restante * 1000L + 300L));
    }

    private void terminar() {
        contando = false;
        acabou = true;
        // Para o vídeo na hora, inclusive o mini reprodutor da Netflix (que o Android não deixa fechar)
        GuardaMiniPlayer.pausarAgora(this);
        final boolean pelosPais = MOTIVO_PAIS.equals(motivoFim);
        // "encerrado": os pais mandaram parar, o Lumi volta direto para a tela inicial (sem estrela nem "parabéns")
        final String evFim = pelosPais ? "encerrado" : (MODO_APP.equals(modo) ? ("app_fim:" + pacote) : "fim");
        eventoPendente = evFim;
        if (pelosPais) {
            falar(Idioma.t(this, "O desenho acabou por hoje! Vamos voltar para o Nobi.",
                    "Cartoon time is over for today! Let's go back to Nobi.", "¡Se acabaron los dibujos por hoy! Volvamos a Nobi."));
        } else if (MODO_APP.equals(modo)) {
            falar(Idioma.t(this, "O tempo no " + nome + " acabou! Vamos voltar para o Nobi.",
                    "Time's up on " + nome + "! Let's go back to Nobi.", "¡Se acabó el tiempo en " + nome + "! Volvamos a Nobi."));
        } else if (soAcabouEsteApp) {
            falar(Idioma.t(this, "A parte do " + nome + " acabou! Vamos voltar para o Nobi.",
                    nome + " time is over! Let's go back to Nobi.", "¡Se acabó la parte de " + nome + "! Volvamos a Nobi."));
        } else {
            falar(Idioma.t(this, "O desenho acabou! Vamos voltar para o Nobi.",
                    "Cartoon time is over! Let's go back to Nobi.", "¡Se acabaron los dibujos! Volvamos a Nobi."));
        }
        final String tituloFim = MODO_APP.equals(modo) && !pelosPais
                ? Idioma.t(this, "⏰ Tempo acabou: " + nome, "⏰ Time's up: " + nome, "⏰ Se acabó el tiempo: " + nome)
                : (soAcabouEsteApp
                        ? Idioma.t(this, "⏰ Acabou a parte: " + nome, "⏰ " + nome + " time is over!", "⏰ Se acabó la parte: " + nome)
                        : Idioma.t(this, "⏰ O desenho acabou!", "⏰ Cartoon time is over!", "⏰ ¡Se acabaron los dibujos!"));
        OverlayAlertaHelper.mostrar(this, tituloFim, Idioma.t(this, "Voltando para o Nobi!", "Going back to Nobi!", "¡Volviendo a Nobi!"), "#EF4444");
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(NOTIF_ACABOU, montarNotificacao(tituloFim, Idioma.t(this, "Toque para voltar para o Nobi.", "Tap to go back to Nobi.", "Toca para volver a Nobi."), false, evFim));
        }
        trazerJarvisParaFrente(evFim);
        // Se o Android não deixar o Lumi voltar, o app do vídeo sai da frente do mesmo jeito
        LumiKioskAccessibilityService.conferirSaida();
        VoltaAoLumi.garantir(this); // e confere que o Lumi voltou mesmo, tentando de novo
        final String pkgParaFechar = pacote;
        if (pkgParaFechar != null && !pkgParaFechar.isEmpty()) {
            handler.postDelayed(() -> encerrarAppEmSegundoPlano(getApplicationContext(), pkgParaFechar), 1200L);
        }
        if (!pelosPais) notificarFimAosPais(); // quem acabou agora foi o próprio pai/mãe
        enviarParaLinhaDoTempo(getApplicationContext(), servidor,
                Idioma.t(this, "Acabou: " + nome, "Finished: " + nome, "Terminó: " + nome), porqueAcabou());
        // espera a voz terminar antes de desligar o serviço
        handler.postDelayed(this::stopSelf, 4500L);
    }

    /** Por que acabou, em palavras para os pais (o relógio, os minutos, um livro...). */
    private String porqueAcabou() {
        if (MOTIVO_PAIS.equals(motivoFim)) {
            return Idioma.t(this, "Vocês tocaram em \"Acabar o desenho\" no Painel.",
                    "Cartoons were stopped from the Panel.", "Cerraron los dibujos desde el Panel.");
        }
        if (horarioFechado) {
            return Idioma.t(this, "Acabou o horário combinado no Painel.", "The scheduled time window closed.",
                    "Se acabó el horario acordado.");
        }
        if ("need_book".equals(motivoFim)) {
            return Idioma.t(this, "Acabaram os minutos. Para ver mais, falta ler um livrinho.",
                    "Minutes are over. Reading a little book unlocks more.",
                    "Se acabaron los minutos. Para ver más, falta leer un librito.");
        }
        if ("blocked".equals(motivoFim)) {
            return Idioma.t(this, "Os pais travaram hoje.", "Parents locked it for today.", "Los padres lo bloquearon hoy.");
        }
        if ("servico_esgotado".equals(motivoFim)) {
            return Idioma.t(this, "Acabou a parte deste app (divisão entre YouTube Kids e Netflix).",
                    "This app's share is over (YouTube Kids / Netflix split).",
                    "Terminó la parte de esta app (reparto entre YouTube Kids y Netflix).");
        }
        return Idioma.t(this, "Acabaram os minutos combinados.", "The agreed minutes are over.",
                "Se acabaron los minutos acordados.");
    }

    private void notificarFimAosPais() {
        final String tituloEv = MODO_APP.equals(modo) ? ("⏰ Tempo esgotado: " + nome) : "⏰ Tempo do desenho acabou!";
        final String msgEv = nome + ": " + porqueAcabou();
        rede.execute(() -> {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL(servidor + "/api/eventos/registrar_local").openConnection();
                LumiSegredoLocal.aplicar(con, getApplicationContext());
                con.setRequestMethod("POST");
                con.setConnectTimeout(2500);
                con.setReadTimeout(2500);
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                JSONObject p = new JSONObject();
                p.put("tipo", "TEMPO_ESGOTADO");
                p.put("titulo", tituloEv);
                p.put("mensagem", msgEv);
                p.put("aba_destino", "midia");
                try (OutputStream os = con.getOutputStream()) {
                    os.write(p.toString().getBytes(StandardCharsets.UTF_8));
                }
                con.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (con != null) con.disconnect();
            }
        });
    }

    private void trazerJarvisParaFrente(String evFim) {
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            i.putExtra(EXTRA_EVENTO, evFim);
            startActivity(i);
        } catch (Exception ignored) {
            // Sem permissão para abrir por cima: ficam a voz e a notificação.
        }
    }

    private JSONObject enviarTick(int segundos) {
        HttpURLConnection con = null;
        try {
            final boolean isApp = MODO_APP.equals(modo) && pacote != null && !pacote.isEmpty();
            final String endpoint = isApp ? "/api/apps/tick" : "/api/media/tick";
            con = (HttpURLConnection) new URL(servidor + endpoint).openConnection();
            LumiSegredoLocal.aplicar(con, getApplicationContext());
            con.setRequestMethod("POST");
            con.setConnectTimeout(4000);
            con.setReadTimeout(4000);
            con.setDoOutput(true);
            con.setRequestProperty("Content-Type", "application/json");
            JSONObject payload = new JSONObject();
            payload.put("seconds", segundos);
            if (isApp) {
                payload.put("pacote", pacote);
            }
            byte[] corpo = payload.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = con.getOutputStream()) {
                os.write(corpo);
            }
            if (con.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(con.getInputStream(), StandardCharsets.UTF_8))) {
                String linha;
                while ((linha = br.readLine()) != null) sb.append(linha);
            }
            return new JSONObject(sb.toString());
        } catch (Exception e) {
            return null;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    private String textoRestante() {
        int min = (restante + 59) / 60;
        if (min <= 1) return Idioma.t(this, "Falta 1 minutinho", "1 minute left", "Falta 1 minutito");
        return Idioma.t(this, "Faltam " + min + " minutos", min + " minutes left", "Quedan " + min + " minutos");
    }

    private void atualizarNotificacao() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            String titulo = MODO_APP.equals(modo) ? ("🎮 " + nome) : ("🎬 Hora do desenho: " + nome);
            nm.notify(NOTIF_CONTANDO, montarNotificacao(titulo, textoRestante(), true, null));
        }
    }

    private boolean isServidorLocalValido(String s) {
        if (s == null) return false;
        try {
            URL u = new URL(s.trim());
            String proto = u.getProtocol();
            String host = u.getHost();
            if (!"http".equals(proto) && !"https".equals(proto)) return false;
            return "127.0.0.1".equals(host) || "localhost".equals(host)
                    || (host != null && (host.startsWith("192.168.") || host.startsWith("10.")));
        } catch (Exception e) {
            return false;
        }
    }

    private void criarCanal() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CANAL) == null) {
                NotificationChannel c = new NotificationChannel(CANAL, "Hora do desenho", NotificationManager.IMPORTANCE_DEFAULT);
                c.setDescription("Tempo que falta no YouTube Kids e na Netflix");
                c.setSound(null, null);
                nm.createNotificationChannel(c);
            }
            if (nm != null && nm.getNotificationChannel(CANAL_FIM) == null) {
                NotificationChannel cf = new NotificationChannel(CANAL_FIM, "Fim da hora do desenho", NotificationManager.IMPORTANCE_HIGH);
                cf.setDescription("Aviso quando o tempo combinado do desenho termina");
                cf.setSound(null, null);
                nm.createNotificationChannel(cf);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private Notification montarNotificacao(String titulo, String texto, boolean fixa, String eventoFim) {
        Intent abrir = new Intent(this, MainActivity.class);
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (!fixa) abrir.putExtra(EXTRA_EVENTO, eventoFim != null ? eventoFim : "fim");
        int flagsPi = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flagsPi |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, fixa ? 0 : 1, abrir, flagsPi);
        String canalAtual = fixa ? CANAL : CANAL_FIM;
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, canalAtual)
                : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(titulo)
                .setContentText(texto)
                .setContentIntent(pi)
                .setOngoing(fixa)
                .setAutoCancel(!fixa)
                .setOnlyAlertOnce(fixa);
        if (!fixa) {
            b.setCategory(Notification.CATEGORY_ALARM)
                    .setPriority(Notification.PRIORITY_HIGH)
                    .setFullScreenIntent(pi, true);
        }
        return b.build();
    }

    private void iniciarVoz() {
        if (tts != null) return;
        try {
            tts = new TextToSpeech(getApplicationContext(), status -> {
                if (status == TextToSpeech.SUCCESS && tts != null) {
                    tts.setLanguage(Idioma.locale(this));
                    tts.setSpeechRate(0.95f);
                    ttsPronto = true;
                    if (falaPendente != null) {
                        falar(falaPendente);
                        falaPendente = null;
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void falar(String texto) {
        if (!ttsPronto || tts == null) {
            falaPendente = texto;
            return;
        }
        try {
            tts.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "cinema_" + SystemClock.elapsedRealtime());
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        if (instancia == this) instancia = null;
        handler.removeCallbacksAndMessages(null);
        BrilhoTela.soltarDoApp();
        if (contando) {
            // A criança voltou antes do fim: desconta os últimos segundos assistidos.
            contando = false;
            final int passou = segundosPassados();
            if (passou > 0) rede.execute(() -> enviarTick(passou));
        }
        rede.shutdown();
        if (!acabou) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_ACABOU);
        }
        try {
            if (tts != null) {
                tts.stop();
                tts.shutdown();
            }
        } catch (Exception ignored) {
        }
        tts = null;
        super.onDestroy();
    }
}

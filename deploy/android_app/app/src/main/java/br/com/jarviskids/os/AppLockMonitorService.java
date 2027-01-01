package br.com.jarviskids.os;

import android.app.AppOpsManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Process;
import android.os.SystemClock;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Serviço universal (Android 7–15, sem root) que protege com senha (PIN dos pais)
 * o acesso às Configurações do aparelho, lojas de apps (APKPure, Play Store, etc.)
 * e instalador de pacotes.
 *
 * Usa as APIs oficiais UsageStatsManager + SYSTEM_ALERT_WINDOW. Quando a criança
 * tenta abrir Configurações ou APKPure, abre imediatamente a PinLockActivity por cima
 * e envia alerta em tempo real para o app separado JARVIS Pais.
 */
public class AppLockMonitorService extends Service {

    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final String KEY_LOCK_ENABLED = "settings_pin_lock_enabled";
    private static final String CANAL = "jarvis_protecao_pais";
    private static final int NOTIF_ID = 4301;
    private static final long POLL_MS_ATIVO = 900L;
    private static final long POLL_MS_JARVIS = 2200L;
    // Com o serviço de Acessibilidade ligado, ele avisa NA HORA quando outro app abre (verificarEmBreve).
    // A conferência periódica é a rede de segurança para o que ele não vê: o tempo que acaba com o app
    // aberto, um aviso perdido, a volta pelos "apps abertos"
    private static final long POLL_MS_ATIVO_ACESSIBILIDADE = 2000L;
    private static final long POLL_MS_JARVIS_ACESSIBILIDADE = 8000L;
    // Com desenho ou app liberado em andamento, confere de novo antes de tirar a criança de lá
    private static final long CONFIRMA_SESSAO_MS = 500L;
    // Com a Acessibilidade ligada é ela quem age primeiro; o monitor só age se a tela proibida continuar lá
    private static final long CONFIRMA_COM_SERVICO_MS = 1500L;

    public static final Set<String> PACOTES_BLOQUEADOS = Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(
            // Configurações do Android e gerenciadores de sistema OEM
            "com.android.settings",
            "com.miui.securitycenter",
            "com.samsung.android.lool",
            "com.coloros.safecenter",
            "com.oplus.safecenter",
            "com.oneplus.security",
            "com.vivo.permissionmanager",
            "com.huawei.systemmanager",
            // Lojas de aplicativos (incluindo APKPure e Play Store)
            "com.apkpure.aegon",
            "com.android.vending",
            "com.xiaomi.mipicks",
            "com.sec.android.app.samsungapps",
            "cm.aptoide.pt",
            "com.uptodown",
            // Instaladores de pacotes (evita instalar/desinstalar apps sem os pais)
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.miui.packageinstaller",
            "com.miui.global.packageinstaller",
            "com.samsung.android.packageinstaller"
    )));

    private static final Set<String> PACOTES_SISTEMA_ESSENCIAIS = Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(
            "com.android.systemui",
            "com.android.incallui",
            "com.android.server.telecom",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.lbe.security.miui",
            "com.android.inputmethod.latin",
            "com.google.android.inputmethod.latin"
    )));

    /**
     * Telas de "ajuda" que aparecem POR CIMA de um app liberado enquanto a criança usa (ex.: Logic Like).
     * Antes só o pacote do app passava; qualquer uma destas tirava a criança do app e voltava para o Lumi.
     * Só valem enquanto há um app/desenho liberado agora (sessão ativa).
     */
    static final Set<String> PACOTES_AUXILIARES_DE_APPS = Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(
            // pedidos de permissão (microfone, câmera) e telas do Google dentro do app (conta, compras, jogos)
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.google.android.gms",
            "com.google.android.gsf",
            "com.google.android.play.games",
            // motor de páginas e de voz usados por dentro dos apps
            "com.google.android.webview",
            "com.android.webview",
            "com.google.android.tts",
            "com.samsung.SMT",
            // painéis de jogos que o celular abre sozinho por cima de apps de jogos/raciocínio
            "com.samsung.android.game.gametools",
            "com.samsung.android.game.gos",
            "com.samsung.android.game.gamehome",
            "com.xiaomi.joyose",
            "com.miui.gamebooster",
            "com.coloros.gamespaceui",
            "com.oplus.games",
            "com.huawei.gameassistant",
            "com.motorola.gamemode"
    )));

    /** Telas das Configurações que moram em outro app: continuar nelas não é "sair" depois do PIN. */
    private static final Set<String> PARTES_DAS_CONFIGURACOES = Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(
            "com.android.updater",
            "com.miui.powerkeeper",
            "com.xiaomi.account"
    )));

    private static volatile boolean rodando = false;
    private static volatile AppLockMonitorService instanciaAtiva = null;
    private static volatile long liberadoAteElapsedMs = 0L;
    private static volatile boolean usouAppProtegidoNaLiberacao = false;
    private static volatile long liberadoDesdeElapsedMs = 0L;
    // Liberação dada pela tela do PIN: vale só enquanto os pais estiverem nas Configurações/loja
    private static volatile boolean liberadoPorPin = false;
    private static volatile boolean viuAreaProtegidaAposPin = false;
    private static final long CARENCIA_PIN_MS = 4000L;
    // Tempo para os pais chegarem às Configurações na liberação por minutos (Painel ou link para fora)
    private static final long CARENCIA_LIBERACAO_MS = 4000L;
    // "Pausar Modo Empresarial" no menu dos pais: vale até voltarem para o Lumi ou apagarem a tela
    private static volatile boolean pausaDosPais = false;
    private static volatile boolean saiuDoLumiNaPausa = false;
    private static volatile Set<String> telasIniciais = Collections.emptySet();
    private static volatile long telasIniciaisLidasMs = 0L;
    private static volatile long ultimoBloqueioElapsedMs = 0L;
    private static volatile long ultimoAlertaRedeElapsedMs = 0L;
    private static volatile long ultimaChecagemTarefaMs = 0L;
    // App "sempre liberado" pelos pais: fica permitido (sem cronômetro) até a criança voltar para Lumi.
    private static volatile String pacoteSessaoLivre = "";
    private static volatile long sessaoLivreDesdeMs = 0L;
    private static volatile long abrindoAppAutorizadoAteMs = 0L;
    private static final long SESSAO_LIVRE_CARENCIA_MS = 6000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService rede = Executors.newSingleThreadExecutor();
    private String ultimoPacoteDetectado = "";
    private String ultimaClasseDetectada = "";
    private long ultimaConsultaMs = 0L;
    private String pacoteSuspeito = "";
    private long suspeitoDesdeMs = 0L;
    private volatile boolean telaLigada = true;
    private boolean screenReceiverRegistrado = false;

    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            String acao = intent.getAction();
            if (Intent.ACTION_SCREEN_OFF.equals(acao)) {
                // Tela apagada: zera polling para economizar bateria, retrava Configurações e encerra a pausa
                telaLigada = false;
                handler.removeCallbacksAndMessages(null);
                travarAgora();
                encerrarPausa();
            } else if (Intent.ACTION_SCREEN_ON.equals(acao)) {
                telaLigada = true;
                if (rodando) {
                    handler.removeCallbacksAndMessages(null);
                    handler.postDelayed(AppLockMonitorService.this::verificarPrimeiroPlano, 350L);
                }
            }
        }
    };

    public static boolean isRodando() {
        return rodando;
    }

    public static boolean isAtivo(Context ctx) {
        if (ctx == null) return false;
        SharedPreferences prefs = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_LOCK_ENABLED, true);
    }

    public static void setAtivo(Context ctx, boolean ativo) {
        if (ctx == null) return;
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_LOCK_ENABLED, ativo)
                .apply();
        garantirEstado(ctx);
    }

    public static boolean temPermissaoUso(Context ctx) {
        if (ctx == null) return false;
        try {
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
            } else {
                mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean temPermissaoSobrepor(Context ctx) {
        if (ctx == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            return Settings.canDrawOverlays(ctx);
        } catch (Exception e) {
            return false;
        }
    }

    /** Libera um app que os pais marcaram como "sempre liberado" até a criança voltar para Lumi. */
    public static void liberarSessaoApp(String pacote) {
        pacoteSessaoLivre = pacote == null ? "" : pacote.trim();
        sessaoLivreDesdeMs = SystemClock.elapsedRealtime();
        if (!pacoteSessaoLivre.isEmpty()) {
            marcarAberturaAutorizada();
            GuardaMiniPlayer.liberar(null); // app liberado pode tocar som
        }
    }

    public static void marcarAberturaAutorizada() {
        abrindoAppAutorizadoAteMs = SystemClock.elapsedRealtime() + 2500L;
    }

    public static boolean isAbrindoAppAutorizado() {
        return SystemClock.elapsedRealtime() < abrindoAppAutorizadoAteMs;
    }

    public static boolean temSessaoLivre() {
        return !pacoteSessaoLivre.isEmpty();
    }

    // Quais apps de desenho os pais deixaram (Painel > Desenhos). Padrão: os dois.
    private static volatile boolean youtubeLiberado = true;
    private static volatile boolean netflixLiberado = true;

    public static void definirServicosCinema(boolean youtube, boolean netflix) {
        youtubeLiberado = youtube;
        netflixLiberado = netflix;
    }

    // Liberação dividida: a criança não troca de app no meio da sessão
    private static volatile boolean soAppDaSessaoCinema = false;

    public static void definirSoAppDaSessaoCinema(boolean so) {
        soAppDaSessaoCinema = so;
    }

    public static boolean servicoCinemaLiberado(String pacote) {
        if ("com.netflix.mediaclient".equals(pacote)) return netflixLiberado;
        if ("com.google.android.apps.youtube.kids".equals(pacote)) return youtubeLiberado;
        return true;
    }

    /**
     * App que a criança pode usar neste momento no modo Kiosk: o desenho/app com cronômetro
     * do CinemaService ou o app "sempre liberado" aberto pelo Lumi.
     */
    public static boolean pacotePermitidoAgora(String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        if (CinemaService.isContando()) {
            String pkgLiberado = CinemaService.getPacoteAtual();
            if (pkgLiberado != null && pkgLiberado.equals(pkg)) return true;
            // Na hora do desenho a criança pode trocar entre YouTube Kids e Netflix, mas só os que os pais deixaram
            if (CinemaService.MODO_CINEMA.equals(CinemaService.getModoAtual())
                    && ("com.google.android.apps.youtube.kids".equals(pkg)
                    || "com.netflix.mediaclient".equals(pkg))) {
                // Dividir/alternar (Painel > Cinema): nesta sessão só vale o app escolhido
                if (soAppDaSessaoCinema) return pkg.equals(CinemaService.getPacoteAtual());
                return servicoCinemaLiberado(pkg);
            }
        }
        if (!pacoteSessaoLivre.isEmpty() && pacoteSessaoLivre.equals(pkg)) return true;
        // Durante um app/desenho liberado, as telas auxiliares (permissão, painel de jogos, voz) não tiram a criança do app
        return (CinemaService.isContando() || !pacoteSessaoLivre.isEmpty()) && PACOTES_AUXILIARES_DE_APPS.contains(pkg);
    }

    /** A criança voltou para o Lumi: a sessão do app sempre liberado termina (depois da carência de abertura). */
    public static void voltouAoLumi() {
        if (!pacoteSessaoLivre.isEmpty()
                && (SystemClock.elapsedRealtime() - sessaoLivreDesdeMs) > SESSAO_LIVRE_CARENCIA_MS) {
            pacoteSessaoLivre = "";
        }
    }

    public static boolean ehPacoteSistemaEssencial(String pkg) {
        return pkg != null && PACOTES_SISTEMA_ESSENCIAIS.contains(pkg);
    }

    /** Teclado, barras e telas do próprio Android não contam como "outro app". Regra dos dois serviços. */
    static boolean ehSistemaOuTeclado(Context ctx, String pkg) {
        if (pkg == null || pkg.isEmpty()) return true;
        if ("android".equals(pkg) || pkg.startsWith("com.android.systemui")) return true;
        if (ehPacoteSistemaEssencial(pkg)) return true;
        String l = pkg.toLowerCase(Locale.ROOT);
        if (l.contains("inputmethod") || l.contains("keyboard") || l.contains("honeyboard")) return true;
        try {
            String ime = Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
            if (ime != null && ime.startsWith(pkg + "/")) return true;
        } catch (Exception ignored) {
        }
        // Telas do Google usadas por dentro dos apps liberados (conta, Chromecast, compras do app)
        return "com.google.android.gms".equals(pkg) || "com.google.android.gsf".equals(pkg);
    }

    /** Tela inicial do celular (é ela também que desenha os "apps abertos" no Android 10+). */
    static boolean ehTelaInicial(Context ctx, String pkg) {
        if (pkg == null || pkg.isEmpty() || pkg.equals(ctx.getPackageName())) return false;
        long agora = SystemClock.elapsedRealtime();
        if (telasIniciais.isEmpty() || agora - telasIniciaisLidasMs > 60000L) {
            try {
                Intent home = new Intent(Intent.ACTION_MAIN);
                home.addCategory(Intent.CATEGORY_HOME);
                Set<String> novas = new HashSet<String>();
                for (ResolveInfo ri : ctx.getPackageManager().queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)) {
                    if (ri.activityInfo != null && ri.activityInfo.packageName != null) novas.add(ri.activityInfo.packageName);
                }
                novas.remove(ctx.getPackageName());
                // Settings "FallbackHome" aparece só no boot; não é tela inicial de verdade
                novas.remove("com.android.settings");
                telasIniciais = novas;
                telasIniciaisLidasMs = agora;
            } catch (Exception ignored) {
            }
        }
        return telasIniciais.contains(pkg);
    }

    /** Aparece na lista de apps do celular? (Telas internas das Configurações não têm ícone.) */
    private static boolean temIcone(Context ctx, String pkg) {
        try {
            return ctx.getPackageManager().getLaunchIntentForPackage(pkg) != null;
        } catch (Exception e) {
            return true;
        }
    }

    public static void pausarPelosPais() {
        pausaDosPais = true;
        saiuDoLumiNaPausa = false;
    }

    public static boolean pausadoPelosPais() {
        return pausaDosPais;
    }

    public static void encerrarPausa() {
        pausaDosPais = false;
        saiuDoLumiNaPausa = false;
    }

    /** O Lumi saiu da tela (MainActivity.onStop). */
    public static void aoSairDoLumi() {
        if (pausaDosPais) saiuDoLumiNaPausa = true;
    }

    /** O Lumi voltou para a tela (MainActivity.onResume): se os pais tinham saído, a pausa termina. */
    public static void aoVoltarAoLumi() {
        if (saiuDoLumiNaPausa) encerrarPausa();
    }

    public static boolean temSessaoLivreAtiva() {
        return !pacoteSessaoLivre.isEmpty();
    }

    public static boolean isLiberadoTemporariamente() {
        return SystemClock.elapsedRealtime() < liberadoAteElapsedMs;
    }

    /** A liberação em vigor veio de um PIN certo (não de um botão do Painel). */
    public static boolean isLiberadoPorPin() {
        return liberadoPorPin && isLiberadoTemporariamente();
    }

    /** A tela do PIN saiu da frente: a próxima tela protegida pede o PIN de novo na hora. */
    public static void pinSaiuDaTela() {
        ultimoBloqueioElapsedMs = 0L;
    }

    public static void verificarEmBreve(long atrasoMs) {
        AppLockMonitorService inst = instanciaAtiva;
        if (inst != null && rodando && inst.telaLigada) {
            inst.handler.removeCallbacksAndMessages(null);
            inst.handler.postDelayed(inst::verificarPrimeiroPlano, Math.max(120L, atrasoMs));
        }
    }

    static boolean isModoKioskAtivo(Context ctx) {
        if (ctx == null) return false;
        SharedPreferences prefs = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        return "kiosk".equals(prefs.getString("app_mode", "kiosk"));
    }

    public static void liberarTemporariamente(long duracaoMs) {
        liberadoDesdeElapsedMs = SystemClock.elapsedRealtime();
        liberadoAteElapsedMs = liberadoDesdeElapsedMs + Math.max(10000L, duracaoMs);
        usouAppProtegidoNaLiberacao = false;
        liberadoPorPin = false;
        viuAreaProtegidaAposPin = false;
    }

    /** PIN certo na tela do PIN: vale só enquanto os pais estiverem nas Configurações/loja (no máximo duracaoMs). */
    public static void liberarComPin(long duracaoMs) {
        liberarTemporariamente(duracaoMs);
        liberadoPorPin = true;
        marcarUsoEmManutencao();
    }

    public static void marcarUsoEmManutencao() {
        usouAppProtegidoNaLiberacao = true;
    }

    public static void travarAgora() {
        liberadoAteElapsedMs = 0L;
        usouAppProtegidoNaLiberacao = false;
        liberadoPorPin = false;
    }

    /** Retrava imediatamente assim que os pais saem das Configurações/APKPure e voltam ao JARVIS. */
    public static void resetarSeRetornouDeManutencao() {
        if (usouAppProtegidoNaLiberacao) {
            travarAgora();
        }
    }

    /**
     * O serviço de Acessibilidade viu uma tela nova NA HORA em que ela abriu.
     * Configurações/lojas pedem o PIN daqui mesmo: o Android deixa a Acessibilidade abrir a tela do PIN
     * por cima, enquanto este serviço, sozinho, precisa de "Acesso de uso" e (Android 10+) de "Sobrepor apps"
     * — e no Android 15 nem isso basta. Sem isso, as Configurações abriam sem pedir o PIN.
     */
    public static void acessibilidadeViuTela(Context ctx, String pkg, String classe) {
        if (ctx == null || pkg == null || pkg.isEmpty() || !isAtivo(ctx)) return;
        long agora = SystemClock.elapsedRealtime();
        if (agora < liberadoAteElapsedMs) {
            observarDuranteLiberacao(ctx, pkg, classe);
            return;
        }
        if (!PACOTES_BLOQUEADOS.contains(pkg) || PinLockActivity.isVisivel()) return;
        if ((agora - ultimoBloqueioElapsedMs) < 1200L) return;
        ultimoBloqueioElapsedMs = agora;
        CinemaService.anotarMotivoDaVolta(pkg);
        try {
            Intent i = new Intent(ctx, PinLockActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            i.putExtra(PinLockActivity.EXTRA_PACOTE, pkg);
            ctx.startActivity(i);
        } catch (Exception ignored) {
        }
        LumiKioskAccessibilityService.conferirTelaDoPin();
        AppLockMonitorService inst = instanciaAtiva;
        if (inst != null && rodando) inst.notificarTentativaAosPais(pkg);
    }

    /**
     * Com a trava liberada: os pais saíram da área liberada? Então o PIN volta a valer. Regra dos dois serviços.
     * Depois do PIN, sair é ir para o Lumi, a tela inicial, os apps abertos ou qualquer outro app com ícone.
     */
    private static void observarDuranteLiberacao(Context ctx, String pkg, String classe) {
        if (pkg == null || pkg.isEmpty() || ehSistemaOuTeclado(ctx, pkg)) return;
        boolean noLumi = pkg.equals(ctx.getPackageName());
        if (noLumi && classe != null && classe.endsWith("PinLockActivity")) return;
        if (PACOTES_BLOQUEADOS.contains(pkg) || PARTES_DAS_CONFIGURACOES.contains(pkg)) {
            usouAppProtegidoNaLiberacao = true;
            viuAreaProtegidaAposPin = true;
            return;
        }
        long passou = SystemClock.elapsedRealtime() - liberadoDesdeElapsedMs;
        boolean lumiOuInicio = noLumi || ehTelaInicial(ctx, pkg);
        if (liberadoPorPin) {
            if ((lumiOuInicio || temIcone(ctx, pkg)) && (viuAreaProtegidaAposPin || passou > CARENCIA_PIN_MS)) {
                travarAgora();
            }
        } else if (usouAppProtegidoNaLiberacao && lumiOuInicio && passou > CARENCIA_LIBERACAO_MS) {
            travarAgora();
        }
    }

    /**
     * Verdade sobre a trava (para o Painel não dizer "ativa" quando o PIN não vai aparecer).
     * Com a Acessibilidade ligada sempre funciona; sem ela, depende das permissões e da versão do Android.
     */
    public static boolean protegeDeVerdade(Context ctx) {
        if (ctx == null || !isAtivo(ctx)) return false;
        if (LumiKioskAccessibilityService.isConectado()) return true;
        if (!temPermissaoUso(ctx)) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true;
        // Android 10 a 14: abrir a tela do PIN em segundo plano exige "Sobrepor apps".
        // Android 15+: só "Sobrepor apps" não basta mais; precisa da Acessibilidade.
        return temPermissaoSobrepor(ctx) && Build.VERSION.SDK_INT < 35;
    }

    public static int tempoRestanteLiberacaoSeg() {
        long rem = liberadoAteElapsedMs - SystemClock.elapsedRealtime();
        return rem > 0 ? (int) (rem / 1000L) : 0;
    }

    public static void garantirEstado(Context ctx) {
        if (ctx == null) return;
        boolean deveRodar = isAtivo(ctx) && temPermissaoUso(ctx);
        Intent i = new Intent(ctx, AppLockMonitorService.class);
        if (deveRodar) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ctx.startForegroundService(i);
                } else {
                    ctx.startService(i);
                }
            } catch (Exception ignored) {
            }
        } else if (rodando) {
            try {
                ctx.stopService(i);
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                telaLigada = Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH
                        ? pm.isInteractive()
                        : pm.isScreenOn();
            }
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_SCREEN_OFF);
            f.addAction(Intent.ACTION_SCREEN_ON);
            registerReceiver(screenReceiver, f);
            screenReceiverRegistrado = true;
        } catch (Exception ignored) {
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!isAtivo(this) || !temPermissaoUso(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        criarCanal();
        Notification n = montarNotificacao();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, n);
        }
        rodando = true;
        instanciaAtiva = this;
        handler.removeCallbacksAndMessages(null);
        if (telaLigada) {
            handler.postDelayed(this::verificarPrimeiroPlano, POLL_MS_ATIVO);
        }
        return START_STICKY;
    }

    private void verificarPrimeiroPlano() {
        if (!rodando || !telaLigada) return;
        long proximoIntervalo = POLL_MS_ATIVO;
        try {
            if (!isAtivo(this) || !temPermissaoUso(this)) {
                stopSelf();
                return;
            }
            long agora = SystemClock.elapsedRealtime();
            // Olha desde a última conferência: nenhuma troca de tela passa entre uma conferência e outra
            long janela = ultimaConsultaMs == 0L ? 10000L
                    : Math.min(600000L, Math.max(5000L, agora - ultimaConsultaMs + 2000L));
            String[] tela = ultimaTela(this, janela);
            ultimaConsultaMs = agora;
            if (tela != null) {
                ultimoPacoteDetectado = tela[0];
                ultimaClasseDetectada = tela[1];
                BrilhoTela.appNaFrente(this, tela[0]);
            }
            boolean noJarvis = getPackageName().equals(ultimoPacoteDetectado);
            if (noJarvis) pacoteSuspeito = "";
            verificarTarefaSobreApps(agora, noJarvis);
            boolean acess = LumiKioskAccessibilityService.isConectado();
            if (acess) proximoIntervalo = POLL_MS_ATIVO_ACESSIBILIDADE;
            if (noJarvis) {
                proximoIntervalo = acess ? POLL_MS_JARVIS_ACESSIBILIDADE : POLL_MS_JARVIS;
                // Voltou para Lumi depois de usar o app sempre liberado: a sessão acaba
                // (a carência evita encerrar enquanto o app ainda está abrindo)
                voltouAoLumi();
            }

            if (agora < liberadoAteElapsedMs) {
                observarDuranteLiberacao(this, ultimoPacoteDetectado, ultimaClasseDetectada);
                if (agora < liberadoAteElapsedMs) {
                    handler.postDelayed(this::verificarPrimeiroPlano, liberadoPorPin ? POLL_MS_ATIVO : POLL_MS_JARVIS);
                    return;
                }
                // saiu da área liberada: segue a conferência normal agora mesmo
            }

            if (PACOTES_BLOQUEADOS.contains(ultimoPacoteDetectado)
                    && !PinLockActivity.isVisivel()
                    && (agora - ultimoBloqueioElapsedMs) > 1500L) {
                ultimoBloqueioElapsedMs = agora;
                CinemaService.anotarMotivoDaVolta(ultimoPacoteDetectado);
                abrirTelaPin(ultimoPacoteDetectado);
                LumiKioskAccessibilityService.conferirTelaDoPin();
                notificarTentativaAosPais(ultimoPacoteDetectado);
            } else if (!noJarvis
                    && !ultimoPacoteDetectado.isEmpty()
                    && !PinLockActivity.isVisivel()
                    && !MainActivity.isKioskPausado()
                    && isModoKioskAtivo(this)
                    && !ehSistemaOuTeclado(this, ultimoPacoteDetectado)) {
                // No modo Kiosk, só permite sair se for o app/desenho liberado agora (cronômetro ou sempre liberado)
                if (!pacotePermitidoAgora(ultimoPacoteDetectado)) {
                    boolean emSessao = CinemaService.isContando() || !pacoteSessaoLivre.isEmpty();
                    // Uma tela que pisca e some sozinha não encerra o desenho; e a Acessibilidade age primeiro
                    long confirma = acess ? CONFIRMA_COM_SERVICO_MS : (emSessao ? CONFIRMA_SESSAO_MS : 0L);
                    if (confirma > 0L && !ultimoPacoteDetectado.equals(pacoteSuspeito)) {
                        pacoteSuspeito = ultimoPacoteDetectado;
                        suspeitoDesdeMs = agora;
                        proximoIntervalo = confirma;
                    } else if (confirma > 0L && agora - suspeitoDesdeMs < confirma) {
                        proximoIntervalo = confirma - (agora - suspeitoDesdeMs);
                    } else if ((agora - ultimoBloqueioElapsedMs) > 650L) {
                        pacoteSuspeito = "";
                        ultimoBloqueioElapsedMs = agora;
                        trazerLumiParaFrente(ultimoPacoteDetectado);
                    }
                } else {
                    pacoteSuspeito = "";
                }
            }
        } catch (Exception ignored) {
        }
        if (rodando && telaLigada) {
            handler.postDelayed(this::verificarPrimeiroPlano, proximoIntervalo);
        }
    }

    /**
     * Mantém as tarefas dos pais visíveis ACIMA DE QUALQUER APP ABERTO (YouTube Kids, Netflix, jogos).
     * Roda em background no máximo a cada 5s e apenas com a tela ligada (zero consumo em standby).
     */
    private void verificarTarefaSobreApps(final long agoraElapsed, final boolean noJarvis) {
        if ((agoraElapsed - ultimaChecagemTarefaMs) < 3000L) return;
        ultimaChecagemTarefaMs = agoraElapsed;
        rede.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL("http://127.0.0.1:8000/api/android/tarefa_ativa");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(1000);
                conn.setReadTimeout(1200);
                if (conn.getResponseCode() != 200) return;
                java.io.InputStream is = conn.getInputStream();
                java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[512];
                int n;
                while ((n = is.read(buf)) > 0) baos.write(buf, 0, n);
                is.close();
                JSONObject j = new JSONObject(baos.toString("UTF-8"));
                boolean telaPausada = j.optBoolean("tela_pausada", false);
                if (telaPausada) {
                    if (!noJarvis && !MainActivity.isEmPrimeiroPlano() && !PinLockActivity.isVisivel()) {
                        String msgPausa = j.optString("mensagem_pausa", "");
                        OverlayAlertaHelper.mostrarPausaTelaAcimaDeTudo(AppLockMonitorService.this, msgPausa);
                        trazerLumiParaFrente(ultimoPacoteDetectado);
                    } else {
                        OverlayAlertaHelper.fecharPausaTela();
                    }
                } else {
                    OverlayAlertaHelper.fecharPausaTela();
                }
                boolean ativa = j.optBoolean("ativa", false);
                if (!ativa) {
                    OverlayAlertaHelper.fecharTarefaPersistente();
                    return;
                }
                boolean trava = j.optBoolean("trava_tela", false);
                if (noJarvis || MainActivity.isEmPrimeiroPlano()) {
                    // Dentro do próprio Lumi a tarefa já aparece na tela (a que trava, em tela cheia);
                    // o aviso por cima é só para quando outro app está na frente
                    OverlayAlertaHelper.fecharTarefaPersistente();
                    return;
                }
                String chave = j.optString("id", "") + ":" + (trava ? "1" : "0");
                String titulo = j.optString("titulo", "Tarefa dos Pais");
                String desc = j.optString("descricao", "");
                if (desc.isEmpty()) {
                    desc = trava
                            ? "Conclua esta tarefa e peça para papai ou mamãe liberar!"
                            : "Você tem uma tarefa esperando no Nobi!";
                }
                OverlayAlertaHelper.mostrarTarefaPersistente(
                        AppLockMonitorService.this, chave, titulo, desc, trava);
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void trazerLumiParaFrente(String pacoteBloqueado) {
        CinemaService.anotarMotivoDaVolta(pacoteBloqueado);
        OverlayAlertaHelper.mostrarBloqueioAppAcimaDeTudo(this, nomeAmigavelPacote(pacoteBloqueado));
        try {
            Intent voltar = new Intent(this, MainActivity.class);
            voltar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(voltar);
            if (pacoteBloqueado != null && !pacoteBloqueado.isEmpty()
                    && !ehTelaInicial(this, pacoteBloqueado)) {
                CinemaService.encerrarAppEmSegundoPlano(this, pacoteBloqueado);
            }
        } catch (Exception ignored) {
        }
        LumiKioskAccessibilityService.conferirSaida();
    }

    /** Último app que veio para a frente no último minuto ("" se nenhum ou sem "Acesso ao uso"). */
    static String ultimoAppNaFrente(Context ctx) {
        String[] tela = ultimaTela(ctx, 60000L);
        return tela == null ? "" : tela[0];
    }

    /** "Acabar o desenho" dos pais: fecha também o app "sempre liberado", a pausa e a liberação por PIN. */
    static void encerrarSessoesPelosPais() {
        pacoteSessaoLivre = "";
        encerrarPausa();
        travarAgora();
    }

    /** Pacote da tela de verdade que veio para a frente agora há pouco ("" se nenhuma ou sem "Acesso ao uso"). */
    static String appQueAcabouDeAbrir(Context ctx) {
        String[] tela = ultimaTela(ctx, 5000L);
        return tela == null ? "" : tela[0];
    }

    /** Última tela de verdade que veio para a frente na janela: {pacote, classe}; null se nenhuma. */
    private static String[] ultimaTela(Context ctx, long janelaMs) {
        try {
            UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) return null;
            long fim = System.currentTimeMillis();
            UsageEvents events = usm.queryEvents(fim - janelaMs, fim);
            if (events == null) return null;
            UsageEvents.Event ev = new UsageEvents.Event();
            String[] ultima = null;
            while (events.hasNextEvent()) {
                events.getNextEvent(ev);
                int tipo = ev.getEventType();
                if (tipo == UsageEvents.Event.MOVE_TO_FOREGROUND || tipo == 1) {
                    if (ev.getPackageName() != null) {
                        ultima = new String[]{ev.getPackageName(), ev.getClassName() == null ? "" : ev.getClassName()};
                    }
                }
            }
            return ultima;
        } catch (Exception e) {
            return null;
        }
    }

    private void abrirTelaPin(String pacoteBloqueado) {
        try {
            Intent i = new Intent(this, PinLockActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            i.putExtra(PinLockActivity.EXTRA_PACOTE, pacoteBloqueado);
            startActivity(i);
        } catch (Exception ignored) {
        }
    }

    public static String nomeAmigavelPacote(String pacote) {
        if (pacote == null) return "Área protegida";
        if ("nobi:midia".equals(pacote)) return "Microfone e Câmera";
        if ("nobi:assistente".equals(pacote)) return "Configuração inicial";
        if (pacote.contains("settings")) return "Configurações do aparelho";
        if (pacote.contains("apkpure")) return "APKPure (Loja de Apps)";
        if (pacote.contains("vending")) return "Play Store";
        if (pacote.contains("packageinstaller")) return "Instalador de Aplicativos";
        if (pacote.contains("securitycenter")) return "Segurança / Gerenciador de Apps";
        return pacote;
    }

    private void notificarTentativaAosPais(final String pacote) {
        long agora = SystemClock.elapsedRealtime();
        if (agora - ultimoAlertaRedeElapsedMs < 30000L) {
            return;
        }
        ultimoAlertaRedeElapsedMs = agora;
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
                body.put("tipo", "TENTATIVA_CONFIG");
                body.put("titulo", "🔒 Acesso bloqueado com senha!");
                body.put("mensagem", "Tentativa de abrir " + nomeAmigavelPacote(pacote) + " bloqueada pelo PIN dos pais.");
                body.put("aba_destino", "midia");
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
            if (nm != null && nm.getNotificationChannel(CANAL) == null) {
                NotificationChannel c = new NotificationChannel(CANAL, "Proteção Infantil Nobi", NotificationManager.IMPORTANCE_LOW);
                c.setDescription("Protege Configurações do aparelho e lojas de apps com a senha dos pais");
                c.setSound(null, null);
                nm.createNotificationChannel(c);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private Notification montarNotificacao() {
        Intent abrir = new Intent(this, MainActivity.class);
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flagsPi = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flagsPi |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 7, abrir, flagsPi);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CANAL)
                : new Notification.Builder(this);
        return b.setSmallIcon(android.R.drawable.ic_lock_lock)
                .setContentTitle(Idioma.t(this, "🛡️ Proteção Nobi ativa", "🛡️ Nobi protection on", "🛡️ Protección Nobi activa"))
                .setContentText(Idioma.t(this, "Configurações e lojas protegidas com PIN dos pais",
                        "Settings and stores protected with the parents' PIN", "Ajustes y tiendas protegidos con el PIN de los padres"))
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
    }

    @Override
    public void onDestroy() {
        rodando = false;
        handler.removeCallbacksAndMessages(null);
        if (screenReceiverRegistrado) {
            try { unregisterReceiver(screenReceiver); } catch (Exception ignored) {}
            screenReceiverRegistrado = false;
        }
        rede.shutdown();
        super.onDestroy();
    }
}

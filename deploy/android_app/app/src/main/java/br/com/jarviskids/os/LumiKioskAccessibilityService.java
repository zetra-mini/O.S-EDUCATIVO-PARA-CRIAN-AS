package br.com.jarviskids.os;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.accessibility.AccessibilityEvent;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Trava instantânea do modo Kiosk (sem root e sem Device Owner).
 *
 * O AppLockMonitorService consulta o app em primeiro plano a cada ~1 s; nesse intervalo a criança
 * conseguia usar o botão de "telas abertas" (Recentes) para pular de um app liberado para qualquer
 * outro. Este serviço de acessibilidade recebe cada troca de tela na hora em que ela acontece:
 *
 *  - Recentes aberto  -> fecha na hora com a ação "voltar" do sistema (volta para o app que estava aberto,
 *                        sem atrapalhar o desenho ou o app liberado pelos pais).
 *  - Tela inicial do celular (Home) -> volta para o Lumi.
 *  - App que não está liberado agora -> volta para o Lumi e fecha o app.
 *  - Janela por cima (aviso rápido, balão, barra lateral de jogos/vídeo) -> não conta como troca de tela.
 *  - O Android não deixou o Lumi voltar (comum na MIUI) -> vai para a tela inicial: o app sai da frente.
 *
 * Configurações/lojas: abre a tela de PIN dos pais na hora (AppLockMonitorService.acessibilidadeViuTela),
 * com ou sem o modo Kiosk.
 *
 * Não age quando o Kiosk está pausado pelos pais, na manutenção de 5 min, na tela de PIN,
 * na barra de notificações/Wi-Fi nem no teclado.
 */
public class LumiKioskAccessibilityService extends AccessibilityService {

    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final long CARENCIA_ABERTURA_MS = 1600L;
    private static final long CONFERE_RECENTES_MS = 380L;
    // Com desenho ou app liberado em andamento, uma tela que pisca e some sozinha não encerra nada
    private static final long CONFIRMA_SESSAO_MS = 500L;
    // Depois de pedir para o Lumi voltar (ou abrir o PIN), confere se o Android obedeceu
    private static final long CONFERE_SAIDA_MS = 1200L; // folga para celular lento abrir o Lumi
    private static final long CONFERE_PIN_MS = 1800L;
    // Janelas que o próprio celular desenha por cima dos apps (barra lateral, "Turbo para jogos", bola de atalhos)
    private static final Set<String> JANELAS_DO_CELULAR = Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(
            "com.miui.securitycenter",
            "com.miui.touchassistant"
    )));

    private static volatile boolean conectado = false;
    private static volatile LumiKioskAccessibilityService instancia = null;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private String pacoteAtual = "";
    private String classeAtual = "";
    private String pacoteAnterior = "";
    private long ultimaAcaoMs = 0L;
    private boolean avisoTelaRegistrado = false;

    private final BroadcastReceiver telaApagada = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || !Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) return;
            // Tela apagada: o PIN volta a valer e a pausa dos pais acaba (mesmo sem o "Acesso ao uso")
            AppLockMonitorService.travarAgora();
            AppLockMonitorService.encerrarPausa();
        }
    };

    // Se o app que devia ter saído continua na frente, vai para a tela inicial (o Android sempre deixa)
    private final Runnable confereSaida = () -> {
        if (!kioskAtivo() || MainActivity.isEmPrimeiroPlano()) return;
        String pkg = pacoteAtual;
        if (pkg.equals(getPackageName()) || AppLockMonitorService.ehSistemaOuTeclado(this, pkg)
                || AppLockMonitorService.pacotePermitidoAgora(pkg)) return;
        if (AppLockMonitorService.ehTelaInicial(this, pkg)) {
            // Parou na tela inicial e o Lumi não veio: pede de novo, conferindo (mandar Início de novo só piscaria)
            VoltaAoLumi.garantir(this);
            return;
        }
        performGlobalAction(GLOBAL_ACTION_HOME);
    };

    // O Android barrou a tela do PIN: tira a criança das Configurações/loja
    private final Runnable confereTelaDoPin = () -> {
        if (PinLockActivity.isVisivel() || AppLockMonitorService.isLiberadoTemporariamente()) return;
        if (AppLockMonitorService.PACOTES_BLOQUEADOS.contains(pacoteAtual)) performGlobalAction(GLOBAL_ACTION_HOME);
    };

    public static boolean isConectado() {
        return conectado;
    }

    /** Botão Início do Android apertado pelo próprio Lumi (o Android sempre obedece). */
    static boolean irParaInicio() {
        LumiKioskAccessibilityService s = instancia;
        return s != null && s.performGlobalAction(GLOBAL_ACTION_HOME);
    }

    /** Pacote da tela que está na frente ("" sem este serviço). */
    static String pacoteNaFrente() {
        LumiKioskAccessibilityService s = instancia;
        return s == null ? "" : s.pacoteAtual;
    }

    /** Chamado depois de pedir para o Lumi voltar (por aqui, pelo monitor ou quando o tempo acaba). */
    public static void conferirSaida() {
        LumiKioskAccessibilityService s = instancia;
        if (s != null) s.handler.postDelayed(s.confereSaida, CONFERE_SAIDA_MS);
    }

    /** Chamado depois de abrir a tela do PIN. */
    public static void conferirTelaDoPin() {
        LumiKioskAccessibilityService s = instancia;
        if (s != null) s.handler.postDelayed(s.confereTelaDoPin, CONFERE_PIN_MS);
    }

    /** Verdadeiro quando o serviço está ligado nas Configurações de Acessibilidade. */
    public static boolean isHabilitado(Context ctx) {
        if (ctx == null) return false;
        try {
            String lista = Settings.Secure.getString(ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (TextUtils.isEmpty(lista)) return false;
            ComponentName eu = new ComponentName(ctx, LumiKioskAccessibilityService.class);
            String completo = eu.flattenToString();
            String curto = eu.flattenToShortString();
            for (String item : lista.split(":")) {
                if (item.equalsIgnoreCase(completo) || item.equalsIgnoreCase(curto)) return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        conectado = true;
        instancia = this;
        try {
            registerReceiver(telaApagada, new IntentFilter(Intent.ACTION_SCREEN_OFF));
            avisoTelaRegistrado = true;
        } catch (Exception ignored) {
        }
    }

    @Override
    public boolean onUnbind(Intent intent) {
        desligar();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        desligar();
        super.onDestroy();
    }

    private void desligar() {
        conectado = false;
        instancia = null;
        handler.removeCallbacksAndMessages(null);
        if (avisoTelaRegistrado) {
            try { unregisterReceiver(telaApagada); } catch (Exception ignored) {}
            avisoTelaRegistrado = false;
        }
    }

    @Override
    public void onInterrupt() {
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence p = event.getPackageName();
        if (p == null) return;
        String pkg = p.toString();
        CharSequence c = event.getClassName();
        String cls = c == null ? "" : c.toString();

        if (ehSoJanelaPorCima(pkg, cls)) {
            // Se forem mesmo as Configurações ou uma loja, o monitor confere já pelo "Acesso de uso"
            if (AppLockMonitorService.PACOTES_BLOQUEADOS.contains(pkg)) AppLockMonitorService.verificarEmBreve(300L);
            return;
        }
        if (!pkg.equals(pacoteAtual)) {
            pacoteAnterior = pacoteAtual;
            AppLockMonitorService.verificarEmBreve(500L); // o monitor confere junto (rede de segurança)
        }
        pacoteAtual = pkg;
        classeAtual = cls;
        // Só a tela principal do Lumi conta (avisos flutuantes do Lumi aparecem por cima do app liberado)
        if (pkg.equals(getPackageName()) && cls.endsWith(".MainActivity")) AppLockMonitorService.voltouAoLumi();

        // Configurações / lojas: pede o PIN NA HORA (mesmo fora do modo kiosk). A Acessibilidade consegue abrir
        // a tela do PIN por cima em qualquer Android; o monitor sozinho depende de permissões que podem faltar.
        boolean voltouAoLumiOuInicio = (pkg.equals(getPackageName()) && cls.endsWith(".MainActivity"))
                || AppLockMonitorService.ehTelaInicial(this, pkg);
        AppLockMonitorService.acessibilidadeViuTela(this, pkg, cls);
        if (voltouAoLumiOuInicio || AndroidBridge.PKG_NETFLIX.equals(pkg)) BrilhoTela.appNaFrente(this, pkg);
        if (AppLockMonitorService.PACOTES_BLOQUEADOS.contains(pkg)) AppLockMonitorService.verificarEmBreve(120L);

        if (!kioskAtivo()) return;
        avaliar(pkg, cls, false);
    }

    private void avaliar(String pkg, String cls, boolean reconferencia) {
        String eu = getPackageName();
        if (pkg.equals(eu)) return;
        // Configurações, lojas e instalador: a tela de PIN do AppLockMonitorService cuida disso
        if (AppLockMonitorService.PACOTES_BLOQUEADOS.contains(pkg)) return;

        if (ehRecentes(pkg, cls)) {
            fecharRecentes();
            return;
        }
        if (AppLockMonitorService.ehTelaInicial(this, pkg)) {
            voltarAoLumi(null);
            return;
        }
        if (AppLockMonitorService.ehSistemaOuTeclado(this, pkg)) return;
        if (AppLockMonitorService.pacotePermitidoAgora(pkg)) return;

        // Acabou de sair do Lumi para este app: o cronômetro do desenho/app pode estar
        // começando agora (o serviço inicia uma fração de segundo depois). Confere de novo antes de agir.
        // No meio de um desenho, também confere de novo: só volta se a outra tela continuar na frente.
        boolean saindoDoLumi = eu.equals(pacoteAnterior);
        boolean emSessao = CinemaService.isContando() || AppLockMonitorService.temSessaoLivre();
        if (!reconferencia && (saindoDoLumi || emSessao)) {
            final String alvo = pkg;
            handler.postDelayed(() -> {
                if (kioskAtivo() && alvo.equals(pacoteAtual)) avaliar(alvo, classeAtual, true);
            }, saindoDoLumi ? CARENCIA_ABERTURA_MS : CONFIRMA_SESSAO_MS);
            return;
        }
        voltarAoLumi(pkg);
    }

    private boolean kioskAtivo() {
        try {
            SharedPreferences prefs = getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            if (!"kiosk".equals(prefs.getString("app_mode", "kiosk"))) return false;
        } catch (Exception e) {
            return false;
        }
        return !MainActivity.isKioskPausado()
                && !AppLockMonitorService.isLiberadoTemporariamente()
                && !PinLockActivity.isVisivel();
    }

    /**
     * Janela por cima não é troca de tela: aviso rápido, balão, barra lateral ou "Turbo para jogos" da MIUI
     * aparecem sobre o desenho sem tirar a criança dele. A tela inicial e a de Recentes ficam de fora: nelas,
     * qualquer janela vale. Atenção: ao voltar pelos "apps abertos", alguns apps avisam com um nome genérico —
     * um app com ícone no celular só é ignorado se o "Acesso ao uso" disser que ele não veio para a frente.
     */
    private boolean ehSoJanelaPorCima(String pkg, String cls) {
        if (cls.isEmpty() || ehRecentesPorClasse(cls) || AppLockMonitorService.ehTelaInicial(this, pkg)) return false;
        PackageManager pm = getPackageManager();
        try {
            pm.getActivityInfo(new ComponentName(pkg, cls), 0);
            return false;
        } catch (PackageManager.NameNotFoundException naoEhTela) {
            if (pkg.equals(getPackageName()) || AppLockMonitorService.ehSistemaOuTeclado(this, pkg)
                    || JANELAS_DO_CELULAR.contains(pkg) || AppLockMonitorService.PACOTES_AUXILIARES_DE_APPS.contains(pkg)) {
                return true;
            }
            try {
                pm.getPackageInfo(pkg, 0);
                if (pm.getLaunchIntentForPackage(pkg) == null) return true; // sem ícone: não é app que a criança abre
            } catch (PackageManager.NameNotFoundException escondido) {
                // o Android não deixa ver o app: segue para a conferência abaixo (na dúvida, vale como tela)
            }
            // O "Acesso ao uso" só registra telas de verdade. Sem ele não dá para saber: vale como tela
            if (!AppLockMonitorService.temPermissaoUso(this)
                    || pkg.equals(AppLockMonitorService.appQueAcabouDeAbrir(this))) return false;
            AppLockMonitorService.verificarEmBreve(600L); // por garantia, o monitor confere de novo
            return true;
        }
    }

    private boolean ehRecentes(String pkg, String cls) {
        String c = cls.toLowerCase(Locale.ROOT);
        if (c.contains("recents") || c.contains("recenttask") || c.contains("overview")) return true;
        // Android 10+ (Quickstep): Recentes é desenhado pela própria tela inicial do celular
        // Vindo do Lumi também: "voltar" não faz nada na tela inicial, mas fecha os apps abertos num celular
        // que não deixa o Lumi se abrir sozinho
        return AppLockMonitorService.ehTelaInicial(this, pkg)
                && !pacoteAnterior.isEmpty() && !AppLockMonitorService.ehTelaInicial(this, pacoteAnterior)
                && !AppLockMonitorService.ehSistemaOuTeclado(this, pacoteAnterior);
    }

    private void fecharRecentes() {
        long agora = SystemClock.elapsedRealtime();
        if (agora - ultimaAcaoMs < 250L) return;
        ultimaAcaoMs = agora;
        // "Voltar" fecha Recentes e devolve a criança ao app que estava aberto (desenho continua)
        performGlobalAction(GLOBAL_ACTION_BACK);
        handler.postDelayed(() -> {
            if (!kioskAtivo()) return;
            // Se mesmo assim ficou na tela de Recentes / tela inicial, volta para o Lumi
            if (AppLockMonitorService.ehTelaInicial(this, pacoteAtual) || ehRecentesPorClasse(classeAtual)) voltarAoLumi(null);
        }, CONFERE_RECENTES_MS);
    }

    private static boolean ehRecentesPorClasse(String cls) {
        String c = cls == null ? "" : cls.toLowerCase(Locale.ROOT);
        return c.contains("recents") || c.contains("recenttask") || c.contains("overview");
    }

    private void voltarAoLumi(final String pacoteParaFechar) {
        long agora = SystemClock.elapsedRealtime();
        long falta = 400L - (agora - ultimaAcaoMs);
        if (falta > 0L) {
            // Acabou de agir (fechou os "apps abertos", por exemplo): não desiste, tenta de novo já já
            final String naFrente = pacoteAtual;
            handler.postDelayed(() -> {
                if (kioskAtivo() && naFrente.equals(pacoteAtual) && !MainActivity.isEmPrimeiroPlano()) {
                    voltarAoLumi(pacoteParaFechar);
                }
            }, falta);
            return;
        }
        ultimaAcaoMs = agora;
        CinemaService.anotarMotivoDaVolta(pacoteAtual);
        // Com o Lumi como tela inicial, o botão Início leva a ele mesmo em celular que barra o resto
        if (VoltaAoLumi.lumiEhTelaInicial(this)) performGlobalAction(GLOBAL_ACTION_HOME);
        try {
            Intent voltar = new Intent(this, MainActivity.class);
            voltar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(voltar);
        } catch (Exception ignored) {
        }
        conferirSaida();
        if (pacoteParaFechar != null) {
            final String alvo = pacoteParaFechar;
            handler.postDelayed(() -> CinemaService.encerrarAppEmSegundoPlano(getApplicationContext(), alvo), 700L);
        }
    }
}

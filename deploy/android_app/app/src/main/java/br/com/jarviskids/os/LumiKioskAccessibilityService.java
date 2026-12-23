package br.com.jarviskids.os;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.accessibility.AccessibilityEvent;

import java.util.HashSet;
import java.util.List;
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

    private static volatile boolean conectado = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Set<String> launchers = new HashSet<String>();
    private long launchersLidosEm = 0L;
    private String pacoteAtual = "";
    private String classeAtual = "";
    private String pacoteAnterior = "";
    private long ultimaAcaoMs = 0L;

    public static boolean isConectado() {
        return conectado;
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
        lerLaunchers(true);
    }

    @Override
    public boolean onUnbind(Intent intent) {
        conectado = false;
        handler.removeCallbacksAndMessages(null);
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        conectado = false;
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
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
        }
        pacoteAtual = pkg;
        classeAtual = cls;
        // Só a tela principal do Lumi conta (avisos flutuantes do Lumi aparecem por cima do app liberado)
        if (pkg.equals(getPackageName()) && cls.endsWith(".MainActivity")) AppLockMonitorService.voltouAoLumi();

        // Configurações / lojas: pede o PIN NA HORA (mesmo fora do modo kiosk). A Acessibilidade consegue abrir
        // a tela do PIN por cima em qualquer Android; o monitor sozinho depende de permissões que podem faltar.
        boolean voltouAoLumiOuInicio = (pkg.equals(getPackageName()) && cls.endsWith(".MainActivity")) || ehLauncher(pkg);
        AppLockMonitorService.acessibilidadeViuTela(this, pkg, voltouAoLumiOuInicio);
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
        if (ehLauncher(pkg)) {
            voltarAoLumi(null);
            return;
        }
        if (ehSistemaOuTeclado(pkg)) return;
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
     * aparecem sobre o desenho sem tirar a criança dele. Só uma tela de verdade (Activity) conta.
     * A tela inicial e a de Recentes ficam de fora: nelas, qualquer janela vale.
     */
    private boolean ehSoJanelaPorCima(String pkg, String cls) {
        if (cls.isEmpty() || ehRecentesPorClasse(cls) || ehLauncher(pkg)) return false;
        PackageManager pm = getPackageManager();
        try {
            pm.getActivityInfo(new ComponentName(pkg, cls), 0);
            return false;
        } catch (PackageManager.NameNotFoundException naoEhTela) {
            if (cls.startsWith("android.widget.") || cls.startsWith("android.view.")
                    || cls.startsWith("android.app.") || cls.startsWith("android.inputmethodservice.")) {
                return true;
            }
            try {
                pm.getPackageInfo(pkg, 0);
                return true; // enxergamos o app e essa classe não é uma tela dele
            } catch (PackageManager.NameNotFoundException escondido) {
                return false; // não dá para saber: vale como tela (mais seguro)
            }
        }
    }

    private boolean ehRecentes(String pkg, String cls) {
        String c = cls.toLowerCase(Locale.ROOT);
        if (c.contains("recents") || c.contains("recenttask") || c.contains("overview")) return true;
        // Android 10+ (Quickstep): Recentes é desenhado pela própria tela inicial do celular
        return ehLauncher(pkg) && !getPackageName().equals(pacoteAnterior) && !pacoteAnterior.isEmpty()
                && !ehLauncher(pacoteAnterior) && !ehSistemaOuTeclado(pacoteAnterior);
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
            if (ehLauncher(pacoteAtual) || ehRecentesPorClasse(classeAtual)) voltarAoLumi(null);
        }, CONFERE_RECENTES_MS);
    }

    private static boolean ehRecentesPorClasse(String cls) {
        String c = cls == null ? "" : cls.toLowerCase(Locale.ROOT);
        return c.contains("recents") || c.contains("recenttask") || c.contains("overview");
    }

    private void voltarAoLumi(String pacoteParaFechar) {
        long agora = SystemClock.elapsedRealtime();
        if (agora - ultimaAcaoMs < 400L) return;
        ultimaAcaoMs = agora;
        CinemaService.anotarMotivoDaVolta(pacoteAtual);
        try {
            Intent voltar = new Intent(this, MainActivity.class);
            voltar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(voltar);
        } catch (Exception ignored) {
        }
        if (pacoteParaFechar != null) {
            final String alvo = pacoteParaFechar;
            handler.postDelayed(() -> CinemaService.encerrarAppEmSegundoPlano(getApplicationContext(), alvo), 700L);
        }
    }

    private boolean ehLauncher(String pkg) {
        if (pkg == null || pkg.isEmpty() || pkg.equals(getPackageName())) return false;
        lerLaunchers(false);
        return launchers.contains(pkg);
    }

    private void lerLaunchers(boolean forcar) {
        long agora = SystemClock.elapsedRealtime();
        if (!forcar && !launchers.isEmpty() && agora - launchersLidosEm < 60000L) return;
        launchersLidosEm = agora;
        try {
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            List<ResolveInfo> lista = getPackageManager().queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY);
            Set<String> novos = new HashSet<String>();
            for (ResolveInfo ri : lista) {
                if (ri.activityInfo != null && ri.activityInfo.packageName != null) {
                    novos.add(ri.activityInfo.packageName);
                }
            }
            novos.remove(getPackageName());
            // Settings "FallbackHome" aparece só no boot; não é tela inicial de verdade
            novos.remove("com.android.settings");
            launchers.clear();
            launchers.addAll(novos);
        } catch (Exception ignored) {
        }
    }

    private boolean ehSistemaOuTeclado(String pkg) {
        if (pkg == null || pkg.isEmpty()) return true;
        if ("android".equals(pkg) || pkg.startsWith("com.android.systemui")) return true;
        if (AppLockMonitorService.ehPacoteSistemaEssencial(pkg)) return true;
        String l = pkg.toLowerCase(Locale.ROOT);
        if (l.contains("inputmethod") || l.contains("keyboard") || l.contains("honeyboard")) return true;
        try {
            String ime = Settings.Secure.getString(getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
            if (ime != null && ime.startsWith(pkg + "/")) return true;
        } catch (Exception ignored) {
        }
        // Telas do Google usadas por dentro dos apps liberados (conta, Chromecast, compras do app)
        return "com.google.android.gms".equals(pkg) || "com.google.android.gsf".equals(pkg);
    }
}

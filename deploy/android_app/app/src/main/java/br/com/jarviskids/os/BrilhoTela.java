package br.com.jarviskids.os;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Resources;
import android.database.ContentObserver;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;

import org.json.JSONObject;

import java.lang.ref.WeakReference;

/**
 * Brilho da tela do celular INTEIRO. Fonte única no Android: voz da criança, Painel dos Pais e apps abertos
 * pelo Lumi passam todos por aqui.
 *
 * - Com a permissão "Modificar configurações do sistema" (os pais liberam uma vez, no Painel aberto no próprio
 *   celular), o nível escolhido vira o brilho do Android: vale em todos os apps e a barra do celular acompanha.
 * - Sem a permissão, o nível vale dentro do Lumi e nos apps abertos por ele. A criança nunca vê pedido nenhum.
 * - A Netflix usa um brilho só dela durante o vídeo. Enquanto ela (ou outro app aberto pelo Lumi) está na tela,
 *   uma janelinha invisível de 1 ponto, que não recebe toque, mantém o brilho igual ao do celular. Se alguém
 *   mexer na barra de brilho do Android, ela acompanha.
 * - Com o brilho automático do Android ligado, o Lumi não segura nada: o celular decide pela luz do lugar.
 *
 * "5%" aqui é o mesmo lugar de 5% na barra de brilho do celular (a barra não é proporcional à luz: ela usa uma
 * curva, e cada fabricante tem a sua).
 */
public final class BrilhoTela {

    public static final int NIVEL_MIN = 5;
    public static final int NIVEL_MAX = 100;

    private static final String PREFS = "lumi_brilho";
    /** Nível escolhido enquanto falta a permissão. 0 = nenhum. */
    private static final String KEY_NIVEL_SO_LUMI = "nivel_so_lumi";
    /** Último nível gravado no Android e o valor que ele virou (a conta de volta perde a precisão perto do mínimo). */
    private static final String KEY_NIVEL_GRAVADO = "nivel_gravado";
    private static final String KEY_VALOR_GRAVADO = "valor_gravado";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static volatile Context app;
    private static WeakReference<Activity> telaDoLumi = new WeakReference<Activity>(null);

    // Janelinha que mantém o brilho por cima da Netflix e dos apps abertos pelo Lumi (só na thread principal)
    private static View janelinha;
    private static WindowManager gerente;
    private static WindowManager.LayoutParams medidas;
    private static ContentObserver observador;

    private BrilhoTela() {
    }

    /** Guarda o contexto para o servidor (Python) poder chamar daqui com o Lumi fechado. */
    static void preparar(Context ctx) {
        if (ctx != null && app == null) app = ctx.getApplicationContext();
    }

    // ---------------------------------------------------------------- permissões e estado

    /** Os pais já deixaram o Lumi mudar o brilho do celular inteiro? */
    static boolean podeMudarOCelular(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            return Settings.System.canWrite(ctx);
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean podeFicarPorCima(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            return Settings.canDrawOverlays(ctx);
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean automatico(Context ctx) {
        return Settings.System.getInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE,
                Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC;
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static int nivelSoLumi(Context ctx) {
        return podeMudarOCelular(ctx) ? 0 : prefs(ctx).getInt(KEY_NIVEL_SO_LUMI, 0);
    }

    /** Nível que a criança está vendo agora no Lumi, de 1 a 100 (0 = não deu para saber). */
    public static int nivelAtual() {
        Context ctx = app;
        if (ctx == null) return 0;
        try {
            int so = nivelSoLumi(ctx);
            return so > 0 ? so : nivelDoCelular(ctx);
        } catch (Exception e) {
            return 0;
        }
    }

    /** Estado para o Painel dos Pais (JSON): nivel, automatico, celular_inteiro, por_cima. */
    public static String estado() {
        JSONObject o = new JSONObject();
        Context ctx = app;
        try {
            o.put("ok", ctx != null);
            if (ctx != null) {
                o.put("nivel", nivelAtual());
                o.put("automatico", nivelSoLumi(ctx) == 0 && automatico(ctx));
                o.put("celular_inteiro", podeMudarOCelular(ctx));
                o.put("por_cima", podeFicarPorCima(ctx));
            }
        } catch (Exception ignored) {
        }
        return o.toString();
    }

    // ---------------------------------------------------------------- escolher o brilho

    /** Escolhe o brilho (5 a 100). Devolve o estado que ficou de verdade. */
    public static String definir(int nivel) {
        Context ctx = app;
        if (ctx == null) return estado();
        int n = Math.max(NIVEL_MIN, Math.min(NIVEL_MAX, nivel));
        if (podeMudarOCelular(ctx) && gravarNoCelular(ctx, n)) {
            prefs(ctx).edit().remove(KEY_NIVEL_SO_LUMI).apply();
        } else {
            prefs(ctx).edit().putInt(KEY_NIVEL_SO_LUMI, n).apply();
        }
        MAIN.post(BrilhoTela::aplicarNasJanelas);
        return estado();
    }

    /** Volta para o brilho automático do Android (o celular decide pela luz do lugar). */
    public static String usarAutomatico() {
        Context ctx = app;
        if (ctx == null) return estado();
        prefs(ctx).edit().remove(KEY_NIVEL_SO_LUMI).apply();
        try {
            if (podeMudarOCelular(ctx)) {
                Settings.System.putInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE,
                        Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC);
            }
        } catch (Exception ignored) {
        }
        MAIN.post(BrilhoTela::aplicarNasJanelas);
        return estado();
    }

    private static boolean gravarNoCelular(Context ctx, int nivel) {
        try {
            ContentResolver cr = ctx.getContentResolver();
            int valor = valorDoNivel(ctx, nivel);
            Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
            if (!Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, valor)) return false;
            prefs(ctx).edit().putInt(KEY_NIVEL_GRAVADO, nivel).putInt(KEY_VALOR_GRAVADO, valor).apply();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // ---------------------------------------------------------------- janela do Lumi

    /** A tela do Lumi apareceu: tira o brilho só do Lumi quando já dá para usar o do celular. */
    static void telaAbriu(Activity tela) {
        preparar(tela);
        telaDoLumi = new WeakReference<Activity>(tela);
        if (!CinemaService.isContando()) soltarDoApp(); // com o cronômetro ligado, quem solta é o CinemaService
        int guardado = prefs(tela).getInt(KEY_NIVEL_SO_LUMI, 0);
        if (guardado > 0 && podeMudarOCelular(tela)) {
            definir(guardado); // os pais acabaram de liberar: o nível escolhido antes passa a valer no celular inteiro
            return;
        }
        aplicarNasJanelas();
    }

    private static void aplicarNasJanelas() {
        Context ctx = app;
        if (ctx == null) return;
        float brilho = brilhoParaSegurar(ctx, false);
        Activity tela = telaDoLumi.get();
        if (tela != null && !tela.isFinishing()) {
            try {
                WindowManager.LayoutParams lp = tela.getWindow().getAttributes();
                if (lp.screenBrightness != brilho) {
                    lp.screenBrightness = brilho;
                    tela.getWindow().setAttributes(lp);
                }
            } catch (Exception ignored) {
            }
        }
        atualizarJanelinha();
    }

    /**
     * Brilho que uma janela do Lumi deve pedir ao Android. Dentro do Lumi só precisa pedir quando falta a
     * permissão; por cima da Netflix precisa pedir sempre, senão vale o brilho dela.
     */
    private static float brilhoParaSegurar(Context ctx, boolean porCimaDeOutroApp) {
        int so = nivelSoLumi(ctx);
        if (so > 0) return fracao(ctx, valorDoNivel(ctx, so));
        if (!porCimaDeOutroApp || automatico(ctx)) return WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        return fracao(ctx, valorDoCelular(ctx));
    }

    // ---------------------------------------------------------------- Netflix e apps abertos pelo Lumi

    /** Um app aberto pelo Lumi (ou a Netflix) foi para a tela: o brilho dele passa a seguir o do celular. */
    static void seguirNoApp(Context ctx) {
        preparar(ctx);
        MAIN.post(() -> {
            Context c = app;
            if (janelinha != null) {
                atualizarJanelinha();
                return;
            }
            if (c == null || !podeFicarPorCima(c)) return;
            try {
                WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
                if (wm == null) return;
                int tipo = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;
                WindowManager.LayoutParams lp = new WindowManager.LayoutParams(1, 1, tipo,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT);
                lp.gravity = Gravity.TOP | Gravity.LEFT;
                lp.setTitle("LumiBrilho");
                lp.screenBrightness = brilhoParaSegurar(c, true);
                View v = new View(c);
                v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                wm.addView(v, lp);
                janelinha = v;
                gerente = wm;
                medidas = lp;
                observador = new ContentObserver(MAIN) {
                    @Override
                    public void onChange(boolean soMinha) {
                        atualizarJanelinha();
                    }
                };
                ContentResolver cr = c.getContentResolver();
                cr.registerContentObserver(Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS), false, observador);
                cr.registerContentObserver(Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS_MODE), false, observador);
            } catch (Exception ignored) {
            }
        });
    }

    private static void atualizarJanelinha() {
        Context c = app;
        if (c == null || janelinha == null || medidas == null || gerente == null) return;
        try {
            float brilho = brilhoParaSegurar(c, true);
            if (medidas.screenBrightness == brilho) return;
            medidas.screenBrightness = brilho;
            gerente.updateViewLayout(janelinha, medidas);
        } catch (Exception ignored) {
        }
    }

    /** O app aberto pelo Lumi saiu da tela. */
    static void soltarDoApp() {
        MAIN.post(() -> {
            try {
                if (observador != null && app != null) app.getContentResolver().unregisterContentObserver(observador);
            } catch (Exception ignored) {
            }
            observador = null;
            try {
                if (janelinha != null && gerente != null) gerente.removeView(janelinha);
            } catch (Exception ignored) {
            }
            janelinha = null;
            gerente = null;
            medidas = null;
        });
    }

    /** Aviso de quem vigia o app da frente: a Netflix aberta sem passar pelo Lumi também segue o celular. */
    static void appNaFrente(Context ctx, String pacote) {
        if (pacote == null || pacote.isEmpty()) return;
        if (AndroidBridge.PKG_NETFLIX.equals(pacote)) {
            if (janelinha == null) seguirNoApp(ctx);
        } else if (janelinha != null && !CinemaService.isContando()
                && !pacote.equals("android") && !pacote.startsWith("com.android.systemui")) {
            soltarDoApp();
        }
    }

    // ---------------------------------------------------------------- conta entre a barra (0–100) e o valor do Android

    private static int doSistema(String nome, int reserva) {
        try {
            Resources r = Resources.getSystem();
            int id = r.getIdentifier(nome, "integer", "android");
            if (id != 0) return r.getInteger(id);
        } catch (Exception ignored) {
        }
        return reserva;
    }

    private static int menorValor() {
        return Math.max(1, doSistema("config_screenBrightnessSettingMinimum", 1));
    }

    private static int maiorValor() {
        return Math.max(menorValor() + 1, doSistema("config_screenBrightnessSettingMaximum", 255));
    }

    private static int valorDoCelular(Context ctx) {
        int v = Settings.System.getInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, maiorValor());
        return Math.max(menorValor(), Math.min(maiorValor(), v));
    }

    private static int nivelDoCelular(Context ctx) {
        int valor = valorDoCelular(ctx);
        SharedPreferences p = prefs(ctx);
        if (p.getInt(KEY_VALOR_GRAVADO, -1) == valor) return p.getInt(KEY_NIVEL_GRAVADO, NIVEL_MAX);
        double parte = (valor - menorValor()) / (double) (maiorValor() - menorValor());
        return Math.max(1, Math.min(NIVEL_MAX, (int) Math.round(Curva.doCelular(ctx).posicao(parte) * 100)));
    }

    private static int valorDoNivel(Context ctx, int nivel) {
        double parte = Curva.doCelular(ctx).luz(nivel / 100.0);
        return (int) Math.round(menorValor() + parte * (maiorValor() - menorValor()));
    }

    /** O mesmo brilho no formato que uma janela pede ao Android (0 a 1). */
    private static float fracao(Context ctx, int valor) {
        int max = maiorValor();
        float f = Build.VERSION.SDK_INT >= 30 ? (valor - 1f) / (max - 1f) : (valor + 0.2f) / max;
        return Math.max(0.001f, Math.min(1f, f));
    }

    /**
     * Curva da barra de brilho do Android 9 ou mais novo (BrightnessUtils do sistema). A Xiaomi usa a mesma conta
     * com números próprios, guardados nos recursos do sistema. Antes do Android 9 a barra era proporcional.
     */
    static final class Curva {
        private static Curva pronta;
        final boolean reta;
        final double a;
        final double b;
        final double c;
        final double r;

        Curva(boolean reta, double a, double b, double c, double r) {
            this.reta = reta;
            this.a = a;
            this.b = b;
            this.c = c;
            this.r = r;
        }

        static Curva doCelular(Context ctx) {
            if (pronta != null) return pronta;
            Curva curva = new Curva(Build.VERSION.SDK_INT < 28, 0.17883277, 0.28466892, 0.55991073, 0.5);
            try {
                double a = numero(ctx, "config_GammaLinearConvertAValue");
                double b = numero(ctx, "config_GammaLinearConvertBValue");
                double c = numero(ctx, "config_GammaLinearConvertCValue");
                double r = numero(ctx, "config_GammaLinearConvertRValue");
                if (a > 0 && b > 0 && c > 0 && r > 0 && r < 1) curva = new Curva(false, a, b, c, r);
            } catch (Exception ignored) {
            }
            pronta = curva;
            return curva;
        }

        private static double numero(Context ctx, String nome) {
            Resources recursos = ctx.getResources();
            int id = recursos.getIdentifier(nome, "dimen", "android.miui");
            if (id == 0) return -1;
            TypedValue tv = new TypedValue();
            recursos.getValue(id, tv, true);
            return tv.type == TypedValue.TYPE_FLOAT ? tv.getFloat() : -1;
        }

        /** Lugar na barra (0–1) -> parte da luz (0–1). */
        double luz(double posicao) {
            double p = Math.max(0, Math.min(1, posicao));
            if (reta) return p;
            double v = p <= r ? (p / r) * (p / r) : Math.exp((p - c) / a) + b;
            return Math.max(0, Math.min(1, v / 12));
        }

        /** Parte da luz (0–1) -> lugar na barra (0–1). */
        double posicao(double luz) {
            double l = Math.max(0, Math.min(1, luz));
            if (reta) return l;
            double v = l * 12;
            double p = v <= 1 ? Math.sqrt(v) * r : a * Math.log(v - b) + c;
            return Math.max(0, Math.min(1, p));
        }
    }
}

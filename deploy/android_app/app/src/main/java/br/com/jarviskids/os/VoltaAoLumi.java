package br.com.jarviskids.os;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/**
 * Trazer a criança de volta para o Lumi de verdade: no botão Início/minimizar, quando o tempo acaba e no
 * "Acabar o desenho" dos pais. Um pedido só não basta: depois do botão Início o Android segura aberturas por
 * 5 segundos, e alguns celulares (MIUI) ignoram pedidos de quem está em segundo plano. Aqui se confere e repete.
 */
final class VoltaAoLumi {
    /** Quando conferir se a criança voltou (a última conferência passa dos 5 segundos do Android). */
    private static final long[] CONFERE_MS = {600L, 1600L, 3200L, 6800L, 9000L};
    /** Logo depois de o Lumi abrir algo de propósito (Configurações, câmera, desenho), não puxa de volta. */
    private static final long ABRIU_DE_PROPOSITO_MS = 3000L;

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static volatile long abriuEmMs = 0L;
    private static Context contexto;
    private static int tentativa;

    private static final Runnable CONFERE = new Runnable() {
        @Override
        public void run() {
            Context c = contexto;
            if (c == null) return;
            if (precisaVoltar(c)) trazer(c, tentativa);
            tentativa++;
            if (tentativa < CONFERE_MS.length) MAIN.postDelayed(this, CONFERE_MS[tentativa] - CONFERE_MS[tentativa - 1]);
        }
    };

    private VoltaAoLumi() {
    }

    /** O Lumi abriu uma tela de propósito (ou pediu uma permissão): sair dele agora é esperado. */
    static void abriuDeProposito() {
        abriuEmMs = SystemClock.elapsedRealtime();
    }

    /** A criança saiu pelo botão Início/minimizar (MainActivity.onUserLeaveHint, com a trava valendo). */
    static void criancaSaiu(Context ctx) {
        if (abriuEmMs != 0L && SystemClock.elapsedRealtime() - abriuEmMs < ABRIU_DE_PROPOSITO_MS) return;
        garantir(ctx);
    }

    /** Confere algumas vezes e traz o Lumi enquanto a criança estiver onde não pode. */
    static void garantir(Context ctx) {
        if (ctx == null) return;
        contexto = ctx.getApplicationContext();
        MAIN.removeCallbacks(CONFERE);
        tentativa = 0;
        MAIN.postDelayed(CONFERE, CONFERE_MS[0]);
    }

    private static boolean precisaVoltar(Context ctx) {
        if (MainActivity.isEmPrimeiroPlano() || PinLockActivity.isVisivel()) return false;
        if (!AppLockMonitorService.isModoKioskAtivo(ctx) || MainActivity.isKioskPausado()
                || AppLockMonitorService.isLiberadoTemporariamente()) return false;
        String frente = naFrente(ctx);
        // Sem saber o que está na frente: nunca passa por cima de um desenho/app liberado nem de uma ligação
        if (frente.isEmpty()) return !CinemaService.isContando() && !AppLockMonitorService.temSessaoLivre()
                && !emLigacao(ctx);
        if (frente.equals(ctx.getPackageName())) return false;
        // Configurações e lojas: quem cuida é a tela do PIN
        if (AppLockMonitorService.PACOTES_BLOQUEADOS.contains(frente)) return false;
        return !AppLockMonitorService.ehSistemaOuTeclado(ctx, frente)
                && !AppLockMonitorService.pacotePermitidoAgora(frente);
    }

    private static boolean emLigacao(Context ctx) {
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            int modo = am == null ? AudioManager.MODE_NORMAL : am.getMode();
            return modo == AudioManager.MODE_RINGTONE || modo == AudioManager.MODE_IN_CALL;
        } catch (Exception e) {
            return false;
        }
    }

    private static String naFrente(Context ctx) {
        String pkg = LumiKioskAccessibilityService.pacoteNaFrente();
        return pkg.isEmpty() ? AppLockMonitorService.ultimoAppNaFrente(ctx) : pkg;
    }

    private static void trazer(Context ctx, int vez) {
        // Com o Lumi como tela inicial, o botão Início do Android leva direto para ele, em qualquer celular
        if (lumiEhTelaInicial(ctx) && LumiKioskAccessibilityService.irParaInicio()) return;
        // Segunda conferência com a criança ainda dentro de outro app: o Android não deixou o Lumi passar por cima.
        // Para a tela inicial ele sempre deixa ir; as próximas tentativas trazem o Lumi de lá
        if (vez == 1 && !AppLockMonitorService.ehTelaInicial(ctx, naFrente(ctx))
                && LumiKioskAccessibilityService.irParaInicio()) return;
        abrirLumi(ctx);
    }

    static void abrirLumi(Context ctx) {
        // Até o Android 11 (MIUI inclusive), isto fecha a tela de apps abertos e a barra de avisos
        if (Build.VERSION.SDK_INT < 31) {
            try {
                ctx.sendBroadcast(new Intent(Intent.ACTION_CLOSE_SYSTEM_DIALOGS));
            } catch (Exception ignored) {
            }
        }
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            int tarefa = MainActivity.idDaTarefa();
            if (am != null && tarefa >= 0) am.moveTaskToFront(tarefa, 0);
        } catch (Exception ignored) {
        }
        try {
            Intent i = new Intent(ctx, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            ctx.startActivity(i);
        } catch (Exception ignored) {
        }
    }

    /** O botão Início do celular abre o Lumi? (Os pais escolhem isso nas Configurações.) */
    static boolean lumiEhTelaInicial(Context ctx) {
        try {
            ResolveInfo r = ctx.getPackageManager().resolveActivity(intentDaTelaInicial(), PackageManager.MATCH_DEFAULT_ONLY);
            return r != null && r.activityInfo != null && ctx.getPackageName().equals(r.activityInfo.packageName);
        } catch (Exception e) {
            return false;
        }
    }

    /** Com o Lumi como tela inicial, os pais precisam de um jeito de chegar à tela de sempre do celular. */
    static boolean abrirTelaInicialDoCelular(Context ctx) {
        try {
            for (ResolveInfo r : ctx.getPackageManager().queryIntentActivities(intentDaTelaInicial(), PackageManager.MATCH_DEFAULT_ONLY)) {
                if (r.activityInfo == null) continue;
                String pkg = r.activityInfo.packageName;
                // "com.android.settings" é a tela provisória de quando o celular liga, não uma tela inicial
                if (ctx.getPackageName().equals(pkg) || "com.android.settings".equals(pkg)) continue;
                Intent abrir = intentDaTelaInicial();
                abrir.setClassName(pkg, r.activityInfo.name);
                abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(abrir);
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private static Intent intentDaTelaInicial() {
        Intent i = new Intent(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_HOME);
        return i;
    }
}

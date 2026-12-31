package br.com.jarviskids.os;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;

/**
 * A cor escolhida no Painel (azul, rosa, roxo ou verde) é uma só para o sistema inteiro, também nas telas do
 * próprio Android. Quem avisa é a página: cor_do_sistema.js chama definirCorDoSistema().
 * Os valores são os de static/mobile/kid_temas.css (tests/test_cor_do_sistema.py confere os dois).
 * Uso: CorDoSistema.cor(ctx, "cartao", "#0F172A"). No azul vale a cor de sempre, a que está escrita ali.
 */
public final class CorDoSistema {
    private static final String PREFS = "nobi_cor_prefs";
    private static final String CHAVE = "cor";
    private static final String[] NOMES = {
            "breu", "noite", "poco", "cartao", "cartao2", "toque",
            "linha", "borda", "cor", "cor2", "destaque", "claro",
            "clarinho", "clarissimo", "neon", "apoio", "apagado", "sobre"};
    private static final String[] ROSA = {
            "#13040D", "#1F0B1A", "#260D1D", "#331528", "#48203A", "#542743",
            "#572C47", "#74375E", "#DB2777", "#9B367A", "#F472B6", "#F9A8D4",
            "#FBD0E9", "#FCE7F3", "#FF8FD8", "#C3A9B7", "#8F7283", "#370E2A"};
    private static final String[] ROXO = {
            "#0C0616", "#140B24", "#1B1129", "#261A38", "#37264E", "#402E5B",
            "#44335E", "#5A417E", "#7C3AED", "#7348AC", "#A78BFA", "#C4B5FD",
            "#E4D6FF", "#EDE9FE", "#C4B5FD", "#B5ADC5", "#807692", "#27153E"};
    private static final String[] VERDE = {
            "#010D07", "#071A14", "#041C14", "#09281D", "#0F392B", "#144233",
            "#1C4638", "#1C5D48", "#059669", "#007558", "#34D399", "#6EE7B7",
            "#C5E8D9", "#DCFCE7", "#6EE7B7", "#A3B7AE", "#6A8278", "#00281C"};

    private CorDoSistema() {
    }

    /** "azul" (a de fábrica), "rosa", "roxo" ou "verde". */
    public static String atual(Context ctx) {
        try {
            String salva = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(CHAVE, "");
            return valores(salva) == null ? "azul" : salva;
        } catch (Exception e) {
            return "azul";
        }
    }

    /** Guarda a escolha. Devolve true se mudou. */
    public static boolean definir(Context ctx, String nova) {
        String cor = valores(nova) == null ? "azul" : nova;
        if (cor.equals(atual(ctx))) return false;
        ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(CHAVE, cor).apply();
        return true;
    }

    /** A cor da tela no tema escolhido; a transparência (#AARRGGBB) da cor de sempre continua valendo. */
    public static String texto(Context ctx, String nome, String azul) {
        String[] v = valores(atual(ctx));
        if (v == null) return azul;
        for (int i = 0; i < NOMES.length; i++) {
            if (NOMES[i].equals(nome)) return azul.length() == 9 ? azul.substring(0, 3) + v[i].substring(1) : v[i];
        }
        return azul;
    }

    public static int cor(Context ctx, String nome, String azul) {
        return Color.parseColor(texto(ctx, nome, azul));
    }

    public static int cor(Context ctx, String nome, int azul) {
        return cor(ctx, nome, String.format("#%08X", azul));
    }

    /** Para as páginas que o próprio app escreve: os mesmos var(--t-nome, #azul) do resto do sistema. */
    public static String css(Context ctx) {
        String[] v = valores(atual(ctx));
        if (v == null) return "";
        StringBuilder s = new StringBuilder(":root{");
        for (int i = 0; i < NOMES.length; i++) s.append("--t-").append(NOMES[i]).append(':').append(v[i]).append(';');
        return s.append('}').toString();
    }

    /**
     * A primeira imagem que o Android mostra ao abrir o app sai antes de o app acordar: vem de um tema fixo.
     * No Android 12+ dá para deixar guardado qual tema usar na próxima vez. Nos mais antigos ela continua azul-escura.
     */
    static void pintarProximaAbertura(Activity tela) {
        if (Build.VERSION.SDK_INT < 31) return;
        try {
            String cor = atual(tela);
            tela.getSplashScreen().setSplashScreenTheme("rosa".equals(cor) ? R.style.Theme_Nobi_Abertura_Rosa
                    : "roxo".equals(cor) ? R.style.Theme_Nobi_Abertura_Roxo
                    : "verde".equals(cor) ? R.style.Theme_Nobi_Abertura_Verde
                    : R.style.Theme_Nobi_Abertura);
        } catch (Exception ignored) {
        }
    }

    private static String[] valores(String cor) {
        if ("rosa".equals(cor)) return ROSA;
        if ("roxo".equals(cor)) return ROXO;
        if ("verde".equals(cor)) return VERDE;
        return null;
    }
}

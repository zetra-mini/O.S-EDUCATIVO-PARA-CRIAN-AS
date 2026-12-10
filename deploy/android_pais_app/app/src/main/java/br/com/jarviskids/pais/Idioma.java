package br.com.jarviskids.pais;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Locale;

/**
 * Idioma escolhido nos apps Lumi (pt, en, es). Fonte: Painel dos Pais / tela de boas-vindas,
 * avisado pela página com definirIdioma(). Antes de qualquer escolha, segue o idioma do celular.
 * Para um texto nativo: Idioma.t(ctx, "português", "English", "Español").
 */
public final class Idioma {
    private static final String PREFS = "lumi_idioma_prefs";
    private static final String CHAVE = "idioma";

    private Idioma() {
    }

    public static String normalizar(String v) {
        String s = v == null ? "" : v.trim().toLowerCase(Locale.ROOT);
        if (s.startsWith("en")) return "en";
        if (s.startsWith("es")) return "es";
        if (s.startsWith("pt")) return "pt";
        return "";
    }

    public static String atual(Context ctx) {
        String salvo = "";
        try {
            SharedPreferences p = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            salvo = normalizar(p.getString(CHAVE, ""));
        } catch (Exception ignored) {
        }
        if (!salvo.isEmpty()) return salvo;
        String sistema = normalizar(Locale.getDefault().getLanguage());
        return sistema.isEmpty() ? "pt" : sistema;
    }

    /** Salva a escolha. Devolve true se mudou. */
    public static boolean definir(Context ctx, String v) {
        String novo = normalizar(v);
        if (novo.isEmpty()) return false;
        boolean mudou = !novo.equals(atual(ctx));
        try {
            ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit().putString(CHAVE, novo).apply();
        } catch (Exception ignored) {
        }
        return mudou;
    }

    public static Locale locale(Context ctx) {
        String i = atual(ctx);
        if ("en".equals(i)) return new Locale("en", "US");
        if ("es".equals(i)) return new Locale("es", "ES");
        return new Locale("pt", "BR");
    }

    /** "pt-BR", "en-US" ou "es-ES" (reconhecimento de voz). */
    public static String tag(Context ctx) {
        Locale l = locale(ctx);
        return l.getLanguage() + "-" + l.getCountry();
    }

    public static String t(Context ctx, String pt, String en, String es) {
        String i = atual(ctx);
        if ("en".equals(i)) return en;
        if ("es".equals(i)) return es;
        return pt;
    }
}

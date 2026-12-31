package br.com.jarviskids.os;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;

import java.net.HttpURLConnection;
import java.security.SecureRandom;

/**
 * Segredo local do Nobi (um por instalação).
 *
 * No Android, qualquer app instalado no celular consegue chamar http://127.0.0.1:8000.
 * Por isso o servidor só trata uma requisição local como "dos pais" quando ela traz este segredo:
 * a tela do Nobi recebe como cookie (só o WebView do Nobi enxerga) e as partes nativas mandam
 * no cabeçalho X-Nobi-Local (o mesmo nome que o run_server.py lê). O servidor Python recebe o mesmo valor pela variável LUMI_LOCAL_SECRET.
 */
public final class LumiSegredoLocal {
    private static final String PREFS = "lumi_segredo_local";
    private static final String CHAVE = "segredo";
    public static final String COOKIE = "lumi_local";
    public static final String CABECALHO = "X-Nobi-Local";
    /** O mesmo nome que o run_server.py usa (COOKIE_APARELHO_DE_CASA). */
    private static final String COOKIE_LIBERADO = "nobi_casa";
    private static volatile String cache = null;

    private LumiSegredoLocal() {
    }

    public static synchronized String obter(Context ctx) {
        if (cache != null) return cache;
        SharedPreferences p = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String s = p.getString(CHAVE, null);
        if (s == null || s.length() < 32) {
            byte[] b = new byte[32];
            new SecureRandom().nextBytes(b);
            StringBuilder sb = new StringBuilder();
            for (byte x : b) sb.append(String.format("%02x", x & 0xff));
            s = sb.toString();
            p.edit().putString(CHAVE, s).apply();
        }
        cache = s;
        return s;
    }

    /** Manda o segredo numa chamada nativa ao servidor local. */
    public static void aplicar(HttpURLConnection con, Context ctx) {
        if (con == null || ctx == null) return;
        try {
            con.setRequestProperty(CABECALHO, obter(ctx));
            levarLiberacaoDosPais(con);
        } catch (Exception ignored) {
        }
    }

    /**
     * Nobi rodando em outro aparelho da casa: ali os pais liberam este celular uma vez, com o PIN, na própria tela.
     * As partes nativas (tempo do desenho, linha do tempo) levam a mesma liberação que a tela guardou.
     */
    private static void levarLiberacaoDosPais(HttpURLConnection con) {
        String host = con.getURL().getHost();
        if ("127.0.0.1".equals(host) || "localhost".equals(host)) return;
        String cookies = CookieManager.getInstance().getCookie(con.getURL().toString());
        if (cookies == null) return;
        for (String cookie : cookies.split(";")) {
            if (cookie.trim().startsWith(COOKIE_LIBERADO + "=")) con.setRequestProperty("Cookie", cookie.trim());
        }
    }

    /** Entrega o segredo à tela do Nobi como cookie (HttpOnly: o JavaScript das páginas não lê). */
    public static void instalarCookie(Context ctx) {
        try {
            CookieManager cm = CookieManager.getInstance();
            String valor = COOKIE + "=" + obter(ctx) + "; Path=/; HttpOnly; SameSite=Strict";
            cm.setCookie("http://127.0.0.1:8000", valor);
            cm.setCookie("http://localhost:8000", valor);
            cm.flush();
        } catch (Exception ignored) {
        }
    }
}

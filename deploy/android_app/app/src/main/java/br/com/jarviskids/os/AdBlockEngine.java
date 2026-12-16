package br.com.jarviskids.os;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Motor universal de bloqueio de anúncios e rastreadores do JARVIS Kids OS.
 *
 * Opera em duas camadas complementares (sem root, Android 7–15):
 * 1. WebView AdBlocker (embutido): intercepta requisições de redes de anúncios e telemetria
 *    dentro do WebView em tempo real, com custo O(1) por domínio.
 * 2. DNS Privado do Sistema (AdGuard Family DNS / AdGuard DNS): bloqueia anúncios dentro
 *    de todos os jogos e apps externos instalados (ex.: jogos gratuitos do APKPure), além de
 *    filtrar conteúdo impróprio para crianças.
 */
public final class AdBlockEngine {

    public static final String FAMILY_DNS_HOST = "family.adguard-dns.com";
    public static final String STANDARD_DNS_HOST = "dns.adguard-dns.com";
    public static final String MULLVAD_FAMILY_DNS_HOST = "family.dns.mullvad.net";
    public static final String MULLVAD_ADBLOCK_DNS_HOST = "base.dns.mullvad.net";
    // Lista open-source oficial do GitHub (HaGeZi DNS Blocklists — Light, otimizada para mobile)
    public static final String GITHUB_HAGEZI_LIGHT_URL =
            "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/domains/light.txt";

    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final String KEY_ADBLOCK_ENABLED = "adblock_webview_enabled";
    private static final String KEY_ADBLOCK_COUNT = "adblock_blocked_count";
    private static final String KEY_PRIVATE_DNS_HOST = "adblock_private_dns_host";
    private static final String CACHE_GITHUB_FILE = "adblock_hagezi_cache.txt";

    private static final AtomicInteger sessionBlocked = new AtomicInteger(0);
    private static volatile boolean loadedCount = false;
    private static final Set<String> DYNAMIC_GITHUB_DOMAINS = Collections.synchronizedSet(new HashSet<String>());
    private static volatile boolean dynamicLoaded = false;

    private static final Set<String> AD_DOMAINS = Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(
            // Google / YouTube Ads
            "doubleclick.net",
            "googlesyndication.com",
            "googleadservices.com",
            "adservice.google.com",
            "adservice.google.com.br",
            "pagead2.googlesyndication.com",
            "tpc.googlesyndication.com",
            "partner.googleadservices.com",
            "google-analytics.com",
            "googletagmanager.com",
            "googletagservices.com",
            "ads.youtube.com",
            "admob.com",
            "admob.google.com",
            "mobileads.google.com",
            "imasdk.googleapis.com",
            "fundingchoicesmessages.google.com",
            "2mdn.net",
            "app-measurement.com",
            "crashlytics.com",
            // Mobile Game Ad SDKs (Unity, AppLovin, IronSource, Vungle, Chartboost, Pangle, Kwai, etc.)
            "applovin.com",
            "applvn.com",
            "unityads.unity3d.com",
            "ads.unity3d.com",
            "vungle.com",
            "liftoff.io",
            "ironsrc.com",
            "supersonicads.com",
            "chartboost.com",
            "inmobi.com",
            "mopub.com",
            "tapjoy.com",
            "tapjoyads.com",
            "startappservice.com",
            "startappexchange.com",
            "fyber.com",
            "inner-active.mobi",
            "adcolony.com",
            "pangle-global.com",
            "pangleglobal.com",
            "pangle.io",
            "pangolin-sdk-toutiao.com",
            "mbridge.com",
            "mintegral.com",
            "rayjump.com",
            "bidmachine.io",
            "hyprmx.com",
            "smaato.net",
            "digitalturbine.com",
            "adform.net",
            "bidswitch.net",
            "moatads.com",
            "doubleverify.com",
            "adsafeprotected.com",
            "iasds01.com",
            "snapads.com",
            "kuaishou.com",
            "kwai-pro.com",
            // Web Display / Popups / Native Ads
            "taboola.com",
            "outbrain.com",
            "mgid.com",
            "revcontent.com",
            "popads.net",
            "popcash.net",
            "propellerads.com",
            "adsterra.com",
            "exoclick.com",
            "juicyads.com",
            "trafficjunky.net",
            "adnxs.com",
            "criteo.com",
            "criteo.net",
            "pubmatic.com",
            "rubiconproject.com",
            "openx.net",
            "casalemedia.com",
            "advertising.com",
            "amazon-adsystem.com",
            "adsrvr.org",
            "smartadserver.com",
            "media.net",
            "teads.tv",
            "sharethrough.com",
            "triplelift.com",
            "yieldmo.com",
            // Trackers & OEM Ad Telemetry (MIUI / Facebook / Analytics)
            "scorecardresearch.com",
            "quantserve.com",
            "hotjar.com",
            "mixpanel.com",
            "appsflyer.com",
            "adjust.com",
            "branch.io",
            "flurry.com",
            "an.facebook.com",
            "pixel.facebook.com",
            "connect.facebook.net",
            "ads.tiktok.com",
            "analytics.tiktok.com",
            "ads.oppomobile.com",
            "heytapmobi.com",
            "samsungads.com",
            "samsungadhub.com",
            "krxd.net",
            "bluekai.com",
            "demdex.net",
            "rlcdn.com",
            "ad.xiaomi.com",
            "sdkconfig.ad.xiaomi.com",
            "sdkconfig.ad.intl.xiaomi.com",
            "tracking.miui.com",
            "tracking.intl.miui.com",
            "data.mistat.xiaomi.com",
            "data.mistat.intl.xiaomi.com"
    )));

    private AdBlockEngine() {}

    public static boolean isEnabled(Context ctx) {
        if (ctx == null) return true;
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            return prefs.getBoolean(KEY_ADBLOCK_ENABLED, true);
        } catch (Exception e) {
            return true;
        }
    }

    public static void setEnabled(Context ctx, boolean enabled) {
        if (ctx == null) return;
        try {
            ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_ADBLOCK_ENABLED, enabled)
                    .apply();
        } catch (Exception ignored) {
        }
    }

    public static int getBlockedCount(Context ctx) {
        if (ctx != null && !loadedCount) {
            try {
                int saved = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getInt(KEY_ADBLOCK_COUNT, 0);
                sessionBlocked.compareAndSet(0, saved);
                loadedCount = true;
            } catch (Exception ignored) {
            }
        }
        return sessionBlocked.get();
    }

    public static void incrementBlocked(Context ctx) {
        int val = getBlockedCount(ctx) + 1;
        sessionBlocked.set(val);
        if (ctx != null) {
            try {
                ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putInt(KEY_ADBLOCK_COUNT, val)
                        .apply();
            } catch (Exception ignored) {
            }
        }
    }

    public static String getSavedDnsHost(Context ctx) {
        if (ctx == null) return "";
        try {
            return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                    .getString(KEY_PRIVATE_DNS_HOST, "");
        } catch (Exception e) {
            return "";
        }
    }

    public static void setSavedDnsHost(Context ctx, String host) {
        if (ctx == null) return;
        try {
            ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_PRIVATE_DNS_HOST, host != null ? host.trim() : "")
                    .apply();
        } catch (Exception ignored) {
        }
    }

    public static boolean isAdUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) return false;
        String lower = rawUrl.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            return false;
        }
        Uri uri;
        try {
            uri = Uri.parse(rawUrl);
        } catch (Exception e) {
            return false;
        }
        String host = uri.getHost();
        if (host == null || host.isEmpty()) return false;
        host = host.toLowerCase(Locale.ROOT);

        // Nunca bloqueia o servidor local do JARVIS nem a rede local da família (ex.: Ollama no PC)
        if ("127.0.0.1".equals(host) || "localhost".equals(host)
                || host.startsWith("192.168.") || host.startsWith("10.")) {
            return false;
        }

        // Busca O(1) do domínio exato e de todos os sufixos pai (ex.: a.b.doubleclick.net -> doubleclick.net)
        String probe = host;
        while (probe != null && !probe.isEmpty()) {
            if (AD_DOMAINS.contains(probe) || DYNAMIC_GITHUB_DOMAINS.contains(probe)) {
                return true;
            }
            int dot = probe.indexOf('.');
            if (dot < 0 || dot >= probe.length() - 1) break;
            probe = probe.substring(dot + 1);
        }

        String path = uri.getPath();
        if (path != null) {
            String p = path.toLowerCase(Locale.ROOT);
            if (p.contains("/pagead/")
                    || p.contains("/adserver/")
                    || p.contains("/doubleclick/")
                    || p.contains("/api/stats/ads")
                    || p.contains("/get_midroll_info")
                    || p.contains("/ptracking")
                    || p.contains("/banner_ad")
                    || p.contains("/interstitial")) {
                return true;
            }
        }
        return false;
    }

    public static WebResourceResponse emptyBlockedResponse() {
        ByteArrayInputStream empty = new ByteArrayInputStream(new byte[0]);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("X-Jarvis-AdBlock", "1");
            return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content", headers, empty);
        }
        return new WebResourceResponse("text/plain", "UTF-8", empty);
    }

    public static boolean isSupportedDnsHost(String host) {
        if (host == null || host.isEmpty()) return true;
        return FAMILY_DNS_HOST.equals(host)
                || STANDARD_DNS_HOST.equals(host)
                || MULLVAD_FAMILY_DNS_HOST.equals(host)
                || MULLVAD_ADBLOCK_DNS_HOST.equals(host);
    }

    /** Carrega o cache local da lista GitHub (HaGeZi) se já tiver sido baixado. */
    public static void carregarCacheGithub(Context ctx) {
        if (ctx == null || dynamicLoaded) return;
        dynamicLoaded = true;
        try {
            java.io.File f = new java.io.File(ctx.getFilesDir(), CACHE_GITHUB_FILE);
            if (!f.exists()) return;
            java.io.BufferedReader br = new java.io.BufferedReader(
                    new java.io.FileReader(f));
            String line;
            int count = 0;
            while ((line = br.readLine()) != null && count < 60000) {
                String d = line.trim().toLowerCase(Locale.ROOT);
                if (!d.isEmpty() && !d.startsWith("#") && d.contains(".")) {
                    DYNAMIC_GITHUB_DOMAINS.add(d);
                    count++;
                }
            }
            br.close();
        } catch (Exception ignored) {
        }
    }

    /** Atualiza em segundo plano a lista open-source HaGeZi do GitHub (limite 60k domínios para baixa RAM). */
    public static int atualizarListaGithub(Context ctx) {
        if (ctx == null) return 0;
        java.net.HttpURLConnection conn = null;
        try {
            java.net.URL url = new java.net.URL(GITHUB_HAGEZI_LIGHT_URL);
            conn = (java.net.HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(12000);
            if (conn.getResponseCode() != 200) return 0;
            java.io.File outFile = new java.io.File(ctx.getFilesDir(), CACHE_GITHUB_FILE);
            java.io.BufferedReader br = new java.io.BufferedReader(
                    new java.io.InputStreamReader(conn.getInputStream(), "UTF-8"));
            java.io.BufferedWriter bw = new java.io.BufferedWriter(new java.io.FileWriter(outFile));
            Set<String> novos = new HashSet<String>();
            String line;
            while ((line = br.readLine()) != null && novos.size() < 60000) {
                String d = line.trim().toLowerCase(Locale.ROOT);
                if (!d.isEmpty() && !d.startsWith("#") && d.contains(".")) {
                    novos.add(d);
                    bw.write(d);
                    bw.newLine();
                }
            }
            br.close();
            bw.close();
            synchronized (DYNAMIC_GITHUB_DOMAINS) {
                DYNAMIC_GITHUB_DOMAINS.clear();
                DYNAMIC_GITHUB_DOMAINS.addAll(novos);
            }
            dynamicLoaded = true;
            return novos.size();
        } catch (Exception e) {
            return 0;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}

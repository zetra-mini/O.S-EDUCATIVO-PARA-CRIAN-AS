package br.com.jarviskids.pais;

import android.content.Context;
import android.net.wifi.WifiManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Cliente de descoberta automatica na rede Wi-Fi (UDP porta 41234).
 * Encontra todos os aparelhos rodando JARVIS Kids OS (Android ou PC) sem precisar digitar IP.
 */
public final class LanDiscoveryClient {

    public static final int DISCOVERY_PORT = 41234;
    private static final String DISCOVERY_TOKEN = "JARVIS_KIDS_DISCOVER_V1";

    private LanDiscoveryClient() {}

    public static String normalizarBaseUrl(String raw) {
        if (raw == null) return "";
        String url = raw.trim();
        if (url.isEmpty()) return "";
        // Endereço da internet (domínio próprio ou link) vai sempre com cadeado, mesmo se digitado com http://
        if (url.regionMatches(true, 0, "http://", 0, 7) && ehNomeNaInternet(url.substring(7))) {
            url = "https://" + url.substring(7);
        }
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            url = (ehNomeNaInternet(url) ? "https://" : "http://") + url;
        }
        // Remove caminho /pais ou /admin no fim, se o usuario colou o link completo
        int schemeIdx = url.indexOf("://");
        int pathIdx = url.indexOf('/', schemeIdx >= 0 ? schemeIdx + 3 : 0);
        if (pathIdx > 0) {
            url = url.substring(0, pathIdx);
        }
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        // Se for IP puro sem porta (http://192.168.1.50), adiciona :8000 por padrao
        if (url.startsWith("http://")) {
            String hostPart = url.substring("http://".length());
            if (!hostPart.contains(":") && hostPart.matches("^[0-9.]+$")) {
                url = url + ":8000";
            }
        }
        return url;
    }

    /** "lumi.meusite.com" é um nome da internet; IP, "localhost", nomes da casa e endereço com porta não. */
    private static boolean ehNomeNaInternet(String semEsquema) {
        String host = semEsquema.toLowerCase(Locale.ROOT);
        int barra = host.indexOf('/');
        if (barra >= 0) host = host.substring(0, barra);
        return host.contains(".") && !host.contains(":") && !host.matches("^[0-9.]+$")
                && !host.endsWith(".local") && !host.endsWith(".lan") && !host.endsWith(".home")
                && !host.endsWith(".home.arpa");
    }

    /** O aparelho atende nesse endereço agora? (não usar na thread da tela) */
    public static boolean responde(String baseUrl, int esperaMs) {
        try {
            URL u = new URL(baseUrl);
            try (Socket s = new Socket()) {
                s.connect(new InetSocketAddress(u.getHost(), u.getPort() > 0 ? u.getPort() : u.getDefaultPort()), esperaMs);
                return true;
            }
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean ehUrlLocalLan(String url) {
        if (url == null) return false;
        String low = url.toLowerCase();
        return low.startsWith("http://192.168.")
                || low.startsWith("http://10.")
                || low.startsWith("http://172.")
                || low.startsWith("http://127.")
                || low.startsWith("http://localhost");
    }

    private static Set<InetAddress> coletarEnderecosBroadcast() {
        Set<InetAddress> alvos = new HashSet<>();
        try {
            alvos.add(InetAddress.getByName("255.255.255.255"));
        } catch (Exception ignored) {}
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                try {
                    if (!iface.isUp() || iface.isLoopback()) continue;
                    for (InterfaceAddress ia : iface.getInterfaceAddresses()) {
                        InetAddress addr = ia.getAddress();
                        InetAddress bcast = ia.getBroadcast();
                        if (addr instanceof Inet4Address) {
                            if (bcast != null) {
                                alvos.add(bcast);
                            } else {
                                byte[] raw = addr.getAddress();
                                if (raw != null && raw.length == 4) {
                                    raw[3] = (byte) 255;
                                    try { alvos.add(InetAddress.getByAddress(raw)); } catch (Exception ignored2) {}
                                }
                            }
                        }
                    }
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
        return alvos;
    }

    public static JSONArray descobrir(Context ctx, int timeoutMs) {
        Map<String, JSONObject> encontrados = new LinkedHashMap<>();
        WifiManager.MulticastLock multicastLock = null;
        DatagramSocket socket = null;

        try {
            if (ctx != null) {
                try {
                    WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                    if (wm != null) {
                        multicastLock = wm.createMulticastLock("jarvis_pais_lan_discovery");
                        multicastLock.setReferenceCounted(false);
                        multicastLock.acquire();
                    }
                } catch (Exception ignored) {}
            }

            socket = new DatagramSocket();
            socket.setBroadcast(true);
            socket.setSoTimeout(300);

            byte[] payload = DISCOVERY_TOKEN.getBytes(StandardCharsets.UTF_8);
            Set<InetAddress> broadcasts = coletarEnderecosBroadcast();

            // Envia 2 rajadas curtas para maior confiabilidade em roteadores Wi-Fi domesticos
            for (int tentativa = 0; tentativa < 2; tentativa++) {
                for (InetAddress destino : broadcasts) {
                    try {
                        DatagramPacket pkt = new DatagramPacket(payload, payload.length, destino, DISCOVERY_PORT);
                        socket.send(pkt);
                    } catch (Exception ignored) {}
                }
                if (tentativa == 0) {
                    try { Thread.sleep(150); } catch (InterruptedException ignored) { break; }
                }
            }

            long fim = System.currentTimeMillis() + Math.max(500, timeoutMs);
            byte[] buf = new byte[4096];
            while (System.currentTimeMillis() < fim) {
                try {
                    DatagramPacket resp = new DatagramPacket(buf, buf.length);
                    socket.receive(resp);
                    String txt = new String(resp.getData(), 0, resp.getLength(), StandardCharsets.UTF_8).trim();
                    JSONObject obj = new JSONObject(txt);
                    String ident = !obj.optString("app").isEmpty() ? obj.optString("app") : obj.optString("service");
                    if (!"jarvis-kids-os".equals(ident)) {
                        continue;
                    }
                    String ipOrigem = resp.getAddress() != null ? resp.getAddress().getHostAddress() : "";
                    String ipPayload = obj.optString("ip", "");
                    String ipFinal = (ipOrigem != null && !ipOrigem.isEmpty() && !"127.0.0.1".equals(ipOrigem))
                            ? ipOrigem : ipPayload;
                    int porta = obj.optInt("porta", 8000);
                    if (ipFinal == null || ipFinal.isEmpty()) continue;

                    String urlLan = "http://" + ipFinal + ":" + porta;
                    obj.put("ip", ipFinal);
                    obj.put("porta", porta);
                    obj.put("url_lan", urlLan);
                    encontrados.put(urlLan, obj);
                } catch (SocketTimeoutException ignored) {
                    // Continua aguardando ate fim
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {
        } finally {
            if (socket != null) {
                try { socket.close(); } catch (Exception ignored) {}
            }
            if (multicastLock != null) {
                try {
                    if (multicastLock.isHeld()) multicastLock.release();
                } catch (Exception ignored) {}
            }
        }

        // Fallback TCP/HTTP paralelo na sub-rede /24 porta 8000 caso o roteador ou Android em economia de energia filtre UDP broadcast
        if (encontrados.isEmpty()) {
            varrerSubredeHttp(encontrados);
        }

        JSONArray arr = new JSONArray();
        for (JSONObject item : encontrados.values()) {
            arr.put(item);
        }
        return arr;
    }

    private static List<String> coletarIpsLocaisIpv4() {
        List<String> ips = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                try {
                    if (!iface.isUp() || iface.isLoopback()) continue;
                    for (InterfaceAddress ia : iface.getInterfaceAddresses()) {
                        InetAddress addr = ia.getAddress();
                        if (addr instanceof Inet4Address) {
                            String host = addr.getHostAddress();
                            if (host != null && !host.startsWith("127.") && !host.startsWith("169.254.") && !ips.contains(host)) {
                                ips.add(host);
                            }
                        }
                    }
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
        return ips;
    }

    private static void varrerSubredeHttp(final Map<String, JSONObject> encontrados) {
        List<String> ipsLocais = coletarIpsLocaisIpv4();
        if (ipsLocais.isEmpty()) return;
        Set<String> prefixos = new HashSet<>();
        List<String> candidatos = new ArrayList<>();
        for (String ip : ipsLocais) {
            String[] p = ip.split("\\.");
            if (p.length != 4) continue;
            String pref = p[0] + "." + p[1] + "." + p[2];
            if (!prefixos.add(pref)) continue;
            for (int h = 1; h <= 254; h++) {
                String alvo = pref + "." + h;
                if (!alvo.equals(ip)) candidatos.add(alvo);
            }
        }
        if (candidatos.isEmpty()) return;

        ExecutorService pool = Executors.newFixedThreadPool(32);
        for (final String alvo : candidatos) {
            pool.execute(() -> {
                Socket s = null;
                try {
                    s = new Socket();
                    s.connect(new InetSocketAddress(alvo, 8000), 250);
                } catch (Exception e) {
                    return;
                } finally {
                    if (s != null) {
                        try { s.close(); } catch (Exception ignored) {}
                    }
                }
                HttpURLConnection conn = null;
                try {
                    URL u = new URL("http://" + alvo + ":8000/api/sync/info");
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setConnectTimeout(700);
                    conn.setReadTimeout(700);
                    conn.setRequestProperty("Accept", "application/json");
                    if (conn.getResponseCode() != 200) return;
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();
                    JSONObject obj = new JSONObject(sb.toString());
                    String ident = !obj.optString("app").isEmpty() ? obj.optString("app") : obj.optString("service");
                    if (!"jarvis-kids-os".equals(ident)) return;
                    String urlLan = "http://" + alvo + ":8000";
                    obj.put("ip", alvo);
                    obj.put("porta", 8000);
                    obj.put("url_lan", urlLan);
                    synchronized (encontrados) {
                        encontrados.put(urlLan, obj);
                    }
                } catch (Exception ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }
        pool.shutdown();
        try {
            pool.awaitTermination(2800, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {}
    }
}

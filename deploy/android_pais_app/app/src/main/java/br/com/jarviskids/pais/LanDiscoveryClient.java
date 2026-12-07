package br.com.jarviskids.pais;

import android.content.Context;
import android.net.wifi.WifiManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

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
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            if (url.contains(".trycloudflare.com") || url.contains(".ngrok")) {
                url = "https://" + url;
            } else {
                url = "http://" + url;
            }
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
                        if (addr instanceof Inet4Address && bcast != null) {
                            alvos.add(bcast);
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

        JSONArray arr = new JSONArray();
        for (JSONObject item : encontrados.values()) {
            arr.put(item);
        }
        return arr;
    }
}

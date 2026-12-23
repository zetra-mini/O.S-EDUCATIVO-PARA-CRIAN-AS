package br.com.jarviskids.os;

import android.content.Context;
import android.os.PowerManager;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Gerenciador singleton do servidor Python embutido via Chaquopy (127.0.0.1:8000).
 */
public final class EmbeddedPythonServer {

    private static final Object LOCK = new Object();
    private static volatile boolean threadIniciada = false;
    private static volatile String ultimoErroMemoria = "";
    private static PowerManager.WakeLock wakeLock;

    private EmbeddedPythonServer() {
    }

    private static File obterDiretorioDados(Context context) {
        File dir = new File(context.getApplicationContext().getFilesDir(), "jarvis_data");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    public static void ensureStarted(Context context) {
        final Context appCtx = context.getApplicationContext();
        synchronized (LOCK) {
            if (threadIniciada) {
                return;
            }
            threadIniciada = true;

            Thread t = new Thread(() -> {
                try {
                    try {
                        PowerManager pm = (PowerManager) appCtx.getSystemService(Context.POWER_SERVICE);
                        if (pm != null && wakeLock == null) {
                            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "JarvisKidsOS::ServerWakeLock");
                            wakeLock.acquire(45000L);
                        }
                    } catch (Exception ignored) {
                    }

                    if (!Python.isStarted()) {
                        Python.start(new AndroidPlatform(appCtx));
                    }
                    String dataDir = obterDiretorioDados(appCtx).getAbsolutePath();
                    Python py = Python.getInstance();
                    // Segredo local: o servidor só aceita como "pais" quem traz este valor (veja LumiSegredoLocal)
                    py.getModule("os").get("environ").callAttr("__setitem__", "LUMI_LOCAL_SECRET", LumiSegredoLocal.obter(appCtx));
                    // Programa do túnel da Cloudflare que o APK traz (lib/arm64-v8a/libcloudflared.so).
                    // Só a pasta de bibliotecas do app pode ser executada no Android 10+.
                    File cloudflared = new File(appCtx.getApplicationInfo().nativeLibraryDir, "libcloudflared.so");
                    if (cloudflared.isFile()) {
                        py.getModule("os").get("environ").callAttr("__setitem__", "LUMI_CLOUDFLARED", cloudflared.getAbsolutePath());
                    }
                    PyObject bootstrap = py.getModule("android_bootstrap");
                    PyObject result = bootstrap.callAttr("iniciar_servidor_embutido", dataDir, 8000);
                    if (result != null) {
                        String msg = result.toString();
                        if (!"ALREADY_RUNNING".equals(msg) && !"STOPPED".equals(msg)) {
                            ultimoErroMemoria = msg;
                        }
                    }
                } catch (Throwable ex) {
                    ultimoErroMemoria = ex.getClass().getSimpleName() + ": " + ex.getMessage();
                } finally {
                    synchronized (LOCK) {
                        threadIniciada = false;
                    }
                }
            }, "JarvisEmbeddedPython");
            t.setDaemon(true);
            t.start();
        }
    }

    public static boolean aguardarServidorPronto(int timeoutMs) {
        long deadline = System.currentTimeMillis() + Math.max(1000, timeoutMs);
        while (System.currentTimeMillis() < deadline) {
            HttpURLConnection conn = null;
            try {
                URL url = new URL("http://127.0.0.1:8000/");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(1000);
                conn.setReadTimeout(1000);
                int code = conn.getResponseCode();
                if (code >= 200 && code < 400) {
                    return true;
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
            try {
                Thread.sleep(250);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return false;
    }

    public static String obterUltimoErro(Context context) {
        File logFile = new File(obterDiretorioDados(context), "android_boot_error.log");
        if (logFile.exists()) {
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(logFile), "UTF-8"))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line).append("\n");
                }
                String txt = sb.toString().trim();
                if (!txt.isEmpty()) {
                    return txt;
                }
            } catch (Exception ignored) {
            }
        }
        return ultimoErroMemoria == null ? "" : ultimoErroMemoria;
    }
}

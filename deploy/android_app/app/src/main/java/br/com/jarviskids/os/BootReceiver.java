package br.com.jarviskids.os;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

public class BootReceiver extends BroadcastReceiver {

    private static final String PREF_NAME = "JarvisKidsPrefs";
    private static final String KEY_APP_MODE = "app_mode";
    private static final String KEY_KIOSK_AUTOBOOT = "kiosk_autoboot";

    @Override
    public void onReceive(Context context, Intent intent) {
        String acao = intent == null ? "" : String.valueOf(intent.getAction());
        boolean ligou = Intent.ACTION_BOOT_COMPLETED.equals(acao)
                || "android.intent.action.QUICKBOOT_POWERON".equals(acao)
                || "com.htc.intent.action.QUICKBOOT_POWERON".equals(acao);
        boolean atualizou = Intent.ACTION_MY_PACKAGE_REPLACED.equals(acao);
        if (!ligou && !atualizou) {
            return;
        }
        // O celular ligou de novo (ex.: depois que a bateria acabou) ou o app foi atualizado:
        // o Lumi volta sozinho (servidor, recados da família, chamadas e o domínio dos pais),
        // sem ninguém precisar abrir a tela.
        LumiServidorService.iniciar(context.getApplicationContext());
        if (atualizou) {
            AppLockMonitorService.garantirEstado(context.getApplicationContext());
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        String modo = prefs.getString(KEY_APP_MODE, "kiosk");
        boolean defaultAutoboot = "kiosk".equals(modo);
        boolean autoBoot = prefs.getBoolean(KEY_KIOSK_AUTOBOOT, defaultAutoboot);
        if (!autoBoot) {
            return;
        }

        AppLockMonitorService.garantirEstado(context.getApplicationContext());

        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        context.startActivity(launch);
    }
}

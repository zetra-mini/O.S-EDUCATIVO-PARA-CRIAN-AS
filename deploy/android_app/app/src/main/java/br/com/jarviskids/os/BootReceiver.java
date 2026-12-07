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
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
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

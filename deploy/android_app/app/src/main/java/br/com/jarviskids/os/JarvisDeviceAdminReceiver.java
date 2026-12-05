package br.com.jarviskids.os;

import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.Toast;

public class JarvisDeviceAdminReceiver extends DeviceAdminReceiver {

    public static ComponentName getComponentName(Context context) {
        return new ComponentName(context.getApplicationContext(), JarvisDeviceAdminReceiver.class);
    }

    private void configurarPoliticasKiosk(Context context) {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) context.getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm == null) return;
            ComponentName admin = getComponentName(context);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && dpm.isDeviceOwnerApp(context.getPackageName())) {
                dpm.setLockTaskPackages(admin, new String[]{context.getPackageName()});
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onEnabled(Context context, Intent intent) {
        super.onEnabled(context, intent);
        configurarPoliticasKiosk(context);
        Toast.makeText(context, "JARVIS Kids OS: Modo Empresarial ativado!", Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onProfileProvisioningComplete(Context context, Intent intent) {
        super.onProfileProvisioningComplete(context, intent);
        configurarPoliticasKiosk(context);
    }
}

# Regras R8 / ProGuard — Lumi Kids OS (br.com.lumikids.kids)
# Ofusca lógica interna contra engenharia reversa preservando Chaquopy, WebView JS Bridge e Manifest.

-optimizationpasses 3
-dontwarn com.chaquo.**
-dontwarn org.json.**

# Chaquopy Python runtime (obrigatório manter intacto)
-keep class com.chaquo.** { *; }
-keep interface com.chaquo.** { *; }

# Bridge Java <-> JavaScript no WebView (@JavascriptInterface)
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class br.com.jarviskids.os.AndroidBridge { *; }

# Componentes declarados no AndroidManifest.xml
-keep class br.com.jarviskids.os.MainActivity { *; }
-keep class br.com.jarviskids.os.PinLockActivity { *; }
-keep class br.com.jarviskids.os.JarvisDeviceAdminReceiver { *; }
-keep class br.com.jarviskids.os.LumiKioskAccessibilityService { *; }
-keep class br.com.jarviskids.os.CinemaService { *; }
-keep class br.com.jarviskids.os.AppLockMonitorService { *; }
-keep class br.com.jarviskids.os.BootReceiver { *; }

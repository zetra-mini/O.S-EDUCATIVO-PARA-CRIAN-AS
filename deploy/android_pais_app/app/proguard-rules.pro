# Regras R8 / ProGuard — Lumi Pais (br.com.lumikids.pais)
# Ofusca código release preservando WebView JS Bridge e componentes do Manifest.

-optimizationpasses 3
-dontwarn org.json.**
-dontwarn com.android.billingclient.**

-keep class com.android.billingclient.** { *; }
-keep interface com.android.billingclient.** { *; }

-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class br.com.jarviskids.pais.MainActivity { *; }
-keep class br.com.jarviskids.pais.ParentMonitorService { *; }
-keep class br.com.jarviskids.pais.BootReceiver { *; }

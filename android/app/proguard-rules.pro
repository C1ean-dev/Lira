# Capacitor's consumer rules preserve Plugin subclasses, their JavaScript
# methods and permission/activity callbacks, including Lira's custom plugins.
# Keep source locations useful when reading an optimized release stack trace.
-keepattributes SourceFile,LineNumberTable

# O R8 (full mode) removia/renomeava classes da camada nativa referenciadas
# na inicialização do Bridge, e o APK release crashava ao abrir, antes do
# lobby: NoClassDefFoundError: androidx.core.content.ContextCompat em
# Bridge.<init> chamado de MainActivity.onCreate (reproduzido no smoke test
# em emulador, scripts/android-smoke.sh). A camada nativa é pequena perto dos
# assets web, então ela fica inteira: Capacitor, Cordova, AndroidX e os
# plugins do Lira não são encolhidos nem ofuscados.
-keep class com.getcapacitor.** { *; }
-keep class org.apache.cordova.** { *; }
-keep class androidx.** { *; }
-keep class com.lira.app.** { *; }

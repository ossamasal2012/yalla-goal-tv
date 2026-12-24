# Keep Android JS / WebView hooks and BuildConfig intact
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.yallagoal.app.MainActivity { *; }
-keep class com.yallagoal.app.BuildConfig { *; }
-keep class androidx.webkit.** { *; }
-dontwarn okio.**
-dontwarn org.conscrypt.**

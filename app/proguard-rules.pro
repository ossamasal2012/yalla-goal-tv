# Keep Android JS / WebView hooks and BuildConfig intact
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.yallagoal.app.MainActivity { *; }
-keep class com.yallagoal.app.TvPlayerActivity { *; }
-keep class com.yallagoal.app.BuildConfig { *; }
-keep class androidx.webkit.** { *; }

# Keep Media3 / ExoPlayer internals required at runtime
-keep class androidx.media3.** { *; }
-dontwarn androidx.media3.**
-dontwarn okio.**
-dontwarn org.conscrypt.**
-dontwarn javax.annotation.**

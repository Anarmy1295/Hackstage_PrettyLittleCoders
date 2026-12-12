# JS bridges are called by name from splash.html and assets/webxr
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }

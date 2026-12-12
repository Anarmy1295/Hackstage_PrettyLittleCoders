// [Owner: Ana]
package com.sona.app

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityOptionsCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Full-screen immersive WebView splash screen displaying assets/splash.html.
 * The animation ends on a "SWIPE UP" hint; MainActivity opens when the user swipes and
 * JS invokes AndroidBridge.onSplashFinished(). The fallback timeout only fires if the
 * page never reports that its animation finished.
 */
@SuppressLint("CustomSplashScreen")
class SplashActivity : AppCompatActivity() {

    private var webView: WebView? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val hasNavigated = AtomicBoolean(false)

    private val fallbackRunnable = Runnable {
        navigateToMain()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        configureImmersiveWindow()

        val splashBgColor = Color.parseColor(SPLASH_BG_HEX)
        window.setBackgroundDrawable(ColorDrawable(splashBgColor))

        // Block accidental back presses while the splash animation is running
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Intentionally ignored during splash transition
            }
        })

        val wv = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(splashBgColor)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = false
                allowFileAccess = true
                @Suppress("DEPRECATION")
                allowFileAccessFromFileURLs = false
                @Suppress("DEPRECATION")
                allowUniversalAccessFromFileURLs = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                mediaPlaybackRequiresUserGesture = true
                cacheMode = WebSettings.LOAD_DEFAULT
            }

            addJavascriptInterface(AndroidBridge(), BRIDGE_NAME)

            webViewClient = object : WebViewClient() {
                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        navigateToMain()
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean {
                    navigateToMain()
                    return true
                }
            }
        }

        webView = wv
        setContentView(wv)

        // Safe fallback in case WebView or JS fails to report completion
        mainHandler.postDelayed(fallbackRunnable, FALLBACK_TIMEOUT_MS)

        wv.loadUrl(SPLASH_ASSET_URL)
    }

    private fun configureImmersiveWindow() {
        WindowCompat.setDecorFitsSystemWindows(window, false)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    private fun navigateToMain() {
        if (!hasNavigated.compareAndSet(false, true)) return

        mainHandler.removeCallbacks(fallbackRunnable)

        if (isFinishing || isDestroyed) return

        val intent = Intent(this, MainActivity::class.java)
        val options = ActivityOptionsCompat.makeCustomAnimation(
            this,
            R.anim.slide_in_up,
            R.anim.hold
        )
        startActivity(intent, options.toBundle())
        finish()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)

        webView?.let { wv ->
            wv.stopLoading()
            wv.removeJavascriptInterface(BRIDGE_NAME)
            (wv.parent as? ViewGroup)?.removeView(wv)
            wv.clearHistory()
            wv.loadUrl("about:blank")
            wv.removeAllViews()
            wv.destroy()
        }
        webView = null

        super.onDestroy()
    }

    private inner class AndroidBridge {
        /** Animation done, waiting for the swipe: the fallback must no longer navigate. */
        @JavascriptInterface
        fun onSplashAnimationDone() {
            mainHandler.post { mainHandler.removeCallbacks(fallbackRunnable) }
        }

        @JavascriptInterface
        fun onSplashFinished() {
            mainHandler.post {
                navigateToMain()
            }
        }
    }

    companion object {
        private const val SPLASH_BG_HEX = "#0F172A"
        private const val SPLASH_ASSET_URL = "file:///android_asset/splash.html"
        private const val BRIDGE_NAME = "AndroidBridge"
        private const val FALLBACK_TIMEOUT_MS = 6500L
    }
}

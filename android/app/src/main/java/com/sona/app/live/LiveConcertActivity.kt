// [Owner: Alex]
package com.sona.app.live

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import com.sona.app.BuildConfig
import com.sona.app.MainActivity
import com.sona.app.data.SonaRepository

/**
 * Live Concert Page: hosts the 360° player from assets/webxr in a full-screen WebView.
 *
 * WebViewAssetLoader serves the assets from https://appassets.androidplatform.net. That is a
 * secure context, which Chromium requires before it delivers gyroscope events to a page.
 * WebView has no immersive WebXR: in the app the player uses gyroscope, Cardboard or drag. The
 * same page offers "Enter VR" when a headset browser opens it (see README.md).
 */
class LiveConcertActivity : AppCompatActivity() {

    private var webView: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val repository = SonaRepository.get(this)
        val concert = intent.getStringExtra(EXTRA_CONCERT_ID)?.let(repository::concert)
        if (concert == null) {
            finish()
            return
        }

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemBars()
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        val bridge = SonaNativeBridge(
            context = applicationContext,
            repository = repository,
            concert = concert,
            onCreateAftermovie = {
                runOnUiThread {
                    startActivity(MainActivity.aftermovieIntent(this, concert.id))
                    finish()
                }
            },
            onClose = { runOnUiThread { finish() } },
        )
        webView = createWebView(bridge).also {
            setContentView(it)
            it.loadUrl(PLAYER_URL)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(bridge: SonaNativeBridge): WebView {
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        return WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0F172A"))
            settings.javaScriptEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            addJavascriptInterface(bridge, BRIDGE_NAME)

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assetLoader.shouldInterceptRequest(request.url)

                // The bridge is exposed to this page, so it must never navigate to another origin
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    Log.e(TAG, "WebView renderer gone (crashed=${detail.didCrash()}), reopening the player")
                    destroyWebView()
                    recreate()
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                    Log.d(TAG, "${message.messageLevel()} ${message.message()} (${message.sourceId()}:${message.lineNumber()})")
                    return true
                }
            }
        }
    }

    override fun onPause() {
        webView?.evaluateJavascript("window.SONA?.pause()", null)
        webView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        webView?.evaluateJavascript("window.SONA?.resume()", null)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onDestroy() {
        destroyWebView()
        super.onDestroy()
    }

    private fun destroyWebView() {
        webView?.let { wv ->
            (wv.parent as? ViewGroup)?.removeView(wv)
            wv.removeJavascriptInterface(BRIDGE_NAME)
            wv.destroy()
        }
        webView = null
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    companion object {
        private const val TAG = "SonaLive"
        private const val BRIDGE_NAME = "SonaNative"
        private const val EXTRA_CONCERT_ID = "concertId"
        private const val PLAYER_URL = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}/assets/webxr/index.html"

        fun intent(context: Context, concertId: String): Intent =
            Intent(context, LiveConcertActivity::class.java).putExtra(EXTRA_CONCERT_ID, concertId)
    }
}

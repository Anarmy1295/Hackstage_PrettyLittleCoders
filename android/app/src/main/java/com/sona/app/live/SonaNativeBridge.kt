// [Owner: Alex] window.SonaNative in assets/webxr. Contract: HACKATHON_PLAN.md section 5.
package com.sona.app.live

import android.content.Context
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import android.webkit.JavascriptInterface
import com.sona.app.data.Concert
import com.sona.app.data.HypeInput
import com.sona.app.data.SonaJson
import com.sona.app.data.SonaRepository
import com.sona.app.data.UserSettings
import kotlinx.serialization.Serializable

@Serializable
internal data class LiveSession(val concert: Concert, val settings: UserSettings)

/** Methods run on WebView's JavaBridge thread, so UI work must be posted to the main thread. */
class SonaNativeBridge(
    private val context: Context,
    private val repository: SonaRepository,
    private val concert: Concert,
    private val onCreateAftermovie: () -> Unit,
    private val onClose: () -> Unit,
) {
    /** {concert, settings} for this session. */
    @JavascriptInterface
    fun getSession(): String {
        val settings = repository.currentUserNow()?.settings ?: UserSettings()
        return SonaJson.encodeToString(LiveSession.serializer(), LiveSession(concert, settings))
    }

    /** Takes a HypeInput JSON, writes hype_moments.json and returns the new id, or "" when rejected. */
    @JavascriptInterface
    fun saveHype(json: String): String = try {
        val input = SonaJson.decodeFromString(HypeInput.serializer(), json)
        repository.saveHype(concert.id, input)?.id.orEmpty()
    } catch (e: IllegalArgumentException) {
        Log.e("SonaNative", "Rejected HYPE: $json", e)
        ""
    }

    @JavascriptInterface
    fun vibrate(ms: Int) {
        val vibrator = context.getSystemService(Vibrator::class.java) ?: return
        vibrator.vibrate(VibrationEffect.createOneShot(ms.coerceIn(1, 500).toLong(), VibrationEffect.DEFAULT_AMPLITUDE))
    }

    @JavascriptInterface
    fun openAftermovie() = onCreateAftermovie()

    @JavascriptInterface
    fun close() = onClose()
}

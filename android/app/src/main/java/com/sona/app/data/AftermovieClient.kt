// [Owner: Claudia] Talks to the FFmpeg renderer in backend/ (laptop, over adb reverse).
package com.sona.app.data

import com.sona.app.BuildConfig
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.serialization.Serializable

@Serializable
data class AftermovieMoment(val t: Double, val yaw: Double, val pitch: Double, val cameraId: String)

@Serializable
data class AftermovieRequest(
    val mediaId: String,                    // folder name in backend/media/
    val title: String,
    val clipSec: Int,
    val mix: Double,
    val moments: List<AftermovieMoment>,
)

@Serializable
data class AftermovieJob(
    val jobId: String,
    val status: String,                     // queued | rendering | done | failed
    val progress: Double = 0.0,
    val url: String? = null,                // path on the backend, e.g. /media/out/aft_1a2b.mp4
    val fallback: Boolean = false,          // true = the pre-rendered demo clip was served
    val error: String? = null,
)

object AftermovieClient {
    /** Starts a render and emits the job every second until it is done or failed. */
    fun render(concert: Concert, moments: List<HypeMoment>, clipSec: Int): Flow<AftermovieJob> = flow {
        val request = AftermovieRequest(
            mediaId = concert.media.videoFull.substringBefore('/'),
            title = concert.title,
            clipSec = clipSec,
            mix = moments.map { it.mix }.average(),
            moments = moments.map { AftermovieMoment(it.t, it.yaw, it.pitch, it.cameraId) },
        )
        var job = call("POST", "/api/v1/aftermovies", SonaJson.encodeToString(AftermovieRequest.serializer(), request))
        emit(job)
        while (job.status == "queued" || job.status == "rendering") {
            delay(1000)
            job = call("GET", "/api/v1/aftermovies/${job.jobId}")
            emit(job)
        }
    }.catch { e ->
        if (e !is IOException) throw e
        emit(AftermovieJob("", "failed", error = "The renderer is not reachable (${e.message})."))
    }.flowOn(Dispatchers.IO)

    fun absoluteUrl(path: String) = BuildConfig.BACKEND_URL + path

    private fun call(method: String, path: String, body: String? = null): AftermovieJob {
        val connection = URL(absoluteUrl(path)).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 3000
            connection.readTimeout = 10000
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.encodeToByteArray()) }
            }
            if (connection.responseCode !in 200..299) throw IOException("HTTP ${connection.responseCode}")
            val text = connection.inputStream.bufferedReader().use { it.readText() }
            return SonaJson.decodeFromString(AftermovieJob.serializer(), text)
        } catch (e: IllegalArgumentException) {
            throw IOException("unexpected response", e)
        } finally {
            connection.disconnect()
        }
    }
}

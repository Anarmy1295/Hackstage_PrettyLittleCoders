// [Owner: Claudia] Uses Ana's shared components.
package com.sona.app.ui.aftermovie

import android.content.Intent
import android.net.Uri
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sona.app.data.AftermovieClient
import com.sona.app.data.AftermovieJob
import com.sona.app.data.HypeMoment
import com.sona.app.data.SonaRepository
import com.sona.app.ui.components.Pill
import com.sona.app.ui.components.PrimaryButton
import com.sona.app.ui.components.ScreenTitle
import com.sona.app.ui.components.SecondaryButton
import com.sona.app.ui.components.SectionTitle
import com.sona.app.ui.components.SonaCard
import com.sona.app.ui.theme.SonaColors
import com.sona.app.ui.theme.SonaType
import kotlinx.coroutines.launch

/** Saved HYPE moments of one concert -> 9:16 clip rendered by the backend. */
@Composable
fun AftermovieScreen(repository: SonaRepository, concertId: String, onOpenLive: (String) -> Unit) {
    val concert = repository.concert(concertId) ?: return
    val moments by remember(concertId) { repository.hypeMoments(concertId) }.collectAsStateWithLifecycle(emptyList())
    var job by remember { mutableStateOf<AftermovieJob?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val rendering = job?.status == "queued" || job?.status == "rendering"

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenTitle("Aftermovie")
        Text(concert.title, color = SonaColors.Text2)

        job?.url?.takeIf { job?.status == "done" }?.let { path ->
            val url = AftermovieClient.absoluteUrl(path)
            AndroidView(
                factory = { ctx ->
                    VideoView(ctx).apply {
                        setMediaController(MediaController(ctx).also { it.setAnchorView(this) })
                        setOnPreparedListener { start() }
                        setVideoURI(Uri.parse(url))
                    }
                },
                modifier = Modifier.fillMaxWidth().aspectRatio(9f / 16f),
            )
            if (job?.fallback == true) Pill("DEMO CLIP", SonaColors.Mint)
            // Phase 2: replace with a FileProvider share sheet and MediaStore save
            SecondaryButton(
                "Download",
                { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) },
                Modifier.fillMaxWidth(),
            )
        }

        SonaCard {
            SectionTitle("Your HYPE moments")
            if (moments.isEmpty()) Text("No moments yet. Press HYPE during the concert.")
            moments.forEach { MomentRow(it, onDelete = { repository.deleteHype(it.id) }) }
        }

        job?.error?.let { Text(it, color = SonaColors.Error) }
        if (rendering) {
            LinearProgressIndicator(
                progress = { job?.progress?.toFloat() ?: 0f },
                modifier = Modifier.fillMaxWidth(),
                trackColor = SonaColors.Border,
            )
        }

        if (moments.isEmpty()) {
            PrimaryButton("Enter the concert", { onOpenLive(concertId) }, Modifier.fillMaxWidth())
        } else {
            PrimaryButton(
                if (rendering) "Rendering…" else "Create Aftermovie",
                onClick = {
                    val clipSec = repository.currentUserNow()?.settings?.aftermovieClipSec ?: 8
                    job = AftermovieJob(jobId = "", status = "queued")
                    scope.launch { AftermovieClient.render(concert, moments, clipSec).collect { job = it } }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = !rendering,
            )
        }
    }
}

@Composable
private fun MomentRow(moment: HypeMoment, onDelete: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        val seconds = moment.t.toInt()
        Text("%02d:%02d".format(seconds / 60, seconds % 60), style = SonaType.Tech, color = SonaColors.Pink)
        Text(
            "${moment.cameraId} · ${moment.source}",
            style = MaterialTheme.typography.bodySmall,
            color = SonaColors.Text2,
            modifier = Modifier.weight(1f).padding(start = 12.dp),
        )
        IconButton(onDelete) { Icon(Icons.Default.Delete, contentDescription = "Delete moment", tint = SonaColors.Text2) }
    }
}

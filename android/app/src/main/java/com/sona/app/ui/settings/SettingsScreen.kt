// [Owner: Ana] Spec: PLAN_INITIAL.md section 11. Values live in users.json (user.settings).
package com.sona.app.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sona.app.BuildConfig
import com.sona.app.data.SonaRepository
import com.sona.app.data.UserSettings
import com.sona.app.ui.components.ScreenTitle
import com.sona.app.ui.components.SecondaryButton
import com.sona.app.ui.components.SectionTitle
import com.sona.app.ui.components.SonaCard
import com.sona.app.ui.components.SwitchRow
import com.sona.app.ui.theme.SonaColors
import kotlin.math.roundToInt

@Composable
fun SettingsScreen(repository: SonaRepository) {
    val user by repository.currentUser.collectAsStateWithLifecycle(repository.currentUserNow())
    val settings = user?.settings
    val update: ((UserSettings) -> UserSettings) -> Unit = { repository.updateSettings(it) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenTitle("Settings")
        if (settings == null) {
            SonaCard { Text("Sign in to change your settings.") }
        } else {
            SettingsForm(settings, update)
        }
        SonaCard {
            SectionTitle("About & demo")
            Text("SONA ${BuildConfig.VERSION_NAME}", color = SonaColors.Text2)
            SecondaryButton("Reset demo data", repository::resetDemoData, Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun SettingsForm(s: UserSettings, update: ((UserSettings) -> UserSettings) -> Unit) {
    SonaCard {
        SectionTitle("Viewing")
        Choice("Viewing mode", listOf("auto" to "Auto", "gyro" to "Gyroscope", "cardboard" to "Cardboard", "drag" to "Drag"), s.viewingMode) { v -> update { it.copy(viewingMode = v) } }
        Choice("360° quality", listOf("auto" to "Auto", "full" to "High", "lite" to "Lite"), s.quality) { v -> update { it.copy(quality = v) } }
        Choice("Default camera", listOf("stage" to "On Stage", "golden" to "Golden Circle", "crane" to "Crane"), s.defaultCamera) { v -> update { it.copy(defaultCamera = v) } }
        SliderRow("Field of view", s.fovDeg.toFloat(), 60f..90f, { "${it.roundToInt()}°" }) { v -> update { it.copy(fovDeg = v.roundToInt()) } }
        SliderRow("Gyroscope sensitivity", s.gyroSensitivity.toFloat(), 0.5f..1.5f, { "%.1f×".format(it) }) { v -> update { it.copy(gyroSensitivity = oneDecimal(v)) } }
        SwitchRow("Reduce motion", s.reduceMotion, { v -> update { it.copy(reduceMotion = v) } }, "Fade instead of the teleport effect")
    }
    SonaCard {
        SectionTitle("Audio")
        SliderRow("Default mix", s.defaultMix.toFloat(), 0f..1f, { "${(it * 100).roundToInt()}% crowd" }) { v -> update { it.copy(defaultMix = oneDecimal(v)) } }
        SwitchRow("Spatial audio", s.spatialAudio, { v -> update { it.copy(spatialAudio = v) } }, "Best with headphones")
    }
    SonaCard {
        SectionTitle("HYPE & Aftermovie")
        SwitchRow("Automatic HYPE capture", s.autoHype, { v -> update { it.copy(autoHype = v) } })
        Choice("Sensitivity", listOf("low" to "Low", "medium" to "Medium", "high" to "High"), s.hypeSensitivity) { v -> update { it.copy(hypeSensitivity = v) } }
        SwitchRow("Haptic feedback", s.haptics, { v -> update { it.copy(haptics = v) } })
        Choice("Clip length per moment", listOf(6 to "6 s", 8 to "8 s", 10 to "10 s"), s.aftermovieClipSec) { v -> update { it.copy(aftermovieClipSec = v) } }
    }
    SonaCard {
        SectionTitle("General & privacy")
        Choice("Language", listOf("ro" to "Română", "en" to "English"), s.language) { v -> update { it.copy(language = v) } }
        SwitchRow("Concert reminders", s.notifyConcertStart, { v -> update { it.copy(notifyConcertStart = v) } })
        SwitchRow("Marketing emails", s.marketingConsent, { v -> update { it.copy(marketingConsent = v) } })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Choice(title: String, options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit) {
    Text(title, style = MaterialTheme.typography.bodyMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (value, label) ->
            FilterChip(selected = value == selected, onClick = { onSelect(value) }, label = { Text(label) })
        }
    }
}

/** Saves only when the finger lifts, so dragging does not rewrite users.json on every frame. */
@Composable
private fun SliderRow(
    title: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    format: (Float) -> String,
    onChange: (Float) -> Unit,
) {
    var dragged by remember(value) { mutableStateOf(value) }
    Text("$title: ${format(dragged)}", style = MaterialTheme.typography.bodyMedium)
    Slider(
        dragged,
        onValueChange = { dragged = it },
        valueRange = range,
        onValueChangeFinished = { onChange(dragged) },
        colors = SliderDefaults.colors(inactiveTrackColor = SonaColors.Border),
    )
}

private fun oneDecimal(value: Float) = (value * 10).roundToInt() / 10.0

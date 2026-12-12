// [Owner: Ana]
package com.sona.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import kotlin.math.PI
import kotlin.math.sin

private const val TAU = (2 * PI).toFloat()

/** Animated card background, chosen per concert by `cardVisual` in concerts.json. Loops every 4 s. */
@Composable
fun ConcertVisual(visual: String, accent: Color, modifier: Modifier = Modifier) {
    val phase by rememberInfiniteTransition(label = "card").animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(4000, easing = LinearEasing)),
        label = "phase",
    )
    Canvas(modifier) {
        when (visual) {
            "equalizer" -> equalizer(phase, accent)
            "particles" -> particles(phase, accent)
            "laser-sweep" -> laserSweep(phase, accent)
            else -> pulseRings(phase, accent)
        }
    }
}

private fun DrawScope.pulseRings(phase: Float, accent: Color) {
    val center = Offset(size.width * 0.72f, size.height * 0.45f)
    repeat(4) { i ->
        val p = (phase + i / 4f) % 1f
        drawCircle(accent.copy(alpha = (1 - p) * 0.6f), radius = p * size.height * 0.9f, center = center, style = Stroke(5f))
    }
}

private fun DrawScope.equalizer(phase: Float, accent: Color) {
    val bars = 24
    val step = size.width / bars
    repeat(bars) { i ->
        val level = 0.35f + 0.3f * sin(phase * TAU * 2 + i * 0.9f) * sin(phase * TAU + i * 0.4f)
        val height = size.height * level
        drawRoundRect(
            accent.copy(alpha = 0.35f),
            topLeft = Offset(i * step + step * 0.2f, size.height - height),
            size = Size(step * 0.6f, height),
            cornerRadius = CornerRadius(step * 0.3f),
        )
    }
}

private fun DrawScope.particles(phase: Float, accent: Color) {
    repeat(48) { i ->
        // Deterministic pseudo-random layout, so there is nothing to remember between frames
        val x = (i * 0.754878f) % 1f
        val y = ((i * 0.569840f) % 1f - phase + 1f) % 1f
        val twinkle = 0.5f + 0.5f * sin(phase * TAU * 2 + i)
        drawCircle(
            (if (i % 3 == 0) accent else Color.White).copy(alpha = 0.15f + 0.55f * twinkle),
            radius = 2f + (i % 4) * 1.5f,
            center = Offset(x * size.width, y * size.height),
        )
    }
}

private fun DrawScope.laserSweep(phase: Float, accent: Color) {
    val origin = Offset(size.width * 0.75f, 0f)
    repeat(5) { i ->
        val swing = sin(phase * TAU + i * 0.7f)
        val end = Offset(size.width * (0.5f + 0.7f * swing), size.height)
        drawLine(
            Brush.linearGradient(listOf(accent.copy(alpha = 0.85f), accent.copy(alpha = 0f)), origin, end),
            origin, end, strokeWidth = 6f,
        )
    }
}

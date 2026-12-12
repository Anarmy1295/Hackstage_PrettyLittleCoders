// [Owner: Ana] The only place in Kotlin with hex colours. Web mirror: assets/webxr/css/tokens.css
package com.sona.app.ui.theme

import androidx.compose.ui.graphics.Color

object SonaColors {
    val Bg = Color(0xFF0F172A)
    val Cyan = Color(0xFF21FAFF)       // main CTAs, active state, focus
    val Mint = Color(0xFF9EEFE5)       // secondary accent, borders, "stage" side of the mixer
    val Pink = Color(0xFFDF74B5)       // HYPE, LIVE badge, "crowd" side of the mixer
    val White = Color(0xFFFAFBFD)      // primary text

    val Surface = Color(0xFF17223D)    // glass card (28,43,78 at 42%) flattened over Bg
    val SurfaceDeep = Color(0xFF0B1222) // drawer, sheets
    val Text2 = White.copy(alpha = 0.70f)
    val Border = Mint.copy(alpha = 0.22f)
    val Error = Color(0xFFFF6B6B)      // form validation only

    fun accent(name: String) = when (name) {
        "pink" -> Pink
        "mint" -> Mint
        else -> Cyan
    }
}

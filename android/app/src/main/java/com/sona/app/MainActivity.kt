// [Owner: Ana]
package com.sona.app

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.sona.app.data.SonaRepository
import com.sona.app.ui.nav.SonaApp
import com.sona.app.ui.theme.SonaTheme

/** Hosts every native screen. The splash opens it; the Live page is its own activity. */
class MainActivity : ComponentActivity() {

    private var aftermovieConcertId by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val bars = SystemBarStyle.dark(Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        if (savedInstanceState == null) readExtras(intent)

        val repository = SonaRepository.get(this)
        setContent {
            SonaTheme {
                SonaApp(
                    repository = repository,
                    aftermovieConcertId = aftermovieConcertId,
                    onAftermovieOpened = { aftermovieConcertId = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        readExtras(intent)
    }

    private fun readExtras(intent: Intent) {
        aftermovieConcertId = intent.getStringExtra(EXTRA_AFTERMOVIE)
    }

    companion object {
        private const val EXTRA_AFTERMOVIE = "aftermovieConcertId"

        /** Live page -> "Create Aftermovie". */
        fun aftermovieIntent(context: Context, concertId: String): Intent =
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(EXTRA_AFTERMOVIE, concertId)
    }
}

// [Owner: Ana]
package com.sona.app.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sona.app.data.Concert
import com.sona.app.data.ConcertStatus
import com.sona.app.data.RedeemError
import com.sona.app.data.RedeemResult
import com.sona.app.data.SonaRepository
import com.sona.app.ui.components.ConcertVisual
import com.sona.app.ui.components.Pill
import com.sona.app.ui.components.PrimaryButton
import com.sona.app.ui.components.ScreenTitle
import com.sona.app.ui.components.SonaCard
import com.sona.app.ui.components.SonaTextField
import com.sona.app.ui.theme.SonaColors
import com.sona.app.ui.theme.SonaType
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

/** "My Concerts": live and upcoming cards open the Live page, past ones open the Aftermovie. */
@Composable
fun HomeScreen(
    repository: SonaRepository,
    onOpenLive: (String) -> Unit,
    onOpenAftermovie: (String) -> Unit,
    onOpenProfile: () -> Unit,
) {
    val user by repository.currentUser.collectAsStateWithLifecycle(repository.currentUserNow())
    val concerts by repository.myConcerts.collectAsStateWithLifecycle(emptyList())
    var showCodeSheet by rememberSaveable { mutableStateOf(false) }

    Box(Modifier.fillMaxSize()) {
        LazyVerticalGrid(
            columns = GridCells.Adaptive(320.dp),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item(span = { GridItemSpan(maxLineSpan) }) { ScreenTitle("My Concerts") }
            items(concerts, key = { it.id }) { concert ->
                ConcertCard(
                    concert,
                    onClick = { if (concert.status == ConcertStatus.ENDED) onOpenAftermovie(concert.id) else onOpenLive(concert.id) },
                    modifier = Modifier.animateItem(),
                )
            }
            if (user == null) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    SonaCard {
                        Text("Sign in to see your concerts.")
                        PrimaryButton("Go to Profile", onOpenProfile)
                    }
                }
            } else if (concerts.isEmpty()) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    SonaCard { Text("No concerts yet. Add the code from your ticket email.") }
                }
            }
        }
        if (user != null) {
            FloatingActionButton(
                onClick = { showCodeSheet = true },
                shape = CircleShape,
                modifier = Modifier.align(Alignment.BottomEnd).padding(24.dp),
            ) { Icon(Icons.Default.Add, contentDescription = "Add access code") }
        }
    }

    if (showCodeSheet) AccessCodeSheet(repository, onDismiss = { showCodeSheet = false })
}

@Composable
private fun ConcertCard(concert: Concert, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val accent = SonaColors.accent(concert.accent)
    val shape = MaterialTheme.shapes.medium
    Box(
        modifier
            .fillMaxWidth()
            .aspectRatio(16f / 9f)
            .clip(shape)
            .background(SonaColors.Surface)
            .border(1.dp, SonaColors.Border, shape)
            .clickable(onClick = onClick),
    ) {
        ConcertVisual(concert.cardVisual, accent, Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.35f to SonaColors.Bg.copy(alpha = 0f), 1f to SonaColors.Bg)))
        when (concert.status) {
            ConcertStatus.LIVE -> Pill("LIVE", SonaColors.Pink, Modifier.align(Alignment.TopStart).padding(16.dp))
            ConcertStatus.ENDED -> Pill("AFTERMOVIE", SonaColors.Mint, Modifier.align(Alignment.TopStart).padding(16.dp))
            ConcertStatus.UPCOMING -> Unit
        }
        Column(Modifier.align(Alignment.BottomStart).padding(16.dp)) {
            Text(concert.title, style = MaterialTheme.typography.headlineMedium)
            Text("${concert.artist} · ${concert.venue}, ${concert.city}", style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
            Text(formatDate(concert.startsAt), style = SonaType.Tech, color = accent, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AccessCodeSheet(repository: SonaRepository, onDismiss: () -> Unit) {
    var code by rememberSaveable { mutableStateOf("SONA-") }
    var error by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier.padding(horizontal = 24.dp).padding(bottom = 24.dp).navigationBarsPadding().imePadding(),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text("Add a concert", style = MaterialTheme.typography.headlineMedium)
            Text("Enter the code from your ticket email.", color = SonaColors.Text2)
            SonaTextField(
                value = code,
                onValueChange = { code = it.uppercase().take(14); error = null },
                label = "Access code (SONA-XXXX-XXXX)",
                error = error,
            )
            PrimaryButton(
                "Connect",
                onClick = {
                    when (val result = repository.redeemCode(code)) {
                        is RedeemResult.Success -> onDismiss()
                        is RedeemResult.Failure -> error = message(result.error)
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

private fun message(error: RedeemError) = when (error) {
    RedeemError.INVALID_FORMAT -> "Codes look like SONA-XXXX-XXXX."
    RedeemError.CODE_NOT_FOUND -> "We can't find this code. Check your ticket email."
    RedeemError.CODE_ALREADY_USED -> "This code was already used by another account."
    RedeemError.ALREADY_IN_YOUR_CONCERTS -> "This concert is already in your list."
    RedeemError.SIGNED_OUT -> "Sign in first."
}

// Digits only: Orbitron has no Romanian diacritics for month names
private val dateFormat = DateTimeFormatter.ofPattern("dd.MM.yyyy · HH:mm")
private fun formatDate(iso: String) = OffsetDateTime.parse(iso).format(dateFormat)

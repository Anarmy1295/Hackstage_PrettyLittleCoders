// [Owner: Ana]
package com.sona.app.ui.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sona.app.data.SonaRepository
import com.sona.app.data.User
import com.sona.app.ui.components.PrimaryButton
import com.sona.app.ui.components.SecondaryButton
import com.sona.app.ui.components.SectionTitle
import com.sona.app.ui.components.SonaCard
import com.sona.app.ui.components.SonaTextField
import com.sona.app.ui.theme.SonaColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun ProfileScreen(repository: SonaRepository) {
    val user by repository.currentUser.collectAsStateWithLifecycle(repository.currentUserNow())

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Standard icon for everyone: there is no avatar upload
        Icon(Icons.Default.AccountCircle, contentDescription = null, tint = SonaColors.Mint, modifier = Modifier.size(112.dp))
        val current = user
        if (current == null) SignedOut(repository) else SignedIn(repository, current)
    }
}

@Composable
private fun SignedIn(repository: SonaRepository, user: User) {
    var changingPassword by remember { mutableStateOf(false) }
    var notice by remember { mutableStateOf<String?>(null) }

    Text(user.username, style = MaterialTheme.typography.headlineLarge)
    SonaCard {
        Text("Email", style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
        Text(user.email)
        Text("Password", style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
        Text("********")
        notice?.let { Text(it, color = SonaColors.Mint) }
    }
    if (changingPassword) {
        CredentialForm(
            title = "Change password",
            fields = listOf(Field("Current password", true), Field("New password (min. 10 characters)", true)),
            submitLabel = "Save password",
            onSubmit = { (current, new) -> repository.changePassword(current, new) },
            onSuccess = { changingPassword = false; notice = "Password changed." },
        )
    } else {
        SecondaryButton("Change password", { changingPassword = true; notice = null }, Modifier.fillMaxWidth())
    }
    SecondaryButton("Sign out", repository::signOut, Modifier.fillMaxWidth(), borderColor = SonaColors.Error)
}

@Composable
private fun SignedOut(repository: SonaRepository) {
    var creating by remember { mutableStateOf(false) }

    if (creating) {
        CredentialForm(
            title = "Create account",
            fields = listOf(Field("Username"), Field("Email", type = KeyboardType.Email), Field("Password (min. 10 characters)", true)),
            submitLabel = "Create account",
            onSubmit = { (username, email, password) -> repository.createAccount(username, email, password) },
        )
    } else {
        CredentialForm(
            title = "Sign in",
            fields = listOf(Field("Username"), Field("Password", true)),
            submitLabel = "Sign in",
            onSubmit = { (username, password) ->
                if (repository.signIn(username, password)) null else "Wrong username or password."
            },
        )
    }
    SecondaryButton(
        if (creating) "I already have an account" else "Create account",
        { creating = !creating },
        Modifier.fillMaxWidth(),
    )
}

private class Field(val label: String, val isPassword: Boolean = false, val type: KeyboardType = KeyboardType.Text)

/** [onSubmit] returns an error message or null. It runs off the main thread: password hashing is slow. */
@Composable
private fun CredentialForm(
    title: String,
    fields: List<Field>,
    submitLabel: String,
    onSubmit: (List<String>) -> String?,
    onSuccess: () -> Unit = {},
) {
    val scope = rememberCoroutineScope()
    var values by remember(title) { mutableStateOf(fields.map { "" }) }
    var error by remember(title) { mutableStateOf<String?>(null) }
    var busy by remember(title) { mutableStateOf(false) }

    SonaCard {
        SectionTitle(title)
        fields.forEachIndexed { i, field ->
            SonaTextField(
                value = values[i],
                onValueChange = { text -> values = values.toMutableList().also { it[i] = text }; error = null },
                label = field.label,
                isPassword = field.isPassword,
                keyboardType = if (field.isPassword) KeyboardType.Password else field.type,
            )
        }
        error?.let { Text(it, color = SonaColors.Error, style = MaterialTheme.typography.bodySmall) }
        PrimaryButton(
            submitLabel,
            onClick = {
                busy = true
                scope.launch {
                    error = withContext(Dispatchers.Default) { onSubmit(values) }
                    busy = false
                    if (error == null) onSuccess()
                }
            },
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy && values.all { it.isNotBlank() },
        )
    }
}

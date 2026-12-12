// [Owner: Ana] Legal requirements per step: PLAN_INITIAL.md section 10.
package com.sona.app.ui.rental

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sona.app.data.Concert
import com.sona.app.data.ConcertStatus
import com.sona.app.data.EasyboxLocker
import com.sona.app.data.Rental
import com.sona.app.data.RentalContact
import com.sona.app.data.RentalPrice
import com.sona.app.data.RentalPricing
import com.sona.app.data.SonaRepository
import com.sona.app.data.User
import com.sona.app.ui.components.CheckboxRow
import com.sona.app.ui.components.PrimaryButton
import com.sona.app.ui.components.ScreenTitle
import com.sona.app.ui.components.SectionTitle
import com.sona.app.ui.components.SonaCard
import com.sona.app.ui.components.SonaTextField
import com.sona.app.ui.components.SwitchRow
import com.sona.app.ui.theme.SonaColors
import com.sona.app.ui.theme.SonaType

private val REQUIRED_DOCS = listOf("terms", "rental_policy", "privacy_notice", "age_18")

/** "Rent & Join": everything on one page, pre-filled from the profile so a returning user needs < 20 s. */
@Composable
fun RentalScreen(repository: SonaRepository, onJoin: (String) -> Unit, onOpenProfile: () -> Unit) {
    val user by repository.currentUser.collectAsStateWithLifecycle(repository.currentUserNow())
    val myConcerts by repository.myConcerts.collectAsStateWithLifecycle(emptyList())
    val lockers by repository.easyboxLockers.collectAsStateWithLifecycle(emptyList())
    val rentable = myConcerts.filter { it.status != ConcertStatus.ENDED }
    var confirmed by remember { mutableStateOf<Rental?>(null) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenTitle("Rent & Join")
        val current = user
        val rental = confirmed
        when {
            rental != null -> Confirmation(rental, lockers.find { it.id == rental.lockerId }, onJoin)
            current == null -> SonaCard {
                Text("Sign in to rent a VR headset.")
                PrimaryButton("Go to Profile", onOpenProfile)
            }
            rentable.isEmpty() -> SonaCard { Text("Add a concert first: the rental period follows the concert date.") }
            else -> RentalForm(repository, current, rentable, lockers, onConfirmed = { confirmed = it })
        }
    }
}

@Composable
private fun RentalForm(
    repository: SonaRepository,
    user: User,
    concerts: List<Concert>,
    lockers: List<EasyboxLocker>,
    onConfirmed: (Rental) -> Unit,
) {
    var concert by remember { mutableStateOf(concerts.first()) }
    var pickedLockerId by remember { mutableStateOf<String?>(null) }
    var contact by remember { mutableStateOf(RentalContact(user.firstName, user.lastName, user.email, user.phone)) }
    var hygieneKit by remember { mutableStateOf(true) }
    var tryBeforeYouBuy by remember { mutableStateOf(false) }
    val consents = remember { mutableStateMapOf<String, Boolean>() }

    val nearby = lockers.filter { it.city == concert.city && it.available }
    val lockerId = nearby.find { it.id == pickedLockerId }?.id ?: nearby.firstOrNull()?.id
    val price = RentalPricing.quote(hygieneKit)
    val contactComplete = with(contact) {
        firstName.isNotBlank() && lastName.isNotBlank() && '@' in email && phone.count(Char::isDigit) >= 10
    }

    SonaCard {
        SectionTitle("1 · Concert & easybox")
        concerts.forEach { item ->
            RadioRow("${item.title} (${item.city})", selected = item.id == concert.id) { concert = item }
        }
        HorizontalDivider(color = SonaColors.Border)
        if (nearby.isEmpty()) Text("No easybox with a free headset in ${concert.city} yet.", color = SonaColors.Error)
        nearby.forEach { locker ->
            RadioRow(locker.name, "${locker.address} · ${locker.openHours}", locker.id == lockerId) { pickedLockerId = locker.id }
        }
    }

    SonaCard {
        SectionTitle("2 · Contact")
        SonaTextField(contact.firstName, { contact = contact.copy(firstName = it) }, "First name")
        SonaTextField(contact.lastName, { contact = contact.copy(lastName = it) }, "Last name")
        SonaTextField(contact.email, { contact = contact.copy(email = it) }, "Email", keyboardType = KeyboardType.Email)
        SonaTextField(contact.phone, { contact = contact.copy(phone = it) }, "Phone (+40…)", keyboardType = KeyboardType.Phone)
    }

    SonaCard {
        SectionTitle("3 · Options")
        SwitchRow("Hygiene kit", hygieneKit, { hygieneKit = it }, "Disposable face cover and wipes, ${ron(RentalPricing.HYGIENE_KIT_RON)}")
        SwitchRow(
            "Try Before You Buy", tryBeforeYouBuy, { tryBeforeYouBuy = it },
            "Keep it for ${ron(RentalPricing.PURCHASE_PRICE_RON)}; the rental price is deducted",
        )
        PriceTable(price, hygieneKit)
    }

    SonaCard {
        SectionTitle("4 · Agreements")
        ConsentRow(consents, "terms", "I accept the Terms & Conditions.")
        ConsentRow(consents, "rental_policy", "I accept the Rental Policy, including the deposit and damage terms.")
        ConsentRow(consents, "privacy_notice", "I have read the Privacy Notice (GDPR).")
        ConsentRow(consents, "age_18", "I am at least 18 years old.")
        ConsentRow(consents, "marketing", "Optional: email me about new concerts.")
        // Wording required by consumer law (PLAN_INITIAL.md section 10, item 9)
        PrimaryButton(
            "Comandă cu obligație de plată · ${ron(price.grossRon)}",
            onClick = {
                val locker = lockerId ?: return@PrimaryButton
                val docs = (REQUIRED_DOCS + "marketing").associateWith { consents[it] == true }
                repository.createRental(concert, locker, contact, hygieneKit, tryBeforeYouBuy, docs)?.let(onConfirmed)
            },
            modifier = Modifier.fillMaxWidth(),
            enabled = lockerId != null && contactComplete && REQUIRED_DOCS.all { consents[it] == true },
        )
        Text("Demo payment: no card is charged.", style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
    }
}

@Composable
private fun ConsentRow(consents: MutableMap<String, Boolean>, doc: String, text: String) =
    CheckboxRow(text, consents[doc] == true) { consents[doc] = it }

@Composable
private fun RadioRow(title: String, subtitle: String? = null, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).selectable(selected, role = Role.RadioButton, onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        RadioButton(selected, onClick = null)
        Column {
            Text(title, style = MaterialTheme.typography.bodyMedium)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
        }
    }
}

@Composable
private fun PriceTable(price: RentalPrice, hygieneKit: Boolean) {
    PriceRow("VR headset rental", RentalPricing.HEADSET_RON)
    PriceRow("easybox delivery", RentalPricing.LOCKER_DELIVERY_RON)
    if (hygieneKit) PriceRow("Hygiene kit", RentalPricing.HYGIENE_KIT_RON)
    HorizontalDivider(color = SonaColors.Border)
    PriceRow("Net", price.netRon)
    PriceRow("VAT 21%", price.vatRon)
    PriceRow("Total charged now", price.grossRon, highlight = true)
    Text(
        "Deposit: ${ron(price.depositRon)} held on your card, not charged. Released after the headset is returned and checked.",
        style = MaterialTheme.typography.bodySmall,
        color = SonaColors.Text2,
    )
}

@Composable
private fun PriceRow(label: String, amount: Double, highlight: Boolean = false) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        val style = if (highlight) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodySmall
        Text(label, style = style)
        Text(ron(amount), style = style, color = if (highlight) SonaColors.Cyan else SonaColors.White)
    }
}

@Composable
private fun Confirmation(rental: Rental, locker: EasyboxLocker?, onJoin: (String) -> Unit) {
    SonaCard {
        SectionTitle("Your headset is ready")
        Text("${locker?.name.orEmpty()}\n${locker?.address.orEmpty()}")
        Text("Locker code", style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
        Text(rental.pickupCode.chunked(3).joinToString(" "), style = SonaType.Brand, color = SonaColors.Cyan)
        Text("Return by ${rental.returnBy.take(10)} · Order ${rental.id}", style = MaterialTheme.typography.bodySmall, color = SonaColors.Text2)
        PrimaryButton("Join the concert now", { onJoin(rental.concertId) }, Modifier.fillMaxWidth())
    }
}

private fun ron(amount: Double) = "%.2f RON".format(amount)

// [Owner: Claudia] The only class that touches the JSON stores. Screens and the player go through it.
package com.sona.app.data

import android.content.Context
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlin.random.Random
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map

enum class RedeemError { INVALID_FORMAT, CODE_NOT_FOUND, CODE_ALREADY_USED, ALREADY_IN_YOUR_CONCERTS, SIGNED_OUT }

sealed interface RedeemResult {
    data class Success(val concert: Concert) : RedeemResult
    data class Failure(val error: RedeemError) : RedeemResult
}

class SonaRepository private constructor(context: Context) {
    private val users = JsonStore(context, "users.json", User.serializer())
    private val concerts = JsonStore(context, "concerts.json", Concert.serializer())
    private val tickets = JsonStore(context, "tickets.json", Ticket.serializer())
    private val hypeMoments = JsonStore(context, "hype_moments.json", HypeMoment.serializer())
    private val lockers = JsonStore(context, "easybox_lockers.json", EasyboxLocker.serializer())
    private val rentals = JsonStore(context, "rentals.json", Rental.serializer())

    // ---------- Session and profile ----------

    val currentUser: Flow<User?> = users.items.map { list -> list.find { it.signedIn } }
    fun currentUserNow(): User? = users.items.value.find { it.signedIn }

    /** Slow (password hash): call from Dispatchers.Default. */
    fun signIn(username: String, password: String): Boolean {
        val user = users.items.value.find { it.username.equals(username.trim(), ignoreCase = true) }
        if (user == null || !Passwords.matches(password, user)) return false
        users.update { list -> list.map { it.copy(signedIn = it.id == user.id) } }
        return true
    }

    fun signOut() = users.update { list -> list.map { it.copy(signedIn = false) } }

    /** Slow. Returns an error message, or null when the account was created and signed in. */
    fun createAccount(username: String, email: String, password: String): String? {
        val name = username.trim()
        if (name.length < 3) return "Username needs at least 3 characters."
        if (!email.contains('@')) return "Enter a valid email address."
        passwordProblem(password, name)?.let { return it }
        val salt = Passwords.newSalt()
        val user = User(
            id = newId("usr"), username = name, email = email.trim(),
            passwordSalt = salt, passwordHash = Passwords.hash(password, salt), signedIn = true,
        )
        var taken = false
        users.update { list ->
            taken = list.any { it.username.equals(name, ignoreCase = true) }
            if (taken) list else list.map { it.copy(signedIn = false) } + user
        }
        return if (taken) "This username is already taken." else null
    }

    /** Slow. Returns an error message, or null when the password was changed. */
    fun changePassword(current: String, new: String): String? {
        val user = currentUserNow() ?: return "Sign in first."
        if (!Passwords.matches(current, user)) return "The current password is wrong."
        passwordProblem(new, user.username)?.let { return it }
        val salt = Passwords.newSalt()
        val hash = Passwords.hash(new, salt)
        updateUser(user.id) { it.copy(passwordSalt = salt, passwordHash = hash) }
        return null
    }

    fun updateSettings(transform: (UserSettings) -> UserSettings) {
        val user = currentUserNow() ?: return
        updateUser(user.id) { it.copy(settings = transform(it.settings)) }
    }

    private fun updateUser(id: String, transform: (User) -> User) =
        users.update { list -> list.map { if (it.id == id) transform(it) else it } }

    private fun passwordProblem(password: String, username: String): String? = when {
        password.length < 10 -> "Password needs at least 10 characters."
        password.equals(username, ignoreCase = true) -> "Password must differ from the username."
        else -> null
    }

    // ---------- Concerts and access codes ----------

    /** Concerts unlocked by the signed-in user: live first, then upcoming, then past. */
    val myConcerts: Flow<List<Concert>> =
        combine(users.items, tickets.items, concerts.items) { userList, ticketList, concertList ->
            val userId = userList.find { it.signedIn }?.id
            val unlocked = ticketList.filter { userId != null && it.userId == userId }.map { it.concertId }.toSet()
            concertList.filter { it.id in unlocked }.sortedWith(
                compareBy({ CONCERT_ORDER.indexOf(it.status) }, { it.startsAt }),
            )
        }

    fun concert(id: String): Concert? = concerts.items.value.find { it.id == id }

    fun redeemCode(input: String): RedeemResult {
        val user = currentUserNow() ?: return RedeemResult.Failure(RedeemError.SIGNED_OUT)
        val code = input.trim().uppercase()
        if (!CODE_FORMAT.matches(code)) return RedeemResult.Failure(RedeemError.INVALID_FORMAT)

        var result: RedeemResult = RedeemResult.Failure(RedeemError.CODE_NOT_FOUND)
        tickets.update { list ->
            val ticket = list.find { it.code == code } // the reusable template comes before its copies
            val concert = ticket?.let { concert(it.concertId) }
            if (ticket == null || concert == null) return@update list
            if (ticket.userId != null && ticket.userId != user.id) {
                result = RedeemResult.Failure(RedeemError.CODE_ALREADY_USED)
                return@update list
            }
            if (list.any { it.userId == user.id && it.concertId == ticket.concertId }) {
                result = RedeemResult.Failure(RedeemError.ALREADY_IN_YOUR_CONCERTS)
                return@update list
            }
            result = RedeemResult.Success(concert)
            val redeemed = ticket.copy(userId = user.id, redeemedAt = now())
            if (ticket.reusable) {
                // Keep the template ticket free for other users and give this user their own copy
                list + redeemed.copy(id = newId("tkt"), reusable = false)
            } else {
                list.map { if (it.id == ticket.id) redeemed else it }
            }
        }
        return result
    }

    // ---------- HYPE moments ----------

    fun hypeMoments(concertId: String): Flow<List<HypeMoment>> =
        combine(users.items, hypeMoments.items) { userList, moments ->
            val userId = userList.find { it.signedIn }?.id
            moments.filter { it.concertId == concertId && it.userId == userId }.sortedBy { it.t }
        }

    /** Called by the WebXR player bridge on a background thread. Returns null when the input is invalid. */
    fun saveHype(concertId: String, input: HypeInput): HypeMoment? {
        val user = currentUserNow() ?: return null
        val concert = concert(concertId) ?: return null
        if (concert.cameras.none { it.id == input.cameraId }) return null
        val moment = HypeMoment(
            id = newId("hyp"), concertId = concertId, userId = user.id,
            t = input.t.coerceIn(0.0, concert.media.durationSec),
            yaw = input.yaw.coerceIn(-180.0, 180.0),
            pitch = input.pitch.coerceIn(-90.0, 90.0),
            fov = input.fov, cameraId = input.cameraId,
            source = if (input.source == "auto") "auto" else "manual",
            score = input.score, mix = input.mix.coerceIn(0.0, 1.0), createdAt = now(),
        )
        hypeMoments.update { it + moment }
        return moment
    }

    fun deleteHype(id: String) = hypeMoments.update { list -> list.filterNot { it.id == id } }

    // ---------- VR headset rental ----------

    val easyboxLockers: Flow<List<EasyboxLocker>> = lockers.items

    val myRentals: Flow<List<Rental>> = combine(users.items, rentals.items) { userList, list ->
        val userId = userList.find { it.signedIn }?.id
        list.filter { it.userId == userId }.sortedByDescending { it.createdAt }
    }

    /** Phase 1 mock: payment always succeeds and the headset is ready right away. */
    fun createRental(
        concert: Concert,
        lockerId: String,
        contact: RentalContact,
        hygieneKit: Boolean,
        tryBeforeYouBuy: Boolean,
        acceptedDocs: Map<String, Boolean>,
    ): Rental? {
        val user = currentUserNow() ?: return null
        val at = now()
        val rental = Rental(
            id = newId("rnt"), userId = user.id, concertId = concert.id, lockerId = lockerId,
            status = RentalStatus.READY_FOR_PICKUP, contact = contact,
            hygieneKit = hygieneKit, tryBeforeYouBuy = tryBeforeYouBuy,
            price = RentalPricing.quote(hygieneKit),
            pickupCode = Random.nextInt(100_000, 1_000_000).toString(),
            pickupFrom = at,
            returnBy = OffsetDateTime.parse(concert.startsAt).plusDays(2).toString(),
            consents = acceptedDocs.map { (doc, accepted) -> Consent(doc, LEGAL_VERSION, accepted, at) },
            createdAt = at,
        )
        rentals.update { it + rental }
        return rental
    }

    // ---------- Demo ----------

    /** Restores every JSON file to its bundled seed (and signs the demo user back in). */
    fun resetDemoData() = listOf(users, concerts, tickets, hypeMoments, lockers, rentals).forEach { it.reset() }

    companion object {
        const val LEGAL_VERSION = "2026-12-12"
        private val CODE_FORMAT = Regex("SONA-[A-Z0-9]{4}-[A-Z0-9]{4}")
        private val CONCERT_ORDER = listOf(ConcertStatus.LIVE, ConcertStatus.UPCOMING, ConcertStatus.ENDED)

        @Volatile
        private var instance: SonaRepository? = null

        fun get(context: Context): SonaRepository = instance ?: synchronized(this) {
            instance ?: SonaRepository(context.applicationContext).also { instance = it }
        }

        private fun newId(prefix: String) = "${prefix}_${UUID.randomUUID().toString().take(8)}"
        private fun now() = OffsetDateTime.now(ZoneId.systemDefault()).truncatedTo(ChronoUnit.SECONDS).toString()
    }
}

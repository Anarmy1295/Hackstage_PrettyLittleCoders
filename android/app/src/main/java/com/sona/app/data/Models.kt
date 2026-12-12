// [Owner: Claudia] Mirrors assets/data/*.json. Schemas are frozen: see HACKATHON_PLAN.md section 4.
package com.sona.app.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// ---------- users.json ----------

@Serializable
data class User(
    val id: String,
    val username: String,
    val email: String,
    val firstName: String = "",
    val lastName: String = "",
    val phone: String = "",
    val address: Address = Address(),
    val passwordSalt: String,
    val passwordHash: String,
    /** At most one user is signed in. */
    val signedIn: Boolean = false,
    val settings: UserSettings = UserSettings(),
)

@Serializable
data class Address(
    val street: String = "",
    val city: String = "",
    val county: String = "",
    val postalCode: String = "",
)

@Serializable
data class UserSettings(
    val language: String = "ro",            // ro | en
    val viewingMode: String = "auto",       // auto | gyro | cardboard | drag
    val quality: String = "auto",           // auto | full | lite
    val defaultCamera: String = "golden",   // stage | golden | crane
    val fovDeg: Int = 75,                   // 60..90
    val gyroSensitivity: Double = 1.0,      // 0.5..1.5
    val reduceMotion: Boolean = false,
    val defaultMix: Double = 0.3,           // 0 = clean stage feed, 1 = full crowd
    val spatialAudio: Boolean = true,
    val autoHype: Boolean = true,
    val hypeSensitivity: String = "medium", // low | medium | high
    val haptics: Boolean = true,
    val aftermovieClipSec: Int = 8,         // 6 | 8 | 10
    val notifyConcertStart: Boolean = true,
    val marketingConsent: Boolean = false,
)

// ---------- concerts.json ----------

@Serializable
data class Concert(
    val id: String,
    val title: String,
    val artist: String,
    val genre: String,
    val venue: String,
    val city: String,
    val startsAt: String,                   // ISO 8601 with offset
    val status: ConcertStatus,
    val cardVisual: String,                 // pulse-rings | equalizer | particles | laser-sweep
    val accent: String,                     // cyan | mint | pink
    val cameras: List<ConcertCamera>,
    val media: ConcertMedia,
)

@Serializable
enum class ConcertStatus {
    @SerialName("upcoming") UPCOMING,
    @SerialName("live") LIVE,
    @SerialName("ended") ENDED,
}

@Serializable
data class ConcertCamera(
    val id: String,                         // stage | golden | crane
    val label: String,
    val tileIndex: Int,                     // 0 = top third of the stacked video
    val stageYawDeg: Double,
    val stagePitchDeg: Double,
    val defaultMix: Double,
)

/** Paths are relative to assets/media/ (and to backend/media/). */
@Serializable
data class ConcertMedia(
    val durationSec: Double,
    val videoFull: String,
    val videoLite: String,
    val stageAudio: String,
    val crowdAudio: String,
    val peaks: String,
)

// ---------- tickets.json ----------

@Serializable
data class Ticket(
    val id: String,
    val code: String,                       // SONA-XXXX-XXXX
    val concertId: String,
    val userId: String? = null,             // null = not redeemed yet
    val seat: String,
    val priceRon: Double,
    val reusable: Boolean = false,          // demo code: every user can redeem it
    val redeemedAt: String? = null,
)

// ---------- hype_moments.json ----------

@Serializable
data class HypeMoment(
    val id: String,
    val concertId: String,
    val userId: String,
    val t: Double,                          // seconds on the audio master clock
    val yaw: Double,                        // [-180, 180), positive = right
    val pitch: Double,                      // [-90, 90], positive = up
    val fov: Double,
    val cameraId: String,
    val source: String,                     // manual | auto
    val score: Double? = null,              // 0..1, auto only
    val mix: Double,                        // mixer position when captured
    val createdAt: String,
)

/** What the WebXR player sends through SonaNative.saveHype(). */
@Serializable
data class HypeInput(
    val t: Double,
    val yaw: Double,
    val pitch: Double,
    val fov: Double,
    val cameraId: String,
    val source: String,
    val score: Double? = null,
    val mix: Double,
)

// ---------- easybox_lockers.json ----------

@Serializable
data class EasyboxLocker(
    val id: String,
    val name: String,
    val address: String,
    val city: String,
    val lat: Double,
    val lng: Double,
    val openHours: String,
    val available: Boolean,
    val freeSlots: Int,
)

// ---------- rentals.json ----------

@Serializable
data class Rental(
    val id: String,
    val userId: String,
    val concertId: String,
    val lockerId: String,
    val status: RentalStatus,
    val contact: RentalContact,
    val hygieneKit: Boolean,
    val tryBeforeYouBuy: Boolean,
    val price: RentalPrice,
    val pickupCode: String,
    val pickupFrom: String,
    val returnBy: String,
    val consents: List<Consent>,
    val createdAt: String,
)

@Serializable
enum class RentalStatus {
    @SerialName("paid") PAID,
    @SerialName("ready_for_pickup") READY_FOR_PICKUP,
    @SerialName("picked_up") PICKED_UP,
    @SerialName("returned") RETURNED,
    @SerialName("deposit_released") DEPOSIT_RELEASED,
    @SerialName("deposit_withheld") DEPOSIT_WITHHELD,
    @SerialName("withdrawn") WITHDRAWN,
}

@Serializable
data class RentalContact(
    val firstName: String,
    val lastName: String,
    val email: String,
    val phone: String,
)

@Serializable
data class RentalPrice(
    val netRon: Double,
    val vatRon: Double,
    val grossRon: Double,                   // charged now
    val vatRate: Double,
    val depositRon: Double,                 // card hold, never part of the price
)

@Serializable
data class Consent(
    val doc: String,                        // terms | rental_policy | privacy_notice | age_18 | marketing
    val version: String,
    val accepted: Boolean,
    val at: String,
)

// [Owner: Claudia]
package com.sona.app.data

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/** users.json stores a salt and a PBKDF2 hash, never the password. Slow on purpose: call off the main thread. */
object Passwords {
    private const val ITERATIONS = 120_000
    private const val KEY_BITS = 256

    fun newSalt(): String =
        Base64.getEncoder().encodeToString(ByteArray(16).also { SecureRandom().nextBytes(it) })

    fun hash(password: String, salt: String): String {
        val spec = PBEKeySpec(password.toCharArray(), Base64.getDecoder().decode(salt), ITERATIONS, KEY_BITS)
        val key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec)
        return Base64.getEncoder().encodeToString(key.encoded)
    }

    fun matches(password: String, user: User): Boolean =
        MessageDigest.isEqual(
            hash(password, user.passwordSalt).encodeToByteArray(),
            user.passwordHash.encodeToByteArray(),
        )
}

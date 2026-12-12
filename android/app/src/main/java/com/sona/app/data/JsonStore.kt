// [Owner: Claudia]
package com.sona.app.data

import android.content.Context
import android.util.AtomicFile
import android.util.Log
import java.io.File
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

val SonaJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    prettyPrint = true
}

/**
 * One JSON array file, our replacement for a database table.
 *
 * The seed ships read-only in assets/data/. The first launch copies it to filesDir/data/,
 * and every later read and write uses that copy. Files are tiny, so calls are synchronous.
 * Compose screens observe [items]; change data only through [update].
 */
class JsonStore<T>(
    private val context: Context,
    private val fileName: String,
    itemSerializer: KSerializer<T>,
) {
    private val serializer = ListSerializer(itemSerializer)
    private val file = AtomicFile(File(context.filesDir, "data/$fileName"))

    private val _items = MutableStateFlow(load())
    val items: StateFlow<List<T>> = _items.asStateFlow()

    @Synchronized
    fun update(transform: (List<T>) -> List<T>) {
        val next = transform(_items.value)
        write(next)
        _items.value = next
    }

    /** Demo reset: back to the bundled seed. */
    @Synchronized
    fun reset() {
        val seed = readSeed()
        write(seed)
        _items.value = seed
    }

    private fun load(): List<T> {
        if (file.baseFile.exists()) {
            try {
                return SonaJson.decodeFromString(serializer, file.readFully().decodeToString())
            } catch (e: IllegalArgumentException) { // includes SerializationException
                Log.e(TAG, "$fileName does not match the schema, restoring the seed", e)
            } catch (e: IOException) {
                Log.e(TAG, "$fileName is unreadable, restoring the seed", e)
            }
        }
        return readSeed().also(::write)
    }

    private fun readSeed(): List<T> {
        val text = context.assets.open("data/$fileName").bufferedReader().use { it.readText() }
        return SonaJson.decodeFromString(serializer, text)
    }

    private fun write(value: List<T>) {
        file.baseFile.parentFile?.mkdirs()
        val out = file.startWrite()
        try {
            out.write(SonaJson.encodeToString(serializer, value).encodeToByteArray())
            file.finishWrite(out)
        } catch (e: IOException) {
            file.failWrite(out)
            throw e
        }
    }

    private companion object {
        const val TAG = "JsonStore"
    }
}

package com.signage.player.logs

import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

data class PlayLogEntry(
    val id: String,
    val adId: Long,
    val startedAt: String,
    val durationMs: Long,
    val completed: Boolean,
) {
    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("adId", adId)
        .put("startedAt", startedAt)
        .put("durationMs", durationMs)
        .put("completed", completed)

    companion object {
        fun fromJson(line: String): PlayLogEntry? = try {
            val o = JSONObject(line)
            PlayLogEntry(
                id = o.getString("id"),
                adId = o.getLong("adId"),
                startedAt = o.getString("startedAt"),
                durationMs = o.getLong("durationMs"),
                completed = o.optBoolean("completed", true),
            )
        } catch (_: Exception) {
            null
        }
    }
}

/**
 * Durable FIFO of proof-of-play records stored as JSON lines.
 * Entries are only removed after the server acknowledged the batch (ids make uploads idempotent).
 * When offline for very long, the oldest entries are dropped beyond [maxEntries].
 */
class PlayLogQueue(private val file: File, private val maxEntries: Int = 100_000) {

    /** [lineCount] counts raw lines (including malformed ones) so [remove] stays aligned. */
    data class Batch(val entries: List<PlayLogEntry>, val lineCount: Int)

    private val lock = Any()
    private var count = -1

    fun append(entry: PlayLogEntry) {
        synchronized(lock) {
            val before = countLocked()
            file.parentFile?.mkdirs()
            FileOutputStream(file, true).bufferedWriter().use { w ->
                w.write(entry.toJson().toString())
                w.write("\n")
            }
            count = before + 1
            if (count > maxEntries) {
                val kept = readLines().takeLast(maxEntries)
                writeLines(kept)
                count = kept.size
            }
        }
    }

    fun peek(max: Int = 500): Batch = synchronized(lock) {
        if (!file.exists()) return Batch(emptyList(), 0)
        val lines = file.bufferedReader().useLines { seq -> seq.filter { it.isNotEmpty() }.take(max).toList() }
        Batch(lines.mapNotNull { PlayLogEntry.fromJson(it) }, lines.size)
    }

    fun remove(lineCount: Int) {
        synchronized(lock) {
            if (lineCount <= 0 || !file.exists()) return
            val remaining = readLines().drop(lineCount)
            writeLines(remaining)
            count = remaining.size
        }
    }

    fun size(): Int = synchronized(lock) { countLocked() }

    private fun countLocked(): Int {
        if (count < 0) count = if (file.exists()) readLines().size else 0
        return count
    }

    private fun readLines(): List<String> = if (file.exists()) file.readLines().filter { it.isNotEmpty() } else emptyList()

    private fun writeLines(lines: List<String>) {
        val tmp = File(file.path + ".tmp")
        tmp.bufferedWriter().use { w -> lines.forEach { w.write(it); w.write("\n") } }
        if (!tmp.renameTo(file)) {
            file.delete()
            tmp.renameTo(file)
        }
    }
}

package com.signage.player.core

import android.content.Context
import android.util.Log
import java.io.File
import java.time.Instant

/** Logcat + small rotating file log. Keeps the most recent error for heartbeats. */
object AppLog {
    private const val TAG = "SignagePlayer"
    private const val MAX_BYTES = 1_000_000L
    private const val ERROR_TTL_MS = 60 * 60_000L

    private var file: File? = null

    @Volatile
    var lastError: String? = null
        private set

    @Volatile
    var lastErrorAt: Long = 0
        private set

    fun init(context: Context) {
        file = File(context.filesDir, "logs/app.log").also { it.parentFile?.mkdirs() }
    }

    fun i(msg: String) {
        Log.i(TAG, msg)
        write("I", msg)
    }

    fun w(msg: String, t: Throwable? = null) {
        Log.w(TAG, msg, t)
        write("W", msg + (t?.let { " (${it.javaClass.simpleName}: ${it.message})" } ?: ""))
    }

    fun e(msg: String, t: Throwable? = null) {
        Log.e(TAG, msg, t)
        val full = msg + (t?.let { ": ${it.javaClass.simpleName}: ${it.message}" } ?: "")
        lastError = full.take(500)
        lastErrorAt = System.currentTimeMillis()
        write("E", full)
    }

    /** Last error if it happened within the last hour, else null. */
    fun recentError(): String? =
        lastError?.takeIf { System.currentTimeMillis() - lastErrorAt < ERROR_TTL_MS }

    @Synchronized
    private fun write(level: String, msg: String) {
        val f = file ?: return
        try {
            if (f.length() > MAX_BYTES) {
                val old = File(f.parentFile, "app.log.1")
                old.delete()
                f.renameTo(old)
            }
            f.appendText("${Instant.now()} $level $msg\n")
        } catch (_: Exception) {
            // Never let logging break the player.
        }
    }
}

package com.signage.player.core

import kotlinx.coroutines.delay
import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random

/**
 * Exponential backoff with +/- jitter. Not thread-safe; use one instance per retry loop.
 * delay(n) = min(maxMs, baseMs * factor^n) * (1 ± jitter)
 */
class Backoff(
    private val baseMs: Long = 5_000,
    private val maxMs: Long = 15 * 60_000L,
    private val factor: Double = 2.0,
    private val jitter: Double = 0.2,
    private val random: Random = Random.Default,
) {
    var attempt: Int = 0
        private set

    fun nextDelayMs(): Long {
        val exp = baseMs * factor.pow(attempt.coerceAtMost(30))
        val capped = min(exp, maxMs.toDouble())
        attempt++
        val spread = if (jitter > 0) capped * jitter * (random.nextDouble() * 2 - 1) else 0.0
        return (capped + spread).toLong().coerceIn(0, maxMs)
    }

    fun reset() {
        attempt = 0
    }
}

/**
 * Runs [block] up to [attempts] times, sleeping [backoff] between failures.
 * Stops early (rethrowing) when [shouldRetry] returns false.
 */
suspend fun <T> retrying(
    attempts: Int,
    backoff: Backoff,
    shouldRetry: (Throwable) -> Boolean = { true },
    block: suspend () -> T,
): T {
    require(attempts >= 1)
    var last: Throwable? = null
    for (i in 0 until attempts) {
        try {
            return block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            last = e
            if (!shouldRetry(e) || i == attempts - 1) throw e
            delay(backoff.nextDelayMs())
        }
    }
    throw last ?: IllegalStateException("retrying: no attempts")
}

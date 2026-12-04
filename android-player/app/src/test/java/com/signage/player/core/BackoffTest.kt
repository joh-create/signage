package com.signage.player.core

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.IOException
import kotlin.random.Random

class BackoffTest {

    @Test
    fun growsExponentiallyAndCaps() {
        val b = Backoff(baseMs = 1_000, maxMs = 10_000, factor = 2.0, jitter = 0.0)
        assertEquals(listOf(1_000L, 2_000L, 4_000L, 8_000L, 10_000L, 10_000L), List(6) { b.nextDelayMs() })
        assertEquals(6, b.attempt)
    }

    @Test
    fun resetStartsOver() {
        val b = Backoff(baseMs = 500, maxMs = 10_000, jitter = 0.0)
        b.nextDelayMs()
        b.nextDelayMs()
        b.reset()
        assertEquals(500L, b.nextDelayMs())
    }

    @Test
    fun jitterStaysWithinBounds() {
        val b = Backoff(baseMs = 1_000, maxMs = 1_000, jitter = 0.2, random = Random(42))
        repeat(100) {
            val d = b.nextDelayMs()
            assertTrue("delay $d out of range", d in 800L..1_000L)
        }
    }

    @Test
    fun retrying_succeedsAfterTransientFailures() = runBlocking {
        var calls = 0
        val result = retrying(attempts = 3, backoff = Backoff(baseMs = 1, maxMs = 2, jitter = 0.0)) {
            calls++
            if (calls < 3) throw IOException("flaky")
            "ok"
        }
        assertEquals("ok", result)
        assertEquals(3, calls)
    }

    @Test
    fun retrying_givesUpAfterMaxAttempts() = runBlocking {
        var calls = 0
        try {
            retrying(attempts = 2, backoff = Backoff(baseMs = 1, maxMs = 2, jitter = 0.0)) {
                calls++
                throw IOException("down")
            }
            fail("expected exception")
        } catch (e: IOException) {
            assertEquals("down", e.message)
        }
        assertEquals(2, calls)
    }

    @Test
    fun retrying_stopsWhenNotRetryable() = runBlocking {
        var calls = 0
        try {
            retrying(attempts = 5, backoff = Backoff(baseMs = 1, jitter = 0.0), shouldRetry = { false }) {
                calls++
                throw IllegalStateException("fatal")
            }
            fail("expected exception")
        } catch (e: IllegalStateException) {
            // expected
        }
        assertEquals(1, calls)
    }
}

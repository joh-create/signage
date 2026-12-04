package com.signage.player.logs

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class PlayLogQueueTest {

    @get:Rule
    val tmp = TemporaryFolder()

    private fun entry(n: Int) = PlayLogEntry("id-$n", n.toLong(), "2026-11-30T10:00:0${n % 10}Z", 1000L + n, n % 3 != 0)

    @Test
    fun jsonRoundTrip() {
        val e = entry(2)
        assertEquals(e, PlayLogEntry.fromJson(e.toJson().toString()))
        val other = entry(1)
        assertEquals(other, PlayLogEntry.fromJson(other.toJson().toString()))
        assertTrue(!e.toJson().has("playlistId"))
        assertNull(PlayLogEntry.fromJson("not json"))
    }

    @Test
    fun peekAndRemoveInFifoOrder() {
        val q = PlayLogQueue(File(tmp.root, "q/pending.jsonl"))
        (1..5).forEach { q.append(entry(it)) }
        assertEquals(5, q.size())

        val batch = q.peek(2)
        assertEquals(listOf("id-1", "id-2"), batch.entries.map { it.id })
        assertEquals(2, batch.lineCount)
        assertEquals(5, q.size()) // peek does not remove

        q.remove(batch.lineCount)
        assertEquals(3, q.size())
        assertEquals(listOf("id-3", "id-4", "id-5"), q.peek(500).entries.map { it.id })
    }

    @Test
    fun batchesAreCappedAtMax() {
        val q = PlayLogQueue(File(tmp.root, "pending.jsonl"))
        repeat(1_200) { q.append(entry(it)) }
        assertEquals(500, q.peek(500).lineCount)
        q.remove(500)
        q.remove(500)
        assertEquals(200, q.peek(500).lineCount)
    }

    @Test
    fun malformedLinesAreCountedButSkipped() {
        val f = File(tmp.root, "pending.jsonl")
        f.writeText(entry(1).toJson().toString() + "\n{broken\n" + entry(2).toJson().toString() + "\n")
        val q = PlayLogQueue(f)
        val batch = q.peek(10)
        assertEquals(3, batch.lineCount)
        assertEquals(listOf("id-1", "id-2"), batch.entries.map { it.id })
        q.remove(batch.lineCount)
        assertEquals(0, q.size())
    }

    @Test
    fun oldestEntriesDroppedBeyondCapacity() {
        val q = PlayLogQueue(File(tmp.root, "pending.jsonl"), maxEntries = 3)
        (1..5).forEach { q.append(entry(it)) }
        assertEquals(3, q.size())
        assertEquals(listOf("id-3", "id-4", "id-5"), q.peek(10).entries.map { it.id })
    }

    @Test
    fun survivesReopen() {
        val f = File(tmp.root, "pending.jsonl")
        PlayLogQueue(f).apply { append(entry(1)); append(entry(2)) }
        val reopened = PlayLogQueue(f)
        assertEquals(2, reopened.size())
        assertEquals("id-1", reopened.peek(1).entries.single().id)
    }

    @Test
    fun emptyQueue() {
        val q = PlayLogQueue(File(tmp.root, "none.jsonl"))
        assertEquals(0, q.peek().lineCount)
        q.remove(5)
        assertEquals(0, q.size())
    }
}

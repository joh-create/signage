package com.signage.player.schedule

import com.signage.player.model.AdEntry
import com.signage.player.model.ManifestParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

class RotationTest {

    private fun ad(
        id: Long,
        priority: Int = 5,
        plays: Int = 1,
        days: Set<Int> = (1..7).toSet(),
        start: String? = null,
        end: String? = null,
        startDate: String? = null,
        endDate: String? = null,
    ) = AdEntry(
        adId = id, title = "ad$id", type = "image", mimeType = "image/png", url = "https://x/$id",
        sha256 = "a".repeat(64), sizeBytes = 1, durationMs = 10_000, priority = priority, playsPerLoop = plays,
        days = days, startTime = start?.let(LocalTime::parse), endTime = end?.let(LocalTime::parse),
        startDate = startDate?.let(LocalDate::parse), endDate = endDate?.let(LocalDate::parse),
    )

    // 2026-11-30 is a Monday (ISO day 1), 2026-12-06 a Sunday (7).
    private fun at(s: String) = LocalDateTime.parse(s)

    // ------------------------------------------------------------------ isActive

    @Test
    fun noWindow_matchesDaysOnly() {
        assertTrue(Rotation.isActive(ad(1), at("2026-11-30T03:00")))
        assertTrue(Rotation.isActive(ad(1, days = setOf(1)), at("2026-11-30T23:59")))
        assertFalse(Rotation.isActive(ad(1, days = setOf(2, 3)), at("2026-11-30T12:00")))
    }

    @Test
    fun sameDayWindow_startInclusiveEndExclusive() {
        val a = ad(1, start = "06:00", end = "10:00")
        assertFalse(Rotation.isActive(a, at("2026-11-30T05:59")))
        assertTrue(Rotation.isActive(a, at("2026-11-30T06:00")))
        assertTrue(Rotation.isActive(a, at("2026-11-30T09:59")))
        assertFalse(Rotation.isActive(a, at("2026-11-30T10:00")))
    }

    @Test
    fun windowCrossingMidnight_usesStartDay() {
        val a = ad(1, days = setOf(1), start = "22:00", end = "02:00") // Monday night
        assertTrue(Rotation.isActive(a, at("2026-11-30T22:30")))  // Mon 22:30
        assertTrue(Rotation.isActive(a, at("2026-12-01T01:30")))  // Tue 01:30, started Monday
        assertFalse(Rotation.isActive(a, at("2026-12-01T02:00"))) // end exclusive
        assertFalse(Rotation.isActive(a, at("2026-11-30T01:30"))) // Mon 01:30 belongs to Sunday's window
        assertFalse(Rotation.isActive(a, at("2026-12-01T22:30"))) // Tuesday not selected
    }

    @Test
    fun sundayWindow_wrapsIntoMonday() {
        val a = ad(1, days = setOf(7), start = "23:00", end = "01:00")
        assertTrue(Rotation.isActive(a, at("2026-12-06T23:30"))) // Sun
        assertTrue(Rotation.isActive(a, at("2026-12-07T00:30"))) // Mon, previous day Sunday
        assertFalse(Rotation.isActive(a, at("2026-11-30T23:30"))) // Mon evening
    }

    @Test
    fun equalStartEnd_meansAllDay() {
        val a = ad(1, days = setOf(1), start = "08:00", end = "08:00")
        assertTrue(Rotation.isActive(a, at("2026-11-30T00:00")))
        assertFalse(Rotation.isActive(a, at("2026-12-01T12:00")))
    }

    @Test
    fun dateRange_inclusive() {
        val a = ad(1, startDate = "2026-12-01", endDate = "2026-12-31")
        assertFalse(Rotation.isActive(a, at("2026-11-30T23:59")))
        assertTrue(Rotation.isActive(a, at("2026-12-01T00:00")))
        assertTrue(Rotation.isActive(a, at("2026-12-31T23:59")))
        assertFalse(Rotation.isActive(a, at("2027-01-01T00:00")))
        assertTrue(Rotation.isActive(ad(2, endDate = "2026-12-01"), at("2020-01-01T00:00")))
    }

    @Test
    fun timezone_isApplied() {
        // 2026-11-30T02:00Z is 07:30 in Asia/Kolkata (UTC+5:30).
        val clock = Clock.fixed(Instant.parse("2026-11-30T02:00:00Z"), java.time.ZoneOffset.UTC)
        val a = ad(1, start = "07:00", end = "08:00")
        assertTrue(Rotation.isActive(a, Rotation.now("Asia/Kolkata", clock)))
        assertFalse(Rotation.isActive(a, Rotation.now("UTC", clock)))
        assertEquals(Rotation.now("UTC", clock), Rotation.now("Not/AZone", clock)) // invalid → UTC
    }

    @Test
    fun activeAds_filtersByAvailabilityAndRules() {
        val ads = listOf(ad(3), ad(1, days = setOf(2)), ad(2))
        val active = Rotation.activeAds(ads, at("2026-11-30T12:00")) { it != 3L }
        assertEquals(listOf(2L), active.map { it.adId })
    }

    // ------------------------------------------------------------------ buildLoop

    private fun ids(loop: List<AdEntry>) = loop.map { it.adId }

    @Test
    fun emptyLoop() {
        assertTrue(Rotation.buildLoop(emptyList()).isEmpty())
    }

    @Test
    fun singleAd_repeatsPlaysPerLoopTimes() {
        assertEquals(listOf(1L, 1L, 1L), ids(Rotation.buildLoop(listOf(ad(1, plays = 3)))))
    }

    @Test
    fun priorityOrdersWithinARound() {
        val loop = Rotation.buildLoop(listOf(ad(1, priority = 2), ad(2, priority = 9), ad(3, priority = 5)))
        assertEquals(listOf(2L, 3L, 1L), ids(loop))
    }

    @Test
    fun equalPriority_tieBreaksByAdId() {
        assertEquals(listOf(4L, 7L), ids(Rotation.buildLoop(listOf(ad(7), ad(4)))))
    }

    @Test
    fun loopLengthIsSumOfPlays_andCountsMatch() {
        val loop = Rotation.buildLoop(listOf(ad(1, plays = 3), ad(2, plays = 2), ad(3, plays = 1)))
        assertEquals(6, loop.size)
        assertEquals(3, loop.count { it.adId == 1L })
        assertEquals(2, loop.count { it.adId == 2L })
        assertEquals(1, loop.count { it.adId == 3L })
    }

    @Test
    fun playsAreSpreadAndNotBackToBack() {
        val loop = ids(Rotation.buildLoop(listOf(ad(1, plays = 2), ad(2, plays = 2), ad(3, plays = 2))))
        assertEquals(listOf(1L, 2L, 3L, 1L, 2L, 3L), loop)
        val mixed = ids(Rotation.buildLoop(listOf(ad(1, plays = 3, priority = 8), ad(2, plays = 3), ad(3, plays = 1))))
        assertEquals(listOf(1L, 2L, 3L, 1L, 2L, 1L, 2L), mixed) // same as rotation.js
        for (i in 1 until mixed.size) assertTrue("back-to-back at $i in $mixed", mixed[i] != mixed[i - 1])
        assertTrue("wrap-around in $mixed", mixed.first() != mixed.last())
        // Expected outputs below are generated by backend/public/player/rotation.js (parity check).
        assertEquals(listOf(1L, 2L, 1L, 3L, 1L, 2L), ids(Rotation.buildLoop(listOf(ad(1, plays = 3), ad(2, plays = 2), ad(3)))))
    }

    @Test
    fun backToBackAvoidedWhenPossible() {
        // 2xA + 1xB: A,B,A — the wrap A..A is unavoidable.
        assertEquals(listOf(1L, 2L, 1L), ids(Rotation.buildLoop(listOf(ad(1, plays = 2), ad(2)))))
        // 3xA + 1xB: one repeat is unavoidable.
        assertEquals(listOf(1L, 2L, 1L, 1L), ids(Rotation.buildLoop(listOf(ad(1, plays = 3, priority = 8), ad(2)))))
    }

    // ------------------------------------------------------------------ manifest parsing

    @Test
    fun parsesManifestAds() {
        val json = """
            {"version":"v1","generatedAt":"2026-11-30T10:00:00Z","timezone":"Asia/Kolkata",
             "ads":[
               {"adId":5,"title":"Gym promo","type":"video","mimeType":"video/mp4","url":"https://x/5",
                "sha256":"${"B".repeat(64)}","sizeBytes":1000,"durationMs":15000,"priority":12,"playsPerLoop":3,
                "days":[1,2,9],"startTime":"06:00","endTime":"10:00","startDate":"2026-12-01","endDate":null},
               {"adId":6,"type":"image","mimeType":"image/png","url":"https://x/6","sha256":"${"c".repeat(64)}",
                "durationMs":0,"startTime":"06:00","endTime":null},
               {"adId":7,"type":"image","url":"","sha256":"${"d".repeat(64)}"}
             ],
             "settings":{"heartbeatSec":120,"commandPollSec":30,"manifestPollSec":300}}
        """.trimIndent()
        val m = ManifestParser.parse(json)
        assertEquals("Asia/Kolkata", m.timezone)
        assertEquals(listOf(5L, 6L), m.ads.map { it.adId }) // ad 7 has no url
        val a = m.ads[0]
        assertEquals("b".repeat(64), a.sha256)
        assertEquals(10, a.priority) // clamped
        assertEquals(3, a.playsPerLoop)
        assertEquals(setOf(1, 2), a.days)
        assertEquals(LocalTime.of(6, 0), a.startTime)
        assertEquals(LocalDate.of(2026, 12, 1), a.startDate)
        assertNull(a.endDate)
        val b = m.ads[1]
        assertEquals(10_000L, b.durationMs) // invalid → default
        assertEquals(5, b.priority)
        assertEquals((1..7).toSet(), b.days)
        assertNull(b.startTime) // incomplete window → all day
        assertEquals(listOf(5L, 6L), m.media.map { it.adId })
    }
}

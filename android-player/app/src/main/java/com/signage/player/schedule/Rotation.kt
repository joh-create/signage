package com.signage.player.schedule

import com.signage.player.model.AdEntry
import java.time.Clock
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset

/**
 * Pure loop building (docs/rotation-v2.md). Runs on the device so time windows work offline.
 * Mirrors backend/public/player/rotation.js — keep the two in sync.
 */
object Rotation {

    fun zone(timezone: String): ZoneId = try {
        ZoneId.of(timezone)
    } catch (e: Exception) {
        ZoneOffset.UTC
    }

    fun now(timezone: String, clock: Clock = Clock.systemUTC()): LocalDateTime =
        LocalDateTime.now(clock.withZone(zone(timezone)))

    /** Date range + day/time window check (media availability is checked by the caller). */
    fun isActive(ad: AdEntry, now: LocalDateTime): Boolean {
        val date = now.toLocalDate()
        if (ad.startDate != null && date.isBefore(ad.startDate)) return false
        if (ad.endDate != null && date.isAfter(ad.endDate)) return false
        val day = now.dayOfWeek.value
        val prevDay = if (day == 1) 7 else day - 1
        val start = ad.startTime
        val end = ad.endTime
        if (start == null || end == null) return day in ad.days
        val t = now.toLocalTime()
        return when {
            start < end -> day in ad.days && !t.isBefore(start) && t.isBefore(end)
            start > end -> (day in ad.days && !t.isBefore(start)) || (prevDay in ad.days && t.isBefore(end))
            else -> day in ad.days
        }
    }

    /** Active ads (rules + [isAvailable]), sorted by id for stable comparison. */
    fun activeAds(ads: List<AdEntry>, now: LocalDateTime, isAvailable: (Long) -> Boolean): List<AdEntry> =
        ads.filter { isAvailable(it.adId) && isActive(it, now) }.sortedBy { it.adId }

    /**
     * One loop (smooth weighted round-robin) — must match backend/public/player/rotation.js exactly.
     * Each ad appears playsPerLoop times, spread evenly; ties go to higher priority, then lower adId.
     * Avoids the same ad back-to-back (including last → first when the loop repeats) when possible.
     */
    fun buildLoop(active: List<AdEntry>): List<AdEntry> {
        class Item(val ad: AdEntry, val weight: Int, val priority: Int) {
            var left = weight
            var current = 0
        }

        val items = active.map { Item(it, it.playsPerLoop.coerceIn(1, 10), it.priority.coerceIn(1, 10)) }
        val total = items.sumOf { it.weight }
        fun better(a: Item, b: Item): Boolean = when {
            a.current != b.current -> a.current > b.current
            a.priority != b.priority -> a.priority > b.priority
            else -> a.ad.adId < b.ad.adId
        }

        val seq = ArrayList<AdEntry>(total)
        var prev: Long? = null
        repeat(total) {
            var best: Item? = null
            var fallback: Item? = null
            for (it in items) {
                it.current += it.weight
                if (it.left == 0) continue
                if (it.ad.adId == prev) {
                    if (fallback == null || better(it, fallback)) fallback = it
                } else if (best == null || better(it, best)) {
                    best = it
                }
            }
            val pick = best ?: fallback!!
            pick.current -= total
            pick.left -= 1
            prev = pick.ad.adId
            seq.add(pick.ad)
        }

        // Wrap-around: move the last play to the earliest gap whose neighbours both differ.
        if (seq.size > 2 && seq.last().adId == seq.first().adId) {
            val x = seq.removeAt(seq.size - 1)
            val p = (1 until seq.size).firstOrNull { i -> seq[i - 1].adId != x.adId && seq[i].adId != x.adId }
            if (p != null) seq.add(p, x) else seq.add(x)
        }
        return seq
    }
}

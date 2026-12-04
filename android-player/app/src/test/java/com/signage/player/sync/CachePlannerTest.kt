package com.signage.player.sync

import com.signage.player.model.MediaFile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CachePlannerTest {

    private fun media(adId: Long, shaChar: Char, size: Long = 100, mime: String = "video/mp4", type: String = "video") =
        MediaFile(adId, type, mime, "https://cdn/$adId", shaChar.toString().repeat(64), size)

    @Test
    fun fileNameUsesShaAndExtension() {
        assertEquals("a".repeat(64) + ".mp4", CachePlanner.fileName(media(1, 'a')))
        assertEquals("jpg", CachePlanner.extension(media(1, 'a', mime = "image/jpeg", type = "image")))
        assertEquals("webp", CachePlanner.extension(media(1, 'a', mime = "image/webp", type = "image")))
        assertEquals("img", CachePlanner.extension(media(1, 'a', mime = "application/octet-stream", type = "image")))
        assertEquals("mp4", CachePlanner.extension(media(1, 'a', mime = "", type = "video")))
    }

    @Test
    fun emptyCache_downloadsEverything() {
        val m = listOf(media(1, 'a', 100), media(2, 'b', 50))
        val plan = CachePlanner.plan(m, emptyList(), emptySet())
        assertEquals(listOf(1L, 2L), plan.toDownload.map { it.adId })
        assertTrue(plan.toDelete.isEmpty())
        assertEquals(150L, plan.bytesNeeded)
    }

    @Test
    fun verifiedFilesAreKept_unusedAndTempFilesEvicted() {
        val a = media(1, 'a')
        val nameA = CachePlanner.fileName(a)
        val existing = listOf(
            CachedFile(nameA, 100),
            CachedFile("c".repeat(64) + ".mp4", 10),
            CachedFile("d".repeat(64) + ".png.tmp", 5),
        )
        val plan = CachePlanner.plan(listOf(a), existing, setOf(nameA))
        assertTrue(plan.toDownload.isEmpty())
        assertEquals(setOf("c".repeat(64) + ".mp4", "d".repeat(64) + ".png.tmp"), plan.toDelete.toSet())
    }

    @Test
    fun unverifiedOrWrongSize_isDownloadedAgain() {
        val a = media(1, 'a', 100)
        val b = media(2, 'b', 100)
        val existing = listOf(CachedFile(CachePlanner.fileName(a), 100), CachedFile(CachePlanner.fileName(b), 99))
        val plan = CachePlanner.plan(listOf(a, b), existing, setOf(CachePlanner.fileName(b)))
        assertEquals(listOf(1L, 2L), plan.toDownload.map { it.adId })
        assertTrue(plan.toDelete.isEmpty())
    }

    @Test
    fun sameContentUsedByTwoAds_isDownloadedOnce() {
        val plan = CachePlanner.plan(listOf(media(1, 'a'), media(2, 'a')), emptyList(), emptySet())
        assertEquals(1, plan.toDownload.size)
    }

    @Test
    fun spaceCheckKeepsReserve() {
        val mb = 1024L * 1024
        assertTrue(CachePlanner.hasEnoughSpace(100 * mb, 400 * mb, reserveBytes = 200 * mb))
        assertTrue(CachePlanner.hasEnoughSpace(200 * mb, 400 * mb, reserveBytes = 200 * mb))
        assertFalse(CachePlanner.hasEnoughSpace(201 * mb, 400 * mb, reserveBytes = 200 * mb))
    }
}

package com.signage.player.model

import com.signage.player.core.mapObjects
import com.signage.player.core.stringOrNull
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime

/** One ad with its run rules (docs/rotation-v2.md). The player builds its loop from these. */
data class AdEntry(
    val adId: Long,
    val title: String,
    val type: String,
    val mimeType: String,
    val url: String,
    val sha256: String,
    val sizeBytes: Long,
    /** Image: display time. Video: natural length (the video always plays to the end). */
    val durationMs: Long,
    val priority: Int,
    val playsPerLoop: Int,
    val days: Set<Int>,
    val startTime: LocalTime?,
    val endTime: LocalTime?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
) {
    val isVideo: Boolean get() = type == "video"

    fun toMediaFile() = MediaFile(adId, type, mimeType, url, sha256, sizeBytes)
}

data class MediaFile(
    val adId: Long,
    val type: String,
    val mimeType: String,
    val url: String,
    val sha256: String,
    val sizeBytes: Long,
)

data class AgentSettings(
    val heartbeatSec: Int = 120,
    val commandPollSec: Int = 30,
    val manifestPollSec: Int = 300,
    /** Per-screen sound setting from the dashboard. */
    val sound: Boolean = true,
    /** 0–100 media volume to apply on the TV; null leaves the TV's volume alone. */
    val volume: Int? = null,
    /** One-time admin code for this screen: the TV checks sha256(exitCodeSalt + code) == exitCodeHash. */
    val exitCodeSalt: String? = null,
    val exitCodeHash: String? = null,
    /** Latest release the server wants every screen on; null = auto-update off. */
    val autoUpdate: AutoUpdate? = null,
    /** Public form URL for this screen's "scan to advertise" QR; null = don't show a QR. */
    val submissionUrl: String? = null,
)

data class AutoUpdate(val releaseId: Long, val versionCode: Int)

data class Manifest(
    val version: String,
    val timezone: String,
    val ads: List<AdEntry>,
    val settings: AgentSettings,
) {
    /** Media files to keep in the local cache (one per ad). */
    val media: List<MediaFile> get() = ads.map { it.toMediaFile() }

    fun ad(adId: Long): AdEntry? = ads.firstOrNull { it.adId == adId }
}

/** Parses the manifest JSON defined in docs/rotation-v2.md. Malformed ad entries are skipped. */
object ManifestParser {
    private val ALL_DAYS = (1..7).toSet()

    fun parse(text: String): Manifest {
        val o = JSONObject(text)
        val ads = o.optJSONArray("ads").mapObjects { a -> runCatching { parseAd(a) }.getOrNull() }
            .filterNotNull()
            .filter { it.sha256.length == 64 && it.url.isNotEmpty() }
            .distinctBy { it.adId }
        val settings = o.optJSONObject("settings")?.let {
            AgentSettings(
                heartbeatSec = it.optInt("heartbeatSec", 120).coerceAtLeast(30),
                commandPollSec = it.optInt("commandPollSec", 30).coerceAtLeast(10),
                manifestPollSec = it.optInt("manifestPollSec", 300).coerceAtLeast(30),
                sound = it.optBoolean("sound", true),
                volume = if (it.isNull("volume")) null else it.optInt("volume", -1).takeIf { v -> v in 0..100 },
                exitCodeSalt = it.stringOrNull("exitCodeSalt"),
                exitCodeHash = it.stringOrNull("exitCodeHash")?.lowercase()?.takeIf { h -> h.length == 64 },
                autoUpdate = it.optJSONObject("autoUpdate")?.let { u ->
                    val id = u.optLong("releaseId", 0)
                    val vc = u.optInt("versionCode", 0)
                    if (id > 0 && vc > 0) AutoUpdate(id, vc) else null
                },
                submissionUrl = it.stringOrNull("submissionUrl")
                    ?.takeIf { s -> s.startsWith("http://") || s.startsWith("https://") },
            )
        } ?: AgentSettings()

        return Manifest(
            version = o.optString("version"),
            timezone = o.stringOrNull("timezone") ?: "UTC",
            ads = ads,
            settings = settings,
        )
    }

    private fun parseAd(a: JSONObject): AdEntry {
        val daysArr = a.optJSONArray("days")
        val days = if (daysArr == null) ALL_DAYS else
            (0 until daysArr.length()).map { daysArr.getInt(it) }.filter { it in 1..7 }.toSet()
        val start = time(a, "startTime")
        val end = time(a, "endTime")
        val bothTimes = start != null && end != null
        return AdEntry(
            adId = a.getLong("adId"),
            title = a.optString("title"),
            type = a.optString("type", "image"),
            mimeType = a.optString("mimeType"),
            url = a.optString("url"),
            sha256 = a.optString("sha256").lowercase(),
            sizeBytes = a.optLong("sizeBytes", 0),
            durationMs = a.optLong("durationMs", 10_000L).let { if (it <= 0) 10_000L else it },
            priority = a.optInt("priority", 5).coerceIn(1, 10),
            playsPerLoop = a.optInt("playsPerLoop", 1).coerceIn(1, 10),
            days = days,
            // Only a complete window is meaningful; otherwise treat as all day.
            startTime = if (bothTimes) start else null,
            endTime = if (bothTimes) end else null,
            startDate = date(a, "startDate"),
            endDate = date(a, "endDate"),
        )
    }

    private fun time(o: JSONObject, key: String): LocalTime? =
        o.stringOrNull(key)?.let { runCatching { LocalTime.parse(it.take(5)) }.getOrNull() }

    private fun date(o: JSONObject, key: String): LocalDate? =
        o.stringOrNull(key)?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() }
}

package com.signage.player.sync

import com.signage.player.model.MediaFile

data class CachedFile(val name: String, val sizeBytes: Long)

data class CachePlan(
    val toDownload: List<MediaFile>,
    val toDelete: List<String>,
    val bytesNeeded: Long,
)

/** Pure planning logic for the media cache (unit tested). Files are named <sha256>.<ext>. */
object CachePlanner {
    const val DEFAULT_RESERVE_BYTES = 200L * 1024 * 1024

    fun fileName(m: MediaFile): String = "${m.sha256.lowercase()}.${extension(m)}"

    fun extension(m: MediaFile): String = when (m.mimeType.lowercase()) {
        "video/mp4" -> "mp4"
        "video/webm" -> "webm"
        "video/quicktime" -> "mov"
        "image/jpeg", "image/jpg" -> "jpg"
        "image/png" -> "png"
        "image/webp" -> "webp"
        "image/gif" -> "gif"
        else -> if (m.type == "video") "mp4" else "img"
    }

    /**
     * @param existing files currently in the media directory (including partial *.tmp files)
     * @param verified names whose SHA-256 was verified and recorded in the index
     */
    fun plan(media: List<MediaFile>, existing: List<CachedFile>, verified: Set<String>): CachePlan {
        val wanted = LinkedHashMap<String, MediaFile>()
        media.forEach { wanted.putIfAbsent(fileName(it), it) }
        val existingByName = existing.associateBy { it.name }

        val toDelete = existing.map { it.name }.filter { it !in wanted }
        val toDownload = wanted.filter { (name, m) ->
            val f = existingByName[name]
            f == null || name !in verified || (m.sizeBytes > 0 && f.sizeBytes != m.sizeBytes)
        }.values.toList()

        return CachePlan(toDownload, toDelete, toDownload.sumOf { it.sizeBytes })
    }

    fun hasEnoughSpace(bytesNeeded: Long, freeBytes: Long, reserveBytes: Long = DEFAULT_RESERVE_BYTES): Boolean =
        freeBytes - bytesNeeded >= reserveBytes
}

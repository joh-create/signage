package com.signage.player.sync

import org.json.JSONObject
import java.io.File

/**
 * Media cache on internal storage. Keeps an index of verified files (name -> size) so the
 * SHA-256 of large videos is not recomputed on every start.
 */
class CacheManager(root: File) {
    val mediaDir: File = File(root, "media").apply { mkdirs() }
    private val indexFile = File(root, "media-index.json")
    private val lock = Any()
    private val verified: MutableMap<String, Long> = loadIndex()

    fun existingFiles(): List<CachedFile> =
        mediaDir.listFiles()?.filter { it.isFile }?.map { CachedFile(it.name, it.length()) }.orEmpty()

    fun verifiedNames(): Set<String> = synchronized(lock) {
        verified.filter { (name, size) -> File(mediaDir, name).let { it.exists() && it.length() == size } }.keys.toSet()
    }

    fun fileIfVerified(name: String): File? = synchronized(lock) {
        val size = verified[name] ?: return null
        File(mediaDir, name).takeIf { it.exists() && it.length() == size }
    }

    fun markVerified(name: String, size: Long) = synchronized(lock) {
        verified[name] = size
        saveIndex()
    }

    fun delete(name: String) = synchronized(lock) {
        verified.remove(name)
        File(mediaDir, name).delete()
        saveIndex()
    }

    fun clear() = synchronized(lock) {
        mediaDir.listFiles()?.forEach { it.delete() }
        verified.clear()
        saveIndex()
    }

    fun tempFile(name: String) = File(mediaDir, "$name.tmp")
    fun finalFile(name: String) = File(mediaDir, name)
    fun freeBytes(): Long = mediaDir.usableSpace
    fun totalCachedBytes(): Long = existingFiles().sumOf { it.sizeBytes }

    private fun loadIndex(): MutableMap<String, Long> {
        val map = HashMap<String, Long>()
        try {
            if (indexFile.exists()) {
                val o = JSONObject(indexFile.readText())
                o.keys().forEach { k -> map[k] = o.getLong(k) }
            }
        } catch (_: Exception) {
            indexFile.delete()
        }
        return map
    }

    private fun saveIndex() {
        val o = JSONObject()
        verified.forEach { (k, v) -> o.put(k, v) }
        writeAtomically(indexFile, o.toString())
    }
}

internal fun writeAtomically(target: File, text: String) {
    target.parentFile?.mkdirs()
    val tmp = File(target.path + ".tmp")
    tmp.writeText(text)
    if (!tmp.renameTo(target)) {
        target.delete()
        tmp.renameTo(target)
    }
}

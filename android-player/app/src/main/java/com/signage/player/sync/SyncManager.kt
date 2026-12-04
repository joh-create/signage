package com.signage.player.sync

import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import com.signage.player.core.Backoff
import com.signage.player.core.Hashing
import com.signage.player.core.Settings
import com.signage.player.core.retrying
import com.signage.player.model.Manifest
import com.signage.player.model.ManifestParser
import com.signage.player.model.MediaFile
import com.signage.player.net.ApiClient
import com.signage.player.net.ApiException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import kotlin.coroutines.cancellation.CancellationException

/**
 * Fetches the manifest (ETag aware), persists it for offline start, and keeps the media cache
 * in line with it: evict unused files, download missing ones to a temp file, verify size + SHA-256,
 * then atomically move into place. Playback only ever sees verified files.
 */
class SyncManager(
    private val settings: Settings,
    private val api: ApiClient,
    private val cache: CacheManager,
    private val manifestFile: File,
) {
    private val mutex = Mutex()

    @Volatile
    var lastSyncError: String? = null
        private set

    /** Publishes the manifest saved on disk so playback starts instantly, even offline. */
    fun loadCached() {
        if (!manifestFile.exists()) return
        try {
            val m = ManifestParser.parse(manifestFile.readText())
            PlayerRuntime.publish(m, availableFiles(m))
            AppLog.i("Loaded cached manifest ${m.version}")
        } catch (e: Exception) {
            AppLog.e("Cached manifest unreadable, discarding", e)
            manifestFile.delete()
            settings.manifestEtag = null
        }
    }

    suspend fun sync(force: Boolean = false) {
        mutex.withLock {
            withContext(Dispatchers.IO) { doSync(force) }
        }
    }

    private suspend fun doSync(force: Boolean) {
        val etag = if (force || !manifestFile.exists()) null else settings.manifestEtag
        val response = api.manifest(etag)
        val text = if (response.notModified) manifestFile.readText() else requireNotNull(response.body)
        val manifest = ManifestParser.parse(text)
        if (!response.notModified) {
            writeAtomically(manifestFile, text)
            settings.manifestEtag = response.etag
            AppLog.i("Manifest ${manifest.version} received (${manifest.media.size} media)")
        }
        PlayerRuntime.publish(manifest, availableFiles(manifest))
        downloadMissing(manifest)
        settings.lastSyncAt = System.currentTimeMillis()
    }

    private suspend fun downloadMissing(manifest: Manifest) {
        val plan = CachePlanner.plan(manifest.media, cache.existingFiles(), cache.verifiedNames())
        plan.toDelete.forEach { cache.delete(it) }
        if (plan.toDelete.isNotEmpty()) AppLog.i("Evicted ${plan.toDelete.size} cached file(s)")

        var failed = 0
        for (media in plan.toDownload) {
            val name = CachePlanner.fileName(media)
            if (adoptExisting(media, name)) {
                PlayerRuntime.publish(manifest, availableFiles(manifest))
                continue
            }
            if (!CachePlanner.hasEnoughSpace(media.sizeBytes, cache.freeBytes())) {
                AppLog.e("Storage full: need ${media.sizeBytes / MB} MB for ad ${media.adId}, free ${cache.freeBytes() / MB} MB")
                failed++
                continue
            }
            try {
                retrying(
                    attempts = 3,
                    backoff = Backoff(baseMs = 2_000, maxMs = 30_000),
                    shouldRetry = { it !is ApiException || it.status >= 500 },
                ) { download(media, name) }
                PlayerRuntime.publish(manifest, availableFiles(manifest))
                AppLog.i("Cached ad ${media.adId} (${media.sizeBytes / 1024} KB)")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                failed++
                // Expired/invalid presigned URL: force a fresh manifest (new URLs) next time.
                if (e is ApiException && e.status in 400..499) settings.manifestEtag = null
                AppLog.e("Download failed for ad ${media.adId}", e)
            }
        }
        lastSyncError = if (failed > 0) "$failed media file(s) not cached" else null
    }

    /** A file with the right size but missing from the index (e.g. index lost): verify instead of re-downloading. */
    private fun adoptExisting(media: MediaFile, name: String): Boolean {
        val f = cache.finalFile(name)
        if (!f.exists() || (media.sizeBytes > 0 && f.length() != media.sizeBytes)) return false
        return try {
            if (Hashing.sha256(f).equals(media.sha256, ignoreCase = true)) {
                cache.markVerified(name, f.length())
                true
            } else {
                cache.delete(name)
                false
            }
        } catch (e: IOException) {
            false
        }
    }

    private fun download(media: MediaFile, name: String) {
        val tmp = cache.tempFile(name)
        tmp.delete()
        try {
            api.download(media.url, tmp)
            if (media.sizeBytes > 0 && tmp.length() != media.sizeBytes) {
                throw IOException("Size mismatch for ad ${media.adId}: ${tmp.length()} != ${media.sizeBytes}")
            }
            val sha = Hashing.sha256(tmp)
            if (!sha.equals(media.sha256, ignoreCase = true)) {
                throw IOException("Checksum mismatch for ad ${media.adId}")
            }
            val dest = cache.finalFile(name)
            dest.delete()
            if (!tmp.renameTo(dest)) throw IOException("Could not move ${tmp.name} into cache")
            cache.markVerified(name, dest.length())
        } finally {
            tmp.delete()
        }
    }

    fun availableFiles(manifest: Manifest): Map<Long, File> =
        manifest.media.mapNotNull { m ->
            cache.fileIfVerified(CachePlanner.fileName(m))?.let { m.adId to it }
        }.toMap()

    private companion object {
        const val MB = 1024L * 1024L
    }
}

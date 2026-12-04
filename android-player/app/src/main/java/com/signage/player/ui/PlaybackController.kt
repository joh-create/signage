package com.signage.player.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.signage.player.Graph
import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import com.signage.player.logs.PlayLogEntry
import com.signage.player.model.AdEntry
import com.signage.player.schedule.Rotation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.Instant
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Plays the ad loop built by [Rotation] from the local cache. The loop is rebuilt at the end of each loop,
 * on manifest change and whenever the set of active ads changes (checked every minute).
 *
 * Layers (inside the stage): PlayerView (TextureView) + two ImageViews used for crossfades.
 * Video → anything: the last video frame is copied into an ImageView first, so every transition is a crossfade.
 * Broken items are skipped silently; when nothing is playable the screen goes idle (black).
 * Must be used from the main thread.
 */
@OptIn(UnstableApi::class)
class PlaybackController(
    private val activity: AppCompatActivity,
    private val playerView: PlayerView,
    imageA: ImageView,
    imageB: ImageView,
    private val onIdleChanged: (Boolean) -> Unit,
) : Player.Listener {

    private class Current(val item: AdEntry, val file: File) {
        var displayedAtMs = 0L
        var startedAt: Instant? = null
    }

    private val handler = Handler(Looper.getMainLooper())
    private val stage = playerView.parent as ViewGroup
    private val player: ExoPlayer = ExoPlayer.Builder(activity).build().also {
        it.playWhenReady = true
        it.repeatMode = Player.REPEAT_MODE_OFF
        it.addListener(this)
        playerView.player = it
    }

    private var visibleImage = imageA
    private var hiddenImage = imageB
    private var current: Current? = null
    private var loop: List<AdEntry> = emptyList()
    /** Fingerprint of the active set the loop was built from (ids + rules), to detect changes. */
    private var loopKey: List<AdEntry> = emptyList()
    private var manifestVersion: String? = null
    private var index = -1
    private var consecutiveFailures = 0
    private var running = false
    private var videoVisible = false

    var isIdle = true
        private set

    private val advanceRunnable = Runnable { playNext(completedPrevious = true) }
    private val retryRunnable = Runnable { playNext(completedPrevious = false) }
    private val videoTimeoutRunnable = Runnable {
        val cur = current
        if (cur != null && cur.item.isVideo && cur.displayedAtMs == 0L) onItemFailed(cur, "video did not start", corrupt = false)
    }

    fun start() {
        if (running) return
        running = true
        playNext(completedPrevious = false)
    }

    fun stop() {
        running = false
        handler.removeCallbacksAndMessages(null)
        finishCurrent(completed = false)
        player.stop()
        videoVisible = false
    }

    fun release() {
        stop()
        player.removeListener(this)
        playerView.player = null
        player.release()
    }

    private var appliedVolume: Int? = null

    /**
     * Per-screen TV volume from the dashboard (manifest.settings.volume, 0–100 %). Set once per
     * change, so the remote's volume buttons still work until the dashboard value changes again.
     */
    private fun applyVolume() {
        val percent = PlayerRuntime.content.value.manifest?.settings?.volume ?: run { appliedVolume = null; return }
        if (percent == appliedVolume) return
        try {
            val am = activity.getSystemService(AudioManager::class.java) ?: return
            val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            am.setStreamVolume(AudioManager.STREAM_MUSIC, (max * percent / 100.0).roundToInt(), 0)
            appliedVolume = percent
            AppLog.i("TV volume set to $percent%")
        } catch (e: Exception) {
            AppLog.w("Could not set TV volume: ${e.message}")
        }
    }

    /** Per-screen sound on/off from the dashboard (manifest.settings.sound). */
    private fun applySound() {
        val on = PlayerRuntime.content.value.manifest?.settings?.sound ?: true
        player.volume = if (on) 1f else 0f
    }

    /** New manifest or newly cached files: rebuild the loop at the next item boundary (or now, if idle). */
    fun onContentChanged() {
        if (!running) return
        applySound()
        applyVolume()
        val version = PlayerRuntime.content.value.manifest?.version
        if (version != manifestVersion || activeNow() != loopKey) {
            manifestVersion = version
            index = -1 // forces a rebuild when the current item finishes
            loop = emptyList()
        }
        if (isIdle) playNext(completedPrevious = false)
    }

    /** Called every minute: rebuild immediately when time windows/dates changed the active set. */
    fun checkActiveSet() {
        if (!running) return
        if (activeNow() != loopKey) {
            // Let the current ad finish; the next boundary rebuilds the loop.
            loop = emptyList()
            index = -1
            if (isIdle) playNext(completedPrevious = false)
        }
    }

    private fun activeNow(): List<AdEntry> {
        val content = PlayerRuntime.content.value
        val manifest = content.manifest ?: return emptyList()
        return Rotation.activeAds(manifest.ads, Rotation.now(manifest.timezone)) { adId ->
            content.files[adId]?.exists() == true
        }
    }

    private fun rebuildLoop() {
        val active = activeNow()
        loopKey = active
        loop = Rotation.buildLoop(active)
        index = -1
        // consecutiveFailures is NOT reset here (only on a successful display), so a loop where every
        // item fails ends up idle instead of spinning.
        PlayerRuntime.activeAdCount = active.size
        PlayerRuntime.loopLength = loop.size
    }

    private fun playNext(completedPrevious: Boolean) {
        handler.removeCallbacks(advanceRunnable)
        handler.removeCallbacks(retryRunnable)
        handler.removeCallbacks(videoTimeoutRunnable)
        finishCurrent(completedPrevious)
        if (!running) return

        // Rebuild at the end of each loop (and after invalidation) so rules are re-evaluated.
        if (loop.isEmpty() || index + 1 >= loop.size) rebuildLoop()
        if (loop.isEmpty()) {
            goIdle()
            return
        }

        if (consecutiveFailures >= loop.size) {
            // Every item failed in a row: rest for a while instead of spinning.
            consecutiveFailures = 0
            goIdle()
            return
        }

        index = (index + 1) % loop.size
        val item = loop[index]
        val file = PlayerRuntime.content.value.files[item.adId]
        val cur = Current(item, file ?: File(""))
        current = cur
        if (file == null || !file.exists()) {
            onItemFailed(cur, "media file missing", corrupt = false)
            return
        }
        if (item.isVideo) startVideo(cur) else startImage(cur)
    }

    // ------------------------------------------------------------------ images

    private fun startImage(cur: Current) {
        val metrics = activity.resources.displayMetrics
        val w = max(metrics.widthPixels, 1)
        val h = max(metrics.heightPixels, 1)
        activity.lifecycleScope.launch {
            val bmp = withContext(Dispatchers.IO) { BitmapLoader.decode(cur.file, w, h) }
            if (cur !== current) return@launch
            if (bmp == null) {
                onItemFailed(cur, "image decode failed", corrupt = true)
                return@launch
            }
            crossfadeTo(bmp)
            markDisplayed(cur)
            if (videoVisible) {
                videoVisible = false
                handler.postDelayed({ if (current === cur) player.stop() }, FADE_MS + 50)
            }
            handler.postDelayed(advanceRunnable, cur.item.durationMs.coerceAtLeast(MIN_ITEM_MS))
        }
    }

    private fun crossfadeTo(bmp: Bitmap) {
        val incoming = hiddenImage
        val outgoing = visibleImage
        incoming.animate().cancel()
        outgoing.animate().cancel()
        incoming.setImageBitmap(bmp)
        incoming.alpha = 0f
        incoming.visibility = View.VISIBLE
        incoming.bringToFront()
        incoming.animate().alpha(1f).setDuration(FADE_MS).withEndAction {
            outgoing.alpha = 0f
            outgoing.setImageDrawable(null)
        }.start()
        visibleImage = incoming
        hiddenImage = outgoing
    }

    /** Instantly covers the stage with [bmp] (used to hide the reload between two videos). */
    private fun coverWith(bmp: Bitmap) {
        val cover = hiddenImage
        val other = visibleImage
        cover.animate().cancel()
        other.animate().cancel()
        cover.setImageBitmap(bmp)
        cover.alpha = 1f
        cover.visibility = View.VISIBLE
        cover.bringToFront()
        other.alpha = 0f
        other.setImageDrawable(null)
        visibleImage = cover
        hiddenImage = other
    }

    private fun fadeOutImages() {
        listOf(visibleImage, hiddenImage).forEach { iv ->
            if (iv.alpha > 0f) {
                iv.animate().cancel()
                iv.animate().alpha(0f).setDuration(FADE_MS).withEndAction { iv.setImageDrawable(null) }.start()
            }
        }
    }

    // ------------------------------------------------------------------ video

    private fun startVideo(cur: Current) {
        if (videoVisible) {
            (playerView.videoSurfaceView as? TextureView)?.bitmap?.let { coverWith(it) }
        }
        player.setMediaItem(MediaItem.fromUri(Uri.fromFile(cur.file)))
        applySound()
        player.prepare()
        player.play()
        handler.postDelayed(videoTimeoutRunnable, VIDEO_START_TIMEOUT_MS)
    }

    override fun onRenderedFirstFrame() {
        val cur = current ?: return
        if (!cur.item.isVideo || cur.displayedAtMs != 0L) return
        handler.removeCallbacks(videoTimeoutRunnable)
        videoVisible = true
        markDisplayed(cur)
        fadeOutImages()
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
        val cur = current ?: return
        if (playbackState == Player.STATE_ENDED && cur.item.isVideo) {
            playNext(completedPrevious = true)
        }
    }

    override fun onPlayerError(error: PlaybackException) {
        val cur = current ?: return
        if (!cur.item.isVideo) return
        // Container parse errors / missing file mean the cached file is bad; codec errors do not.
        val corrupt = error.errorCode in 3000..3999 ||
            error.errorCode == PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND
        onItemFailed(cur, "video error ${error.errorCodeName}", corrupt)
    }

    // ------------------------------------------------------------------ bookkeeping

    private fun markDisplayed(cur: Current) {
        cur.displayedAtMs = SystemClock.elapsedRealtime()
        cur.startedAt = Instant.now()
        consecutiveFailures = 0
        PlayerRuntime.currentAdId = cur.item.adId
        setIdle(false)
    }

    private fun onItemFailed(cur: Current, reason: String, corrupt: Boolean) {
        if (cur !== current) return
        current = null
        consecutiveFailures++
        AppLog.e("Skipping ad ${cur.item.adId}: $reason")
        if (corrupt && cur.file.path.isNotEmpty()) {
            val adId = cur.item.adId
            val name = cur.file.name
            PlayerRuntime.removeFile(adId)
            Graph.ioScope.launch {
                Graph.cache.delete(name)
                Graph.agent.requestSync(force = false) // re-download
            }
        }
        if (cur.item.isVideo) {
            player.stop()
            videoVisible = false
        }
        handler.post { playNext(completedPrevious = false) }
    }

    private fun finishCurrent(completed: Boolean) {
        val cur = current ?: return
        current = null
        val startedAt = cur.startedAt ?: return
        if (cur.displayedAtMs == 0L) return
        val duration = SystemClock.elapsedRealtime() - cur.displayedAtMs
        if (duration < MIN_LOG_MS) return
        val entry = PlayLogEntry(
            id = UUID.randomUUID().toString(),
            adId = cur.item.adId,
            startedAt = startedAt.toString(),
            durationMs = duration,
            completed = completed,
        )
        Graph.ioScope.launch { runCatching { Graph.playLogs.append(entry) } }
    }

    private fun goIdle() {
        player.stop()
        videoVisible = false
        fadeOutImages()
        PlayerRuntime.currentAdId = null
        setIdle(true)
        handler.postDelayed(retryRunnable, IDLE_RETRY_MS)
    }

    private fun setIdle(idle: Boolean) {
        if (isIdle != idle) {
            isIdle = idle
            onIdleChanged(idle)
        }
    }

    // ------------------------------------------------------------------ screenshot

    /** Composes video frame + image layers into a JPEG (TextureView content is not drawn by View.draw). */
    fun captureJpeg(maxSide: Int = 1280): ByteArray? {
        val w = stage.width
        val h = stage.height
        if (w <= 0 || h <= 0) return null
        val scale = min(1f, maxSide.toFloat() / max(w, h))
        val bmp = Bitmap.createBitmap(
            (w * scale).roundToInt().coerceAtLeast(1),
            (h * scale).roundToInt().coerceAtLeast(1),
            Bitmap.Config.ARGB_8888,
        )
        val canvas = Canvas(bmp)
        canvas.scale(scale, scale)
        canvas.drawColor(Color.BLACK)
        if (videoVisible) {
            val tv = playerView.videoSurfaceView as? TextureView
            tv?.bitmap?.let { frame ->
                val tvLoc = IntArray(2)
                val stageLoc = IntArray(2)
                tv.getLocationInWindow(tvLoc)
                stage.getLocationInWindow(stageLoc)
                canvas.drawBitmap(frame, (tvLoc[0] - stageLoc[0]).toFloat(), (tvLoc[1] - stageLoc[1]).toFloat(), null)
                frame.recycle()
            }
        }
        for (i in 0 until stage.childCount) {
            val v = stage.getChildAt(i)
            if (v is ImageView && v.visibility == View.VISIBLE && v.alpha > 0f) {
                canvas.save()
                canvas.translate(v.left.toFloat(), v.top.toFloat())
                v.draw(canvas)
                canvas.restore()
            }
        }
        return ByteArrayOutputStream().use { out ->
            bmp.compress(Bitmap.CompressFormat.JPEG, 75, out)
            bmp.recycle()
            out.toByteArray()
        }
    }

    private companion object {
        const val FADE_MS = 400L
        const val MIN_ITEM_MS = 1_000L
        const val MIN_LOG_MS = 500L
        const val IDLE_RETRY_MS = 10_000L
        const val VIDEO_START_TIMEOUT_MS = 15_000L
    }
}

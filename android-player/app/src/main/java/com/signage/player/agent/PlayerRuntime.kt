package com.signage.player.agent

import com.signage.player.model.Manifest
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import java.io.File

fun interface ScreenshotProvider {
    /** Called on the main thread. Returns a JPEG or null. */
    fun captureJpeg(): ByteArray?
}

/** Process-wide shared state between the agent (background) and the player UI. */
object PlayerRuntime {
    /** Current manifest plus the verified local file for each playable ad id. */
    data class Content(val manifest: Manifest?, val files: Map<Long, File>)

    private val _content = MutableStateFlow(Content(null, emptyMap()))
    val content: StateFlow<Content> = _content

    fun publish(manifest: Manifest?, files: Map<Long, File>) {
        _content.value = Content(manifest, files)
    }

    fun removeFile(adId: Long) {
        _content.update { it.copy(files = it.files - adId) }
    }

    /** Standby: the screen shows black and plays nothing. Set from the saved setting at start, then by commands. */
    val standby = MutableStateFlow(false)

    @Volatile var currentAdId: Long? = null
    /** Ads currently active on this screen and the length of the loop built from them. */
    @Volatile var activeAdCount: Int = 0
    @Volatile var loopLength: Int = 0

    /** Watchdog inputs (SystemClock.elapsedRealtime based). */
    @Volatile var playerVisible: Boolean = false
    @Volatile var playerHiddenAt: Long = 0L
    @Volatile var adminActiveAt: Long = 0L
    /** The operator left to the TV home screen with the exit PIN: do not pull the player back. */
    @Volatile var userExited: Boolean = false
    /** elapsedRealtime when an APK install started (its confirm screen must not be covered). */
    @Volatile var installingSince: Long = 0L

    @Volatile var screenshotProvider: ScreenshotProvider? = null

    /** Wall clock time this process started (used to detect completed OTA updates). */
    @Volatile var processStartedAt: Long = System.currentTimeMillis()
}

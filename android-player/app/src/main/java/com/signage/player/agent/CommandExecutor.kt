package com.signage.player.agent

import android.content.Context
import com.signage.player.BuildConfig
import com.signage.player.core.AppLog
import com.signage.player.core.Hashing
import com.signage.player.core.Settings
import com.signage.player.core.longOrNull
import com.signage.player.kiosk.KioskManager
import com.signage.player.net.ApiClient
import com.signage.player.service.Restarter
import com.signage.player.sync.CacheManager
import com.signage.player.sync.CachePlanner
import com.signage.player.sync.SyncManager
import com.signage.player.update.ApkInstaller
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import kotlin.coroutines.cancellation.CancellationException

/** (status, result) reported to the server. */
private typealias Outcome = Pair<String, JSONObject?>

/** Executes remote commands at most once and reports the result. */
class CommandExecutor(
    private val context: Context,
    private val settings: Settings,
    private val api: ApiClient,
    private val sync: SyncManager,
    private val cache: CacheManager,
    private val kiosk: KioskManager,
) {

    suspend fun handle(cmd: DeviceCommand) {
        if (settings.wasExecuted(cmd.id)) {
            // Redelivered because our earlier result never arrived: acknowledge without re-running.
            report(cmd.id, "done", JSONObject().put("duplicate", true))
            return
        }
        settings.markExecuted(cmd.id)
        AppLog.i("Executing command ${cmd.id} (${cmd.type})")
        val outcome: Outcome? = try {
            execute(cmd)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            AppLog.e("Command ${cmd.type} failed", e)
            "failed" to errorJson(e.message ?: e.javaClass.simpleName)
        }
        outcome?.let { report(cmd.id, it.first, it.second) }
    }

    /** Returns null when the result was already reported (or will be reported later). */
    private suspend fun execute(cmd: DeviceCommand): Outcome? = when (cmd.type) {
        "refresh_playlist" -> {
            sync.sync(force = true)
            "done" to JSONObject().put("manifestVersion", PlayerRuntime.content.value.manifest?.version ?: JSONObject.NULL)
        }
        "clear_cache" -> {
            cache.clear()
            settings.manifestEtag = null
            PlayerRuntime.publish(PlayerRuntime.content.value.manifest, emptyMap())
            sync.sync(force = true)
            "done" to null
        }
        "restart_app" -> {
            report(cmd.id, "done", null)
            delay(500)
            Restarter.restartApp(context)
            null
        }
        "reboot" -> {
            if (!kiosk.isDeviceOwner()) {
                "failed" to errorJson("reboot requires device owner")
            } else {
                report(cmd.id, "done", null)
                delay(500)
                kiosk.reboot()
                null
            }
        }
        "screenshot" -> screenshot()
        "update_app" -> updateApp(cmd)
        else -> "failed" to errorJson("unknown command ${cmd.type}")
    }

    private suspend fun screenshot(): Outcome {
        val provider = PlayerRuntime.screenshotProvider ?: return "failed" to errorJson("player not in foreground")
        val jpeg = withContext(Dispatchers.Main) { provider.captureJpeg() }
            ?: return "failed" to errorJson("capture failed")
        api.uploadScreenshot(jpeg)
        return "done" to JSONObject().put("bytes", jpeg.size)
    }

    private suspend fun updateApp(cmd: DeviceCommand): Outcome? {
        val releaseId = cmd.payload?.longOrNull("releaseId")
        val info = api.appUpdate(releaseId) ?: return "failed" to errorJson("no release available")
        val versionCode = info.getInt("versionCode")
        if (versionCode <= BuildConfig.VERSION_CODE) {
            return "done" to JSONObject().put("skipped", "already on version ${BuildConfig.VERSION_CODE}")
        }
        if (!kiosk.isDeviceOwner()) return "failed" to errorJson("silent install requires device owner")

        val dir = File(context.filesDir, "update").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val size = info.optLong("sizeBytes", 0)
        if (size > 0 && !CachePlanner.hasEnoughSpace(size, dir.usableSpace, reserveBytes = 50L * 1024 * 1024)) {
            return "failed" to errorJson("not enough storage for update")
        }
        val apk = File(dir, "update.apk")
        api.download(info.getString("url"), apk)
        val expected = info.optString("sha256")
        if (expected.isNotEmpty() && !Hashing.sha256(apk).equals(expected, ignoreCase = true)) {
            apk.delete()
            return "failed" to errorJson("APK checksum mismatch")
        }
        settings.setPendingUpdate(cmd.id, versionCode)
        AppLog.i("Installing update ${info.optString("versionName")} ($versionCode)")
        withContext(Dispatchers.IO) { ApkInstaller.install(context, apk, cmd.id) }
        return null // reported after restart (see reportPendingUpdateIfAny) or by InstallResultReceiver
    }

    /** After an OTA restart, tell the server whether the new version is running. */
    suspend fun reportPendingUpdateIfAny() {
        val id = settings.pendingUpdateCommandId
        if (id <= 0) return
        val at = settings.pendingUpdateAt
        val restartedSince = PlayerRuntime.processStartedAt > at
        val timedOut = System.currentTimeMillis() - at > 15 * 60_000L
        if (!restartedSince && !timedOut) return
        val ok = BuildConfig.VERSION_CODE >= settings.pendingUpdateVersionCode
        withContext(Dispatchers.IO) {
            api.commandResult(
                id,
                if (ok) "done" else "failed",
                JSONObject().put("versionCode", BuildConfig.VERSION_CODE).put("versionName", BuildConfig.VERSION_NAME),
            )
        }
        settings.clearPendingUpdate()
    }

    private suspend fun report(id: Long, status: String, result: JSONObject?) {
        try {
            withContext(Dispatchers.IO) { api.commandResult(id, status, result) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            AppLog.w("Could not report result of command $id: ${e.message}")
        }
    }

    private fun errorJson(message: String): JSONObject = JSONObject().put("error", message)
}

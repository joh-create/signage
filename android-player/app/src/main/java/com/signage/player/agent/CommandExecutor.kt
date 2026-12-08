package com.signage.player.agent

import android.content.Context
import android.os.SystemClock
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
import com.signage.player.wifi.WifiHelper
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
    /** Called after the server address changed: drop the old token and pair with the new server. */
    private val onServerChanged: () -> Unit,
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
        "set_server_url" -> setServerUrl(cmd)
        "set_wifi" -> setWifi(cmd)
        "scan_wifi" -> scanWifi()
        "screen_off", "screen_on" -> {
            val off = cmd.type == "screen_off"
            settings.standby = off
            PlayerRuntime.standby.value = off
            "done" to JSONObject().put("standby", off)
        }
        else -> "failed" to errorJson("unknown command ${cmd.type}")
    }

    /** Fresh Wi-Fi scan for the dashboard's "Scan now": report the list right away (no heartbeat wait). */
    private suspend fun scanWifi(): Outcome {
        if (context.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            return "failed" to errorJson("Location permission is not granted on the TV (Android hides Wi-Fi names without it). Open the TV admin screen, tap 'Choose from nearby networks' and Allow.")
        }
        val nets = withContext(Dispatchers.IO) { WifiHelper.scanNow(context) }
        val arr = org.json.JSONArray()
        nets.forEach { arr.put(JSONObject().put("ssid", it.ssid).put("rssi", it.rssi)) }
        return "done" to JSONObject().put("networks", arr)
    }

    private suspend fun screenshot(): Outcome {
        val provider = PlayerRuntime.screenshotProvider ?: return "failed" to errorJson("player not in foreground")
        val jpeg = withContext(Dispatchers.Main) { provider.captureJpeg() }
            ?: return "failed" to errorJson("capture failed")
        api.uploadScreenshot(jpeg)
        return "done" to JSONObject().put("bytes", jpeg.size)
    }

    private suspend fun updateApp(cmd: DeviceCommand): Outcome? =
        installRelease(cmd.payload?.longOrNull("releaseId"), cmd.id)

    /**
     * Automatic updates (Settings → Player → "Install app updates automatically"): the manifest names
     * the latest release; install it when it is newer. A version that failed is retried once an hour.
     */
    suspend fun autoUpdateIfNeeded() {
        val target = PlayerRuntime.content.value.manifest?.settings?.autoUpdate ?: return
        if (target.versionCode <= BuildConfig.VERSION_CODE || settings.updateInProgress) return
        if (target.versionCode == settings.autoUpdateTriedVersion &&
            System.currentTimeMillis() - settings.autoUpdateTriedAt < AUTO_RETRY_MS
        ) return
        settings.markAutoUpdateTried(target.versionCode)
        AppLog.i("Auto-update to version code ${target.versionCode}")
        val outcome = try {
            installRelease(target.releaseId, commandId = 0)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            "failed" to errorJson(e.message ?: e.javaClass.simpleName)
        }
        if (outcome?.first == "failed") AppLog.w("Auto-update failed: ${outcome.second?.optString("error")}")
    }

    /**
     * Downloads, verifies and installs a release. Device owner installs silently; otherwise Android
     * shows its own "Update this app?" screen on the TV. [commandId] 0 = automatic (nothing to report).
     */
    private suspend fun installRelease(releaseId: Long?, commandId: Long): Outcome? {
        val info = api.appUpdate(releaseId) ?: return "failed" to errorJson("no release available")
        val versionCode = info.getInt("versionCode")
        if (versionCode <= BuildConfig.VERSION_CODE) {
            return "done" to JSONObject().put("skipped", "already on version ${BuildConfig.VERSION_CODE}")
        }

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
        settings.setPendingUpdate(commandId, versionCode)
        AppLog.i("Installing update ${info.optString("versionName")} ($versionCode)")
        PlayerRuntime.installingSince = SystemClock.elapsedRealtime() // don't cover the install screen
        withContext(Dispatchers.IO) { ApkInstaller.install(context, apk, commandId) }
        return null // reported after restart (see reportPendingUpdateIfAny) or by InstallResultReceiver
    }

    /**
     * Moves this screen to another backend (dashboard "Move to server"). The new server must answer
     * first; the result is reported to the old server, then the screen pairs with the new one.
     */
    private suspend fun setServerUrl(cmd: DeviceCommand): Outcome? {
        val url = cmd.payload?.optString("url").orEmpty().trim().trimEnd('/')
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            return "failed" to errorJson("invalid server address")
        }
        if (url == settings.serverUrl) return "done" to JSONObject().put("skipped", "already on $url")
        val reachable = withContext(Dispatchers.IO) { api.isReachable(url) }
        if (!reachable) return "failed" to errorJson("$url is not reachable from this screen")
        report(cmd.id, "done", JSONObject().put("url", url))
        AppLog.i("Moving to server $url")
        settings.serverUrl = url
        settings.manifestEtag = null
        onServerChanged()
        return null
    }

    /**
     * Joins another Wi-Fi network (dashboard "Wi-Fi"). Safe by design: the screen only keeps the new
     * network if it can still reach the server through it; otherwise it goes back to the old one so a
     * typo in the password can't strand the TV. The result is reported over whichever network works.
     */
    private suspend fun setWifi(cmd: DeviceCommand): Outcome? {
        val ssid = cmd.payload?.optString("ssid").orEmpty().trim()
        val password = cmd.payload?.optString("password").orEmpty()
        val hidden = cmd.payload?.optBoolean("hidden", false) ?: false
        if (ssid.isEmpty()) return "failed" to errorJson("Wi-Fi name is missing")

        val previousId = WifiHelper.currentNetworkId(context)
        val previousSsid = WifiHelper.info(context).ssid
        AppLog.i("Switching Wi-Fi to '$ssid'")
        val newId = withContext(Dispatchers.IO) { WifiHelper.connectNew(context, ssid, password, hidden) }
        if (newId == -1) {
            return "failed" to errorJson("could not save '$ssid' on this TV (Android refused the network)")
        }
        val server = settings.serverUrl
        // Compare network ids, not names: Android hides the current name without the location permission.
        val seen = linkedSetOf<String>() // link states passed through while joining, for the failure reason
        var onNetwork = false
        var probeError: String? = null
        val joined = waitUntil(WIFI_JOIN_TIMEOUT_MS) {
            seen.add(WifiHelper.linkState(context))
            val on = WifiHelper.currentNetworkId(context) == newId
            if (on) onNetwork = true
            if (!on) {
                false
            } else {
                probeError = api.probe(server)
                if (probeError == null) {
                    true
                } else {
                    // Android's default route may not be the new Wi-Fi: test the Wi-Fi directly, and use it if it works.
                    val net = WifiHelper.wifiNetwork(context)
                    val via = net?.let { api.probeVia(it, server) }
                    if (net != null && via == null) {
                        WifiHelper.bindProcess(context, net)
                        true
                    } else {
                        if (via != null) probeError = "default route: $probeError; via Wi-Fi: $via"
                        false
                    }
                }
            }
        }
        if (joined) {
            settings.wifiSsid = ssid
            settings.wifiPassword = password
            reportAfterSwitch(cmd.id, "done", JSONObject().put("ssid", ssid).put("ip", WifiHelper.ipAddress(context) ?: JSONObject.NULL))
            return null
        }

        val ipDuring = WifiHelper.ipAddress(context) // before we leave the new network
        val route = if (onNetwork) {
            WifiHelper.wifiNetwork(context)?.let { n ->
                val host = runCatching { java.net.URI(server).host }.getOrNull() ?: "signage.elbharat.com"
                withContext(Dispatchers.IO) { WifiHelper.routeDiagnosis(context, n, host) }
            }
        } else null
        // Did not work: drop the new network and go back to the old one.
        AppLog.w("Wi-Fi '$ssid' unusable, reverting to ${previousSsid ?: "the previous network"}")
        if (newId != previousId) WifiHelper.forget(context, newId)
        val restored = withContext(Dispatchers.IO) {
            WifiHelper.reconnectTo(context, previousId) ||
                (previousSsid != null && previousSsid == settings.wifiSsid &&
                    WifiHelper.connect(context, previousSsid, settings.wifiPassword.orEmpty()))
        }
        val back = restored && waitUntil(WIFI_JOIN_TIMEOUT_MS) { api.isReachable(server) }
        val reason = when {
            onNetwork -> "joined the network but could not reach the server (${probeError ?: "unknown"}; ip ${ipDuring ?: "none"}; ${route ?: "no wifi network object"})"
            "FOUR_WAY_HANDSHAKE" in seen || "GROUP_HANDSHAKE" in seen -> "the password was rejected (wrong password or unsupported security, use WPA2)"
            "ASSOCIATING" in seen || "ASSOCIATED" in seen || "AUTHENTICATING" in seen -> "the network did not accept the TV (check password and WPA2 security)"
            else -> "the TV could not join it (not in range or hotspot off)"
        }
        val msg = "could not connect to '$ssid': $reason [${seen.joinToString(",")}]; " +
            if (back) "kept the previous network" else "could not return to the previous network either"
        reportAfterSwitch(cmd.id, "failed", errorJson(msg))
        return null
    }

    /**
     * Report a Wi-Fi switch result. Connections opened on the old network are dead, so drop them first and
     * retry a few times: this report must not get lost (the server would resend the command as a duplicate).
     */
    private suspend fun reportAfterSwitch(id: Long, status: String, result: JSONObject?) {
        repeat(6) { attempt ->
            api.resetConnections()
            try {
                withContext(Dispatchers.IO) { api.commandResult(id, status, result) }
                return
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                AppLog.w("Wi-Fi result report attempt ${attempt + 1} failed: ${e.message}")
            }
            delay(4_000)
        }
    }

    private suspend fun waitUntil(timeoutMs: Long, check: () -> Boolean): Boolean {
        val end = SystemClock.elapsedRealtime() + timeoutMs
        while (SystemClock.elapsedRealtime() < end) {
            val ok = try {
                withContext(Dispatchers.IO) { check() }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                false
            }
            if (ok) return true
            delay(3_000)
        }
        return false
    }

    /** After an OTA restart, tell the server whether the new version is running. */
    suspend fun reportPendingUpdateIfAny() {
        val at = settings.pendingUpdateAt
        if (at <= 0) return
        val restartedSince = PlayerRuntime.processStartedAt > at
        val timedOut = System.currentTimeMillis() - at > 15 * 60_000L
        if (!restartedSince && !timedOut) return
        val id = settings.pendingUpdateCommandId
        if (id <= 0) { // automatic update: nothing to report
            settings.clearPendingUpdate()
            kiosk.applyPolicies() // re-block installs
            return
        }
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

    private companion object {
        const val AUTO_RETRY_MS = 60 * 60_000L
        const val WIFI_JOIN_TIMEOUT_MS = 60_000L
    }
}

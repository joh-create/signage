package com.signage.player.agent

import android.content.Context
import android.os.Build
import android.os.StatFs
import android.os.SystemClock
import com.signage.player.BuildConfig
import com.signage.player.core.AppLog
import com.signage.player.core.Backoff
import com.signage.player.core.Settings
import com.signage.player.core.mapObjects
import com.signage.player.core.stringOrNull
import com.signage.player.kiosk.KioskManager
import com.signage.player.logs.PlayLogQueue
import com.signage.player.model.AgentSettings
import com.signage.player.net.ApiClient
import com.signage.player.net.ApiException
import com.signage.player.sync.CacheManager
import com.signage.player.sync.SyncManager
import com.signage.player.wifi.WifiHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import kotlin.coroutines.cancellation.CancellationException

data class DeviceCommand(val id: Long, val type: String, val payload: JSONObject?)

/**
 * Background brain of the player: registration, manifest sync, heartbeat, command polling and
 * proof-of-play upload. All network work is polling-based and tolerant of being offline.
 */
class DeviceAgent(
    private val context: Context,
    private val settings: Settings,
    private val api: ApiClient,
    private val sync: SyncManager,
    private val playLogs: PlayLogQueue,
    cache: CacheManager,
    private val kiosk: KioskManager,
) {
    data class State(
        val registered: Boolean,
        val pairingCode: String? = null,
        val disabled: Boolean = false,
    )

    private val _state = MutableStateFlow(State(registered = settings.deviceToken != null))
    val state: StateFlow<State> = _state.asStateFlow()

    private val syncRequests = Channel<Boolean>(Channel.CONFLATED)
    private val commandMutex = Mutex()
    private val executor = CommandExecutor(context, settings, api, sync, cache, kiosk) { reRegister() }
    private var scope: CoroutineScope? = null

    private val registered: Boolean get() = settings.deviceToken != null

    @Synchronized
    fun start() {
        if (scope != null) return
        val s = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        scope = s
        sync.loadCached()
        s.launch { runCatching { WifiHelper.ensureConnected(context, settings) } }
        s.launch { every({ REGISTRATION_POLL_MS }) { registrationStep() } }
        s.launch { manifestLoop() }
        s.launch { every({ agentSettings().heartbeatSec * 1000L }) { sendHeartbeat() } }
        s.launch { every({ agentSettings().commandPollSec * 1000L }) { pollCommands() } }
        s.launch { playLogLoop() }
        requestSync(force = false)
    }

    fun requestSync(force: Boolean) {
        syncRequests.trySend(force)
    }

    /** Drops the token and starts pairing again (cached content keeps playing). */
    fun reRegister() {
        settings.clearToken()
        settings.registrationSecret = null
        settings.pairingCode = null
        _state.value = State(registered = false)
    }

    private fun agentSettings(): AgentSettings =
        PlayerRuntime.content.value.manifest?.settings ?: AgentSettings()

    // ---------------------------------------------------------------- loops

    private suspend fun every(intervalMs: () -> Long, body: suspend () -> Unit) {
        while (currentCoroutineContext().isActive) {
            guarded(body)
            delay(intervalMs())
        }
    }

    private suspend fun guarded(body: suspend () -> Unit) {
        try {
            body()
        } catch (e: CancellationException) {
            throw e
        } catch (e: ApiException) {
            handleApiError(e)
        } catch (e: IOException) {
            AppLog.w("Network unavailable: ${e.message}")
        } catch (e: Exception) {
            AppLog.e("Agent task failed", e)
        }
    }

    private fun handleApiError(e: ApiException) {
        when (e.status) {
            401 -> {
                AppLog.w("Device token rejected; re-registering")
                reRegister()
            }
            403 -> {
                if (!_state.value.disabled) AppLog.w("Screen is disabled on the server; playing cached content")
                _state.update { it.copy(disabled = true) }
            }
            else -> AppLog.w("Server error ${e.status}: ${e.message}")
        }
    }

    // ---------------------------------------------------------------- registration

    private suspend fun registrationStep() {
        if (registered) {
            if (!_state.value.registered) _state.value = State(registered = true)
            return
        }
        val now = System.currentTimeMillis()
        if (settings.registrationSecret == null || now >= settings.pairingExpiresAt) {
            val r = api.register(
                settings.hardwareId,
                "${Build.MANUFACTURER} ${Build.MODEL}",
                "Android ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT})",
                BuildConfig.VERSION_NAME,
            )
            settings.registrationSecret = r.getString("registrationSecret")
            settings.pairingCode = r.getString("pairingCode")
            settings.pairingExpiresAt = r.stringOrNull("expiresAt")
                ?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
                ?: (now + 15 * 60_000L)
            AppLog.i("Waiting for pairing with code ${settings.pairingCode}")
        }
        _state.value = State(registered = false, pairingCode = settings.pairingCode)

        val secret = settings.registrationSecret ?: return
        val p = try {
            api.pollRegistration(secret)
        } catch (e: ApiException) {
            if (e.status in 400..404) settings.registrationSecret = null // expired/unknown → register again
            throw e
        }
        if (p.optString("status") == "claimed") {
            settings.setToken(p.getString("deviceToken"), p.optLong("deviceId"))
            settings.registrationSecret = null
            settings.pairingCode = null
            _state.value = State(registered = true)
            AppLog.i("Screen paired as device ${settings.deviceId}")
            requestSync(force = true)
        }
    }

    // ---------------------------------------------------------------- manifest

    private suspend fun manifestLoop() {
        while (currentCoroutineContext().isActive) {
            val force = withTimeoutOrNull(agentSettings().manifestPollSec * 1000L) { syncRequests.receive() } ?: false
            if (!registered) continue
            guarded { sync.sync(force) }
        }
    }

    // ---------------------------------------------------------------- heartbeat + commands

    private suspend fun sendHeartbeat() {
        if (!registered) return
        val wifi = WifiHelper.info(context)
        val stat = StatFs(context.filesDir.path)
        val body = JSONObject()
            .put("appVersion", BuildConfig.VERSION_NAME)
            .put("uptimeSec", SystemClock.elapsedRealtime() / 1000)
            .put("freeStorageMb", stat.availableBytes / MB)
            .put("totalStorageMb", stat.totalBytes / MB)
            .put("currentAdId", PlayerRuntime.currentAdId ?: JSONObject.NULL)
            .put("wifiSsid", wifi.ssid ?: JSONObject.NULL)
            .put("wifiRssi", wifi.rssi ?: JSONObject.NULL)
            .put("lastError", (AppLog.recentError() ?: sync.lastSyncError) ?: JSONObject.NULL)
            .put("manifestVersion", PlayerRuntime.content.value.manifest?.version ?: JSONObject.NULL)
            .put("deviceOwner", kiosk.isDeviceOwner())
            .put("ipAddress", WifiHelper.ipAddress(context) ?: JSONObject.NULL)
            .put("standby", PlayerRuntime.standby.value)
            .put(
                "wifiScan",
                org.json.JSONArray().also { arr ->
                    WifiHelper.nearby(context).forEach { arr.put(JSONObject().put("ssid", it.ssid).put("rssi", it.rssi)) }
                },
            )
        val resp = api.heartbeat(body)
        _state.update { it.copy(disabled = false) }
        handleServerResponse(resp)
    }

    private suspend fun pollCommands() {
        if (!registered) return
        executor.reportPendingUpdateIfAny()
        syncExitCode()
        handleServerResponse(api.commands())
        commandMutex.withLock { executor.autoUpdateIfNeeded() }
    }

    /**
     * One-time admin code bookkeeping: while the code that was used is still the current one, keep telling
     * the server (it issues the next code); once a different code arrives, forget the used one.
     */
    private suspend fun syncExitCode() {
        val used = settings.usedExitCodeHash ?: return
        val current = PlayerRuntime.content.value.manifest?.settings?.exitCodeHash
        if (current != null && current != used) {
            settings.usedExitCodeHash = null
            return
        }
        withContext(Dispatchers.IO) { api.exitCodeUsed(used) }
        requestSync(force = false) // pick up the new code's hash
    }

    private suspend fun handleServerResponse(resp: JSONObject) {
        val serverVersion = resp.stringOrNull("manifestVersion")
        if (serverVersion != null && serverVersion != PlayerRuntime.content.value.manifest?.version) {
            requestSync(force = false)
        }
        val commands = resp.optJSONArray("commands").mapObjects {
            DeviceCommand(it.getLong("id"), it.getString("type"), it.optJSONObject("payload"))
        }
        if (commands.isEmpty()) return
        commandMutex.withLock {
            commands.forEach { executor.handle(it) }
        }
    }

    // ---------------------------------------------------------------- proof of play

    private suspend fun playLogLoop() {
        val backoff = Backoff(baseMs = 30_000, maxMs = 30 * 60_000L)
        while (currentCoroutineContext().isActive) {
            val waitMs = try {
                if (uploadPlayLogBatch()) 1_000L else {
                    backoff.reset()
                    PLAY_LOG_INTERVAL_MS
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                if (e.status in 400..499 && e.status != 401 && e.status != 403 && e.status != 429) {
                    // Batch rejected as invalid: drop it so the queue cannot be blocked forever.
                    val dropped = playLogs.peek(BATCH_SIZE).lineCount
                    playLogs.remove(dropped)
                    AppLog.e("Play-log batch rejected (${e.status}); dropped $dropped entries")
                    1_000L
                } else {
                    handleApiError(e)
                    backoff.nextDelayMs()
                }
            } catch (e: Exception) {
                AppLog.w("Play-log upload failed: ${e.message}")
                backoff.nextDelayMs()
            }
            delay(waitMs)
        }
    }

    /** Uploads one batch; returns true if more entries are waiting. */
    private fun uploadPlayLogBatch(): Boolean {
        if (!registered) return false
        val batch = playLogs.peek(BATCH_SIZE)
        if (batch.lineCount == 0) return false
        if (batch.entries.isNotEmpty()) {
            val arr = JSONArray()
            batch.entries.forEach { arr.put(it.toJson()) }
            api.uploadPlayLogs(arr)
        }
        playLogs.remove(batch.lineCount)
        return batch.lineCount >= BATCH_SIZE
    }

    private companion object {
        const val MB = 1024L * 1024L
        const val BATCH_SIZE = 500
        const val REGISTRATION_POLL_MS = 5_000L
        const val PLAY_LOG_INTERVAL_MS = 60_000L
    }
}

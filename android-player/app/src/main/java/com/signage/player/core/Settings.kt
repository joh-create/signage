package com.signage.player.core

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.provider.Settings.Secure
import com.signage.player.BuildConfig
import java.util.UUID

/** Persistent player settings (SharedPreferences). */
class Settings(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences("player_settings", Context.MODE_PRIVATE)

    /** Stable per-device id sent at registration (hash, never the raw ANDROID_ID). */
    val hardwareId: String by lazy {
        @SuppressLint("HardwareIds")
        val androidId: String? = Secure.getString(appContext.contentResolver, Secure.ANDROID_ID)
        val base = if (!androidId.isNullOrBlank()) androidId else {
            prefs.getString(K_HW_FALLBACK, null) ?: UUID.randomUUID().toString().also {
                prefs.edit().putString(K_HW_FALLBACK, it).commit()
            }
        }
        Hashing.sha256("${Build.MANUFACTURER}|${Build.MODEL}|$base")
    }

    var serverUrl: String
        get() = prefs.getString(K_SERVER, null)?.takeIf { it.isNotBlank() } ?: BuildConfig.DEFAULT_SERVER_URL
        set(v) {
            prefs.edit().putString(K_SERVER, v.trim().trimEnd('/')).commit()
        }

    val deviceToken: String? get() = prefs.getString(K_TOKEN, null)
    val deviceId: Long get() = prefs.getLong(K_DEVICE_ID, 0)

    fun setToken(token: String, deviceId: Long) {
        prefs.edit().putString(K_TOKEN, token).putLong(K_DEVICE_ID, deviceId).commit()
    }

    fun clearToken() {
        prefs.edit().remove(K_TOKEN).commit()
    }

    var registrationSecret: String?
        get() = prefs.getString(K_REG_SECRET, null)
        set(v) {
            prefs.edit().putString(K_REG_SECRET, v).commit()
        }

    var pairingCode: String?
        get() = prefs.getString(K_PAIRING_CODE, null)
        set(v) {
            prefs.edit().putString(K_PAIRING_CODE, v).apply()
        }

    var pairingExpiresAt: Long
        get() = prefs.getLong(K_PAIRING_EXPIRES, 0)
        set(v) {
            prefs.edit().putLong(K_PAIRING_EXPIRES, v).apply()
        }

    /**
     * Hash of the one-time admin code that was just used on this TV. Refused locally until the server has
     * issued a new code (a manifest with a different hash), and reported to the server until then.
     */
    /** Screen is in standby (black, nothing plays) until the dashboard turns it on. Survives restarts. */
    var standby: Boolean
        get() = prefs.getBoolean(K_STANDBY, false)
        set(v) {
            prefs.edit().putBoolean(K_STANDBY, v).commit()
        }

    var usedExitCodeHash: String?
        get() = prefs.getString(K_USED_CODE, null)
        set(v) {
            prefs.edit().putString(K_USED_CODE, v).commit()
        }

    var manifestEtag: String?
        get() = prefs.getString(K_ETAG, null)
        set(v) {
            prefs.edit().putString(K_ETAG, v).apply()
        }

    var lastSyncAt: Long
        get() = prefs.getLong(K_LAST_SYNC, 0)
        set(v) {
            prefs.edit().putLong(K_LAST_SYNC, v).apply()
        }

    /** Wall-clock millis until which kiosk lock-down is relaxed for maintenance. */
    var maintenanceUntil: Long
        get() = prefs.getLong(K_MAINTENANCE, 0)
        set(v) {
            prefs.edit().putLong(K_MAINTENANCE, v).commit()
        }

    val inMaintenance: Boolean get() = maintenanceUntil > System.currentTimeMillis()

    var wifiSsid: String?
        get() = prefs.getString(K_WIFI_SSID, null)
        set(v) {
            prefs.edit().putString(K_WIFI_SSID, v).apply()
        }

    var wifiPassword: String?
        get() = prefs.getString(K_WIFI_PASS, null)
        set(v) {
            prefs.edit().putString(K_WIFI_PASS, v).apply()
        }

    // --- OTA update bookkeeping ---
    val pendingUpdateCommandId: Long get() = prefs.getLong(K_UPD_CMD, 0)
    val pendingUpdateVersionCode: Int get() = prefs.getInt(K_UPD_VC, 0)
    val pendingUpdateAt: Long get() = prefs.getLong(K_UPD_AT, 0)

    fun setPendingUpdate(commandId: Long, versionCode: Int) {
        prefs.edit().putLong(K_UPD_CMD, commandId).putInt(K_UPD_VC, versionCode)
            .putLong(K_UPD_AT, System.currentTimeMillis()).commit()
    }

    fun clearPendingUpdate() {
        prefs.edit().remove(K_UPD_CMD).remove(K_UPD_VC).remove(K_UPD_AT).commit()
    }

    /** An OTA install started less than 15 minutes ago (installs must not be blocked meanwhile). */
    val updateInProgress: Boolean
        get() = pendingUpdateAt > 0 && System.currentTimeMillis() - pendingUpdateAt < 15 * 60_000L

    // --- Automatic updates: remember the last attempt so a failing version is retried hourly, not in a loop ---
    val autoUpdateTriedVersion: Int get() = prefs.getInt(K_AUTO_VC, 0)
    val autoUpdateTriedAt: Long get() = prefs.getLong(K_AUTO_AT, 0)

    fun markAutoUpdateTried(versionCode: Int) {
        prefs.edit().putInt(K_AUTO_VC, versionCode).putLong(K_AUTO_AT, System.currentTimeMillis()).commit()
    }

    // --- Command de-duplication (execute at most once) ---
    fun wasExecuted(id: Long): Boolean = executedIds().contains(id)

    @Synchronized
    fun markExecuted(id: Long) {
        val ids = (executedIds() + id).takeLast(MAX_EXECUTED)
        prefs.edit().putString(K_EXECUTED, ids.joinToString(",")).commit()
    }

    private fun executedIds(): List<Long> =
        (prefs.getString(K_EXECUTED, "") ?: "").split(',').mapNotNull { it.toLongOrNull() }

    companion object {
        private const val MAX_EXECUTED = 200
        private const val K_SERVER = "serverUrl"
        private const val K_TOKEN = "deviceToken"
        private const val K_DEVICE_ID = "deviceId"
        private const val K_REG_SECRET = "registrationSecret"
        private const val K_PAIRING_CODE = "pairingCode"
        private const val K_PAIRING_EXPIRES = "pairingExpiresAt"
        private const val K_USED_CODE = "usedExitCodeHash"
        private const val K_STANDBY = "standby"
        private const val K_ETAG = "manifestEtag"
        private const val K_LAST_SYNC = "lastSyncAt"
        private const val K_MAINTENANCE = "maintenanceUntil"
        private const val K_WIFI_SSID = "wifiSsid"
        private const val K_WIFI_PASS = "wifiPassword"
        private const val K_UPD_CMD = "pendingUpdateCommandId"
        private const val K_UPD_VC = "pendingUpdateVersionCode"
        private const val K_UPD_AT = "pendingUpdateAt"
        private const val K_EXECUTED = "executedCommandIds"
        private const val K_AUTO_VC = "autoUpdateTriedVersion"
        private const val K_AUTO_AT = "autoUpdateTriedAt"
        private const val K_HW_FALLBACK = "hardwareIdFallback"
    }
}

package com.signage.player.wifi

import android.annotation.SuppressLint
import android.content.Context
import android.net.wifi.WifiConfiguration
import android.net.wifi.WifiManager
import com.signage.player.core.AppLog
import com.signage.player.core.Settings

/**
 * Wi-Fi via the legacy WifiManager API. Since Android 10 addNetwork/enableNetwork are deprecated and
 * refused for normal apps, but Device Owner apps are exempt, which is exactly our deployment mode.
 * Saved networks persist in the system and reconnect automatically after reboot.
 */
@Suppress("DEPRECATION")
object WifiHelper {
    data class Info(val ssid: String?, val rssi: Int?)

    private const val UNKNOWN_SSID = "<unknown ssid>"

    fun info(context: Context): Info {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            ?: return Info(null, null)
        val ci = wm.connectionInfo ?: return Info(null, null)
        if (ci.networkId == -1) return Info(null, null)
        val ssid = ci.ssid?.removeSurrounding("\"")?.takeUnless { it.isBlank() || it == UNKNOWN_SSID }
        return Info(ssid, ci.rssi)
    }

    @SuppressLint("MissingPermission")
    fun connect(context: Context, ssid: String, password: String): Boolean {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return false
        if (!wm.isWifiEnabled) runCatching { wm.isWifiEnabled = true }

        val quoted = "\"$ssid\""
        runCatching {
            wm.configuredNetworks?.filter { it.SSID == quoted }?.forEach { wm.removeNetwork(it.networkId) }
        }
        val config = WifiConfiguration().apply {
            SSID = quoted
            if (password.isEmpty()) {
                allowedKeyManagement.set(WifiConfiguration.KeyMgmt.NONE)
            } else {
                preSharedKey = "\"$password\""
            }
        }
        val id = wm.addNetwork(config)
        if (id == -1) {
            AppLog.e("Wi-Fi: could not save network '$ssid' (device owner required on Android 10+)")
            return false
        }
        wm.disconnect()
        val enabled = wm.enableNetwork(id, true)
        wm.reconnect()
        AppLog.i("Wi-Fi network '$ssid' saved (id=$id, enabled=$enabled)")
        return enabled
    }

    /** On start: if nothing is connected but we have saved credentials, re-apply them. */
    fun ensureConnected(context: Context, settings: Settings) {
        val ssid = settings.wifiSsid ?: return
        if (info(context).ssid != null) return
        connect(context, ssid, settings.wifiPassword.orEmpty())
    }
}

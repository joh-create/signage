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
    data class Network(val ssid: String, val rssi: Int)

    private const val UNKNOWN_SSID = "<unknown ssid>"

    fun info(context: Context): Info {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            ?: return Info(null, null)
        val ci = wm.connectionInfo ?: return Info(null, null)
        if (ci.networkId == -1) return Info(null, null)
        var ssid = ci.ssid?.removeSurrounding("\"")?.takeUnless { it.isBlank() || it == UNKNOWN_SSID }
        if (ssid == null) {
            // Without the location permission Android hides the name; look it up from the saved network instead.
            ssid = runCatching {
                wm.configuredNetworks?.firstOrNull { it.networkId == ci.networkId }?.SSID?.removeSurrounding("\"")
            }.getOrNull()?.takeUnless { it.isBlank() || it == UNKNOWN_SSID }
        }
        return Info(ssid, ci.rssi)
    }

    fun connect(context: Context, ssid: String, password: String): Boolean =
        connectNew(context, ssid, password, hidden = false) != -1

    /** Saves the network and switches to it. Returns its system network id, or -1 when it could not be saved. */
    @SuppressLint("MissingPermission")
    fun connectNew(context: Context, ssid: String, password: String, hidden: Boolean): Int {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return -1
        if (!wm.isWifiEnabled) runCatching { wm.isWifiEnabled = true }

        val quoted = "\"$ssid\""
        runCatching {
            wm.configuredNetworks?.filter { it.SSID == quoted }?.forEach { wm.removeNetwork(it.networkId) }
        }
        val config = WifiConfiguration().apply {
            SSID = quoted
            hiddenSSID = hidden
            if (password.isEmpty()) {
                allowedKeyManagement.set(WifiConfiguration.KeyMgmt.NONE)
            } else {
                preSharedKey = "\"$password\""
            }
        }
        val id = wm.addNetwork(config)
        if (id == -1) {
            AppLog.e("Wi-Fi: could not save network '$ssid' (device owner required on Android 10+)")
            return -1
        }
        wm.disconnect()
        val enabled = wm.enableNetwork(id, true)
        wm.reconnect()
        AppLog.i("Wi-Fi network '$ssid' saved (id=$id, enabled=$enabled)")
        return if (enabled) id else -1
    }

    /** Current link state name (e.g. FOUR_WAY_HANDSHAKE, COMPLETED, DISCONNECTED) for diagnosing a failed join. */
    fun linkState(context: Context): String = runCatching {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        wm.connectionInfo.supplicantState.name
    }.getOrDefault("UNKNOWN")

    /** The Android Network object of the current Wi-Fi link, if any. */
    fun wifiNetwork(context: Context): android.net.Network? = runCatching {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        cm.allNetworks.firstOrNull { cm.getNetworkCapabilities(it)?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) == true }
    }.getOrNull()

    /** Make this process use [network] for all connections (needed when Android won't route app traffic over it). */
    fun bindProcess(context: Context, network: android.net.Network?) {
        runCatching {
            (context.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager).bindProcessToNetwork(network)
        }
    }

    /** One-line report of what works over [network]: DNS for [host], a raw TCP connect to 1.1.1.1:443, and the TV's default network. */
    fun routeDiagnosis(context: Context, network: android.net.Network, host: String): String {
        val dns = runCatching { network.getAllByName(host).first().hostAddress }.map { "ok" }.getOrElse { "fail(${it.javaClass.simpleName})" }
        val tcp = runCatching {
            network.socketFactory.createSocket().use { it.connect(java.net.InetSocketAddress("1.1.1.1", 443), 5_000) }
        }.map { "ok" }.getOrElse { "fail(${it.javaClass.simpleName})" }
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        val validated = runCatching {
            cm.getNetworkCapabilities(network)?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        }.getOrNull()
        val defaultIsWifi = runCatching {
            cm.getNetworkCapabilities(cm.activeNetwork)?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)
        }.getOrNull()
        return "dns=$dns tcp1.1.1.1=$tcp validated=$validated defaultIsWifi=$defaultIsWifi"
    }

    /** System id of the network we are on now (-1 = none). */
    fun currentNetworkId(context: Context): Int =
        (context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager)?.connectionInfo?.networkId ?: -1

    /** Forget a network we added (used to drop a new network that did not work). */
    fun forget(context: Context, networkId: Int) {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return
        runCatching { wm.removeNetwork(networkId); wm.saveConfiguration() }
    }

    /** Switch back to an already saved network. False when the system no longer has it. */
    @SuppressLint("MissingPermission")
    fun reconnectTo(context: Context, networkId: Int): Boolean {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return false
        if (networkId == -1 || wm.configuredNetworks?.none { it.networkId == networkId } != false) return false
        wm.disconnect()
        val ok = wm.enableNetwork(networkId, true)
        wm.reconnect()
        return ok
    }

    /** The TV's own IPv4 address on its current link (Wi-Fi or Ethernet), or null. */
    fun ipAddress(@Suppress("UNUSED_PARAMETER") context: Context): String? = runCatching {
        java.net.NetworkInterface.getNetworkInterfaces().toList()
            .filter { it.isUp && !it.isLoopback }
            .flatMap { it.inetAddresses.toList() }
            .firstOrNull { it is java.net.Inet4Address && !it.isLoopbackAddress }
            ?.hostAddress
    }.getOrNull()

    /**
     * Networks the TV can currently see, strongest first, one entry per name. Needs the location
     * permission (granted automatically for device owner); empty when it isn't available.
     */
    @SuppressLint("MissingPermission")
    fun nearby(context: Context): List<Network> = runCatching {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        runCatching { wm.startScan() } // throttled by Android; the next heartbeat sees fresh results
        wm.scanResults.orEmpty()
            .filter { !it.SSID.isNullOrBlank() }
            .groupBy { it.SSID }
            .map { (ssid, list) -> Network(ssid, list.maxOf { it.level }) }
            .sortedByDescending { it.rssi }
            .take(25)
    }.getOrDefault(emptyList())

    /** Starts a fresh scan, waits a few seconds for it, and returns what the TV can see. Call off the main thread. */
    suspend fun scanNow(context: Context, waitMs: Long = 4_000L): List<Network> {
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        runCatching { wm.startScan() }
        kotlinx.coroutines.delay(waitMs)
        return nearby(context)
    }

    /** On start: if nothing is connected but we have saved credentials, re-apply them. */
    fun ensureConnected(context: Context, settings: Settings) {
        val ssid = settings.wifiSsid ?: return
        if (info(context).ssid != null) return
        connect(context, ssid, settings.wifiPassword.orEmpty())
    }
}

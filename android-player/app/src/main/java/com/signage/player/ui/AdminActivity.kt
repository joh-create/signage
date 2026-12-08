package com.signage.player.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings as AndroidSettings
import android.os.Handler
import android.os.Looper
import android.os.StatFs
import android.os.SystemClock
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.signage.player.BuildConfig
import com.signage.player.Graph
import com.signage.player.R
import com.signage.player.agent.PlayerRuntime
import com.signage.player.service.Restarter
import com.signage.player.wifi.WifiHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Instant

/** Hidden admin screen (secret gesture + PIN): server, Wi-Fi, status and maintenance actions. */
class AdminActivity : AppCompatActivity() {

    private val handler = Handler(Looper.getMainLooper())
    private val autoClose = Runnable { finish() }
    private lateinit var statusText: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_admin)
        val settings = Graph.settings

        // Android hides Wi-Fi names (dashboard scan, nearby list) without location permission: ask once on setup.
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), REQ_LOCATION)
        }

        statusText = findViewById(R.id.statusText)
        val wifiSsid = findViewById<EditText>(R.id.wifiSsid).apply { setText(settings.wifiSsid.orEmpty()) }
        val wifiPassword = findViewById<EditText>(R.id.wifiPassword)

        findViewById<Button>(R.id.btnWifiScan).setOnClickListener {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                // Android hides Wi-Fi names from apps without location permission.
                ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), REQ_LOCATION)
                toast("Allow location so the TV can list Wi-Fi networks, then tap again")
                return@setOnClickListener
            }
            toast("Scanning…")
            lifecycleScope.launch {
                val nets = withContext(Dispatchers.IO) { WifiHelper.scanNow(this@AdminActivity) }
                if (nets.isEmpty()) {
                    toast("No networks found. Make sure Location is switched on in the TV's settings.")
                    return@launch
                }
                val labels = nets.map { "${it.ssid}   (${signalText(it.rssi)})" }.toTypedArray()
                AlertDialog.Builder(this@AdminActivity)
                    .setTitle(R.string.admin_wifi_nearby)
                    .setItems(labels) { _, i ->
                        wifiSsid.setText(nets[i].ssid)
                        wifiPassword.requestFocus()
                    }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
            }
        }

        findViewById<Button>(R.id.btnWifi).setOnClickListener {
            val ssid = wifiSsid.text.toString().trim()
            val pass = wifiPassword.text.toString()
            if (ssid.isEmpty()) {
                toast("Enter the network name")
                return@setOnClickListener
            }
            lifecycleScope.launch {
                val ok = withContext(Dispatchers.IO) { WifiHelper.connect(this@AdminActivity, ssid, pass) }
                if (ok) {
                    settings.wifiSsid = ssid
                    settings.wifiPassword = pass
                    wifiPassword.text.clear()
                }
                toast(if (ok) "Wi-Fi saved, connecting…" else "Could not save Wi-Fi (see last error)")
            }
        }

        findViewById<Button>(R.id.btnSync).setOnClickListener {
            Graph.agent.requestSync(force = true)
            toast("Sync requested")
        }

        findViewById<Button>(R.id.btnRestart).setOnClickListener { Restarter.restartApp(this) }

        findViewById<Button>(R.id.btnClose).setOnClickListener { finish() }

        // TVs with their own settings menu often still ship the stock Android screens, just unlinked.
        val pkgUri = Uri.parse("package:$packageName")
        findViewById<Button>(R.id.btnOverlay).setOnClickListener {
            openFirst(
                listOf(Intent(AndroidSettings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri)) +
                    stockSettings(AndroidSettings.ACTION_MANAGE_OVERLAY_PERMISSION),
            )
        }
        findViewById<Button>(R.id.btnUnknownSources).setOnClickListener {
            openFirst(
                listOf(Intent(AndroidSettings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, pkgUri)) +
                    stockSettings(AndroidSettings.ACTION_MANAGE_UNKNOWN_APP_SOURCES) +
                    stockSettings(AndroidSettings.ACTION_SECURITY_SETTINGS),
            )
        }
        findViewById<Button>(R.id.btnAccessibility).setOnClickListener {
            // Enabling the accessibility service lets the app cover the TV home instantly on boot.
            openFirst(stockSettings(AndroidSettings.ACTION_ACCESSIBILITY_SETTINGS))
            toast(getString(R.string.admin_accessibility_hint))
        }

        findViewById<Button>(R.id.btnSetHome).setOnClickListener {
            // Makes the TV boot into the ads and the Home button return to them (no device owner needed).
            openFirst(
                listOf(
                    Intent(AndroidSettings.ACTION_HOME_SETTINGS),
                    Intent(AndroidSettings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS),
                ) + stockSettings(AndroidSettings.ACTION_SETTINGS),
            )
            toast(getString(R.string.admin_set_home_hint))
        }

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (isActive) {
                    val status = buildStatus()
                    // Only touch the view when something changed, so the scroll position never jumps.
                    if (status != statusText.text.toString()) statusText.text = status
                    delay(2_000)
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        touch()
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        touch()
    }

    override fun onDestroy() {
        handler.removeCallbacks(autoClose)
        PlayerRuntime.adminActiveAt = 0L
        super.onDestroy()
    }

    private fun touch() {
        PlayerRuntime.adminActiveAt = SystemClock.elapsedRealtime()
        handler.removeCallbacks(autoClose)
        handler.postDelayed(autoClose, AUTO_CLOSE_MS)
    }

    private suspend fun buildStatus(): String = withContext(Dispatchers.IO) {
        val s = Graph.settings
        val content = PlayerRuntime.content.value
        val stat = StatFs(filesDir.path)
        val wifi = WifiHelper.info(this@AdminActivity)
        val files = Graph.cache.existingFiles()
        fun time(ms: Long) = if (ms <= 0) "never" else Instant.ofEpochMilli(ms).toString()
        buildString {
            appendLine("Device ID      : ${s.deviceId.takeIf { it > 0 } ?: "-"}")
            appendLine("Registered     : ${s.deviceToken != null}${s.pairingCode?.let { " (pair code $it)" } ?: ""}")
            appendLine("Server         : ${s.serverUrl}")
            appendLine("App version    : ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
            appendLine("Device owner   : ${Graph.kiosk.isDeviceOwner()}   lock task: ${Graph.kiosk.lockTaskState()}")
            appendLine("Maintenance    : ${if (s.inMaintenance) "until ${time(s.maintenanceUntil)}" else "off"}")
            appendLine("Storage        : ${stat.availableBytes / MB} MB free of ${stat.totalBytes / MB} MB")
            appendLine("Cache          : ${files.size} files, ${files.sumOf { it.sizeBytes } / MB} MB")
            appendLine("Manifest       : ${content.manifest?.version?.take(12) ?: "none"} (${content.files.size}/${content.manifest?.media?.size ?: 0} media ready)")
            appendLine("Last sync      : ${time(s.lastSyncAt)}")
            appendLine("Rotation       : ${PlayerRuntime.activeAdCount} active ads, loop of ${PlayerRuntime.loopLength}")
            val curId = PlayerRuntime.currentAdId
            appendLine("Current ad     : ${curId?.let { id -> content.manifest?.ad(id)?.title?.ifEmpty { null }?.let { "$it (#$id)" } ?: "#$id" } ?: "-"}")
            appendLine("Wi-Fi          : ${wifi.ssid ?: "not connected"}${wifi.rssi?.let { " ($it dBm)" } ?: ""}")
            appendLine("Pending logs   : ${Graph.playLogs.size()}")
            appendLine("Sync status    : ${Graph.sync.lastSyncError ?: "ok"}")
            append("Last error     : ${com.signage.player.core.AppLog.lastError ?: "-"}")
        }
    }

    /** The stock Android TV / phone settings apps first, then whatever the TV maps the action to. */
    private fun stockSettings(action: String): List<Intent> = listOf(
        Intent(action).setPackage("com.android.tv.settings"),
        Intent(action).setPackage("com.android.settings"),
        Intent(action),
    )

    private fun openFirst(candidates: List<Intent>) {
        touch() // keep the watchdog away while the settings screen is open
        for (intent in candidates) {
            try {
                startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            } catch (_: Exception) {
                // Not on this TV; try the next one.
            }
        }
        toast(getString(R.string.admin_screen_missing))
    }

    private fun signalText(rssi: Int) = when {
        rssi >= -55 -> "excellent"
        rssi >= -67 -> "good"
        rssi >= -75 -> "fair"
        else -> "weak"
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    private companion object {
        const val REQ_LOCATION = 41
        const val MB = 1024L * 1024L
        const val AUTO_CLOSE_MS = 10 * 60_000L
    }
}

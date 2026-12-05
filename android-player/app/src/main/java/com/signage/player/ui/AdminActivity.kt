package com.signage.player.ui

import android.content.Intent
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

        statusText = findViewById(R.id.statusText)
        val serverUrl = findViewById<EditText>(R.id.serverUrl).apply { setText(settings.serverUrl) }
        val wifiSsid = findViewById<EditText>(R.id.wifiSsid).apply { setText(settings.wifiSsid.orEmpty()) }
        val wifiPassword = findViewById<EditText>(R.id.wifiPassword)
        val newPin = findViewById<EditText>(R.id.newPin)

        findViewById<Button>(R.id.btnSaveServer).setOnClickListener {
            val url = serverUrl.text.toString().trim().trimEnd('/')
            if (!url.startsWith("http://") && !url.startsWith("https://")) {
                toast("URL must start with http:// or https://")
                return@setOnClickListener
            }
            if (url != settings.serverUrl) {
                settings.serverUrl = url
                settings.manifestEtag = null
                Graph.agent.reRegister() // tokens are per server
                toast("Server saved; screen will show a new pairing code")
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

        findViewById<Button>(R.id.btnReRegister).setOnClickListener {
            confirm("Re-register this screen? It will need to be paired again in the dashboard.") {
                Graph.agent.reRegister()
                finish()
            }
        }

        findViewById<Button>(R.id.btnRestart).setOnClickListener { Restarter.restartApp(this) }

        findViewById<Button>(R.id.btnPauseKiosk).setOnClickListener {
            settings.maintenanceUntil = System.currentTimeMillis() + MAINTENANCE_MS
            Graph.kiosk.applyPolicies() // relaxed: status bar + USB debugging allowed
            Graph.kiosk.exitLockTask(this)
            toast("Kiosk paused for 30 minutes")
        }

        findViewById<Button>(R.id.btnResumeKiosk).setOnClickListener {
            settings.maintenanceUntil = 0
            Graph.kiosk.applyPolicies()
            finish() // player resumes and re-enters lock task
        }

        findViewById<Button>(R.id.btnChangePin).setOnClickListener {
            val pin = newPin.text.toString()
            if (pin.length !in 4..8 || !pin.all { it.isDigit() }) {
                toast("PIN must be 4–8 digits")
            } else {
                settings.adminPin = pin
                newPin.text.clear()
                toast("PIN changed")
            }
        }

        findViewById<Button>(R.id.btnDecommission).setOnClickListener {
            confirm("Remove device owner? Kiosk protection will be gone until the device is provisioned again.") {
                Graph.kiosk.exitLockTask(this)
                Graph.kiosk.decommission()
                settings.maintenanceUntil = Long.MAX_VALUE
                toast("Device owner removed")
            }
        }

        findViewById<Button>(R.id.btnClose).setOnClickListener { finish() }

        // TVs with their own settings menu often still ship the stock Android screens, just unlinked.
        val pkgUri = Uri.parse("package:$packageName")
        findViewById<Button>(R.id.btnDeviceInfo).setOnClickListener {
            openFirst(stockSettings(AndroidSettings.ACTION_DEVICE_INFO_SETTINGS))
        }
        findViewById<Button>(R.id.btnDevOptions).setOnClickListener { chooseDeveloperOptions() }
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
        findViewById<Button>(R.id.btnAndroidSettings).setOnClickListener {
            openFirst(stockSettings(AndroidSettings.ACTION_SETTINGS))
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

        findViewById<Button>(R.id.btnExitHome).setOnClickListener {
            Graph.kiosk.leaveToHome(this)
            finish()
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

    /**
     * TV builds often carry several copies of the developer screen (TV settings, phone settings,
     * vendor settings); the one the menu links to may be disabled. List them all to try one by one.
     */
    private fun chooseDeveloperOptions() {
        val dev = AndroidSettings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS
        val options = listOf(
            "1. Phone-style settings" to listOf(
                Intent().setClassName("com.android.settings", "com.android.settings.Settings\$DevelopmentSettingsDashboardActivity"),
                Intent(dev).setPackage("com.android.settings"),
            ),
            "2. Phone-style settings (older)" to listOf(
                Intent().setClassName("com.android.settings", "com.android.settings.Settings\$DevelopmentSettingsActivity"),
                Intent().setClassName("com.android.settings", "com.android.settings.DevelopmentSettings"),
            ),
            "3. TV settings" to listOf(
                Intent().setClassName("com.android.tv.settings", "com.android.tv.settings.system.development.DevelopmentActivity"),
                Intent(dev).setPackage("com.android.tv.settings"),
            ),
            "4. Any app that offers it" to listOf(Intent(dev)),
            "5. Phone-style settings home" to listOf(
                Intent().setClassName("com.android.settings", "com.android.settings.Settings"),
                Intent(AndroidSettings.ACTION_SETTINGS).setPackage("com.android.settings"),
            ),
        )
        AlertDialog.Builder(this)
            .setTitle(R.string.admin_open_dev_options)
            .setItems(options.map { it.first }.toTypedArray()) { _, which -> openFirst(options[which].second) }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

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

    private fun confirm(message: String, action: () -> Unit) {
        AlertDialog.Builder(this)
            .setMessage(message)
            .setPositiveButton(android.R.string.ok) { _, _ -> action() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    private companion object {
        const val MB = 1024L * 1024L
        const val MAINTENANCE_MS = 30 * 60_000L
        const val AUTO_CLOSE_MS = 10 * 60_000L
    }
}

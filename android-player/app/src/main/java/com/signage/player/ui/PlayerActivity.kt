package com.signage.player.ui

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.EditText
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.isVisible
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.signage.player.Graph
import com.signage.player.R
import com.signage.player.agent.DeviceAgent
import com.signage.player.agent.PlayerRuntime
import com.signage.player.agent.ScreenshotProvider
import com.signage.player.core.Hashing
import com.signage.player.service.Restarter
import com.signage.player.service.Watchdog
import com.signage.player.service.WatchdogAlarmReceiver
import com.signage.player.service.WatchdogService
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** The only screen viewers ever see: fullscreen, locked, looping cached ads. */
class PlayerActivity : AppCompatActivity(), ScreenshotProvider {

    private lateinit var controller: PlaybackController
    private lateinit var pairingOverlay: View
    private lateinit var pairingCode: TextView
    private lateinit var pairingServer: TextView
    private lateinit var pairingBadge: TextView
    private lateinit var idleText: TextView
    private lateinit var qrPromo: View
    private lateinit var qrImage: ImageView
    private var qrUrl: String? = null

    private var agentState = DeviceAgent.State(registered = true)
    private val tapTimes = ArrayDeque<Long>()
    private var pinDialog: AlertDialog? = null
    private var failedPinAttempts = 0
    private var pinLockedUntil = 0L

    @SuppressLint("ClickableViewAccessibility")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD,
            )
        }
        setContentView(R.layout.activity_player)
        PlayerRuntime.standby.value = Graph.settings.standby

        pairingOverlay = findViewById(R.id.pairingOverlay)
        pairingCode = findViewById(R.id.pairingCode)
        pairingServer = findViewById(R.id.pairingServer)
        pairingBadge = findViewById(R.id.pairingBadge)
        idleText = findViewById(R.id.idleText)
        qrPromo = findViewById(R.id.qrPromo)
        qrImage = findViewById(R.id.qrImage)

        controller = PlaybackController(
            this,
            findViewById(R.id.playerView),
            findViewById<ImageView>(R.id.imageA),
            findViewById<ImageView>(R.id.imageB),
        ) { render() }

        // Back never leaves the ads: it asks for the one-time access code (admin screen only).
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = showPinDialog()
        })

        findViewById<View>(R.id.hotspot).setOnTouchListener { _, event ->
            if (event.actionMasked == MotionEvent.ACTION_DOWN) onHotspotTap()
            true
        }

        WatchdogService.start(this)
        WatchdogAlarmReceiver.schedule(this)

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch { Graph.agent.state.collect { agentState = it; render() } }
                launch { PlayerRuntime.standby.collect { applyStandby(it) } }
                // render() too, so a new manifest (e.g. a regenerated QR token) redraws the QR at once.
                launch { PlayerRuntime.content.collect { controller.onContentChanged(); render() } }
                launch {
                    while (isActive) {
                        delay(60_000)
                        controller.checkActiveSet()
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        PlayerRuntime.playerVisible = true
        PlayerRuntime.userExited = false // opened again (TV app list, wake, boot): kiosk is back on
        PlayerRuntime.adminActiveAt = 0L
        relaunchHandler.removeCallbacks(relaunchIfCovered)
        PlayerRuntime.screenshotProvider = this
        if (!PlayerRuntime.standby.value) controller.start()
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        Graph.kiosk.applyPolicies()
        Graph.kiosk.enterLockTask(this)
        maybeAskForAutoStartPermission()
    }

    // ------------------------------------------------------------------ auto-start permission

    /**
     * Android 10+ blocks starting an activity from the background (boot, TV waking from standby)
     * unless the app is device owner or may "Display over other apps". Ask once per app start.
     */
    private fun maybeAskForAutoStartPermission() {
        if (Build.VERSION.SDK_INT < 29 || askedOverlayThisProcess) return
        if (android.provider.Settings.canDrawOverlays(this) || Graph.kiosk.isDeviceOwner()) return
        askedOverlayThisProcess = true
        AlertDialog.Builder(this)
            .setTitle(R.string.autostart_title)
            .setMessage(R.string.autostart_message)
            .setPositiveButton(R.string.autostart_open) { _, _ -> openOverlaySettings() }
            .setNegativeButton(R.string.autostart_later, null)
            .setOnDismissListener { hideSystemUi() }
            .show()
    }

    private fun openOverlaySettings() {
        PlayerRuntime.adminActiveAt = SystemClock.elapsedRealtime() // keep the watchdog away while in Settings
        val action = android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION
        val candidates = listOf(
            Intent(action, android.net.Uri.parse("package:$packageName")),
            Intent(action),
            Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:$packageName")),
            Intent(android.provider.Settings.ACTION_SETTINGS),
        )
        for (intent in candidates) {
            try {
                startActivity(intent)
                return
            } catch (_: Exception) {
                // Some TV builds ship without this settings screen; try the next one.
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    override fun onStop() {
        controller.stop()
        PlayerRuntime.playerVisible = false
        PlayerRuntime.playerHiddenAt = SystemClock.elapsedRealtime()
        if (PlayerRuntime.screenshotProvider === this) PlayerRuntime.screenshotProvider = null
        // Another app was opened on the TV: take the screen back almost at once (the watchdog
        // service re-checks every few seconds in case this start is refused).
        if (!isChangingConfigurations) relaunchHandler.postDelayed(relaunchIfCovered, RELAUNCH_DELAY_MS)
        super.onStop()
    }

    override fun onDestroy() {
        pinDialog?.dismiss()
        controller.release()
        super.onDestroy()
    }

    override fun captureJpeg(): ByteArray? = controller.captureJpeg()

    private fun hideSystemUi() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    /** Standby = black screen, nothing plays; leaving it resumes the loop. */
    private fun applyStandby(on: Boolean) {
        findViewById<View>(R.id.standbyOverlay).isVisible = on
        window.attributes = window.attributes.apply {
            screenBrightness = if (on) 0.01f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
        if (on) controller.stop() else controller.start()
    }

    private fun render() {
        val s = agentState
        val idle = controller.isIdle
        val pairing = !s.registered && s.pairingCode != null
        val code = s.pairingCode.orEmpty()
        pairingOverlay.isVisible = pairing && idle
        pairingBadge.isVisible = pairing && !idle
        pairingCode.text = code.chunked(3).joinToString(" ")
        pairingBadge.text = getString(R.string.pairing_badge, code)
        pairingServer.text = Graph.settings.serverUrl
        idleText.isVisible = idle && !pairingOverlay.isVisible
        idleText.text = getString(if (s.registered) R.string.waiting_for_content else R.string.connecting)
        renderQrPromo(idle || pairing)
    }

    /** Shows the screen's unique "scan to advertise" QR over playing ads; hidden while idle or pairing. */
    private fun renderQrPromo(idleOrPairing: Boolean) {
        val url = PlayerRuntime.content.value.manifest?.settings?.submissionUrl
        if (url == null || idleOrPairing) {
            qrPromo.isVisible = false
            return
        }
        if (url != qrUrl) {
            val bmp = QrEncoder.encode(url, QR_PX)
            if (bmp == null) {
                qrPromo.isVisible = false
                return
            }
            qrImage.setImageBitmap(bmp)
            qrUrl = url
        }
        qrPromo.isVisible = true
    }

    // ------------------------------------------------------------------ secret admin gesture

    /** TV remotes have no touch: 5 presses of OK / Enter within the tap window open the PIN dialog too. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val isSelect = event.keyCode == KeyEvent.KEYCODE_DPAD_CENTER ||
            event.keyCode == KeyEvent.KEYCODE_ENTER ||
            event.keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER
        if (isSelect && pinDialog?.isShowing != true) {
            if (event.action == KeyEvent.ACTION_UP && event.repeatCount == 0) onHotspotTap()
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    private fun onHotspotTap() {
        val now = SystemClock.elapsedRealtime()
        tapTimes.addLast(now)
        while (tapTimes.isNotEmpty() && now - tapTimes.first() > TAP_WINDOW_MS) tapTimes.removeFirst()
        if (tapTimes.size >= TAPS_REQUIRED) {
            tapTimes.clear()
            showPinDialog()
        }
    }

    private fun showPinDialog() {
        if (pinDialog?.isShowing == true) return
        if (SystemClock.elapsedRealtime() < pinLockedUntil) {
            Toast.makeText(this, R.string.pin_locked, Toast.LENGTH_SHORT).show()
            return
        }
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
            hint = getString(R.string.pin_hint)
            filters = arrayOf(android.text.InputFilter.LengthFilter(6))
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle(R.string.pin_title)
            .setView(input)
            .setPositiveButton(R.string.pin_settings) { _, _ ->
                if (checkCode(input.text.toString())) startActivity(Intent(this, AdminActivity::class.java))
            }
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnDismissListener {
            pinDialog = null
            hideSystemUi()
        }
        pinDialog = dialog
        dialog.show()
        input.postDelayed({ if (dialog.isShowing) dialog.dismiss() }, PIN_DIALOG_TIMEOUT_MS)
    }

    /**
     * One-time access code (shown to admins in the dashboard, handed to the person at the TV). Checked offline
     * against the salted hash in the manifest. Each code works once: after use the TV refuses it and tells the
     * server, which issues a new one. A TV that has never synced (first-time setup) has no code yet and opens.
     */
    private fun checkCode(code: String): Boolean {
        val s = PlayerRuntime.content.value.manifest?.settings
        val hash = s?.exitCodeHash
        val salt = s?.exitCodeSalt
        val settings = Graph.settings
        val ok = if (hash == null || salt == null) {
            true // never paired/synced: nothing to check against yet
        } else {
            code.length == 6 && hash != settings.usedExitCodeHash && Hashing.sha256(salt + code) == hash
        }
        if (ok && hash != null) settings.usedExitCodeHash = hash
        if (ok) {
            failedPinAttempts = 0
            PlayerRuntime.adminActiveAt = SystemClock.elapsedRealtime()
            return true
        }
        Toast.makeText(this, if (Graph.settings.usedExitCodeHash != null && PlayerRuntime.content.value.manifest?.settings?.exitCodeHash == Graph.settings.usedExitCodeHash) R.string.pin_used else R.string.pin_wrong, Toast.LENGTH_SHORT).show()
        if (++failedPinAttempts >= MAX_PIN_ATTEMPTS) {
            failedPinAttempts = 0
            pinLockedUntil = SystemClock.elapsedRealtime() + PIN_LOCKOUT_MS
        }
        return false
    }

    private val relaunchIfCovered = Runnable {
        if (Watchdog.shouldRelaunchPlayer(applicationContext, Graph.settings)) {
            Restarter.launchPlayer(applicationContext)
        }
    }

    private companion object {
        const val RELAUNCH_DELAY_MS = 300L
        val relaunchHandler = Handler(Looper.getMainLooper())
        const val TAPS_REQUIRED = 5
        const val TAP_WINDOW_MS = 3_000L
        const val PIN_DIALOG_TIMEOUT_MS = 30_000L
        const val MAX_PIN_ATTEMPTS = 5
        const val PIN_LOCKOUT_MS = 5 * 60_000L
        const val QR_PX = 420
        var askedOverlayThisProcess = false
    }
}

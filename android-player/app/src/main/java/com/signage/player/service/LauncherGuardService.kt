package com.signage.player.service

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import com.signage.player.Graph
import com.signage.player.core.AppLog

/**
 * No-adb way to make the ads act as the Home screen. When the operator enables this in the TV's
 * Accessibility settings, the service notices the moment the TV's own launcher/home comes to the
 * front — including right after boot — and brings the player straight back. An accessibility
 * service is bound early in boot, so this covers the Google TV home far faster than waiting for
 * BOOT_COMPLETED, and it needs no device owner.
 *
 * On connect (which at boot happens about as early as anything in our app can run) it fires a short
 * burst of relaunches, so the ads are pulled to the front the instant the system lets an activity
 * start — not only after the home window is first seen. It only reacts to launcher/home screens;
 * other apps (opened via the exit PIN) are left to the ordinary watchdog, and an operator who
 * exited with the PIN is respected (userExited).
 */
class LauncherGuardService : AccessibilityService() {
    @Volatile private var homePackages: Set<String> = emptySet()
    private var lastRelaunchAt = 0L
    private val handler = Handler(Looper.getMainLooper())

    private val bootBurst = object : Runnable {
        var until = 0L
        override fun run() {
            relaunchIfNeeded()
            if (SystemClock.elapsedRealtime() < until) handler.postDelayed(this, BURST_STEP_MS)
        }
    }

    override fun onServiceConnected() {
        homePackages = loadHomePackages()
        AppLog.i("Launcher guard connected (${homePackages.size} home packages)")
        // Cover the screen as soon as the system allows, for the first few seconds after connect.
        bootBurst.until = SystemClock.elapsedRealtime() + BURST_MS
        handler.removeCallbacks(bootBurst)
        handler.post(bootBurst)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val type = event?.eventType ?: return
        if (type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            type != AccessibilityEvent.TYPE_WINDOWS_CHANGED
        ) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName || pkg !in homePackages) return // only pull back from a launcher/home
        relaunchIfNeeded()
    }

    override fun onInterrupt() {}

    override fun onUnbind(intent: Intent?): Boolean {
        handler.removeCallbacksAndMessages(null)
        return super.onUnbind(intent)
    }

    private fun relaunchIfNeeded() {
        if (!Watchdog.shouldRelaunchPlayer(this, Graph.settings)) return
        val now = SystemClock.elapsedRealtime()
        if (now - lastRelaunchAt < MIN_GAP_MS) return
        lastRelaunchAt = now
        Restarter.launchPlayer(this)
    }

    private fun loadHomePackages(): Set<String> =
        packageManager.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0,
        ).map { it.activityInfo.packageName }.filter { it != packageName }.toSet()

    private companion object {
        const val MIN_GAP_MS = 250L
        const val BURST_MS = 20_000L
        const val BURST_STEP_MS = 400L
    }
}

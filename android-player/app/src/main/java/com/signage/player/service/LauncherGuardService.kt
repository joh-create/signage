package com.signage.player.service

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import com.signage.player.Graph
import com.signage.player.core.AppLog

/**
 * No-adb way to make the ads act as the Home screen. When the operator enables this in the TV's
 * Accessibility settings, the service notices the moment the TV's own launcher/home comes to the
 * front — including right after boot — and brings the player straight back. An accessibility
 * service is started early in boot, so this covers the Google TV home far faster than waiting for
 * BOOT_COMPLETED, and it needs no device owner.
 *
 * It only reacts to launcher/home screens; other apps (opened via the exit PIN) are left to the
 * ordinary watchdog, and an operator who exited with the PIN is respected (userExited).
 */
class LauncherGuardService : AccessibilityService() {
    @Volatile private var homePackages: Set<String> = emptySet()
    private var lastRelaunchAt = 0L

    override fun onServiceConnected() {
        homePackages = loadHomePackages()
        AppLog.i("Launcher guard connected (${homePackages.size} home packages)")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return
        if (pkg !in homePackages) return // only pull back from a launcher/home, not normal apps
        if (!Watchdog.shouldRelaunchPlayer(this, Graph.settings)) return
        val now = SystemClock.elapsedRealtime()
        if (now - lastRelaunchAt < MIN_GAP_MS) return
        lastRelaunchAt = now
        Restarter.launchPlayer(this)
    }

    override fun onInterrupt() {}

    private fun loadHomePackages(): Set<String> =
        packageManager.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0,
        ).map { it.activityInfo.packageName }.filter { it != packageName }.toSet()

    private companion object {
        const val MIN_GAP_MS = 400L
    }
}

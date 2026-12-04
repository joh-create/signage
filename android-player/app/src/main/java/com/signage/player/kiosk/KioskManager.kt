package com.signage.player.kiosk

import android.app.Activity
import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.os.BatteryManager
import android.os.Build
import android.os.UserManager
import com.signage.player.BuildConfig
import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import com.signage.player.core.Settings
import com.signage.player.ui.PlayerActivity
import android.provider.Settings as AndroidSettings

/**
 * Applies the kiosk lockdown when the app is Device Owner. Every call is idempotent and each policy
 * is applied independently so one OEM quirk never blocks the rest.
 */
class KioskManager(context: Context, private val settings: Settings) {
    private val ctx = context.applicationContext
    private val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val admin: ComponentName = AdminReceiver.component(ctx)

    fun isDeviceOwner(): Boolean = dpm.isDeviceOwnerApp(ctx.packageName)

    fun applyPolicies() {
        if (!isDeviceOwner()) {
            AppLog.w("Not device owner: kiosk policies not applied (see docs/provisioning.md)")
            return
        }
        val strict = !settings.inMaintenance

        safely("lock task packages") { dpm.setLockTaskPackages(admin, arrayOf(ctx.packageName)) }
        if (Build.VERSION.SDK_INT >= 28) {
            safely("lock task features") { dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_NONE) }
        }
        if (!PlayerRuntime.userExited) {
            safely("home activity") {
                val filter = IntentFilter(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_HOME)
                    addCategory(Intent.CATEGORY_DEFAULT)
                }
                dpm.addPersistentPreferredActivity(admin, filter, ComponentName(ctx, PlayerActivity::class.java))
            }
        }
        safely("keyguard") { dpm.setKeyguardDisabled(admin, true) }
        safely("status bar") { dpm.setStatusBarDisabled(admin, strict) }

        BASE_RESTRICTIONS.forEach { r -> safely(r) { dpm.addUserRestriction(admin, r) } }
        // Block app installs, except while our own OTA update is being installed.
        setInstallsAllowed(settings.updateInProgress)
        // Blocking USB debugging in debug builds would lock developers out, and maintenance mode re-enables it.
        if (strict && !BuildConfig.DEBUG) {
            safely("debugging") { dpm.addUserRestriction(admin, UserManager.DISALLOW_DEBUGGING_FEATURES) }
        } else {
            safely("debugging") { dpm.clearUserRestriction(admin, UserManager.DISALLOW_DEBUGGING_FEATURES) }
        }

        safely("stay on while plugged") {
            val all = BatteryManager.BATTERY_PLUGGED_AC or BatteryManager.BATTERY_PLUGGED_USB or
                BatteryManager.BATTERY_PLUGGED_WIRELESS
            dpm.setGlobalSetting(admin, AndroidSettings.Global.STAY_ON_WHILE_PLUGGED_IN, all.toString())
        }
        if (Build.VERSION.SDK_INT >= 28) {
            safely("screen timeout") {
                dpm.setSystemSetting(admin, AndroidSettings.System.SCREEN_OFF_TIMEOUT, Int.MAX_VALUE.toString())
            }
        }

        grant(android.Manifest.permission.ACCESS_FINE_LOCATION)
        grant(android.Manifest.permission.ACCESS_COARSE_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) grant(android.Manifest.permission.POST_NOTIFICATIONS)
    }

    /** OTA: DISALLOW_INSTALL_APPS also blocks our own PackageInstaller session, so lift it briefly. */
    fun setInstallsAllowed(allowed: Boolean) {
        if (!isDeviceOwner()) return
        safely("install apps") {
            if (allowed) dpm.clearUserRestriction(admin, UserManager.DISALLOW_INSTALL_APPS)
            else dpm.addUserRestriction(admin, UserManager.DISALLOW_INSTALL_APPS)
        }
    }

    fun enterLockTask(activity: Activity) {
        if (settings.inMaintenance) return
        if (!dpm.isLockTaskPermitted(ctx.packageName)) return // never trigger the screen-pinning prompt
        val am = activity.getSystemService(ActivityManager::class.java) ?: return
        if (am.lockTaskModeState == ActivityManager.LOCK_TASK_MODE_NONE) {
            safely("startLockTask") { activity.startLockTask() }
        }
    }

    fun exitLockTask(activity: Activity) {
        safely("stopLockTask") { activity.stopLockTask() }
    }

    /**
     * Exit PIN accepted: unlock and open the TV's own home screen. The player stays away until it is
     * opened again from the TV's app list, or the TV wakes from standby / restarts.
     */
    fun leaveToHome(activity: Activity) {
        PlayerRuntime.userExited = true
        exitLockTask(activity)
        if (isDeviceOwner()) {
            safely("home") { dpm.clearPackagePersistentPreferredActivities(admin, ctx.packageName) }
        }
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val target = ctx.packageManager.queryIntentActivities(home, 0)
            .map { it.activityInfo }
            .filter { it.packageName != ctx.packageName }
            .sortedByDescending { (it.applicationInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0 }
            .firstOrNull()
        val intent = if (target != null) {
            Intent(home).setClassName(target.packageName, target.name)
        } else {
            Intent(AndroidSettings.ACTION_SETTINGS) // no other launcher installed
        }
        try {
            activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            AppLog.w("Could not open the TV home screen: ${e.message}")
        }
        AppLog.i("Operator exited to the TV home screen")
    }

    fun lockTaskState(): String {
        val am = ctx.getSystemService(ActivityManager::class.java) ?: return "unknown"
        return when (am.lockTaskModeState) {
            ActivityManager.LOCK_TASK_MODE_LOCKED -> "locked"
            ActivityManager.LOCK_TASK_MODE_PINNED -> "pinned"
            else -> "none"
        }
    }

    fun reboot() {
        dpm.reboot(admin)
    }

    /** Removes all restrictions and gives up device ownership (use before re-purposing a screen). */
    fun decommission() {
        if (!isDeviceOwner()) return
        (BASE_RESTRICTIONS + UserManager.DISALLOW_DEBUGGING_FEATURES + UserManager.DISALLOW_INSTALL_APPS).forEach { r ->
            safely(r) { dpm.clearUserRestriction(admin, r) }
        }
        safely("status bar") { dpm.setStatusBarDisabled(admin, false) }
        safely("keyguard") { dpm.setKeyguardDisabled(admin, false) }
        safely("home") { dpm.clearPackagePersistentPreferredActivities(admin, ctx.packageName) }
        safely("lock task packages") { dpm.setLockTaskPackages(admin, emptyArray<String>()) }
        @Suppress("DEPRECATION")
        safely("clear device owner") { dpm.clearDeviceOwnerApp(ctx.packageName) }
        AppLog.i("Device owner removed")
    }

    private fun grant(permission: String) = safely("grant $permission") {
        dpm.setPermissionGrantState(admin, ctx.packageName, permission, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
    }

    private inline fun safely(what: String, block: () -> Unit) {
        try {
            block()
        } catch (e: Exception) {
            AppLog.w("Kiosk policy '$what' failed: ${e.message}")
        }
    }

    private companion object {
        val BASE_RESTRICTIONS = listOf(
            UserManager.DISALLOW_SAFE_BOOT,
            UserManager.DISALLOW_FACTORY_RESET,
            UserManager.DISALLOW_ADD_USER,
            UserManager.DISALLOW_MOUNT_PHYSICAL_MEDIA,
            UserManager.DISALLOW_USB_FILE_TRANSFER,
            UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES,
            UserManager.DISALLOW_UNINSTALL_APPS,
            "no_system_error_dialogs", // UserManager.DISALLOW_SYSTEM_ERROR_DIALOGS (API 28)
            "no_install_unknown_sources_globally", // UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY (API 29)
        )
    }
}

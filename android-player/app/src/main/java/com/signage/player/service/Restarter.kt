package com.signage.player.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import com.signage.player.core.Settings
import com.signage.player.ui.PlayerActivity
import kotlin.system.exitProcess

object Restarter {
    private const val REQ_LAUNCH = 1001

    fun launchPlayer(context: Context) {
        try {
            context.startActivity(
                Intent(context, PlayerActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
            )
        } catch (e: Exception) {
            AppLog.w("Could not launch player: ${e.message}")
        }
    }

    /** Schedules the player activity via AlarmManager (survives our process being killed). */
    fun scheduleLaunch(context: Context, delayMs: Long) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = PendingIntent.getActivity(
            context,
            REQ_LAUNCH,
            Intent(context, PlayerActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        setExactCompat(am, SystemClock.elapsedRealtime() + delayMs, pi)
    }

    fun restartApp(context: Context) {
        AppLog.i("Restarting app")
        scheduleLaunch(context, 1_500)
        Process.killProcess(Process.myPid())
        exitProcess(0)
    }

    fun setExactCompat(am: AlarmManager, triggerAtElapsed: Long, pi: PendingIntent) {
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
            am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAtElapsed, pi)
        } else {
            am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAtElapsed, pi)
        }
    }
}

/** Decides whether the player UI must be brought back to the front. */
object Watchdog {
    private const val ADMIN_GRACE_MS = 10 * 60_000L
    private const val INSTALL_GRACE_MS = 5 * 60_000L

    /**
     * True when another app covers the player and nothing allows that. There is no grace period,
     * so opening any TV app is overridden straight away. Never wakes a TV that is in standby.
     */
    fun shouldRelaunchPlayer(context: Context, settings: Settings, now: Long = SystemClock.elapsedRealtime()): Boolean {
        if (PlayerRuntime.playerVisible) return false
        if (PlayerRuntime.userExited) return false
        if (settings.inMaintenance) return false
        val adminAt = PlayerRuntime.adminActiveAt
        if (adminAt > 0 && now - adminAt < ADMIN_GRACE_MS) return false
        val installAt = PlayerRuntime.installingSince
        if (installAt > 0 && now - installAt < INSTALL_GRACE_MS) return false
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        return pm?.isInteractive != false
    }
}

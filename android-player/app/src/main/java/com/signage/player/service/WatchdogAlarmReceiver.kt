package com.signage.player.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import com.signage.player.Graph

/** AlarmManager fallback watchdog: re-arms itself every 90 s and revives the service / player. */
class WatchdogAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        WatchdogService.start(context)
        if (Watchdog.shouldRelaunchPlayer(context, Graph.settings)) Restarter.launchPlayer(context)
        schedule(context)
    }

    companion object {
        private const val REQ = 2001
        private const val INTERVAL_MS = 90_000L

        fun schedule(context: Context) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = PendingIntent.getBroadcast(
                context,
                REQ,
                Intent(context, WatchdogAlarmReceiver::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            Restarter.setExactCompat(am, SystemClock.elapsedRealtime() + INTERVAL_MS, pi)
        }
    }
}

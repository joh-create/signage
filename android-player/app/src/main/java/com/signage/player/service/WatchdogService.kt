package com.signage.player.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.signage.player.Graph
import com.signage.player.R
import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Foreground service that keeps the process alive, runs the agent and relaunches the player
 * activity if it is not visible (crash, accidental exit). AlarmManager is the second line of defence.
 */
class WatchdogService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    /** TVs usually go to standby rather than power off, so waking them never sends BOOT_COMPLETED. */
    private val screenOnReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            AppLog.i("Screen on: bringing the player to the front")
            PlayerRuntime.userExited = false // waking the TV always returns to the ads
            scope.launch {
                delay(SCREEN_ON_DELAY_MS) // let the TV's own home screen finish appearing first
                if (!Graph.settings.inMaintenance) Restarter.launchPlayer(this@WatchdogService)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        startInForeground()
        ContextCompat.registerReceiver(
            this,
            screenOnReceiver,
            IntentFilter(Intent.ACTION_SCREEN_ON),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        Graph.agent.start()
        scope.launch {
            val startedAt = android.os.SystemClock.elapsedRealtime()
            var loggedFor = -1L
            while (isActive) {
                // Check fast during the boot window so the ads cover Google TV's home within ~1 s,
                // then settle to a calmer rate for the rest of the day.
                val sinceStart = android.os.SystemClock.elapsedRealtime() - startedAt
                delay(if (sinceStart < BOOT_BURST_MS) BOOT_CHECK_MS else CHECK_INTERVAL_MS)
                if (Watchdog.shouldRelaunchPlayer(this@WatchdogService, Graph.settings)) {
                    if (loggedFor != PlayerRuntime.playerHiddenAt) { // log once per hide, not every tick
                        loggedFor = PlayerRuntime.playerHiddenAt
                        AppLog.w("Watchdog: player not visible, relaunching")
                    }
                    Restarter.launchPlayer(this@WatchdogService)
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        try {
            unregisterReceiver(screenOnReceiver)
        } catch (_: Exception) {
        }
        scope.cancel()
        super.onDestroy()
    }

    private fun startInForeground() {
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, getString(R.string.app_name), NotificationManager.IMPORTANCE_MIN),
            )
        }
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_player)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(getString(R.string.service_running))
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    companion object {
        private const val CHANNEL_ID = "player_service"
        private const val NOTIFICATION_ID = 42
        private const val CHECK_INTERVAL_MS = 3_000L
        /** For the first 90 s after the service starts (i.e. after boot) check every 500 ms. */
        private const val BOOT_BURST_MS = 90_000L
        private const val BOOT_CHECK_MS = 500L
        private const val SCREEN_ON_DELAY_MS = 1_000L

        fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(context, Intent(context, WatchdogService::class.java))
            } catch (e: Exception) {
                // Background FGS start can be refused on 12+ when not device owner; the alarm retries.
                AppLog.w("Cannot start watchdog service: ${e.message}")
            }
        }
    }
}

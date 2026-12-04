package com.signage.player

import android.app.Application
import android.os.Process
import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import com.signage.player.service.Restarter
import com.signage.player.service.WatchdogAlarmReceiver
import com.signage.player.service.WatchdogService
import kotlin.system.exitProcess

class App : Application() {

    override fun onCreate() {
        super.onCreate()
        AppLog.init(this)
        installCrashHandler()
        PlayerRuntime.processStartedAt = System.currentTimeMillis()
        Graph.init(this)
        Graph.kiosk.applyPolicies()
        Graph.agent.start()
        WatchdogService.start(this)
        WatchdogAlarmReceiver.schedule(this)
        AppLog.i("Player ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) started")
    }

    /**
     * Never show the system "app stopped" dialog to viewers: log, schedule a relaunch, and exit.
     * The previous default handler is intentionally not called.
     */
    private fun installCrashHandler() {
        Thread.setDefaultUncaughtExceptionHandler { thread, e ->
            try {
                AppLog.e("Uncaught exception on ${thread.name}", e)
                Restarter.scheduleLaunch(this, 2_000)
            } catch (_: Throwable) {
            }
            Process.killProcess(Process.myPid())
            exitProcess(10)
        }
    }
}

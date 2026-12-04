package com.signage.player.kiosk

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.signage.player.core.AppLog
import com.signage.player.service.Restarter
import com.signage.player.service.WatchdogAlarmReceiver
import com.signage.player.service.WatchdogService

/** Starts the player after boot and after an OTA update (MY_PACKAGE_REPLACED). */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        AppLog.i("Received ${intent.action}")
        // App.onCreate already started the agent; make sure the UI and watchdogs are up.
        WatchdogService.start(context)
        WatchdogAlarmReceiver.schedule(context)
        Restarter.launchPlayer(context)
    }
}

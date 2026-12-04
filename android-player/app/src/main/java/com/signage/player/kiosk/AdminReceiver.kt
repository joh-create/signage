package com.signage.player.kiosk

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.signage.player.Graph
import com.signage.player.core.AppLog
import com.signage.player.service.Restarter

/** Device admin component; becomes Device Owner via ADB or QR provisioning (docs/provisioning.md). */
class AdminReceiver : DeviceAdminReceiver() {

    override fun onEnabled(context: Context, intent: Intent) {
        AppLog.i("Device admin enabled")
    }

    /** Legacy (pre-Android 10) provisioning completion callback. */
    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        AppLog.i("Provisioning complete")
        ProvisioningActivity.applyAdminExtras(intent)
        Graph.kiosk.applyPolicies()
        Restarter.launchPlayer(context)
    }

    companion object {
        fun component(context: Context) = ComponentName(context.applicationContext, AdminReceiver::class.java)
    }
}

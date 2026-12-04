package com.signage.player.kiosk

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.PersistableBundle
import com.signage.player.Graph
import com.signage.player.core.AppLog

/**
 * Android 10+ provisioning hooks (required for QR provisioning on Android 12+):
 *  - GET_PROVISIONING_MODE   → we only support a fully managed device.
 *  - ADMIN_POLICY_COMPLIANCE → apply kiosk policies before setup finishes.
 */
class ProvisioningActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        when (intent?.action) {
            ACTION_GET_PROVISIONING_MODE -> {
                setResult(RESULT_OK, Intent().putExtra(EXTRA_PROVISIONING_MODE, PROVISIONING_MODE_FULLY_MANAGED_DEVICE))
            }
            ACTION_ADMIN_POLICY_COMPLIANCE -> {
                applyAdminExtras(intent)
                Graph.kiosk.applyPolicies()
                AppLog.i("Provisioning policy compliance done")
                setResult(RESULT_OK)
            }
            else -> setResult(RESULT_CANCELED)
        }
        finish()
    }

    companion object {
        private const val ACTION_GET_PROVISIONING_MODE = "android.app.action.GET_PROVISIONING_MODE"
        private const val ACTION_ADMIN_POLICY_COMPLIANCE = "android.app.action.ADMIN_POLICY_COMPLIANCE"
        private const val EXTRA_PROVISIONING_MODE = "android.app.extra.PROVISIONING_MODE"
        private const val PROVISIONING_MODE_FULLY_MANAGED_DEVICE = 1

        /** Reads PROVISIONING_ADMIN_EXTRAS_BUNDLE from the QR code, e.g. {"serverUrl": "https://..."}. */
        fun applyAdminExtras(intent: Intent?) {
            val bundle: PersistableBundle? = intent?.let {
                if (Build.VERSION.SDK_INT >= 33) {
                    it.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, PersistableBundle::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    it.getParcelableExtra<PersistableBundle>(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
                }
            }
            bundle?.getString("serverUrl")?.takeIf { it.startsWith("http") }?.let {
                Graph.settings.serverUrl = it
                AppLog.i("Server URL set from provisioning extras: $it")
            }
        }
    }
}

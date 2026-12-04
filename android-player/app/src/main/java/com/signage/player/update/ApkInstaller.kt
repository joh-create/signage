package com.signage.player.update

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import com.signage.player.Graph
import com.signage.player.agent.PlayerRuntime
import com.signage.player.core.AppLog
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File

/** Silent self-update through PackageInstaller (no prompt when the app is Device Owner). */
object ApkInstaller {
    const val EXTRA_COMMAND_ID = "commandId"

    fun install(context: Context, apk: File, commandId: Long) {
        Graph.kiosk.setInstallsAllowed(true)
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
            if (Build.VERSION.SDK_INT >= 31) {
                setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }
        }
        val sessionId = installer.createSession(params)
        installer.openSession(sessionId).use { session ->
            session.openWrite("update.apk", 0, apk.length()).use { out ->
                apk.inputStream().use { it.copyTo(out, 64 * 1024) }
                session.fsync(out)
            }
            val intent = Intent(context, InstallResultReceiver::class.java).putExtra(EXTRA_COMMAND_ID, commandId)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val pi = PendingIntent.getBroadcast(context, sessionId, intent, flags)
            session.commit(pi.intentSender)
        }
    }
}

/** Receives the install status. On success the process is replaced, so only failures matter here. */
class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_SUCCESS) {
            AppLog.i("Update installed")
            return
        }
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // Not device owner: Android asks on screen ("Update this app?"). Show that prompt.
            @Suppress("DEPRECATION")
            val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
            AppLog.i("Update needs confirmation on the TV")
            try {
                confirm?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)?.let(context::startActivity)
            } catch (e: Exception) {
                AppLog.w("Could not show the update prompt: ${e.message}")
            }
            return
        }
        PlayerRuntime.installingSince = 0L
        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "status $status"
        AppLog.e("Update install failed: $message")
        Graph.settings.clearPendingUpdate()
        Graph.kiosk.applyPolicies() // re-block installs
        val commandId = intent.getLongExtra(ApkInstaller.EXTRA_COMMAND_ID, 0)
        if (commandId <= 0) return
        val pending = goAsync()
        Graph.ioScope.launch {
            try {
                Graph.api.commandResult(commandId, "failed", JSONObject().put("error", message))
            } catch (e: Exception) {
                AppLog.w("Could not report update failure: ${e.message}")
            } finally {
                pending.finish()
            }
        }
    }
}

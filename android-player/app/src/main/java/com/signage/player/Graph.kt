package com.signage.player

import android.app.Application
import com.signage.player.agent.DeviceAgent
import com.signage.player.core.Settings
import com.signage.player.kiosk.KioskManager
import com.signage.player.logs.PlayLogQueue
import com.signage.player.net.ApiClient
import com.signage.player.sync.CacheManager
import com.signage.player.sync.SyncManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import java.io.File

/** Minimal service locator; initialised once in [App.onCreate]. */
object Graph {
    lateinit var settings: Settings
        private set
    lateinit var api: ApiClient
        private set
    lateinit var cache: CacheManager
        private set
    lateinit var sync: SyncManager
        private set
    lateinit var playLogs: PlayLogQueue
        private set
    lateinit var kiosk: KioskManager
        private set
    lateinit var agent: DeviceAgent
        private set

    val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun init(app: Application) {
        settings = Settings(app)
        api = ApiClient(settings)
        cache = CacheManager(app.filesDir)
        sync = SyncManager(settings, api, cache, File(app.filesDir, "manifest.json"))
        playLogs = PlayLogQueue(File(app.filesDir, "playlogs/pending.jsonl"))
        kiosk = KioskManager(app, settings)
        agent = DeviceAgent(app, settings, api, sync, playLogs, cache, kiosk)
    }
}

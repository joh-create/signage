# Android Player

Kotlin kiosk player for Android commercial displays (minSdk 24). It plays only your ads, from a local cache,
and keeps playing with no internet. It talks to the backend through the device API in
[`docs/architecture.md`](../docs/architecture.md) and the ad-rotation rules in [`docs/rotation-v2.md`](../docs/rotation-v2.md).

> **Quickest way to test on any tablet:** you do not need this APK. Open `http://<pc-ip>:4150/player` in the
> tablet browser (Android or iPad, same Wi-Fi as the PC), tap to start, and pair the code it shows. The web player
> plays exactly the same loop. Use this APK for real kiosk installs (device owner, lock task, boot start, watchdog,
> silent updates, offline cache).

## Stack

Kotlin · Media3 ExoPlayer (video) · BitmapFactory (images) · OkHttp · org.json · coroutines. It uses no DI framework and no database:
settings live in SharedPreferences, and the manifest, media index and play-log queue are plain files in `filesDir`.

## Project layout

```
app/src/main/java/com/signage/player/
  App.kt, Graph.kt          app start, crash handler, service locator
  agent/                    DeviceAgent (registration, sync, heartbeat, commands, play-log upload), CommandExecutor, PlayerRuntime
  model/Manifest.kt         manifest data classes + parser
  schedule/Rotation         pure loop builder: run rules (dates, days, hours, timezone), priority, plays per loop
  sync/                     CachePlanner (pure), CacheManager (files + verified index), SyncManager (download + SHA-256)
  logs/PlayLogQueue         durable JSON-lines proof-of-play queue
  net/ApiClient             device API client
  kiosk/                    AdminReceiver, KioskManager (DevicePolicyManager), BootReceiver, ProvisioningActivity
  service/                  WatchdogService (foreground), WatchdogAlarmReceiver (AlarmManager), Restarter
  update/ApkInstaller       silent OTA via PackageInstaller
  wifi/WifiHelper           save/connect Wi-Fi as device owner
  ui/                       PlayerActivity, PlaybackController, AdminActivity
```

## Prerequisites

- Android Studio Koala (2024.1) or newer, with JDK 17. Android SDK 34.
- The Gradle wrapper JAR is not committed. Either open the folder in Android Studio, which creates it, or run
  `gradle wrapper --gradle-version 8.7` once with a local Gradle install. After that, use `./gradlew`.

## Configure

| What | How |
|---|---|
| Backend URL baked into the APK | `playerServerUrl` in `gradle.properties`, or `-PplayerServerUrl=https://api.example.com` |
| Version (needed for OTA) | `-PplayerVersionCode=2 -PplayerVersionName=1.0.1`. Each OTA build needs a higher `versionCode`. |
| Change the URL on a device | Hidden admin screen → Server URL. You can also set it at provisioning time through the QR admin extras (see provisioning doc). |

The default `http://10.0.2.2:4150` reaches a backend running on your host machine from the emulator. Cleartext HTTP is allowed
for development. Use HTTPS in production.

## Build

```bash
./gradlew test               # JVM unit tests (rotation rules + loop building, manifest parsing, cache planning, backoff, play-log queue)
./gradlew assembleDebug      # app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease    # signed release (requires keystore.properties)
```

### Release signing

```bash
keytool -genkeypair -v -keystore signage-release.jks -alias signage -keyalg RSA -keysize 4096 -validity 10000
```

Create `android-player/keystore.properties`. It is git-ignored.

```properties
storeFile=signage-release.jks
storePassword=...
keyAlias=signage
keyPassword=...
```

**Keep this keystore safe.** OTA updates and QR provisioning (signature checksum) depend on it. If you lose it, every screen
has to be factory-reset and provisioned again.

## Test on an emulator as device owner

1. Create an emulator **without a Google account** (any image works, as long as you never sign in).
2. `adb install -r app/build/outputs/apk/debug/app-debug.apk`
3. `adb shell dpm set-device-owner com.signage.player/.kiosk.AdminReceiver`
4. Launch the app. It locks the screen, then shows a 6-character pairing code.
5. In the dashboard, go to Screens → Add screen and enter the code. Content downloads and starts looping.
6. Turn off networking (`adb shell svc wifi disable; adb shell svc data disable`): playback continues from the cache.

To remove the test device owner: hidden admin screen → *Remove device owner*, or wipe the emulator.
Debug builds never block USB debugging. Release builds do, except during maintenance mode.

## How it works

- **Registration.** With no token, the player calls `/device/register`, shows the code, and polls `/device/register/poll`
  every 5 s. A `401` from any call wipes the token and starts pairing again. A `403` (screen disabled) keeps playing the cache.
- **Sync.** Every 300 s, and immediately when a heartbeat reports a new manifest version, the player fetches the manifest
  with `If-None-Match`, saves `manifest.json`, evicts unused files, downloads missing ones to `*.tmp`, checks size and SHA-256,
  then moves them into `media/<sha256>.<ext>`. Only verified files are ever played. It checks free storage first and keeps a
  200 MB reserve. Corrupt files found during playback are deleted and downloaded again.
- **Playback.** Each ad carries its run rules (dates, days, hours, priority 1-10, plays per loop). The player keeps the ads
  that are active now in the venue timezone and builds a loop: each ad appears `playsPerLoop` times spread evenly, higher
  priority first within a round, no back-to-back repeats when avoidable. The loop is rebuilt at the end of each loop, when
  the manifest changes, and when the active set changes (checked every minute; the current ad finishes first).
  Images crossfade. Videos use ExoPlayer on a TextureView, and the last frame is copied into an image layer so
  video → anything transitions crossfade too. Broken items are skipped silently. With nothing to play, the screen is black.
- **Proof of play.** Each displayed item is appended to `playlogs/pending.jsonl`. It is uploaded in batches of 500 and removed
  only after the server acknowledges it, with retries and exponential backoff. Ids make retries idempotent.
- **Heartbeat** every 120 s. **Command poll** every 30 s. Both responses can carry commands. Command ids are remembered, so
  each command runs at most once.
- **Commands.** `refresh_playlist`, `clear_cache`, `restart_app`, `reboot` (device owner), `screenshot` (composites the video
  frame and image layers into a JPEG), `update_app` (downloads the APK, checks SHA-256, and installs it silently through
  PackageInstaller. The result is reported after the restart).
- **Resilience.** An uncaught exception logs the error, schedules a relaunch via AlarmManager, and kills the process, so no
  crash dialog ever appears. The foreground `WatchdogService` checks every 30 s that the player is visible. A 90 s exact
  alarm restarts the service or activity if the process died. `BOOT_COMPLETED` and `MY_PACKAGE_REPLACED` relaunch the player.

## Hidden admin screen

Tap the **top-left corner 5 times within 3 seconds**, then enter the PIN. **The default PIN is `1234`. Change it on first setup.**
5 wrong attempts lock the dialog for 5 minutes. The screen offers:

- status (device id, versions, device-owner and lock-task state, storage, cache, manifest, last sync, active ads, loop length, current ad, Wi-Fi, pending logs, last error)
- server URL
- Wi-Fi SSID and password (saved quietly and reconnected automatically after a reboot)
- sync now, re-register, restart, change PIN
- **Pause kiosk (30 min)**: exits lock task, shows the status bar and allows USB debugging for maintenance. It re-locks
  automatically when the 30 minutes run out, or when you press *Resume kiosk*.
- **Remove device owner**: decommissions the screen.

The admin screen closes itself after 10 minutes without interaction.

## Notes and limits

- Kiosk policies only apply when the app is **Device Owner**. See [`docs/provisioning.md`](../docs/provisioning.md).
- Starting activities from the background on Android 10+ relies on the device-owner exemption. On a non-device-owner test
  device, grant `adb shell appops set com.signage.player SYSTEM_ALERT_WINDOW allow` to get the same watchdog behaviour.
- Wi-Fi uses the legacy `WifiManager.addNetwork` API. Android 10+ allows it only for device owner apps.
- Video codecs depend on the display's hardware. Encode ads as H.264/AAC MP4 for the widest compatibility.

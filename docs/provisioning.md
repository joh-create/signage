# Device Owner Provisioning

The player must be the **Device Owner** (DO) before it can lock the display down: lock task mode, the only HOME app,
a disabled status bar, and blocked installs, safe boot, factory reset and USB debugging. It also needs DO for silent OTA
updates, reboots and Wi-Fi configuration on Android 10+.

Android only allows a device owner to be set on a device that is **freshly factory-reset, with no accounts added**.
Use one of the two methods below.

| | ADB | QR code |
|---|---|---|
| Needs a computer at the venue | yes | no |
| Android version | 7.0+ | 7.0+ (QR scanner built in from 9; 7–8 download a reader during setup) |
| Best for | first screens, testing, bench prep | rolling out many screens |

Package: `com.signage.player`. Admin component: `com.signage.player/.kiosk.AdminReceiver`.

---

## Method A: ADB

1. **Factory reset** the display (Settings → System → Reset, or the vendor's recovery menu).
2. Go through setup **without adding a Google or other account**. Skip everything you can.
3. Enable Developer options (tap *Build number* 7 times), then turn on **USB debugging**. On some commercial
   displays this is in the vendor menu, or the display has network ADB. Connect with `adb connect <ip>:5555` in that case.
4. Install the signed release APK and make it device owner:

   ```bash
   adb install -r app-release.apk
   adb shell dpm set-device-owner com.signage.player/.kiosk.AdminReceiver
   ```

   Expected output: `Success: Device owner set to package ComponentInfo{com.signage.player/...AdminReceiver}`.
5. Optional: set the server before first launch, so you don't have to type it on the screen:
   start the app, open the hidden admin screen (5 taps top-left, PIN `1234`) → *Server URL* → Save.
6. Launch it: `adb shell am start -n com.signage.player/.ui.PlayerActivity`, or just reboot.
   The screen locks and shows a pairing code. Claim it in the dashboard.
7. Change the admin PIN.

Release builds disable USB debugging once policies are applied. Plan any further ADB work before step 6, or use
maintenance mode later (see below).

### Common ADB errors

| Error | Fix |
|---|---|
| `Not allowed to set the device owner because there are already some accounts on the device` | Remove all accounts (Settings → Accounts) or factory reset. Some vendor apps create accounts; disable them with `adb shell pm disable-user --user 0 <pkg>` before retrying. |
| `...because there are already several users on the device` | Remove extra users/guest: `adb shell pm list users`, `adb shell pm remove-user <id>`. |
| `Trying to set the device owner, but device owner is already set` | Another DO exists (vendor MDM). Factory reset. |
| `Unknown admin` | The APK isn't installed or the component name is mistyped. |

---

## Method B: QR code (recommended for rollout)

### 1. Host the APK

Upload the **signed release APK** to a public HTTPS URL that the display can reach during setup
(S3/CloudFront works: `https://cdn.example.com/player/player-1.0.0.apk`).

### 2. Compute the signature checksum

Android checks the APK's signing certificate against `SIGNATURE_CHECKSUM`: the **SHA-256 of the signing certificate,
URL-safe Base64 encoded, without padding**.

Using apksigner (Android SDK build-tools):

```bash
apksigner verify --print-certs app-release.apk | grep "SHA-256 digest"
# Signer #1 certificate SHA-256 digest: 3f9a...e1
echo -n "3f9a...e1" | xxd -r -p | base64 | tr '+/' '-_' | tr -d '='
```

Or from the keystore:

```bash
keytool -list -v -keystore signage-release.jks -alias signage | grep "SHA256:"
# SHA256: 3F:9A:...:E1
echo -n "3F:9A:...:E1" | tr -d ':' | xxd -r -p | base64 | tr '+/' '-_' | tr -d '='
```

PowerShell:

```powershell
$hex = "3F9A...E1"   # without colons
$bytes = for ($i = 0; $i -lt $hex.Length; $i += 2) { [Convert]::ToByte($hex.Substring($i, 2), 16) }
[Convert]::ToBase64String([byte[]]$bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

The checksum depends only on the **signing key**. It stays the same for every version signed with the same keystore.

### 3. Build the provisioning JSON

```json
{
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": "com.signage.player/.kiosk.AdminReceiver",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": "https://cdn.example.com/player/player-1.0.0.apk",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM": "P5q...4Q",
  "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": true,
  "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": true,
  "android.app.extra.PROVISIONING_WIFI_SSID": "GymGuestWiFi",
  "android.app.extra.PROVISIONING_WIFI_PASSWORD": "wifi-password",
  "android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE": "WPA",
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    "serverUrl": "https://api.example.com"
  }
}
```

- The `WIFI_*` keys are optional. Without them, the setup wizard asks for Wi-Fi. `SECURITY_TYPE` is one of `NONE`, `WPA`, `WEP`, `EAP`.
- `ADMIN_EXTRAS_BUNDLE.serverUrl` is read by the player (`ProvisioningActivity.applyAdminExtras`), so the screen comes up
  already pointing at your backend.
- `LEAVE_ALL_SYSTEM_APPS_ENABLED` keeps vendor system apps, which some displays need for HDMI/CEC and panel control. The kiosk hides
  everything anyway.

### 4. Generate the QR code

Encode the JSON as plain text, with any QR generator that works offline, for example `qrencode`:

```bash
qrencode -o provision.png -s 8 < provision.json
```

Keep one QR per Wi-Fi network/venue if you embed Wi-Fi credentials. Treat the image as sensitive.

### 5. Provision the display

1. Factory reset the display.
2. On the **first welcome screen, tap the same spot 6 times** to open the QR provisioning flow.
   (On Android 7–8 the device first downloads a QR reader, so it needs Wi-Fi.)
3. Scan the QR code. The device joins Wi-Fi, downloads the APK, verifies the checksum, and sets the player as Device Owner.
4. On Android 10+ the system calls the player's `GET_PROVISIONING_MODE` (answered: fully managed) and
   `ADMIN_POLICY_COMPLIANCE` (kiosk policies applied) activities. Setup finishes and the player starts automatically.
5. A pairing code appears. Claim the screen in the dashboard, then change the admin PIN.

Some commercial displays (AOSP builds without Google setup) have no "6 taps" welcome flow. Use ADB on those.

---

## What the player enforces as Device Owner

| Policy | API |
|---|---|
| Lock task with no system UI features (no home, recents, notifications, power menu) | `setLockTaskPackages`, `setLockTaskFeatures(NONE)`, `startLockTask()` |
| Only HOME launcher | `addPersistentPreferredActivity(HOME)` |
| Status bar disabled, keyguard disabled | `setStatusBarDisabled`, `setKeyguardDisabled` |
| No safe boot, factory reset, extra users, USB storage/file transfer, unknown sources, installs, uninstalls, system error dialogs | `addUserRestriction(...)` |
| USB debugging off (release builds, outside maintenance) | `DISALLOW_DEBUGGING_FEATURES` |
| Screen always on | `STAY_ON_WHILE_PLUGGED_IN` (global), `SCREEN_OFF_TIMEOUT` (API 28+), `FLAG_KEEP_SCREEN_ON` |
| Location permission auto-granted (needed to read the Wi-Fi SSID) | `setPermissionGrantState` |

`DISALLOW_INSTALL_APPS` is lifted only for the few seconds of our own OTA install, then restored.

---

## Maintenance and decommissioning

- **Maintenance mode.** Hidden admin screen → *Pause kiosk (30 min)*. Lock task is exited, the status bar and USB debugging
  are allowed, and the watchdog stops relaunching the player. Everything re-locks after 30 minutes or on *Resume kiosk*.
- **Decommission.** Hidden admin screen → *Remove device owner*. This clears all restrictions and gives up DO. Then uninstall
  the app or factory reset normally.
- **Forgot the PIN / app broken.** Factory reset through the vendor's recovery menu (hardware buttons). The
  `DISALLOW_FACTORY_RESET` restriction only blocks the reset entry in Settings. There is no Google account, so FRP
  does not block the reset.
- **Debug builds** of the player can be removed with `adb shell dpm remove-active-admin com.signage.player/.kiosk.AdminReceiver`
  only if built with `android:testOnly="true"`. Otherwise use *Remove device owner*.

## Troubleshooting

| Symptom | Check |
|---|---|
| Status bar / home still usable | Admin screen → *Device owner* must be `true` and *lock task* `locked`. If DO is false, provisioning did not complete. |
| QR flow says "Can't set up device" | Checksum wrong (it must be the **certificate** SHA-256, URL-safe Base64, no `=`), APK URL not reachable over HTTPS, or the APK is signed with a different key. |
| Screen shows "Connecting…" forever | Server URL wrong or unreachable. Check the admin screen's *Server* and *Last error*. |
| Content not playing | Admin screen → *Manifest* shows `x/y media ready`. If storage is full, *Last error* says so. Clear cache from the dashboard. |
| Wi-Fi does not save | Requires device owner on Android 10+. Check *Last error*. |

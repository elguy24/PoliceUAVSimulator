# Simulator app for DJI smart controllers (RC Pro Enterprise)

Runs the simulator on the controller's own screen (WebView). The simulator itself is not inside the APK:
on start the app downloads `update/latest.json` and the split files in `update/app/` (checked by SHA-256)
into its storage, so it updates itself with every release and then works offline.

Controller input:
- `DjiRc.java`: DJI Mobile SDK v5 (`com.dji:dji-sdk-v5-aircraft`): sticks, dials, scroll wheel, flight-mode switch and
  buttons (C1, C2, C3, shutter, record, RTH, pause, ...). Sent to `window.__androidRc` in the simulator.
- `MainActivity.java`: Android joystick/key events as a fallback (the RC Pro's "DJI embedded joystick" sends none to other apps).
- The "בדיקת שלט" button shows the SDK status and every input value.

Controller -> another computer ("חיבור למחשב" / `RelayClient.java`), reusing the desktop app's phone-remote protocol
(`desktop/app/phone_server.js`):
- **USB: fully automatic, no code, no dialog.** `MainActivity`'s tick loop calls `RelayClient.tryUsbAutoConnect()`
  every ~2s while not connected: it POSTs to `http://127.0.0.1:<port>/pair-usb` for each port the desktop app might be
  listening on. That endpoint only answers a loopback request - which can only arrive through an "adb reverse" tunnel
  that the desktop app (`desktop/app/main.js`) sets up *itself*, the moment it sees an authorized DJI controller over
  USB (using the adb it bundles at `desktop/vendor/platform-tools/win/`, so the pilot never installs or runs adb).
  Physical USB + an already-authorized debugging link stands in for the 6-digit code.
  One thing this can't remove: the very first time a given RC Pro is plugged into a given PC, Android itself asks for a
  one-time "Allow USB debugging?" tap on the controller's own screen - a platform security gate, not a step of ours.
- **Wi-Fi: manual fallback**, via the same "חיבור למחשב" dialog (computer's LAN address + the 6-digit code its
  phone-remote panel shows) - for when there's no USB cable, or the controller needs to reach more than one computer.

Build: put `DJI_API_KEY=<key>` in `android/dji.properties` (App Key for package `il.police.uavsim.rc` from developer.dji.com;
not committed), `sdk.dir=<Android SDK>` in `local.properties`, then `gradle assembleRelease`.
Publish: the APK (~150 MB) is over GitHub's file limit; push it split (`split -b 90m`) with its `sha256` to a branch
`apk-upload/<name>` under `apk/`; `.github/workflows/rc-apk.yml` uploads it to the `rc-app` release. The desktop
installer is published the same way, from `tools/build_installer.sh`'s output, to an `installer-upload/<name>`
branch under `installer/` (see `.github/workflows/installer-upload.yml`, release `desktop-app`).

# Phone app (`phone/`, package `com.policeuav.sim`, release `mobile-app`)

The simulator on an Android phone ("סימולטור כטב\"ם"): a full-screen WebView, no DJI SDK, permission INTERNET only.
Like the RC app it does not freeze a simulator version inside the APK: `SimStore.java` downloads `update/latest.json`
and the split files in `update/app/` (SHA-256 checked, only the hashed files not on disk yet) and the activity serves
them at `https://appassets.androidplatform.net/index.html`.

- **Updates.** On start (when automatic updates are on, the default) it checks GitHub behind a progress screen
  ("המשך עם הגרסה המותקנת" skips the wait), and while running every 30 minutes. A newer version is downloaded as a
  *staged* copy next to the running one (the running page never sees its files change) and becomes active on
  `relaunch()` or the next start. Offline or on any error it keeps the last good copy. The build bundles the
  `update/app/` of the checkout it is built from (`assets/sim/`, plus `version.txt`) as the first-run copy, so a fresh
  install opens without a download and the first update fetches only changed files (`-PnoSimBundle` leaves it out).
- **`window.AndroidApk`** (defined before the page loads; TOUCHSPLIT1 in the simulator turns on the phone UI on it):
  `exit()` (removes the task and ends the process; the simulator's "יציאה" calls it, APKEXIT1), `version()` (simulator
  version loaded), `appVersion()`, `staged()`, `checkUpdate()` (async: later calls
  `window.__apkUpdate({state:'latest'|'ready'|'offline'|'error', version, notes, msg})`; automatic checks call it only
  with `ready`), `relaunch()`, `getAutoUpdate()` / `setAutoUpdate(bool)`. The simulator's "עדכוני תוכנה" UI uses them (APKUPD1).
- **Back:** on the main menu with nothing open it closes the app; otherwise it sends Esc (closes the open window, goes
  back from a menu sub-screen, or leaves the flight for the menu).
- **Signing:** release builds are signed with the phone app's own key, which is NOT in git (default folder
  `/home/user/phone-keystore/`, override with `-PphoneKeystore=<dir>`; `keystore.properties` there holds
  `storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Without it `assembleRelease` stops: Android installs an
  update only over an app signed with the same key, so every published APK must use this key. (The first APKs of
  `mobile-app`, up to 1.9.231-m7, used a different, lost key: phones with that one had to uninstall it once.)
- **Build:** `sdk.dir=<Android SDK>` in `local.properties`, then `gradle :phone:assembleRelease`
  (`phone/build/outputs/apk/release/phone-release.apk`, ~45 MB with the bundled copy).
- **Publish:** put `PoliceUAVSimulator-Phone.apk.part*` (`split -b 90m`), `sha256` and `notes.txt` (Hebrew release
  notes) under `phone-apk/` on a branch `phone-apk-upload/<name>`; `.github/workflows/phone-apk.yml` replaces the
  asset of the `mobile-app` release and deletes the branch. Never commit the APK to `main`.

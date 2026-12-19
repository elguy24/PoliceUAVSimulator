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

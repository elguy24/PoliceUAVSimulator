# Simulator app for DJI smart controllers (RC Pro Enterprise)

Runs the simulator on the controller's own screen (WebView). The simulator itself is not inside the APK:
on start the app downloads `update/latest.json` and the split files in `update/app/` (checked by SHA-256)
into its storage, so it updates itself with every release and then works offline.

Controller input:
- `DjiRc.java`: DJI Mobile SDK v5 (`com.dji:dji-sdk-v5-aircraft`): sticks, dials, scroll wheel, flight-mode switch and
  buttons (C1, C2, C3, shutter, record, RTH, pause, ...). Sent to `window.__androidRc` in the simulator.
- `MainActivity.java`: Android joystick/key events as a fallback (the RC Pro's "DJI embedded joystick" sends none to other apps).
- The "בדיקת שלט" button shows the SDK status and every input value.

Build: put `DJI_API_KEY=<key>` in `android/dji.properties` (App Key for package `il.police.uavsim.rc` from developer.dji.com;
not committed), `sdk.dir=<Android SDK>` in `local.properties`, then `gradle assembleRelease`.
Publish: the APK (~150 MB) is over GitHub's file limit; push it split (`split -b 90m`) with its `sha256` to a branch
`apk-upload/<name>` under `apk/`; `.github/workflows/rc-apk.yml` uploads it to the `rc-app` release.

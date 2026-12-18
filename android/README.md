# Simulator app for DJI smart controllers (RC Pro Enterprise)

Runs the simulator on the controller's own screen (WebView) and forwards every stick axis and button
Android reports to `window.__androidRc` in the simulator. The "בדיקת שלט" button shows the input devices,
axes and keys Android sees.

Build: copy `update/app/` to `app/src/main/assets/sim/`, add `local.properties` with `sdk.dir=<Android SDK>`,
then `gradle assembleRelease`. Output: `app/build/outputs/apk/release/app-release.apk`
(published as `download/PoliceUAVSimulator-RC.apk`).

package il.police.uavsim;

import android.content.Context;
import dji.sdk.keyvalue.key.DJIKeyInfo;
import dji.sdk.keyvalue.key.KeyTools;
import dji.sdk.keyvalue.key.RemoteControllerKey;
import dji.sdk.keyvalue.value.remotecontroller.FiveDimensionPressedStatus;
import dji.sdk.keyvalue.value.remotecontroller.RCFlightModeSwitch;
import dji.v5.common.error.IDJIError;
import dji.v5.common.register.DJISDKInitEvent;
import dji.v5.manager.KeyManager;
import dji.v5.manager.SDKManager;
import dji.v5.manager.interfaces.SDKManagerCallback;

/** Reads the DJI RC Pro / RC Plus sticks, dials and buttons through the official DJI Mobile SDK v5. */
public class DjiRc {
  public volatile String status = "מאתחל ערכת פיתוח של DJI…";
  public volatile boolean ok = false;
  public volatile long t = 0;
  /** lx, ly, rx, ry (gamepad layout: up = -1), left dial, right dial, scroll wheel, flight-mode switch */
  public final float[] axes = new float[8];
  public volatile int bits = 0;
  public volatile String mode = "";
  /** Every SDK start-up event with its time, shown in the controller check so a stuck start-up can be seen */
  public volatile String trail = "";
  private long t0;
  private void log(String m) { trail = trail + String.format(java.util.Locale.US, "\n  +%.1fs %s", (System.currentTimeMillis() - t0) / 1000.0, m); }
  @SuppressWarnings("unchecked")
  static final DJIKeyInfo<Boolean>[] BUTTONS = new DJIKeyInfo[] {
    RemoteControllerKey.KeyCustomButton1Down, RemoteControllerKey.KeyCustomButton2Down, RemoteControllerKey.KeyShutterButtonDown,
    RemoteControllerKey.KeyRecordButtonDown, RemoteControllerKey.KeyGoHomeButtonDown, RemoteControllerKey.KeyPauseButtonDown,
    RemoteControllerKey.KeyCustomButton3Down, RemoteControllerKey.KeyRCCustomButton4Down, RemoteControllerKey.KeyRCRightWheelButtonDown,
    RemoteControllerKey.KeyRCSwitchButtonDown, RemoteControllerKey.KeyRCPlaybackButtonDown };
  public static final String[] BUTTON_NAMES = { "C1", "C2", "צילום", "הקלטה", "RTH", "Pause", "C3", "C4", "לחיצת גלגלת", "Switch", "Playback" };
  // 5D joystick (RC Pro Enterprise): one object key with 5 booleans, mapped onto bits 11-15 (not in BUTTONS[] above, which is all-Boolean keys)
  public static final int BIT_5D_UP = 11, BIT_5D_DOWN = 12, BIT_5D_LEFT = 13, BIT_5D_RIGHT = 14, BIT_5D_PRESS = 15;

  public void start(Context ctx) {
    t0 = System.currentTimeMillis(); log("init נקרא");
    new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> { if (!ok && trail.indexOf("INITIALIZE_COMPLETE") < 0) log("עדיין אין INITIALIZE_COMPLETE אחרי 20 שניות"); }, 20000);
    try {
      SDKManager.getInstance().init(ctx, new SDKManagerCallback() {
        @Override public void onRegisterSuccess() { log("register OK"); status = "ערכת הפיתוח של DJI אושרה ✓ — הזז מקלות"; listen(); }
        @Override public void onRegisterFailure(IDJIError e) { log("register FAIL " + e.errorCode()); status = "אישור DJI נכשל: " + e.errorCode() + " " + e.description() + " (צריך חיבור לאינטרנט בהפעלה הראשונה)"; }
        @Override public void onProductDisconnect(int id) { log("product disconnect " + id); }
        @Override public void onProductConnect(int id) { log("product connect " + id); }
        @Override public void onProductChanged(int id) {}
        @Override public void onInitProcess(DJISDKInitEvent ev, int total) { log("init " + ev); if (ev == DJISDKInitEvent.INITIALIZE_COMPLETE) { status = "מאשר את האפליקציה מול DJI…"; SDKManager.getInstance().registerApp(); } }
        @Override public void onDatabaseDownloadProgress(long cur, long total) { log("db " + cur + "/" + total); }
        @Override public void onRemoteServerStateUpdated(dji.open.pilot.client.manager.ServerState s) { log("server " + s); }
        @Override public void onRemoteServerCompatibleError(IDJIError e) { log("server err " + e.errorCode()); }
      });
    } catch (Throwable e) { status = "ערכת הפיתוח של DJI לא נטענה: " + e; log("exception " + e); }
  }

  private void axis(DJIKeyInfo<Integer> k, int i, float sign) {
    KeyManager.getInstance().listen(KeyTools.createKey(k), this, (o, n) -> { if (n != null) { axes[i] = Math.max(-1f, Math.min(1f, sign * n / 660f)); t = System.currentTimeMillis(); ok = true; } });
  }

  private void listen() {
    try {
      axis(RemoteControllerKey.KeyStickLeftHorizontal, 0, 1); axis(RemoteControllerKey.KeyStickLeftVertical, 1, -1);
      axis(RemoteControllerKey.KeyStickRightHorizontal, 2, 1); axis(RemoteControllerKey.KeyStickRightVertical, 3, -1);
      axis(RemoteControllerKey.KeyLeftDial, 4, 1); axis(RemoteControllerKey.KeyRightDial, 5, 1);
      KeyManager.getInstance().listen(KeyTools.createKey(RemoteControllerKey.KeyScrollWheel), this, (o, n) -> { if (n != null) { axes[6] = Math.max(-1f, Math.min(1f, n / 660f)); t = System.currentTimeMillis(); } });
      KeyManager.getInstance().listen(KeyTools.createKey(RemoteControllerKey.KeyFlightModeSwitchState), this, (o, n) -> { if (n != null) { mode = n.name(); axes[7] = n == RCFlightModeSwitch.SWITCH_ONE ? -1 : n == RCFlightModeSwitch.SWITCH_THREE ? 1 : 0; t = System.currentTimeMillis(); } });
      for (int i = 0; i < BUTTONS.length; i++) { final int b = i;
        try { KeyManager.getInstance().listen(KeyTools.createKey(BUTTONS[i]), this, (o, n) -> { if (n != null) { if (n) bits |= (1 << b); else bits &= ~(1 << b); t = System.currentTimeMillis(); ok = true; } }); } catch (Throwable e) {}
      }
      try {
        KeyManager.getInstance().listen(KeyTools.createKey(RemoteControllerKey.KeyFiveDimensionPressedStatus), this, (o, n) -> {
          if (n == null) return;
          set5d(BIT_5D_UP, n.getUpwards()); set5d(BIT_5D_DOWN, n.getDownwards()); set5d(BIT_5D_LEFT, n.getLeftwards());
          set5d(BIT_5D_RIGHT, n.getRightwards()); set5d(BIT_5D_PRESS, n.getMiddlePressed());
          t = System.currentTimeMillis(); ok = true;
        });
      } catch (Throwable e) {}
    } catch (Throwable e) { status = "קריאת השלט נכשלה: " + e; }
  }

  private void set5d(int bit, Boolean on) { if (on == null) return; if (on) bits |= (1 << bit); else bits &= ~(1 << bit); }
}

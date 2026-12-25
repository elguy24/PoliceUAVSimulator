package il.police.uavsim.relay;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lightweight companion app: only connects the RC Pro's sticks/dials/buttons to the simulator running on
 * another computer (USB, automatic, or Wi-Fi fallback) - no WebView, no simulator download, just a small
 * Hebrew status screen. Shares the DJI-SDK reading and relay logic with the full simulator app (DjiRc.java,
 * RelayClient.java here are identical copies of the ones in the main app's android/app module).
 */
public class MainActivity extends Activity {
  private final DjiRc dji = new DjiRc();
  private RelayClient relay;
  private TextView status;
  private final Handler h = new Handler(Looper.getMainLooper());
  private volatile String relayStatus = "לא מחובר למחשב";
  private final List<Integer> keyOrder = new ArrayList<>();
  private int bits = 0;
  private int lrBits = 0;
  private float[] axes = new float[0];
  private int[] axisIds = new int[0];
  private String devName = "";

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL); root.setGravity(Gravity.CENTER); root.setBackgroundColor(0xFF0B1220);
    status = new TextView(this); status.setTextColor(Color.WHITE); status.setTextSize(20); status.setGravity(Gravity.CENTER);
    int pad = (int) (24 * getResources().getDisplayMetrics().density); status.setPadding(pad, pad, pad, pad);
    status.setText("מאתחל…");
    root.addView(status);
    TextView conn = new TextView(this); conn.setTextColor(0xFF9CA3AF); conn.setTextSize(13); conn.setGravity(Gravity.CENTER); conn.setPadding(pad, 0, pad, pad);
    conn.setText("לחיצה כאן מתחברת ידנית ב-Wi-Fi (ב-USB זה קורה לבד)");
    conn.setOnClickListener(v -> showConnectDialog());
    root.addView(conn);
    setContentView(root);
    relay = new RelayClient((st, connected) -> relayStatus = st);
    h.post(tick);
    String crash = null; java.io.File cf = App.crashFile(this);
    try { if (cf.exists()) { crash = new String(java.nio.file.Files.readAllBytes(cf.toPath()), "UTF-8"); cf.delete(); } } catch (Exception e) {}
    if (crash != null) dji.status = "בהפעלה הקודמת האפליקציה קרסה. הפעם ערכת הפיתוח של DJI לא הופעלה. פתיחה נוספת תנסה שוב.";
    else if (App.helperError != null) dji.status = "ערכת הפיתוח של DJI לא נטענה: " + App.helperError;
    else dji.start(getApplicationContext());
  }

  /** Same payload shape as the full simulator app's rcaxPayload(), so the PC-side button-learning works identically. */
  private JSONObject rcaxPayload() throws Exception {
    JSONObject o = new JSONObject(); o.put("c", "rcax"); o.put("via", "app"); o.put("model", "RC Pro");
    JSONArray a = new JSONArray();
    if (dji.ok) { for (int i = 0; i < 8; i++) a.put(dji.axes[i]); o.put("b", dji.bits & 0xffffffffL); o.put("nb", 17); o.put("id", "DJI RC Pro Enterprise"); }
    else { for (int i = 0; i < Math.min(8, axes.length); i++) a.put(axes[i]); o.put("b", bits & 0xffffffffL); o.put("nb", Math.max(17, keyOrder.size())); o.put("id", devName); }
    o.put("a", a);
    JSONArray raw = new JSONArray();
    raw.put(dji.bits & 0xff); raw.put((dji.bits >>> 8) & 0xff);
    raw.put(bits & 0xff); raw.put((bits >>> 8) & 0xff); raw.put((bits >>> 16) & 0xff); raw.put((bits >>> 24) & 0xff);
    raw.put(lrBits);   // byte 6: L1, L2, L3, R1, R2, R3 (RC Plus)
    o.put("raw", raw);
    return o;
  }

  private final Runnable tick = new Runnable() { @Override public void run() {
    long now = System.currentTimeMillis();
    if (!relay.connected && now % 2000 < 40) relay.tryUsbAutoConnect();
    if (dji.ok || axes.length > 0 || keyOrder.size() > 0 || lrBits != 0) {
      try { if (relay.connected) relay.send(rcaxPayload()); } catch (Exception e) {}
    }
    if (now % 300 < 40) {
      StringBuilder t = new StringBuilder();
      t.append(relay.connected ? "✓ " : "✗ ").append(relayStatus).append('\n');
      t.append(dji.status);
      status.setText(t.toString());
    }
    h.postDelayed(this, 33);
  }};

  @Override public boolean dispatchGenericMotionEvent(MotionEvent e) {
    InputDevice d = e.getDevice();
    if (d != null && ((e.getSource() & InputDevice.SOURCE_CLASS_JOYSTICK) != 0 || d.getVendorId() == 0x2ca3) && !d.isVirtual()) {
      List<InputDevice.MotionRange> rs = d.getMotionRanges();
      if (axisIds.length != rs.size() || !devName.equals(d.getName())) { axisIds = new int[rs.size()]; axes = new float[rs.size()]; for (int i = 0; i < rs.size(); i++) axisIds[i] = rs.get(i).getAxis(); devName = d.getName(); }
      for (int i = 0; i < rs.size(); i++) { InputDevice.MotionRange r = rs.get(i); float v = e.getAxisValue(r.getAxis()); if (Math.abs(v) < r.getFlat()) v = 0; axes[i] = v; }
      return true;
    }
    return super.dispatchGenericMotionEvent(e);
  }

  @Override public boolean dispatchKeyEvent(KeyEvent e) {
    int src = e.getSource(); InputDevice d = e.getDevice();
    // RC Plus / RC Plus 2: L1-L3 and R1-R3 are Android keys F1-F6 of the "gpio-keys" device, not of DJI's joystick, so they are taken by key code
    if (e.getKeyCode() >= KeyEvent.KEYCODE_F1 && e.getKeyCode() <= KeyEvent.KEYCODE_F6 && !(d != null && d.getKeyboardType() == InputDevice.KEYBOARD_TYPE_ALPHABETIC)) {
      int m = 1 << (e.getKeyCode() - KeyEvent.KEYCODE_F1); if (e.getAction() == KeyEvent.ACTION_DOWN) lrBits |= m; else if (e.getAction() == KeyEvent.ACTION_UP) lrBits &= ~m;
      return true;
    }
    boolean pad = (src & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (src & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
        || (d != null && !d.isVirtual() && d.getVendorId() == 0x2ca3);
    if (!pad) return super.dispatchKeyEvent(e);
    int k = e.getKeyCode(); int i = keyOrder.indexOf(k);
    if (i < 0 && keyOrder.size() < 32) { keyOrder.add(k); i = keyOrder.size() - 1; }
    if (i >= 0) { if (e.getAction() == KeyEvent.ACTION_DOWN) bits |= (1 << i); else if (e.getAction() == KeyEvent.ACTION_UP) bits &= ~(1 << i); }
    if (devName.isEmpty() && d != null) devName = d.getName();
    return true;
  }

  private void showConnectDialog() {
    SharedPreferences pr = getSharedPreferences("relay", Context.MODE_PRIVATE);
    LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); int pad = (int) (16 * getResources().getDisplayMetrics().density); box.setPadding(pad, pad, pad, pad);
    final EditText addr = new EditText(this); addr.setHint("כתובת:פורט מה-Wi-Fi, למשל 192.168.1.23:8787");
    addr.setText(pr.getString("addr", "")); box.addView(addr);
    final EditText code = new EditText(this); code.setHint("קוד בן 6 ספרות ממסך המחשב"); code.setInputType(InputType.TYPE_CLASS_NUMBER);
    box.addView(code);
    final TextView st = new TextView(this); st.setText(relayStatus); st.setPadding(0, pad / 2, 0, 0); box.addView(st);
    AlertDialog dlg = new AlertDialog.Builder(this).setTitle("חיבור למחשב").setView(box)
      .setPositiveButton("התחבר", null).setNegativeButton("סגור", null).setNeutralButton("התנתק", null).create();
    dlg.setCancelable(false); dlg.setCanceledOnTouchOutside(false);
    if (dlg.getWindow() != null) {
      dlg.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
      dlg.getWindow().getDecorView().setSystemUiVisibility(getWindow().getDecorView().getSystemUiVisibility());
    }
    dlg.show();
    dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
      String a = addr.getText().toString().trim(), c = code.getText().toString().trim();
      if (a.isEmpty() || c.length() != 6) { st.setText("הזן כתובת וקוד בן 6 ספרות"); return; }
      pr.edit().putString("addr", a).apply(); st.setText("מתחבר…"); relay.connect(a, c);
      h.postDelayed(() -> st.setText(relayStatus), 1500);
    });
    dlg.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v -> { relay.disconnect(); st.setText(relayStatus); });
  }
}

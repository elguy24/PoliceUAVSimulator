package il.police.uavsim;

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
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.webkit.WebViewAssetLoader;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Runs the simulator on the controller's own screen and feeds it every stick and button Android reports. */
public class MainActivity extends Activity {
  private WebView web;
  private final DjiRc dji = new DjiRc();
  private TextView diag;
  private final Handler h = new Handler(Looper.getMainLooper());
  private final List<Integer> keyOrder = new ArrayList<>();   // keycode -> button index, in the order first seen
  private int bits = 0;
  private int lrBits = 0;
  private float[] axes = new float[0];
  private int[] axisIds = new int[0];
  private String devName = "";
  private volatile String pageInfo = "—";
  private volatile String appUpd = "";
  private volatile String updStatus = "בודק עדכונים…";
  private long lastInput = 0;
  private String lastKeys = "";
  private int nMotion = 0, nKey = 0; private String lastRaw = "—", padsJs = "—";
  private RelayClient relay;
  private volatile String relayStatus = "לא מחובר למחשב";

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    FrameLayout root = new FrameLayout(this);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); s.setLoadWithOverviewMode(true); s.setUseWideViewPort(true);
    final SimStore store = new SimStore(getFilesDir());
    final WebViewAssetLoader loader = new WebViewAssetLoader.Builder().addPathHandler("/sim/", new WebViewAssetLoader.InternalStoragePathHandler(this, store.dir)).build();
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return loader.shouldInterceptRequest(r.getUrl()); }
    });
    web.setFocusable(true); web.setFocusableInTouchMode(true);   // text fields and the on-screen keyboard work; controller keys are still taken first in dispatchKeyEvent
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    diag = new TextView(this);
    diag.setTextColor(Color.WHITE); diag.setBackgroundColor(0xCC000000); diag.setTextSize(11); diag.setPadding(16, 12, 16, 12);
    root.addView(diag, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START));
    Button tg = new Button(this); tg.setText("בדיקת שלט"); tg.setTextSize(11); tg.setAlpha(0.75f);
    tg.setOnClickListener(v -> diag.setVisibility(diag.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE));
    root.addView(tg, new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.START));
    Button up = new Button(this); up.setText("עדכון האפליקציה"); up.setTextSize(11); up.setAlpha(0.75f);
    up.setOnClickListener(v -> { diag.setVisibility(View.VISIBLE); new Thread(() -> ApkUpdater.run(this, m -> { appUpd = m; runOnUiThread(() -> android.widget.Toast.makeText(this, m, android.widget.Toast.LENGTH_SHORT).show()); })).start(); });
    root.addView(up, new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL));
    relay = new RelayClient((status, connected) -> relayStatus = status);
    Button cc = new Button(this); cc.setText("חיבור למחשב"); cc.setTextSize(11); cc.setAlpha(0.75f);
    cc.setOnClickListener(v -> showConnectDialog());
    root.addView(cc, new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END));
    // a small corner handle hides / shows the three service buttons (remembered between runs)
    final Button[] svc = { tg, cc, up };
    final SharedPreferences sp = getSharedPreferences("ui", Context.MODE_PRIVATE);
    final Button hd = new Button(this); hd.setText("⋯"); hd.setTextSize(10); hd.setAlpha(0.3f); hd.setMinWidth(0); hd.setMinimumWidth(0); hd.setPadding(8, 0, 8, 0);
    final Runnable applySvc = () -> { boolean hide = sp.getBoolean("hideSvc", false); for (Button sb : svc) sb.setVisibility(hide ? View.GONE : View.VISIBLE); if (hide) diag.setVisibility(View.GONE); };
    hd.setOnClickListener(v -> { sp.edit().putBoolean("hideSvc", !sp.getBoolean("hideSvc", false)).apply(); applySvc.run(); });
    root.addView(hd, new FrameLayout.LayoutParams(-2, 56, Gravity.BOTTOM | Gravity.START));
    ((FrameLayout.LayoutParams) tg.getLayoutParams()).leftMargin = 80;
    applySvc.run();
    setContentView(root);
    web.requestFocus();
    final TextView boot = new TextView(this); boot.setTextColor(Color.WHITE); boot.setTextSize(18); boot.setGravity(Gravity.CENTER); boot.setBackgroundColor(0xFF0B1220);
    root.addView(boot, 1, new FrameLayout.LayoutParams(-1, -1));
    boot.setText("בודק עדכונים לסימולטור…");
    new Thread(() -> {
      String err = null;
      try { String v = store.update(m -> runOnUiThread(() -> boot.setText(m))); updStatus = "הסימולטור מעודכן: גרסה " + v; } catch (Exception e) { err = e.getClass().getSimpleName() + " " + e.getMessage(); updStatus = "העדכון נכשל (" + err + ") — רץ עותק ישן. בדוק אינטרנט ושעה בשלט."; }
      final String fe = err;
      runOnUiThread(() -> {
        if (store.ready()) { root.removeView(boot); if (fe != null) { diag.setVisibility(View.VISIBLE); android.widget.Toast.makeText(this, updStatus, android.widget.Toast.LENGTH_LONG).show(); } web.loadUrl("https://appassets.androidplatform.net/sim/index.html"); }
        else boot.setText("לא ניתן להוריד את הסימולטור (" + fe + ").\nחבר את השלט לאינטרנט (Wi-Fi) ופתח את האפליקציה שוב.");
      });
    }).start();
    h.post(tick);
    String crash = null; java.io.File cf = App.crashFile(this);
    try { if (cf.exists()) { crash = new String(java.nio.file.Files.readAllBytes(cf.toPath()), "UTF-8"); cf.delete(); } } catch (Exception e) {}
    if (crash != null) {   // the last run crashed: show why, and start without the DJI SDK this time so the simulator still opens
      dji.status = "בהפעלה הקודמת האפליקציה קרסה. הפעם ערכת הפיתוח של DJI לא הופעלה. צלם את המסך ושלח. פתיחה נוספת תנסה שוב.\n" + crash;
      diag.setVisibility(View.VISIBLE);
    } else if (App.helperError != null) dji.status = "ערכת הפיתוח של DJI לא נטענה: " + App.helperError;
    else {
      // DJI's own sample asks for these before starting the SDK; on Android 10 they are runtime permissions
      String[] need = { android.Manifest.permission.READ_PHONE_STATE, android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION };
      boolean all = true; for (String pm : need) if (checkSelfPermission(pm) != android.content.pm.PackageManager.PERMISSION_GRANTED) all = false;
      if (all) dji.start(getApplicationContext()); else { dji.status = "מבקש הרשאות עבור ערכת DJI…"; requestPermissions(need, 77); }
    }
  }

  @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
    if (code == 77 && !djiStarted) { djiStarted = true; dji.start(getApplicationContext()); }
  }
  private boolean djiStarted = false;

  /** Same payload either way (the sim's phone-remote protocol): the controller's own screen gets it via a JS call into the
   * loaded page, a computer elsewhere gets the identical object POSTed by RelayClient over the phone-remote protocol. */
  private JSONObject rcaxPayload() throws Exception {
    JSONObject o = new JSONObject(); o.put("c", "rcax"); o.put("via", "app"); o.put("model", "RC Pro");
    JSONArray a = new JSONArray();
    if (dji.ok) { for (int i = 0; i < 8; i++) a.put(dji.axes[i]); o.put("b", dji.bits & 0xffffffffL); o.put("nb", 17); o.put("id", "DJI RC Pro Enterprise"); }
    else { for (int i = 0; i < Math.min(8, axes.length); i++) a.put(axes[i]); o.put("b", bits & 0xffffffffL); o.put("nb", Math.max(17, keyOrder.size())); o.put("id", devName); }
    o.put("a", a);
    // Every individual button this app can see, on both channels, so the simulator's button-learning ("+ למד כפתור" in
    // כיול שלט) can assign an action to any physical button - even one the DJI SDK does not name, or whose own SDK key
    // never fires on this particular controller/firmware. Packed as bytes for per-bit addressing (byte*8+bit):
    // bytes 0-1 = the 11 DJI SDK-named buttons (same bits as "b" above, kept even when the SDK is driving "a"/"b" too);
    // bytes 2-5 = every raw Android keycode this activity has seen from the controller (dispatchKeyEvent, up to 32).
    JSONArray raw = new JSONArray();
    raw.put(dji.bits & 0xff); raw.put((dji.bits >>> 8) & 0xff);
    raw.put(bits & 0xff); raw.put((bits >>> 8) & 0xff); raw.put((bits >>> 16) & 0xff); raw.put((bits >>> 24) & 0xff);
    raw.put(lrBits);   // byte 6: L1, L2, L3, R1, R2, R3 (RC Plus)
    o.put("raw", raw);
    return o;
  }

  private final Runnable tick = new Runnable() { @Override public void run() {
    long now = System.currentTimeMillis();
    // Zero-touch USB: if a cable to a recognized computer is there, this quietly finds it - the pilot never opens
    // "חיבור למחשב" or types anything for USB. Tried every ~2s while not already connected.
    if (!relay.connected && now % 2000 < 40) relay.tryUsbAutoConnect();
    if (dji.ok || axes.length > 0 || keyOrder.size() > 0 || lrBits != 0) {
      try {
        JSONObject p = rcaxPayload();
        web.evaluateJavascript("window.__androidRc&&window.__androidRc(" + p + ")", null);
        if (relay.connected) relay.send(p);
      } catch (Exception e) {}
    }
    if (diag.getVisibility() == View.VISIBLE && now % 200 < 40) diag.setText(diagText(now));
    if (diag.getVisibility() == View.VISIBLE && now % 500 < 40) web.evaluateJavascript("innerWidth+'x'+innerHeight+' x'+devicePixelRatio", v -> pageInfo = v);
    if (diag.getVisibility() == View.VISIBLE && now % 500 < 40) web.evaluateJavascript("(function(){try{return JSON.stringify(Array.from(navigator.getGamepads?navigator.getGamepads():[]).filter(Boolean).map(function(g){return [g.id,g.axes.map(function(v){return +v.toFixed(2)}),g.buttons.map(function(b,i){return b.pressed?i:-1}).filter(function(i){return i>=0})]}))}catch(e){return 'err '+e}})()", v -> padsJs = v);
    h.postDelayed(this, 33);
  }};

  private String diagText(long now) {
    StringBuilder t = new StringBuilder("בדיקת שלט — הזז מקלות ולחץ על כפתורים\n");
    try { t.append("גרסת סימולטור שמורה: ").append(new String(java.nio.file.Files.readAllBytes(new java.io.File(getFilesDir(), "sim/.ok").toPath()), "UTF-8").trim()).append('\n'); } catch (Exception e) { t.append("גרסת סימולטור שמורה: אין\n"); }
    { String ua = web.getSettings().getUserAgentString(); java.util.regex.Matcher mm = java.util.regex.Pattern.compile("Chrome/([0-9.]+)").matcher(ua); t.append("WebView: ").append(mm.find() ? mm.group(1) : ua).append("  · מסך הדף: ").append(pageInfo).append('\n'); }
    t.append("עדכון הסימולטור: ").append(updStatus).append('\n');
    if (!appUpd.isEmpty()) t.append("עדכון האפליקציה: ").append(appUpd).append('\n');
    t.append("חיבור למחשב: ").append(relayStatus).append('\n');
    t.append("DJI SDK: ").append(dji.status).append(dji.trail).append('\n');
    if (dji.ok) {
      t.append(String.format(Locale.US, "  מקל שמאל %+.2f %+.2f · מקל ימין %+.2f %+.2f\n  גלגלות %+.2f %+.2f · גלגל %+.2f · מתג %s\n  כפתורים:", dji.axes[0], dji.axes[1], dji.axes[2], dji.axes[3], dji.axes[4], dji.axes[5], dji.axes[6], dji.mode));
      for (int i = 0; i < DjiRc.BUTTON_NAMES.length; i++) if (((dji.bits >>> i) & 1) == 1) t.append(' ').append(DjiRc.BUTTON_NAMES[i]);
      t.append("\n\n");
    }
    for (int id : InputDevice.getDeviceIds()) {
      InputDevice d = InputDevice.getDevice(id); if (d == null) continue;
      t.append(String.format(Locale.US, "• %s  [%04x:%04x] src=0x%08x axes=%d\n", d.getName(), d.getVendorId(), d.getProductId(), d.getSources(), d.getMotionRanges().size()));
    }
    t.append("\nצירים (").append(devName).append("):\n");
    for (int i = 0; i < axes.length; i++) t.append(String.format(Locale.US, "  %d %s = %+.2f\n", i, MotionEvent.axisToString(axisIds[i]).replace("AXIS_", ""), axes[i]));
    t.append("\nכפתורים:\n");
    for (int i = 0; i < keyOrder.size(); i++) t.append(String.format(Locale.US, "  %d %s %s\n", i, KeyEvent.keyCodeToString(keyOrder.get(i)).replace("KEYCODE_", ""), ((bits >>> i) & 1) == 1 ? "●" : "○"));
    t.append("\nאירועי תנועה: ").append(nMotion).append(" · אירועי מקשים: ").append(nKey).append("\nאחרון: ").append(lastRaw);
    t.append("\nGamepad בדפדפן: ").append(padsJs).append('\n');
    if (axes.length == 0 && keyOrder.isEmpty()) t.append("\nעדיין לא התקבל שום קלט מהשלט.");
    else t.append(now - lastInput < 1000 ? "\nמתקבל קלט ✓" : "");
    return t.toString();
  }

  @Override public boolean dispatchGenericMotionEvent(MotionEvent e) {
    InputDevice d = e.getDevice(); nMotion++;
    { StringBuilder r = new StringBuilder(String.format(Locale.US, "motion %s src=0x%x act=%d:", d == null ? "?" : d.getName(), e.getSource(), e.getActionMasked()));
      for (int ax = 0; ax < 48; ax++) { float v = e.getAxisValue(ax); if (Math.abs(v) > 0.01f) r.append(' ').append(MotionEvent.axisToString(ax).replace("AXIS_", "")).append('=').append(String.format(Locale.US, "%.2f", v)); }
      lastRaw = r.toString(); }
    if (d != null && ((e.getSource() & InputDevice.SOURCE_CLASS_JOYSTICK) != 0 || d.getVendorId() == 0x2ca3) && !d.isVirtual()) {
      List<InputDevice.MotionRange> rs = d.getMotionRanges();
      if (axisIds.length != rs.size() || !devName.equals(d.getName())) { axisIds = new int[rs.size()]; axes = new float[rs.size()]; for (int i = 0; i < rs.size(); i++) axisIds[i] = rs.get(i).getAxis(); devName = d.getName(); }
      for (int i = 0; i < rs.size(); i++) { InputDevice.MotionRange r = rs.get(i); float v = e.getAxisValue(r.getAxis()); if (Math.abs(v) < r.getFlat()) v = 0; axes[i] = v; }
      lastInput = System.currentTimeMillis();
      return true;
    }
    return super.dispatchGenericMotionEvent(e);
  }

  @Override public boolean dispatchKeyEvent(KeyEvent e) {
    int src = e.getSource(); InputDevice d = e.getDevice(); nKey++;
    lastRaw = String.format(Locale.US, "key %s %s src=0x%x act=%d", d == null ? "?" : d.getName(), KeyEvent.keyCodeToString(e.getKeyCode()), src, e.getAction());
    // RC Plus / RC Plus 2: L1-L3 and R1-R3 are Android keys F1-F6 of the "gpio-keys" device, not of DJI's joystick, so they are taken by key code
    if (e.getKeyCode() >= KeyEvent.KEYCODE_F1 && e.getKeyCode() <= KeyEvent.KEYCODE_F6 && !(d != null && d.getKeyboardType() == InputDevice.KEYBOARD_TYPE_ALPHABETIC)) {
      int m = 1 << (e.getKeyCode() - KeyEvent.KEYCODE_F1); if (e.getAction() == KeyEvent.ACTION_DOWN) lrBits |= m; else if (e.getAction() == KeyEvent.ACTION_UP) lrBits &= ~m;
      return true;
    }
    boolean pad = (src & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (src & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
        || (d != null && !d.isVirtual() && d.getVendorId() == 0x2ca3);   // only the controller's own keys; keyboards and system keys go to the page
    if (!pad) return super.dispatchKeyEvent(e);
    int k = e.getKeyCode(); int i = keyOrder.indexOf(k);
    if (i < 0 && keyOrder.size() < 32) { keyOrder.add(k); i = keyOrder.size() - 1; }
    if (i >= 0) { if (e.getAction() == KeyEvent.ACTION_DOWN) bits |= (1 << i); else if (e.getAction() == KeyEvent.ACTION_UP) bits &= ~(1 << i); }
    if (devName.isEmpty() && d != null) devName = d.getName();
    lastInput = System.currentTimeMillis();
    return true;
  }

  /** "חיבור למחשב": manual fallback, used only over Wi-Fi (the computer's LAN address plus the 6-digit code its phone-remote
   * panel shows) - USB connects on its own now (see tryUsbAutoConnect in the tick loop), no dialog needed for it. */
  private void showConnectDialog() {
    SharedPreferences pr = getSharedPreferences("relay", Context.MODE_PRIVATE);
    LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); int pad = (int) (16 * getResources().getDisplayMetrics().density); box.setPadding(pad, pad, pad, pad);
    final EditText addr = new EditText(this); addr.setHint("כתובת:פורט מה-Wi-Fi, למשל 192.168.1.23:8787 (USB מתחבר לבד, בלי החלונית הזו)");
    addr.setText(pr.getString("addr", "")); box.addView(addr);
    final EditText code = new EditText(this); code.setHint("קוד בן 6 ספרות ממסך המחשב"); code.setInputType(InputType.TYPE_CLASS_NUMBER);
    box.addView(code);
    final TextView st = new TextView(this); st.setText(relayStatus); st.setPadding(0, pad / 2, 0, 0); box.addView(st);
    AlertDialog dlg = new AlertDialog.Builder(this).setTitle("חיבור למחשב").setView(box)
      .setPositiveButton("התחבר", null).setNegativeButton("סגור", null).setNeutralButton("התנתק", null).create();
    // Only our own buttons may close this: in fullscreen immersive mode, opening the numeric keyboard for the second
    // field (code) makes the system bars flash back in and the window resize under the dialog - with the defaults
    // (cancelable + "touch outside closes"), Android then reads that as a tap outside the dialog and dismisses it the
    // moment focus moves there. Also push the same immersive flags onto the dialog's own window, and resize instead
    // of pan when the keyboard opens, so the fields stay reachable without the window jumping around.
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

  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
}

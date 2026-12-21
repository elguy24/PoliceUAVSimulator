package com.policeuav.sim;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The simulator as a phone app. The simulator itself is not frozen inside the APK: it is the split build of the newest
 * GitHub release (update/latest.json + update/app/), downloaded into app storage by {@link SimStore} and served from
 * https://appassets.androidplatform.net/ so it works offline after the first download. A copy bundled in the APK
 * (assets/sim/) seeds the first run, so only the files that changed since are downloaded.
 *
 * window.AndroidApk (defined before the page loads; the simulator's TOUCHSPLIT1 switches to the phone UI on it):
 * exit(), version(), appVersion(), checkUpdate() -> window.__apkUpdate({state,version,notes}), relaunch(),
 * getAutoUpdate(), setAutoUpdate(bool).
 */
public class MainActivity extends Activity {
  static final String HOST = "appassets.androidplatform.net", START = "https://" + HOST + "/index.html";
  static final long PERIOD = 30 * 60 * 1000L;
  private WebView web;
  private FrameLayout root;
  private LinearLayout boot; private TextView bootMsg; private ProgressBar bootBar; private Button bootSkip;
  private SimStore store;
  private final Handler h = new Handler(Looper.getMainLooper());
  private final ExecutorService bg = Executors.newSingleThreadExecutor();
  private volatile boolean loaded = false, skipped = false, announced = false;
  private ValueCallback<Uri[]> fileCb;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    store = new SimStore(getFilesDir());
    root = new FrameLayout(this); root.setBackgroundColor(Color.BLACK);
    web = new WebView(this); web.setBackgroundColor(Color.BLACK);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(false);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {   // "import settings" / scenario files
        if (fileCb != null) fileCb.onReceiveValue(null); fileCb = cb;
        try { startActivityForResult(p.createIntent(), 7); } catch (Exception e) { fileCb = null; return false; }
        return true;
      }
    });
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (HOST.equals(r.getUrl().getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) {}   // outside links open in the browser
        return true;
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {   // the GPU/renderer died (low memory): start over instead of crashing
        recreate(); return true;
      }
    });
    web.addJavascriptInterface(new Bridge(), "AndroidApk");
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    buildBoot();
    setContentView(root);
    hideBars();
    bg.execute(this::start);
  }

  // ---------- start: seed from the APK, apply a staged update, check for a newer one, then load ----------
  private void start() {
    try { seedFromApk(); } catch (Throwable e) { status("העתקת הסימולטור מהאפליקציה נכשלה: " + e.getMessage(), -1); }
    try { store.promote(); } catch (Throwable e) {}
    if (auto() || !store.ready()) {
      status(store.ready() ? "בודק עדכונים לסימולטור…" : "מוריד את הסימולטור…", -1);
      if (store.ready()) runOnUiThread(() -> bootSkip.setVisibility(View.VISIBLE));
      SimStore.Result r = store.check((pct, msg) -> status(msg, pct));
      if (skipped) { report(r, false); return; }   // the pilot went on with the installed copy; the download finished in the background
      if ("ready".equals(r.state)) { try { store.promote(); } catch (Throwable e) {} }
      if (!store.ready()) {
        status("offline".equals(r.state)
          ? "אין חיבור לאינטרנט.\nבהפעלה הראשונה צריך אינטרנט כדי להוריד את הסימולטור (פעם אחת). התחבר ל-Wi-Fi או לנתונים ופתח את האפליקציה שוב."
          : "הורדת הסימולטור נכשלה (" + r.msg + ").\nבדוק את החיבור לאינטרנט ופתח את האפליקציה שוב.", -1);
        runOnUiThread(() -> { bootSkip.setText("נסה שוב"); bootSkip.setVisibility(View.VISIBLE); bootSkip.setOnClickListener(v -> { bootSkip.setVisibility(View.GONE); skipped = false; bg.execute(this::start); }); });
        return;
      }
    }
    runOnUiThread(this::load);
  }
  private void seedFromApk() throws Exception {
    String bv; try (InputStream in = getAssets().open("sim/version.txt")) { bv = new String(readAll(in), "UTF-8").trim(); } catch (Exception e) { return; }
    List<String> files = new ArrayList<>(); files.add("index.html");
    String[] fs = getAssets().list("sim/f"); if (fs != null) for (String n : fs) files.add("f/" + n);
    if (store.seed(bv, files, p -> getAssets().open("sim/" + p))) status("מכין את הסימולטור…", -1);
  }
  static byte[] readAll(InputStream in) throws Exception { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); return o.toByteArray(); }

  private void load() {
    if (loaded) return; loaded = true;
    root.removeView(boot);
    web.loadUrl(START);
    h.removeCallbacks(periodic); h.postDelayed(periodic, PERIOD);
    hideBars();
  }
  private final Runnable periodic = new Runnable() { @Override public void run() {
    if (auto()) bg.execute(() -> report(store.check(null), false));
    h.postDelayed(this, PERIOD);
  }};
  /** Tells the page the outcome of a check. Automatic checks only announce a newly downloaded version (once). */
  private void report(SimStore.Result r, boolean asked) {
    if (!asked && !("ready".equals(r.state) && !announced)) return;
    if ("ready".equals(r.state)) announced = true;
    final String js = "window.__apkUpdate&&window.__apkUpdate(" + r.json() + ")";
    runOnUiThread(() -> { if (loaded) web.evaluateJavascript(js, null); });
  }
  /** Serves the active copy at https://appassets.androidplatform.net/ (index.html and f/<hashed files>). */
  private WebResourceResponse serve(Uri u) {
    if (!HOST.equals(u.getHost())) return null;
    String p = u.getPath() == null ? "/" : u.getPath();
    if (p.equals("/")) p = "/index.html";
    File f = null;
    if (p.equals("/index.html")) f = new File(store.dir, "index.html");
    else if (p.startsWith("/f/") && p.indexOf('/', 3) < 0 && !p.contains("..")) f = new File(store.fdir, p.substring(3));
    Map<String, String> hd = new HashMap<>(); hd.put("Access-Control-Allow-Origin", "*"); hd.put("Cache-Control", "no-cache");
    try {
      if (f == null || !f.isFile()) throw new java.io.FileNotFoundException(p);
      String mime = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".json") ? "application/json" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
      WebResourceResponse r = new WebResourceResponse(mime, "utf-8", new FileInputStream(f)); r.setResponseHeaders(hd); return r;
    } catch (Exception e) {
      WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", new java.io.ByteArrayInputStream("Not Found".getBytes())); r.setStatusCodeAndReasonPhrase(404, "Not Found"); r.setResponseHeaders(hd); return r;
    }
  }

  // ---------- window.AndroidApk ----------
  class Bridge {
    @JavascriptInterface public boolean apk() { return true; }   // kept from the first phone app
    @JavascriptInterface public void exit() { runOnUiThread(MainActivity.this::exitApp); }
    @JavascriptInterface public String version() { return store.version(); }
    @JavascriptInterface public String appVersion() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
    @JavascriptInterface public String staged() { return store.staged(); }
    @JavascriptInterface public void checkUpdate() { bg.execute(() -> report(store.check(null), true)); }
    @JavascriptInterface public void relaunch() { runOnUiThread(MainActivity.this::relaunchSim); }
    @JavascriptInterface public boolean getAutoUpdate() { return auto(); }
    @JavascriptInterface public void setAutoUpdate(boolean on) { prefs().edit().putBoolean("auto", on).apply(); }
  }
  private SharedPreferences prefs() { return getSharedPreferences("upd", Context.MODE_PRIVATE); }
  private boolean auto() { return prefs().getBoolean("auto", true); }
  /** Applies the newly downloaded copy: the page is replaced, so nothing still running uses the old files. */
  private void relaunchSim() {
    web.loadUrl("about:blank");
    bg.execute(() -> { try { store.promote(); } catch (Throwable e) {} announced = false; runOnUiThread(() -> { web.clearCache(false); web.loadUrl(START); }); });
  }
  /** "יציאה": close the app completely (task removed from recents, process ended), not just hide the page. */
  private void exitApp() {
    try { web.loadUrl("about:blank"); } catch (Exception e) {}
    finishAndRemoveTask();
    h.postDelayed(() -> { android.os.Process.killProcess(android.os.Process.myPid()); System.exit(0); }, 250);
  }

  // ---------- first-run / update screen ----------
  private void buildBoot() {
    boot = new LinearLayout(this); boot.setOrientation(LinearLayout.VERTICAL); boot.setGravity(Gravity.CENTER); boot.setBackgroundColor(0xFF0B1220);
    int pad = (int) (24 * getResources().getDisplayMetrics().density); boot.setPadding(pad, pad, pad, pad);
    TextView t = new TextView(this); t.setText(getString(R.string.app_name)); t.setTextColor(Color.WHITE); t.setTextSize(24); t.setGravity(Gravity.CENTER); boot.addView(t);
    bootMsg = new TextView(this); bootMsg.setTextColor(0xFFCBD5E1); bootMsg.setTextSize(16); bootMsg.setGravity(Gravity.CENTER); bootMsg.setPadding(0, pad / 2, 0, pad / 2); boot.addView(bootMsg);
    bootBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal); bootBar.setMax(100); bootBar.setIndeterminate(true);
    boot.addView(bootBar, new LinearLayout.LayoutParams((int) (320 * getResources().getDisplayMetrics().density), -2));
    bootSkip = new Button(this); bootSkip.setText("המשך עם הגרסה המותקנת"); bootSkip.setVisibility(View.GONE);
    bootSkip.setOnClickListener(v -> { skipped = true; load(); });
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2); lp.topMargin = pad / 2; boot.addView(bootSkip, lp);
    root.addView(boot, new FrameLayout.LayoutParams(-1, -1));
  }
  private void status(String msg, int pct) {
    runOnUiThread(() -> { if (bootMsg == null) return; bootMsg.setText(msg); bootBar.setIndeterminate(pct < 0); if (pct >= 0) bootBar.setProgress(pct); });
  }

  // ---------- full screen, Back ----------
  private void hideBars() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
  }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }
  /** Back: on the main menu with nothing open, leave the app; otherwise do what Esc does (close the open window,
   * go back from a menu sub-screen, or leave the flight for the menu). */
  static final String BACK_JS = "(function(){try{var ov=document.getElementById('hub-overlay');"
    + "var vis=function(x){return x&&!x.classList.contains('hidden')&&x.getClientRects().length>0};"
    + "var o=['djim','menu','admin','gallery'].some(function(i){return vis(document.getElementById(i))})||[].some.call(document.querySelectorAll('[id^=modal-]'),vis);"
    + "var sub=document.querySelector('#ax .axs.on');var main=!sub||sub.id==='ax-h';"
    + "if(vis(ov)&&!o&&main)return 'exit';"
    + "(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,bubbles:true,cancelable:true}));return 'ok'}catch(e){return 'ok'}})()";
  @Override public boolean onKeyDown(int code, KeyEvent e) {
    if (code == KeyEvent.KEYCODE_BACK) {
      if (!loaded) { exitApp(); return true; }
      web.evaluateJavascript(BACK_JS, v -> { if ("\"exit\"".equals(v)) exitApp(); });
      return true;
    }
    return super.onKeyDown(code, e);
  }
  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req == 7 && fileCb != null) { fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null; }
    else super.onActivityResult(req, res, data);
  }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); hideBars(); }
  @Override protected void onDestroy() { h.removeCallbacksAndMessages(null); bg.shutdownNow(); super.onDestroy(); }
}

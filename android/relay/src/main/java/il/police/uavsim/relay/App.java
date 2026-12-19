package il.police.uavsim.relay;

import android.app.Application;
import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;

public class App extends Application {
  public static Throwable helperError;
  static File crashFile(Context c) { return new File(c.getFilesDir(), "crash.txt"); }
  static void save(Context c, String what, Throwable e) {
    try { StringWriter w = new StringWriter(); e.printStackTrace(new PrintWriter(w)); String s = what + "\n" + w; if (s.length() > 6000) s = s.substring(0, 6000);
      try (FileOutputStream o = new FileOutputStream(crashFile(c), true)) { o.write(s.getBytes("UTF-8")); } } catch (Throwable t) {}
  }
  @Override protected void attachBaseContext(Context base) {
    super.attachBaseContext(base);
    final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
    Thread.setDefaultUncaughtExceptionHandler((t, e) -> { save(this, "קריסה (" + t.getName() + ", " + getProcessNameSafe() + "):", e); if (prev != null) prev.uncaughtException(t, e); });
    try { androidx.multidex.MultiDex.install(this); com.cySdkyc.clx.Helper.install(this); }   // required by DJI Mobile SDK v5 before anything else
    catch (Throwable e) { helperError = e; save(this, "Helper.install נכשל:", e); }
  }
  String getProcessNameSafe() { try { return android.os.Build.VERSION.SDK_INT >= 28 ? Application.getProcessName() : "?"; } catch (Throwable e) { return "?"; } }
}

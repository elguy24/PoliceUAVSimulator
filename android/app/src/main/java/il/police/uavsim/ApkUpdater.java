package il.police.uavsim;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Updates this app itself from the GitHub release "rc-app": downloads the APK and hands it to Android's installer (one tap to confirm). */
public class ApkUpdater {
  public interface Progress { void on(String msg); }
  static final String URL_APK = "https://github.com/elguy24/PoliceUAVSimulator/releases/download/rc-app/PoliceUAVSimulator-RC.apk";

  /** Runs on a background thread. */
  public static void run(Activity a, Progress p) {
    try {
      if (android.os.Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
        p.on("צריך לאפשר לאפליקציה להתקין עדכונים: הפעל את המתג ואז חזור ולחץ שוב על העדכון.");
        a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
        return;
      }
      p.on("בודק גרסה חדשה…");
      HttpURLConnection c = (HttpURLConnection) new URL(URL_APK).openConnection(); c.setConnectTimeout(20000); c.setReadTimeout(60000); c.setInstanceFollowRedirects(true);
      if (c.getResponseCode() != 200) { p.on("העדכון נכשל: HTTP " + c.getResponseCode()); return; }
      long len = c.getContentLengthLong(), mine = new File(a.getApplicationInfo().sourceDir).length();
      if (len > 0 && len == mine) { p.on("האפליקציה כבר מעודכנת (אותו קובץ כמו בהורדה)."); c.disconnect(); return; }
      File dir = new File(a.getFilesDir(), "apkupdate"); dir.mkdirs(); File out = new File(dir, "update.apk"); out.delete();
      try (InputStream in = c.getInputStream(); FileOutputStream o = new FileOutputStream(out)) {
        byte[] b = new byte[1 << 16]; long done = 0; int n, last = -1;
        while ((n = in.read(b)) > 0) { o.write(b, 0, n); done += n; int pc = len > 0 ? (int) (done * 100 / len) : 0; if (pc != last) { last = pc; p.on("מוריד עדכון לאפליקציה… " + pc + "%"); } }
      }
      if (len > 0 && out.length() != len) { p.on("ההורדה נקטעה, נסה שוב."); return; }
      p.on("ההורדה הסתיימה. אשר את ההתקנה בחלון שנפתח.");
      Uri u = FileProvider.getUriForFile(a, a.getPackageName() + ".files", out);
      Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
      a.startActivity(i);
    } catch (Throwable e) { p.on("העדכון נכשל: " + e.getClass().getSimpleName() + " " + e.getMessage()); }
  }
}

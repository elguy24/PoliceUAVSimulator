package il.police.uavsim;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Keeps an up-to-date copy of the split simulator (update/app/) in the app's storage, like the desktop updater. */
public class SimStore {
  public interface Progress { void on(String msg); }
  static final String BASE = "https://raw.githubusercontent.com/elguy24/PoliceUAVSimulator/main/update/";
  final File dir;
  public SimStore(File filesDir) { dir = new File(filesDir, "sim"); }
  public boolean ready() { return new File(dir, ".ok").exists() && new File(dir, "index.html").exists(); }

  static byte[] get(String u) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(60000);
    if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
    try (InputStream in = c.getInputStream()) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); return o.toByteArray(); }
  }
  static String sha(byte[] d) throws Exception { StringBuilder s = new StringBuilder(); for (byte x : MessageDigest.getInstance("SHA-256").digest(d)) s.append(String.format("%02x", x)); return s.toString(); }

  /** Returns the installed version, or throws when offline and nothing is installed yet. */
  public String update(Progress p) throws Exception {
    JSONObject m = new JSONObject(new String(get(BASE + "latest.json?t=" + System.currentTimeMillis()), "UTF-8"));
    String ver = m.optString("version"); File vf = new File(dir, ".ok");
    if (ready() && ver.equals(new String(java.nio.file.Files.readAllBytes(vf.toPath()), "UTF-8").trim())) return ver;
    JSONArray fs = m.getJSONObject("app").getJSONArray("files"); dir.mkdirs(); vf.delete();
    Set<String> keep = new HashSet<>(); long total = 0, done = 0;
    for (int i = 0; i < fs.length(); i++) total += fs.getJSONObject(i).optLong("size");
    for (int i = 0; i < fs.length(); i++) {
      JSONObject f = fs.getJSONObject(i); String path = f.getString("p"), h = f.getString("sha256");
      if (path.contains("..")) continue; keep.add(path);
      File out = new File(dir, path); out.getParentFile().mkdirs();
      if (!(out.exists() && out.length() == f.optLong("size") && !path.equals("index.html"))) {
        p.on(String.format("מוריד את הסימולטור (גרסה %s)… %d%%", ver, total > 0 ? done * 100 / total : 0));
        byte[] d = get(BASE + "app/" + path);
        if (!sha(d).equals(h)) throw new Exception("קובץ פגום: " + path);
        File tmp = new File(out.getPath() + ".tmp"); try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(d); } tmp.renameTo(out);
      }
      done += f.optLong("size");
    }
    File fd = new File(dir, "f"); String[] old = fd.list(); if (old != null) for (String n : old) if (!keep.contains("f/" + n)) new File(fd, n).delete();
    try (FileOutputStream o = new FileOutputStream(vf)) { o.write(ver.getBytes("UTF-8")); }
    return ver;
  }
}

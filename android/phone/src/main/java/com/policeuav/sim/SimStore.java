package com.policeuav.sim;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import javax.net.ssl.SSLException;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Keeps an up-to-date copy of the split simulator (update/app/ of a GitHub release: index.html + f/name.hash.js|css)
 * in the app's storage, like the desktop updater and the RC app. No Android classes here (only org.json), so the
 * download / verify / stage / promote logic also runs in a plain JVM test harness.
 *
 * Layout of {@code dir}:
 *   index.html, .files, .ok          the active copy (.ok = its version, written last = "complete")
 *   f/                               every hashed file; shared by the active and the staged copy (names never clash)
 *   next.html, next.files, next.notes, next.ver   a newer copy downloaded while the old one runs (next.ver written last)
 * A staged copy becomes active only in {@link #promote()}, which the activity calls before (re)loading the page,
 * so a page that is running never sees its files change.
 */
public class SimStore {
  public interface Progress { void on(int pct, String msg); }
  /** Result of a check: state is latest | ready | offline | error (the values the simulator's __apkUpdate expects). */
  public static class Result {
    public final String state, version, notes, msg;
    Result(String s, String v, String n, String m) { state = s; version = v == null ? "" : v; notes = n == null ? "" : n; msg = m == null ? "" : m; }
    public JSONObject json() { JSONObject o = new JSONObject(); try { o.put("state", state); o.put("version", version); o.put("notes", notes); if (!msg.isEmpty()) o.put("msg", msg); } catch (Exception e) {} return o; }
  }

  public static String BASE = "https://raw.githubusercontent.com/elguy24/PoliceUAVSimulator/main/update/";
  public final File dir, fdir;
  public SimStore(File filesDir) { dir = new File(filesDir, "sim"); fdir = new File(dir, "f"); }

  // ---------- small file helpers ----------
  static String read(File f) { try { return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8).trim(); } catch (Exception e) { return ""; } }
  static void write(File f, String s) throws IOException {
    File t = new File(f.getPath() + ".tmp"); try (FileOutputStream o = new FileOutputStream(t)) { o.write(s.getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); }
    if (!t.renameTo(f)) { f.delete(); if (!t.renameTo(f)) throw new IOException("rename " + f); }
  }
  static List<String> lines(File f) { List<String> r = new ArrayList<>(); for (String s : read(f).split("\n")) if (!s.trim().isEmpty()) r.add(s.trim()); return r; }
  static String hex(byte[] d) { StringBuilder s = new StringBuilder(); for (byte x : d) s.append(String.format("%02x", x)); return s.toString(); }

  /** Compares dotted versions numerically (1.9.251 > 1.9.99); non-numbers count as 0. */
  public static int cmp(String a, String b) {
    String[] x = (a == null ? "" : a).split("\\."), y = (b == null ? "" : b).split("\\.");
    for (int i = 0; i < Math.max(x.length, y.length); i++) {
      long p = i < x.length ? num(x[i]) : 0, q = i < y.length ? num(y[i]) : 0;
      if (p != q) return p < q ? -1 : 1;
    }
    return 0;
  }
  static long num(String s) { try { return Long.parseLong(s.replaceAll("[^0-9].*$", "")); } catch (Exception e) { return 0; } }

  // ---------- state ----------
  /** The active copy is complete: marker, page and every file it lists are on disk. */
  public synchronized boolean ready() {
    if (!new File(dir, ".ok").exists() || !new File(dir, "index.html").exists()) return false;
    for (String p : lines(new File(dir, ".files"))) if (!new File(dir, p).exists()) return false;
    return true;
  }
  public synchronized String version() { return ready() ? read(new File(dir, ".ok")) : ""; }
  /** Version of a fully downloaded copy waiting for the next (re)load, or "". */
  public synchronized String staged() { return new File(dir, "next.ver").exists() && new File(dir, "next.html").exists() ? read(new File(dir, "next.ver")) : ""; }
  public synchronized String stagedNotes() { return read(new File(dir, "next.notes")); }

  /** Makes a staged copy the active one and deletes hashed files neither copy uses. Call only while no page is loaded from here
   * (before the first load, or right before a reload). Returns true when the active copy changed. */
  public synchronized boolean promote() throws IOException {
    String nv = staged(); boolean changed = false;
    if (!nv.isEmpty()) {
      new File(dir, ".ok").delete();
      File idx = new File(dir, "index.html"); idx.delete();
      if (!new File(dir, "next.html").renameTo(idx)) throw new IOException("rename next.html");
      File nf = new File(dir, ".files"); nf.delete(); new File(dir, "next.files").renameTo(nf);
      write(new File(dir, ".notes"), read(new File(dir, "next.notes")));
      write(new File(dir, ".ok"), nv);
      new File(dir, "next.ver").delete(); new File(dir, "next.notes").delete();
      changed = true;
    }
    cleanup();
    return changed;
  }
  /** Deletes f/ files that neither the active nor a staged copy lists, and stray .tmp files. */
  synchronized void cleanup() {
    Set<String> keep = new HashSet<>(lines(new File(dir, ".files")));
    if (!staged().isEmpty()) keep.addAll(lines(new File(dir, "next.files")));
    String[] old = fdir.list(); if (old != null) for (String n : old) if (!keep.contains("f/" + n)) new File(fdir, n).delete();
  }

  /** Installs a copy shipped inside the APK (first run, or the APK carries a newer one than what is stored).
   *  {@code src} opens a bundled path ("index.html", "f/x.js") as a stream. */
  public interface Opener { InputStream open(String path) throws IOException; }
  public synchronized boolean seed(String bundledVersion, List<String> bundledFiles, Opener src) throws IOException {
    if (bundledVersion == null || bundledVersion.isEmpty()) return false;
    if (ready() && cmp(version(), bundledVersion) >= 0) return false;
    if (cmp(staged(), bundledVersion) >= 0 && !staged().isEmpty()) return false;
    fdir.mkdirs();
    byte[] buf = new byte[1 << 16];
    for (String p : bundledFiles) {
      if (p.contains("..") || !(p.equals("index.html") || p.startsWith("f/"))) continue;
      File out = new File(dir, p.equals("index.html") ? "next.html" : p); if (out.exists() && !p.equals("index.html")) continue;
      File tmp = new File(out.getPath() + ".tmp");
      try (InputStream in = src.open(p); OutputStream o = new FileOutputStream(tmp)) { int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); }
      if (!tmp.renameTo(out)) throw new IOException("rename " + out);
    }
    List<String> fs = new ArrayList<>(); for (String p : bundledFiles) if (p.startsWith("f/")) fs.add(p);
    write(new File(dir, "next.files"), String.join("\n", fs));
    write(new File(dir, "next.notes"), "");
    write(new File(dir, "next.ver"), bundledVersion);
    return true;
  }

  // ---------- network ----------
  static HttpURLConnection open(String u) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(60000);
    c.setRequestProperty("Cache-Control", "no-cache");
    int rc = c.getResponseCode(); if (rc != 200) { c.disconnect(); throw new IOException("HTTP " + rc); }
    return c;
  }
  static byte[] get(String u) throws IOException {
    HttpURLConnection c = open(u);
    try (InputStream in = c.getInputStream()) { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); return o.toByteArray(); }
    finally { c.disconnect(); }
  }
  /** Streams a file to disk while hashing it; the file appears under its real name only when the SHA-256 matches. */
  interface Bytes { void add(long n); }
  static void fetch(String u, File out, String sha, Bytes prog) throws Exception {
    HttpURLConnection c = open(u); File tmp = new File(out.getPath() + ".tmp"); MessageDigest md = MessageDigest.getInstance("SHA-256");
    try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(tmp)) {
      byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) { o.write(b, 0, n); md.update(b, 0, n); prog.add(n); }
    } finally { c.disconnect(); }
    if (!hex(md.digest()).equalsIgnoreCase(sha)) { tmp.delete(); throw new Exception("קובץ פגום: " + out.getName()); }
    out.delete(); if (!tmp.renameTo(out)) throw new IOException("rename " + out);
  }
  static boolean offline(Throwable e) {
    for (Throwable t = e; t != null; t = t.getCause())
      if (t instanceof UnknownHostException || t instanceof ConnectException || t instanceof SocketTimeoutException || t instanceof SSLException || t instanceof java.net.NoRouteToHostException) return true;
    return false;
  }

  /**
   * Checks GitHub for a newer simulator and, if there is one, downloads it as the staged copy (only the hashed files that
   * are not on disk yet, each checked by SHA-256). Never touches the active copy. Returns:
   * latest (the active copy is the newest), ready (a newer copy is staged: reload to use it), offline, or error.
   */
  public synchronized Result check(Progress p) {
    String ver = "", notes = "";
    try {
      JSONObject m = new JSONObject(new String(get(BASE + "latest.json?t=" + System.currentTimeMillis()), StandardCharsets.UTF_8));
      ver = m.optString("version"); notes = m.optString("notes");
      if (ver.isEmpty()) return new Result("error", "", "", "latest.json ללא גרסה");
      String cur = version(), st = staged();
      if (ready() && cmp(cur, ver) >= 0) return new Result("latest", cur, read(new File(dir, ".notes")), null);
      if (!st.isEmpty() && cmp(st, ver) >= 0) return new Result("ready", st, stagedNotes(), null);
      JSONObject app = m.getJSONObject("app"); JSONArray fs = app.getJSONArray("files");
      String base = BASE + app.optString("base", "app/");
      fdir.mkdirs();
      long total = 0; final long[] done = {0};
      List<JSONObject> need = new ArrayList<>(); List<String> list = new ArrayList<>(); String idxSha = null;
      for (int i = 0; i < fs.length(); i++) {
        JSONObject f = fs.getJSONObject(i); String path = f.getString("p");
        if (path.contains("..") || path.startsWith("/")) continue;
        if (path.equals("index.html")) { idxSha = f.getString("sha256"); need.add(f); total += f.optLong("size"); continue; }
        if (!path.startsWith("f/") || path.indexOf('/', 2) >= 0) continue;
        list.add(path);
        File out = new File(dir, path);
        if (out.exists() && out.length() == f.optLong("size")) continue;   // hashed name + same size = the same file
        need.add(f); total += f.optLong("size");
      }
      if (idxSha == null) return new Result("error", ver, notes, "latest.json ללא index.html");
      final long tot = total; final String fv = ver;
      for (JSONObject f : need) {
        String path = f.getString("p");
        File out = new File(dir, path.equals("index.html") ? "next.html" : path);
        fetch(base + path, out, f.getString("sha256"), n -> {
          long before = done[0]; done[0] += n;
          if (p != null && (done[0] >> 20) != (before >> 20)) p.on(tot > 0 ? (int) (done[0] * 100 / tot) : 0, String.format("מוריד את הסימולטור (גרסה %s)… %d / %d MB", fv, done[0] >> 20, tot >> 20));
        });
      }
      new File(dir, "next.ver").delete();
      write(new File(dir, "next.files"), String.join("\n", list));
      write(new File(dir, "next.notes"), notes);
      write(new File(dir, "next.ver"), ver);
      return new Result("ready", ver, notes, null);
    } catch (Throwable e) {
      if (offline(e)) return new Result("offline", version(), "", e.toString());
      return new Result("error", ver, notes, e.getMessage() == null ? e.toString() : e.getMessage());
    }
  }
}

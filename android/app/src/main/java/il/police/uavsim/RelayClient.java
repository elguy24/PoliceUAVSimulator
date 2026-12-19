package il.police.uavsim;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Sends this controller's stick/button data to the police-uav-simulator running in a browser on another
 * computer (desktop app or plain browser tab), over the same phone-remote protocol the Android phone page
 * already uses ({@code phone_server.js}: POST /pair with a 6-digit code shown on the computer's screen, then
 * POST /cmd?t=<token> with {c:'rcax', ...}). Works over Wi-Fi (the computer's LAN address) or over a USB cable
 * once the computer has run "adb reverse tcp:<port> tcp:<port>" (then host is 127.0.0.1).
 */
public class RelayClient {
  public interface StatusListener { void on(String status, boolean connected); }
  private final StatusListener listener;
  private final ExecutorService io = Executors.newSingleThreadExecutor();
  private volatile String base = "", token = "";
  private final AtomicBoolean busy = new AtomicBoolean(false);
  public volatile boolean connected = false;

  public RelayClient(StatusListener l) { listener = l; }

  /** host:port as typed by Guy (e.g. "192.168.1.23:8787" or "127.0.0.1:8787" for USB), and the 6-digit code shown on the computer. */
  public void connect(String hostPort, String code) {
    connected = false; token = ""; base = "http://" + hostPort.trim();
    io.submit(() -> {
      try {
        JSONObject req = new JSONObject(); req.put("code", code.trim());
        JSONObject res = postJson(base + "/pair", req, null);
        String t = res.optString("t", "");
        if (t.isEmpty()) { listener.on("קוד שגוי או שפג תוקפו. בדוק את הקוד על מסך המחשב ונסה שוב.", false); return; }
        token = t; connected = true; listener.on("מחובר ✓", true);
      } catch (Exception e) { listener.on("לא ניתן להתחבר: " + e.getMessage(), false); }
    });
  }

  public void disconnect() { connected = false; token = ""; listener.on("מנותק.", false); }

  /** Fire-and-forget: drops this tick's packet rather than queue up if the previous send has not finished yet (keeps input live, never stale). */
  public void send(JSONObject rcax) {
    if (!connected || token.isEmpty() || !busy.compareAndSet(false, true)) return;
    final String b = base, t = token;
    io.submit(() -> {
      try { postJson(b + "/cmd?t=" + t, rcax, null); }
      catch (Exception e) { connected = false; listener.on("החיבור נותק: " + e.getMessage(), false); }
      finally { busy.set(false); }
    });
  }

  private static JSONObject postJson(String url, JSONObject body, Void unused) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setRequestMethod("POST"); c.setDoOutput(true); c.setConnectTimeout(2500); c.setReadTimeout(2500);
    c.setRequestProperty("Content-Type", "application/json");
    byte[] d = body.toString().getBytes("UTF-8"); c.setFixedLengthStreamingMode(d.length);
    try (OutputStream o = c.getOutputStream()) { o.write(d); }
    int code = c.getResponseCode();
    java.io.InputStream in = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
    String resp = ""; if (in != null) { java.io.ByteArrayOutputStream o2 = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[1024]; int n; while ((n = in.read(buf)) > 0) o2.write(buf, 0, n); resp = o2.toString("UTF-8"); }
    if (code == 204 || resp.isEmpty()) return new JSONObject();
    try { return new JSONObject(resp); } catch (Exception e) { if (code < 200 || code >= 300) throw new Exception("HTTP " + code); return new JSONObject(); }
  }
}

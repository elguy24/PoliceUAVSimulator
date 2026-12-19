package il.police.uavsim.relay;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Sends this controller's stick/button data to the police-uav-simulator running on another computer (desktop
 * app), over the same phone-remote protocol the Android phone page already uses ({@code phone_server.js}:
 * POST /pair[-usb] -> token, then POST /cmd?t=<token> with {c:'rcax', ...}).
 * Two paths: (1) USB, fully automatic - {@link #tryUsbAutoConnect()} is polled while not connected; the
 * desktop app itself runs "adb reverse" for a recognized controller, so a loopback POST to /pair-usb succeeds
 * with no code and no pilot action at all. (2) Wi-Fi, manual - {@link #connect(String, String)} with the
 * computer's LAN address and the 6-digit code it shows, for when USB isn't an option.
 * Copy of il.police.uavsim.RelayClient (the simulator app), kept identical, for this separate lightweight app.
 */
public class RelayClient {
  public interface StatusListener { void on(String status, boolean connected); }
  private final StatusListener listener;
  private final ExecutorService io = Executors.newSingleThreadExecutor();
  private volatile String base = "", token = "";
  private final AtomicBoolean busy = new AtomicBoolean(false);
  private final AtomicBoolean usbProbing = new AtomicBoolean(false);
  public volatile boolean connected = false;
  public volatile boolean usb = false;   // true once connected via the silent USB path (no code typed)

  public RelayClient(StatusListener l) { listener = l; }

  /**
   * Called every couple of seconds while not connected. If the computer has "adb reverse"d one of these ports onto this
   * same USB-debugging link (the desktop app does this itself for a recognized controller, see phone_server.js), a POST
   * to 127.0.0.1:<port>/pair-usb succeeds with no code - that loopback reachability over an authorized USB link IS the
   * credential. Silent: never shows anything to the pilot unless it actually connects.
   */
  public void tryUsbAutoConnect() {
    if (connected || !usbProbing.compareAndSet(false, true)) return;
    io.submit(() -> {
      try {
        for (int port = 8787; port <= 8800; port++) {
          String b = "http://127.0.0.1:" + port;
          try {
            JSONObject res = postJson(b + "/pair-usb", new JSONObject(), null);
            String t = res.optString("t", "");
            if (!t.isEmpty()) { base = b; token = t; usb = true; connected = true; listener.on("מחובר למחשב דרך USB ✓", true); return; }
          } catch (Exception inner) { /* this port: not it, or nothing is listening there yet - try the next one */ }
        }
      } finally { usbProbing.set(false); }
    });
  }

  /** host:port as typed by Guy (e.g. "192.168.1.23:8787" or "127.0.0.1:8787" for USB), and the 6-digit code shown on the computer. */
  public void connect(String hostPort, String code) {
    connected = false; usb = false; token = ""; base = "http://" + hostPort.trim();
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

  public void disconnect() { connected = false; usb = false; token = ""; listener.on("מנותק.", false); }

  /** Fire-and-forget: drops this tick's packet rather than queue up if the previous send has not finished yet (keeps input live, never stale). */
  public void send(JSONObject rcax) {
    if (!connected || token.isEmpty() || !busy.compareAndSet(false, true)) return;
    final String b = base, t = token;
    io.submit(() -> {
      try { postJson(b + "/cmd?t=" + t, rcax, null); }
      catch (Exception e) { connected = false; usb = false; listener.on("החיבור נותק: " + e.getMessage(), false); }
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

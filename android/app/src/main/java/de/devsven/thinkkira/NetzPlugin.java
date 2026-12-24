package de.devsven.thinkkira;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Collections;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * ThinkKira-Geräte im WLAN finden: mDNS-Dienst „_meshtastic._tcp“ (die Firmware meldet dazu tk_model und thinkkira-Version)
 * und die Pi-Brücke von Jarvis: „_thinkkira._tcp“ (Eintrag mit bruecke = true).
 * Aufruf aus der Oberfläche: Capacitor.Plugins.TkNetz.suche({ dauer: 4000 }) → { geraete: [{ name, host, port, model, version }] }
 */
@CapacitorPlugin(
    name = "TkNetz",
    // Android 17 (API 37): Zugriff aufs lokale Netz braucht ACCESS_LOCAL_NETWORK. Ohne sie zeigt Android bei jeder mDNS-Suche
    // ein Auswahlfenster „Gerät zum Verbinden auswählen“, und HTTP zu Geräten im WLAN ist gesperrt. Einmal erlauben reicht.
    permissions = { @Permission(alias = "netz", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }) }
)
public class NetzPlugin extends Plugin {

    private static final String[] TYPEN = { "_meshtastic._tcp.", "_thinkkira._tcp." };

    private boolean brauchtErlaubnis() {
        return Build.VERSION.SDK_INT >= 37 && getPermissionState("netz") != PermissionState.GRANTED;
    }

    // Erlaubnis für das lokale Netz einmal holen (gleiche Gruppe wie Bluetooth „Geräte in der Nähe“)
    @PluginMethod
    public void erlaubnis(PluginCall call) {
        if (!brauchtErlaubnis()) {
            JSObject r = new JSObject();
            r.put("erlaubt", true);
            call.resolve(r);
            return;
        }
        requestPermissionForAlias("netz", call, "nachErlaubnis");
    }

    @PermissionCallback
    private void nachErlaubnis(PluginCall call) {
        JSObject r = new JSObject();
        r.put("erlaubt", !brauchtErlaubnis());
        call.resolve(r);
    }

    @PermissionCallback
    private void nachErlaubnisSuche(PluginCall call) {
        if (brauchtErlaubnis()) {
            call.reject("Erlaubnis für das lokale Netzwerk fehlt (Einstellungen → Apps → ThinkKira → Berechtigungen → Geräte in der Nähe).", "KEINE_ERLAUBNIS");
            return;
        }
        sucheStarten(call);
    }

    // Hintergrund-Dienst an/aus (an = Geräte verbunden oder Vorgang läuft)
    @PluginMethod
    public void dienst(PluginCall call) {
        try {
            if (Boolean.TRUE.equals(call.getBoolean("an", false))) VerbindungsDienst.zeigen(getContext(), call.getString("text", "Gerät verbunden"));
            else VerbindungsDienst.stoppen(getContext());
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void suche(PluginCall call) {
        // Ohne Erlaubnis nie suchen: sonst erscheint das Auswahlfenster von Android
        if (brauchtErlaubnis()) {
            requestPermissionForAlias("netz", call, "nachErlaubnisSuche");
            return;
        }
        sucheStarten(call);
    }

    private void sucheStarten(PluginCall call) {
        final int dauer = Math.max(1500, Math.min(15000, call.getInt("dauer", 4000)));
        final Context ctx = getContext();
        final NsdManager nsd = (NsdManager) ctx.getSystemService(Context.NSD_SERVICE);
        final WifiManager wifi = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        final WifiManager.MulticastLock lock = wifi != null ? wifi.createMulticastLock("thinkkira-mdns") : null;
        if (lock != null) lock.acquire();

        final Map<String, JSObject> gefunden = new LinkedHashMap<>();
        final ArrayDeque<NsdServiceInfo> warteschlange = new ArrayDeque<>();
        final boolean[] loest = { false };
        final Handler h = new Handler(Looper.getMainLooper());

        final Runnable[] naechste = new Runnable[1];
        naechste[0] = () -> {
            if (loest[0] || warteschlange.isEmpty()) return;
            loest[0] = true;
            NsdServiceInfo info = warteschlange.poll();
            nsd.resolveService(info, new NsdManager.ResolveListener() {
                @Override
                public void onResolveFailed(NsdServiceInfo s, int fehler) {
                    loest[0] = false;
                    h.post(naechste[0]);
                }

                @Override
                public void onServiceResolved(NsdServiceInfo s) {
                    if (s.getHost() != null) {
                        JSObject g = new JSObject();
                        g.put("name", s.getServiceName());
                        g.put("host", s.getHost().getHostAddress());
                        g.put("port", s.getPort());
                        boolean bruecke = String.valueOf(s.getServiceType()).contains("_thinkkira");
                        if (bruecke) g.put("bruecke", true);
                        Map<String, byte[]> a = s.getAttributes();
                        g.put("model", txt(a, "tk_model"));
                        g.put("version", txt(a, "thinkkira"));
                        g.put("kurzname", txt(a, "shortname"));
                        synchronized (gefunden) {
                            gefunden.put((bruecke ? "b:" : "") + s.getHost().getHostAddress(), g);
                        }
                    }
                    loest[0] = false;
                    h.post(naechste[0]);
                }
            });
        };

        // Je Dienst ein eigener Zuhörer (Android erlaubt keinen Zuhörer für zwei Suchen)
        final NsdManager.DiscoveryListener[] suchen = new NsdManager.DiscoveryListener[TYPEN.length];
        for (int i = 0; i < suchen.length; i++) suchen[i] = new NsdManager.DiscoveryListener() {
            @Override public void onStartDiscoveryFailed(String t, int f) {}
            @Override public void onStopDiscoveryFailed(String t, int f) {}
            @Override public void onDiscoveryStarted(String t) {}
            @Override public void onDiscoveryStopped(String t) {}
            @Override public void onServiceLost(NsdServiceInfo s) {}

            @Override
            public void onServiceFound(NsdServiceInfo s) {
                h.post(() -> {
                    warteschlange.add(s);
                    naechste[0].run();
                });
            }
        };

        try {
            for (int i = 0; i < TYPEN.length; i++) nsd.discoverServices(TYPEN[i], NsdManager.PROTOCOL_DNS_SD, suchen[i]);
        } catch (Exception e) {
            if (lock != null && lock.isHeld()) lock.release();
            call.reject("Suche im WLAN nicht möglich: " + e.getMessage());
            return;
        }

        h.postDelayed(() -> {
            for (NsdManager.DiscoveryListener suche : suchen) {
                try {
                    nsd.stopServiceDiscovery(suche);
                } catch (Exception ignored) {
                }
            }
            if (lock != null && lock.isHeld()) lock.release();
            JSArray liste = new JSArray();
            synchronized (gefunden) {
                for (JSObject g : gefunden.values()) liste.put(g);
            }
            JSObject r = new JSObject();
            r.put("geraete", liste);
            call.resolve(r);
        }, dauer);
    }

    private static String txt(Map<String, byte[]> a, String k) {
        byte[] v = a == null ? null : a.get(k);
        return v == null ? "" : new String(v, StandardCharsets.UTF_8);
    }

    // ---------- Update ohne Internet am Gerät ----------
    // Firmware aus GitHub laden und kurz im WLAN bereitstellen: http://<Handy-IP>:<Port>/<zufall>/<name>.bin
    private ServerSocket server;
    private volatile int abrufe = 0, fertig = 0;

    @PluginMethod
    public void bereitstellen(PluginCall call) {
        final String quelle = call.getString("quelle", "");
        final String name = call.getString("name", "");
        final String geraet = call.getString("geraet", "");
        if (!quelle.startsWith("https://github.com/Kirakodo/") || !name.matches("[A-Za-z0-9._-]{1,60}\\.bin")) {
            call.reject("Adresse ungültig");
            return;
        }
        new Thread(() -> {
            try {
                String ip = lanAdresse(geraet);
                if (ip == null) throw new Exception("Kein WLAN gefunden");
                final byte[] daten = lade(quelle);
                ende();
                byte[] zufall = new byte[8];
                new SecureRandom().nextBytes(zufall);
                StringBuilder sb = new StringBuilder("/");
                for (byte b : zufall) sb.append(String.format("%02x", b));
                final String pfad = sb.append('/').append(name).toString();
                final ServerSocket ss = new ServerSocket(0);
                server = ss;
                abrufe = 0;
                fertig = 0;
                Thread t = new Thread(() -> dienen(ss, pfad, daten));
                t.setDaemon(true);
                t.start();
                new Handler(Looper.getMainLooper()).postDelayed(() -> { if (server == ss) ende(); }, 15 * 60 * 1000);
                JSObject r = new JSObject();
                r.put("url", "http://" + ip + ":" + ss.getLocalPort() + pfad);
                r.put("groesse", daten.length);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
            }
        }).start();
    }

    @PluginMethod
    public void bereitstellung(PluginCall call) {
        JSObject r = new JSObject();
        r.put("abrufe", abrufe);
        r.put("fertig", fertig);
        r.put("aktiv", server != null);
        call.resolve(r);
    }

    @PluginMethod
    public void bereitstellenEnde(PluginCall call) {
        ende();
        call.resolve();
    }

    private synchronized void ende() {
        try {
            if (server != null) server.close();
        } catch (Exception ignored) {}
        server = null;
    }

    /**
     * Wetter für das GAT vom eigenen WeatherNow-Server (eigenes Zertifikat): wetter({ url, token, zertifikat }).
     * Ein normales Zertifikat prüft Android selbst. Sonst zählt der Fingerabdruck: leer = beim ersten Mal annehmen und
     * zurückgeben, danach muss er gleich sein. Passt er nicht, wird abgebrochen, bevor der Token gesendet wird.
     */
    @PluginMethod
    public void wetter(PluginCall call) {
        final String adresse = call.getString("url", ""), token = call.getString("token", ""), bekannt = call.getString("zertifikat", "");
        new Thread(() -> {
            JSObject r = new JSObject();
            Fingerabdruck pruefer = null;
            HttpURLConnection c = null;
            try {
                URL url = new URL(adresse);
                if (!url.getProtocol().matches("https?") || !"/api/v1/weather".equals(url.getPath())) throw new Exception("Adresse nicht erlaubt");
                c = (HttpURLConnection) url.openConnection();
                if (c instanceof HttpsURLConnection) {
                    pruefer = new Fingerabdruck(bekannt);
                    final Fingerabdruck p = pruefer;
                    SSLContext ssl = SSLContext.getInstance("TLS");
                    ssl.init(null, new TrustManager[] { p }, null);
                    HttpsURLConnection s = (HttpsURLConnection) c;
                    s.setSSLSocketFactory(ssl.getSocketFactory());
                    // Eigenes Zertifikat: Der Fingerabdruck steht für den Server, der Name darin passt meist nicht
                    final HostnameVerifier normal = HttpsURLConnection.getDefaultHostnameVerifier();
                    s.setHostnameVerifier((name, sitzung) -> !p.gesehen.isEmpty() || normal.verify(name, sitzung));
                }
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("User-Agent", "ThinkKira-Android");
                int code = c.getResponseCode();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream()) {
                    byte[] puffer = new byte[2048];
                    int n;
                    while (in != null && out.size() < 8192 && (n = in.read(puffer)) > 0) out.write(puffer, 0, n);
                }
                r.put("status", code);
                r.put("text", new String(out.toByteArray(), StandardCharsets.UTF_8));
                r.put("zertifikat", pruefer == null ? "" : pruefer.gesehen);
                call.resolve(r);
            } catch (Exception e) {
                if (pruefer != null && pruefer.fremd) {
                    r.put("fremd", true);
                    call.resolve(r);
                } else call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    private static final class Fingerabdruck implements X509TrustManager {
        final String bekannt;
        volatile String gesehen = "";
        volatile boolean fremd = false;
        private final X509TrustManager normal;

        Fingerabdruck(String bekannt) throws Exception {
            this.bekannt = bekannt == null ? "" : bekannt;
            TrustManagerFactory f = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            f.init((KeyStore) null);
            normal = (X509TrustManager) f.getTrustManagers()[0];
        }

        @Override
        public void checkClientTrusted(X509Certificate[] kette, String art) throws CertificateException {
            throw new CertificateException("nicht vorgesehen");
        }

        @Override
        public void checkServerTrusted(X509Certificate[] kette, String art) throws CertificateException {
            try {
                normal.checkServerTrusted(kette, art);
                return;
            } catch (CertificateException eigenes) {
                // eigenes Zertifikat: weiter mit dem Fingerabdruck
            }
            try {
                byte[] h = MessageDigest.getInstance("SHA-256").digest(kette[0].getEncoded());
                gesehen = "sha256/" + Base64.encodeToString(h, Base64.NO_WRAP);
            } catch (NoSuchAlgorithmException e) {
                throw new CertificateException(e);
            }
            if (!bekannt.isEmpty() && !bekannt.equals(gesehen)) {
                fremd = true;
                throw new CertificateException("anderes Zertifikat als beim letzten Mal");
            }
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return normal.getAcceptedIssuers();
        }
    }

    private static byte[] lade(String adresse) throws Exception {
        URL url = new URL(adresse);
        for (int i = 0; i < 6; i++) {
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "ThinkKira-Android");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                url = new URL(url, c.getHeaderField("Location"));
                if (!"https".equals(url.getProtocol())) throw new Exception("Weiterleitung ungültig");
                c.disconnect();
                continue;
            }
            if (code != 200) throw new Exception("Download fehlgeschlagen (" + code + ")");
            try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] puffer = new byte[16384];
                int n;
                while ((n = in.read(puffer)) > 0) out.write(puffer, 0, n);
                return out.toByteArray();
            }
        }
        throw new Exception("Zu viele Weiterleitungen");
    }

    private void dienen(ServerSocket ss, String pfad, byte[] daten) {
        while (!ss.isClosed()) {
            try (Socket s = ss.accept()) {
                s.setSoTimeout(30000);
                InputStream in = s.getInputStream();
                StringBuilder kopf = new StringBuilder();
                int b;
                while ((b = in.read()) >= 0 && kopf.length() < 4096) {
                    kopf.append((char) b);
                    if (kopf.length() >= 4 && kopf.substring(kopf.length() - 4).equals("\r\n\r\n")) break;
                }
                String[] zeile = kopf.toString().split("\r\n", 2)[0].split(" ");
                OutputStream out = s.getOutputStream();
                boolean head = zeile.length > 1 && zeile[0].equals("HEAD");
                if (zeile.length < 2 || !(head || zeile[0].equals("GET")) || !zeile[1].equals(pfad)) {
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                    continue;
                }
                out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: " + daten.length
                        + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                if (!head) {
                    abrufe++;
                    out.write(daten);
                    out.flush();
                    fertig++;
                }
            } catch (Exception ignored) {
                // nächste Anfrage (Gerät versucht es bis zu dreimal)
            }
        }
    }

    // Eigene IPv4 im WLAN, möglichst im selben /24-Netz wie das Gerät
    private static String lanAdresse(String geraet) throws Exception {
        String netz = null;
        if (geraet != null && geraet.matches("\\d+\\.\\d+\\.\\d+\\.\\d+.*")) netz = geraet.substring(0, geraet.lastIndexOf('.', geraet.indexOf(':') > 0 ? geraet.indexOf(':') : geraet.length()) + 1);
        String erste = null;
        for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!ni.isUp() || ni.isLoopback()) continue;
            for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                String ip = a.getHostAddress();
                if (netz != null && ip.startsWith(netz)) return ip;
                if (erste == null) erste = ip;
            }
        }
        return erste;
    }
}

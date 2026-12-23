package de.devsven.thinkkira;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * MQTT des GAT (app/src/mqtt.js): Leitung zum Server aus den Geräte-Einstellungen, wie tk-mqtt-… in desktop/main.cjs.
 * Nur für MQTT: Die ersten Daten müssen ein MQTT-Anmeldepaket sein. TLS immer mit Prüfung von Zertifikat und Name.
 */
@CapacitorPlugin(name = "TkMqtt")
public class MqttPlugin extends Plugin {

    private static class Leitung {

        final Socket socket;
        final ExecutorService schreiber = Executors.newSingleThreadExecutor(); // hält die Reihenfolge
        volatile boolean angemeldet;

        Leitung(Socket s) {
            socket = s;
        }
    }

    private final Map<Long, Leitung> leitungen = new ConcurrentHashMap<>();

    @PluginMethod
    public void auf(PluginCall call) {
        final Long id = call.getLong("id");
        final String host = call.getString("host", "");
        final int port = call.getInt("port", 0);
        final boolean tls = Boolean.TRUE.equals(call.getBoolean("tls", false));
        if (id == null || !host.matches("[\\w.:-]{1,63}") || port < 1 || port > 65535) {
            call.reject("Adresse nicht erlaubt");
            return;
        }
        if (leitungen.size() >= 16) {
            call.reject("zu viele Verbindungen");
            return;
        }
        new Thread(() -> laufen(call, id, host, port, tls), "tk-mqtt").start();
    }

    private void laufen(PluginCall call, Long id, String host, int port, boolean tls) {
        Socket s = new Socket();
        Leitung l;
        InputStream ein;
        try {
            s.connect(new InetSocketAddress(host, port), 15000);
            s.setTcpNoDelay(true);
            if (tls) {
                s.setSoTimeout(15000);
                SSLSocket sicher = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(s, host, port, true);
                s = sicher;
                SSLParameters p = sicher.getSSLParameters();
                p.setEndpointIdentificationAlgorithm("HTTPS"); // Name im Zertifikat prüfen
                sicher.setSSLParameters(p);
                sicher.startHandshake();
                sicher.setSoTimeout(0);
            }
            ein = s.getInputStream();
            l = new Leitung(s);
            leitungen.put(id, l);
        } catch (Exception e) {
            schliessen(s);
            call.reject(e.getClass().getSimpleName() + " " + e.getMessage());
            return;
        }
        call.resolve();
        byte[] puffer = new byte[4096];
        try {
            int n;
            while ((n = ein.read(puffer)) >= 0) {
                JSObject d = new JSObject();
                d.put("id", id);
                d.put("daten", Base64.encodeToString(Arrays.copyOf(puffer, n), Base64.NO_WRAP));
                notifyListeners("mqtt", d);
            }
        } catch (Exception ignored) {
            // Leitung abgebrochen oder von uns geschlossen: gleich unten melden
        }
        leitungen.remove(id);
        l.schreiber.shutdown();
        schliessen(s);
        JSObject d = new JSObject();
        d.put("id", id);
        d.put("ende", true);
        notifyListeners("mqtt", d);
    }

    @PluginMethod
    public void senden(PluginCall call) {
        final Long id = call.getLong("id");
        final Leitung l = id == null ? null : leitungen.get(id);
        if (l == null) {
            call.reject("nicht verbunden");
            return;
        }
        try {
            final byte[] b = Base64.decode(call.getString("daten", ""), Base64.NO_WRAP);
            if (b.length == 0 || (!l.angemeldet && b[0] != 0x10)) {
                call.reject("nur MQTT");
                return;
            }
            l.angemeldet = true;
            l.schreiber.execute(() -> {
                try {
                    l.socket.getOutputStream().write(b);
                    l.socket.getOutputStream().flush();
                    call.resolve();
                } catch (Exception e) {
                    schliessen(l.socket);
                    call.reject("nicht gesendet");
                }
            });
        } catch (Exception e) { // ungültige Daten oder Leitung gerade zu
            call.reject("nicht gesendet");
        }
    }

    @PluginMethod
    public void zu(PluginCall call) {
        Long id = call.getLong("id");
        Leitung l = id == null ? null : leitungen.get(id);
        if (l != null) schliessen(l.socket);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        for (Leitung l : leitungen.values()) schliessen(l.socket);
    }

    private static void schliessen(Socket s) {
        try {
            s.close();
        } catch (Exception ignored) {
            // war schon zu
        }
    }
}

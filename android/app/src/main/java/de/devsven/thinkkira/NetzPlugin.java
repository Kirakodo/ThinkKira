package de.devsven.thinkkira;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * ThinkKira-Geräte im WLAN finden: mDNS-Dienst „_meshtastic._tcp“ (die Firmware meldet dazu tk_model und thinkkira-Version).
 * Aufruf aus der Oberfläche: Capacitor.Plugins.TkNetz.suche({ dauer: 4000 }) → { geraete: [{ name, host, port, model, version }] }
 */
@CapacitorPlugin(name = "TkNetz")
public class NetzPlugin extends Plugin {

    private static final String TYP = "_meshtastic._tcp.";

    @PluginMethod
    public void suche(PluginCall call) {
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
                        Map<String, byte[]> a = s.getAttributes();
                        g.put("model", txt(a, "tk_model"));
                        g.put("version", txt(a, "thinkkira"));
                        g.put("kurzname", txt(a, "shortname"));
                        synchronized (gefunden) {
                            gefunden.put(s.getHost().getHostAddress(), g);
                        }
                    }
                    loest[0] = false;
                    h.post(naechste[0]);
                }
            });
        };

        final NsdManager.DiscoveryListener suche = new NsdManager.DiscoveryListener() {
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
            nsd.discoverServices(TYP, NsdManager.PROTOCOL_DNS_SD, suche);
        } catch (Exception e) {
            if (lock != null && lock.isHeld()) lock.release();
            call.reject("Suche im WLAN nicht möglich: " + e.getMessage());
            return;
        }

        h.postDelayed(() -> {
            try {
                nsd.stopServiceDiscovery(suche);
            } catch (Exception ignored) {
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
}

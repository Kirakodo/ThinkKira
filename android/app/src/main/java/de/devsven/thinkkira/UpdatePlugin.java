package de.devsven.thinkkira;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * App-Update in der App (wie Jarvis): neue thinkkira.apk laden und über den Android-Paket-Installer
 * über die laufende App installieren. Android fragt beim ersten Mal „Unbekannte Apps installieren“ erlauben,
 * danach nur „Aktualisieren?“. Android nimmt nur eine APK mit demselben Schlüssel an.
 * Oberfläche: Capacitor.Plugins.TkUpdate.version() / .installieren({ url }), Ereignis „fortschritt“ { phase, pct, msg }.
 */
@CapacitorPlugin(name = "TkUpdate")
public class UpdatePlugin extends Plugin {

    static final String APK_URL = "https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk";
    private static final String ACT_STATUS = "de.devsven.thinkkira.UPD_STATUS";
    private static WeakReference<UpdatePlugin> aktiv = new WeakReference<>(null);
    private static volatile boolean laeuft = false;

    @Override
    public void load() {
        aktiv = new WeakReference<>(this);
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    @PluginMethod
    public void version(PluginCall call) {
        try {
            PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject r = new JSObject();
            r.put("versionCode", code(p));
            r.put("versionName", p.versionName);
            r.put("darf", getContext().getPackageManager().canRequestPackageInstalls());
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.toString());
        }
    }

    @PluginMethod
    public void installieren(PluginCall call) {
        String url = call.getString("url", APK_URL);
        if (url == null || !url.startsWith("https://github.com/Kirakodo/ThinkKira/")) {
            call.reject("Adresse ungültig");
            return;
        }
        if (laeuft) {
            call.reject("Update läuft schon");
            return;
        }
        laeuft = true;
        final Context c = getContext().getApplicationContext();
        call.resolve();
        new Thread(() -> {
            try {
                File dir = new File(c.getCacheDir(), "update");
                File[] alt = dir.listFiles();
                if (alt != null) for (File f : alt) f.delete();
                File apk = new File(dir, "thinkkira-" + System.currentTimeMillis() + ".apk");
                melde("laden", 0, "");
                lade(url, apk);
                PackageManager pm = c.getPackageManager();
                PackageInfo neu = pm.getPackageArchiveInfo(apk.getPath(), 0);
                PackageInfo jetzt = pm.getPackageInfo(c.getPackageName(), 0);
                if (neu == null || !c.getPackageName().equals(neu.packageName)) throw new Exception("Die Datei ist keine ThinkKira-App.");
                if (code(neu) <= code(jetzt)) {
                    apk.delete();
                    melde("aktuell", 100, jetzt.versionName);
                    return;
                }
                melde("installieren", 100, neu.versionName);
                installiere(c, apk, neu.versionName);
            } catch (Exception e) {
                melde("fehler", 0, e.getMessage() != null ? e.getMessage() : e.toString());
            } finally {
                laeuft = false;
            }
        }).start();
    }

    private static void melde(String phase, int pct, String msg) {
        UpdatePlugin p = aktiv.get();
        if (p == null) return;
        JSObject d = new JSObject();
        d.put("phase", phase);
        d.put("pct", pct);
        d.put("msg", msg);
        p.notifyListeners("fortschritt", d);
    }

    private static void lade(String adresse, File ziel) throws Exception {
        File dir = ziel.getParentFile();
        if (dir != null && !dir.exists()) dir.mkdirs();
        HttpURLConnection h = null;
        for (int i = 0; i < 6; i++) {
            h = (HttpURLConnection) new URL(adresse).openConnection();
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(20000);
            h.setReadTimeout(30000);
            h.setRequestProperty("User-Agent", "ThinkKira-App");
            int code = h.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = h.getHeaderField("Location");
                h.disconnect();
                if (loc == null || !loc.startsWith("https://")) throw new Exception("Umleitung ohne https");
                adresse = loc;
                h = null;
                continue;
            }
            if (code != 200) throw new Exception("Download-Fehler " + code);
            break;
        }
        if (h == null) throw new Exception("Zu viele Umleitungen");
        long gesamt = h.getContentLengthLong(), fertig = 0, zuletzt = 0;
        try (InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(ziel)) {
            byte[] puffer = new byte[64 * 1024];
            int n;
            while ((n = in.read(puffer)) > 0) {
                out.write(puffer, 0, n);
                fertig += n;
                long jetzt = System.currentTimeMillis();
                if (gesamt > 0 && jetzt - zuletzt > 400) {
                    zuletzt = jetzt;
                    melde("laden", (int) (fertig * 100 / gesamt), "");
                }
            }
        } finally {
            h.disconnect();
        }
        if (gesamt > 0 && fertig != gesamt) throw new Exception("Download unvollständig");
    }

    private static void installiere(Context c, File apk, String ver) throws Exception {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo si : pi.getMySessions()) {
            try {
                pi.abandonSession(si.getSessionId());
            } catch (Exception ignored) {}
        }
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        p.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        if (Build.VERSION.SDK_INT >= 33) p.setPackageSource(PackageInstaller.PACKAGE_SOURCE_DOWNLOADED_FILE);
        int id = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("thinkkira.apk", 0, apk.length())) {
                byte[] puffer = new byte[64 * 1024];
                int n;
                while ((n = in.read(puffer)) > 0) out.write(puffer, 0, n);
                s.fsync(out);
            }
            Intent i = new Intent(c, Status.class).setAction(ACT_STATUS).putExtra("ver", ver);
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, i, fl).getIntentSender());
        } catch (Exception e) {
            try {
                pi.abandonSession(id);
            } catch (Exception ignored) {}
            throw e;
        }
    }

    /** Antwort des Paket-Installers. */
    public static class Status extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            switch (st) {
                case PackageInstaller.STATUS_PENDING_USER_ACTION: {
                    Intent ja = i.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (ja == null) break;
                    ja.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    melde("bestaetigen", 100, "");
                    UpdatePlugin p = aktiv.get();
                    // Aus der Activity öffnen (aus dem Empfänger blockiert Android 14 das oft still)
                    if (p != null && p.getActivity() != null) p.getActivity().runOnUiThread(() -> {
                        try {
                            p.getActivity().startActivity(ja);
                        } catch (Exception ignored) {}
                    });
                    else
                        try {
                            c.startActivity(ja);
                        } catch (Exception ignored) {}
                    break;
                }
                case PackageInstaller.STATUS_SUCCESS:
                    melde("fertig", 100, "");
                    break;
                case PackageInstaller.STATUS_FAILURE_ABORTED:
                    melde("abgebrochen", 0, "");
                    break;
                default: {
                    String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                    if (st == PackageInstaller.STATUS_FAILURE_CONFLICT || st == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE)
                        m = "Die neue App passt nicht zur installierten (anderer Schlüssel?). " + (m == null ? "" : m);
                    melde("fehler", 0, m == null ? "Fehler " + st : m);
                }
            }
        }
    }

    /** „Unbekannte Apps installieren“ für ThinkKira öffnen. */
    @PluginMethod
    public void erlauben(PluginCall call) {
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.toString());
        }
    }
}

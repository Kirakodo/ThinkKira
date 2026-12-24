package de.devsven.thinkkira;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.cert.CertificateException;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.SSLPeerUnverifiedException;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Unterwegs über Home Assistant (app/src/unterwegs.js): anmelden, Schlüssel verschlüsselt aufheben, Abrufe an die Integration
 * ThinkKira. Gleiche Aufrufe und Fehler („tk-…“) wie desktop/haus.cjs. Der Zugang gilt für das ganze Home Assistant: Er bleibt
 * hier, die Oberfläche kann damit nur /api/thinkkira/app/ abrufen.
 */
@CapacitorPlugin(name = "TkHaus")
public class HausPlugin extends Plugin {

    // Home Assistant verlangt, dass beide Adressen auf demselben Server liegen. Die zweite wird nie geladen, das Fenster fängt sie ab
    private static final String KENNUNG = "https://devsven.de/ThinkKira";
    private static final String ZURUECK = KENNUNG + "/angemeldet";
    private static final Pattern PFAD = Pattern.compile("geraete|suchen|lesen|job/[A-Za-z0-9]{1,40}|g/[A-Za-z0-9%._-]{1,80}/(auf|senden|zu|update)");
    private static final String SCHLUESSEL = "tk-haus";

    private final ExecutorService arbeiter = Executors.newCachedThreadPool();
    private final Object sperre = new Object();
    private String adresse = "";
    private String dauer = ""; // bleibt gültig, bis Sven sich abmeldet
    private String kurz = ""; // etwa 30 Minuten gültig, nur im Speicher
    private long kurzBis;
    private boolean gelesen;
    private Dialog fenster;

    private static class Fehler extends Exception {

        Fehler(String text) {
            super(text);
        }
    }

    private static class Antwort {

        final int status;
        final String text;

        Antwort(int s, String t) {
            status = s;
            text = t;
        }

        JSONObject json() {
            try {
                return new JSONObject(text);
            } catch (JSONException e) {
                return new JSONObject();
            }
        }
    }

    // ---------- Aufrufe der Oberfläche ----------
    @PluginMethod
    public void stand(PluginCall call) {
        arbeiter.execute(() -> {
            synchronized (sperre) {
                lesen();
                call.resolve(new JSObject().put("adresse", adresse));
            }
        });
    }

    @PluginMethod
    public void anmelden(PluginCall call) {
        final String a = sauber(call.getString("adresse", ""));
        if (a.isEmpty()) {
            call.reject("Adresse nicht erlaubt");
            return;
        }
        getActivity().runOnUiThread(() ->
            anmeldeSeite(a, (fehler, code) -> {
                if (fehler != null) {
                    call.reject(fehler);
                    return;
                }
                laufen(call, () -> {
                    Antwort r = formular(a, "token", "grant_type", "authorization_code", "code", code, "client_id", KENNUNG);
                    JSONObject d = r.json();
                    if (r.status != 200 || d.optString("refresh_token").isEmpty()) throw new Fehler(r.status == 403 ? "tk-verboten" : "tk-keinha");
                    vergessen();
                    synchronized (sperre) {
                        merken(a, d.getString("refresh_token"));
                        kurzSetzen(d);
                    }
                    return new JSObject().put("adresse", a);
                });
            })
        );
    }

    @PluginMethod
    public void abmelden(PluginCall call) {
        laufen(call, () -> {
            vergessen();
            return new JSObject();
        });
    }

    @PluginMethod
    public void anfrage(PluginCall call) {
        final String pfad = call.getString("pfad", "");
        final String daten = call.getString("daten", "");
        final int zeit = Math.min(Math.max(call.getInt("zeit", 30000), 1000), 120000);
        if (!PFAD.matcher(pfad).matches()) {
            call.reject("Adresse nicht erlaubt");
            return;
        }
        laufen(call, () -> {
            for (int versuch = 0; ; versuch++) {
                String[] z = zugriff();
                Antwort r = senden(z[0] + "/api/thinkkira/app/" + pfad, daten.isEmpty() ? null : daten, "application/json", z[1], zeit);
                if (r.status == 401 && versuch == 0) {
                    synchronized (sperre) {
                        if (kurz.equals(z[1])) kurz = "";
                    }
                    continue;
                }
                return new JSObject().put("status", r.status).put("text", r.text);
            }
        });
    }

    private interface Arbeit {
        JSObject tun() throws Exception;
    }

    private void laufen(PluginCall call, Arbeit a) {
        arbeiter.execute(() -> {
            try {
                call.resolve(a.tun());
            } catch (Fehler e) {
                call.reject(e.getMessage());
            } catch (Exception e) {
                call.reject("tk-weg " + e.getClass().getSimpleName());
            }
        });
    }

    // ---------- Zugang ----------
    private String[] zugriff() throws Exception {
        synchronized (sperre) { // gleichzeitige Abrufe warten auf denselben neuen Zugriff
            lesen();
            if (dauer.isEmpty()) throw new Fehler("tk-abgemeldet");
            if (kurz.isEmpty() || System.currentTimeMillis() > kurzBis) {
                Antwort r = formular(adresse, "token", "grant_type", "refresh_token", "refresh_token", dauer, "client_id", KENNUNG);
                JSONObject d = r.json();
                if (r.status == 400 && d.optString("error").equals("invalid_grant")) {
                    merken("", ""); // in Home Assistant gesperrt oder gelöscht
                    throw new Fehler("tk-abgemeldet");
                }
                if (r.status == 403) throw new Fehler("tk-verboten");
                if (r.status != 200 || d.optString("access_token").isEmpty()) throw new Fehler("tk-weg");
                kurzSetzen(d);
            }
            return new String[] { adresse, kurz };
        }
    }

    private void kurzSetzen(JSONObject d) {
        kurz = d.optString("access_token");
        kurzBis = System.currentTimeMillis() + d.optLong("expires_in", 1800) * 1000 - 60000;
    }

    /** Abmelden: hier löschen und Home Assistant sagen, dass der Zugang nicht mehr gilt. */
    private void vergessen() {
        String a, s;
        synchronized (sperre) {
            lesen();
            a = adresse;
            s = dauer;
            merken("", "");
        }
        if (s.isEmpty()) return;
        try {
            formular(a, "revoke", "token", s);
        } catch (Exception e) {
            // nicht erreichbar: hier ist er trotzdem weg
        }
    }

    private SharedPreferences ablage() {
        return getContext().getSharedPreferences("tk-haus", Context.MODE_PRIVATE);
    }

    private SecretKey geheim() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.getKey(SCHLUESSEL, null) instanceof SecretKey da) return da;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(
            new KeyGenParameterSpec.Builder(SCHLUESSEL, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build()
        );
        return g.generateKey();
    }

    private void lesen() {
        if (gelesen) return;
        gelesen = true;
        try {
            String[] x = ablage().getString("zugang", "").split(":");
            if (x.length != 2) return;
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, geheim(), new GCMParameterSpec(128, Base64.decode(x[0], Base64.NO_WRAP)));
            JSONObject d = new JSONObject(new String(c.doFinal(Base64.decode(x[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
            adresse = d.getString("adresse");
            dauer = d.getString("schluessel");
        } catch (Exception e) {
            // Sicherung auf ein anderes Handy übernommen: Der Schlüssel dazu fehlt, neu anmelden
            ablage().edit().clear().apply();
        }
    }

    private void merken(String a, String s) {
        gelesen = true;
        adresse = a;
        dauer = s;
        kurz = "";
        ablage().edit().clear().apply();
        if (s.isEmpty()) return;
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, geheim());
            byte[] roh = c.doFinal(new JSONObject().put("adresse", a).put("schluessel", s).toString().getBytes(StandardCharsets.UTF_8));
            ablage().edit().putString("zugang", Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(roh, Base64.NO_WRAP)).apply();
        } catch (Exception e) {
            // ohne Verschlüsselung nicht speichern: gilt dann, bis die App beendet wird
        }
    }

    // ---------- Netz ----------
    private static boolean hier(String protokoll, String host) {
        return "http".equals(protokoll) && ("127.0.0.1".equals(host) || "localhost".equals(host));
    }

    private static String sauber(String a) {
        try {
            URL u = new URL(a);
            if ((!"https".equals(u.getProtocol()) && !hier(u.getProtocol(), u.getHost())) || u.getUserInfo() != null || u.getHost().isEmpty()) return "";
            return u.getProtocol() + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
        } catch (Exception e) {
            return "";
        }
    }

    private Antwort formular(String a, String was, String... paare) throws Exception {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < paare.length; i += 2) b.append(i > 0 ? "&" : "").append(paare[i]).append('=').append(URLEncoder.encode(paare[i + 1], "UTF-8"));
        return senden(a + "/auth/" + was, b.toString(), "application/x-www-form-urlencoded", "", 20000);
    }

    private Antwort senden(String url, String daten, String art, String token, int zeit) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setInstanceFollowRedirects(false); // der Zugang geht nie an einen anderen Server
            c.setUseCaches(false);
            c.setConnectTimeout(Math.min(zeit, 15000));
            c.setReadTimeout(zeit);
            if (!token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
            if (daten != null) {
                byte[] roh = daten.getBytes(StandardCharsets.UTF_8);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", art);
                c.setFixedLengthStreamingMode(roh.length);
                c.getOutputStream().write(roh);
            }
            int status = c.getResponseCode();
            if (status >= 300 && status < 400) throw new Fehler("tk-weg Weiterleitung");
            InputStream ein = status >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream aus = new ByteArrayOutputStream();
            if (ein != null) {
                byte[] puffer = new byte[16384];
                for (int n; (n = ein.read(puffer)) > 0; ) aus.write(puffer, 0, n);
                ein.close();
            }
            return new Antwort(status, aus.toString("UTF-8"));
        } catch (IOException e) {
            for (Throwable x = e; x != null; x = x.getCause()) if (x instanceof CertificateException || x instanceof SSLPeerUnverifiedException) throw new Fehler("tk-zertifikat");
            throw e;
        }
    }

    // ---------- Anmeldeseite von Home Assistant ----------
    private void anmeldeSeite(String a, BiConsumer<String, String> fertig) {
        Activity akt = getActivity();
        if (fenster != null || akt.isFinishing()) {
            fertig.accept("tk-abgebrochen", null);
            return;
        }
        final String state = UUID.randomUUID().toString();
        final float px = akt.getResources().getDisplayMetrics().density;
        final Dialog d = fenster = new Dialog(akt, android.R.style.Theme_DeviceDefault_NoActionBar);
        final WebView web = new WebView(akt);
        final boolean[] ende = { false };
        final BiConsumer<String, String> schluss = (fehler, code) -> {
            if (ende[0]) return;
            ende[0] = true;
            fenster = null;
            web.stopLoading();
            d.dismiss();
            WebStorage.getInstance().deleteOrigin(a);
            web.post(web::destroy);
            fertig.accept(fehler, code);
        };

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(
            new WebViewClient() {
                private boolean pruefen(Uri u) {
                    String url = u.toString();
                    if (url.startsWith(ZURUECK + "?")) {
                        String code = u.getQueryParameter("code");
                        boolean gut = state.equals(u.getQueryParameter("state")) && code != null && !code.isEmpty();
                        schluss.accept(gut ? null : "tk-abgebrochen", code);
                        return true;
                    }
                    return !url.startsWith("https://") && !url.startsWith(a + "/");
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                    return r.isForMainFrame() && pruefen(r.getUrl());
                }

                @Override
                public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
                    h.cancel();
                    schluss.accept("tk-zertifikat", null);
                }

                @Override
                public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                    if (r.isForMainFrame()) schluss.accept("tk-weg", null);
                }

                @Override
                public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                    if (r.isForMainFrame()) schluss.accept(e.getStatusCode() == 404 ? "tk-keinha" : "tk-weg", null);
                }
            }
        );

        // Oben steht immer, bei welchem Server man sich anmeldet
        LinearLayout kopf = new LinearLayout(akt);
        kopf.setGravity(Gravity.CENTER_VERTICAL);
        TextView zu = new TextView(akt);
        zu.setText("✕");
        zu.setTextSize(20);
        zu.setTextColor(Color.WHITE);
        zu.setGravity(Gravity.CENTER);
        zu.setMinWidth((int) (48 * px));
        zu.setMinHeight((int) (48 * px));
        zu.setContentDescription(akt.getString(android.R.string.cancel));
        zu.setOnClickListener((x) -> schluss.accept("tk-abgebrochen", null));
        TextView host = new TextView(akt);
        host.setText(Uri.parse(a).getHost());
        host.setTextSize(15);
        host.setTextColor(Color.WHITE);
        host.setSingleLine(true);
        host.setEllipsize(android.text.TextUtils.TruncateAt.START);
        kopf.addView(zu);
        kopf.addView(host);
        LinearLayout alles = new LinearLayout(akt);
        alles.setOrientation(LinearLayout.VERTICAL);
        alles.setBackgroundColor(Color.parseColor("#0b0f16"));
        alles.addView(kopf);
        alles.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        ViewCompat.setOnApplyWindowInsetsListener(alles, (View v, WindowInsetsCompat w) -> {
            Insets i = w.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        d.setContentView(alles);
        d.setOnKeyListener((x, taste, e) -> {
            if (taste != KeyEvent.KEYCODE_BACK || e.getAction() != KeyEvent.ACTION_UP || !web.canGoBack()) return false;
            web.goBack();
            return true;
        });
        d.setOnCancelListener((x) -> schluss.accept("tk-abgebrochen", null));
        Window w = d.getWindow();
        if (w != null) {
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
            WindowCompat.setDecorFitsSystemWindows(w, false);
        }
        d.show();
        web.requestFocus(); // sonst liegt die Tastatur auf dem ✕ und Enter bricht ab
        web.loadUrl(
            Uri.parse(a + "/auth/authorize")
                .buildUpon()
                .appendQueryParameter("response_type", "code")
                .appendQueryParameter("client_id", KENNUNG)
                .appendQueryParameter("redirect_uri", ZURUECK)
                .appendQueryParameter("state", state)
                .build()
                .toString()
        );
    }
}

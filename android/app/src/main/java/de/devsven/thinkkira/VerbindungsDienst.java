package de.devsven.thinkkira;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/**
 * Hält die App am Leben, solange Geräte verbunden sind oder etwas läuft (Sven 22.12.: Verbindungen und Vorgänge laufen
 * weiter, auch wenn man in eine andere App geht). Android verlangt dafür eine sichtbare Benachrichtigung.
 * Gesteuert aus der Oberfläche: TkNetz.dienst({ an, text }).
 */
public class VerbindungsDienst extends Service {
    static final String KANAL = "verbindung";
    static final int NR = 4711;

    static void zeigen(Context ctx, String text) {
        Intent i = new Intent(ctx, VerbindungsDienst.class).putExtra("text", text);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    static void stoppen(Context ctx) {
        ctx.stopService(new Intent(ctx, VerbindungsDienst.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String text = intent != null && intent.getStringExtra("text") != null ? intent.getStringExtra("text") : "Gerät verbunden";
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(KANAL) == null) {
            NotificationChannel k = new NotificationChannel(KANAL, "Verbindung zu Geräten", NotificationManager.IMPORTANCE_LOW);
            k.setDescription("Zeigt, dass ThinkKira mit Geräten verbunden bleibt");
            nm.createNotificationChannel(k);
        }
        Intent auf = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = PendingIntent.getActivity(this, 0, auf, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, KANAL) : new Notification.Builder(this);
        Notification n = b.setContentTitle("ThinkKira")
            .setContentText(text)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setContentIntent(pi)
            .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NR, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            else startForeground(NR, n);
        } catch (Exception e) {
            stopSelf(); // z. B. aus dem Hintergrund nicht erlaubt: dann eben ohne Dienst
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf(); // App weggewischt: Dienst endet mit
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

package de.devsven.thinkkira;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NetzPlugin.class); // Geräte im WLAN finden (mDNS), Firmware im WLAN bereitstellen
        registerPlugin(UpdatePlugin.class); // App-Update in der App (wie Jarvis)
        registerPlugin(MqttPlugin.class); // MQTT des GAT: Leitung zum Server
        registerPlugin(HausPlugin.class); // Unterwegs über Home Assistant
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}

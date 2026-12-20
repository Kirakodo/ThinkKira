package de.devsven.thinkkira;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NetzPlugin.class); // Geräte im WLAN finden (mDNS)
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}

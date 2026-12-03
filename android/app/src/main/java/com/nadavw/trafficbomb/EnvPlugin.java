package com.nadavw.trafficbomb;

import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Tells the game whether it runs on a Firebase Test Lab device: the robots behind Google Play's
// pre-launch report. Their analytics rows are labelled robot so they are not counted as players
// (src/analytics/deviceTags.js). Test Lab sets this system setting on every one of its devices.
@CapacitorPlugin(name = "Env")
public class EnvPlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        boolean testLab = false;
        try {
            testLab = "true".equals(Settings.System.getString(getContext().getContentResolver(), "firebase.test.lab"));
        } catch (Exception ignored) {
            // Unreadable setting: treat as a normal phone.
        }
        JSObject ret = new JSObject();
        ret.put("testLab", testLab);
        call.resolve(ret);
    }
}

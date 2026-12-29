package com.cntr.app;

import android.content.pm.ActivityInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Holds a tablet upright while a gacha is open (src/orientation.ts). Phones are left alone. */
@CapacitorPlugin(name = "Screen")
public class ScreenPlugin extends Plugin {

    @PluginMethod
    public void portrait(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        // 600dp is Android's own line between a phone and a tablet.
        if (getContext().getResources().getConfiguration().smallestScreenWidthDp >= 600) {
            getActivity().runOnUiThread(() -> getActivity().setRequestedOrientation(
                on ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
        }
        call.resolve();
    }
}

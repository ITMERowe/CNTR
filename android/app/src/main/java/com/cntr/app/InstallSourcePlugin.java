package com.cntr.app;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Which store installed CNTR, so the update notice links to the right place (src/update.ts). */
@CapacitorPlugin(name = "InstallSource")
public class InstallSourcePlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        String installer = null;
        try {
            String name = getContext().getPackageName();
            installer = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? getContext().getPackageManager().getInstallSourceInfo(name).getInstallingPackageName()
                : getContext().getPackageManager().getInstallerPackageName(name);
        } catch (Exception ignored) {
            // Unknown installer: the notice links to GitHub.
        }
        JSObject result = new JSObject();
        result.put("installer", installer == null ? "" : installer);
        call.resolve(result);
    }
}

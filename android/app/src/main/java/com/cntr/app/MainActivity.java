package com.cntr.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TapFeedbackPlugin.class); // the app's own plugin (src/feedback.ts)
        registerPlugin(InstallSourcePlugin.class); // src/update.ts
        registerPlugin(ScreenPlugin.class); // src/orientation.ts
        super.onCreate(savedInstanceState);
    }
}

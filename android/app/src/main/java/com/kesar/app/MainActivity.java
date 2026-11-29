package com.kesar.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KesarPushPlugin.class);
        registerPlugin(KesarCalendarPlugin.class);
        super.onCreate(savedInstanceState);
    }
}

package com.bibacau.personalos;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

  @Override
  public void onCreate(Bundle state) {
    registerPlugin(PersonalOSPlugin.class);
    super.onCreate(state);
    // Never expose the legacy all-frame Java interface to sandboxed playground code.
    // Modern Capacitor uses a main-frame-only WebMessageListener, which remains installed.
    bridge.getWebView().removeJavascriptInterface("androidBridge");
  }
}

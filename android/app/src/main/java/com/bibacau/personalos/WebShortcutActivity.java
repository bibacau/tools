package com.bibacau.personalos;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** Explicit PendingIntent entry; no exported deep-link or untrusted WebView access. */
public class WebShortcutActivity extends Activity {

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    String url = getIntent().getDataString();
    if (url != null && WebGardenWidget.safeUrl(url)) {
      Intent open = new Intent(
        Intent.ACTION_VIEW,
        android.net.Uri.parse(url)
      ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      try {
        startActivity(new Intent(open).setPackage("com.android.chrome"));
      } catch (android.content.ActivityNotFoundException missing) {
        try {
          startActivity(open);
        } catch (Exception noBrowser) {
          Toast.makeText(
            this,
            "No browser is available to open this website.",
            Toast.LENGTH_LONG
          ).show();
        }
      }
    }
    finish();
  }
}

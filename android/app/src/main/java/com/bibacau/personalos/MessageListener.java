package com.bibacau.personalos;

import android.app.*;
import android.os.*;
import android.service.notification.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import org.json.*;

public class MessageListener extends NotificationListenerService {

  public static volatile boolean connected = false;

  @Override
  public void onListenerConnected() {
    connected = true;
    AutomationEngine.log(
      this,
      "listener",
      "Notification listener connected. Waiting for new notifications from selected apps.",
      false
    );
  }

  @Override
  public void onListenerDisconnected() {
    connected = false;
    AutomationEngine.log(
      this,
      "listener",
      "Notification listener disconnected. Android is not delivering notifications; check notification access and background settings.",
      false
    );
    requestRebind(
      new android.content.ComponentName(this, MessageListener.class)
    );
  }

  @Override
  public void onDestroy() {
    connected = false;
    super.onDestroy();
  }

  static boolean selected(JSONObject r, String app) {
    if (!"message".equals(r.optString("trigger"))) return false;
    JSONArray apps = r.optJSONArray("apps");
    if (apps != null) for (int j = 0; j < apps.length(); j++) if (
      app.equals(apps.optString(j))
    ) return true;
    return false;
  }

  static void skipped(
    android.content.Context c,
    JSONArray rules,
    String app,
    String reason
  ) {
    for (int i = 0; i < rules.length(); i++) {
      JSONObject r = rules.optJSONObject(i);
      if (r != null && selected(r, app)) AutomationEngine.log(
        c,
        r.optString("id"),
        app + " · Skipped: " + reason,
        false
      );
    }
  }

  /** No package aliases: Android clones normally retain the package; Lite is an explicit separate selection. */
  @Override
  public void onNotificationPosted(StatusBarNotification sbn) {
    JSONArray rules = AutomationEngine.rules(this);
    String app = sbn.getPackageName();
    boolean selected = false,
      enabled = false;
    for (int i = 0; i < rules.length(); i++) {
      JSONObject r = rules.optJSONObject(i);
      if (r != null && selected(r, app)) {
        selected = true;
        enabled |= r.optBoolean("enabled");
      }
    }
    // Unselected app contents are never read. Metadata-only skips remain visible for disabled/paused rules.
    if (!selected) return;
    if (AutomationEngine.prefs(this).getBoolean("paused", false)) {
      skipped(this, rules, app, "Pause All is active.");
      return;
    }
    if (!enabled) {
      skipped(this, rules, app, "selected rules are disabled.");
      return;
    }
    try {
      NotificationInspector.Result info = NotificationInspector.inspect(
        sbn.getNotification(),
        sbn.getPostTime(),
        System.currentTimeMillis()
      );
      if (info.skip != null) {
        skipped(this, rules, app, info.skip);
        return;
      }
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(
        (
          sbn.getKey() +
          "|" +
          info.messageTimestamp +
          "|" +
          info.sender +
          "|" +
          info.text
        ).getBytes(StandardCharsets.UTF_8)
      );
      String key = android.util.Base64.encodeToString(
        digest,
        android.util.Base64.NO_WRAP
      );
      AutomationEngine.dispatch(
        this,
        "message",
        AutomationEngine.battery(this)
          .put("key", key)
          .put("app", app)
          .put("sender", info.sender)
          .put("group", info.group),
        info.reply
      );
    } catch (Exception error) {
      skipped(
        this,
        rules,
        app,
        "notification could not be inspected (" +
          error.getClass().getSimpleName() +
          "). No action sent."
      );
    }
  }
}

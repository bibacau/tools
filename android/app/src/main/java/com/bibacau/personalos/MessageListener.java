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
  }

  @Override
  public void onListenerDisconnected() {
    connected = false;
  }

  @Override
  public void onDestroy() {
    connected = false;
    super.onDestroy();
  }

  @Override
  public void onNotificationPosted(StatusBarNotification sbn) {
    if (AutomationEngine.prefs(this).getBoolean("paused", false)) return;
    // Select packages BEFORE accessing any notification content.
    JSONArray rules = AutomationEngine.rules(this);
    boolean selected = false;
    for (int i = 0; i < rules.length(); i++) {
      JSONObject r = rules.optJSONObject(i);
      if (
        r == null ||
        !r.optBoolean("enabled") ||
        !"message".equals(r.optString("trigger"))
      ) continue;
      JSONArray apps = r.optJSONArray("apps");
      if (apps != null) for (int j = 0; j < apps.length(); j++) if (
        sbn.getPackageName().equals(apps.optString(j))
      ) selected = true;
    }
    if (!selected) return;
    Notification n = sbn.getNotification();
    if (
      (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 ||
      !Notification.CATEGORY_MESSAGE.equals(n.category)
    ) return;
    try {
      Bundle extra = n.extras;
      String sender = String.valueOf(
          extra.getCharSequence(Notification.EXTRA_TITLE, "")
        ),
        text = String.valueOf(
          extra.getCharSequence(Notification.EXTRA_TEXT, "")
        );
      long timestamp = n.when;
      androidx.core.app.NotificationCompat.MessagingStyle style =
        androidx.core.app.NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(
          n
        );
      if (style != null && !style.getMessages().isEmpty()) {
        androidx.core.app.NotificationCompat.MessagingStyle.Message last = style
          .getMessages()
          .get(style.getMessages().size() - 1);
        if (last.getPerson() == null) return;
        androidx.core.app.Person person = last.getPerson(),
          user = style.getUser();
        if (
          user != null &&
          ((person.getKey() != null && person.getKey().equals(user.getKey())) ||
            (person.getUri() != null &&
              person.getUri().equals(user.getUri())) ||
            (person.getName() != null &&
              person.getName().equals(user.getName())))
        ) return;
        sender = String.valueOf(last.getPerson().getName());
        text = String.valueOf(last.getText());
        timestamp = last.getTimestamp();
      }
      if (timestamp < System.currentTimeMillis() - 120000) return; // Do not reply to stale/restored history.
      Notification.Action reply = null;
      if (n.actions != null) for (Notification.Action a : n.actions)
        if (
          a.getRemoteInputs() != null &&
          (Build.VERSION.SDK_INT < 28 ||
            a.getSemanticAction() !=
              Notification.Action.SEMANTIC_ACTION_MARK_AS_READ)
        ) for (android.app.RemoteInput input : a.getRemoteInputs())
          if (input.getAllowFreeFormInput()) reply = a;
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(
        (sbn.getKey() + "|" + timestamp + "|" + sender + "|" + text).getBytes(
          StandardCharsets.UTF_8
        )
      );
      String key = android.util.Base64.encodeToString(
        digest,
        android.util.Base64.NO_WRAP
      );
      boolean group =
        (Build.VERSION.SDK_INT >= 28 &&
          extra.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)) ||
        extra.containsKey(Notification.EXTRA_CONVERSATION_TITLE) ||
        (style != null && style.isGroupConversation());
      AutomationEngine.dispatch(
        this,
        "message",
        AutomationEngine.battery(this)
          .put("key", key)
          .put("app", sbn.getPackageName())
          .put("sender", sender)
          .put("group", group),
        reply
      );
    } catch (Exception ignored) {
      /* Never log content or raw app notification exceptions. */
    }
  }
}

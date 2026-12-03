package com.bibacau.personalos;

import android.app.Notification;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.NotificationCompat;

/** Ephemeral extraction only. Never persist or log sender/message values. */
final class NotificationInspector {

  static final class Result {

    String skip,
      sender = "",
      text = "";
    long timestamp, messageTimestamp;
    boolean group;
    Notification.Action reply;
  }

  static Notification.Action replyAction(Notification n) {
    if (n.actions != null) for (Notification.Action action : n.actions) {
      if (
        action == null ||
        action.actionIntent == null ||
        action.getRemoteInputs() == null
      ) continue;
      if (
        Build.VERSION.SDK_INT >= 31 &&
        (action.actionIntent.isImmutable() || action.isAuthenticationRequired())
      ) continue;
      if (
        Build.VERSION.SDK_INT >= 28 &&
        action.getSemanticAction() ==
          Notification.Action.SEMANTIC_ACTION_MARK_AS_READ
      ) continue;
      for (android.app.RemoteInput input : action.getRemoteInputs())
        if (input.getAllowFreeFormInput()) return action;
    }
    return null;
  }

  static Result inspect(Notification n, long postedAt, long now) {
    Result r = new Result();
    if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) {
      r.skip = "group summary; waiting for an individual notification.";
      return r;
    }
    Bundle extra = n.extras == null ? Bundle.EMPTY : n.extras;
    r.sender = String.valueOf(
      extra.getCharSequence(Notification.EXTRA_TITLE, "")
    );
    r.text = String.valueOf(
      extra.getCharSequence(
        Notification.EXTRA_TEXT,
        extra.getCharSequence(Notification.EXTRA_BIG_TEXT, "")
      )
    );
    r.timestamp = n.when > 0 ? n.when : postedAt;
    r.reply = replyAction(n);
    NotificationCompat.MessagingStyle style =
      NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(
        n
      );
    if (style != null && !style.getMessages().isEmpty()) {
      NotificationCompat.MessagingStyle.Message last = style
        .getMessages()
        .get(style.getMessages().size() - 1);
      androidx.core.app.Person person = last.getPerson(),
        user = style.getUser();
      if (
        person == null ||
        (user != null &&
          ((person.getKey() != null && person.getKey().equals(user.getKey())) ||
            (person.getUri() != null &&
              person.getUri().equals(user.getUri())) ||
            (person.getName() != null &&
              person.getName().equals(user.getName()))))
      ) {
        r.skip = "outgoing/self message; reply loop prevented.";
        return r;
      }
      r.sender = String.valueOf(person.getName());
      r.text = String.valueOf(last.getText());
      if (last.getTimestamp() > 0) {
        r.timestamp = last.getTimestamp();
        r.messageTimestamp = last.getTimestamp();
      }
    }
    // Some Instagram versions leave category unset. Recognize their text notification without promising reply support.
    boolean textNotification =
      (n.category == null || n.category.isEmpty()) &&
      !r.sender.trim().isEmpty() &&
      !r.text.trim().isEmpty();
    if (
      !Notification.CATEGORY_MESSAGE.equals(n.category) &&
      style == null &&
      r.reply == null &&
      !textNotification
    ) {
      r.skip =
        "no recognizable message content, messaging style or reply action (category " +
        (n.category == null ? "unset" : "non-message") +
        ").";
      return r;
    }
    if (r.timestamp < now - 120000 || r.timestamp > now + 60000) {
      r.skip =
        "stale/restored notification or invalid timestamp; no reply sent.";
      return r;
    }
    // A conversation title is also used by one-to-one chats. Presence alone does not mean group.
    r.group =
      extra.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false) ||
      (style != null && style.isGroupConversation());
    return r;
  }
}

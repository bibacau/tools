package com.bibacau.personalos;

import android.app.*;
import android.content.*;
import android.media.*;
import android.media.session.*;
import android.net.Uri;
import android.os.*;
import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;
import java.util.*;
import org.json.*;

/** Local-only rule engine. Message contents never enter preferences or logs. */
public final class AutomationEngine {

  static android.content.SharedPreferences prefs(Context c) {
    return c.getSharedPreferences(
      "personal-os-automation",
      Context.MODE_PRIVATE
    );
  }

  static JSONArray rules(Context c) {
    try {
      return new JSONArray(prefs(c).getString("rules", "[]"));
    } catch (Exception e) {
      return new JSONArray();
    }
  }

  static JSONObject battery(Context c) {
    JSONObject out = new JSONObject();
    try {
      Intent i = c.registerReceiver(
        null,
        new IntentFilter(Intent.ACTION_BATTERY_CHANGED)
      );
      if (i != null) {
        out.put(
          "battery",
          (100 * i.getIntExtra(BatteryManager.EXTRA_LEVEL, 0)) /
            Math.max(1, i.getIntExtra(BatteryManager.EXTRA_SCALE, 100))
        );
        out.put(
          "charging",
          i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
        );
      }
    } catch (Exception ignored) {}
    return out;
  }

  static boolean notifications(Context c) {
    return androidx.core.app.NotificationManagerCompat.from(
      c
    ).areNotificationsEnabled();
  }

  static boolean listener(Context c) {
    return androidx.core.app.NotificationManagerCompat.getEnabledListenerPackages(
      c
    ).contains(c.getPackageName());
  }

  static void channels(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager n = c.getSystemService(NotificationManager.class);
    n.createNotificationChannel(
      new NotificationChannel(
        "automation",
        "Automation results",
        NotificationManager.IMPORTANCE_DEFAULT
      )
    );
    n.createNotificationChannel(
      new NotificationChannel(
        "automation-monitor",
        "Background battery monitoring",
        NotificationManager.IMPORTANCE_LOW
      )
    );
    NotificationChannel alarm = new NotificationChannel(
      "automation-alarm",
      "Automation alarms",
      NotificationManager.IMPORTANCE_HIGH
    );
    alarm.setSound(null, null);
    n.createNotificationChannel(alarm);
  }

  static synchronized void log(
    Context c,
    String id,
    String result,
    boolean test
  ) {
    try {
      JSONArray old = new JSONArray(prefs(c).getString("logs", "[]")),
        next = new JSONArray();
      if (old.length() > 0) {
        JSONObject previous = old.optJSONObject(0);
        if (
          previous != null &&
          id.equals(previous.optString("ruleId")) &&
          result.equals(previous.optString("result")) &&
          test == previous.optBoolean("test") &&
          System.currentTimeMillis() - previous.optLong("at") < 5000
        ) return;
      }
      next.put(
        new JSONObject()
          .put("ruleId", id)
          .put("at", System.currentTimeMillis())
          .put("result", result)
          .put("test", test)
      );
      for (int i = 0; i < Math.min(49, old.length()); i++) next.put(old.get(i));
      prefs(c).edit().putString("logs", next.toString()).apply();
    } catch (Exception ignored) {}
  }

  static boolean conditions(JSONObject r, JSONObject e) {
    JSONObject c = r.optJSONObject("conditions");
    if (c == null) return true;
    int max = c.optInt("batteryMax", 100);
    if (
      max < 100 && (!e.has("battery") || e.optInt("battery", 101) > max)
    ) return false;
    String charge = c.optString("charging", "any");
    if (
      !charge.equals("any") &&
      (!e.has("charging") || e.optBoolean("charging") != charge.equals("yes"))
    ) return false;
    String from = c.optString("from"),
      until = c.optString("until");
    if (!from.isEmpty() && !until.isEmpty()) {
      Calendar now = Calendar.getInstance();
      String t = String.format(
        Locale.ROOT,
        "%02d:%02d",
        now.get(Calendar.HOUR_OF_DAY),
        now.get(Calendar.MINUTE)
      );
      if (
        from.compareTo(until) <= 0
          ? t.compareTo(from) < 0 || t.compareTo(until) > 0
          : t.compareTo(from) < 0 && t.compareTo(until) > 0
      ) return false;
    }
    return true;
  }

  static synchronized String run(
    Context c,
    JSONObject r,
    JSONObject event,
    Notification.Action reply,
    boolean test
  ) {
    String id = r.optString("id"),
      action = r.optString("action"),
      result;
    long now = System.currentTimeMillis();
    try {
      if (!conditions(r, event)) {
        result =
          (event.has("app") ? event.optString("app") + " · " : "") +
          (test ? "Simulation: " : "Skipped: ") +
          "optional conditions did not match. No action sent.";
        log(c, id, result, test);
        return result;
      }
      if (test) {
        result = "Simulation: " + action + " would run. No action sent.";
        log(c, id, result, true);
        return result;
      }
      if (prefs(c).getBoolean("paused", false) || !r.optBoolean("enabled")) {
        result = "Skipped: paused or disabled.";
        log(c, id, result, false);
        return result;
      }
      String eventKey = event.optString("key");
      if (eventKey.isEmpty()) throw new Exception(
        "Invalid automation event; no action sent."
      );
      if (
        prefs(c)
          .getString("seen-" + id, "")
          .contains("|" + eventKey + "|") ||
        eventKey.equals(prefs(c).getString("key-" + id, "")) ||
        now - prefs(c).getLong("last-" + id, 0) <
          Math.max(10, r.optInt("cooldown", 600)) * 1000L
      ) {
        result =
          eventKey.equals(prefs(c).getString("key-" + id, "")) ||
          prefs(c)
            .getString("seen-" + id, "")
            .contains("|" + eventKey + "|")
            ? "Skipped: duplicate event; already handled."
            : "Skipped: per-rule cooldown is active.";
        log(c, id, event.optString("app", "") + " · " + result, false);
        return result;
      }
      String seen = prefs(c).getString("seen-" + id, "") + "|" + eventKey + "|";
      if (seen.length() > 16000) seen = seen.substring(
        seen.indexOf("|", seen.length() - 12000)
      );
      prefs(c)
        .edit()
        .putString("seen-" + id, seen)
        .apply();
      // Guard failed attempts too: an unsupported/cancelled reply must not loop on notification updates.
      prefs(c)
        .edit()
        .putLong("last-" + id, now)
        .putString("key-" + id, eventKey)
        .apply();
      if (action.equals("reply")) {
        if (reply == null || reply.actionIntent == null) throw new Exception(
          "No supported free-text reply action in this notification; nothing sent."
        );
        String day =
          Calendar.getInstance().get(Calendar.YEAR) +
          "-" +
          Calendar.getInstance().get(Calendar.DAY_OF_YEAR);
        String cap = "replies-" + id + "-" + day;
        if (prefs(c).getInt(cap, 0) >= 30) throw new Exception(
          "Daily reply limit reached (30 per rule)."
        );
        android.app.RemoteInput[] inputs = reply.getRemoteInputs();
        Bundle values = new Bundle();
        boolean free = false;
        for (android.app.RemoteInput input : inputs)
          if (input.getAllowFreeFormInput()) {
            values.putCharSequence(input.getResultKey(), r.optString("text"));
            free = true;
          }
        if (!free) throw new Exception(
          "App does not support a free-text notification reply."
        );
        Intent fill = new Intent();
        android.app.RemoteInput.addResultsToIntent(inputs, fill, values);
        if (
          Build.VERSION.SDK_INT >= 28
        ) android.app.RemoteInput.setResultsSource(
          fill,
          android.app.RemoteInput.SOURCE_FREE_FORM_INPUT
        );
        // Save duplicate guard before sending, including when an app rejects the PendingIntent.
        prefs(c)
          .edit()
          .putLong("last-" + id, now)
          .putString("key-" + id, eventKey)
          .putInt(cap, prefs(c).getInt(cap, 0) + 1)
          .apply();
        try {
          reply.actionIntent.send(c, 0, fill);
        } catch (Exception rejected) {
          throw new Exception(
            "Reply action expired or was rejected (" +
              rejected.getClass().getSimpleName() +
              "). Delivery was not confirmed."
          );
        }
        result = "Reply handed to app. Delivery is controlled by that app.";
      } else if (action.equals("notification")) {
        notify(c, r, null, false);
        result = "Notification requested.";
      } else if (action.equals("vibrate")) {
        Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) throw new Exception(
          "No vibration hardware."
        );
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(
          VibrationEffect.createWaveform(new long[] { 0, 300, 150, 300 }, -1)
        );
        else v.vibrate(new long[] { 0, 300, 150, 300 }, -1);
        result = "Vibration requested.";
      } else if (action.equals("alarm")) {
        notify(c, r, null, true);
        Intent i = new Intent(c, AutomationService.class).setAction("alarm");
        androidx.core.content.ContextCompat.startForegroundService(c, i);
        result = "Alarm requested. Volume and Do Not Disturb settings apply.";
      } else if (action.equals("spotify")) {
        String track = r.optString("track");
        if (
          !track.matches(
            "spotify:track:[A-Za-z0-9]+|https://open\\.spotify\\.com/track/[A-Za-z0-9]+(?:\\?.*)?"
          )
        ) throw new Exception("Invalid Spotify track.");
        String trackId = track.startsWith("spotify:track:")
          ? track.substring(14)
          : Uri.parse(track).getLastPathSegment();
        Uri playbackUri = Uri.parse("spotify:track:" + trackId),
          fallbackUri = Uri.parse("https://open.spotify.com/track/" + trackId);
        boolean sent = false;
        if (listener(c)) {
          MediaSessionManager manager = c.getSystemService(
            MediaSessionManager.class
          );
          for (MediaController controller : manager.getActiveSessions(
            new ComponentName(c, MessageListener.class)
          )) {
            PlaybackState state = controller.getPlaybackState();
            if (
              controller.getPackageName().equals("com.spotify.music") &&
              state != null &&
              (state.getActions() & PlaybackState.ACTION_PLAY_FROM_URI) != 0
            ) {
              controller.getTransportControls().playFromUri(playbackUri, null);
              sent = true;
              break;
            }
          }
        }
        if (sent) result =
          "Play-track request sent to active Spotify session; playback is controlled by Spotify.";
        else {
          notify(c, r, fallbackUri, false);
          result =
            "Spotify automatic track playback unavailable. Tap notification to open track.";
        }
      } else throw new Exception("Unsupported action.");
      prefs(c)
        .edit()
        .putLong("last-" + id, now)
        .putString("key-" + id, eventKey)
        .apply();
    } catch (Exception error) {
      result =
        error.getMessage() == null ? "Action failed." : error.getMessage();
    }
    log(
      c,
      id,
      (event.has("app") ? event.optString("app") + " · Matched · " : "") +
        result,
      false
    );
    return result;
  }

  static void notify(
    Context c,
    JSONObject r,
    Uri uri,
    boolean alarm
  ) throws Exception {
    if (!notifications(c)) throw new Exception(
      "Notifications disabled. Enable them in Android app settings."
    );
    channels(c);
    if (
      Build.VERSION.SDK_INT >= 26 &&
      c
        .getSystemService(NotificationManager.class)
        .getNotificationChannel(alarm ? "automation-alarm" : "automation")
        .getImportance() == NotificationManager.IMPORTANCE_NONE
    ) throw new Exception(
      "Automation notification channel is disabled. Enable it in Android notification settings."
    );
    Intent open =
      uri == null
        ? c.getPackageManager().getLaunchIntentForPackage(c.getPackageName())
        : new Intent(Intent.ACTION_VIEW, uri);
    PendingIntent tap = PendingIntent.getActivity(
      c,
      r.optString("id").hashCode(),
      open,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );
    NotificationCompat.Builder b = new NotificationCompat.Builder(
      c,
      alarm ? "automation-alarm" : "automation"
    )
      .setSmallIcon(android.R.drawable.ic_popup_reminder)
      .setContentTitle(r.optString("name", "Tools"))
      .setContentText(
        uri == null ? r.optString("text") : "Tap to open Spotify track"
      )
      .setContentIntent(tap)
      .setAutoCancel(!alarm);
    if (alarm) {
      PendingIntent stop = PendingIntent.getBroadcast(
        c,
        42,
        new Intent(c, AutomationReceiver.class).setAction("stop-alarm"),
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
      );
      b.addAction(android.R.drawable.ic_media_pause, "Stop alarm", stop);
    }
    c.getSystemService(NotificationManager.class).notify(
      r.optString("id").hashCode(),
      b.build()
    );
  }

  static void dispatch(
    Context c,
    String kind,
    JSONObject event,
    Notification.Action reply
  ) {
    JSONArray list = rules(c);
    for (int i = 0; i < list.length(); i++) {
      JSONObject r = list.optJSONObject(i);
      if (r == null || !r.optString("trigger").equals(kind)) continue;
      String id = r.optString("id");
      if (
        !kind.equals("message") &&
        (!r.optBoolean("enabled") || prefs(c).getBoolean("paused", false))
      ) continue;
      if (kind.equals("battery")) {
        boolean below = event.optInt("battery", 101) < r.optInt("threshold", 5),
          was = prefs(c).getBoolean("below-" + id, false);
        prefs(c)
          .edit()
          .putBoolean("below-" + id, below)
          .apply();
        if (!below || was) continue;
      }
      if (kind.equals("message")) {
        JSONArray apps = r.optJSONArray("apps");
        boolean selected = false;
        if (apps != null) for (int j = 0; j < apps.length(); j++) if (
          apps.optString(j).equals(event.optString("app"))
        ) selected = true;
        if (!selected) {
          log(
            c,
            id,
            event.optString("app") +
              " · Skipped: app not selected for this rule; content not matched.",
            false
          );
          continue;
        }
        String skip = prefs(c).getBoolean("paused", false)
          ? "Pause All is active."
          : !r.optBoolean("enabled")
            ? "rule disabled."
            : event.optBoolean("group") && !r.optBoolean("includeGroups")
              ? "group conversations excluded."
              : null;
        if (skip != null) {
          log(c, id, event.optString("app") + " · Skipped: " + skip, false);
          continue;
        }
        String sender = r.optString("sender");
        if (
          !sender.isEmpty() &&
          !event
            .optString("sender")
            .toLowerCase(Locale.ROOT)
            .contains(sender.toLowerCase(Locale.ROOT))
        ) {
          log(
            c,
            id,
            event.optString("app") + " · Skipped: sender filter did not match.",
            false
          );
          continue;
        }
      }
      run(c, r, event, reply, false);
    }
  }

  static PendingIntent pending(Context c, String id) {
    return PendingIntent.getBroadcast(
      c,
      id.hashCode(),
      new Intent(c, AutomationReceiver.class)
        .setAction("scheduled")
        .setData(Uri.parse("personal-os://rule/" + id))
        .putExtra("id", id),
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );
  }

  static void schedule(Context c, JSONObject r) {
    String trigger = r.optString("trigger");
    if (
      !r.optBoolean("enabled") ||
      prefs(c).getBoolean("paused", false) ||
      (!trigger.equals("schedule") && !trigger.equals("countdown"))
    ) return;
    long now = System.currentTimeMillis(),
      next = Long.MAX_VALUE;
    if (trigger.equals("countdown")) {
      long end = r.optLong("started") + r.optLong("minutes", 5) * 60000L;
      if (
        prefs(c).getLong("done-" + r.optString("id"), 0) == r.optLong("started")
      ) return;
      next = Math.max(now + 1000, end);
    } else {
      String[] time = r.optString("time", "09:00").split(":");
      JSONArray days = r.optJSONArray("days");
      for (int d = 0; d < 8; d++) {
        Calendar t = Calendar.getInstance();
        t.add(Calendar.DATE, d);
        t.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time[0]));
        t.set(Calendar.MINUTE, Integer.parseInt(time[1]));
        t.set(Calendar.SECOND, 0);
        t.set(Calendar.MILLISECOND, 0);
        boolean day = false;
        if (days != null) for (int j = 0; j < days.length(); j++) if (
          days.optInt(j) == t.get(Calendar.DAY_OF_WEEK) - 1
        ) day = true;
        if (day && t.getTimeInMillis() > now) next = Math.min(
          next,
          t.getTimeInMillis()
        );
      }
    }
    if (next != Long.MAX_VALUE) {
      prefs(c)
        .edit()
        .putLong("due-" + r.optString("id"), next)
        .apply();
      c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(
        AlarmManager.RTC_WAKEUP,
        next,
        pending(c, r.optString("id"))
      );
    }
  }

  static void refresh(Context c) {
    JSONArray list = rules(c);
    boolean monitor = false;
    for (int i = 0; i < list.length(); i++) {
      JSONObject r = list.optJSONObject(i);
      if (r == null) continue;
      try {
        c.getSystemService(AlarmManager.class).cancel(
          pending(c, r.optString("id"))
        );
        schedule(c, r);
      } catch (Exception e) {
        log(
          c,
          r.optString("id"),
          "Scheduling failed: open the app and check permissions.",
          false
        );
      }
      if (
        r.optBoolean("enabled") &&
        (Arrays.asList("battery", "connected", "disconnected").contains(
          r.optString("trigger")
        ) ||
          r.optString("action").equals("alarm"))
      ) monitor = true;
    }
    if (monitor && !prefs(c).getBoolean("paused", false)) {
      try {
        androidx.core.content.ContextCompat.startForegroundService(
          c,
          new Intent(c, AutomationService.class).setAction("monitor")
        );
      } catch (Exception e) {
        log(
          c,
          "monitor",
          "Background start blocked by Android; open the app to resume.",
          false
        );
      }
    } else c.stopService(new Intent(c, AutomationService.class));
    if (!prefs(c).getBoolean("paused", false)) {
      try {
        dispatch(
          c,
          "battery",
          battery(c).put(
            "key",
            "battery:refresh:" + System.currentTimeMillis()
          ),
          null
        );
      } catch (Exception ignored) {}
    }
  }
}

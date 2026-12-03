package com.bibacau.personalos;

import static org.junit.Assert.*;

import android.app.*;
import android.content.*;
import android.os.*;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28)
public class AutomationRegressionTest {

  Context c;
  long now;

  @Before
  public void setup() {
    c = RuntimeEnvironment.getApplication();
    AutomationEngine.prefs(c).edit().clear().commit();
    now = System.currentTimeMillis();
  }

  JSONObject rule() throws Exception {
    return new JSONObject(
      "{\"id\":\"r1\",\"name\":\"Test\",\"enabled\":true,\"trigger\":\"message\",\"action\":\"reply\",\"text\":\"hello\",\"threshold\":5,\"cooldown\":10,\"apps\":[\"com.instagram.android\"],\"sender\":\"\",\"includeGroups\":false,\"conditions\":{\"batteryMax\":100,\"charging\":\"any\",\"from\":\"\",\"until\":\"\"}}"
    );
  }

  void rules(JSONObject r) {
    AutomationEngine.prefs(c)
      .edit()
      .putString("rules", new JSONArray().put(r).toString())
      .commit();
  }

  JSONObject event(String key) throws Exception {
    return new JSONObject()
      .put("app", "com.instagram.android")
      .put("sender", "Private Sender")
      .put("key", key)
      .put("battery", 50);
  }

  String logs() {
    return AutomationEngine.prefs(c).getString("logs", "[]");
  }

  Notification notification(String category) {
    return new Notification.Builder(c, "test")
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Private Sender")
      .setContentText("Private message")
      .setCategory(category)
      .setWhen(now)
      .build();
  }

  Notification.Action action(boolean free, int semantic) {
    return new Notification.Action.Builder(
      null,
      "Reply",
      PendingIntent.getBroadcast(
        c,
        1,
        new Intent("test.reply"),
        PendingIntent.FLAG_UPDATE_CURRENT
      )
    )
      .addRemoteInput(
        new RemoteInput.Builder("reply")
          .setAllowFreeFormInput(free)
          .setChoices(new CharSequence[] { "Yes" })
          .build()
      )
      .setSemanticAction(semantic)
      .build();
  }

  @Test
  public void instagramUncategorisedTextIsDetectedWithoutClaimingReplySupport() {
    NotificationInspector.Result result = NotificationInspector.inspect(
      notification(null),
      now,
      now
    );
    assertNull(result.skip);
    assertNull(result.reply);
    assertFalse(result.group);
  }

  @Test
  public void missingWhenUsesPostedTimeAndOldMessagesAreSkipped() {
    Notification n = notification(null);
    n.when = 0;
    assertNull(NotificationInspector.inspect(n, now, now).skip);
    n.when = now - 121000;
    assertTrue(
      NotificationInspector.inspect(n, now, now).skip.contains("stale")
    );
  }

  @Test
  public void summariesAndNonMessagesHaveVisibleReasons() {
    Notification n = notification(null);
    n.flags |= Notification.FLAG_GROUP_SUMMARY;
    assertTrue(
      NotificationInspector.inspect(n, now, now).skip.contains("summary")
    );
    assertNotNull(
      NotificationInspector.inspect(
        notification(Notification.CATEGORY_PROMO),
        now,
        now
      ).skip
    );
  }

  @Test
  public void conversationTitleAloneDoesNotMakeDirectMessagesGroups() {
    Notification n = notification(Notification.CATEGORY_MESSAGE);
    n.extras.putCharSequence(
      Notification.EXTRA_CONVERSATION_TITLE,
      "Direct chat"
    );
    assertFalse(NotificationInspector.inspect(n, now, now).group);
    n.extras.putBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, true);
    assertTrue(NotificationInspector.inspect(n, now, now).group);
  }

  @Test
  public void onlyFreeTextReplyActionsAreSupported() {
    Notification n = notification(null);
    n.actions = new Notification.Action[] {
      action(false, Notification.Action.SEMANTIC_ACTION_REPLY),
    };
    assertNull(NotificationInspector.replyAction(n));
    n.actions = new Notification.Action[] {
      action(true, Notification.Action.SEMANTIC_ACTION_MARK_AS_READ),
    };
    assertNull(NotificationInspector.replyAction(n));
    n.actions = new Notification.Action[] {
      action(true, Notification.Action.SEMANTIC_ACTION_REPLY),
    };
    assertSame(n.actions[0], NotificationInspector.replyAction(n));
  }

  @Test
  public void ownMessagingStyleMessagesCannotCauseReplyLoops() {
    Person user = new Person.Builder().setName("Me").setKey("self").build();
    Notification n = new NotificationCompat.Builder(c, "test")
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setStyle(
        new NotificationCompat.MessagingStyle(user).addMessage(
          "Outgoing",
          now,
          user
        )
      )
      .build();
    assertTrue(
      NotificationInspector.inspect(n, now, now).skip.contains("self")
    );
  }

  @Test
  public void senderGroupAppDisabledAndPausedSkipsAreLoggedWithoutContent() throws Exception {
    JSONObject r = rule();
    rules(r.put("sender", "Other"));
    AutomationEngine.dispatch(c, "message", event("a"), null);
    assertTrue(logs().contains("sender filter"));
    rules(r.put("sender", ""));
    AutomationEngine.dispatch(
      c,
      "message",
      event("b").put("group", true),
      null
    );
    assertTrue(logs().contains("group conversations"));
    AutomationEngine.dispatch(
      c,
      "message",
      event("c").put("app", "com.tencent.mm"),
      null
    );
    assertTrue(logs().contains("app not selected"));
    rules(r.put("enabled", false));
    AutomationEngine.dispatch(c, "message", event("d"), null);
    assertTrue(logs().contains("disabled"));
    AutomationEngine.prefs(c).edit().putBoolean("paused", true).commit();
    AutomationEngine.dispatch(c, "message", event("e"), null);
    assertTrue(logs().contains("Pause All"));
    assertFalse(logs().contains("Private Sender"));
    assertFalse(logs().contains("Private message"));
  }

  @Test
  public void unsupportedReplyFailureAndDuplicateCooldownSurvivePreferencesReload() throws Exception {
    JSONObject r = rule();
    assertTrue(
      AutomationEngine.run(c, r, event("a"), null, false).contains(
        "No supported"
      )
    );
    assertTrue(logs().contains("Matched"));
    assertTrue(
      AutomationEngine.run(c, r, event("a"), null, false).contains("duplicate")
    );
    assertTrue(
      AutomationEngine.run(c, r, event("b"), null, false).contains("cooldown")
    );
    assertTrue(
      c
        .getSharedPreferences("personal-os-automation", Context.MODE_PRIVATE)
        .getLong("last-r1", 0) > 0
    );
  }

  @Test
  public void simulationNeverSendsPendingIntentOrConsumesCooldownEvenWhilePaused() throws Exception {
    AutomationEngine.prefs(c).edit().putBoolean("paused", true).commit();
    Notification.Action reply = action(
      true,
      Notification.Action.SEMANTIC_ACTION_REPLY
    );
    assertTrue(
      AutomationEngine.run(c, rule(), event("test"), reply, true).contains(
        "No action sent"
      )
    );
    assertTrue(
      Shadows.shadowOf((Application) c)
        .getBroadcastIntents()
        .isEmpty()
    );
    assertFalse(AutomationEngine.prefs(c).contains("last-r1"));
    assertTrue(logs().contains("Simulation"));
  }

  @Test
  public void simulationConditionFailureIsAlsoRecorded() throws Exception {
    JSONObject r = rule();
    r.getJSONObject("conditions").put("batteryMax", 10);
    assertTrue(
      AutomationEngine.run(c, r, event("test"), null, true).contains(
        "conditions"
      )
    );
    assertTrue(new JSONArray(logs()).getJSONObject(0).getBoolean("test"));
  }

  @Test
  public void batteryOnlyCrossesStrictThresholdOnceAndResetsAboveIt() throws Exception {
    JSONObject r = rule().put("trigger", "battery").put("action", "vibrate");
    rules(r);
    AutomationEngine.dispatch(c, "battery", event("1").put("battery", 5), null);
    assertEquals("[]", logs());
    AutomationEngine.dispatch(c, "battery", event("2").put("battery", 4), null);
    assertTrue(AutomationEngine.prefs(c).getBoolean("below-r1", false));
    int count = new JSONArray(logs()).length();
    AutomationEngine.dispatch(c, "battery", event("3").put("battery", 3), null);
    assertEquals(count, new JSONArray(logs()).length());
    AutomationEngine.dispatch(c, "battery", event("4").put("battery", 6), null);
    assertFalse(AutomationEngine.prefs(c).getBoolean("below-r1", true));
  }

  @Test
  public void countdownCompletionIsOneShotAndPausedRulesDoNotSchedule() throws Exception {
    JSONObject r = rule()
      .put("trigger", "countdown")
      .put("started", now)
      .put("minutes", 1);
    AutomationEngine.schedule(c, r);
    assertTrue(AutomationEngine.prefs(c).getLong("due-r1", 0) >= now + 60000);
    AutomationEngine.prefs(c)
      .edit()
      .remove("due-r1")
      .putLong("done-r1", now)
      .commit();
    AutomationEngine.schedule(c, r);
    assertFalse(AutomationEngine.prefs(c).contains("due-r1"));
    AutomationEngine.prefs(c)
      .edit()
      .remove("done-r1")
      .putBoolean("paused", true)
      .commit();
    AutomationEngine.schedule(c, r);
    assertFalse(AutomationEngine.prefs(c).contains("due-r1"));
  }

  @Test
  public void weekdaysScheduleNextSelectedLocalDay() throws Exception {
    java.util.Calendar t = java.util.Calendar.getInstance();
    int day = (t.get(java.util.Calendar.DAY_OF_WEEK) + 1) % 7;
    JSONObject r = rule()
      .put("trigger", "schedule")
      .put("days", new JSONArray().put(day))
      .put("time", "09:23");
    AutomationEngine.schedule(c, r);
    java.util.Calendar due = java.util.Calendar.getInstance();
    due.setTimeInMillis(AutomationEngine.prefs(c).getLong("due-r1", 0));
    assertEquals(day, due.get(java.util.Calendar.DAY_OF_WEEK) - 1);
    assertEquals(9, due.get(java.util.Calendar.HOUR_OF_DAY));
    assertEquals(23, due.get(java.util.Calendar.MINUTE));
  }

  @Test
  public void staleQueuedAlarmAfterEditAndPausedCountdownCannotRunOrConsume() throws Exception {
    JSONObject r = rule()
      .put("trigger", "countdown")
      .put("started", now)
      .put("minutes", 10);
    rules(r);
    AutomationEngine.prefs(c)
      .edit()
      .putLong("due-r1", now + 600000)
      .commit();
    Intent alarm = new Intent("scheduled").putExtra("id", "r1");
    new AutomationReceiver().onReceive(c, alarm);
    assertTrue(logs().contains("stale alarm"));
    assertFalse(AutomationEngine.prefs(c).contains("done-r1"));
    AutomationEngine.prefs(c).edit().putBoolean("paused", true).commit();
    new AutomationReceiver().onReceive(c, alarm);
    assertTrue(logs().contains("Countdown was not consumed"));
    assertFalse(AutomationEngine.prefs(c).contains("done-r1"));
  }

  @Test
  public void missingBatteryAndChargingConditionsSkipSafelyAndLog() throws Exception {
    JSONObject r = rule();
    r.getJSONObject("conditions").put("charging", "yes");
    assertTrue(
      AutomationEngine.run(
        c,
        r,
        event("a").put("charging", false),
        null,
        false
      ).contains("conditions")
    );
    r.getJSONObject("conditions").put("charging", "any").put("batteryMax", 20);
    JSONObject e = event("b");
    e.remove("battery");
    assertTrue(
      AutomationEngine.run(c, r, e, null, false).contains("conditions")
    );
    assertFalse(AutomationEngine.prefs(c).contains("last-r1"));
  }

  @Test
  @Config(sdk = 31)
  public void immutableOrAuthenticationRequiredRepliesAreNotAutomaticReplyActions() {
    Notification n = notification(null);
    PendingIntent immutable = PendingIntent.getBroadcast(
      c,
      1,
      new Intent("immutable"),
      PendingIntent.FLAG_IMMUTABLE
    );
    n.actions = new Notification.Action[] {
      new Notification.Action.Builder(null, "Reply", immutable)
        .addRemoteInput(new RemoteInput.Builder("reply").build())
        .build(),
    };
    assertNull(NotificationInspector.replyAction(n));
    PendingIntent mutable = PendingIntent.getBroadcast(
      c,
      2,
      new Intent("mutable"),
      PendingIntent.FLAG_MUTABLE
    );
    n.actions = new Notification.Action[] {
      new Notification.Action.Builder(null, "Reply", mutable)
        .addRemoteInput(new RemoteInput.Builder("reply").build())
        .setAuthenticationRequired(true)
        .build(),
    };
    assertNull(NotificationInspector.replyAction(n));
  }
}

package com.bibacau.personalos;

import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
import androidx.core.app.NotificationCompat;
import org.json.*;

public class AutomationService extends Service {

  public static volatile boolean running = false;
  private BroadcastReceiver receiver;
  private MediaPlayer player;
  private final Handler handler = new Handler(Looper.getMainLooper());

  public IBinder onBind(Intent intent) {
    return null;
  }

  public int onStartCommand(Intent intent, int flags, int startId) {
    if (AutomationEngine.prefs(this).getBoolean("paused", false)) {
      stopSelf();
      return START_NOT_STICKY;
    }
    AutomationEngine.channels(this);
    PendingIntent stop = PendingIntent.getBroadcast(
      this,
      42,
      new Intent(this, AutomationReceiver.class).setAction("stop-alarm"),
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );
    startForeground(
      6001,
      new NotificationCompat.Builder(this, "automation-monitor")
        .setSmallIcon(android.R.drawable.ic_popup_reminder)
        .setContentTitle("Tools automation")
        .setContentText(
          "Local automation is active. Manage or pause rules in Automation."
        )
        .addAction(0, "Stop alarm", stop)
        .setOngoing(true)
        .build()
    );
    running = true;
    if (intent != null && "alarm".equals(intent.getAction())) {
      stopAlarm();
      try {
        player = new MediaPlayer();
        player.setAudioAttributes(
          new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        );
        player.setDataSource(
          this,
          android.media.RingtoneManager.getDefaultUri(
            android.media.RingtoneManager.TYPE_ALARM
          )
        );
        player.setLooping(true);
        player.prepare();
        player.start();
        handler.postDelayed(this::stopAlarm, 60000);
      } catch (Exception e) {
        AutomationEngine.log(
          this,
          "alarm",
          "Alarm audio unavailable. Check alarm volume and DND settings.",
          false
        );
      }
    }
    if (receiver == null) {
      receiver = new BroadcastReceiver() {
        public void onReceive(Context c, Intent i) {
          try {
            JSONObject e = AutomationEngine.battery(c).put(
              "key",
              "battery:" + System.currentTimeMillis()
            );
            String action = i.getAction();
            AutomationEngine.dispatch(
              c,
              Intent.ACTION_POWER_CONNECTED.equals(action)
                ? "connected"
                : Intent.ACTION_POWER_DISCONNECTED.equals(action)
                  ? "disconnected"
                  : "battery",
              e,
              null
            );
          } catch (Exception ignored) {}
        }
      };
      IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
      filter.addAction(Intent.ACTION_POWER_CONNECTED);
      filter.addAction(Intent.ACTION_POWER_DISCONNECTED);
      androidx.core.content.ContextCompat.registerReceiver(
        this,
        receiver,
        filter,
        androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED
      );
    }
    return START_STICKY;
  }

  private void stopAlarm() {
    handler.removeCallbacksAndMessages(null);
    if (player != null) {
      player.release();
      player = null;
    }
  }

  public void onDestroy() {
    running = false;
    JSONArray list = AutomationEngine.rules(this);
    for (int j = 0; j < list.length(); j++) {
      JSONObject r = list.optJSONObject(j);
      if (r != null && "alarm".equals(r.optString("action"))) getSystemService(
        NotificationManager.class
      ).cancel(r.optString("id").hashCode());
    }
    if (receiver != null) unregisterReceiver(receiver);
    stopAlarm();
    handler.removeCallbacksAndMessages(null);
    super.onDestroy();
  }
}

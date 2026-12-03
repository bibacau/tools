package com.bibacau.personalos;

import android.content.*;
import org.json.*;

public class AutomationReceiver extends BroadcastReceiver {

  public void onReceive(Context c, Intent intent) {
    if ("stop-alarm".equals(intent.getAction())) {
      c.stopService(new Intent(c, AutomationService.class));
      AutomationEngine.refresh(c);
      return;
    }
    if ("scheduled".equals(intent.getAction())) {
      String id = intent.getStringExtra("id");
      JSONArray all = AutomationEngine.rules(c);
      for (int i = 0; i < all.length(); i++) {
        JSONObject r = all.optJSONObject(i);
        if (r == null || !r.optString("id").equals(id)) continue;
        try {
          String key = r.optString("trigger").equals("countdown")
            ? "countdown:" + r.optLong("started")
            : "schedule:" + AutomationEngine.prefs(c).getLong("due-" + id, 0);
          if (
            r.optString("trigger").equals("countdown")
          ) AutomationEngine.prefs(c)
            .edit()
            .putLong("done-" + id, r.optLong("started"))
            .apply();
          AutomationEngine.run(
            c,
            r,
            AutomationEngine.battery(c).put("key", key),
            null,
            false
          );
          AutomationEngine.schedule(c, r);
        } catch (Exception e) {
          AutomationEngine.log(c, id, "Scheduled action failed.", false);
        }
      }
    } else AutomationEngine.refresh(c);
  }
}

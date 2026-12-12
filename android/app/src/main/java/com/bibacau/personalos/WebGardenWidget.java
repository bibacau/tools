package com.bibacau.personalos;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.graphics.*;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.*;

/** Offline RemoteViews widget: only explicit shortcut/config metadata is mirrored from the app. */
public class WebGardenWidget extends AppWidgetProvider {

  static android.content.SharedPreferences prefs(Context c) {
    return c.getSharedPreferences("tools-web-widget", Context.MODE_PRIVATE);
  }

  static int[] layout(int width, int height, int preferred) {
    int fit = Math.max(2, Math.min(8, (width - 16) / 44));
    int auto = width >= 250 && width < 370 ? 6 : fit;
    int columns =
      preferred > 0
        ? Math.min(Math.max(2, preferred), Math.max(fit, auto))
        : auto;
    int rows = Math.max(1, Math.min(3, (height - 36) / 72));
    return new int[] { columns, rows };
  }

  // Maximize the shorter side of each visible tile, respecting the user's row limit.
  static int[] fit(int width, int height, int preferred, int count) {
    int[] limits = layout(width, height, preferred);
    int shown = Math.min(count, limits[0] * limits[1]);
    int available = height - (height < 110 ? 8 : 28) - (height >= 85 ? 26 : 0);
    int best = 0,
      rows = 1;
    for (int r = 1; r <= Math.min(limits[1], shown); r++) {
      int cols = (shown + r - 1) / r;
      if (cols > limits[0]) continue;
      int side = Math.min((width - 16) / cols, available / r);
      if (side > best) {
        best = side;
        rows = r;
      }
    }
    return new int[] { shown, rows };
  }

  static boolean safeUrl(String value) {
    try {
      java.net.URI uri = new java.net.URI(value);
      return (
        ("https".equalsIgnoreCase(uri.getScheme()) ||
          "http".equalsIgnoreCase(uri.getScheme())) &&
        uri.getHost() != null &&
        !uri.getHost().isEmpty() &&
        uri.getUserInfo() == null &&
        uri.getPort() <= 65535
      );
    } catch (Exception invalid) {
      return false;
    }
  }

  static void configure(
    Context c,
    JSONArray input,
    JSONObject settings
  ) throws Exception {
    if (input.length() > 24) throw new Exception(
      "Limit the widget to 24 websites."
    );
    JSONArray links = new JSONArray();
    for (int i = 0; i < input.length(); i++) {
      JSONObject link = input.getJSONObject(i);
      if (!safeUrl(link.optString("url"))) throw new Exception(
        "Only public-format HTTP/HTTPS shortcuts without credentials are supported."
      );
      links.put(
        new JSONObject()
          .put("id", link.optString("id"))
          .put(
            "name",
            link
              .optString("name")
              .substring(0, Math.min(60, link.optString("name").length()))
          )
          .put("url", link.optString("url"))
          .put("icon", link.optString("icon", "globe"))
      );
    }
    String theme = settings.optString("theme", "garden");
    if (
      !java.util.Arrays.asList("garden", "post", "night").contains(theme)
    ) throw new Exception("Unknown widget theme.");
    JSONObject clean = new JSONObject()
      .put("theme", theme)
      .put(
        "title",
        settings
          .optString("title", "Little web garden")
          .substring(
            0,
            Math.min(
              40,
              settings.optString("title", "Little web garden").length()
            )
          )
      )
      .put("columns", Math.min(8, Math.max(0, settings.optInt("columns", 0))))
      .put("labels", settings.optBoolean("labels", true));
    if (
      !prefs(c)
        .edit()
        .putString("links", links.toString())
        .putString("settings", clean.toString())
        .commit()
    ) throw new Exception("Could not save widget settings.");
    refresh(c);
  }

  static void refresh(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    for (int id : m.getAppWidgetIds(
      new ComponentName(c, WebGardenWidget.class)
    ))
      render(c, m, id, m.getAppWidgetOptions(id));
  }

  @Override
  public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) render(c, m, id, m.getAppWidgetOptions(id));
  }

  @Override
  public void onAppWidgetOptionsChanged(
    Context c,
    AppWidgetManager m,
    int id,
    Bundle options
  ) {
    render(c, m, id, options);
  }

  static RemoteViews views(Context c, int id, Bundle options) throws Exception {
    int width = options.getInt(
      AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
      300
    );
    int height = options.getInt(
      AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,
      120
    );
    int wide = options.getInt(
      AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH,
      width
    );
    int tall = options.getInt(
      AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
      height
    );
    RemoteViews portrait = build(c, id, width, tall);
    if (width == wide && height == tall) return portrait;
    return new RemoteViews(build(c, id, wide, height), portrait);
  }

  private static RemoteViews build(
    Context c,
    int id,
    int width,
    int height
  ) throws Exception {
    JSONObject settings = new JSONObject(prefs(c).getString("settings", "{}"));
    JSONArray links = new JSONArray(prefs(c).getString("links", "[]"));
    int[] dimensions = fit(
      width,
      height,
      settings.optInt("columns", 0),
      links.length()
    );
    boolean night = "night".equals(settings.optString("theme")),
      post = "post".equals(settings.optString("theme"));
    int ink = Color.parseColor(
      night ? "#fff9e8" : post ? "#633c35" : "#263e35"
    );
    RemoteViews root = new RemoteViews(
      c.getPackageName(),
      R.layout.web_garden_widget
    );
    root.setInt(
      R.id.garden_root,
      "setBackgroundResource",
      night
        ? R.drawable.web_garden_night
        : post
          ? R.drawable.web_garden_post
          : R.drawable.web_garden_paper
    );
    root.setTextViewText(
      R.id.garden_title,
      settings.optString("title", "Little web garden")
    );
    root.setTextColor(R.id.garden_title, ink);
    root.setTextColor(R.id.garden_empty, ink);
    root.setTextColor(R.id.garden_footer, ink);
    Intent app = Intent.makeMainActivity(
      new ComponentName(c, MainActivity.class)
    ).addFlags(
      Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
    );
    root.setOnClickPendingIntent(
      R.id.garden_root,
      PendingIntent.getActivity(
        c,
        id,
        app,
        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
      )
    );
    root.setContentDescription(R.id.garden_root, "Open Tools");
    int gap = Math.max(
      1,
      Math.round(2 * c.getResources().getDisplayMetrics().density)
    );
    int[] colors = {
      R.drawable.tile_rose,
      R.drawable.tile_mint,
      R.drawable.tile_sun,
      R.drawable.tile_lilac,
      R.drawable.tile_blue,
      R.drawable.tile_peach,
    };
    root.setViewVisibility(
      R.id.garden_footer,
      height < 110 ? android.view.View.GONE : android.view.View.VISIBLE
    );
    root.setViewVisibility(
      R.id.garden_header,
      height < 85 ? android.view.View.GONE : android.view.View.VISIBLE
    );
    if (height < 110) {
      int pad = Math.round(4 * c.getResources().getDisplayMetrics().density);
      root.setViewPadding(R.id.garden_root, pad, pad, pad, pad);
    }
    root.removeAllViews(R.id.garden_rows);
    int shown = 0;
    for (int row = 0; row < dimensions[1] && shown < dimensions[0]; row++) {
      RemoteViews line = new RemoteViews(
        c.getPackageName(),
        R.layout.web_garden_row
      );
      int columns =
        (dimensions[0] - shown + dimensions[1] - row - 1) /
        (dimensions[1] - row);
      for (int col = 0; col < columns; col++) {
        int index = shown;
        JSONObject link = links.optJSONObject(index);
        if (link == null || !safeUrl(link.optString("url"))) continue;
        RemoteViews bubble = new RemoteViews(
          c.getPackageName(),
          R.layout.web_garden_bubble
        );
        bubble.setViewPadding(R.id.garden_cell, gap, gap, gap, gap);
        bubble.setInt(
          R.id.garden_bubble_root,
          "setBackgroundResource",
          colors[index % colors.length]
        );
        bubble.setImageViewResource(
          R.id.garden_bubble_icon,
          ShortcutSymbols.icon(link.optString("icon"))
        );
        bubble.setTextViewText(
          R.id.garden_bubble_label,
          link.optString("name")
        );
        bubble.setTextColor(R.id.garden_bubble_label, 0xff193457);
        bubble.setViewVisibility(
          R.id.garden_bubble_label,
          settings.optBoolean("labels", true)
            ? android.view.View.VISIBLE
            : android.view.View.GONE
        );
        bubble.setContentDescription(
          R.id.garden_bubble_root,
          link.optString("name")
        );
        Intent target = new Intent(
          Intent.ACTION_VIEW,
          android.net.Uri.parse(link.getString("url"))
        )
          .addCategory(Intent.CATEGORY_BROWSABLE)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (
          new Intent(target)
            .setPackage("com.android.chrome")
            .resolveActivity(c.getPackageManager()) != null
        ) target.setPackage("com.android.chrome");
        bubble.setOnClickPendingIntent(
          R.id.garden_bubble_root,
          PendingIntent.getActivity(
            c,
            (id + ":" + link.optString("id")).hashCode(),
            target,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
          )
        );
        line.addView(R.id.garden_row, bubble);
        shown++;
      }
      root.addView(R.id.garden_rows, line);
    }
    root.setViewVisibility(
      R.id.garden_empty,
      shown == 0 ? android.view.View.VISIBLE : android.view.View.GONE
    );
    return root;
  }

  static void render(Context c, AppWidgetManager m, int id, Bundle options) {
    try {
      m.updateAppWidget(id, views(c, id, options));
    } catch (Exception ignored) {
      /* Invalid persisted configuration never opens an unsafe URL. */
    }
  }
}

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
    JSONObject settings = new JSONObject(prefs(c).getString("settings", "{}"));
    JSONArray links = new JSONArray(prefs(c).getString("links", "[]"));
    int[] dimensions = layout(
      options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300),
      options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120),
      settings.optInt("columns", 0)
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
    int height = options.getInt(
      AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,
      120
    );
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
    for (int row = 0; row < dimensions[1]; row++) {
      RemoteViews line = new RemoteViews(
        c.getPackageName(),
        R.layout.web_garden_row
      );
      for (int col = 0; col < dimensions[0]; col++) {
        int index = row * dimensions[0] + col;
        if (index >= links.length()) break;
        JSONObject link = links.optJSONObject(index);
        if (link == null || !safeUrl(link.optString("url"))) continue;
        RemoteViews bubble = new RemoteViews(
          c.getPackageName(),
          R.layout.web_garden_bubble
        );
        bubble.setImageViewBitmap(
          R.id.garden_bubble_icon,
          icon(link.optString("icon"), index)
        );
        bubble.setTextViewText(
          R.id.garden_bubble_label,
          link.optString("name")
        );
        bubble.setTextColor(R.id.garden_bubble_label, ink);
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
        Intent target = new Intent(c, WebShortcutActivity.class)
          .setData(android.net.Uri.parse(link.optString("url")))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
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
      if (shown > row * dimensions[0]) root.addView(R.id.garden_rows, line);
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

  static Bitmap icon(String kind, int index) {
    int size = 128;
    Bitmap result = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(result);
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    int[] colors = {
      0xffc9d6bc, 0xfff3c6b0, 0xfff4dda4, 0xffc5d7df, 0xffd8d6ad, 0xfff3c6b0,
    };
    p.setColor(colors[index % colors.length]);
    canvas.drawCircle(64, 64, 61, p);
    p.setColor(0xff263e35);
    p.setStrokeWidth(5);
    p.setStrokeJoin(Paint.Join.ROUND);
    p.setStrokeCap(Paint.Cap.ROUND);
    p.setStyle(Paint.Style.STROKE);
    if ("play".equals(kind)) {
      Path path = new Path();
      path.moveTo(52, 42);
      path.lineTo(86, 64);
      path.lineTo(52, 86);
      path.close();
      canvas.drawPath(path, p);
    } else if ("mail".equals(kind)) {
      canvas.drawRoundRect(34, 43, 94, 85, 5, 5, p);
      canvas.drawLine(36, 46, 64, 68, p);
      canvas.drawLine(64, 68, 92, 46, p);
    } else if ("book".equals(kind)) {
      canvas.drawRect(36, 39, 92, 89, p);
      canvas.drawLine(64, 41, 64, 88, p);
      canvas.drawLine(44, 52, 56, 52, p);
      canvas.drawLine(72, 52, 84, 52, p);
    } else if ("code".equals(kind)) {
      canvas.drawLine(48, 45, 33, 64, p);
      canvas.drawLine(33, 64, 48, 83, p);
      canvas.drawLine(80, 45, 95, 64, p);
      canvas.drawLine(95, 64, 80, 83, p);
      canvas.drawLine(72, 38, 57, 90, p);
    } else if ("music".equals(kind)) {
      canvas.drawLine(59, 42, 59, 82, p);
      canvas.drawLine(59, 42, 88, 35, p);
      canvas.drawLine(88, 35, 88, 74, p);
      p.setStyle(Paint.Style.FILL);
      canvas.drawOval(41, 75, 59, 89, p);
      canvas.drawOval(70, 67, 88, 81, p);
    } else {
      p.setStyle(Paint.Style.FILL);
      p.setTextAlign(Paint.Align.CENTER);
      p.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
      p.setTextSize(58);
      String glyph = "heart".equals(kind)
        ? "♡"
        : "map".equals(kind)
          ? "⌖"
          : "chat".equals(kind)
            ? "…"
            : "◎";
      canvas.drawText(glyph, 64, 84, p);
    }
    Bitmap scaled = Bitmap.createScaledBitmap(result, 64, 64, true);
    result.recycle();
    return scaled;
  }
}

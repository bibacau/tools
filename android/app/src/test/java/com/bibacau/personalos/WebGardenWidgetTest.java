package com.bibacau.personalos;

import static org.junit.Assert.*;

import android.app.*;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28)
public class WebGardenWidgetTest {

  Context c;

  @Before
  public void start() {
    c = RuntimeEnvironment.getApplication();
    WebGardenWidget.prefs(c).edit().clear().commit();
  }

  JSONArray links(int count) throws Exception {
    JSONArray a = new JSONArray();
    for (int i = 0; i < count; i++) a.put(
      new JSONObject()
        .put("id", "site" + i)
        .put("url", "https://example.com/" + i)
        .put("name", "Site " + i)
        .put("icon", "play")
    );
    return a;
  }

  Bundle size(int w, int h) {
    Bundle b = new Bundle();
    b.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w);
    b.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h);
    return b;
  }

  @Test
  public void defaultFourByTwoUsesSixAcrossAndOtherSizesChangeCapacity() {
    assertArrayEquals(new int[] { 6, 1 }, WebGardenWidget.layout(300, 120, 0));
    assertArrayEquals(new int[] { 3, 1 }, WebGardenWidget.layout(160, 120, 0));
    assertArrayEquals(new int[] { 6, 2 }, WebGardenWidget.layout(300, 220, 0));
    assertArrayEquals(new int[] { 8, 1 }, WebGardenWidget.layout(400, 120, 0));
    assertArrayEquals(new int[] { 4, 2 }, WebGardenWidget.layout(300, 220, 4));
  }

  @Test
  public void fourSitesGrowWithTheWidget() {
    assertArrayEquals(new int[] { 4, 1 }, WebGardenWidget.fit(300, 120, 0, 4));
    assertArrayEquals(new int[] { 4, 2 }, WebGardenWidget.fit(400, 380, 0, 4));
    assertArrayEquals(new int[] { 4, 2 }, WebGardenWidget.fit(300, 220, 2, 4));
  }

  @Test
  public void onlyHttpLinksWithoutCredentialsCanOpen() {
    assertTrue(WebGardenWidget.safeUrl("https://youtube.com/"));
    assertTrue(WebGardenWidget.safeUrl("http://192.168.1.2:8002/"));
    for (String value : new String[] {
      "javascript:alert(1)",
      "file:///private",
      "https://user:pass@example.com",
      "https:///",
    })
      assertFalse(WebGardenWidget.safeUrl(value));
  }

  @Test
  public void remoteViewsRenderSixBubblesAndPersistThemeAndLabels() throws Exception {
    WebGardenWidget.configure(
      c,
      links(8),
      new JSONObject()
        .put("theme", "post")
        .put("title", "My garden")
        .put("labels", false)
    );
    View view = WebGardenWidget.views(c, 1, size(300, 120)).apply(
      c,
      new FrameLayout(c)
    );
    assertEquals(
      "My garden",
      ((TextView) view.findViewById(R.id.garden_title)).getText().toString()
    );
    LinearLayout rows = view.findViewById(R.id.garden_rows);
    assertEquals(1, rows.getChildCount());
    LinearLayout row = (LinearLayout) rows.getChildAt(0);
    assertEquals(6, row.getChildCount());
    assertEquals(
      View.GONE,
      row.getChildAt(0).findViewById(R.id.garden_bubble_label).getVisibility()
    );
    assertEquals(
      8,
      new JSONArray(WebGardenWidget.prefs(c).getString("links", "[]")).length()
    );
  }

  @Test
  public void largerWidgetRendersMoreRowsAndUsesLocalSymbols() throws Exception {
    WebGardenWidget.configure(c, links(24), new JSONObject());
    View view = WebGardenWidget.views(c, 2, size(400, 300)).apply(
      c,
      new FrameLayout(c)
    );
    LinearLayout rows = view.findViewById(R.id.garden_rows);
    assertEquals(3, rows.getChildCount());
    for (int i = 0; i < 3; i++) assertEquals(
      8,
      ((LinearLayout) rows.getChildAt(i)).getChildCount()
    );
    assertEquals(R.drawable.shortcut_mail, ShortcutSymbols.icon("mail"));
  }

  @Test
  public void tapOpensBrowserDirectlyWithOriginalWebsite() throws Exception {
    WebGardenWidget.configure(c, links(1), new JSONObject());
    View view = WebGardenWidget.views(c, 3, size(300, 120)).apply(
      c,
      new FrameLayout(c)
    );
    View button = (
      (LinearLayout) (
        (LinearLayout) view.findViewById(R.id.garden_rows)
      ).getChildAt(0)
    ).getChildAt(0);
    button.findViewById(R.id.garden_bubble_root).performClick();
    Intent opened = Shadows.shadowOf((Application) c).getNextStartedActivity();
    assertNotNull(opened);
    assertEquals(Intent.ACTION_VIEW, opened.getAction());
    assertNull(opened.getComponent());
    assertEquals("https://example.com/0", opened.getDataString());
  }

  @Test
  public void gapsOpenToolsWhileLabelsAndIconsOpenTheWebsite() throws Exception {
    WebGardenWidget.configure(c, links(7), new JSONObject());
    View root = WebGardenWidget.views(c, 5, size(300, 220)).apply(
      c,
      new FrameLayout(c)
    );
    Activity host = Robolectric.buildActivity(Activity.class).setup().get();
    host.setContentView(root);
    root.measure(
      View.MeasureSpec.makeMeasureSpec(300, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(220, View.MeasureSpec.EXACTLY)
    );
    root.layout(0, 0, 300, 220);
    LinearLayout rows = root.findViewById(R.id.garden_rows);
    LinearLayout last = (LinearLayout) rows.getChildAt(1);
    assertEquals(3, last.getChildCount());
    View tile = last.findViewById(R.id.garden_bubble_root);
    assertTrue(tile.getWidth() > 85 && tile.getHeight() > 72);
    for (View target : new View[] {
      last.getChildAt(0),
      root.findViewById(R.id.garden_title),
      tile.findViewById(R.id.garden_bubble_icon),
      tile.findViewById(R.id.garden_bubble_label),
    }) {
      int[] pos = new int[2];
      target.getLocationInWindow(pos);
      int[] offset = new int[2];
      root.getLocationInWindow(offset);
      pos[0] -= offset[0];
      pos[1] -= offset[1];
      int x =
        pos[0] + (target == last.getChildAt(0) ? 1 : target.getWidth() / 2);
      int y = pos[1] + target.getHeight() / 2;
      for (int action : new int[] { 0, 1 })
        root.dispatchTouchEvent(
          android.view.MotionEvent.obtain(0, 0, action, x, y, 0)
        );
      Shadows.shadowOf(android.os.Looper.getMainLooper()).idle();
      Intent opened = Shadows.shadowOf(
        (Application) c
      ).getNextStartedActivity();
      assertNotNull(opened);
      boolean site = target.getParent() == tile;
      if (site) {
        assertNull(opened.getComponent());
        assertEquals(Intent.ACTION_VIEW, opened.getAction());
      } else assertEquals(
        MainActivity.class.getName(),
        opened.getComponent().getClassName()
      );
      assertEquals(
        site ? "https://example.com/4" : null,
        opened.getDataString()
      );
    }
  }

  @Test
  public void invalidUpdateDoesNotEraseExistingConfiguration() throws Exception {
    WebGardenWidget.configure(c, links(1), new JSONObject());
    String saved = WebGardenWidget.prefs(c).getString("links", "");
    try {
      WebGardenWidget.configure(
        c,
        new JSONArray().put(new JSONObject().put("url", "javascript:bad")),
        new JSONObject()
      );
      fail();
    } catch (Exception expected) {}
    assertEquals(saved, WebGardenWidget.prefs(c).getString("links", ""));
  }

  @Test
  public void smallWidgetMakesRoomForItsClickableBubbles() throws Exception {
    WebGardenWidget.configure(c, links(6), new JSONObject());
    View view = WebGardenWidget.views(c, 4, size(160, 72)).apply(
      c,
      new FrameLayout(c)
    );
    assertEquals(
      View.GONE,
      view.findViewById(R.id.garden_header).getVisibility()
    );
    assertEquals(
      View.GONE,
      view.findViewById(R.id.garden_footer).getVisibility()
    );
    LinearLayout rows = view.findViewById(R.id.garden_rows);
    assertEquals(3, ((LinearLayout) rows.getChildAt(0)).getChildCount());
  }
}

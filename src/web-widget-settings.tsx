import { useState } from "react";
import { bubbleIcons } from "./shortcut-symbols";
import { fitRows } from "./web-widget-core";
import * as store from "./store";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
import {
  widgetLayout,
  widgetSettings,
  widgetLinks,
  syncWebWidget,
  widgetSyncError,
} from "./web-widget";
import { openWebsite } from "./web-shortcuts";
export function BubbleGarden({
  links,
  title,
  theme = "garden",
  labels = true,
  columns = 6,
  rows = 1,
  previewWidth,
  previewHeight,
}: {
  links: any[];
  title: string;
  theme?: string;
  labels?: boolean;
  columns?: number;
  rows?: number;
  previewWidth?: number;
  previewHeight?: number;
}) {
  const [error, setError] = useState("");
  const sizes = previewWidth
    ? fitRows(previewWidth, previewHeight!, columns, rows, links.length)
    : Array.from({ length: rows }, (_, i) =>
        Math.min(columns, links.length - i * columns),
      );
  return (
    <div
      className={"bubble-garden bubble-theme-" + theme}
      style={
        {
          "--bubble-columns": columns,
          width: previewWidth,
          height: previewHeight,
        } as any
      }
    >
      {previewWidth && (
        <a className="garden-open" href="/" aria-label="Open Tools home" />
      )}
      <div className="bubble-garden-heading">
        <span aria-hidden="true" className="garden-flower">
          ☁
        </span>
        <strong>{title}</strong>
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <circle cx="16" cy="16" r="11" fill="#ffd455" />
          <path
            d="M16 1v2 M16 29v2 M1 16h2 M29 16h2 M5 5l2 2 M25 25l2 2 M5 27l2 -2 M25 7l2 -2"
            stroke="#ffbb28"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M10 14q1.5 -3 3 0 M19 14q1.5 -3 3 0 M13 18q3 4 6 0"
            fill="none"
            stroke="#193457"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="bubble-garden-links">
        {sizes.map((size, row) => {
          const start = sizes.slice(0, row).reduce((a, b) => a + b, 0);
          return (
            <div key={row} className="meadow-row">
              {links.slice(start, start + size).map((link, offset) => {
                const i = start + offset;
                const Icon =
                  bubbleIcons[link.icon as keyof typeof bubbleIcons] ||
                  bubbleIcons.globe;
                return (
                  <button
                    key={link.id}
                    className={"web-bubble bubble-" + (i % 6)}
                    aria-label={link.name}
                    title={link.url}
                    onClick={() =>
                      void openWebsite(link.url).catch((e) =>
                        setError(e.message),
                      )
                    }
                  >
                    <span>
                      <Icon size={22} aria-hidden="true" />
                    </span>
                    {labels && <small>{link.name}</small>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      {!links.length && (
        <p className="garden-empty">
          Plant a few favorite websites in Web Shortcut.
        </p>
      )}
      <div className="garden-foot">
        <span aria-hidden="true">✿ ✿ ✿ ✿</span>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export default function WebWidgetSettings() {
  const [size, setSize] = useState("4x2"),
    [status, setStatus] = useState(""),
    [open, setOpen] = useState(false),
    [error, setError] = useState("");
  const settings = widgetSettings(),
    [x, y] = size.split("x").map(Number),
    width = x === 2 ? 160 : x === 5 ? 400 : 300,
    height = y === 4 ? 310 : y === 3 ? 220 : 120,
    layout = widgetLayout(width, height, +settings.columns);
  const update = async (value: any) => {
    try {
      await store.put("web-widget-settings", {
        ...settings,
        ...value,
        type: "web-widget-settings",
      });
      await syncWebWidget();
      setError("");
      setStatus("Widget settings saved.");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <details
      className="panel web-widget-settings"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary
        className="widget-customize-summary"
        aria-label="Customize phone widget"
        role="button"
        aria-expanded={open}
      >
        Customize your phone widget
        <span>Picture, bubble layout &amp; home-screen setup</span>
      </summary>
      <div className="section-heading">
        <h2>Your little web garden</h2>
        <span className="subtle">Home-screen widget</span>
      </div>
      <p className="subtle">
        Up to six bubbles across at the standard 2 rows × 4 columns size.
        Resizing changes the number of bubbles. Larger widgets can show more
        rows. Up to 24 shortcuts use their saved order. Tap anywhere on a tile
        to open its website. Tap the garden around the tiles to open Tools.
      </p>
      <div className="widget-preview-controls">
        <label>
          Preview size
          <select value={size} onChange={(e) => setSize(e.target.value)}>
            <option value="4x2">2 rows × 4 columns</option>
            <option value="2x2">2 rows × 2 columns</option>
            <option value="4x3">3 rows × 4 columns</option>
            <option value="4x4">4 rows × 4 columns</option>
            <option value="5x2">2 rows × 5 columns</option>
          </select>
        </label>
        <span>
          Up to {layout.columns} bubbles across · up to {layout.capacity}{" "}
          shortcuts
        </span>
      </div>
      <div className="garden-viewport">
        <BubbleGarden
          links={widgetLinks()}
          title={settings.title}
          theme={settings.theme}
          labels={settings.labels}
          columns={layout.columns}
          rows={layout.rows}
          previewWidth={width}
          previewHeight={height}
        />
      </div>
      <div className="form-grid">
        <label>
          Widget theme
          <select
            value={settings.theme}
            onChange={(e) => void update({ theme: e.target.value })}
          >
            <option value="garden">Sky meadow</option>
            <option value="post">Coral postcard</option>
            <option value="night">Moon garden</option>
          </select>
        </label>
        <label>
          Widget title
          <input
            maxLength={40}
            value={settings.title}
            onChange={(e) => void update({ title: e.target.value })}
          />
        </label>
        <label>
          Maximum bubbles per row
          <select
            value={settings.columns}
            onChange={(e) => void update({ columns: +e.target.value })}
          >
            <option value="0">Automatic with widget size</option>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.labels}
          onChange={(e) => void update({ labels: e.target.checked })}
        />
        Show website names under bubbles
      </label>
      {nativeApp ? (
        <button
          className="primary"
          onClick={async () => {
            try {
              await syncWebWidget();
              const result = await PersonalOS.pinWebWidget();
              setStatus(
                result.requested
                  ? "Confirm Add in your Android launcher. Resize by long-pressing the widget."
                  : "Long-press your phone home screen → Widgets → Tools → Web Garden. This launcher does not support the Add button.",
              );
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Add widget to phone home screen
        </button>
      ) : (
        <p className="subtle">
          The resizable phone home-screen widget is included in the Android APK.
          This website provides the same theme preview and clickable shortcuts.
        </p>
      )}
      {status && <p role="status">{status}</p>}
      {(error || widgetSyncError) && (
        <p role="alert">{error || widgetSyncError}</p>
      )}
    </details>
  );
}

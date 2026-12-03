import { uid } from "./utils";
import { useEffect, useRef, useState } from "react";
import * as store from "./store";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
import { defaultRule, validateRule, type Rule } from "./automation-engine";
import {
  configureNative,
  nativeAutomationError,
  paused,
  rules,
  runManual,
  stopWebAlarm,
} from "./automation-runtime";
const triggers = {
  manual: "Manual button",
  battery: "Battery falls below",
  connected: "Charger connected",
  disconnected: "Charger disconnected",
  schedule: "Time & weekdays",
  countdown: "Countdown",
  message: "Message notification (Android)",
};
const actions = {
  notification: "Show notification",
  vibrate: "Vibrate",
  alarm: "Sound alarm",
  reply: "Reply to incoming notification (Android)",
  spotify: "Play Spotify track / tap fallback",
};
const apps = {
  "com.whatsapp": "WhatsApp",
  "com.tencent.mm": "WeChat",
  "com.instagram.android": "Instagram",
  "com.instagram.lite": "Instagram Lite",
  "org.telegram.messenger": "Telegram",
  "com.facebook.orca": "Messenger",
  "com.whatsapp.w4b": "WhatsApp Business",
};
export default function Automation() {
  const [draft, setDraft] = useState<Rule>(defaultRule),
    [editing, setEditing] = useState(false),
    [baseline, setBaseline] = useState(""),
    [saving, setSaving] = useState(false),
    [collapsed, setCollapsed] = useState(
      !!store.get("automation-ui")?.resultsCollapsed,
    ),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [status, setStatus] = useState<any>(null),
    [nativeLogs, setNativeLogs] = useState<any[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const openEditor = (r: Rule) => {
    opener.current = document.activeElement as HTMLElement;
    const copy = structuredClone(r);
    setDraft(copy);
    setBaseline(JSON.stringify(copy));
    setError("");
    setMessage("");
    setEditing(true);
  };
  const closeEditor = () => {
    if (saving) return;
    if (
      JSON.stringify(draft) !== baseline &&
      !confirm("Discard unsaved automation changes?")
    )
      return;
    setEditing(false);
    setError("");
  };
  useEffect(() => {
    if (!editing) {
      opener.current?.focus();
      return;
    }
    dialog.current?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [editing]);
  const update = (v: Partial<Rule>) => setDraft({ ...draft, ...v });
  const refresh = async () => {
    if (nativeApp) {
      try {
        setStatus(await PersonalOS.status());
        setNativeLogs(JSON.parse((await PersonalOS.logs()).logs));
      } catch (e) {
        setError((e as Error).message);
      }
    }
  };
  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
  }, []);
  async function permission(r: Rule) {
    if (nativeApp) {
      if (r.trigger === "message" || r.action === "spotify")
        await PersonalOS.permission({ kind: "listener" });
      if (r.trigger === "message" && !(await PersonalOS.status()).listener)
        throw Error(
          "Grant notification access in Android settings, return here, then enable this rule.",
        );
      if (
        ["notification", "alarm", "spotify", "reply"].includes(r.action) ||
        ["battery", "connected", "disconnected"].includes(r.trigger)
      )
        await PersonalOS.permission({ kind: "notifications" });
    } else {
      if (r.trigger === "message" || r.action === "reply")
        throw Error("Message automation is supported only in the Android app.");
      if (
        ["battery", "connected", "disconnected"].includes(r.trigger) &&
        !("getBattery" in navigator)
      )
        throw Error("Battery monitoring is unavailable in this browser.");
      if (r.action === "notification") {
        if (!("Notification" in window))
          throw Error("This browser does not support notifications.");
        if ((await Notification.requestPermission()) !== "granted")
          throw Error(
            "Enable notifications in browser settings, then try again.",
          );
      }
    }
  }
  async function save(r: Rule, close = false) {
    if (saving) return;
    setSaving(true);
    const old = store.get(r.id);
    r = {
      ...r,
      name: r.name.trim(),
      sender: r.sender.trim(),
      track: r.track.trim(),
    };
    if (
      r.enabled &&
      r.trigger === "countdown" &&
      old &&
      (old.trigger !== "countdown" || old.minutes !== r.minutes)
    )
      r = { ...r, started: Date.now() };
    try {
      validateRule(r);
      if (r.enabled) await permission(r);
      await store.put(r.id, {
        ...r,
        type: "automation",
        created: old?.created || Date.now(),
      });
      try {
        await configureNative();
      } catch (e) {
        if (old) await store.put(r.id, old);
        else
          await store.put(r.id, { ...r, type: "automation", enabled: false });
        throw e;
      }
      if (close) setEditing(false);
      setMessage("Rule saved.");
      setError("");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function test(r: Rule, simulate = true) {
    try {
      validateRule(r);
      setError("");
      setMessage(await runManual(r, simulate));
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="tool-stack">
      <section className="panel">
        <div className="section-heading">
          <h1>Automation</h1>
          <button
            onClick={async () => {
              const before = paused();
              try {
                await store.put("automation-control", {
                  type: "automation-control",
                  paused: !before,
                });
                await configureNative();
                await refresh();
                if (!before) stopWebAlarm();
              } catch (e) {
                await store.put("automation-control", {
                  type: "automation-control",
                  paused: before,
                });
                setError((e as Error).message);
              }
            }}
          >
            {paused() ? "Resume all" : "Pause All"}
          </button>
        </div>
        <p>
          Little routines, on your terms. Rules run locally; no message contents
          are saved in results.
        </p>
        <div className="status-box" role="status">
          {nativeApp
            ? status
              ? `Notifications: ${status.notifications ? "allowed" : "not allowed"} · Message access: ${status.listener ? "allowed" : "not allowed"} (${status.messageMonitoring ? "connected" : "disconnected"}) · Battery / alarm service: ${status.monitoring ? "running" : "stopped"} · Scheduling: approximate (Android may delay)${paused() ? " · ALL PAUSED" : ""}`
              : "Checking Android permissions…"
            : `Website mode: rules run only while this page is open. Battery API: ${"getBattery" in navigator ? "available" : "unavailable"}. Other-app messages and automatic Spotify playback require Android. Background tabs may be throttled.${paused() ? " ALL PAUSED." : ""}`}
        </div>
        {nativeApp && (
          <div className="action-row">
            <button onClick={() => void refresh()}>Refresh status</button>
            <button
              onClick={() =>
                void PersonalOS.permission({ kind: "battery-settings" })
              }
            >
              Background battery settings
            </button>
          </div>
        )}
        <p className="subtle">
          Android monitoring uses an ongoing notification. Force-stop, device
          power policies, revoked permissions, and muted/DND audio can prevent
          actions. Scheduled times are approximate; the next occurrence is shown
          by your rule settings. Re-enable a countdown to restart it.
        </p>
        <button
          className="primary"
          onClick={() => {
            openEditor(defaultRule());
          }}
        >
          Create automation
        </button>
        <button
          onClick={() => {
            stopWebAlarm();
            if (nativeApp) void PersonalOS.stopAlarm();
          }}
        >
          Stop alarm
        </button>
        {!nativeApp && (
          <button
            onClick={() =>
              void test(
                {
                  ...defaultRule(),
                  enabled: true,
                  trigger: "manual",
                  action: "alarm",
                },
                false,
              )
            }
          >
            Enable / test alarm sound
          </button>
        )}
      </section>
      {editing && (
        <dialog
          ref={dialog}
          className="automation-dialog"
          aria-labelledby="automation-editor-title"
          onCancel={(e) => {
            e.preventDefault();
            closeEditor();
          }}
        >
          <form
            className="panel rule-editor"
            onSubmit={(e) => {
              e.preventDefault();
              void save(draft, true);
            }}
          >
            <div className="section-heading dialog-heading">
              <h2 id="automation-editor-title">
                {store.get(draft.id) ? "Edit automation" : "New automation"}
              </h2>
              <button
                type="button"
                aria-label="Close automation editor"
                onClick={closeEditor}
                disabled={saving}
              >
                ×
              </button>
            </div>
            <label>
              Rule name
              <input
                required
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <h3>IF</h3>
            <label>
              Trigger
              <select
                value={draft.trigger}
                onChange={(e) =>
                  update({ trigger: e.target.value as Rule["trigger"] })
                }
              >
                {Object.entries(triggers).map(([k, v]) => (
                  <option
                    key={k}
                    value={k}
                    disabled={!nativeApp && k === "message"}
                  >
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {draft.trigger === "battery" && (
              <label>
                Below battery percent
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.threshold}
                  onChange={(e) => update({ threshold: +e.target.value })}
                />
              </label>
            )}
            {draft.trigger === "schedule" && (
              <>
                <label>
                  Local time
                  <input
                    type="time"
                    required
                    value={draft.time}
                    onChange={(e) => update({ time: e.target.value })}
                  />
                </label>
                <fieldset>
                  <legend>Weekdays</legend>
                  <div className="action-row">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (d, i) => (
                        <label className="check" key={d}>
                          <input
                            type="checkbox"
                            checked={draft.days.includes(i)}
                            onChange={(e) =>
                              update({
                                days: e.target.checked
                                  ? [...draft.days, i]
                                  : draft.days.filter((n) => n !== i),
                              })
                            }
                          />
                          {d}
                        </label>
                      ),
                    )}
                  </div>
                </fieldset>
              </>
            )}
            {draft.trigger === "countdown" && (
              <label>
                Minutes from enabling
                <input
                  type="number"
                  min={1}
                  max={10080}
                  value={draft.minutes}
                  onChange={(e) => update({ minutes: +e.target.value })}
                />
              </label>
            )}
            {draft.trigger === "message" && (
              <>
                <fieldset>
                  <legend>Selected apps</legend>
                  {Object.entries(apps).map(([k, v]) => (
                    <label className="check" key={k}>
                      <input
                        type="checkbox"
                        checked={draft.apps.includes(k)}
                        onChange={(e) =>
                          update({
                            apps: e.target.checked
                              ? [...draft.apps, k]
                              : draft.apps.filter((a) => a !== k),
                          })
                        }
                      />
                      {v}
                    </label>
                  ))}
                </fieldset>
                <label>
                  Sender name contains (optional)
                  <input
                    value={draft.sender}
                    onChange={(e) => update({ sender: e.target.value })}
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.includeGroups}
                    onChange={(e) =>
                      update({ includeGroups: e.target.checked })
                    }
                  />
                  Include group conversations
                </label>
                <p>
                  Android notification access is requested when enabled. Only
                  selected apps are inspected. Muted/hidden notifications cannot
                  trigger a rule. Replies require an app-provided free-text
                  reply action; WhatsApp, WeChat, and Instagram support varies
                  by notification and app version.
                </p>
              </>
            )}
            <details>
              <summary>Optional conditions</summary>
              <div className="form-grid">
                <label>
                  Battery at most (%)
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={draft.conditions.batteryMax}
                    onChange={(e) =>
                      update({
                        conditions: {
                          ...draft.conditions,
                          batteryMax: +e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Charging
                  <select
                    value={draft.conditions.charging}
                    onChange={(e) =>
                      update({
                        conditions: {
                          ...draft.conditions,
                          charging: e.target.value as any,
                        },
                      })
                    }
                  >
                    <option value="any">Either</option>
                    <option value="yes">Connected</option>
                    <option value="no">Disconnected</option>
                  </select>
                </label>
                <label>
                  From local time
                  <input
                    type="time"
                    value={draft.conditions.from}
                    onChange={(e) =>
                      update({
                        conditions: {
                          ...draft.conditions,
                          from: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Until local time
                  <input
                    type="time"
                    value={draft.conditions.until}
                    onChange={(e) =>
                      update({
                        conditions: {
                          ...draft.conditions,
                          until: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>
            </details>
            <h3>THEN</h3>
            <label>
              Action
              <select
                value={draft.action}
                onChange={(e) =>
                  update({ action: e.target.value as Rule["action"] })
                }
              >
                {Object.entries(actions).map(([k, v]) => (
                  <option
                    key={k}
                    value={k}
                    disabled={!nativeApp && k === "reply"}
                  >
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {draft.action === "spotify" ? (
              <>
                <label>
                  Spotify track link
                  <input
                    value={draft.track}
                    placeholder="https://open.spotify.com/track/…"
                    onChange={(e) => update({ track: e.target.value })}
                  />
                </label>
                <p>
                  Android tries an active Spotify session only when it supports
                  playing a track URI. Otherwise a notification lets you tap to
                  open the track. Spotify controls whether playback begins; no
                  Spotify account credentials are stored.
                </p>
              </>
            ) : (
              ["notification", "alarm", "reply"].includes(draft.action) && (
                <label>
                  Message
                  <textarea
                    value={draft.text}
                    maxLength={2000}
                    onChange={(e) => update({ text: e.target.value })}
                  />
                </label>
              )
            )}
            <label>
              Cooldown per rule (seconds)
              <input
                type="number"
                min={10}
                max={86400}
                value={draft.cooldown}
                onChange={(e) => update({ cooldown: +e.target.value })}
              />
            </label>
            <p className="subtle">
              Duplicate events are skipped. Replies have a 30-per-day rule
              limit. Test assumes the selected trigger occurred and checks
              optional conditions with sample values. It bypasses cooldown and
              Pause All. No real action or reply is sent. Notification delivery
              and app reply support are not tested.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) =>
                  update({
                    enabled: e.target.checked,
                    started: e.target.checked ? Date.now() : draft.started,
                  })
                }
              />
              Enable when saved
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
            <div className="action-row dialog-actions">
              <button className="primary" disabled={saving}>
                {saving ? "Saving…" : "Save rule"}
              </button>
              <button type="button" onClick={closeEditor} disabled={saving}>
                Cancel
              </button>
              <button type="button" onClick={() => void test(draft)}>
                Test simulation
              </button>
            </div>
          </form>
        </dialog>
      )}
      {!editing && (error || nativeAutomationError) && (
        <p role="alert" className="panel error">
          {error || nativeAutomationError}
        </p>
      )}
      {!editing && message && (
        <p role="status" className="panel">
          {message}
        </p>
      )}
      <section className="panel">
        <h2>Saved automations · {rules().length}</h2>
        {!rules().length && <p>Create your first rule above.</p>}
        {rules().map((r) => (
          <article key={r.id} className="rule-row">
            <div>
              <h3>{r.name}</h3>
              <p>
                IF {triggers[r.trigger]}{" "}
                {r.trigger === "battery"
                  ? r.threshold + "%"
                  : r.trigger === "schedule"
                    ? r.time
                    : r.trigger === "countdown"
                      ? r.minutes + " minutes"
                      : ""}{" "}
                → {actions[r.action]}
              </p>
              {r.action === "spotify" && (
                <a href={r.track} target="_blank" rel="noreferrer">
                  Open track
                </a>
              )}
            </div>
            <div className="action-row">
              <label className="check">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) =>
                    void save({
                      ...r,
                      enabled: e.target.checked,
                      started: e.target.checked ? Date.now() : r.started,
                    })
                  }
                />
                On
              </label>
              <button
                onClick={() => {
                  openEditor(r);
                }}
              >
                Edit
              </button>
              <button
                title="Simulate trigger and conditions only; no real actions or replies"
                onClick={() => void test(r)}
              >
                Test
              </button>
              {r.trigger === "manual" && (
                <button
                  disabled={!r.enabled || paused()}
                  onClick={() => void test(r, false)}
                >
                  Run now
                </button>
              )}
              <button
                onClick={() =>
                  void save({
                    ...r,
                    id: uid(),
                    name: r.name + " (copy)",
                    enabled: false,
                  })
                }
              >
                Duplicate
              </button>
              <button
                onClick={async () => {
                  if (confirm("Delete this automation?")) {
                    try {
                      await store.remove(r.id);
                      try {
                        await configureNative();
                      } catch (e) {
                        await store.put(r.id, { ...r, type: "automation" });
                        throw e;
                      }
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }
                }}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </section>
      <section className="panel">
        <div className="section-heading">
          <h2 id="automation-results-heading">Recent results</h2>
          <button
            aria-expanded={!collapsed}
            aria-controls="automation-results"
            onClick={() => {
              setCollapsed(!collapsed);
              void store.put("automation-ui", {
                type: "automation-ui",
                resultsCollapsed: !collapsed,
              });
            }}
          >
            {collapsed ? "Expand recent results" : "Collapse recent results"}
          </button>
        </div>
        <div
          id="automation-results"
          hidden={collapsed}
          aria-labelledby="automation-results-heading"
        >
          <p className="subtle">
            Test simulates one trigger with sample values and evaluates
            conditions. It ignores enabled state, Pause All, cooldown and
            duplicate history. It sends no notifications, vibration, alarms,
            playback or replies. Android history includes skips for selected
            apps; notification text and sender names are never stored.
          </p>
          {(nativeApp
            ? nativeLogs
            : store.get("automation-results")?.logs || []
          )
            .slice(0, 30)
            .map((r: any, i: number) => (
              <p key={i}>
                <small>
                  {new Date(r.at).toLocaleString()} ·{" "}
                  {rules().find((x) => x.id === r.ruleId)?.name || "Rule"}
                  {r.test ? " · test" : ""}
                </small>
                <br />
                {r.result}
              </p>
            ))}
        </div>
      </section>
    </div>
  );
}

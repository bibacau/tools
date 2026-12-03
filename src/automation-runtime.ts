import * as store from "./store";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
import {
  canRun,
  dueKey,
  matches,
  type Event,
  type Rule,
  type Run,
} from "./automation-engine";
let battery: any = null,
  osc: OscillatorNode | null = null,
  audio: AudioContext | null = null;
let alarmTimer: ReturnType<typeof setTimeout> | undefined;
const dueSeen = new Map<string, string>();
const below = new Map<string, boolean>();
const last = new Map<string, { at: number; key: string }>();
export const rules = () =>
  store
    .list("automation")
    .sort(
      (a, b) =>
        (a.data.created || 0) - (b.data.created || 0) ||
        a.id.localeCompare(b.id),
    )
    .map((r) => ({ ...r.data, id: r.id }) as Rule);
export const paused = () => !!store.get("automation-control")?.paused;
export function stopWebAlarm() {
  clearTimeout(alarmTimer);
  osc?.stop();
  osc = null;
  void audio?.close();
  audio = null;
}
export async function executeWeb(r: Rule, test = false) {
  if (test) {
    const sample: Event = {
      kind: r.trigger,
      now: Date.now(),
      key: "simulation",
      battery:
        r.trigger === "battery"
          ? r.threshold - 1
          : battery
            ? Math.round(battery.level * 100)
            : undefined,
      charging:
        r.trigger === "connected"
          ? true
          : r.trigger === "disconnected"
            ? false
            : battery?.charging,
      app: r.apps[0],
      sender: r.sender || "Example sender",
    };
    if (!matches({ ...r, enabled: true }, sample))
      return "Simulation: optional conditions did not match the sample event. No action sent.";
    return (
      "Simulation: conditions matched; " +
      r.action +
      " would run. No action sent."
    );
  }
  if (r.action === "reply")
    throw Error(
      "Message replies require Android notification access and a supported app reply action.",
    );
  if (r.action === "spotify")
    throw Error(
      "Automatic Spotify playback is unavailable in this browser. Use the track link to open Spotify.",
    );
  if (r.action === "vibrate") {
    if (!navigator.vibrate?.([300, 150, 300]))
      throw Error("Vibration is unavailable or blocked on this device.");
    return "Vibration requested.";
  }
  if (r.action === "alarm") {
    stopWebAlarm();
    audio = new AudioContext();
    let resumeTimer: ReturnType<typeof setTimeout>;
    try {
      await Promise.race([
        audio.resume(),
        new Promise<never>((_, reject) => {
          resumeTimer = setTimeout(
            () =>
              reject(
                Error(
                  "Tap Enable / test alarm sound to allow browser audio first.",
                ),
              ),
            1500,
          );
        }),
      ]);
    } finally {
      clearTimeout(resumeTimer!);
    }
    if (audio.state !== "running")
      throw Error("Tap Test alarm sound to allow audio first.");
    osc = audio.createOscillator();
    const gain = audio.createGain();
    gain.gain.value = 0.12;
    osc.frequency.value = 660;
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    alarmTimer = setTimeout(stopWebAlarm, 60000);
    return "Alarm sounding (up to 60 seconds).";
  }
  if (!("Notification" in window) || Notification.permission !== "granted")
    throw Error("Notification permission is not granted.");
  new Notification(r.name, { body: r.text, tag: "personal-os-" + r.id });
  return "Notification requested.";
}
export function record(r: Rule, result: string, test = false) {
  const logs: Run[] = store.get("automation-results")?.logs || [];
  void store.put("automation-results", {
    type: "automation-results",
    logs: [{ ruleId: r.id, at: Date.now(), result, test }, ...logs].slice(
      0,
      50,
    ),
  });
}
export async function runManual(r: Rule, test: boolean) {
  if (nativeApp) {
    const v = await PersonalOS.run({ rule: JSON.stringify(r), test });
    return v.result;
  }
  const e = {
    kind: "manual",
    now: Date.now(),
    key: "manual:" + Date.now(),
    battery: battery ? Math.round(battery.level * 100) : undefined,
    charging: battery?.charging,
  };
  const previous = store.get("automation-runtime-" + r.id);
  const skip =
    !test &&
    (r.trigger !== "manual"
      ? "Only manual rules can run on demand."
      : paused() || !r.enabled
        ? "Skipped: paused or disabled."
        : !matches(r, e)
          ? "Skipped: optional conditions did not match."
          : !canRun(
                previous ? { at: previous.at, key: previous.key } : undefined,
                e,
                r.cooldown,
              )
            ? "Skipped: per-rule cooldown is active."
            : "");
  if (skip) {
    record(r, skip);
    return skip;
  }
  if (!test)
    await store.put("automation-runtime-" + r.id, {
      type: "automation-runtime",
      at: e.now,
      key: e.key,
    });
  try {
    const result = await executeWeb(r, test);
    record(r, result, test);
    return result;
  } catch (e) {
    record(r, (e as Error).message, test);
    throw e;
  }
}
export let nativeAutomationError = "";
export async function configureNative() {
  if (!nativeApp) return;
  try {
    await PersonalOS.configure({
      rules: JSON.stringify(rules()),
      paused: paused(),
    });
    nativeAutomationError = "";
  } catch (e) {
    nativeAutomationError = (e as Error).message;
    throw e;
  }
}
export function startAutomation() {
  if (nativeApp) {
    let stamp = "",
      timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const next = JSON.stringify([rules(), paused()]);
      if (next === stamp) return;
      stamp = next;
      clearTimeout(timer);
      timer = setTimeout(() => void configureNative().catch(() => {}), 250);
    };
    update();
    const off = store.subscribe(update);
    return () => {
      off();
      clearTimeout(timer);
    };
  }
  let ended = false;
  last.clear();
  below.clear();
  dueSeen.clear();
  async function event(e: Event, onlyId?: string) {
    if (paused()) return;
    for (const r of rules()) {
      if (!r.enabled || (onlyId && r.id !== onlyId)) continue;
      if (e.kind === "battery" && r.trigger === "battery") {
        const isBelow = (e.battery ?? 101) < r.threshold,
          was = below.get(r.id);
        below.set(r.id, isBelow);
        if (!isBelow || was) continue;
      }
      if (r.trigger !== e.kind) continue;
      if (!matches(r, e)) {
        record(
          r,
          "Skipped: optional conditions did not match the trigger event.",
        );
        continue;
      }
      if (!canRun(last.get(r.id), e, r.cooldown)) {
        record(
          r,
          last.get(r.id)?.key === e.key
            ? "Skipped: duplicate event."
            : "Skipped: per-rule cooldown is active.",
        );
        continue;
      }
      {
        last.set(r.id, { at: e.now, key: e.key });
        // Persist only timing/dedup, never event contents.
        void store.put("automation-runtime-" + r.id, {
          type: "automation-runtime",
          at: e.now,
          key: e.key,
        });
        try {
          record(r, await executeWeb(r));
        } catch (error) {
          record(r, (error as Error).message);
        }
      }
    }
  }
  for (const r of rules()) {
    const v = store.get("automation-runtime-" + r.id);
    if (v) last.set(r.id, { at: v.at, key: v.key });
  }
  const batteryChanged = () => {
    if (!battery) return;
    const now = Date.now();
    const percent = Math.round(battery.level * 100);
    void event({
      kind: "battery",
      battery: percent,
      charging: battery.charging,
      now,
      key: "battery:" + percent + ":" + Math.floor(now / 60000),
    });
  };
  const chargingChanged = () => {
    const now = Date.now();
    void event({
      kind: battery.charging ? "connected" : "disconnected",
      battery: Math.round(battery.level * 100),
      charging: battery.charging,
      now,
      key: "charger:" + now,
    });
  };
  const api = navigator as Navigator & { getBattery?: () => Promise<any> };
  void api
    .getBattery?.()
    .then((b) => {
      if (ended) return;
      battery = b;
      b.addEventListener("levelchange", batteryChanged);
      b.addEventListener("chargingchange", chargingChanged);
      batteryChanged();
    })
    .catch(() => {});
  let batteryConfig = "";
  const checkBatteryRules = () => {
    const config = JSON.stringify([
      paused(),
      rules()
        .filter((r) => r.trigger === "battery")
        .map((r) => [r.id, r.enabled, r.threshold, r.started]),
    ]);
    if (config === batteryConfig) return;
    batteryConfig = config;
    below.clear();
    batteryChanged();
  };
  const unsubscribe = store.subscribe(checkBatteryRules);
  checkBatteryRules();
  const tick = () => {
    if (paused()) return;
    const now = Date.now();
    for (const r of rules()) {
      const key = dueKey(r, now);
      if (
        r.enabled &&
        key &&
        dueSeen.get(r.id) !== key &&
        store.get("automation-due-" + r.id)?.key !== key
      ) {
        dueSeen.set(r.id, key);
        void store.put("automation-due-" + r.id, {
          type: "automation-due",
          key,
        });
        void event(
          {
            kind: r.trigger,
            now,
            key,
            battery: battery ? Math.round(battery.level * 100) : undefined,
            charging: battery?.charging,
          },
          r.id,
        );
      }
    }
  };
  const timer = setInterval(tick, 1000);
  tick();
  return () => {
    ended = true;
    unsubscribe();
    clearInterval(timer);
    battery?.removeEventListener("levelchange", batteryChanged);
    battery?.removeEventListener("chargingchange", chargingChanged);
  };
}

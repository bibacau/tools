import { uid } from "./utils";
export type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  trigger:
    | "manual"
    | "battery"
    | "connected"
    | "disconnected"
    | "schedule"
    | "countdown"
    | "message";
  threshold: number;
  time: string;
  days: number[];
  minutes: number;
  started: number;
  apps: string[];
  sender: string;
  includeGroups: boolean;
  conditions: {
    batteryMax: number;
    charging: "any" | "yes" | "no";
    from: string;
    until: string;
  };
  action: "notification" | "vibrate" | "alarm" | "reply" | "spotify";
  text: string;
  track: string;
  cooldown: number;
};
export type Event = {
  kind: string;
  battery?: number;
  charging?: boolean;
  now: number;
  sender?: string;
  app?: string;
  group?: boolean;
  key: string;
};
export type Run = { ruleId: string; at: number; result: string; test: boolean };
export function defaultRule(): Rule {
  return {
    id: uid(),
    name: "A little reminder",
    enabled: false,
    trigger: "manual",
    threshold: 5,
    time: "09:00",
    days: [1, 2, 3, 4, 5],
    minutes: 5,
    started: Date.now(),
    apps: ["com.whatsapp"],
    sender: "",
    includeGroups: false,
    conditions: { batteryMax: 100, charging: "any", from: "", until: "" },
    action: "notification",
    text: "Time for a little pause.",
    track: "",
    cooldown: 600,
  };
}
export function validateRule(r: Rule) {
  if (
    r.conditions.batteryMax < 1 ||
    r.conditions.batteryMax > 100 ||
    !Number.isFinite(r.conditions.batteryMax)
  )
    throw Error("Condition battery percentage must be 1–100.");
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (
    [r.conditions.from, r.conditions.until].some(
      (t) => t && !timePattern.test(t),
    )
  )
    throw Error("Choose valid condition times.");
  if (!!r.conditions.from !== !!r.conditions.until)
    throw Error("Choose both condition times, or leave both empty.");
  if (!r.name.trim()) throw Error("Give this rule a name.");
  if (!Number.isFinite(r.threshold) || r.threshold < 1 || r.threshold > 100)
    throw Error("Battery threshold must be 1–100%.");
  if (!Number.isFinite(r.cooldown) || r.cooldown < 10 || r.cooldown > 86400)
    throw Error("Cooldown must be 10–86400 seconds.");
  if (
    r.trigger === "countdown" &&
    (!Number.isFinite(r.minutes) || r.minutes < 1 || r.minutes > 10080)
  )
    throw Error("Countdown must be 1–10080 minutes.");
  if (
    r.trigger === "schedule" &&
    (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ||
      !r.days.length ||
      r.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
  )
    throw Error("Choose a valid time and at least one weekday.");
  if (r.trigger === "message" && !r.apps.length)
    throw Error("Choose an app to monitor.");
  if (r.action === "reply" && r.trigger !== "message")
    throw Error("Automatic replies require a message trigger.");
  if (["notification", "alarm", "reply"].includes(r.action) && !r.text.trim())
    throw Error("Enter a message.");
  if (r.text.length > 2000)
    throw Error("Messages are limited to 2000 characters.");
  if (
    r.action === "spotify" &&
    !/^(spotify:track:[A-Za-z0-9]+|https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]+(?:\?.*)?)$/.test(
      r.track,
    )
  )
    throw Error("Enter a Spotify track link or spotify:track URI.");
  return r;
}
export function matches(r: Rule, e: Event) {
  if (!r.enabled || r.trigger !== e.kind) return false;
  if (
    r.trigger === "battery" &&
    (e.battery === undefined || e.battery >= r.threshold)
  )
    return false;
  if (
    r.trigger === "message" &&
    (!r.apps.includes(e.app || "") ||
      (e.group && !r.includeGroups) ||
      (r.sender && !e.sender?.toLowerCase().includes(r.sender.toLowerCase())))
  )
    return false;
  if (
    r.conditions.batteryMax < 100 &&
    (e.battery === undefined || e.battery > r.conditions.batteryMax)
  )
    return false;
  if (
    r.conditions.charging !== "any" &&
    (e.charging === undefined ||
      e.charging !== (r.conditions.charging === "yes"))
  )
    return false;
  const d = new Date(e.now),
    minute = d.getHours() * 60 + d.getMinutes(),
    n = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  if (r.conditions.from && r.conditions.until) {
    const a = n(r.conditions.from),
      b = n(r.conditions.until);
    if (a <= b ? minute < a || minute > b : minute < a && minute > b)
      return false;
  }
  return true;
}
export function dueKey(r: Rule, now: number) {
  const d = new Date(now);
  if (
    r.trigger === "schedule" &&
    r.days.includes(d.getDay()) &&
    r.time ===
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
  )
    return "schedule:" + d.toDateString() + ":" + r.time;
  if (r.trigger === "countdown" && now >= r.started + r.minutes * 60000)
    return "countdown:" + r.started;
  return "";
}
export function canRun(
  last: { at: number; key: string } | undefined,
  e: Event,
  cooldown: number,
) {
  return !last || (last.key !== e.key && e.now - last.at >= cooldown * 1000);
}

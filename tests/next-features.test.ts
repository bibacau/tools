import { it, expect, vi, afterEach } from "vitest";
import {
  defaultRule,
  matches,
  canRun,
  dueKey,
  validateRule,
} from "../src/automation-engine";
import { normalizeWebsite } from "../src/web-utils";
import { audioConversionArgs } from "../src/audio-utils";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("keeps URLs functional and rejects executable/credential URLs", () => {
  expect(normalizeWebsite("youtube.com/watch?v=abc#t=2")).toBe(
    "https://youtube.com/watch?v=abc#t=2",
  );
  expect(normalizeWebsite("http://192.168.1.2:8002")).toBe(
    "http://192.168.1.2:8002/",
  );
  for (const s of [
    "javascript:alert(1)",
    "data:text/html,x",
    "https://user:pass@example.com",
    "not a url",
    "file:///tmp/a",
  ])
    expect(() => normalizeWebsite(s)).toThrow();
});
it("matches strict battery thresholds, charger conditions and overnight windows", () => {
  const r = {
    ...defaultRule(),
    enabled: true,
    trigger: "battery" as const,
    conditions: {
      batteryMax: 100,
      charging: "no" as const,
      from: "22:00",
      until: "06:00",
    },
  };
  const e = {
    kind: "battery",
    battery: 4,
    charging: false,
    now: new Date(2026, 11, 3, 23).getTime(),
    key: "one",
  };
  expect(matches(r, e)).toBe(true);
  expect(matches(r, { ...e, battery: 5 })).toBe(false);
  expect(matches(r, { ...e, charging: true })).toBe(false);
  expect(matches(r, { ...e, now: new Date(2026, 11, 3, 12).getTime() })).toBe(
    false,
  );
});
it("matches selected apps/senders, excludes groups, enforces dedup and cooldown", () => {
  const r = {
    ...defaultRule(),
    enabled: true,
    trigger: "message" as const,
    sender: "alice",
  };
  const e = {
    kind: "message",
    app: "com.whatsapp",
    sender: "Alice",
    now: 2000000,
    key: "A",
  };
  expect(matches(r, e)).toBe(true);
  expect(matches(r, { ...e, app: "com.instagram.android" })).toBe(false);
  expect(matches(r, { ...e, group: true })).toBe(false);
  expect(canRun({ at: 0, key: "A" }, e, 10)).toBe(false);
  expect(canRun({ at: e.now - 5000, key: "B" }, e, 10)).toBe(false);
  expect(canRun({ at: 0, key: "B" }, e, 10)).toBe(true);
});
it("uses local weekday schedules and stable one-shot countdown keys", () => {
  const now = new Date(2026, 11, 3, 9, 0).getTime();
  const r = { ...defaultRule(), trigger: "schedule" as const, days: [4] };
  expect(dueKey(r, now)).toContain("schedule:");
  expect(dueKey({ ...r, days: [5] }, now)).toBe("");
  expect(
    dueKey(
      { ...r, trigger: "countdown", started: now - 60000, minutes: 1 },
      now,
    ),
  ).toBe("countdown:" + (now - 60000));
  expect(() => validateRule({ ...r, action: "reply" })).toThrow();
  expect(() => validateRule({ ...r, cooldown: 0 })).toThrow();
});
it("maps an actual audio stream and rejects unexpected encoder options", () => {
  expect(audioConversionArgs("in.mp4", "out.mp3", 192)).toEqual([
    "-i",
    "in.mp4",
    "-map",
    "0:a:0",
    "-vn",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "192k",
    "out.mp3",
  ]);
  expect(() => audioConversionArgs("a", "b", 999)).toThrow();
});
it("encrypts every note field, randomizes IVs, rejects tampering and relocks", async () => {
  vi.resetModules();
  vi.stubEnv("VITE_NATIVE", "false");
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => saved.get(k) || null,
    setItem: (k: string, v: string) => saved.set(k, v),
  });
  const v = await import("../src/vault");
  await v.unlock("notes secret passphrase");
  const data = {
    type: "note",
    title: "Secret title",
    body: "Private thought",
    tags: "private",
    folder: "secret",
  };
  const large = { ...data, body: "A long private note. ".repeat(20000) };
  expect(await v.reveal(await v.seal(large))).toEqual(large);
  const a = await v.seal(data),
    b = await v.seal(data),
    code = v.recoveryCode();
  expect(a.cipher).not.toBe(b.cipher);
  expect(JSON.stringify(a)).not.toContain("Secret");
  expect(await v.reveal(a)).toEqual(data);
  const broken = {
    ...a,
    cipher:
      a.cipher.slice(0, 5) +
      (a.cipher[5] === "A" ? "B" : "A") +
      a.cipher.slice(6),
  };
  await expect(v.reveal(broken)).rejects.toThrow();
  v.lock();
  await expect(v.reveal(a)).rejects.toThrow();
  await expect(v.unlock("wrong passphrase")).rejects.toThrow();
  expect(v.isUnlocked()).toBe(false);
  await v.unlock("notes secret passphrase");
  expect(await v.reveal(a)).toEqual(data);
  v.lock();
  expect(await v.reveal(a, code)).toEqual(data);
});

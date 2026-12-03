import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defaultRule, validateRule } from "../src/automation-engine";
const state = vi.hoisted(() => new Map<string, any>());
vi.mock("../src/store", () => ({
  get: (id: string) => state.get(id),
  list: (type: string) =>
    [...state]
      .filter(([, v]) => v.type === type)
      .map(([id, data]) => ({ id, data })),
  put: vi.fn(async (id: string, value: any) => {
    state.set(id, value);
  }),
  subscribe: () => () => {},
}));
import { startAutomation, runManual } from "../src/automation-runtime";
let stop: (() => void) | undefined;
const sent: string[] = [];
beforeEach(() => {
  state.clear();
  sent.length = 0;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 3, 9, 0));
  vi.stubGlobal("navigator", { vibrate: vi.fn(() => true) });
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal(
    "Notification",
    class {
      static permission = "granted";
      constructor(name: string) {
        sent.push(name);
      }
    },
  );
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function add(id: string, extra: any = {}) {
  const r = { ...defaultRule(), id, name: id, enabled: true, ...extra };
  state.set(id, { ...r, type: "automation" });
  return r;
}
it("dispatches each scheduled/countdown event only to its own due rule", async () => {
  add("now", { trigger: "schedule", days: [4], time: "09:00" });
  add("later", { trigger: "schedule", days: [4], time: "10:00" });
  add("count-now", {
    trigger: "countdown",
    started: Date.now() - 60000,
    minutes: 1,
  });
  add("count-later", {
    trigger: "countdown",
    started: Date.now(),
    minutes: 30,
  });
  stop = startAutomation();
  await vi.advanceTimersByTimeAsync(10);
  expect(sent.sort()).toEqual(["count-now", "now"]);
  stop();
  stop = startAutomation();
  await vi.advanceTimersByTimeAsync(2000);
  expect(sent).toHaveLength(2); // reload/start cannot replay consumed events
});
it("manual actions respect disable, Pause All, conditions and persisted cooldown; simulation sends nothing", async () => {
  const r = add("manual");
  await runManual({ ...r, enabled: false }, false);
  expect(sent).toHaveLength(0);
  state.set("automation-control", { paused: true });
  await runManual(r, false);
  expect(sent).toHaveLength(0);
  expect(await runManual(r, true)).toContain("Simulation");
  expect(sent).toHaveLength(0);
  state.delete("automation-control");
  await runManual(r, false);
  expect(sent).toEqual(["manual"]);
  expect(await runManual(r, false)).toContain("cooldown");
  expect(sent).toHaveLength(1);
  expect(
    await runManual(
      { ...r, conditions: { ...r.conditions, charging: "yes" } },
      false,
    ),
  ).toContain("conditions");
  expect(state.get("automation-results").logs.length).toBeGreaterThan(3);
});
it("rejects invalid condition windows and weekdays before persisting", () => {
  const r = defaultRule();
  expect(() =>
    validateRule({
      ...r,
      conditions: { ...r.conditions, from: "99:00", until: "10:00" },
    }),
  ).toThrow("valid condition");
  expect(() => validateRule({ ...r, trigger: "schedule", days: [9] })).toThrow(
    "weekday",
  );
});

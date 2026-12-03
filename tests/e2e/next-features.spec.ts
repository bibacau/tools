import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("shortcut CRUD, folders, ordering, home pins, Web tab and Pocket Post mobile", async ({
  page,
  context,
}) => {
  await context.route("https://youtube.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>Shortcut destination fixture</title>",
    }),
  );
  await page.goto("/web-shortcut");
  await page.getByLabel("Website", { exact: true }).fill("youtube.com");
  await page.getByLabel("Name", { exact: true }).fill("YouTube");
  await page.getByLabel("Folder", { exact: true }).fill("Fun");
  await page.getByRole("button", { name: "Add website", exact: true }).click();
  await expect(
    page.getByText("https://youtube.com/", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Website", { exact: true }).fill("example.com");
  await page.getByLabel("Name", { exact: true }).fill("Example");
  await page.getByRole("button", { name: "Add website", exact: true }).click();
  await page
    .getByRole("button", { name: "Move Example up", exact: true })
    .click();
  await expect(page.locator(".shortcut-row").first()).toContainText("Example");
  await page
    .locator(".shortcut-row")
    .filter({ hasText: "YouTube" })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Video corner");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /^Video corner/ }),
  ).toBeVisible();
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("button", { name: /^Video corner/ }).click(),
  ]);
  expect(popup.url()).toMatch(
    /^https:\/\/www.youtube.com|^https:\/\/youtube.com/,
  );
  await popup.close();
  await page.goto("/web");
  await expect(
    page.getByRole("button", { name: /^Video corner/ }),
  ).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /^Video corner/ }),
  ).toBeVisible();
  await page.goto("/settings");
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("pocket-post");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/automation");
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "pocket-post",
  );
  await page.screenshot({
    path: "test-results/pocket-post-automation-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("/web-shortcut");
  await page.getByLabel("Website", { exact: true }).fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Add website", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page
    .locator(".shortcut-row")
    .filter({ hasText: "Video corner" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /^Video corner/ })).toHaveCount(
    0,
  );
});
test("automation CRUD, simulation, persisted toggle, cooldown validation and pause all", async ({
  page,
}) => {
  await page.goto("/automation");
  await page.getByRole("button", { name: "Create automation" }).click();
  await page.getByLabel("Rule name").fill("Take a break");
  await page
    .getByRole("combobox", { name: "Action", exact: true })
    .selectOption("vibrate");
  await page.getByRole("button", { name: "Save rule", exact: true }).click();
  await expect(page.locator(".rule-row")).toContainText("Take a break");
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(
    page.getByText(/Simulation: conditions matched/).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Duplicate", exact: true }).click();
  await expect(page.locator(".rule-row")).toHaveCount(2);
  await page
    .locator(".rule-row")
    .first()
    .getByLabel("On", { exact: true })
    .check();
  await page.reload();
  await expect(
    page.locator(".rule-row").first().getByLabel("On", { exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Pause All" }).click();
  await expect(page.getByRole("button", { name: "Resume all" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Run now" }).first(),
  ).toBeDisabled();
  await page
    .locator(".rule-row")
    .first()
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Trigger", exact: true })
    .selectOption("battery");
  await page.getByLabel("Below battery percent").fill("8");
  await page.getByLabel("Cooldown per rule (seconds)").fill("20");
  await page.getByRole("button", { name: "Save rule", exact: true }).click();
  await expect(page.locator(".rule-row").first()).toContainText("8%");
  page.once("dialog", (d) => d.accept());
  await page
    .locator(".rule-row")
    .last()
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.locator(".rule-row")).toHaveCount(1);
});
test("real local MP4 encoding, MP3 download, no-audio errors, corrupt files, cancel and offline engine cache", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await page.goto("/mp4-mp3");
  await page.getByLabel("MP4 video").setInputFiles("tests/fixtures/tone.mp4");
  await page
    .getByRole("button", { name: "Convert to MP3", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /Download MP3/ })).toBeVisible({
    timeout: 60000,
  });
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download MP3/ }).click();
  const down = await pending;
  expect(down.suggestedFilename()).toBe("tone.mp3");
  const bytes = await readFile((await down.path())!);
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.subarray(0, 3).toString()).toBe("ID3");
  await page.getByLabel("MP4 video").setInputFiles("tests/fixtures/silent.mp4");
  await page
    .getByRole("button", { name: "Convert to MP3", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("no supported audio", {
    timeout: 30000,
  });
  await page.getByLabel("MP4 video").setInputFiles({
    name: "bad.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("corrupt"),
  });
  await page
    .getByRole("button", { name: "Convert to MP3", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Cannot decode", {
    timeout: 30000,
  });
  await page.getByLabel("MP4 video").setInputFiles("tests/fixtures/tone.mp4");
  await page
    .getByRole("button", { name: "Convert to MP3", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Cancel conversion", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Cancelled");
  await page.waitForFunction(async () => {
    const c = await caches.open("personal-os-audio-engine-v1");
    return !!(await c.match("/media-engine/ffmpeg-core.wasm"));
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByLabel("MP4 video").setInputFiles("tests/fixtures/tone.mp4");
  await page
    .getByRole("button", { name: "Convert to MP3", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /Download MP3/ })).toBeVisible({
    timeout: 30000,
  });
  await context.setOffline(false);
});
test("plaintext note migration is lossless, encrypted at rest, locked off-route and on background", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("personal-os", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("records", "readwrite");
    tx.objectStore("records").put({
      id: "legacy-note",
      data: {
        type: "note",
        title: "Legacy secret",
        body: "Keep this original text",
        tags: "old",
        folder: "Old notes",
      },
      rev: 0,
      dirty: true,
      version: "legacy",
    });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.getByText("Legacy secret", { exact: true })).toHaveCount(0);
  await page.goto("/notes");
  await page
    .getByLabel("Create Notes passphrase")
    .fill("private notes passphrase");
  await page.getByRole("button", { name: "Unlock Notes", exact: true }).click();
  await expect(page.getByLabel("Note title", { exact: true })).toHaveValue(
    "Legacy secret",
  );
  await expect(page.getByRole("textbox", { name: "Note body" })).toHaveText(
    "Keep this original text",
  );
  const serialized = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open("personal-os");
      r.onsuccess = () => resolve(r.result);
    });
    const value = await new Promise<any>((resolve) => {
      const r = db
        .transaction("records")
        .objectStore("records")
        .get("legacy-note");
      r.onsuccess = () => resolve(r.result);
    });
    db.close();
    return JSON.stringify(value);
  });
  expect(serialized).not.toContain("Legacy secret");
  expect(serialized).not.toContain("Keep this original text");
  expect(JSON.parse(serialized).data.vault).toBe(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(
    page.getByRole("button", { name: "Unlock Notes", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Note body" })).toHaveCount(0);
  await page.goto("/units");
  await expect(page.locator("output")).toBeVisible();
  await page.goto("/notes");
  await expect(
    page.getByRole("button", { name: "Unlock Notes", exact: true }),
  ).toBeVisible();
});

test("battery threshold executes a real web action once, rearms, honors cooldown and Pause All", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const events = new EventTarget();
    Object.assign(events, { level: 0.5, charging: false });
    Object.defineProperty(navigator, "getBattery", {
      value: async () => events,
      configurable: true,
    });
    (window as any).testBattery = events;
    (window as any).testNotifications = [];
    class TestNotification {
      static permission = "granted";
      static async requestPermission() {
        return "granted";
      }
      constructor(title: string, options: any) {
        (window as any).testNotifications.push({ title, ...options });
      }
    }
    Object.defineProperty(window, "Notification", {
      value: TestNotification,
      configurable: true,
    });
  });
  await page.goto("/automation");
  await page.getByRole("button", { name: "Create automation" }).click();
  await page.getByLabel("Rule name").fill("Low battery reminder");
  await page
    .getByRole("combobox", { name: "Trigger", exact: true })
    .selectOption("battery");
  await page.getByLabel("Below battery percent").fill("5");
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Please charge your phone");
  await page.getByLabel("Enable when saved").check();
  await page.getByRole("button", { name: "Save rule", exact: true }).click();
  const setLevel = async (n: number) =>
    page.evaluate((n) => {
      const b = (window as any).testBattery;
      b.level = n;
      b.dispatchEvent(new Event("levelchange"));
    }, n);
  await setLevel(0.04);
  await expect
    .poll(() => page.evaluate(() => (window as any).testNotifications.length))
    .toBe(1);
  await expect(
    page.getByText(/Notification requested\./).first(),
  ).toBeVisible();
  await setLevel(0.03);
  await expect
    .poll(() => page.evaluate(() => (window as any).testNotifications.length))
    .toBe(1);
  await setLevel(0.5);
  await setLevel(0.04);
  expect(
    await page.evaluate(() => (window as any).testNotifications.length),
  ).toBe(1);
  await page.getByRole("button", { name: "Pause All" }).click();
  await setLevel(0.5);
  await setLevel(0.02);
  expect(
    await page.evaluate(() => (window as any).testNotifications.length),
  ).toBe(1);
});

test("legacy backup imports from inside unlocked Notes without locking other tools or replacing records", async ({
  page,
}) => {
  await page.goto("/notes");
  await page
    .getByLabel("Create Notes passphrase")
    .fill("private notes passphrase");
  await page.getByRole("button", { name: "Unlock Notes", exact: true }).click();
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByLabel("Note title", { exact: true })
    .fill("Keep my existing note");
  const backup = {
    format: "personal-os",
    version: 1,
    records: [
      {
        id: "old-note",
        data: {
          type: "note",
          title: "Imported private note",
          body: "Original backup content",
          tags: "old",
          folder: "Imported",
        },
      },
      {
        id: "old-link",
        data: {
          type: "web-shortcut",
          name: "Imported site",
          url: "https://example.com/",
          home: true,
          order: 0,
        },
      },
    ],
  };
  await page
    .getByLabel("Import Tools / legacy backup")
    .setInputFiles({
      name: "legacy-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
  await expect(
    page.getByRole("button", { name: /Imported private note/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Keep my existing note/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Imported private note/ }).click();
  await expect(page.getByRole("textbox", { name: "Note body" })).toHaveText(
    "Original backup content",
  );
  await page.goto("/web");
  await expect(
    page.getByRole("button", { name: /Imported site/ }),
  ).toBeVisible();
  await page.goto("/notes");
  await expect(
    page.getByRole("button", { name: "Unlock Notes", exact: true }),
  ).toBeVisible();
});

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: [
      "--no-sandbox",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  },
});
test("real browser recording encoding, discard, keep with default numbering, waveform playback/seek, download, rename and offline persistence", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    (window as any).micRequests = 0;
    (window as any).awakeLocks = 0;
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          (window as any).awakeLocks++;
          let released = false;
          return {
            get released() {
              return released;
            },
            release: async () => {
              if (!released) {
                released = true;
                (window as any).awakeLocks--;
              }
            },
          };
        },
      },
    });
    navigator.mediaDevices.getUserMedia = (options) => {
      (window as any).micRequests++;
      return original(options);
    };
  });
  await page.goto("/voice-record");
  expect(await page.evaluate(() => (window as any).micRequests)).toBe(0);
  const record = async () => {
    await page.getByRole("button", { name: "Record", exact: true }).click();
    await expect(page.locator(".voice-session")).toContainText("Recording");
    await expect(page.locator(".voice-session strong")).toHaveText("0:01");
  };
  await record();
  await page
    .getByRole("button", { name: "Pause recording", exact: true })
    .click();
  const duration = await page.locator(".voice-session strong").innerText();
  await page.waitForTimeout(350);
  expect(await page.locator(".voice-session strong").innerText()).toBe(
    duration,
  );
  await page
    .getByRole("button", { name: "Resume recording", exact: true })
    .click();
  expect(await page.evaluate(() => (window as any).awakeLocks)).toBe(1);
  page.once("dialog", (d) => d.dismiss());
  await page
    .getByRole("navigation", { name: "Main sections" })
    .getByRole("button", { name: "Home", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Voice Record", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Keep this recording?" });
  await expect(dialog).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as any).awakeLocks))
    .toBe(0);
  await dialog
    .getByRole("button", { name: "Discard recording", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Saved recordings · 0" }),
  ).toBeVisible();
  await record();
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Skip name & save", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Recording 1", exact: true }),
  ).toBeVisible();
  const stored = await page.evaluate(
    () =>
      new Promise<any>((resolve, reject) => {
        const open = indexedDB.open("tools-voice-recordings");
        open.onsuccess = () => {
          const db = open.result,
            r = db.transaction("clips").objectStore("clips").getAll();
          r.onsuccess = () => {
            resolve(
              r.result.map((v: any) => ({
                bytes: v.blob.size,
                peaks: v.peaks,
                duration: v.duration,
              })),
            );
            db.close();
          };
          r.onerror = () => reject(r.error);
        };
      }),
  );
  expect(stored[0].bytes).toBeGreaterThan(1000);
  expect(stored[0].duration).toBeGreaterThan(0.8);
  expect(stored[0].peaks.some((p: number) => p > 0)).toBe(true);
  await page
    .getByRole("button", { name: "Play recording", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Pause playback", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Pause playback", exact: true })
    .click();
  await page.getByLabel("Playback position", { exact: true }).focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  expect(
    Number(
      await page.getByLabel("Playback position", { exact: true }).inputValue(),
    ),
  ).toBeGreaterThan(0);
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recording", exact: true })
    .click();
  const downloaded = await event;
  expect(downloaded.suggestedFilename()).toBe("Recording 1.webm");
  const bytes = await readFile((await downloaded.path())!);
  expect([...bytes.subarray(0, 4)]).toEqual([26, 69, 223, 163]);
  await page
    .getByLabel("Recording name", { exact: true })
    .fill("My voice note");
  await page
    .getByRole("button", { name: "Rename recording", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "My voice note", exact: true }),
  ).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "My voice note", exact: true }),
  ).toBeVisible();
  await record();
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Skip name & save", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Recording 2", exact: true }),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Delete recording", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "My voice note", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/voice-record-mobile.png",
    fullPage: true,
  });
  await context.setOffline(false);
});
test("denied microphone permission is explained and does not create a saved recording", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("Denied for test", "NotAllowedError"));
  });
  await page.goto("/voice-record");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Microphone permission was denied",
  );
  await expect(
    page.getByRole("heading", { name: "Saved recordings · 0" }),
  ).toBeVisible();
});

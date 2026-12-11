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
test("recording review before save, visible library, popup playback pauses on scrub, rename/download and offline persistence", async ({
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
    navigator.mediaDevices.getUserMedia = (opts) => {
      (window as any).micRequests++;
      return original(opts);
    };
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
  });
  await page.goto("/voice-record");
  expect(await page.evaluate(() => (window as any).micRequests)).toBe(0);
  const record = async () => {
    await page.getByRole("button", { name: "Record", exact: true }).click();
    await expect(page.locator(".voice-session")).toHaveClass(/recording$/);
    await expect(page.locator(".voice-session strong")).toHaveText("0:02");
    await page
      .getByRole("button", { name: "Stop recording", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Keep this recording?" }),
    ).toBeVisible();
  };
  await record();
  const keep = page.getByRole("dialog", { name: "Keep this recording?" });
  await keep
    .getByRole("button", { name: "Review recording", exact: true })
    .click();
  await keep
    .getByRole("button", { name: "Play recording", exact: true })
    .click();
  await expect(
    keep.getByRole("button", { name: "Pause playback", exact: true }),
  ).toBeVisible();
  await keep.getByLabel("Playback position", { exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    keep.getByRole("button", { name: "Play recording", exact: true }),
  ).toBeVisible();
  await keep
    .getByRole("button", { name: "Discard recording", exact: true })
    .click();
  await expect(
    page.getByRole("list", { name: "Saved recordings" }),
  ).toHaveCount(0);
  await record();
  await keep
    .getByRole("button", { name: "Skip name & save", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Open recording Recording 1",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".voice-player-dialog")).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Saved recordings" }),
  ).toHaveCount(0);
  const row = page.getByRole("listitem").filter({ hasText: "Recording 1" });
  await expect(row).toContainText("seconds");
  await expect(row).toContainText("MB");
  await expect(row.locator("time")).toBeVisible();
  await page
    .getByRole("button", { name: "Open recording Recording 1", exact: true })
    .click();
  const player = page.locator(".voice-player-dialog");
  await expect(player).toBeVisible();
  await player
    .getByRole("button", { name: "Play recording", exact: true })
    .click();
  await expect(
    player.getByRole("button", { name: "Pause playback", exact: true }),
  ).toBeVisible();
  const slider = player.getByLabel("Playback position", { exact: true });
  const bounds = (await slider.boundingBox())!;
  await slider.click({
    position: { x: bounds.width * 0.5, y: bounds.height / 2 },
  });
  await expect(
    player.getByRole("button", { name: "Play recording", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      player
        .locator("audio")
        .evaluate((el: HTMLAudioElement) => el.currentTime),
    )
    .toBeGreaterThan(0.2);
  expect(
    await player.locator("audio").evaluate((el: HTMLAudioElement) => el.paused),
  ).toBe(true);
  const event = page.waitForEvent("download");
  await player
    .getByRole("button", { name: "Download recording", exact: true })
    .click();
  const d = await event;
  expect(d.suggestedFilename()).toBe("Recording 1.webm");
  expect([...(await readFile((await d.path())!)).subarray(0, 4)]).toEqual([
    26, 69, 223, 163,
  ]);
  await player
    .getByLabel("Recording name", { exact: true })
    .fill("My voice note");
  await player
    .getByRole("button", { name: "Rename recording", exact: true })
    .click();
  await expect(
    player.getByRole("heading", { name: "My voice note", exact: true }),
  ).toBeVisible();
  await player
    .getByRole("button", { name: "Close recording", exact: true })
    .click();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Open recording My voice note",
      exact: true,
    }),
  ).toBeVisible();
  await record();
  await keep
    .getByRole("button", { name: "Skip name & save", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open recording Recording 2", exact: true })
    .click();
  page.once("dialog", (d) => d.accept());
  await player
    .getByRole("button", { name: "Delete recording", exact: true })
    .click();
  await expect(player).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Open recording My voice note",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open recording My voice note", exact: true })
    .click();
  await page.screenshot({ path: "test-results/voice-player-popup-mobile.png" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await context.setOffline(false);
});
test("denied microphone permission is explained without saving audio", async ({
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

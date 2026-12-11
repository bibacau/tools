async function boardAction(page, group, name) {
  const target = page.getByRole("button", { name, exact: true });
  if (!(await target.isVisible()))
    await page.getByRole("button", { name: group, exact: true }).click();
  await target.click();
}
/** Synthetic images/audio only. Permission and microphone hardware are not tested here. */
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.REVIEW_BASE_URL || "http://127.0.0.1:8002",
  out = "docs/verification/tools-1.7.0";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
const results = [];
try {
  for (const [device, viewport] of [
    ["desktop", { width: 1440, height: 1000 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({
      viewport,
      hasTouch: device === "mobile",
      reducedMotion: "reduce",
    });
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/whiteboard");
    await page
      .getByRole("button", { name: "New whiteboard", exact: true })
      .click();
    await boardAction(page, "Shapes", "Add rectangle");
    await boardAction(page, "Insert", "Add text");
    await page
      .getByLabel("Text content", { exact: true })
      .fill("A little room to think.");
    await page.getByRole("button", { name: "Surface", exact: true }).click();
    await page.getByLabel("Whiteboard background").selectOption("grid");
    await page
      .getByRole("button", { name: "Full screen", exact: true })
      .click();
    await expect(page.locator(".whiteboard")).toHaveClass(/is-fullscreen/);
    await page.screenshot({
      path: `${out}/${device}-whiteboard-fullscreen.png`,
    });
    await page
      .getByRole("button", { name: "Pen & text settings", exact: true })
      .click();
    await page.screenshot({ path: `${out}/${device}-whiteboard-settings.png` });
    await page
      .getByRole("button", { name: "Exit full screen", exact: true })
      .click();
    await page.goto(base + "/wheel");
    await page.getByRole("button", { name: "New wheel", exact: true }).click();
    await page
      .getByRole("img", { name: /weighted wheel/ })
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/${device}-wheel.png` });
    await page.goto(base + "/voice-record");
    await page.getByRole("button", { name: "Record", exact: true }).click();
    await expect(page.locator(".voice-session strong")).toHaveText("0:02");
    await page.screenshot({ path: `${out}/${device}-recording.png` });
    await page
      .getByRole("button", { name: "Stop recording", exact: true })
      .click();
    await page
      .getByLabel("Optional recording name")
      .fill("Demo recording (synthetic tone)");
    await page.screenshot({ path: `${out}/${device}-keep-recording.png` });
    await page
      .getByRole("button", { name: "Review recording", exact: true })
      .click();
    await page.screenshot({ path: `${out}/${device}-review-recording.png` });
    await page
      .getByRole("button", { name: "Save recording", exact: true })
      .click();
    await page
      .getByRole("button", {
        name: "Open recording Demo recording (synthetic tone)",
        exact: true,
      })
      .waitFor();
    await page
      .getByRole("list", { name: "Saved recordings" })
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/${device}-recording-list.png` });
    await page
      .getByRole("button", {
        name: "Open recording Demo recording (synthetic tone)",
        exact: true,
      })
      .click();
    await page
      .getByRole("button", { name: "Play recording", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Pause playback", exact: true })
      .click();
    await page.locator(".voice-player").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/${device}-voice-player.png` });
    await page
      .getByRole("button", { name: "Close recording", exact: true })
      .click();
    await page.goto(base + "/web-shortcut");
    for (const [name, url] of [
      ["Video", "youtube.com"],
      ["Music", "spotify.com"],
      ["Read", "wikipedia.org"],
      ["Learn", "example.com"],
      ["Mail", "mail.google.com"],
      ["Maps", "maps.google.com"],
    ]) {
      await page.getByLabel("Website", { exact: true }).fill(url);
      await page.getByLabel("Name", { exact: true }).fill(name);
      await page
        .getByRole("button", { name: "Add website", exact: true })
        .click();
    }
    await page
      .getByRole("button", { name: "Customize phone widget", exact: true })
      .click();
    await page
      .locator(".web-widget-settings .bubble-garden")
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/${device}-web-garden-widget.png` });
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width).toBe(viewport.width);
    expect(errors).toEqual([]);
    results.push({ device, viewport, documentWidth: width, errors });
    await context.close();
  }
  await writeFile(
    out + "/report.json",
    JSON.stringify(
      { syntheticData: true, syntheticMicrophone: true, checks: results },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "18 desktop/mobile screenshots captured with synthetic content; no runtime errors or voice-page overflow.",
  );
} finally {
  await browser.close();
}

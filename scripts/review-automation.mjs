/** Isolated synthetic records only; does not grant notification permissions or run real actions. */
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const out = "docs/verification/tools-1.5.1";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const results = [];
try {
  for (const [device, size] of [
    ["desktop", { width: 1440, height: 1000 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({ viewport: size });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      (process.env.REVIEW_BASE_URL || "http://127.0.0.1:8002") + "/automation",
    );
    await page
      .getByRole("button", { name: "Create automation", exact: true })
      .click();
    await page.getByLabel("Rule name").fill("A small charging reminder");
    await page
      .getByRole("combobox", { name: "Trigger", exact: true })
      .selectOption("connected");
    await page
      .getByRole("combobox", { name: "Action", exact: true })
      .selectOption("vibrate");
    await page.getByRole("button", { name: "Save rule", exact: true }).click();
    await page.getByRole("button", { name: "Test", exact: true }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "Edit automation" });
    await expect(modal).toBeVisible();
    const bounds = await modal.boundingBox();
    expect(Math.abs(bounds.x + bounds.width / 2 - size.width / 2)).toBeLessThan(
      2,
    );
    expect(bounds.height).toBeLessThanOrEqual(size.height - 30);
    expect(bounds.width).toBeLessThanOrEqual(Math.min(560, size.width - 24));
    await page.screenshot({ path: `${out}/${device}-editor.png` });
    await modal.getByRole("button", { name: "Cancel", exact: true }).click();
    const history = page.locator("#automation-results");
    await history.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(history).toContainText("Simulation");
    await page.screenshot({ path: `${out}/${device}-history-expanded.png` });
    await page.getByRole("button", { name: "Collapse recent results" }).click();
    await expect(history).toBeHidden();
    await page.screenshot({ path: `${out}/${device}-history-collapsed.png` });
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width).toBe(size.width);
    expect(errors).toEqual([]);
    results.push({
      device,
      bounds,
      viewport: size,
      documentWidth: width,
      errors,
    });
    await context.close();
  }
  await writeFile(
    `${out}/report.json`,
    JSON.stringify({ syntheticData: true, checks: results }, null, 2) + "\n",
  );
  console.log(
    "Desktop/mobile centered editor and retained collapsible history: six screenshots, no overflow/runtime errors.",
  );
} finally {
  await browser.close();
}

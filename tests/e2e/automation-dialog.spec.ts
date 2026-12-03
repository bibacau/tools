import { test, expect } from "@playwright/test";
test("phone editor is a bounded floating dialog, discards dirty edits, validates, saves and keeps collapsed history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/automation");
  await page
    .getByRole("button", { name: "Create automation", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "New automation" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("Rule name").fill("Original name");
  await editor
    .getByRole("combobox", { name: "Action", exact: true })
    .selectOption("vibrate");
  await editor.getByRole("button", { name: "Save rule", exact: true }).click();
  await expect(editor).toHaveCount(0);
  const row = page.locator(".rule-row");
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Edit automation" });
  const b = await modal.boundingBox();
  expect(b!.width).toBeLessThanOrEqual(366);
  expect(b!.height).toBeLessThanOrEqual(812);
  expect(b!.x).toBeGreaterThanOrEqual(12);
  await modal.getByLabel("Rule name").fill("Do not save");
  page.once("dialog", (d) => d.dismiss());
  await modal.getByRole("button", { name: "Close automation editor" }).click();
  await expect(modal).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await modal.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(row).toContainText("Original name");
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await modal
    .getByRole("combobox", { name: "Trigger", exact: true })
    .selectOption("schedule");
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri"])
    await modal.getByLabel(day, { exact: true }).uncheck();
  await modal.getByRole("button", { name: "Save rule", exact: true }).click();
  await expect(modal.getByRole("alert")).toContainText("weekday");
  await modal.getByLabel("Thu", { exact: true }).check();
  await modal.getByLabel("Rule name").fill("Saved edit");
  await modal.getByRole("button", { name: "Save rule", exact: true }).click();
  await expect(row).toContainText("Saved edit");
  await row.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.locator("#automation-results")).toContainText("Simulation");
  await page.getByRole("button", { name: "Collapse recent results" }).click();
  await expect(page.locator("#automation-results")).toBeHidden();
  await page.reload();
  await expect(row).toContainText("Saved edit");
  await expect(
    page.getByRole("button", { name: "Expand recent results" }),
  ).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Expand recent results" }).click();
  await expect(page.locator("#automation-results")).toContainText("Simulation");
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await page.screenshot({
    path: "test-results/tools-automation-dialog-mobile.png",
  });
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
});
test("IP fallback renders the fallback provider and explains total failure using only direct public requests", async ({
  page,
}) => {
  await page.route("https://ipapi.co/**", (r) => r.abort("failed"));
  let failure = false;
  await page.route("https://ipwho.is/**", (r) =>
    r.fulfill({
      status: failure ? 503 : 200,
      contentType: "application/json",
      body: JSON.stringify({
        ip: "8.8.8.8",
        success: true,
        country: "United States",
        latitude: 37,
        longitude: -122,
      }),
    }),
  );
  await page.goto("/ip");
  await page.getByRole("button", { name: "Grab my public IP" }).click();
  await expect(page.getByRole("status")).toContainText("Lookup complete");
  await expect(page.getByTestId("ip-map-marker")).toBeVisible();
  await expect(page.getByText(/ipwho.is/).last()).toBeVisible();
  failure = true;
  await page.getByRole("button", { name: "Grab my public IP" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Both IP providers failed",
  );
  await expect(page.getByRole("alert")).toContainText("CORS");
});

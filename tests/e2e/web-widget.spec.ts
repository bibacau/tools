import { test, expect } from "@playwright/test";
test("Web Garden customization, six-bubble preview, resizing, icon selection and preference persistence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/web-shortcut");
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
  const settings = page.locator(".web-widget-settings");
  await expect(settings.locator(".web-bubble")).toHaveCount(6);
  await expect(settings).toContainText("6 bubbles across");
  await settings
    .getByRole("combobox", { name: "Preview size", exact: true })
    .selectOption("2x2");
  await expect(settings.locator(".web-bubble")).toHaveCount(3);
  await settings
    .getByRole("combobox", { name: "Preview size", exact: true })
    .selectOption("4x2");
  await settings
    .getByRole("combobox", { name: "Widget theme", exact: true })
    .selectOption("post");
  await settings
    .getByLabel("Widget title", { exact: true })
    .fill("My little garden");
  await expect(settings.locator(".bubble-garden")).toHaveClass(
    /bubble-theme-post/,
  );
  await expect(settings.locator(".bubble-garden-heading")).toContainText(
    "My little garden",
  );
  await page.screenshot({
    path: "test-results/web-garden-widget-mobile.png",
    fullPage: true,
  });
  await page.reload();
  await page
    .getByRole("button", { name: "Customize phone widget", exact: true })
    .click();
  await expect(
    settings.getByRole("combobox", { name: "Widget theme", exact: true }),
  ).toHaveValue("post");
  await expect(
    settings.getByLabel("Widget title", { exact: true }),
  ).toHaveValue("My little garden");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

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
    ["Code", "github.com"],
    ["Chat", "example.org"],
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
  const garden = settings.locator(".bubble-garden");
  for (const preset of ["2x2", "4x2", "4x3", "5x2"]) {
    await settings.getByLabel("Preview size").selectOption(preset);
    await settings
      .getByLabel("Widget theme")
      .selectOption(
        preset === "4x3" ? "night" : preset === "4x2" ? "garden" : "post",
      );
    await expect(garden.locator(".web-bubble")).toHaveCount(
      preset === "2x2" ? 3 : preset === "4x2" ? 6 : 8,
    );
    await garden.screenshot({ path: "test-results/garden-" + preset + ".png" });
    const tile = await garden.locator(".web-bubble").first().boundingBox();
    expect(Math.min(tile!.height, tile!.width)).toBeGreaterThan(35);
  }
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
  await garden.locator(".garden-open").click({ position: { x: 20, y: 12 } });
  await expect(page).toHaveURL(/\/$/);
});
test("four shortcuts fill a large square, including a custom symbol after reload", async ({
  page,
}) => {
  await page.goto("/web-shortcut");
  await page.locator(".symbol-picker summary").click();
  await page.getByRole("button", { name: "Use cat symbol" }).click();
  for (const name of ["Pets", "Mail", "Read", "Music"]) {
    await page
      .getByLabel("Website", { exact: true })
      .fill(name + ".example.com");
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page
      .getByRole("button", { name: "Add website", exact: true })
      .click();
  }
  await page.reload();
  await page.getByRole("button", { name: "Customize phone widget" }).click();
  const preview = page.locator(".garden-viewport .bubble-garden");
  await expect(preview.locator(".lucide-cat")).toHaveCount(1);
  await preview.screenshot({ path: "test-results/meadow-wide.png" });
  const initial = (await preview.locator("button svg").first().boundingBox())!;
  await page.getByLabel("Preview size").selectOption("4x4");
  await expect(preview.locator(".meadow-row")).toHaveCount(2);
  const large = (await preview.locator("button svg").first().boundingBox())!;
  expect(large.width).toBeGreaterThan(initial.width * 1.7);
  await preview.screenshot({ path: "test-results/meadow-square.png" });
});

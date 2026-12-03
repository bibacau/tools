import { test, expect } from "@playwright/test";
test("Sunday Picnic applies, older themes still persist, and mobile navigation/search remain accessible", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "sunday-picnic",
  );
  await page.goto("/settings");
  const picker = page.getByRole("combobox", { name: "Theme", exact: true });
  for (const theme of [
    "dark",
    "light",
    "cozy-forest",
    "pocket-post",
    "sunday-picnic",
  ]) {
    await picker.selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "sunday-picnic",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const tabs = page.getByRole("navigation", { name: "Main sections" });
  const boxes = await tabs
    .getByRole("button")
    .evaluateAll((elements) =>
      elements.map((el) => el.getBoundingClientRect().top),
    );
  expect(new Set(boxes).size).toBe(1);
  await tabs.getByRole("button", { name: "Automation", exact: true }).click();
  await expect(page.locator(".breadcrumb")).toContainText("Automation");
  await page.getByRole("button", { name: "Quick search", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Search tools" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("graph PNG export uses the current light theme background", async ({
  page,
}) => {
  await page.goto("/graph");
  await expect(page.getByLabel("Equation 1")).toBeVisible();
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  const download = await event;
  expect(download.suggestedFilename()).toBe("My graph.png");
  const data = await (
    await import("node:fs/promises")
  ).readFile((await download.path())!);
  const pixel = await page.evaluate(async (encoded) => {
    const img = new Image();
    img.src = "data:image/png;base64," + encoded;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(10, 10, 1, 1).data];
  }, data.toString("base64"));
  expect(pixel).toEqual([255, 253, 246, 255]);
});
test("graph equations and range controls fit the configured phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/graph");
  await page.getByLabel("Equation 1").waitFor();
  const bounds = await page
    .locator(".graph-layout input, .graph-layout button")
    .evaluateAll((es) =>
      es.map((e) => ({
        x: e.getBoundingClientRect().x,
        right: e.getBoundingClientRect().right,
      })),
    );
  expect(bounds.every((b) => b.x >= 0 && b.right <= 390)).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

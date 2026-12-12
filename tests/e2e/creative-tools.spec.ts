async function boardAction(page: any, group: string, name: string) {
  const target = page.getByRole("button", { name, exact: true });
  if (!(await target.isVisible()))
    await page.getByRole("button", { name: group, exact: true }).click();
  await target.click();
}
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: "reduce",
});
test("whiteboard full-screen keeps controls, two-finger grab/zoom cancels stray ink, white background and text style persist", async ({
  page,
  context,
}) => {
  await page.goto("/whiteboard");
  await page
    .getByRole("button", { name: "New whiteboard", exact: true })
    .click();
  await page.getByRole("button", { name: "Pen", exact: true }).click();
  await page.getByRole("button", { name: "Surface", exact: true }).click();
  await page.getByLabel("Whiteboard background").selectOption("white");
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await expect(page.locator(".whiteboard")).toHaveClass(/is-fullscreen/);
  for (const name of [
    "Undo",
    "Redo",
    "Pen",
    "Grab",
    "Eraser",
    "Text",
    "Exit full screen",
  ])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  const host = page.getByRole("application", {
    name: "Interactive whiteboard canvas",
  });
  const box = (await host.boundingBox())!;
  expect(box.y).toBe(0);
  expect(box.height).toBe(844);
  await expect(page.getByLabel("Whiteboard background")).toHaveCount(0);
  await expect(page.locator(".board-save-status")).toBeHidden();
  const client = await context.newCDPSession(page);
  const touch = (
    type: string,
    points: { x: number; y: number; id: number }[],
  ) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const y = box.y + 100,
    x = box.x + 80;
  await touch("touchStart", [{ x, y, id: 1 }]);
  await touch("touchMove", [{ x: x + 30, y: y + 30, id: 1 }]);
  await touch("touchEnd", []);
  await expect(page.locator(".board-help")).toContainText("1 objects");
  await touch("touchStart", [{ x, y, id: 1 }]);
  await touch("touchStart", [
    { x, y, id: 1 },
    { x: x + 100, y, id: 2 },
  ]);
  await touch("touchMove", [
    { x: x + 30, y: y + 20, id: 1 },
    { x: x + 130, y: y + 20, id: 2 },
  ]);
  await touch("touchEnd", []);
  await expect(page.locator(".board-help")).toContainText("1 objects");
  await expect
    .poll(() => host.evaluate((el) => el.style.getPropertyValue("--grid-x")))
    .toBe("30px");
  await touch("touchStart", [
    { x, y, id: 1 },
    { x: x + 100, y, id: 2 },
  ]);
  await touch("touchMove", [
    { x: x - 25, y, id: 1 },
    { x: x + 125, y, id: 2 },
  ]);
  await touch("touchEnd", []);
  await expect(page.locator(".board-help")).toContainText("150% zoom");
  await expect(page.locator(".board-help")).toContainText("1 objects");
  const corner = await page
    .locator("canvas.lower-canvas")
    .evaluate((c: HTMLCanvasElement) =>
      Array.from(c.getContext("2d")!.getImageData(1, 1, 1, 1).data),
    );
  expect(corner).toEqual([255, 255, 255, 255]);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".board-help")).toContainText("0 objects");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await page.getByRole("button", { name: "Text", exact: true }).click();
  const textBox = (await host.boundingBox())!;
  await touch("touchStart", [{ x: textBox.x + 100, y: textBox.y + 90, id: 1 }]);
  await touch("touchEnd", []);
  await page
    .getByLabel("Text content", { exact: true })
    .fill("Hello from my board");
  await page
    .getByRole("combobox", { name: "Font", exact: true })
    .selectOption("Georgia");
  await page.getByLabel("Text size", { exact: true }).fill("40");
  await page
    .getByRole("button", { name: "Exit full screen", exact: true })
    .click();
  const event = page.waitForEvent("download");
  await boardAction(page, "Export", "Editable project");
  const value = JSON.parse(
    await readFile((await (await event).path())!, "utf8"),
  );
  expect(value.content.grid).toBe(false);
  expect(value.content.canvas.objects).toHaveLength(2);
  const text = value.content.canvas.objects.find(
    (o: any) => o.type.toLowerCase() === "textbox",
  );
  expect(text.fontFamily).toBe("Georgia");
  expect(text.fontSize).toBe(40);
  expect(text.text).toContain("Hello");
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await page.getByRole("button", { name: "Surface", exact: true }).click();
  await expect(page.getByLabel("Whiteboard background")).toHaveValue("white");
  await expect(page.locator(".board-help")).toContainText("2 objects");
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await page.screenshot({
    path: "test-results/whiteboard-fullscreen-mobile.png",
  });
});
test("lucky wheel is fully visible on a narrow phone, omits zero-weight wedges and reveals the chosen result", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => {
    crypto.getRandomValues = (array: any) => {
      array.fill(0);
      return array;
    };
  });
  await page.goto("/wheel");
  await page.getByRole("button", { name: "New wheel", exact: true }).click();
  for (const [i, n] of [0, 1, 3, 0].entries())
    await page.getByLabel("Weight " + (i + 1), { exact: true }).fill(String(n));
  const wheel = page.getByRole("img", { name: /weighted wheel/ });
  await expect(wheel).toBeVisible();
  const b = (await wheel.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(320);
  expect(b.height).toBeGreaterThan(200);
  expect(await wheel.locator("path").count()).toBe(2);
  await page.getByRole("button", { name: "Give it a spin" }).click();
  await expect(page.locator(".winner")).toContainText("No");
  await page.screenshot({
    path: "test-results/lucky-wheel-mobile.png",
    fullPage: true,
  });
  for (let i = 1; i <= 4; i++)
    await page.getByLabel("Weight " + i, { exact: true }).fill("0");
  await expect(
    page.getByRole("button", { name: "Give it a spin" }),
  ).toBeDisabled();
  expect(await wheel.locator("path").count()).toBe(0);
});

test("selecting existing colored text preserves its fill and font until explicitly changed", async ({
  page,
}) => {
  await page.goto("/whiteboard");
  await page.getByLabel("Import project", { exact: true }).setInputFiles({
    name: "existing.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "personal-os-whiteboard",
        version: 1,
        name: "Existing colors",
        content: {
          canvas: {
            version: "6.0.0",
            objects: [
              {
                type: "Textbox",
                text: "Keep red",
                left: 30,
                top: 30,
                width: 180,
                fontSize: 24,
                fontFamily: "Georgia",
                fill: "#b80000",
              },
            ],
          },
          viewport: [1, 0, 0, 1, 0, 0],
        },
      }),
    ),
  });
  const canvas = page.locator("canvas.upper-canvas");
  await canvas.click({ position: { x: 65, y: 45 } });
  await page.getByRole("button", { name: "Export", exact: true }).click(); // exporting must not replace existing ink
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Editable project", exact: true })
    .click();
  const result = JSON.parse(
    await readFile((await (await event).path())!, "utf8"),
  );
  expect(result.content.canvas.objects[0].fill).toBe("#b80000");
  expect(result.content.canvas.objects[0].fontFamily).toBe("Georgia");
});
test("whiteboard lock lets a swipe scroll the page and protects pen strokes", async ({
  page,
  context,
}) => {
  await page.goto("/whiteboard");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("New whiteboard");
  await click("Pen");
  await click("Lock whiteboard");
  const session = await context.newCDPSession(page);
  const swipe = async () => {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 120, y: 540 }],
    });
    for (let y = 520; y >= 400; y -= 20)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: 120, y }],
      });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  const board = page.locator(".board-canvas-host");
  await board.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const y = (await board.boundingBox())!.y;
  await swipe();
  await expect
    .poll(async () => (await board.boundingBox())!.y)
    .toBeLessThan(y - 25);
  await click("Full screen");
  await swipe();
  await expect(page.locator(".board-help")).toContainText("0 objects");
  await click("Unlock whiteboard");
  await swipe();
  await expect(page.locator(".board-help")).toContainText("1 objects");
});

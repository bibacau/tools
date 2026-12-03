import { test, expect } from "@playwright/test";
test("Tools branding and quick actions open the real tools", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/^Tools/);
  await expect(
    page.getByRole("heading", { name: "Your tools, within reach." }),
  ).toBeVisible();
  await expect(page.locator("aside .brand")).toContainText("Tools");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.name).toBe("Tools");
  expect(manifest.short_name).toBe("Tools");
  expect(manifest.icons.some((i: any) => i.purpose === "maskable")).toBe(true);
  await page
    .getByRole("region", { name: "Quick actions" })
    .getByRole("button", { name: /Sketch an idea/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Whiteboard", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Main sections" })
      .getByRole("button", { name: "Tools", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});
test("phone bottom navigation stays accessible and preserves private Notes on leaving", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page
    .getByRole("region", { name: "Quick actions" })
    .getByRole("button", { name: /Open Notes/ })
    .click();
  await page
    .getByLabel("Create Notes passphrase")
    .fill("Tools navigation test");
  await page.getByRole("button", { name: "Unlock Notes", exact: true }).click();
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page.getByLabel("Note title", { exact: true }).fill("Keep this note");
  await page
    .getByRole("textbox", { name: "Note body" })
    .fill("Saved through the rename.");
  const nav = page.getByRole("navigation", { name: "Main sections" });
  await nav.getByRole("button", { name: "Home", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your tools, within reach." }),
  ).toBeVisible();
  await expect(page.getByText("Keep this note", { exact: true })).toHaveCount(
    0,
  );
  await nav.getByRole("button", { name: "Tools", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A tool for every little thing." }),
  ).toBeVisible();
  await nav.getByRole("button", { name: "Web", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your Web" })).toBeVisible();
  const bounds = await nav.boundingBox();
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(845);
  expect(bounds!.width).toBe(390);
  await page.goto("/notes");
  await page
    .getByLabel("Notes passphrase", { exact: true })
    .fill("Tools navigation test");
  await page.getByRole("button", { name: "Unlock Notes", exact: true }).click();
  await expect(page.getByLabel("Note title", { exact: true })).toHaveValue(
    "Keep this note",
  );
  await expect(page.getByRole("textbox", { name: "Note body" })).toHaveText(
    "Saved through the rename.",
  );
});

import { test, expect } from "@playwright/test";
async function unlock(page: any) {
  await page
    .getByLabel("Notes passphrase", { exact: false })
    .fill("private notes passphrase");
  await page.getByRole("button", { name: "Unlock Notes", exact: true }).click();
  await page.getByRole("button", { name: "New note", exact: true }).waitFor();
}
async function decrypt(page: any, data: any) {
  return page.evaluate(async (data: any) => {
    const config = JSON.parse(localStorage.getItem("notes-vault-web")!);
    const un = (s: string) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
    const m = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("private notes passphrase"),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    const key = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: un(config.salt),
        iterations: 310000,
      },
      m,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    return JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: un(data.iv) },
          key,
          un(data.cipher),
        ),
      ),
    );
  }, data);
}
test("open tools, encrypted Notes, offline reload, reconnect and encrypted conflict copies", async ({
  page,
  context,
}) => {
  for (const password of ["1234567", "1234567!"])
    expect(
      (
        await context.request.post("/api/auth", { data: { password } })
      ).status(),
    ).toBe(400);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your tools, within reach." }),
  ).toBeVisible();
  await context.request.post("/api/auth", { data: { password: "Forest88" } });
  await page.reload();
  await page
    .getByRole("button", { name: /Notes A little space/ })
    .first()
    .click();
  await unlock(page);
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByLabel("Note title", { exact: true })
    .fill("Offline test note");
  await page
    .getByRole("textbox", { name: "Note body" })
    .fill("Persistent local thought");
  await expect
    .poll(async () => {
      const rows = await (await context.request.get("/api/records")).json();
      for (const r of rows.filter((r: any) => r.data.type === "note")) {
        try {
          if (
            (await decrypt(page, r.data)).body.includes(
              "Persistent local thought",
            )
          )
            return true;
        } catch {}
      }
      return false;
    })
    .toBeTruthy();
  const rows = await (await context.request.get("/api/records")).json();
  expect(JSON.stringify(rows)).not.toContain("Persistent local thought");
  expect(JSON.stringify(rows)).not.toContain("Offline test note");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Unlock Notes", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Note title", { exact: true })).toHaveCount(0);
  await unlock(page);
  await expect(page.getByLabel("Note title", { exact: true })).toHaveValue(
    "Offline test note",
  );
  await page
    .getByRole("textbox", { name: "Note body" })
    .fill("Edited without server");
  await context.setOffline(false);
  await expect
    .poll(async () => {
      await page.locator("footer button").click();
      const rows = await (await context.request.get("/api/records")).json();
      for (const r of rows.filter((r: any) => r.data.type === "note")) {
        try {
          if (
            (await decrypt(page, r.data)).body.includes("Edited without server")
          )
            return true;
        } catch {}
      }
      return false;
    })
    .toBeTruthy();
  const saved = await (await context.request.get("/api/records")).json();
  let note: any;
  for (const row of saved.filter((x: any) => x.data.type === "note")) {
    try {
      if (
        (await decrypt(page, row.data)).body.includes("Edited without server")
      ) {
        note = row;
        break;
      }
    } catch {}
  }
  expect(note).toBeTruthy();
  expect(
    (
      await context.request.put("/api/records/" + note.id, {
        data: { baseRev: 0, data: { type: "note", title: "stale" } },
      })
    ).status(),
  ).toBe(409);
  await context.request.put("/api/records/" + note.id, {
    data: {
      baseRev: note.rev,
      data: { ...note.data, updated: Date.now() + 1000 },
    },
  });
  await context.setOffline(true);
  await page
    .getByRole("textbox", { name: "Note body" })
    .fill("Independent offline conflict");
  await context.setOffline(false);
  await expect
    .poll(async () => {
      await page.locator("footer button").click();
      const rows = await (await context.request.get("/api/records")).json();
      for (const r of rows.filter((r: any) => r.data.conflictOf === note.id)) {
        try {
          if (
            (await decrypt(page, r.data)).body.includes(
              "Independent offline conflict",
            )
          )
            return true;
        } catch {}
      }
      return false;
    })
    .toBeTruthy();
  await expect(
    page.getByRole("button", { name: /Offline test note.*conflict copy/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .locator("aside nav")
    .getByRole("button", { name: /Tools/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "A tool for every little thing." }),
  ).toBeVisible();
  await expect(
    page.getByText("Offline test note", { exact: true }),
  ).toHaveCount(0);
});
test("unauthenticated API stays private", async ({ request }) => {
  expect((await request.get("/api/records")).status()).toBe(401);
});
test("existing tools, wheel persistence and offline graph", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.request.post("/api/auth", { data: { password: "Forest88" } });
  await page.reload();
  await page.goto("/units");
  await expect(page.locator("output")).toHaveText("3.28084");
  await page
    .getByLabel("Category", { exact: true })
    .selectOption("Volume → mass");
  await page
    .getByLabel("Material", { exact: true })
    .selectOption("Cooking oil");
  await expect(page.locator("output")).toHaveText("0.92");
  await page.goto("/qr");
  await expect(
    page.getByRole("img", { name: "Generated QR code" }),
  ).toHaveAttribute("src", /^data:image\/png/);
  await page.goto("/wheel");
  await page.getByRole("button", { name: "New wheel", exact: true }).click();
  await page.getByRole("button", { name: "New wheel", exact: true }).click();
  await expect(page.getByLabel("Wheel name")).toHaveCount(2);
  await page.reload();
  await expect(page.getByLabel("Wheel name")).toHaveCount(2);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.goto("/graph");
  await expect(page.getByLabel("Equation 1")).toHaveValue("sin(x)");
  await page.getByLabel("Equation 1").fill('import("bad")');
  await expect(page.getByText("Unsupported function")).toBeVisible();
  await page.goto("/reaction");
  await expect(
    page.getByRole("heading", { name: "Ready when you are." }),
  ).toBeVisible();
  await page.goto("/cps");
  await expect(
    page.getByRole("heading", { name: "Every click counts." }),
  ).toBeVisible();
  await page.goto("/wpm");
  await expect(
    page.getByRole("textbox", { name: "Typing test input" }),
  ).toBeVisible();
  await page.goto("/speech");
  await expect(
    page.getByRole("button", { name: "Start recording" }),
  ).toBeDisabled();
  await context.setOffline(false);
});
test("Notes remembers the selected older note after locking and restarting", async ({
  page,
}) => {
  await page.goto("/notes");
  await unlock(page);
  for (const name of ["First", "Second", "Newest"]) {
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByLabel("Note title", { exact: true }).fill(name);
  }
  await page.locator(".note-link").filter({ hasText: "Second" }).click();
  await page.getByRole("button", { name: "Lock Notes", exact: true }).click();
  await page.reload();
  await expect(page.getByText("Second", { exact: true })).toHaveCount(0);
  await unlock(page);
  await expect(page.getByLabel("Note title", { exact: true })).toHaveValue(
    "Second",
  );
});

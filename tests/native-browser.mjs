async function boardAction(page, group, name) {
  const target = page.getByRole("button", { name, exact: true });
  if (!(await target.isVisible()))
    await page.getByRole("button", { name: group, exact: true }).click();
  await target.click();
}
import express from "express";
import { chromium } from "@playwright/test";
import { strict as assert } from "node:assert";
const app = express();
app.use(express.static("dist-native"));
app.get("/{*path}", (req, res) =>
  res.sendFile(process.cwd() + "/dist-native/index.html"),
);
const server = app.listen(8006, "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  // Mock the JS/native boundary only. This does not test biometric hardware or Android services.
  await context.addInitScript(() => {
    window.CapacitorCustomPlatform = { name: "android" };
    window.Capacitor = {
      PluginHeaders: [
        {
          name: "PersonalOS",
          methods: [
            "unlockNotes",
            "status",
            "configure",
            "permission",
            "run",
            "logs",
            "openWeb",
            "stopAlarm",
            "notesPrivacy",
            "recordingScreen",
            "configureWebWidget",
            "pinWebWidget",
          ].map((name) => ({ name, rtype: "promise" })),
        },
        { name: "CapacitorHttp", methods: [{ name: "get", rtype: "promise" }] },
        {
          name: "App",
          methods: [
            { name: "addListener", rtype: "callback" },
            { name: "removeListener", rtype: "promise" },
          ],
        },
      ],
      nativeCallback: () => "test-listener",
      nativePromise: async (plugin, method, options) => {
        window.testNativeCalls ||= [];
        window.testNativeCalls.push({ plugin, method, options });
        if (plugin === "CapacitorHttp") {
          window.testIPRequests ||= [];
          window.testIPRequests.push(options.url);
          if (options.url.startsWith("https://ipapi.co/"))
            return {
              status: 429,
              data: "limited",
              headers: {},
              url: options.url,
            };
          return {
            status: 200,
            headers: {},
            url: options.url,
            data: JSON.stringify({
              success: true,
              ip: "8.8.8.8",
              country: "United States",
              city: "Mountain View",
              latitude: 37.4056,
              longitude: -122.0775,
              connection: { org: "GOOGLE" },
            }),
          };
        }
        if (method === "pinWebWidget") return { requested: true };
        if (method === "unlockNotes")
          return {
            key: btoa(String.fromCharCode(...new Uint8Array(32).fill(37))),
          };
        if (method === "status")
          return {
            notifications: true,
            listener: false,
            monitoring: false,
            exact: false,
            biometric: true,
          };
        if (method === "logs") return { logs: "[]" };
        return {};
      },
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const api = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/")) api.push(r.url());
  });
  await page.goto("http://127.0.0.1:8006");

  await page
    .getByRole("heading", { name: "Your tools, within reach." })
    .waitFor();
  await page
    .getByRole("button", { name: /Notes A little space/ })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Unlock Notes with biometrics", exact: true })
    .click();
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Note title", exact: true })
    .fill("Mobile note");
  await page
    .getByRole("textbox", { name: "Note body" })
    .fill("Saved without a server");
  await page.getByRole("button", { name: "Lock Notes", exact: true }).click();
  await page
    .getByRole("button", { name: "Unlock Notes with biometrics", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Note title", exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Note title", exact: true })
      .inputValue(),
    "Mobile note",
  );
  assert.equal(
    await page.getByRole("textbox", { name: "Note body" }).textContent(),
    "Saved without a server",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Unlock Notes with biometrics", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Note body" }).waitFor();
  assert.equal(
    await page.getByRole("textbox", { name: "Note body" }).textContent(),
    "Saved without a server",
  );
  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await page
    .getByRole("heading", { name: "Your tools, within reach." })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Go back", exact: true })
      .isDisabled(),
    true,
  );
  await page
    .getByRole("button", { name: /QR Generator Turn anything/ })
    .click();
  await page
    .getByRole("heading", { name: "QR Generator", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await page
    .getByRole("heading", { name: "Your tools, within reach." })
    .waitFor();
  await page.goto("http://127.0.0.1:8006/whiteboard");

  await page
    .getByRole("button", { name: "New whiteboard", exact: true })
    .click();
  await boardAction(page, "Shapes", "Add rectangle");
  await page.getByText(/1 objects ·/).waitFor();
  await page.getByRole("status").filter({ hasText: "Saved" }).waitFor();
  await page.goto("http://127.0.0.1:8006/playground");

  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page
    .frameLocator("iframe")
    .getByRole("heading", { name: "Hello, little world." })
    .waitFor();
  await page.locator("iframe").scrollIntoViewIfNeeded();
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "Say hello" })
    .click();
  await page
    .getByRole("log")
    .filter({ hasText: "Hello from your sandbox!" })
    .waitFor();
  await page.goto("http://127.0.0.1:8006/ip");

  await page
    .getByRole("button", { name: "Grab my public IP", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Lookup complete" })
    .waitFor();
  await page.getByTestId("ip-map-marker").waitFor();
  assert.deepEqual(await page.evaluate(() => window.testIPRequests), [
    "https://ipapi.co/json/",
    "https://ipwho.is/",
  ]);
  assert.equal(await page.getByRole("alert").count(), 0);
  assert.equal(api.length, 0, "Native edition made an API request");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.goto("http://127.0.0.1:8006/voice-record");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByText("0:01", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Skip name & save", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open recording Recording 1", exact: true })
    .waitFor();
  const calls = await page.evaluate(() => window.testNativeCalls);
  assert.ok(
    calls.some(
      (c) => c.method === "permission" && c.options.kind === "microphone",
    ),
  );
  assert.ok(
    calls.some((c) => c.method === "recordingScreen" && c.options.active),
  );
  assert.ok(
    calls.some((c) => c.method === "recordingScreen" && !c.options.active),
  );
  assert.equal(api.length, 0, "Native Voice Record uploaded data");
  await page.goto("http://127.0.0.1:8006/web-shortcut");
  await page.getByLabel("Website", { exact: true }).fill("youtube.com");
  await page.getByLabel("Name", { exact: true }).fill("Video");
  await page.getByRole("button", { name: "Add website", exact: true }).click();
  await page
    .getByRole("button", { name: "Customize phone widget", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Add widget to phone home screen",
      exact: true,
    })
    .click();
  await page.getByRole("status").filter({ hasText: "Confirm Add" }).waitFor();
  const widgetCalls = await page.evaluate(() => window.testNativeCalls);
  assert.ok(
    widgetCalls.some(
      (c) =>
        c.method === "configureWebWidget" &&
        JSON.parse(c.options.links).some(
          (l) => l.name === "Video" && l.url === "https://youtube.com/",
        ),
    ),
  );
  assert.ok(widgetCalls.some((c) => c.method === "pinWebWidget"));
  assert.equal(api.length, 0, "Native widget uploaded shortcut data");
  await page.screenshot({
    path: "/tmp/personal-os-android/native-mobile.png",
    fullPage: true,
  });
  console.log(
    "Standalone mobile browser: Notes-only unlock/relock (native boundary mocked), encrypted reload persistence, zero API requests, Back navigation, whiteboard editing, Playground execution, native HTTP fallback fixture/map, real fake-mic encoding/local saving with microphone/screen bridge calls, widget configuration/pin bridge calls, and mobile layout passed. This is not Android hardware/service verification.",
  );
} finally {
  await browser.close();
  server.close();
}

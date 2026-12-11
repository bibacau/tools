async function boardAction(page, group, name) {
  const target = page.getByRole("button", { name, exact: true });
  if (!(await target.isVisible()))
    await page.getByRole("button", { name: group, exact: true }).click();
  await target.click();
}
/** Capture every app route in an isolated browser profile; never touches real user records. */
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
const base = process.env.REVIEW_BASE_URL || "http://127.0.0.1:8002";
const out = path.resolve("site/theme-review");
const ids = [
  ...(await readFile("src/catalog.ts", "utf8")).matchAll(/id:\s*"([^"]+)"/g),
].map((m) => m[1]);
const routes = [
  "dashboard",
  "all",
  "favorites",
  "history",
  "settings",
  "automation",
  "web",
  ...ids,
  "race",
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const only = process.env.REVIEW_ONLY;
const entries = only
  ? JSON.parse(await readFile(path.join(out, "report.json"), "utf8")).entries
  : [];
let activeErrors = [];
function html(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
}
async function metrics(page) {
  return page.evaluate((width) => {
    const rgba = (s) => {
      const m = s.match(/[\d.]+/g);
      return m ? m.map(Number) : [0, 0, 0, 0];
    };
    const composite = (a, b) => {
      const alpha = a[3] ?? 1;
      return [0, 1, 2].map((i) => a[i] * alpha + b[i] * (1 - alpha));
    };
    const lum = (c) =>
      c
        .map((v) => {
          v /= 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        })
        .reduce((v, x, i) => v + x * [0.2126, 0.7152, 0.0722][i], 0);
    const low = [];
    for (const el of document.querySelectorAll(
      "main *, .guest-race *, .mobile-bottom-nav *",
    )) {
      if (
        el.children.length ||
        !el.textContent?.trim() ||
        ["OPTION", "SCRIPT", "STYLE"].includes(el.tagName) ||
        el.closest('svg,[disabled],[aria-hidden="true"]')
      )
        continue;
      const rect = el.getBoundingClientRect(),
        s = getComputedStyle(el);
      if (
        !rect.width ||
        !rect.height ||
        s.visibility === "hidden" ||
        Number(s.opacity) < 0.8
      )
        continue;
      const layers = [];
      for (let p = el; p; p = p.parentElement)
        layers.push(rgba(getComputedStyle(p).backgroundColor));
      let bg = [255, 249, 232];
      for (const color of layers.reverse()) bg = composite(color, bg);
      const fg = composite(rgba(s.color), bg),
        a = lum(fg),
        b = lum(bg),
        ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const large =
        parseFloat(s.fontSize) >= 24 ||
        (parseFloat(s.fontSize) >= 18.66 && parseInt(s.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5) - 0.05)
        low.push({
          text: el.textContent.trim().slice(0, 65),
          ratio: Math.round(ratio * 100) / 100,
          selector: el.tagName.toLowerCase() + "." + el.className,
          color: s.color,
        });
    }
    const overflow = [...document.querySelectorAll("main *")]
      .filter((el) => {
        const r = el.getBoundingClientRect(),
          s = getComputedStyle(el);
        return (
          r.width &&
          r.right > width + 2 &&
          s.position !== "fixed" &&
          !el.closest(".cm-scroller,.preview-scroll,.typing-passage")
        );
      })
      .slice(0, 12)
      .map((el) => el.tagName + "." + el.className);
    return {
      theme: document.documentElement.dataset.theme,
      width,
      layoutViewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      overflow,
      lowContrast: low.slice(0, 35),
      brokenImages: [...document.images]
        .filter((i) => i.complete && !i.naturalWidth)
        .map((i) => i.src),
    };
  }, page.viewportSize().width);
}
async function capture(page, device, id, label = id) {
  if (only && id !== only) return;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () =>
      !Array.from(document.querySelectorAll("main .panel")).some((el) =>
        /^(Opening|Loading|Preparing)[^\n]*…$/.test(el.innerText.trim()),
      ),
  );
  const m = await metrics(page);
  const dir = path.join(out, "screenshots", device);
  await mkdir(dir, { recursive: true });
  await page.screenshot({
    path: path.join(dir, id + ".png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.screenshot({
    path: path.join(dir, id + "-viewport.png"),
    fullPage: false,
    animations: "disabled",
  });
  const entry = {
    id,
    label,
    device,
    path: `screenshots/${device}/${id}.png`,
    viewport: `screenshots/${device}/${id}-viewport.png`,
    ...m,
    errors: [...activeErrors],
  };
  const existing = entries.findIndex((e) => e.device === device && e.id === id);
  if (existing >= 0) entries[existing] = entry;
  else entries.push(entry);
  await writeFile(
    "/tmp/picnic-review-progress.json",
    JSON.stringify(entries, null, 2),
  );
  console.log(
    device,
    id,
    "width",
    m.documentWidth + "/" + m.width,
    "contrast flags",
    m.lowContrast.length,
    "errors",
    activeErrors.length,
  );
}
try {
  for (const [device, size] of [
    ["desktop", { width: 1440, height: 1000 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({
      viewport: size,
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      hasTouch: device === "mobile",
      isMobile: device === "mobile",
    });
    await context.route("https://**/*", (route) => route.abort());
    const page = await context.newPage();
    page.on("pageerror", (e) => activeErrors.push(e.message));
    for (const id of routes) {
      if (only && id !== only) continue;
      activeErrors = [];
      await page.goto(base + (id === "dashboard" ? "/" : "/" + id), {
        waitUntil: "networkidle",
      });
      await page.locator(id === "race" ? ".guest-race" : ".content").waitFor();
      await capture(page, device, id);
    }
    // Meaningful tool states, not only empty landing panels.
    await page.goto(base + "/automation");
    await page
      .getByRole("button", { name: "Create automation", exact: true })
      .click();
    await page.getByLabel("Rule name").fill("A gentle charging reminder");
    await page
      .getByRole("combobox", { name: "Trigger", exact: true })
      .selectOption("battery");
    await capture(page, device, "automation-editor", "Automation editor");
    await page.getByRole("button", { name: "Save rule", exact: true }).click();
    await capture(page, device, "automation-saved", "Saved automation");
    await page.goto(base + "/notes");
    await page
      .getByLabel("Create Notes passphrase")
      .fill("Picnic screenshot sample only");
    await page
      .getByRole("button", { name: "Unlock Notes", exact: true })
      .click();
    await page.getByRole("button", { name: "New note", exact: true }).click();
    await page
      .getByLabel("Note title", { exact: true })
      .fill("A little space for Sunday");
    await page
      .getByRole("textbox", { name: "Note body" })
      .fill(
        "Bring a notebook, make something small, and leave time for a walk.\nThis is synthetic screenshot content.",
      );
    await capture(
      page,
      device,
      "notes-editor",
      "Unlocked Notes editor (synthetic data)",
    );
    await page.goto(base + "/whiteboard");
    await page
      .getByRole("button", { name: "New whiteboard", exact: true })
      .click();
    await boardAction(page, "Shapes", "Add rectangle");
    await boardAction(page, "Shapes", "Add circle");
    await page.getByRole("status").filter({ hasText: "Saved" }).waitFor();
    await capture(page, device, "whiteboard-editor", "Whiteboard with shapes");
    await page.goto(base + "/playground");
    await page
      .getByRole("button", { name: "New project", exact: true })
      .click();
    await page
      .frameLocator("iframe")
      .getByRole("heading", { name: "Hello, little world." })
      .waitFor();
    await page
      .getByRole("button", { name: "Format HTML", exact: true })
      .click();
    await page.locator("iframe").scrollIntoViewIfNeeded();
    await page
      .frameLocator("iframe")
      .getByRole("heading", { name: "Hello, little world." })
      .waitFor();
    await capture(
      page,
      device,
      "playground-editor",
      "Working code editor and sandboxed preview",
    );
    await page.goto(base + "/wheel");
    await page.getByRole("button", { name: "New wheel", exact: true }).click();
    await capture(page, device, "wheel-editor", "Editable wheel");
    await page.goto(base + "/web-shortcut");
    await page.getByLabel("Website", { exact: true }).fill("youtube.com");
    await page.getByLabel("Name", { exact: true }).fill("YouTube");
    await page.getByLabel("Folder", { exact: true }).fill("Just for fun");
    await page
      .getByRole("button", { name: "Add website", exact: true })
      .click();
    await capture(page, device, "shortcuts-saved", "Saved Web Shortcut");
    await page.goto(base + "/web");
    await capture(page, device, "web-saved", "Web with saved shortcut");
    await page.goto(base + "/url-cleaner");
    await page
      .getByRole("textbox", { name: /URLs/i })
      .fill(
        "https://example.com/picnic?utm_source=newsletter&topic=ideas#weekend",
      );
    await page.locator(".url-result").waitFor();
    await capture(page, device, "url-results", "URL Cleaner results");
    await page.goto(base + "/image-converter");
    const sample = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 120;
        c.height = 70;
        const x = c.getContext("2d");
        x.fillStyle = "#41634c";
        x.fillRect(0, 0, 60, 70);
        x.fillStyle = "#b84f39";
        x.fillRect(60, 0, 60, 35);
        return c.toDataURL().split(",")[1];
      }),
      "base64",
    );
    await page.getByLabel("Choose images").setInputFiles({
      name: "sample-swatch.png",
      mimeType: "image/png",
      buffer: sample,
    });
    await page
      .getByRole("button", { name: "Convert images", exact: true })
      .click();
    await page.getByAltText("Result sample-swatch.png").waitFor();
    await capture(
      page,
      device,
      "image-results",
      "Converted image with transparency",
    );
    await page.goto(base + "/mp4-mp3");
    await page.getByLabel("MP4 video").setInputFiles("tests/fixtures/tone.mp4");
    await page
      .getByRole("button", { name: "Convert to MP3", exact: true })
      .click();
    await page
      .getByRole("button", { name: /Download MP3/ })
      .waitFor({ timeout: 60000 });
    await capture(page, device, "mp3-result", "Real MP3 conversion result");
    await page.goto(base + "/ip");
    await page
      .getByRole("button", { name: "Search another IP", exact: true })
      .click();
    await page.getByLabel("IPv4 or IPv6 address").fill("192.168.1.1");
    await page.getByRole("button", { name: "Look up IP", exact: true }).click();
    await capture(
      page,
      device,
      "ip-local-result",
      "Local IP facts (no external lookup)",
    );
    await page.goto(base + "/");
    if (device === "mobile") {
      await page
        .getByRole("button", { name: "Open navigation", exact: true })
        .click();
      await capture(
        page,
        device,
        "navigation-drawer",
        "Mobile navigation drawer",
      );
      await page
        .getByRole("button", { name: "Close menu", exact: true })
        .click();
    }
    await page.getByRole("button", { name: /Quick search/ }).click();
    await capture(page, device, "search-palette", "Keyboard search palette");
    await context.close();
  }
  // Generated design references are shown separately from the actual screenshots.
  const conceptDir = path.join(out, "concepts");
  await mkdir(conceptDir, { recursive: true });
  const concepts = [
    "01-dashboard",
    "02-tool-workspace",
    "03-automation",
    "04-notes-web",
  ];
  for (const name of concepts)
    await copyFile(
      `docs/theme-concepts/sunday-picnic/${name}.png`,
      path.join(conceptDir, name + ".png"),
    );
  await copyFile(
    "public/themes/sunday-picnic/picnic-art.png",
    path.join(conceptDir, "05-picnic-art.png"),
  );
  concepts.push("05-picnic-art");
  const style = `body{margin:0;background:#fff9e8;color:#263e35;font:16px/1.5 system-ui}header,main{max-width:1440px;margin:auto;padding:24px}h1,h2{font-family:Georgia,serif}a{color:#99422f}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px}.card{background:#fffdf6;border:1px solid #bdc7aa;border-radius:12px;padding:14px}.card img{width:100%;height:320px;object-fit:contain;object-position:top;background:#eaf0df}.card small{display:block}.devices{display:flex;gap:16px;flex-wrap:wrap}.badge{color:#365d42}.warn{color:#9c3f2c}nav{position:sticky;top:0;background:#fff9e8;padding:12px 24px;border-bottom:1px solid #bdc7aa}nav a{margin-right:24px}`;
  await writeFile(
    path.join(out, "report.json"),
    JSON.stringify(
      {
        theme: "Sunday Picnic",
        generatedAt: new Date().toISOString(),
        syntheticData: true,
        entries,
      },
      null,
      2,
    ),
  );
  await writeFile(
    path.join(out, "index.html"),
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tools — every-page visual review</title><style>${style}</style><header><a href="../">← Download Tools</a><h1>Tools, refreshed.</h1><p>Current Tools app screenshots, plus the five earlier theme references. Reference images were made before the app rename. Desktop 1440px and mobile 390px. All sample notes, rules and links are synthetic. No private user data was used.</p><p><a href="report.json">Raw automated measurements</a> · <a href="https://github.com/bibacau/tools/blob/main/docs/SKETCHBOOK-WEB-GARDEN.md">Review notes are in the source repository</a></p></header><nav><a href="#concepts">5 concept images</a><a href="#desktop">Desktop</a><a href="#mobile">Mobile</a></nav><main><section id="concepts"><h2>Design references — generated images, not app screenshots</h2><div class="grid">${concepts.map((n) => `<article class="card"><h3>${n.slice(3).replaceAll("-", " ")}</h3><a href="concepts/${n}.png"><img loading="lazy" src="concepts/${n}.png" alt="Generated ${n} design reference"></a></article>`).join("")}</div></section>${[
      "desktop",
      "mobile",
    ]
      .map(
        (device) =>
          `<section id="${device}"><h2>${device} · ${entries.filter((e) => e.device === device).length} screens</h2><div class="grid">${entries
            .filter((e) => e.device === device)
            .map(
              (e) =>
                `<article class="card"><h3>${html(e.label)}</h3><a href="${e.path}"><img loading="lazy" src="${e.viewport}" alt="Actual ${html(e.label)} ${device} screenshot"></a><small>Width ${e.documentWidth}/${e.width} · ${e.errors.length} runtime errors · ${e.lowContrast.length} contrast flags</small><a href="${e.path}">Open full-page screenshot</a></article>`,
            )
            .join("")}</div></section>`,
      )
      .join("")}</main></html>`,
  );
  // Compact overview sheets for inspecting every route without substituting a mockup.
  for (const device of ["desktop", "mobile"]) {
    const group = entries.filter((e) => e.device === device);
    for (let i = 0; i < group.length; i += 6) {
      const sheet = await browser.newPage({
        viewport: {
          width: device === "mobile" ? 1230 : 1800,
          height: device === "mobile" ? 1850 : 1100,
        },
      });
      const cards = await Promise.all(
        group
          .slice(i, i + 6)
          .map(
            async (e) =>
              `<article><h2>${html(e.label)}</h2><img src="data:image/png;base64,${(await readFile(path.join(out, e.viewport))).toString("base64")}"></article>`,
          ),
      );
      await sheet.setContent(
        `<style>body{margin:12px;background:#ddd;font:14px system-ui}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}article{background:#fff;padding:6px;min-width:0}h2{font-size:14px;margin:4px}img{width:100%;display:block}</style><div class="grid">${cards.join("")}</div>`,
      );
      await sheet.screenshot({
        path: path.join(out, `${device}-overview-${i / 6 + 1}.png`),
        fullPage: true,
      });
      await sheet.close();
    }
  }
  const failures = entries.filter(
    (e) =>
      e.documentWidth > e.width + 1 ||
      e.overflow.length ||
      e.lowContrast.length ||
      e.errors.length ||
      e.brokenImages.length ||
      e.theme !== "sunday-picnic",
  );
  console.log(
    JSON.stringify(
      {
        screenshots: entries.length,
        routeCount: routes.length,
        failures: failures.map((e) => ({ device: e.device, id: e.id, ...e })),
        contrastFlags: entries
          .filter((e) => e.lowContrast.length)
          .map((e) => ({ device: e.device, id: e.id, flags: e.lowContrast })),
      },
      null,
      2,
    ),
  );
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}

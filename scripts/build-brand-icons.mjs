/** Reproducible platform assets compiled from the scalable brand icon, not hand-resized PNGs. */
import { chromium } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const svg = await readFile("public/icon.svg", "utf8");
const foreground = svg.replace(
  /<rect width="108" height="108" rx="24" fill="#263e35"\/>/,
  "",
);
const square = svg.replace('rx="24"', 'rx="0"');
const round = svg.replace(
  '<rect width="108" height="108" rx="24" fill="#263e35"/>',
  '<circle cx="54" cy="54" r="54" fill="#263e35"/>',
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  async function render(file, size, source = svg) {
    const encoded = await page.evaluate(
      async ({ source, size }) => {
        const img = new Image();
        img.src = "data:image/svg+xml;base64," + btoa(source);
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, size, size);
        return c.toDataURL("image/png").split(",")[1];
      },
      { source, size },
    );
    await writeFile(file, Buffer.from(encoded, "base64"));
  }
  await render("public/icon-192.png", 192);
  await render("public/icon-512.png", 512);
  await render("public/icon-maskable-512.png", 512, square);
  await render("site/assets/icon.png", 192);
  for (const [dpi, pixels, fg] of [
    ["mdpi", 48, 108],
    ["hdpi", 72, 162],
    ["xhdpi", 96, 216],
    ["xxhdpi", 144, 324],
    ["xxxhdpi", 192, 432],
  ]) {
    const root = `android/app/src/main/res/mipmap-${dpi}`;
    await mkdir(root, { recursive: true });
    await render(root + "/ic_launcher.png", pixels);
    await render(root + "/ic_launcher_round.png", pixels, round);
    await render(root + "/ic_launcher_foreground.png", fg, foreground);
  }
  console.log(
    "Tools brand assets compiled: PWA, maskable, website and five Android densities.",
  );
} finally {
  await browser.close();
}

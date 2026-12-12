import groups from "./shortcut-symbols.json";
import { normalizeWebsite } from "./web-utils";
export const widgetDefaults = {
  theme: "garden",
  title: "Little web garden",
  columns: 0,
  labels: true,
};
export function widgetLayout(width: number, height: number, preferred = 0) {
  const fit = Math.max(2, Math.min(8, Math.floor((width - 16) / 44)));
  const auto = width >= 250 && width < 370 ? 6 : fit;
  const columns =
    preferred > 0
      ? Math.min(Math.max(2, preferred), Math.max(fit, auto))
      : auto;
  const rows = Math.max(1, Math.min(3, Math.floor((height - 36) / 72)));
  return { columns, rows, capacity: columns * rows };
}
export const webIcons = Object.values(groups).flatMap((group) =>
  Object.keys(group),
);
export function fitRows(
  width: number,
  height: number,
  columns: number,
  rows: number,
  count: number,
) {
  const shown = Math.min(count, columns * rows);
  let best = 0,
    used = 1;
  for (let r = 1; r <= Math.min(rows, shown); r++) {
    const cols = Math.ceil(shown / r);
    if (cols > columns) continue;
    const side = Math.min(
      Math.floor((width - 16) / cols),
      Math.floor((height - 54) / r),
    );
    if (side > best) {
      best = side;
      used = r;
    }
  }
  return Array.from(
    { length: used },
    (_, i) => Math.floor(shown / used) + (i < shown % used ? 1 : 0),
  );
}
export function websiteIcon(url: string, chosen = "auto") {
  if (chosen !== "auto" && webIcons.includes(chosen)) return chosen;
  const host = new URL(normalizeWebsite(url)).hostname;
  return /youtube|vimeo/.test(host)
    ? "play"
    : /spotify|music/.test(host)
      ? "music"
      : /mail|outlook/.test(host)
        ? "mail"
        : /github|code/.test(host)
          ? "code"
          : /maps/.test(host)
            ? "map"
            : /wikipedia|read|book/.test(host)
              ? "book"
              : "globe";
}

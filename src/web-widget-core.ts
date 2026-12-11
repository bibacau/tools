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
export const webIcons = [
  "auto",
  "play",
  "music",
  "book",
  "mail",
  "map",
  "code",
  "heart",
  "chat",
  "globe",
];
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

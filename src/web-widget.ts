import * as store from "./store";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
import { normalizeWebsite } from "./web-utils";
import { widgetDefaults, websiteIcon } from "./web-widget-core";
export { widgetLayout, websiteIcon, webIcons } from "./web-widget-core";
export function widgetSettings() {
  return { ...widgetDefaults, ...store.get("web-widget-settings") };
}
export function widgetLinks() {
  return store
    .list("web-shortcut")
    .filter((r) => r.data.widget !== false)
    .sort((a, b) => (a.data.order || 0) - (b.data.order || 0))
    .flatMap((r) => {
      try {
        return [
          {
            id: r.id,
            name: String(r.data.name || "Website").slice(0, 60),
            url: normalizeWebsite(r.data.url),
            icon: websiteIcon(r.data.url, r.data.icon),
          },
        ];
      } catch {
        return [];
      }
    })
    .slice(0, 24);
}
export let widgetSyncError = "";
export async function syncWebWidget() {
  if (!nativeApp) return;
  try {
    await PersonalOS.configureWebWidget({
      links: JSON.stringify(widgetLinks()),
      settings: JSON.stringify(widgetSettings()),
    });
    widgetSyncError = "";
  } catch (e) {
    widgetSyncError = (e as Error).message;
    throw e;
  }
}
export function startWebWidget() {
  if (!nativeApp) return () => {};
  let stamp = "",
    timer: ReturnType<typeof setTimeout>;
  const update = () => {
    const next = JSON.stringify([widgetLinks(), widgetSettings()]);
    if (next === stamp) return;
    stamp = next;
    clearTimeout(timer);
    timer = setTimeout(() => void syncWebWidget().catch(() => {}), 150);
  };
  update();
  const off = store.subscribe(update);
  return () => {
    off();
    clearTimeout(timer);
  };
}

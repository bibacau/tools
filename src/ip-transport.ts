import { CapacitorHttp } from "@capacitor/core";
import { nativeApp } from "./platform";

/** Native HTTP runs on THIS Android device, never on the Tools server. */
export async function nativeIPRequest(url: string, signal?: AbortSignal) {
  if (!/^https:\/\/(ipapi\.co|ipwho\.is)\//.test(url))
    throw Error("Unsupported IP provider.");
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
  const response = await CapacitorHttp.get({
    url,
    connectTimeout: 10000,
    readTimeout: 10000,
    responseType: "text",
    disableRedirects: true,
    headers: { Accept: "application/json" },
  });
  // Capacitor HTTP has no cancel API. Ignore its result after cancellation and never start fallback.
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
  if (response.status < 200 || response.status >= 300)
    throw Error(
      response.status === 429
        ? "rate-limiting requests (HTTP 429); wait before retrying"
        : `HTTP ${response.status}`,
    );
  const text =
    typeof response.data === "string"
      ? response.data
      : JSON.stringify(response.data);
  if (text.length > 1048576) throw Error("oversized response");
  try {
    return JSON.parse(text);
  } catch {
    throw Error("invalid JSON");
  }
}
export { nativeApp };

import { afterEach, it, expect, vi } from "vitest";
import { lookupIP } from "../src/network-client";
import { nativeIPRequest } from "../src/ip-transport";
import { CapacitorHttp } from "@capacitor/core";
vi.mock("@capacitor/core", () => ({ CapacitorHttp: { get: vi.fn() } }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("falls back after browser/CORS failure, normalizes provider fields and keeps requests device-side", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          ip: "8.8.8.8",
          country: "US",
          latitude: 10,
          longitude: 20,
          timezone: { id: "Asia/Kuala_Lumpur" },
          connection: { asn: 15169, org: "Example" },
        }),
      ),
    );
  vi.stubGlobal("fetch", fetch);
  const value = await lookupIP("");
  expect(fetch.mock.calls.map((c) => c[0])).toEqual([
    "https://ipapi.co/json/",
    "https://ipwho.is/",
  ]);
  expect(value.provider).toBe("ipwho.is");
  expect(value.location).toEqual({ latitude: 10, longitude: 20 });
  expect(value.fields).toContainEqual(["Timezone", "Asia/Kuala_Lumpur"]);
  expect(value.accuracyRadiusKm).toBeNull();
});
it("reports both provider failures including rate limits and invalid data", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("rate limit", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, message: "Reserved range" }),
        ),
      ),
  );
  await expect(lookupIP("")).rejects.toThrow(
    /ipapi.co:.*rate-limiting.*ipwho.is: Reserved range/,
  );
});
it("does not start fallback after cancellation", async () => {
  const abort = new AbortController();
  const fetch = vi.fn().mockImplementation(async () => {
    abort.abort();
    throw new TypeError("cancel");
  });
  vi.stubGlobal("fetch", fetch);
  await expect(lookupIP("", abort.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("uses native HTTPS directly with bounded timeouts and no Tools server endpoint", async () => {
  vi.mocked(CapacitorHttp.get).mockResolvedValue({
    status: 200,
    data: '{"ip":"8.8.8.8"}',
    headers: {},
    url: "https://ipapi.co/json/",
  });
  expect(await nativeIPRequest("https://ipapi.co/json/")).toEqual({
    ip: "8.8.8.8",
  });
  expect(CapacitorHttp.get).toHaveBeenCalledWith(
    expect.objectContaining({
      connectTimeout: 10000,
      readTimeout: 10000,
      disableRedirects: true,
      responseType: "text",
    }),
  );
  await expect(nativeIPRequest("https://example.com/private")).rejects.toThrow(
    "Unsupported",
  );
});
it("ignores native results after cancel and reports native HTTP errors", async () => {
  const abort = new AbortController();
  vi.mocked(CapacitorHttp.get).mockImplementation(async () => {
    abort.abort();
    return { status: 200, data: "{}", headers: {}, url: "" };
  });
  await expect(
    nativeIPRequest("https://ipwho.is/", abort.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  vi.mocked(CapacitorHttp.get).mockResolvedValue({
    status: 429,
    data: "{}",
    headers: {},
    url: "",
  });
  await expect(nativeIPRequest("https://ipwho.is/")).rejects.toThrow(
    "HTTP 429",
  );
});

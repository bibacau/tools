import { afterEach, describe, it, expect, vi } from "vitest";
import {
  ipFacts,
  normaliseIpLocation,
  median,
  httpJitter,
  throughputMbps,
} from "../src/network-core";
import { lookupIP, runSpeedTest } from "../src/network-client";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("IP address analysis", () => {
  it("normalizes IPv6 and mapped IPv4 without losing numeric precision", () => {
    expect(ipFacts("2001:0DB8:0000:0000:0000:0000:0000:0001")).toMatchObject({
      canonical: "2001:db8::1",
      category: "Documentation",
      version: 6,
    });
    expect(ipFacts("::ffff:192.168.1.1")).toMatchObject({
      ipv4Mapped: true,
      lookupAddress: "192.168.1.1",
      isPublic: false,
      category: "Private",
    });
    expect(ipFacts("ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff").integer).toBe(
      ((1n << 128n) - 1n).toString(),
    );
    expect(ipFacts("::ffff:8.8.8.8").isPublic).toBe(true);
  });
  it("distinguishes private, documentation, shared and public address ranges", () => {
    for (const ip of [
      "10.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "127.0.0.1",
      "169.254.1.1",
      "100.64.0.1",
      "198.51.100.1",
      "224.0.0.1",
      "::1",
      "fc00::1",
      "fe80::1",
      "3fff::1",
    ])
      expect(ipFacts(ip).isPublic, ip).toBe(false);
    for (const ip of [
      "8.8.8.8",
      "172.32.0.1",
      "192.0.0.9",
      "192.0.0.10",
      "2001:4860:4860::8888",
    ])
      expect(ipFacts(ip).isPublic, ip).toBe(true);
  });
  it("rejects ambiguous, malformed and URL inputs", () => {
    for (const ip of [
      "1.2.3.999",
      "01.2.3.4",
      "2001:::1",
      "1:2:3:4:5:6:7",
      "a:b:c:d:e:f:g:1",
      "https://8.8.8.8",
      "8.8.8.8/24",
      "::ffff:999.1.1.1",
      "fe80::1%eth0",
      "",
    ])
      expect(() => ipFacts(ip), ip).toThrow();
  });
  it("round trips deterministic IPv4 and compressed IPv6 addresses", () => {
    for (let i = 0; i < 200; i++) {
      const n = (i * 2654435761) >>> 0,
        ip = [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
      expect(ipFacts(ip).integer).toBe(String(n));
      const text = "2001:0:0:" + (i % 65536).toString(16) + ":0:0:1:1";
      expect(ipFacts(ipFacts(text).canonical).integer).toBe(
        ipFacts(text).integer,
      );
    }
  });
  it("does not invent coordinates, an error radius or a confidence percentage", () => {
    const address = ipFacts("8.8.8.8");
    expect(
      normaliseIpLocation(address, { latitude: null, longitude: null })
        .location,
    ).toBeNull();
    expect(
      normaliseIpLocation(address, { latitude: "", longitude: 12 }).location,
    ).toBeNull();
    expect(
      normaliseIpLocation(address, { latitude: 91, longitude: 12 }).location,
    ).toBeNull();
    expect(
      normaliseIpLocation(address, { latitude: 0, longitude: 0 }),
    ).toMatchObject({
      location: { latitude: 0, longitude: 0 },
      accuracyRadiusKm: null,
      errorPercentage: null,
    });
  });
  it("keeps invalid and special-use lookups off external services", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(lookupIP("invalid")).rejects.toThrow("valid IPv4");
    expect(await lookupIP("192.168.1.1")).toMatchObject({
      provider: null,
      location: null,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("checks that provider results match the requested IP and handles API failures", async () => {
    const fetch = vi
      .fn()
      .mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ip: "1.1.1.1" }))));
    vi.stubGlobal("fetch", fetch);
    await expect(lookupIP("8.8.8.8")).rejects.toThrow("different address");
    fetch.mockImplementation(() => Promise.resolve(new Response("limited", { status: 429 })));
    await expect(lookupIP("8.8.8.8")).rejects.toThrow("rate-limiting");
    fetch.mockImplementation(() => Promise.resolve(new Response("not JSON")));
    await expect(lookupIP("8.8.8.8")).rejects.toThrow("invalid JSON");
  });
});
describe("real-transfer speed test", () => {
  it("calculates payload throughput, median latency and HTTP timing variation", () => {
    expect(throughputMbps(1250000, 1000)).toBe(10);
    expect(throughputMbps(12, 0)).toBeNull();
    expect(throughputMbps(-1, 100)).toBeNull();
    expect(median([9, 1, 5])).toBe(5);
    expect(median([4, 2])).toBe(3);
    expect(median([])).toBeNull();
    expect(httpJitter([10, 14, 8])).toBe(5);
  });
  it("uses actual response sizes and only public endpoints, with bounded generated uploads", async () => {
    let clock = 0;
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    const urls: string[] = [],
      uploads: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        const url = new URL(input);
        urls.push(input);
        clock += 20;
        expect(init.credentials).toBe("omit");
        expect(init.cache).toBe("no-store");
        if (init.method === "POST") {
          expect(init.body).toBeInstanceOf(ArrayBuffer);
          uploads.push((init.body as ArrayBuffer).byteLength);
          return new Response("");
        }
        return new Response(
          new Uint8Array(Number(url.searchParams.get("bytes"))),
        );
      }),
    );
    const result = await runSpeedTest();
    expect(result.latencyMs).toBe(20);
    expect(result.jitterMs).toBe(0);
    expect(result.downloadMbps).toBeGreaterThan(0);
    expect(result.uploadMbps).toBeGreaterThan(0);
    expect(result.bytesTransferred).toBeLessThan(40 * 1024 * 1024);
    expect(urls).toHaveLength(14);
    expect(
      urls.every((u) => u.startsWith("https://speed.cloudflare.com/")),
    ).toBe(true);
    expect(uploads).toHaveLength(3);
    expect(Math.max(...uploads)).toBeLessThanOrEqual(8 * 1024 * 1024);
  });
  it("rejects truncated payloads rather than reporting fabricated speed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(2))),
    );
    await expect(runSpeedTest()).rejects.toThrow("more data than requested");
  });
  it("cancels an in-flight network request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url, init) =>
          new Promise((_resolve, reject) =>
            init.signal.addEventListener("abort", () =>
              reject(new DOMException("Cancelled", "AbortError")),
            ),
          ),
      ),
    );
    const controller = new AbortController(),
      result = runSpeedTest({ signal: controller.signal });
    const assertion = expect(result).rejects.toMatchObject({
      name: "AbortError",
    });
    controller.abort();
    await assertion;
  });
});

import { nativeIPRequest, nativeApp } from "./ip-transport";
import {
  ipFacts,
  localLookup,
  normaliseIpLocation,
  median,
  httpJitter,
  throughputMbps,
} from "./network-core";

async function publicRequest<T>(
  url: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
  consume: (r: Response) => Promise<T>,
) {
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
  const controller = new AbortController(),
    abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 20000);
  try {
    const start = performance.now();
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok)
      throw Error(
        response.status === 429
          ? "The public service is rate-limiting requests. Wait and try again."
          : "The public service returned HTTP " + response.status + ".",
      );
    const value = await consume(response);
    return { value, milliseconds: performance.now() - start };
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    if (timedOut)
      throw Error(
        "The public service timed out. Check your connection and try again.",
      );
    if (error instanceof TypeError)
      throw Error(
        "The public service is unreachable or blocked. Check your connection and try again.",
      );
    throw error;
  } finally {
    clearTimeout(timer);
    controller.abort();
    signal?.removeEventListener("abort", abort);
  }
}

export async function lookupIP(input: string, signal?: AbortSignal) {
  const entered = input.trim() ? ipFacts(input) : null;
  if (entered && !entered.isPublic) return localLookup(entered);
  const errors: string[] = [];
  for (const provider of ["ipapi.co", "ipwho.is"] as const) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const target = entered
      ? encodeURIComponent(entered.lookupAddress) + "/"
      : "";
    const url =
      provider === "ipapi.co"
        ? "https://ipapi.co/" + target + "json/"
        : "https://ipwho.is/" + target;
    try {
      const value = nativeApp
        ? await nativeIPRequest(url, signal)
        : (
            await publicRequest(url, {}, signal, async (response) => {
              const text = await response.text();
              if (text.length > 1048576) throw Error("oversized response");
              try {
                return JSON.parse(text);
              } catch {
                throw Error("invalid JSON");
              }
            })
          ).value;
      if (value?.error || value?.success === false)
        throw Error(
          typeof (value.reason || value.message) === "string"
            ? String(value.reason || value.message).slice(0, 200)
            : "provider rejected the lookup",
        );
      if (typeof value?.ip !== "string")
        throw Error("provider did not return an IP address");
      const observed = ipFacts(value.ip);
      if (!observed.isPublic)
        throw Error("provider did not return a public IP address");
      if (entered && observed.lookupAddress !== entered.lookupAddress)
        throw Error("provider returned a different address");
      const payload =
        provider === "ipwho.is"
          ? {
              ...value,
              country_name: value.country,
              timezone: value.timezone?.id,
              utc_offset: value.timezone?.utc,
              asn: value.connection?.asn,
              org: value.connection?.org || value.connection?.isp,
            }
          : value;
      const result = normaliseIpLocation(
        entered || observed,
        payload,
        Date.now(),
        provider,
      );
      result.raw = value;
      return result;
    } catch (e) {
      if (signal?.aborted || (e as Error).name === "AbortError") throw e;
      errors.push(provider + ": " + (e as Error).message);
    }
  }
  throw Error(
    "Both IP providers failed. " +
      errors.join(" · ") +
      (nativeApp
        ? " · Requests ran directly on this Android device. Check internet, VPN/ad-blocker/private DNS, and provider availability. No server proxy was used."
        : " · Browser requests can be blocked by CORS or site security policy as well as your network. Check internet, VPN/ad-blocker and retry. No server proxy was used."),
  );
}

export type SpeedProgress = {
  phase: string;
  completed: number;
  total: number;
  bytesTransferred: number;
};
export type SpeedSample = { bytes: number; milliseconds: number };
export type SpeedResult = {
  provider: string;
  checkedAt: number;
  durationMs: number;
  latencyMs: number | null;
  jitterMs: number | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
  bytesTransferred: number;
  samples: {
    latency: number[];
    download: SpeedSample[];
    upload: SpeedSample[];
  };
};
export async function runSpeedTest({
  signal,
  onProgress = () => {},
}: {
  signal?: AbortSignal;
  onProgress?: (p: SpeedProgress) => void;
} = {}): Promise<SpeedResult> {
  const base = "https://speed.cloudflare.com/",
    started = performance.now();
  const latencies: number[] = [],
    download: SpeedSample[] = [],
    upload: SpeedSample[] = [];
  let bytesTransferred = 0,
    completed = 0,
    lastNotice = 0;
  const report = (phase: string, force = false) => {
    const now = performance.now();
    if (force || now - lastNotice >= 100) {
      lastNotice = now;
      onProgress({ phase, completed, total: 14, bytesTransferred });
    }
  };
  const read = async (response: Response, expected: number, phase: string) => {
    let size = 0;
    if (response.body) {
      const reader = response.body.getReader();
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          bytesTransferred += chunk.value.byteLength;
          if (size > expected)
            throw Error("The test server returned more data than requested.");
          report(phase);
        }
      } finally {
        reader.releaseLock();
      }
    } else {
      size = (await response.arrayBuffer()).byteLength;
      bytesTransferred += size;
    }
    if (size !== expected)
      throw Error("The test server returned an unexpected payload size.");
    return size;
  };
  const down = (size: number, phase: string) =>
    publicRequest(
      base +
        "__down?bytes=" +
        size +
        "&nonce=" +
        crypto.getRandomValues(new Uint32Array(1))[0],
      {},
      signal,
      (r) => read(r, size, phase),
    );
  report("Warming up", true);
  await down(1, "Warming up");
  completed++;
  report("Latency", true);
  for (let i = 0; i < 7; i++) {
    const sample = await down(1, "Latency");
    latencies.push(sample.milliseconds);
    completed++;
    report("Latency", true);
  }
  for (const phase of ["Download", "Upload"]) {
    let size = 256 * 1024;
    for (let i = 0; i < 3; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      report(phase, true);
      let sample: { value: number; milliseconds: number };
      if (phase === "Download") sample = await down(size, phase);
      else {
        const body = new Uint8Array(size);
        for (let p = 0; p < body.length; p += 65536)
          crypto.getRandomValues(
            body.subarray(p, Math.min(p + 65536, body.length)),
          );
        sample = await publicRequest(
          base + "__up",
          { method: "POST", body: body.buffer },
          signal,
          async (response) => {
            await response.arrayBuffer();
            return size;
          },
        );
        bytesTransferred += size;
      }
      if (sample.milliseconds <= 0)
        throw Error(
          "The browser timer could not resolve this sample. Please retry.",
        );
      (phase === "Download" ? download : upload).push({
        bytes: sample.value,
        milliseconds: sample.milliseconds,
      });
      completed++;
      report(phase, true);
      size = Math.max(
        64 * 1024,
        Math.min(
          8 * 1024 * 1024,
          Math.round((size * 1500) / sample.milliseconds / 1024) * 1024,
        ),
      );
    }
  }
  const speed = (samples: SpeedSample[]) =>
    throughputMbps(
      samples.reduce((n, p) => n + p.bytes, 0),
      samples.reduce((n, p) => n + p.milliseconds, 0),
    );
  report("Complete", true);
  return {
    provider: "Cloudflare",
    checkedAt: Date.now(),
    durationMs: performance.now() - started,
    latencyMs: median(latencies),
    jitterMs: httpJitter(latencies),
    downloadMbps: speed(download),
    uploadMbps: speed(upload),
    bytesTransferred,
    samples: { latency: latencies, download, upload },
  };
}

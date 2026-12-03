import { useEffect, useRef, useState } from "react";
import { copy, download } from "./utils";
import { ipFacts, type IPFacts, type IPLookup } from "./network-core";
import {
  lookupIP,
  runSpeedTest,
  type SpeedProgress,
  type SpeedResult,
} from "./network-client";

type Box = { x: number; y: number; w: number; h: number };
const world: Box = { x: 0, y: 0, w: 1000, h: 500 };
function bounded(box: Box): Box {
  return {
    ...box,
    x: Math.max(0, Math.min(1000 - box.w, box.x)),
    y: Math.max(0, Math.min(500 - box.h, box.y)),
  };
}
function WorldMap({
  location,
  label,
}: {
  location: IPLookup["location"];
  label: string;
}) {
  const [countries, setCountries] = useState<{ name: string; path: string }[]>(
      [],
    ),
    [error, setError] = useState(""),
    [box, setBox] = useState<Box>(world);
  const drag = useRef<{ x: number; y: number; box: Box } | null>(null);
  const point = location
    ? {
        x: ((location.longitude + 180) * 1000) / 360,
        y: ((90 - location.latitude) * 500) / 180,
      }
    : null;
  const focus = () => {
    if (point)
      setBox(
        bounded({
          x: point.x - 1000 / 6,
          y: point.y - 500 / 6,
          w: 1000 / 3,
          h: 500 / 3,
        }),
      );
  };
  useEffect(() => {
    const c = new AbortController();
    void fetch("/network/world-map.json", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error("Map unavailable");
        return r.json();
      })
      .then((d) => {
        if (!Array.isArray(d.countries)) throw Error("Invalid map data");
        setCountries(d.countries);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError(
            "World map unavailable. Location details are still shown below.",
          );
      });
    return () => c.abort();
  }, []);
  useEffect(() => {
    if (location) {
      const x = ((location.longitude + 180) * 1000) / 360,
        y = ((90 - location.latitude) * 500) / 180;
      setBox(
        bounded({ x: x - 1000 / 6, y: y - 500 / 6, w: 1000 / 3, h: 500 / 3 }),
      );
    } else setBox(world);
  }, [location?.latitude, location?.longitude]);
  const zoom = (factor: number) =>
    setBox((b) => {
      const w = Math.max(125, Math.min(1000, b.w * factor)),
        h = w / 2;
      return bounded({ x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h });
    });
  return (
    <section className="network-map-panel" aria-label="IP location map">
      <div className="actions">
        <strong>World map</strong>
        <button
          onClick={() => zoom(0.7)}
          disabled={box.w <= 125}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          onClick={() => zoom(1 / 0.7)}
          disabled={box.w >= 1000}
          aria-label="Zoom out"
        >
          −
        </button>
        <button onClick={() => setBox(world)}>World view</button>
        <button onClick={focus} disabled={!point}>
          Focus on result
        </button>
      </div>
      {error ? (
        <p>{error}</p>
      ) : (
        <svg
          className="network-map"
          viewBox={[box.x, box.y, box.w, box.h].join(" ")}
          aria-label={
            point
              ? "Approximate IP location: " + label
              : "World map; no location available"
          }
          role="img"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            drag.current = { x: e.clientX, y: e.clientY, box };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const r = e.currentTarget.getBoundingClientRect();
            setBox(
              bounded({
                ...d.box,
                x: d.box.x - ((e.clientX - d.x) * d.box.w) / r.width,
                y: d.box.y - ((e.clientY - d.y) * d.box.h) / r.height,
              }),
            );
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <title>
            {point ? "Approximate IP location: " + label : "World map"}
          </title>
          {countries.map((c) => (
            <path
              key={c.name}
              d={c.path}
              className="network-land"
              vectorEffect="non-scaling-stroke"
            >
              <title>{c.name}</title>
            </path>
          ))}
          {point && (
            <g data-testid="ip-map-marker">
              <circle
                cx={point.x}
                cy={point.y}
                r={(10 * box.w) / 1000}
                className="network-pin-halo"
              />
              <circle
                cx={point.x}
                cy={point.y}
                r={(5 * box.w) / 1000}
                className="network-pin"
              >
                <title>{label + " — approximate, not GPS"}</title>
              </circle>
            </g>
          )}
        </svg>
      )}
      <small>
        {point
          ? label +
            " · " +
            location!.latitude.toFixed(3) +
            ", " +
            location!.longitude.toFixed(3) +
            " · approximate IP location"
          : "No marker until the provider supplies valid coordinates."}{" "}
        · Natural Earth public-domain geography. Drag to pan; use buttons to
        zoom.
      </small>
    </section>
  );
}
function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="network-facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function IPExplorer() {
  const [mode, setMode] = useState<"mine" | "other">("mine"),
    [input, setInput] = useState(""),
    [address, setAddress] = useState<IPFacts | null>(null),
    [result, setResult] = useState<IPLookup | null>(null),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const changeMode = (next: "mine" | "other") => {
    controller.current?.abort();
    setBusy(false);
    setMode(next);
    setStatus("");
    setError(false);
  };
  async function run() {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setResult(null);
    setAddress(null);
    setError(false);
    setStatus("");
    try {
      if (mode === "other") {
        if (!input.trim()) throw Error("Enter an IPv4 or IPv6 address.");
        setAddress(ipFacts(input));
      }
      setBusy(true);
      setStatus("Checking address…");
      const value = await lookupIP(mode === "mine" ? "" : input, c.signal);
      if (c.signal.aborted) return;
      setAddress(value.address);
      setResult(value);
      setStatus(
        value.provider
          ? "Lookup complete. Location is approximate."
          : "Address analyzed locally. No provider request was made.",
      );
    } catch (e) {
      if (!c.signal.aborted) {
        setError(true);
        setStatus((e as Error).message);
      }
    } finally {
      if (controller.current === c) setBusy(false);
    }
  }
  const addressItems: [string, string][] = address
    ? [
        ["IP address", address.canonical],
        ["IP version", "IPv" + address.version],
        ["Address type", address.category],
        ["Expanded address", address.expanded],
        ["Integer representation", address.integer],
        ["Hexadecimal", address.hexadecimal],
        [
          "Special-use range",
          address.specialRange || "No special-use range matched",
        ],
        ...(address.ipv4Mapped
          ? [["Mapped IPv4", address.lookupAddress] as [string, string]]
          : []),
      ]
    : [];
  const locationName =
    result?.fields
      .filter(([k]) => ["City", "Region", "Country"].includes(k))
      .map(([, v]) => v)
      .join(", ") || "Provider location";
  return (
    <section className="panel network-tool">
      <div className="actions">
        <button
          aria-pressed={mode === "mine"}
          className={mode === "mine" ? "primary" : ""}
          onClick={() => changeMode("mine")}
        >
          My IP
        </button>
        <button
          aria-pressed={mode === "other"}
          className={mode === "other" ? "primary" : ""}
          onClick={() => changeMode("other")}
        >
          Search another IP
        </button>
      </div>
      <p>
        Live checks contact <strong>ipapi.co</strong>, then{" "}
        <strong>ipwho.is</strong> if needed, directly from this device. Android
        uses native HTTPS to avoid WebView CORS restrictions; the website uses
        browser HTTPS. No backend proxy is used. Each attempted provider
        receives your public IP and any address you look up. Results stay on
        this page unless you export them.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        {mode === "other" && (
          <label>
            IPv4 or IPv6 address
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="8.8.8.8 or 2001:4860:4860::8888"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
            />
          </label>
        )}
        <div className="actions">
          <button className="primary" disabled={busy} type="submit">
            {mode === "mine" ? "Grab my public IP" : "Look up IP"}
          </button>
          {busy && (
            <button
              type="button"
              onClick={() => {
                controller.current?.abort();
                setBusy(false);
                setStatus("Lookup cancelled.");
              }}
            >
              Cancel lookup
            </button>
          )}
        </div>
      </form>
      <p role={error ? "alert" : "status"}>{status}</p>
      {mode === "mine" && (
        <p className="muted">
          For VPN checks, this reports the public exit address seen by the
          provider for this app's connection. It does not use GPS. Per-app VPN
          settings can make Chrome use a different route.
        </p>
      )}
      {address && (
        <>
          <h3>Address facts</h3>
          <Facts items={addressItems} />
          <details>
            <summary>Binary representation</summary>
            <code className="network-long">{address.binary}</code>
          </details>
          <p className="muted">
            Address classification is calculated locally. Public unicast is not
            proof of reachability, a live device, or current ownership.
          </p>
          <div className="actions">
            <button
              onClick={async () => {
                try {
                  await copy(address.canonical);
                  setError(false);
                  setStatus("IP address copied.");
                } catch {
                  setError(true);
                  setStatus(
                    "Clipboard access is unavailable. Select the address to copy it.",
                  );
                }
              }}
            >
              Copy IP
            </button>
            <button
              onClick={() =>
                download(
                  "ip-lookup.json",
                  JSON.stringify(result || { address }, null, 2),
                  "application/json",
                )
              }
            >
              Export IP result
            </button>
          </div>
        </>
      )}
      <WorldMap location={result?.location || null} label={locationName} />
      {result && (
        <>
          <h3>
            {result.provider
              ? "Provider-reported information"
              : "Local-only result"}
          </h3>
          <p>
            {result.provider
              ? "Source: " +
                result.provider +
                " · Checked " +
                new Date(result.checkedAt).toLocaleString()
              : result.reason}
          </p>
          {result.fields.length > 0 && <Facts items={result.fields} />}
          <Facts
            items={[
              ["Approximate error distance", "Unknown — not provided"],
              ["Error percentage", "Unknown — not provided"],
            ]}
          />
          <p>
            {result.provider
              ? result.reason
              : "Private, loopback and other special-use addresses do not identify a public geographic location."}
          </p>
          {result.raw && (
            <details>
              <summary>All provider fields (JSON)</summary>
              <pre className="network-raw">
                {JSON.stringify(result.raw, null, 2)}
              </pre>
            </details>
          )}
        </>
      )}
      <details>
        <summary>What can an IP reveal?</summary>
        <p>
          The app can calculate address version, normalized and numeric forms,
          and special-use ranges offline. Online provider data may include
          country, region, city, postal area, coordinates, timezone, ASN,
          network and organization. Missing fields remain unknown.
        </p>
        <p>
          An IP does not reveal a person's name, exact home address, GPS
          position, phone number, device MAC address, passwords or browsing
          history. VPNs, proxies, mobile networks and anycast can identify an
          exit or provider location instead of the device. Live WHOIS, reverse
          DNS and reliable VPN/proxy classification are not included. Provider
          limits and outages can prevent live results.
        </p>
      </details>
    </section>
  );
}

export function WiFiSpeedTest() {
  const [progress, setProgress] = useState<SpeedProgress | null>(null),
    [result, setResult] = useState<SpeedResult | null>(null),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function run() {
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setResult(null);
    setProgress(null);
    setError(false);
    setStatus("Starting public speed test…");
    try {
      const value = await runSpeedTest({
        signal: c.signal,
        onProgress: setProgress,
      });
      if (!c.signal.aborted) {
        setResult(value);
        setStatus("Test complete.");
      }
    } catch (e) {
      if (c.signal.aborted)
        setStatus("Test cancelled. No completed result was saved.");
      else {
        setError(true);
        setStatus((e as Error).message);
      }
    } finally {
      if (controller.current === c) setBusy(false);
    }
  }
  const number = (v: number | null | undefined) =>
    v == null ? "—" : v.toFixed(1);
  return (
    <section className="panel network-tool">
      <h3>Test your current internet connection</h3>
      <p>
        Measures real traffic to{" "}
        <strong>Cloudflare's public test servers</strong> directly. No backend
        of your own is needed. Connect to Wi-Fi if you want to test Wi-Fi; the
        result also includes your ISP, route, device and any VPN.
      </p>
      <p className="network-notice">
        Internet required · Uses up to about 40 MB of generated test traffic ·
        No personal files are uploaded.
      </p>
      <div className="actions">
        <button className="primary" onClick={() => void run()} disabled={busy}>
          Start speed test
        </button>
        <button
          disabled={!busy}
          onClick={() => {
            controller.current?.abort();
          }}
        >
          Stop test
        </button>
      </div>
      <p role={error ? "alert" : "status"}>{status}</p>
      {progress && (
        <div aria-live="polite">
          <strong>{progress.phase}</strong>
          <progress
            max={progress.total}
            value={progress.completed}
            aria-label="Speed test progress"
          />
          <p>
            {(progress.bytesTransferred / 1048576).toFixed(2)} MB completed
            payload · Step {progress.completed} of {progress.total}
          </p>
        </div>
      )}
      <div className="network-metrics">
        <div>
          <span>Download</span>
          <strong>{number(result?.downloadMbps)}</strong>
          <small>Mbps</small>
        </div>
        <div>
          <span>Upload</span>
          <strong>{number(result?.uploadMbps)}</strong>
          <small>Mbps</small>
        </div>
        <div>
          <span>HTTP latency</span>
          <strong>{number(result?.latencyMs)}</strong>
          <small>ms</small>
        </div>
        <div>
          <span>HTTP jitter</span>
          <strong>{number(result?.jitterMs)}</strong>
          <small>ms variation</small>
        </div>
      </div>
      {result && (
        <>
          <p>
            Measured {new Date(result.checkedAt).toLocaleString()} ·{" "}
            {(result.bytesTransferred / 1048576).toFixed(2)} MB completed
            payload · {(result.durationMs / 1000).toFixed(1)} seconds · Source:
            Cloudflare
          </p>
          <button
            onClick={() =>
              download(
                "speed-test.json",
                JSON.stringify(result, null, 2),
                "application/json",
              )
            }
          >
            Export speed result
          </button>
        </>
      )}
      <details>
        <summary>How this test works</summary>
        <p>
          After warming up, the app measures seven small HTTP round trips, then
          three adaptive download and upload samples. Payload throughput is
          calculated from actual bytes and elapsed time. Latency is the median
          HTTP round trip; jitter is the mean absolute change between
          consecutive round trips. These are application-level estimates, not
          ICMP ping or packet-loss measurements.
        </p>
        <p>
          Other traffic, browser scheduling, short samples and a VPN affect
          results. This does not isolate Wi-Fi radio performance or report your
          router's advertised link rate. Offline transfer testing would require
          a second local device; this version uses public internet servers. The
          service receives your public IP and random test bytes. Nothing runs
          automatically and results are not stored unless exported. Stopping may
          still leave partially sent traffic outside the completed-payload
          count.
        </p>
      </details>
    </section>
  );
}

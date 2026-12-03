export type IPFacts = {
  version: number;
  canonical: string;
  expanded: string;
  integer: string;
  hexadecimal: string;
  binary: string;
  category: string;
  specialRange: string | null;
  isPublic: boolean;
  ipv4Mapped: boolean;
  lookupAddress: string;
};
export function ipFacts(input: string): IPFacts {
  const invalid = (): never => {
    throw Error(
      "Enter a valid IPv4 or IPv6 address, without a URL, port or subnet mask.",
    );
  };
  let text = input.trim();
  if (text.startsWith("[") && text.endsWith("]")) text = text.slice(1, -1);
  if (!text || text.length > 45) return invalid();
  function ipv4(value: string): bigint | null {
    const parts = value.split(".");
    if (
      parts.length !== 4 ||
      parts.some((p) => !/^(0|[1-9]\d{0,2})$/.test(p) || +p > 255)
    )
      return null;
    return parts.reduce((n, p) => (n << 8n) | BigInt(p), 0n);
  }
  function ipv6(value: string): bigint | null {
    let source = value.toLowerCase();
    if (source.includes(".")) {
      const last = source.lastIndexOf(":");
      if (last < 0) return null;
      const v4 = ipv4(source.slice(last + 1));
      if (v4 === null) return null;
      source =
        source.slice(0, last + 1) +
        (v4 >> 16n).toString(16) +
        ":" +
        (v4 & 65535n).toString(16);
    }
    if (!/^[a-f0-9:]+$/.test(source)) return null;
    const compressed = source.includes("::");
    if (compressed && source.indexOf("::") !== source.lastIndexOf("::"))
      return null;
    let words: string[];
    if (compressed) {
      const [head, tail] = source.split("::");
      const left = head ? head.split(":") : [],
        right = tail ? tail.split(":") : [];
      if (left.length + right.length >= 8) return null;
      words = [
        ...left,
        ...Array(8 - left.length - right.length).fill("0"),
        ...right,
      ];
    } else words = source.split(":");
    if (words.length !== 8 || words.some((p) => !/^[a-f0-9]{1,4}$/.test(p)))
      return null;
    return words.reduce((n, p) => (n << 16n) | BigInt("0x" + p), 0n);
  }
  const version = text.includes(":") ? 6 : 4,
    bits = version === 4 ? 32 : 128;
  const value = version === 4 ? ipv4(text) : ipv6(text);
  if (value === null) return invalid();
  const format4 = (v: bigint) =>
    [24n, 16n, 8n, 0n].map((s) => Number((v >> s) & 255n)).join(".");
  function format6(v: bigint, expanded: boolean) {
    const words = Array.from({ length: 8 }, (_, i) =>
      ((v >> BigInt((7 - i) * 16)) & 65535n).toString(16),
    );
    if (expanded) return words.map((w) => w.padStart(4, "0")).join(":");
    let start = -1,
      length = 1;
    for (let i = 0; i < 8;) {
      if (words[i] !== "0") {
        i++;
        continue;
      }
      let end = i;
      while (end < 8 && words[end] === "0") end++;
      if (end - i > length) {
        start = i;
        length = end - i;
      }
      i = end;
    }
    return start < 0
      ? words.join(":")
      : words.slice(0, start).join(":") +
          "::" +
          words.slice(start + length).join(":");
  }
  const canonical = version === 4 ? format4(value) : format6(value, false);
  const mapped = version === 6 && value >> 32n === 65535n;
  const target = mapped ? value & 0xffffffffn : value,
    family = mapped ? 4 : version;
  const ranges4: [string, number, string][] = [
    ["255.255.255.255", 32, "Limited broadcast"],
    ["0.0.0.0", 8, "This network / unspecified"],
    ["10.0.0.0", 8, "Private"],
    ["100.64.0.0", 10, "Shared address space (CGNAT)"],
    ["127.0.0.0", 8, "Loopback"],
    ["169.254.0.0", 16, "Link-local"],
    ["172.16.0.0", 12, "Private"],
    ["192.0.0.0", 24, "IETF protocol assignments"],
    ["192.0.2.0", 24, "Documentation"],
    ["192.168.0.0", 16, "Private"],
    ["198.18.0.0", 15, "Benchmark testing"],
    ["198.51.100.0", 24, "Documentation"],
    ["203.0.113.0", 24, "Documentation"],
    ["224.0.0.0", 4, "Multicast"],
    ["240.0.0.0", 4, "Reserved"],
  ];
  const ranges6: [string, number, string][] = [
    ["::", 128, "Unspecified"],
    ["::1", 128, "Loopback"],
    ["64:ff9b::", 96, "IPv4 translation"],
    ["64:ff9b:1::", 48, "Local-use IPv4 translation"],
    ["100::", 64, "Discard-only"],
    ["2001:db8::", 32, "Documentation"],
    ["3fff::", 20, "Documentation"],
    ["2001:10::", 28, "ORCHID (deprecated)"],
    ["2001:20::", 28, "ORCHIDv2"],
    ["fc00::", 7, "Private (unique local)"],
    ["fe80::", 10, "Link-local"],
    ["ff00::", 8, "Multicast"],
  ];
  let match: { category: string; range: string } | null = null;
  const exception =
    family === 4 && (target === 3221225481n || target === 3221225482n);
  if (!exception)
    for (const [base, prefix, category] of family === 4 ? ranges4 : ranges6) {
      const shift = BigInt((family === 4 ? 32 : 128) - prefix),
        rangeValue = family === 4 ? ipv4(base) : ipv6(base);
      if (rangeValue !== null && target >> shift === rangeValue >> shift) {
        match = { category, range: base + "/" + prefix };
        break;
      }
    }
  if (!match && family === 6 && target >> 125n !== 1n)
    match = {
      category: "Reserved or special-use",
      range: "Outside current global-unicast allocation",
    };
  return {
    version,
    canonical,
    expanded: version === 6 ? format6(value, true) : canonical,
    integer: value.toString(),
    hexadecimal: "0x" + value.toString(16).padStart(bits / 4, "0"),
    binary: value.toString(2).padStart(bits, "0"),
    category: match?.category || "Public unicast",
    specialRange: match?.range || null,
    isPublic: !match,
    ipv4Mapped: mapped,
    lookupAddress: mapped ? format4(target) : canonical,
  };
}

export type IPLookup = {
  address: IPFacts;
  provider: string | null;
  checkedAt: number;
  location: { latitude: number; longitude: number } | null;
  fields: [string, string][];
  accuracyRadiusKm: number | null;
  errorPercentage: number | null;
  reason: string;
  raw?: Record<string, unknown>;
};
export function localLookup(address: IPFacts): IPLookup {
  return {
    address,
    provider: null,
    checkedAt: Date.now(),
    location: null,
    fields: [],
    accuracyRadiusKm: null,
    errorPercentage: null,
    reason:
      "This special-use address cannot be reliably geolocated as a public internet address.",
  };
}
export function normaliseIpLocation(
  address: IPFacts,
  payload: Record<string, any>,
  checkedAt = Date.now(),
  provider = "ipapi.co",
): IPLookup {
  const coordinate = (value: unknown, bound: number) => {
    if (typeof value !== "number" && typeof value !== "string") return null;
    if (typeof value === "string" && !value.trim()) return null;
    const n = Number(value);
    return Number.isFinite(n) && Math.abs(n) <= bound ? n : null;
  };
  const latitude = coordinate(payload.latitude, 90),
    longitude = coordinate(payload.longitude, 180);
  const definitions = [
    ["Country", "country_name"],
    ["Country code", "country_code"],
    ["Country ISO3", "country_code_iso3"],
    ["Continent", "continent_code"],
    ["Region", "region"],
    ["Region code", "region_code"],
    ["City", "city"],
    ["Approximate postal area", "postal"],
    ["Timezone", "timezone"],
    ["UTC offset", "utc_offset"],
    ["ASN", "asn"],
    ["Network organization", "org"],
    ["Reported network", "network"],
    ["Country capital", "country_capital"],
    ["Country calling code", "country_calling_code"],
    ["Currency", "currency"],
    ["Currency name", "currency_name"],
    ["Languages", "languages"],
    ["EU country", "in_eu"],
  ];
  const fields: [string, string][] = [];
  for (const [label, key] of definitions) {
    const value = payload[key];
    if (
      ["string", "number", "boolean"].includes(typeof value) &&
      String(value).trim()
    )
      fields.push([label, String(value).trim().slice(0, 300)]);
  }
  return {
    address,
    provider,
    checkedAt,
    location:
      latitude !== null && longitude !== null ? { latitude, longitude } : null,
    fields,
    accuracyRadiusKm: null,
    errorPercentage: null,
    reason:
      "The provider does not publish an error distance or confidence percentage for this result. Coordinates describe an approximate IP location, not GPS.",
    raw: payload,
  };
}

export function median(values: number[]) {
  const sorted = values
    .filter(Number.isFinite)
    .slice()
    .sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
export function httpJitter(values: number[]) {
  return values.length < 2
    ? null
    : values.slice(1).reduce((n, v, i) => n + Math.abs(v - values[i]), 0) /
        (values.length - 1);
}
export function throughputMbps(bytes: number, milliseconds: number) {
  return !Number.isFinite(bytes) ||
    bytes <= 0 ||
    !Number.isFinite(milliseconds) ||
    milliseconds <= 0
    ? null
    : (bytes * 8) / (milliseconds * 1000);
}

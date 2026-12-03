export function normalizeWebsite(value: string) {
  const raw = value.trim();
  if (!raw || /\s/.test(raw))
    throw Error("Enter a website address without spaces.");
  const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : "https://" + raw);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (!url.hostname.includes(".") &&
      !url.hostname.includes(":") &&
      url.hostname !== "localhost")
  )
    throw Error(
      "Use a valid HTTP or HTTPS website without a username/password.",
    );
  return url.href;
}

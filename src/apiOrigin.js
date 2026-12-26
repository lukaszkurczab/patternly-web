const loopbackHosts = new Set(["localhost", "127.0.0.1"]);

export function isOrigin(value, allowLocalHttp) {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    if (value !== url.origin) return false;
    return url.protocol === "https:" || (allowLocalHttp && url.protocol === "http:" && loopbackHosts.has(url.hostname));
  } catch {
    return false;
  }
}

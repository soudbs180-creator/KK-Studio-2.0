export function canonicalJson(value: unknown): string {
  // Serialize sorted keys directly: JSON.stringify(Object.fromEntries(...))
  // reorders integer-like keys, which disagrees with native RFC 8785 output.
  if (Array.isArray(value))
    return `[${value.map((child) => canonicalJson(child) ?? "null").join(",")}]`;
  if (!value || typeof value !== "object") return JSON.stringify(value);
  return `{${Object.entries(value)
    .filter(([, child]) => child !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`)
    .join(",")}}`;
}

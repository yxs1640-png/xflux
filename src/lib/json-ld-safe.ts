/**
 * Serialize JSON-LD for embedding in <script type="application/ld+json">.
 * JSON.stringify does not escape "<", which can break out of the script tag
 * (stored XSS). Escape HTML-sensitive chars as JSON unicode escapes.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

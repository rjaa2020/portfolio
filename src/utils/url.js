/**
 * Shared URL and base-path helpers for Astro pages and components.
 */

export function getBase(baseUrl = import.meta.env?.BASE_URL ?? "/") {
  if (!baseUrl) return "/";
  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}

export function withBase(path = "", baseUrl = import.meta.env?.BASE_URL ?? "/") {
  const base = getBase(baseUrl);
  const cleaned = String(path).replace(/^\/+/, "");
  return cleaned ? `${base}${cleaned}` : base;
}

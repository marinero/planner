const MAPS_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "maps.google.com", "www.google.com", "google.com"]);

export function isMapsUrl(href: string): boolean {
  try {
    const url = new URL(href);
    const host = url.hostname.toLowerCase();
    if (!MAPS_HOSTS.has(host)) return false;
    if (host === "goo.gl") return url.pathname.startsWith("/maps");
    if (host === "google.com" || host === "www.google.com") return url.pathname.startsWith("/maps");
    return true;
  } catch {
    return false;
  }
}

export function parseMapsTarget(location: string): { name: string; lat: number | null; lng: number | null } | null {
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    return null;
  }
  const place = url.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/);
  const name = place ? decodeURIComponent(place[1]).replace(/\+/g, " ").replace(/_/g, " ").trim() : "";
  const precise = url.pathname.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const at = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const lat = precise ? Number(precise[1]) : at ? Number(at[1]) : null;
  const lng = precise ? Number(precise[2]) : at ? Number(at[2]) : null;
  if (!name && lat == null) return null;
  return { name, lat, lng };
}

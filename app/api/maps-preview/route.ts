import { isMapsUrl, parseMapsTarget } from "@/lib/maps";

export type MapsPreview = {
  name: string;
  description: string | null;
  extract: string | null;
  image: string | null;
  lat: number | null;
  lng: number | null;
  href: string;
};

const cache = new Map<string, { at: number; value: MapsPreview | null }>();
const OK_MS = 1000 * 60 * 60 * 24;
const MISS_MS = 1000 * 60 * 10;

export async function GET(request: Request) {
  const href = new URL(request.url).searchParams.get("url") ?? "";
  if (!isMapsUrl(href)) return Response.json({ error: "Не карта" }, { status: 400 });

  const cached = cache.get(href);
  if (cached && Date.now() - cached.at < (cached.value ? OK_MS : MISS_MS)) {
    return Response.json(cached.value ?? { error: "Нет данных" }, { status: cached.value ? 200 : 404 });
  }

  const preview = await buildPreview(href);
  cache.set(href, { at: Date.now(), value: preview });
  if (!preview) return Response.json({ error: "Нет данных" }, { status: 404 });
  return Response.json(preview);
}

async function buildPreview(href: string): Promise<MapsPreview | null> {
  const location = await resolveMaps(href);
  if (!location) return null;
  const target = parseMapsTarget(location);
  if (!target) return null;
  const article = target.name ? await wikipedia(target.name) : null;
  return {
    name: article?.title || target.name || "Место на карте",
    description: article?.description ?? null,
    extract: article?.extract ?? null,
    image: article?.image ?? null,
    lat: target.lat,
    lng: target.lng,
    href,
  };
}

async function resolveMaps(href: string): Promise<string | null> {
  const response = await fetch(href, {
    redirect: "manual",
    headers: { "Accept-Language": "en", "User-Agent": "planner.marinero.art" },
    signal: AbortSignal.timeout(8000),
  });
  const location = response.headers.get("location");
  if (!location) return null;
  const next = new URL(location, href);
  const host = next.hostname.toLowerCase();
  if (host !== "www.google.com" && host !== "google.com" && host !== "maps.google.com") return null;
  if (!next.pathname.startsWith("/maps")) return null;
  return next.toString();
}

async function wikipedia(name: string): Promise<{ title: string; description: string | null; extract: string | null; image: string | null } | null> {
  const lang = /[а-яё]/i.test(name) ? "ru" : "en";
  const primary = await wikiSummary(lang, name);
  if (primary) return primary;
  if (lang !== "en") return wikiSummary("en", name);
  return null;
}

async function wikiSummary(lang: string, name: string) {
  const response = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`, {
    headers: { Accept: "application/json", "User-Agent": "planner.marinero.art" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    type?: string;
    title?: string;
    description?: string;
    extract?: string;
    thumbnail?: { source?: string };
  };
  if (data.type === "disambiguation" || !data.title) return null;
  const image = data.thumbnail?.source?.replace(/\/\d+px-/, "/800px-").split("?")[0] ?? null;
  const extract = data.extract ? data.extract.replace(/\s+/g, " ").trim().slice(0, 280) : null;
  return { title: data.title, description: data.description ?? null, extract, image };
}

import { isWikiUrl, wikiArticle } from "@/lib/wiki";

type WikiPreview = {
  name: string;
  description: string | null;
  extract: string | null;
  image: string | null;
  lat: null;
  lng: null;
  href: string;
};

const cache = new Map<string, { at: number; value: WikiPreview | null }>();
const OK_MS = 1000 * 60 * 60 * 24;
const MISS_MS = 1000 * 60 * 10;

export async function GET(request: Request) {
  const href = new URL(request.url).searchParams.get("url") ?? "";
  if (!isWikiUrl(href)) return Response.json({ error: "Не статья" }, { status: 400 });

  const cached = cache.get(href);
  if (cached && Date.now() - cached.at < (cached.value ? OK_MS : MISS_MS)) {
    return Response.json(cached.value ?? { error: "Нет данных" }, { status: cached.value ? 200 : 404 });
  }

  const preview = await buildPreview(href);
  cache.set(href, { at: Date.now(), value: preview });
  if (!preview) return Response.json({ error: "Нет данных" }, { status: 404 });
  return Response.json(preview);
}

async function buildPreview(href: string): Promise<WikiPreview | null> {
  const article = wikiArticle(href);
  if (!article) return null;
  const response = await fetch(`https://${article.lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(article.title)}`, {
    headers: { Accept: "application/json", "User-Agent": "planner.marinero.art" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    type?: string;
    title?: string;
    description?: string;
    extract?: string;
    originalimage?: { source?: string };
    thumbnail?: { source?: string };
  };
  if (data.type === "disambiguation" || !data.title) return null;
  const extract = data.extract ? data.extract.replace(/\s+/g, " ").trim().slice(0, 280) : null;
  return {
    name: data.title,
    description: data.description ?? null,
    extract,
    image: data.originalimage?.source ?? data.thumbnail?.source ?? null,
    lat: null,
    lng: null,
    href,
  };
}

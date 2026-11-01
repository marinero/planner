export function isWikiUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.hostname.endsWith(".wikipedia.org") && url.pathname.startsWith("/wiki/");
  } catch {
    return false;
  }
}

export function wikiArticle(href: string): { lang: string; title: string } | null {
  try {
    const url = new URL(href);
    if (!url.hostname.endsWith(".wikipedia.org") || !url.pathname.startsWith("/wiki/")) return null;
    const lang = url.hostname.split(".")[0] || "en";
    const title = decodeURIComponent(url.pathname.slice("/wiki/".length)).replace(/_/g, " ");
    if (!title) return null;
    return { lang, title };
  } catch {
    return null;
  }
}

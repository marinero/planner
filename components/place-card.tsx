"use client";

import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { useEffect, useState } from "react";
import { isMapsUrl } from "@/lib/maps";
import { isWikiUrl } from "@/lib/wiki";

type Preview = {
  name: string;
  description: string | null;
  extract: string | null;
  image: string | null;
  lat: number | null;
  lng: number | null;
  href: string;
};

function PlaceCardView({ node }: ReactNodeViewProps) {
  const href = String(node.attrs.href ?? "");
  const label = String(node.attrs.label ?? href);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const endpoint = isWikiUrl(href) ? "/api/wiki-preview" : "/api/maps-preview";
    fetch(`${endpoint}?url=${encodeURIComponent(href)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: Preview) => {
        if (!cancelled) setPreview(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [href]);

  const title = preview?.name || label;
  const mapSrc =
    preview?.lat != null && preview.lng != null
      ? `https://www.openstreetmap.org/export/embed.html?bbox=${preview.lng - 0.04}%2C${preview.lat - 0.03}%2C${preview.lng + 0.04}%2C${preview.lat + 0.03}&layer=mapnik&marker=${preview.lat}%2C${preview.lng}`
      : null;

  return (
    <NodeViewWrapper className="place-card my-3 max-w-md overflow-hidden rounded-lg border border-stone-200 bg-white">
      {preview?.image ? (
        <a href={href} target="_blank" rel="noreferrer" onMouseDown={(event) => event.stopPropagation()}>
          <img src={preview.image} alt={title} className="h-52 w-full bg-stone-50 object-contain" />
        </a>
      ) : mapSrc ? (
        <iframe title={title} src={mapSrc} className="h-52 w-full border-0" loading="lazy" />
      ) : (
        <div className="h-24 bg-stone-100" />
      )}
      <div className="space-y-1 px-3 py-2.5">
        <a href={href} target="_blank" rel="noreferrer" className="block text-base font-semibold text-stone-900 no-underline" onMouseDown={(event) => event.stopPropagation()}>
          {title}
        </a>
        {preview?.description ? <p className="text-sm text-stone-600">{preview.description}</p> : null}
        {preview?.extract ? <p className="text-sm leading-5 text-stone-700">{preview.extract}</p> : null}
        {failed ? <p className="text-sm text-stone-500">Не удалось загрузить карточку</p> : null}
        <a href={href} target="_blank" rel="noreferrer" className="block truncate text-sm text-blue-700 underline" onMouseDown={(event) => event.stopPropagation()}>
          {label}
        </a>
      </div>
    </NodeViewWrapper>
  );
}

export const PlaceCard = Node.create({
  name: "placeCard",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      href: { default: null },
      label: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-place-card]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-place-card": "" })];
  },
  renderMarkdown(node: { attrs?: { href?: string; label?: string } }) {
    const href = node.attrs?.href ?? "";
    const label = node.attrs?.label || href;
    return `[${label}](${href})`;
  },
  addNodeView() {
    return ReactNodeViewRenderer(PlaceCardView);
  },
});

export function promotePlaceCards(editor: Editor) {
  const { schema } = editor;
  const type = schema.nodes.placeCard;
  if (!type) return;
  const replacements: { from: number; to: number; href: string; label: string }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "paragraph" || node.childCount !== 1) return;
    const child = node.firstChild;
    if (!child?.isText) return;
    const link = child.marks.find((mark) => mark.type.name === "link");
    const href = typeof link?.attrs.href === "string" ? link.attrs.href : "";
    if (!(isMapsUrl(href) || isWikiUrl(href)) || child.text !== node.textContent) return;
    replacements.push({ from: pos, to: pos + node.nodeSize, href, label: child.text || href });
  });
  if (replacements.length === 0) return;
  let tr = editor.state.tr;
  for (const item of replacements.reverse()) {
    tr = tr.replaceWith(item.from, item.to, type.create({ href: item.href, label: item.label }));
  }
  editor.view.dispatch(tr);
}

// Vite-friendly replacement for the old webpack `require("../images/mini_...")`
// dynamic lookups in map.tsx / Mapwip.tsx / nodeOptions.jsx.
//
// import.meta.glob is resolved statically at build time. Every mini_*.png
// under src/images is bundled and keyed by its relative path.

const miniImages = import.meta.glob("../images/mini_*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

// Also some datasets reference images without the "./mini_" prefix (e.g. the
// fallback mini_default.png). Build a lookup keyed by the bare file name.
const byFile: Record<string, string> = {};
for (const [path, url] of Object.entries(miniImages)) {
  const name = path.split("/").pop(); // mini_xxx.png
  if (name) byFile[name] = url;
}

const FALLBACK =
  byFile["mini_default.png"] ??
  // last-resort inline transparent pixel so rendering never throws
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * Resolve a dataset `img` field (e.g. "ethereum.png") to a bundled URL.
 * Returns the bundled default image when the name is missing or unknown.
 */
export function resolveMiniImage(name?: string | null): string {
  if (name) {
    const key = name.startsWith("mini_") ? name : `mini_${name}`;
    if (byFile[key]) return byFile[key];
  }
  return FALLBACK;
}

// Activity visualisation for the 3D map.
//
// One channel encodes on-chain activity (see types.ts `Activity`, measured by
// scripts/measure-activity.mjs):
//
//   HALO — a camera-facing arc ring around the sprite, sweeping the node's
//   percentile of the measured field AND coloured along an activity ramp:
//   dim indigo (quiet) → violet → magenta → hot gold (top of the field).
//   Rendered as a child THREE.Sprite with a canvas-drawn texture, so it
//   billboards toward the viewer at every orbit angle.
//
// The arc is separate geometry, so each logo's brand colour underneath stays
// untouched. Absolute size was dropped as a channel — perspective in a 3D
// camera confounds it (near nodes look "big" regardless of activity).
//
// Pure function of node.activity — no state, no per-frame cost. Textures are
// cached per (sweep, colour-band) so a few hundred nodes cost a handful of
// canvases.

import * as THREE from "three";

/**
 * Percentile rank of a node within the measured field (0..1).
 * Rank-of-log-scale across the measured range.
 */
export function activityPercentile(
  activity: { addresses: number } | undefined | null
): number {
  if (!activity || !(activity.addresses > 0)) return 0;

  // measured field: min>0 = 2 (QuickSwap/Bao), max = 176,614 (Tether, 2026-12-25)
  const MIN_LOG = 2.0; // log10(100)
  const MAX_LOG = Math.log10(180000);

  const t = (Math.log10(activity.addresses) - MIN_LOG) / (MAX_LOG - MIN_LOG);
  return Math.max(0, Math.min(1, t));
}

// Activity colour ramp: t=0 → dim indigo, 0.5 → magenta, 1 → hot gold.
// Interpolated in RGB across four stops.
const RAMP: [number, number, number][] = [
  [92, 86, 168],   // indigo (quiet)
  [155, 140, 255], // violet
  [224, 0, 202],   // magenta (app brand accent)
  [255, 198, 96],  // hot gold (busiest)
];

/** Colour at percentile t (0..1) as an "rgb(...)" string. */
export function activityColor(t: number): string {
  const x = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  const a = RAMP[i];
  const b = RAMP[i + 1];
  const r = Math.round(a[0] + (b[0] - a[0]) * f);
  const g = Math.round(a[1] + (b[1] - a[1]) * f);
  const bl = Math.round(a[2] + (b[2] - a[2]) * f);
  return `rgb(${r},${g},${bl})`;
}

/** Texture cache — one canvas texture per (sweep, colour) pair. */
const haloTextureCache = new Map<string, THREE.Texture>();

function quantize(t: number): number {
  // 0.05 steps → 20 colour bands; plenty for a ramp, bounded cache.
  return Math.round(Math.max(0, Math.min(1, t)) * 20) / 20;
}

/**
 * Canvas-drawn arc texture: a ring of `fraction` of a full circle, starting
 * at 12 o'clock and sweeping clockwise, drawn at 2× for crisp edges.
 */
function haloTexture(fraction: number, colorT: number): THREE.Texture {
  const key = `${fraction.toFixed(3)}|${quantize(colorT)}`;
  const cached = haloTextureCache.get(key);
  if (cached) return cached;

  const SIZE = 256; // 2× supersample, downscaled by the sprite
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;

  const cx = SIZE / 2;
  const r = SIZE / 2 - 14; // margin so thickness never clips
  const lineWidth = 12;

  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.lineCap = "round";

  const color = activityColor(colorT);

  if (fraction > 0) {
    // start at top (-90°), sweep clockwise by fraction × 2π
    ctx.beginPath();
    ctx.arc(cx, cx, r, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    // subtle glow pass behind the crisp stroke
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.stroke();
  } else {
    // zero-activity nodes get a faint dashed full ring: "measured, quiet"
    ctx.setLineDash([6, 9]);
    ctx.beginPath();
    ctx.arc(cx, cx, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(120, 112, 170, 0.45)";
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  haloTextureCache.set(key, tex);
  return tex;
}

/**
 * Build a camera-facing halo sprite for a node's activity percentile.
 * Returns null for nodes with no measured activity (nothing to show).
 */
export function buildActivityHalo(
  percentile: number,
  radius: number,
  _color?: string
): THREE.Sprite | null {
  if (!(percentile >= 0)) return null;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(percentile, percentile),
      transparent: true,
      depthWrite: false,
    })
  );
  // The halo is bigger than the sprite logo so the arc visibly rings it.
  const s = radius * 2 * 1.35;
  sprite.scale.set(s, s, 1);
  return sprite;
}

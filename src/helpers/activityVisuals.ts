// Activity visualisation for the 3D map.
//
// One channel encodes on-chain activity (see types.ts `Activity`, measured by
// scripts/measure-activity.mjs):
//
//   HALO — a camera-facing arc ring around the sprite, sweeping the node's
//   percentile of the measured field. Rendered as a child THREE.Sprite with a
//   canvas-drawn texture, so it billboards toward the viewer at every orbit
//   angle. (The previous THREE.Mesh RingGeometry version was edge-on to the
//   camera from most angles and effectively invisible.)
//
// Colour is used deliberately: the ring is separate geometry, so each logo's
// brand colour underneath stays untouched. Absolute size was dropped as a
// channel — perspective in a 3D camera confounds it (near nodes look "big"
// regardless of activity).
//
// Pure function of node.activity — no state, no per-frame cost.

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

/** Texture cache — one canvas texture per distinct sweep fraction. */
const haloTextureCache = new Map<string, THREE.Texture>();

/**
 * Canvas-drawn arc texture: a gold ring of `fraction` of a full circle,
 * starting at 12 o'clock and sweeping clockwise. Transparent elsewhere.
 */
function haloTexture(fraction: number): THREE.Texture {
  const key = fraction.toFixed(3);
  const cached = haloTextureCache.get(key);
  if (cached) return cached;

  const SIZE = 128;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;

  const cx = SIZE / 2;
  const r = SIZE / 2 - 10; // leave margin so thickness never clips
  const lineWidth = 7;

  ctx.clearRect(0, 0, SIZE, SIZE);

  if (fraction > 0) {
    // start at top (-90°), sweep clockwise by fraction × 2π
    ctx.beginPath();
    ctx.arc(cx, cx, r, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
    ctx.strokeStyle = "#e0c987";
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.stroke();
  } else {
    // zero-activity nodes get a faint dashed full ring: "measured, quiet"
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(cx, cx, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(224, 201, 135, 0.35)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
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
  // Nodes with activity but zero addresses draw the dashed "quiet" ring.
  // Nodes with no measurement at all draw nothing.
  const hasMeasurement = percentile >= 0;
  if (!hasMeasurement) return null;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(percentile),
      transparent: true,
      depthWrite: false,
    })
  );
  // The halo is bigger than the sprite logo so the arc visibly rings it.
  const s = radius * 2 * 1.35;
  sprite.scale.set(s, s, 1);
  return sprite;
}

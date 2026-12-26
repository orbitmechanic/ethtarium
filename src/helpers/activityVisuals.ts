// Activity visualisation for the 3D map.
//
// Two channels encode on-chain activity (see types.ts `Activity`, measured by
// scripts/measure-activity.mjs):
//
//   1. SIZE   — the node sprite scales with log(activity addresses). Magnitude
//               channel. Log transform is mandatory: the measured range spans
//               ~5 orders of magnitude (ZeroSwap 0 → Tether 176,614), linear
//               sizing would flatten everything below USDC to invisibility.
//   2. HALO   — a thin arc ring around the sprite, constant thickness,
//               sweeping a percentile of the field. Rank channel: it answers
//               "how hot is this relative to everything else", which absolute
//               size cannot (perspective confounds size in a 3D camera).
//               Logo colours are preserved: the ring is separate geometry.
//
// Deliberately NOT used: colour (would overwrite brand identity) and
// transparency (fading out quiet nodes hides exactly what a stale dataset
// makes most interesting to notice).
//
// Both are pure functions of node.activity — no state, no per-frame cost.

import * as THREE from "three";

/**
 * Compute the log-scale multiplier for a node sprite.
 *
 * @param activity  node.activity (may be undefined)
 * @returns 1.0 (unknown/zero activity) up to MAX_SCALE for the busiest node.
 */
export function activityScale(
  activity: { addresses: number } | undefined | null
): number {
  if (!activity || !(activity.addresses > 0)) return BASE_SCALE;

  // log10 of addresses, floor at log10(MIN_ACTIVE) ≈ 2.0 (= 100 addresses)
  const x = Math.max(Math.log10(activity.addresses), MIN_LOG);

  const t = (x - MIN_LOG) / (MAX_LOG - MIN_LOG); // 0..1
  const scaled = BASE_SCALE + t * (MAX_SCALE - BASE_SCALE);
  return Math.min(MAX_SCALE, scaled);
}

export const BASE_SCALE = 1.0;
export const MAX_SCALE = 2.5;
// measured field: min>0 = 2 (QuickSwap/Bao), max = 176,614 (Tether, 2026-12-25)
const MIN_LOG = 2.0;
const MAX_LOG = Math.log10(180000);

/**
 * Build a THREE.RingGeometry-derived arc mesh showing a percentile halo.
 *
 * Full circle at p=1 (Tether). Empty ring at p=0 (ZeroSwap). The ring is a
 * THREE.Mesh in the XY plane facing +Z, additive-blended, brighter than the
 * sprite backdrop.
 *
 * @param percentile 0..1 of the activity field
 * @param radius     world-space radius (must exceed the sprite's half-height)
 * @param color      hex string
 * @returns THREE.Mesh or null when percentile <= 0
 */
export function buildActivityHalo(
  percentile: number,
  radius: number,
  color: string
): THREE.Mesh | null {
  if (!(percentile > 0)) return null;

  const thetaLength = Math.max(0.02, Math.min(1, percentile)) * Math.PI * 2;
  const inner = radius;
  const outer = radius + ringThickness(radius);

  const geo = new THREE.RingGeometry(inner, outer, 64, 1, 0, thetaLength);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

/** Ring width grows slightly with sprite size so it stays legible at scale. */
function ringThickness(radius: number): number {
  return Math.max(1.2, radius * 0.12);
}

/**
 * Percentile rank of a node within the measured field (0..1).
 * Rank-of-log-scale, so the ordering matches the size channel.
 */
export function activityPercentile(
  activity: { addresses: number } | undefined | null
): number {
  if (!activity || !(activity.addresses > 0)) return 0;

  const t = (Math.log10(activity.addresses) - MIN_LOG) / (MAX_LOG - MIN_LOG);
  return Math.max(0, Math.min(1, t));
}

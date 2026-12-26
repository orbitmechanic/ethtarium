// Graph model: the rendering layer over the curated dataset in localDB.ts.
//
// The base dataset stores a bridge as ONE node attached to every network it
// spans. Rendering treats it differently: a bridge has a contract on each
// network it touches, so it becomes one endpoint node per network, each
// "hosted" on that network, with a `bridge-link` edge between the endpoints.
// That lets each endpoint live inside its network's cluster while the
// bridge-link stretches across the gap between clusters.
//
// Everything that reads the base dataset for the node card / search still
// uses localDB directly; only the 3D graph consumes this module.

import { nodes, links } from "./localDB";
import type { Node, Link, Any } from "../types";

export type GNode = Node & {
  /** Set on bridge endpoints: the base bridge node id. */
  baseId?: string;
  /** Set on bridge endpoints and used for layout: the network id. */
  hostNetwork?: string;
};

const idOf = (x: Any): string => (x && x.id ? x.id : x);

const nodeById = new Map<string, Node>(nodes.map((n) => [n.id, n]));

// ---------------------------------------------------------------------------
// Bridge endpoints
// ---------------------------------------------------------------------------

/** Networks each bridge touches, from the base `bridge` links (network → bridge). */
const bridgeHosts = new Map<string, string[]>();
/** The base link that carried `primary: true` for a bridge, if any. */
const bridgePrimaryHost = new Map<string, string>();

for (const l of links) {
  if (l.type !== "bridge") continue;
  const b = idOf(l.target);
  const net = idOf(l.source);
  const arr = bridgeHosts.get(b) || [];
  if (!arr.includes(net)) arr.push(net);
  bridgeHosts.set(b, arr);
  if (l.primary) bridgePrimaryHost.set(b, net);
}

/** Bridges with at least two hosts get split into per-network endpoints. */
export const splitBridges = new Set<string>(
  [...bridgeHosts.entries()].filter(([, hosts]) => hosts.length >= 2).map(([b]) => b)
);

const endpointId = (bridgeId: string, networkId: string) =>
  `${bridgeId}__${networkId}`;

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

export const graphNodes: GNode[] = [];

for (const n of nodes) {
  if (n.group === 1 && splitBridges.has(n.id)) {
    const hosts = bridgeHosts.get(n.id)!;
    for (const h of hosts) {
      const hostLabel = nodeById.get(h)?.label || h;
      graphNodes.push({
        ...n,
        id: endpointId(n.id, h),
        label: `${n.label} · ${hostLabel}`,
        baseId: n.id,
        hostNetwork: h,
      });
    }
    continue;
  }
  graphNodes.push(n);
}

/** Host networks for any rendered node: used for filtering and clustering. */
export const hostsOf = new Map<string, string[]>();
for (const n of graphNodes) {
  if (n.group === 0) {
    hostsOf.set(n.id, [n.id]);
  } else if (n.hostNetwork) {
    hostsOf.set(n.id, [n.hostNetwork]);
  }
}

// Non-bridge members: every network that has a hosted-on edge to them.
for (const l of links) {
  if (l.type !== "hosted-on") continue;
  const net = idOf(l.source);
  const member = idOf(l.target);
  if (hostsOf.has(member)) continue;
  const arr = hostsOf.get(member) || [];
  if (!arr.includes(net)) arr.push(net);
  hostsOf.set(member, arr);
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export const graphLinks: Link[] = [];

const pushLink = (l: Link) => graphLinks.push(l);

// 1. Bridge edges: network → endpoint (one per host network).
for (const l of links) {
  if (l.type !== "bridge") continue;
  const b = idOf(l.target);
  if (!splitBridges.has(b)) {
    pushLink({ ...l });
    continue;
  }
  const net = idOf(l.source);
  pushLink({ ...l, target: endpointId(b, net) });
}

// 2. Endpoint-to-endpoint links for each split bridge (chain across hosts).
for (const b of splitBridges) {
  const hosts = bridgeHosts.get(b)!;
  for (let i = 0; i < hosts.length - 1; i++) {
    pushLink({
      source: endpointId(b, hosts[i]),
      target: endpointId(b, hosts[i + 1]),
      type: "bridge-link",
      distance: 620,
    } as Link);
  }
}

// 3. All other link types. `bridge` links were consumed above.
const hostsOfBridge = (b: string) => bridgeHosts.get(b) || [];

for (const l of links) {
  if (l.type === "bridge") continue;
  const s = idOf(l.source);
  const t = idOf(l.target);

  if (l.type === "related") {
    const sSplit = splitBridges.has(s);
    const tSplit = splitBridges.has(t);
    if (sSplit && tSplit) {
      const shared = hostsOfBridge(s).filter((h) => hostsOfBridge(t).includes(h));
      for (const h of shared) {
        pushLink({ ...l, source: endpointId(s, h), target: endpointId(t, h) });
      }
      if (!shared.length) {
        // no shared network: tie the primary endpoints together
        pushLink({
          ...l,
          source: endpointId(s, bridgePrimaryHost.get(s) || hostsOfBridge(s)[0]),
          target: endpointId(t, bridgePrimaryHost.get(t) || hostsOfBridge(t)[0]),
        });
      }
    } else if (sSplit) {
      for (const h of hostsOfBridge(s)) {
        pushLink({ ...l, source: endpointId(s, h), target: t });
      }
    } else if (tSplit) {
      for (const h of hostsOfBridge(t)) {
        pushLink({ ...l, source: s, target: endpointId(t, h) });
      }
    } else {
      pushLink({ ...l });
    }
    continue;
  }

  pushLink({ ...l });
}

// ---------------------------------------------------------------------------
// Lookups used by the map
// ---------------------------------------------------------------------------

export const graphNodeById = new Map<string, GNode>(
  graphNodes.map((n) => [n.id, n as GNode])
);

export function getGraphNode(id: string): GNode | undefined {
  return graphNodeById.get(id);
}

/** Where a search selection should land: base bridge ids map to the primary
 *  endpoint, everything else is itself. */
export function selectableNodeId(id: string): string {
  if (graphNodeById.has(id)) return id;
  if (splitBridges.has(id)) {
    const net = bridgePrimaryHost.get(id) || (bridgeHosts.get(id) || [])[0];
    if (net) return endpointId(id, net);
  }
  return id;
}

// ---------------------------------------------------------------------------
// Cluster anchors — where each network sits in 3D.
// ---------------------------------------------------------------------------

/** Deterministic network anchor positions on a Fibonacci sphere. */
export function anchorPositions(networkIds: string[]): Map<string, { x: number; y: number; z: number }> {
  const out = new Map<string, { x: number; y: number; z: number }>();
  const n = networkIds.length;
  // Sphere radius. Tuned with the anchor spring (ANCHOR_STRENGTH in map.tsx):
  // 5 networks → ~447 between anchors vs ~150 mean member drift, so each
  // cluster stays distinct with space between for bridge spans. Scales up
  // automatically when more networks enter the dataset.
  const R = 500;
  for (let i = 0; i < n; i++) {
    // Fibonacci sphere: golden-angle spiral, evenly spaced on the sphere.
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * 2.399963229728653; // golden angle
    out.set(networkIds[i], {
      x: Math.cos(theta) * r * R,
      y: y * R,
      z: Math.sin(theta) * r * R,
    });
  }
  return out;
}

/** Primary host network of a rendered node, for clustering + search. */
export function primaryHostOf(n: GNode): string {
  if (n.group === 0) return n.id;
  if (n.hostNetwork) return n.hostNetwork;
  const base = n.baseId ?? n.id;
  const hosts = hostsOf.get(base) || hostsOf.get(n.id) || [];
  // prefer the link flagged primary in the base dataset
  for (const l of links) {
    if (idOf(l.target) === base && l.primary) return idOf(l.source);
  }
  return hosts[0] || "";
}

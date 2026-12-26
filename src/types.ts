// Shared shapes for the dataset in helpers/localDB.ts.
// (Previously these were written inline in loose JS and never declared globally.)

export type GraphNode = {
  id: string;
  group: number;
  label: string;
  subgroup?: string;
  level?: number;
  chainId?: number | string;
  short?: string;
  img?: string;
  imgOnline?: string;
  url?: string;
  explorer?: string;
  graphUrl?: string;
  query?: string;
  search?: string;
  widget?: string;
  contract?: string;
  /**
   * Measured on-chain activity for the node's Ethereum token contract:
   * ERC-20 Transfer events over 24 h (see scripts/measure-activity.mjs).
   * Absent = not measured (networks, bridges, apps without a token here).
   */
  activity?: Activity;
};

/** 24 h on-chain activity snapshot for one node. */
export type Activity = {
  /** Distinct addresses in Transfer from/to over the window. */
  addresses: number;
  /** Transfer event count over the window. */
  transfers: number;
  /** Measurement date, ISO (YYYY-MM-DD). */
  asOf: string;
};

/**
 * Every edge runs from the more foundational end to the more dependent one:
 *
 *  - "hosted-on": source = network, target = project.        network → project
 *      "this project runs on this network"
 *  - "bridge":    source = network, target = bridge.         network → bridge
 *      "this bridge reaches this network". A bridge lists every network it
 *      spans, so a bridge joining two chains is the path
 *      network ← bridge → network (two edges of type "bridge").
 *  - "related":   source = parent dapp, target = child dapp.  dapp → dapp
 *      e.g. Maker → Dai (Maker issues Dai).
 *
 * `primary: true` marks the canonical network for a node that sits on several
 * (chainlink is on four). getNetwork()/getExplorer() read it, so the answer no
 * longer depends on the order of this array.
 */
export type LinkType = "hosted-on" | "bridge" | "bridge-link" | "related";

export type GraphLink = {
  /** Network, or the parent dapp ("related"). */
  source: any;
  /** The project / bridge / child dapp this edge points at. */
  target: any;
  type: LinkType;
  /** Canonical network for a node reachable from several. */
  primary?: boolean;
  strength?: number;
  distance?: number;
  curvature?: number;
  rotation?: number;
  contract?: string;
  contract1?: string;
};

// Historical alias used across the original code.
export type Node = GraphNode;
export type Link = GraphLink;
export type Any = any;

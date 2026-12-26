import type { Node, Link, Any } from "../types";
import { nodes, links, options } from "./localDB";

export function getNode(nodeId: string) {
  // Bridge endpoints rendered by graphModel carry an id of the form
  // "<bridge>__<network>"; the node card wants the underlying base node.
  const base = nodeId && nodeId.includes("__") ? nodeId.split("__")[0] : nodeId;
  let node: Node = nodes.find((x) => x.id === nodeId); //Node|null give error
  if (!node && base !== nodeId) node = nodes.find((x) => x.id === base);
  return node;
}

export const networks = nodes.filter((x) => x.group === 0);
export const bridges = nodes.filter((x) => x.group === 1);
export const dApps = nodes.filter((x) => x.group !== 1 && x.group !== 0);
export const subOptions = function (group) {
  return options.find((i) => i.value === group).subgroups;
};

// Link endpoints may be ids or already-resolved node objects (d3 mutates
// links in place, replacing ids with objects). Always normalise.
const idOf = (x: Any): string => (x && x.id ? x.id : x);

export async function fetchGeckoData(
  typeOfRequest: string,
  nodeId: string | null
) {
  const geckoAPI = [
    {
      type: "coin",
      url: "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=".concat(
        nodeId
      ),
    },
    { type: "global", url: "https://api.coingecko.com/api/v3/global" },
  ];
  let url = geckoAPI.find((x) => x.type === typeOfRequest);
  // console.log('fetching ',url.url)
  const data: Any | null = await Promise.all([
    fetch(url.url).then((data) => data.json()),
  ]);
  if (!data) {
    return false;
  }
  if (typeOfRequest === "coin") {
    return data[0][0];
  } else {
    return data;
  }
}

// ---------------------------------------------------------------------------
// Edge model (see types.ts):
//   hosted-on : source = network, target = project      (network hosts project)
//   bridge    : source = network, target = bridge       (bridge reaches network)
//   related   : source = parent dapp, target = child dapp
// ---------------------------------------------------------------------------

/** Every link that touches a node, in either direction. */
export function getLinksFor(nodeId: string): Link[] {
  return links.filter(
    (l) => idOf(l.source) === nodeId || idOf(l.target) === nodeId
  );
}

/** All network ids a node sits on (its hosts). Bridges and projects alike. */
export function getNetwork(nodeId: string): string[] {
  const out: string[] = [];
  for (const l of links) {
    if (idOf(l.target) === nodeId && (l.type === "hosted-on" || l.type === "bridge")) {
      out.push(idOf(l.source));
    }
  }
  return out;
}

/**
 * The canonical network for a node: the edge flagged `primary`. Falls back to
 * the first host when a dataset entry forgot its flag.
 */
export function getPrimaryNetwork(nodeId: string): string {
  const edge = links.find((l) => idOf(l.target) === nodeId && l.primary === true);
  if (edge) return idOf(edge.source);
  const hosts = getNetwork(nodeId);
  return hosts.length ? hosts[0] : "";
}

/** Nodes the given node points at (network → its projects/bridges; dapp → child dapp). */
export function getChilds(nodeId: string) {
  let childs: Any[] = [];
  for (const l of links) {
    if (idOf(l.source) === nodeId) {
      const child = getNode(idOf(l.target));
      if (child) childs.push(child);
    }
  }
  return childs;
}

export function getNodesFiltered(networks, _subgroups?) {
  let nodesFiltered = nodes.reduce((nodesFiltered: any[], node) => {
    if (networks.includes(node.group)) {
      nodesFiltered.push(node);
    }
    return nodesFiltered;
  }, []);
  return nodesFiltered;
}

export function getNodesNetworks(networkFilter): any[] {
  let dapps = networkFilter.reduce((dapps, network) => {
    dapps.push(getNode(network));
    dapps.push(getChilds(network));
    return dapps;
  }, []);

  let merged = [].concat.apply([], dapps);
  let unique = [...new Set(merged)];
  // console.log('nodos: ',unique)
  return unique;
}

/** Network id for a node, then the explorer URL of that network. */
export function getExplorer(nodeId: string) {
  const networkId = getPrimaryNetwork(nodeId);
  if (!networkId) return false;
  const net = getNode(networkId);
  if (net && net.explorer) return net.explorer;
  return false;
}

/** Every link touching a node that is NOT a host edge (i.e. bridge / related). */
export function getCrossLinks(nodeId: string): Link[] {
  return links.filter(
    (l) =>
      (idOf(l.target) === nodeId || idOf(l.source) === nodeId) &&
      l.type !== "hosted-on"
  );
}

// ---------------------------------------------------------------------------
// Human-readable descriptions used by the node card.
// ---------------------------------------------------------------------------

/** "on Ethereum · bridged to xDai, Polygon" style summary. */
export function describeLinks(nodeId: string): string[] {
  const lines: string[] = [];
  const node = getNode(nodeId);
  if (!node) return lines;

  const hosts = getNetwork(nodeId);
  const labels = hosts.map((id) => (getNode(id) || ({} as Any)).label || id);

  // A bridge spanning several networks reads better as "bridges A <-> B"
  // than as "runs on A, B" — and avoids saying the same thing twice.
  if (node.group === 1 && hosts.length > 1) {
    lines.push(`${node.label} bridges ${labels.join(" ↔ ")}`);
  } else if (hosts.length) {
    lines.push(`${node.label} runs on ${labels.join(", ")}`);
  }

  for (const l of getCrossLinks(nodeId)) {
    if (l.type === "related") {
      const other = idOf(l.source) === nodeId ? idOf(l.target) : idOf(l.source);
      const otherNode = getNode(other);
      if (otherNode) lines.push(`related to ${otherNode.label}`);
    }
  }

  return lines;
}

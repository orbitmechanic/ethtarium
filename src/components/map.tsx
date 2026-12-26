import React, { useState, useEffect, useRef } from "react";
import { options } from "../helpers/localDB";
import {
  graphNodes as nodes,
  graphLinks as links,
  anchorPositions,
  primaryHostOf,
  selectableNodeId,
  cloudHomes,
  bridgeLinkRest,
} from "../helpers/graphModel";
import { forceX, forceY, forceZ, forceCollide } from "d3-force-3d";
import ForceGraph3D from "3d-force-graph";
import Filters from "./filters";
import * as THREE from "three";
import CircularProgress from "@material-ui/core/CircularProgress";
// import SpriteText from 'three-spritetext';

import { getNode, getNodesNetworks } from "../helpers/mapHelpers";
import { resolveMiniImage } from "../helpers/images";
import { activityPercentile, buildActivityHalo } from "../helpers/activityVisuals";
import type { Node, Link, Any } from "../types";

function allSubgroups(): string[] {
  const flat: string[] = [];
  for (const opt of options) for (const sg of opt.subgroups) flat.push(sg);
  return [...new Set(flat)];
}

function Map(props) {
  // All group-0 nodes are networks: chains, sidechains AND rollups. The 2021
  // code only listed "chain" (Ethereum, Bitcoin, BSC) and bolted sidechains on
  // separately, which dropped Optimism (a rollup) and its children entirely.
  let blockchainNames = nodes
    .filter((x) => x.group === 0)
    .map((x) => x.id);
  // Start with every category turned on so the whole galaxy is visible on
  // load; the drawer's checkboxes narrow it down. (The 2021 default was
  // ["chain"], which showed only Ethereum / Bitcoin / BSC.)
  const [filter, setFilter] = useState<string[]>(() => allSubgroups());
  const [blockchainFilter, setBlockchainFilter] = useState(blockchainNames);
  const [loading, setLoading] = useState(false);

  type Node = {
    id: string,
    group: number,
    label: string,
    level: number,
    imgOnline: string,
    url: string,
  };
  type Link = {
    target: string,
    source: string,
    strength: number,
    contract?: string,
  };

  function handleFilter(filters: Any) {
    setFilter(filters);
  }

  function handleNetworkChange(filters: any) {
    setBlockchainFilter(filters);
  }

  function selectNode(id) {
    // Base bridge ids (e.g. "connext") are split into per-network endpoints
    // for rendering; land the selection on the primary endpoint.
    const gid = selectableNodeId(id);
    props.onNodeSelected(gid);
    let nodeI = getNode(gid);
    graph.current.then((graph) => {
      const dataRendered = graph.graphData();
      if (!dataRendered.nodes.includes(nodeI)) {
        addNode(graph, dataRendered, nodeI);
      }
      focusNode(graph, nodeI);
    });
  }

  function focusNode(graph, node) {
    // console.log('flying into ',node.id)
    const distance = 125;
    const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z);
    graph.cameraPosition(
      { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio }, // new position
      node, // lookAt ({ x, y, z })
      2000 // ms transition duration
    );
  }

  let graph = useRef(null);
  // Create the graph exactly once. (No dependency array here previously meant
  // a NEW ForceGraph3D instance on every render — and selecting a node
  // re-renders Map — so ghost instances stacked up: duplicate canvases, stuck
  // selections after the second pick, and orphaned particle animations from
  // old hover states that look like pulsing vectors between nodes.)
  useEffect(() => {
    graph.current = create3dGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function filterNodes() {
    // A node is shown when it is a selected network or sits on one, and its
    // subgroup is ticked. hostNetwork lives on the rendered node (bridge
    // endpoints carry their host directly), so filtering an endpoint away is
    // the same test as filtering its bridge.
    const netSet = new Set(blockchainFilter);
    const subSet = new Set(filter);
    const filteredNodes = nodes.filter((node) => {
      if (!subSet.has(node.subgroup)) return false;
      if (node.group === 0) return netSet.has(node.id);
      const host = node.hostNetwork || primaryHostOf(node);
      return netSet.has(host) || netSet.has(node.id);
    });

    // Keep a link only when both endpoints survived. d3 replaces ids with
    // node objects once the graph is running, so normalise both shapes.
    const ids = new Set(filteredNodes.map((x) => x.id));
    const idOf = (x: any) => (x && x.id ? x.id : x);
    const filteredLinks = links.filter(
      (l: any) => ids.has(idOf(l.source)) && ids.has(idOf(l.target))
    );
    return [filteredNodes, filteredLinks];
  }

  function addNode(graph, dataRendered, node) {
    // first search wont show the stripe, is there, but needs double search.. (?)
    // it wont graph the links!!!

    // console.log('starts with ',dataRendered.links.length)
    let addLinks = links.filter(
      (x) => x.source.id === node.id || x.source === node.id
    );
    dataRendered.nodes.push(node);
    dataRendered.links.concat(addLinks);
    // console.log(node)
    // console.log(addLinks)
    // console.log(dataRendered)
    graph.graphData({
      nodes: [...dataRendered.nodes],
      links: [...dataRendered.links],
    });
  }

  async function create3dGraph() {
    setLoading(true);

    const [filteredNodes, filteredLinks] = filterNodes();
    const gData = {
      nodes: filteredNodes,
      links: filteredLinks,
    };
    // console.log('gData',gData)

    //handle selections and effects on particular nodes
    const highlightNodes = new Set();
    const highlightLinks = new Set();
    let hoverNode: string | null = null;
    let selectedNodes = new Set();

    const spaceHolder: HTMLElement | null = document.getElementById("3d-graph");

    // VR (needs 3d-force-graph-vr package)
    // replace ForceGraph3D with ForceGraphVR()

    // controlType "fly": free-flight camera (WASD move, R|F up|down,
    // Q|E roll, arrows pitch/yaw, mouse-drag looks). Built into
    // three-render-objects — no new dependency.
    const graph2 = (ForceGraph3D as any)()(spaceHolder, { controlType: "fly" })
      // .nodeRelSize(node => node.group===0? 100 : 4) // not working!!
      .backgroundColor('#0c002e')  // changes the bg color
      // show label + measured activity on hover
      .nodeLabel((node: any) => {
        const a = node.activity;
        if (!a) return node.label || node.id;
        const n = (v: number) => v.toLocaleString("en-US");
        return (
          `${node.label || node.id}<br/>` +
          `<small>${n(a.addresses)} addresses · ${n(a.transfers)} transfers · 24 h (as of ${a.asOf})</small>`
        );
      })
      // .nodeAutoColorBy('group') // Color by group attr
      // Images as sprites, sized by on-chain activity; halo ring = percentile
      .nodeThreeObject((node: any) => {
        const imageUrl = resolveMiniImage(node && node.img);

        const imgTexture = new THREE.TextureLoader().load(imageUrl);
        const material = new THREE.SpriteMaterial({
          map: imgTexture,
          color: 0xffffff,
        });
        const sprite = new THREE.Sprite(material);

        // Halo + logo as siblings in a Group: both must be Sprites so they
        // billboard. (Parenting the halo to the logo sprite multiplied its
        // scale by the logo's, blowing the arc up to thousands of units and
        // making it invisible. As siblings, scales are independent.)
        const BASE = node.group === 0 ? 60 : 32;

        const group = new THREE.Group();
        group.add(sprite); // logo (scale set below)

        if (node.group !== 0 && node.activity) {
          const pct = activityPercentile(node.activity);
          const halo = buildActivityHalo(pct, BASE);
          if (halo) group.add(halo);
        }

        sprite.scale.set(BASE, BASE, 1);
        return group;
      })
      // Effects and text on hover
      .onNodeClick((node: any, event: any) => {
        if (event.ctrlKey || event.shiftKey || event.altKey) {
          // multi-selection
          selectedNodes.has(node)
            ? selectedNodes.delete(node)
            : selectedNodes.add(node);
        } else {
          // single-selection
          props.onNodeSelected(node.id);
          const untoggle = selectedNodes.has(node) && selectedNodes.size === 1;
          selectedNodes.clear();
          !untoggle && selectedNodes.add(node);
        }
        focusNode(graph2, node);
        // graphInSpace(graph2, 'whatTo', node)
        // updateHighlight(); //not sure if useful here
      })
      .onNodeHover((node: any) => {
        if ((!node && !highlightNodes.size) || (node && hoverNode === node))
          return;
        highlightNodes.clear();
        highlightLinks.clear();
        // console.log('hover: ',node.id)
        let otros: Array<any> = [];
        gData.links.reduce((neighborsLinks: any, link: any) => {
          if (node.id === link.target.id || node.id === link.source.id) {
            otros.push(link);
          }
          return otros;
        }, {});
        otros.forEach((link) => highlightLinks.add(link));
        hoverNode = node || null;
        updateHighlight();
      })
      .linkWidth((link: any) => {
        if (highlightLinks.has(link)) return 1.2;
        switch (link.type) {
          case "bridge":
            return 1.0;
          case "bridge-link":
            return 1.4;
          case "related":
            return 0.8;
          case "hosted-on":
          default:
            return 0.4;
        }
      })
      .linkCurvature("curvature")
      .linkCurveRotation("rotation")
      // Edge type is visible: hosted-on (dim), bridge (magenta), related (violet).
      .linkColor((link: any) => {
        if (highlightLinks.has(link)) return "#ffffff";
        switch (link.type) {
          case "bridge":
            return "#e000ca";
          case "bridge-link":
            return "#ff7ae0"; // the span across the gap between clusters
          case "related":
            return "#9b8cff";
          case "hosted-on":
          default:
            return "#3d2e6b";
        }
      })
      .linkLabel((link: any) => {
        const from = link.source && link.source.id ? link.source.id : link.source;
        const to = link.target && link.target.id ? link.target.id : link.target;
        return `${from} \u2192 ${to} (${link.type || "hosted-on"})`;
      })
      // Arrows point parent -> child so "runs on" reads in the right direction.
      .linkDirectionalArrowLength((link: any) => (link.type === "hosted-on" ? 4 : 0))
      .linkDirectionalArrowRelPos(1)
      .linkDirectionalArrowColor(() => "#9b8cff")
      .linkDirectionalParticles((link: any) => (highlightLinks.has(link) ? 3 : 0))
      .linkDirectionalParticleWidth(3)

      // Graph it
      .graphData(gData);

    graph2.onBackgroundClick(zoomOut);

    // Free-flight tuning: three-render-objects' defaults (300 u/s, roll π/6)
    // assume small scenes. Movement speed is scaled to the ~2600-unit
    // cluster sphere; dragToLook frees the mouse from a look key.
    const controls = graph2.controls();
    if (controls) {
      controls.movementSpeed = 320;
      controls.rollSpeed = 1.0;
      controls.dragToLook = true;
    }

    // While typing in the drawer's search box or checkboxes, WASD must not
    // move the camera. FlyControls listens on window in the bubble phase, so
    // a capture-phase listener gets the event first and flips the controls
    // off whenever focus sits in an editable field.
    if (controls) {
      const keyGuard = (e: KeyboardEvent) => {
        if (e.type !== "keydown") return;
        const t = e.target as HTMLElement | null;
        const typing = !!t?.closest?.("input, textarea, select, [contenteditable]");
        controls.enabled = !typing;
      };
      window.addEventListener("keydown", keyGuard, true);
      (graph2 as any).__keyGuard = keyGuard; // teardown handle
    }

    // Frame the whole cluster sphere. three-forcegraph's auto-framing assumes
    // cbrt(N)·170 distance, which lands the camera INSIDE a clustered layout
    // (the "too close" effect) — set an explicit viewpoint instead.
    graph2.cameraPosition({ x: 0, y: 1400, z: 4600 }, { x: 0, y: 0, z: 0 }, 0);

    // ---- Spatial clustering ------------------------------------------------
    // Every node gets its OWN home position on a sphere around its network's
    // centre (cloudHomes). Pulling everything toward one shared anchor point
    // collapses clusters into flat discs; individual homes give each cloud
    // real volume. A spring holds nodes at their homes, pairwise repulsion
    // (charge) and collision stop clumping, and a soft radial "balloon"
    // field pushes nodes off the cloud core and reels in strays past the
    // shell. Networks are pinned at the cloud centres.
    const homes = cloudHomes(filteredNodes as any[]);
    const CLOUD_SPRING = 1.0;
    const homeOf = (n: any) => homes.homes.get(n.id);

    for (const n of filteredNodes as any[]) {
      const h = homeOf(n);
      if (h) { n.x = h.x; n.y = h.y; n.z = h.z; } // start near the final layout
      if (n.group === 0) { n.fx = h.x; n.fy = h.y; n.fz = h.z; } // networks pinned
    }

    const strengthOf = (n: any) => (homeOf(n) ? CLOUD_SPRING : 0);
    graph2.d3Force("x", forceX((n: any) => homeOf(n)?.x ?? 0).strength(strengthOf));
    graph2.d3Force("y", forceY((n: any) => homeOf(n)?.y ?? 0).strength(strengthOf));
    graph2.d3Force("z", forceZ((n: any) => homeOf(n)?.z ?? 0).strength(strengthOf));

    // per-node repulsion + collision: no two sprites share the same spot
    graph2.d3Force("charge").strength(-120).distanceMax(800);
    graph2.d3Force("collide", forceCollide((n: any) => (n.group === 0 ? 35 : 16)));

    // Balloon field: outward push below 55% of the cloud radius, inward pull
    // beyond the radius — nodes populate the whole ball, not just the skin.
    // Precomputed once; the force closure only iterates this flat array.
    // (No `new Map` here: this component is itself named Map.)
    const balloonMeta: { n: any; centre: any; radius: number }[] = [];
    for (const n of filteredNodes as any[]) {
      if (n.group === 0) continue;
      const host = primaryHostOf(n);
      const radius = homes.radii.get(host) || 0;
      const centre = homes.centres.get(host);
      if (!centre || !radius) continue;
      balloonMeta.push({ n, centre, radius });
    }
    graph2.d3Force("balloon", (alpha: number) => {
      for (const { n, centre, radius } of balloonMeta) {
        const dx = n.x - centre.x, dy = n.y - centre.y, dz = n.z - centre.z;
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        if (r < radius * 0.55) {
          const k = 2 * (1 - r / (radius * 0.55));
          n.vx += (dx / r) * k * alpha;
          n.vy += (dy / r) * k * alpha;
          n.vz += (dz / r) * k * alpha;
        } else if (r > radius) {
          const k = 4 * ((r - radius) / radius);
          n.vx -= (dx / r) * k * alpha;
          n.vy -= (dy / r) * k * alpha;
          n.vz -= (dz / r) * k * alpha;
        }
      }
    });

    graph2.d3ReheatSimulation();

    // Force distance — rest lengths matched to the cloud geometry. Edges
    // into a node's PRIMARY cloud rest at that cloud's radius (the distance
    // the node actually sits from its centre); cross-cloud edges (secondary
    // hosts, bridge-links) rest at a fraction of the gap they span. Without
    // this, the original ~100-unit rest lengths drag members back toward a
    // flat clump around the anchor and defeat the 3D layout.
    const anchors = anchorPositions(nodes.filter((n) => n.group === 0).map((n) => n.id));
    const idOf = (x: any) => (x && x.id ? x.id : x);
    // id → node lookup (plain object: this component shadows `Map`)
    const byId: Record<string, any> = {};
    for (const n of nodes as any[]) byId[n.id] = n;
    const restFor = (l: any): number => {
      if (l.type === "bridge-link") return bridgeLinkRest(l, anchors);
      const t = byId.get(idOf(l.target));
      if (t && (l.type === "hosted-on" || l.type === "bridge")) {
        const tHost = primaryHostOf(t);
        if (tHost === idOf(l.source)) {
          return homes.radii.get(tHost) || l.distance || 100;
        }
        // secondary host / cross-cloud edge: span between the two clouds
        const a = anchors.get(idOf(l.source));
        const b = anchors.get(tHost);
        if (a && b) return 0.7 * Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      }
      return l.distance || 100;
    };
    graph2.d3Force("link").distance(restFor);

    // ---- Resize ------------------------------------------------------------
    // three-render-objects takes window.innerWidth/innerHeight once at
    // construction and only changes size when width()/height() are called.
    // The window listener keeps the canvas in step with the browser window
    // (reading the container would be circular: the graph writes its own
    // pixel size into it).
    const onResize = () => {
      graph2.width(window.innerWidth).height(window.innerHeight);
    };
    window.addEventListener("resize", onResize);
    (graph2 as any).__resizeHandler = onResize;

    setLoading(false);
    zoomOut();
    return graph2;

    function zoomOut() {
      // 300 px breathing room; the default (10 px) framed the sphere
      // edge-to-edge and read as "camera too close".
      graph2.zoomToFit(100, 300);
    }

    function updateHighlight() {
      // trigger update of highlighted objects in scene
      graph2
        .linkWidth(graph2.linkWidth())
        .linkDirectionalParticles(graph2.linkDirectionalParticles());
    }
  }

  return (
    <div className="App">
      <Filters
        networks={blockchainNames}
        nodes={nodes}
        blockchainFilter={blockchainFilter}
        onFilters={handleFilter}
        onBlockchainFilter={handleNetworkChange}
        selectNode={selectNode}
        account={props.account}
        logout={props.logoutOfWeb3Modal}
        load={props.loadWeb3Modal}
        network={props.network}
      />

      {/*show in complete screen or make a loading icon inside the render*/}
      {loading ? (
        <div className="overlay" id="3d-graph">
          <CircularProgress />
        </div>
      ) : (
        <div id="3d-graph"></div>
      )}

      {/* Edge legend: what the lines mean and which way they point. */}
      <div className="link-legend" aria-label="Edge legend">
        <div className="link-legend-row">
          <span className="link-swatch link-swatch--hosted" /> network → project
          <em>runs on</em>
        </div>
        <div className="link-legend-row">
          <span className="link-swatch link-swatch--bridge" /> network → bridge
          <em>reaches network</em>
        </div>
        <div className="link-legend-row">
          <span className="link-swatch link-swatch--bridgelink" /> bridge
          endpoint → endpoint <em>spans the gap</em>
        </div>
        <div className="link-legend-row">
          <span className="link-swatch link-swatch--related" /> dapp → dapp
          <em>related</em>
        </div>
        <div className="link-legend-row link-legend-row--gap">
          <span className="halo-demo" /> arc sweep + colour = 24 h on-chain
          activity (log scale)
        </div>
      </div>
    </div>
  );
}
export default React.memo(Map);

//Post processing   // connect web3-modal > see connected network > Shine and show assets and reach
//   const bloomPass = new UnrealBloomPass();
// bloomPass.strength = 3;
// bloomPass.radius = 1;
// bloomPass.threshold = 0.1;
// graph2.postProcessingComposer().addPass(bloomPass);

// function graphInSpace(graph, whatTo, where){
//   graph
//     .nodeThreeObject(where => {
//       const sprite = new SpriteText(whatTo);
//       sprite.material.depthWrite = false; // make sprite background transparent
//       sprite.color = 'white';
//       sprite.textHeight = 8;
//       return sprite;
//     })
// }

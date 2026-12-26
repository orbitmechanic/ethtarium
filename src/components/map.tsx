import React, { useState, useEffect, useRef } from "react";
import { options } from "../helpers/localDB";
import {
  graphNodes as nodes,
  graphLinks as links,
  anchorPositions,
  primaryHostOf,
  selectableNodeId,
} from "../helpers/graphModel";
import { forceX, forceY, forceZ } from "d3-force-3d";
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

    const graph2 = (ForceGraph3D as any)()(spaceHolder)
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

    //Force distance
    graph2
      .d3Force("link")
      // .distance(100);
      .distance((link) => (link.distance ? link.distance : 100));

    // ---- Spatial clustering ------------------------------------------------
    // Each network owns a spot on a Fibonacci sphere, and its children are
    // pulled toward that spot with a weak x/y/z spring. Networks stay pinned
    // (they ARE the anchors); members drift, so bridge endpoints sit near the
    // edge of their network's cluster and the bridge-link stretches across
    // the gap. forceX/Y/Z come from d3-force-3d, which ships inside
    // 3d-force-graph's own dependency tree — no new package.
    const networkIds = nodes.filter((n) => n.group === 0).map((n) => n.id);
    const anchors = anchorPositions(networkIds);
    const ANCHOR_STRENGTH = 0.3; // tuned: cluster drift ~150 vs ~450 anchor separation

    // Pin each network at its anchor: no drift, fixed coords.
    for (const n of filteredNodes as any[]) {
      if (n.group === 0) {
        const a = anchors.get(n.id);
        if (a) { n.fx = a.x; n.fy = a.y; n.fz = a.z; }
      }
    }

    const hostOf = (n: any): string => {
      if (n.group === 0) return n.id;
      if (n.hostNetwork) return n.hostNetwork;
      return primaryHostOf(n);
    };

    if (anchors.size) {
      const anchorOf = (n: any) => anchors.get(hostOf(n));
      const strengthOf = (n: any) => (anchorOf(n) ? ANCHOR_STRENGTH : 0);
      graph2.d3Force(
        "x",
        forceX((n: any) => anchorOf(n)?.x ?? 0).strength(strengthOf)
      );
      graph2.d3Force(
        "y",
        forceY((n: any) => anchorOf(n)?.y ?? 0).strength(strengthOf)
      );
      graph2.d3Force(
        "z",
        forceZ((n: any) => anchorOf(n)?.z ?? 0).strength(strengthOf)
      );
      graph2.d3ReheatSimulation();
    }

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
      //graph2.onEngineStop(() => graph2.zoomToFit(100)); // Make this to Fit when mouse is out the map
      graph2.zoomToFit(100);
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

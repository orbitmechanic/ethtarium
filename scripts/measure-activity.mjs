#!/usr/bin/env node
/**
 * Measure 24 h on-chain activity for every node in src/helpers/localDB.ts
 * that has an Ethereum token contract, and print a patch-ready report.
 *
 * Method: ERC-20 Transfer events (topic0 =
 * 0xddf252ad...) over the last ~7200 blocks (~24 h) via eth_getLogs on a
 * public RPC. Counts Transfer events and distinct from/to addresses.
 *
 * Usage:
 *   node scripts/measure-activity.mjs            # print ranking
 *   node scripts/measure-activity.mjs --patch    # rewrite localDB.ts fields
 *
 * Update MIN_BLOCK manually or pass --block to pin a start block. Public RPCs
 * generally cap getLogs ranges near one day of blocks.
 */
import { createRequire } from "node:module";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const RPCS = [
  process.env.VITE_RPC_URL,
  "https://eth.llamarpc.com",
  "https://ethereum-rpc.publicnode.com",
  "https://ethereum.blockpi.network/v1/rpc/public",
].filter(Boolean);

const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

// crude parser: read ids + contracts out of localDB.ts, tracking braces and
// strings so nested objects and quoted text don't confuse the span detection.
const src = fs.readFileSync(
  new URL("../src/helpers/localDB.ts", import.meta.url),
  "utf8"
);

function topLevelObjects(text) {
  const objs = [];
  let depth = 0, start = -1, inStr = null, esc = false, comment = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (comment === "line") { if (c === "\n") comment = null; continue; }
    if (comment === "block") { if (c === "*" && n === "/") { comment = null; i++; } continue; }
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "/" && n === "/") { comment = "line"; i++; continue; }
    if (c === "/" && n === "*") { comment = "block"; i++; continue; }
    if (c === "{") { if (depth === 0) start = i; depth++; }
    else if (c === "}") {
      depth--;
      if (depth === 0 && start >= 0) { objs.push(text.slice(start, i + 1)); start = -1; }
    }
  }
  return objs;
}

const nodes = [];
for (const obj of topLevelObjects(src)) {
  const idm = obj.match(/id:\s*"([^"]+)"/);
  const cm = obj.match(/contract\s*:\s*"(0x[0-9a-fA-F]{40})"/i);
  if (idm && cm) nodes.push({ id: idm[1], contract: cm[1].toLowerCase() });
}

async function rpc(call, params) {
  let lastErr;
  for (const url of RPCS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: call, params }),
      });
      const j = await res.json();
      if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 120));
      return j.result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

const head = parseInt(await rpc("eth_blockNumber", [], ), 16);
const fromBlock = head - 7200;
console.error(`blocks ${fromBlock}..${head} (~24 h) across ${nodes.length} contracts`);

const out = [];
for (const { id, contract } of nodes) {
  try {
    const logs = await rpc("eth_getLogs", [
      {
        address: contract,
        topics: [TRANSFER_TOPIC],
        fromBlock: "0x" + fromBlock.toString(16),
        toBlock: "0x" + head.toString(16),
      },
    ]);
    const addrs = new Set();
    for (const l of logs) {
      if (l.topics[1]) addrs.add(l.topics[1].slice(26).toLowerCase());
      if (l.topics[2]) addrs.add(l.topics[2].slice(26).toLowerCase());
    }
    out.push({ id, addresses: addrs.size, transfers: logs.length });
    console.error(`  ${id.padEnd(20)} ${String(addrs.size).padStart(7)} addr  ${String(logs.length).padStart(7)} tx`);
  } catch (e) {
    console.error(`  ${id.padEnd(20)} FAILED: ${e.message}`);
    out.push({ id, addresses: 0, transfers: 0, error: e.message });
  }
}

out.sort((a, b) => b.addresses - a.addresses);
console.log(JSON.stringify(out, null, 2));

if (process.argv.includes("--patch")) {
  const asOf = new Date().toISOString().slice(0, 10);
  let patched = 0;
  let updated = src;
  for (const r of out) {
    const act = `activity: { addresses: ${r.addresses}, transfers: ${r.transfers}, asOf: "${asOf}" }`;
    const re = new RegExp(
      `(id:\\s*"${r.id}"[\\s\\S]{0,600}?)(activity:\\s*\\{[^}]*\\})?`,
    );
    // Replace existing activity or insert after contract on the same object
    const objRe = new RegExp(
      `(id:\\s*"${r.id}"[\\s\\S]{0,600}?)(activity:\\s*\\{[^}]*\\})`,
    );
    if (objRe.test(updated)) {
      updated = updated.replace(objRe, `$1${act}`);
      patched++;
    } else {
      const insRe = new RegExp(
        `(id:\\s*"${r.id}"[\\s\\S]{0,600}?)(contract:\\s*"(?:0x[0-9a-fA-F]{40})?"\\s*[,}][,]?\\s*)`,
      );
      if (insRe.test(updated)) {
        updated = updated.replace(insRe, `$1$2 ${act},`);
        patched++;
      } else {
        console.error(`  patch: no anchor for ${r.id}`);
      }
    }
  }
  fs.writeFileSync(
    new URL("../src/helpers/localDB.ts", import.meta.url),
    updated
  );
  console.error(`patched ${patched}/${out.length} activity fields (asOf ${asOf})`);
}

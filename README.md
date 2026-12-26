# Ethtarium / Planetharium

A 3D map of the Web3 universe: chains, bridges, DeFi protocols, DAOs, oracles
and tokens rendered as a force-directed galaxy (3d-force-graph / Three.js),
with a wallet-connect layer (Web3Modal) and a The Graph / Zapper explorer.

## Requirements

- Node 20.19+ or 22.12+ (Vite 8). No other version pins needed.

## Quick start

```bash
npm install
cp .env.example .env.local     # then fill in the values you have
npm run setup-https             # one-time: local TLS certs for localhost (needs mkcert)
npm run dev                     # https://localhost:3000
```

`npm run setup-https` installs a local CA into the system trust store and writes
`.cert/localhost.pem` + `.cert/localhost-key.pem` (both git-ignored). `vite.config.ts`
picks them up automatically and serves HTTPS; with no certs present it falls back
to plain HTTP and prints a warning.

## Configuration

All secrets are read from the environment at build time via `import.meta.env`
(prefix `VITE_`). Nothing sensitive is committed. Copy `.env.example` to
`.env.local` and fill in what you need:

| Variable | Purpose | Required |
| --- | --- | --- |
| `VITE_RPC_URL` | Read-only Ethereum JSON-RPC endpoint (defaults to a keyless public endpoint with fallbacks) | optional |
| `VITE_REOWN_PROJECT_ID` | Reown (WalletConnect v2) project id — enables the QR / mobile-wallet modal | optional |
| `VITE_ZERION_API_KEY` | Zerion API key for wallet-token / portfolio lookups | optional |
| `VITE_DONATE_ADDRESS` | Address that receives the "Donate" transaction | optional |
| `VITE_DONATE_AMOUNT_ETH` | Donation amount in ETH (default `0.01`) | optional |

Anything in a `VITE_` variable is compiled into the browser bundle and is public.
Only use revocable, rate-limited public client identifiers there — never a private
key, seed phrase, or server secret.

**Nothing is required to run.** With no configuration the map works against a
public RPC endpoint, injected browser wallets (MetaMask, Rabby, …) connect, and
the app degrades gracefully: the donate button is disabled, the Zerion lookups
are skipped, and the WalletConnect QR option is not offered.

Read-only chain access lives in `src/helpers/rpc.ts` — a keyless `JsonRpcProvider`
with public fallbacks. Point `VITE_RPC_URL` at your own node or an
Alchemy/Infura URL to raise the limits. (Zapper's API was shut down on 3 August
2026; the wallet-token panel now uses Zerion's API.)

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on https://localhost:3000 |
| `npm run build` | production bundle into `dist/` |
| `npm run preview` | serve the production bundle over HTTPS |
| `npm run setup-https` | generate local TLS certs with mkcert |
| `npm run typecheck` | `tsc --noEmit` |

## Project layout

- `src/App.tsx` — routes `/`, `/Map`, `/TheGraphData`, `/Add`; Web3Modal plumbing.
- `src/components/map.tsx` — the 3D force graph (Three.js sprites, filters, camera fly-to).
- `src/components/nodeOptions.jsx` — the side card for a selected node (CoinGecko/Zapper data).
- `src/components/filters.jsx` — sidebar filters for chains, subgroups and networks.
- `src/helpers/localDB.ts` — the statically-curated node/link dataset.
- `src/helpers/images.ts` — bundled `mini_*.png` lookup (`import.meta.glob`).
- `src/helpers/rpc.ts` — keyless read-only JSON-RPC provider with public fallbacks.
- `src/helpers/zerionHelpers.ts` — optional wallet-token lookups via Zerion.
- `src/components/zerion.jsx` — the API explorer (replaces the old Zapper one).
- `src/config.ts` — reads the `VITE_*` env vars.
- `src/types.ts` — shared dataset types.
- `scripts/setup-https.sh` — mkcert wrapper.

## Edge model

Every line in the graph runs from the more foundational end to the more
dependent one, and carries a `type` (see `src/types.ts`):

| `type` | direction | meaning |
| --- | --- | --- |
| `hosted-on` | network → project | the project runs on that network |
| `bridge` | network → bridge | the bridge reaches that network |
| `related` | parent dapp → child dapp | direct relationship (Maker → Dai) |

A bridge that joins two chains is therefore the two-edge path
network ← bridge → network — the bridge node lists every network it spans.

`primary: true` marks the canonical network for a node that sits on several
(Chainlink is on four). `getPrimaryNetwork()`/`getExplorer()` read that flag, so
the answer no longer depends on the order of the links array.

Edges are styled by type in `map.tsx`: dim lines for `hosted-on`, magenta for
`bridge`, dashed violet for `related`, with arrows on `hosted-on` pointing
network → project. A legend sits bottom-left; the node card lists the
relationship in words ("Connext bridges Ethereum ↔ xDai ↔ Polygon").

## Notes on the revival (2026)

This repository is a 2021 Create React App project. It was upgraded to Vite 8
and TypeScript 5, with the old build toolchain, `yarn.lock` / `package-lock.json`
and the CRA-only scripts removed. The 2021 API keys and donation address that
were hard-coded in the source were removed and replaced with environment
variables (see above). **Treat the old values as compromised** — they were
public in this repository's history.

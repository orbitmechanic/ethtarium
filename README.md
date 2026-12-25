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
| `VITE_INFURA_ID` | Infura project id for the WalletConnect provider | optional |
| `VITE_ZAPPER_API_KEY` | Zapper API key for wallet-token / protocol lookups | optional |
| `VITE_DONATE_ADDRESS` | Address that receives the "Donate" transaction | optional |
| `VITE_DONATE_AMOUNT_ETH` | Donation amount in ETH (default `0.01`) | optional |

Anything in a `VITE_` variable is compiled into the browser bundle and is public.
Only use revocable, rate-limited public client identifiers there — never a private
key, seed phrase, or server secret.

When a value is missing the app degrades gracefully: the donor is disabled, the
Zapper lookups are skipped, and WalletConnect is not offered — instead of sending
to a hard-coded, possibly stale address.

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
- `src/config.ts` — reads the `VITE_*` env vars.
- `src/types.ts` — shared dataset types.
- `scripts/setup-https.sh` — mkcert wrapper.

## Notes on the revival (2026)

This repository is a 2021 Create React App project. It was upgraded to Vite 8
and TypeScript 5, with the old build toolchain, `yarn.lock` / `package-lock.json`
and the CRA-only scripts removed. The 2021 API keys and donation address that
were hard-coded in the source were removed and replaced with environment
variables (see above). **Treat the old values as compromised** — they were
public in this repository's history.

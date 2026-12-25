// Central place for runtime configuration that must NOT be hard-coded.
//
// Vite exposes variables prefixed with VITE_ through import.meta.env at build
// time. Put real values in .env.local (git-ignored) — see .env.example.
//
// NOTE: anything compiled into the bundle is public. These are *public client
// identifiers* (an RPC URL, an API key), which is how the original app was
// written. Treat them as revocable, rate-limited credentials: never put a
// private key, seed phrase or server secret in a VITE_ variable.

const readEnv = (name: string, fallback = ""): string => {
  const value = (import.meta as any).env?.[name];
  return typeof value === "string" && value.length > 0 ? value : fallback;
};

/**
 * Read-only Ethereum JSON-RPC endpoint.
 *
 * Defaults to a keyless public endpoint so the map works with no configuration.
 * Point this at your own node, or an Alchemy/Infura URL, to raise the limits.
 * Only ever used for reads — the app never sends transactions through it.
 */
export const RPC_URL = readEnv("VITE_RPC_URL", "https://eth.llamarpc.com");

/** Zero-cost fallbacks tried in order when the primary RPC is unreachable. */
export const RPC_FALLBACK_URLS: string[] = [
  "https://ethereum-rpc.publicnode.com",
  "https://cloudflare-eth.com",
].filter((url) => url !== RPC_URL);

/** Reown (WalletConnect v2) project id — optional, enables the QR/wallet modal. */
export const REOWN_PROJECT_ID = readEnv("VITE_REOWN_PROJECT_ID");

/** Zerion API key — optional, enables wallet token lookups. */
export const ZERION_API_KEY = readEnv("VITE_ZERION_API_KEY");

/** Address that receives the optional "donate" transaction. */
export const DONATE_ADDRESS = readEnv("VITE_DONATE_ADDRESS");

/** Donation amount in ETH, defaults to 0.01. */
export const DONATE_AMOUNT_ETH = readEnv("VITE_DONATE_AMOUNT_ETH", "0.01");

/** True when the optional third-party credentials are present. */
export const hasZerionKey = ZERION_API_KEY.length > 0;
export const hasReownProjectId = REOWN_PROJECT_ID.length > 0;

/** One-time console warning so missing config is obvious during development. */
export function warnMissingConfig(): void {
  if (!import.meta.env.DEV) return;
  if (!hasZerionKey) {
    console.warn(
      "[ethtarium] VITE_ZERION_API_KEY is not set — wallet-token lookups are skipped. See .env.example."
    );
  }
  if (!hasReownProjectId) {
    console.warn(
      "[ethtarium] VITE_REOWN_PROJECT_ID is not set — the WalletConnect (QR) option is not offered. Injected wallets still work. See .env.example."
    );
  }
  if (!DONATE_ADDRESS) {
    console.warn(
      "[ethtarium] VITE_DONATE_ADDRESS is not set — the donate button is disabled. See .env.example."
    );
  }
}

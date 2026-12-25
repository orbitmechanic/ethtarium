// Central place for runtime configuration that must NOT be hard-coded.
//
// Vite exposes variables prefixed with VITE_ through import.meta.env at build
// time. Put real values in .env.local (git-ignored) — see .env.example.
//
// NOTE: anything compiled into the bundle is public. These are *public client
// identifiers* (an Infura project id, a Zapper API key), which is how the
// original app was written. Treat them as revocable, rate-limited credentials:
// never put a private key, seed phrase or server secret in a VITE_ variable.

const readEnv = (name: string, fallback = ""): string => {
  const value = (import.meta as any).env?.[name];
  return typeof value === "string" && value.length > 0 ? value : fallback;
};

/** Infura project id used for the WalletConnect RPC bridge. */
export const INFURA_ID = readEnv("VITE_INFURA_ID");

/** Zapper API key used for the wallet-token / protocol queries. */
export const ZAPPER_API_KEY = readEnv("VITE_ZAPPER_API_KEY");

/** Address that receives the optional "donate" transaction. */
export const DONATE_ADDRESS = readEnv("VITE_DONATE_ADDRESS");

/** Donation amount in ETH, defaults to 0.01. */
export const DONATE_AMOUNT_ETH = readEnv("VITE_DONATE_AMOUNT_ETH", "0.01");

/** True when the optional third-party credentials are present. */
export const hasZapperKey = ZAPPER_API_KEY.length > 0;
export const hasInfuraId = INFURA_ID.length > 0;

/** One-time console warning so missing config is obvious during development. */
export function warnMissingConfig(): void {
  if (!import.meta.env.DEV) return;
  if (!hasInfuraId) {
    console.warn(
      "[ethtarium] VITE_INFURA_ID is not set — WalletConnect wallet connect will not work. See .env.example."
    );
  }
  if (!hasZapperKey) {
    console.warn(
      "[ethtarium] VITE_ZAPPER_API_KEY is not set — Zapper token lookups are disabled. See .env.example."
    );
  }
  if (!DONATE_ADDRESS) {
    console.warn(
      "[ethtarium] VITE_DONATE_ADDRESS is not set — the donate button is disabled. See .env.example."
    );
  }
}

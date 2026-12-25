// Read-only Ethereum access.
//
// The whole app only ever *reads* chain state (balances, calls, logs). This
// module wraps a keyless JSON-RPC endpoint in ethers' JsonRpcProvider and
// falls back to a small list of public endpoints if the primary is unreachable.
//
// No wallet and no API key is required for any of this. Point VITE_RPC_URL at
// your own node or a paid provider to raise the limits.

import { JsonRpcProvider } from "@ethersproject/providers";
import { RPC_URL, RPC_FALLBACK_URLS } from "../config";

let prov: JsonRpcProvider | null = null;

/** The primary read-only provider. */
export function getReadProvider(): JsonRpcProvider {
  if (!prov) {
    prov = new JsonRpcProvider(RPC_URL, 1);
  }
  return prov;
}

/** Try the primary endpoint, then each fallback, for one JSON-RPC read. */
export async function rpcRead<T>(method: string, params: any[] = []): Promise<T> {
  const endpoints = [RPC_URL, ...RPC_FALLBACK_URLS];
  let lastError: unknown;
  for (const url of endpoints) {
    try {
      const p = url === RPC_URL ? getReadProvider() : new JsonRpcProvider(url, 1);
      return (await p.send(method, params)) as T;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error(`rpcRead(${method}) failed on every endpoint`);
}

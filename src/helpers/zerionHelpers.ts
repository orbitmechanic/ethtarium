// Wallet token lookups via the Zerion API (free developer tier).
//
// Zapper shut down its API on 3 August 2026; Zerion is the vendor it pointed
// customers to. Everything here is optional — without VITE_ZERION_API_KEY the
// lookups are skipped and the UI simply shows no token card.
//
// Auth is HTTP Basic with the API key as the username and an empty password.
// Docs: https://developers.zerion.io

import { ZERION_API_KEY, hasZerionKey } from "../config";

const BASE = "https://api.zerion.io/v1";

const authHeader = (): string => `Basic ${btoa(`${ZERION_API_KEY}:`)}`;

export type WalletToken = {
  id: string;
  symbol: string;
  name: string;
  quantity: number;
  price: number | null;
  value: number | null;
};

type ZerionPosition = {
  id: string;
  attributes?: {
    quantity?: { numeric?: string };
    price?: number | null;
    value?: number | null;
    fungible_info?: { symbol?: string; name?: string };
  };
};

/**
 * Fetch the simple (wallet-held) token positions for an address, spam-filtered.
 * Returns [] when no API key is configured or the request fails.
 */
export async function getWalletTokens(address: string): Promise<WalletToken[]> {
  if (!hasZerionKey || !address) return [];
  const url =
    `${BASE}/wallets/${address}/positions/` +
    `?filter[positions]=only_simple&filter[trash]=only_non_trash&currency=usd`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: authHeader(), accept: "application/json" },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const rows: ZerionPosition[] = Array.isArray(json?.data) ? json.data : [];
    return rows.map((row) => {
      const a = row.attributes ?? {};
      return {
        id: row.id,
        symbol: a.fungible_info?.symbol ?? "?",
        name: a.fungible_info?.name ?? "",
        quantity: Number(a.quantity?.numeric ?? 0),
        price: a.price ?? null,
        value: a.value ?? null,
      };
    });
  } catch {
    return [];
  }
}

/** Portfolio totals for an address (one call). Returns null when unavailable. */
export async function getPortfolio(address: string): Promise<any | null> {
  if (!hasZerionKey || !address) return null;
  try {
    const res = await fetch(`${BASE}/wallets/${address}/portfolio/?currency=usd`, {
      headers: { Authorization: authHeader(), accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export const hasWalletTokenLookup = hasZerionKey;

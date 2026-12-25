import { ZAPPER_API_KEY, hasZapperKey } from "../config";

export const networks_zapper = ['ethereum','polygon','optimism','xdai','binance-smart-chain']

const tokensEndpoint = (addresses, network) => {return `https://api.zapper.fi/v1/protocols/tokens/balances?addresses%5B%5D=${addresses}&network=${network}`}

// Build the authorized URL from the env-provided key instead of a literal.
// Returns null when no Zapper key is configured (lookups are simply skipped).
export const zapperAuthorize = (endpoint: string): string | null => {
  if (!hasZapperKey) return null;
  return `${endpoint}&api_key=${encodeURIComponent(ZAPPER_API_KEY)}`;
};

export async function getWalletTokens(address, network){
  let endpoint = tokensEndpoint(address, network)
  let endpointAuthorized = zapperAuthorize(endpoint)
  if (!endpointAuthorized) {
    return false;
  }
  const dataFetched = await Promise.all([
    fetch(endpointAuthorized)
      .then(data => data.json())
  ])
  if(!dataFetched){
      return false;
  }
  else{
    const keys = Object.keys(dataFetched[0])
    return (dataFetched[0] as any)[keys[0]]
  }
}

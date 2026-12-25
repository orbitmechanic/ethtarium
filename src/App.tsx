import { useState, useCallback, useEffect } from "react";
import "./App.css";
import { BrowserRouter, Route } from "react-router-dom";
import { Web3Provider } from "@ethersproject/providers";

//Structure
//Pages
import Home from "./components/pages/Home";
//Components
import Map from "./components/map";
import NodeOptions from "./components/nodeOptions";

import TheGraphExplorer from "./components/thegraphexplorer";
// import Landing from "./components/landing";
import AddNode from "./components/add";
//UI
// import Frontwip from "./components/pages/Frontwip";
import Layout from "./components/Layout";

//Functions
import { getNode } from "./helpers/mapHelpers";

// others
import { ethers } from "ethers";

// runtime configuration (secrets come from VITE_* env vars, never the repo)
import {
  DONATE_ADDRESS,
  DONATE_AMOUNT_ETH,
  warnMissingConfig,
} from "./config";

warnMissingConfig();

// other chains?
function App() {
  const [nodeSelected, setNodeSelected] = useState<any>(null);
  const [nodeSelectedData, setNodeSelectedData] = useState<any>(null);
  const [endpoint, setEndpoint] = useState<any>(null);
  const [injectedProvider, setInjectedProvider] = useState<any>();
  const [network, setNetwork] = useState<any>();
  const [account, setAccount] = useState<any>();

  const selectGraphEndpoint = (endpoint) => {
    setEndpoint(endpoint);
  };

  const selectNode = useCallback((id) => {
    setNodeSelected(id);
    setNodeSelectedData(getNode(id));
  }, []);

  async function donate() {
    if (!DONATE_ADDRESS) {
      // no address configured in the environment — do nothing rather than
      // sending funds to a hard-coded, possibly stale address
      console.warn("[ethtarium] donate disabled: VITE_DONATE_ADDRESS not set");
      return;
    }
    if (!injectedProvider || injectedProvider === "not connected") {
      await connectWallet();
    }
    try {
      const signer = injectedProvider.getSigner();
      await signer.sendTransaction({
        to: DONATE_ADDRESS,
        value: ethers.utils.parseEther(DONATE_AMOUNT_ETH),
      });
    } catch {
      // rejected in the wallet — nothing to do
    }
  }

  // Connect to the wallet the browser injects (MetaMask, Rabby, …).
  // Everything else the app reads goes through the keyless RPC in helpers/rpc.
  const connectWallet = useCallback(async () => {
    const eth = (window as any).ethereum;
    if (!eth) {
      setNetwork("no wallet");
      setAccount(null);
      return;
    }
    try {
      await eth.request({ method: "eth_requestAccounts" });
    } catch {
      setNetwork("not connected");
      setAccount(null);
      return;
    }
    const provider = new Web3Provider(eth);
    setInjectedProvider(provider);
    provider.getNetwork().then((data) => setNetwork(data.chainId));
    provider.listAccounts().then((accounts) => setAccount(accounts[0]));
  }, [setInjectedProvider]);

  // Reconnect silently if the wallet already authorised this site.
  useEffect(() => {
    const eth = (window as any).ethereum;
    if (!eth) return;
    eth.request({ method: "eth_accounts" }).then((accounts: string[]) => {
      if (accounts && accounts.length > 0) connectWallet();
    }).catch(() => {});
  }, [connectWallet]);

  return (
    <BrowserRouter>
      <Layout>
        <Route exact path="/">
          <Home donate={donate} />
          {/*          <Landing selectGraphEndpoint={selectGraphEndpoint} />*/}
        </Route>
        <Route path="/Map">
          <Map
            onNodeSelected={selectNode}
            account={account}
            logoutOfWeb3Modal={logoutOfWeb3Modal}
            loadWeb3Modal={connectWallet}
            network={network}
          />
          <NodeOptions
            address={account}
            nodeSelected={nodeSelected}
            selectGraphEndpoint={selectGraphEndpoint}
            nodeSelectedData={nodeSelectedData}
            network={network}
          />
        </Route>
        <Route path="/TheGraphData">
          <TheGraphExplorer
            address={account}
            node={nodeSelected}
            endpoint={endpoint}
            selectNode={selectNode}
          />
        </Route>
        <Route path="/Add">
          <AddNode />
        </Route>
        {/* <button onClick={donate}>Donate</button> */}
      </Layout>
    </BrowserRouter>
  );
}
const logoutOfWeb3Modal = async () => {
  // injected wallets keep their own connection state; reload to reset the UI
  setTimeout(() => {
    window.location.reload();
  }, 1);
};

const injectedEth = (window as any).ethereum;
injectedEth &&
  injectedEth.on("chainChanged", (chainId: string) => {
    setTimeout(() => {
      window.location.reload();
    }, 1);
  });

export default App;

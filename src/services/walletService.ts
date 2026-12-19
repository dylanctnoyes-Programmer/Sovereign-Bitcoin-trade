import { ethers } from 'ethers';
import {
  ERC20_ABI,
  ORDERBOOK_ABI,
  PAIR_POOL_ABI,
  SOVEREIGN_CHAIN,
  TokenConfig,
  UNIVERSAL_POOL_ABI,
} from '../config/chain';

declare global {
  interface Window {
    ethereum?: {
      isMetaMask?: boolean;
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}

export function hasInjectedWallet(): boolean {
  return typeof window !== 'undefined' && typeof window.ethereum !== 'undefined';
}

export async function connectInjectedWallet(): Promise<{ address: string; chainId: number }> {
  if (!hasInjectedWallet() || !window.ethereum) {
    throw new Error('Geen browser-wallet gevonden. Installeer MetaMask of Rabby om transacties te tekenen.');
  }
  const accounts = (await window.ethereum.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error('Geen account vrijgegeven in je wallet.');
  }
  const chainIdHex = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
  return {
    address: ethers.getAddress(accounts[0]),
    chainId: parseInt(chainIdHex, 16),
  };
}

export async function getSilentWalletState(): Promise<{ address: string | null; chainId: number | null }> {
  if (!hasInjectedWallet() || !window.ethereum) return { address: null, chainId: null };
  try {
    const accounts = (await window.ethereum.request({ method: 'eth_accounts' })) as string[];
    const chainIdHex = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
    return {
      address: accounts?.[0] ? ethers.getAddress(accounts[0]) : null,
      chainId: chainIdHex ? parseInt(chainIdHex, 16) : null,
    };
  } catch {
    return { address: null, chainId: null };
  }
}

export async function switchOrAddSovereignChain(): Promise<void> {
  if (!hasInjectedWallet() || !window.ethereum) {
    throw new Error('Geen browser-wallet gevonden.');
  }
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SOVEREIGN_CHAIN.chainIdHex }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: SOVEREIGN_CHAIN.chainIdHex,
            chainName: SOVEREIGN_CHAIN.chainName,
            nativeCurrency: SOVEREIGN_CHAIN.nativeCurrency,
            rpcUrls: [SOVEREIGN_CHAIN.rpcUrl],
            blockExplorerUrls: [SOVEREIGN_CHAIN.explorerUrl],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

async function getSigner(): Promise<ethers.Signer> {
  if (!hasInjectedWallet() || !window.ethereum) {
    throw new Error('Geen browser-wallet verbonden.');
  }
  const provider = new ethers.BrowserProvider(window.ethereum);
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== SOVEREIGN_CHAIN.chainId) {
    throw new Error(`Verkeerd netwerk (Chain ${Number(net.chainId)}). Schakel eerst over naar Sovereign Chain (1010).`);
  }
  return provider.getSigner();
}

export async function approveToken(
  tokenAddress: string,
  spender: string,
  amountRaw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const c = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
  return c.approve(spender, amountRaw);
}

export async function executePoolSwap(
  tokenIn: string,
  tokenOut: string,
  amountInRaw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const pool = new ethers.Contract(SOVEREIGN_CHAIN.contracts.universalPool, UNIVERSAL_POOL_ABI, signer);
  return pool.swap(tokenIn, tokenOut, amountInRaw);
}

export async function executePoolDeposit(
  tokenAddress: string,
  amountRaw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const pool = new ethers.Contract(SOVEREIGN_CHAIN.contracts.universalPool, UNIVERSAL_POOL_ABI, signer);
  return pool.deposit(tokenAddress, amountRaw);
}

export async function executePoolRedeem(
  tokenAddress: string,
  amountRaw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const pool = new ethers.Contract(SOVEREIGN_CHAIN.contracts.universalPool, UNIVERSAL_POOL_ABI, signer);
  return pool.redeem(tokenAddress, amountRaw);
}

export async function executePairAddLiquidity(
  amount0Raw: bigint,
  amount1Raw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const pool = new ethers.Contract(SOVEREIGN_CHAIN.contracts.sbtcUsdtPool, PAIR_POOL_ABI, signer);
  return pool.addLiquidity(amount0Raw, amount1Raw);
}

export async function executePlaceOrder(
  side: 'bid' | 'ask',
  sbtcAmountRaw: bigint,
  quoteTotalRaw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const ob = new ethers.Contract(SOVEREIGN_CHAIN.contracts.orderbook, ORDERBOOK_ABI, signer);
  return side === 'bid'
    ? ob.placeBid(sbtcAmountRaw, quoteTotalRaw)
    : ob.placeAsk(sbtcAmountRaw, quoteTotalRaw);
}

export async function executeOwnerMint(
  tokenAddress: string,
  toAddress: string,
  amountRaw: bigint
): Promise<ethers.TransactionResponse> {
  const signer = await getSigner();
  const c = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
  return c.mint(toAddress, amountRaw);
}

export async function watchAssetInWallet(token: TokenConfig): Promise<boolean> {
  if (!hasInjectedWallet() || !window.ethereum) {
    throw new Error('Geen browser-wallet gevonden om het tokenlogo te koppelen.');
  }
  const imageUrl =
    typeof window !== 'undefined'
      ? new URL(token.logoUrl, window.location.origin).href
      : `${SOVEREIGN_CHAIN.websiteUrl}/logos/${token.downloadFilename}`;

  const result = await window.ethereum.request({
    method: 'wallet_watchAsset',
    params: {
      type: 'ERC20',
      options: {
        address: token.address,
        symbol: token.displaySymbol.slice(0, 11),
        decimals: token.decimals,
        image: imageUrl,
      },
    } as unknown as unknown[],
  });
  return Boolean(result);
}

export function extractWalletError(err: unknown): string {
  const e = err as { shortMessage?: string; reason?: string; message?: string; code?: string | number };
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED') {
    return 'Transactie geannuleerd in je wallet.';
  }
  if (e?.shortMessage) return e.shortMessage;
  if (e?.reason) return e.reason;
  if (e?.message) return e.message.slice(0, 180);
  return 'Er ging iets mis bij het uitvoeren van de transactie.';
}

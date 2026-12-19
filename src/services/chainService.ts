import { ethers } from 'ethers';
import {
  ERC20_ABI,
  ORDERBOOK_ABI,
  PAIR_POOL_ABI,
  SOVEREIGN_CHAIN,
  TOKEN_BY_ADDRESS,
  TOKENS,
  UNIVERSAL_POOL_ABI,
  UNIVERSAL_POOL_TOPICS,
} from '../config/chain';

export interface TokenMarketState {
  symbol: string;
  address: string;
  decimals: number;
  supported: boolean;
  priceUsd: number;
  totalSupply: number;
  universalPoolReserve: number;
  sbtcUsdtPoolReserve: number;
  walletBalance: number;
  walletBalanceRaw: bigint;
  allowancePool: bigint;
  allowancePairPool: bigint;
  allowanceOrderbook: bigint;
}

export interface OrderbookEntry {
  id: number;
  side: 'bid' | 'ask';
  maker: string;
  sbtcAmount: number;
  quoteTotal: number;
  unitPrice: number;
  active: boolean;
}

export interface PoolEventEntry {
  id: string;
  type: 'swap' | 'deposit';
  blockNumber: number;
  txHash: string;
  user: string;
  tokenInSymbol: string;
  tokenOutSymbol?: string;
  amountIn: number;
  amountOut?: number;
  creditsMinted?: number;
  impliedRate?: number;
  timestamp?: number;
}

export interface ChainSnapshot {
  blockNumber: number;
  fetchedAt: number;
  tokens: Record<string, TokenMarketState>;
  pairPool: {
    reserveSbtc: number;
    reserveUsdt: number;
    spotPriceUsdt: number;
    totalTvlUsd: number;
  };
  orderbook: {
    bids: OrderbookEntry[];
    asks: OrderbookEntry[];
    filledBids: OrderbookEntry[];
    filledAsks: OrderbookEntry[];
    bestBid: number;
    bestAsk: number;
    spread: number;
    midPrice: number;
  };
  recentEvents: PoolEventEntry[];
  universalPoolTvlUsd: number;
}

const rpcNetwork = ethers.Network.from({
  chainId: SOVEREIGN_CHAIN.chainId,
  name: SOVEREIGN_CHAIN.chainName,
});

let cachedProvider: ethers.JsonRpcProvider | null = null;

export function getReadProvider(): ethers.JsonRpcProvider {
  if (!cachedProvider) {
    cachedProvider = new ethers.JsonRpcProvider(SOVEREIGN_CHAIN.rpcUrl, rpcNetwork, {
      staticNetwork: rpcNetwork,
    });
  }
  return cachedProvider;
}

async function fetchOrderbookEntries(provider: ethers.JsonRpcProvider): Promise<{
  bids: OrderbookEntry[];
  asks: OrderbookEntry[];
  filledBids: OrderbookEntry[];
  filledAsks: OrderbookEntry[];
}> {
  const ob = new ethers.Contract(SOVEREIGN_CHAIN.contracts.orderbook, ORDERBOOK_ABI, provider);
  const maxScan = 30;
  const indices = Array.from({ length: maxScan }, (_, i) => i + 1);

  const [bidResults, askResults] = await Promise.all([
    Promise.all(
      indices.map(async (id): Promise<OrderbookEntry | null> => {
        try {
          const [maker, amount, price, active] = await ob.bids(id);
          if (maker === ethers.ZeroAddress) return null;
          const sbtcAmount = Number(ethers.formatUnits(amount, 18));
          const quoteTotal = Number(ethers.formatUnits(price, 18));
          const unitPrice = sbtcAmount > 0 ? quoteTotal / sbtcAmount : 0;
          return { id, side: 'bid', maker: String(maker), sbtcAmount, quoteTotal, unitPrice, active: Boolean(active) };
        } catch {
          return null;
        }
      })
    ),
    Promise.all(
      indices.map(async (id): Promise<OrderbookEntry | null> => {
        try {
          const [maker, amount, price, active] = await ob.asks(id);
          if (maker === ethers.ZeroAddress) return null;
          const sbtcAmount = Number(ethers.formatUnits(amount, 18));
          const quoteTotal = Number(ethers.formatUnits(price, 18));
          const unitPrice = sbtcAmount > 0 ? quoteTotal / sbtcAmount : 0;
          return { id, side: 'ask', maker: String(maker), sbtcAmount, quoteTotal, unitPrice, active: Boolean(active) };
        } catch {
          return null;
        }
      })
    ),
  ]);

  const isValidOrder = (x: OrderbookEntry | null): x is OrderbookEntry =>
    x !== null && x.sbtcAmount > 0;

  const validBids = bidResults.filter(isValidOrder);
  const validAsks = askResults.filter(isValidOrder);

  return {
    bids: validBids.filter((b) => b.active).sort((a, b) => b.unitPrice - a.unitPrice),
    asks: validAsks.filter((a) => a.active).sort((a, b) => a.unitPrice - b.unitPrice),
    filledBids: validBids.filter((b) => !b.active).sort((a, b) => b.id - a.id),
    filledAsks: validAsks.filter((a) => !a.active).sort((a, b) => b.id - a.id),
  };
}

async function fetchUniversalPoolEvents(
  provider: ethers.JsonRpcProvider,
  latestBlock: number
): Promise<PoolEventEntry[]> {
  try {
    const logs = await provider.getLogs({
      address: SOVEREIGN_CHAIN.contracts.universalPool,
      fromBlock: 0,
      toBlock: latestBlock,
    });
    const coder = ethers.AbiCoder.defaultAbiCoder();
    const events: PoolEventEntry[] = [];

    for (const log of logs.slice(-25).reverse()) {
      const t0 = log.topics[0];
      if (t0 === UNIVERSAL_POOL_TOPICS.SWAPPED) {
        const user = ethers.getAddress('0x' + log.topics[1].slice(26));
        const [tokenIn, tokenOut, amountInRaw, amountOutRaw] = coder.decode(
          ['address', 'address', 'uint256', 'uint256'],
          log.data
        );
        const tIn = TOKEN_BY_ADDRESS[tokenIn.toLowerCase()];
        const tOut = TOKEN_BY_ADDRESS[tokenOut.toLowerCase()];
        const amountIn = Number(ethers.formatUnits(amountInRaw, tIn?.decimals ?? 18));
        const amountOut = Number(ethers.formatUnits(amountOutRaw, tOut?.decimals ?? 18));
        events.push({
          id: `${log.transactionHash}-${log.index}`,
          type: 'swap',
          blockNumber: log.blockNumber,
          txHash: log.transactionHash,
          user,
          tokenInSymbol: tIn?.displaySymbol ?? 'TOKEN',
          tokenOutSymbol: tOut?.displaySymbol ?? 'TOKEN',
          amountIn,
          amountOut,
          impliedRate: amountOut > 0 ? amountIn / amountOut : undefined,
        });
      } else if (t0 === UNIVERSAL_POOL_TOPICS.DEPOSITED) {
        const user = ethers.getAddress('0x' + log.topics[1].slice(26));
        const tokenAddr = ethers.getAddress('0x' + log.topics[2].slice(26));
        const [amountRaw, creditsRaw] = coder.decode(['uint256', 'uint256'], log.data);
        const tok = TOKEN_BY_ADDRESS[tokenAddr.toLowerCase()];
        events.push({
          id: `${log.transactionHash}-${log.index}`,
          type: 'deposit',
          blockNumber: log.blockNumber,
          txHash: log.transactionHash,
          user,
          tokenInSymbol: tok?.displaySymbol ?? 'TOKEN',
          amountIn: Number(ethers.formatUnits(amountRaw, tok?.decimals ?? 18)),
          creditsMinted: Number(ethers.formatUnits(creditsRaw, 18)),
        });
      }
    }

    // Enrich top 8 events with real block timestamps
    const uniqueBlocks = Array.from(new Set(events.slice(0, 8).map((e) => e.blockNumber)));
    const blockTimestamps: Record<number, number> = {};
    await Promise.all(
      uniqueBlocks.map(async (b) => {
        try {
          const blk = await provider.getBlock(b);
          if (blk) blockTimestamps[b] = blk.timestamp;
        } catch {
          // ignore
        }
      })
    );
    return events.map((e) => ({ ...e, timestamp: blockTimestamps[e.blockNumber] }));
  } catch {
    return [];
  }
}

export async function fetchChainSnapshot(walletAddress?: string | null): Promise<ChainSnapshot> {
  const provider = getReadProvider();
  const up = new ethers.Contract(SOVEREIGN_CHAIN.contracts.universalPool, UNIVERSAL_POOL_ABI, provider);
  const pairPool = new ethers.Contract(SOVEREIGN_CHAIN.contracts.sbtcUsdtPool, PAIR_POOL_ABI, provider);

  const [blockNumber, reservesTuple, orderbookData] = await Promise.all([
    provider.getBlockNumber(),
    pairPool.getReserves().catch(() => [0n, 0n] as const),
    fetchOrderbookEntries(provider),
  ]);

  const tokenStates = await Promise.all(
    TOKENS.map(async (tok): Promise<TokenMarketState> => {
      const c = new ethers.Contract(tok.address, ERC20_ABI, provider);
      const [
        totalSupplyRaw,
        upBalanceRaw,
        pairBalanceRaw,
        poolInfo,
        walletBalRaw,
        allowPoolRaw,
        allowPairRaw,
        allowObRaw,
      ] = await Promise.all([
        c.totalSupply().catch(() => 0n),
        c.balanceOf(SOVEREIGN_CHAIN.contracts.universalPool).catch(() => 0n),
        c.balanceOf(SOVEREIGN_CHAIN.contracts.sbtcUsdtPool).catch(() => 0n),
        tok.symbol !== 'CREDITS'
          ? up.tokens(tok.address).catch(() => [false, tok.decimals, 0n, 0n] as const)
          : Promise.resolve([false, tok.decimals, 0n, 0n] as const),
        walletAddress ? c.balanceOf(walletAddress).catch(() => 0n) : Promise.resolve(0n),
        walletAddress
          ? c.allowance(walletAddress, SOVEREIGN_CHAIN.contracts.universalPool).catch(() => 0n)
          : Promise.resolve(0n),
        walletAddress
          ? c.allowance(walletAddress, SOVEREIGN_CHAIN.contracts.sbtcUsdtPool).catch(() => 0n)
          : Promise.resolve(0n),
        walletAddress
          ? c.allowance(walletAddress, SOVEREIGN_CHAIN.contracts.orderbook).catch(() => 0n)
          : Promise.resolve(0n),
      ]);

      return {
        symbol: tok.symbol,
        address: tok.address,
        decimals: tok.decimals,
        supported: Boolean(poolInfo[0]),
        priceUsd: tok.symbol === 'CREDITS' ? 1 : Number(ethers.formatUnits(poolInfo[2], 18)),
        totalSupply: Number(ethers.formatUnits(totalSupplyRaw, tok.decimals)),
        universalPoolReserve: Number(ethers.formatUnits(upBalanceRaw, tok.decimals)),
        sbtcUsdtPoolReserve: Number(ethers.formatUnits(pairBalanceRaw, tok.decimals)),
        walletBalance: Number(ethers.formatUnits(walletBalRaw, tok.decimals)),
        walletBalanceRaw: walletBalRaw,
        allowancePool: allowPoolRaw,
        allowancePairPool: allowPairRaw,
        allowanceOrderbook: allowObRaw,
      };
    })
  );

  const tokensMap: Record<string, TokenMarketState> = {};
  let universalPoolTvlUsd = 0;
  for (const ts of tokenStates) {
    tokensMap[ts.symbol] = ts;
    if (ts.symbol !== 'CREDITS' && ts.supported) {
      universalPoolTvlUsd += ts.universalPoolReserve * ts.priceUsd;
    }
  }

  const reserveSbtc = Number(ethers.formatUnits(reservesTuple[0], 18));
  const reserveUsdt = Number(ethers.formatUnits(reservesTuple[1], 6));
  const spotPriceUsdt = reserveSbtc > 0 ? reserveUsdt / reserveSbtc : 0;
  const sbtcRefPrice = tokensMap.SBTC?.priceUsd || spotPriceUsdt;
  const totalTvlUsd = reserveSbtc * sbtcRefPrice + reserveUsdt;

  const bestBid = orderbookData.bids[0]?.unitPrice ?? 0;
  const bestAsk = orderbookData.asks[0]?.unitPrice ?? 0;
  const spread = bestAsk > 0 && bestBid > 0 ? bestAsk - bestBid : 0;
  const midPrice = bestAsk > 0 && bestBid > 0 ? (bestAsk + bestBid) / 2 : bestAsk || bestBid || sbtcRefPrice;

  const recentEvents = await fetchUniversalPoolEvents(provider, blockNumber);

  return {
    blockNumber,
    fetchedAt: Date.now(),
    tokens: tokensMap,
    pairPool: {
      reserveSbtc,
      reserveUsdt,
      spotPriceUsdt,
      totalTvlUsd,
    },
    orderbook: {
      ...orderbookData,
      bestBid,
      bestAsk,
      spread,
      midPrice,
    },
    recentEvents,
    universalPoolTvlUsd,
  };
}

/**
 * Estimates swap output using the real on-chain UniversalPool USD prices.
 * Applies a realistic fee margin (default 0.30% shown explicitly) so users see expected output and reserve bounds.
 */
export function estimatePoolSwap(
  tokenIn: TokenMarketState | undefined,
  tokenOut: TokenMarketState | undefined,
  amountIn: number,
  feePct = 0.3
): {
  amountOut: number;
  rate: number;
  valueUsd: number;
  feeUsd: number;
  exceedsReserve: boolean;
} {
  if (!tokenIn || !tokenOut || !amountIn || amountIn <= 0 || tokenIn.priceUsd <= 0 || tokenOut.priceUsd <= 0) {
    return { amountOut: 0, rate: 0, valueUsd: 0, feeUsd: 0, exceedsReserve: false };
  }
  const valueUsd = amountIn * tokenIn.priceUsd;
  const feeUsd = valueUsd * (feePct / 100);
  const netValueUsd = valueUsd - feeUsd;
  const amountOut = netValueUsd / tokenOut.priceUsd;
  const rate = amountIn > 0 ? amountOut / amountIn : 0;
  const exceedsReserve = amountOut > tokenOut.universalPoolReserve;
  return { amountOut, rate, valueUsd, feeUsd, exceedsReserve };
}

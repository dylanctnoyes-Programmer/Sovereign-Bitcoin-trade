export const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

export function assetPath(relativePath: string): string {
  return `${APP_BASE}${relativePath.replace(/^\//, '')}`;
}

export interface TokenConfig {
  symbol: 'SBTC' | 'wEURC' | 'wUSDT' | 'wUSDC' | 'ETH' | 'CREDITS';
  displaySymbol: string;
  name: string;
  address: string;
  decimals: number;
  isInternal: boolean;
  note: string;
  logoUrl: string;
  downloadFilename: string;
}

export const SOVEREIGN_CHAIN = {
  chainId: 1010,
  chainIdHex: '0x3f2',
  chainName: 'Sovereign Chain',
  rpcUrl: 'https://rpc.sovereignbitcoin.nl',
  explorerUrl: 'https://explorer.sovereignbitcoin.nl',
  websiteUrl: 'https://sovereignbitcoin.nl',
  tradeUrl: 'https://sovereignbitcoin.nl/trade',
  apiUrl: 'https://sovereignbitcoin.nl/api',
  owner: '0xC14beA840615cf41CAb87B8c487E4eDd40fD2250',
  nativeCurrency: {
    name: 'Sovereign Bitcoin',
    symbol: 'SBTC',
    decimals: 18,
  },
  contracts: {
    universalPool: '0x87fD9a454d24881b931443f96A1Ab7318BC04058',
    bridge: '0x728fca90BBd8747176a716C24709480cB646b6f9',
    sbtcUsdtPool: '0x235325Ce389EDB4947B1D37DFaFeE536a818c076',
    orderbook: '0x81711Bbf1d1826a090F6d1Fa7EBfdab6EB6D3E5f',
  },
} as const;

export const TOKENS: TokenConfig[] = [
  {
    symbol: 'SBTC',
    displaySymbol: 'SBTC',
    name: 'Sovereign Bitcoin',
    address: '0xd0FB03BCbf961aC5788E39421353e83384ca2786',
    decimals: 18,
    isInternal: false,
    note: 'Primaire handelsasset op Sovereign Chain',
    logoUrl: assetPath('src/assets/images/logo_sbtc_1797689911388.jpg'),
    downloadFilename: 'sbtc-logo.jpg',
  },
  {
    symbol: 'wEURC',
    displaySymbol: 'wEURC',
    name: 'Wrapped Euro Coin (Sovereign)',
    address: '0x3bf7cd1aff2fEbbCeF1c34eD95262D8320915392',
    decimals: 6,
    isInternal: true,
    note: 'Interne token op Chain 1010 (geen externe eurodekking)',
    logoUrl: assetPath('src/assets/images/logo_weurc_1797689910533.jpg'),
    downloadFilename: 'weurc-logo.jpg',
  },
  {
    symbol: 'wUSDT',
    displaySymbol: 'wUSDT',
    name: 'Wrapped Tether USD (Sovereign)',
    address: '0x0d115dCDDaeF62229e366Cb0d4ABa59CD508c371',
    decimals: 6,
    isInternal: true,
    note: 'Interne token op Chain 1010 (geen externe dollardekking)',
    logoUrl: assetPath('src/assets/images/logo_wusdt_1797689913145.jpg'),
    downloadFilename: 'wusdt-logo.jpg',
  },
  {
    symbol: 'wUSDC',
    displaySymbol: 'wUSDC',
    name: 'Wrapped USD Coin (Sovereign)',
    address: '0x4C1Ab4aA9ffe506d27Cb583a512B8e9011f8dE47',
    decimals: 6,
    isInternal: true,
    note: 'Interne token op Chain 1010 (geen externe dollardekking)',
    logoUrl: assetPath('src/assets/images/logo_wusdc_1797689911676.jpg'),
    downloadFilename: 'wusdc-logo.jpg',
  },
  {
    symbol: 'ETH',
    displaySymbol: 'ETH',
    name: 'Ethereum (Sovereign)',
    address: '0x913DEa20d98DD55Bf76c7C457F81A3Cd498A3378',
    decimals: 18,
    isInternal: false,
    note: 'Wrapped Ethereum binnen Sovereign Chain',
    logoUrl: assetPath('src/assets/images/logo_eth_1797689910841.jpg'),
    downloadFilename: 'eth-logo.jpg',
  },
  {
    symbol: 'CREDITS',
    displaySymbol: 'CREDITS',
    name: 'Sovereign Pool Credits',
    address: '0xa54d5064E7f548e50940d9fc7D245274fA9a0E3a',
    decimals: 18,
    isInternal: true,
    note: 'Interne pool-credits uitgegeven bij UniversalPool storting',
    logoUrl: assetPath('src/assets/images/logo_credits_1797689911856.jpg'),
    downloadFilename: 'credits-logo.jpg',
  },
];

export const POOL_SWAPPABLE_TOKENS = TOKENS.filter((t) => t.symbol !== 'CREDITS');

export const TOKEN_BY_ADDRESS: Record<string, TokenConfig> = Object.fromEntries(
  TOKENS.map((t) => [t.address.toLowerCase(), t])
);

export const TOKEN_BY_SYMBOL: Record<string, TokenConfig> = Object.fromEntries(
  TOKENS.map((t) => [t.symbol, t])
);

export function buildMainnetTokenListJson(baseOrigin = SOVEREIGN_CHAIN.websiteUrl): string {
  const cleanOrigin = baseOrigin.replace(/\/$/, '');
  return JSON.stringify(
    {
      name: 'Sovereign Chain Official Token List',
      timestamp: new Date().toISOString(),
      version: { major: 1, minor: 0, patch: 0 },
      logoURI: `${cleanOrigin}/logos/sbtc-logo.jpg`,
      keywords: ['sovereign', 'sbtc', 'chain-1010', 'mainnet'],
      tokens: TOKENS.map((t) => ({
        chainId: SOVEREIGN_CHAIN.chainId,
        address: t.address,
        name: t.name,
        symbol: t.displaySymbol,
        decimals: t.decimals,
        logoURI: `${cleanOrigin}/logos/${t.downloadFilename}`,
      })),
    },
    null,
    2
  );
}

export const CONFIG_JSON_EXPORT = JSON.stringify(
  {
    chainId: SOVEREIGN_CHAIN.chainId,
    chainName: SOVEREIGN_CHAIN.chainName,
    rpcUrl: SOVEREIGN_CHAIN.rpcUrl,
    explorerUrl: SOVEREIGN_CHAIN.explorerUrl,
    apiUrl: SOVEREIGN_CHAIN.apiUrl,
    owner: SOVEREIGN_CHAIN.owner,
    contracts: {
      universalPool: SOVEREIGN_CHAIN.contracts.universalPool,
      bridge: SOVEREIGN_CHAIN.contracts.bridge,
      sbtcUsdtPool: SOVEREIGN_CHAIN.contracts.sbtcUsdtPool,
      orderbook: SOVEREIGN_CHAIN.contracts.orderbook,
    },
    tokens: TOKENS.map((t) => ({
      symbol: t.symbol,
      address: t.address,
      decimals: t.decimals,
    })),
  },
  null,
  2
);

export const FUNCTION_SELECTORS = [
  { contract: 'UniversalPool', signature: 'swap(address tokenIn, address tokenOut, uint256 amountIn)', selector: '0xdf791e50', access: 'Publiek' },
  { contract: 'UniversalPool', signature: 'deposit(address token, uint256 amount)', selector: '0x47e7ef24', access: 'Publiek (geverifieerd)' },
  { contract: 'UniversalPool', signature: 'redeem(address token, uint256 amount)', selector: '0x1e9a6950', access: 'Publiek' },
  { contract: 'UniversalPool', signature: 'tokens(address token)', selector: '0xe4860339', access: 'Alleen lezen' },
  { contract: 'UniversalPool', signature: 'credits()', selector: '0x26540fd2', access: 'Alleen lezen' },
  { contract: 'UniversalPool', signature: 'tokenCount()', selector: '0x9f181b5e', access: 'Alleen lezen' },
  { contract: 'Orderbook', signature: 'placeBid(uint256 sbtcAmount, uint256 quoteTotal)', selector: '0x57c90de5', access: 'Publiek' },
  { contract: 'Orderbook', signature: 'placeAsk(uint256 sbtcAmount, uint256 quoteTotal)', selector: '0x75a8b702', access: 'Publiek' },
  { contract: 'Orderbook', signature: 'bids(uint256 id)', selector: '0x4423c5f1', access: 'Alleen lezen' },
  { contract: 'Orderbook', signature: 'asks(uint256 id)', selector: '0x0b0c1493', access: 'Alleen lezen' },
  { contract: 'SBTC/wUSDT Pool', signature: 'getReserves()', selector: '0x0902f1ac', access: 'Alleen lezen' },
  { contract: 'SBTC/wUSDT Pool', signature: 'addLiquidity(uint256 amount0, uint256 amount1)', selector: '0x9cd441da', access: 'Publiek' },
  { contract: 'ERC-20', signature: 'balanceOf(address account)', selector: '0x70a08231', access: 'Alleen lezen' },
  { contract: 'ERC-20', signature: 'approve(address spender, uint256 amount)', selector: '0x095ea7b3', access: 'Publiek' },
  { contract: 'ERC-20', signature: 'allowance(address owner, address spender)', selector: '0xdd62ed3e', access: 'Alleen lezen' },
  { contract: 'ERC-20', signature: 'mint(address to, uint256 amount)', selector: '0x40c10f19', access: 'Alleen owner' },
];

export const ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function mint(address to, uint256 amount)',
];

export const UNIVERSAL_POOL_ABI = [
  'function owner() view returns (address)',
  'function credits() view returns (address)',
  'function tokenCount() view returns (uint256)',
  'function tokens(address) view returns (bool supported, uint8 decimals, uint256 priceUsd, uint256 reserve)',
  'function swap(address tokenIn, address tokenOut, uint256 amountIn)',
  'function deposit(address token, uint256 amount)',
  'function redeem(address token, uint256 amount)',
];

export const PAIR_POOL_ABI = [
  'function token0() view returns (address)',
  'function token1() view returns (address)',
  'function reserve0() view returns (uint256)',
  'function reserve1() view returns (uint256)',
  'function getReserves() view returns (uint256, uint256)',
  'function addLiquidity(uint256 amount0, uint256 amount1)',
];

export const ORDERBOOK_ABI = [
  'function bids(uint256) view returns (address maker, uint256 amount, uint256 price, bool active)',
  'function asks(uint256) view returns (address maker, uint256 amount, uint256 price, bool active)',
  'function placeBid(uint256 sbtcAmount, uint256 quoteTotal)',
  'function placeAsk(uint256 sbtcAmount, uint256 quoteTotal)',
];

export const UNIVERSAL_POOL_TOPICS = {
  DEPOSITED: '0xdcbc1c05240f31ff3ad067ef1ee35ce4997762752e3a095284754544f4c709d7',
  SWAPPED: '0xcd3829a3813dc3cdd188fd3d01dcf3268c16be2fdd2dd21d0665418816e46062',
};

export function shortAddress(address: string, chars = 4): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`;
}

export function formatAmount(value: number, maxDecimals = 4): string {
  if (!Number.isFinite(value)) return '0';
  if (value === 0) return '0';
  if (Math.abs(value) >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString('nl-NL', { maximumFractionDigits: 2 })} mld`;
  }
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('nl-NL', { maximumFractionDigits: 2 })} mln`;
  }
  if (Math.abs(value) >= 1000) {
    return value.toLocaleString('nl-NL', { maximumFractionDigits: Math.min(2, maxDecimals) });
  }
  if (Math.abs(value) < 0.0001) {
    return value.toFixed(6);
  }
  return value.toLocaleString('nl-NL', { maximumFractionDigits: maxDecimals });
}

export function formatExactNumber(value: number, decimals = 4): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('nl-NL', {
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: decimals,
  });
}

export function explorerAddressUrl(address: string): string {
  return `${SOVEREIGN_CHAIN.explorerUrl}/address/${address}`;
}

export function explorerTxUrl(hash: string): string {
  return `${SOVEREIGN_CHAIN.explorerUrl}/tx/${hash}`;
}

import { AlertCircle, CheckCircle2, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ActivityTable } from './components/ActivityTable';
import { ContractsView } from './components/ContractsView';
import { Header, NavTab } from './components/Header';
import { LiquidityView } from './components/LiquidityView';
import { MarketChart } from './components/MarketChart';
import { MarketsView } from './components/MarketsView';
import { OrderbookPanel } from './components/OrderbookPanel';
import { OrderbookView } from './components/OrderbookView';
import { TokenIcon } from './components/TokenIcon';
import { TradeTicket } from './components/TradeTicket';
import { WalletModal } from './components/WalletModal';
import { Web4PortalView } from './components/Web4PortalView';
import { explorerTxUrl, formatAmount, SOVEREIGN_CHAIN } from './config/chain';
import { ChainSnapshot, fetchChainSnapshot, OrderbookEntry } from './services/chainService';
import {
  connectInjectedWallet,
  extractWalletError,
  getSilentWalletState,
  switchOrAddSovereignChain,
} from './services/walletService';

interface ToastState {
  type: 'success' | 'error';
  message: string;
  txHash?: string;
}

const PRESET_PAIRS: [string, string][] = [
  ['SBTC', 'wUSDT'],
  ['SBTC', 'wEURC'],
  ['SBTC', 'wUSDC'],
  ['SBTC', 'ETH'],
  ['ETH', 'wUSDT'],
  ['wEURC', 'wUSDT'],
];

function loadSavedTab(): NavTab {
  try {
    const val = localStorage.getItem('sbtc_active_tab');
    if (val === 'handel' || val === 'markten' || val === 'liquiditeit' || val === 'orderboek' || val === 'web4' || val === 'contracten') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'handel';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>(loadSavedTab);
  const [tokenInSymbol, setTokenInSymbol] = useState('wUSDT');
  const [tokenOutSymbol, setTokenOutSymbol] = useState('SBTC');

  const [snapshot, setSnapshot] = useState<ChainSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [rpcError, setRpcError] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const [prefilledOrder, setPrefilledOrder] = useState<{
    side: 'bid' | 'ask';
    unitPrice: number;
    sbtcAmount: number;
    ts: number;
  } | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    try {
      localStorage.setItem('sbtc_active_tab', tab);
    } catch {
      // ignore
    }
  };

  const refreshData = useCallback(async (addrOverride?: string | null) => {
    const targetAddr = addrOverride !== undefined ? addrOverride : walletAddress;
    try {
      const data = await fetchChainSnapshot(targetAddr);
      setSnapshot(data);
      setRpcError(null);
    } catch (err) {
      setRpcError(
        err instanceof Error
          ? `Kan Sovereign Chain RPC niet bereiken: ${err.message}`
          : 'Kan Sovereign Chain RPC niet bereiken.'
      );
    } finally {
      setLoading(false);
    }
  }, [walletAddress]);

  // Silent wallet detection & listeners
  useEffect(() => {
    let active = true;
    getSilentWalletState().then(({ address, chainId }) => {
      if (!active) return;
      setWalletAddress(address);
      setWalletChainId(chainId);
      refreshData(address);
    });

    const eth = window.ethereum;
    const onAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      const next = list[0] ? String(list[0]) : null;
      setWalletAddress(next);
      refreshData(next);
    };
    const onChainChanged = (hex: unknown) => {
      const cid = typeof hex === 'string' ? parseInt(hex, 16) : null;
      setWalletChainId(cid);
      refreshData();
    };

    eth?.on?.('accountsChanged', onAccountsChanged);
    eth?.on?.('chainChanged', onChainChanged);

    return () => {
      active = false;
      eth?.removeListener?.('accountsChanged', onAccountsChanged);
      eth?.removeListener?.('chainChanged', onChainChanged);
    };
  }, [refreshData]);

  // Periodic live RPC polling every 12 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refreshData();
    }, 12000);
    return () => clearInterval(interval);
  }, [refreshData]);

  const handleConnectWallet = async () => {
    setIsConnecting(true);
    try {
      const { address, chainId } = await connectInjectedWallet();
      setWalletAddress(address);
      setWalletChainId(chainId);
      await refreshData(address);
      if (chainId !== SOVEREIGN_CHAIN.chainId) {
        showToast({
          type: 'error',
          message: `Wallet verbonden op Chain ${chainId}. Schakel over naar Sovereign Chain (1010).`,
        });
      }
    } catch (err) {
      showToast({ type: 'error', message: extractWalletError(err) });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleWalletHeaderClick = () => {
    if (!walletAddress) {
      handleConnectWallet();
    } else if (walletChainId !== SOVEREIGN_CHAIN.chainId) {
      setWalletModalOpen(true);
    } else {
      setWalletModalOpen(true);
    }
  };

  const handleSwitchChain = async () => {
    await switchOrAddSovereignChain();
    const { chainId } = await getSilentWalletState();
    setWalletChainId(chainId);
    showToast({ type: 'success', message: 'Verbonden met Sovereign Chain (1010).' });
    await refreshData();
  };

  const handleDisconnect = () => {
    setWalletAddress(null);
    setWalletChainId(null);
    refreshData(null);
  };

  const handleSelectOrder = (side: 'bid' | 'ask', entry: OrderbookEntry) => {
    setPrefilledOrder({
      side,
      unitPrice: entry.unitPrice,
      sbtcAmount: entry.sbtcAmount,
      ts: Date.now(),
    });
  };

  // Determine chart base/quote relative to active pair
  const baseSymbol =
    tokenInSymbol === 'SBTC' || tokenOutSymbol === 'SBTC'
      ? 'SBTC'
      : tokenInSymbol === 'ETH' || tokenOutSymbol === 'ETH'
        ? 'ETH'
        : tokenInSymbol;
  const quoteSymbol =
    baseSymbol === tokenInSymbol ? tokenOutSymbol : tokenInSymbol;

  const baseState = snapshot?.tokens[baseSymbol];
  const quoteState = snapshot?.tokens[quoteSymbol];
  const refPrice =
    baseState && quoteState && quoteState.priceUsd > 0
      ? baseState.priceUsd / quoteState.priceUsd
      : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0E11] text-[#F3F4F6]">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        walletAddress={walletAddress}
        walletChainId={walletChainId}
        onWalletClick={handleWalletHeaderClick}
        isConnecting={isConnecting}
      />

      <main className="flex-1">
        {/* RPC Error Banner */}
        {rpcError && (
          <div className="border-b border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-2.5 text-xs text-[#FCA5A5]">
            <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
              <span>{rpcError}</span>
              <button
                type="button"
                onClick={() => refreshData()}
                className="underline hover:text-white whitespace-nowrap"
              >
                Opnieuw proberen
              </button>
            </div>
          </div>
        )}

        {activeTab === 'handel' && (
          <div className="mx-auto max-w-[1440px]">
            {/* Market Context Strip */}
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-[#1F2630] px-4 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2.5">
                  <div className="flex -space-x-1.5">
                    <TokenIcon symbol={baseSymbol} size="sm" />
                    <TokenIcon symbol={quoteSymbol} size="sm" />
                  </div>
                  <h1 className="font-[family-name:var(--font-display)] text-lg font-bold text-[#F3F4F6] whitespace-nowrap">
                    {baseSymbol} / {quoteSymbol}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
                  <div>
                    <span className="block text-[11px] text-[#6B7280]">Poolkoers</span>
                    <span className="font-mono font-semibold text-[#F3F4F6] tabular-nums">
                      {refPrice > 0 ? formatAmount(refPrice, refPrice < 10 ? 4 : 2) : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#6B7280]">SBTC/wUSDT AMM</span>
                    <span className="font-mono text-[#E5E7EB] tabular-nums">
                      {snapshot?.pairPool.spotPriceUsdt ? formatAmount(snapshot.pairPool.spotPriceUsdt, 2) : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#6B7280]">UniversalPool reserve ({baseSymbol})</span>
                    <span className="font-mono text-[#E5E7EB] tabular-nums">
                      {baseState ? formatAmount(baseState.universalPoolReserve, 4) : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#6B7280]">Blok (Chain 1010)</span>
                    <span className="font-mono text-[#9CA3AF] tabular-nums">
                      {snapshot ? `#${snapshot.blockNumber.toLocaleString('nl-NL')}` : '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto">
                {PRESET_PAIRS.map(([a, b]) => {
                  const selected =
                    (baseSymbol === a && quoteSymbol === b) || (baseSymbol === b && quoteSymbol === a);
                  return (
                    <button
                      key={`${a}-${b}`}
                      type="button"
                      onClick={() => {
                        setTokenInSymbol(b);
                        setTokenOutSymbol(a);
                      }}
                      className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        selected
                          ? 'bg-[#1F2630] text-[#E5B24C]'
                          : 'text-[#9CA3AF] hover:bg-[#12161C] hover:text-[#F3F4F6]'
                      }`}
                    >
                      {a}/{b}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => refreshData()}
                  aria-label="Vernieuw live data"
                  className="ml-1 rounded p-1.5 text-[#9CA3AF] hover:bg-[#12161C] hover:text-[#F3F4F6]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Main 3-Column Trading Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#1F2630]">
              {/* Chart & Activity */}
              <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-[#1F2630] flex flex-col">
                <MarketChart
                  baseSymbol={baseSymbol}
                  quoteSymbol={quoteSymbol}
                  refPrice={refPrice}
                  poolSpotPrice={snapshot?.pairPool.spotPriceUsdt ?? 0}
                  bids={snapshot?.orderbook.bids ?? []}
                  asks={snapshot?.orderbook.asks ?? []}
                  filledAsks={snapshot?.orderbook.filledAsks ?? []}
                  filledBids={snapshot?.orderbook.filledBids ?? []}
                  recentEvents={snapshot?.recentEvents ?? []}
                />
                <ActivityTable
                  events={snapshot?.recentEvents ?? []}
                  filledAsks={snapshot?.orderbook.filledAsks ?? []}
                  filledBids={snapshot?.orderbook.filledBids ?? []}
                  loading={loading}
                />
              </div>

              {/* Live Orderbook */}
              <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#1F2630] min-h-[420px]">
                <OrderbookPanel
                  bids={snapshot?.orderbook.bids ?? []}
                  asks={snapshot?.orderbook.asks ?? []}
                  bestBid={snapshot?.orderbook.bestBid ?? 0}
                  bestAsk={snapshot?.orderbook.bestAsk ?? 0}
                  spread={snapshot?.orderbook.spread ?? 0}
                  onSelectOrder={handleSelectOrder}
                  loading={loading}
                  compact
                />
              </div>

              {/* Trade Execution Ticket */}
              <div className="lg:col-span-3 min-h-[420px]">
                <TradeTicket
                  tokenStates={snapshot?.tokens ?? {}}
                  walletAddress={walletAddress}
                  walletChainId={walletChainId}
                  tokenInSymbol={tokenInSymbol}
                  tokenOutSymbol={tokenOutSymbol}
                  onChangePair={(a, b) => {
                    setTokenInSymbol(a);
                    setTokenOutSymbol(b);
                  }}
                  prefilledOrder={prefilledOrder}
                  onConnectWallet={handleConnectWallet}
                  onSwitchChain={handleSwitchChain}
                  onTxSuccess={(message, txHash) => showToast({ type: 'success', message, txHash })}
                  onTxError={(message) => showToast({ type: 'error', message })}
                  onRefresh={() => refreshData()}
                />
              </div>
            </div>

            {/* Required internal token notice */}
            <div className="px-4 py-3 sm:px-6 text-xs text-[#9CA3AF]">
              Let op: wEURC, wUSDT, wUSDC en Credits zijn interne tokens op Chain 1010, geen externe euro/dollar dekking.
            </div>
          </div>
        )}

        {activeTab === 'markten' && (
          <MarketsView
            snapshot={snapshot}
            loading={loading}
            onTradeToken={(sym) => {
              if (sym === 'SBTC') {
                setTokenInSymbol('wUSDT');
                setTokenOutSymbol('SBTC');
              } else {
                setTokenInSymbol(sym);
                setTokenOutSymbol('SBTC');
              }
              handleSelectTab('handel');
            }}
          />
        )}

        {activeTab === 'liquiditeit' && (
          <LiquidityView
            snapshot={snapshot}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            onConnectWallet={handleConnectWallet}
            onSwitchChain={handleSwitchChain}
            onTxSuccess={(message, txHash) => showToast({ type: 'success', message, txHash })}
            onTxError={(message) => showToast({ type: 'error', message })}
            onRefresh={() => refreshData()}
          />
        )}

        {activeTab === 'orderboek' && (
          <OrderbookView
            snapshot={snapshot}
            loading={loading}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            tokenInSymbol={tokenInSymbol}
            tokenOutSymbol={tokenOutSymbol}
            onChangePair={(a, b) => {
              setTokenInSymbol(a);
              setTokenOutSymbol(b);
            }}
            prefilledOrder={prefilledOrder}
            onSelectOrder={handleSelectOrder}
            onConnectWallet={handleConnectWallet}
            onSwitchChain={handleSwitchChain}
            onTxSuccess={(message, txHash) => showToast({ type: 'success', message, txHash })}
            onTxError={(message) => showToast({ type: 'error', message })}
            onRefresh={() => refreshData()}
          />
        )}

        {activeTab === 'web4' && (
          <Web4PortalView
            snapshot={snapshot}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            onConnectWallet={handleConnectWallet}
            onSwitchChain={handleSwitchChain}
            onOpenTrade={() => handleSelectTab('handel')}
            onTxSuccess={(message) => showToast({ type: 'success', message })}
            onTxError={(message) => showToast({ type: 'error', message })}
          />
        )}

        {activeTab === 'contracten' && (
          <ContractsView
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            onConnectWallet={handleConnectWallet}
            onSwitchChain={handleSwitchChain}
            onTxSuccess={(message, txHash) => showToast({ type: 'success', message, txHash })}
            onTxError={(message) => showToast({ type: 'error', message })}
            onRefresh={() => refreshData()}
          />
        )}
      </main>

      {/* Quiet minimal footer */}
      <footer className="border-t border-[#1F2630] bg-[#0B0E11] px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 text-xs text-[#6B7280]">
          <span>Sovereign Chain · Chain ID 1010</span>
          <div className="flex flex-wrap items-center gap-5">
            <a href={SOVEREIGN_CHAIN.websiteUrl} target="_blank" rel="noreferrer" className="hover:text-[#E5E7EB]">
              Website
            </a>
            <a href={SOVEREIGN_CHAIN.explorerUrl} target="_blank" rel="noreferrer" className="hover:text-[#E5E7EB]">
              Explorer
            </a>
            <a href={SOVEREIGN_CHAIN.tradeUrl} target="_blank" rel="noreferrer" className="hover:text-[#E5E7EB]">
              Trade
            </a>
            <a href={SOVEREIGN_CHAIN.apiUrl} target="_blank" rel="noreferrer" className="hover:text-[#E5E7EB]">
              API / Login
            </a>
          </div>
        </div>
      </footer>

      {/* Wallet Modal */}
      {walletAddress && (
        <WalletModal
          open={walletModalOpen}
          onClose={() => setWalletModalOpen(false)}
          address={walletAddress}
          chainId={walletChainId}
          tokenStates={snapshot?.tokens ?? {}}
          onSwitchChain={handleSwitchChain}
          onDisconnect={handleDisconnect}
          onRefresh={() => refreshData()}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-2.5 rounded-md border px-4 py-3 text-xs shadow-lg ${
            toast.type === 'success'
              ? 'border-[#16A34A]/50 bg-[#12161C] text-[#E5E7EB]'
              : 'border-[#DC2626]/50 bg-[#12161C] text-[#FCA5A5]'
          }`}
          role="status"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#22C55E] mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-[#EF4444] mt-0.5" />
          )}
          <div className="flex-1 space-y-1">
            <p className="leading-snug">{toast.message}</p>
            {toast.txHash && (
              <a
                href={explorerTxUrl(toast.txHash)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#E5B24C] hover:underline"
              >
                <span>Bekijk transactie</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[#6B7280] hover:text-[#F3F4F6]"
            aria-label="Sluit melding"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

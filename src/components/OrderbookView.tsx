import { ExternalLink } from 'lucide-react';
import { explorerAddressUrl, formatAmount, shortAddress, SOVEREIGN_CHAIN } from '../config/chain';
import { ChainSnapshot, OrderbookEntry } from '../services/chainService';
import { OrderbookPanel } from './OrderbookPanel';
import { TradeTicket } from './TradeTicket';

interface OrderbookViewProps {
  snapshot: ChainSnapshot | null;
  loading: boolean;
  walletAddress: string | null;
  walletChainId: number | null;
  tokenInSymbol: string;
  tokenOutSymbol: string;
  onChangePair: (inSym: string, outSym: string) => void;
  prefilledOrder: { side: 'bid' | 'ask'; unitPrice: number; sbtcAmount: number; ts: number } | null;
  onSelectOrder: (side: 'bid' | 'ask', entry: OrderbookEntry) => void;
  onConnectWallet: () => void;
  onSwitchChain: () => Promise<void>;
  onTxSuccess: (message: string, txHash: string) => void;
  onTxError: (message: string) => void;
  onRefresh: () => Promise<void>;
}

export function OrderbookView({
  snapshot,
  loading,
  walletAddress,
  walletChainId,
  tokenInSymbol,
  tokenOutSymbol,
  onChangePair,
  prefilledOrder,
  onSelectOrder,
  onConnectWallet,
  onSwitchChain,
  onTxSuccess,
  onTxError,
  onRefresh,
}: OrderbookViewProps) {
  const ob = snapshot?.orderbook;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2630] pb-6">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F4F6]">
            On-chain orderboek
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#9CA3AF]">
            Live open en gevulde bids/asks uitgelezen uit het Orderbook-contract op Sovereign Chain. Klik een rij aan om prijs en aantal over te nemen.
          </p>
        </div>

        <a
          href={explorerAddressUrl(SOVEREIGN_CHAIN.contracts.orderbook)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 font-mono text-xs text-[#9CA3AF] hover:text-[#E5B24C]"
        >
          <span>{shortAddress(SOVEREIGN_CHAIN.contracts.orderbook, 6)}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#1F2630] divide-y lg:divide-y-0 lg:divide-x divide-[#1F2630]">
        <div className="px-4 py-4">
          <p className="text-xs text-[#9CA3AF]">Hoogste bid</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#4ADE80] tabular-nums">
            {ob?.bestBid ? formatAmount(ob.bestBid, 0) : '—'}
          </p>
        </div>
        <div className="px-4 py-4">
          <p className="text-xs text-[#9CA3AF]">Laagste ask</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#F87171] tabular-nums">
            {ob?.bestAsk ? formatAmount(ob.bestAsk, 0) : '—'}
          </p>
        </div>
        <div className="px-4 py-4">
          <p className="text-xs text-[#9CA3AF]">Spread</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#F3F4F6] tabular-nums">
            {ob?.spread ? formatAmount(ob.spread, 0) : '—'}
          </p>
        </div>
        <div className="px-4 py-4">
          <p className="text-xs text-[#9CA3AF]">Open orders</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#F3F4F6] tabular-nums">
            {ob ? ob.bids.length + ob.asks.length : '—'}
          </p>
        </div>
      </div>

      <div className="grid gap-0 border border-[#1F2630] lg:grid-cols-12">
        <div className="lg:col-span-8 border-b lg:border-b-0 lg:border-r border-[#1F2630]">
          <OrderbookPanel
            bids={ob?.bids ?? []}
            asks={ob?.asks ?? []}
            bestBid={ob?.bestBid ?? 0}
            bestAsk={ob?.bestAsk ?? 0}
            spread={ob?.spread ?? 0}
            onSelectOrder={onSelectOrder}
            loading={loading}
            compact={false}
          />
        </div>
        <div className="lg:col-span-4">
          <TradeTicket
            tokenStates={snapshot?.tokens ?? {}}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            initialMode="limit"
            tokenInSymbol={tokenInSymbol}
            tokenOutSymbol={tokenOutSymbol}
            onChangePair={onChangePair}
            prefilledOrder={prefilledOrder}
            onConnectWallet={onConnectWallet}
            onSwitchChain={onSwitchChain}
            onTxSuccess={onTxSuccess}
            onTxError={onTxError}
            onRefresh={onRefresh}
          />
        </div>
      </div>
    </div>
  );
}

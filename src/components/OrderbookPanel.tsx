import { OrderbookEntry } from '../services/chainService';
import { formatAmount, shortAddress } from '../config/chain';

interface OrderbookPanelProps {
  bids: OrderbookEntry[];
  asks: OrderbookEntry[];
  bestBid: number;
  bestAsk: number;
  spread: number;
  onSelectOrder?: (side: 'bid' | 'ask', entry: OrderbookEntry) => void;
  loading?: boolean;
  compact?: boolean;
}

export function OrderbookPanel({
  bids,
  asks,
  bestBid,
  bestAsk,
  spread,
  onSelectOrder,
  loading,
  compact = true,
}: OrderbookPanelProps) {
  const displayAsks = [...asks].slice(0, compact ? 8 : 20).reverse();
  const displayBids = bids.slice(0, compact ? 8 : 20);

  const maxAskCum = displayAsks.reduce((acc, a) => acc + a.sbtcAmount, 0) || 1;
  const maxBidCum = displayBids.reduce((acc, b) => acc + b.sbtcAmount, 0) || 1;
  const maxDepth = Math.max(maxAskCum, maxBidCum);

  const askCumulative: number[] = [];
  let runningAsk = 0;
  for (let i = displayAsks.length - 1; i >= 0; i--) {
    runningAsk += displayAsks[i].sbtcAmount;
    askCumulative[i] = runningAsk;
  }

  const bidCumulative: number[] = [];
  let runningBid = 0;
  for (let i = 0; i < displayBids.length; i++) {
    runningBid += displayBids[i].sbtcAmount;
    bidCumulative[i] = runningBid;
  }

  const spreadPct = bestBid > 0 ? (spread / bestBid) * 100 : 0;

  return (
    <section className="flex h-full flex-col bg-[#0B0E11]" aria-label="On-chain orderboek">
      <div className="flex items-center justify-between border-b border-[#1F2630] px-4 py-3">
        <h2 className="text-xs font-semibold text-[#F3F4F6]">Orderboek (SBTC)</h2>
        <span className="text-[11px] font-mono text-[#6B7280] tabular-nums">
          {asks.length + bids.length} open
        </span>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-3 border-b border-[#1F2630] px-4 py-2 text-[11px] text-[#6B7280]">
        <span>Prijs / SBTC</span>
        <span className="text-right">Aantal (SBTC)</span>
        <span className="text-right">Totaal</span>
      </div>

      {loading && bids.length === 0 && asks.length === 0 ? (
        <div className="space-y-1.5 p-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="h-5 rounded bg-[#12161C]" />
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between overflow-y-auto">
          {/* Asks (sells) */}
          <div className="flex flex-col justify-end py-1">
            {displayAsks.length === 0 ? (
              <p className="px-4 py-3 text-xs text-[#6B7280]">Geen open verkooporders</p>
            ) : (
              displayAsks.map((ask, idx) => {
                const depthPct = Math.min(100, (askCumulative[idx] / maxDepth) * 100);
                return (
                  <button
                    key={`ask-${ask.id}`}
                    type="button"
                    onClick={() => onSelectOrder?.('bid', ask)}
                    title={`Order #${ask.id} door ${shortAddress(ask.maker)} — klik om over te nemen`}
                    className="relative grid grid-cols-3 items-center px-4 py-1 text-left font-mono text-xs tabular-nums hover:bg-[#171C24] transition-colors"
                  >
                    <span
                      className="pointer-events-none absolute inset-y-0 right-0 bg-[#DC2626]/12"
                      style={{ width: `${depthPct}%` }}
                      aria-hidden="true"
                    />
                    <span className="relative z-10 text-[#F87171]">
                      {formatAmount(ask.unitPrice, 0)}
                    </span>
                    <span className="relative z-10 text-right text-[#E5E7EB]">
                      {ask.sbtcAmount.toFixed(4)}
                    </span>
                    <span className="relative z-10 text-right text-[#9CA3AF]">
                      {formatAmount(ask.quoteTotal, 2)}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Spread row */}
          <div className="flex items-center justify-between border-y border-[#1F2630] bg-[#12161C] px-4 py-2 font-mono tabular-nums">
            <span className="text-xs font-semibold text-[#F3F4F6]">
              Spread {spread > 0 ? formatAmount(spread, 0) : '—'}
            </span>
            <span className="text-[11px] text-[#9CA3AF]">
              {bestAsk > 0 && bestBid > 0 ? `${spreadPct.toFixed(2)}%` : 'Live RPC'}
            </span>
          </div>

          {/* Bids (buys) */}
          <div className="py-1">
            {displayBids.length === 0 ? (
              <p className="px-4 py-3 text-xs text-[#6B7280]">Geen open kooporders</p>
            ) : (
              displayBids.map((bid, idx) => {
                const depthPct = Math.min(100, (bidCumulative[idx] / maxDepth) * 100);
                return (
                  <button
                    key={`bid-${bid.id}`}
                    type="button"
                    onClick={() => onSelectOrder?.('ask', bid)}
                    title={`Order #${bid.id} door ${shortAddress(bid.maker)} — klik om over te nemen`}
                    className="relative grid grid-cols-3 items-center px-4 py-1 text-left font-mono text-xs tabular-nums hover:bg-[#171C24] transition-colors"
                  >
                    <span
                      className="pointer-events-none absolute inset-y-0 right-0 bg-[#16A34A]/12"
                      style={{ width: `${depthPct}%` }}
                      aria-hidden="true"
                    />
                    <span className="relative z-10 text-[#4ADE80]">
                      {formatAmount(bid.unitPrice, 0)}
                    </span>
                    <span className="relative z-10 text-right text-[#E5E7EB]">
                      {bid.sbtcAmount.toFixed(4)}
                    </span>
                    <span className="relative z-10 text-right text-[#9CA3AF]">
                      {formatAmount(bid.quoteTotal, 2)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}

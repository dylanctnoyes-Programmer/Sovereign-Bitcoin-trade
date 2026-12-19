import { ExternalLink } from 'lucide-react';
import { explorerTxUrl, formatAmount, shortAddress } from '../config/chain';
import { OrderbookEntry, PoolEventEntry } from '../services/chainService';
import { useState } from 'react';

interface ActivityTableProps {
  events: PoolEventEntry[];
  filledAsks: OrderbookEntry[];
  filledBids: OrderbookEntry[];
  loading?: boolean;
}

export function ActivityTable({ events, filledAsks, filledBids, loading }: ActivityTableProps) {
  const [subTab, setSubTab] = useState<'pool' | 'orders'>('pool');

  const allFilled = [
    ...filledAsks.map((o) => ({ ...o, statusLabel: 'Gevulde verkoop' })),
    ...filledBids.map((o) => ({ ...o, statusLabel: 'Gevulde koop' })),
  ].sort((a, b) => b.id - a.id);

  return (
    <section className="bg-[#0B0E11]" aria-label="Recente on-chain activiteit">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2630] px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-md bg-[#12161C] p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('pool')}
            className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              subTab === 'pool' ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
            }`}
          >
            UniversalPool events ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              subTab === 'orders' ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
            }`}
          >
            Gevulde orders ({allFilled.length})
          </button>
        </div>
        <span className="text-[11px] text-[#6B7280]">Rechtstreeks van Chain 1010</span>
      </div>

      {subTab === 'pool' ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1F2630] text-[11px] text-[#6B7280]">
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Actie</th>
                <th className="px-4 py-2.5 font-medium text-right">Blok</th>
                <th className="px-4 py-2.5 font-medium">Wallet</th>
                <th className="px-4 py-2.5 font-medium text-right">Explorer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2630]">
              {loading && events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#6B7280]">
                    Transacties laden van Sovereign Chain…
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#6B7280]">
                    Nog geen UniversalPool transacties gevonden.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#12161C]/70 transition-colors">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          ev.type === 'swap' ? 'text-[#E5B24C]' : 'text-[#4ADE80]'
                        }`}
                      >
                        {ev.type === 'swap' ? 'Swap' : 'Storting'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#E5E7EB] tabular-nums">
                      {ev.type === 'swap'
                        ? `${formatAmount(ev.amountIn, 4)} ${ev.tokenInSymbol} → ${formatAmount(ev.amountOut ?? 0, 6)} ${ev.tokenOutSymbol}`
                        : `${formatAmount(ev.amountIn, 4)} ${ev.tokenInSymbol} → ${formatAmount(ev.creditsMinted ?? 0, 2)} CREDITS`}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#9CA3AF] tabular-nums">
                      #{ev.blockNumber}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#9CA3AF] tabular-nums">
                      {shortAddress(ev.user)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <a
                        href={explorerTxUrl(ev.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#E5B24C]"
                      >
                        <span>Bekijk</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[500px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1F2630] text-[11px] text-[#6B7280]">
                <th className="px-4 py-2.5 font-medium">Order</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium text-right">Prijs / SBTC</th>
                <th className="px-4 py-2.5 font-medium text-right">Aantal SBTC</th>
                <th className="px-4 py-2.5 font-medium text-right">Totaal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2630]">
              {allFilled.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#6B7280]">
                    Nog geen gevulde orderboek-orders op Chain 1010.
                  </td>
                </tr>
              ) : (
                allFilled.map((o) => (
                  <tr key={`${o.side}-${o.id}`} className="hover:bg-[#12161C]/70 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-[#9CA3AF] tabular-nums">#{o.id}</td>
                    <td
                      className={`px-4 py-2.5 font-medium ${
                        o.side === 'bid' ? 'text-[#4ADE80]' : 'text-[#F87171]'
                      }`}
                    >
                      {o.statusLabel}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#F3F4F6] tabular-nums">
                      {formatAmount(o.unitPrice, 0)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#E5E7EB] tabular-nums">
                      {o.sbtcAmount.toFixed(4)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#9CA3AF] tabular-nums">
                      {formatAmount(o.quoteTotal, 2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

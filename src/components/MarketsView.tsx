import { Check, Copy, Download, ExternalLink, Wallet } from 'lucide-react';
import { useState } from 'react';
import { explorerAddressUrl, formatAmount, shortAddress, TOKENS } from '../config/chain';
import { ChainSnapshot } from '../services/chainService';
import { extractWalletError, watchAssetInWallet } from '../services/walletService';
import { TokenIcon } from './TokenIcon';

interface MarketsViewProps {
  snapshot: ChainSnapshot | null;
  loading: boolean;
  onTradeToken: (symbol: string) => void;
}

export function MarketsView({ snapshot, loading, onTradeToken }: MarketsViewProps) {
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'internal' | 'core'>('all');
  const [walletMsg, setWalletMsg] = useState<string | null>(null);

  const filteredTokens = TOKENS.filter((t) => {
    if (filter === 'internal') return t.isInternal;
    if (filter === 'core') return !t.isInternal;
    return true;
  });

  const handleCopy = (addr: string) => {
    navigator.clipboard?.writeText(addr);
    setCopiedAddr(addr);
    setTimeout(() => setCopiedAddr(null), 1600);
  };

  const handleWatchAsset = async (symbol: string) => {
    const tok = TOKENS.find((t) => t.symbol === symbol);
    if (!tok) return;
    try {
      await watchAssetInWallet(tok);
      setWalletMsg(`${tok.displaySymbol} met logo gekoppeld in je wallet.`);
      setTimeout(() => setWalletMsg(null), 3500);
    } catch (err) {
      setWalletMsg(extractWalletError(err));
      setTimeout(() => setWalletMsg(null), 4000);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2630] pb-6">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F4F6]">
            Markten &amp; reserves
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#9CA3AF]">
            Live on-chain voorraad, UniversalPool-reserves en referentieprijzen van alle 6 tokens op Sovereign Chain (Chain ID 1010).
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-[#12161C] p-1">
          {[
            { id: 'all' as const, label: 'Alle (6)' },
            { id: 'core' as const, label: 'Kernassets' },
            { id: 'internal' as const, label: 'Interne tokens' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                filter === tab.id ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Key metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#1F2630] divide-y lg:divide-y-0 lg:divide-x divide-[#1F2630]">
        <div className="py-5 px-4">
          <p className="text-xs text-[#9CA3AF]">SBTC referentieprijs</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#F3F4F6] tabular-nums">
            {snapshot?.tokens.SBTC ? `$${formatAmount(snapshot.tokens.SBTC.priceUsd, 2)}` : '—'}
          </p>
        </div>
        <div className="py-5 px-4">
          <p className="text-xs text-[#9CA3AF]">SBTC/wUSDT poolkoers</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#F3F4F6] tabular-nums">
            {snapshot?.pairPool.spotPriceUsdt ? formatAmount(snapshot.pairPool.spotPriceUsdt, 2) : '—'}
          </p>
        </div>
        <div className="py-5 px-4">
          <p className="text-xs text-[#9CA3AF]">SBTC/wUSDT TVL (intern)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#F3F4F6] tabular-nums">
            {snapshot?.pairPool.totalTvlUsd ? `$${formatAmount(snapshot.pairPool.totalTvlUsd, 0)}` : '—'}
          </p>
        </div>
        <div className="py-5 px-4">
          <p className="text-xs text-[#9CA3AF]">Actief blok</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#F3F4F6] tabular-nums">
            {snapshot ? `#${snapshot.blockNumber.toLocaleString('nl-NL')}` : '—'}
          </p>
        </div>
      </div>

      {/* Tokens Table */}
      <div className="overflow-x-auto border-b border-[#1F2630]">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#1F2630] text-xs text-[#6B7280]">
              <th className="py-3 pr-4 font-medium">Token</th>
              <th className="px-4 py-3 font-medium">Contractadres</th>
              <th className="px-4 py-3 font-medium text-right">Ref. waarde</th>
              <th className="px-4 py-3 font-medium text-right">UniversalPool reserve</th>
              <th className="px-4 py-3 font-medium text-right">Totale voorraad</th>
              <th className="px-4 py-3 font-medium text-right">Jouw saldo</th>
              <th className="py-3 pl-4 font-medium text-right">Actie</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2630]">
            {filteredTokens.map((tok) => {
              const st = snapshot?.tokens[tok.symbol];
              return (
                <tr key={tok.symbol} className="hover:bg-[#12161C]/70 transition-colors">
                  <td className="py-4 pr-4">
                    <div className="flex items-center gap-3">
                      <TokenIcon symbol={tok.symbol} size="md" />
                      <div>
                        <p className="font-semibold text-[#F3F4F6]">{tok.displaySymbol}</p>
                        <p className="text-xs text-[#6B7280]">
                          {tok.name} · {tok.decimals} dec.
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2 font-mono text-xs text-[#9CA3AF]">
                      <span>{shortAddress(tok.address, 6)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(tok.address)}
                        className="text-[#6B7280] hover:text-[#F3F4F6]"
                        aria-label={`Kopieer ${tok.displaySymbol} adres`}
                      >
                        {copiedAddr === tok.address ? (
                          <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <a
                        href={explorerAddressUrl(tok.address)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#6B7280] hover:text-[#E5B24C]"
                        aria-label={`Bekijk ${tok.displaySymbol} op Explorer`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-[#F3F4F6] tabular-nums">
                    {loading && !st ? '…' : st?.priceUsd ? `$${formatAmount(st.priceUsd, 2)}` : '—'}
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-[#E5E7EB] tabular-nums">
                    {loading && !st ? '…' : st ? formatAmount(st.universalPoolReserve, 4) : '0'}
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-[#9CA3AF] tabular-nums">
                    {loading && !st ? '…' : st ? formatAmount(st.totalSupply, 2) : '0'}
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-[#F3F4F6] tabular-nums">
                    {st ? formatAmount(st.walletBalance, 4) : '0'}
                  </td>
                  <td className="py-4 pl-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <a
                        href={tok.logoUrl}
                        download={tok.downloadFilename}
                        title={`Download ${tok.displaySymbol} logo (JPG)`}
                        aria-label={`Download ${tok.displaySymbol} logo als JPG`}
                        className="inline-flex items-center justify-center rounded border border-[#2D3644] bg-[#12161C] p-1.5 text-[#9CA3AF] hover:border-[#D9A13B] hover:text-[#E5B24C]"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleWatchAsset(tok.symbol)}
                        title={`Voeg ${tok.displaySymbol} met logo toe aan wallet (EIP-747)`}
                        aria-label={`Koppel ${tok.displaySymbol} logo in wallet`}
                        className="inline-flex items-center justify-center rounded border border-[#2D3644] bg-[#12161C] p-1.5 text-[#9CA3AF] hover:border-[#D9A13B] hover:text-[#E5B24C]"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                      </button>
                      {tok.symbol !== 'CREDITS' ? (
                        <button
                          type="button"
                          onClick={() => onTradeToken(tok.symbol)}
                          className="rounded border border-[#2D3644] bg-[#12161C] px-3 py-1.5 text-xs font-medium text-[#F3F4F6] hover:border-[#D9A13B] hover:text-[#E5B24C]"
                        >
                          Handel
                        </button>
                      ) : (
                        <span className="px-1 text-xs text-[#6B7280]">Credit</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {walletMsg && (
        <p className="rounded border border-[#D9A13B]/40 bg-[#12161C] px-3 py-2 text-xs text-[#FDE68A]">
          {walletMsg}
        </p>
      )}

      <p className="text-xs text-[#9CA3AF]">
        Let op: wEURC, wUSDT, wUSDC en Credits zijn interne tokens op Chain 1010, geen externe euro/dollar dekking.
      </p>
    </div>
  );
}

import { Check, Copy, ExternalLink, LogOut, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { explorerAddressUrl, formatAmount, shortAddress, SOVEREIGN_CHAIN, TOKENS } from '../config/chain';
import { TokenMarketState } from '../services/chainService';
import { TokenIcon } from './TokenIcon';

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
  address: string;
  chainId: number | null;
  tokenStates: Record<string, TokenMarketState>;
  onSwitchChain: () => Promise<void>;
  onDisconnect: () => void;
  onRefresh: () => Promise<void>;
}

export function WalletModal({
  open,
  onClose,
  address,
  chainId,
  tokenStates,
  onSwitchChain,
  onDisconnect,
  onRefresh,
}: WalletModalProps) {
  const [copied, setCopied] = useState(false);
  const [switching, setSwitching] = useState(false);

  if (!open) return null;

  const isCorrectChain = chainId === SOVEREIGN_CHAIN.chainId;
  const isOwner = address.toLowerCase() === SOVEREIGN_CHAIN.owner.toLowerCase();

  const handleCopy = () => {
    navigator.clipboard?.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSwitch = async () => {
    setSwitching(true);
    try {
      await onSwitchChain();
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-[#2D3644] bg-[#12161C] text-[#F3F4F6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1F2630] px-5 py-4">
          <h2 id="wallet-dialog-title" className="font-[family-name:var(--font-display)] text-base font-semibold">
            Verbonden wallet
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#9CA3AF] hover:bg-[#1F2630] hover:text-[#F3F4F6]"
            aria-label="Sluit venster"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Address & actions */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-sm font-medium text-[#F3F4F6] tabular-nums">
                {shortAddress(address, 6)}
              </p>
              <p className="mt-1 text-xs text-[#9CA3AF]">
                {isOwner ? 'Contract-owner wallet' : 'Standaard handelsaccount'} · Chain {chainId ?? '—'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-[#2D3644] bg-[#0B0E11] px-2.5 py-1.5 text-xs text-[#D1D5DB] hover:border-[#D9A13B]/60"
                title="Kopieer adres"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Gekopieerd' : 'Kopieer'}</span>
              </button>
              <a
                href={explorerAddressUrl(address)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center rounded border border-[#2D3644] bg-[#0B0E11] p-1.5 text-[#D1D5DB] hover:border-[#D9A13B]/60"
                title="Bekijk op Sovereign Explorer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Wrong chain prompt */}
          {!isCorrectChain && (
            <div className="rounded-md border border-[#DC2626]/40 bg-[#DC2626]/10 p-3.5">
              <p className="text-xs text-[#FCA5A5]">
                Je wallet staat op Chain {chainId}. Schakel over naar Sovereign Chain (1010) om swaps en orders uit te voeren.
              </p>
              <button
                type="button"
                onClick={handleSwitch}
                disabled={switching}
                className="mt-2.5 w-full rounded bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#EF4444] disabled:opacity-60"
              >
                {switching ? 'Netwerk toevoegen…' : 'Wissel naar Sovereign Chain (1010)'}
              </button>
            </div>
          )}

          {/* Balances */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-medium text-[#9CA3AF]">Saldi op Chain 1010</span>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1 text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Vernieuw</span>
              </button>
            </div>
            <div className="divide-y divide-[#1F2630] border-y border-[#1F2630]">
              {TOKENS.map((tok) => {
                const st = tokenStates[tok.symbol];
                return (
                  <div key={tok.symbol} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-2.5">
                      <TokenIcon symbol={tok.symbol} size="sm" />
                      <div>
                        <p className="text-xs font-medium text-[#F3F4F6]">{tok.displaySymbol}</p>
                        <p className="text-[11px] text-[#6B7280]">{tok.decimals} dec.</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#F3F4F6] tabular-nums">
                      {st ? formatAmount(st.walletBalance, tok.decimals === 6 ? 2 : 6) : '0'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onDisconnect();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[#2D3644] bg-[#0B0E11] px-4 py-2 text-xs font-medium text-[#FCA5A5] hover:border-[#DC2626]/50 hover:bg-[#DC2626]/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Verbreek verbinding</span>
          </button>
        </div>
      </div>
    </div>
  );
}

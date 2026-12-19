import { Wallet } from 'lucide-react';
import { shortAddress, SOVEREIGN_CHAIN } from '../config/chain';

export type NavTab = 'handel' | 'markten' | 'liquiditeit' | 'orderboek' | 'web4' | 'contracten';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  walletAddress: string | null;
  walletChainId: number | null;
  onWalletClick: () => void;
  isConnecting: boolean;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'handel', label: 'Handel' },
  { id: 'markten', label: 'Markten' },
  { id: 'liquiditeit', label: 'Liquiditeit' },
  { id: 'orderboek', label: 'Orderboek' },
  { id: 'web4', label: 'Web4 Portal' },
  { id: 'contracten', label: 'Contracten' },
];

export function Header({
  activeTab,
  onSelectTab,
  walletAddress,
  walletChainId,
  onWalletClick,
  isConnecting,
}: HeaderProps) {
  const isWrongChain = Boolean(walletAddress && walletChainId !== SOVEREIGN_CHAIN.chainId);

  return (
    <header className="sticky top-0 z-30 border-b border-[#1F2630] bg-[#0B0E11]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('handel')}
          className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#F3F4F6] whitespace-nowrap shrink-0 hover:text-[#E5B24C] transition-colors"
        >
          Sovereign Trade
        </button>

        {/* Zone 2: Primary navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Hoofdnavigatie">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#D9A13B]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onWalletClick}
            disabled={isConnecting}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isWrongChain
                ? 'bg-[#DC2626] text-white hover:bg-[#EF4444]'
                : walletAddress
                  ? 'border border-[#2D3644] bg-[#12161C] text-[#F3F4F6] hover:border-[#D9A13B]/60 font-mono tabular-nums'
                  : 'bg-[#D9A13B] text-[#0B0E11] hover:bg-[#E5B24C]'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isConnecting
                ? 'Verbinden…'
                : isWrongChain
                  ? 'Wissel naar 1010'
                  : walletAddress
                    ? shortAddress(walletAddress)
                    : 'Verbind wallet'}
            </span>
          </button>
        </div>
      </div>

      {/* Compact single-row mobile navigation */}
      <nav
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[#1F2630] px-4 py-2.5"
        aria-label="Mobiele navigatie"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active ? 'text-[#E5B24C]' : 'text-[#9CA3AF]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

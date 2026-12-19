import { useState } from 'react';
import { TOKEN_BY_SYMBOL } from '../config/chain';

interface TokenIconProps {
  symbol: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 'w-5 h-5 text-[10px]',
  md: 'w-7 h-7 text-xs',
  lg: 'w-9 h-9 text-sm',
  xl: 'w-14 h-14 text-lg',
};

function FallbackGlyph({ symbol, size = 'md' }: TokenIconProps) {
  const cls = SIZE_MAP[size];

  switch (symbol) {
    case 'SBTC':
      return (
        <span
          className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full bg-[#D9A13B]/15 text-[#E5B24C] border border-[#D9A13B]/35 font-mono font-semibold`}
          aria-hidden="true"
        >
          ₿
        </span>
      );
    case 'wEURC':
      return (
        <span
          className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30 font-mono font-semibold`}
          aria-hidden="true"
        >
          €
        </span>
      );
    case 'wUSDT':
      return (
        <span
          className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full bg-[#16A34A]/15 text-[#86EFAC] border border-[#16A34A]/30 font-mono font-semibold`}
          aria-hidden="true"
        >
          ₮
        </span>
      );
    case 'wUSDC':
      return (
        <span
          className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full bg-[#0EA5E9]/15 text-[#7DD3FC] border border-[#0EA5E9]/30 font-mono font-semibold`}
          aria-hidden="true"
        >
          $
        </span>
      );
    case 'ETH':
      return (
        <span
          className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full bg-[#A1A1AA]/15 text-[#E4E4E7] border border-[#A1A1AA]/30`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 16 16" className="w-[58%] h-[58%] fill-current">
            <path d="M8 1L3.2 8.2 8 11l4.8-2.8L8 1zm0 11.1L3.2 9.3 8 15l4.8-5.7L8 12.1z" />
          </svg>
        </span>
      );
    default:
      return (
        <span
          className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full bg-[#D9A13B]/10 text-[#D4D4D8] border border-[#2D3644] font-mono font-semibold`}
          aria-hidden="true"
        >
          C
        </span>
      );
  }
}

export function TokenIcon({ symbol, size = 'md' }: TokenIconProps) {
  const [failed, setFailed] = useState(false);
  const config = TOKEN_BY_SYMBOL[symbol];
  const cls = SIZE_MAP[size];

  if (!config?.logoUrl || failed) {
    return <FallbackGlyph symbol={symbol} size={size} />;
  }

  return (
    <span
      className={`${cls} relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#2D3644] bg-[#0B0E11]`}
    >
      <img
        src={config.logoUrl}
        alt={`${config.displaySymbol} logo`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full scale-[1.35] object-cover"
      />
    </span>
  );
}

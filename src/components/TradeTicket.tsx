import { ArrowUpDown, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import {
  explorerTxUrl,
  formatAmount,
  POOL_SWAPPABLE_TOKENS,
  SOVEREIGN_CHAIN,
  TOKEN_BY_SYMBOL,
} from '../config/chain';
import { estimatePoolSwap, TokenMarketState } from '../services/chainService';
import {
  approveToken,
  executePlaceOrder,
  executePoolSwap,
  extractWalletError,
} from '../services/walletService';
import { TokenIcon } from './TokenIcon';

interface TradeTicketProps {
  tokenStates: Record<string, TokenMarketState>;
  walletAddress: string | null;
  walletChainId: number | null;
  initialMode?: 'swap' | 'limit';
  tokenInSymbol: string;
  tokenOutSymbol: string;
  onChangePair: (inSym: string, outSym: string) => void;
  prefilledOrder?: { side: 'bid' | 'ask'; unitPrice: number; sbtcAmount: number; ts: number } | null;
  onConnectWallet: () => void;
  onSwitchChain: () => Promise<void>;
  onTxSuccess: (message: string, txHash: string) => void;
  onTxError: (message: string) => void;
  onRefresh: () => Promise<void>;
}

export function TradeTicket({
  tokenStates,
  walletAddress,
  walletChainId,
  initialMode = 'swap',
  tokenInSymbol,
  tokenOutSymbol,
  onChangePair,
  prefilledOrder,
  onConnectWallet,
  onSwitchChain,
  onTxSuccess,
  onTxError,
  onRefresh,
}: TradeTicketProps) {
  const [mode, setMode] = useState<'swap' | 'limit'>(initialMode);
  const [amountIn, setAmountIn] = useState('');
  const [orderSide, setOrderSide] = useState<'bid' | 'ask'>('bid');
  const [orderSbtc, setOrderSbtc] = useState('0.001');
  const [orderUnitPrice, setOrderUnitPrice] = useState('112000');
  const [busy, setBusy] = useState(false);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (prefilledOrder) {
      setMode('limit');
      setOrderSide(prefilledOrder.side);
      setOrderSbtc(prefilledOrder.sbtcAmount.toString());
      setOrderUnitPrice(Math.round(prefilledOrder.unitPrice).toString());
    }
  }, [prefilledOrder]);

  const tokenIn = TOKEN_BY_SYMBOL[tokenInSymbol];
  const tokenOut = TOKEN_BY_SYMBOL[tokenOutSymbol];
  const inState = tokenStates[tokenInSymbol];
  const outState = tokenStates[tokenOutSymbol];

  const isWrongChain = Boolean(walletAddress && walletChainId !== SOVEREIGN_CHAIN.chainId);
  const parsedAmountIn = Number(amountIn.replace(',', '.'));
  const estimate = estimatePoolSwap(inState, outState, Number.isFinite(parsedAmountIn) ? parsedAmountIn : 0);

  let amountInRaw = 0n;
  try {
    if (amountIn && Number.isFinite(parsedAmountIn) && parsedAmountIn > 0 && tokenIn) {
      amountInRaw = ethers.parseUnits(parsedAmountIn.toFixed(Math.min(tokenIn.decimals, 8)), tokenIn.decimals);
    }
  } catch {
    amountInRaw = 0n;
  }

  const needsApproval = Boolean(
    walletAddress && !isWrongChain && amountInRaw > 0n && (inState?.allowancePool ?? 0n) < amountInRaw
  );
  const insufficientBalance = Boolean(
    walletAddress && inState && amountInRaw > 0n && inState.walletBalanceRaw < amountInRaw
  );

  const parsedSbtc = Number(orderSbtc.replace(',', '.'));
  const parsedPrice = Number(orderUnitPrice.replace(',', '.'));
  const orderQuoteTotal =
    Number.isFinite(parsedSbtc) && Number.isFinite(parsedPrice) && parsedSbtc > 0 && parsedPrice > 0
      ? parsedSbtc * parsedPrice
      : 0;

  const handleFlip = () => {
    onChangePair(tokenOutSymbol, tokenInSymbol);
    setAmountIn('');
  };

  const handlePercent = (pct: number) => {
    if (!inState) return;
    const val = inState.walletBalance * (pct / 100);
    setAmountIn(val > 0 ? val.toFixed(Math.min(inState.decimals, 6)).replace(/\.?0+$/, '') : '');
  };

  const handleSwapOrApprove = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (isWrongChain) {
      try {
        await onSwitchChain();
      } catch (e) {
        onTxError(extractWalletError(e));
      }
      return;
    }
    if (!tokenIn || !tokenOut || amountInRaw <= 0n) return;

    setBusy(true);
    try {
      if (needsApproval) {
        const tx = await approveToken(tokenIn.address, SOVEREIGN_CHAIN.contracts.universalPool, amountInRaw);
        await tx.wait();
        setLastTxHash(tx.hash);
        onTxSuccess(`${tokenIn.displaySymbol} goedgekeurd voor UniversalPool.`, tx.hash);
        await onRefresh();
      } else {
        const tx = await executePoolSwap(tokenIn.address, tokenOut.address, amountInRaw);
        await tx.wait();
        setLastTxHash(tx.hash);
        setAmountIn('');
        onTxSuccess(`Swap uitgevoerd: ${parsedAmountIn} ${tokenIn.displaySymbol} → ${tokenOut.displaySymbol}.`, tx.hash);
        await onRefresh();
      }
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (isWrongChain) {
      try {
        await onSwitchChain();
      } catch (e) {
        onTxError(extractWalletError(e));
      }
      return;
    }
    if (parsedSbtc <= 0 || orderQuoteTotal <= 0) return;

    setBusy(true);
    try {
      const sbtcRaw = ethers.parseUnits(parsedSbtc.toFixed(8), 18);
      const quoteRaw = ethers.parseUnits(orderQuoteTotal.toFixed(6), 18);
      const tx = await executePlaceOrder(orderSide, sbtcRaw, quoteRaw);
      await tx.wait();
      setLastTxHash(tx.hash);
      onTxSuccess(
        `${orderSide === 'bid' ? 'Kooporder' : 'Verkooporder'} geplaatst: ${parsedSbtc} SBTC @ ${formatAmount(parsedPrice, 0)}.`,
        tx.hash
      );
      await onRefresh();
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex h-full flex-col bg-[#0B0E11]" aria-label="Handelspaneel">
      {/* Mode selector */}
      <div className="border-b border-[#1F2630] px-4 py-3">
        <div className="grid grid-cols-2 gap-1 rounded-md bg-[#12161C] p-0.5">
          <button
            type="button"
            onClick={() => setMode('swap')}
            className={`rounded py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              mode === 'swap' ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
            }`}
          >
            Direct swap
          </button>
          <button
            type="button"
            onClick={() => setMode('limit')}
            className={`rounded py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              mode === 'limit' ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
            }`}
          >
            Limietorder
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        {mode === 'swap' ? (
          <div className="space-y-3">
            {/* Token In */}
            <div className="rounded-md border border-[#1F2630] bg-[#12161C] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#9CA3AF]">
                <span>Je betaalt</span>
                <span className="font-mono tabular-nums">
                  Saldo: {inState ? formatAmount(inState.walletBalance, 4) : '0'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountIn}
                  onChange={(e) => setAmountIn(e.target.value)}
                  placeholder="0.00"
                  aria-label="Bedrag om te wisselen"
                  className="w-full bg-transparent font-mono text-lg font-medium text-[#F3F4F6] placeholder-[#4B5563] outline-none tabular-nums"
                />
                <div className="flex items-center gap-1.5 rounded border border-[#2D3644] bg-[#0B0E11] px-2 py-1.5 shrink-0">
                  <TokenIcon symbol={tokenInSymbol} size="sm" />
                  <select
                    value={tokenInSymbol}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === tokenOutSymbol) {
                        onChangePair(next, tokenInSymbol);
                      } else {
                        onChangePair(next, tokenOutSymbol);
                      }
                    }}
                    aria-label="Kies invoertoken"
                    className="bg-transparent text-xs font-semibold text-[#F3F4F6] outline-none"
                  >
                    {POOL_SWAPPABLE_TOKENS.map((t) => (
                      <option key={t.symbol} value={t.symbol} className="bg-[#12161C]">
                        {t.displaySymbol}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {walletAddress && inState && inState.walletBalance > 0 && (
                <div className="mt-2.5 flex items-center gap-1.5">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handlePercent(pct)}
                      className="flex-1 rounded border border-[#1F2630] bg-[#0B0E11] py-1 text-[10px] font-medium text-[#9CA3AF] hover:border-[#D9A13B]/50 hover:text-[#F3F4F6]"
                    >
                      {pct === 100 ? 'Max' : `${pct}%`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Flip button */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleFlip}
                aria-label="Wissel tokens om"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2D3644] bg-[#12161C] text-[#9CA3AF] hover:border-[#D9A13B]/60 hover:text-[#F3F4F6] transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Token Out */}
            <div className="rounded-md border border-[#1F2630] bg-[#12161C] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#9CA3AF]">
                <span>Je ontvangt (schatting)</span>
                <span className="font-mono tabular-nums">
                  Saldo: {outState ? formatAmount(outState.walletBalance, 4) : '0'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={estimate.amountOut > 0 ? estimate.amountOut.toFixed(tokenOut?.decimals === 6 ? 2 : 6) : ''}
                  placeholder="0.00"
                  aria-label="Geschatte uitvoer"
                  className="w-full bg-transparent font-mono text-lg font-medium text-[#D1D5DB] placeholder-[#4B5563] outline-none tabular-nums"
                />
                <div className="flex items-center gap-1.5 rounded border border-[#2D3644] bg-[#0B0E11] px-2 py-1.5 shrink-0">
                  <TokenIcon symbol={tokenOutSymbol} size="sm" />
                  <select
                    value={tokenOutSymbol}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === tokenInSymbol) {
                        onChangePair(tokenOutSymbol, next);
                      } else {
                        onChangePair(tokenInSymbol, next);
                      }
                    }}
                    aria-label="Kies uitvoertoken"
                    className="bg-transparent text-xs font-semibold text-[#F3F4F6] outline-none"
                  >
                    {POOL_SWAPPABLE_TOKENS.map((t) => (
                      <option key={t.symbol} value={t.symbol} className="bg-[#12161C]">
                        {t.displaySymbol}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Quote details */}
            <dl className="divide-y divide-[#1F2630] border-y border-[#1F2630] text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9CA3AF]">Koers (UniversalPool)</dt>
                <dd className="font-mono text-[#E5E7EB] tabular-nums">
                  {inState && outState && outState.priceUsd > 0
                    ? `1 ${tokenInSymbol} ≈ ${formatAmount(inState.priceUsd / outState.priceUsd, 6)} ${tokenOutSymbol}`
                    : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9CA3AF]">Pool-reserve ({tokenOutSymbol})</dt>
                <dd className="font-mono text-[#E5E7EB] tabular-nums">
                  {outState ? formatAmount(outState.universalPoolReserve, 4) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9CA3AF]">Functie</dt>
                <dd className="font-mono text-[11px] text-[#9CA3AF]">
                  {needsApproval ? 'approve (0x095ea7b3)' : 'swap (0xdf791e50)'}
                </dd>
              </div>
            </dl>

            {estimate.exceedsReserve && (
              <p className="text-xs text-[#FCA5A5]">
                Uitvoer overschrijdt de huidige {tokenOutSymbol}-reserve in UniversalPool.
              </p>
            )}
            {insufficientBalance && (
              <p className="text-xs text-[#FCA5A5]">
                Onvoldoende {tokenInSymbol}-saldo in je verbonden wallet.
              </p>
            )}

            <button
              type="button"
              onClick={handleSwapOrApprove}
              disabled={busy || (Boolean(walletAddress) && !isWrongChain && (amountInRaw <= 0n || estimate.exceedsReserve || insufficientBalance))}
              className={`w-full rounded-md px-4 py-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
                isWrongChain
                  ? 'bg-[#DC2626] text-white hover:bg-[#EF4444]'
                  : 'bg-[#D9A13B] text-[#0B0E11] hover:bg-[#E5B24C]'
              }`}
            >
              {busy
                ? 'Bezig met transactie…'
                : !walletAddress
                  ? 'Verbind wallet om te swappen'
                  : isWrongChain
                    ? 'Wissel naar Sovereign Chain (1010)'
                    : needsApproval
                      ? `Keur ${tokenInSymbol} goed`
                      : `Swap ${tokenInSymbol} voor ${tokenOutSymbol}`}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Buy / Sell toggle */}
            <div className="grid grid-cols-2 gap-1 rounded-md bg-[#12161C] p-0.5">
              <button
                type="button"
                onClick={() => setOrderSide('bid')}
                className={`rounded py-1.5 text-xs font-semibold transition-colors ${
                  orderSide === 'bid'
                    ? 'bg-[#16A34A] text-white'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                Koop SBTC
              </button>
              <button
                type="button"
                onClick={() => setOrderSide('ask')}
                className={`rounded py-1.5 text-xs font-semibold transition-colors ${
                  orderSide === 'ask'
                    ? 'bg-[#DC2626] text-white'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                Verkoop SBTC
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block rounded-md border border-[#1F2630] bg-[#12161C] p-3">
                <span className="mb-1 block text-[11px] text-[#9CA3AF]">Limietprijs per SBTC</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={orderUnitPrice}
                  onChange={(e) => setOrderUnitPrice(e.target.value)}
                  className="w-full bg-transparent font-mono text-base font-medium text-[#F3F4F6] outline-none tabular-nums"
                />
              </label>

              <label className="block rounded-md border border-[#1F2630] bg-[#12161C] p-3">
                <span className="mb-1 block text-[11px] text-[#9CA3AF]">Hoeveelheid (SBTC)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={orderSbtc}
                  onChange={(e) => setOrderSbtc(e.target.value)}
                  className="w-full bg-transparent font-mono text-base font-medium text-[#F3F4F6] outline-none tabular-nums"
                />
              </label>
            </div>

            <dl className="divide-y divide-[#1F2630] border-y border-[#1F2630] text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9CA3AF]">Orderwaarde</dt>
                <dd className="font-mono text-[#F3F4F6] tabular-nums">
                  {orderQuoteTotal > 0 ? formatAmount(orderQuoteTotal, 2) : '0'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9CA3AF]">Functie</dt>
                <dd className="font-mono text-[11px] text-[#9CA3AF]">
                  {orderSide === 'bid' ? 'placeBid (0x57c90de5)' : 'placeAsk (0x75a8b702)'}
                </dd>
              </div>
            </dl>

            <p className="text-[11px] leading-relaxed text-[#6B7280]">
              Orders worden direct geschreven naar het Orderbook-contract op Chain 1010.
            </p>

            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={busy || (Boolean(walletAddress) && !isWrongChain && (parsedSbtc <= 0 || orderQuoteTotal <= 0))}
              className={`w-full rounded-md px-4 py-3 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                isWrongChain
                  ? 'bg-[#DC2626] hover:bg-[#EF4444]'
                  : orderSide === 'bid'
                    ? 'bg-[#16A34A] hover:bg-[#22C55E]'
                    : 'bg-[#DC2626] hover:bg-[#EF4444]'
              }`}
            >
              {busy
                ? 'Order versturen…'
                : !walletAddress
                  ? 'Verbind wallet voor order'
                  : isWrongChain
                    ? 'Wissel naar Sovereign Chain (1010)'
                    : orderSide === 'bid'
                      ? 'Plaats kooporder'
                      : 'Plaats verkooporder'}
            </button>
          </div>
        )}

        {/* Recent tx link */}
        {lastTxHash && (
          <a
            href={explorerTxUrl(lastTxHash)}
            target="_blank"
            rel="noreferrer"
            className="mt-4 flex items-center justify-between rounded border border-[#1F2630] bg-[#12161C] px-3 py-2 text-xs text-[#9CA3AF] hover:border-[#D9A13B]/50 hover:text-[#E5B24C]"
          >
            <span>Laatste transactie bekijken</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </section>
  );
}

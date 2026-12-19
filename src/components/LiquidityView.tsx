import { useState } from 'react';
import { ethers } from 'ethers';
import { formatAmount, POOL_SWAPPABLE_TOKENS, SOVEREIGN_CHAIN, TOKEN_BY_SYMBOL } from '../config/chain';
import { ChainSnapshot } from '../services/chainService';
import {
  approveToken,
  executePairAddLiquidity,
  executePoolDeposit,
  executePoolRedeem,
  extractWalletError,
} from '../services/walletService';
import { TokenIcon } from './TokenIcon';

interface LiquidityViewProps {
  snapshot: ChainSnapshot | null;
  walletAddress: string | null;
  walletChainId: number | null;
  onConnectWallet: () => void;
  onSwitchChain: () => Promise<void>;
  onTxSuccess: (message: string, txHash: string) => void;
  onTxError: (message: string) => void;
  onRefresh: () => Promise<void>;
}

export function LiquidityView({
  snapshot,
  walletAddress,
  walletChainId,
  onConnectWallet,
  onSwitchChain,
  onTxSuccess,
  onTxError,
  onRefresh,
}: LiquidityViewProps) {
  const [poolAction, setPoolAction] = useState<'deposit' | 'redeem'>('deposit');
  const [depositTokenSym, setDepositTokenSym] = useState('SBTC');
  const [depositAmount, setDepositAmount] = useState('');
  const [busyPool, setBusyPool] = useState(false);

  const [lpSbtc, setLpSbtc] = useState('');
  const [lpUsdt, setLpUsdt] = useState('');
  const [busyLp, setBusyLp] = useState(false);

  const isWrongChain = Boolean(walletAddress && walletChainId !== SOVEREIGN_CHAIN.chainId);

  const depTok = TOKEN_BY_SYMBOL[depositTokenSym];
  const depState = snapshot?.tokens[depositTokenSym];
  const creditsState = snapshot?.tokens.CREDITS;
  const parsedDep = Number(depositAmount.replace(',', '.'));

  let depRaw = 0n;
  try {
    if (depTok && Number.isFinite(parsedDep) && parsedDep > 0) {
      depRaw = ethers.parseUnits(parsedDep.toFixed(Math.min(depTok.decimals, 8)), depTok.decimals);
    }
  } catch {
    depRaw = 0n;
  }

  const needsDepApprove = Boolean(
    poolAction === 'deposit' && walletAddress && !isWrongChain && depRaw > 0n && (depState?.allowancePool ?? 0n) < depRaw
  );

  const estimatedCredits =
    depState && Number.isFinite(parsedDep) && parsedDep > 0 ? parsedDep * depState.priceUsd : 0;

  const sbtcState = snapshot?.tokens.SBTC;
  const usdtState = snapshot?.tokens.wUSDT;
  const parsedLpSbtc = Number(lpSbtc.replace(',', '.'));
  const parsedLpUsdt = Number(lpUsdt.replace(',', '.'));

  let lpSbtcRaw = 0n;
  let lpUsdtRaw = 0n;
  try {
    if (Number.isFinite(parsedLpSbtc) && parsedLpSbtc > 0) lpSbtcRaw = ethers.parseUnits(parsedLpSbtc.toFixed(8), 18);
    if (Number.isFinite(parsedLpUsdt) && parsedLpUsdt > 0) lpUsdtRaw = ethers.parseUnits(parsedLpUsdt.toFixed(6), 6);
  } catch {
    lpSbtcRaw = 0n;
    lpUsdtRaw = 0n;
  }

  const needsLpSbtcApprove = Boolean(
    walletAddress && !isWrongChain && lpSbtcRaw > 0n && (sbtcState?.allowancePairPool ?? 0n) < lpSbtcRaw
  );
  const needsLpUsdtApprove = Boolean(
    walletAddress && !isWrongChain && lpUsdtRaw > 0n && (usdtState?.allowancePairPool ?? 0n) < lpUsdtRaw
  );

  const handleUniversalSubmit = async () => {
    if (!walletAddress) return onConnectWallet();
    if (isWrongChain) return onSwitchChain().catch((e) => onTxError(extractWalletError(e)));
    if (!depTok || depRaw <= 0n) return;

    setBusyPool(true);
    try {
      if (poolAction === 'deposit') {
        if (needsDepApprove) {
          const tx = await approveToken(depTok.address, SOVEREIGN_CHAIN.contracts.universalPool, depRaw);
          await tx.wait();
          onTxSuccess(`${depTok.displaySymbol} goedgekeurd voor storting.`, tx.hash);
        } else {
          const tx = await executePoolDeposit(depTok.address, depRaw);
          await tx.wait();
          setDepositAmount('');
          onTxSuccess(`Storting voltooid: ${parsedDep} ${depTok.displaySymbol} in UniversalPool.`, tx.hash);
        }
      } else {
        const tx = await executePoolRedeem(depTok.address, depRaw);
        await tx.wait();
        setDepositAmount('');
        onTxSuccess(`Opname voltooid: ${parsedDep} ${depTok.displaySymbol} uit UniversalPool.`, tx.hash);
      }
      await onRefresh();
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setBusyPool(false);
    }
  };

  const handlePairSubmit = async () => {
    if (!walletAddress) return onConnectWallet();
    if (isWrongChain) return onSwitchChain().catch((e) => onTxError(extractWalletError(e)));
    if (lpSbtcRaw <= 0n || lpUsdtRaw <= 0n) return;

    setBusyLp(true);
    try {
      if (needsLpSbtcApprove) {
        const tx = await approveToken(TOKEN_BY_SYMBOL.SBTC.address, SOVEREIGN_CHAIN.contracts.sbtcUsdtPool, lpSbtcRaw);
        await tx.wait();
        onTxSuccess('SBTC goedgekeurd voor SBTC/wUSDT pool.', tx.hash);
      } else if (needsLpUsdtApprove) {
        const tx = await approveToken(TOKEN_BY_SYMBOL.wUSDT.address, SOVEREIGN_CHAIN.contracts.sbtcUsdtPool, lpUsdtRaw);
        await tx.wait();
        onTxSuccess('wUSDT goedgekeurd voor SBTC/wUSDT pool.', tx.hash);
      } else {
        const tx = await executePairAddLiquidity(lpSbtcRaw, lpUsdtRaw);
        await tx.wait();
        setLpSbtc('');
        setLpUsdt('');
        onTxSuccess('Liquiditeit toegevoegd aan de SBTC/wUSDT pool.', tx.hash);
      }
      await onRefresh();
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setBusyLp(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-8">
      <div className="border-b border-[#1F2630] pb-6">
        <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F4F6]">
          Liquiditeit &amp; stortingen
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#9CA3AF]">
          Stort ondersteunde tokens in de UniversalPool voor interne Credits (deposit 0x47e7ef24) of voeg liquiditeit toe aan de SBTC/wUSDT AMM pool.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 items-stretch">
        {/* UniversalPool deposit / redeem */}
        <section className="flex flex-col rounded-lg border border-[#1F2630] bg-[#12161C] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2630] pb-4">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
                UniversalPool
              </h2>
              <p className="mt-0.5 font-mono text-xs text-[#6B7280]">
                {SOVEREIGN_CHAIN.contracts.universalPool}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-[#0B0E11] p-0.5">
              <button
                type="button"
                onClick={() => setPoolAction('deposit')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  poolAction === 'deposit' ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF]'
                }`}
              >
                Storten
              </button>
              <button
                type="button"
                onClick={() => setPoolAction('redeem')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  poolAction === 'redeem' ? 'bg-[#1F2630] text-[#F3F4F6]' : 'text-[#9CA3AF]'
                }`}
              >
                Opnemen
              </button>
            </div>
          </div>

          <div className="mt-5 flex-1 space-y-4">
            <div className="rounded-md border border-[#1F2630] bg-[#0B0E11] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>{poolAction === 'deposit' ? 'Te storten token' : 'Op te nemen token'}</span>
                <span className="font-mono tabular-nums">
                  Saldo: {depState ? formatAmount(depState.walletBalance, 4) : '0'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  inputMode="decimal"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent font-mono text-xl font-medium text-[#F3F4F6] placeholder-[#4B5563] outline-none tabular-nums"
                />
                <div className="flex items-center gap-2 rounded border border-[#2D3644] bg-[#12161C] px-2.5 py-1.5 shrink-0">
                  <TokenIcon symbol={depositTokenSym} size="sm" />
                  <select
                    value={depositTokenSym}
                    onChange={(e) => setDepositTokenSym(e.target.value)}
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

            <dl className="divide-y divide-[#1F2630] border-y border-[#1F2630] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9CA3AF]">Geschatte Credits (intern)</dt>
                <dd className="font-mono text-[#F3F4F6] tabular-nums">
                  {estimatedCredits > 0 ? `${formatAmount(estimatedCredits, 2)} CREDITS` : '—'}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9CA3AF]">Jouw Credits-saldo</dt>
                <dd className="font-mono text-[#E5E7EB] tabular-nums">
                  {creditsState ? formatAmount(creditsState.walletBalance, 2) : '0'}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9CA3AF]">Contractfunctie</dt>
                <dd className="font-mono text-[#9CA3AF]">
                  {poolAction === 'deposit'
                    ? needsDepApprove
                      ? 'approve (0x095ea7b3)'
                      : 'deposit (0x47e7ef24)'
                    : 'redeem (0x1e9a6950)'}
                </dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            onClick={handleUniversalSubmit}
            disabled={busyPool || (Boolean(walletAddress) && !isWrongChain && depRaw <= 0n)}
            className="mt-5 w-full rounded-md bg-[#D9A13B] px-4 py-3 text-sm font-semibold text-[#0B0E11] hover:bg-[#E5B24C] disabled:opacity-50"
          >
            {busyPool
              ? 'Bezig…'
              : !walletAddress
                ? 'Verbind wallet'
                : isWrongChain
                  ? 'Wissel naar Sovereign Chain (1010)'
                  : poolAction === 'deposit'
                    ? needsDepApprove
                      ? `Keur ${depositTokenSym} goed`
                      : `Stort ${depositTokenSym}`
                    : `Neem ${depositTokenSym} op`}
          </button>
        </section>

        {/* SBTC / wUSDT AMM Pool */}
        <section className="flex flex-col rounded-lg border border-[#1F2630] bg-[#12161C] p-6">
          <div className="border-b border-[#1F2630] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex -space-x-2">
                <TokenIcon symbol="SBTC" size="sm" />
                <TokenIcon symbol="wUSDT" size="sm" />
              </div>
              <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
                SBTC / wUSDT Pool
              </h2>
            </div>
            <p className="mt-1 font-mono text-xs text-[#6B7280]">
              {SOVEREIGN_CHAIN.contracts.sbtcUsdtPool}
            </p>
          </div>

          <div className="mt-5 flex-1 space-y-4">
            <div className="grid grid-cols-3 gap-4 border-b border-[#1F2630] pb-4 text-xs">
              <div>
                <p className="text-[#9CA3AF]">Reserve SBTC</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  {snapshot ? formatAmount(snapshot.pairPool.reserveSbtc, 4) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[#9CA3AF]">Reserve wUSDT</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  {snapshot ? formatAmount(snapshot.pairPool.reserveUsdt, 2) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[#9CA3AF]">Poolratio</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#E5B24C] tabular-nums">
                  {snapshot ? formatAmount(snapshot.pairPool.spotPriceUsdt, 0) : '—'}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="rounded-md border border-[#1F2630] bg-[#0B0E11] p-3">
                <span className="mb-1 block text-[11px] text-[#9CA3AF]">Aantal SBTC</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={lpSbtc}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLpSbtc(val);
                    const n = Number(val.replace(',', '.'));
                    if (snapshot?.pairPool.spotPriceUsdt && Number.isFinite(n) && n > 0) {
                      setLpUsdt((n * snapshot.pairPool.spotPriceUsdt).toFixed(2));
                    }
                  }}
                  placeholder="0.00"
                  className="w-full bg-transparent font-mono text-base font-medium text-[#F3F4F6] outline-none tabular-nums"
                />
              </label>

              <label className="rounded-md border border-[#1F2630] bg-[#0B0E11] p-3">
                <span className="mb-1 block text-[11px] text-[#9CA3AF]">Aantal wUSDT</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={lpUsdt}
                  onChange={(e) => setLpUsdt(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent font-mono text-base font-medium text-[#F3F4F6] outline-none tabular-nums"
                />
              </label>
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Functie: addLiquidity(uint256 amount0, uint256 amount1) · selector 0x9cd441da.
            </p>
          </div>

          <button
            type="button"
            onClick={handlePairSubmit}
            disabled={busyLp || (Boolean(walletAddress) && !isWrongChain && (lpSbtcRaw <= 0n || lpUsdtRaw <= 0n))}
            className="mt-5 w-full rounded-md border border-[#D9A13B]/60 bg-[#D9A13B]/15 px-4 py-3 text-sm font-semibold text-[#FDE68A] hover:bg-[#D9A13B]/25 disabled:opacity-50"
          >
            {busyLp
              ? 'Bezig…'
              : !walletAddress
                ? 'Verbind wallet'
                : isWrongChain
                  ? 'Wissel naar Sovereign Chain (1010)'
                  : needsLpSbtcApprove
                    ? 'Keur SBTC goed'
                    : needsLpUsdtApprove
                      ? 'Keur wUSDT goed'
                      : 'Liquiditeit toevoegen'}
          </button>
        </section>
      </div>
    </div>
  );
}

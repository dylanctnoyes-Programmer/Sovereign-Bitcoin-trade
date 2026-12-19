import { Check, Copy, Download, ExternalLink, Plus, ShieldAlert, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ethers } from 'ethers';
import {
  buildMainnetTokenListJson,
  CONFIG_JSON_EXPORT,
  explorerAddressUrl,
  FUNCTION_SELECTORS,
  SOVEREIGN_CHAIN,
  TOKEN_BY_SYMBOL,
  TOKENS,
} from '../config/chain';
import { executeOwnerMint, extractWalletError, watchAssetInWallet } from '../services/walletService';

interface ContractsViewProps {
  walletAddress: string | null;
  walletChainId: number | null;
  onConnectWallet: () => void;
  onSwitchChain: () => Promise<void>;
  onTxSuccess: (message: string, txHash: string) => void;
  onTxError: (message: string) => void;
  onRefresh: () => Promise<void>;
}

const CONTRACT_LIST = [
  { name: 'UniversalPool', address: SOVEREIGN_CHAIN.contracts.universalPool, role: 'Swaps, stortingen en Credits-uitgifte' },
  { name: 'Bridge', address: SOVEREIGN_CHAIN.contracts.bridge, role: 'Cross-chain brugcontract' },
  { name: 'SBTC / wUSDT Pool', address: SOVEREIGN_CHAIN.contracts.sbtcUsdtPool, role: 'AMM-liquiditeitspool voor SBTC en wUSDT' },
  { name: 'Orderbook', address: SOVEREIGN_CHAIN.contracts.orderbook, role: 'Limietorders (bids & asks)' },
  { name: 'Owner Wallet', address: SOVEREIGN_CHAIN.owner, role: 'Beheer & mint-rechten op Chain 1010' },
];

export function ContractsView({
  walletAddress,
  walletChainId,
  onConnectWallet,
  onSwitchChain,
  onTxSuccess,
  onTxError,
  onRefresh,
}: ContractsViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mintTokenSym, setMintTokenSym] = useState('SBTC');
  const [mintTo, setMintTo] = useState(walletAddress ?? SOVEREIGN_CHAIN.owner);
  const [mintAmount, setMintAmount] = useState('1');
  const [mintBusy, setMintBusy] = useState(false);

  const tokenListJson = useMemo(() => buildMainnetTokenListJson(SOVEREIGN_CHAIN.websiteUrl), []);

  const isOwner = Boolean(
    walletAddress && walletAddress.toLowerCase() === SOVEREIGN_CHAIN.owner.toLowerCase()
  );
  const isWrongChain = Boolean(walletAddress && walletChainId !== SOVEREIGN_CHAIN.chainId);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([tokenListJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sovereign-chain-1010-tokenlist.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAllLogos = () => {
    TOKENS.forEach((tok, idx) => {
      setTimeout(() => {
        const a = document.createElement('a');
        a.href = tok.logoUrl;
        a.download = tok.downloadFilename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }, idx * 250);
    });
    onTxSuccess('Alle 6 coin-logo’s (JPG) worden gedownload.', '');
  };

  const handleWatchAsset = async (symbol: string) => {
    const tok = TOKEN_BY_SYMBOL[symbol];
    if (!tok) return;
    try {
      await watchAssetInWallet(tok);
      onTxSuccess(`${tok.displaySymbol} met logo toegevoegd aan je wallet (EIP-747).`, '');
    } catch (err) {
      onTxError(extractWalletError(err));
    }
  };

  const handleMint = async () => {
    if (!walletAddress) return onConnectWallet();
    if (isWrongChain) return onSwitchChain().catch((e) => onTxError(extractWalletError(e)));
    const tok = TOKEN_BY_SYMBOL[mintTokenSym];
    if (!tok) return;
    if (!ethers.isAddress(mintTo)) {
      onTxError('Voer een geldig ontvangstadres in.');
      return;
    }
    const amt = Number(mintAmount.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) {
      onTxError('Voer een geldig bedrag in groter dan 0.');
      return;
    }

    setMintBusy(true);
    try {
      const raw = ethers.parseUnits(amt.toFixed(Math.min(tok.decimals, 8)), tok.decimals);
      const tx = await executeOwnerMint(tok.address, mintTo, raw);
      await tx.wait();
      onTxSuccess(`Gemint: ${amt} ${tok.displaySymbol} naar ${mintTo.slice(0, 8)}…`, tx.hash);
      await onRefresh();
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setMintBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2630] pb-6">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F4F6]">
            Netwerk &amp; contracten
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#9CA3AF]">
            Volledige verbindingsgegevens voor Sovereign Chain (Chain ID 1010), geverifieerde functie-selectors en owner mint-beheer.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSwitchChain().catch((e) => onTxError(extractWalletError(e)))}
          className="inline-flex items-center gap-2 rounded-md bg-[#D9A13B] px-4 py-2.5 text-xs font-semibold text-[#0B0E11] hover:bg-[#E5B24C]"
        >
          <Plus className="w-4 h-4" />
          <span>Voeg Chain 1010 toe aan wallet</span>
        </button>
      </div>

      {/* Network links */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-y border-[#1F2630] divide-y md:divide-y-0 md:divide-x divide-[#1F2630]">
        {[
          { label: 'RPC Endpoint', value: SOVEREIGN_CHAIN.rpcUrl, href: SOVEREIGN_CHAIN.rpcUrl },
          { label: 'Block Explorer', value: SOVEREIGN_CHAIN.explorerUrl, href: SOVEREIGN_CHAIN.explorerUrl },
          { label: 'Officiële website', value: SOVEREIGN_CHAIN.websiteUrl, href: SOVEREIGN_CHAIN.websiteUrl },
          { label: 'API / Login', value: SOVEREIGN_CHAIN.apiUrl, href: SOVEREIGN_CHAIN.apiUrl },
        ].map((item) => (
          <div key={item.label} className="p-4">
            <p className="text-xs text-[#9CA3AF]">{item.label}</p>
            <a
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-[#E5E7EB] hover:text-[#E5B24C] break-all"
            >
              <span>{item.value.replace('https://', '')}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Contracts Directory */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6] mb-3">
              Kerncontracten
            </h2>
            <div className="divide-y divide-[#1F2630] border-y border-[#1F2630]">
              {CONTRACT_LIST.map((c) => (
                <div key={c.name} className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-[#F3F4F6]">{c.name}</p>
                    <p className="text-xs text-[#6B7280]">{c.role}</p>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs text-[#9CA3AF]">
                    <span className="truncate max-w-[200px] sm:max-w-none">{c.address}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(c.name, c.address)}
                      className="text-[#6B7280] hover:text-[#F3F4F6]"
                      aria-label={`Kopieer ${c.name}`}
                    >
                      {copiedKey === c.name ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <a
                      href={explorerAddressUrl(c.address)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#6B7280] hover:text-[#E5B24C]"
                      aria-label={`Bekijk ${c.name} op Explorer`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Selectors table */}
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6] mb-3">
              Functie-selectors
            </h2>
            <div className="overflow-x-auto border-y border-[#1F2630]">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1F2630] text-[#6B7280]">
                    <th className="py-2.5 pr-3 font-medium">Contract</th>
                    <th className="px-3 py-2.5 font-medium">Functie</th>
                    <th className="px-3 py-2.5 font-medium">Selector</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Toegang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2630]">
                  {FUNCTION_SELECTORS.map((fn) => (
                    <tr key={`${fn.contract}-${fn.selector}`}>
                      <td className="py-2.5 pr-3 text-[#9CA3AF] whitespace-nowrap">{fn.contract}</td>
                      <td className="px-3 py-2.5 font-mono text-[#E5E7EB]">{fn.signature}</td>
                      <td className="px-3 py-2.5 font-mono text-[#E5B24C]">{fn.selector}</td>
                      <td className="py-2.5 pl-3 text-right text-[#9CA3AF] whitespace-nowrap">{fn.access}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right side: JSON Config + Owner Mint Tool */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5">
            <div className="flex items-center justify-between border-b border-[#1F2630] pb-3">
              <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-[#F3F4F6]">
                JSON configuratie
              </h2>
              <button
                type="button"
                onClick={() => handleCopy('json', CONFIG_JSON_EXPORT)}
                className="inline-flex items-center gap-1.5 rounded border border-[#2D3644] bg-[#0B0E11] px-2.5 py-1 text-xs text-[#E5E7EB] hover:border-[#D9A13B]"
              >
                {copiedKey === 'json' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    <span>Gekopieerd</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Kopieer JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="mt-3 max-h-[300px] overflow-auto rounded bg-[#0B0E11] p-3 font-mono text-[11px] leading-relaxed text-[#D1D5DB]">
              {CONFIG_JSON_EXPORT}
            </pre>
          </section>

          <section className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1F2630] pb-3">
              <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-[#F3F4F6]">
                Owner Mint (0x40c10f19)
              </h2>
              <span className="text-[11px] font-medium text-[#9CA3AF]">
                {isOwner ? 'Owner actief' : 'Alleen owner'}
              </span>
            </div>

            {!isOwner && (
              <div className="flex items-start gap-2.5 rounded border border-[#D9A13B]/30 bg-[#D9A13B]/10 p-3 text-xs text-[#FDE68A]">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  Alleen de owner-wallet (<span className="font-mono">{SOVEREIGN_CHAIN.owner.slice(0, 10)}…</span>) kan tokens minten.
                </p>
              </div>
            )}

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs text-[#9CA3AF]">Token</span>
                <select
                  value={mintTokenSym}
                  onChange={(e) => setMintTokenSym(e.target.value)}
                  className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 text-xs font-medium text-[#F3F4F6] outline-none focus:border-[#D9A13B]"
                >
                  {TOKENS.map((t) => (
                    <option key={t.symbol} value={t.symbol}>
                      {t.displaySymbol} ({t.decimals} dec.)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-[#9CA3AF]">Ontvangstadres</span>
                <input
                  type="text"
                  value={mintTo}
                  onChange={(e) => setMintTo(e.target.value)}
                  placeholder="0x…"
                  className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-[#D9A13B]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-[#9CA3AF]">Bedrag</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={mintAmount}
                  onChange={(e) => setMintAmount(e.target.value)}
                  className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] outline-none focus:border-[#D9A13B] tabular-nums"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleMint}
              disabled={mintBusy}
              className="w-full rounded-md border border-[#2D3644] bg-[#1F2630] px-4 py-2.5 text-xs font-semibold text-[#F3F4F6] hover:border-[#D9A13B] disabled:opacity-50"
            >
              {mintBusy
                ? 'Mint uitvoeren…'
                : !walletAddress
                  ? 'Verbind owner wallet'
                  : isWrongChain
                    ? 'Wissel naar Sovereign Chain (1010)'
                    : `Mint ${mintTokenSym}`}
            </button>
          </section>
        </div>
      </div>

      {/* Coin Logos (JPG) & Mainnet Token List */}
      <section className="space-y-5 border-t border-[#1F2630] pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[#F3F4F6]">
              Coin-logo’s (JPG) &amp; Mainnet Token List
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#9CA3AF]">
              ERC-20 contracten op Chain 1010 slaan zelf geen JPG-bestanden on-chain op. Koppel logo’s op mainnet via EIP-747 (<span className="font-mono">wallet_watchAsset</span>) voor wallets en publiceer de <span className="font-mono">tokenlist.json</span> plus JPG’s op <span className="font-mono">sovereignbitcoin.nl/logos/</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadAllLogos}
            className="inline-flex items-center gap-2 rounded-md border border-[#D9A13B]/60 bg-[#D9A13B]/15 px-4 py-2 text-xs font-semibold text-[#FDE68A] hover:bg-[#D9A13B]/25 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download alle 6 JPG’s</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOKENS.map((tok) => (
            <div key={tok.symbol} className="flex items-center gap-4 rounded-lg border border-[#1F2630] bg-[#12161C] p-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#2D3644] bg-[#0B0E11]">
                <img
                  src={tok.logoUrl}
                  alt={`${tok.displaySymbol} logo`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="text-sm font-semibold text-[#F3F4F6]">{tok.displaySymbol}</p>
                  <p className="truncate font-mono text-[11px] text-[#6B7280]">{tok.downloadFilename}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={tok.logoUrl}
                    download={tok.downloadFilename}
                    className="inline-flex items-center gap-1 rounded border border-[#2D3644] bg-[#0B0E11] px-2.5 py-1 text-[11px] font-medium text-[#E5E7EB] hover:border-[#D9A13B]"
                  >
                    <Download className="w-3 h-3" />
                    <span>JPG</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleWatchAsset(tok.symbol)}
                    className="inline-flex items-center gap-1 rounded border border-[#2D3644] bg-[#0B0E11] px-2.5 py-1 text-[11px] font-medium text-[#E5E7EB] hover:border-[#D9A13B]"
                  >
                    <Wallet className="w-3 h-3" />
                    <span>Koppel in wallet</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2630] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F3F4F6]">sovereign-chain-1010-tokenlist.json</h3>
              <p className="text-[11px] text-[#6B7280]">Standaard Token List schema met alle contractadressen en JPG logoURI’s</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('tokenlist', tokenListJson)}
                className="inline-flex items-center gap-1.5 rounded border border-[#2D3644] bg-[#0B0E11] px-2.5 py-1 text-xs text-[#E5E7EB] hover:border-[#D9A13B]"
              >
                {copiedKey === 'tokenlist' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    <span>Gekopieerd</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Kopieer</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded bg-[#D9A13B] px-3 py-1 text-xs font-semibold text-[#0B0E11] hover:bg-[#E5B24C]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download JSON</span>
              </button>
            </div>
          </div>
          <pre className="mt-3 max-h-[260px] overflow-auto rounded bg-[#0B0E11] p-3 font-mono text-[11px] leading-relaxed text-[#D1D5DB]">
            {tokenListJson}
          </pre>
        </div>
      </section>

      <p className="text-xs text-[#9CA3AF]">
        Let op: wEURC, wUSDT, wUSDC en Credits zijn interne tokens op Chain 1010, geen externe euro/dollar dekking.
      </p>
    </div>
  );
}

import { ArrowLeftRight, ExternalLink, RefreshCw, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { shortAddress, SOVEREIGN_CHAIN } from '../config/chain';

declare global {
  interface Window {
    unisat?: {
      requestAccounts: () => Promise<string[]>;
      getAccounts: () => Promise<string[]>;
      getBalance?: () => Promise<{ confirmed: number; unconfirmed: number; total: number }>;
    };
    BitcoinProvider?: {
      request?: (method: string, params?: unknown) => Promise<unknown>;
    };
    LeatherProvider?: {
      request?: (method: string, params?: unknown) => Promise<{ result?: { addresses?: { address: string; type?: string }[] } }>;
    };
  }
}

interface RunesBridgePanelProps {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

function loadLocal(key: string, fallback = ''): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function RunesBridgePanel({ onSuccess, onError }: RunesBridgePanelProps) {
  const [btcTip, setBtcTip] = useState<number | null>(null);
  const [btcStatus, setBtcStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [btcAddress, setBtcAddress] = useState<string | null>(null);
  const [btcWalletLabel, setBtcWalletLabel] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const [runeId, setRuneId] = useState(() => loadLocal('sbtc_rune_id', ''));
  const [runeName, setRuneName] = useState(() => loadLocal('sbtc_rune_name', ''));
  const [vaultBtc, setVaultBtc] = useState(() => loadLocal('sbtc_rune_vault', ''));

  const checkBitcoinTip = useCallback(async () => {
    setBtcStatus('checking');
    try {
      const res = await fetch('https://mempool.space/api/blocks/tip/height');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const height = parseInt(await res.text(), 10);
      if (Number.isFinite(height)) {
        setBtcTip(height);
        setBtcStatus('online');
      } else {
        setBtcStatus('offline');
      }
    } catch {
      setBtcStatus('offline');
    }
  }, []);

  useEffect(() => {
    checkBitcoinTip();
  }, [checkBitcoinTip]);

  const handleConnectBtcWallet = async () => {
    setConnecting(true);
    try {
      if (window.unisat) {
        const accs = await window.unisat.requestAccounts();
        if (accs?.[0]) {
          setBtcAddress(accs[0]);
          setBtcWalletLabel('UniSat');
          onSuccess('Bitcoin wallet verbonden via UniSat.');
          return;
        }
      }
      if (window.LeatherProvider?.request) {
        const res = await window.LeatherProvider.request('getAddresses');
        const taproot = res?.result?.addresses?.find((a) => a.type === 'p2tr') || res?.result?.addresses?.[0];
        if (taproot?.address) {
          setBtcAddress(taproot.address);
          setBtcWalletLabel('Leather');
          onSuccess('Bitcoin wallet verbonden via Leather.');
          return;
        }
      }
      onError('Geen Bitcoin/Runes wallet-extensie gevonden. Installeer UniSat, Xverse of Leather.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Verbinden met Bitcoin wallet mislukt.');
    } finally {
      setConnecting(false);
    }
  };

  const saveField = (key: string, val: string, setter: (v: string) => void) => {
    setter(val);
    try {
      localStorage.setItem(key, val);
    } catch {
      // ignore
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#1F2630] pb-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
            Bitcoin Runes Koppeling (L1 ↔ Chain 1010)
          </h2>
          <p className="text-xs text-[#9CA3AF]">
            Bridge-laag tussen Bitcoin Layer 1 (Runes / Taproot) en Bridge 1010 ({shortAddress(SOVEREIGN_CHAIN.contracts.bridge, 6)}).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={checkBitcoinTip}
            className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">
              {btcStatus === 'online' && btcTip
                ? `BTC L1 #${btcTip.toLocaleString('nl-NL')}`
                : btcStatus === 'checking'
                  ? 'BTC L1 controleren…'
                  : 'BTC L1 offline'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleConnectBtcWallet}
            disabled={connecting}
            className="inline-flex items-center gap-2 rounded-md border border-[#D9A13B]/60 bg-[#D9A13B]/15 px-3.5 py-2 text-xs font-semibold text-[#FDE68A] hover:bg-[#D9A13B]/25 whitespace-nowrap disabled:opacity-60"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>
              {btcAddress
                ? `${btcWalletLabel}: ${shortAddress(btcAddress, 5)}`
                : connecting
                  ? 'Verbinden…'
                  : 'Koppel Bitcoin wallet'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF] border-b border-[#1F2630] pb-3">
            <span className="inline-flex items-center gap-2 font-semibold text-[#F3F4F6]">
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#E5B24C]" />
              <span>Rune ↔ Sovereign Chain mapping</span>
            </span>
            <span className="font-mono">Lock/Mint · Burn/Release</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#9CA3AF]">Rune ID (blok:tx)</span>
              <input
                type="text"
                value={runeId}
                onChange={(e) => saveField('sbtc_rune_id', e.target.value, setRuneId)}
                placeholder="bijv. 840000:1"
                className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] placeholder-[#4B5563] outline-none focus:border-[#D9A13B]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#9CA3AF]">Rune naam</span>
              <input
                type="text"
                value={runeName}
                onChange={(e) => saveField('sbtc_rune_name', e.target.value, setRuneName)}
                placeholder="bijv. SOVEREIGN•BITCOIN"
                className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] placeholder-[#4B5563] outline-none focus:border-[#D9A13B]"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] text-[#9CA3AF]">Bitcoin Taproot vault-adres (bc1p…)</span>
            <input
              type="text"
              value={vaultBtc}
              onChange={(e) => saveField('sbtc_rune_vault', e.target.value, setVaultBtc)}
              placeholder="bc1p…"
              className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] placeholder-[#4B5563] outline-none focus:border-[#D9A13B]"
            />
          </label>

          {vaultBtc.trim().startsWith('bc1') && (
            <a
              href={`https://mempool.space/address/${vaultBtc.trim()}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-[#E5B24C] hover:underline"
            >
              <span>Bekijk Taproot vault op mempool.space</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="lg:col-span-5 rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-3 text-xs leading-relaxed text-[#9CA3AF]">
          <h3 className="text-sm font-semibold text-[#F3F4F6]">Wat er server-side nodig is</h3>
          <p>
            Runes draaien op Bitcoin Layer 1 (UTXO / <span className="font-mono text-[#E5E7EB]">OP_RETURN</span>) en kunnen niet rechtstreeks door een EVM-contract op Chain 1010 worden gelezen.
          </p>
          <ul className="space-y-2 list-disc pl-4">
            <li>
              <strong className="text-[#E5E7EB]">Runes-indexer:</strong> draai een <span className="font-mono">ord</span>-node op de UpCloud-hub (<span className="font-mono">80.47.234.152</span>) of koppel een server-side Hiro/UniSat API-sleutel (publieke endpoints vereisen een key).
            </li>
            <li>
              <strong className="text-[#E5E7EB]">Bridge relayer:</strong> controleert bevestigde Rune-stortingen op het Taproot vault-adres en mint/released het gewrapte token via <span className="font-mono">Bridge 1010</span>.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

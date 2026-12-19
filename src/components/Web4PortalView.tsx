import {
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import {
  explorerAddressUrl,
  formatAmount,
  shortAddress,
  SOVEREIGN_CHAIN,
  TOKENS,
} from '../config/chain';
import { ChainSnapshot } from '../services/chainService';
import { extractWalletError, hasInjectedWallet } from '../services/walletService';
import { RunesBridgePanel } from './RunesBridgePanel';
import { TokenIcon } from './TokenIcon';

interface Web4PortalViewProps {
  snapshot: ChainSnapshot | null;
  walletAddress: string | null;
  walletChainId: number | null;
  onConnectWallet: () => void;
  onSwitchChain: () => Promise<void>;
  onOpenTrade: () => void;
  onTxSuccess: (message: string) => void;
  onTxError: (message: string) => void;
}

interface EndpointProbe {
  url: string;
  label: string;
  status: 'checking' | 'online' | 'offline';
  chainId?: number;
  blockNumber?: number;
  note?: string;
}

const ARCHITECTURE_LAYERS = [
  {
    layer: 'Laag 1 · Transport & Mesh',
    component: 'Sovereign Overlay Routing',
    detail:
      'Versleutelde peer-to-peer tunnels tussen mobiele nodes (Termux) en de UpCloud-hub (80.47.234.152, nl-ams1), ontsloten via cloudflared zonder open inkomende poorten.',
  },
  {
    layer: 'Laag 2 · Identiteit & Policy',
    component: 'VAIPR Gateway',
    detail:
      'Non-custodiale toegangspoort: elk verzoek wordt lokaal in de browser of wallet ondertekend (EIP-155) en op rechten gecontroleerd vóór doorsturing.',
  },
  {
    layer: 'Laag 3 · Data & Web4-State',
    component: 'chain9991d & Sovereign Mainnet',
    detail:
      'Lokale en server-side state-opslag (C++ JSON-RPC node daemon met A–Z key-value engine) gekoppeld aan Sovereign Reserve Chain (Chain ID 1010).',
  },
  {
    layer: 'Laag 4 · Interface & Toegang',
    component: 'Web4 Quad Workspace',
    detail:
      'Mobielvriendelijke portal die wallet-koppeling, live RPC-controle, token-swaps, cross-chain vaults en B2B API-toegang in één scherm bundelt.',
  },
];

const API_MARKETPLACE_ITEMS = [
  {
    title: 'Chain 1010 RPC & Indexer',
    endpoint: 'api.sovereign-reserve.network/v1',
    desc: 'JSON-RPC proxy, balanschecks en transactie-indexering met CORS en rate-limiting.',
  },
  {
    title: 'UniversalPool Swap Router',
    endpoint: 'swap (0xdf791e50) · deposit (0x47e7ef24)',
    desc: 'Non-custodiale route voor partners om swaps en Credits-stortingen direct client-side te bouwen.',
  },
  {
    title: 'Cross-Chain Vault Monitor',
    endpoint: 'Base Vault & BSC Vault webhooks',
    desc: 'Read-only statusfeeds voor liquiditeit en brugbevestigingen tussen Base, BSC en Chain 1010.',
  },
];

const DEPLOY_STEPS = [
  {
    step: '01',
    title: 'Domein & Cloudflare Tunnel',
    desc: 'Wijs api.sovereign-reserve.network, explorer.sovereign-reserve.network en portal.sovereign-reserve.network via cloudflared toe aan de UpCloud Ubuntu-server (nl-ams1).',
  },
  {
    step: '02',
    title: 'Backend & Node-laag (Termux + UpCloud)',
    desc: 'Draai de JSON-RPC proxy en contract-indexering op 80.47.234.152 met koppeling naar Chain ID 1010 en Base/BSC RPC-endpoints. Beheer lokaal vanuit Termux.',
  },
  {
    step: '03',
    title: 'Web4 Koppelingpagina publiceren',
    desc: 'Host de statische portal zonder opslag van private keys of seed phrases op de server, zodat gebruikers uitsluitend lokaal in hun eigen wallet tekenen.',
  },
  {
    step: '04',
    title: 'Beveiligingscontrole',
    desc: 'Verifieer actieve API-sleutelrestricties, CORS-headers, rate-limiting en client-side EIP-155 signature-verificatie.',
  },
];

function loadSavedVault(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function Web4PortalView({
  snapshot,
  walletAddress,
  walletChainId,
  onConnectWallet,
  onSwitchChain,
  onOpenTrade,
  onTxSuccess,
  onTxError,
}: Web4PortalViewProps) {
  const [probes, setProbes] = useState<EndpointProbe[]>([
    { url: SOVEREIGN_CHAIN.rpcUrl, label: 'Sovereign Chain RPC (live)', status: 'checking' },
    { url: 'https://api.sovereign-reserve.network/v1', label: 'Sovereign Reserve API v1', status: 'checking' },
  ]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const [lastSignature, setLastSignature] = useState<{ message: string; sig: string } | null>(null);
  const [addingReserveChain, setAddingReserveChain] = useState(false);

  const [baseVaultAddr, setBaseVaultAddr] = useState(() =>
    loadSavedVault('sbtc_base_vault', '')
  );
  const [bscVaultAddr, setBscVaultAddr] = useState(() =>
    loadSavedVault('sbtc_bsc_vault', '')
  );

  const runProbes = useCallback(async () => {
    const targets = [
      { url: SOVEREIGN_CHAIN.rpcUrl, label: 'Sovereign Chain RPC (live)' },
      { url: 'https://api.sovereign-reserve.network/v1', label: 'Sovereign Reserve API v1' },
    ];
    setProbes(targets.map((t) => ({ ...t, status: 'checking' })));

    const results = await Promise.all(
      targets.map(async (target): Promise<EndpointProbe> => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const res = await fetch(target.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', method: 'eth_blockNumber', params: [], id: 1 }),
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (!res.ok) {
            return { ...target, status: 'offline', note: `HTTP ${res.status}` };
          }
          const json = (await res.json()) as { result?: string };
          if (json?.result) {
            return {
              ...target,
              status: 'online',
              chainId: 1010,
              blockNumber: parseInt(json.result, 16),
            };
          }
          return { ...target, status: 'offline', note: 'Geen geldig JSON-RPC antwoord' };
        } catch {
          return {
            ...target,
            status: 'offline',
            note: 'Niet bereikbaar vanuit browser (tunnel/CORS nog configureren)',
          };
        }
      })
    );
    setProbes(results);
  }, []);

  useEffect(() => {
    runProbes();
  }, [runProbes]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleAddReserveNetwork = async () => {
    if (!hasInjectedWallet() || !window.ethereum) {
      onTxError('Geen browser-wallet gevonden. Installeer MetaMask of Trust Wallet.');
      return;
    }
    setAddingReserveChain(true);
    try {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: '0x3f2',
            chainName: 'Sovereign Reserve Chain',
            nativeCurrency: { name: 'Euro', symbol: 'EUR', decimals: 18 },
            rpcUrls: [SOVEREIGN_CHAIN.rpcUrl, 'https://api.sovereign-reserve.network/v1'],
            blockExplorerUrls: [SOVEREIGN_CHAIN.explorerUrl, 'https://explorer.sovereign-reserve.network'],
          },
        ],
      });
      onTxSuccess('Sovereign Reserve Chain (1010) toegevoegd aan wallet.');
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setAddingReserveChain(false);
    }
  };

  const handleSignIntent = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (!window.ethereum) {
      onTxError('Geen browser-wallet beschikbaar om te ondertekenen.');
      return;
    }
    setSigning(true);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const message = [
        'Sovereign Network — VAIPR Intent Verificatie',
        `Wallet: ${walletAddress}`,
        `Chain ID: ${walletChainId ?? 1010}`,
        `Hub: nl-ams1 (80.47.234.152)`,
        `Tijdstip: ${new Date().toISOString()}`,
      ].join('\n');
      const sig = await signer.signMessage(message);
      setLastSignature({ message, sig });
      onTxSuccess('Intent client-side ondertekend (EIP-155). Geen sleutels verlaten je wallet.');
    } catch (err) {
      onTxError(extractWalletError(err));
    } finally {
      setSigning(false);
    }
  };

  const saveVault = (key: string, val: string, setter: (v: string) => void) => {
    const trimmed = val.trim();
    setter(trimmed);
    try {
      localStorage.setItem(key, trimmed);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-10">
      {/* Header / Hero */}
      <section className="flex flex-col gap-6 border-b border-[#1F2630] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3 max-w-3xl">
          <p className="text-xs font-medium text-[#E5B24C]">
            The Sovereign Network.bv · Sovereign Reserve (Chain ID 1010)
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-bold tracking-tight text-[#F3F4F6] text-balance">
            Web4 Koppelingpagina &amp; Overlay-Internet
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[#9CA3AF]">
            Een eigen overlay-netwerk en non-custodiale routeringslaag bovenop het bestaande internet, aangedreven door UpCloud (nl-ams1), Termux en Cloudflare Tunnels. Opmerking: een fysiek mobiel radionetwerk op &ldquo;8G&rdquo; bestaat niet als officiële telecomstandaard; dit portaal toont de direct inzetbare Web4-overlay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={walletAddress ? () => onSwitchChain().catch((e) => onTxError(extractWalletError(e))) : onConnectWallet}
            className="inline-flex items-center gap-2 rounded-md bg-[#D9A13B] px-4 py-2.5 text-xs font-semibold text-[#0B0E11] hover:bg-[#E5B24C] whitespace-nowrap"
          >
            <Wallet className="w-4 h-4" />
            <span>{walletAddress ? `Verbonden (${shortAddress(walletAddress)})` : 'Koppel Wallet'}</span>
          </button>
          <button
            type="button"
            onClick={handleAddReserveNetwork}
            disabled={addingReserveChain}
            className="inline-flex items-center gap-2 rounded-md border border-[#2D3644] bg-[#12161C] px-4 py-2.5 text-xs font-semibold text-[#F3F4F6] hover:border-[#D9A13B]/60 whitespace-nowrap disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{addingReserveChain ? 'Toevoegen…' : 'Voeg Reserve Chain (1010) toe'}</span>
          </button>
        </div>
      </section>

      {/* Live RPC Endpoint Status */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
            Netwerk- &amp; RPC-status
          </h2>
          <button
            type="button"
            onClick={runProbes}
            className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Controleer opnieuw</span>
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {probes.map((p) => (
            <div key={p.url} className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#F3F4F6]">{p.label}</p>
                  <p className="mt-1 font-mono text-xs text-[#9CA3AF] break-all">{p.url}</p>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    p.status === 'online'
                      ? 'text-[#4ADE80]'
                      : p.status === 'offline'
                        ? 'text-[#FCA5A5]'
                        : 'text-[#9CA3AF]'
                  }`}
                >
                  {p.status === 'online'
                    ? 'Bereikbaar'
                    : p.status === 'offline'
                      ? 'Niet bereikbaar'
                      : 'Controleren…'}
                </span>
              </div>
              <p className="mt-3 font-mono text-xs text-[#6B7280] tabular-nums">
                {p.status === 'online' && p.blockNumber
                  ? `Chain ID 1010 · Blok #${p.blockNumber.toLocaleString('nl-NL')}`
                  : p.note || 'Wachten op JSON-RPC reactie…'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Blok 1: Assets & Pools (Chain 1010) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#1F2630] pb-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
              Blok 1 · Assets &amp; Pools (Chain 1010)
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              UniversalPool ({shortAddress(SOVEREIGN_CHAIN.contracts.universalPool, 6)}) en Bridge 1010 ({shortAddress(SOVEREIGN_CHAIN.contracts.bridge, 6)}).
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTrade}
            className="text-xs font-semibold text-[#E5B24C] hover:underline"
          >
            Open handelsterminal →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#1F2630] border border-[#1F2630]">
          {TOKENS.map((tok) => {
            const st = snapshot?.tokens[tok.symbol];
            return (
              <div key={tok.symbol} className="bg-[#0B0E11] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <TokenIcon symbol={tok.symbol} size="md" />
                    <div>
                      <p className="text-sm font-semibold text-[#F3F4F6]">{tok.displaySymbol}</p>
                      <p className="text-[11px] text-[#6B7280]">{tok.decimals} decimalen</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-[#E5E7EB] tabular-nums">
                    {st ? formatAmount(st.universalPoolReserve, 4) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#9CA3AF] font-mono">
                  <span>{shortAddress(tok.address, 6)}</span>
                  <div className="flex items-center gap-2">
                    <a
                      href={tok.logoUrl}
                      download={tok.downloadFilename}
                      className="text-[#6B7280] hover:text-[#E5B24C]"
                      title={`Download ${tok.displaySymbol} logo (JPG)`}
                      aria-label={`Download ${tok.displaySymbol} logo als JPG`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(tok.symbol, tok.address)}
                      className="text-[#6B7280] hover:text-[#F3F4F6]"
                      aria-label={`Kopieer ${tok.displaySymbol}`}
                    >
                      {copiedKey === tok.symbol ? (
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
                      aria-label={`Explorer ${tok.displaySymbol}`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Blok 2: Cross-Chain Vaults + VAIPR EIP-155 Intent Check */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-7 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
            Blok 2 · Cross-Chain Vaults
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Base Vault */}
            <div className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F3F4F6]">Base Vault</span>
                <span className="text-xs text-[#9CA3AF]">Chain 8453</span>
              </div>
              <p className="font-mono text-xs text-[#6B7280]">Referentie: 0x464f2C…B1d0</p>
              <input
                type="text"
                value={baseVaultAddr}
                onChange={(e) => saveVault('sbtc_base_vault', e.target.value, setBaseVaultAddr)}
                placeholder="Plak volledig Base Vault adres (0x…)"
                className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] placeholder-[#4B5563] outline-none focus:border-[#D9A13B]"
              />
              {ethers.isAddress(baseVaultAddr) ? (
                <a
                  href={`https://basescan.org/address/${baseVaultAddr}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#E5B24C] hover:underline"
                >
                  <span>Bekijk op BaseScan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <p className="text-[11px] text-[#6B7280]">
                  Vul het volledige adres in om live op BaseScan te openen.
                </p>
              )}
            </div>

            {/* BSC Vault */}
            <div className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F3F4F6]">BSC Vault</span>
                <span className="text-xs text-[#9CA3AF]">Chain 56</span>
              </div>
              <p className="font-mono text-xs text-[#6B7280]">Referentie: 0x4Ac9b9…59ce</p>
              <input
                type="text"
                value={bscVaultAddr}
                onChange={(e) => saveVault('sbtc_bsc_vault', e.target.value, setBscVaultAddr)}
                placeholder="Plak volledig BSC Vault adres (0x…)"
                className="w-full rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-2 font-mono text-xs text-[#F3F4F6] placeholder-[#4B5563] outline-none focus:border-[#D9A13B]"
              />
              {ethers.isAddress(bscVaultAddr) ? (
                <a
                  href={`https://bscscan.com/address/${bscVaultAddr}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#E5B24C] hover:underline"
                >
                  <span>Bekijk op BscScan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <p className="text-[11px] text-[#6B7280]">
                  Vul het volledige adres in om live op BscScan te openen.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* VAIPR Gateway Client-Side EIP-155 Signing */}
        <section className="lg:col-span-5 rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[#1F2630] pb-3">
            <KeyRound className="w-4 h-4 text-[#E5B24C]" />
            <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-[#F3F4F6]">
              VAIPR Gateway · Intent Signeren
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            Test de non-custodiale identiteitslaag direct in je browser. Je ondertekent een tijdgestempeld EIP-155 intentbericht lokaal in je wallet — er worden geen private keys of seeds opgeslagen.
          </p>
          <button
            type="button"
            onClick={handleSignIntent}
            disabled={signing}
            className="w-full rounded-md border border-[#D9A13B]/60 bg-[#D9A13B]/15 px-4 py-2.5 text-xs font-semibold text-[#FDE68A] hover:bg-[#D9A13B]/25 disabled:opacity-50"
          >
            {signing
              ? 'Wachten op wallet-handtekening…'
              : walletAddress
                ? 'Onderteken EIP-155 Intent'
                : 'Koppel wallet om te ondertekenen'}
          </button>

          {lastSignature && (
            <div className="rounded border border-[#16A34A]/40 bg-[#0B0E11] p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#4ADE80]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Lokaal ondertekend</span>
              </div>
              <p className="font-mono text-[10px] text-[#9CA3AF] break-all">
                {lastSignature.sig}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Bitcoin Runes L1 <-> Chain 1010 */}
      <RunesBridgePanel onSuccess={onTxSuccess} onError={onTxError} />

      {/* 4-Layer Architecture */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 border-b border-[#1F2630] pb-3">
          <Layers className="w-4 h-4 text-[#E5B24C]" />
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
            4-Laags Sovereign Overlay-Internet
          </h2>
        </div>

        <div className="divide-y divide-[#1F2630] border-b border-[#1F2630]">
          {ARCHITECTURE_LAYERS.map((item) => (
            <div key={item.layer} className="grid gap-2 py-4 md:grid-cols-12 md:gap-6">
              <p className="md:col-span-3 text-xs font-medium text-[#E5B24C]">{item.layer}</p>
              <p className="md:col-span-3 text-sm font-semibold text-[#F3F4F6]">{item.component}</p>
              <p className="md:col-span-6 text-xs leading-relaxed text-[#9CA3AF]">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Blok 3: UpCloud Hub, API Marketplace & Stappenplan */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-6 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
            Blok 3 · UpCloud-hub &amp; B2B API Marketplace
          </h2>
          <div className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4 border-b border-[#1F2630] pb-4 text-xs">
              <div>
                <p className="text-[#9CA3AF]">Hub server</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  80.47.234.152
                </p>
              </div>
              <div>
                <p className="text-[#9CA3AF]">Regio &amp; Tunnel</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F3F4F6]">
                  nl-ams1 · cloudflared
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#1F2630]">
              {API_MARKETPLACE_ITEMS.map((api) => (
                <div key={api.title} className="py-3">
                  <p className="text-sm font-medium text-[#F3F4F6]">{api.title}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#E5B24C]">{api.endpoint}</p>
                  <p className="mt-1 text-xs text-[#9CA3AF]">{api.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#F3F4F6]">
            Stappenplan livegang (Termux + UpCloud)
          </h2>
          <div className="divide-y divide-[#1F2630] border-y border-[#1F2630]">
            {DEPLOY_STEPS.map((st) => (
              <div key={st.step} className="flex gap-4 py-4">
                <span className="font-mono text-xs font-semibold text-[#E5B24C] shrink-0 pt-0.5">
                  {st.step}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#F3F4F6]">{st.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#9CA3AF]">{st.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Publicatie op SovereignBitcoin.nl/trade-web4 */}
      <section className="rounded-lg border border-[#1F2630] bg-[#12161C] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2630] pb-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-[#F3F4F6]">
              Publicatie op SovereignBitcoin.nl/trade-web4
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Deze build ondersteunt het subpad <span className="font-mono">/trade-web4/</span> direct via <span className="font-mono">VITE_BASE_PATH</span>. Upload de inhoud van <span className="font-mono">dist/</span> naar je UpCloud-server (80.47.234.152).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              handleCopy(
                'nginx-deploy',
                `# 1. Build met subpad /trade-web4/\nVITE_BASE_PATH=/trade-web4/ npm run build\n\n# 2. Upload dist/* naar /var/www/trade-web4/\n\n# 3. Voeg toe aan Nginx server-blok voor sovereignbitcoin.nl:\nlocation /trade-web4/ {\n    alias /var/www/trade-web4/;\n    index index.html;\n    try_files $uri $uri/ /trade-web4/index.html;\n}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded border border-[#2D3644] bg-[#0B0E11] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] hover:border-[#D9A13B]"
          >
            {copiedKey === 'nginx-deploy' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                <span>Gekopieerd</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Kopieer deploy-config</span>
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto rounded bg-[#0B0E11] p-3.5 font-mono text-[11px] leading-relaxed text-[#D1D5DB]">
{`# 1. Build met subpad /trade-web4/
VITE_BASE_PATH=/trade-web4/ npm run build

# 2. Upload dist/* naar /var/www/trade-web4/

# 3. Nginx configuratie op UpCloud (80.47.234.152):
location /trade-web4/ {
    alias /var/www/trade-web4/;
    index index.html;
    try_files $uri $uri/ /trade-web4/index.html;
}`}
        </pre>
      </section>

      <p className="text-xs text-[#9CA3AF]">
        Let op: wEURC, wUSDT, wUSDC en Credits zijn interne tokens op Chain 1010, geen externe euro/dollar dekking.
      </p>
    </div>
  );
}

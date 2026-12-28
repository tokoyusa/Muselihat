import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileKey2,
  Globe,
  Play,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  Account,
  AppSettings,
  FreeProxyItem,
  FreeProxyQuery,
  InstalledVpnApp,
  ProxyTestResult,
  VpnAppId,
} from '../types';

const WG_STORAGE_KEY = 'muselihat_wireguard_confs_v1';

interface StoredWireGuardConfig {
  id: string;
  name: string;
  content: string;
  endpoint?: string;
  address?: string;
  dns?: string;
  hasPrivateKey: boolean;
  createdAt: number;
}

function parseWireGuardMeta(raw: string): Pick<StoredWireGuardConfig, 'endpoint' | 'address' | 'dns' | 'hasPrivateKey'> {
  const getVal = (key: string): string | undefined => {
    const match = raw.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+)$`, 'mi'));
    return match?.[1]?.trim() || undefined;
  };
  return {
    endpoint: getVal('Endpoint'),
    address: getVal('Address'),
    dns: getVal('DNS'),
    hasPrivateKey: Boolean(getVal('PrivateKey')),
  };
}

function loadWireGuardConfigs(): StoredWireGuardConfig[] {
  try {
    const raw = localStorage.getItem(WG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveWireGuardConfigs(items: StoredWireGuardConfig[]): void {
  try {
    localStorage.setItem(WG_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function sanitizeConfFilename(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${clean || 'wireguard-muselihat'}.conf`;
}

interface ProxyVpnModalProps {
  open: boolean;
  accounts: Account[];
  settings: AppSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<unknown>;
  onUpdateAccount: (id: string, patch: Partial<Account>) => Promise<unknown>;
}

type ModalTab = 'proxy' | 'vpn';

const COUNTRY_OPTIONS = [
  { code: 'ALL', label: 'Semua Negara' },
  { code: 'ID', label: 'Indonesia (ID)' },
  { code: 'SG', label: 'Singapura (SG)' },
  { code: 'US', label: 'Amerika Serikat (US)' },
  { code: 'JP', label: 'Jepang (JP)' },
  { code: 'DE', label: 'Jerman (DE)' },
  { code: 'NL', label: 'Belanda (NL)' },
  { code: 'GB', label: 'Inggris (GB)' },
];

const LOCAL_VPN_PRESETS = [
  {
    id: 'warp',
    label: 'Cloudflare WARP (Proxy Lokal)',
    url: 'socks5://127.0.0.1:40000',
    note: 'Aktifkan mode proxy di aplikasi WARP terlebih dahulu.',
  },
  {
    id: 'socks5',
    label: 'SOCKS5 Lokal (V2Ray / SSH)',
    url: 'socks5://127.0.0.1:1080',
    note: 'Umum dipakai oleh tunnel SSH, V2Ray, atau sing-box.',
  },
  {
    id: 'clash',
    label: 'HTTP Lokal (Clash / Mihomo)',
    url: 'http://127.0.0.1:7890',
    note: 'Port default HTTP proxy pada Clash / Mihomo.',
  },
];

const FREE_VPN_PROVIDERS: Array<{
  appId?: VpnAppId;
  name: string;
  url: string;
  badge: string;
  desc: string;
}> = [
  {
    appId: 'protonvpn',
    name: 'Proton VPN Free',
    url: 'https://protonvpn.com/free-vpn',
    badge: 'Tanpa Kuota',
    desc: 'Layanan VPN gratis resmi tanpa batas kuota data bulanan, mendukung Windows, macOS, dan Android.',
  },
  {
    appId: 'warp',
    name: 'Cloudflare WARP (1.1.1.1)',
    url: 'https://one.one.one.one/',
    badge: 'Cepat & Gratis',
    desc: 'Mengenkripsi DNS & lalu lintas secara gratis dan memiliki mode proxy lokal SOCKS5 (port 40000).',
  },
  {
    appId: 'windscribe',
    name: 'Windscribe Free',
    url: 'https://windscribe.com/',
    badge: 'Kuota Bulanan',
    desc: 'Tersedia paket gratis bulanan dengan beberapa pilihan lokasi negara di desktop & ponsel.',
  },
  {
    appId: 'wireguard',
    name: 'WireGuard Resmi',
    url: 'https://www.wireguard.com/install/',
    badge: 'Impor .conf',
    desc: 'Klien ringan sumber terbuka untuk menjalankan file konfigurasi .conf (mis. dari Proton VPN gratis atau Cloudflare WARP).',
  },
];

function isValidProxyUrlInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^(https?|socks4|socks5):\/\/[a-zA-Z0-9._-]+(:\d{1,5})?$/i.test(trimmed);
}

export const ProxyVpnModal: React.FC<ProxyVpnModalProps> = ({
  open,
  accounts,
  settings,
  onClose,
  onUpdateSettings,
  onUpdateAccount,
}) => {
  const { tr } = useI18n();
  const [tab, setTab] = useState<ModalTab>('proxy');
  const [manualUrl, setManualUrl] = useState(settings.globalProxyUrl);
  const [manualTest, setManualTest] = useState<ProxyTestResult | null>(null);
  const [testingManual, setTestingManual] = useState(false);

  const [ipCheck, setIpCheck] = useState<ProxyTestResult | null>(null);
  const [checkingIp, setCheckingIp] = useState(false);

  const [protocol, setProtocol] = useState<NonNullable<FreeProxyQuery['protocol']>>('all');
  const [country, setCountry] = useState<string>('ALL');
  const [items, setItems] = useState<FreeProxyItem[]>([]);
  const [sourceName, setSourceName] = useState<string>('');
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string>('');

  const [rowResults, setRowResults] = useState<Record<string, ProxyTestResult>>({});
  const [testingRowId, setTestingRowId] = useState<string | null>(null);
  const [targetAccountId, setTargetAccountId] = useState<string>(accounts[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>('');
  const [installedVpns, setInstalledVpns] = useState<InstalledVpnApp[]>([]);
  const [wgConfigs, setWgConfigs] = useState<StoredWireGuardConfig[]>(() => loadWireGuardConfigs());
  const [wgFormOpen, setWgFormOpen] = useState(false);
  const [wgName, setWgName] = useState('');
  const [wgText, setWgText] = useState('');

  useEffect(() => {
    if (open) {
      setManualUrl(settings.globalProxyUrl);
      setStatusText('');
      setTargetAccountId((prev) =>
        prev && accounts.some((a) => a.id === prev) ? prev : (accounts[0]?.id ?? '')
      );
      void window.museLihat.detectInstalledVpns().then(setInstalledVpns).catch(() => {});
    }
  }, [open, settings.globalProxyUrl, accounts]);

  const isVpnInstalled = (appId?: VpnAppId) =>
    Boolean(appId && installedVpns.some((v) => v.id === appId && v.installed));

  const handleLaunchVpn = async (appId: VpnAppId, name: string) => {
    const res = await window.museLihat.launchVpnApp(appId);
    setStatusText(
      res.ok
        ? tr(`Membuka aplikasi ${name}…`, `Launching ${name}…`)
        : res.error || tr(`Gagal membuka ${name}.`, `Failed to launch ${name}.`)
    );
  };

  const handleImportWgFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) return;
      const meta = parseWireGuardMeta(content);
      const item: StoredWireGuardConfig = {
        id: `wg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name.replace(/\.(conf|txt)$/i, ''),
        content: content.trim(),
        ...meta,
        createdAt: Date.now(),
      };
      const next = [item, ...wgConfigs];
      setWgConfigs(next);
      saveWireGuardConfigs(next);
      setStatusText(
        tr(
          `Konfigurasi WireGuard "${item.name}" berhasil diimpor.`,
          `Imported WireGuard config "${item.name}".`
        )
      );
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleSaveWgForm = (e: React.FormEvent) => {
    e.preventDefault();
    const content = wgText.trim();
    if (!content) {
      setStatusText(tr('Tempel isi file .conf WireGuard terlebih dahulu.', 'Paste WireGuard .conf content first.'));
      return;
    }
    const meta = parseWireGuardMeta(content);
    const title = wgName.trim() || `WireGuard ${wgConfigs.length + 1}`;
    const item: StoredWireGuardConfig = {
      id: `wg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: title,
      content,
      ...meta,
      createdAt: Date.now(),
    };
    const next = [item, ...wgConfigs];
    setWgConfigs(next);
    saveWireGuardConfigs(next);
    setWgName('');
    setWgText('');
    setWgFormOpen(false);
    setStatusText(
      tr(
        `Konfigurasi WireGuard "${title}" berhasil disimpan secara lokal.`,
        `Saved WireGuard config "${title}" locally.`
      )
    );
  };

  const handleDownloadWg = (cfg: StoredWireGuardConfig) => {
    const filename = sanitizeConfFilename(cfg.name);
    const blob = new Blob([`${cfg.content}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusText(tr(`Mengunduh "${filename}".`, `Downloaded "${filename}".`));
  };

  const handleCopyWg = async (cfg: StoredWireGuardConfig) => {
    try {
      await navigator.clipboard.writeText(cfg.content);
      setCopiedId(cfg.id);
      setStatusText(tr(`Isi "${cfg.name}.conf" disalin ke clipboard.`, `Copied "${cfg.name}.conf".`));
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === cfg.id ? null : prev));
      }, 1500);
    } catch {
      setStatusText(tr('Gagal menyalin konfigurasi.', 'Copy failed.'));
    }
  };

  const handleDeleteWg = (id: string) => {
    const next = wgConfigs.filter((c) => c.id !== id);
    setWgConfigs(next);
    saveWireGuardConfigs(next);
  };

  const loadFreeProxies = useCallback(
    async (nextProto = protocol, nextCountry = country) => {
      setLoadingList(true);
      setListError('');
      try {
        const res = await window.museLihat.fetchFreeProxies({
          protocol: nextProto,
          country: nextCountry,
          limit: 25,
        });
        if (res.ok) {
          setItems(res.items);
          setSourceName(res.source ?? '');
        } else {
          setItems([]);
          setListError(res.error || tr('Gagal memuat daftar proxy gratis.', 'Failed to load free proxies.'));
        }
      } catch (err) {
        setItems([]);
        setListError(
          err instanceof Error
            ? err.message
            : tr('Gagal memuat daftar proxy gratis.', 'Failed to load free proxies.')
        );
      } finally {
        setLoadingList(false);
      }
    },
    [protocol, country, tr]
  );

  useEffect(() => {
    if (open && tab === 'proxy' && items.length === 0 && !loadingList && !listError) {
      void loadFreeProxies(protocol, country);
    }
  }, [open, tab, items.length, loadingList, listError, loadFreeProxies, protocol, country]);

  if (!open) return null;

  const activeGlobal = settings.globalProxyUrl.trim();
  const customAccountProxies = accounts.filter((a) => a.proxyUrl.trim().length > 0);

  const handleCheckMyIp = async () => {
    setCheckingIp(true);
    try {
      const res = await window.museLihat.testProxy(activeGlobal);
      if (!res.ok && activeGlobal) {
        // Fallback: check current direct IP so browser preview still shows something useful
        const direct = await window.museLihat.testProxy('');
        setIpCheck(direct.ok ? direct : res);
      } else {
        setIpCheck(res);
      }
    } finally {
      setCheckingIp(false);
    }
  };

  const handleTestManual = async () => {
    const clean = manualUrl.trim();
    if (clean && !isValidProxyUrlInput(clean)) {
      setManualTest({
        ok: false,
        error: tr(
          'Format tidak valid. Contoh: http://ip:port atau socks5://127.0.0.1:40000',
          'Invalid format. Example: http://ip:port or socks5://127.0.0.1:40000'
        ),
      });
      return;
    }
    setTestingManual(true);
    try {
      const res = await window.museLihat.testProxy(clean);
      setManualTest(res);
    } finally {
      setTestingManual(false);
    }
  };

  const handleApplyGlobal = async (proxyUrl: string, label?: string) => {
    const clean = proxyUrl.trim();
    if (clean && !isValidProxyUrlInput(clean)) {
      setStatusText(
        tr(
          'Format proxy tidak valid. Gunakan http://, https://, socks4://, atau socks5://.',
          'Invalid proxy format. Use http://, https://, socks4://, or socks5://.'
        )
      );
      return;
    }
    await onUpdateSettings({ globalProxyUrl: clean });
    setManualUrl(clean);
    setManualTest(null);
    setStatusText(
      clean
        ? tr(
            `Proxy global dipasang: ${label || clean}`,
            `Global proxy enabled: ${label || clean}`
          )
        : tr('Proxy global dilepas. Kembali ke koneksi langsung (sistem).', 'Global proxy cleared. Using system connection.')
    );
  };

  const handleApplyToAccount = async (proxyUrl: string, accountId: string) => {
    const acct = accounts.find((a) => a.id === accountId);
    if (!acct) return;
    await onUpdateAccount(accountId, { proxyUrl: proxyUrl.trim() });
    setStatusText(
      proxyUrl.trim()
        ? tr(
            `Proxy ${proxyUrl.trim()} dipasang khusus untuk akun "${acct.name}".`,
            `Applied ${proxyUrl.trim()} to "${acct.name}".`
          )
        : tr(
            `Proxy khusus untuk "${acct.name}" dilepas (mengikuti global/sistem).`,
            `Cleared custom proxy for "${acct.name}".`
          )
    );
  };

  const handleTestRow = async (item: FreeProxyItem) => {
    setTestingRowId(item.id);
    try {
      const res = await window.museLihat.testProxy(item.url);
      setRowResults((prev) => ({ ...prev, [item.id]: res }));
    } finally {
      setTestingRowId(null);
    }
  };

  const handleCopy = async (item: FreeProxyItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      setStatusText(tr(`Disalin: ${item.url}`, `Copied: ${item.url}`));
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1500);
    } catch {
      setStatusText(tr('Gagal menyalin ke clipboard.', 'Copy failed.'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[760px] max-h-[88vh] flex flex-col rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center ${
                activeGlobal
                  ? 'bg-green-600 text-white'
                  : 'bg-green-100 text-green-700 dark:bg-green-950/70 dark:text-green-300'
              }`}
            >
              {activeGlobal ? <ShieldCheck className="w-4.5 h-4.5" /> : <Shield className="w-4.5 h-4.5" />}
            </div>
            <div>
              <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
                {tr('Pusat Proxy & VPN Gratis', 'Free Proxy & VPN Hub')}
              </h2>
              <p className="text-[11.5px] text-[var(--wf-secondary)]">
                {activeGlobal
                  ? tr(`Proxy Global Aktif: ${activeGlobal}`, `Global Proxy Active: ${activeGlobal}`)
                  : tr('Koneksi langsung (sistem) · Ambil proxy gratis langsung atau hubungkan VPN lokal', 'Direct system connection · Fetch live free proxies or pair a free VPN')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="wf-press w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status & Manual Proxy Bar */}
        <div className="px-5 py-3 bg-[var(--wf-well)]/60 border-b border-[var(--wf-hairline)] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 rounded-full bg-[var(--wf-page)] p-0.5 border border-[var(--wf-hairline)]">
              <button
                type="button"
                onClick={() => setTab('proxy')}
                className={`px-3.5 py-1 rounded-full text-[12px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                  tab === 'proxy'
                    ? 'bg-green-600 text-white'
                    : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                {tr('Proxy Gratis', 'Free Proxies')}
              </button>
              <button
                type="button"
                onClick={() => setTab('vpn')}
                className={`px-3.5 py-1 rounded-full text-[12px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                  tab === 'vpn'
                    ? 'bg-green-600 text-white'
                    : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                {tr('VPN Gratis', 'Free VPN')}
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={checkingIp}
                onClick={() => void handleCheckMyIp()}
                className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Zap className="w-3 h-3 text-green-600 dark:text-green-400" />
                {checkingIp ? tr('Mengecek…', 'Checking…') : tr('Cek IP Saya', 'Check My IP')}
              </button>

              {activeGlobal && (
                <button
                  type="button"
                  onClick={() => void handleApplyGlobal('')}
                  className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-red-100 border border-red-300 text-red-800 hover:bg-red-200 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200 inline-flex items-center gap-1"
                >
                  <ShieldOff className="w-3 h-3" />
                  {tr('Putus Proxy', 'Disconnect')}
                </button>
              )}
            </div>
          </div>

          {ipCheck && (
            <div
              className={`text-[11.5px] font-medium ${
                ipCheck.ok ? 'text-green-700 dark:text-green-300' : 'text-[var(--wf-flag)]'
              }`}
            >
              {ipCheck.ok
                ? `IP Publik: ${ipCheck.ip || '-'} ${ipCheck.region ? `· ${ipCheck.region}` : ''} (${ipCheck.latencyMs ?? 0} ms)`
                : `✗ ${ipCheck.error || tr('Gagal mengecek IP', 'IP check failed')}`}
            </div>
          )}

          {/* Manual global proxy / local VPN input */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <input
              type="text"
              value={manualUrl}
              onChange={(e) => {
                setManualUrl(e.target.value);
                setManualTest(null);
              }}
              placeholder={tr(
                'Masukkan proxy manual (cth. http://ip:port atau socks5://127.0.0.1:40000)',
                'Enter proxy URL (e.g. http://ip:port or socks5://127.0.0.1:40000)'
              )}
              className="flex-1 min-w-[220px] h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text focus:border-green-500"
            />
            <button
              type="button"
              disabled={testingManual}
              onClick={() => void handleTestManual()}
              className="wf-press h-8.5 px-3 rounded-xl text-[12px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] disabled:opacity-40"
            >
              {testingManual ? tr('Menguji…', 'Testing…') : tr('Uji', 'Test')}
            </button>
            <button
              type="button"
              onClick={() => void handleApplyGlobal(manualUrl)}
              className="wf-press h-8.5 px-3.5 rounded-xl text-[12px] font-semibold bg-green-600 text-white hover:bg-green-700"
            >
              {tr('Pasang Global', 'Apply Global')}
            </button>
          </div>

          {manualTest && (
            <div
              className={`text-[11.5px] ${
                manualTest.ok ? 'text-green-700 dark:text-green-300' : 'text-[var(--wf-flag)]'
              }`}
            >
              {manualTest.ok
                ? `✓ ${manualTest.latencyMs}ms${manualTest.region ? ` · ${manualTest.region}` : ''}${manualTest.ip ? ` (${manualTest.ip})` : ''}`
                : `✗ ${manualTest.error || tr('Koneksi proxy gagal', 'Connection failed')}`}
            </div>
          )}

          {statusText && (
            <div className="text-[11.5px] font-medium text-green-700 dark:text-green-300">
              {statusText}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'proxy' ? (
            <>
              {/* Active custom per-account proxies summary */}
              {customAccountProxies.length > 0 && (
                <div className="p-3 rounded-2xl bg-green-50/70 dark:bg-green-950/30 border border-green-200 dark:border-green-800/60 space-y-1.5">
                  <div className="text-[11.5px] font-semibold text-green-900 dark:text-green-200">
                    {tr('Proxy Khusus Per Akun', 'Per-Account Custom Proxies')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {customAccountProxies.map((acct) => (
                      <div
                        key={acct.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--wf-page)] border border-green-300/80 dark:border-green-700 text-[11px] text-[var(--wf-ink)]"
                      >
                        <span className="font-semibold">{acct.name}:</span>
                        <span className="font-mono text-[10.5px] text-[var(--wf-secondary)]">
                          {acct.proxyUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleApplyToAccount('', acct.id)}
                          title={tr('Lepas proxy akun ini', 'Remove proxy')}
                          className="text-[var(--wf-flag)] hover:opacity-75"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Filters */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={protocol}
                    onChange={(e) => {
                      const next = e.target.value as NonNullable<FreeProxyQuery['protocol']>;
                      setProtocol(next);
                      void loadFreeProxies(next, country);
                    }}
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="all">{tr('Semua Protokol', 'All Protocols')}</option>
                    <option value="http">HTTP</option>
                    <option value="socks5">SOCKS5</option>
                    <option value="socks4">SOCKS4</option>
                  </select>

                  <select
                    value={country}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCountry(next);
                      void loadFreeProxies(protocol, next);
                    }}
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  {accounts.length > 0 && (
                    <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--wf-secondary)]">
                      <span>{tr('Target akun:', 'Target:')}</span>
                      <select
                        value={targetAccountId}
                        onChange={(e) => setTargetAccountId(e.target.value)}
                        className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={loadingList}
                  onClick={() => void loadFreeProxies(protocol, country)}
                  className="wf-press h-8.5 px-3 rounded-xl text-[12px] font-medium bg-[var(--wf-well)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                  {tr('Muat Ulang', 'Refresh')}
                </button>
              </div>

              {sourceName && items.length > 0 && (
                <p className="text-[11px] text-[var(--wf-tertiary)]">
                  {tr(
                    `Sumber daftar langsung: ${sourceName} (${items.length} server). Proxy gratis publik dapat berubah sewaktu-waktu — uji koneksinya terlebih dahulu sebelum dipakai.`,
                    `Live list source: ${sourceName} (${items.length} servers). Public free proxies rotate frequently — test before use.`
                  )}
                </p>
              )}

              {loadingList ? (
                <div className="py-10 text-center text-[12.5px] text-[var(--wf-secondary)]">
                  <RefreshCw className="w-5 h-5 mx-auto mb-2 animate-spin text-green-600" />
                  {tr('Mengambil daftar proxy gratis terbaru…', 'Fetching live free proxy list…')}
                </div>
              ) : listError ? (
                <div className="p-4 rounded-2xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-center space-y-2">
                  <p className="text-[12.5px] text-[var(--wf-flag)]">{listError}</p>
                  <button
                    type="button"
                    onClick={() => void loadFreeProxies(protocol, country)}
                    className="wf-press h-8 px-4 rounded-full text-[12px] font-medium bg-green-600 text-white hover:bg-green-700"
                  >
                    {tr('Coba Lagi', 'Retry')}
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item) => {
                    const isGlobalActive = activeGlobal === item.url;
                    const testRes = rowResults[item.id];
                    const isTesting = testingRowId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          isGlobalActive
                            ? 'bg-green-50/80 border-green-400 dark:bg-green-950/40 dark:border-green-700'
                            : 'bg-[var(--wf-well)]/60 border-[var(--wf-hairline)]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200">
                              {item.protocol}
                            </span>
                            <span className="font-mono text-[12.5px] font-semibold text-[var(--wf-ink)]">
                              {item.ip}:{item.port}
                            </span>
                            {item.country && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)]">
                                {item.country}
                              </span>
                            )}
                            {item.anonymity && (
                              <span className="text-[10.5px] text-[var(--wf-tertiary)] capitalize">
                                {item.anonymity}
                              </span>
                            )}
                            {typeof item.latencyMs === 'number' && (
                              <span className="text-[10.5px] text-[var(--wf-tertiary)] tabular-nums">
                                ~{item.latencyMs}ms
                              </span>
                            )}
                            {typeof item.uptimePct === 'number' && (
                              <span className="text-[10.5px] text-[var(--wf-tertiary)] tabular-nums">
                                {item.uptimePct}% aktif
                              </span>
                            )}
                          </div>
                          {testRes && (
                            <p
                              className={`text-[11px] ${
                                testRes.ok
                                  ? 'text-green-700 dark:text-green-300'
                                  : 'text-[var(--wf-flag)]'
                              }`}
                            >
                              {testRes.ok
                                ? `✓ ${testRes.latencyMs}ms${testRes.region ? ` · ${testRes.region}` : ''}${testRes.ip ? ` (${testRes.ip})` : ''}`
                                : `✗ ${testRes.error || tr('Gagal terhubung', 'Failed')}`}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            disabled={isTesting}
                            onClick={() => void handleTestRow(item)}
                            className="wf-press h-7 px-2.5 rounded-lg text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] disabled:opacity-40"
                          >
                            {isTesting ? tr('Menguji…', 'Testing…') : tr('Uji', 'Test')}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopy(item)}
                            title={tr('Salin alamat proxy', 'Copy proxy URL')}
                            className="wf-press h-7 w-7 rounded-lg flex items-center justify-center bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-green-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {accounts.length > 0 && targetAccountId && (
                            <button
                              type="button"
                              onClick={() => void handleApplyToAccount(item.url, targetAccountId)}
                              className="wf-press h-7 px-2.5 rounded-lg text-[11px] font-medium bg-sky-100 border border-sky-300 text-sky-900 hover:bg-sky-200 dark:bg-sky-950/60 dark:border-sky-700 dark:text-sky-200"
                            >
                              {tr('Ke Akun', 'To Account')}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleApplyGlobal(isGlobalActive ? '' : item.url)}
                            className={`wf-press h-7 px-2.5 rounded-lg text-[11px] font-semibold ${
                              isGlobalActive
                                ? 'bg-green-700 text-white'
                                : 'bg-green-600 text-white hover:bg-green-700'
                            }`}
                          >
                            {isGlobalActive ? tr('Aktif', 'Active') : tr('Pakai Global', 'Use Global')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-[var(--wf-tertiary)] leading-relaxed pt-1">
                {tr(
                  'Catatan: Pengalihan trafik proxy per akun berjalan penuh pada aplikasi desktop MuseLihat (.exe / macOS). Pada mode pratinjau web / Android, Anda tetap dapat mengambil, memilih, dan menyalin proxy gratis terbaru.',
                  'Note: Per-account proxy routing runs natively in the MuseLihat desktop app. In web/Android preview mode, you can still fetch, filter, and copy live free proxies.'
                )}
              </p>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[var(--wf-well)]/75 border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-secondary)] leading-relaxed">
                <strong className="text-[var(--wf-ink)]">
                  {tr('Beda Proxy vs VPN:', 'Proxy vs VPN:')}
                </strong>{' '}
                {tr(
                  'Proxy gratis cocok untuk mengganti alamat IP per akun Muse, namun tidak mengenkripsi seluruh sistem perangkat dan sering berubah. Untuk enkripsi penuh setingkat perangkat (Windows & Android), gunakan aplikasi VPN gratis resmi di bawah ini — atau arahkan MuseLihat ke port proxy lokalnya dengan satu klik.',
                  'Free proxies swap IPs per account, while a free VPN encrypts your entire device traffic. Install one of the official free VPNs below, or link MuseLihat to its local proxy port in one click.'
                )}
              </div>

              {/* Local VPN Proxy Presets */}
              <div className="space-y-2">
                <h3 className="text-[12.5px] font-semibold text-[var(--wf-ink)]">
                  {tr('Pintasan Proxy Lokal VPN (1 Klik)', 'Local VPN Proxy Presets (1 Click)')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {LOCAL_VPN_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void handleApplyGlobal(preset.url, preset.label)}
                      className="wf-press p-3 rounded-2xl text-left bg-[var(--wf-well)]/65 border border-[var(--wf-hairline)] hover:border-green-500 space-y-1 transition-colors"
                    >
                      <div className="text-[12px] font-semibold text-[var(--wf-ink)]">
                        {preset.label}
                      </div>
                      <div className="font-mono text-[11px] text-green-700 dark:text-green-300">
                        {preset.url}
                      </div>
                      <p className="text-[10.5px] text-[var(--wf-tertiary)] leading-snug">
                        {preset.note}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Curated Official Free VPNs + Direct Desktop Launcher */}
              <div className="space-y-2">
                <h3 className="text-[12.5px] font-semibold text-[var(--wf-ink)]">
                  {tr('Aplikasi VPN Gratis Resmi & Pintasan Desktop', 'Official Free VPN Apps & Desktop Launchers')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FREE_VPN_PROVIDERS.map((vpn) => {
                    const installed = isVpnInstalled(vpn.appId);
                    return (
                      <div
                        key={vpn.name}
                        className="p-3.5 rounded-2xl bg-[var(--wf-well)]/65 border border-[var(--wf-hairline)] flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-editorial text-[15px] text-[var(--wf-ink)]">
                              {vpn.name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                installed
                                  ? 'bg-green-600 text-white'
                                  : 'bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200'
                              }`}
                            >
                              {installed ? tr('Terpasang', 'Installed') : vpn.badge}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[var(--wf-secondary)] leading-snug">
                            {vpn.desc}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {vpn.appId && installed && (
                            <button
                              type="button"
                              onClick={() => void handleLaunchVpn(vpn.appId!, vpn.name)}
                              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-semibold bg-green-600 text-white hover:bg-green-700 inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3" />
                              {tr('Buka Aplikasi', 'Launch App')}
                            </button>
                          )}
                          <a
                            href={vpn.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3 text-green-600 dark:text-green-400" />
                            {installed
                              ? tr('Situs Resmi', 'Website')
                              : tr('Unduh Resmi', 'Download')}
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* WireGuard .conf Config Manager */}
              <div className="p-4 rounded-2xl bg-[var(--wf-well)]/65 border border-[var(--wf-hairline)] space-y-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <FileKey2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                      <h3 className="text-[13px] font-semibold text-[var(--wf-ink)]">
                        {tr('Konfigurasi WireGuard (.conf) Saya', 'My WireGuard (.conf) Configs')}
                      </h3>
                    </div>
                    <p className="text-[11px] text-[var(--wf-secondary)]">
                      {tr(
                        'Simpan lokal file .conf gratis Anda (mis. dari akun Proton VPN / Cloudflare WARP). Kunci privat hanya disimpan lokal di perangkat ini.',
                        'Store your free .conf files locally (e.g. from Proton VPN / WARP). Private keys stay strictly local on this device.'
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <label className="wf-press cursor-pointer h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] inline-flex items-center gap-1">
                      <Upload className="w-3 h-3 text-green-600 dark:text-green-400" />
                      {tr('Impor .conf', 'Import .conf')}
                      <input
                        type="file"
                        accept=".conf,.txt"
                        onChange={handleImportWgFile}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setWgFormOpen((v) => !v)}
                      className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-semibold bg-green-600 text-white hover:bg-green-700 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      {tr('Tempel Config', 'Paste Config')}
                    </button>
                  </div>
                </div>

                {wgFormOpen && (
                  <form
                    onSubmit={handleSaveWgForm}
                    className="p-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] space-y-2"
                  >
                    <input
                      type="text"
                      value={wgName}
                      onChange={(e) => setWgName(e.target.value)}
                      placeholder={tr('Nama config (cth. Proton-SG-Free)', 'Config name (e.g. Proton-SG-Free)')}
                      className="w-full h-8.5 px-3 rounded-lg bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                    <textarea
                      rows={5}
                      value={wgText}
                      onChange={(e) => setWgText(e.target.value)}
                      placeholder={'[Interface]\nPrivateKey = ...\nAddress = 10.2.0.2/32\nDNS = 10.2.0.1\n\n[Peer]\nPublicKey = ...\nEndpoint = ...:51820\nAllowedIPs = 0.0.0.0/0'}
                      className="w-full p-2.5 rounded-lg bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[11.5px] font-mono text-[var(--wf-ink)] outline-none select-text resize-y"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWgFormOpen(false)}
                        className="h-7.5 px-3 rounded-full text-[11.5px] text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
                      >
                        {tr('Batal', 'Cancel')}
                      </button>
                      <button
                        type="submit"
                        className="wf-press h-7.5 px-3.5 rounded-full text-[11.5px] font-semibold bg-green-600 text-white hover:bg-green-700"
                      >
                        {tr('Simpan Lokal', 'Save Locally')}
                      </button>
                    </div>
                  </form>
                )}

                {wgConfigs.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--wf-tertiary)] text-center py-3">
                    {tr(
                      'Belum ada konfigurasi WireGuard tersimpan. Klik "Impor .conf" atau "Tempel Config" di atas.',
                      'No WireGuard configs saved yet. Click "Import .conf" or "Paste Config" above.'
                    )}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {wgConfigs.map((cfg) => (
                      <div
                        key={cfg.id}
                        className="p-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[12.5px] font-semibold text-[var(--wf-ink)]">
                              {cfg.name}.conf
                            </span>
                            {cfg.hasPrivateKey && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200">
                                {tr('Kunci Privat Tersembunyi', 'Private Key Masked')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                            {[
                              cfg.endpoint ? `Endpoint: ${cfg.endpoint}` : '',
                              cfg.address ? `Addr: ${cfg.address}` : '',
                              cfg.dns ? `DNS: ${cfg.dns}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || tr('Konfigurasi WireGuard tersimpan', 'Stored WireGuard configuration')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 flex-wrap">
                          {isVpnInstalled('wireguard') && (
                            <button
                              type="button"
                              onClick={() => void handleLaunchVpn('wireguard', 'WireGuard')}
                              className="wf-press h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-green-600 text-white hover:bg-green-700 inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3" />
                              {tr('Buka', 'Open')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopyWg(cfg)}
                            title={tr('Salin isi .conf', 'Copy .conf content')}
                            className="wf-press h-7 px-2 rounded-lg text-[11px] bg-[var(--wf-well)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] inline-flex items-center gap-1"
                          >
                            {copiedId === cfg.id ? (
                              <Check className="w-3 h-3 text-green-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {tr('Salin', 'Copy')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadWg(cfg)}
                            title={tr('Unduh file .conf', 'Download .conf file')}
                            className="wf-press h-7 px-2 rounded-lg text-[11px] bg-[var(--wf-well)] border border-[var(--wf-hairline)] hover:border-green-500 text-[var(--wf-ink)] inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            .conf
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWg(cfg.id)}
                            title={tr('Hapus', 'Delete')}
                            className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-flag)] hover:bg-[var(--wf-well)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
